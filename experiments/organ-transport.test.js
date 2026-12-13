const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {createOrganTransport}=require('./tissue-world.js');
function fixture(enabled=true){
 const patches=[],edges=[],organs=[];
 for(let y=0;y<20;y++)for(let x=0;x<25;x++){
  const id=y*25+x,mass=44;patches.push({id,x:300+x*45,y:200+y*45,team:1,role:1,mass,energy:mass*(.4+2*x/24),chemical:[0,0,x>19?.8:0],tissue:[.1,.8,.1,.1]});
  if(x)edges.push({a:id-1,b:id,count:2,conductance:4,rest:45,flow:0});
  if(y)edges.push({a:id-25,b:id,count:2,conductance:4,rest:45,flow:0});
 }
 organs.push({id:0,members:patches.map(p=>p.id),role:1,team:1});
 const solver=createOrganTransport(patches,edges,organs,enabled);solver.rebuild();return {patches,edges,organs,solver};
}
const total=w=>w.patches.reduce((s,p)=>s+p.energy,0);
const run=(w,n)=>{for(let i=0;i<n;i++){w.solver.step(1/60);if((i+1)%30===0)w.solver.rebuild()}};
const fine=fixture(false),coarse=fixture(),start=total(fine);
run(fine,1800);run(coarse,1800);
for(const w of [fine,coarse]){assert.ok(Math.abs(total(w)-start)<1e-7);assert.ok(w.patches.every(p=>Number.isFinite(p.energy)&&p.energy>=-1e-9&&p.energy<=p.mass*2.7+1e-9))}
const errors=coarse.patches.map((p,i)=>Math.abs(p.energy/fine.patches[i].mass-fine.patches[i].energy/fine.patches[i].mass));
const mean=errors.reduce((s,v)=>s+v,0)/errors.length,max=Math.max(...errors);
assert.ok(mean<.08&&max<.2,'coarsening preserves the local energy field in this fixture');
assert.ok(coarse.solver.stats.nodes<100&&coarse.solver.stats.coarseTicks>0);
// An abrupt local growth signal and a removed link force a fine solve.
const changed=fixture();run(changed,2);changed.patches[0].chemical[2]=1;run(changed,4);assert.ok(changed.solver.stats.fallbacks>0);assert.ok(Math.abs(total(changed)-start)<1e-7);
const severed=fixture();run(severed,3);severed.edges.splice(0,1);run(severed,1);assert.ok(severed.solver.stats.fallbacks>0);assert.ok(Math.abs(total(severed)-start)<1e-7);
// No energy crosses disconnected components even if their functional role is the same.
const split=fixture();split.edges.splice(0,split.edges.length,...split.edges.filter(e=>Math.floor(e.a/25)<10===Math.floor(e.b/25)<10));split.organs.splice(0,1,{id:0,role:1,team:1,members:split.patches.slice(0,250).map(p=>p.id)},{id:250,role:1,team:1,members:split.patches.slice(250).map(p=>p.id)});split.solver.rebuild();const half=split.patches.slice(0,250).reduce((s,p)=>s+p.energy,0);run(split,180);assert.ok(Math.abs(split.patches.slice(0,250).reduce((s,p)=>s+p.energy,0)-half)<1e-7);
console.log('PASS organ transport',{fine:fine.solver.stats,coarse:coarse.solver.stats,mean,max,energyError:total(coarse)-start});
// Paired measurements include graph rebuilding, but not the full game loop.
const results=[];for(let i=0;i<6;i++){const pair={};for(const enabled of i%2?[true,false]:[false,true]){const w=fixture(enabled);run(w,180);const t=performance.now();run(w,1800);pair[enabled?'coarse':'fine']=performance.now()-t}results.push(pair)}
const median=k=>{const a=results.map(r=>r[k]).sort((a,b)=>a-b);return(a[2]+a[3])/2};console.log('transport-only benchmark',{fineMs:median('fine'),coarseMs:median('coarse'),results});
