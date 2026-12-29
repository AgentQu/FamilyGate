/* The parent view can be opened directly as a private offline playground.
   All live keys, folders and peers require the extension's separate origin. */
(function(){
  'use strict';
  const {$,$$,e,I,mark,date,tip,pick,tag,toast,modal,close,btn,bind,run}=UI;
  const S=FGStore, W=FGWire, F=FGFlow, C=FGCatalog;
  let store,device,page='sites',selected='',editor=null,testValue='',testDate='',testTime='',locked=false;
  let tx=Promise.resolve(),syncIssue='',query='',reason='',lastDemo=null,pendingPair=null;
  const copy=v=>structuredClone(v);
  const trial=()=>store.current==='demo';
  const get=()=>device.draft;
  const group=()=>get().groups.find(g=>g.id===selected)||get().groups[0];
  const attrs=(k,v)=>`data-${k}="${e(v)}"`;
  const idx=(i)=>attrs('i',i);
  const actions={};
  const nav=[['sites','globe','网站权限'],['time','time','开放时间'],['test','test','访问预演'],['reports','records','拦截摘要'],
    ['devices','devices','家庭设备'],['history','undo','版本与撤销'],['help','question','使用帮助']];
  function fresh(){
    return {rev:0,current:'demo',devices:[],demo:{name:'体验电脑',draft:C.demo(),report:null,seq:0,sent:null,history:[],undo:[]}};
  }
  function point(){
    device=trial()?store.demo:store.devices.find(x=>x.peer.id===store.current);
    FG.assert(device,'设备不可用。');
    // A locally saved, earlier preview may predate the optional navigation switch.
    for(const d of [store.demo,...store.devices]){
      for(const p of [d.draft,...(d.undo||[]),d.sent?.policy,...d.history.map(x=>x.policy)])if(p&&!Object.hasOwn(p,'inside'))p.inside=false;
    }
    FG.validate(device.draft);
    if(!device.undo)device.undo=[];
    selected=group()?.id||'';
    if(device.report)device.report.events=FG.prune(device.report.events);
  }
  async function persist(){
    if(locked)throw Error('检测到另一个窗口有新改动。请刷新后再试。');
    const snapshot=copy(store);
    const next=tx.then(()=>S.lock('parent',async()=>{
      const before=await S.read('guardian');
      if((before?.rev||0)!==store.rev)throw Error('另一个家长窗口已保存更改。请刷新后再试。');
      snapshot.rev=store.rev+1;
      await S.write('guardian',snapshot);
      store.rev=snapshot.rev;
    }));
    tx=next.catch(()=>{locked=true;});
    try{await next;}catch(err){
      locked=true;
      if($('#modal').open)close();
      $('#main').innerHTML=`<div class="sheet pad pile"><h2>已暂停保存</h2>${tip('可能有另一个窗口正在修改，或浏览器存储不可用。请刷新载入已保存的版本。','caution')}${btn('reload','刷新','sync','primary')}</div>`;
      throw err;
    }
  }
  async function change(fn,notice=''){
    const before=copy(get());
    const next=copy(before);
    fn(next);FG.validate(next);
    if(JSON.stringify(before)===JSON.stringify(next)){render();return;}
    device.undo=[before,...device.undo].slice(0,12);
    device.draft=next;
    selected=group()?.id||'';
    await persist();
    render();
    if(notice)toast(notice);
  }
  function go(next) {
    page=next;
    if($('#modal').open)close();
    render();
    window.scrollTo(0,0);
  }
  const isDirty=()=>JSON.stringify(get())!==JSON.stringify(device.sent?.policy||FG.empty());
  function pendingText(d) {
    if(d===store.demo)return '仅本机试用';
    if(d.report?.state==='released')return '已解除';
    if(d.releasing)return '等待解除回执';
    if(d.pending)return '等待发送';
    if(d.report?.state==='check')return '需要检查';
    if(F.confirmed(d))return '已确认 v'+d.seq;
    return d.seq?'等待设备回执':d.report?.state==='ready'?'配对完成':'等待孩子端确认';
  }
  const toggle=(act,on,label,extra='')=>`<button role="switch" class="switch" aria-checked="${on}" aria-label="${e(label)}" title="${e(label)}" data-act="${act}" ${extra}></button>`;
  const avatar=g=>{const c=C.meta(g);return `<span class="monogram ${c.color}" aria-hidden="true">${e(c.mark)}</span>`;};
  const step=(n,title,info)=>`<div class="steps"><span class="num">${n}</span><div><b>${e(title)}</b><p>${e(info)}</p></div></div>`;
  const header=(title,sub,controls='')=>`<div class="pageHead"><div><h1>${e(title)}</h1><p>${e(sub)}</p></div>${controls}</div>`;
  const empty=(title,desc,button='',icon='globe')=>`<div class="sheet blank">${I(icon,32)}<h3>${e(title)}</h3><p>${e(desc)}</p>${button}</div>`;
  const sendBtn=()=>btn('review',trial()?'模拟发送':device.releasing?'等待解除回执':'预览并发送','send','primary',device.releasing?'disabled':'');
  function shell(){
    const count=get().groups.length;
    const active=trial();
    $('#rail').innerHTML=mark()+`<button class="deviceSelect" data-act="switchDevice">${I('monitor',21)}
      <div class="grow"><b>${e(device.name)}</b><small>${e(pendingText(device))}</small></div>${I('down',15)}</button>
      <nav aria-label="家长工具">${nav.map(([id,icon,text],i)=>
        (i===0?'<p class="navlabel">访问管理</p>':i===4?'<p class="navlabel">家庭管理</p>':'')+
        `<button data-act="nav" data-page="${id}" ${id===page?'aria-current="page"':''}>${I(icon,19)}${text}${i===0?'<span class="count">'+count+'</span>':''}</button>`).join('')}</nav>
      <div class="railFoot"><button data-act="privacy">${I('lock',17)}隐私与数据</button><p>FamilyGate &nbsp; 0.1.0 试用版</p></div>`;
    const dirty=isDirty();
    $('#top').innerHTML=`<div class="topbar">
      <div class="pack"><b>家长端</b><span class="sep"></span>${tag(active?'离线体验':'已选设备',active?'warn':'good')}
      <span class="status">${active?'不会改变真实浏览器':e(device.name)}</span></div>
      <div class="pack status">${I('checkO',16)}<span class="extra">已保存在本机</span>
      ${dirty&&!active?tag('有未发送的修改','warn'):''}
      ${!active?btn('poll','同步回执','sync','flat mini'):btn('startGuide','试用指南','play','flat mini')}</div>
      </div>`;
  }
  function render(){
    if(!store||locked)return;
    shell();
    $('#main').innerHTML=({sites:sitesPage,time:timePage,test:testPage,reports:reportsPage,
      devices:devicesPage,history:historyPage,help:helpPage})[page]();
    if(page==='test'){showSamples();if(testValue)showTest();}
    if(page==='reports')reportRows();
  }
  actions.nav=d=>go(d.page);
  actions.reload=()=>location.reload();
  actions.close=close;
  actions.toDevices=()=>go('devices');
  actions.toSites=()=>go('sites');
  actions.toTest=()=>go('test');
  actions.toReports=()=>go('reports');
  actions.toHelp=()=>go('help');
  function stateGroup(r,i,where='main'){
    return `<div class="stateGroup" role="group" aria-label="${e(r.label)}">${['allow','deny','off'].map(state=>
      `<button data-act="state" data-where="${where}" data-i="${i}" data-state="${state}" aria-pressed="${r.state===state}" title="${e(r.label)} · ${FG.labels[state]}">${FG.labels[state]}</button>`).join('')}</div>`;
  }
  function ruleRows(g,where='main') {
    return g.rules.map((r,i)=>{
      const high=['loop','tree','file'].includes(r.scope);
      return `<div class="ruleRow"><div class="grow">
        <div class="caption"><b>${e(r.label)}</b> &nbsp;<span class="scoped ${high?'high':''}">${e(FG.scopes[r.scope])}</span></div>
        <span class="url" title="${e(r.url)}">${e(FG.display(r))}</span></div>
        ${stateGroup(r,i,where)}
        ${where==='main'?btn('editRule','','edit','iconBtn',idx(i)+' aria-label="编辑 '+e(r.label)+'" title="编辑或删除入口"'):''}</div>`;
    }).join('');
  }
  function sitesPage(){
    const p=get(),g=group(),conf=FG.conflicts(p);
    const extra=`<div class="row">${btn('toTest','测试网址','test')}${sendBtn()}</div>`;
    const entry=`<div class="entryBox">
      <div class="field">${I('link',20)}
        <input type="text" id="siteInput" data-url autocomplete="off" maxlength="1600" placeholder="输入网站，自动列出相关入口，例如 bilibili.com" aria-label="输入要添加的网站">
        ${btn('analyse','添加网站','plus','primary')}</div>
      <div class="row quick"><span class="muted">常用网站</span>${['bili','scratch','mods','github','learn'].map(key=>{
        const c=C.recipes.find(x=>x.key===key);return btn('recipe',c.key==='mods'?'模组下载':c.name,'','',attrs('key',key));
      }).join('')}${btn('batch','批量添加','plus','end')}</div>
      </div>`;
    const title=header('网站权限','只开放你认可的网站。未列入清单的网页默认拦截。',extra);
    if(!g)return title+entry+empty('从一个常用网站开始','输入网址，或点击上方的常用网站。确认入口后再发送。',btn('recipe','试试哔哩哔哩','plus','subtle',attrs('key','bili')));
    const left=`<div><section class="sheet groups"><div class="split groupHead"><h3>网站组</h3>${tag(p.groups.length+' 组')}</div><div class="groupList">
      ${p.groups.map(x=>`<button data-act="selectGroup" data-id="${x.id}" class="groupRow" aria-pressed="${x.id===g.id}">
        ${avatar(x)}<div class="grow"><b>${e(x.name)}</b><small>${x.enabled?
        (x.rules.filter(r=>r.state==='allow').length+' 个开放 · '+(x.schedule?'已设时段':'全天')):'整组已暂停'}</small></div>${I('chevron',15)}</button>`).join('')}</div>
      <div class="groupExtra">${btn('recipe','禁用常见短视频入口','stop','',attrs('key','short'))}</div></section>
      <div class="sheet pad space pile"><div class="split"><b>站内跳转检查</b>${toggle('insideToggle',p.inside,'站内跳转检查')}</div><p class="small">网页不刷新就切换地址时也检查。需家庭电脑另行同意，不读取页面内容。</p></div>
      <div class="groupHelp"><p>${I('shield',17)} &nbsp;哪条规则优先？</p><p>禁用优先于开放。未选表示这个入口不单独作决定，仍可能被其他规则开放。</p>
      ${btn('rulesHelp','查看例子','question','flat mini')}</div></div>`;
    const detail=`<section class="sheet">
      <div class="detailHeader"><div class="grow"><div class="title"><h2>${e(g.name)}</h2>${btn('editGroup','','edit','iconBtn','aria-label="修改或移除这组"')}</div>
        <div class="pack small">${I('time',14)}${e(FG.planText(g.schedule))}${btn('schedule','调整','','flat mini',attrs('id',g.id))}</div></div>
        <div class="tools"><span class="small">${g.enabled?'整组启用':'已暂停'} &nbsp;</span>${toggle('toggle',g.enabled,'启用'+g.name)}</div>
      </div>
      ${!g.enabled?tip('整组已暂停。这组原有的开放项会优先拦截，重新打开开关即可恢复。','caution'):''}
      <div class="rulebar"><div>相关入口 · ${g.rules.length}</div>
      <div class="pack">${btn('allowGroup','开放推荐项','','flat')}${btn('addRule','自定义入口','plus','flat')}</div></div>
      <div class="ruleStack">${ruleRows(g)}</div>
      <div class="detailFoot pile">
        ${C.meta(g).note?tip(C.meta(g).note):''}
        <div class="split"><span class="small">禁用优先，未选的入口可能被其他规则开放。</span>${btn('rulesHelp','规则说明','question','flat mini')}</div>
      </div></section>`;
    return title+entry+(conf.length?`<div class="row">${btn('overlaps',conf.length+' 处规则范围重叠，点此查看','info','mini subtle')}</div><br>`:'')+
      `<div class="columns">${left}${detail}</div>`;
  }
  actions.selectGroup=d=>{selected=d.id;render();};
  actions.insideToggle=()=>change(p=>p.inside=!p.inside,'已更改草稿。站内检查还需要家庭电脑授权。');
  actions.toggle=()=>change(p=>{const g=p.groups.find(x=>x.id===selected);g.enabled=!g.enabled;});
  actions.state=async(d,b)=>{
    if(d.where==='edit'){
      editor.group.rules[Number(d.i)].state=d.state;
      for(const sibling of b.parentElement.children)sibling.setAttribute('aria-pressed',sibling===b?'true':'false');
      return;
    }
    const i=Number(d.i);
    await change(p=>p.groups.find(x=>x.id===selected).rules[i].state=d.state);
    const r=group().rules[i];
    if(d.state==='off'&&FG.decide(get(),r.url).allowed)toast('此入口仍被另一条规则开放。要明确禁止，请选“禁用”。');
    else if(d.state==='allow'&&!FG.decide(get(),r.url).allowed)toast('这个网址同时命中禁用项或时段限制。可在“访问预演”里查看。');
  };
  actions.rulesHelp=()=>modal('开放、禁用和未选',`<div class="pile">
    ${tip('例如开放 bilibili.com 及全部子域，再单独禁用 live.bilibili.com。直播站仍会被拦截。')}
    <p><b>开放</b>　开启这一条，仍受组开关、开放时间和禁用项限制。</p>
    <p><b>禁用</b>　任何组中明确禁用的地址都优先拦截。</p>
    <p><b>未选</b>　这一项不生效，其他规则仍可开放这个网址。</p>
    <p><b>域名和子域</b>　包括根域及全部下级主机，建议优先逐项选择。</p>
    <p><b>仅此网页</b>　只匹配这一条路径，网址中问号或井号后的内容不作区分。</p>
    <p><b>路径前缀</b>　区分大小写。以 /learn/ 结尾可避免匹配 /learning。不会按搜索词过滤。</p>
    <p><b>全天开放</b>　未设置时间时可全天访问已允许的入口。</p></div>`,btn('toTest','去测试网址','test','primary'));
  actions.overlaps=()=>modal('禁用优先的重叠范围',FG.conflicts(get()).map(x=>`<p>${e(x)}</p>`).join(''));
  function analyse(raw,recipe){
    if(!raw){$('#siteInput')?.focus();throw Error('先输入一个网址，或直接点下面的常用网站。');}
    editor=C.previewGroup(raw,recipe);
    editor.pageKey=editor.group.rules.find(r=>r.scope==='page')?.url||'';
    const g=editor.group;
    const existing=get().groups.find(x=>x.name===g.name);
    if(existing){
      editor.old=existing.id;
      const before=copy(existing);
      for(const r of g.rules)if(!before.rules.some(x=>FG.ruleKey(x)===FG.ruleKey(r)))before.rules.push(r);
      editor.group=before;
    }
    const merged=editor.group;
    const mode=editor.recipe?'内置入口清单':'本地分析';
    modal(existing?'检查已有网站组':'选择要开放的入口',`<div class="pile">
      <div class="row">${tag(mode,editor.recipe?'good':'warn')}<span class="small">${existing?'已保留原有选择，重复入口会合并':'所有选择先保存到草稿'}</span></div>
      <label>网站组名称<input id="newName" maxlength="32" value="${e(merged.name)}" autocomplete="off"></label>
      ${tip(editor.note,editor.recipe?'':'caution')}
      <div class="split wrap"><b>选择入口</b><div class="row">
      ${editor.pageKey?btn('bulkState','仅输入页面','','mini',attrs('how','page')):''}
      ${btn('bulkState','开放普通入口','','mini',attrs('how','basic'))}
      ${btn('bulkState','全部未选','','mini',attrs('how','none'))}</div></div>
      <div id="editorRows">${ruleRows(merged,'edit')}</div>
      <p class="small">“开放普通入口”会保留禁用项，并跳过整个子域、本地文件及可变端口。推测的主机可能不存在或与该网站无关。</p>
      ${tip('若选择“含全部下级域名”，也会开放未列出的子域。可再逐条设为禁用。','caution')}</div>`,
      btn('close','取消')+btn('saveGroup',existing?'保存选择':'加入清单','check','primary'),true);
  }
  actions.analyse=()=>analyse($('#siteInput').value);
  actions.recipe=d=>{const c=C.recipes.find(x=>x.key===d.key);analyse(c.hosts[0],c.key);};
  actions.bulkState=d=>{
    for(const r of editor.group.rules){
      if(d.how==='none')r.state='off';
      else if(d.how==='page')r.state=r.scope==='page'&&r.url===editor.pageKey?'allow':r.state==='deny'?'deny':'off';
      else if(r.state!=='deny'&&!['tree','loop','file'].includes(r.scope))r.state='allow';
    }
    $('#editorRows').innerHTML=ruleRows(editor.group,'edit');
  };
  actions.saveGroup=async()=>{
    const g=editor.group;
    g.name=$('#newName').value.trim();
    FG.assert(!get().groups.some(x=>x.name===g.name&&x.id!==g.id),'这个网站组名称已存在，请改个名字。');
    const next=copy(get());
    next.groups=next.groups.filter(x=>x.id!==g.id);
    next.groups.push(g);
    FG.validate(next);
    selected=g.id;
    await change(p=>{const i=p.groups.findIndex(x=>x.id===g.id); if(i<0)p.groups.push(g);else p.groups[i]=g;});
    close();editor=null;go('sites');
    toast('已保存到草稿。'+(trial()?'可用“模拟发送”体验同步。':'预览并发送后才会影响家庭电脑。'));
  };
  actions.allowGroup=()=>modal('恢复这组的推荐开放项',`<div class="pile">
    <p>将启用本组，开放内置清单中的推荐项。自定义组仅开放普通主机和路径。</p>
    ${tip('原先明确禁用的入口会继续禁用。全部子域、可变端口和本地文件需要单独选择。')}</div>`,
    btn('close','取消')+btn('doAllowGroup','确认开放','check','primary'));
  actions.doAllowGroup=async()=>{
    const preset=C.recipes.find(c=>c.name===group().name);
    const recommended=preset?new Set(C.instantiate(preset).rules.filter(r=>r.state==='allow').map(FG.ruleKey)):null;
    await change(p=>{
      const g=p.groups.find(x=>x.id===selected);
      g.enabled=true;
      for(const r of g.rules)if(r.state==='off'&&['host','root','prefix','page'].includes(r.scope)&&(!recommended||recommended.has(FG.ruleKey(r))))r.state='allow';
    });close();
  };
  actions.editGroup=()=>modal('管理网站组',`<div class="pile">
    <label>组名<input id="rename" data-focus maxlength="32" value="${e(group().name)}"></label>
    <p>移除组会同时移除它的开放项和禁用项。其他组可能重新开放其中的入口。</p>
    <div>${btn('removeGroup','从草稿移除这组','trash','danger mini')}</div></div>`,
    btn('close','取消')+btn('rename','保存','check','primary'));
  actions.rename=async()=>{
    const n=$('#rename').value.trim();
    FG.assert(!get().groups.some(x=>x.name===n&&x.id!==selected),'请使用不同的组名。');
    await change(p=>p.groups.find(x=>x.id===selected).name=n);close();
  };
  actions.removeGroup=async()=>{await change(p=>p.groups=p.groups.filter(x=>x.id!==selected),'已从草稿移除，可在“版本与撤销”恢复。');close();};
  function editRule(i){
    const r=i<0?{label:'',url:'',scope:'host',state:'allow'}:group().rules[i];
    editor={index:i};
    modal(i<0?'添加自定义入口':'编辑入口',`<div class="pile">
      <label>用途<input id="ruleLabel" maxlength="32" placeholder="例如 课程资料" value="${e(r.label)}"></label>
      <label>网址或本地路径<input id="ruleURL" data-focus data-url maxlength="1600" autocomplete="off" value="${e(r.url)}" placeholder="例如 https://school.example/learn/"></label>
      <div class="two">
        <label>适用范围<select id="scope">${Object.entries(FG.scopes).map(([x,n])=>pick(x,n,r.scope)).join('')}</select></label>
        <label>权限<select id="ruleState">${['allow','deny','off'].map(x=>pick(x,FG.labels[x],r.state)).join('')}</select></label>
      </div>
      <div id="ruleHint"></div>
      <div class="small">默认 HTTPS，HTTP 需写明。端口和主机分别核对。不会保存网址问号以及井号后面的内容。</div>
      ${i<0?'':btn('deleteRule','移除入口','trash','danger mini',group().rules.length===1?'disabled title="仅剩一个入口，请移除整个组"':'')}
    </div>`,btn('close','取消')+btn('saveRule','保存入口','check','primary'));
    scopeHint();
  }
  function scopeHint(){
    const s=$('#scope').value;
    $('#ruleHint').innerHTML=tip({
      host:'开放同一协议、主机与端口下的所有路径，不包括子域名。输入路径会被忽略。',
      root:'仅匹配该主机的根路径 /，包括携带查询参数的首页。',
      page:'只匹配这个主机、端口与完整路径。忽略查询参数和网页片段。视频或课程由问号后参数区分时，多个内容可能共享同一路径。',
      tree:'只支持 HTTPS。包括输入的主机和它的所有下级域名。可能包含其他人发布的内容。',
      prefix:'只匹配同一主机和端口下以这段路径开头的地址。目录建议以 / 结尾。',
      loop:'只允许 localhost 或 127.0.0.1 的具体路径。端口可以变化，建议用完禁用。',
      file:'填写孩子电脑上的具体路径。文件夹末尾加斜杠。这是文件名前缀匹配，需要在扩展详情中允许访问文件网址。'
    }[s],['tree','loop','file'].includes(s)?'caution':'');
  }
  actions.addRule=()=>editRule(-1);
  actions.editRule=d=>editRule(Number(d.i));
  actions.saveRule=async()=>{
    const r=FG.rule($('#ruleURL').value,$('#scope').value,$('#ruleLabel').value.trim()||'自定义入口',$('#ruleState').value);
    await change(p=>{const g=p.groups.find(x=>x.id===selected);if(editor.index<0)g.rules.push(r);else g.rules[editor.index]=r;});
    close();
  };
  actions.deleteRule=async()=>{await change(p=>p.groups.find(x=>x.id===selected).rules.splice(editor.index,1),'已从草稿移除入口，可撤销。');close();};
  actions.batch=()=>modal('批量添加网站',`<div class="pile">
    <div class="row">${btn('legacy','从旧版网站授权导入','folder','mini')}${btn('importTemplate','导入晴窗模板','link','mini')}</div>
    <label>组名<input id="batchName" maxlength="32" value="自选网站"></label>
    <label>每行一个网址<textarea id="batchList" data-url data-focus rows="6" maxlength="12000" placeholder="library.example&#10;school.example/learn/"></textarea></label>
    <label>整批设为<select id="batchState"><option value="allow">开放</option><option value="deny">禁用</option></select></label>
    ${tip('最多 40 行。有具体路径时只匹配路径前缀，其他地址只匹配这个主机。将自动去重。不会自动添加子域名。')}
    </div>`,btn('close','取消')+btn('saveBatch','加入草稿','check','primary'));
  actions.saveBatch=async()=>{
    const lines=$('#batchList').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    FG.assert(lines.length>0&&lines.length<=40,'请输入 1 至 40 个网址。');
    const rules=new Map();
    for(const [i,line] of lines.entries()){
      try {
        const v=FG.normalizeVisit(line);
        const scope=FG.fileLike(line)?'file':v?.pathname!=='/'?'prefix':'host';
        const r=FG.rule(line,scope,'入口 '+(i+1),$('#batchState').value);
        if(!rules.has(FG.ruleKey(r)))rules.set(FG.ruleKey(r),r);
      }catch(_){throw Error('第 '+(i+1)+' 行地址无效。已保留原草稿，请检查后重试。');}
    }
    const name=$('#batchName').value.trim();
    FG.assert(!get().groups.some(x=>x.name===name),'请使用新的组名。');
    const g=FG.group(name,[...rules.values()]);
    await change(p=>p.groups.push(g));selected=g.id;
    close();render();toast('已加入 '+rules.size+' 个入口，合并了 '+(lines.length-rules.size)+' 个重复项。');
  };
  function timePage(){
    const p=get();
    return header('开放时间','默认全天开放。时间按家庭电脑的本地时钟计算。',sendBtn())+
      `<div class="pile"><section class="sheet pad"><div class="split wrap"><h3>按网站组设置</h3>${btn('schedule','统一调整所有组','time','mini',attrs('id','all'))}</div>
        ${p.groups.length?p.groups.map(g=>`<div class="scheduleRow">${avatar(g)}<div class="grow"><b>${e(g.name)}</b>
          <p>${e(FG.planText(g.schedule))}</p></div>${!g.enabled?tag('已暂停','no'):g.schedule?tag('自定义','warn'):tag('不限制','good')}
          ${btn('schedule','调整时间','time','mini',attrs('id',g.id))}</div>`).join(''):'<p class="muted space">还没有网站组。请先添加网站。</p>'}
      </section>
      <div class="sheet pad"><h3>预先看看效果</h3><p class="muted spaceS">在访问预演中选择周末、上学日或任意时间，检查改动对某个网址的影响。</p>
      <div class="space">${btn('toTest','去访问预演','test','subtle')}</div></div>
      ${tip('时段只控制新的网页导航，通常每分钟检查一次。设备休眠、后台暂停或系统时钟变更可能推迟生效。不会强行关闭已打开的视频、游戏和文档。','caution')}</div>`;
  }
  function dayFields(id,title,value){
    const kind=value==='*'?'all':value==='-'?'none':'range';
    const times=kind==='range'?value.split('-'):id==='work'?['17:00','20:00']:['09:00','21:00'];
    return `<div class="dayRow"><b>${title}</b><select aria-label="${title}模式" id="${id}Type" class="dayType">
      ${pick('all','全天',kind)}${pick('range','指定时段',kind)}${pick('none','不开启',kind)}</select>
      <div class="dayTime" id="${id}Time" ${kind==='range'?'':'hidden'}><input aria-label="${title}开始" id="${id}Start" type="time" value="${times[0]}"><span>至</span>
      <input aria-label="${title}结束" id="${id}End" type="time" value="${times[1]}"></div></div>`;
  }
  actions.schedule=d=>{
    const id=d.id, x=get().groups.find(g=>g.id===id);
    const s=x?.schedule||{work:'*',rest:'*'};
    editor={id};
    modal(x?x.name+' · 开放时间':'统一调整所有网站组',`<div class="pile"><div>
      ${dayFields('work','周一至周五',s.work)}${dayFields('rest','周六、周日',s.rest)}</div>
      ${!x?tip('这将替换每一组现有的时间设置，组开关和单项禁用保持不变。','caution'):''}
      <p class="small">到达开始时间即开放，到达结束时间即关闭。若结束时间更早，表示延续到次日。全天无需设置时间。</p>
      <div>${btn('allDay','恢复全天','sun','subtle mini')}</div></div>`,
      btn('close','取消')+btn('saveTime','保存在草稿','check','primary'),true);
  };
  function dayDisplay(){for(const id of ['work','rest'])$('#'+id+'Time').hidden=$('#'+id+'Type').value!=='range';}
  actions.allDay=()=>{$('#workType').value=$('#restType').value='all';dayDisplay();};
  actions.saveTime=async()=>{
    const value=k=>{
      const mode=$('#'+k+'Type').value;
      if(mode==='range')FG.assert($('#'+k+'Start').value&&$('#'+k+'End').value,'请选择起止时间。');
      return mode==='all'?'*':mode==='none'?'-':$('#'+k+'Start').value+'-'+$('#'+k+'End').value;
    };
    const work=value('work'),rest=value('rest');
    const schedule=work==='*'&&rest==='*'?null:{work,rest};
    await change(p=>p.groups.forEach(g=>{if(editor.id==='all'||g.id===editor.id)g.schedule=copy(schedule);}));
    close();toast('开放时间已保存到草稿。');
  };
  const localDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const localTime=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  const samples=[['B 站视频','www.bilibili.com/video/BVexample'],['B 站直播','live.bilibili.com'],['常见短视频','www.douyin.com'],
    ['Scratch 编辑器','scratch.mit.edu/projects/editor/'],['模组项目','modrinth.com/mod/example'],['陌生站点','unlisted.example']];
  function testPage(){
    const now=new Date();
    return header('访问预演','只在本机计算草稿结果。不会打开网站，也不会产生拦截记录。',sendBtn())+
      `<div class="pile"><section class="sheet pad pile">
      <label>要测试的网址<input id="testInput" data-url maxlength="1600" type="text" autocomplete="off" placeholder="粘贴一个网址，例如 live.bilibili.com" value="${e(testValue)}"></label>
      <div class="row quick">${samples.map(([title,addr])=>btn('sample',title,'','',attrs('url',addr))).join('')}</div>
      <div class="row"><label class="grow">家庭电脑上的日期<input id="testDate" type="date" value="${testDate||localDate(now)}"></label>
        <label class="grow">当地时间<input id="testTime" type="time" value="${testTime||localTime(now)}"></label>
        ${btn('now','现在','time','mini')}${btn('test','检查访问','search','primary')}</div>
      <div id="testResult" aria-live="polite"></div></section>
      <section class="sheet pad"><div class="split"><h3>常见网址速查</h3>${tag('按预演时间')}</div><div id="sampleList"></div></section>
      ${tip('结果仅覆盖晴窗自己的规则。现有系统策略、其他扩展、登录验证、网络故障或网站内部跳转都可能改变实际体验。')}</div>`;
  }
  function readMoment(){
    const value=new Date($('#testDate').value+'T'+$('#testTime').value+':00');
    FG.assert(Number.isFinite(+value),'请选择日期和时间。');
    return value;
  }
  function showSamples(){
    if(!$('#sampleList'))return;
    const t=readMoment();
    $('#sampleList').innerHTML=samples.map(([label,url])=>{
      const d=FG.decide(get(),url,t);
      return `<div class="listRow"><div class="grow"><b>${label}</b><p>${e(url)}</p></div>${tag(d.allowed?'可访问':FG.labels[d.code],d.allowed?'good':'no')}${btn('sample','查看原因','chevron','mini flat',attrs('url',url))}</div>`;
    }).join('');
  }
  function decisionBlock(d,prefix){
    const state=d.allowed===null?'范围以外':d.allowed?'允许访问':d.code==='invalid'?'地址无效':'会被拦截';
    const cls=d.allowed===null?'other':d.allowed?'':'deny';
    const detail=d.matched[0];
    const why=detail?detail.group+' · '+detail.label+' · '+FG.labels[d.code]:FG.labels[d.code];
    return `<section class="testResult ${cls}"><h3>${I(d.allowed?'checkO':'stop',20)} ${prefix} · ${state}</h3>
      <p>${e(why)}</p>${d.matched.length>1?'<p class="small">其他匹配项　'+d.matched.slice(1,7).map(x=>e(x.group+' / '+x.label+' ('+FG.labels[x.code]+')')).join('、')+'</p>':''}</section>`;
  }
  function showTest(){
    const input=$('#testInput').value.trim().split(/[?#]/)[0];
    FG.assert(input,'先输入网址或选择一个例子。');
    const t=readMoment();
    testValue=input;testDate=$('#testDate').value;testTime=$('#testTime').value;
    const r=FG.decide(get(),input,t);
    const older=device.sent?.policy;
    const compare=older&&JSON.stringify(older)!==JSON.stringify(get());
    $('#testResult').innerHTML=`<div class="${compare?'two':'pile'}">${decisionBlock(r,'当前草稿')}
      ${compare?decisionBlock(FG.decide(older,input,t),'上次发送'):''}</div>`;
    if(r.allowed===false&&r.host&&r.code!=='invalid'){
      $('#testResult').insertAdjacentHTML('beforeend',`<div class="row">${btn('offerSite','检查相关入口','globe','subtle mini')}
        <span class="small">仅作建议，先核对来源，再决定是否加入清单。</span></div>`);
    }
    showSamples();
  }
  actions.offerSite=()=>analyse(testValue);
  actions.test=showTest;
  actions.now=()=>{
    const t=new Date();
    $('#testDate').value=localDate(t);$('#testTime').value=localTime(t);
    if($('#testInput').value)showTest();else showSamples();
  };
  actions.sample=d=>{$('#testInput').value=d.url;showTest();$('#testResult').scrollIntoView({block:'nearest'});};
  function reportsPage(){
    const entries=FG.prune(device.report?.events||[]);
    const total=entries.reduce((n,v)=>n+v.count,0);
    const unknown=entries.filter(v=>v.code==='unknown').reduce((n,v)=>n+v.count,0);
    const fmt=(title,val,unit)=>`<div class="sheet pad"><p class="metricTitle">${e(title)}</p><p class="metric">${val}<span>${unit}</span></p></div>`;
    return header('拦截摘要','最近 7 天，按小时合并相同域名和原因。未授权不代表有害。',trial()?btn('simulateReport','生成示例','test','primary'):btn('poll','读取回执','sync','primary'))+
      `<div class="pile">
      ${trial()?tip('这里只展示合成示例，没有读取任何人的浏览数据。'):tip('只记录与清单拦截结果相符的顶层网页错误。其他拦截工具也可能产生相同错误，不能据此判断访问意图。')}
      <div class="sheet pad"><div class="split"><div class="grow"><h3>在家长电脑上查看摘要</h3>
      <p class="small spaceS">${trial()?'试用开关，发送时只模拟拦截。':'家长草稿开关。家庭电脑还需要明确授权。实际状态　'+(device.report?.recording?'已开启':'未开启或未收到回执')}</p></div>
      ${toggle('shareToggle',get().share,'接收拦截摘要')}</div>
      <p class="small spaceS">不读取历史、搜索词、页面内容、文件路径或完整链接。关掉并发送后，接收端清除本地摘要，下次回执替换同步文件。</p></div>
      <div class="three">${fmt('拦截合计',total,'次')}${fmt('涉及域名',new Set(entries.map(x=>x.host)).size,'个')}${fmt('未列入清单',unknown,'次')}</div>
      <section class="sheet pad pile"><div class="split wrap"><h3>${trial()?'示例记录':'最近回执'}　${tag(trial()?'模拟数据':date(device.reportAt),trial()?'warn':'')}</h3>
        <div class="pack"><input id="eventSearch" placeholder="筛选域名" maxlength="120" value="${e(query)}" aria-label="筛选域名">
        <select id="eventReason" aria-label="筛选原因">${pick('','全部原因',reason)}${Object.entries(FG.reasonNames).map(([k,v])=>pick(k,v,reason)).join('')}</select></div></div>
        <div id="eventRows" class="reportTable"></div>
        <div class="split wrap"><p class="small">仅显示最近 240 条按小时合并的摘要，时间按家长电脑显示。</p>${btn('clearReport','清空本机摘要','trash','mini flat')}</div>
      </section>${btn('privacy','查看保留规则和使用范围','lock','flat')}</div>`;
  }
  function reportRows(){
    const events=FG.prune(device.report?.events||[]).filter(x=>(!reason||reason===x.code)&&x.host.includes(query.toLowerCase().trim()));
    $('#eventRows').innerHTML=events.length?`<table><thead><tr><th>时段</th><th>域名</th><th>拦截原因</th><th>次数</th><th>下一步</th></tr></thead>
      <tbody>${events.map(r=>`<tr><td>${e(date(r.at))}</td><td><span class="url">${e(r.host)}</span></td>
      <td>${tag(FG.reasonNames[r.code],r.code==='unknown'?'':'warn')}</td><td>${r.count}</td>
      <td>${r.host!=='已隐藏'?btn('inspectHost','检查域名','search','flat mini',attrs('url',r.host)):'—'}</td></tr>`).join('')}</tbody></table>`:
      `<div class="blank"><h3>没有符合条件的摘要</h3><p>${trial()?'可点“生成示例”查看效果。示例不会写入真实设备。':'请检查摘要权限或稍后读取最新回执。'}</p></div>`;
  }
  actions.inspectHost=d=>{testValue=d.url;go('test');toast('摘要没有保存具体路径，这里只预演域名首页。');};
  actions.shareToggle=()=>change(p=>p.share=!p.share,'已更改草稿。发送后生效。');
  actions.clearReport=()=>modal('清空这台家长电脑的摘要',tip('只清空当前设备在本机的显示数据。若接收端仍在记录，新回执可能再次带回近 7 天的摘要。要停止记录，请关闭摘要并发送。','caution'),
    btn('close','取消')+btn('clearLocal','清空本机摘要','trash','danger'));
  actions.clearLocal=async()=>{
    if(device.report)device.report.events=[];
    await persist();close();render();
  };
  actions.simulateReport=async()=>{
    FG.assert(trial()&&get().share,'请先打开试用摘要开关。');
    const example=await FGTrial.rehearse(get());
    device.report=example.report;device.reportAt=Date.now();
    await persist();render();toast('已生成模拟记录，没有读取浏览历史。');
  };
  function historyPage(){
    const versions=[device.sent,...device.history].filter(Boolean);
    return header('版本与撤销','先恢复到本机草稿。只有再次发送，家庭电脑才会收到恢复后的规则。')+
      `<div class="pile"><section class="sheet pad"><div class="split wrap"><div><h3>当前草稿</h3>
        <p class="muted spaceS">本机保留最近 12 步操作。${isDirty()?'有尚未发送的修改。':'草稿与上次发送相同。'}</p></div>
        ${btn('undo','撤销上一步','undo','subtle',device.undo.length?'':'disabled')}</div></section>
        <section class="sheet pad pile"><h3>迁移网站规则</h3>
        <p class="muted">模板只包含网站、组开关和时间。电脑昵称、私钥、拦截记录、本机文件和回环地址不会写入。导入后先核对草稿。</p>
        <div class="row">${btn('exportTemplate','导出规则模板','copy','mini')}${btn('importTemplate','导入规则模板','link','mini')}${btn('legacy','导入旧版许可清单','folder','mini')}</div>
        </section>
        <section class="sheet pad"><h3>${trial()?'模拟发送记录':'已生成的版本'}　${tag('最多 11 版')}</h3>
        ${versions.length?versions.map((x,i)=>{
          const s=FG.stats(x.policy);
          return `<div class="listRow"><div class="grow"><b>版本 ${x.seq}　${e(date(x.at,true))}</b>
            <p>${s.groups} 组 · ${s.allow} 个当前开放项 · ${s.scheduled} 组设有时段</p></div>
            ${device.report?.applied===x.seq?tag(trial()?'演示版本':'设备已回执','good'):''}
            ${btn('restore','还原到草稿','undo','mini',idx(i))}</div>`;
        }).join(''):'<p class="muted space">发送后的规则版本会保留在这里。</p>'}</section>
        ${trial()?`<div class="sheet pad split wrap"><div><h3>重新体验</h3><p class="small spaceS">恢复初始示例，不改变其他设备。</p></div>${btn('resetDemo','重置体验草稿','sync')}</div>`:''}
      </div>`;
  }
  actions.undo=async()=>{
    if(!device.undo.length)return;
    device.draft=FG.validate(device.undo.shift());selected=group()?.id||'';
    await persist();render();toast('已撤销上一步，家庭电脑未改变。');
  };
  actions.resetDemo=()=>{if(trial())return change(p=>Object.assign(p,C.demo()),'已恢复体验清单。');};
  actions.restore=d=>{
    const v=[device.sent,...device.history].filter(Boolean)[Number(d.i)];
    return change(p=>Object.assign(p,copy(v.policy)),'已还原至草稿，尚未发送。');
  };
  const loadFiles=(accept,multiple)=>new Promise((resolve,reject)=>{
    const el=document.createElement('input');
    el.type='file';el.accept=accept;el.multiple=multiple;
    el.onchange=()=>resolve([...el.files]);
    el.oncancel=()=>reject(new DOMException('取消','AbortError'));
    el.click();
  });
  actions.legacy=()=>modal('从旧版网站授权导入',`<div class="pile">
    <p>只选择纯文本的许可清单，可同时选中初始和新增两份。不会扫描电脑或读取浏览器配置。</p>
    <p>支持 Chrome 精确主机格式、公开路径和本机端口。浏览器内部入口、带查询参数的地址及不支持的规则会跳过。</p>
    ${tip('未写端口的普通网站会收窄到默认端口。导入只是复制，原工具、现有扩展和系统策略均不改变。','caution')}
    </div>`,btn('close','取消')+btn('selectLegacy','选择文本文件','folder','primary'));
  actions.selectLegacy=async()=>{
    const files=await loadFiles('.txt',true);
    FG.assert(files.length>0&&files.length<=4&&files.every(f=>/\.txt$/i.test(f.name))&&files.reduce((n,v)=>n+v.size,0)<=90000,
      '最多选择 4 个纯文本文件，总大小不能超过 90 KB。');
    const raw=(await Promise.all(files.map(f=>f.text()))).join('\n');
    const imported=FGImport.legacyLines(raw);
    FG.assert(imported.rules.length,'没有可安全转换的入口。请检查是否为精确主机格式的纯文本清单。');
    const key='旧版许可清单';
    const prev=get().groups.find(g=>g.name===key);
    const merged=prev?copy(prev):FG.group(key,[]);
    const existing=new Set(merged.rules.map(FG.ruleKey));
    for(const r of imported.rules)if(!existing.has(FG.ruleKey(r)))merged.rules.push(r);
    editor={group:merged};
    modal('核对要导入的入口',`<div class="pile"><label>网站组名称<input id="newName" value="${key}" maxlength="32"></label>
      ${tip('识别 '+imported.rules.length+' 项，合并 '+imported.duplicates+' 个重复项，跳过 '+imported.skipped.length+' 项。请核对范围。')}
      <div id="editorRows">${ruleRows(merged,'edit')}</div></div>`,
      btn('close','取消')+btn('saveGroup','加入草稿','check','primary'),true);
  };
  actions.exportTemplate=()=>{
    const prepared=FGImport.template(get());
    FG.assert(prepared.groups.length,'没有可以导出的普通网站，请先添加网站。');
    modal('导出本地规则模板',`<div class="pile">
      ${tip('这是明文清单，可能暴露家庭网站偏好。请妥善保存，不要放进公开仓库。它不能直接让接收端应用设置。','caution')}
      <p>共 ${prepared.groups.length} 组。导入时沿用接收方自己的摘要和站内检查开关。</p></div>`,
      btn('close','取消')+btn('saveTemplate','保存模板','copy','primary'));
  };
  actions.saveTemplate=()=>{
    const file=FGImport.template(get());
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));
    a.download='FamilyGate.fglist';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);close();
  };
  actions.importTemplate=async()=>{
    const files=await loadFiles('.fglist',false);
    FG.assert(files[0]&&files[0].size<=220000,'请选择晴窗导出的规则模板。');
    editor={template:FGImport.readTemplate(await files[0].text(),get())};
    modal('核对模板中的规则',tip('确认后会替换本机草稿，可在版本与撤销里恢复。配对和摘要开关将保留，不会自动发送。','caution')+
      reviewMarkup(editor.template,get()),btn('close','取消')+btn('applyTemplate','替换草稿','check','primary'),true);
  };
  actions.applyTemplate=async()=>{
    await change(p=>p.groups=copy(editor.template.groups));selected=group()?.id||'';close();go('sites');toast('模板已导入，尚未发送。');
  };
  function reviewMarkup(p,previous) {
    const stats=FG.stats(p),over=FG.conflicts(p);
    const lines=p.groups.map(g=>{
      const o=previous?.groups.find(x=>x.id===g.id);
      const changed=!o?'新增':JSON.stringify(o)!==JSON.stringify(g)?'有修改':'不变';
      const gone=o?.rules.filter(old=>!g.rules.some(x=>FG.ruleKey(x)===FG.ruleKey(old)))||[];
      return `<details ${changed==='不变'?'':'open'}><summary>${e(g.name)}　${tag(changed)}　${e(g.enabled?FG.planText(g.schedule):'整组暂停')}</summary>
        ${g.rules.map(r=>{
          const was=o?.rules.find(x=>FG.ruleKey(x)===FG.ruleKey(r));
          if(!was&&r.state==='off')return '';
          const prefix=was&&was.state!==r.state?FG.labels[was.state]+' → ':'';
          return `<p class="small break">${tag(prefix+FG.labels[r.state],r.state==='allow'?'good':r.state==='deny'?'no':'')}
          ${e(FG.display(r))}　${e(FG.scopes[r.scope])}</p>`;
        }).join('')}
        ${gone.map(r=>`<p class="small break">${tag('移除','warn')} ${e(FG.display(r))}，原为${FG.labels[r.state]}</p>`).join('')}</details>`;
    }).join('');
    const removed=(previous?.groups||[]).filter(x=>!p.groups.some(y=>y.id===x.id));
    return `<div class="pile"><div class="row">${tag(stats.groups+' 个组','good')}${tag(stats.scheduled+' 组有时段')}
      ${tag(p.share?'摘要需接收端同意':'关闭并清除摘要',p.share?'':'warn')}${tag(p.inside?'站内检查需双方同意':'不检查站内跳转')}</div>
      ${tip('未列出的网页默认拦截。启用时仅处理此浏览器资料中的新网页导航。开放项仍受其他禁用项、时间和浏览器原有策略限制。')}
      ${stats.broad?tip('有 '+stats.broad+' 项涉及全部子域、本地路径或变化端口，请核实范围。路径将加密传至家庭电脑。','caution'):''}
      ${!stats.allow?tip('当前没有可用的开放项，请核对时段和暂停状态。','caution'):''}
      ${over.length?tip(over.slice(0,4).join('。')+'。共 '+over.length+' 处重叠。','caution'):''}
      ${lines}
      ${removed.map(x=>tip('移除组　'+x.name+'。原有禁用项也会撤销。','caution')).join('')}</div>`;
  }
  actions.review=()=>{
    const p=get();
    FG.validate(p);
    FG.assert(p.groups.some(g=>g.rules.some(r=>r.state==='allow')),'至少选择一个开放项再发送。');
    const demo=trial();
    modal(demo?'模拟发送 · 不改变任何真实设备':'确认发送到 '+device.name,
      reviewMarkup(p,device.sent?.policy)+(!demo?`<div class="space"><label class="check"><input type="checkbox" id="approve">我已核对接收设备和入口范围，同意在该浏览器应用。</label></div>`:''),
      btn('close','继续修改')+btn('send',demo?'运行模拟':'确认发送','send','primary'),true);
  };
  async function dispatchPacket(d) {
    FG.assert(d.lastPacket,'没有可发送的版本。');
    if(d.dir){
      const hello=await S.getPacket(d.dir,'invite');
      FG.assert(hello?.peer?.id===d.peer.id,'同步文件夹的设备不匹配，请检查是否选错目录。');
      await S.putPacket(d.dir,'policy',d.lastPacket);
    }else S.download(d.lastPacket);
    d.pending=false;
    await persist();
  }
  async function deliver(release=false){
    const d=device;
    FG.assert(!trial()&&S.inExtension,'请先在扩展里选中配对设备。');
    FG.assert(!locked,'请刷新当前页面。');
    if(d.releasing)return;
    await F.makePacket(d,release);
    d.pending=true;
    if((!d.draft.share||release)&&d.report)d.report.events=[];
    await persist();
    try{await dispatchPacket(d);}
    catch(err){close();go('devices');throw err;}
    close();go('devices');
    toast(d.dir?'已写入同步文件夹。收到回执后才会显示已应用。':'已请求下载加密文件，请在家庭电脑导入后带回回执。');
  }
  actions.send=async(d,b)=>{
    if(trial()){
      b.textContent='正在核对…';
      const r=await FGTrial.rehearse(get());
      if(!trial())return;
      lastDemo=r;
      if(device.sent)device.history=[device.sent,...device.history].slice(0,10);
      device.seq++;device.sent={seq:device.seq,at:Date.now(),policy:copy(get())};
      device.report=r.report;device.report.applied=device.seq;device.reportAt=Date.now();
      await persist();render();
      modal('模拟同步完成',`<div class="pile"><div class="testResult"><h3>${I('checkO',21)} 5 项模拟检查通过</h3><p>在本机模拟两台设备，生成 ${r.count} 条浏览器规则。</p></div>
        <div>${step(1,'两台模拟设备完成配对','核对设备标识，生成专用密钥。')}
        ${step(2,'规则包加密并签名','被改动的传输内容已拒绝。')}
        ${step(3,'接收端编译清单','根据当前时段组合开放与禁用项。')}
        ${step(4,'拒绝重复版本','较旧版本不能覆盖新设置。')}
        ${step(5,'家长端核对模拟回执','回执与清单一致。'+(get().share?'已生成虚构的拦截摘要。':'没有生成拦截摘要。'))}</div>
        ${tip('这是本机演练。没有真实远程设备参与，也没有写入浏览器策略。')}</div>`,
        btn('toTest','测试网址','test')+btn(get().share?'toReports':'toDevices',get().share?'看示例摘要':'了解配对','arrow','primary'));
    }else{
      FG.assert($('#approve')?.checked,'请先核对设备和范围。');
      await deliver();
    }
  };
  function devicesPage(){
    const x=device;
    let live='';
    if(!trial()){
      const r=x.report, age=Date.now()-(x.reportAt||0);
      live=`<section class="sheet pad pile">
      <div class="split wrap"><div class="grow"><h2>${e(x.name)}</h2>
      <p class="spaceS muted">${x.dir?'专用同步文件夹':'手动传递加密文件'}　·　${e(x.peer.id.slice(0,8).toUpperCase())}</p></div>
      ${tag(pendingText(x),F.confirmed(x)?'good':'warn')}</div>
      <div class="three"><div><p class="metricTitle">家长生成的版本</p><b>${x.seq?'v'+x.seq:'未发送'}</b></div>
      <div><p class="metricTitle">浏览器回读的版本</p><b>${r?.applied?'v'+r.applied:'暂无'}</b></div>
      <div><p class="metricTitle">最近回执</p><b>${e(date(x.reportAt))}</b></div></div>
      ${syncIssue?tip(syncIssue,'caution'):''}
      ${x.pending?tip('本机已生成加密规则，传递尚未完成。请重试。','caution'):''}
      ${!r?tip('配对需要家庭电脑输入下方核对码。接收端确认并发回回执后，才能核实应用状态。'):
        r.state==='released'?tip('接收端已确认解除本扩展规则。可以移除本机配对。'):
        r.state==='check'?tip('接收端暂未能核实新规则，请在家庭电脑上检查。','caution'):
        age>30*60000?tip('回执已超过 30 分钟。可能浏览器已退出、电脑休眠或同步未完成。','caution'):
        tip('最近一次回执中的摘要状态为'+(r.recording?'开启':'关闭')+'。站内跳转检查'+(r.inside?'已开启':'未开启')+'。本地文件访问'+(r.files?'已获浏览器允许。':'未获浏览器允许。'))}
      ${r&&!r.files&&get().groups.some(g=>g.rules.some(rule=>rule.scope==='file'&&rule.state==='allow'))?tip('本地路径还未生效，请在家庭电脑的扩展详情检查文件网址访问。','caution'):''}
      <div class="row">${!x.releasing?btn('review','预览并发送','send','primary'):''}
      ${x.dir?btn('poll','读取回执','sync'):btn('manualReport','导入回执','records')}
      ${x.lastPacket?btn('retry','重新传递上一包','send','mini'):''}
      ${btn('showLink','查看配对码','link','mini')+btn('manualReport','手动导入回执','plus','mini flat',!x.dir?'hidden':'')}</div>
      <details><summary>连接管理</summary><div class="pile space">
      <div class="row">${x.dir?btn('reauthorize','重新授权同步目录','folder','mini'):''}${btn('exportLink','导出配对文件','link','mini')}${!r?btn('relink','刷新并重发配对','sync','mini'):''}
      ${x.lastPacket?btn('exportPacket','导出最新加密包','send','mini'):''}${btn('changeFolder','绑定专用同步目录','folder','mini')}</div>
      ${tip('解除配对将请求家庭电脑移除晴窗的浏览器规则。不会删除系统策略、浏览器个人资料或个人文件。','caution')}
      <div class="row">${r?.state==='released'?btn('forget','移除此配对','trash','danger'):x.releasing?
        btn('renewRelease','重发解除请求','sync','danger'):btn('release','请求解除配对','close','danger')}</div>
      </div></details></section>`;
    }
    return header('家庭设备','每台电脑单独配对。同步文件夹由家庭自行提供。',btn('connect','添加家庭电脑','plus','primary'))+
      `<div class="pile">${live}${trial()?`<section class="sheet pad pile"><div class="split wrap">
        <div><h2>先试一次两端同步</h2><p class="muted spaceS">使用当前草稿在这台电脑演练，数据不会离开本机。</p></div>
        ${btn('review','开始演练','play','subtle')}</div>${lastDemo?tip('最近演练通过 5 项本机检查。实际异地传递仍需两端配对。'):''}</section>`:''}
        <section class="sheet pad"><h3>切换管理对象</h3>${devicesList()}</section>
        <section class="sheet pad"><h3>异地使用的前提</h3>
        ${step(1,'两端各安装一次晴窗扩展','在家庭电脑选择“接收管理”，在自己的电脑选择“我是家长”。建议先用独立测试资料。')}
        ${step(2,'用专用文件夹交换配对资料','选择双方已经同步的私有文件夹。不同孩子、设备不能共用同一个目录。没有同步工具可手动传递 .fg 文件。')}
        ${step(3,'核对并发送','请家人在家庭电脑输入家长端显示的配对码。之后浏览器运行时约每分钟检查一次，本机保存的旧规则离线仍有效。')}
        ${tip('没有提供云盘或中继服务。同步软件必须已在两台电脑运行，且双方有权读写同一专用目录。文件夹授权失效时需要本机重新选择。')}</section></div>`;
  }
  function devicesList(){
    return [store.demo,...store.devices].map(x=>{
      const id=x===store.demo?'demo':x.peer.id;
      return `<div class="listRow">${I('monitor',20)}<div class="grow"><b>${e(x.name)}</b>
        <p>${e(pendingText(x))}${id==='demo'?'':' · '+id.slice(0,8).toUpperCase()}</p></div>
        ${id===store.current?tag('当前','good'):btn('choose','切换','chevron','mini',attrs('id',id))}</div>`;
    }).join('');
  }
  actions.switchDevice=()=>modal('选择要管理的设备',devicesList(),btn('toDevices','管理设备','devices')+btn('connect','添加电脑','plus','primary'));
  actions.choose=async d=>{
    store.current=d.id;selected='';point();syncIssue=query=reason=testValue=testTime=testDate='';
    await persist();go('sites');
  };
  actions.connect=()=>{
    if(!S.inExtension){
      modal('从离线体验到真实配对',`<div class="pile">
        ${tip('当前是双击打开的试用页。为了隔离配对私钥，真实连接只在晴窗扩展中开放。')}
        <div>${step(1,'解压完整工具包','把 app 文件夹留在固定位置。建议先使用两台电脑各自新建的 Chrome 测试资料。')}
          ${step(2,'两边都加载一次','在 Chrome 地址栏输入 chrome://extensions，开启开发者模式，点“加载已解压的扩展程序”，选包含 manifest.json 的 app 文件夹。')}
          ${step(3,'选择角色并核对设备','自己的电脑选家长，另一台选接收管理。测试资料与正式资料分开，原有系统限制保持不变。')}</div>
        ${tip('若电脑已有扩展限制，请停止操作，不要清空策略。公开发布前请由懂技术的家长陪同试用。','caution')}</div>`);
      return;
    }
    FG.assert(store.devices.length<12,'当前最多管理 12 台家庭设备。');
    modal('添加家庭电脑',`<div class="pile"><label>设备昵称<input id="peerName" maxlength="28" autocomplete="off" value="家庭电脑 ${store.devices.length+1}"></label>
      <p>先在家庭电脑选择“接收管理”并生成邀请，再选择读写同一个专用同步目录，或者导入家人提供的 fg-home.fg。</p>
      ${tip('每台家庭电脑用一个新文件夹。请勿选择个人文档、下载目录或公开文件夹。')}</div>`,
      btn('importInvite','导入邀请','link')+btn('pairFolder','选择同步文件夹','folder','primary'));
  };
  async function startPair(useFolder){
    S.realCheck();
    const name=$('#peerName').value.trim();
    FG.assert(FG.cleanLabel(name,28)&&!store.devices.some(x=>x.name===name),'请填不同的设备昵称，不要包含网址。');
    const dir=useFolder?await S.directory():null;
    const invite=dir?await S.getPacket(dir,'invite'):await S.pick();
    FG.assert(invite,'目录中还没有邀请，请先等待家庭电脑文件同步。');
    if(dir)for(const key of ['link','policy','report'])FG.assert(!await S.getPacket(dir,key),'这个目录已有配对或传输文件，请使用新邀请的专用目录。');
    const newPeer=await F.startParent(invite,name,dir);
    FG.assert(!store.devices.some(x=>x.peer.id===newPeer.peer.id),'已经添加了这台设备，请直接切换。');
    pendingPair=newPeer;
    modal('核对家庭电脑',`<div class="pile"><p>请家人现场或电话核对家庭电脑显示的设备标识，确认一致后再继续。</p>
      <p class="paircode">${newPeer.peer.id.slice(0,16).toUpperCase().match(/.{4}/g).join(' ')}</p>
      <label class="check"><input type="checkbox" id="pairCheck">我已向家人核实，设备标识一致。</label>
      ${tip('新设备从空白草稿开始。体验电脑的示例和其他设备的记录不会自动复制。')}</div>`,
      btn('close','取消')+btn('confirmPair','生成配对码','check','primary'));
  }
  actions.pairFolder=()=>startPair(true);
  actions.importInvite=()=>startPair(false);
  actions.confirmPair=async()=>{
    FG.assert($('#pairCheck').checked,'请先核实接收设备。');
    S.realCheck();
    const x=pendingPair;
    FG.assert(x,'请重新选择邀请。');
    store.devices.push(x);store.current=x.peer.id;selected='';point();
    pendingPair=null;syncIssue='';testValue='';query='';reason='';
    await persist();
    close();go('devices');
    if(x.dir)await S.putPacket(x.dir,'link',x.link);
    else S.download(x.link);
    await actions.showLink();
  };
  actions.showLink=async()=>{
    const code=await W.pairingCode(device.peer,device.me.pub);
    modal('请在家庭电脑上核对配对',`<div class="pile"><p>仅向现场家人出示下面的设备核对码，请对方在家庭电脑输入。请勿公开分享。</p><p class="paircode">${code}</p>
    <p>${device.dir?'等待目录同步后，家庭电脑选择读取配对资料。':'把 fg-pair.fg 交给家庭电脑导入。'}配对信息在 48 小时内有效。</p>
    ${tip('未收到设备回执时，不会将发送状态标记为已应用。')}</div>`,
    btn('exportLink','导出配对文件','link')+btn('toSites','去设置网站','arrow','primary'));
  };
  actions.relink=async()=>{
    FG.assert(!trial()&&!device.report,'已完成配对。');
    device.link=await W.hello(device.me,device.peer.id);
    await persist();
    if(device.dir){
      const invite=await S.getPacket(device.dir,'invite');
      FG.assert(invite?.peer?.id===device.peer.id,'请先核对专用同步文件夹。');
      await S.putPacket(device.dir,'link',device.link);
    }else S.download(device.link);
    await actions.showLink();
  };
  actions.exportLink=()=>S.download(device.link);
  actions.exportPacket=()=>S.download(device.lastPacket);
  actions.retry=async()=>{await dispatchPacket(device);render();toast('已再次传递，等待家庭电脑回执。');};
  let polling=false;
  async function poll(auto=false,manual=null) {
    const x=device;
    if(trial()||polling||locked||(!manual&&!x.dir))return;
    polling=true;
    try {
      const m=manual||await S.getPacket(x.dir,'report');
      if(device!==x)return;
      if(!m){if(!auto)toast('还没有收到回执。请等待传输完成。');return;}
      if(x.reportSeq===m.seq&&m.from===x.peer.id&&m.to===x.me.pub.id){
        if(!auto)toast('已是最近收到的回执。');syncIssue='';return;
      }
      await F.receiveReport(x,m);
      if(x.report?.applied===x.seq)x.pending=false;
      await persist();syncIssue='';
      if(device!==x)return;
      if(!$('#modal').open){
        if((page==='reports'||page==='devices')&&!['INPUT','SELECT'].includes(document.activeElement?.tagName))render();else shell();
      }
      if(!auto)toast(F.confirmed(x)?'已确认浏览器中的清单版本。':'已收到设备状态。');
    }catch(err){
      if(device===x)syncIssue=S.userError(err);
      if(!auto){if(page==='devices')render();throw err;}
      if(page==='devices'&&!$('#modal').open)render();
    }finally{polling=false;}
  }
  actions.poll=()=>{if(!device.dir)return actions.manualReport();return poll();};
  actions.manualReport=async()=>poll(false,await S.pick());
  actions.reauthorize=async()=>{
    FG.assert(await S.access(device.dir,true),'授权未成功。请重新选择同一个目录。');
    await poll();
  };
  actions.changeFolder=async()=>{
    const dir=await S.directory();
    const f=await S.getPacket(dir,'invite');
    FG.assert(f?.peer?.id===device.peer.id,'此文件夹缺少匹配的设备邀请，请选择正确的同步目录。');
    const link=await S.getPacket(dir,'link');
    FG.assert(!link||link.peer?.id===device.me.pub.id,'该目录与另一台家长电脑关联。');
    device.dir=dir;await persist();
    await S.putPacket(dir,'link',device.link);
    render();toast('目录已绑定，请确认家庭电脑也使用相同的专用目录。');
  };
  actions.release=()=>modal('确定请求解除配对？',`<div class="pile">
    ${tip('家庭电脑验证签名后，将停止本扩展的限制并清空本机摘要。该浏览器的原有系统策略不会改变。','caution')}
    <p>目标设备　<b>${e(device.name)}</b></p>
    <label class="check"><input type="checkbox" id="releaseOK">确认停止此设备的晴窗管理。</label></div>`,
    btn('close','取消')+btn('releaseOK','发送解除请求','close','danger solid'));
  actions.releaseOK=async()=>{FG.assert($('#releaseOK').checked,'请确认解除操作。');await deliver(true);};
  actions.renewRelease=async()=>{
    FG.assert(device.releasing&&device.report?.state!=='released','不需要重新发送解除请求。');
    if(Date.now()-device.lastPacket.at<FGWire.ttl-60000)return actions.retry();
    device.releasing=false;return deliver(true);
  };
  actions.forget=async()=>{
    FG.assert(device.report?.state==='released','仍在等待家庭电脑确认。');
    store.devices=store.devices.filter(x=>x!==device);store.current='demo';point();
    await persist();go('devices');toast('已移除此设备的本机配对资料。专用目录请由家庭自行清理。');
  };
  actions.privacy=()=>modal('隐私与数据',`<div class="pile">
    <p><b>最少记录</b>　只在家长允许、接收端知情并授权时记录匹配拦截的顶层网页错误。数据包含域名、按小时合并的时间、原因和次数。不会读取浏览历史、网页正文、Cookie 或搜索词。</p>
    <p><b>保留时间</b>　记录最多保留 7 天、240 个分组。浏览器运行时自动整理，离线时需下次启动。同步工具的历史版本、回收站、手动下载的加密文件不由晴窗清理。</p>
    <p><b>密钥和记录</b>　每对设备各自生成密钥，私钥仅保存在本机浏览器扩展数据中。专用文件夹传递公开配对资料、加密规则和回执。同步服务仍能看到文件大小和时间。</p>
    <p><b>试用数据</b>　双击打开的体验版只保存本机示例和草稿。不要填写含私人信息的路径或真实认证链接。</p>
    ${tip('不上传到项目服务器，不读取其他浏览器。家庭成员应知道正在启用哪些保护，并有机会共同调整规则。')}</div>`);
  actions.startGuide=()=>modal('三分钟看效果',`<div>
    ${step(1,'试试一开一关','在哔哩哔哩里开放视频播放页、禁用直播间。到访问预演，分别点两个示例。')}
    ${step(2,'设置时间再预测','把上学日调整为 17 点到 20 点。测试同一天的 16 点与 18 点，查看原因。')}
    ${step(3,'模拟异地下发','点模拟发送，再看示例摘要和版本记录。你可以随时恢复体验清单。')}
    ${tip('整个体验流程不会安装扩展、改系统策略或连接真实家庭设备。')}</div>`,
    btn('toHelp','试用对照','records')+btn('toDevices','如何连接电脑','devices')+btn('toSites','开始试用','arrow','primary'));
  const checks=[
    ['整组开放、逐项禁用','开放一个域名和子域，禁用其中的直播站。分别测试两个网址。','sites'],
    ['只开放一节课','用“仅此网页”测试指定路径，再测试它的相邻课程。','test'],
    ['时间默认全天','只给娱乐组设周末时段，确认学习组不受影响。','time'],
    ['不合适的入口','检查短视频独立入口，并留意获准视频页里的推荐内容。','test'],
    ['记录尽量少','确认摘要只有域名、所在小时、原因和次数，关闭后不再新增。','reports'],
    ['异地下发','需要两台真机。家长发送后核对接收端版本及实际访问结果。','devices'],
    ['设置能撤销','撤销一次改动，并试着把旧版本恢复到草稿。','history']
  ];
  function checklist(){
    const values=store.feedback||{};
    const counts=['pass','change','later'].map(k=>checks.filter((_,i)=>(values[i]||'later')===k).length);
    return `<section class="sheet pad"><div class="split wrap"><h3>试用对照</h3>
      <div class="pack">${tag('符合 '+counts[0],'good')}${tag('待改 '+counts[1],'warn')}${tag('未测 '+counts[2])}</div></div>
      <p class="small spaceS">按自己的实际体验打勾。这里不打安全分，选择只存在家长电脑，不会上传。</p>
      ${checks.map(([title,desc,dest],i)=>`<div class="listRow verifyRow"><div class="grow">
        <b>${i+1}　${title}</b><p>${desc}</p></div>${btn('nav','去查看','chevron','mini flat',attrs('page',dest))}
        <select class="feedback" data-case="${i}" aria-label="${e(title)}的试用结果">
        ${pick('later','尚未测试',values[i]||'later')}${pick('pass','符合预期',values[i])}${pick('change','需要改进',values[i])}</select></div>`).join('')}
      <p class="small spaceS">当前还不覆盖所有浏览器、应用、已打开的页面和视频画面。请不要用不适宜内容做测试。</p></section>`;
  }
  function helpPage(){
    return header('使用帮助','先用示例核对效果，再考虑让家庭电脑接收。')+`<div class="pile">${checklist()}
      <section class="sheet pad pile"><h3>快速上手</h3><div class="row">${btn('startGuide','三分钟试用','play','subtle')}${btn('rulesHelp','权限说明','shield')}${btn('toDevices','两台电脑配对','devices')}${btn('privacy','隐私与保留','lock')}</div>
      <details open><summary>新增网站为什么有时还要手动补入口？</summary><p>内置清单列出常见站点。其他域名只在本地推测主站、登录和下载入口，不会探测网络。登录和下载可能跳转到别的域名，请核实原因再补最小范围。</p></details>
      <details><summary>如何处理本机回调和文件？</summary><p>输入本机地址和具体路径即可选择固定端口或变化端口。查询参数不会写入清单。文件夹末尾请加斜杠。本机文件受浏览器文件权限限制，这里不会新开端口或修改磁盘权限。</p></details>
      <details open><summary>可以过滤所有不合适的视频吗？</summary><p>晴窗控制顶层网页地址。允许的视频页仍可能推荐不合适的内容，站内跳转、已打开页面、嵌入播放器也可能不经过新的网页导航。可优先开放课程路径，只用可信内容渠道，配合平台自身的未成年人模式。</p></details>
      <details><summary>为什么没有收到回执？</summary><p>先确认设备配对和文件夹权限正常，两台电脑都联网并开启同步。家庭电脑需要开着安装晴窗的浏览器资料。睡眠、目录授权失效和文件冲突都可能导致延迟。可切换为手动文件传递。</p></details>
      <details><summary>孩子能否退出管理？</summary><p>开发者版扩展可以被停用或移除。其他浏览器、访客资料、独立应用和聊天支付都不在当前保护范围。启用前先和家人说明用途。</p></details>
      <details><summary>和旧版网站授权会冲突吗？</summary><p>旧系统策略可能继续拒绝新的开放项。当前版本只管理晴窗自身的扩展规则。请先在独立环境试用，不要清除或放宽原有策略。</p></details>
      </section>${tip('此版本仍在家庭试用阶段。请勿直接作为学校、机构或需要强制防绕过的环境使用。','caution')}</div>`;
  }
  async function init(){
    if(S.inExtension&&await S.read('home')){location.replace('home.html');return;}
    store=await S.read('guardian')||fresh();
    point();
    for(const d of [store.demo,...store.devices])if(d.report)d.report.events=FG.prune(d.report.events);
    if(location.hash==='#connect')page='devices';
    if(S.inExtension&&!await S.read('guardian')){
      await S.lock('role',async()=>{
        FG.assert(!await S.read('home'),'本浏览器已作为家庭接收端。');
        await persist();
      });
    }else await persist();
    bind(actions);
    document.addEventListener('keydown',ev=>{
      if(ev.key!=='Enter'||ev.isComposing)return;
      if(ev.target.id==='siteInput'){ev.preventDefault();run(actions.analyse);}
      if(ev.target.id==='testInput'){ev.preventDefault();run(actions.test);}
    });
    document.addEventListener('change',ev=>{
      if(ev.target.matches('.feedback')){
        store.feedback=store.feedback||{};store.feedback[ev.target.dataset.case]=ev.target.value;
        run(async()=>{await persist();render();});
      }
      if(ev.target.id==='scope')scopeHint();
      if(ev.target.classList.contains('dayType'))dayDisplay();
      if(['testTime','testDate'].includes(ev.target.id))run(()=>$('#testInput').value?showTest():showSamples());
      if(ev.target.id==='eventReason'){reason=ev.target.value;reportRows();}
    });
    document.addEventListener('input',ev=>{if(ev.target.id==='eventSearch'){query=ev.target.value;reportRows();}});
    render();
    if(!trial()&&device.dir)await poll(true);
    setInterval(()=>{
      if(!trial()&&device.dir&&document.visibilityState==='visible')run(()=>poll(true));
      let expired=false;
      for(const d of [store.demo,...store.devices]){
        if(!d.report)continue;
        const kept=FG.prune(d.report.events);
        if(kept.length!==d.report.events.length){d.report.events=kept;expired=true;}
      }
      if(expired)run(async()=>{await persist();if(page==='reports'&&!$('#modal').open)render();});
      else if(page==='reports'&&!$('#modal').open)reportRows();
    },20000);
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible'&&!trial()&&device.dir)run(()=>poll(true));
    });
  }
  init().catch(error=>{
    $('#main').innerHTML=`<section class="sheet pad pile"><h2>暂时无法打开控制台</h2>${tip(S.userError(error)||'请重新打开。','caution')}<p>请使用完整解压的工具包和支持本站点存储的 Chrome。数据仍在原浏览器中。</p></section>`;
  });
})();
