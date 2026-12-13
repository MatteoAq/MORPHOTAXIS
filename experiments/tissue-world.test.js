const assert=require('node:assert/strict');
const {createWorld}=require('../sim.js');
const {buildTissues}=require('./tissues.js');
const {createTissueWorld}=require('./tissue-world.js');
function fixture(){
 const w=createWorld(42);w.cells.splice(0);w.links.splice(0);
 const cells=[];
 for(let y=0;y<20;y++)for(let x=0;x<25;x++){
  const role=x<8?0:x<17?1:2,c=w.cell(100+x*37,100+y*37,1,22,[role===0?.85:.22,role===2?.8:.18,role===1?.7:.15],(x+y)%2?25:50);
  c.tissue[role]=.85;cells.push(c);
  if(x>0)w.links.push({a:c.id,b:cells[cells.length-2].id,strain:0,rest:1.04});
  if(y>0&&x%3===0)w.links.push({a:c.id,b:cells[cells.length-26].id,strain:0,rest:1.04});
 }
 return w;
}
const old=fixture(),model=buildTissues(old.cells,old.links),w=createTissueWorld(model,old);
const start=w.totals();
assert.equal(start.cellEquivalents,500);assert.equal(start.active,52);
assert.ok(w.patches.length<old.cells.length/5);
const source=w.patches[0],x0=source.x,y0=source.y;
assert.ok(w.mark(x0+170,y0,0));assert.ok(w.mark(x0,y0,4));assert.equal(w.mark(x0,y0,8),false);
for(let i=0;i<180;i++)w.step(1/60);
assert.ok(source.chemical[2]>.01);assert.ok(Math.hypot(source.x-x0,source.y-y0)>1);
assert.ok(w.patches.some(p=>p.chemical[2]===0||p.chemical[2]<source.chemical[2]*.1));
for(let i=0;i<1620;i++)w.step(1/60);
assert.equal(w.signals.length,0);assert.ok(w.patches.every(p=>p.chemical.every(x=>x<.00001)));
const end=w.totals(),l=w.ledger;
assert.ok(l.foodMass>0&&l.solarMass>0);
assert.ok(Math.abs(end.mass-start.mass-l.foodMass-l.solarMass+l.starvation)<1e-6,'biomass ledger');
assert.ok(Math.abs(end.energy-start.energy-l.foodEnergy-l.solar+l.metabolism+l.growthEnergy+l.overflow)<1e-6,'energy ledger');
assert.ok(w.patches.every(p=>[p.x,p.y,p.mass,p.energy,p.rx,p.ry].every(Number.isFinite)&&p.energy>=0&&p.energy<=p.mass*2.7+1e-8));
assert.equal(old.cells.reduce((s,c)=>s+c.m,0),11000,'independent state');
assert.equal(w.patches.length,52,'no hidden individual cell updates');
console.log(JSON.stringify({start,end,ledger:l,passed:true}));
function benchmark(make,step){const q=make();for(let i=0;i<60;i++)step(q);const t=Date.now();for(let i=0;i<180;i++)step(q);return Date.now()-t}
const base=benchmark(fixture,q=>q.step(1/60));
const tissue=benchmark(()=>{const q=fixture();return createTissueWorld(buildTissues(q.cells,q.links),q)},q=>q.step(1/60));
console.log(JSON.stringify({baselineMs:base,tissueMs:tissue,steps:180,note:'Different experimental dynamics; not an equivalent end-to-end game or FPS comparison'}));

const isolatedPatch=(id,x,team=1)=>({id,team,role:1,count:8,mass:176,energy:0,x,y:500,traits:[.2,.2,.3],tissue:[0,.8,0,0],members:Array.from({length:8},(_,i)=>id*8+i),radius:60,rx:52,ry:30,angle:0});
const empty=createTissueWorld({patches:[isolatedPatch(0,200),isolatedPatch(1,800,2)],edges:[]},{W:1600,H:1000,lights:[],food:[]});
empty.mark(200,500,3);for(let i=0;i<1200;i++)empty.step(1/60);
const depleted=empty.totals();
assert.ok(depleted.mass<352&&depleted.energy===0);
assert.ok(empty.patches[1].chemical.every(v=>v===0),'enemy and disconnected tissue receive no chemical signal');
assert.ok(Math.abs(352-depleted.mass-empty.ledger.starvation)<1e-8,'starvation accounts for lost biomass');
console.log('PASS: starvation and signal isolation');
