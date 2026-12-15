'use strict';
const assert=require('node:assert/strict');
const {createOrganismWorld,STAGES,DIET_BUDGET,specialization,feedingYield}=require('./organism-world.js');
const {createColonyPilot,createMatureColonyPilot}=require('./colony-replay.js');
const {createTerritoryPilot}=require('./territory-replay.js');
const EPS=1e-7;
const close=(a,b)=>assert.ok(Math.abs(a-b)<EPS,[a,b]);
function balance(w,start){
 const a=w.totals(),l=w.ledger;
 close(a.mass,start.mass+l.foodMass+l.solarMass-l.starvation-l.predationWaste-l.detritusMass);
 close(a.energy,start.energy+l.foodEnergy+l.solarEnergy+l.predationEnergy-l.metabolism-l.growthEnergy-l.overflow-l.detritusEnergy);
}
function tickEvolution(w,c,stage){
 const before={id:c.id,m:c.m,energy:c.energy,genome:c.genome,traits:c.traits,tissue:c.tissue,niche:c.niche,founders:c.founders};
 const count=w.organisms.length,others=w.organisms.filter(p=>p!==c).map(p=>JSON.stringify(p));
 for(let i=0;i<179;i++)assert.equal(w.evolve(c,1/60),false);
 for(let i=0;i<2&&c.stage<stage;i++)w.evolve(c,1/60);
 assert.equal(c.stage,stage);assert.equal(w.player(),c);assert.equal(w.organisms.length,count);
 for(const [k,v] of Object.entries(before))assert.equal(c[k],v,k);
 assert.deepEqual(w.organisms.filter(p=>p!==c).map(p=>JSON.stringify(p)),others);
 assert.equal(w.lineages.get(c.id).stage,stage);
}
for(const seed of [42,43,69,101,313]){
 const w=createOrganismWorld(seed,{empty:true,renew:false}),p=w.spawn(1300,900,1,55,[.5,.2,.1],100);
 w.spawn(1900,900,2,24,[.1,.4,.1],30);w.spawn(500,500,3,155,[.1,.4,.1],200,2);w.spawn(2100,1400,4,400,[.5,.1,.1],500,3);
 const shape=Object.keys(p).sort();
 for(let stage=1;stage<=3;stage++){
  p.m=STAGES[stage-1].evolve;p.energy=p.m*1.6;
  tickEvolution(w,p,stage);assert.deepEqual(Object.keys(p).sort(),shape);
 }
 assert.equal(w.evolve(p,100),false);assert.equal(w.stats.ownEvolutions,3);
 assert.equal(w.organisms.length,4);assert.equal(w.cells,w.organisms);
 assert.equal('links' in w,false);assert.equal('patches' in w,false);assert.equal('members' in p,false);
 p.m=740;p.energy=1200;p.cd=0;
 const pre=w.totals(),child=w.split(p,0);assert.ok(child);assert.equal(child.stage,3);
 assert.equal(child.parent,p.id);assert.equal(child.generation,p.generation+1);
 assert.notEqual(child.genome,p.genome);assert.equal(w.player(),p);
 close(w.totals().mass,pre.mass);close(w.totals().energy,pre.energy);assert.equal(w.organisms.length,5);
 assert.equal(w.canFuse(p,child),false);p.cd=child.cd=0;child.x=p.x+5;child.y=p.y;
 assert.ok(w.canFuse(child,p));assert.ok(w.fuse(child,p));assert.equal(w.player(),p);assert.equal(w.organisms.length,4);
 close(w.totals().mass,pre.mass);close(w.totals().energy,pre.energy);
 assert.equal(w.lineages.get(child.id).mergedInto,p.id);
 p.m=400;p.energy=0;assert.equal(w.evolve(p,3),false);assert.equal(p.stage,3);
}
{
 const w=createOrganismWorld(42,{empty:true,renew:false}),p=w.spawn(1300,900,1,55,[.4,.2,.1],100);
 assert.equal(w.evolve(p,2),false);p.energy=1;assert.equal(w.evolve(p,.1),false);assert.equal(p.evolutionTime,0);
 p.energy=100;assert.equal(w.evolve(p,2),false);assert.equal(w.evolve(p,1),true);
 assert.equal(w.mark(p.x,p.y,3),true);
 const foreign=w.spawn(p.x,p.y,2,70,[.1,.4,.1],70,1);
 assert.equal(w.canFuse(p,foreign),false);
 const old=w.totals();for(let i=0;i<600;i++)w.step(1/60,{manualIdle:true});balance(w,old);
 assert.ok(w.organisms.every(c=>Number.isFinite(c.m)&&Number.isFinite(c.energy)));
}
for(const seed of [42,43]){
 const w=createOrganismWorld(seed),start=w.totals(),p=w.player();
 assert.ok(start.stages.every(n=>n>0));assert.equal(start.bodies,61);
 let target=null,previous=p.stage,changes=[];
 for(let i=0;i<60*240&&w.player();i++){
  if(i%20===0){let best=-1;for(const f of w.food){const d=Math.hypot(p.x-f.x,p.y-f.y),v=f.mass*(f.type===0?2:1)/(d+25);if(v>best){best=v;target=f}}}
  w.step(1/60,{target});
  if(p.stage!==previous){changes.push({stage:p.stage,time:w.time,bodies:w.organisms.length});previous=p.stage}
  if(p.stage===3)break;
 }
 assert.equal(w.player(),p);assert.equal(p.stage,3);assert.equal(changes.length,3);assert.ok(w.organisms.length<=w.MAX_ORGANISMS);
 assert.ok(w.totals().stages.every(n=>n>0));balance(w,start);
 assert.ok(w.organisms.every(c=>c.m>=4&&c.energy>=0&&c.energy<=c.m*2.7+EPS&&Number.isFinite(c.x)&&Number.isFinite(c.y)));
 console.log('PASS natural mixed-stage progression',seed,JSON.stringify(changes),JSON.stringify(w.totals()));
}
// Ordinary species retain a heritable adult body plan instead of all
// converging to the highest stage. The player remains free to advance.
{
 const w=createOrganismWorld(12,{empty:true,renew:false}),player=w.spawn(1300,900,1,55,[.5,.1,.1],100);
 const adult=w.spawn(500,500,2,70,[.5,.1,.1],120,0);
 assert.equal(adult.adultStage,0);assert.equal(player.adultStage,3);
 for(let i=0;i<240;i++)assert.equal(w.evolve(adult,1/60),false);
 const child=w.split(adult);assert.ok(child);assert.equal(child.adultStage,adult.adultStage);
 assert.equal(w.evolve(player,3),true);
}
// Anatomical differentiation changes the actual return on a meal, not
// merely a descriptive name. The young cell remains flexible.
for(const type of [0,1,2]){
 const good=[.05,.05,.05];good[type]=.95;const poor=[.05,.05,.05];
 const youngA=feedingYield({stage:0,traits:good},type),youngB=feedingYield({stage:0,traits:poor},type);
 assert.deepEqual(youngA,youngB);
 const matureA=feedingYield({stage:3,traits:good},type),matureB=feedingYield({stage:3,traits:poor},type);
 assert.ok(matureA.energy>youngA.energy&&matureB.energy<youngB.energy);
 assert.ok(matureA.mass>matureB.mass&&matureA.mass<=1&&matureB.mass>0);
 const w=createOrganismWorld(5,{empty:true,renew:false}),p=w.spawn(500,420,1,400,good,100,3),start=w.totals();
 w.consume(p,{type,mass:10});
 close(p.m-start.mass,10*matureA.mass);close(p.energy-start.energy,10*matureA.energy);balance(w,start);
}
// Compare equal populations with controlled positions to isolate the
// existing ecological decision: crowd a single light source, or disperse.
// This fixture does not establish a victory or serve as a natural replay.
function lightTerritoryFixture(spread){
 const w=createOrganismWorld(5,{empty:true,renew:false}),positions=[];
 for(let i=0;i<8;i++){const l=w.lights[spread?i%2:3],a=i*Math.PI/4,x=l.x+Math.cos(a)*l.r*.1,y=l.y+Math.sin(a)*l.r*.1;const p=w.spawn(x,y,1,160,[.95,.05,.05],264,2);positions.push([p,x,y])}
 const start=w.totals();
 for(let i=0;i<600;i++){for(const [p,x,y] of positions){p.x=x;p.y=y;p.vx=p.vy=0}w.step(1/60,{manualIdle:true})}
 balance(w,start);
 return {solarEnergy:w.ledger.solarEnergy,growth:w.ledger.solarMass,shares:w.lightZones().map(l=>l.share)};
}
{
 const crowded=lightTerritoryFixture(false),spread=lightTerritoryFixture(true);
 assert.ok(crowded.shares[3]<.6&&spread.shares.every(v=>v===1));
 assert.ok(spread.solarEnergy>crowded.solarEnergy*1.5&&spread.growth>crowded.growth);
 console.log('PASS actual dietary differentiation and light territory tradeoff',JSON.stringify({crowded,spread}));
}
// Adaptation is acquired by action, not purchased as a class. Test resource
// sources separately so an organism cannot learn a parasite role from carrion.
const specializationWorld=()=>createOrganismWorld(19,{empty:true,renew:false});
function boundedDiet(c){
 assert.ok(c.traits.every(v=>v>=0&&v<=1));
 assert.ok(c.traits.reduce((a,b)=>a+b,0)<=DIET_BUDGET+1e-10);
 assert.ok(c.practice.length===7&&c.practice.every(v=>v>=0&&v<=1));
}
{
 const w=specializationWorld(),p=w.spawn(1300,900,1,160,[.54,.54,.52],200,2),start=p.traits.slice();
 w.consume(p,{type:1,mass:120});boundedDiet(p);
 assert.equal(p.experience[1],0);assert.equal(p.practice[2],0);assert.equal(specialization(p).id,'scavenger');
 const after=p.traits.slice();assert.ok(after[1]>start[1]&&after[0]<start[0]);
 w.consume(p,{type:2,mass:120});boundedDiet(p);assert.equal(specialization(p).id,'mineral');
 w.consume(p,{type:0,mass:120});boundedDiet(p);assert.equal(specialization(p).id,'grazer');
}
{
 const w=specializationWorld(),p=w.spawn(500,420,1,160,[.95,.05,.05],200,2),start=w.totals();
 for(let i=0;i<60*20;i++)w.step(1/60,{manualIdle:true});boundedDiet(p);
 assert.ok(p.practice[0]>.4);assert.equal(specialization(p).id,'phototroph');assert.ok(w.stats.solarGrowth>0);balance(w,start);
}
{
 const w=specializationWorld(),p=w.spawn(1300,600,1,90,[.05,.9,.03],35,0),q=w.spawn(1330,600,2,20,[.05,.05,.03],30,0),start=w.totals();
 for(let i=0;i<60*10&&q.m>=4;i++){p.x=1300;p.y=600;q.x=p.x+w.r(p)+w.r(q)-2;q.y=p.y;w.step(1/60,{manualIdle:true})}
 boundedDiet(p);assert.ok(p.practice[1]>.08);assert.equal(p.practice[2],0);assert.equal(p.experience[1],0);assert.ok(w.ledger.predationWaste>0);assert.equal(specialization(p).id,'predator');balance(w,start);
}
{
 const w=specializationWorld(),p=w.spawn(1300,600,1,25,[.05,.42,.04],1,0),q=w.spawn(1350,600,2,120,[.05,.03,.05],250,1),start=w.totals();
 for(let i=0;i<60*25;i++){p.x=1300;p.y=600;q.x=p.x+w.r(p)+w.r(q)+2;q.y=p.y;w.step(1/60,{manualIdle:true})}
 boundedDiet(p);assert.ok(p.practice[2]>.05&&p.niche[1]>.2&&w.stats.stolen>0);assert.equal(specialization(p).id,'parasite');balance(w,start);
}
{
 function move(traits){const w=specializationWorld(),p=w.spawn(1300,600,1,22,traits,50,0);for(let i=0;i<120;i++)w.step(1/60,{target:{x:2400,y:600}});return p.x-1300}
 assert.ok(move([.05,.05,.95])<move([.95,.05,.05])*.85);
}
{
 const w=specializationWorld(),p=w.spawn(1300,600,1,80,[.4,.12,.08],130,1),start=w.totals();
 for(let k=0;k<8;k++)w.food.push({type:0,mass:3,x:p.x+w.r(p)+25,y:p.y+k*.3,phase:0});
 for(let i=0;i<60*35;i++)w.step(1/60,{manualIdle:true});
 assert.ok(w.stats.filtered>0&&p.practice[3]>0);balance(w,start);
}
{
 const w=specializationWorld(),p=w.spawn(1300,600,1,60,[.65,.03,.05],150,1),q=w.spawn(1350,600,2,60,[.05,.03,.75],1,1),start=w.totals();
 for(let i=0;i<60*25;i++){p.x=1300;p.y=600;q.x=p.x+w.r(p)+w.r(q)+2;q.y=p.y;w.step(1/60,{manualIdle:true})}
 assert.ok(w.stats.exchanged>0&&p.practice[4]>0&&q.practice[4]>0);balance(w,start);
}
{
 const w=specializationWorld(),p=w.spawn(1300,600,1,120,[.1,.1,.1],1,1);
 for(let i=0;i<60*35;i++)w.step(1/60,{manualIdle:true});
 assert.ok(p.resting>.25&&p.niche[3]>.3);
}
{
 const w=specializationWorld(),p=w.spawn(1300,600,1,150,[1,.6,0],250,1);w.consume(p,{type:1,mass:50});
 const old=p.practice.slice(),q=w.split(p);assert.ok(q);boundedDiet(q);boundedDiet(p);assert.notEqual(q.practice,p.practice);assert.ok(q.practice.every((v,i)=>Math.abs(v-old[i]*.65)<1e-10));
}
console.log('PASS acquired feeding specialization, competing anatomy, actual prey and host behavior, light, filtration, exchange, rest and inheritance');
for(const seed of [42,43,69]){
 const w=createOrganismWorld(seed),start=w.totals(),p=w.player();let target=null;
 for(let i=0;i<60*600;i++){
  if(i%20===0&&w.player()){
   let best=-1;for(const f of w.food){const d=Math.hypot(p.x-f.x,p.y-f.y),v=f.mass*(f.type===0?2:1)/(d+25);if(v>best){best=v;target=f}}
  }
  w.step(1/60,w.player()?{target}:{});
  if((i+1)%14400===0||i===60*600-1){assert.ok(w.totals().stages.every(n=>n>0),[seed,w.time,w.totals().stages]);assert.ok(w.organisms.every(c=>c.stage<=c.adultStage));for(const c of w.organisms)boundedDiet(c);balance(w,start)}
 }
 assert.equal(w.player(),p);assert.equal(p.stage,3);
 assert.ok(w.totals().stages[0]>=20);assert.ok(w.totals().stages[3]<w.totals().bodies/3);
 console.log('PASS sustained mixed-stage population',seed,JSON.stringify(w.totals()));
}
// Collective control is a separate gameplay scale. No member, including
// the founder, can receive direct movement commands in this mode.
{
 const setup=()=>{const w=createOrganismWorld(12,{empty:true,renew:false}),p=w.spawn(800,800,1,125,[.45,.12,.1],240,1);assert.equal(w.canEnterCollective(),false);assert.ok(w.split(p,0));assert.equal(w.canEnterCollective(),true);assert.ok(w.enterCollective());assert.equal(w.enterCollective(),false);return w};
 const a=setup(),b=setup(),start=a.totals();
 for(let i=0;i<180;i++){a.step(1/60,{target:{x:2400,y:800}});b.step(1/60,{manualIdle:true})}
 assert.deepEqual(a.organisms,b.organisms);balance(a,start);
 assert.ok(a.mark(800,800,0));const marker=a.signals.at(-1);assert.ok(marker.persistent);
 for(let i=0;i<1200;i++)a.step(1/60,{});
 assert.ok(a.signals.includes(marker)&&marker.life===18);
 assert.ok(a.mark(805,805,0));assert.equal(a.signals.at(-1),marker);
 assert.equal(marker.x,805);
 const founder=a.player();founder.m=3;a.step(1/60);assert.ok(a.player());assert.notEqual(a.player(),founder);assert.ok(a.collective.active);
 assert.equal(a.mark(800,800,4),true);
 for(const c of a.ownMembers())c.m=3;a.step(1/60);assert.equal(a.player(),null);assert.equal(a.colonyStatus().count,0);
}
{
 const a=createOrganismWorld(19,{empty:true,renew:false}),b=createOrganismWorld(19,{empty:true,renew:false});
 for(const w of [a,b]){w.spawn(1100,900,1,70,[.1,.1,.1],150,1);w.spawn(1200,900,1,70,[.1,.1,.1],150,1);assert.ok(w.enterCollective())}
 assert.ok(a.mark(1500,900,0));
 for(let i=0;i<180;i++){a.step(1/60,{});b.step(1/60,{})}
 assert.ok(a.colonyStatus().groups.reduce((v,g)=>v+g.x*g.count,0)>b.colonyStatus().groups.reduce((v,g)=>v+g.x*g.count,0));
}
{
 const w=createOrganismWorld(42,{empty:true,renew:false}),p=w.spawn(1300,900,1,125,[.4,.1,.1],220,1);
 let rival;
 while(w.organisms.length<w.MAX_ORGANISMS-w.COLONY_RULES.reserve+1){rival=w.spawn(500,500,2,40,[.1,.1,.1],70)}
 assert.equal(w.canSplit(rival),false);assert.ok(w.canSplit(p));assert.ok(w.split(p));assert.ok(w.organisms.length<=w.MAX_ORGANISMS);
}
{
 const w=createOrganismWorld(42,{empty:true,renew:false});
 for(const x of [400,480,560,1800,1880,1960])w.spawn(x,900,1,80,[.4,.1,.1],150,1);
 assert.ok(w.enterCollective());assert.ok(w.colonyStatus().ready);
 for(const c of w.ownMembers())c.x=1300;
 assert.equal(w.colonyStatus().ready,false);
}
{
 const seed=42,w=createOrganismWorld(seed),start=w.totals(),pilot=createColonyPilot(w);
 for(let i=0;i<60*720&&pilot.step();i++){}
 const enteredAt=pilot.enteredAt;
 const status=w.colonyStatus();
 assert.ok(enteredAt!==null&&w.collective.supercolony&&status.count>=w.COLONY_RULES.minMembers&&status.ready,JSON.stringify({enteredAt,time:w.time,status}));
 assert.ok(w.stats.autoBirths>0);assert.ok(w.totals().stages.every(n=>n>0));balance(w,start);
 console.log('PASS natural cell-to-supercolony gameplay',JSON.stringify({seed,enteredAt,establishedAt:w.collective.establishedAt,status,stats:w.stats}));
}
// Keep the old fixed-field Node replay as a separate strategy. Also require
// the resource-aware early path to achieve the same territorial objective.
{
 const w=createOrganismWorld(42),start=w.totals(),pilot=createTerritoryPilot(w);
 for(let i=0;i<60*720&&pilot.step();i++){}
 const status=w.colonyStatus();
 assert.ok(pilot.enteredAt!==null&&status.supercolony&&status.ready&&status.count>=6,JSON.stringify({time:w.time,status}));
 assert.ok(w.stats.autoBirths>0&&w.totals().stages.every(n=>n>0));balance(w,start);
 console.log('PASS natural active territory strategy',JSON.stringify({time:w.time,enteredAt:pilot.enteredAt,groups:status.groups.map(g=>g.count),status}));
}
// A food signal must improve a concrete decision, not just accelerate the
// existing nearest-food response. Identical low-reserve mineral specialists
// face one nearby mineral and a more energy-rich organic patch.
{
 function feedingScenario(marked){
  const w=createOrganismWorld(5,{empty:true,renew:false}),p=w.spawn(1300,600,1,65,[.10,.10,.7],30,1);
  w.spawn(2100,1400,1,65,[.1,.1,.7],100,1);assert.ok(w.enterCollective());
  w.food.push({type:2,mass:1,x:1400,y:600,phase:0},{type:1,mass:12,x:1150,y:600,phase:0});
  if(marked)assert.ok(w.mark(1300,600,2));const initial=w.totals();
  for(let i=0;i<240;i++)w.step(1/60,{});
  balance(w,initial);return {energy:p.energy,intake:p.intake.slice(),mass:p.m};
 }
 const plain=feedingScenario(false),fed=feedingScenario(true);
 assert.equal(plain.intake[2],1);assert.equal(plain.intake[1],0);assert.equal(fed.intake[1],12);
 assert.ok(fed.energy>plain.energy*2&&fed.mass>plain.mass);
 console.log('PASS feeding pheromone changes actual resource choices',JSON.stringify({plain,fed}));
}
// Editing a persistent territory retains its identity, type, range and
// all other fields. Stale or foreign markers cannot mutate the world.
{
 const w=createOrganismWorld(5,{empty:true,renew:false});
 w.spawn(1300,600,1,65,[.1,.1,.7],30,1);w.spawn(2100,1400,1,65,[.1,.1,.7],100,1);
 assert.ok(w.mark(1300,600,0));const transient=w.signals[0];assert.equal(w.moveMarker(transient,0,0),false);
 assert.ok(w.enterCollective());assert.equal(w.moveMarker(transient,0,0),false);
 for(let i=0;i<8;i++)assert.ok(w.mark(300+i*100,300,i%5));
 const before=w.signals.slice(),marker=before[2],old={...marker};
 assert.equal(w.signals.length,8);assert.ok(w.moveMarker(marker,-100,99999));
 assert.equal(w.signals.length,8);assert.deepEqual(w.signals,before);
 assert.equal(marker.x,0);assert.equal(marker.y,w.H);assert.equal(marker.radius,old.radius);assert.equal(marker.type,old.type);assert.equal(marker.life,old.life);
 assert.equal(w.moveMarker(marker,NaN,0),false);assert.equal(w.moveMarker({...marker},100,100),false);
 assert.ok(w.removeMarker(marker));assert.deepEqual(w.signals,before.filter(p=>p!==marker));
 assert.equal(w.moveMarker(marker,100,100),false);assert.equal(w.removeMarker(marker),false);
 console.log('PASS individual marker relocation and removal without territory loss');
}
// Actual neighboring bodies learn to communicate. A mature nerve centre
// requires electrical activity; isolated territories do not receive pulses.
{
 const w=createOrganismWorld(19,{empty:true,renew:false}),a=w.spawn(1000,900,1,160,[.1,.1,.1],400,2),b=w.spawn(1110,900,1,80,[.1,.1,.1],50,1),c=w.spawn(890,900,1,80,[.1,.1,.1],50,1),d=w.spawn(2200,900,1,80,[.1,.1,.1],100,1);
 assert.equal(w.canPulse(),false);assert.equal(w.pulse(a.x,a.y),false);assert.ok(w.enterCollective());assert.ok(w.canPulse());assert.equal(w.pulse(2400,1600),false);
 const initial=w.totals(),positions=[[a,1000],[b,1110],[c,890],[d,2200]];
 function advancePinned(steps){for(let i=0;i<steps;i++){for(const [p,x] of positions){p.x=x;p.y=900;p.vx=p.vy=0}w.step(1/60,{})}}
 advancePinned(480);
 let n=w.coordinationStatus();assert.equal(n.counts.distributed,3);assert.equal(n.counts.decentralized,1);assert.ok(n.shared>0&&n.transfers>0);
 assert.ok(w.pulse(a.x,a.y));assert.equal(w.pulse(a.x,a.y),false);
 advancePinned(210);assert.ok(w.pulse(a.x,a.y));advancePinned(40);
 n=w.coordinationStatus();assert.equal(n.counts.central,3);assert.equal(n.groups.find(g=>g.mode==='central').hub,a.id);
 assert.ok(w.coordination.waves.at(-1).received.includes(b.id));assert.ok(b.pulseUntil>w.time);assert.ok(d.pulseUntil<=w.time);
 assert.ok(n.spent>0);balance(w,initial);
 // Isolated members retain autonomy when the centre disappears.
 a.m=3;advancePinned(40);n=w.coordinationStatus();
 assert.equal(n.counts.central,0);assert.ok(w.player()&&w.player()!==a);
 assert.equal(Object.values(n.counts).reduce((x,y)=>x+y,0),w.ownMembers().length);
 assert.ok(w.ownMembers().every(p=>p.relay.length===3&&p.networkExperience>=0&&p.networkExperience<=1));
 console.log('PASS local collective communication, energy sharing, paid pulse propagation and hub loss',JSON.stringify(n));
}
// Six complete, natural sessions. Both coordination routes must survive
// a further 30 seconds after the ordinary 30-second territorial objective.
for(const strategy of ['central','distributed'])for(const seed of [42,43,69]){
 const w=createOrganismWorld(seed),start=w.totals(),pilot=createMatureColonyPilot(w,{},strategy);
 for(let i=0;i<60*900&&pilot.step();i++){}
 const result=pilot.report();
 console.log('MATURE_COLONY_STRATEGY',JSON.stringify({seed,time:w.time,...result}));
 assert.ok(result.status.supercolony&&result.status.ready&&result.held>=30&&result.status.count>=6,JSON.stringify({seed,time:w.time,...result}));
 assert.ok(result.everDistributed&&result.enteredAt!==null&&w.stats.autoBirths>0);
 if(strategy==='central')assert.ok(result.hubAt!==null&&result.everCentral&&result.network.counts.central>0&&result.network.impulses>0&&result.network.spent>0);
 else assert.ok(!result.everCentral&&result.network.counts.distributed>0&&result.network.impulses===0);
 for(const member of w.organisms)boundedDiet(member);
 assert.ok(w.totals().stages.every(n=>n>0));balance(w,start);
}
console.log('PASS six natural sustained colony strategies across three worlds');
console.log('PASS individual evolution, independent reproduction, inherited functions, resource accounting and mixed-stage ecology');
