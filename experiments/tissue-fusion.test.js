/* Manual fusion retains the same viability, mass and network limits at scale. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
const mk=(id,x,mass,team=1)=>({id,x,y:900,team,angle:0,rx:4.1*Math.sqrt(mass),ry:4.1*Math.sqrt(mass),role:1,count:mass/22,mass,energy:mass*1.5,traits:[.1+id*.1,.2,0],tissue:[0,.8,0,0],members:[id],intake:[id+1,2,3],generation:id});
const edge=(a,b,count=1,conductance=1)=>({a,b,count,conductance});
const make=(patches,edges=[],env={})=>createTissueWorld({patches,edges},{food:[],lights:[],...env});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
for(const regional of [false,true]){
 const w=make([mk(0,1000,60),mk(1,1040,70),mk(2,1090,50),mk(3,950,50),mk(4,1000,20,2)],[edge(0,1),edge(1,2,2,3),edge(0,2,1,2),edge(0,3)],{organMechanics:regional});
 const [a,b,c,d,enemy]=w.patches,initial=w.totals();
 assert.equal(w.canFuse(a,enemy),false);assert.equal(w.fuse(a,a),false);
 assert.equal(w.canFuse(a,b),true);assert.equal(w.fuse(a,b),true);
 assert.equal(w.fusionStats.fusions,1);assert.equal(w.fusionStats.ownFusions,1);assert.equal(w.slotRevision,1);
 const merged=w.totals();for(const k of ['mass','energy','cellEquivalents'])near(initial[k],merged[k]);
 assert.equal(merged.active,initial.active-1);assert.equal(a.mass,130);assert.equal(b.mass,0);assert.equal(b.energy,0);assert.equal(b.count,0);
 near(a.traits[0],(.1*60+.2*70)/130);
 assert.deepEqual(a.intake,[3,4,6]);assert.deepEqual(a.founders,[0,1]);assert.deepEqual(a.members,[0,1]);assert.equal(a.generation,1);
 assert.equal(w.edges.length,2);assert.ok(w.edges.every(e=>e.a!==1&&e.b!==1&&e.a!==e.b));
 const shared=w.edges.find(e=>e.b===2);assert.equal(shared.count,3);assert.equal(shared.conductance,5);
 assert.equal(w.canFuse(a,c),false);assert.equal(w.fuse(a,d),false);assert.equal(w.fuse(a,b),false);
 for(let i=0;i<60;i++)w.step(1/60);
 const t=w.totals(),l=w.ledger;
 near(t.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste,0);
 near(t.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow,0);
 assert.ok(w.organs.every(o=>!o.members.includes(1)));
}
const far=make([mk(0,100,60),mk(1,1000,60)]);assert.equal(far.fuse(...far.patches),false);
const heavy=make([mk(0,1000,100),mk(1,1040,100)]);assert.equal(heavy.fuse(...heavy.patches),false);
const full=make(Array.from({length:6},(_,i)=>mk(i,1000+i*10,20)),[edge(0,2),edge(0,3),edge(1,4),edge(1,5)]);assert.equal(full.fuse(full.patches[0],full.patches[1]),false);
console.log('PASS tissue fusion, conservation, ancestry, cooldown and topology constraints');
