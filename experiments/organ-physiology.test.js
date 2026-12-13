const assert=require('node:assert/strict');
const {createTissueWorld,createOrganMetabolism,createOrganPhysiology}=require('./tissue-world.js');
function fixture(enabled=true,mode='lit'){
 const patches=[],edges=[],lights=Array.from({length:5},(_,i)=>({x:300+i*400,y:50,r:mode==='dark'?100:2400}));
 for(let y=0;y<20;y++)for(let x=0;x<25;x++){
  const id=y*25+x,mass=22,r=4.1*Math.sqrt(mass);patches.push({id,x:550+x*38,y:550+y*38,mass,energy:mass*1.8,count:1,team:1,role:0,traits:[.85,.1,.1],tissue:[.8,.1,.05,.1],angle:0,rx:r,ry:r,members:[id]});
  if(x)edges.push({a:id-1,b:id,count:1,conductance:1});if(y)edges.push({a:id-25,b:id,count:1,conductance:1});
 }
 return createTissueWorld({patches,edges},{W:2600,H:1800,food:[],lights,organMetabolism:enabled,organPhysiology:enabled});
}
const exact=(p,lights)=>Math.max(0,...lights.map(l=>1-Math.hypot(p.x-l.x,p.y-l.y)/l.r));
for(const mode of ['dark','lit']){
 const w=fixture(true,mode),field=createOrganMetabolism(w.patches,w.organs,w.lights);field.rebuild();assert.ok(field.stats.covered>400);
 for(const p of w.patches)assert.equal(field.light(p),exact(p,w.lights));
 const p=w.patches.find(p=>{const before=field.stats.regionalSamples;field.light(p);return field.stats.regionalSamples>before});assert.ok(p);p.x=300;p.y=50;assert.equal(field.light(p),exact(p,w.lights));assert.ok(field.stats.fallbacks>0);
}
// Check the local response in a mature homogeneous region without running
// transport, contact or metabolism, which could otherwise hide a delay.
const local=fixture(true);for(const p of local.patches){p.chemical=[0,0,0];p.threat=0;p.damage=0;p.light=.7}
const phys=createOrganPhysiology(local.patches,local.edges,local.organs);phys.rebuild();assert.ok(phys.stats.covered>400);
const first=local.patches[52],near=local.patches[53],before=first.tissue[2];first.chemical[1]=1;phys.step(1/60);
assert.ok(first.tissue[2]>before);assert.ok(first.tissue[2]>near.tissue[2]);assert.ok(phys.stats.fallbacks>0);
// Resource ledgers remain conservative in a full growing 500-tissue scenario.
function run(w,n=240){for(let i=0;i<n;i++)w.step(1/60)}
function balance(w,initial){const end=w.totals(),l=w.ledger;assert.ok(Math.abs(end.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-6);assert.ok(Math.abs(end.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-6);assert.ok(w.patches.every(p=>p.mass>=0&&p.energy>=0&&p.energy<=p.mass*2.7+1e-8))}
const fine=fixture(false),coarse=fixture(),initial=fine.totals();run(fine);run(coarse);balance(fine,initial);balance(coarse,initial);
assert.equal(coarse.patches.length,fine.patches.length);const error=coarse.patches.flatMap((p,i)=>p.tissue.map((x,j)=>Math.abs(x-fine.patches[i].tissue[j]))),max=Math.max(...error),mean=error.reduce((s,x)=>s+x,0)/error.length;
const massError=Math.abs(coarse.totals().mass-fine.totals().mass)/fine.totals().mass;
assert.ok(max<.025&&massError<.005);assert.ok(coarse.physiologyStats.localUpdates+coarse.physiologyStats.regionalUpdates<fine.physiologyStats.localUpdates*.4);
assert.ok(coarse.metabolismStats.lightTests+coarse.metabolismStats.buildLightTests<fine.metabolismStats.lightTests*.8);
console.log('PASS regional physiology',{light:coarse.metabolismStats,physiology:coarse.physiologyStats,referenceLight:fine.metabolismStats,referencePhysiology:fine.physiologyStats,max,mean,massError});
