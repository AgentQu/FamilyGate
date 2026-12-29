// Offline generation. Supply the official UTF-8 .dat file as argument 1.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {domainToASCII} = require('node:url');
const {createHash} = require('node:crypto');
const bytes = fs.readFileSync(process.argv[2]);
const source = bytes.toString('utf8');
const version = source.match(/^\/\/ VERSION: ([0-9_-]+UTC)/m)?.[1];
if (!version || !source.includes('END PRIVATE DOMAINS')) throw Error('Expected the complete publicsuffix.org list');
const ascii = source.split(/\r?\n/).map(l=>l.split('//')[0].trim()).filter(Boolean).map(entry=>{
  const pfx = entry.match(/^(!|\*\.)/)?.[0] || '';
  const body=domainToASCII(entry.slice(pfx.length));
  if(!/^[a-z0-9.-]+$/.test(body))throw Error('Invalid suffix');
  return pfx+body;
});
if(!['co.uk','github.io','com.cn','*.ck','!www.ck'].every(x=>ascii.includes(x)))throw Error('Incomplete suffix data');
const header = '// Adapted Public Suffix List data, MPL-2.0 https://mozilla.org/MPL/2.0/\n'+
  '// https://publicsuffix.org/list/public_suffix_list.dat  '+version+'\n'+
  '// SHA-256 '+createHash('sha256').update(bytes).digest('hex')+'\n';
const file=path.resolve(__dirname,'../app/lib/suffixes.js');
fs.mkdirSync(path.dirname(file),{recursive:true});
fs.writeFileSync(file, header+'globalThis.FG_SUFFIXES = new Set('+JSON.stringify(ascii.join(' '))+'.split(" "));\n');
console.log('Included suffix entries',ascii.length);
