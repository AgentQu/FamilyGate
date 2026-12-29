/* Whitelisted import only. Plain URLs, or the exact-host subset of legacy Chrome
   URLAllowlist text files. Never parse a registry export, executable or script. */
(function(G){
  'use strict';
  function legacyLines(input) {
    FG.assert(typeof input==='string'&&input.length>0&&input.length<=90000,'清单为空或过大。请使用小于 90 KB 的纯文本。');
    const items=input.replace(/^\uFEFF/,'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    FG.assert(items.length>0&&items.length<=220,'每次可导入 1 至 220 行。');
    const accepted=new Map(),skipped=[];
    let duplicates=0;
    for(const [index,line] of items.entries()){
      if(!/^(?:https?:\/\/(?:\.|127\.0\.0\.1)|file:\/\/\/)/i.test(line)||/[?#*@]/.test(line)){
        skipped.push(index+1);continue;
      }
      try{
        const file=/^file:/i.test(line);
        const plain=file?line.replaceAll('%25','%'):line.replace(/^(https?:\/\/)\./i,'$1');
        const target=FG.normalizeVisit(plain);
        FG.assert(target && (file||new URL(plain).origin===target.origin),'不支持的入口。');
        const portTyped=/^https?:\/\/[^/]+:\d+(?:\/|$)/i.test(plain);
        const local=FG.local(target.hostname);
        if(local&&!portTyped&&target.pathname==='/')throw Error('本机必须指定路径。');
        const scope=file?'file':local&&!portTyped?'loop':target.pathname==='/'?'host':'prefix';
        const r=FG.rule(plain,scope,'原清单第 '+(index+1)+' 行','allow');
        if(!accepted.has(FG.ruleKey(r)))accepted.set(FG.ruleKey(r),r);
        else duplicates++;
      }catch(_){skipped.push(index+1);}
    }
    return {rules:[...accepted.values()],skipped,duplicates};
  }
  const portable=r=>['host','tree','prefix','page','root'].includes(r.scope)&&!FG.local(new URL(r.url).hostname);
  function template(p){
    FG.validate(p);
    const groups=structuredClone(p.groups).map(g=>({...g,id:FG.token(),rules:g.rules.filter(portable)})).filter(g=>g.rules.length);
    return {format:'FamilyGate-sites-1',groups};
  }
  function readTemplate(text,current){
    FG.assert(typeof text==='string'&&text.length<=220000,'请检查模板大小。');
    let file;
    try{file=JSON.parse(text);}catch(_){throw Error('不是有效的晴窗模板。');}
    FG.assert(FG.keys(file,'format groups')&&file.format==='FamilyGate-sites-1','不是有效的晴窗模板。');
    const validated=FG.validate({...current,groups:file.groups});
    FG.assert(validated.groups.length>0&&validated.groups.every(g=>g.rules.every(portable)),'该模板为空或包含本地路径。');
    return validated;
  }
  G.FGImport=Object.freeze({legacyLines,template,readTemplate});
})(globalThis);
