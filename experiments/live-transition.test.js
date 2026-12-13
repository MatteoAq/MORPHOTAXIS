const assert=require('node:assert/strict');
const {createWorld}=require('../sim.js');
const {connectedGrowth,importLivingWorld,createLiveWorld}=require('./live-transition.js');
const sum=(list,fn)=>list.reduce((s,c)=>s+fn(c),0),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
// Disconnected cells must not qualify, even if their combined biomass is large.
const separated=createWorld(1);separated.cells.splice(1);for(let i=0;i<4;i++)separated.cell(200+i*90,300,1,80,[.6,.2,.1],50);
assert.equal(connectedGrowth(separated).count,1);
// Real deterministic run: only public steering, division and signal operations.
function drive(live,seconds=180,hz=60){
 for(let i=0;i<seconds*hz;i++){
  const w=live.current,o=w.cells.filter(c=>c.team===1&&c.m>=4);if(!o.length)break;const c=o[0];
  if(!w.colonyEstablished&&i%(hz/2)===0){const ready=o.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready)w.split(ready)}
  let best=null,score=-1;for(const p of w.food){const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);if(v>score){best=p;score=v}}
  if(o.length>=3&&i%(hz*4)===0){const center={x:sum(o,c=>c.x)/o.length,y:sum(o,c=>c.y)/o.length},light=w.lights.reduce((a,b)=>Math.hypot(a.x-center.x,a.y-center.y)<Math.hypot(b.x-center.x,b.y-center.y)?a:b);w.signals.splice(0);w.mark(light.x,light.y,0);w.mark(light.x,light.y,4)}
  if(live.step(1/hz,best?{target:best}:{}))return w;
 }
 return null;
}
let live,source;for(const seed of [42,7,1,3]){live=createLiveWorld(seed);source=drive(live);if(source)break}
assert.ok(source,'natural transition not reached in the reference seeds');const w=live.current;
assert.equal(live.stage,'tissue');assert.equal(w.time,source.time);assert.deepEqual(w.signals,source.signals);assert.deepEqual(w.food,source.food);assert.deepEqual(w.lights,source.lights);
const before=w.totals();near(before.mass,sum(source.cells,c=>c.m));near(before.energy,sum(source.cells,c=>c.energy));assert.equal(before.cellEquivalents,source.cells.length);
for(const p of w.patches){const m=source.cells.filter(c=>p.members.includes(c.id));for(let j=0;j<7;j++)near(p.genome[j]*p.mass,sum(m,c=>c.genome[j]*c.m));for(let j=0;j<4;j++)near(p.niche[j]*p.mass,sum(m,c=>c.niche[j]*c.m));for(let j=0;j<3;j++)near(p.intake[j],sum(m,c=>c.intake[j]));near(p.vx*p.mass,sum(m,c=>c.vx*c.m));assert.equal(p.generation,Math.max(...m.map(c=>c.generation)))}
const frozen=JSON.stringify(source.cells);for(let i=0;i<600;i++)live.step(1/60);assert.equal(JSON.stringify(source.cells),frozen);near(w.time,source.time+10);
const after=w.totals(),l=w.ledger;near(after.mass,before.mass+l.foodMass+l.solarMass-l.starvation-l.predationWaste);near(after.energy,before.energy+l.foodEnergy+l.solar+l.predationEnergy-l.metabolism-l.growthEnergy-l.overflow);
assert.ok(w.patches.some(p=>p.team===1&&p.mass>0));assert.equal(live.transition.cells,source.cells.length);assert.equal(live.transition.patches,before.active);
console.log('PASS natural transition',live.transition,'after 10 s',after);

const own=()=>w.patches.filter(p=>p.team===1&&p.mass>0),ownBefore=own().length,ownMass=sum(own(),p=>p.mass);
for(let i=0;i<120*60;i++){if(i%240===0&&own().length){const c=own().reduce((a,b)=>a.mass>b.mass?a:b),l=w.lights.reduce((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)<Math.hypot(b.x-c.x,b.y-c.y)?a:b);w.signals.splice(0);w.mark(l.x,l.y,0);w.mark(c.x,c.y,4)}live.step(1/60)}
const grown=w.totals();near(grown.mass,before.mass+l.foodMass+l.solarMass-l.starvation-l.predationWaste);assert.ok(Math.abs(grown.energy-before.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-5);
assert.ok(w.growthStats.ownBirths>0&&own().length>ownBefore&&sum(own(),p=>p.mass)>ownMass,'natural post-transition growth');
assert.ok(w.patches.every(p=>p.mass<=Math.max(180,p.initialMass*1.65)+1e-7));
assert.equal(JSON.stringify(source.cells),frozen);
console.log('PASS autonomous tissue growth', {ownBefore,ownAfter:own().length,ownMassBefore:ownMass,ownMassAfter:sum(own(),p=>p.mass),births:w.growthStats.ownBirths});
