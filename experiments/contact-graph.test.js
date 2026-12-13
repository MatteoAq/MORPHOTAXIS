const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {createTissueWorld}=require('./tissue-world.js');
function fixture(enabled=true,kind='uniform'){
 const patches=[],edges=[];
 for(let y=0;y<20;y++)for(let x=0;x<25;x++){
  const id=y*25+x,team=kind==='mixed'&&x%5===0?2:1,mass=team===2?60:22,r=4.1*Math.sqrt(mass),pred=team===2;
  patches.push({id,x:550+x*38,y:550+y*38,mass,energy:mass*(pred?.45:1.8),count:mass/22,team,role:0,traits:pred?[.1,.85,.1]:[.85,.1,.1],tissue:[.8,.1,.05,.1],angle:0,rx:r,ry:r,members:[id]});
  if(x&&patches[id-1].team===team)edges.push({a:id-1,b:id,count:1,conductance:1});if(y)edges.push({a:id-25,b:id,count:1,conductance:1});
 }
 return createTissueWorld({patches,edges},{W:2600,H:1800,food:[],lights:[{x:1000,y:900,r:2400}],contactCache:enabled});
}
function run(w,n=240){for(let i=0;i<n;i++)w.step(1/60)}
function verify(w,start){const a=w.totals(),l=w.ledger;assert.ok(Math.abs(a.mass-start.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-6);assert.ok(Math.abs(a.energy-start.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-6);assert.ok(w.patches.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.mass>=0&&p.energy>=0&&p.energy<=p.mass*2.7+1e-8))}
for(const kind of ['uniform','mixed']){
 const a=fixture(false,kind),b=fixture(true,kind),start=a.totals();run(a);run(b);verify(a,start);verify(b,start);
 const ma=a.totals(),mb=b.totals();assert.ok(Math.abs(ma.mass-mb.mass)/ma.mass<.01&&Math.abs(ma.energy-mb.energy)/ma.energy<.02);assert.ok(b.physicsStats.contactReuse>b.physicsStats.contactRebuilds);
 if(kind==='uniform')assert.deepEqual(a.patches,b.patches);else assert.ok(b.combatStats.bites>0&&Math.abs(a.combatStats.consumed-b.combatStats.consumed)<Math.max(1,a.combatStats.consumed*.1));
 console.log('PASS contact graph',kind,{stats:b.physicsStats,mass:mb.mass,energy:mb.energy,bites:b.combatStats.bites});
}
// Start with an empty contact region, then cross the cached envelope abruptly.
const w=fixture();w.edges.length=0;run(w,2);const rebuilds=w.physicsStats.contactRebuilds;w.patches[0].x=2400;w.patches[0].y=130;w.patches[1].x=2400;w.patches[1].y=130;run(w,60);assert.ok(w.physicsStats.contactRebuilds>rebuilds);assert.ok(Math.hypot(w.patches[0].x-w.patches[1].x,w.patches[0].y-w.patches[1].y)>35);
const beforeDeath=w.physicsStats.contactRebuilds;w.patches[0].mass=0;w.patches[0].energy=0;run(w,1);assert.ok(w.physicsStats.contactRebuilds>beforeDeath);
console.log('PASS envelope invalidation on motion and death');
