/* One-way experimental handoff, triggered by sustained connected growth, not zoom. */
(function(root){
'use strict';
const deps=typeof module==='undefined'?{createWorld:root.createWorld,buildTissues:root.TissueExperiment.buildTissues,createTissueWorld:root.TissueWorld.createTissueWorld}:{...require('../sim.js'),...require('./tissues.js'),...require('./tissue-world.js')};
function connectedGrowth(world){
 const cells=world.cells.filter(c=>c.team===1&&c.m>=4),byId=new Map(cells.map(c=>[c.id,c])),adj=new Map(cells.map(c=>[c.id,[]])),seen=new Set();
 for(const e of world.links){if(!byId.has(e.a)||!byId.has(e.b))continue;adj.get(e.a).push(e.b);adj.get(e.b).push(e.a)}
 let best={count:0,mass:0,ids:[]};
 for(const c of cells){if(seen.has(c.id))continue;const q=[c.id];seen.add(c.id);let mass=0;for(let i=0;i<q.length;i++){mass+=byId.get(q[i]).m;for(const n of adj.get(q[i]))if(!seen.has(n)){seen.add(n);q.push(n)}}if(mass>best.mass)best={count:q.length,mass,ids:q}}
 return best;
}
function importLivingWorld(source){
 const model=deps.buildTissues(source.cells,source.links),byId=new Map(source.cells.map(c=>[c.id,c]));
 const world=deps.createTissueWorld(model,{...source,time:source.time,nutrientRenewal:true,nutrientRandomState:source.nutrientRandomState});
 const weighted=(members,key,n)=>Array.from({length:n},(_,i)=>members.reduce((s,c)=>s+c.m*(c[key]?.[i]||0),0)/members.reduce((s,c)=>s+c.m,0));
 for(const p of world.patches){const members=p.members.map(id=>byId.get(id));
  for(const [key,n] of [['genome',7],['niche',4],['experience',4],['adapt',4],['roles',3],['chemical',3],['relay',2]])p[key]=weighted(members,key,n);
  p.intake=Array.from({length:3},(_,i)=>members.reduce((s,c)=>s+c.intake[i],0));
  for(const key of ['vx','vy','damage'])p[key]=members.reduce((s,c)=>s+c.m*c[key],0)/p.mass;
  p.generation=Math.max(...members.map(c=>c.generation));p.fuseAfter=source.time+Math.max(0,...members.map(c=>c.cd||0));p.founders=[...new Set(members.flatMap(c=>c.founders||[c.founder]))];
 }
 return world;
}
function createLiveWorld(seed=42,options={}){
 const minimum=options.minimum??4,mass=options.mass??150,hold=options.hold??4;
 let current=deps.createWorld(seed),stage='cell',readySince=null,transition=null,nextCheck=0;
 function step(dt,input={}){
  current.step(dt,input);if(stage!=='cell'||current.time<nextCheck)return false;
  nextCheck=current.time+.25;const group=connectedGrowth(current);
  if(group.count<minimum||group.mass<mass){readySince=null;return false}
  if(readySince===null)readySince=current.time;
  if(current.time-readySince<hold)return false;
  const before=current,after=importLivingWorld(before);transition={time:before.time,cells:before.cells.length,patches:after.patches.length,ownCount:group.count,ownMass:group.mass};current=after;stage='tissue';return true;
 }
 return {step,get current(){return current},get stage(){return stage},get transition(){return transition},get readiness(){return readySince===null?0:Math.min(1,(current.time-readySince)/hold)}};
}
const api={connectedGrowth,importLivingWorld,createLiveWorld};if(typeof module!=='undefined')module.exports=api;else root.LiveTransition=api;
})(typeof window==='undefined'?globalThis:window);
