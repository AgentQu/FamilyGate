'use strict';
importScripts('lib/suffixes.js','lib/engine.js','lib/wire.js','lib/store.js','lib/flow.js');
const S=FGStore, F=FGFlow, chromeDNR=chrome.declarativeNetRequest;
const every='familygate-check';
const serialized=fn=>S.lock('receiver',fn);
const optIn=async()=>chrome.permissions.contains({permissions:['webNavigation']});
const fileAllowed=()=>new Promise(resolve=>chrome.extension.isAllowedFileSchemeAccess(resolve));
function sameRules(a,b){
  if(a.length!==b.length)return false;
  const byId=new Map(b.map(r=>[r.id,r]));
  return a.every(r=>{
    const o=byId.get(r.id);
    return o && o.priority===r.priority && o.action.type===r.action.type &&
      o.condition.regexFilter===r.condition.regexFilter && o.condition.isUrlFilterCaseSensitive===true &&
      o.condition.resourceTypes?.join(',')==='main_frame';
  });
}
async function installPolicy(policy,now,consent,insideConsent) {
  const files=await fileAllowed();
  const rules=policy?FG.compile(policy,new Date(now),files):[];
  const old=await chromeDNR.getDynamicRules();
  if(!sameRules(old,rules)){
    const invalid=await Promise.all(rules.map(r=>chromeDNR.isRegexSupported({regex:r.condition.regexFilter,isCaseSensitive:true})));
    FG.assert(invalid.every(x=>x.isSupported),'此浏览器不支持某条路径规则，请简化路径。');
    await chromeDNR.updateDynamicRules({removeRuleIds:old.map(r=>r.id),addRules:rules});
    const stored=await chromeDNR.getDynamicRules();
    FG.assert(sameRules(stored,rules),'浏览器未准确保存规则，请在本机检查。');
  }
  const permitted=(consent||insideConsent)&&await optIn();
  if(permitted)observeIfPermitted();
  return {files,recording:!!(permitted&&consent&&chrome.webNavigation?.onErrorOccurred.hasListener(onBlocked)),
    inside:!!(permitted&&insideConsent&&chrome.webNavigation?.onHistoryStateUpdated.hasListener(onRoute))};
}
async function badge(h) {
  const isOn=h?.status==='active';
  const warning=h?.problem||h?.status==='check';
  const text=warning?'!':isOn?h.recording?'摘要':'守护':h?.peer?'待收':'';
  await chrome.action.setBadgeText({text});
  await chrome.action.setBadgeBackgroundColor({color:warning?'#A74D12':'#166653'});
  await chrome.action.setTitle({title:warning?'晴窗 · 请检查同步状态':isOn?'晴窗 · 已启用网站清单'+(h.recording?'，拦截摘要已开启':'，未记录摘要'):'打开晴窗'});
}
async function heartbeat(force=false,incoming=null) {
  const h=await S.read('home');
  if(!h?.peer||h.status==='released') {await badge(h);return {ok:true};}
  const now=Date.now();
  const previous=[h.applied,h.recording,h.files,h.inside,h.status,h.events.length].join(':');
  h.problem='';
  let received=incoming;
  if(!received&&h.dir) {
    try {
      const candidate=await S.getPacket(h.dir,'policy');
      if(candidate && (candidate.to!==h.me.pub.id || candidate.from!==h.peer.id ||
         candidate.seq>h.applied))received=candidate;
    }catch(_){h.problem='同步文件夹不可用，请重新授权。已保留本机清单。';}
  }
  let rejected='';
  if(received){
    try {
      await F.stage(h,received,now);
      await S.write('home',h);
    }catch(e){rejected=S.userError(e)||'文件无效。'; h.problem=rejected;h.pending=null;}
  }
  if((h.consent||h.insideConsent)&&!(await optIn())){h.consent=false;h.insideConsent=false;h.inside=false;}
  try {
    await F.enforce(h,installPolicy,now);
    if(!h.policy||!h.consent) {h.recording=false;h.events=[];}
  }catch(_){
    h.status='check';
    h.problem='规则未通过浏览器回读。请检查版本、路径长度或扩展冲突。';
  }
  if(!h.consent){h.recording=false;h.events=[];}
  if(!h.insideConsent)h.inside=false;
  const changed=previous!==[h.applied,h.recording,h.files,h.inside,h.status,h.events.length].join(':');
  const send=force||changed||h.dirty||!h.lastReport||now-h.lastReport.at>=15*60000||h.unsent;
  if(send) {
    await F.receipt(h,now);
    h.dirty=false;h.unsent=!!h.dir;
  }
  h.lastSeen=now;
  await S.write('home',h);
  if(send && h.dir) {
    try {
      await S.putPacket(h.dir,'report',h.lastReport);
      h.unsent=false;
    }catch(_){h.problem='回执尚未送出，请重新授权同步目录或手动导出。';}
    await S.write('home',h);
  }
  await badge(h);
  if(h.status==='released')await chrome.alarms.clear(every);
  if(rejected || h.status==='check')return {ok:false,error:rejected||h.problem};
  return {ok:true,version:h.applied,problem:h.problem};
}
async function ensureAlarm() {
  const h=await S.read('home');
  if(h?.peer&&h.status!=='released'){
    if(!await chrome.alarms.get(every))await chrome.alarms.create(every,{delayInMinutes:1,periodInMinutes:1});
    return heartbeat(true);
  }
  await chrome.alarms.clear(every);
  await badge(h);
  return {ok:true};
}
async function openApp() {
  const h=await S.read('home');
  const parent=await S.read('guardian');
  const target=h?'home.html':parent?'index.html':'setup.html';
  const url=chrome.runtime.getURL(target);
  const contexts=await chrome.runtime.getContexts({contextTypes:['TAB']});
  const existing=contexts.find(c=>c.documentUrl?.split('#')[0]===url&&c.tabId>=0);
  if(existing){
    await chrome.tabs.update(existing.tabId,{active:true});
    if(existing.windowId>=0)await chrome.windows.update(existing.windowId,{focused:true});
  }else await chrome.tabs.create({url});
}
chrome.runtime.onInstalled.addListener(({reason})=>{
  serialized(ensureAlarm).catch(()=>{});
  if(reason==='install')openApp().catch(()=>{});
});
chrome.action.onClicked.addListener(()=>openApp().catch(()=>{}));
chrome.runtime.onStartup.addListener(()=>serialized(ensureAlarm).catch(()=>{}));
chrome.alarms.onAlarm.addListener(a=>{
  if(a.name===every)serialized(()=>heartbeat()).catch(()=>badge({problem:true}));
});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL('home.html'))return false;
  serialized(async()=>{
    if(msg?.type==='activate')return ensureAlarm();
    if(msg?.type==='sync')return heartbeat(true,msg.packet||null);
    return {ok:false,error:'不支持的操作。'};
  }).then(reply,()=>reply({ok:false,error:'浏览器未能完成同步，已保留现有规则，请检查本机状态。'}));
  return true;
});
// No webRequest, cookies, history, content scripts or console logs. Only consider
// top-level browser errors when this extension's policy independently predicts a
// block. Another extension can also emit ERR_BLOCKED_BY_CLIENT; do not infer harm.
function onBlocked(d) {
  if(d.frameId!==0 || d.error!=='net::ERR_BLOCKED_BY_CLIENT' || !/^https?:\/\//i.test(d.url))return;
  const u=FG.normalizeVisit(d.url);
  if(!u)return;
  const address=u.href;
  serialized(async()=>{
    const h=await S.read('home');
    if(!h?.recording||!h.consent||!h.policy?.share||h.status!=='active'||!(await optIn()))return;
    const result=FG.decide(h.policy,address);
    if(result.allowed!==false||!Object.hasOwn(FG.reasonNames,result.code))return;
    h.events=FG.record(h.events,h.policy,address);
    h.dirty=true;
    await S.write('home',h);
  }).catch(()=>{});
}
// Optional local routing guard for a same-document History API navigation.
function onRoute(d) {
  if(d.frameId!==0 || !d.documentId || !/^https?:\/\//i.test(d.url))return;
  const target=FG.normalizeVisit(d.url);
  if(!target)return;
  const tabId=d.tabId, doc=d.documentId;
  serialized(async()=>{
    const h=await S.read('home');
    if(!h?.inside||!h.insideConsent||h.status!=='active'||!h.policy?.inside||!(await optIn()))return;
    if(FG.decide(h.policy,target.href).allowed!==false)return;
    const frame=await chrome.webNavigation.getFrame({tabId,frameId:0});
    if(!frame || frame.documentId!==doc || FG.normalizeVisit(frame.url)?.href!==target.href)return;
    await chrome.tabs.update(tabId,{url:chrome.runtime.getURL('notice.html')});
    if(h.recording&&h.consent&&h.policy.share){
      h.events=FG.record(h.events,h.policy,target.href);
      h.dirty=true;
      await S.write('home',h);
    }
  }).catch(()=>{});
}
function observeIfPermitted(){
  if(chrome.webNavigation?.onHistoryStateUpdated&&!chrome.webNavigation.onHistoryStateUpdated.hasListener(onRoute)){
    chrome.webNavigation.onHistoryStateUpdated.addListener(onRoute,{url:[{schemes:['http','https']}]});
  }
  if(chrome.webNavigation?.onErrorOccurred&&!chrome.webNavigation.onErrorOccurred.hasListener(onBlocked)){
    chrome.webNavigation.onErrorOccurred.addListener(onBlocked,{url:[{schemes:['http','https']}]});
  }
}
observeIfPermitted();
chrome.permissions.onAdded.addListener(observeIfPermitted);
chrome.permissions.onRemoved.addListener(p=>{
  if(p.permissions?.includes('webNavigation'))serialized(()=>heartbeat(true)).catch(()=>{});
});
