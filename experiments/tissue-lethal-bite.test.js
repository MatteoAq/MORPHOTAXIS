/* Regression for a floating point negative energy in a fully consumed tissue. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const patch=(id,mass,energy,traits)=>({id,x:1300,y:900,team:id+1,angle:0,rx:4.1*Math.sqrt(mass),ry:4.1*Math.sqrt(mass),role:1,count:mass/22,mass,energy,traits,tissue:[0,.8,0,0],members:[id]});
const w=createTissueWorld({patches:[patch(0,100,30,[0,.9,0]),patch(1,.006130969001213089,.006857243612101789,[0,0,0])],edges:[]},{W:2600,H:1800,food:[],lights:[]});
const initial=w.totals();
w.step(1/60);
assert.equal(w.patches[1].mass,0);
assert.equal(w.patches[1].energy,0);
assert.equal(w.patches[1].count,0);
assert.equal(w.combatStats.kills,1);
for(let i=0;i<60;i++)w.step(1/60);
assert.equal(w.patches[1].energy,0);
const t=w.totals(),l=w.ledger;
assert.ok(Math.abs(t.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-10);
assert.ok(Math.abs(t.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-10);
console.log('PASS extinct tissue retains exact zero resources after complete predation');
