/* Preserve the fourth continuous ecological axis after cell-to-tissue handoff. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const patch=(niche=0,energy=25,traits=[.1,.1,.1])=>({id:0,x:1300,y:900,team:1,angle:0,rx:41,ry:41,role:1,count:100/22,mass:100,energy,traits,tissue:[0,.8,0,0],members:[0],niche:[0,0,0,niche],experience:[0,0,0,niche],genome:[...traits,0,0,0,niche]});
const make=(p,lights=[])=>createTissueWorld({patches:[p],edges:[]},{W:2600,H:1800,food:[],lights});
function run(w,seconds){for(let i=0;i<seconds*60;i++)w.step(1/60)}
function balance(w,initial){const a=w.totals(),l=w.ledger;
 assert.ok(Math.abs(a.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-6);
 assert.ok(Math.abs(a.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-6)}
const trained=make(patch(.8)),novice=make(patch()),before=trained.totals();
run(trained,5);run(novice,5);balance(trained,before);balance(novice,before);
assert.ok(trained.patches[0].resting>.5);
assert.ok(trained.ledger.metabolism<novice.ledger.metabolism*.65);
assert.ok(trained.ecologyStats.ownResting>0);
const learned=make(patch());run(learned,18);
assert.ok(learned.patches[0].niche[3]>.3&&learned.patches[0].experience[3]>.5);
const p=trained.patches[0],previousRest=p.resting;
p.energy=p.mass*2;run(trained,1);
assert.ok(p.resting<previousRest*.1,'refeeding wakes resting tissue');
const lit=make(patch(0,100,[.45,.1,.1]),[{x:1300,y:900,r:500}]);
const dark=make(patch(0,100,[.45,.1,.1]));run(lit,10);run(dark,10);
assert.ok(lit.patches[0].traits[0]>.47);
assert.equal(dark.patches[0].traits[0],.45);
const original=patch(.5);original.intake=[3,4,5];original.adapt=[.1,.2,.3,.4];original.roles=[.5,.4,.3];
const imported=make(original).patches[0];
for(const key of ['traits','tissue','niche','experience','genome','intake','adapt','roles']){
 assert.deepEqual(imported[key],original[key]);assert.notEqual(imported[key],original[key]);
}
console.log('PASS tissue quiescence, reversible hunger response, light adaptation and independent inheritance',{learned:learned.patches[0].niche[3],resting:previousRest,lit:lit.patches[0].traits[0]});

 // Inherited acquired traits survive a real, energy-paid birth. Replays
 // must produce the same mutation and split the dietary record, not clone it.
 function lineage(){
  const p=patch(0,220,[.85,.1,.1]);p.mass=85;p.count=4;p.rx=p.ry=38;p.role=0;p.tissue=[.8,.1,.1,.1];p.genome=Array(7).fill(.12);p.intake=[30,0,0];
  const w=make(p,[{x:1300,y:900,r:1000}]),start=w.totals();
  let ticks=0;while(w.patches.length===1&&ticks<3600){w.step(1/60);ticks++}
  assert.equal(w.patches.length,2,'natural tissue birth');
  balance(w,start);
  const [parent,child]=w.patches;
  assert.equal(parent.genome[0],.12);
  assert.ok(child.genome[0]>.35&&child.genome[0]<.46);
  assert.ok(child.traits[0]>.7);
  assert.equal(child.parent,parent.id);
  assert.equal(child.generation,1);
  assert.ok(Math.abs(parent.intake[0]+child.intake[0]-30)<1e-8);
  assert.notEqual(parent.genome,child.genome);
  assert.notEqual(parent.experience,child.experience);
  assert.ok(child.genome.every(v=>v>=0&&v<=1));
  return {genome:child.genome,traits:child.traits,ticks};
 }
 const first=lineage(),second=lineage();
 assert.deepEqual(first,second,'deterministic inheritance');
 console.log('PASS natural tissue birth and acquired genetic inheritance',first);
