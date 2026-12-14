/* Hungry mature tissue can metabolize nutrients at its biomass capacity. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const make=(energy=50,food=[{x:1300,y:900,type:1,mass:15}],niche=[0,0,0,0])=>{
 const p={id:0,x:1300,y:900,team:1,angle:0,rx:41,ry:41,role:1,count:5,mass:100,energy,traits:[.1,.1,.1],tissue:[0,.8,0,0],members:[0],niche,experience:niche};
 const w=createTissueWorld({patches:[p],edges:[]},{W:2600,H:1800,food,lights:[],autonomousForaging:true});
 w.patches[0].mass=180;w.patches[0].count=9;return w;
};
function run(w,n=120){const a=w.totals();for(let i=0;i<n;i++)w.step(1/60);
 const t=w.totals(),l=w.ledger;
 assert.ok(Math.abs(t.mass-a.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-7);
 assert.ok(Math.abs(t.energy-a.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-7);
 assert.ok(w.patches.every(p=>p.mass<=180+1e-8&&p.energy<=p.mass*2.7+1e-8));
 assert.ok(Math.abs(w.nutrientStats.consumedMass*.82-l.foodMass-w.nutrientStats.overflowMass)<1e-7);
}
const hungry=make(),empty=make(50,[]);run(hungry);run(empty);
assert.ok(hungry.nutrientStats.consumedMass>5);
assert.ok(hungry.nutrientStats.overflowMass>4);
assert.ok(hungry.patches[0].energy>empty.patches[0].energy+25);
assert.equal(hungry.patches[0].mass,180);
const full=make(480);run(full);assert.equal(full.nutrientStats.consumedMass,0);
const remote=make(50,[{x:1480,y:900,type:1,mass:15}]);run(remote,360);
assert.ok(remote.patches[0].x>1400);assert.ok(remote.nutrientStats.consumedMass>0);
const filter=make(50,[{x:1380,y:900,type:0,mass:15}],[.8,0,0,0]);run(filter,180);
assert.ok(filter.ecologyStats.filtered>0);assert.ok(filter.nutrientStats.overflowMass>0);
console.log('PASS mature hungry feeding, satiation, remote food and filtering',hungry.nutrientStats);
