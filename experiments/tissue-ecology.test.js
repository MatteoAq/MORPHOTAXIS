const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
function patch(id,x,team,mass,traits,energy,niche=[0,0,0,0]){const r=4.1*Math.sqrt(mass);return {id,x,y:600,team,angle:0,rx:r,ry:r,role:1,count:mass/22,mass,energy,traits,tissue:[0,.8,0,0],members:[id],niche,experience:niche.slice()}}
const make=(patches,food=[])=>createTissueWorld({patches,edges:[]},{W:2600,H:1800,food,lights:[]});
function run(w,n=120){for(let i=0;i<n;i++)w.step(1/60)}
function balance(w,before){const a=w.totals(),l=w.ledger;assert.ok(Math.abs(a.mass-before.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-6);assert.ok(Math.abs(a.energy-before.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-6);assert.ok(w.patches.every(p=>p.mass>=0&&p.energy>=0&&p.energy<=p.mass*2.7+1e-8))}
const filter=make([patch(0,600,1,44,[.6,.1,.1],75,[.8,0,0,0])],[{x:680,y:600,type:0,mass:6},{x:670,y:600,type:2,mass:6}]);
const initial=filter.totals();run(filter,180);balance(filter,initial);assert.ok(filter.ecologyStats.filtered>0&&filter.patches[0].mass>44);assert.equal(filter.food.find(f=>f.type===2).mass,6);assert.ok(Math.abs(6-(filter.food.find(f=>f.type===0)?.mass||0)-filter.ecologyStats.filtered)<1e-8);assert.ok(filter.patches[0].experience[0]>.8);
const parasitic=(armor=0,team=2)=>make([patch(0,600,team,100,[.3,.05,armor],180),patch(1,665,1,30,[.1,.4,.05],12,[0,.8,0,0])]);
const parasite=parasitic(),start=parasite.totals();run(parasite);balance(parasite,start);assert.ok(parasite.ecologyStats.stolen>0);assert.equal(parasite.patches[1].host,0);assert.equal(parasite.combatStats.bites,0);assert.equal(parasite.patches[1].mass,30);
const armored=parasitic(.95);run(armored);assert.ok(armored.ecologyStats.stolen<parasite.ecologyStats.stolen);
const kin=parasitic(0,1);run(kin);assert.equal(kin.ecologyStats.stolen,0);
parasite.patches[0].x=1200;run(parasite,1);assert.equal(parasite.patches[1].host,null);
const mutual=make([patch(0,600,1,44,[.8,.05,.1],100,[0,0,.4,0]),patch(1,654,2,44,[.1,.05,.65],20,[0,0,.4,0])]);
const startMutual=mutual.totals(),gap=mutual.patches[0].energy-mutual.patches[1].energy;run(mutual);balance(mutual,startMutual);assert.ok(mutual.ecologyStats.exchanged>0);assert.equal(mutual.patches[0].partner,1);assert.equal(mutual.patches[1].partner,0);assert.ok(mutual.patches[0].energy-mutual.patches[1].energy<gap);
const novice=make([patch(0,600,1,44,[.8,.05,.1],100),patch(1,654,2,44,[.1,.05,.65],20)]);run(novice,600);assert.ok(novice.patches[0].niche[2]>0&&novice.ecologyStats.exchanged>0,'contact develops a new niche without selecting a class');
console.log('PASS tissue ecology',{filtered:filter.ecologyStats.filtered,stolen:parasite.ecologyStats.stolen,armored:armored.ecologyStats.stolen,exchanged:mutual.ecologyStats.exchanged,learned:novice.patches[0].niche[2],noviceExchanged:novice.ecologyStats.exchanged});
