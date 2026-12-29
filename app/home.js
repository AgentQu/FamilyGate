/* Child-facing device page. Enrollment is visible, local and revocable. */
(function(){
  'use strict';
  const S=FGStore,F=FGFlow,W=FGWire;
  const {$,e,mark,I,date,btn,tip,tag,bind,run,modal,close,toast}=UI;
  let home=null,link=null;
  const show=body=>{$('#home').innerHTML=mark()+`<div class="pile">${body}</div>`;};
  const identity=id=>id.slice(0,16).toUpperCase().match(/.{4}/g).join(' ');
  const privacy=()=>`<section class="sheet pad pile">
    <h3>这台电脑会分享什么？</h3>
    <p>只有在家长和本机都同意，并且浏览器已授权时，才汇总被阻止的网页。成功打开的网页、搜索词、聊天、页面内容和浏览历史都不会进入摘要。</p>
    <p>每条摘要只包含域名、所在小时、拦截原因和次数。最近 7 天最多 240 条，浏览器运行时清理。手动传出的文件与同步工具的旧版本需要家人另行清理。</p>
    <p>接收端可另外开启站内跳转检查。它使用同一项网页导航权限，只在本机检查网页内部切换的地址。若未同意摘要，跳转结果不会写入浏览记录。</p>
    <p class="small">晴窗不承诺识别视频内容。拦截只适用于此浏览器个人资料里的新网页导航。网站内容或应用有问题时，请及时告诉家人。</p></section>`;
  function render(){
    if(!home){
      show(`<section class="sheet pad pile"><div><h1>这台电脑接收家长设置</h1><p class="muted">第一步，请与家人一起选择传递方式。</p></div>
        <div class="two"><button class="pickCard" data-act="inviteFolder">${I('folder',30)}<h3>用家庭同步文件夹</h3>
        <p>在双方已经同步的空间里新建专用空文件夹。配对后自动接收，浏览器运行时约一分钟检查一次。</p>
        <b class="green">选择文件夹　${I('arrow')}</b></button>
        <button class="pickCard" data-act="inviteManual">${I('link',30)}<h3>手动传文件</h3>
        <p>导出邀请交给家长。以后每次修改都要手动导入规则并带回回执。</p>
        <b class="green">生成邀请　${I('arrow')}</b></button></div>
        ${tip('未完成配对或尚未收到第一份清单时，晴窗不会限制访问。同步软件需要家庭自行准备。')}
        <div>${btn('back','重新选择角色','left','flat')}</div></section>`+privacy());return;
    }
    const h=home;
    if(!h.peer){
      show(`<section class="sheet pad pile">
        <div><h1>与家长核对设备</h1><p class="muted">邀请生成后 48 小时内有效。请只把邀请交给自己的家人。</p></div>
        <div><p class="small">本机设备标识，请让家长核对</p>
        <div class="paircode spaceS">${identity(h.me.pub.id)}</div></div>
        <p>${h.dir?'家长在自己的扩展里添加家庭电脑，选择相同的专用同步文件夹。':'将 fg-home.fg 交给家长。家长导入后，请把生成的 fg-pair.fg 带回此处。'}</p>
        <div class="row">${h.dir?btn('readLink','读取配对资料','sync','primary'):''}${btn('manualLink','导入配对文件','link',h.dir?'':'primary')}
        ${btn('exportInvite','导出邀请','send','mini')}${h.dir?btn('rewriteInvite','重新写入邀请','folder','mini'):''}</div>
        <div id="pairFields"></div>
        <div class="row">${btn('renew','刷新邀请有效期','sync','mini flat')}${btn('cancel','取消本次邀请','close','mini flat')}</div>
      </section>`+privacy());
      if(link)pairFields();
      return;
    }
    if(h.status==='released'){
      show(`<section class="sheet pad pile"><h1>已解除晴窗管理</h1>
        <p>已移除本扩展的动态规则并清空摘要。其他系统和浏览器限制未改动。</p>
        ${tip(h.dir&&!h.unsent?'解除回执已写入同步文件夹。':'请先把解除回执交给家长，再清理本机配对。',h.unsent?'caution':'')}
        <div class="row">${btn('exportLast','导出解除回执','send','primary')}${btn('removeReleased','清理本机配对','trash')}</div>
        </section>`);return;
    }
    const active=h.status==='active';
    const title=active?'正在使用家庭网站清单':h.status==='check'?'请家人检查规则':'配对完成，等待清单';
    const recording=h.recording&&h.consent;
    const groups=h.policy?.groups||[];
    const summary=groups.map(g=>{
      const on=g.enabled&&FG.active(g.schedule);
      const rules=g.rules.filter(r=>r.state!=='off');
      return `<details><summary>${e(g.name)}　${tag(!g.enabled?'暂停':on?FG.planText(g.schedule):'时段外',on?'good':'warn')}</summary>
        <p class="small">${e(FG.planText(g.schedule))}　禁用优先</p>
        ${rules.map(r=>`<div class="listRow"><div class="grow"><b>${e(r.label)}</b><p>${e(FG.display(r))}</p></div>
          ${tag(FG.labels[FG.effective(g,r)],r.state==='allow'&&on?'good':'no')}</div>`).join('')}</details>`;
    }).join('');
    show(`<section class="sheet pad pile">
      <div class="split"><div class="grow"><h1>${title}</h1><p class="muted">${h.applied?'版本 '+h.applied+'　·　'+e(date(h.at)):'家长发送第一份设置后才会开始管理。'}</p></div>
        ${tag(h.dir?'文件夹同步':'手动传递',h.dir?'good':'')}</div>
      ${h.problem?tip(h.problem,'caution'):''}
      <div class="hint ${recording?'caution':''}">${I(recording?'records':'lock',20)}<div>
        <b>拦截摘要${recording?'已开启，家长可以查看':'未开启'}</b>
        <p>${recording?'家长可看到被拦网页的域名、小时、原因和次数。未授权网站不一定有害。':'未收集访问摘要。家长仍可看到规则生效状态。'}</p></div></div>
      <p class="small">站内跳转检查　${h.inside?'已开启':'未开启'}　·　网页内部换地址时也检查规则，不会检查画面内容。</p>
      <p class="small">上次本机检查　${e(date(h.lastSeen))}　·　${h.dir?'请保持此浏览器运行，确保文件夹同步正常。':'如需更新，请导入家长发送的 fg-policy.fg。'}</p>
      <div class="row">${h.dir?btn('refresh','立即同步','sync','primary'):''}
        ${btn('importPolicy','导入家长规则','link',h.dir?'':'primary')}${btn('exportReport','导出最新回执','send')}
        ${btn('check','刷新显示','sync','mini flat')}</div>
      <details><summary>传递方式与授权</summary>
        <div class="row space">${h.dir?btn('restoreAccess','重新授权文件夹','folder','mini'):''}
        ${btn('useDir','连接专用文件夹','folder','mini')}
        ${!h.insideConsent?btn('insideOn','同意站内跳转检查','shield','mini'):btn('insideOff','停止站内跳转检查','shield','mini')}
        ${!h.consent?btn('optIn','同意分享拦截摘要','records','mini'):btn('optOut','停止分享并清空摘要','close','mini danger')}
        </div><p class="small spaceS">网址记录属于个人信息，开启前请家人一起阅读下方说明。停止分享后，已发出的副本可能仍在家长电脑和同步服务里。</p></details>
      ${h.policy?.groups.some(g=>g.rules.some(r=>r.scope==='file'&&r.state!=='off'))&&!h.files?tip('文件网址未获授权，请家长核实。','caution'):''}
    </section>${summary?`<section class="sheet pad pile"><h3>家人设置的入口</h3>${summary}</section>`:''}${privacy()}`);
  }
  async function reload(){home=await S.read('home')||null;render();}
  async function call(type='sync',packet=null) {
    const response=await chrome.runtime.sendMessage({type,packet});
    await reload();
    FG.assert(response?.ok,response?.error||'请检查同步状态。');
    return response;
  }
  async function invite(useFolder) {
    S.realCheck();
    const dir=useFolder?await S.directory():null;
    if(dir)await S.fresh(dir);
    await S.lock('role',async()=>{
      FG.assert(!await S.read('guardian')&&!await S.read('home'),'当前资料已有角色，请刷新页面。');
      const fresh=await F.startHome(dir);
      await S.write('home',fresh);
      home=fresh;
    });
    render();
    if(dir)await S.putPacket(dir,'invite',home.invite);
    else S.download(home.invite);
  }
  function pairFields(){
    $('#pairFields').innerHTML=`<div class="pile">
      <label>输入家长屏幕上的 16 位配对码<input id="code" autocomplete="off" spellcheck="false" placeholder="请直接向家人核对" maxlength="24"></label>
      <label class="check"><input type="checkbox" id="informed">我和家人已核对设备，同意由这台家长电脑调整可访问的网站和时间。</label>
      <label class="check"><input type="checkbox" id="inside">可选　检查网页内部的地址跳转，命中禁用项时切换到提示页。需要网页导航权限。</label>
      <label class="check"><input type="checkbox" id="summary">可选　允许分享被拦截的网页域名、所在小时、原因和次数，保留 7 天。浏览器将请求网页导航权限。</label>
      ${tip('请勿把配对码放进同步文件夹。未勾选摘要时只回传清单生效状态。')}
      ${btn('finish','确认配对','check','primary')}</div>`;
    $('#code').focus();
  }
  async function readLink(manual){
    const m=manual?await S.pick():await S.getPacket(home.dir,'link');
    FG.assert(m,'尚未收到家长配对文件，请等文件同步完成。');
    await W.readHello(m,home.me.pub.id);
    link=m;pairFields();
  }
  async function finish(){
    FG.assert($('#informed')?.checked,'请与家人共同核对后再确认。');
    const code=$('#code').value;
    const wants=$('#summary').checked;
    const inside=$('#inside').checked;
    const granted=(wants||inside)?await chrome.permissions.request({permissions:['webNavigation']}):false;
    const consent=wants&&granted;
    await S.lock('receiver',async()=>{
      const h=await S.read('home');
      await F.finishLink(h,link,code,consent,inside&&granted);
      await S.write('home',h);
    });
    link=null;
    await call('activate');
    toast((wants||inside)&&!granted?'未授予导航权限，相关可选功能保持关闭。':'配对完成。');
  }
  async function update(fn){
    await S.lock('receiver',async()=>{
      const h=await S.read('home');
      FG.assert(h&&home&&h.me.pub.id===home.me.pub.id,'配对已更改，请刷新。');
      await fn(h);await S.write('home',h);
    });
    await reload();
  }
  async function clearLocal(){
    await S.lock('receiver',async()=>{
      const h=await S.read('home');
      FG.assert(h&&(!h.peer||h.status==='released'),'请先由家长解除配对。');
      await S.drop('home');
    });
    await chrome.permissions.remove({permissions:['webNavigation']});
    location.replace('setup.html');
  }
  const actions={
    back:()=>location.replace('setup.html'),
    inviteFolder:()=>invite(true),inviteManual:()=>invite(false),
    exportInvite:()=>S.download(home.invite),
    readLink:()=>readLink(false),manualLink:()=>readLink(true),finish,
    rewriteInvite:async()=>{
      FG.assert(await S.access(home.dir,true),'没有目录权限，请重新授权。');
      await S.putPacket(home.dir,'invite',home.invite);toast('已写入家庭邀请。');
    },
    renew:async()=>{
      link=null;
      await update(async h=>{FG.assert(!h.peer,'配对已完成。');h.invite=await W.hello(h.me);});
      if(home.dir)await S.putPacket(home.dir,'invite',home.invite);else S.download(home.invite);
    },
    cancel:()=>modal('取消本机邀请',tip('会清空尚未配对的本机标识。已生成的文件需要家人自行清理。','caution'),
      btn('close','返回')+btn('clear','确认取消','trash','danger')),
    check:reload,clear:clearLocal,refresh:async()=>{
      const r=await call();
      toast(r.problem||'已检查家庭电脑上的设置。',!!r.problem);
    },
    importPolicy:async()=>{const m=await S.pick();await call('sync',m);toast('已在本机核对设置。');},
    exportReport:async()=>{await call();S.download(home.lastReport);},
    exportLast:()=>S.download(home.lastReport),
    removeReleased:()=>modal('配对资料清理',tip('请先确认家长拿到解除回执。清理后需要从头配对。','caution'),
      btn('close','返回')+btn('clear','清理本机配对','trash','danger')),
    restoreAccess:async()=>{
      FG.assert(await S.access(home.dir,true),'没有目录权限。');
      await call();
    },
    useDir:async()=>{
      const dir=await S.directory();
      const inv=await S.getPacket(dir,'invite');
      if(!inv)await S.fresh(dir);
      else FG.assert(inv.peer?.id===home.me.pub.id,'设备邀请不匹配，不能覆盖。');
      await S.putPacket(dir,'invite',home.invite);
      await update(h=>{h.dir=dir;});
      await call();toast('已连接，请让家长绑定相同的专用目录。');
    },
    insideOn:async()=>{
      const granted=await chrome.permissions.request({permissions:['webNavigation']});
      FG.assert(granted,'未授权，站内跳转检查保持关闭。');
      await update(h=>{h.insideConsent=true;});await call();
    },
    insideOff:async()=>{
      await update(h=>{h.insideConsent=false;h.inside=false;h.dirty=true;});
      if(!home.consent)await chrome.permissions.remove({permissions:['webNavigation']});
      await call();
    },
    optIn:async()=>{
      const granted=await chrome.permissions.request({permissions:['webNavigation']});
      FG.assert(granted,'未获浏览器授权，保持关闭。');
      await update(h=>{h.consent=true;});await call();
    },
    optOut:async()=>{
      await update(h=>{h.consent=false;h.recording=false;h.events=[];h.dirty=true;});
      if(!home.insideConsent)await chrome.permissions.remove({permissions:['webNavigation']});
      await call();toast('摘要已停止，本机记录已清空。');
    }
  };
  async function init(){
    S.realCheck();
    if(await S.read('guardian')){location.replace('index.html');return;}
    bind(actions);
    await reload();
    if(home?.peer&&home.status!=='released')run(()=>call('activate'));
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible'&&home?.peer&&!$('#modal').open)run(reload);
    });
  }
  run(init);
})();
