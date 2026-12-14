/* Independent, experimental tissue-scale dynamics.
 * One state per connected functional patch; member IDs are provenance only.
 * No per-cell updates, and no dependency on the old simulation after import.
 */
(function(root){
"use strict";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// A bounded, multi-rate transport graph. Only compact connected regions are
// coarsened; metabolism, movement and contact still use the original patches.
function createOrganTransport(patches,edges,organs,enabled=true){
 const stats={groups:0,nodes:0,boundaryLinks:0,fineLinks:0,internalLinks:0,fineSolves:0,coarseSolves:0,coarseTicks:0,fallbacks:0,internalSolves:0,portSolves:0};
 let groups=[],nodes=[],fine=[],bridges=[],internal=[],elapsed=0,edgeCount=-1,patchCount=-1,invalid=false;
 function flush(){
  if(elapsed<=0)return;const current=new Set(edges);
  const n=Math.max(1,Math.ceil(elapsed*60-1e-8)),dt=elapsed/n;
  for(let i=0;i<n;i++){for(const {e} of internal)if(current.has(e))exact(e,dt);
   for(const link of bridges)for(const {e} of link.edges)if(current.has(e))exact(e,dt)}
  elapsed=0;
 }
 function rebuild(){
  flush();groups=[];nodes=[];fine=[];bridges=[];internal=[];elapsed=0;invalid=false;edgeCount=edges.length;patchCount=patches.length;
  const owner=new Int32Array(patches.length).fill(-1),adj=Array.from({length:patches.length},()=>[]);
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass>0&&b.mass>0&&a.team===b.team&&a.role===b.role){adj[e.a].push(e.b);adj[e.b].push(e.a)}}
  function node(ids,coarse){const id=nodes.length,n={id,ids,coarse};nodes.push(n);for(const i of ids)owner[i]=id;if(coarse)groups.push(n);return n}
  if(enabled)for(const o of organs){if(o.members.length<6)continue;const allowed=new Set(o.members),seen=new Set();
   for(const root of o.members){if(seen.has(root)||patches[root].mass<=0)continue;const q=[root],p=patches[root];seen.add(root);
    for(let i=0;i<q.length;i++)for(const id of adj[q[i]]){if(q.length>=16||seen.has(id)||!allowed.has(id)||distance(p,patches[id])>230||Math.abs(p.energy/p.mass-patches[id].energy/patches[id].mass)>.16||Math.abs(p.chemical[2]-patches[id].chemical[2])>.10)continue;seen.add(id);q.push(id)}
    if(q.length>=6)node(q,true);
   }
  }
  for(const p of patches)if(p.mass>0&&owner[p.id]<0)node([p.id],false);
  const map=new Map();
  for(const e of edges){const ai=owner[e.a],bi=owner[e.b];if(ai<0||bi<0){e.flow=0;continue}const a=nodes[ai],b=nodes[bi];
   if(!a.coarse&&!b.coarse){fine.push(e);continue}
   if(a===b){internal.push({e});continue}
   const lo=Math.min(ai,bi),hi=Math.max(ai,bi),key=lo*patches.length+hi;let link=map.get(key);if(!link){link={a:nodes[lo],b:nodes[hi],edges:[]};map.set(key,link);bridges.push(link)}link.edges.push({e,sign:ai===lo?1:-1});
  }
  stats.groups=groups.length;stats.nodes=nodes.length;stats.boundaryLinks=bridges.length;stats.fineLinks=fine.length;stats.internalLinks=internal.length;
 }
 function conductance(e){const a=patches[e.a],b=patches[e.b];return 3*(.5*e.conductance+.5*e.count*(1+3*Math.min(a.tissue[1],b.tissue[1])))/(1+Math.max(0,distance(a,b)/e.rest-1)*2)}
 function potential(a,b){return a.energy/a.mass-b.energy/b.mass+.35*(b.chemical[2]*Math.min(1,a.energy/(a.mass*.6))-a.chemical[2]*Math.min(1,b.energy/(b.mass*.6)))}
 function transfer(a,b,amount){return clamp(amount,-Math.min(b.energy,Math.max(0,a.mass*2.7-a.energy)),Math.min(a.energy,Math.max(0,b.mass*2.7-b.energy)))}
 function exact(e,dt){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0){e.flow=0;return}const amount=transfer(a,b,potential(a,b)*dt*conductance(e));a.energy-=amount;b.energy+=amount;e.flow=amount/dt;stats.fineSolves++}
 function unsafe(){return groups.some(n=>n.ids.some(id=>{const p=patches[id],r=patches[n.ids[0]];return p.mass<=0||p.role!==r.role||Math.abs(p.energy/p.mass-r.energy/r.mass)>.24||Math.abs(p.chemical[2]-r.chemical[2])>.14}))}
 function step(dt){
  if(!enabled){for(const e of edges)exact(e,dt);return}
  if(invalid||edges.length!==edgeCount||patches.length!==patchCount){if(!invalid){flush();stats.fallbacks++}invalid=true;for(const e of edges)exact(e,dt);return}
  for(const e of fine)exact(e,dt);
  if(!groups.length)return;elapsed+=dt;if(elapsed<.1-1e-9)return;
  if(unsafe()){flush();invalid=true;stats.fallbacks++;return}
  const duration=elapsed;elapsed=0;stats.coarseTicks++;
  // Aggregate only boundary ports, not a perfectly mixed reservoir. Energy
  // enters and leaves through real tissue endpoints, retaining local gradients.
  for(const link of bridges){let total=0,net=0;
   for(const q of link.edges){const a=patches[q.e.a],b=patches[q.e.b];q.c=a.mass>0&&b.mass>0?conductance(q.e):0;total+=q.c;if(q.c>0)net+=potential(a,b)*q.c*q.sign}
   if(total<=0)continue;const amount=net*duration;stats.coarseSolves++;
   for(const q of link.edges){const e=q.e,a=patches[e.a],b=patches[e.b];if(q.c<=0){e.flow=0;continue}const raw=amount*q.c/total*q.sign,d=potential(a,b),limit=Math.abs(d)/(1/a.mass+1/b.mass);
    // Never force an opposing local port to carry the mean organ direction.
    const actual=transfer(a,b,raw*d>0?clamp(raw,-limit,limit):clamp(d*duration*q.c,-limit,limit));a.energy-=actual;b.energy+=actual;e.flow=actual/duration;stats.portSolves++;
   }
  }
  // Internal links are integrated at the organ cadence as a conservative local
  // diffusion solve. This keeps local gradients and finite transport distance.
  for(const {e} of internal){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0){e.flow=0;continue}const d=potential(a,b),limit=Math.abs(d)/(1/a.mass+1/b.mass),amount=transfer(a,b,clamp(d*duration*conductance(e),-limit,limit));a.energy-=amount;b.energy+=amount;e.flow=amount/duration;stats.internalSolves++}
 }
 return {rebuild,step,stats};
}
// Exact regional illumination bounds: a functional organ can reject light
// sources that cannot dominate anywhere in a compact region. No approximation
// to the energy or light equation is introduced by this shared field.
function createOrganMetabolism(patches,organs,lights,enabled=true){
 const stats={groups:0,covered:0,regionalSamples:0,localSamples:0,fallbacks:0,lightTests:0,buildLightTests:0};
 const owners=[];
 function sample(p,sources){let best=0;stats.lightTests+=sources.length;for(const l of sources)best=Math.max(best,1-distance(p,l)/l.r);return best}
 function rebuild(){
  owners.length=patches.length;owners.fill(null);stats.groups=0;stats.covered=0;
  if(!enabled)return;
  for(const organ of organs){if(organ.members.length<6)continue;
   const tiles=new Map();for(const id of organ.members){const p=patches[id];if(p.mass<=0)continue;const key=Math.floor(p.x/150)+':'+Math.floor(p.y/150);let q=tiles.get(key);if(!q){q=[];tiles.set(key,q)}q.push(p)}
   for(const q of tiles.values()){if(q.length<6)continue;const x=q.reduce((s,p)=>s+p.x,0)/q.length,y=q.reduce((s,p)=>s+p.y,0)/q.length;
    const bound=Math.max(...q.map(p=>Math.hypot(p.x-x,p.y-y)))+12;
    const distances=lights.map(l=>Math.hypot(x-l.x,y-l.y));stats.buildLightTests+=lights.length;let lower=0;
    for(let i=0;i<lights.length;i++)lower=Math.max(lower,1-(distances[i]+bound)/lights[i].r);
    // Triangle inequality bounds every point in the region. A discarded
    // source cannot win against the best guaranteed lower bound (or darkness).
    const sources=lights.filter((l,i)=>1-Math.max(0,distances[i]-bound)/l.r>lower-1e-12);
    if(sources.length>=lights.length)continue;
    const region={x,y,bound2:bound*bound,role:organ.role,team:organ.team,sources};for(const p of q)owners[p.id]=region;stats.groups++;stats.covered+=q.length;
   }
  }
 }
 function light(p){const q=owners[p.id];if(q){const dx=p.x-q.x,dy=p.y-q.y;
   if(p.role===q.role&&p.team===q.team&&dx*dx+dy*dy<=q.bound2){stats.regionalSamples++;return sample(p,q.sources)}stats.fallbacks++;
  }stats.localSamples++;return sample(p,lights)}
 return {rebuild,light,stats};
}
// Slow differentiation is integrated by compact functional regions. Urgent
// local responses remain at physics cadence; each tissue retains its state.
function createOrganPhysiology(patches,edges,organs,enabled=true){
 const stats={groups:0,covered:0,localUpdates:0,regionalUpdates:0,sharedTargets:0,fallbacks:0};
 let groups=[],owner=new Int32Array(0),due=new Uint8Array(0),degree=new Float64Array(0),flow=new Float64Array(0),pending=[];
 const urgent=p=>p.mass<=0||p.damage>.08||p.threat>.08||p.chemical.some(x=>x>.05);
 function rebuild(){
  groups=[];owner=new Int32Array(patches.length).fill(-1);due=new Uint8Array(patches.length);degree=new Float64Array(patches.length);flow=new Float64Array(patches.length);
  stats.groups=0;stats.covered=0;if(!enabled)return;
  for(const organ of organs){if(organ.members.length<6)continue;const tiles=new Map();
   for(const id of organ.members){const p=patches[id];if(p.mass<=0)continue;const key=Math.floor(p.x/150)+':'+Math.floor(p.y/150);let q=tiles.get(key);if(!q){q=[];tiles.set(key,q)}q.push(id)}
   for(const ids of tiles.values()){if(ids.length<6)continue;const index=groups.length;groups.push({ids,role:organ.role,clock:0,urgent:false});for(const id of ids)owner[id]=index;stats.groups++;stats.covered+=ids.length}
  }
 }
 function targets(p){const d=degree[p.id];return [clamp(p.light*p.traits[0],0,1),clamp(d*.13+flow[p.id]/Math.max(1,p.count)*.30,0,1),clamp((p.threat||0)*.55+p.damage*.35+p.traits[2]*.25+p.chemical[1]*.55,0,1),clamp(p.energy/(p.mass*2.7)*Math.max(.15,1-d/4)*.68+p.chemical[2]*.38,0,1)]}
 function apply(p,t,stepDt,kStep){const dt=pending[p.id],k=dt===stepDt?kStep:1-Math.exp(-dt/12);pending[p.id]=0;for(let i=0;i<4;i++)p.tissue[i]=clamp(p.tissue[i]+(t[i]-p.tissue[i])*k,0,1);const role=p.tissue.indexOf(Math.max(...p.tissue));if(p.tissue[role]>p.tissue[p.role]+.055)p.role=role}
 function step(dt){
  if(owner.length!==patches.length){rebuild()}
  const kStep=1-Math.exp(-dt/12);
  if(!groups.length){
   degree.fill(0);flow.fill(0);
   for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0)continue;degree[e.a]++;degree[e.b]++;flow[e.a]+=Math.abs(e.flow);flow[e.b]+=Math.abs(e.flow)}
   for(const p of patches){if(p.mass<=0){pending[p.id]=0;continue}pending[p.id]=(pending[p.id]||0)+dt;apply(p,targets(p),dt,kStep);stats.localUpdates++}
   return;
  }
  due.fill(0);degree.fill(0);flow.fill(0);let any=false;
  for(const group of groups){group.clock+=dt;group.urgent=group.ids.some(id=>urgent(patches[id])||patches[id].role!==group.role);if(group.urgent){stats.fallbacks++;group.clock=0}else if(group.clock>=.1-1e-9)group.clock=0;else continue;
   for(const id of group.ids){due[id]=1;any=true}
  }
  for(const p of patches){if(p.mass<=0){pending[p.id]=0;continue}pending[p.id]=(pending[p.id]||0)+dt;if(owner[p.id]<0||pending[p.id]>=.1-1e-9){due[p.id]=1;any=true}}
  if(!any)return;
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0)continue;if(due[e.a]){degree[e.a]++;flow[e.a]+=Math.abs(e.flow)}if(due[e.b]){degree[e.b]++;flow[e.b]+=Math.abs(e.flow)}}
  for(const group of groups){if(group.clock!==0||group.urgent)continue;const parts=group.ids.filter(id=>due[id]&&patches[id].mass>0);if(parts.length<6)continue;
   const values=parts.map(id=>targets(patches[id])),mean=[0,0,0,0],low=[1,1,1,1],high=[0,0,0,0];let mass=0;
   for(let j=0;j<parts.length;j++){const m=patches[parts[j]].mass;mass+=m;for(let i=0;i<4;i++){const v=values[j][i];mean[i]+=m*v;low[i]=Math.min(low[i],v);high[i]=Math.max(high[i],v)}}
   const share=high.map((v,i)=>v-low[i]<=.035);for(let i=0;i<4;i++)if(share[i]){mean[i]/=mass;stats.sharedTargets++}
   for(let j=0;j<parts.length;j++){const id=parts[j];for(let i=0;i<4;i++)if(share[i])values[j][i]=mean[i];apply(patches[id],values[j],dt,kStep);due[id]=0;stats.regionalUpdates++}
  }
  for(const p of patches)if(p.mass>0&&due[p.id]){apply(p,targets(p),dt,kStep);stats.localUpdates++}
 }
 return {rebuild,step,stats,resetSlot(id){pending[id]=0}};
}
// A mechanical region shares its internal constraint cadence. External contacts
// and all edges that join different regions remain at the normal physics rate.
function createOrganMechanics(patches,edges,organs,enabled=true){
 const stats={groups:0,covered:0,internalLinks:0,fineSolves:0,regionalSolves:0,skippedSolves:0,fallbacks:0};
 let groups=[],fine=[],edgeCount=-1,patchCount=-1,scales=[],edgeRefs=[];
 const scale=p=>Math.max(.001,Math.sqrt(Math.max(0,p.mass)/p.initialMass));
 function solve(e,dt,regional=false){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0)return;const dx=b.x-a.x,dy=b.y-a.y,d=Math.sqrt(dx*dx+dy*dy);if(d<.001)return;
  const rest=e.rest*(scales[e.a]+scales[e.b])*.5,correction=clamp((d-rest)*dt*3,-rest*.05,rest*.05),total=a.mass+b.mass;
  a.x+=dx/d*correction*b.mass/total;a.y+=dy/d*correction*b.mass/total;b.x-=dx/d*correction*a.mass/total;b.y-=dy/d*correction*a.mass/total;
  if(regional)stats.regionalSolves++;else stats.fineSolves++;
 }
 function snapshot(g){const root=patches[g.ids[0]];for(let i=0;i<g.ids.length;i++){const p=patches[g.ids[i]],v=g.pose[i];v.x=p.x-root.x;v.y=p.y-root.y;v.m=p.mass;} }
 function safe(g){const root=patches[g.ids[0]];if(root.mass<=0)return false;
  for(let i=0;i<g.ids.length;i++){const p=patches[g.ids[i]],v=g.pose[i];if(p.mass<=0||p.role!==g.role||p.damage>.08||p.threat>.08||p.chemical[0]>.05||p.chemical[1]>.05||p.chemical[2]>.05||Math.abs(p.vx-root.vx)>4||Math.abs(p.vy-root.vy)>4||Math.abs(p.x-root.x-v.x)>1.2||Math.abs(p.y-root.y-v.y)>1.2||Math.abs(p.mass-v.m)>v.m*.035)return false;}
  return true;
 }
 function relaxed(g){for(const e of g.links){const a=patches[e.a],b=patches[e.b],rest=e.rest*(scale(a)+scale(b))*.5;if(Math.abs(distance(a,b)-rest)>Math.max(.8,rest*.045))return false}return true}
 function flush(g){if(g.clock>0){for(const e of g.links)solve(e,g.clock,true);g.clock=0;snapshot(g)}}
 function rebuild(){
  for(const p of patches)scales[p.id]=scale(p);
  // Rebuild only from the current topology; no delayed action on removed bonds.
  const live=new Set(edges);for(const g of groups){g.links=g.links.filter(e=>live.has(e));flush(g)}
  groups=[];fine=[];edgeCount=edges.length;patchCount=patches.length;edgeRefs=edges.slice();stats.groups=stats.covered=stats.internalLinks=0;
  if(!enabled||patches.length<24){fine=edges.slice();return}
  const owners=new Int32Array(patches.length).fill(-1);
  for(const organ of organs){if(organ.members.length<6)continue;const tiles=new Map();for(const id of organ.members){const p=patches[id];if(p.mass<=0)continue;const key=Math.floor(p.x/170)+':'+Math.floor(p.y/170);let q=tiles.get(key);if(!q){q=[];tiles.set(key,q)}q.push(id)}
   for(const ids of tiles.values()){if(ids.length<6)continue;const g={ids,role:organ.role,links:[],pose:ids.map(()=>({x:0,y:0,m:0})),clock:0,active:false};const n=groups.length;groups.push(g);for(const id of ids)owners[id]=n;snapshot(g)}
  }
  for(const e of edges){const n=owners[e.a];if(n>=0&&n===owners[e.b])groups[n].links.push(e);else fine.push(e)}
  groups=groups.filter(g=>{g.active=g.links.length>=5&&safe(g)&&relaxed(g);if(!g.active)fine.push(...g.links);return g.active});
  stats.groups=groups.length;stats.covered=groups.reduce((s,g)=>s+g.ids.length,0);stats.internalLinks=groups.reduce((s,g)=>s+g.links.length,0);
 }
 function step(dt){
  for(const p of patches)scales[p.id]=scale(p);
  if(!enabled||patches.length<24){for(const e of edges)solve(e,dt);return}
  if(edges.length!==edgeCount||patches.length!==patchCount||edges.some((e,i)=>e!==edgeRefs[i]))rebuild();
  if(!groups.length){for(const e of edges)solve(e,dt);return}
  for(const e of fine)solve(e,dt);
  for(const g of groups){g.clock+=dt;if(!g.active||!safe(g)){if(g.active)stats.fallbacks++;g.active=false;flush(g);continue}
   if(g.clock>=.066666666-1e-9){flush(g);if(!relaxed(g)){g.active=false;stats.fallbacks++}}
   else stats.skippedSolves+=g.links.length;
  }
 }
 return {rebuild,step,stats};
}
function createTissueWorld(model,environment={}){
 const W=environment.W||2600,H=environment.H||1800;
 const patches=model.patches.map(p=>({...p,members:p.members.slice(),traits:p.traits.slice(),tissue:p.tissue.slice(),initialMass:p.mass,initialRx:p.rx,initialRy:p.ry,vx:0,vy:0,chemical:[0,0,0],relay:[0,0],light:0,damage:0,niche:(p.niche||[0,0,0,0]).slice(),experience:(p.experience||[0,0,0,0]).slice(),genome:(p.genome||[...p.traits,0,0,0,0]).slice(),intake:(p.intake||[0,0,0]).slice(),adapt:(p.adapt||[0,0,0,0]).slice(),roles:(p.roles||[0,0,0]).slice(),resting:0,host:null,partner:null,partnerFlow:0,filterClock:0,filterPulse:0}));
 // Slot IDs index physics arrays; lineage IDs never recycle.
 for(const p of patches){p.lineageId=p.lineageId??p.id;p.founders=(p.founders||[p.lineageId]).slice();p.generation=p.generation||0}
 let nextLineageId=patches.reduce((n,p)=>Math.max(n,p.lineageId+1),0),slotRevision=0;
 const edges=model.edges.map(e=>({...e,rest:Math.max(1,distance(patches[e.a],patches[e.b])),flow:0}));
 const lights=(environment.lights||[]).map(l=>({...l}));
 const food=(environment.food||[]).map(p=>({...p}));
 // Living imports retain the cellular environment's renewal policy and RNG
 // checkpoint. Closed test worlds remain closed unless explicitly enabled.
 const nutrientRenewal=environment.nutrientRenewal===true;
 const autonomousForaging=environment.autonomousForaging??nutrientRenewal;
 const linkRupture=environment.linkRupture??nutrientRenewal;
 const minimumViableMass=environment.minimumViableMass??(nutrientRenewal?4:0);
 const extinctionStats={nonviable:0,ownNonviable:0,returnedMass:0};
 const strainStats={ruptures:0,ownRuptures:0};
 const forageTargets=[],forageNext=[],directSignals=[];
 const forageStats={searches:0,foodSteering:0,lightSteering:0};
 let nutrientRandomState=Number.isInteger(environment.nutrientRandomState)?environment.nutrientRandomState>>>0:42;
 const nutrientRand=()=>((nutrientRandomState=(Math.imul(nutrientRandomState,1664525)+1013904223)>>>0)/4294967296);
 const nutrientStats={spawned:0,spawnedMass:0,consumedMass:0,overflowMass:0,byType:[0,0,0]};
 function pellet(x,y,type){
  const mass=1.5+nutrientRand()*2,phase=nutrientRand()*6.28;
  food.push({x,y,type,mass,phase});nutrientStats.spawned++;nutrientStats.spawnedMass+=mass;nutrientStats.byType[type]++;
 }
 function renew(){
  const type=Math.floor(nutrientRand()*3);
  if(type===0&&nutrientRand()<.72&&lights.length){
   const l=lights[Math.floor(nutrientRand()*lights.length)],a=nutrientRand()*Math.PI*2,d=Math.sqrt(nutrientRand())*l.r;
   pellet(clamp(l.x+Math.cos(a)*d,0,W),clamp(l.y+Math.sin(a)*d,0,H),0);
  }else if(type===2&&nutrientRand()<.65){
   const x=nutrientRand()<.5?W*.18:W*.83;
   pellet(clamp(x+(nutrientRand()-.5)*W*.25,0,W),nutrientRand()*H,2);
  }else pellet(nutrientRand()*W,nutrientRand()*H,type);
 }
 function replenishFood(dt){
  if(!nutrientRenewal)return;
  // The target follows represented cells rather than the number of patches.
  const equivalent=patches.reduce((sum,p)=>sum+(p.mass>0?p.count:0),0);
  const rate=Math.min(55,Math.max(0,(Math.min(850,560+equivalent*.65)-food.length)*.13));
  for(let n=rate*dt;n>0;n--)if(nutrientRand()<Math.min(1,n))renew();
 }
 const signals=(environment.signals||[]).map(s=>({...s})),ledger={foodMass:0,foodEnergy:0,solar:0,metabolism:0,growthEnergy:0,solarMass:0,starvation:0,overflow:0,predationWaste:0,predationEnergy:0};
 let time=Number.isFinite(environment.time)?environment.time:0, nextGrowth=time+.5;
 // Keep the cellular census in the same time series; represented cell count
 // and tissue slots are different quantities, and must not be conflated.
 const history=(environment.history||[]).slice(-300).map(q=>({time:q.time,stage:q.stage||'cell',populations:q.populations.map(p=>({...p,mean:p.mean.slice()}))}));
 let nextCensus=Math.max(time,history.length?history[history.length-1].time+5:time);
 function census(){
  const populations=new Map();
  for(const p of patches){if(p.mass<=0)continue;let q=populations.get(p.team);
   if(!q){q={team:p.team,count:0,patchCount:0,mass:0,mean:Array(7).fill(0),generation:0,founders:new Set()};populations.set(p.team,q)}
   q.count+=p.count;q.patchCount++;q.mass+=p.mass;q.generation=Math.max(q.generation,p.generation);
   for(const founder of p.founders)q.founders.add(founder);
   for(let i=0;i<7;i++)q.mean[i]+=(i<3?p.traits[i]:p.niche[i-3])*p.mass;
  }
  return [...populations.values()].map(q=>({...q,mean:q.mean.map(v=>v/q.mass),founders:q.founders.size})).sort((a,b)=>a.team-b.team);
 }
 const fusionStats={fusions:0,ownFusions:0};
 const growthStats={births:0,ownBirths:0,blocked:0,recycled:0},combatStats={bites:0,consumed:0,ownConsumed:0,ownLost:0,kills:0};
 const ecologyStats={filtered:0,stolen:0,exchanged:0,ownFiltered:0,ownStolen:0,ownExchanged:0,resting:0,ownResting:0};
 const physicsStats={uniformSkips:0,regionQueries:0,candidates:0,localCandidates:0,contactRebuilds:0,contactReuse:0,contactCandidates:0};
 let contactCache=null;const contactShapes=[];
 const MAX_PATCHES=600;
 const organs=[];let nextOrgans=time+.5;
 const organTransport=createOrganTransport(patches,edges,organs,environment.organTransport!==false);
 const organMechanics=environment.organMechanics===true?createOrganMechanics(patches,edges,organs):null;
 const organMetabolism=createOrganMetabolism(patches,organs,lights,environment.organMetabolism!==false);
 const organPhysiology=createOrganPhysiology(patches,edges,organs,environment.organPhysiology!==false);
 const radius=p=>Math.max(.001,Math.sqrt(Math.max(0,p.mass)/p.initialMass));
 function illumination(p){let best=0;for(const l of lights)best=Math.max(best,1-distance(p,l)/l.r);return best}
 function mark(x,y,type=0){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isInteger(type)||type<0||type>4)return false;
  if(signals.length===8)signals.shift();signals.push({x:clamp(x,0,W),y:clamp(y,0,H),type,life:18,radius:type<2?650:260});return true;
 }
 function fields(dt){
  const next=patches.map(p=>{
   let x=0,y=0,sx=0,sy=0;const chemical=[0,0,0];
   if(p.team===1&&p.mass>0)for(const s of signals){const d=distance(p,s),f=s.life/18*Math.max(0,1-d/s.radius);if(s.type<2){if(d>1){const sign=s.type===0?1:-1,dx=(s.x-p.x)/d,dy=(s.y-p.y)/d;x+=dx*f*sign;y+=dy*f*sign;
    // The cellular stage combines direct signal perception with the
    // relayed chemical field. Retain the same finite-range stimulus.
    if(autonomousForaging&&d<s.radius){const strength=(s.type===0?2.3:-2.7)*s.life/18*(1-d/(s.radius+100));sx+=dx*strength;sy+=dy*strength}
   }}else chemical[s.type-2]+=f}
   const direct=directSignals[p.id]||(directSignals[p.id]=[0,0]);direct[0]=sx;direct[1]=sy;
   return {x,y,chemical:chemical.map(v=>clamp(v,0,1)),weight:1,cw:1};
  });
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0)continue;const A=next[e.a],B=next[e.b],k=.68*Math.min(1,e.conductance/Math.sqrt(a.count*b.count));
   A.x+=b.relay[0]*k;A.y+=b.relay[1]*k;A.weight+=k;B.x+=a.relay[0]*k;B.y+=a.relay[1]*k;B.weight+=k;
   for(let j=0;j<3;j++){A.chemical[j]+=b.chemical[j]*k;B.chemical[j]+=a.chemical[j]*k}A.cw+=k;B.cw+=k;
  }
  const k=1-Math.exp(-dt*5);
  for(let i=0;i<patches.length;i++){const p=patches[i],n=next[i];p.relay[0]+=(n.x/n.weight-p.relay[0])*k;p.relay[1]+=(n.y/n.weight-p.relay[1])*k;for(let j=0;j<3;j++)p.chemical[j]+=(n.chemical[j]/n.cw-p.chemical[j])*k}
 }
 function updateOrgans(){
  const adj=Array.from({length:patches.length},()=>[]);
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass>0&&b.mass>0&&a.team===b.team){adj[e.a].push(e.b);adj[e.b].push(e.a)}}
  const seen=new Set();organs.length=0;
  for(const p of patches)p.organ=null;
  for(const p of patches){if(p.mass<=0||seen.has(p.id))continue;
   const q=[p.id];seen.add(p.id);let mass=0,energy=0,x=0,y=0;
   for(let i=0;i<q.length;i++){const c=patches[q[i]];mass+=c.mass;energy+=c.energy;x+=c.x*c.mass;y+=c.y*c.mass;for(const id of adj[c.id]){if(!seen.has(id)&&patches[id].role===p.role){seen.add(id);q.push(id)}}}
   const id=Math.min(...q);for(const n of q)patches[n].organ=id;
   organs.push({id,team:p.team,role:p.role,members:q,mass,energy,x:x/mass,y:y/mass});
  }
  organTransport.rebuild();organMetabolism.rebuild();organPhysiology.rebuild();if(organMechanics)organMechanics.rebuild();
 }
 function differentiate(dt){organPhysiology.step(dt)}
 function transport(dt){organTransport.step(dt)}
 // Budding is paid entirely by existing mass and energy. Members are historical provenance.
 function bud(p,slot=patches.length){
  const fraction=.36,childMass=p.mass*fraction,parentMass=p.mass-childMass;
  const degree=edges.reduce((n,e)=>n+((e.a===p.id&&patches[e.b].mass>0)||(e.b===p.id&&patches[e.a].mass>0)?1:0),0);
  if(degree>=3)return false;
  const rp=4.1*Math.sqrt(parentMass),rc=4.1*Math.sqrt(childMass),length=(rp+rc)*.88;
  let best=null,score=-Infinity;
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8,dx=Math.cos(a),dy=Math.sin(a),x=p.x+dx*length,y=p.y+dy*length;
   if(x<rc||x>W-rc||y<rc||y>H-rc)continue;
   let clear=2.2*rc;
   for(const q of patches){if(q===p||q.mass<=0)continue;clear=Math.min(clear,Math.hypot(x-q.x,y-q.y)-4.1*Math.sqrt(q.mass)*.72)}
   if(clear<rc*.72)continue;
   let target=illumination({x,y})*(.4+p.traits[0]);
   if(p.team===1)for(const m of signals){const d=Math.hypot(x-m.x,y-m.y),f=m.life/18*Math.max(0,1-d/m.radius);if(m.type===4)target+=f*1.5;else if(m.type===0)target+=f*.4;else if(m.type===1)target-=f*.5}
   const value=clear/Math.max(1,rc)+target+.13*(dx*p.relay[0]+dy*p.relay[1]);
   if(value>score){score=value;best={x,y,a}}
  }
  if(!best)return false;
  const energy=p.energy*fraction,count=p.count*fraction,ratio=clamp(p.rx/Math.max(1,p.ry),1,4.2);
  const child={...p,id:slot,lineageId:nextLineageId++,parent:p.id,parentLineage:p.lineageId,members:[],mass:childMass,energy,count,x:best.x,y:best.y,angle:best.a,initialMass:childMass,initialRx:rc*Math.sqrt(Math.min(1.8,ratio)),initialRy:rc/Math.sqrt(Math.min(1.8,ratio)),generation:(p.generation||0)+1,growth:0,born:time,fuseAfter:time+8,host:null,partner:null,partnerFlow:0,filterClock:0,filterPulse:0,resting:0};
  for(const key of ['traits','tissue','chemical','relay','genome','niche','experience','adapt','roles','founders'])if(Array.isArray(p[key]))child[key]=p[key].slice();
  // Preserve the cellular inheritance rule at tissue births. Mutation is
  // reproducible for a lineage and does not depend on rendering or frame rate.
  const expressed=[...p.traits,...p.niche];
  child.genome=p.genome.map((v,i)=>{
   let h=Math.imul(child.lineageId+1,0x9e3779b1)^Math.imul(child.generation+1,0x85ebca6b)^Math.imul(i+1,0xc2b2ae35);
   h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);h=(h^(h>>>16))>>>0;
   return clamp(v*.6+expressed[i]*.4+(h/4294967296-.5)*.045,0,1);
  });
  child.traits=p.traits.map((v,i)=>v*.8+child.genome[i]*.2);
  child.niche=p.niche.map((v,i)=>v*.8+child.genome[i+3]*.2);
  child.experience=p.experience.map(v=>v*.8);
  child.adapt=p.adapt.map(v=>v*.65);
  if(p.intake){child.intake=p.intake.map(v=>v*fraction);p.intake=p.intake.map(v=>v*(1-fraction))}
  p.mass=parentMass;p.energy-=energy;p.count-=count;p.initialMass=parentMass;p.initialRx=rp*Math.sqrt(ratio);p.initialRy=rp/Math.sqrt(ratio);p.rx=p.initialRx;p.ry=p.initialRy;p.growth=0;p.fuseAfter=time+8;
  child.rx=child.initialRx;child.ry=child.initialRy;
  if(slot===patches.length)patches.push(child);
  else{
   // Flush live transport before changing the meaning of an index.
   // Edges belonging to the former occupant cannot be inherited.
   for(let i=edges.length-1;i>=0;i--)if(edges[i].a===slot||edges[i].b===slot)edges.splice(i,1);
   organTransport.rebuild();
   patches[slot]=child;forageTargets[slot]=null;forageNext[slot]=0;directSignals[slot]=[0,0];
   contactShapes[slot]=null;contactCache=null;organPhysiology.resetSlot(slot);
   slotRevision++;growthStats.recycled++;
  }
  for(const e of edges)if(e.a===p.id||e.b===p.id){const a=patches[e.a],b=patches[e.b];e.rest=Math.max(1,distance(a,b)/(radius(a)+radius(b))*2)}
  edges.push({a:p.id,b:child.id,rest:length,flow:0,count:1,conductance:1+3*p.tissue[1]});growthStats.births++;if(p.team===1)growthStats.ownBirths++;return true;
 }
 // Retain the cellular fusion action after the one-way scale transition.
 // Both endpoints must be viable, nearby, compatible and have room in the
 // resulting local network. No growth or energy is granted by fusion.
 function fusionNeighbors(a,b){
  const neighbors=new Set();
  for(const e of edges){
   if(e.a===a.id||e.a===b.id){if(e.b!==a.id&&e.b!==b.id&&patches[e.b].mass>0)neighbors.add(e.b)}
   if(e.b===a.id||e.b===b.id){if(e.a!==a.id&&e.a!==b.id&&patches[e.a].mass>0)neighbors.add(e.a)}
  }
  return neighbors;
 }
 function canFuse(a,b){
  return !!a&&!!b&&a!==b&&patches[a.id]===a&&patches[b.id]===b&&a.team===b.team&&a.mass>=4&&b.mass>=4&&
   (a.fuseAfter||0)<=time&&(b.fuseAfter||0)<=time&&a.mass+b.mass<=180&&
   distance(a,b)<=4.1*(Math.sqrt(a.mass)+Math.sqrt(b.mass))+7&&fusionNeighbors(a,b).size<=3;
 }
 function fuse(a,b){
  if(!canFuse(a,b))return false;
  // Finish pending conservative transport before changing endpoint identity.
  organTransport.rebuild();if(organMechanics)organMechanics.rebuild();
  const am=a.mass,bm=b.mass,m=am+bm,wa=am/m,wb=bm/m;
  const ratio=clamp(wa*a.rx/Math.max(1,a.ry)+wb*b.rx/Math.max(1,b.ry),1,4.2),r=4.1*Math.sqrt(m);
  const ax=wa*Math.cos(2*(a.angle||0))+wb*Math.cos(2*(b.angle||0)),ay=wa*Math.sin(2*(a.angle||0))+wb*Math.sin(2*(b.angle||0));
  for(const key of ['x','y','vx','vy'])a[key]=a[key]*wa+b[key]*wb;
  for(const key of ['traits','tissue','chemical','relay','genome','niche','experience','adapt','roles'])a[key]=a[key].map((v,i)=>v*wa+b[key][i]*wb);
  a.intake=a.intake.map((v,i)=>v+b.intake[i]);a.members=[...new Set([...a.members,...b.members])];a.founders=[...new Set([...a.founders,...b.founders])];
  a.generation=Math.max(a.generation,b.generation);a.damage=Math.max(a.damage,b.damage);
  a.mass=m;a.energy+=b.energy;a.count+=b.count;a.initialMass=m;a.initialRx=a.rx=r*Math.sqrt(ratio);a.initialRy=a.ry=r/Math.sqrt(ratio);
  a.angle=ratio<=1+1e-12||Math.hypot(ax,ay)<1e-12?0:.5*Math.atan2(ay,ax);
  a.role=a.tissue.indexOf(Math.max(...a.tissue));a.growth=0;a.fuseAfter=time+5;a.filterClock=0;a.filterPulse=0;
  a.resting=0;confine(contactGeometry(a));a.light=illumination(a);
  // Preserve all external contacts, merging parallel bonds once. Never leave
  // a self-link or a reference to the retired slot in the transport graph.
  const incident=new Map(),keep=[];
  for(const e of edges){
   if(e.a!==a.id&&e.b!==a.id&&e.a!==b.id&&e.b!==b.id){keep.push(e);continue}
   const id=e.a===a.id||e.a===b.id?e.b:e.a;
   if(id===a.id||id===b.id||patches[id].mass<=0)continue;
   const q=incident.get(id);
   if(q){q.count+=e.count;q.conductance+=e.conductance}
   else incident.set(id,{a:a.id,b:id,count:e.count,conductance:e.conductance,flow:0,stress:0,strain:0});
  }
  for(const [id,e] of incident){e.rest=Math.max(1,distance(a,patches[id])*2/(radius(a)+radius(patches[id])));keep.push(e)}
  edges.splice(0,edges.length,...keep);
  b.mass=b.energy=b.count=0;
  for(const p of patches){
   if(p===a||p===b||p.host===a.id||p.host===b.id)p.host=null;
   if(p===a||p===b||p.partner===a.id||p.partner===b.id){p.partner=null;p.partnerFlow=0}
  }
  for(const id of [a.id,b.id]){forageTargets[id]=null;forageNext[id]=0;directSignals[id]=[0,0];contactShapes[id]=null;organPhysiology.resetSlot(id)}
  contactCache=null;slotRevision++;updateOrgans();fusionStats.fusions++;if(a.team===1)fusionStats.ownFusions++;
  return true;
 }
 function growNetwork(){
  const original=patches.slice(),free=[];
  for(const p of original)if(p.mass<=0&&p.energy===0&&p.count===0)free.push(p.id);
  if(patches.length>=MAX_PATCHES&&!free.length)return;
  const revision=slotRevision;
  for(const p of original){
   if(p.mass<=0||patches[p.id]!==p)continue;
   if(patches.length>=MAX_PATCHES&&!free.length)break;
   if(p.mass<Math.max(78,p.initialMass*1.28)||p.energy<p.mass*1.60){p.growth=0;continue}
   p.growth=(p.growth||0)+.5*(1+.9*p.chemical[2]+.35*p.tissue[3]);
   if(p.growth>=3){
    const reuse=patches.length>=MAX_PATCHES,slot=reuse?free[free.length-1]:patches.length;
    if(bud(p,slot)){if(reuse)free.pop()}else{growthStats.blocked++;p.growth=0}
   }
  }
  if(slotRevision!==revision)updateOrgans();
 }
 // Approximate convex membrane contact using five separating axes. Linked lobes
 // may overlap to form a continuous tissue; unrelated organisms resist overlap.
 function contactGeometry(p){
  const r=4.1*Math.sqrt(p.mass),ratio=clamp(p.rx/Math.max(1,p.ry),1,4.2),rx=r*Math.sqrt(ratio),ry=r/Math.sqrt(ratio),co=Math.cos(p.angle||0),si=Math.sin(p.angle||0);
  const g=contactShapes[p.id]||(contactShapes[p.id]={});g.p=p;g.rx=rx;g.ry=ry;g.co=co;g.si=si;g.hx=Math.hypot(rx*co,ry*si)*1.04;g.hy=Math.hypot(rx*si,ry*co)*1.04;return g;
 }
 function support(g,x,y){return Math.hypot(g.rx*(g.co*x+g.si*y),g.ry*(g.co*y-g.si*x))}
 function confine(g){const p=g.p,hx=Math.min(W/2,g.hx),hy=Math.min(H/2,g.hy);p.x=clamp(p.x,hx,W-hx);p.y=clamp(p.y,hy,H-hy)}
 function canHunt(a,b){return a.team!==b.team&&a.mass>b.mass*1.6&&a.traits[1]>.55&&a.energy<a.mass*1.15&&b.mass>0}
 function parasiteCandidate(a,b){return a.team!==b.team&&b.mass>a.mass*1.45&&a.traits[1]>.22&&a.energy<a.mass*2.35&&b.energy>0}
 function ecologicalContact(a,b,dt){
  if(a.team===b.team||a.mass<=0||b.mass<=0)return;
  const small=a.mass<b.mass?a:b,big=small===a?b:a;
  if(parasiteCandidate(small,big)){
   small.experience[1]=clamp(small.experience[1]+dt*.14,0,1);
   if(small.niche[1]>.14&&small.host===null){
    const amount=Math.min(big.energy,Math.max(0,small.mass*2.7-small.energy),dt*(.45+small.niche[1]*3)*Math.sqrt(Math.max(1,small.count))*(1-big.traits[2]*.65)*(1-big.chemical[1]*.45));
    if(amount>0){big.energy-=amount;small.energy+=amount;small.host=big.id;ecologyStats.stolen+=amount;if(small.team===1)ecologyStats.ownStolen+=amount}
   }
  }else if(a.traits[1]<.35&&b.traits[1]<.35&&Math.abs(a.traits[0]-b.traits[0])+Math.abs(a.traits[2]-b.traits[2])>.25){
   for(const p of [a,b])p.experience[2]=clamp(p.experience[2]+dt*.11,0,1);
   if(a.niche[2]+b.niche[2]>.18&&a.partner===null&&b.partner===null){
    const donor=a.energy/a.mass>b.energy/b.mass?a:b,receiver=donor===a?b:a,difference=donor.energy/donor.mass-receiver.energy/receiver.mass;
    const amount=Math.min(Math.max(0,donor.energy-donor.mass*1.65),Math.max(0,receiver.mass*2.7-receiver.energy),difference/(1/donor.mass+1/receiver.mass),Math.max(0,difference)*dt*1.6*Math.sqrt(Math.max(1,Math.min(a.count,b.count))));
    if(amount>0){donor.energy-=amount;receiver.energy+=amount;a.partner=b.id;b.partner=a.id;donor.partnerFlow=-amount;receiver.partnerFlow=amount;ecologyStats.exchanged+=amount;if(a.team===1||b.team===1)ecologyStats.ownExchanged+=amount}
   }
  }
 }
 function adaptEcology(p,dt){
  const slow=1-clamp(Math.hypot(p.vx,p.vy)/55,0,1),hungry=1-clamp(p.energy/(p.mass*1.6),0,1),organic=p.traits[0]+p.traits[1],k=1-Math.exp(-dt/18);
  for(let i=0;i<4;i++)p.niche[i]=clamp(p.niche[i]+(clamp(p.experience[i]*.88+p.genome[i+3]*.12,0,1)-p.niche[i])*k,0,1);
  // In the live ecosystem, continue the per-cell learning rule after handoff.
  // The legacy closed-world fixtures retain their original controlled cadence.
  const filtrationLearning=nutrientRenewal?slow*.075*(.45+organic*.35)-.009:slow*.018*(.45+organic*.35)-.006;
  p.experience[0]=clamp(p.experience[0]+dt*filtrationLearning,0,1);
  p.experience[1]=clamp(p.experience[1]-dt*.008,0,1);p.experience[2]=clamp(p.experience[2]-dt*.012,0,1);
  p.experience[3]=clamp(p.experience[3]+dt*(slow*hungry*.11-.008),0,1);
  if(p.light>.4&&p.traits[0]>.24)p.traits[0]=clamp(p.traits[0]+dt*.006*p.light*(1-p.traits[0]),0,1);
 }
 function pursuitFieldsFine(){
  const size=220,cols=Math.ceil(W/size)+1,rows=Math.ceil(H/size)+1,grid=new Array(cols*rows),out=new Map();
  for(const p of patches){if(p.mass<=0)continue;const k=Math.floor(clamp(p.x,0,W)/size)+Math.floor(clamp(p.y,0,H)/size)*cols;(grid[k]||(grid[k]=[])).push(p)}
  for(const p of patches){if(p.mass<=0)continue;let x=0,y=0;p.threat=0;const cx=Math.floor(clamp(p.x,0,W)/size),cy=Math.floor(clamp(p.y,0,H)/size);
   for(let j=Math.max(0,cy-1);j<=Math.min(rows-1,cy+1);j++)for(let i=Math.max(0,cx-1);i<=Math.min(cols-1,cx+1);i++)for(const q of grid[i+j*cols]||[]){
    if(p===q||p.team===q.team)continue;const dx=q.x-p.x,dy=q.y-p.y,d2=dx*dx+dy*dy;if(d2<1||d2>size*size)continue;
    const d=Math.sqrt(d2),f=1-d/size;let k=0;
    if(canHunt(q,p)){p.threat=Math.max(p.threat,f);k=-f*(1.5+.85*q.traits[1])*(1-.35*p.chemical[1])*(p.team===1?.26:1);}
    else if(canHunt(p,q)&&p.energy<p.mass*.95)k=f*.85*p.traits[1]*(1-p.energy/(p.mass*2.7));
    x+=dx/d*k;y+=dy/d*k;
   }out.set(p.id,[x,y]);
  }return out;
 }
 // Shared spatial perception: each compact team-local region enumerates foreign
 // candidates once. Distances, hunger, size ratios and avoidance remain per tissue.
 function pursuitFields(){
  if(environment.organPhysics===false||patches.length<24)return pursuitFieldsFine();
  const size=220,cols=Math.ceil(W/size)+1,rows=Math.ceil(H/size)+1,grid=new Array(cols*rows),hunters=new Array(cols*rows),out=new Map(),teams=new Set(),active=[];
  for(const p of patches){if(p.mass<=0)continue;p.threat=0;active.push(p);teams.add(p.team);const k=Math.floor(clamp(p.x,0,W)/size)+Math.floor(clamp(p.y,0,H)/size)*cols;(grid[k]||(grid[k]=[])).push(p);if(p.traits[1]>.55&&p.energy<p.mass*1.15)(hunters[k]||(hunters[k]=[])).push(p)}
  if(teams.size<2||!hunters.some(Boolean)){physicsStats.uniformSkips+=active.length;return out}
  const regions=new Array(cols*rows);
  for(const p of active){const cx=Math.floor(clamp(p.x,0,W)/size),cy=Math.floor(clamp(p.y,0,H)/size),key=cx+cy*cols;let region=regions[key];if(!region){region=new Map();regions[key]=region}const hunting=p.traits[1]>.55&&p.energy<p.mass*.95,source=hunting?grid:hunters,regionKey=p.team*2+Number(hunting);let candidates=region.get(regionKey);
   if(!candidates){candidates=[];for(let j=Math.max(0,cy-1);j<=Math.min(rows-1,cy+1);j++)for(let i=Math.max(0,cx-1);i<=Math.min(cols-1,cx+1);i++)for(const q of source[i+j*cols]||[])if(q.team!==p.team)candidates.push(q);region.set(regionKey,candidates);physicsStats.regionQueries++;physicsStats.candidates+=candidates.length}
   let x=0,y=0;for(const q of candidates){const dx=q.x-p.x,dy=q.y-p.y,d2=dx*dx+dy*dy;if(d2<1||d2>size*size)continue;
    const d=Math.sqrt(d2),f=1-d/size;let k=0;
    if(canHunt(q,p)){p.threat=Math.max(p.threat,f);k=-f*(1.5+.85*q.traits[1])*(1-.35*p.chemical[1])*(p.team===1?.26:1);}
    else if(canHunt(p,q)&&p.energy<p.mass*.95)k=f*.85*p.traits[1]*(1-p.energy/(p.mass*2.7));
    x+=dx/d*k;y+=dy/d*k;
   }physicsStats.localCandidates+=candidates.length;if(x||y)out.set(p.id,[x,y]);
  }return out;
 }
 function bite(a,b,dt){
  if(!canHunt(a,b))return;
  const capacity=Math.max(180,a.initialMass*1.65),defense=clamp(b.traits[2]*.42+b.tissue[2]*.22+b.chemical[1]*.45,0,.85);
  const hunger=clamp(1-a.energy/(a.mass*1.25),0,1),amount=Math.min(b.mass,dt*(.35+1.2*a.traits[1])*Math.sqrt(Math.max(1,a.count))*(1-defense)*hunger);
  if(amount<=1e-8)return;
  const oldA=a.mass,oldB=b.mass,stored=amount===oldB?b.energy:Math.min(b.energy,b.energy*amount/oldB),gain=Math.min(amount*.65,Math.max(0,capacity-oldA)),converted=amount*2.1;
  b.mass-=amount;b.energy-=stored;b.count*=b.mass/oldB;b.damage=1;
  a.mass+=gain;a.count*=a.mass/oldA;a.energy+=stored+converted;a.traits[1]=clamp(a.traits[1]+amount*.009/Math.max(1,a.count),0,1);
  if(a.intake)a.intake[1]+=amount;if(a.experience)a.experience[1]=clamp(a.experience[1]+amount*.008/Math.max(1,a.count),0,1);
  ledger.predationWaste+=amount-gain;ledger.predationEnergy+=converted;
  const excess=Math.max(0,a.energy-a.mass*2.7);a.energy-=excess;ledger.overflow+=excess;
  for(const p of [a,b]){const scale=radius(p);p.rx=p.initialRx*scale;p.ry=p.initialRy*scale}
  combatStats.bites++;combatStats.consumed+=amount;if(a.team===1)combatStats.ownConsumed+=amount;if(b.team===1)combatStats.ownLost+=amount;if(b.mass<=0)combatStats.kills++;
 }
 // Conservative contact envelopes are shared across physics passes. Reuse the
 // candidate graph only while every active tissue is inside its old envelope.
 function contactPairs(list,cellSize,cols,rows){
  const pad=8;let valid=contactCache&&contactCache.count===list.length;
  for(const g of list){const p=g.p;if(valid){const old=contactCache.bounds[p.id];if(!old||p.x-g.hx*1.10<old.x0||p.x+g.hx*1.10>old.x1||p.y-g.hy*1.10<old.y0||p.y+g.hy*1.10>old.y1)valid=false}}
  if(valid){physicsStats.contactReuse++;physicsStats.contactCandidates+=contactCache.pairs.length;return contactCache.pairs}
  const grid=new Array(cols*rows),bounds=[],pairs=[];
  for(const g of list){const p=g.p,b={x0:p.x-g.hx*1.10-pad,x1:p.x+g.hx*1.10+pad,y0:p.y-g.hy*1.10-pad,y1:p.y+g.hy*1.10+pad};bounds[p.id]=b;
   g.x0=Math.max(0,Math.floor(b.x0/cellSize));g.x1=Math.min(cols-1,Math.floor(b.x1/cellSize));g.y0=Math.max(0,Math.floor(b.y0/cellSize));g.y1=Math.min(rows-1,Math.floor(b.y1/cellSize));
   for(let y=g.y0;y<=g.y1;y++)for(let x=g.x0;x<=g.x1;x++){const k=x+y*cols;(grid[k]||(grid[k]=[])).push(g)}
  }
  for(let k=0;k<grid.length;k++){const bucket=grid[k];if(!bucket)continue;const gx=k%cols,gy=Math.floor(k/cols);
   for(let i=0;i<bucket.length;i++)for(let j=i+1;j<bucket.length;j++){const a=bucket[i],b=bucket[j];if(gx!==Math.max(a.x0,b.x0)||gy!==Math.max(a.y0,b.y0))continue;
    const A=bounds[a.p.id],B=bounds[b.p.id];if(A.x0>B.x1||A.x1<B.x0||A.y0>B.y1||A.y1<B.y0)continue;pairs.push([a,b]);
   }
  }
  contactCache={count:list.length,bounds,pairs};physicsStats.contactRebuilds++;physicsStats.contactCandidates+=pairs.length;
  return pairs;
 }
 function resolvePair(a,b,dt,pass,linked){const A=a.p,B=b.p;
     const dx=B.x-A.x,dy=B.y-A.y;if(A.mass<=0||B.mass<=0||Math.abs(dx)>=(a.hx+b.hx)*1.10||Math.abs(dy)>=(a.hy+b.hy)*1.10)return 0;
     const d=Math.hypot(dx,dy),factor=linked.has(Math.min(A.id,B.id)*MAX_PATCHES+Math.max(A.id,B.id))?.68:1.04;
     let nx=d>1e-8?dx/d:Math.cos(A.id*2.39996+B.id),ny=d>1e-8?dy/d:Math.sin(A.id*2.39996+B.id);
     const radial=support(a,nx,ny)+support(b,nx,ny);let depth=radial*factor-d;
     // Both feeding and collision use the same fixed contact geometry during
     // this pair evaluation. Reuse the identical support sums, preserving
     // axis order and all comparisons even when feeding changes mass.
     let s0,s1,s2,s3;
     // Feeding uses a narrow contact shell, independently of collision correction.
     if(pass===0&&A.team!==B.team){let touching=radial*1.10>=d;
      if(touching)for(let i=0;i<4;i++){const x=i===0?a.co:i===1?-a.si:i===2?b.co:-b.si,y=i===0?a.si:i===1?a.co:i===2?b.si:b.co;const sum=support(a,x,y)+support(b,x,y);if(i===0)s0=sum;else if(i===1)s1=sum;else if(i===2)s2=sum;else s3=sum;if(Math.abs(dx*x+dy*y)>sum*1.10){touching=false;break}}
      if(touching){if(canHunt(A,B))bite(A,B,dt);else if(canHunt(B,A))bite(B,A,dt);else ecologicalContact(A,B,dt)}
     }
     if(depth<=.15||A.mass<=0||B.mass<=0)return 0;
     // Principal directions reduce false contact between elongated tissues.
     for(let i=0;i<4;i++){const x=i===0?a.co:i===1?-a.si:i===2?b.co:-b.si,y=i===0?a.si:i===1?a.co:i===2?b.si:b.co;const projection=dx*x+dy*y,sum=(i===0?s0:i===1?s1:i===2?s2:s3)??(support(a,x,y)+support(b,x,y)),overlap=sum*factor-Math.abs(projection);if(overlap<depth){depth=overlap;nx=projection<0?-x:x;ny=projection<0?-y:y}if(depth<=.15)break}
     if(depth<=.15)return 0;
     const wa=B.mass/(A.mass+B.mass),wb=1-wa,correction=Math.min(24,(depth-.15)*.82);
     A.x-=nx*correction*wa;A.y-=ny*correction*wa;B.x+=nx*correction*wb;B.y+=ny*correction*wb;
     const approach=(B.vx-A.vx)*nx+(B.vy-A.vy)*ny;if(approach<0){const impulse=-approach*.85;A.vx-=nx*impulse*wa;A.vy-=ny*impulse*wa;B.vx+=nx*impulse*wb;B.vy+=ny*impulse*wb}
  return depth;
 }
 function resolveContacts(dt){
  const list=patches.filter(p=>p.mass>0).map(contactGeometry),linked=new Set();
  for(const e of edges)if(patches[e.a].mass>0&&patches[e.b].mass>0)linked.add(Math.min(e.a,e.b)*MAX_PATCHES+Math.max(e.a,e.b));
  const cellSize=110,cols=Math.ceil(W/cellSize)+1,rows=Math.ceil(H/cellSize)+1;
  for(let pass=0;pass<2;pass++){
   let maxPenetration=0;
   for(const g of list)confine(g);
   if(environment.contactCache!==false&&patches.length>=24){
    const pairs=contactPairs(list,cellSize,cols,rows);
    for(const [a,b] of pairs)maxPenetration=Math.max(maxPenetration,resolvePair(a,b,dt,pass,linked));
   }else{
    const grid=new Array(cols*rows);
    for(const g of list){const p=g.p;g.x0=Math.max(0,Math.floor((p.x-g.hx*1.10)/cellSize));g.x1=Math.min(cols-1,Math.floor((p.x+g.hx*1.10)/cellSize));g.y0=Math.max(0,Math.floor((p.y-g.hy*1.10)/cellSize));g.y1=Math.min(rows-1,Math.floor((p.y+g.hy*1.10)/cellSize));
     for(let y=g.y0;y<=g.y1;y++)for(let x=g.x0;x<=g.x1;x++){const k=x+y*cols;(grid[k]||(grid[k]=[])).push(g)}
    }
    for(let k=0;k<grid.length;k++){const bucket=grid[k];if(!bucket)continue;const gx=k%cols,gy=Math.floor(k/cols);
     for(let i=0;i<bucket.length;i++)for(let j=i+1;j<bucket.length;j++){const a=bucket[i],b=bucket[j];if(gx!==Math.max(a.x0,b.x0)||gy!==Math.max(a.y0,b.y0))continue;maxPenetration=Math.max(maxPenetration,resolvePair(a,b,dt,pass,linked))}
    }
   }
   for(const g of list)confine(g);if(maxPenetration<.5)break;
  }
 }
 function absorb(p,f,take){
  // As in the cell stage, excess assimilated material can fuel metabolism
  // instead of making a full-sized but hungry organism unable to eat.
  f.mass-=take;nutrientStats.consumedMass+=take;
  const potential=take*.82,capacity=Math.max(180,p.initialMass*1.65),gain=Math.min(potential,Math.max(0,capacity-p.mass)),overflow=potential-gain;
  const energy=take*[4.6,6.8,1.3][f.type]+overflow*1.5;
  nutrientStats.overflowMass+=overflow;p.mass+=gain;p.energy+=energy;ledger.foodMass+=gain;ledger.foodEnergy+=energy;
  if(p.intake)p.intake[f.type]+=take;
  if(f.type===1)p.experience[1]=clamp(p.experience[1]+take*.018/Math.max(1,p.count),0,1);
  for(let i=0;i<3;i++)p.traits[i]=clamp(p.traits[i]+(i===f.type?.017:-.0045)*take/Math.max(1,p.count),0,1);
 }
 function step(dt){
  if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(.05,dt);time+=dt;
  for(let i=signals.length-1;i>=0;i--){signals[i].life-=dt;if(signals[i].life<=0)signals.splice(i,1)}
  fields(dt);transport(dt);const pursuit=pursuitFields();
  const bucketSize=120,cols=Math.ceil(W/bucketSize)+1,rows=Math.ceil(H/bucketSize)+1,foodGrid=new Array(cols*rows);
  for(const f of food){if(f.mass<=0)continue;const key=Math.floor(f.x/bucketSize)+Math.floor(f.y/bucketSize)*cols;(foodGrid[key]||(foodGrid[key]=[])).push(f)}
  function localFood(p,reach){const result=[];for(let y=Math.max(0,Math.floor((p.y-reach)/bucketSize));y<=Math.min(rows-1,Math.floor((p.y+reach)/bucketSize));y++)for(let x=Math.max(0,Math.floor((p.x-reach)/bucketSize));x<=Math.min(cols-1,Math.floor((p.x+reach)/bucketSize));x++){const bucket=foodGrid[x+y*cols];if(bucket)for(const f of bucket)result.push(f)}return result}

  const smooth=1-Math.exp(-dt*3.5);
  for(const p of patches){
   if(p.mass<=0)continue;
   const previousMass=p.mass;p.damage=Math.max(0,p.damage-dt*3);p.host=null;p.partner=null;p.partnerFlow=0;p.filterPulse=Math.max(0,p.filterPulse-dt*2);
   p.light=organMetabolism.light(p);const phot=p.traits[0],feed=p.chemical[0],guard=p.chemical[1],grow=p.chemical[2];
   // Quiescence is a learned, reversible response, never a selected class.
   const slow=1-clamp(Math.hypot(p.vx,p.vy)/55,0,1),hungry=1-clamp(p.energy/(p.mass*1.6),0,1);
   p.resting=slow*hungry*p.niche[3];
   const resting=dt*p.resting*p.count;ecologyStats.resting+=resting;if(p.team===1)ecologyStats.ownResting+=resting;
   // Behavioral steering is evaluated per tissue, never per represented cell.
   const intent=pursuit.get(p.id)||[0,0];let ax=p.relay[0]+intent[0],ay=p.relay[1]+intent[1];
   if(autonomousForaging){
    // Same direct + relayed stimulus as in the cellular stage. No teleport
    // or forced motion: stimuli still compete through the normal steering.
    const direct=directSignals[p.id];ax+=p.relay[0]*1.1+direct[0];ay+=p.relay[1]*1.1+direct[1];
    const steer=(target,k)=>{const dx=target.x-p.x,dy=target.y-p.y,d=Math.hypot(dx,dy);if(d>2){ax+=dx/d*k;ay+=dy/d*k}};
    if(p.energy<p.mass*2.35){
     let target=forageTargets[p.id];
     if(time>=(forageNext[p.id]??0)||(target&&(target.mass<=0||(target.x-p.x)**2+(target.y-p.y)**2>340**2))){
      let score=0;target=null;
      for(const f of localFood(p,340)){
       if(f.mass<=0)continue;const d2=(f.x-p.x)**2+(f.y-p.y)**2;if(d2>340**2)continue;
       const v=(1+2*p.traits[f.type])/(Math.sqrt(d2)+25);
       if(v>score){target=f;score=v}
      }
      forageTargets[p.id]=target;forageNext[p.id]=time+.20;forageStats.searches++;
     }
     if(target){
      const k=.9*(1-.65*p.niche[0])*(1+feed*1.3)*(1-guard*.65)*(1-.75*p.light*phot);
      steer(target,k);forageStats.foodSteering++;
     }
    }
    if(phot>.28&&lights.length){
     let nearest=null,best=Infinity;
     for(const l of lights){const d=((l.x-p.x)**2+(l.y-p.y)**2)/(l.r*l.r);if(d<best){nearest=l;best=d}}
     if(nearest){steer(nearest,phot*(.8+1.6*p.light)*(1-.6*feed));forageStats.lightSteering++}
    }
   }
   const norm=Math.max(1,Math.hypot(ax,ay)),speed=55*(1-.55*p.resting)*(1-.45*guard)*(1-.30*p.traits[2])/Math.pow(Math.max(1,p.count),.12);
   p.vx+=(ax/norm*speed-p.vx)*smooth;p.vy+=(ay/norm*speed-p.vy)*smooth;p.x+=p.vx*dt;p.y+=p.vy*dt;
   // Production scales with represented biomass, and cost with actual mass and cell equivalents.
   const production=dt*p.count*p.light*phot*(7.2+2*p.tissue[0]);p.energy+=production;ledger.solar+=production;
   const cost=dt*((.43*p.count+.009*p.mass)*(1-.75*p.resting)+.011*p.count*Math.hypot(p.vx,p.vy)+p.count*(.28*feed+.48*guard+.12*grow));
   const paid=Math.min(p.energy,cost);p.energy-=paid;ledger.metabolism+=paid;
   if(paid<cost){const loss=Math.min(p.mass,(cost-paid)*.5);p.mass-=loss;ledger.starvation+=loss}
   if(p.mass<=0){p.mass=0;p.count=0;ledger.overflow+=p.energy;p.energy=0;continue}
   // One uptake calculation per patch; food consumed once, not once per member.
   const reach=Math.min(120,Math.sqrt(p.mass)*4.1*.65+16*feed);
   const capacity=Math.max(180,p.initialMass*1.65);
   let remaining=dt*Math.sqrt(p.count)*(1+feed);
   if(p.energy>=p.mass*2.35)remaining=Math.min(remaining,Math.max(0,capacity-p.mass)/.82);
   for(const f of localFood(p,reach)){if(remaining<=0)break;if(f.mass<=0||(p.x-f.x)**2+(p.y-f.y)**2>reach*reach)continue;const take=Math.min(f.mass,remaining);remaining-=take;absorb(p,f,take);
   }
   adaptEcology(p,dt);
   if(p.niche[0]>.085&&Math.hypot(p.vx,p.vy)<55&&p.energy<p.mass*1.8){
    p.filterClock+=dt*(.4+p.niche[0]*2)*(1+feed*.85);
    if(p.filterClock>=1){p.filterClock-=1;const range=reach+20+p.niche[0]*95;let nearest=null,best=range*range;
     for(const f of localFood(p,range)){if(f.mass<=0||f.type===2)continue;const d2=(p.x-f.x)**2+(p.y-f.y)**2;if(d2<best){best=d2;nearest=f}}
     if(nearest){const take=Math.min(nearest.mass,(.35+p.niche[0]*.85)*Math.sqrt(Math.max(1,p.count)));absorb(p,nearest,take);p.experience[0]=clamp(p.experience[0]+take*.045/Math.max(1,p.count),0,1);p.filterPulse=1;ecologyStats.filtered+=take;if(p.team===1)ecologyStats.ownFiltered+=take}
    }
   }
   if(p.light>.25&&phot>.35){const gain=Math.min(Math.max(0,capacity-p.mass),Math.max(0,p.energy-p.mass*1.65)/8,dt*p.count*p.light*phot*(1.6+p.tissue[0]*1.5)*(1+.4*grow));p.mass+=gain;p.energy-=gain*8;ledger.solarMass+=gain;ledger.growthEnergy+=gain*8}
   const excess=Math.max(0,p.energy-p.mass*2.7);p.energy-=excess;ledger.overflow+=excess;
   p.count*=p.mass/previousMass;
   const scale=radius(p);p.rx=p.initialRx*scale;p.ry=p.initialRy*scale;
  }
  // Cellular links already fatigue and rupture under sustained extension.
  // Keep the same threshold and decay at the tissue scale; no free mass or
  // energy is created by a change in network topology.
  if(linkRupture){
   let changed=false;
   for(let i=edges.length-1;i>=0;i--){
    const e=edges[i],a=patches[e.a],b=patches[e.b];
    if(a.mass<=0||b.mass<=0)continue;
    const rest=Math.max(1e-6,e.rest*(radius(a)+radius(b))*.5);
    e.strain=Math.max(0,distance(a,b)/rest-1);
    e.stress=Math.max(0,(e.stress||0)+dt*(e.strain>.85?e.strain:-1));
    if(e.stress>1.3){edges.splice(i,1);strainStats.ruptures++;if(a.team===1)strainStats.ownRuptures++;changed=true}
   }
   if(changed)updateOrgans();
  }
  if(organMechanics)organMechanics.step(dt);else {
  // Cohesion constraints act on tissue connections rather than cell pairs.
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0)continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<.001)continue;
   const rest=e.rest*(radius(a)+radius(b))*.5,correction=clamp((d-rest)*dt*3,-rest*.05,rest*.05),total=a.mass+b.mass;
   a.x+=dx/d*correction*b.mass/total;a.y+=dy/d*correction*b.mass/total;b.x-=dx/d*correction*a.mass/total;b.y-=dy/d*correction*a.mass/total;
  }
  }
  for(const p of patches){p.x=clamp(p.x,0,W);p.y=clamp(p.y,0,H)}
  for(let i=food.length-1;i>=0;i--)if(food[i].mass<=0)food.splice(i,1);
  replenishFood(dt);
  if(time>=nextGrowth){nextGrowth=time+.5;growNetwork()}
  resolveContacts(dt);
  // A tissue smaller than the minimum viable cell is no longer an organism.
  // Return its exact residual biomass as detritus rather than manufacturing
  // a minimum-sized pellet. Keep the existing organism-resource ledger closed.
  if(minimumViableMass>0){
   let changed=false;
   for(const p of patches){
    if(p.mass<=0||p.mass>=minimumViableMass)continue;
    const residual=p.mass;
    food.push({x:p.x,y:p.y,type:1,mass:residual,phase:0});
    ledger.starvation+=residual;ledger.overflow+=p.energy;
    extinctionStats.nonviable++;if(p.team===1)extinctionStats.ownNonviable++;
    extinctionStats.returnedMass+=residual;
    p.mass=0;p.energy=0;p.count=0;changed=true;
   }
   // Remove obsolete links now, not only when the slot is reused. Keep
   // organ transport and mechanical caches synchronized with the live graph.
   for(let i=edges.length-1;i>=0;i--){
    const e=edges[i];if(patches[e.a].mass<=0||patches[e.b].mass<=0){edges.splice(i,1);changed=true}
   }
   for(const p of patches){
    if(p.host!==null&&patches[p.host]?.mass<=0)p.host=null;
    if(p.partner!==null&&patches[p.partner]?.mass<=0){p.partner=null;p.partnerFlow=0}
   }
   if(changed){contactCache=null;updateOrgans()}
  }
  differentiate(dt);if(time>=nextOrgans){nextOrgans=time+.5;updateOrgans()}
  if(time>=nextCensus){history.push({time,stage:'tissue',populations:census()});if(history.length>300)history.shift();nextCensus=time+5;}
 }
 function totals(){return patches.reduce((s,p)=>({mass:s.mass+p.mass,energy:s.energy+p.energy,cellEquivalents:s.cellEquivalents+p.count,active:s.active+(p.mass>0?1:0)}),{mass:0,energy:0,cellEquivalents:0,active:0})}
 updateOrgans();
 return {W,H,patches,edges,organs,lights,food,signals,ledger,census,history,get slotRevision(){return slotRevision},nutrientStats,nutrientRenewal,autonomousForaging,forageStats,linkRupture,strainStats,minimumViableMass,extinctionStats,get nutrientRandomState(){return nutrientRandomState},transportStats:organTransport.stats,metabolismStats:organMetabolism.stats,physiologyStats:organPhysiology.stats,growthStats,fusionStats,combatStats,ecologyStats,physicsStats,mechanicsStats:organMechanics?.stats||null,mark,canFuse,fuse,step,totals,get time(){return time}};
}
const api={createTissueWorld,createOrganTransport,createOrganMetabolism,createOrganPhysiology,createOrganMechanics};if(typeof module!=="undefined")module.exports=api;else root.TissueWorld=api;
})(typeof window==="undefined"?globalThis:window);
