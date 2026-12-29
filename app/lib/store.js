/* One database per extension origin. The standalone file preview never pairs. */
(function(G){
  'use strict';
  const files=Object.freeze({invite:'fg-home.fg',link:'fg-pair.fg',policy:'fg-policy.fg',report:'fg-report.fg'});
  const {assert}=FG;
  const inExtension=typeof chrome!=='undefined' && !!chrome.runtime?.id && location.protocol==='chrome-extension:';
  function openDB() {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(inExtension?'FamilyGate-1':'FamilyGate-preview-1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('state');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(Error('浏览器不允许保存在本机。请检查站点数据权限。'));
    });
  }
  async function db(mode,key,value) {
    const conn=await openDB();
    try {
      return await new Promise((resolve,reject)=>{
        const tx=conn.transaction('state',mode==='read'?'readonly':'readwrite');
        const store=tx.objectStore('state');
        const req=mode==='read'?store.get(key):mode==='drop'?store.delete(key):store.put(value,key);
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(Error('本机保存失败，未确认此次修改。请检查磁盘空间或浏览器本地存储。'));
        tx.onerror=tx.onabort;
      });
    } finally {conn.close();}
  }
  const read=k=>db('read',k);
  const write=(k,v)=>db('write',k,v);
  const drop=k=>db('drop',k);
  const lock=(k,fn)=>navigator.locks.request('fg1-'+k,{mode:'exclusive'},fn);
  const realCheck=()=>assert(inExtension,'当前是离线试用。请在扩展内配对，私钥只保存在隔离的扩展空间。');
  async function directory() {
    realCheck();
    assert(typeof showDirectoryPicker==='function','浏览器不支持选择同步目录。请改用手动传递。');
    return showDirectoryPicker({id:'familygate',mode:'readwrite'});
  }
  async function access(handle,request=false) {
    if(!handle)return false;
    try {
      const opts={mode:'readwrite'};
      if(await handle.queryPermission(opts)==='granted')return true;
      return request && (await handle.requestPermission(opts))==='granted';
    }catch(_){return false;}
  }
  async function parseFile(file) {
    assert(file && file.size<=280000 && file.size>=2,'文件不完整或超出大小限制。');
    let obj;
    try {obj=JSON.parse(await file.text());}catch(_){throw Error('请使用晴窗生成的 .fg 文件。');}
    assert(obj&&typeof obj==='object'&&!Array.isArray(obj),'文件格式错误。');
    return obj;
  }
  async function getPacket(dir,type) {
    assert(Object.hasOwn(files,type),'未知文件种类。');
    assert(await access(dir),'同步目录不可用。请在设备页重新授权，或改用手动传递。');
    let h;
    try {h=await dir.getFileHandle(files[type]);}
    catch(err){if(err.name==='NotFoundError')return null; throw err;}
    return parseFile(await h.getFile());
  }
  async function putPacket(dir,type,m) {
    assert(Object.hasOwn(files,type)&&m.kind===type,'文件类型不正确。');
    assert(await access(dir),'同步目录不可写，请在设备页重新授权。');
    const player=await dir.getFileHandle(files[type],{create:true});
    const writer=await player.createWritable({keepExistingData:false});
    try {await writer.write(JSON.stringify(m));await writer.close();}
    catch(err){try{await writer.abort();}catch(_){}throw err;}
  }
  async function fresh(dir) {
    for(const k of Object.keys(files)){
      if(await getPacket(dir,k))throw Error('这个文件夹已有配对资料。每台设备请用单独的新文件夹。');
    }
  }
  function download(m) {
    assert(m && Object.hasOwn(files,m.kind),'还没有可导出的资料。');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(m)],{type:'application/octet-stream'}));
    a.download=files[m.kind];
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function pick() {
    return new Promise((resolve,reject)=>{
      const input=document.createElement('input');
      input.type='file';input.accept='.fg';
      input.onchange=()=>parseFile(input.files[0]).then(resolve,reject);
      input.oncancel=()=>reject(new DOMException('取消','AbortError'));
      input.click();
    });
  }
  function userError(e) {
    if(e?.name==='AbortError')return '';
    if(e?.name==='Error'&&typeof e.message==='string'&&/[\u4e00-\u9fa5]/.test(e.message) && e.message.length<180)return e.message;
    if(e?.name==='NotAllowedError'||e?.name==='SecurityError')return '未获目录访问权限，请重新选择专用文件夹，或改用手动模式。';
    return '操作未完成。请核对两台设备的配对、文件完整性、空间和时间。';
  }
  G.FGStore=Object.freeze({files,inExtension,read,write,drop,lock,realCheck,directory,access,parseFile,getPacket,putPacket,
    fresh,download,pick,userError});
})(globalThis);
