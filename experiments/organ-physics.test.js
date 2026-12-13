const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
const {createTissueWorld}=require('./tissue-world.js');
function fixture(enabled=true,kind='uniform'){
 const patches=[],edges=[];
 for(let y=0;y<20;y++)for(let x=0;x<25;x++){
  const id=y*25+x,mixed=kind==='mixed',team=mixed&&x%5===0?2:1,mass=team===2?60:22,r=4.1*Math.sqrt(mass),pred=team===2;
  patches.push({id,x:550+x*38,y:550+y*38,mass,energy:mass*(pred?.45:1.8),count:mass/22,team,role:0,traits:pred?[.1,.85,.1]:[.85,.1,.1],tissue:[.8,.1,.05,.1],angle:0,rx:r,ry:r,members:[id]});
  if(x&&patches[id-1].team===team)edges.push({a:id-1,b:id,count:1,conductance:1});if(y)edges.push({a:id-25,b:id,count:1,conductance:1});
 }
 return createTissueWorld({patches,edges},{W:2600,H:1800,food:[],lights:[{x:1000,y:900,r:2400}],organPhysics:enabled});
}
function run(w,n=240,signal=false){for(let i=0;i<n;i++){if(signal&&i%120===0){w.signals.splice(0);w.mark(900,900,0);w.mark(920,900,3)}w.step(1/60)}}
function state(w){return JSON.stringify({patches:w.patches,edges:w.edges,food:w.food,ledger:w.ledger,combat:w.combatStats,ecology:w.ecologyStats,growth:w.growthStats})}
for(const kind of ['uniform','mixed']){
 const a=fixture(false,kind),b=fixture(true,kind);run(a,240,true);run(b,240,true);assert.equal(state(a),state(b),kind+' exact state');assert.ok(kind==='uniform'?b.physicsStats.uniformSkips>0:b.physicsStats.regionQueries>0);if(kind==='mixed')assert.ok(b.combatStats.bites>0);console.log('PASS',kind,{stats:b.physicsStats,combat:b.combatStats,totals:b.totals()});
 const results=[];for(let i=0;i<4;i++){const pair={};for(const enabled of i%2?[true,false]:[false,true]){const w=fixture(enabled,kind);run(w,60);const t=performance.now();run(w,240);pair[enabled?'regional':'fine']=performance.now()-t}results.push(pair)}
 const median=k=>{const a=results.map(r=>r[k]).sort((a,b)=>a-b);return(a[1]+a[2])/2};console.log('whole simulation benchmark',kind,{fineMs:median('fine'),regionalMs:median('regional'),results});
}
