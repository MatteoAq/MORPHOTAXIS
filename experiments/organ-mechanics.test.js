const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {createTissueWorld,createOrganMechanics}=require('./tissue-world.js');
function fixture(enabled=true,perturb=false){
 const patches=[],edges=[];
 for(let y=0;y<20;y++)for(let x=0;x<25;x++){
  const id=y*25+x,mass=22,r=4.1*Math.sqrt(mass),px=500+x*42,py=400+y*42;
  patches.push({id,x:px,y:py,mass,initialMass:mass,energy:mass*1.8,count:1,team:1,role:1,traits:[.15,.1,.1],tissue:[.1,.8,.05,.1],chemical:[0,0,0],angle:0,rx:r,ry:r,vx:0,vy:0,damage:0,threat:0,members:[id]});
  if(x)edges.push({a:id-1,b:id,count:1,conductance:1,rest:42});if(y)edges.push({a:id-25,b:id,count:1,conductance:1,rest:42});
 }
 const w=createTissueWorld({patches,edges},{W:2600,H:1800,food:[],lights:[],organMechanics:enabled});
 if(perturb)w.patches[155].x+=.65;
 return w;
}
function run(w,n=240){for(let i=0;i<n;i++)w.step(1/60)}
function ledger(w,initial){const a=w.totals(),l=w.ledger;assert.ok(Math.abs(a.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste)<1e-6);assert.ok(Math.abs(a.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow)<1e-6)}
const fine=fixture(false,true),coarse=fixture(true,true),initial=fine.totals();run(fine);run(coarse);ledger(fine,initial);ledger(coarse,initial);const error=coarse.patches.map((p,i)=>Math.hypot(p.x-fine.patches[i].x,p.y-fine.patches[i].y));console.log('full physics',{stats:coarse.mechanicsStats,max:Math.max(...error),mean:error.reduce((s,x)=>s+x,0)/error.length});assert.ok(coarse.mechanicsStats.skippedSolves>0);assert.ok(Math.max(...error)<1);
const w=fixture(),solver=createOrganMechanics(w.patches,w.edges,w.organs);solver.rebuild();assert.ok(solver.stats.groups>0);solver.step(1/60);const p=w.patches[52];p.chemical[1]=1;p.x+=10;solver.step(1/60);assert.ok(solver.stats.fallbacks>0);assert.ok(w.patches.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
// An isolated link cut must not cause a deferred constraint to act after removal.
const cut=fixture();const q=createOrganMechanics(cut.patches,cut.edges,cut.organs);q.rebuild();q.step(1/60);cut.edges.length=0;const pos=cut.patches.map(p=>[p.x,p.y]);q.step(1/60);assert.deepEqual(cut.patches.map(p=>[p.x,p.y]),pos);
const results=[];for(let i=0;i<4;i++){const pair={};for(const enabled of i%2?[true,false]:[false,true]){const v=fixture(enabled,true);run(v,60);const start=performance.now();run(v,240);pair[enabled?'regional':'fine']=performance.now()-start}results.push(pair)}console.log('whole loop paired',results);
