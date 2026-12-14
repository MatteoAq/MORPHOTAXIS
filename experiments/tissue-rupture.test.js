/* Sustained mechanical strain must not turn a colony into an unbreakable network. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const patch=(id,x)=>({id,x,y:900,team:1,angle:0,rx:38,ry:38,role:1,count:4,mass:85,energy:180,traits:[.1,.1,.1],tissue:[0,.8,0,0],members:[id]});
const make=(enabled=true,regional=false)=>createTissueWorld({patches:[patch(0,1000),patch(1,1060)],edges:[{a:0,b:1,count:1,conductance:1}]},{W:2600,H:1800,food:[],lights:[],linkRupture:enabled,organMechanics:regional});
const stretch=(w,n,d=200)=>{for(let i=0;i<n;i++){w.patches[0].x=1000;w.patches[1].x=1000+d;w.step(1/60)}};
const balance=(w,start)=>{const t=w.totals(),l=w.ledger;
 assert.ok(Math.abs(t.mass-start.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-7);
 assert.ok(Math.abs(t.energy-start.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-7);
};
for(const regional of [false,true]){
 const w=make(true,regional),start=w.totals();
 stretch(w,6);
 assert.equal(w.edges.length,1);
 assert.ok(w.edges[0].stress>0&&w.edges[0].stress<1.3);
 stretch(w,60,60);
 assert.equal(w.edges[0].stress,0);
 stretch(w,120);
 assert.equal(w.edges.length,0);
 assert.equal(w.strainStats.ruptures,1);
 assert.equal(w.strainStats.ownRuptures,1);
 assert.equal(w.organs.length,2);
 for(let i=0;i<60;i++)w.step(1/60);
 assert.equal(w.edges.length,0);
 assert.ok(w.patches.every(p=>Number.isFinite(p.energy)&&p.energy>=0));
 balance(w,start);
}
const control=make(false);stretch(control,120);assert.equal(control.edges.length,1);assert.equal(control.strainStats.ruptures,0);
console.log('PASS tissue rupture, transient recovery, organ rebuild and resource conservation');
