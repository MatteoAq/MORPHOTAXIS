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
