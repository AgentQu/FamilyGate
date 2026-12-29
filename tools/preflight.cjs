/* Release from an explicit file manifest. Do not recursively archive a workspace. */
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const app=[
  'manifest.json','index.html','guardian.js','setup.html','setup.js','home.html','home.js','notice.html','worker.js',
  'assets/main.css','assets/icon16.png','assets/icon32.png','assets/icon48.png','assets/icon128.png','assets/FamilyGate.ico',
  ...['catalog','engine','flow','import','store','suffixes','trial','view','wire'].map(x=>'lib/'+x+'.js')
].map(f=>'app/'+f);
const userFiles=[...app,'START.txt','LICENSE','THIRD_PARTY.md','third_party/MPL-2.0.txt','SECURITY.md',
  'docs/GUIDE.md','docs/roles.png','docs/access-test.png','docs/site-group.png','GUIDE.html',
  'docs/VALIDATION.md','CHANGELOG.md'];
const source=[...userFiles,'README.md','CONTRIBUTING.md','docs/preview.png','.gitignore','.gitattributes','package.json','package-lock.json',
  'tests/browser.cjs','tests/core.test.cjs','tools/icons.cjs','tools/suffixes.cjs','tools/preflight.cjs','tools/guide.cjs','tools/release.ps1'];
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const sensitive=[
  /(?:file:\/\/\/)?[a-z]:[\\/]Users[\\/][^\\/:*?"<>|\r\n]+[\\/]/i,
  /S-1-5-21-\d{5,}-\d+-\d+-\d+/i,/(?:gh[pousr]_|github_pat_)[a-z0-9_]{20,}/i,
  /-----BEGIN (?:EC |RSA |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:sk-|xox[baprs]-)[a-z0-9_-]{20,}/i, /[?&](?:code|state|access_token|refresh_token|id_token)=[^&\s]{8,}/i,
  /\bAuthorization:\s*Bearer\s+\S+/i
];
for(const n of source) {
  const full=path.join(root,n),s=fs.lstatSync(full);
  assert(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<1_500_000,'invalid package entry '+n);
  assert.equal(fs.realpathSync(full),full,'outside source root '+n);
  if(/\.(png|ico)$/.test(n))continue;
  const t=read(n);
  assert(!t.includes('\u0000')&&!t.includes('\ufffd'),'bad file encoding '+n);
  assert(!sensitive.some(re=>re.test(t)),'possible personal data or secret in '+n);
  if(n.endsWith('.json'))JSON.parse(t);
  if(n.startsWith('app/')&&n.endsWith('.js')) {
    new (require('node:vm').Script)(t,{filename:n});
    assert(!/\b(?:fetch|XMLHttpRequest|WebSocket|eval|sendBeacon|import)\s*\(/.test(t),'remote or dynamic code API '+n);
  }
  if(n.startsWith('app/')&&n.endsWith('.html')){
    for(const hit of t.matchAll(/(?:src|href)="([^"]+)"/g)){
      assert(app.includes('app/'+hit[1]),'not a local app resource '+hit[1]);
    }
  }
}
function appFiles(dir){
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>{
    const full=path.join(dir,x.name);
    assert(!x.isSymbolicLink(),'no links in distribution');
    return x.isDirectory()?appFiles(full):[path.relative(root,full).replaceAll('\\','/')];
  });
}
assert.deepEqual(appFiles(path.join(root,'app')).sort(),[...app].sort(),'unexpected files in the runtime directory');
const manifest=JSON.parse(read('app/manifest.json')),version=manifest.version;
assert.equal(version,JSON.parse(read('package.json')).version);
assert.equal(version,JSON.parse(read('package-lock.json')).version);
assert(/^\d+\.\d+\.\d+$/.test(version));
assert.deepEqual(manifest.permissions,['declarativeNetRequest','alarms']);
assert.deepEqual(manifest.optional_permissions,['webNavigation']);
assert(!manifest.host_permissions&&!manifest.content_scripts);
assert.equal(new Set(source).size,source.length);
assert.equal(read('GUIDE.html').replaceAll('\r\n','\n'),require('./guide.cjs').render(),'Regenerate GUIDE.html with node tools/guide.cjs');
for(const hit of read('GUIDE.html').matchAll(/(?:href|src)="([^"]+)"/g)){
  const path=hit[1];
  if(path.startsWith('#')||path.startsWith('https://'))continue;
  assert(userFiles.includes(path),'Guide resource is missing from the pilot package: '+path);
}
if(process.argv.includes('--manifest'))process.stdout.write(JSON.stringify({version,userFiles,source}));
else console.log('Preflight OK. Version '+version+', '+userFiles.length+' pilot files, '+source.length+' source files.');
