/* Synthetic trial, no network and no installation. Keep it out of the worker. */
(function(G){
  'use strict';
  const F=FGFlow;
  async function rehearse(policy) {
    const h=await F.startHome();
    const p=await F.startParent(h.invite,'模拟电脑',null,policy);
    const code=await FGWire.pairingCode(h.me.pub,p.me.pub);
    await F.finishLink(h,p.link,code,true);
    const packet=await F.makePacket(p);
    const tampered=structuredClone(packet);
    tampered.cipher=(packet.cipher[0]==='a'?'b':'a')+packet.cipher.slice(1);
    let refused=false;
    try{await F.stage(h,tampered);}catch(_){refused=true;}
    FG.assert(refused&&!h.pending,'无效数据应当被拒绝。');
    await F.stage(h,packet);
    let built=[];
    await F.enforce(h,async(next,now)=>{
      built=FG.compile(next,new Date(now));
      return {files:false,recording:true};
    });
    let replayBlocked=false;
    try{await F.stage(h,packet);}catch(_){replayBlocked=true;}
    FG.assert(replayBlocked,'重复数据应当被拒绝。');
    const samples=['https://www.douyin.com/','https://unlisted.example/','https://live.bilibili.com/','https://unlisted.example/',
      'https://www.tiktok.com/','https://sample.example/','https://unlisted.example/','https://news.example/'];
    const age=[0,1,3,1,27,28,1,86];
    if(h.recording)samples.map((v,i)=>({v,hours:age[i]})).sort((a,b)=>b.hours-a.hours).forEach(({v,hours})=>{
      h.events=FG.record(h.events,policy,v,Date.now()-hours*3600000);
    });
    const ack=await F.receipt(h);
    const report=await F.receiveReport(p,ack);
    FG.assert(F.confirmed(p),'回执核对不一致。');
    return {report,count:built.length,checks:5};
  }
  G.FGTrial=Object.freeze({rehearse});
})(globalThis);
