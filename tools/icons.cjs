// Original scalable mark. Generate small RGBA PNGs without an external asset pipeline.
'use strict';
const path=require('node:path'), fs=require('node:fs'),z=require('node:zlib');
const out=path.resolve(__dirname,'../app/assets');
fs.mkdirSync(out,{recursive:true});
function number(n){const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b;}
function crc(bytes) {
  let x=-1;
  for(const b of bytes){
    x^=b;
    for(let i=0;i<8;i++)x=x&1?(x>>>1)^0xedb88320:x>>>1;
  }
  return number(~x);
}
function chunk(tag,payload) {
  const body=Buffer.concat([Buffer.from(tag),payload]);
  return Buffer.concat([number(payload.length),body,crc(body)]);
}
function pixel(x,y){
  const round=(cx,cy,w,h,r)=>Math.hypot(Math.max(0,Math.abs(x-cx)-w/2+r),Math.max(0,Math.abs(y-cy)-h/2+r))<=r;
  if(!round(32,32,63,63,16))return [0,0,0,0];
  const green=[23,97,79,255], cream=[250,252,239,255], mint=[154,224,190,255];
  if(round(22,21.5,16,15,4))return cream;
  if(round(22,42,16,16,4))return mint;
  if(round(42,42,16,16,4))return cream;
  if(Math.hypot(x-43,y-20.5)<9.2)return [255,196,91,255];
  return green;
}
for(const n of [16,32,48,128]){
  const data=Buffer.alloc(n*(1+4*n));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const sum=[0,0,0,0];
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const c=pixel((x+(i+.5)/8)*64/n,(y+(j+.5)/8)*64/n);
      c.forEach((v,k)=>sum[k]+=v);
    }
    sum.forEach((v,k)=>data[y*(1+4*n)+4*x+1+k]=Math.round(v/64));
  }
  const head=Buffer.concat([number(n),number(n),Buffer.from([8,6,0,0,0])]);
  fs.writeFileSync(path.join(out,'icon'+n+'.png'),Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',head),chunk('IDAT',z.deflateSync(data)),chunk('IEND',Buffer.alloc(0))]));
}
// Multi-resolution Windows shortcut, using the same original PNGs.
const sizes=[16,32,48,128], offset=6+16*sizes.length;
const icon=Buffer.alloc(offset);
icon.writeUInt16LE(1,2);icon.writeUInt16LE(sizes.length,4);
let index=offset;
const bodies=sizes.map((n,i)=>{
  const body=fs.readFileSync(path.join(out,'icon'+n+'.png')),start=6+16*i;
  icon[start]=n;icon[start+1]=n;icon.writeUInt16LE(1,start+4);icon.writeUInt16LE(32,start+6);
  icon.writeUInt32LE(body.length,start+8);icon.writeUInt32LE(index,start+12);index+=body.length;
  return body;
});
fs.writeFileSync(path.join(out,'FamilyGate.ico'),Buffer.concat([icon,...bodies]));
