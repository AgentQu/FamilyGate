'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
for(const f of ['suffixes','engine','wire','flow','catalog','trial'])require('../app/lib/'+f+'.js');
const E=FG,W=FGWire,F=FGFlow,C=FGCatalog;
const time=(day,hour,minute=0)=>new Date(2027,2,day,hour,minute);
const single=(rule,other=[])=>({v:1,share:true,inside:true,groups:[E.group('测试',[rule,...other])]});
const unchanged=obj=>structuredClone(obj);
const demo=()=>C.demo();
const guard=(title,fn)=>test(title,fn);
const one='https://school.example/';
const now=Date.UTC(2027,2,1,12,0,0);
for(const [hostname,root] of [
  ['www.school.example','school.example'],['www.college.ac.uk','college.ac.uk'],['library.example.com.cn','example.com.cn'],
  ['docs.unit.github.io','unit.github.io'],['github.io',''],['com.cn',''],['co.uk',''],['com',''],
  ['a.x.ck','a.x.ck'],['www.ck','www.ck'],['a.www.ck','www.ck'],['xn--bcher-kva.de','xn--bcher-kva.de']
])test('public suffix '+hostname,()=>assert.equal(E.siteBase(hostname),root));
for(const input of ['','*','*.example.org','https://*','*://example.org','data:text/plain,sample',
  'javascript:void(0)','https://example.org@other.example/','https://example.org:99999/','https://example.org:0/',
  'http://127.1/', 'https://192.168.1.2','http://169.254.169.254','http://[::1]','http://intranet',
  'http://printer.local','github.io','com.cn','https://example.org\\@other.example','https://example.example\u202e.org',
  'file://other.example/share','\\\\share\\lessons','https://user%40example.org','chrome://policy','http://school.example/a\u0001']) {
  test('reject unsupported or ambiguous address '+JSON.stringify(input),()=>assert.throws(()=>E.address(input)));
}
guard('strip fragments and query for all web paths',()=>{
  assert.deepEqual(E.address('https://SCHOOL.example/learn/?private=not-kept#part','prefix'),{url:one+'learn/',scope:'prefix'});
  assert.deepEqual(E.address('https://SCHOOL.example/learn/?x=1#part','host'),{url:one,scope:'host'});
  assert(!JSON.stringify(C.previewGroup('school.example/class/?q=private#hidden')).includes('private'));
});
guard('IDNA canonicalization',()=>assert.equal(E.address('bücher.de').url,'https://xn--bcher-kva.de/'));
guard('no suffix confusion',()=>{
  const p=single(E.rule('school.example','tree'));
  for(const addr of ['https://a.school.example/','school.example','video.learn.school.example/math'])assert(E.decide(p,addr).allowed,addr);
  for(const addr of ['school.example.evil.example','not-school.example','school.example:444','http://school.example/','https://school.example@evil.example/'])assert(!E.decide(p,addr).allowed,addr);
});
guard('exact host and exact protocol',()=>{
  const p=single(E.rule('school.example','host'));
  assert(E.decide(p,'school.example:443/').allowed);
  assert(!E.decide(p,'shop.school.example/').allowed);
  assert(!E.decide(p,'http://school.example').allowed);
});
guard('custom canonical port',()=>{
  const p=single(E.rule('school.example:8443','host'));
  assert(E.decide(p,'school.example:8443/p').allowed);
  assert(!E.decide(p,'school.example/p').allowed);
});
guard('host and path are separate, case-sensitive path',()=>{
  const p=single(E.rule(one+'Class/','prefix'));
  for(const x of ['Class/','Class/lesson?q=hello','Class/math#foo'])assert(E.decide(p,one+x).allowed);
  for(const x of ['Class','class/','Classroom/','Class/../admin','Class/%2E%2E/logout'])assert(!E.decide(p,one+x).allowed,x);
});
guard('root only ignores query but not child pages',()=>{
  const p=single(E.rule(one,'root'));
  assert(E.decide(p,one+'?new=1').allowed);assert(!E.decide(p,one+'learn').allowed);
});
guard('literal regex punctuation cannot widen',()=>{
  const p=single(E.rule(one+'v1.2/(course)+/','prefix'));
  assert(E.decide(p,one+'v1.2/(course)+/math').allowed);
  assert(!E.decide(p,one+'v1x2/course/math').allowed);
});
guard('loopback fixed and variable port',()=>{
  const fixed=single(E.rule('localhost:8111/learn/','prefix'));
  assert(E.decide(fixed,'http://localhost:8111/learn/a').allowed);
  assert(!E.decide(fixed,'http://localhost:8222/learn/a').allowed);
  const variable=single(E.rule('127.0.0.1:8111/return/','loop'));
  assert(E.decide(variable,'http://127.0.0.1:34444/return/a').allowed);
  for(const u of ['http://localhost:34444/return/a','http://127.0.0.1:34444/other','http://127.0.0.1.evil.example:34444/return/'])assert(!E.decide(variable,u).allowed);
  assert.throws(()=>E.rule('localhost:8000','loop'));
  assert.throws(()=>E.rule('school.example/path','loop'));
});
guard('file paths include non-ASCII without allowing whole disk',()=>{
  const r=E.rule('D:\\Classes\\数学 题\\','file');
  const p=single(r);
  assert(E.decide(p,'file:///D:/Classes/%E6%95%B0%E5%AD%A6%20%E9%A2%98/lesson.html').allowed);
  assert(!E.decide(p,'D:\\Classes\\别的\\page.html').allowed);
  assert.equal(E.compile(p,new Date(),false).length,1);
  for(const input of ['file:///D:/','D:/Users/','D:/Windows','D:/Program Files','D:/school/../private','D:/con/','D:/notes:file','file://server/dir/'])assert.throws(()=>E.rule(input,'file'),input);
});
guard('reject risky path patterns before saving',()=>{
  for(const suffix of ['..','lesson/../','%2F/','%2e%2e/','%252f/','%00','*','invite/some','session/v','x'.repeat(45),'lesson//a','%5c','course/%23fragment'])assert.throws(()=>E.rule(one+suffix,'prefix'),suffix);
});
guard('deny beats a broad allow, an off entry just abstains',()=>{
  const p=single(E.rule('example.org','tree'),[E.rule('live.example.org','host','直播','deny')]);
  assert.equal(E.decide(p,'live.example.org').code,'deny');
  assert(E.conflicts(p).length>0);
  p.groups[0].rules[1].state='off';
  assert(E.decide(p,'live.example.org').allowed);
  assert.equal(E.compile(p).length,2);
});
guard('pause and time closure override separate allowing group',()=>{
  const p=single(E.rule(one,'tree'));
  p.groups.push(E.group('其他组',[E.rule('www.school.example','host')],false));
  assert.equal(E.decide(p,'www.school.example').code,'paused');
  p.groups[1].enabled=true;p.groups[1].schedule={work:'-',rest:'-'};
  assert.equal(E.decide(p,'www.school.example').code,'clock');
});
guard('schedule boundaries, weekdays and weekend',()=>{
  const plan={work:'17:00-20:00',rest:'*'};
  assert(!E.active(plan,time(1,16,59)));assert(E.active(plan,time(1,17,0)));
  assert(E.active(plan,time(1,19,59)));assert(!E.active(plan,time(1,20,0)));
  assert(E.active(plan,time(6,2)));assert(E.active(plan,time(7,23)));
  assert(E.active(null,time(1,0)));
});
guard('overnight uses previous day plan',()=>{
  const plan={work:'21:00-01:00',rest:'-'};
  assert(E.active(plan,time(5,21)));assert(E.active(plan,time(6,0,59)));assert(!E.active(plan,time(6,1)));assert(!E.active(plan,time(8,0,59)));
});
guard('all example groups default to full day',()=>{
  for(const recipe of C.recipes) {
    const prepared=C.previewGroup(recipe.hosts[0]);
    assert.equal(prepared.group.schedule,null);
    E.validate({...E.empty(),groups:[prepared.group]});
  }
});
guard('unknown domain suggestions are unselected by default',()=>{
  const a=C.previewGroup('library.example');
  assert.equal(a.group.rules.filter(r=>r.state==='allow').length,1);
  assert(a.group.rules.some(r=>r.url.startsWith('https://login.')&&r.state==='off'));
  assert(a.group.rules.some(r=>r.scope==='tree'&&r.state==='off'));
  const b=C.previewGroup('bilibili.com.impostor.example');
  assert.equal(b.recipe,'');
});
guard('known platform catalog allows video and denies feed independently',()=>{
  const p=demo();
  assert(E.decide(p,'www.bilibili.com/video/example').allowed);
  assert(E.decide(p,'search.bilibili.com').allowed);
  assert.equal(E.decide(p,'www.bilibili.com').code,'deny');
  assert.equal(E.decide(p,'live.bilibili.com').code,'deny');
  assert(!E.decide(p,'www.bilibili.com/popular/').allowed);
  assert.equal(E.decide(p,'www.douyin.com').code,'video');
  assert.equal(E.decide(p,'unlisted.example').code,'unknown');
});
for(const [name,callback] of [
  ['extra field',p=>p.other=1],['site type',p=>p.groups[0].rules[0].scope='regex'],
  ['state',p=>p.groups[0].rules[0].state='run'],['unsupported payload',p=>p.groups[0].command='invalid'],
  ['duplicate',p=>p.groups.push(p.groups[0])],['duplicate rule',p=>p.groups[0].rules.push(p.groups[0].rules[0])],
  ['invalid schedule',p=>p.groups[0].schedule={work:'24:01-07:00',rest:'-'}],
  ['same times',p=>p.groups[0].schedule={work:'02:00-02:00',rest:'*'}],
  ['label HTML',p=>p.groups[0].name='<b>group</b>'],['query retained',p=>p.groups[0].rules[0].url+='?q=unused'],
  ['unbounded list',p=>p.groups[0].rules=Array.from({length:221},(_,n)=>E.rule('s'+n+'.example'))]
])guard('policy schema refuses '+name,()=>{const p=demo();callback(p);assert.throws(()=>E.validate(p));});
guard('event summary is minimal, grouped, expires, and never ingests allowed pages',()=>{
  const p=demo();
  let events=[];
  for(const value of ['www.bilibili.com/video/lesson','http://localhost:9091/','file:///D:/learn/','chrome://settings'])events=E.record(events,p,value,now);
  assert.equal(events.length,0);
  events=E.record(events,p,'blocked.example/personal/path?secret=not-stored',now);
  events=E.record(events,p,'blocked.example/other',now+30000);
  assert.deepEqual(events,[{host:'blocked.example',at:now,count:2,code:'unknown'}]);
  assert.equal(E.prune(events,now+E.week-1).length,1);assert.equal(E.prune(events,now+E.week).length,0);
  p.share=false;assert.deepEqual(E.record(events,p,'blocked.example',now),[]);
});
guard('minimize hostnames containing large identifiers',()=>{
  const a=E.record([],demo(),'https://'+('x'.repeat(47))+'.example/lesson',now);
  assert.equal(a[0].host,'已隐藏');
});
guard('untrusted event records cannot carry arbitrary body or paths',()=>{
  const base={at:now,code:'unknown',count:1,host:'blocked.example'};
  for(const mod of [{text:'secret'},{host:'blocked.example/a'},{count:1000},{code:'other'},{at:now+3}])
    assert.throws(()=>E.validEvents([{...base,...mod}],now));
});
guard('event caps',()=>{
  const p=demo();
  let events=[];
  for(let i=0;i<280;i++)events=E.record(events,p,'s'+i+'.example/',now);
  assert.equal(events.length,240);
  events[0].count=999;events=E.record(events,p,events[0].host,now);
  assert.equal(events[0].count,999);
});
guard('compiled rule priorities agree with preview for a cross-product of inputs and times',()=>{
  const p=demo();
  p.groups[0].schedule={work:'16:00-18:00',rest:'*'};
  p.groups.push(E.group('其他',[E.rule('bilibili.com','tree'),E.rule('api.bilibili.com','host','接口','deny')]));
  for(const when of [time(1,11),time(1,17),time(6,18)]){
    const compiled=E.compile(p,when).sort((a,b)=>b.priority-a.priority);
    for(const host of ['www.bilibili.com','api.bilibili.com','live.bilibili.com','scratch.mit.edu','unlisted.example'])
      for(const suffix of ['/','/video/foo','/foo','/projects/example/','/discuss/'])
        for(const scheme of ['https','http']){
          const input=scheme+'://'+host+suffix;
          const winner=compiled.find(r=>new RegExp(r.condition.regexFilter).test(input));
          assert.equal(winner.action.type==='allow',E.decide(p,input,when).allowed,input);
        }
  }
});

guard('only one page never includes siblings, children or lookalike names',()=>{
  const p=single(E.rule(one+'course/intro','page'));
  for(const tail of ['','?language=en','#chapter'])assert(E.decide(p,one+'course/intro'+tail).allowed);
  for(const tail of ['2','/','/extra'])assert.equal(E.decide(p,one+'course/intro'+tail).allowed,false);
  const suggested=C.previewGroup('school.example/course/intro');
  assert.equal(suggested.group.rules.find(r=>r.state==='allow').scope,'page');
});
guard('no optional data without informed consent',async()=>{
  const h=await F.startHome(),p=await F.startParent(h.invite,'Test',null,demo());
  await F.finishLink(h,p.link,await W.pairingCode(h.me.pub,p.me.pub));
  await F.stage(h,await F.makePacket(p));
  await F.enforce(h,async()=>({recording:true,inside:true}));
  assert.equal(h.recording,false);assert.equal(h.inside,false);
});
async function pair(){
  const h=await F.startHome(),p=await F.startParent(h.invite,'测试',null,demo());
  await F.finishLink(h,p.link,await W.pairingCode(h.me.pub,p.me.pub),true,true);
  return {h,p};
}
const install=async()=>({files:false,recording:true,inside:true});
guard('invite and link signatures, origin, device id, expiry and out-of-band verification',async()=>{
  const h=await F.startHome();
  assert.equal(h.me.sign.extractable,false);assert.equal(h.me.box.extractable,false);
  const p=await F.startParent(h.invite,'家长');
  await assert.rejects(()=>F.finishLink(h,p.link,'not the displayed value'));
  assert.equal(h.peer,null);
  await assert.rejects(()=>W.readHello(p.link,'0'.repeat(32)));
  await assert.rejects(()=>W.readHello({...p.link,at:Date.now()-30},h.me.pub.id));
  await assert.rejects(()=>W.readHello(h.invite,'',Date.now()+172801000));
  await assert.rejects(()=>W.readHello({...h.invite,extra:true}));
  const id=await W.pairingCode(h.me.pub,p.me.pub);
  await F.finishLink(h,p.link,id.toLowerCase().replaceAll(' ',''));
  assert.equal(h.peer.id,p.me.pub.id);
  await assert.rejects(()=>F.finishLink(h,p.link,id));
});
guard('no addresses, schedules, raw domain summaries or private keys in transport',async()=>{
  const {h,p}=await pair();
  const m=await F.makePacket(p);
  const payload=JSON.stringify(m);
  assert(!/bilibili|modrinth|scratch|privateKey|credential|groups|schedule|invite/.test(payload));
  await F.stage(h,m);await F.enforce(h,install);
  h.events=E.record(h.events,h.policy,'mysample.example/draft?input=demo');
  const report=await F.receipt(h);
  assert(!/mysample|draft|input|demo|events|host/.test(JSON.stringify(report).replace(/"cipher":"[^"]+"/,'"cipher":""').replace(/"proof":"[^"]+"/,'"proof":""')));
  assert(!JSON.stringify(report).includes('mysample.example'));
  await F.receiveReport(p,report);
  assert(F.confirmed(p));assert.equal(p.report.events.length,1);
  assert.equal(p.report.inside,true);
});
guard('receiver refuses older, repeated and expired versions, accepts later version after skipped delivery',async()=>{
  const {h,p}=await pair();
  const a=await F.makePacket(p);await F.makePacket(p);const c=await F.makePacket(p);
  await assert.rejects(()=>F.stage(h,a,a.at+W.ttl+1));
  await assert.rejects(()=>F.stage(h,a,a.at-301000));
  await F.stage(h,c);await F.enforce(h,install);
  await assert.rejects(()=>F.stage(h,a));await assert.rejects(()=>F.stage(h,c));
  assert.equal(h.applied,3);assert.equal(h.pending,null);
});
guard('wrong recipient, altered packet or receipt never marks policy as confirmed',async()=>{
  const {h,p}=await pair();const other=await pair();
  const m=await F.makePacket(p);
  await assert.rejects(()=>F.stage(other.h,m));
  for(const change of [{seq:77},{iv:m.iv.slice(1)},{cipher:'QQ=='},{from:other.p.me.pub.id},{kind:'report'},{extra:1}])
    await assert.rejects(()=>F.stage(h,{...m,...change}));
  assert.equal(h.applied,0);assert.equal(F.confirmed(p),false);
  await F.stage(h,m);await F.enforce(h,install);
  const ack=await F.receipt(h);
  await assert.rejects(()=>F.receiveReport(other.p,ack));
  await assert.rejects(()=>F.receiveReport(p,{...ack,seq:ack.seq+2}));
  assert.equal(F.confirmed(p),false);
  await F.receiveReport(p,ack);assert(F.confirmed(p));
  await assert.rejects(()=>F.receiveReport(p,ack));
  const bad={applied:1,at:Date.now(),state:'active',hash:'0'.repeat(64),events:[],recording:false,files:false,inside:false};
  const conflict=await W.seal(h.me,p.me.pub,'report',2,bad);
  await assert.rejects(()=>F.receiveReport(p,conflict));
});
guard('recipient rechecks declarative model and rejects unrecognized operations',async()=>{
  const {h,p}=await pair();
  for(const v of [{action:'program',policy:null},{action:'apply',policy:{...demo(),command:'x'}},{action:'release',policy:demo()}])
    await assert.rejects(()=>W.seal(p.me,h.me.pub,'policy',1,v));
  p.draft=E.empty();await assert.rejects(()=>F.makePacket(p));
});
guard('failure to install preserves previous receipt, prepared update can be retried',async()=>{
  const {h,p}=await pair();
  await F.stage(h,await F.makePacket(p));await F.enforce(h,install);
  const v1=unchanged(h.policy);
  p.draft.groups[0].enabled=false;
  await F.stage(h,await F.makePacket(p));
  await assert.rejects(()=>F.enforce(h,async()=>{throw Error('simulated failure');}));
  assert.deepEqual(h.policy,v1);assert.equal(h.applied,1);assert.equal(h.pending.seq,2);
  await F.enforce(h,install);
  assert.equal(h.applied,2);assert.equal(h.pending,null);
  assert.deepEqual(p.history[0].policy,v1);
});
guard('release clears records, requires the paired device and rejects further updates',async()=>{
  const {h,p}=await pair();
  await F.stage(h,await F.makePacket(p));await F.enforce(h,install);
  h.events=E.record([],h.policy,'blocked.example/path');
  const m=await F.makePacket(p,true);await F.stage(h,m);
  await F.enforce(h,async next=>{assert.equal(next,null);return {recording:false,files:false};});
  assert.deepEqual(h.events,[]);assert.equal(h.status,'released');
  await F.receiveReport(p,await F.receipt(h));assert.equal(p.report.state,'released');
  await assert.rejects(()=>F.stage(h,m));await assert.rejects(()=>F.makePacket(p));
});
guard('history is bounded and independent from subsequent edits',async()=>{
  const {p}=await pair();
  for(let i=1;i<=13;i++){p.draft.groups[0].name='阶段 '+i;await F.makePacket(p);}
  assert.equal(p.history.length,10);assert.equal(p.history[0].seq,12);
  assert.equal(p.history.at(-1).seq,3);
  p.draft.groups[0].name='新阶段';
  assert.equal(p.sent.policy.groups[0].name,'阶段 13');
});
guard('demo reports are chronological, synthetic and exercise both consent states',async()=>{
  const p=demo();
  const result=await FGTrial.rehearse(p);
  assert.equal(result.checks,5);
  assert.equal(result.report.events.find(x=>x.host==='unlisted.example').count,3);
  assert(result.report.events.length>=5);
  p.share=false;
  assert.equal((await FGTrial.rehearse(p)).report.events.length,0);
});
guard('manifest requests no browsing history, host-wide access, cookies, native bridge or external scripts',()=>{
  const m=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../app/manifest.json'),'utf8'));
  assert.equal(m.manifest_version,3);
  assert.deepEqual(m.permissions,['declarativeNetRequest','alarms']);
  assert.deepEqual(m.optional_permissions,['webNavigation']);
  for(const k of ['content_scripts','host_permissions','externally_connectable','web_accessible_resources'])assert(!(k in m));
  assert.match(m.content_security_policy.extension_pages,/connect-src 'none'/);
});

require('../app/lib/import.js');
guard('legacy conversion recognizes precise entries, deduplicates and skips ambiguous or internal pages',()=>{
  const data='\uFEFFhttps://.library.example\r\nhttps://.school.example/lessons/\nhttps://.library.example\nchrome://policy\n*\nhttps://unbounded.example\nhttps://.x.example/path?q=omitted';
  const r=FGImport.legacyLines(data);
  assert.equal(r.rules.length,2);
  assert.equal(r.rules[1].scope,'prefix');
  assert.equal(r.duplicates,1);
  assert.deepEqual(r.skipped,[4,5,6,7]);
});
guard('templates contain no pairing or local settings, keep destination privacy choices',()=>{
  const p=demo();
  p.groups[0].rules.push(E.rule('http://localhost:4100/test/','loop'),E.rule('D:/Public/Lessons/','file'));
  const t=FGImport.template(p);
  assert.notEqual(t.groups[0].id,p.groups[0].id);
  const raw=JSON.stringify(t);
  assert(!/share|events|localhost|file:|inside|token|receipt/.test(raw));
  const q=FGImport.readTemplate(raw,{...E.empty(),share:false,inside:false});
  assert.equal(q.share,false);assert.equal(q.inside,false);
  t.groups[0].rules.push(E.rule('file:///D:/Tmp/','file'));
  assert.throws(()=>FGImport.readTemplate(JSON.stringify(t),E.empty()));
  assert.throws(()=>FGImport.readTemplate(JSON.stringify({...t,extra:true}),E.empty()));
});
guard('navigation guard and reporting are separate consents',async()=>{
  for(const [share,inside,consent,guard] of [[true,true,false,true],[false,true,true,true],[true,false,true,true],[true,true,true,false]]){
    const {h,p}=await pair();h.consent=consent;h.insideConsent=guard;
    p.draft.share=share;p.draft.inside=inside;
    await F.stage(h,await F.makePacket(p));await F.enforce(h,install);
    assert.equal(h.recording,share&&consent);assert.equal(h.inside,inside&&guard);
  }
});
guard('key and policy packet sizes stay bounded',async()=>{
  const p=demo();
  const body=JSON.stringify(p);
  assert(body.length<74000);
  assert.throws(()=>FGImport.legacyLines('x'.repeat(90001)));
  assert.throws(()=>E.validate({...p,groups:Array.from({length:41},()=>E.group('g',[E.rule(one)]))}));
});
