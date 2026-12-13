/* Independent, experimental tissue-scale dynamics.
 * One state per connected functional patch; member IDs are provenance only.
 * No per-cell updates, and no dependency on the old simulation after import.
 */
(function(root){
"use strict";
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function createTissueWorld(model,environment={}){
 const W=environment.W||2600,H=environment.H||1800;
 const patches=model.patches.map(p=>({...p,members:p.members.slice(),traits:p.traits.slice(),tissue:p.tissue.slice(),initialMass:p.mass,initialRx:p.rx,initialRy:p.ry,vx:0,vy:0,chemical:[0,0,0],relay:[0,0],light:0,damage:0}));
 const edges=model.edges.map(e=>({...e,rest:Math.max(1,distance(patches[e.a],patches[e.b])),flow:0}));
 const lights=(environment.lights||[]).map(l=>({...l}));
 const food=(environment.food||[]).map(p=>({...p}));
 const signals=(environment.signals||[]).map(s=>({...s})),ledger={foodMass:0,foodEnergy:0,solar:0,metabolism:0,growthEnergy:0,solarMass:0,starvation:0,overflow:0};
 let time=Number.isFinite(environment.time)?environment.time:0;
 const radius=p=>Math.max(.001,Math.sqrt(Math.max(0,p.mass)/p.initialMass));
 function illumination(p){let best=0;for(const l of lights)best=Math.max(best,1-distance(p,l)/l.r);return best}
 function mark(x,y,type=0){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isInteger(type)||type<0||type>4)return false;
  if(signals.length===8)signals.shift();signals.push({x:clamp(x,0,W),y:clamp(y,0,H),type,life:18,radius:type<2?650:260});return true;
 }
 function fields(dt){
  const next=patches.map(p=>{
   let x=0,y=0;const chemical=[0,0,0];
   if(p.team===1&&p.mass>0)for(const s of signals){const d=distance(p,s),f=s.life/18*Math.max(0,1-d/s.radius);if(s.type<2){if(d>1){const sign=s.type===0?1:-1;x+=(s.x-p.x)/d*f*sign;y+=(s.y-p.y)/d*f*sign}}else chemical[s.type-2]+=f}
   return {x,y,chemical:chemical.map(v=>clamp(v,0,1)),weight:1,cw:1};
  });
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0)continue;const A=next[e.a],B=next[e.b],k=.68*Math.min(1,e.conductance/Math.sqrt(a.count*b.count));
   A.x+=b.relay[0]*k;A.y+=b.relay[1]*k;A.weight+=k;B.x+=a.relay[0]*k;B.y+=a.relay[1]*k;B.weight+=k;
   for(let j=0;j<3;j++){A.chemical[j]+=b.chemical[j]*k;B.chemical[j]+=a.chemical[j]*k}A.cw+=k;B.cw+=k;
  }
  const k=1-Math.exp(-dt*5);
  for(let i=0;i<patches.length;i++){const p=patches[i],n=next[i];p.relay[0]+=(n.x/n.weight-p.relay[0])*k;p.relay[1]+=(n.y/n.weight-p.relay[1])*k;for(let j=0;j<3;j++)p.chemical[j]+=(n.chemical[j]/n.cw-p.chemical[j])*k}
 }
 function transport(dt){
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0){e.flow=0;continue}
   const d=a.energy/a.mass-b.energy/b.mass+.35*(b.chemical[2]*Math.min(1,a.energy/(a.mass*.6))-a.chemical[2]*Math.min(1,b.energy/(b.mass*.6)));
   const stretch=Math.max(0,distance(a,b)/e.rest-1),amount=clamp(d*dt*3*e.conductance/(1+stretch*2),-Math.min(b.energy,Math.max(0,a.mass*2.7-a.energy)),Math.min(a.energy,Math.max(0,b.mass*2.7-b.energy)));
   a.energy-=amount;b.energy+=amount;e.flow=amount/dt;
  }
 }
 function step(dt){
  if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(.05,dt);time+=dt;
  for(let i=signals.length-1;i>=0;i--){signals[i].life-=dt;if(signals[i].life<=0)signals.splice(i,1)}
  fields(dt);transport(dt);
  const smooth=1-Math.exp(-dt*3.5);
  for(const p of patches){
   if(p.mass<=0)continue;
   p.light=illumination(p);const phot=p.traits[0],feed=p.chemical[0],guard=p.chemical[1],grow=p.chemical[2];
   // Tissue motion follows regional signals; no microscopic steering or pairwise AI.
   let ax=p.relay[0],ay=p.relay[1];const norm=Math.max(1,Math.hypot(ax,ay)),speed=55*(1-.45*guard)*(1-.30*p.traits[2])/Math.pow(Math.max(1,p.count),.12);
   p.vx+=(ax/norm*speed-p.vx)*smooth;p.vy+=(ay/norm*speed-p.vy)*smooth;p.x+=p.vx*dt;p.y+=p.vy*dt;
   // Production scales with represented biomass, and cost with actual mass and cell equivalents.
   const production=dt*p.count*p.light*phot*(7.2+2*p.tissue[0]);p.energy+=production;ledger.solar+=production;
   const cost=dt*(.43*p.count+.009*p.mass+.011*p.count*Math.hypot(p.vx,p.vy)+p.count*(.28*feed+.48*guard+.12*grow));
   const paid=Math.min(p.energy,cost);p.energy-=paid;ledger.metabolism+=paid;
   if(paid<cost){const loss=Math.min(p.mass,(cost-paid)*.5);p.mass-=loss;ledger.starvation+=loss}
   if(p.mass<=0){p.mass=0;ledger.overflow+=p.energy;p.energy=0;continue}
   // One uptake calculation per patch; food consumed once, not once per member.
   const reach=Math.min(120,Math.sqrt(p.mass)*4.1*.65+16*feed);
   let remaining=dt*Math.sqrt(p.count)*(1+feed);
   for(const f of food){if(remaining<=0)break;if(f.mass<=0||distance(p,f)>reach)continue;const take=Math.min(f.mass,remaining);f.mass-=take;remaining-=take;
    const gain=take*.82,energy=take*[4.6,6.8,1.3][f.type];p.mass+=gain;p.energy+=energy;ledger.foodMass+=gain;ledger.foodEnergy+=energy;
    for(let i=0;i<3;i++)p.traits[i]=clamp(p.traits[i]+(i===f.type?.017:-.0045)*take/Math.max(1,p.count),0,1);
   }
   if(p.light>.25&&phot>.35){const gain=Math.min(Math.max(0,p.energy-p.mass*1.65)/8,dt*p.count*p.light*phot*(1.6+p.tissue[0]*1.5)*(1+.4*grow));p.mass+=gain;p.energy-=gain*8;ledger.solarMass+=gain;ledger.growthEnergy+=gain*8}
   const excess=Math.max(0,p.energy-p.mass*2.7);p.energy-=excess;ledger.overflow+=excess;
   const scale=radius(p);p.rx=p.initialRx*scale;p.ry=p.initialRy*scale;
  }
  // Cohesion constraints act on tissue connections rather than cell pairs.
  for(const e of edges){const a=patches[e.a],b=patches[e.b];if(a.mass<=0||b.mass<=0)continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<.001)continue;
   const rest=e.rest*(radius(a)+radius(b))*.5,correction=clamp((d-rest)*dt*3,-rest*.05,rest*.05),total=a.mass+b.mass;
   a.x+=dx/d*correction*b.mass/total;a.y+=dy/d*correction*b.mass/total;b.x-=dx/d*correction*a.mass/total;b.y-=dy/d*correction*a.mass/total;
  }
  for(const p of patches){p.x=clamp(p.x,0,W);p.y=clamp(p.y,0,H)}
  for(let i=food.length-1;i>=0;i--)if(food[i].mass<=0)food.splice(i,1);
 }
 function totals(){return patches.reduce((s,p)=>({mass:s.mass+p.mass,energy:s.energy+p.energy,cellEquivalents:s.cellEquivalents+p.count,active:s.active+(p.mass>0?1:0)}),{mass:0,energy:0,cellEquivalents:0,active:0})}
 return {W,H,patches,edges,lights,food,signals,ledger,mark,step,totals,get time(){return time}};
}
const api={createTissueWorld};if(typeof module!=="undefined")module.exports=api;else root.TissueWorld=api;
})(typeof window==="undefined"?globalThis:window);
