/* Test-only cross-runtime replay; no rendering, wall clock or resource injection. */
(function(root){
'use strict';
const deps=typeof module==='undefined'?{createLiveWorld:root.LiveTransition.createLiveWorld,steer:root.StrategyPolicy.steer}:{...require('./live-transition.js'),...require('./strategy-policy.js')};
function trace(seed=43){
 const live=deps.createLiveWorld(seed),dt=1/60,rows=[];
 let cellTicks=0,postTicks=0;
 function record(stage,tick){
  const w=live.current,parts=stage==='cell'?w.cells:w.patches,own=parts.filter(p=>p.team===1&&(p.mass??p.m)>0);
  rows.push({stage,tick,time:w.time,rng:w.nutrientRandomState,own:own.length,active:parts.filter(p=>(p.mass??p.m)>0).length,
    mass:own.reduce((s,p)=>s+(p.mass??p.m),0),energy:own.reduce((s,p)=>s+p.energy,0),
    parts:parts.map(p=>[p.id,p.x,p.y,p.mass??p.m,p.energy,p.vx,p.vy,...p.traits]),
    food:w.food.map(p=>[p.x,p.y,p.mass,p.type]),signals:w.signals.map(s=>[s.x,s.y,s.type,s.life])});
 }
 record('cell',0);
 while(live.stage==='cell'&&cellTicks<10800){
  const w=live.current,o=w.cells.filter(c=>c.team===1&&c.m>=4),c=o[0];if(!c)throw Error('extinct');
  if(!w.colonyEstablished&&cellTicks%30===0){const ready=o.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready)w.split(ready)}
  let best=null,score=-1;for(const p of w.food){const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);if(v>score){best=p;score=v}}
  if(o.length>=3&&cellTicks%240===0){const center={x:o.reduce((s,c)=>s+c.x,0)/o.length,y:o.reduce((s,c)=>s+c.y,0)/o.length},light=w.lights.reduce((a,b)=>Math.hypot(a.x-center.x,a.y-center.y)<Math.hypot(b.x-center.x,b.y-center.y)?a:b);w.signals.splice(0);w.mark(light.x,light.y,0);w.mark(light.x,light.y,4)}
  cellTicks++;if(live.step(dt,best?{target:best}:{}))break;
  if(cellTicks<=10||cellTicks%60===0)record('cell',cellTicks);
 }
 if(live.stage!=='tissue')throw Error('handoff not reached');
 record('tissue',0);
 while(postTicks<3600){
  const w=live.current,o=w.patches.filter(p=>p.team===1&&p.mass>0);
  if(!o.length)throw Error('extinct after handoff');
  if(postTicks%240===0)deps.steer(w,o,'baseline',postTicks);
  live.step(dt,{});postTicks++;
  if(postTicks<=10||postTicks%60===0)record('tissue',postTicks);
 }
 return rows;
}
if(typeof module!=='undefined'){module.exports={trace};if(require.main===module)console.log(JSON.stringify(trace(Number(process.argv[2]??43))))}else root.RuntimeTrace={trace};
})(typeof window==='undefined'?globalThis:window);
