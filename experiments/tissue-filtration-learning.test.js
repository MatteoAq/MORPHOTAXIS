/* Filtration learning remains continuous at tissue-scale handoff. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const {createWorld}=require('../sim.js');
const patch={id:0,x:1300,y:900,team:1,angle:0,rx:38,ry:38,role:1,count:4,mass:85,energy:180,traits:[.25,.25,0],tissue:[0,.8,0,0],members:[0],niche:[0,0,0,0],experience:[0,0,0,0]};
const make=(renewal)=>createTissueWorld({patches:[patch],edges:[]},{food:Array.from({length:850},()=>({x:10,y:10,type:2,mass:2,phase:0})),lights:[],nutrientRenewal:renewal,autonomousForaging:false});
const live=make(true),closed=make(false),source=createWorld(43),c=source.cells[0];
c.traits=patch.traits.slice();c.experience=[0,0,0,0];c.niche=[0,0,0,0];c.genome=[...c.traits,0,0,0,0];
const initial=live.totals();
for(let i=0;i<600;i++){live.step(1/60);closed.step(1/60);source.ecologyTraits(c,1/60,0,0)}
const p=live.patches[0],q=closed.patches[0],near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
near(p.experience[0],c.experience[0]);
near(p.niche[0],c.niche[0]);
assert.ok(p.experience[0]>.35);
assert.ok(p.niche[0]>q.niche[0]*6);
near(q.experience[0],.0525);
near(p.mass,q.mass);near(p.energy,q.energy);
const t=live.totals(),l=live.ledger;
near(t.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste,0);
near(t.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow,0);
console.log('PASS cellular and living tissue filtration learning agree',p.experience[0],p.niche[0]);
