/* Deterministic paired representation benchmark: genuine cellular checkpoint. */
(function(root){
'use strict';
function growCellCheckpoint(createWorld,seed,seconds){
 const w=createWorld(seed),dt=1/60;
 const own=()=>w.cells.filter(c=>c.team===1&&c.m>=4);
 const nearestLight=c=>w.lights.reduce((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)<Math.hypot(b.x-c.x,b.y-c.y)?a:b);
 for(let i=0;i<seconds*60;i++){
  const o=own(),c=o[0];if(!c)throw Error('player died at '+w.time);
  if(!w.colonyEstablished&&i%30===0){const ready=o.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready)w.split(ready)}
  let best=null,score=-1;for(const p of w.food){const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);if(v>score){best=p;score=v}}
  if(o.length>=3&&i%240===0){const center={x:o.reduce((s,c)=>s+c.x,0)/o.length,y:o.reduce((s,c)=>s+c.y,0)/o.length},light=nearestLight(center);w.signals.splice(0);w.mark(light.x,light.y,0);w.mark(light.x,light.y,4)}
  w.step(dt,best?{target:best}:{});
 }
 return w;
}
function cellTotals(w){const active=w.cells.filter(c=>c.m>=4);return {active:active.length,mass:active.reduce((s,c)=>s+c.m,0),energy:active.reduce((s,c)=>s+c.energy,0),own:active.filter(c=>c.team===1).length}}
const api={growCellCheckpoint,cellTotals};if(typeof module!=='undefined')module.exports=api;else root.CellCheckpoint=api;
})(typeof window==='undefined'?globalThis:window);
