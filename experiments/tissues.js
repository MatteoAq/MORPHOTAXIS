/* Experimental multiscale representation. No dependency on the renderer. */
(function(root){
function buildTissues(cells,links,limit=16){
 const active=cells.filter(c=>c.m>=4),byId=new Map(active.map(c=>[c.id,c]));
 const adj=new Map(active.map(c=>[c.id,[]])),owner=new Map(),patches=[],edges=new Map();
 for(const l of links){const a=byId.get(l.a),b=byId.get(l.b);if(a&&b&&a!==b&&a.team===b.team){adj.get(a.id).push(b);adj.get(b.id).push(a)}}
 const role=c=>c.tissue.indexOf(Math.max(...c.tissue));
 for(const start of active){if(owner.has(start.id))continue;
  const patch={id:patches.length,team:start.team,role:role(start),count:0,mass:0,energy:0,x:0,y:0,traits:[0,0,0],tissue:[0,0,0,0],members:[],radius:0};
  const queue=[start];owner.set(start.id,patch.id);
  for(let i=0;i<queue.length;i++){const c=queue[i];patch.members.push(c.id);patch.count++;patch.mass+=c.m;patch.energy+=c.energy;patch.x+=c.x*c.m;patch.y+=c.y*c.m;for(let j=0;j<3;j++)patch.traits[j]+=c.traits[j]*c.m;for(let j=0;j<4;j++)patch.tissue[j]+=c.tissue[j]*c.m;
   // Only adjacent, same-function cells become one unit. No spatial merging of strangers.
   for(const n of adj.get(c.id))if(queue.length<limit&&!owner.has(n.id)&&role(n)===patch.role){owner.set(n.id,patch.id);queue.push(n)}
  }
  patch.x/=patch.mass;patch.y/=patch.mass;patch.traits=patch.traits.map(x=>x/patch.mass);patch.tissue=patch.tissue.map(x=>x/patch.mass);
  // Second moment captures the actual shape of the tissue without drawing every cell.
  let xx=0,xy=0,yy=0;for(const id of patch.members){const c=byId.get(id),dx=c.x-patch.x,dy=c.y-patch.y;xx+=c.m*(dx*dx+4.1**2*c.m/4);xy+=c.m*dx*dy;yy+=c.m*(dy*dy+4.1**2*c.m/4);patch.radius=Math.max(patch.radius,Math.hypot(dx,dy)+4.1*Math.sqrt(c.m))}
  xx/=patch.mass;xy/=patch.mass;yy/=patch.mass;const delta=Math.hypot(xx-yy,2*xy);patch.angle=delta<=1e-12*Math.max(1,xx+yy)?0:.5*Math.atan2(2*xy,xx-yy);patch.rx=2*Math.sqrt(Math.max(1,(xx+yy+delta)/2));patch.ry=2*Math.sqrt(Math.max(1,(xx+yy-delta)/2));patches.push(patch);
 }
 for(const l of links){const i=owner.get(l.a),j=owner.get(l.b);if(i===undefined||j===undefined||i===j||patches[i].team!==patches[j].team)continue;const a=Math.min(i,j),b=Math.max(i,j),key=a+':'+b;let e=edges.get(key);if(!e){e={a,b,conductance:0,count:0,flow:0};edges.set(key,e)}const A=byId.get(l.a),B=byId.get(l.b);e.conductance+=(1+Math.min(A.tissue[1],B.tissue[1])*3)/(1+Math.max(0,l.strain||0)*2);e.count++}
 return {patches,edges:[...edges.values()],owner};
}
function exchangeTissues(model,dt){
 // Conservative transport at the tissue level; no extra mass/energy is invented.
 for(const e of model.edges){const a=model.patches[e.a],b=model.patches[e.b];const d=a.energy/a.mass-b.energy/b.mass;const amount=Math.max(-Math.min(b.energy,Math.max(0,a.mass*2.7-a.energy)),Math.min(Math.min(a.energy,Math.max(0,b.mass*2.7-b.energy)),d*dt*3*e.conductance));a.energy-=amount;b.energy+=amount;e.flow=amount/Math.max(.00001,dt)}
}
const api={buildTissues,exchangeTissues};if(typeof module!=='undefined')module.exports=api;else root.TissueExperiment=api;
})(typeof window==='undefined'?globalThis:window);
