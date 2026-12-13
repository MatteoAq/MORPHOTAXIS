/* Exact multi-primitive contour parity, including dirty rebuilds and crop shifts. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
if(!process.argv[2]){console.log('Pass isolated contour candidate to check sparse traversal.');process.exit(0)}
const old=require('./tissue-render.js'),m={exports:{}};
new Function('module',fs.readFileSync(process.argv[2],'utf8'))(m);
const neo=m.exports;
let seed=18471;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let tests=0,oldWords=0,newWords=0;
for(let k=0;k<120;k++){
 const patches=Array.from({length:2+Math.floor(rnd()*30)},(_,i)=>({id:i,x:100+rnd()*900,y:100+rnd()*700,mass:6+rnd()*150,rx:14+rnd()*60,ry:8+rnd()*25,angle:rnd()*6.28}));
 let edges=patches.slice(1).map((p,i)=>({a:i,b:i+1})).filter(()=>rnd()<.3);
 let A,B;const zoom=.35+rnd()*1.8;
 for(let f=0;f<6;f++){
  for(const p of patches){p.x+=(rnd()-.5)*8;p.y+=(rnd()-.5)*8;p.angle+=(rnd()-.5)*.05}
  if(f===4)edges=edges.slice(1);
  const q=patches.map(old.geometry),bond=edges.map(e=>({a:q[e.a],b:q[e.b],e})),crop=f>=3?{x0:150,y0:130,x1:780,y1:640}:null;
  A=old.organContour(q,bond,zoom,A?.field,crop);B=neo.organContour(q,bond,zoom,B?.field,crop);tests++;
  assert.equal(!!A,!!B);if(!A)continue;
  for(const key of ['vertices','x0','y0','x1','y1','rebuilt','reused','painted','skipped','shifted'])assert.equal(A[key],B[key],key);
  assert.deepEqual(A.loops,B.loops);assert.deepEqual(A.field.mask,B.field.mask);
  const {nx,ny,ix,iy,primitives}=A.field,lo=new Int32Array(ny),hi=new Int32Array(ny);lo.fill(nx);
  for(const p of primitives.values()){
   const x0=Math.max(1,p.x0-ix),x1=Math.min(nx-1,p.x1-ix+1);if(x0>=x1)continue;
   for(let j=Math.max(1,p.y0-iy);j<Math.min(ny-1,p.y1-iy+1);j++){lo[j]=Math.min(lo[j],x0);hi[j]=Math.max(hi[j],x1)}
  }
  oldWords+=(ny-2)*nx/4;
  for(let j=1;j<ny-1;j++)newWords+=Math.max(0,Math.ceil(hi[j]/4)-Math.floor(lo[j]/4));
 }
}
assert.ok(newWords<oldWords);
console.log(JSON.stringify({tests,estimatedWordVisitsBefore:oldWords,estimatedWordVisitsAfter:newWords,reduction:1-newWords/oldWords}));
