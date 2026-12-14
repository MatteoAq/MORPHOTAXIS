/* Near-zero living remnants must release population slots without creating mass. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const patch=(id,mass,energy,x)=>({id,x,y:900,team:1,angle:0,rx:4.1*Math.sqrt(mass),ry:4.1*Math.sqrt(mass),role:1,count:mass/22,mass,energy,traits:[0,0,0],tissue:[0,.8,0,0],members:[id]});
const make=threshold=>createTissueWorld({patches:[patch(0,3.8,0,500),patch(1,85,180,1500)],edges:[]},{food:[],lights:[],minimumViableMass:threshold});
const w=make(4),control=make(0),start=w.totals();
w.step(1/60);control.step(1/60);
assert.ok(control.patches[0].mass>0);
assert.equal(w.patches[0].mass,0);
assert.equal(w.patches[0].energy,0);
assert.equal(w.patches[0].count,0);
assert.equal(w.totals().active,1);
assert.equal(w.extinctionStats.nonviable,1);
assert.equal(w.extinctionStats.ownNonviable,1);
assert.equal(w.food.length,1);
assert.equal(w.food[0].type,1);
assert.equal(w.food[0].mass,control.patches[0].mass);
assert.equal(w.food[0].mass,w.extinctionStats.returnedMass);
assert.ok(w.organs.every(o=>!o.members.includes(0)));
for(let i=0;i<60;i++)w.step(1/60);
assert.equal(w.extinctionStats.nonviable,1);
assert.equal(w.food.length,1);
const t=w.totals(),l=w.ledger;
assert.ok(Math.abs(t.mass-start.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-8);
assert.ok(Math.abs(t.energy-start.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-8);
assert.ok(Math.abs(w.food.reduce((n,f)=>n+f.mass,0)-w.extinctionStats.returnedMass+w.nutrientStats.consumedMass)<1e-8);
console.log('PASS minimum viable tissue, exact detritus recovery, dead slot and resource balance');

// Both threshold extinction and complete predation must remove obsolete bonds
// immediately, even when no new offspring has reused the extinct slot yet.
for(const lethal of [false,true]){
 const prey=patch(0,lethal?.006130969001213089:3.8,lethal?.006857243612101789:0,600);
 const hunter={...patch(2,100,30,lethal?600:1600),team:2,traits:[0,.9,0]};
 const model={patches:[prey,patch(1,85,180,650),hunter,patch(3,60,120,700)],edges:[{a:0,b:1,count:1,conductance:1},{a:1,b:3,count:1,conductance:1}]};
 const w=createTissueWorld(model,{food:[],lights:[],minimumViableMass:4}),start=w.totals();
 w.step(1/60);
 assert.equal(w.patches[0].mass,0);
 assert.equal(w.patches[0].energy,0);
 assert.equal(w.patches[0].count,0);
 assert.equal(w.edges.length,1);
 assert.equal(w.edges[0].a,1);assert.equal(w.edges[0].b,3);
 assert.ok(w.organs.every(o=>!o.members.includes(0)));
 assert.ok(w.organs.some(o=>o.members.includes(1)&&o.members.includes(3)));
 assert.equal(w.combatStats.kills,lethal?1:0);
 for(let i=0;i<60;i++)w.step(1/60);
 assert.equal(w.edges.length,1);
 const t=w.totals(),l=w.ledger;
 assert.ok(Math.abs(t.mass-start.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-8);
 assert.ok(Math.abs(t.energy-start.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-8);
}
console.log('PASS immediate extinct-bond cleanup after starvation and predation');
