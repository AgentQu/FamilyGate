/* Only declarative state may cross the link. The receiver never accepts code, paths
   to configuration files, or browser rules prepared by a sender. It recompiles them. */
(function(G){
  'use strict';
  const {assert}=FG;
  const W=FGWire;
  const copy=x=>structuredClone(x);
  async function startHome(dir=null) {
    const me=await W.identity();
    return {me,dir,invite:await W.hello(me),peer:null,consent:false,insideConsent:false,inside:false,applied:0,at:0,hash:'',events:[],
      policy:null,reportSeq:0,lastReport:null,lastSeen:0,recording:false,files:false,lastOK:0,
      status:'waiting',problem:'',pending:null};
  }
  async function startParent(invite,name,dir=null,draft=FG.empty()) {
    assert(FG.cleanLabel(name,28),'设备名称用 1 至 28 个字。无需填孩子的真名。');
    const peer=await W.readHello(invite);
    const me=await W.identity();
    return {name,peer,me,dir,link:await W.hello(me,peer.id),draft:copy(FG.validate(draft)),sent:null,seq:0,reportSeq:0,
      report:null,reportAt:0,history:[],releasing:false,pending:null,lastPacket:null,rev:0};
  }
  async function finishLink(home,link,code,consent=false,inside=false) {
    assert(!home.peer && !home.policy,'已配对。请先由家长解除旧配对。');
    const peer=await W.readHello(link,home.me.pub.id);
    const exact=await W.pairingCode(home.me.pub,peer);
    assert(typeof code==='string'&&code.replace(/\s/g,'').toUpperCase()===exact.replaceAll(' ',''),
      '核对码不一致，请直接向家长核对屏幕上的 16 位配对标识。');
    home.peer=peer;home.consent=consent===true;home.insideConsent=inside===true;home.status='ready';home.lastSeen=Date.now();
  }
  async function makePacket(parent,release=false,now=Date.now()) {
    assert(!parent.releasing,'正在等待解除配对回执。');
    const payload=release?{action:'release',policy:null}:{action:'apply',policy:copy(FG.validate(parent.draft))};
    if(!release)assert(payload.policy.groups.some(g=>g.rules.some(r=>r.state==='allow')),
      '请至少添加一个开放入口，防止误发空清单。暂停已有组可临时停止该组。');
    const seq=parent.seq+1;
    const packet=await W.seal(parent.me,parent.peer,'policy',seq,payload,now);
    parent.seq=seq;
    parent.lastPacket=packet;
    parent.releasing=release;
    if(!release){
      if(parent.sent) parent.history=[parent.sent,...parent.history].slice(0,10);
      parent.sent={seq,at:now,policy:payload.policy,hash:await W.digest(payload.policy)};
    }
    return packet;
  }
  async function stage(home,m,now=Date.now()) {
    assert(home.peer&&home.status!=='released','尚未完成配对。');
    const payload=await W.open(home.me,home.peer,m,'policy',home.applied,now);
    home.pending={seq:m.seq,payload};
  }
  // Persist pending before Chrome's atomic rule replacement. On interruption,
  // replaying the identical pending message is safe and repairs local state.
  async function enforce(home,apply,now=Date.now()) {
    const pending=home.pending;
    const release=pending?.payload.action==='release';
    const next=pending?pending.payload.policy:home.policy;
    if(!pending&&!next)return;
    if(next)FG.validate(next);
    const hash=next?await W.digest(next):'';
    const features=await apply(next,now,home.consent,home.insideConsent);
    home.policy=next;
    home.recording=!!(next?.share&&home.consent&&features.recording);
    home.files=!!features.files;
    home.inside=!!(next?.inside&&home.insideConsent&&features.inside);
    home.events=home.recording?FG.prune(home.events,now):[];
    if(pending){
      home.hash=hash;home.applied=pending.seq;home.at=now;home.pending=null;
    }
    home.status=release?'released':'active';
    home.lastOK=now;
  }
  async function receipt(home,now=Date.now()) {
    assert(home.peer,'尚未配对。');
    home.events=home.recording?FG.prune(home.events,now):[];
    const body={applied:home.applied,at:home.at,state:home.status,hash:home.hash,
      recording:home.recording,files:home.files,inside:home.inside,events:home.events.map(e=>({...e}))};
    const m=await W.seal(home.me,home.peer,'report',home.reportSeq+1,body,now);
    home.reportSeq=m.seq;home.lastReport=m;
    return m;
  }
  async function receiveReport(parent,m,now=Date.now()) {
    const data=await W.open(parent.me,parent.peer,m,'report',parent.reportSeq,now);
    assert(data.applied<=parent.seq&&data.applied>=(parent.report?.applied||0),'设备版本与家长端不符，请核对配对。');
    if(data.state==='released')assert(parent.releasing&&data.applied===parent.seq,'解除回执与本次请求不符。');
    if(data.applied>0&&data.state==='active'){
      const expected=[parent.sent,...parent.history].find(x=>x?.seq===data.applied);
      if(expected)assert(data.hash===expected.hash,'回执中的清单与发出的版本不符。');
    }
    if(parent.sent?.policy.share===false)data.events=[];
    parent.reportAt=m.at;
    parent.reportSeq=m.seq;
    parent.report=data;
    return data;
  }
  function confirmed(parent) {
    const r=parent.report;
    return !!(r&&parent.sent&&!parent.releasing&&parent.seq===r.applied&&parent.seq===parent.sent.seq&&
      r.state==='active'&&r.hash===parent.sent.hash);
  }
  G.FGFlow=Object.freeze({startHome,startParent,finishLink,makePacket,stage,enforce,receipt,receiveReport,confirmed});
})(globalThis);
