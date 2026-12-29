/* Render the small Markdown subset used in the bundled, offline family guide. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const escape=x=>x.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function inline(source) {
  return escape(source)
    .replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https:\/\/[a-z0-9.-]+\/[\w./-]+)\)/g,'<a href="$2" target="_blank" rel="noreferrer">$1</a>');
}
function render(){
  const input=fs.readFileSync(path.join(root,'docs/GUIDE.md'),'utf8').replaceAll('\r\n','\n');
  let out='',links=[],section=0;
  for(const block of input.trim().split(/\n\n+/)){
    const line=block.trim();
    if(line.startsWith('# '))continue;
    if(line.startsWith('## ')){
      const heading=inline(line.slice(3));section++;
      links.push(`<a href="#part${section}">${String(section).padStart(2,'0')}　${heading}</a>`);
      if(section>1)out+='</section>';
      out+=`<section id="part${section}"><h2>${heading}</h2>`;
    }else if(line.startsWith('### '))out+='<h3>'+inline(line.slice(4))+'</h3>';
    else if(line.startsWith('|')){
      const [heading,,...rows]=line.split('\n');
      const row=(s,tag)=>'<tr>'+s.slice(1,-1).split('|').map(c=>`<${tag}>${inline(c.trim())}</${tag}>`).join('')+'</tr>';
      out+='<div class="table"><table><thead>'+row(heading,'th')+'</thead><tbody>'+rows.map(r=>row(r,'td')).join('')+'</tbody></table></div>';
    }else if(/^\d+\. /.test(line)){
      const start=parseInt(line,10);
      out+=`<ol start="${start}">`+line.split('\n').map(item=>'<li>'+inline(item.replace(/^\d+\. /,''))+'</li>').join('')+'</ol>';
    }else if(line.startsWith('![')){
      const [,caption,file]=line.match(/^!\[([^\]]+)\]\(([a-z-]+\.png)\)$/);
      out+=`<figure><img src="docs/${file}" alt="${escape(caption)}"><figcaption>${escape(caption)}</figcaption></figure>`;
    }else out+='<p'+(line.startsWith('**')?' class="tip"':'')+'>'+inline(line)+'</p>';
  }
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>晴窗 0.1.0 · 家长操作手册</title><link rel="icon" href="app/assets/icon32.png">
<style>
*{box-sizing:border-box}html{scroll-padding-top:22px}body{margin:0;background:#f4f6f3;color:#19382f;font:16px/1.85 "Segoe UI","Microsoft YaHei UI",sans-serif}
main{max-width:1190px;margin:auto;display:grid;grid-template-columns:240px minmax(0,1fr);gap:40px;padding:38px 24px}aside{position:sticky;top:30px;align-self:start}
.logo{display:flex;align-items:center;gap:12px;font-size:24px;font-weight:700}.logo small{font-size:14px;color:#586b62}nav{display:grid;padding:28px 0;gap:4px}a{color:#136048}nav a,.btn{padding:8px 10px;border-radius:9px;text-decoration:none;font-size:15px}nav a:hover{background:#deeee4}
.btn{display:block;text-align:center;background:#156750;color:#fff;font-weight:600;padding:12px}article{background:#fff;border:1px solid #dfe6df;padding:clamp(15px,4vw,46px);border-radius:22px;min-width:0}h1,h2,h3{line-height:1.4}h1{margin-top:0}h2{padding-top:25px;border-top:1px solid #dfe6df;margin:36px 0 14px}h3{font-size:18px;margin-top:26px}li+li{margin-top:10px}ol{padding-left:1.4em}li::marker{font-weight:bold;color:#1e775a}code{background:#f0f4ef;border-radius:5px;padding:2px 5px;overflow-wrap:anywhere;font-family:Consolas,monospace;font-size:.94em}.tip{padding:13px 17px;border-left:4px solid #218466;background:#edf6f0}.table{overflow-x:auto}table{border-collapse:collapse;width:100%;line-height:1.65;text-align:left;font-size:15px}th,td{border-bottom:1px solid #dde6df;vertical-align:top;padding:12px 10px}th{background:#edf4ef}td:first-child{min-width:115px;font-weight:600}figure{margin:24px 0;text-align:center}figure img{max-width:100%;border:1px solid #dfe6df;border-radius:10px}figcaption{color:#507164;font-size:14px}
@media(max-width:830px){main{display:block;padding:15px}aside{position:static;padding:10px 5px 20px}nav{grid-template-columns:1fr 1fr;gap:0;padding:12px 0}nav a{font-size:13px;padding:4px}h1{font-size:24px}}
@media print{aside{display:none}main{display:block;padding:0}article{padding:0;border:0}tr,figure,li{break-inside:avoid}h2,h3{break-after:avoid}body{font-size:11pt;background:white}}
</style></head>
<body><main><aside><div class="logo"><img src="app/assets/icon48.png" width="40" height="40" alt="">晴窗 <small>FamilyGate</small></div>
<nav aria-label="手册目录">${links.join('\n')}</nav><a class="btn" href="app/index.html" target="_blank" rel="noopener">打开离线体验 →</a></aside>
<article><h1>晴窗 0.1.0 家长操作手册</h1>${out}</section></article></main></body></html>
`;
}
if(require.main===module)fs.writeFileSync(path.join(root,'GUIDE.html'),render());
module.exports={render};
