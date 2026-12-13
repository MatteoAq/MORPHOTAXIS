const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
function patch(id,x,team,mass,traits,energy=mass){const r=4.1*Math.sqrt(mass);return {id,x,y:600,team,angle:0,rx:r,ry:r,role:1,count:mass/22,mass,energy,traits,tissue:[0,.8,0,0],members:[id]}}
const make=(patches)=>createTissueWorld({patches,edges:[]},{W:2600,H:1800,food:[],lights:[]});
function run(w,n){for(let i=0;i<n;i++)w.step(1/60)}
function balance(w,before){const after=w.totals(),l=w.ledger;assert.ok(Math.abs(after.mass-before.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-6);assert.ok(Math.abs(after.energy-before.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-6);assert.ok(w.patches.every(p=>p.mass>=0&&p.energy>=0&&p.energy<=p.mass*2.7+1e-8))}
const fixture=(team=1,armor=0,energy=20,hunter=.9,offset=63)=>make([patch(0,600,2,100,[0,hunter,0],energy),patch(1,600+offset,team,30,[0,0,armor])]);
const plain=fixture(),before=plain.totals();run(plain,60);balance(plain,before);assert.ok(plain.combatStats.consumed>0&&plain.patches[1].mass<30&&plain.patches[0].mass>100);assert.ok(plain.combatStats.ownLost>0);assert.ok(plain.patches[0].traits[1]>.9);
const guarded=fixture(1,.95);guarded.mark(663,600,3);run(guarded,60);assert.ok(guarded.combatStats.consumed<plain.combatStats.consumed,'armor and defense reduce predation');
for(const w of [fixture(2),fixture(1,0,270),fixture(1,0,20,.1),fixture(1,0,20,.9,600)]){const b=w.totals();run(w,60);assert.equal(w.combatStats.bites,0);balance(w,b)}
const pursuit=fixture(1,0,20,.9,140);run(pursuit,30);assert.ok(pursuit.patches[0].vx>0&&pursuit.patches[1].vx>0,'hunter pursues and prey flees');
console.log('PASS tissue predation', {unprotected:plain.combatStats.consumed,protected:guarded.combatStats.consumed,hunterMass:plain.patches[0].mass,preyMass:plain.patches[1].mass,ledger:plain.ledger});
