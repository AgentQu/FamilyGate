/* Shared by the guardian console, the receiver service worker and the offline tests.
   Never match with a raw string prefix over a whole URL. The browser normalizes URLs
   before filtering. We compare parsed origins and only then consider a path prefix. */
(function (G) {
  'use strict';
  const suffixes = G.FG_SUFFIXES;
  if (!suffixes || suffixes.size < 5000) throw Error('缺少域名后缀表，请重新解压完整工具包。');
  const fail = text => { throw new Error(text); };
  const assert = (test, text) => { if (!test) fail(text || '规则格式不正确。'); };
  const keys = (obj, list) => !!obj && Object.getPrototypeOf(obj) === Object.prototype &&
    Object.keys(obj).length===list.split(' ').length && list.split(' ').every(k=>Object.hasOwn(obj,k));
  const token = n => Array.from(crypto.getRandomValues(new Uint8Array(n || 8)), x => x.toString(16).padStart(2, '0')).join('');
  const local = h => h === 'localhost' || h === '127.0.0.1';
  const asciiDomain = s => typeof s === 'string' && s.length <= 253 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(s);
  function siteBase(host) {
    if (!asciiDomain(host)) return '';
    const parts = host.split('.');
    let length = 1;
    for (let i = 0; i < parts.length; i++) {
      const h = parts.slice(i).join('.');
      if (suffixes.has('!' + h)) { length = parts.length - i - 1; break; }
      const wildcard = i < parts.length - 1 && suffixes.has('*.' + parts.slice(i + 1).join('.'));
      if (suffixes.has(h) || wildcard) { length = parts.length - i; break; }
    }
    return parts.length > length ? parts.slice(-length - 1).join('.') : '';
  }
  function cleanLabel(value, limit) {
    return typeof value === 'string' && value.trim() === value && value.length > 0 &&
      value.length <= limit && !/[\x00-\x1f\x7f<>\\\/?&#=%\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(value) &&
      !/[a-zA-Z0-9_-]{35,}/.test(value);
  }
  const fileLike = v => /^(?:file:|[a-z]:[\\/])/i.test(v);
  const privateBits = v => /(?:^|\/)(?:token|invite|session|reset|password|authorize-code|secret|tickets?)(?:\/|$)|[a-z0-9_~-]{36,}/i.test(v);
  function address(value, mode) {
    assert(typeof value === 'string' && value.length < 32768, '请提供简短的公开网址。');
    let s = value.trim().replace(/^"(.+)"$/, '$1');
    const win = /^[a-z]:[\\/]/i.test(s);
    if (win) assert(!/[?#%]/.test(s), '此文件路径带有特殊符号，请改选所在的文件夹。');
    s = s.split(/[?#]/,1)[0];
    assert(s && s.length < 1600 && !/[\u0000-\u001f\u007f<>"\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(s),
      '请填写网址、localhost 或具体的本地文件路径。');
    if (win) s = 'file:///' + s.replace(/\\/g,'/');
    const file = /^file:/i.test(s);
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
      const loop = /^(?:127\.0\.0\.1|localhost)(?=[:/]|$)/i.test(s);
      s = (loop ? 'http://' : 'https://') + s;
    }
    const typed = s.match(/^(https?):\/\/([^/]+)(\/.*)?$/i);
    assert((typed && !/[\s@%\\*]/.test(typed[2])) || (file && /^file:\/\/\/[a-z]:\//i.test(s)),
      '仅支持普通 HTTP、HTTPS、回环地址和本机盘符。请去掉凭据和通配符。');
    assert(!/\\/.test(s), '请使用正斜杠。');
    let u;
    try { u = new URL(s); } catch (_) { fail('网址或端口格式不正确。'); }
    const h = u.hostname;
    assert(!u.username && !u.password && u.port !== '0', '不接受登录凭据或无效端口。');
    if (!file) {
      if (local(h)) assert(typed[2].toLowerCase().split(':')[0] === h, '仅支持 localhost 或 127.0.0.1。');
      else assert(siteBase(h) && !/\.(?:internal|localhost|local|lan|home|onion)$/.test(h),
        '请填完整网站域名。不能整组开放公共后缀、局域网或裸 IP。');
    }
    const scope = mode || (file ? 'file' : 'host');
    assert(['host','root','page','prefix','tree','loop','file'].includes(scope), '请选择有效的开放范围。');
    assert((scope === 'file') === file, '本地文件请使用“文件或文件夹”。');
    if (scope === 'tree') assert(!local(h) && !u.port && u.protocol === 'https:', '子域组合仅支持普通 HTTPS 域名。');
    if (scope === 'loop') assert(local(h), '变化端口仅支持本机回环地址。');
    if (['file','page','prefix','loop'].includes(scope)) {
      const path = file ? s.slice(8) : typed[3] || '/';
      assert(!/(?:^|\/)\.{1,2}(?:\/|$)|\/\/|%(?:2f|5c|2e|25|00)|[\*@]/i.test(path),
        '路径里不能有父目录、多层编码、通配符或特殊跳转。');
      let decoded = '';
      try { decoded = decodeURIComponent(path); } catch (_) { fail('请检查路径的编码。'); }
      assert(!/[\x00-\x1f\x7f?#<>|"\\\u202a-\u202e\u2066-\u2069]/.test(decoded) && !privateBits(decoded),
        '请移除私人标识，只留公开路径。');
      assert(u.pathname.length > 1 && u.pathname.length <= 320, '需要简短的具体路径，例如 /learn/。');
      if (file) {
        assert(!u.hostname && /^\/[a-z]:\/.+/i.test(u.pathname) &&
          !/^[a-z]:\/(?:windows|users|programdata|program files(?: \(x86\))?)\/?$/i.test(decoded) &&
          !/(?:^|\/)(?:com[1-9]|lpt[1-9]|con|aux|prn|nul)(?:[./]|$)|[. ](?:\/|$)|:/i.test(decoded.slice(2)),
          '只选择具体的本机文件或子文件夹，不能开放整个磁盘。');
        u.pathname = '/' + u.pathname[1].toUpperCase() + u.pathname.slice(2);
      }
      if (scope === 'loop') u.port = '';
    } else u.pathname = '/';
    return {url:u.href, scope};
  }
  function rule(value, scope, label, state) {
    const a = address(value, scope);
    const r = {...a,label:(label || '自定义入口').trim(),state:state || 'allow'};
    assert(cleanLabel(r.label,32), '入口名称应在 1 至 32 个字符之间，请勿填网址或私人信息。');
    return r;
  }
  function ruleKey(r) {return r.scope + ' ' + r.url;}
  const labels = {allow:'开放',deny:'禁用',off:'未选',paused:'整组暂停',clock:'不在开放时间',unknown:'未在许可清单',video:'短视频平台',system:'浏览器内部页面',invalid:'地址不受支持',other:'其他地址'};
  const scopes = {host:'仅此主机',tree:'域名和子域',prefix:'路径前缀',root:'仅首页',page:'仅此网页',loop:'本机路径 · 端口可变',file:'本地路径前缀'};
  function display(r) {
    const u=new URL(r.url);
    if (r.scope==='file') return decodeURIComponent(u.pathname.slice(1)).replaceAll('/','\\');
    const lead = u.protocol==='https:' ? '' : 'http://';
    const path = ['host','tree'].includes(r.scope) ? '' : decodeURI(u.pathname);
    return lead + (r.scope==='tree'?'*.':'') + u.host + (r.scope==='loop'?':任意端口':'') + path;
  }
  const empty = () => ({v:1,share:true,inside:true,groups:[]});
  function group(name, rules, enabled=true) {
    return {id:token(),name,enabled,schedule:null,rules};
  }
  function dayValid(s) {
    return typeof s === 'string' && (s === '*' || s === '-' ||
      (/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(s) && s.slice(0,5)!==s.slice(6)));
  }
  function validate(p) {
    assert(keys(p,'v share inside groups') && typeof p.inside==='boolean' && p.v === 1 && typeof p.share === 'boolean' &&
      Array.isArray(p.groups) && p.groups.length <= 40,'清单版本不兼容或超过 40 组。');
    const ids=new Set();
    let n=0;
    for (const g of p.groups) {
      assert(keys(g,'id name enabled schedule rules') && typeof g.id==='string' && /^[a-f0-9]{16}$/.test(g.id) &&
        !ids.has(g.id) && cleanLabel(g.name,32) && typeof g.enabled==='boolean' &&
        Array.isArray(g.rules) && g.rules.length>0, '分组名称、编号或入口不正确。名称限 32 字，不填网址。');
      ids.add(g.id);
      assert(g.schedule===null || (keys(g.schedule,'work rest') && dayValid(g.schedule.work) && dayValid(g.schedule.rest)),
        '请分别填写上学日和周末的起止时间，开始和结束不能相同。');
      const seen=new Set();
      for (const r of g.rules) {
        assert(++n<=220, '每台设备最多设置 220 个入口。');
        assert(keys(r,'scope url label state') && cleanLabel(r.label,32) && ['allow','deny','off'].includes(r.state) &&
          typeof r.scope==='string' && address(r.url,r.scope).url===r.url && r.scope, '入口格式不正确或地址包含额外参数。');
        assert(!seen.has(ruleKey(r)), '同一组已有这个入口，请直接修改原有设置。');
        seen.add(ruleKey(r));
      }
    }
    assert(JSON.stringify(p).length<=74000,'规则总量太大，请缩短入口描述。');
    return p;
  }
  function dayPlan(s,d) {return [0,6].includes(d.getDay()) ? s.rest : s.work;}
  function active(s,now=new Date()) {
    if (!s) return true;
    const time=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
    const t=dayPlan(s,now);
    if(t==='*') return true;
    const yesterday=new Date(now); yesterday.setDate(now.getDate()-1);
    const y=dayPlan(s,yesterday);
    if (y.length===11 && y.slice(0,5)>y.slice(6) && time<y.slice(6)) return true;
    if(t==='-') return false;
    return time>=t.slice(0,5) && (t.slice(0,5)>t.slice(6) || time<t.slice(6));
  }
  function planText(s) {
    const fmt=v=>v==='*'?'全天':v==='-'?'关闭':v.replace('-',v.slice(0,5)>v.slice(6)?'–次日 ':'–');
    if(!s || s.work==='*'&&s.rest==='*')return '全天开放';
    return s.work===s.rest?'每天 '+fmt(s.work):'周一至五 '+fmt(s.work)+' · 周末 '+fmt(s.rest);
  }
  function effective(g,r,now) {
    if(r.state!=='allow')return r.state;
    if(!g.enabled)return 'paused';
    if(!active(g.schedule,now))return 'clock';
    return 'allow';
  }
  // Use only this constrained RE2-compatible subset in both Chrome and preview.
  const escape=s=>s.replace(/[\\^$.*+?()[\]{}|]/g,'\\$&');
  function expression(r) {
    const u=new URL(r.url);
    let re='^'+escape(u.protocol)+'//';
    if(r.scope==='tree')re+='([a-z0-9_-]+\\.)*';
    re+=escape(u.host);
    if(r.scope==='loop')re+='(:[0-9]{1,5})?';
    re+=escape(u.pathname);
    if(r.scope==='root'||r.scope==='page')re+='([?#]|$)';
    return re;
  }
  const priority={deny:50,paused:40,clock:30,allow:10};
  function compile(p,now=new Date(),withFiles=true) {
    validate(p);
    const types=['main_frame'];
    const list=[{id:1,priority:1,action:{type:'block'},condition:{
      regexFilter:withFiles?'^(https?|ftp|file)://':'^(https?|ftp)://',isUrlFilterCaseSensitive:true,resourceTypes:types}}];
    for(const g of p.groups)for(const r of g.rules) {
      const code=effective(g,r,now);
      if(code==='off'||(r.scope==='file'&&!withFiles))continue;
      list.push({id:list.length+1,priority:priority[code],action:{type:code==='allow'?'allow':'block'},
        condition:{regexFilter:expression(r),isUrlFilterCaseSensitive:true,resourceTypes:types}});
    }
    return list;
  }
  function shortVideo(u) {
    return /(^|\.)(douyin\.com|kuaishou\.com|tiktok\.com|ixigua\.com)$/.test(u.hostname) ||
      (/(^|\.)youtube\.com$/.test(u.hostname) && /^\/shorts(?:\/|$)/.test(u.pathname));
  }
  function normalizeVisit(input) {
    let s=String(input||'').trim();
    if(!s || s.length>16384 || /[\x00-\x1f]/.test(s))return null;
    if(/^[a-z]:[\\/]/i.test(s))s='file:///'+s.replaceAll('\\','/');
    if(!/^[a-z][a-z0-9+.-]*:\/\//i.test(s))s=(/^(?:localhost|127\.0\.0\.1)(?:[:/]|$)/i.test(s)?'http://':'https://')+s;
    try {
      const u=new URL(s);
      if(u.username || u.password)return null;
      u.search='';u.hash='';
      return u;
    }catch(_){return null;}
  }
  function decide(p,input,now=new Date()) {
    const u=normalizeVisit(input);
    if(!u)return {allowed:false,code:'invalid',host:'',matched:[]};
    const host=u.hostname;
    if(!['http:','https:','ftp:','file:'].includes(u.protocol))return {allowed:null,code:'system',host:'',matched:[]};
    const matched=[];
    for(const g of p.groups)for(const r of g.rules) {
      const code=effective(g,r,now);
      if(code!=='off' && new RegExp(expression(r)).test(u.href))matched.push({code,group:g.name,label:r.label,scope:r.scope});
    }
    matched.sort((a,b)=>priority[b.code]-priority[a.code]);
    const code=matched[0]?.code || (shortVideo(u)?'video':'unknown');
    return {allowed:code==='allow',code,host,matched};
  }
  function stats(p,now=new Date()) {
    const s={groups:p.groups.length,allow:0,blocked:0,off:0,scheduled:0,broad:0};
    for(const g of p.groups) {
      if(g.schedule)s.scheduled++;
      for(const r of g.rules) {
        const code=effective(g,r,now);
        if(code==='allow')s.allow++;
        else if(code==='off')s.off++;
        else s.blocked++;
        if(r.state==='allow' && ['loop','tree','file'].includes(r.scope))s.broad++;
      }
    }
    return s;
  }
  function conflicts(p,now=new Date()) {
    const enabled=[], denied=[], result=[];
    for(const g of p.groups)for(const r of g.rules) {
      const state=effective(g,r,now);
      if(state!=='off')(state==='allow'?enabled:denied).push({r,g});
    }
    for(const a of enabled) for (const d of denied) {
      if (new RegExp(expression(d.r)).test(a.r.url) || new RegExp(expression(a.r)).test(d.r.url)) {
        result.push(a.g.name+' · '+a.r.label+' 与 '+d.g.name+' · '+d.r.label+' 重叠，重叠处禁用');
      }
    }
    return [...new Set(result)];
  }
  const reasonNames={deny:'家长禁用',paused:'整组暂停',clock:'时段外',video:'短视频平台',unknown:'未授权网站'};
  const week=7*86400000, hour=3600000;
  function prune(events,now=Date.now()) {
    return events.filter(e=>Number.isSafeInteger(e.at)&&e.at>now-week&&e.at<=now).sort((a,b)=>b.at-a.at).slice(0,240);
  }
  function validEvents(events,now=Date.now()) {
    assert(Array.isArray(events)&&events.length<=240,'摘要数据异常。');
    for(const e of events)assert(keys(e,'at host code count') && Number.isSafeInteger(e.at) && e.at%hour===0 &&
      typeof e.host==='string' && (asciiDomain(e.host) || e.host==='已隐藏') && e.host.length<=120 &&
      Object.hasOwn(reasonNames,e.code) && Number.isInteger(e.count) && e.count>0 && e.count<=999,
      '摘要包含未获允许的字段。');
    return prune(events,now);
  }
  function record(events, p, input, now=Date.now()) {
    if(!p.share)return [];
    const d=decide(p,input,new Date(now));
    const out=prune(events,now).map(e=>({...e}));
    if(d.allowed!==false||!Object.hasOwn(reasonNames,d.code)||!d.host||local(d.host))return out;
    const host=asciiDomain(d.host)&&d.host.length<=120&&!d.host.split('.').some(x=>x.length>32||/\d{10}/.test(x))?d.host:'已隐藏';
    const at=Math.floor(now/hour)*hour;
    const prior=out.find(e=>e.host===host&&e.at===at&&e.code===d.code);
    if(prior)prior.count=Math.min(999,prior.count+1);
    else out.unshift({host,at,code:d.code,count:1});
    return out.slice(0,240);
  }
  G.FG=Object.freeze({keys,token,assert,cleanLabel,siteBase,asciiDomain,local,fileLike,rule,ruleKey,address,labels,scopes,
    empty,group,validate,active,planText,display,effective,expression,compile,normalizeVisit,decide,stats,conflicts,reasonNames,
    prune,validEvents,record,week});
})(globalThis);
