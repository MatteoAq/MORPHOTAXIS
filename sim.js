/* Deterministic simulation. No rendering dependencies. */
function createWorld(seed=42){
 let s=seed>>>0; const rand=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), dist=(a,b)=>Math.sqrt((a.x-b.x)**2+(a.y-b.y)**2);
 const W=2600,H=1800,MAX_CELLS=600; let id=0;
 const cells=[],food=[],signals=[],links=[];
 const stats={eaten:[0,0,0],kills:0,divisions:0,fusions:0,light:0,travel:0,signal:0,transport:0,bonds:0,ruptures:0,filtered:0,stolen:0,exchanged:0,solar:0,resting:0,relay:0,autoBirths:0,solarGrowth:0,regionalTransport:0,chemicalActivity:[0,0,0]};
 let time=0,nextCensus=0,nextTopology=0;let regions=[],colonyEstablished=false;const lineages=new Map(),history=[];
 const lights=[{x:500,y:420,r:480},{x:2050,y:1250,r:520},{x:1650,y:280,r:300},{x:1300,y:900,r:240}];
 function illumination(c){let best=0;for(const l of lights){const d2=(c.x-l.x)**2+(c.y-l.y)**2;if(d2<l.r*l.r)best=Math.max(best,1-Math.sqrt(d2)/l.r)}return best}
 function cell(x,y,team=0,m=22,traits=[.12,.12,.12],energy=32){
  let c={id:++id,x,y,vx:0,vy:0,team,m,energy,traits:[...traits],age:0,phase:rand()*6.28,heading:rand()*6.28,cd:0,damage:0,adapt:[0,0,0,0],roles:[0,0,0],degree:0,depth:0,component:0,load:0,branch:0,niche:[0,0,0,0],experience:[0,0,0,0],host:0,partner:0,resting:0,filterClock:0,generation:0,parent:0,founder:id,genome:[...traits,.12,.12,.12,.12],intake:[0,0,0],births:0,relay:[0,0],signalStrength:0,growth:0,tissue:[0,0,0,0],demand:0,throughput:0,region:0,solarCredit:0,chemical:[0,0,0]};
  cells.push(c);lineages.set(c.id,{id:c.id,parent:0,founder:c.id,team,generation:0,born:time,dead:null});return c;
 }
 const r=c=>Math.sqrt(c.m)*4.1;
 function pellet(x=rand()*W,y=rand()*H,type=Math.floor(rand()*3),mass=1.5+rand()*2){food.push({x,y,type,mass,phase:rand()*6.28})}
 function renew(){
  const type=Math.floor(rand()*3);
  if(type===0&&rand()<.72){const l=lights[Math.floor(rand()*lights.length)],a=rand()*Math.PI*2,d=Math.sqrt(rand())*l.r;pellet(clamp(l.x+Math.cos(a)*d,0,W),clamp(l.y+Math.sin(a)*d,0,H),0)}
  else if(type===2&&rand()<.65){const x=rand()<.5?W*.18:W*.83;pellet(clamp(x+(rand()-.5)*W*.25,0,W),rand()*H,2)}
  else pellet(rand()*W,rand()*H,type);
 }
 function census(){
  const populations=new Map();
  for(const c of cells){if(c.m<4)continue;let p=populations.get(c.team);if(!p){p={team:c.team,count:0,mass:0,mean:Array(7).fill(0),generation:0,founders:new Set()};populations.set(c.team,p)}
   p.count++;p.mass+=c.m;p.generation=Math.max(p.generation,c.generation);for(const founder of c.founders||[c.founder])p.founders.add(founder);
   [...c.traits,...c.niche].forEach((v,i)=>p.mean[i]+=v*c.m);
  }
  return [...populations.values()].map(p=>({...p,mean:p.mean.map(v=>v/p.mass),founders:p.founders.size})).sort((a,b)=>a.team-b.team);
 }
 function consume(c,p){
  const k=p.type,m=p.mass; c.intake[k]+=m;c.m+=m*.82;
  if(c.m>180){c.energy+= (c.m-180)*1.5;c.m=180}
  c.energy=Math.min(c.m*2.7,c.energy+m*[4.6,6.8,1.3][k]);
  for(let i=0;i<3;i++)c.traits[i]=clamp(c.traits[i]+(i===k?.034:-.009)*m/2,0,1);
  if(c.team===1)stats.eaten[k]+=m;
  if(k===1)c.experience[1]=clamp(c.experience[1]+m*.018,0,1);
 }
 function neighbors(c){return links.flatMap(l=>l.a===c.id?[cells.find(p=>p.id===l.b)]:l.b===c.id?[cells.find(p=>p.id===l.a)]:[]).filter(p=>p&&p.m>=4)}
 function growthAngle(c){
  const adjacent=neighbors(c);if(!adjacent.length)return c.heading+1.5;
  const localCells=cells.filter(o=>o!==c&&o.m>=4&&dist(o,c)<200),localFood=food.filter(o=>o.mass>0&&dist(o,c)<r(c)*2+95);
  let best=0,bestScore=-Infinity;
  for(let i=0;i<24;i++){let theta=i*Math.PI/12;const p={x:c.x+Math.cos(theta)*r(c)*2,y:c.y+Math.sin(theta)*r(c)*2};
   if(p.x<30||p.y<30||p.x>W-30||p.y>H-30)continue;
   let clearance=Math.min(150,...localCells.map(o=>dist(o,p)-r(o)));
   let spread=adjacent.reduce((v,o)=>v+(1-Math.cos(theta-Math.atan2(o.y-c.y,o.x-c.x))),0)/adjacent.length;
   let nutrient=localFood.reduce((v,o)=>v+(dist(o,p)<95?o.mass/10:0),0);
   let score=clearance*.06+spread*1.6+nutrient*.3+illumination(p)*c.traits[0]*2;
   if(score>bestScore){bestScore=score;best=theta}
  }return best;
 }
 function split(c,angle){
  if(!cells.includes(c)||c.m<39||c.energy<24||c.cd>0||neighbors(c).length>=3||cells.length>=MAX_CELLS)return null;
  if(angle===undefined)angle=growthAngle(c);
  c.m*=.5;c.energy*=.5;c.cd=8;
  const d=r(c)*.85, n=cell(clamp(c.x+Math.cos(angle)*d*2,0,W),clamp(c.y+Math.sin(angle)*d*2,0,H),c.team,c.m,c.traits,c.energy);
  c.x=clamp(c.x-Math.cos(angle)*d,0,W);c.y=clamp(c.y-Math.sin(angle)*d,0,H);
  n.cd=8;n.adapt=c.adapt.map(v=>v*.65);n.roles=c.roles.slice();n.niche=c.niche.slice();n.experience=c.experience.map(v=>v*.8);
  n.tissue=c.tissue.map(v=>v*.7);n.demand=c.demand*.5;n.parent=c.id;n.founder=c.founder;n.generation=c.generation+1;c.births++;
  const expressed=[...c.traits,...c.niche];n.genome=c.genome.map((v,i)=>clamp(v*.6+expressed[i]*.4+(rand()-.5)*.045,0,1));
  n.traits=n.traits.map((v,i)=>v*.8+n.genome[i]*.2);n.niche=n.niche.map((v,i)=>v*.8+n.genome[i+3]*.2);
  Object.assign(lineages.get(n.id),{parent:c.id,founder:c.founder,generation:n.generation});if(c.founders){n.founders=c.founders.slice();lineages.get(n.id).founders=n.founders.slice()}links.push({a:c.id,b:n.id,flow:0,rest:1.04,strain:0,stress:0});
  if(c.team===1){stats.divisions++;if(cells.filter(p=>p.team===1&&p.m>=4).length>=3)colonyEstablished=true} return n;
 }
 function canFuse(a,b){
  if(!a||!b||a===b||!cells.includes(a)||!cells.includes(b)||a.m<4||b.m<4||a.team!==b.team||a.cd>0||b.cd>0||dist(a,b)>r(a)+r(b)+7||a.m+b.m>180)return false;
  const future=new Set([...neighbors(a),...neighbors(b)].filter(c=>c!==a&&c!==b).map(c=>c.id));return future.size<=3;
 }
 function fuse(a,b){
  if(!canFuse(a,b))return false;
  const mass=a.m+b.m;
  a.x=(a.x*a.m+b.x*b.m)/mass;a.y=(a.y*a.m+b.y*b.m)/mass;
  a.traits=a.traits.map((v,i)=>(v*a.m+b.traits[i]*b.m)/mass);
  a.adapt=a.adapt.map((v,i)=>(v*a.m+b.adapt[i]*b.m)/mass);a.roles=a.roles.map((v,i)=>(v*a.m+b.roles[i]*b.m)/mass);a.niche=a.niche.map((v,i)=>(v*a.m+b.niche[i]*b.m)/mass);a.experience=a.experience.map((v,i)=>(v*a.m+b.experience[i]*b.m)/mass);a.genome=a.genome.map((v,i)=>(v*a.m+b.genome[i]*b.m)/mass);a.intake=a.intake.map((v,i)=>v+b.intake[i]);a.tissue=a.tissue.map((v,i)=>(v*a.m+b.tissue[i]*b.m)/mass);a.solarCredit+=b.solarCredit;a.host=0;a.partner=0;a.m=mass;a.energy+=b.energy;a.cd=5;
  a.founders=[...new Set([...(a.founders||[a.founder]),...(b.founders||[b.founder])])];a.generation=Math.max(a.generation,b.generation);
  Object.assign(lineages.get(a.id),{founders:a.founders.slice(),generation:a.generation});
  const retired=lineages.get(b.id);if(retired){retired.dead=time;retired.mergedInto=a.id}
  b.m=0;b.energy=0;cells.splice(cells.indexOf(b),1);
  for(const c of cells){if(c.host===b.id||c.host===a.id)c.host=0;if(c.partner===b.id||c.partner===a.id)c.partner=0}
  for(const l of links){if(l.a===b.id)l.a=a.id;if(l.b===b.id)l.b=a.id}
  const seen=new Set();for(let i=links.length-1;i>=0;i--){const l=links[i],key=Math.min(l.a,l.b)*100000000+Math.max(l.a,l.b);if(l.a===l.b||seen.has(key))links.splice(i,1);else seen.add(key)}
  const byId=new Map(cells.map(c=>[c.id,c]));for(const c of cells)c.degree=0;for(const l of links){const x=byId.get(l.a),y=byId.get(l.b);if(x&&y){x.degree++;y.degree++}}
  topology();functionalRegions();
  if(a.team===1){stats.fusions++;if(cells.filter(p=>p.team===1&&p.m>=4).length<3)colonyEstablished=false}return true;
 }
 function physiology(c,dt,light,speed,k=1-Math.exp(-dt/22)){
  const a=c.adapt;a[0]+=(light-a[0])*k;a[1]+=(clamp(speed/100,0,1)-a[1])*k;a[2]+=(Math.max(c.damage,clamp(c.load*.4,0,1))-a[2])*k;a[3]+=(clamp(c.degree/3,0,1)-a[3])*k;
  // Differentiation responds to local function, not a class selection.
  const q=c.roles,t=c.traits;q[0]+=(t[0]*(.4+.6*a[0])-q[0])*k;q[1]+=(t[1]*(.5+.5*a[1])-q[1])*k;q[2]+=(t[2]*(.45+.35*a[2]+.2*a[3])-q[2])*k;
 }
 // Four independent continuous axes: filtration, parasitism, mutualism, quiescence.
 function ecologyTraits(c,dt,light,speed,k=1-Math.exp(-dt/18)){
  const slow=1-clamp(speed/55,0,1), hungry=1-clamp(c.energy/(c.m*1.6),0,1);
  const organic=c.traits[0]+c.traits[1];
  for(let i=0;i<4;i++){const v=c.niche[i],target=clamp(c.experience[i]*.88+c.genome[i+3]*.12,0,1);c.niche[i]=clamp(v+(target-v)*k,0,1)}
  c.experience[0]=clamp(c.experience[0]+dt*(slow*.075*(.45+organic*.35)-.009),0,1);
  c.experience[1]=clamp(c.experience[1]-dt*.008,0,1);
  c.experience[2]=clamp(c.experience[2]-dt*.012,0,1);
  c.experience[3]=clamp(c.experience[3]+dt*(slow*hungry*.11-.008),0,1);
  c.resting=slow*hungry*c.niche[3];
  if(light>.4&&c.traits[0]>.24)c.traits[0]=clamp(c.traits[0]+dt*.006*light*(1-c.traits[0]),0,1);
  if(c.team===1){stats.resting+=dt*c.resting;stats.solar+=dt*light*c.traits[0]*(5.5+3*c.roles[0])}
 }
 function filterFeed(c,dt,query=null,scratch){
  if(c.niche[0]<.085||Math.sqrt(c.vx*c.vx+c.vy*c.vy)>55)return;
  c.filterClock+=dt*(.4+c.niche[0]*2)*(1+c.chemical[0]*.85);
  if(c.filterClock<1)return;
  c.filterClock-=1;
  let p=null,best=Infinity,reach=r(c)+20+c.niche[0]*95;
  for(const item of query?query(c,reach,scratch):food){if(item.mass<=0||item.type===2)continue;const d2=(item.x-c.x)**2+(item.y-c.y)**2;if(d2<reach*reach&&d2<best){p=item;best=d2}}
  if(!p)return;
  let amount=Math.min(p.mass,.6+c.niche[0]*1.3);
  consume(c,{type:p.type,mass:amount});p.mass-=amount;if(p.mass<.05){p.mass=0;if(!query){const idx=food.indexOf(p);if(idx>=0)food.splice(idx,1)}}
  c.experience[0]=clamp(c.experience[0]+amount*.045,0,1);
  if(c.team===1)stats.filtered+=amount;
 }
 function spatial(items,size=180){
  // World-local, dense bucket storage. Keep query order and optional scratch arrays.
  const nx=Math.ceil(W/size)+4,ny=Math.ceil(H/size)+4,grid=new Array(nx*ny),overflow=[];
  for(const item of items){const x=Math.floor(item.x/size)+2,y=Math.floor(item.y/size)+2;if(x<0||y<0||x>=nx||y>=ny){overflow.push(item);continue}const i=x*ny+y;(grid[i]||(grid[i]=[])).push(item)}
  return (p,radius,out=[])=>{out.length=0;
   const x0=Math.max(0,Math.floor((p.x-radius)/size)+2),x1=Math.min(nx-1,Math.floor((p.x+radius)/size)+2),y0=Math.max(0,Math.floor((p.y-radius)/size)+2),y1=Math.min(ny-1,Math.floor((p.y+radius)/size)+2);
   for(let x=x0;x<=x1;x++){const base=x*ny;for(let y=y0;y<=y1;y++){const bucket=grid[base+y];if(bucket)for(let i=0;i<bucket.length;i++)out.push(bucket[i])}}
   for(const item of overflow)if(Math.abs(item.x-p.x)<=radius+size&&Math.abs(item.y-p.y)<=radius+size)out.push(item);return out;
  }
 }
 function pairs(radius=190){
  const near=spatial(cells);const out=[],scratch=[];
  for(const a of cells)for(const b of near(a,radius,scratch))if(a.id<b.id&&(a.x-b.x)**2+(a.y-b.y)**2<=radius*radius)out.push([a,b]);
  return out;
 }
 function relaySignals(dt){
  const next=new Map(),byId=new Map();
  for(const c of cells)if(c.m>=4&&c.team===1)byId.set(c.id,c);
  if(!signals.length&&!Array.from(byId.values()).some(c=>c.signalStrength>1e-8||c.chemical.some(v=>v>1e-8)))return;
  for(const c of byId.values()){
   let x=0,y=0;const chemical=[0,0,0];
   if(c.team===1)for(const q of signals){const d=dist(c,q);if(q.type<2){if(d>2&&d<650){let k=(q.type===0?1:-1)*q.life/18*(1-d/650);x+=(q.x-c.x)/d*k;y+=(q.y-c.y)/d*k}}else if(d<q.radius){chemical[q.type-2]+=q.life/18*(1-d/q.radius)}}
   const strength=Math.hypot(x,y);if(strength>1){x/=strength;y/=strength}
   next.set(c.id,{x,y,weight:1,chemical:chemical.map(v=>clamp(v,0,1)),cw:1});
  }
  for(const l of links){const a=byId.get(l.a),b=byId.get(l.b);if(!a||!b||a.team!==b.team)continue;
   const k=.78/(1+(l.strain||0)*2),na=next.get(a.id),nb=next.get(b.id);
   na.x+=b.relay[0]*k;na.y+=b.relay[1]*k;na.weight+=k;
   nb.x+=a.relay[0]*k;nb.y+=a.relay[1]*k;nb.weight+=k;
   const diffusion=.26*k;for(let i=0;i<3;i++){na.chemical[i]+=b.chemical[i]*diffusion;nb.chemical[i]+=a.chemical[i]*diffusion}na.cw+=diffusion;nb.cw+=diffusion;
  }
  for(const c of byId.values()){const q=next.get(c.id),k=1-Math.exp(-dt*5);c.relay[0]+=(q.x/q.weight-c.relay[0])*k;c.relay[1]+=(q.y/q.weight-c.relay[1])*k;c.signalStrength=Math.hypot(...c.relay);for(let i=0;i<3;i++){c.chemical[i]+=(q.chemical[i]/q.cw-c.chemical[i])*k;if(c.team===1)stats.chemicalActivity[i]+=c.chemical[i]*dt}if(c.team===1)stats.relay+=c.signalStrength*dt}
 }
 function relations(dt,contacts=pairs()) {
  const byId=new Map(cells.filter(c=>c.m>=4).map(c=>[c.id,c]));
  for(const c of byId.values()){c.partner=0;c.host=0}
  for(const [a,b] of contacts){
   if(a.team===b.team||a.m<4||b.m<4)continue;
   const d=dist(a,b),contact=r(a)+r(b);
   if(d>contact+16)continue;
   const small=a.m<b.m?a:b,big=small===a?b:a;
   if(big.m>small.m*1.45&&small.traits[1]>.22&&small.energy<small.m*2.35){
    small.experience[1]=clamp(small.experience[1]+dt*.14,0,1);
    if(small.niche[1]>.14&&big.energy>0){
     const amount=Math.min(big.energy,Math.max(0,small.m*2.7-small.energy),dt*(.45+small.niche[1]*3)*(1-big.traits[2]*.65));
     big.energy-=amount;small.energy+=amount;small.host=big.id;
     if(small.team===1)stats.stolen+=amount;
    }
   }else if(d<contact+8&&a.traits[1]<.35&&b.traits[1]<.35&&Math.abs(a.traits[0]-b.traits[0])+Math.abs(a.traits[2]-b.traits[2])>.25){
    for(const c of [a,b])c.experience[2]=clamp(c.experience[2]+dt*.11,0,1);
    if(a.niche[2]+b.niche[2]>.18){
     const donor=a.energy/a.m>b.energy/b.m?a:b,receiver=donor===a?b:a;
     const amount=Math.min(donor.energy,Math.max(0,receiver.m*2.7-receiver.energy),Math.max(0,donor.energy/donor.m-receiver.energy/receiver.m)*dt*1.6);
     donor.energy-=amount;receiver.energy+=amount;a.partner=b.id;b.partner=a.id;
     if(a.team===1||b.team===1)stats.exchanged+=amount;
    }
   }
  }
  for(const c of byId.values()){if(!c.host)continue;const host=byId.get(c.host);if(!host||dist(c,host)>r(c)+r(host)+35)c.host=0}
 }
 function specialize(c,dt,light,threat,k=1-Math.exp(-dt/9)){
  const hungry=1-clamp(c.energy/(c.m*1.8),0,1);
  // Overlapping functions, inferred from resource availability, load and local demand.
  const t=c.tissue;t[0]+=(light*c.traits[0]-t[0])*k;t[1]+=(clamp(c.throughput*.18+c.degree*.12,0,1)-t[1])*k;t[2]+=(clamp(threat*.65+c.load*.25+c.traits[2]*.2+c.chemical[1]*.55,0,1)-t[2])*k;t[3]+=(clamp((c.energy/(c.m*2.7))*(1-c.degree/4)+c.chemical[2]*.3,0,1)-t[3])*k;
  c.demand=clamp(c.demand+(hungry-c.demand)*k,0,1);
 }
 function functionalRegions(){
  const map=new Map(cells.filter(c=>c.m>=4).map(c=>[c.id,c])),adj=new Map([...map.keys()].map(id=>[id,[]]));
  for(const l of links){if(!map.has(l.a)||!map.has(l.b))continue;adj.get(l.a).push(l.b);adj.get(l.b).push(l.a)}
  const type=c=>c.tissue.indexOf(Math.max(...c.tissue)),seen=new Set(),out=[];
  for(const root of map.values()){
   if(seen.has(root.id))continue;
   const role=type(root),q=[root];seen.add(root.id);
   for(let i=0;i<q.length;i++)for(const id of adj.get(q[i].id)){const n=map.get(id);if(!seen.has(id)&&n.team===root.team&&type(n)===role){seen.add(id);q.push(n)}}
   const mass=q.reduce((v,c)=>v+c.m,0),id=Math.min(...q.map(c=>c.id));
   for(const c of q)c.region=id;
   out.push({id,role,team:root.team,members:q.map(c=>c.id),mass,x:q.reduce((v,c)=>v+c.x*c.m,0)/mass,y:q.reduce((v,c)=>v+c.y*c.m,0)/mass,energy:q.reduce((v,c)=>v+c.energy,0)});
  }
  regions=out;return out;
 }
 function solarGrowth(c,dt,light){
  if(light<.25||c.traits[0]<.35||c.m>=180)return;
  // Convert surplus energy into biomass; no free growth in darkness.
  const surplus=Math.max(0,c.energy-c.m*1.65),amount=Math.min(180-c.m,surplus/8,dt*light*c.traits[0]*(1.6+c.tissue[0]*1.5));
  c.energy-=amount*8;c.m+=amount;c.solarCredit+=amount;
  if(c.team===1)stats.solarGrowth+=amount;
 }
 function topology(){
  const map=new Map(cells.filter(c=>c.m>=4).map(c=>[c.id,c])),adj=new Map([...map.keys()].map(id=>[id,[]]));
  for(const l of links){if(l.a===l.b||!map.has(l.a)||!map.has(l.b))continue;adj.get(l.a).push(l.b);adj.get(l.b).push(l.a)}
  const visited=new Set(),groups=[];
  for(const root of map.values()){
   if(visited.has(root.id))continue;
   const members=[],queue=[root.id];visited.add(root.id);
   for(let i=0;i<queue.length;i++){let id=queue[i];members.push(map.get(id));for(const n of adj.get(id)){if(!visited.has(n)){visited.add(n);queue.push(n)}}}
   // Stable root follows the oldest surviving cell, not a moving geometric center.
   const origin=members.reduce((a,b)=>a.id<b.id?a:b),walk=[origin.id],depth=new Map([[origin.id,0]]);
   for(let i=0;i<walk.length;i++){let id=walk[i];for(const n of adj.get(id))if(!depth.has(n)){depth.set(n,depth.get(id)+1);walk.push(n)}}
   const parent=new Map();for(const id of walk.slice(1)){parent.set(id,adj.get(id).filter(n=>depth.get(n)===depth.get(id)-1).sort((a,b)=>a-b)[0])}
   const branch=new Map(members.map(c=>[c.id,1]));
   for(const id of walk.slice(1).reverse()){let p=parent.get(id);branch.set(p,branch.get(p)+branch.get(id))}
   for(const c of members){c.degree=adj.get(c.id).length;c.depth=depth.get(c.id);c.component=origin.id;c.branch=branch.get(c.id)}
   groups.push({root:origin.id,team:origin.team,members:members.map(c=>c.id),depth:Math.max(...depth.values()),mass:members.reduce((sum,c)=>sum+c.m,0)})
  }return groups;
 }
 function mechanics(dt){
  const map=new Map(cells.filter(c=>c.m>=4).map(c=>[c.id,c]));
  for(const c of cells)c.load=0;
  for(let i=links.length-1;i>=0;i--){
   const l=links[i],a=map.get(l.a),b=map.get(l.b);
   if(!a||!b||a===b||a.team!==b.team){links.splice(i,1);continue}
   let dx=b.x-a.x,dy=b.y-a.y,d=Math.sqrt(dx*dx+dy*dy)||.001,rest=(r(a)+r(b))*(l.rest||1.04);
   l.strain=Math.max(0,d/rest-1);l.stress=Math.max(0,(l.stress||0)+dt*(l.strain>.85?l.strain: -1));
   if(l.stress>1.3){links.splice(i,1);if(a.team===1)stats.ruptures++;continue}
   const load=Math.min(2,l.strain);a.load+=load;b.load+=load;
   if(d>rest){let correction=Math.min(d-rest,(d-rest)*dt*7),total=a.m+b.m;
    a.x+=dx/d*correction*b.m/total;a.y+=dy/d*correction*b.m/total;
    b.x-=dx/d*correction*a.m/total;b.y-=dy/d*correction*a.m/total;
   }
  }
 }
 function network(dt,contacts=pairs()) {
  const map=new Map(cells.filter(c=>c.m>=4).map(c=>[c.id,c]));
  const decay=Math.exp(-dt*2);for(const c of cells){c.degree=0;c.throughput*=decay;}
  for(const l of links){const a=map.get(l.a),b=map.get(l.b);if(a&&b){a.degree++;b.degree++;}}
  for(const l of links){
   const a=map.get(l.a),b=map.get(l.b);if(!a||!b)continue;
   const reserve=c=>Math.min(1,c.energy/(c.m*.6));
   const difference=a.energy/a.m-b.energy/b.m+.35*(b.chemical[2]*reserve(a)-a.chemical[2]*reserve(b)),conductance=(1+Math.min(a.tissue[1],b.tissue[1])*3)/(1+Math.max(0,(l.strain||0))*2);
   const amount=clamp(difference*dt*3*conductance,-Math.min(b.energy,Math.max(0,a.m*2.7-a.energy)),Math.min(a.energy,Math.max(0,b.m*2.7-b.energy)));
   a.energy-=amount;b.energy+=amount;const throughput=Math.abs(amount)*2;a.throughput+=throughput;b.throughput+=throughput;if(a.team===1&&a.region!==b.region)stats.regionalTransport+=Math.abs(amount);l.flow=(l.flow||0)*.9+amount/Math.max(dt,.00001)*.1;
   if(a.team===1)stats.transport+=Math.abs(amount);
  }
  const bondKeys=new Set(links.map(l=>Math.min(l.a,l.b)*100000000+Math.max(l.a,l.b)));
  // Existing kin can join at contact; degree limit prevents a dense complete graph.
  for(const [a,b] of contacts){
   if(a.team!==b.team||a.m<4||b.m<4||a.degree>=3||b.degree>=3||a.cd>0||b.cd>0)continue;
   if(dist(a,b)>1.12*(r(a)+r(b)))continue;
   const key=Math.min(a.id,b.id)*100000000+Math.max(a.id,b.id);if(bondKeys.has(key))continue;
   if(rand()<dt*.55){bondKeys.add(key);links.push({a:a.id,b:b.id,flow:0,rest:1.04,strain:0,stress:0});a.degree++;b.degree++;if(a.team===1)stats.bonds++;}
  }
 }
 function mark(x,y,type=0){
  if(!Number.isInteger(type)||type<0||type>4||!Number.isFinite(x)||!Number.isFinite(y))return false;
  if(type>=2&&cells.filter(c=>c.team===1&&c.m>=4).length<3)return false;
  if(signals.length>=8)signals.shift();
  signals.push({x:clamp(x,0,W),y:clamp(y,0,H),type,life:18,radius:type<2?650:260});
  stats.signal++;return true;
 }
 function step(dt,input={}){
  dt=clamp(dt,0,.05);time+=dt;
  for(const q of signals)q.life-=dt;
  for(let i=signals.length-1;i>=0;i--)if(signals[i].life<=0)signals.splice(i,1);
  const own=cells.filter(c=>c.team===1&&c.m>0), core=own[0];
  if(own.length>=3)colonyEstablished=true;
  relaySignals(dt);
  const nearby=spatial(cells),nutrients=spatial(food),byId=new Map(cells.map(c=>[c.id,c])),adj=new Map(),cellScratch=[],foodScratch=[];
  const smooth=1-Math.exp(-dt*3.5),physK=1-Math.exp(-dt/22),ecoK=1-Math.exp(-dt/18),tissueK=1-Math.exp(-dt/9);
  for(const l of links){for(const id of [l.a,l.b]){if(!adj.has(id))adj.set(id,[]);adj.get(id).push(l)}}
  for(const c of cells){
   if(c.m<=0)continue;
   c.age+=dt;c.cd=Math.max(0,c.cd-dt);c.damage=Math.max(0,c.damage-dt*3);
   let ax=0,ay=0,threat=c.damage; const steer=(x,y,k)=>{let dx=x-c.x,dy=y-c.y,d=Math.sqrt(dx*dx+dy*dy);if(d>2){ax+=dx/d*k;ay+=dy/d*k}};
   if(c===core&&own.length<3&&input.target)steer(input.target.x,input.target.y,1.8);
   else {
    let best=null,score=0;
    for(const p of nutrients(c,340,foodScratch)){if(p.mass<=0)continue;const d2=(p.x-c.x)**2+(p.y-c.y)**2;if(d2>115600)continue;let d=Math.sqrt(d2);let v=(1+c.traits[p.type]*2)/(d+25);if(v>score){best=p;score=v}}
    if(best)steer(best.x,best.y,.9*(1-.65*c.niche[0])*(1+c.chemical[0]*1.3)*(1-c.chemical[1]*.65)*(1-.75*illumination(c)*c.traits[0]));
    else {ax=Math.cos(c.phase+time*.33)*.45;ay=Math.sin(c.phase+time*.31)*.45}
    for(const o of nearby(c,200,cellScratch)){
     if(o===c||o.m<=0||o.team===c.team)continue;const d=dist(c,o);if(d>200)continue;
     if(o.m>c.m*1.15&&o.traits[1]>.22)threat=Math.max(threat,1-d/200);
     if(o.m>c.m*1.45&&c.niche[1]>.15&&c.traits[1]>.22)steer(o.x,o.y,1.3*c.niche[1]);
     else if(o.m>c.m*1.35&&o.traits[1]>.22)steer(o.x,o.y,-1.7*(1+c.chemical[1]*.65));
     else if(c.traits[1]>.34&&c.m>o.m*1.25&&c.energy<c.m*1.95)steer(o.x,o.y,1.5*c.traits[1]*(1-c.energy/(c.m*2.7)));
    }
    if(c.team===1){
     for(const q of signals){if(q.type>=2)continue;let d=dist(c,q);if(d<650)steer(q.x,q.y,(q.type===0?2.3:-2.7)*q.life/18*(1-d/750))}
     ax+=c.relay[0]*2.1;ay+=c.relay[1]*2.1;
    }
    if(c.traits[0]>.28){let l=lights.reduce((a,b)=>dist(c,a)/a.r<dist(c,b)/b.r?a:b);steer(l.x,l.y,c.traits[0]*(.8+1.6*illumination(c))*(1-.6*c.chemical[0]))}
   }
   for(const l of adj.get(c.id)||[]){let other=byId.get(l.a===c.id?l.b:l.a);
    if(other&&other.m>0){let d=dist(c,other),rest=(r(c)+r(other))*(l.rest||1.04);if(d>rest)steer(other.x,other.y,Math.min(2.4,(d-rest)/40));}}
   const speed=100*(1-.55*c.resting-.22*c.niche[0])*(1-.45*c.chemical[1])*(1-.38*c.traits[2])*(1+.35*c.adapt[1]-.22*c.roles[0]-.18*c.tissue[0]-.12*c.tissue[1])/Math.pow(c.m/22,.22);
   const a=Math.sqrt(ax*ax+ay*ay);if(a>1){ax/=a;ay/=a}
   c.vx+=(ax*speed-c.vx)*smooth;c.vy+=(ay*speed-c.vy)*smooth;
   const movement=Math.sqrt(c.vx*c.vx+c.vy*c.vy);if(movement>3)c.heading=Math.atan2(c.vy,c.vx);
   c.x=clamp(c.x+c.vx*dt,r(c),W-r(c));c.y=clamp(c.y+c.vy*dt,r(c),H-r(c));
   let light=illumination(c);
   physiology(c,dt,light,movement,physK);
   ecologyTraits(c,dt,light,movement,ecoK);
   specialize(c,dt,light,threat,tissueK);
   c.energy=Math.min(c.m*2.7,c.energy+dt*(light*c.traits[0]*(7.2+3*c.roles[0]+2*c.tissue[0])-(.43+c.m*.009)*(1-.75*c.resting)-movement*.011*(1-.2*c.adapt[1])-c.roles[2]*.12-c.niche[0]*.15-.28*c.chemical[0]-.48*c.chemical[1]-.12*c.chemical[2]));
   if(c.team===1){stats.travel+=movement*dt;stats.light+=light*dt}
   if(c.energy<0){c.energy=0;c.m=Math.max(0,c.m-dt*.48)}
   solarGrowth(c,dt,light);
   for(const p of nutrients(c,90,foodScratch)){if(p.mass>0&&dist(c,p)<r(c)+3){consume(c,p);p.mass=0}}
   filterFeed(c,dt,nutrients,foodScratch);
  }
  for(let i=food.length-1;i>=0;i--)if(food[i].mass<=0)food.splice(i,1);
  const contacts=pairs(150);
  for(const [a,b] of contacts){
   if(a.m<=0||b.m<=0)continue;
   let dx=b.x-a.x,dy=b.y-a.y,d=Math.sqrt(dx*dx+dy*dy)||.01,over=r(a)+r(b)-d;
   if(over<=0)continue;
   let big=a.m>b.m?a:b,small=big===a?b:a;
   if(big.team!==small.team&&big.m>small.m*1.3&&big.traits[1]>.27&&big.energy<big.m*2.35){
    let bite=Math.min(small.m,dt*(1.6+big.traits[1]*6+big.roles[1]*3)*(1-small.traits[2]*.42-small.roles[2]*.22-small.tissue[2]*.22)*(1-.45*small.chemical[1]));
    const consumed=bite*(small.host===big.id?.55:1)*(.35+.65*(1-big.energy/(big.m*2.7)));small.m-=consumed;small.damage=1;big.experience[1]=clamp(big.experience[1]+bite*.008,0,1);big.m=Math.min(180,big.m+consumed*.65);big.energy=Math.min(big.m*2.7,big.energy+consumed*3);
    big.traits[1]=clamp(big.traits[1]+bite*.009,0,1);
    if(small.m<4){if(big.team===1)stats.kills++;small.m=0}
   }
   let force=over*.45;a.x-=dx/d*force;b.x+=dx/d*force;a.y-=dy/d*force;b.y+=dy/d*force;
  }
  relations(dt,contacts);
  for(const c of cells.slice()){
   if(c.m<4){if(c.m>0)pellet(c.x,c.y,1,Math.max(1,c.m));c.m=0}
   else if(c.m>57&&c.energy>45&&c.cd<=0){
    // Mature colonies reproduce locally; solitary player cells retain manual division.
    const enabled=c.team!==1||colonyEstablished;
    if(enabled&&c.energy>=c.m*1.15&&c.degree<3&&cells.length<MAX_CELLS){c.growth+=dt*(.12+.15*c.signalStrength+.08*c.roles[0]+ .13*c.tissue[3]+.45*c.chemical[2]);if(c.growth>=1){const child=split(c);if(child){c.growth=0;if(c.team===1)stats.autoBirths++}else c.growth=.7}}
   }else c.growth=Math.max(0,c.growth-dt*.1);
  }
  for(let i=cells.length-1;i>=0;i--)if(cells[i].m<=0){const record=lineages.get(cells[i].id);if(record)record.dead=time;cells.splice(i,1)}
  const ids=new Set(cells.map(c=>c.id)),seen=new Set();
  for(let i=links.length-1;i>=0;i--){let l=links[i],key=Math.min(l.a,l.b)*100000000+Math.max(l.a,l.b);if(l.a===l.b||!ids.has(l.a)||!ids.has(l.b)||seen.has(key))links.splice(i,1);else seen.add(key)}
  mechanics(dt);
  network(dt,contacts);
  if(time>=nextTopology){topology();functionalRegions();nextTopology=time+.25;}
  const replenish=Math.min(55,Math.max(0,(Math.min(850,560+cells.length*.65)-food.length)*.13));
  for(let n=replenish*dt;n>0;n--){if(rand()<Math.min(1,n))renew()}
  for(const c of cells){c.x=clamp(c.x,r(c),W-r(c));c.y=clamp(c.y,r(c),H-r(c))}
  // No spontaneous replacement of extinct populations. Local reproduction drives competition.
  if(time>=nextCensus){history.push({time,populations:census()});if(history.length>300)history.shift();nextCensus=time+5;}
 }
 cell(W/2,H/2,1,22,[.12,.12,.12],46);
 for(let i=0;i<60;i++){let x,y;do{x=rand()*W;y=rand()*H}while((x-W/2)**2+(y-H/2)**2<210**2);cell(x,y,2+i%8,12+rand()*30,[rand()*.5,rand()*.45,rand()*.4],35);}
 for(let i=0;i<650;i++)pellet();
 for(let i=0;i<48;i++)pellet(W/2+(rand()-.5)*330,H/2+(rand()-.5)*330,i%3);
 return {W,H,cells,food,signals,links,lights,stats,r,cell,split,canFuse,fuse,mark,step,consume,illumination,network,physiology,topology,mechanics,growthAngle,ecologyTraits,filterFeed,relations,census,lineages,history,relaySignals,spatial,MAX_CELLS,specialize,solarGrowth,functionalRegions,get regions(){return regions},get colonyEstablished(){return colonyEstablished},get nutrientRandomState(){return s},get time(){return time}};
}
if(typeof module!=='undefined')module.exports={createWorld};
