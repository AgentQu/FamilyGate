/* Real unpacked MV3 tests, deliberately isolated from installed browsers and profiles.
   Run only against Chrome for Testing. No site is contacted; host resolution for all
   external names is disabled. Test HTML and reports only contain synthetic examples. */
'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const app=path.resolve(__dirname,'../app');
const artifacts=process.env.FG_ARTIFACTS||fs.mkdtempSync(path.join(os.tmpdir(),'FG-e2e-'));
const cli=process.argv[2]||'all';
fs.mkdirSync(artifacts,{recursive:true});
assert(process.env.FG_CHROME,'Set FG_CHROME to an isolated Chrome for Testing executable');
const pathChrome=path.resolve(process.env.FG_CHROME);
const common={headless:true,executablePath:pathChrome,chromiumSandbox:true,
  args:['--no-first-run','--disable-background-networking','--disable-sync','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']};
const pageErrors=[];
const ok=(name)=>console.log('PASS '+name);
const action=(page,name)=>page.locator('[data-act="'+name+'"]:visible').first().click();
const nav=(page,name)=>page.locator('#rail [data-page="'+name+'"]').click();
const shot=async(page,name)=>page.screenshot({path:path.join(artifacts,name+'.png')});
const check=async(page,s,t)=>{
  const found=t?page.locator(s).filter({hasText:t}):page.locator(s);
  await found.first().waitFor({state:'visible'});
};
function attach(p) {
  p.setDefaultTimeout(6500);
  p.on('pageerror',err=>pageErrors.push(err.message.slice(0,160)));
  p.on('console',msg=>{if(msg.type()==='error'&&msg.text().includes('Content Security Policy'))pageErrors.push('CSP error');});
}
// Wait for a *resolved boolean*. A promise returned by an async IndexedDB
// predicate can otherwise be treated as truthy by the browser poller.
async function waitForLocalState(page,predicate,timeout=7000) {
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
    if((await page.evaluate(predicate))===true)return;
    await new Promise(resolve=>setTimeout(resolve,40));
  }
  throw Error('Timed out waiting for a committed local change');
}
async function browserUI(){
  const browser=await chromium.launch(common);
  const page=await browser.newPage({locale:'zh-CN',viewport:{width:1440,height:940}});
  attach(page);
  try{
    await page.goto(pathToFileURL(path.join(app,'index.html')).href);
    await check(page,'#main h1','网站权限');
    await shot(page,'dashboard');
    for(const [w,h] of [[1024,750],[390,840],[320,700],[1440,940]]){
      await page.setViewportSize({width:w,height:h});
      if(w===390)await shot(page,'narrow');
      const extra=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(extra<=1,'Page overflow at '+w+' by '+extra);
    }
    ok('offline console, CSP and responsive layout');
    await action(page,'toTest');
    await page.locator('[data-act=sample]').nth(0).click();
    await check(page,'#testResult','允许访问');
    await page.locator('[data-act=sample]').nth(1).click();
    await check(page,'#testResult','会被拦截');
    await shot(page,'test');
    await action(page,'offerSite');await check(page,'#modal','检查已有网站组');
    await action(page,'close');
    ok('plain-language access explanations');
    await nav(page,'sites');
    await page.fill('#siteInput','learn.example');
    await action(page,'analyse');
    await check(page,'#modal h2','入口');
    await page.locator('#editorRows .ruleRow').filter({hasText:'全部下级域名'}).locator('[data-state=allow]').click();
    await page.locator('#editorRows .ruleRow').filter({hasText:'login.learn.example'}).locator('[data-state=deny]').click();
    await shot(page,'suggest');
    await action(page,'saveGroup');
    await check(page,'#main .detailHeader h2','learn.example');
    await nav(page,'test');
    await page.fill('#testInput','media.learn.example/watch');
    await action(page,'test');await check(page,'#testResult','允许访问');
    await page.fill('#testInput','login.learn.example');
    await action(page,'test');await check(page,'#testResult','会被拦截');
    ok('suggest related hosts, allow tree, keep one child host blocked');
    await nav(page,'time');
    await page.locator('.scheduleRow [data-act=schedule]').first().click();
    await page.selectOption('#workType','range');
    await page.fill('#workStart','17:00');await page.fill('#workEnd','20:00');
    await action(page,'saveTime');
    await page.locator('#modal').waitFor({state:'hidden'});
    await shot(page,'schedule');
    await nav(page,'test');
    await page.locator('[data-act=sample]').first().click();
    await page.fill('#testDate','2027-03-01');
    await page.fill('#testTime','16:59');await action(page,'test');await check(page,'#testResult','不在开放时间');
    await page.fill('#testTime','17:00');await action(page,'test');await check(page,'#testResult','允许访问');
    ok('schedule boundaries in preview');
    await nav(page,'sites');
    await action(page,'batch');
    await page.fill('#batchList','course.example\ncourse.example\ndocs.example/learn/');
    await action(page,'saveBatch');
    await page.locator('#modal').waitFor({state:'hidden'});
    assert.equal(await page.locator('#main .ruleRow').count(),2);
    await action(page,'toggle');
    await page.locator('[data-act=toggle][aria-checked=false]').waitFor();
    await nav(page,'history');await action(page,'undo');
    await waitForLocalState(page,async()=>{const g=await FGStore.read('guardian');return g.demo.draft.groups.at(-1).enabled;});
    await nav(page,'sites');
    await action(page,'review');await shot(page,'review');
    await action(page,'send');
    await page.getByText('模拟同步完成',{exact:true}).waitFor();
    await action(page,'toReports');
    await check(page,'#eventRows','未授权网站');
    await shot(page,'summary');
    await page.fill('#eventSearch','unlisted');
    assert((await page.locator('#eventRows').innerText()).includes('unlisted.example'));
    await nav(page,'devices');await shot(page,'devices');
    await action(page,'connect');await check(page,'#modal','试用页');await action(page,'close');
    await nav(page,'sites');
    await page.reload();await check(page,'#main h1','网站权限');
    assert.equal(await page.locator('.groupRow').count(),5);
    ok('batch deduplication, pause, undo, simulated two-device delivery, summary, persistence');
    for(const width of [375,1240]){
      await page.setViewportSize({width,height:860});
      for(const dest of ['sites','time','test','reports','devices','history','help']){
        await nav(page,dest);
        assert((await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth))<=1,'overflow '+width+'/'+dest);
      }
    }
    assert.deepEqual(pageErrors,[]);
    ok('all routes at phone and desktop widths');
    await page.selectOption('[data-case="0"]','pass');
    await check(page,'.sheet','符合 1');
    await shot(page,'checklist');
    await nav(page,'history');
    await action(page,'legacy');
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),action(page,'selectLegacy')]);
    await chooser.setFiles({name:'rules.txt',mimeType:'text/plain',buffer:Buffer.from('https://.portal.example\\nchrome://policy'.replace('\\n','\n'))});
    await check(page,'#modal','跳过 1 项');await action(page,'saveGroup');
    await page.locator('#modal').waitFor({state:'hidden'});
    await check(page,'#main .detailHeader','旧版许可清单');
    await nav(page,'history');
    await action(page,'exportTemplate');
    const template=await download(page,'saveTemplate');
    assert(!JSON.stringify(template.content).includes('unlisted.example'));
    await upload(page,'importTemplate',template);
    await check(page,'#modal','核对模板中的规则');
    await action(page,'applyTemplate');
    await page.locator('#modal').waitFor({state:'hidden'});
    await check(page,'#main h1','网站权限');
    assert.equal(await page.locator('.groupRow').count(),6);
    ok('on-device feedback, legacy import and sanitized template round trip');
  }catch(err){
    await shot(page,'ui-failure');
    console.error('UI notices',await page.locator('#notice:not([hidden]),.dialogError:not([hidden])').allTextContents(),pageErrors);
    throw err;
  }finally{await browser.close();}
}
async function launch(source=app) {
  const context=await chromium.launchPersistentContext('',{...common,locale:'zh-CN',acceptDownloads:true,
    viewport:{width:1280,height:900},ignoreDefaultArgs:['--disable-extensions'],
    args:[...common.args,'--disable-extensions-except='+source,'--load-extension='+source]});
  try {
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:25000});
    const base=worker.url().replace(/worker\.js$/,'');
    const page=await context.newPage();attach(page);
    await page.goto(base+'setup.html');
    await check(page,'#setup h1','在哪台电脑');
    return {context,worker,base,page};
  }catch(err){await context.close();throw err;}
}
async function download(page,act) {
  const [d]=await Promise.all([page.waitForEvent('download',{timeout:11000}),action(page,act)]);
  const content=JSON.parse(await fs.promises.readFile(await d.path(),'utf8'));
  return {name:d.suggestedFilename(),content};
}
async function upload(page,act,data){
  const [fc]=await Promise.all([page.waitForEvent('filechooser'),action(page,act)]);
  await fc.setFiles({name:data.name,mimeType:'application/octet-stream',buffer:Buffer.from(JSON.stringify(data.content))});
}
async function outcome(page,url){
  return page.evaluate(async u=>{
    const m=await chrome.declarativeNetRequest.testMatchOutcome({url:u,type:'main_frame'});
    return m.matchedRules.map(x=>x.ruleId);
  },url);
}
async function manual(){
  let a,b;
  try{
    [a,b]=await Promise.all([launch(),launch()]);
    const p=a.page,h=b.page;
    assert.equal(a.base,b.base);
    assert.equal(await h.evaluate(async()=> (await chrome.declarativeNetRequest.getDynamicRules()).length),0);
    assert.equal(await h.evaluate(()=>chrome.permissions.contains({permissions:['webNavigation']})),false);
    await shot(h,'choose-role');
    await action(p,'guardian');await action(h,'home');
    await check(p,'h1','家庭设备');await check(h,'h1','家长设置');
    const invitation=await download(h,'inviteManual');
    await action(p,'connect');
    await p.fill('#peerName','书房测试电脑');
    await upload(p,'importInvite',invitation);
    await p.locator('#pairCheck').check();
    const pairing=await download(p,'confirmPair');
    await check(p,'.paircode');
    const code=await p.locator('.paircode').textContent();
    await upload(h,'manualLink',pairing);
    await h.fill('#code','0000 0000 0000 0000');
    await h.check('#informed');await action(h,'finish');
    await check(h,'#notice','不一致');
    await h.fill('#code',code);await action(h,'finish');
    await h.getByText('配对完成，等待清单',{exact:true}).waitFor();
    ok('two independent extension profiles and visible pairing validation');
    await action(p,'toSites');
    await p.fill('#siteInput','school.example');
    await action(p,'analyse');
    await p.locator('#editorRows .ruleRow').filter({hasText:'全部下级域名'}).locator('[data-state=allow]').click();
    await p.locator('#editorRows .ruleRow').filter({hasText:'login.school.example'}).locator('[data-state=deny]').click();
    await action(p,'saveGroup');await p.locator('#modal').waitFor({state:'hidden'});
    await action(p,'review');await p.locator('#approve').check();
    const package1=await download(p,'send');
    assert(!JSON.stringify(package1.content).includes('school.example'));
    await upload(h,'importPolicy',package1);
    await h.getByText('正在使用家庭网站清单',{exact:true}).waitFor();
    await shot(h,'real-receiver');
    const rules=await h.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules());
    assert(rules.length>=4);
    const checkAccess=async(url,type)=>{
      const ids=await outcome(h,url);
      assert.equal(ids.length,1,'one winning rule '+url+' '+ids);
      assert.equal(rules.find(x=>x.id===ids[0]).action.type,type,url);
    };
    await checkAccess('https://school.example/','allow');
    await checkAccess('https://news.school.example/course','allow');
    await checkAccess('https://login.school.example/','block');
    await checkAccess('https://school.example.trick.example/','block');
    await checkAccess('http://school.example/','block');
    ok('actual Chrome dynamic rules and matching outcomes, allow and deny');
    await upload(h,'importPolicy',package1);await check(h,'#notice','旧版本');
    assert.deepEqual(await h.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules()),rules);
    const report=await download(h,'exportReport');
    await upload(p,'manualReport',report);
    await p.locator('.deviceSelect').filter({hasText:'已确认 v1'}).waitFor();
    assert.equal(await p.evaluate(async()=>(await FGStore.read('guardian')).devices[0].report.recording),false);
    assert.equal(await p.evaluate(async()=>(await chrome.declarativeNetRequest.getDynamicRules()).length),0);
    ok('valid receipt, replay rejection and guardian profile isolation');
    await p.locator('details>summary').filter({hasText:'连接管理'}).click();
    await action(p,'release');await p.check('#releaseOK');
    const release=await download(p,'releaseOK');
    await upload(h,'importPolicy',release);
    await h.getByText('已解除晴窗管理',{exact:true}).waitFor();
    assert.deepEqual(await h.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules()),[]);
    const finalReport=await download(h,'exportLast');
    await upload(p,'manualReport',finalReport);
    await p.locator('.deviceSelect').filter({hasText:'已解除'}).waitFor();
    ok('parent-authorized release and signed acknowledgment');
    assert.deepEqual(pageErrors,[]);
  }catch(err){
    for(const [i,w] of [a,b].entries())if(w){
      await shot(w.page,'manual-failure-'+i);
      console.error('Test state',i,await w.page.locator('h1,#notice:not([hidden]),.dialogError:not([hidden])').allTextContents());
    }
    console.error('page errors',pageErrors);throw err;
  }finally{await Promise.all([a?.context.close(),b?.context.close()]);}
}
async function main(){
  if(['all','ui'].includes(cli))await browserUI();
  if(['all','manual'].includes(cli))await manual();
  if(['all','sync'].includes(cli))await synced();
}
main().catch(err=>{console.error(String(err.message).slice(0,650),err.stack?.split('\n').filter(x=>x.includes('browser.cjs:')).slice(-3));process.exitCode=1;});
// Integration fixture. Chrome's permission dialog cannot be pressed by a headless
// test. Declare the same navigation permission at install time in a *test-only*
// copy, and still require the receiver consent flag. Never ship this manifest.
// The origin-private file system exercises real FileSystemDirectoryHandle I/O.
// This models file delivery; it does not test a cloud provider or an OS picker.
async function synced(){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'FG-isolated-test-'));
  const fixture=path.join(folder,'app');
  fs.cpSync(app,fixture,{recursive:true});
  const mf=path.join(fixture,'manifest.json');
  const manifest=JSON.parse(fs.readFileSync(mf,'utf8'));
  assert.deepEqual(manifest.optional_permissions,['webNavigation']);
  manifest.permissions.push(...manifest.optional_permissions);
  delete manifest.optional_permissions;
  fs.writeFileSync(mf,JSON.stringify(manifest));
  let browser, parent, server;
  let allowedHits=0;
  try{
    browser=await launch(fixture);
    const {page:h,context,base}=browser;
    await action(h,'home');await check(h,'h1','家长设置');
    const invite=await h.evaluate(async()=>{
      const dir=await navigator.storage.getDirectory();
      const h=await FGFlow.startHome(dir);
      await FGStore.write('home',h);
      await FGStore.putPacket(dir,'invite',h.invite);
      return FGStore.getPacket(dir,'invite');
    });
    for (const f of ['suffixes','engine','wire','flow','catalog'])require(path.join(app,'lib',f+'.js'));
    const draft=FGCatalog.demo();
    draft.groups.push(FG.group('测试规则',[
      FG.rule('school.example','tree','整站'),FG.rule('live.school.example','host','直播','deny'),
      FG.rule('http://localhost:8808/learn/','loop','回环测试'),
      FG.rule('D:/Classes/练习/','file','课程文件')
    ]));
    server=require('node:http').createServer((req,res)=>{
      if(req.url==='/course/intro'){
        allowedHits++;res.writeHead(200,{'Content-Type':'text/html; charset=UTF-8'});
        res.end('<!doctype html><title>My class</title><p>Mock lesson</p>');
      }else{res.writeHead(404);res.end();}
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const origin='http://127.0.0.1:'+server.address().port;
    draft.groups.at(-1).rules.push(FG.rule(origin+'/course/intro','page','单页课件'));
    parent=await FGFlow.startParent(invite,'测试资料',null,draft);
    const code=await FGWire.pairingCode(parent.peer,parent.me.pub);
    await h.evaluate(async({link,code})=>{
      const h=await FGStore.read('home');
      await FGStore.putPacket(h.dir,'link',link);
      await FGFlow.finishLink(h,await FGStore.getPacket(h.dir,'link'),code,true,true);
      await FGStore.write('home',h);
    },{link:parent.link,code});
    const put=async packet=>h.evaluate(async p=>{
      const d=(await FGStore.read('home')).dir;
      await FGStore.putPacket(d,'policy',p);
    },packet);
    const report=async()=>h.evaluate(async()=>{
      const h=await FGStore.read('home');
      return FGStore.getPacket(h.dir,'report');
    });
    const invoke=async(type='sync')=>h.evaluate(type=>chrome.runtime.sendMessage({type}),type);
    const current=async()=>h.evaluate(async()=>{
      const h=await FGStore.read('home');
      return {state:h.status,seq:h.applied,n:h.events.length,recording:h.recording,problem:h.problem,
        web:await chrome.permissions.contains({permissions:['webNavigation']}),files:h.files,ready:!!await chrome.alarms.get('familygate-check')};
    });
    await put(await FGFlow.makePacket(parent));
    assert.equal((await invoke('activate')).ok,true);
    const state=await current();
    assert.equal(state.problem,'');assert.equal(state.web,true);assert.equal(state.recording,true);assert.equal(state.ready,true);
    assert.equal(state.seq,1);
    await FGFlow.receiveReport(parent,await report());
    assert(FGFlow.confirmed(parent));
    ok('FileSystemDirectoryHandle round trip and encrypted receiver status');
    const rules=await h.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules());
    const matrix=[
      ['https://www.bilibili.com/video/BVsample','allow'],['https://www.bilibili.com/?from=home','block'],
      ['https://live.bilibili.com/','block'],['https://www.bilibili.com.evil.example/','block'],
      ['https://search.bilibili.com/all','allow'],['https://login.school.example/class','allow'],
      ['https://live.school.example/','block'],['https://school.example:9443/','block'],
      ['http://localhost:33245/learn/lesson','allow'],['http://localhost:6565/learning','block'],
      ['https://unknown.example/','block'],[origin+'/course/intro?demo=1','allow'],[origin+'/course/intro2','block']
    ];
    if(state.files)matrix.push(['file:///D:/Classes/%E7%BB%83%E4%B9%A0/page.html','allow'],['file:///D:/Classes/unlisted/page.html','block']);
    for(const [url,want] of matrix){
      const winner=await outcome(h,url);
      assert.equal(winner.length,1,'single outcome '+url);
      assert.equal(rules.find(x=>x.id===winner[0]).action.type,want,'Chrome outcome '+url);
      assert.equal(FG.decide(draft,url).allowed,want==='allow','preview '+url);
    }
    ok('browser parity for '+matrix.length+' domain, path, port and file cases');
    const childTab=await context.newPage();
    await childTab.goto(origin+'/course/intro');
    assert.equal(await childTab.title(),'My class');
    assert.equal(allowedHits,1);
    await childTab.evaluate(()=>history.pushState({},'', '/course/restricted'));
    await childTab.waitForURL(base+'notice.html',{timeout:6000});
    await check(childTab,'h1','暂时没开放');
    ok('real allowed HTTP lesson and an in-document jump to a blocked route');
    const blocked=async u=>{
      const result=await childTab.goto(u,{timeout:5500}).then(()=>false,ex=>ex.message.includes('ERR_BLOCKED_BY_CLIENT'));
      assert.equal(result,true,'browser should block the synthetic test page');
    };
    await blocked('https://unknown.example/hidden-course?query=synthetic#demo');
    await waitForLocalState(h,async()=> (await FGStore.read('home')).events.some(e=>e.host==='unknown.example'));
    await blocked('https://unknown.example/second-visit');
    await blocked('https://live.school.example/lesson');
    await waitForLocalState(h,async()=>{
      const rows=(await FGStore.read('home')).events;
      return rows.some(x=>x.host==='live.school.example'&&x.code==='deny')&&
        rows.filter(x=>x.host==='unknown.example').reduce((n,x)=>n+x.count,0)===2;
    });
    await invoke();
    const status=await FGFlow.receiveReport(parent,await report());
    assert.equal(status.events.find(x=>x.host==='live.school.example').code,'deny');
    const events=status.events.filter(x=>x.host==='unknown.example');
    assert.equal(events.reduce((n,x)=>n+x.count,0),2);
    assert(!/hidden-course|query|second-visit|lesson/.test(JSON.stringify(status.events)));
    assert.deepEqual(Object.keys(events[0]).sort(),['at','code','count','host']);
    ok('real browser blocked navigation, hourly aggregation and no paths or queries');
    const before=await h.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules());
    parent.draft.share=false;
    parent.draft.groups.at(-1).schedule={work:'-',rest:'-'};
    const v2=await FGFlow.makePacket(parent);
    const bad={...v2,seq:v2.seq+100};
    await put(bad);
    assert.equal((await invoke()).ok,false);
    assert.equal((await current()).seq,1);
    assert.deepEqual(await h.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules()),before);
    ok('reject tampered updates without losing active rules');
    await put(v2);
    await h.reload();
    await waitForLocalState(h,async()=>(await FGStore.read('home')).applied===2,9000);
    const after=await current();
    assert.equal(after.recording,false);assert.equal(after.n,0);
    await blocked('https://login.school.example/after-hours');
    await invoke();
    const stopped=await FGFlow.receiveReport(parent,await report());
    assert.equal(stopped.applied,2);
    assert.equal(stopped.recording,false);
    assert.equal(stopped.events.length,0);
    ok('clock restriction in actual browser, opt-out and clearing the summary');
    // Exercise the deployed timer at its actual interval, with the receiver tab closed.
    parent.draft.groups.at(-1).schedule=null;
    const v3=await FGFlow.makePacket(parent);
    await put(v3);
    assert.equal((await current()).seq,2);
    await h.close();
    const observed=await context.newPage();
    await observed.goto(base+'assets/icon48.png');

    // No receiver UI is used from here. Only the worker's own alarm can consume v3.
    const txStart=Date.now();
    let done=false;
    while(Date.now()-txStart<96000){
      const version=await observed.evaluate(async()=>{
        const connection=await new Promise((yes,no)=>{const r=indexedDB.open('FamilyGate-1',1);r.onsuccess=()=>yes(r.result);r.onerror=no;});
        const result=await new Promise((yes,no)=>{const r=connection.transaction('state').objectStore('state').get('home');r.onsuccess=()=>yes(r.result);r.onerror=no;});
        connection.close();
        return result.applied;
      });
      if(version===3){done=true;break;}
      await new Promise(resolve=>setTimeout(resolve,1700));
    }
    assert(done,'background delivery did not complete');
    console.log('PASS automatic check with receiver page closed in '+Math.round((Date.now()-txStart)/1000)+'s');
    assert.deepEqual(pageErrors,[]);
  }catch(err){
    if(browser&&!browser.page.isClosed()){
      console.log('state at error',await browser.page.evaluate(async()=>{
        const h=await FGStore.read('home');
        return {active:h?.status,version:h?.applied,events:h?.events?.length,notice:h?.problem};
      }).catch(()=>null));
    }
    throw err;
  }finally{
    if(server)server.closeAllConnections();
    await browser?.context.close();
    if(server)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
    if(path.dirname(folder)===os.tmpdir()&&path.basename(folder).startsWith('FG-isolated-test-'))fs.rmSync(folder,{recursive:true,force:true});
  }
}
