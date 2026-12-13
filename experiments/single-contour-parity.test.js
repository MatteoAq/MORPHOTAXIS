/* Run with a reference renderer exported by git show. Exact world-lattice parity. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const baseline=process.argv[2];if(!baseline){console.log('Pass pinned baseline renderer to check singleton parity.');process.exit(0)}
const old={exports:{}};
new Function('module',fs.readFileSync(baseline,'utf8'))(old);
const before=old.exports,after=require('./tissue-render.js');
let seed=17,checks=0,wordsBefore=0,wordsAfter=0;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let k=0;k<200;k++){
 const zoom=.22+rand()*2.9,p={id:1,mass:4+rand()*176,rx:10+rand()*85,ry:7+rand()*32,angle:rand()*Math.PI*2,x:-200+rand()*3000,y:-200+rand()*2200};
 let a=null,b=null;
 for(let frame=0;frame<6;frame++){
  p.x+=(rand()-.5)*8;p.y+=(rand()-.5)*8;p.angle+=(rand()-.5)*.11;
  const q=before.geometry(p),crop=frame>=3?{x0:q.x-30,y0:q.y-18,x1:q.x+75,y1:q.y+50}:null;
  a=before.organContour([q],[],zoom,a?.field,crop);b=after.organContour([q],[],zoom,b?.field,crop);
  assert.equal(!!a,!!b);checks++;
  if(!a)continue;
  assert.equal(a.vertices,b.vertices);assert.deepEqual(a.loops,b.loops);assert.deepEqual(a.field.mask,b.field.mask);
  for(const key of ['x0','y0','x1','y1','rebuilt','reused','painted','skipped','shifted'])assert.equal(a[key],b[key],key);
  const f=a.field,only=f.primitives.values().next().value;
  wordsBefore+=(f.ny-2)*f.nx/4;
  wordsAfter+=Math.max(0,Math.min(f.ny-1,only.y1-f.iy+1)-Math.max(1,only.y0-f.iy))*Math.max(0,Math.ceil(Math.min(f.nx-1,only.x1-f.ix+1)/4)-Math.floor(Math.max(1,only.x0-f.ix)/4));
 }
}
assert.ok(wordsAfter<wordsBefore);
console.log(JSON.stringify({cases:checks,estimatedWordVisitsBefore:wordsBefore,estimatedWordVisitsAfter:wordsAfter,ratio:wordsAfter/wordsBefore}));
