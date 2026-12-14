/* Exercise the actual cellular phase across ordinary random worlds. No state injection. */
'use strict';
const assert=require('node:assert/strict');
const {createLiveWorld,connectedGrowth}=require('./live-transition.js');
const seed=Number(process.argv[2]??43),policy=process.argv[3]??'baseline';
assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff);
assert.ok(['baseline','resource'].includes(policy));
const live=createLiveWorld(seed),dt=1/60;
let divisions=0,steps=0,maxOwn=1,maxConnectedMass=22,reason='timeout';
for(let i=0;i<180*60;i++){
 const w=live.current,o=w.cells.filter(c=>c.team===1&&c.m>=4),c=o[0];
 if(!c){reason='extinct';break}
 maxOwn=Math.max(maxOwn,o.length);
 if(i%30===0){const g=connectedGrowth(w);maxConnectedMass=Math.max(maxConnectedMass,g.mass);
  if(!w.colonyEstablished){const ready=o.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready&&w.split(ready))divisions++}}
 let best=null,score=-Infinity;
 if(o.length<3||policy==='baseline')for(const p of w.food){
  const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);
  if(v>score){best=p;score=v}
 }
 if(o.length>=3&&i%240===0){
  const center={x:o.reduce((s,c)=>s+c.x,0)/o.length,y:o.reduce((s,c)=>s+c.y,0)/o.length};
  let target=w.lights.reduce((a,b)=>Math.hypot(a.x-center.x,a.y-center.y)<Math.hypot(b.x-center.x,b.y-center.y)?a:b);
  w.signals.splice(0);
  if(policy==='resource'){
   const mass=o.reduce((s,p)=>s+p.m,0),energy=o.reduce((s,p)=>s+p.energy,0);
   const foreign=w.cells.filter(p=>p.team!==1&&p.m>=4);
   let bestScore=-Infinity;
   for(const p of [...w.lights,...w.food.filter(p=>p.type!==2)]){
    const d=Math.hypot(p.x-center.x,p.y-center.y);if(d>550)continue;
    const light=w.illumination(p);let food=0,crowd=0;
    for(const f of w.food){const d=Math.hypot(f.x-p.x,f.y-p.y);if(d<100)food+=f.mass*(f.type===2?.2:1)*(1-d/100)}
    for(const f of foreign){const d=Math.hypot(f.x-p.x,f.y-p.y);if(d<140)crowd+=f.m/30*(1-d/140)}
    const value=light*5+food*.12-crowd*.7-d*.006;if(value>bestScore){target=p;bestScore=value}
   }
   w.mark(target.x,target.y,0);
   if(energy/mass>=1.6)w.mark(center.x,center.y,4);else w.mark(center.x,center.y,2);
  }else{w.mark(target.x,target.y,0);w.mark(target.x,target.y,4)}
 }
 steps=i+1;
 if(live.step(dt,best?{target:best}:{})){reason='transition';break}
}
const w=live.current,own=(live.stage==='tissue'?w.patches:w.cells).filter(p=>p.team===1&&(p.mass??p.m)>0);
const result={seed,policy,reason,seconds:steps/60,divisions,maxOwn,maxConnectedMass,own:own.length,mass:own.reduce((s,p)=>s+(p.mass??p.m),0),energy:own.reduce((s,p)=>s+p.energy,0),transition:live.transition};
assert.ok(Number.isFinite(result.mass)&&Number.isFinite(result.energy));
console.log(JSON.stringify(result));
assert.equal(reason,'transition','expected successful initial progression');
