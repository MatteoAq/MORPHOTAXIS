/* Existing food preference and phototaxis survive the tissue transition. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const patch=(traits=[.1,.1,.1])=>({id:0,x:1300,y:900,team:1,angle:0,rx:25,ry:25,role:1,count:2,mass:44,energy:35,traits,tissue:[0,.8,0,0],members:[0]});
const make=(autonomousForaging,traits=[.1,.1,.1],food=[{x:1420,y:900,type:1,mass:6}],lights=[])=>createTissueWorld({patches:[patch(traits)],edges:[]},{W:2600,H:1800,food,lights,autonomousForaging});
const run=(w,ticks)=>{for(let i=0;i<ticks;i++)w.step(1/60)};
const a=make(true),b=make(false),initial=a.totals();
run(a,600);run(b,600);
assert.ok(a.nutrientStats.consumedMass>5.99);
assert.equal(b.nutrientStats.consumedMass,0);
assert.ok(a.patches[0].traits[1]>b.patches[0].traits[1]+.03);
assert.ok(a.patches[0].x>1400);
assert.ok(a.forageStats.searches<100,'food sensing is not performed every step');
const l=a.ledger,t=a.totals();
assert.ok(Math.abs(t.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-7);
assert.ok(Math.abs(t.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-7);
const c=make(true,[.75,.1,.1],[],[{x:1450,y:900,r:250}]);run(c,300);
assert.ok(c.patches[0].x>1400&&c.patches[0].light>.8);
const d=make(true);d.mark(1080,900,0);run(d,180);
assert.ok(d.patches[0].x<1270,'chemical signal overrides local food target');
const e=make(true,[.1,.9,.1],[{x:1420,y:900,type:0,mass:6},{x:1180,y:900,type:1,mass:6}]);run(e,60);
assert.ok(e.patches[0].x<1290,'existing dietary trait changes preferred direction');
const fresh=make(false,[.1,.1,.1],[{x:1300,y:900,type:1,mass:6}]);run(fresh,60);
assert.ok(fresh.patches[0].experience[1]>0,'animal nutrients develop predatory experience');
console.log('PASS autonomous tissue food seeking, dietary preference, light seeking and signal priority',{consumed:a.nutrientStats.consumedMass,searches:a.forageStats.searches,light:c.patches[0].light});

 // A highly photosynthetic patch used to ignore an opposing signal because
 // the tissue handoff retained relay only, omitting direct perception.
 function opposing(team=1,signal=null,x=1080){
  const p=patch([.75,.1,.1]);p.team=team;p.role=0;p.tissue=[.8,.1,.1,0];
  const w=createTissueWorld({patches:[p],edges:[]},{W:2600,H:1800,food:[{x:1420,y:900,type:1,mass:6}],lights:[{x:1450,y:900,r:250}],autonomousForaging:true});
  if(signal!==null)w.mark(x,900,signal);
  run(w,180);return w;
 }
 const attracted=opposing(1,0,1080),repelled=opposing(1,1,1480),noSignal=opposing();
 assert.ok(attracted.patches[0].x<1250,'attraction competes with food and light');
 assert.ok(repelled.patches[0].x<1250,'repulsion competes with food and light');
 assert.ok(noSignal.patches[0].x>1400,'unmarked organism seeks light normally');
 assert.equal(opposing(2,0,1080).patches[0].x,opposing(2).patches[0].x,'foreign organisms do not perceive player signal');
 assert.equal(opposing(1,0,300).patches[0].x,noSignal.patches[0].x,'finite signal radius');
 run(attracted,21*60);
 assert.equal(attracted.signals.length,0);
 assert.ok(Math.abs(attracted.patches[0].relay[0])<1e-5,'expired stimulus decays');
 console.log('PASS direct chemical perception under competing light and food stimuli');
