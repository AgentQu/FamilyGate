/* Pair-specific, non-exportable browser keys. Data packets are encrypted and
   signed. Only the two peer public identities and a signed invitation are public.
   No code, file system commands, cookies or access credentials are exchanged. */
(function (G) {
  'use strict';
  const {keys,assert}=G.FG, subtle=crypto.subtle;
  const enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
  const utf8=x=>enc.encode(JSON.stringify(x));
  const suite={name:'ECDSA',namedCurve:'P-256'};
  const curve={name:'ECDH',namedCurve:'P-256'};
  const signing={name:'ECDSA',hash:'SHA-256'};
  const lifetime=48*3600000, ttl=7*86400000, skew=5*60000;
  const b64=a=>{
    const bytes=new Uint8Array(a);
    let result='';
    for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(result);
  };
  const bytes=(s,limit)=>{
    assert(typeof s==='string' && s.length<=limit && /^[a-zA-Z0-9+/]+={0,2}$/.test(s),'传输包格式不正确。');
    const u=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    assert(b64(u)===s,'传输包编码不正确。');
    return u;
  };
  async function digest(value) {
    const a=await subtle.digest('SHA-256',utf8(value));
    return [...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  const isId=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
  async function identity() {
    const sign=await subtle.generateKey(suite,false,['sign','verify']);
    const box=await subtle.generateKey(curve,false,['deriveBits']);
    const sig=b64(await subtle.exportKey('raw',sign.publicKey));
    const dh=b64(await subtle.exportKey('raw',box.publicKey));
    const id=(await digest(['FamilyGate-1',sig,dh])).slice(0,32);
    return {pub:{id,sig,dh},sign:sign.privateKey,box:box.privateKey};
  }
  async function checkPeer(peer) {
    assert(keys(peer,'id sig dh')&&isId(peer.id)&&bytes(peer.sig,100).length===65&&bytes(peer.dh,100).length===65,
      '配对文件不完整。');
    assert(peer.id===(await digest(['FamilyGate-1',peer.sig,peer.dh])).slice(0,32),'设备标识不符。');
    await subtle.importKey('raw',bytes(peer.dh,100),curve,false,[]);
    return subtle.importKey('raw',bytes(peer.sig,100),suite,false,['verify']);
  }
  async function sign(me,data) {
    return b64(await subtle.sign(signing,me.sign,utf8(data)));
  }
  async function verify(peer,signature,data) {
    const key=await checkPeer(peer);
    const signed=bytes(signature,100);
    assert(signed.length===64&&await subtle.verify(signing,key,signed,utf8(data)),'签名不符，已保留原有设置。');
  }
  const helloData=m=>['FamilyGate-Pair-1',m.kind,m.at,m.to,m.peer.id,m.peer.sig,m.peer.dh];
  async function hello(me,to='',at=Date.now()) {
    const m={v:1,kind:to?'link':'invite',at,to,peer:me.pub};
    return {...m,proof:await sign(me,helloData(m))};
  }
  async function readHello(m,to='',now=Date.now()) {
    assert(keys(m,'v kind at to peer proof') && m.v===1 && m.to===to && m.kind===(to?'link':'invite') &&
      Number.isSafeInteger(m.at),'这份配对文件不属于当前设备。');
    assert(m.at>=now-lifetime && m.at<=now+skew,'配对文件已过期或时钟不一致，请重新生成。');
    await verify(m.peer,m.proof,helloData(m));
    return m.peer;
  }
  async function pairingCode(home,guardian) {
    return (await digest(['FG-check-v1',home.id,guardian.id])).slice(0,16).toUpperCase().match(/.{4}/g).join(' ');
  }
  async function sessionKey(me,peer,header,use) {
    const remote=await subtle.importKey('raw',bytes(peer.dh,100),curve,false,[]);
    const secret=await subtle.deriveBits({name:'ECDH',public:remote},me.box,256);
    const material=await subtle.importKey('raw',secret,'HKDF',false,['deriveKey']);
    new Uint8Array(secret).fill(0);
    return subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:utf8(['FamilyGate-v1',header.from,header.to]),
      info:utf8(['channel',header.kind])},material,{name:'AES-GCM',length:256},false,[use]);
  }
  const aad=h=>['FG-Box-1',h.kind,h.from,h.to,h.seq,h.at,h.iv];
  const sigData=m=>[...aad(m),m.cipher];
  function validSeq(n) {return Number.isSafeInteger(n)&&n>=1&&n<Number.MAX_SAFE_INTEGER;}
  function validatePayload(kind,payload,now) {
    if(kind==='policy') {
      assert(keys(payload,'action policy') && ['apply','release'].includes(payload.action),'不是受支持的设置。');
      if(payload.action==='apply')FG.validate(payload.policy);
      else assert(payload.policy===null,'解除配对的数据无效。');
    } else {
      assert(kind==='report'&&keys(payload,'applied at state hash events recording files inside') &&
        Number.isSafeInteger(payload.applied)&&payload.applied>=0 && Number.isSafeInteger(payload.at)&&payload.at<=now+skew &&
        ['ready','active','released','check'].includes(payload.state) && typeof payload.hash==='string' &&
        (payload.hash===''||/^[0-9a-f]{64}$/.test(payload.hash))&&typeof payload.recording==='boolean' &&
        typeof payload.files==='boolean'&&typeof payload.inside==='boolean','设备回执格式异常。');
      payload.events=FG.validEvents(payload.events,now);
      assert(payload.recording||!payload.events.length,'未开启摘要。');
    }
    return payload;
  }
  async function seal(me,peer,kind,seq,payload,at=Date.now()) {
    await checkPeer(peer);
    assert(validSeq(seq)&&peer.id!==me.pub.id,'设备或版本不正确。');
    validatePayload(kind,payload,at);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const m={v:1,kind,from:me.pub.id,to:peer.id,seq,at,iv:b64(iv)};
    const key=await sessionKey(me,peer,m,'encrypt');
    const plain=utf8(payload);
    assert(plain.length<=196608,'文件太大，请减少规则。');
    m.cipher=b64(await subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8(aad(m))},key,plain));
    m.proof=await sign(me,sigData(m));
    return m;
  }
  async function open(me,peer,m,kind,last=0,now=Date.now()) {
    assert(keys(m,'v kind from to seq at iv cipher proof') && m.v===1 && m.kind===kind &&
      m.from===peer.id && m.to===me.pub.id && m.from!==m.to,'发件人、收件人或包类型不符。');
    assert(validSeq(m.seq)&&m.seq>last,'旧版本或重复版本不会应用。');
    assert(Number.isSafeInteger(m.at)&&m.at>=now-ttl&&m.at<=now+skew,'传输包已过期或两台设备的时钟不一致。');
    const iv=bytes(m.iv,20);
    assert(iv.length===12,'传输包不完整。');
    const cipher=bytes(m.cipher,265000);
    await verify(peer,m.proof,sigData(m));
    const key=await sessionKey(me,peer,m,'decrypt');
    const plaintext=await subtle.decrypt({name:'AES-GCM',iv,additionalData:utf8(aad(m))},key,cipher);
    return validatePayload(kind,JSON.parse(dec.decode(plaintext)),now);
  }
  G.FGWire=Object.freeze({identity,digest,hello,readHello,pairingCode,seal,open,ttl});
})(globalThis);
