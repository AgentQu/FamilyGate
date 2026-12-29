(function(G) {
  'use strict';
  const paths={
    window:'M3 4h18v16H3zM3 9h18M8 9v11',
    shield:'M12 2.5 21 6v5c0 5-3.3 8.6-9 11-5.7-2.4-9-6-9-11V6z M8 12l3 3 5-6',
    globe:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2c5.5 6 5.5 14 0 20-5.5-6-5.5-14 0-20Z',
    time:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 6v6l4 2',
    records:'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4',
    monitor:'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM12 17v4M8 21h8',
    devices:'M15 17H4q-2 0-2-2V5q0-2 2-2h12q2 0 2 2v2M9 17v4M6 21h6M16 9h5q1 0 1 1v10q0 1-1 1h-5q-1 0-1-1V10q0-1 1-1ZM18 18h1',
    check:'M4 12l5 5L20 6',
    checkO:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M7.5 12l3.3 3.3L17 9',
    info:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 11v5M12 8h.01',
    question:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4M12 17h.01',
    warn:'m12 3 10 18H2Z M12 10v4M12 17h.01',
    plus:'M5 12h14M12 5v14',close:'M6 6l12 12M18 6 6 18',minus:'M5 12h14',
    chevron:'m9 6 6 6-6 6',down:'m5 9 7 7 7-7',left:'m11 5-7 7 7 7M4 12h16',
    arrow:'M4 12h16m-6-6 6 6-6 6',send:'M21 3 3 10l8 3 3 8 7-18ZM11 13 21 3',
    undo:'M3 11A9 9 0 1 1 6 19M3 5v6h6M12 7v5l3 2',
    edit:'m4 16 12-12a2 2 0 0 1 3 0l1 1q1.5 1.5 0 3L8 20l-5 1ZM14 6l4 4',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
    search:'M18 10A7.5 7.5 0 1 1 3 10a7.5 7.5 0 1 1 15 0M16 16l5 5',
    folder:'M3 5h7l2 2h9v13H3zM3 11h18',lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
    sync:'M20 9a8.5 8.5 0 0 0-15-3L3 9m0-6v6h6M4 15a8.5 8.5 0 0 0 15 3l2-3m0 6v-6h-6',
    test:'M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M7 14h10',
    sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1',
    stop:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M5 5l14 14',
    cloud:'M6 18a5 5 0 1 1 0-10 6.5 6.5 0 0 1 13 2 4 4 0 0 1-1 8H6',
    play:'M8 5l12 7-12 7z', copy:'M8 8h12v13H8zM4 16V3h12',
    link:'M9 15l6-6M7.5 11l-2 2a4 4 0 1 0 5.5 5.5l2-2M11 7.5l2-2A4 4 0 0 1 18.5 11l-2 2',
    user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2'
  };
  const $=s=>document.querySelector(s);
  const $$=s=>[...document.querySelectorAll(s)];
  const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const I=(name,size=18)=>`<svg width="${size}" height="${size}" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="${paths[name]||paths.info}"/></svg>`;
  const mark=()=>`<div class="brand"><img src="assets/icon48.png" width="38" height="38" alt=""><span>晴窗</span><small>FamilyGate</small></div>`;
  const date=(x,full=false)=>x?new Date(x).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,...(full?{year:'numeric'}:{})}):'尚无记录';
  const tip=(text,mode='')=>`<div class="hint ${mode}">${I(mode==='caution'?'warn':'info',17)}<span>${e(text)}</span></div>`;
  const pick=(value,text,current)=>`<option value="${e(value)}" ${current===value?'selected':''}>${e(text)}</option>`;
  const tag=(text,tone='')=>`<span class="pill ${tone}">${e(text)}</span>`;
  let timer,prev;
  function toast(message,error=false) {
    if(!message)return;
    clearTimeout(timer);
    const target=$('dialog[open] .dialogError')||$('#notice');
    if(!target)return;
    target.textContent=message;target.classList.toggle('bad',error);target.hidden=false;
    if(target.id==='notice')timer=setTimeout(()=>{target.hidden=true;},error?8500:3600);
  }
  function modal(title,body,footer='',wide=false) {
    const el=$('#modal');
    el.className=wide?'wide':'';
    el.innerHTML=`<header><h2>${e(title)}</h2><button class="iconBtn" data-act="close" aria-label="关闭">${I('close',22)}</button></header>
      <section class="dialogBody">${body}</section><div class="dialogError" role="alert" hidden></div>
      <footer>${footer||'<button class="primary" data-act="close">知道了</button>'}</footer>`;
    if(!el.open){prev=document.activeElement;el.showModal();}
    el.querySelector('[data-focus]')?.focus();
  }
  function close() {const el=$('#modal'); if(el.open)el.close(); if(prev?.isConnected)prev.focus();}
  const btn=(act,text,icon='',cls='',attrs='')=>`<button class="${cls}" data-act="${act}" ${attrs}>${icon?I(icon,17):''}${e(text)}</button>`;
  function safeInputs() {
    document.addEventListener('paste',ev=>{
      const x=ev.target;
      if(!x.matches('[data-url]'))return;
      ev.preventDefault();
      const raw=ev.clipboardData?.getData('text/plain')||'';
      const clean=raw.split(/\r?\n/).map(line=>line.trim().split(/[?#]/)[0]).filter(Boolean);
      const text=x.tagName==='TEXTAREA'?clean.join('\n'):clean[0]||'';
      x.setRangeText(text.slice(0,x.maxLength>0?x.maxLength:5000),x.selectionStart,x.selectionEnd,'end');
      x.dispatchEvent(new Event('input',{bubbles:true}));
      if(/[?#]/.test(raw))toast('已移除查询参数和页面片段。请再检查路径中有无私人标识。');
    });
  }
  async function run(fn) {
    try{return await fn();}catch(err){toast(FGStore.userError(err),true);}
  }
  function bind(actions) {
    safeInputs();
    document.addEventListener('click',ev=>{
      const b=ev.target.closest('[data-act]');
      if(!b||b.disabled||b.dataset.busy)return;
      const act=b.dataset.act;
      if(act==='close'){close();return;}
      if(!Object.hasOwn(actions,act))return;
      ev.preventDefault();
      b.dataset.busy='1';
      run(()=>actions[act](b.dataset,b)).finally(()=>{delete b.dataset.busy;});
    });
  }
  G.UI=Object.freeze({$, $$, e,I,mark,date,tip,pick,tag,toast,modal,close,btn,bind,run});
})(globalThis);
