/* Locally maintained suggestions, never a crawler. The UI must distinguish
   editorial presets from unverified names generated from a registrable domain. */
(function(G){
  'use strict';
  const {rule,group,siteBase,assert,ruleKey}=FG;
  const recipes=[
    {key:'bili',name:'哔哩哔哩',hosts:['bilibili.com','www.bilibili.com','search.bilibili.com','live.bilibili.com',
      'space.bilibili.com','t.bilibili.com','passport.bilibili.com','m.bilibili.com'],color:'rose',mark:'哔',
      note:'视频页仍可能出现相关推荐、评论和付费内容。允许搜索后，结果按平台实际展示。',
      rules:[
        ['站内搜索','search.bilibili.com','host','allow'],
        ['视频播放页','www.bilibili.com/video/','prefix','allow'],
        ['首页推荐','www.bilibili.com','root','deny'],
        ['直播间','live.bilibili.com','host','deny'],
        ['动态','t.bilibili.com','host','deny'],
        ['登录','passport.bilibili.com','host','off'],
        ['UP 主空间','space.bilibili.com','host','off'],
        ['番剧','www.bilibili.com/bangumi/','prefix','off'],
        ['手机站','m.bilibili.com','host','off'],
        ['主站所有路径','www.bilibili.com','host','off']
      ]},
    {key:'scratch',name:'Scratch 编程',hosts:['scratch.mit.edu','scratchfoundation.org','www.scratchfoundation.org'],color:'amber',mark:'S',
      note:'编辑器与社区位于同一个主机。只想编程时，可优先使用编辑器入口。',
      rules:[
        ['作品与编辑器','scratch.mit.edu/projects/','prefix','allow'],
        ['学习资料','scratch.mit.edu/ideas','prefix','allow'],
        ['社区探索','scratch.mit.edu/explore/','prefix','deny'],
        ['讨论区','scratch.mit.edu/discuss/','prefix','deny'],
        ['整个主站','scratch.mit.edu','host','off'],
        ['基金会网站','www.scratchfoundation.org','host','off']
      ]},
    {key:'mods',name:'Minecraft 模组',hosts:['modrinth.com','www.modrinth.com','cdn.modrinth.com','www.curseforge.com',
      'curseforge.com','www.mcmod.cn','mcmod.cn','zh.minecraft.wiki'],color:'leaf',mark:'M',
      note:'入口涉及不同站点。模组可运行代码，请核对作者、版本和下载来源。额外下载器或关闭杀毒的提示应当拒绝。',
      rules:[
        ['查找模组','modrinth.com/mods','prefix','allow'],
        ['模组项目页','modrinth.com/mod/','prefix','allow'],
        ['Modrinth 下载','cdn.modrinth.com/data/','prefix','allow'],
        ['中文百科','zh.minecraft.wiki','host','allow'],
        ['CurseForge 模组','www.curseforge.com/minecraft/','prefix','off'],
        ['MC 百科','www.mcmod.cn','host','off'],
        ['Modrinth 主站','modrinth.com','host','off']
      ]},
    {key:'github',name:'GitHub',hosts:['github.com','www.github.com','docs.github.com','raw.githubusercontent.com',
      'github.blog','githubstatus.com','www.githubstatus.com','release-assets.githubusercontent.com','gist.github.com'],mark:'G',color:'ink',
      note:'主站同时包含公共仓库、搜索和下载。只开放具体项目时，可添加 github.com/作者/项目/ 这样的路径前缀。',
      rules:[
        ['帮助文档','docs.github.com','host','allow'],
        ['主站与仓库','github.com','host','off'],
        ['登录入口','github.com/login','prefix','off'],
        ['全站搜索','github.com/search','prefix','deny'],
        ['代码片段','gist.github.com','host','off'],
        ['发行附件','release-assets.githubusercontent.com','host','off'],
        ['原始文件','raw.githubusercontent.com','host','off']
      ]},
    {key:'learn',name:'智慧教育',hosts:['basic.smartedu.cn','www.smartedu.cn','smartedu.cn'],mark:'学',color:'sky',
      note:'仅选择需要的学段，登录跳转可用访问预演检查。',
      rules:[['基础教育','basic.smartedu.cn','host','allow'],['门户','www.smartedu.cn','host','off']]},
    {key:'youtube',name:'YouTube',hosts:['www.youtube.com','youtube.com','m.youtube.com','youtu.be','kids.youtube.com','www.youtubekids.com'],
      mark:'Y',color:'rose',note:'独立网址可按路径拦截。站内连续切换、嵌入播放和页面推荐可能不会产生新的网络导航。',
      rules:[['普通视频','www.youtube.com/watch','prefix','allow'],['短视频','www.youtube.com/shorts','prefix','deny'],
        ['手机站短视频','m.youtube.com/shorts','prefix','deny'],['推荐首页','www.youtube.com','root','deny'],
        ['站内搜索','www.youtube.com/results','prefix','off'],['主站全部路径','www.youtube.com','host','off']]},
    {key:'short',name:'常见短视频入口',hosts:['www.douyin.com','douyin.com','www.kuaishou.com','kuaishou.com',
      'www.tiktok.com','tiktok.com','www.ixigua.com','ixigua.com'],mark:'短',color:'rose',
      note:'未授权网址本来就会被拦截。显式禁用还能覆盖其他组日后添加的开放项。本组只列常见入口。',
      rules:[['抖音及子域','douyin.com','tree','deny'],['快手及子域','kuaishou.com','tree','deny'],
        ['TikTok 及子域','tiktok.com','tree','deny'],['西瓜视频及子域','ixigua.com','tree','deny'],
        ['YouTube Shorts','www.youtube.com/shorts','prefix','deny']]}
  ];
  function instantiate(c) {
    return group(c.name,c.rules.map(([label,url,scope,state])=>rule(url,scope,label,state)));
  }
  function previewGroup(value,chosen) {
    const raw=value.trim();
    const file=FG.fileLike(raw);
    const a=FG.address(raw,file?'file':'host');
    const u=new URL(a.url);
    const orig=FG.normalizeVisit(raw);
    const recipe=chosen ? recipes.find(c=>c.key===chosen) : recipes.find(c=>c.hosts.includes(u.hostname));
    const useRecipe=!!recipe && !u.port && u.protocol==='https:';
    const local=FG.local(u.hostname);
    const fallback=file?'本地学习文件':local?'本机程序':u.hostname.length<=32?u.hostname:'自定义网站';
    const g=useRecipe?instantiate(recipe):group(fallback,[]);
    const add=r=>{if(!g.rules.some(existing=>ruleKey(existing)===ruleKey(r)))g.rules.push(r);};
    let hint=useRecipe?recipe.note:'';
    if(file){
      add(rule(raw,'file','本地路径','allow'));
      hint='路径会发往配对设备。只填写孩子电脑上的公开学习目录，末尾有斜杠表示文件夹。需要该浏览器允许扩展访问文件网址。';
    }else if(local){
      if(orig?.pathname && orig.pathname!=='/'){
        add(rule(raw,'prefix','本机固定端口与路径','allow'));
        add(rule(raw,'loop','同一路径 · 端口可变','off'));
      } else add(rule(raw,'host','仅此本机端口','allow'));
      hint='端口可变只适合已知程序的具体回调路径。这里不能启动程序，也不会开放网络端口。';
    }else if(!useRecipe){
      const hasPath=orig && orig.pathname!=='/';
      if(hasPath){
        if(!orig.pathname.endsWith('/'))add(rule(raw,'page','仅填写的网页','allow'));
        add(rule(raw,'prefix','填写的路径',orig.pathname.endsWith('/')?'allow':'off'));
      }
      add(rule(raw,'host','这个主机',hasPath?'off':'allow'));
      const base=siteBase(u.hostname);
      if(!u.port&&u.protocol==='https:'){
        for(const [sub,label] of [['','根域主站'],['www.','主站'],['login.','登录'],['account.','账号'],['docs.','文档'],
          ['help.','帮助'],['download.','下载']])add(rule(sub+base,'host',label,'off'));
      }
      hint='根据域名推测的常见入口，未联网核验。只开放你认得的地址。';
    }
    if(!file&&!local&&u.protocol==='https:'&&!u.port){
      if(useRecipe) {
        const covers=orig&&g.rules.some(r=>new RegExp(FG.expression(r)).test(orig.href));
        if(orig?.pathname&&orig.pathname!=='/'&&!orig.pathname.endsWith('/')){
          add(rule(raw,'page','仅填写的网页','off'));
          hint='要只开放这一个页面，请选“仅输入页面”。'+hint;
        }
        if(!covers&&orig?.pathname!=='/')add(rule(raw,'prefix','填写的具体路径','off'));
        if(!covers)add(rule(raw,'host','输入的主机','off'));
      }
      const base=siteBase(u.hostname);
      const treeName=(useRecipe&&recipe.key==='bili')?'bilibili.com':
        u.hostname==='www.'+base?base:u.hostname;
      add(rule(treeName,'tree','含全部下级域名','off'));
    }
    assert(g.rules.length>0,'还没有可用的入口。');
    FG.validate({...FG.empty(),groups:[g]});
    return {group:g,recipe:useRecipe?recipe.key:'',note:hint};
  }
  function meta(g) {
    const c=recipes.find(x=>x.name===g.name);
    return c||{mark:g.name[0].toUpperCase(),color:'mint',note:''};
  }
  function demo(){
    const p=FG.empty();
    for(const name of ['bili','scratch','mods'])p.groups.push(instantiate(recipes.find(c=>c.key===name)));
    return FG.validate(p);
  }
  G.FGCatalog=Object.freeze({recipes,instantiate,previewGroup,meta,demo});
})(globalThis);
