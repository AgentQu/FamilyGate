(async()=>{
  'use strict';
  const {mark,$,btn,I,bind,tip,toast}=UI;
  const S=FGStore;
  if(!S.inExtension){location.replace('index.html');return;}
  if(await S.read('home')){location.replace('home.html');return;}
  if(await S.read('guardian')){location.replace('index.html');return;}
  $('#setup').innerHTML=mark()+`<section class="sheet pad pile">
    <div><h1>在哪台电脑上使用？</h1><p class="muted">同一份晴窗可以扮演两个角色。每个浏览器个人资料只选择一个角色。</p></div>
    <div class="two">
      <button class="pickCard" data-act="guardian">${I('user',32)}<h2>我是家长</h2>
        <p>选择可以访问的网站，设置开放时间，查看配对设备的回执与拦截摘要。</p>
        <b class="green">打开家长端　${I('arrow',17)}</b></button>
      <button class="pickCard" data-act="home">${I('monitor',32)}<h2>接收管理</h2>
        <p>这台电脑给孩子使用。生成邀请，与家长核对后才会应用清单。</p>
        <b class="green">设置家庭电脑　${I('arrow',17)}</b></button>
    </div>
    ${tip('请先用专门的测试资料。只要未完成配对并收到第一份清单，就不会在浏览器启用限制。')}
    <p class="small">这是开发者试用版。现有系统策略可能继续阻止某些网站。不要删除原有保护或关掉安全软件。</p>
    </section>`;
  bind({guardian:()=>location.replace('index.html#connect'),home:()=>location.replace('home.html')});
})().catch(()=>UI.toast('本机数据暂时不可用，请检查浏览器。',true));
