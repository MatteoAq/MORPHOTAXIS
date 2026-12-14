/* Compare player decisions using the unmodified live game and identical seed.
 * Both policies replay the same first 240 tissue seconds. No resources are injected.
 */
'use strict';
const assert=require('node:assert/strict');
const {createLiveWorld}=require('./live-transition.js');
const policy=process.argv[2]||'baseline',seed=43,dt=1/60,live=createLiveWorld(seed);
assert.ok(['baseline','adaptive'].includes(policy));
const nearestLight=(w,c)=>w.lights.reduce((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)<Math.hypot(b.x-c.x,b.y-c.y)?a:b);
for(let i=0;i<180*60;i++){
 const w=live.current,o=w.cells.filter(c=>c.team===1&&c.m>=4),c=o[0];assert.ok(c,'dead before handoff');
 if(!w.colonyEstablished&&i%30===0){const ready=o.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready)w.split(ready)}
 let best=null,score=-1;for(const p of w.food){const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);if(v>score){best=p;score=v}}
 if(o.length>=3&&i%240===0){const center={x:o.reduce((s,c)=>s+c.x,0)/o.length,y:o.reduce((s,c)=>s+c.y,0)/o.length},light=nearestLight(w,center);w.signals.splice(0);w.mark(light.x,light.y,0);w.mark(light.x,light.y,4)}
 if(live.step(dt,best?{target:best}:{}))break;
}
assert.equal(live.stage,'tissue');
const w=live.current,initial=w.totals();
const own=()=>w.patches.filter(p=>p.team===1&&p.mass>0);let chosen=null,elapsed=0;
for(let i=0;i<600*60&&own().length;i++){
 if(i%240===0){
  const o=own(),c=o.reduce((a,b)=>a.mass>b.mass?a:b),l=nearestLight(w,c),mass=o.reduce((a,b)=>a+b.mass,0),energy=o.reduce((a,b)=>a+b.energy,0);
  w.signals.splice(0);
  if(policy==='baseline'||i<240*60){w.mark(l.x,l.y,0);w.mark(c.x,c.y,4)}
  else {
   const foreign=w.patches.filter(p=>p.team!==1&&p.mass>0),center={x:o.reduce((s,p)=>s+p.x*p.mass,0)/mass,y:o.reduce((s,p)=>s+p.y*p.mass,0)/mass};
   const targets=[];for(const l of w.lights){targets.push(l);for(const fraction of [.28,.52,.76])for(let a=0;a<8;a++)targets.push({x:l.x+Math.cos(a*Math.PI/4)*l.r*fraction,y:l.y+Math.sin(a*Math.PI/4)*l.r*fraction})}
   for(const p of w.food)if(p.type!==2&&Math.hypot(p.x-center.x,p.y-center.y)<550)targets.push(p);
   let best=-Infinity,target=null;for(const p of targets){
    const d=Math.hypot(p.x-center.x,p.y-center.y);if(d>650||p.x<40||p.y<40||p.x>w.W-40||p.y>w.H-40)continue;
    const light=Math.max(0,...w.lights.map(l=>1-Math.hypot(l.x-p.x,l.y-p.y)/l.r));let crowd=0,food=0;
    for(const f of foreign){const d=Math.hypot(f.x-p.x,f.y-p.y);crowd+=Math.max(0,1-d/220)*f.mass/100}
    for(const f of w.food){const d=Math.hypot(f.x-p.x,f.y-p.y);if(d<150)food+=f.mass*(f.type===1?1.4:f.type===0?1:.2)*(1-d/150)}
    const v=light*6+food*.075-crowd*.65-d*.004;if(v>best){best=v;target=p}
   }
   chosen=target||l;w.mark(chosen.x,chosen.y,0);
   if(energy/mass<1.6){w.mark(c.x,c.y,2);w.mark(chosen.x,chosen.y,2)}else w.mark(c.x,c.y,4);
  }
 }
 w.step(dt);elapsed=i+1;
 const invalid=w.patches.find(p=>!Number.isFinite(p.mass)||!Number.isFinite(p.energy)||p.mass<0||p.energy<0);
 if(invalid)throw Error('Invalid tissue at '+elapsed/60+'s: '+JSON.stringify({id:invalid.id,lineage:invalid.lineageId,mass:invalid.mass,energy:invalid.energy,count:invalid.count}));
 if(elapsed%3600===0){
  const o=own(),m=o.reduce((s,p)=>s+p.mass,0),e=o.reduce((s,p)=>s+p.energy,0);
  console.log(JSON.stringify({policy,age:elapsed/60,own:o.length,mass:m,energy:e,light:m?o.reduce((s,p)=>s+p.light*p.mass,0)/m:0,phot:m?o.reduce((s,p)=>s+p.traits[0]*p.mass,0)/m:0,active:w.totals().active,target:chosen&&{x:chosen.x,y:chosen.y}}));
 }
}
const t=w.totals(),l=w.ledger,errors={mass:t.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste,energy:t.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow};
assert.ok(Math.max(...Object.values(errors).map(Math.abs))<1e-5,'conservation');
assert.ok(w.patches.every(p=>Number.isFinite(p.mass)&&Number.isFinite(p.energy)&&p.mass>=0&&p.energy>=0));
console.log(JSON.stringify({policy,elapsed:elapsed/60,alive:own().length>0,errors}));
