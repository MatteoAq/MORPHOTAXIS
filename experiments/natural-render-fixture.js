/* Generate a deterministic performance fixture through ordinary gameplay. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createLiveWorld}=require('./live-transition.js');
const seed=Number(process.argv[3]??42),postTransitionSeconds=Number(process.argv[4]??120);
assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'seed must be an unsigned 32-bit integer');
assert.ok(Number.isInteger(postTransitionSeconds)&&postTransitionSeconds>=1&&postTransitionSeconds<=600,'post-transition seconds must be an integer from 1 to 600');
const live=createLiveWorld(seed),dt=1/60;
const ownCells=w=>w.cells.filter(c=>c.team===1&&c.m>=4);
const ownPatches=w=>w.patches.filter(p=>p.team===1&&p.mass>0);
const mass=list=>list.reduce((s,p)=>s+p.mass,0);
function nearestLight(w,c){return w.lights.reduce((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)<Math.hypot(b.x-c.x,b.y-c.y)?a:b)}
for(let i=0;i<180*60;i++){
 const w=live.current,o=ownCells(w),c=o[0];assert.ok(c,'player died before transition');
 if(!w.colonyEstablished&&i%30===0){const ready=o.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready)w.split(ready)}
 let best=null,score=-1;for(const p of w.food){const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);if(v>score){best=p;score=v}}
 if(o.length>=3&&i%240===0){const center={x:o.reduce((s,c)=>s+c.x,0)/o.length,y:o.reduce((s,c)=>s+c.y,0)/o.length},light=nearestLight(w,center);w.signals.splice(0);w.mark(light.x,light.y,0);w.mark(light.x,light.y,4)}
 if(live.step(dt,best?{target:best}:{}))break;
}
assert.equal(live.stage,'tissue');const w=live.current,initial=w.totals(),initialOwn=mass(ownPatches(w));console.log('Transition',live.transition);
for(let i=0;i<postTransitionSeconds*60;i++){
 if(i%240===0){const o=ownPatches(w);assert.ok(o.length,'player died in tissue stage');const c=o.reduce((a,b)=>a.mass>b.mass?a:b),l=nearestLight(w,c);w.signals.splice(0);w.mark(l.x,l.y,0);w.mark(c.x,c.y,4)}
 w.step(dt);
 if(i%1800===1799)console.log('Growth',{seconds:(i+1)/60,own:ownPatches(w).length,mass:mass(ownPatches(w)),patches:w.patches.length});
}
const totals=w.totals(),l=w.ledger,errors={mass:totals.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste,energy:totals.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow};
assert.ok(Math.abs(errors.mass)<1e-5&&Math.abs(errors.energy)<1e-5,'conservation');assert.ok(totals.active>=100&&w.growthStats.ownBirths>0&&mass(ownPatches(w))>initialOwn,'natural growth');
const meta={seed,transition:live.transition,postTransitionSeconds,totals,errors,ownCount:ownPatches(w).length,ownMass:mass(ownPatches(w)),growthStats:w.growthStats,nutrientStats:w.nutrientStats};
const output=process.argv[2]||'natural-render-fixture.json';fs.writeFileSync(output,JSON.stringify({meta,W:w.W,H:w.H,patches:w.patches,edges:w.edges,food:w.food,lights:w.lights,signals:w.signals,time:w.time,growthStats:w.growthStats,nutrientRenewal:w.nutrientRenewal,nutrientRandomState:w.nutrientRandomState}));console.log('Fixture',output,meta);
