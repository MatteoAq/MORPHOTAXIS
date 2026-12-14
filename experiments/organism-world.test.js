'use strict';
const assert=require('node:assert/strict');
const {createOrganismWorld,STAGES}=require('./organism-world.js');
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
for(const seed of [42,43,69]){
 const w=createOrganismWorld(seed),start=w.totals(),p=w.player();let target=null;
 for(let i=0;i<60*600;i++){
  if(i%20===0&&w.player()){
   let best=-1;for(const f of w.food){const d=Math.hypot(p.x-f.x,p.y-f.y),v=f.mass*(f.type===0?2:1)/(d+25);if(v>best){best=v;target=f}}
  }
  w.step(1/60,w.player()?{target}:{});
  if((i+1)%14400===0||i===60*600-1){assert.ok(w.totals().stages.every(n=>n>0),[seed,w.time,w.totals().stages]);assert.ok(w.organisms.every(c=>c.stage<=c.adultStage));balance(w,start)}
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
 const seed=42,w=createOrganismWorld(seed),start=w.totals(),p=w.player();let target=null,lastMark=-20,enteredAt=null;
 for(let i=0;i<60*300&&w.player()&&!w.collective.supercolony;i++){
  if(!w.collective.active){
   if(i%20===0){let best=-1;for(const f of w.food){const d=Math.hypot(p.x-f.x,p.y-f.y),v=f.mass*(f.type===0?2:1)/(d+25);if(v>best){best=v;target=f}}}
   if(p.stage>=1&&w.canSplit(p)&&w.split(p)){assert.ok(w.enterCollective());enteredAt=w.time}
  }
  if(w.collective.active&&w.time-lastMark>12){lastMark=w.time;for(const c of w.ownMembers().slice(0,3))w.mark(c.x,c.y,4)}
  w.step(1/60,w.collective.active?{}:{target});
 }
 const status=w.colonyStatus();
 assert.ok(enteredAt!==null&&w.collective.supercolony&&status.count>=w.COLONY_RULES.minMembers&&status.ready,status);
 assert.ok(w.stats.autoBirths>0);assert.ok(w.totals().stages.every(n=>n>0));balance(w,start);
 console.log('PASS natural cell-to-supercolony gameplay',JSON.stringify({seed,enteredAt,establishedAt:w.collective.establishedAt,status,stats:w.stats}));
}
console.log('PASS individual evolution, independent reproduction, inherited functions, resource accounting and mixed-stage ecology');
