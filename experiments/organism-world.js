/* MORPHOTAXIS: independent organisms, never a simulation of their internal parts.
 * Each living body has exactly one position, velocity, collision radius, energy
 * reserve and fixed-length functional vectors, regardless of evolutionary stage.
 * Stages coexist; evolution mutates one body in place. No cell/tissue graph. */
(function(root){
"use strict";
// Shared membrane/organ allocation: adaptation to one nutrient has an
// opportunity cost. No permanent class or purchasable upgrade is assigned.
const DIET_BUDGET=1.60;
const SPECIALIZATIONS=Object.freeze([
 Object.freeze({id:'generalist',name:'Универсал',hint:'Питание и поведение постепенно определяют специализацию.'}),
 Object.freeze({id:'grazer',name:'Растительноядный',hint:'Растительная пища развивает фототрофные структуры; поиск света становится выгоднее.'}),
 Object.freeze({id:'phototroph',name:'Фототроф',hint:'Использует свет для получения энергии и роста без поглощения частиц.'}),
 Object.freeze({id:'scavenger',name:'Падальщик',hint:'Питание мёртвой органикой развивает челюсти, но само по себе не обучает паразитизму.'}),
 Object.freeze({id:'predator',name:'Хищник',hint:'Живые укусы развивают добычу биомассы из более мелких организмов.'}),
 Object.freeze({id:'mineral',name:'Минерализатор',hint:'Минералы укрепляют защиту, но увеличивают сопротивление движению.'}),
 Object.freeze({id:'filter',name:'Фильтратор',hint:'Медленное движение и фактическая фильтрация расширяют радиус питания.'}),
 Object.freeze({id:'parasite',name:'Паразит',hint:'Контакт с крупным хозяином и отбор его энергии формируют паразитизм.'}),
 Object.freeze({id:'symbiont',name:'Симбионт',hint:'Обмен энергией с совместимым видом формирует взаимовыгодную связь.'}),
 Object.freeze({id:'dormant',name:'Энергосберегающий',hint:'Покой при голодании снижает расход энергии.'})
]);
function balanceDiet(values,preferred=-1){
 const total=values[0]+values[1]+values[2];if(total<=DIET_BUDGET)return values;
 if(preferred<0){const k=DIET_BUDGET/total;for(let i=0;i<3;i++)values[i]*=k}
 else{const rest=total-values[preferred],k=(DIET_BUDGET-values[preferred])/rest;for(let i=0;i<3;i++)if(i!==preferred)values[i]*=k}
 return values;
}
function specialization(c){
 if(!c)return {...SPECIALIZATIONS[0],strength:0,secondary:[]};
 const [green,meat,mineral]=c.traits,[filter,parasite,symbiosis,rest]=c.niche,[sun,prey,host,sieve,exchange,carrion,graze]=c.practice;
 const scores=[green*(.4+.6*graze)*(1-.35*sun),green*(.40+.60*sun)*(1-.20*graze),meat*(.4+.6*carrion)*(1-.60*prey),meat*(.40+.60*prey)*(1-.20*carrion),mineral,filter*(.45+.55*sieve),parasite*(.45+.55*host),symbiosis*(.45+.55*exchange),rest];
 if(sun<.12)scores[1]=0;else if(graze<.05)scores[0]=0;if(prey<.08)scores[3]=0;else if(carrion<.05)scores[2]=0;if(host<.05)scores[6]=0;if(sieve<.05)scores[5]=0;if(exchange<.05)scores[7]=0;
 // Filtration, exchange and dormancy are supporting strategies, not
 // alternatives to the nutrient allocation that determines anatomy.
 const primary=[0,1,2,3,4,6],support=[5,7,8];let best=-1,strength=.34;
 for(const i of primary)if(scores[i]>strength){best=i;strength=scores[i]}
 const secondary=support.filter(i=>scores[i]>.40).sort((a,b)=>scores[b]-scores[a]).map(i=>SPECIALIZATIONS[i+1]);
 if(best<0)for(const i of support)if(scores[i]>strength){best=i;strength=scores[i]}
 const role=SPECIALIZATIONS[best+1];return {...role,strength:best<0?0:strength,secondary:secondary.filter(v=>v.id!==role.id)};
}
// Differentiated digestive structures improve matched nutrition rather than
// making every large body a universally better consumer.
function feedingYield(c,type){
 const maturity=c.stage/3,match=c.traits[type],fit=1+maturity*(.6*match-.35*(1-match));
 return {mass:.82*(1+maturity*(.20*match-.16*(1-match))),energy:[4.6,6.8,1.3][type]*fit};
}
const STAGES=Object.freeze([
 Object.freeze({name:"Клетка",minimum:4,evolve:55,capacity:90,reproduce:39}),
 Object.freeze({name:"Колониальный организм",minimum:55,evolve:150,capacity:230,reproduce:120}),
 Object.freeze({name:"Тканевый организм",minimum:150,evolve:360,capacity:500,reproduce:310}),
 Object.freeze({name:"Органное существо",minimum:360,evolve:null,capacity:900,reproduce:740})
]);
function createOrganismWorld(seed=42,options={}){
 let s=seed>>>0,id=0,time=0,nextCensus=0,playerId=null;
 const rand=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const W=2600,H=1800,MAX_ORGANISMS=120,organisms=[],food=[],signals=[],history=[],lineages=new Map();
 const lights=[{x:500,y:420,r:480},{x:2050,y:1250,r:520},{x:1650,y:280,r:300},{x:1300,y:900,r:240}];
 // A colony is a population of separate living organisms, not the anatomy of one.
 const collective={active:false,enteredAt:null,supercolony:false,stable:0,establishedAt:null,lastSample:0};
 // Communication links connect only living, separate organisms. They are
 // sampled twice a second, not simulated as internal cells or particles.
 const coordination={lastSample:0,links:[],groups:[],waves:[],impulses:0,transfers:0,shared:0,spent:0};
 const COLONY_RULES=Object.freeze({reserve:8,minMembers:6,groupRadius:260,separation:600,hold:30});
 const ownMembers=()=>organisms.filter(c=>c.team===1&&c.m>=4);
 const stats={eaten:[0,0,0],kills:0,divisions:0,fusions:0,filtered:0,stolen:0,exchanged:0,solar:0,resting:0,signal:0,solarGrowth:0,evolutions:0,ownEvolutions:0,autoBirths:0};
 const ledger={foodMass:0,foodEnergy:0,solarEnergy:0,solarMass:0,metabolism:0,growthEnergy:0,starvation:0,predationWaste:0,predationEnergy:0,overflow:0,detritusMass:0,detritusEnergy:0};
 const r=c=>4.1*Math.sqrt(Math.max(0,c.m)),capacity=c=>STAGES[c.stage].capacity;
 // Each light zone has a finite incident flux. Allocation depends on the
 // illuminated surface and phototrophic anatomy, not on team or stage.
 const lightCapacity=l=>8*(l.r/240)**2;
 const lightDemand=lights.map(()=>0);
 function lightSource(c){let best=0,index=-1;for(let i=0;i<lights.length;i++){const l=lights[i];if(Math.abs(c.x-l.x)>l.r||Math.abs(c.y-l.y)>l.r)continue;const v=1-dist(c,l)/l.r;if(v>best){best=v;index=i}}return {raw:best,index}}
 function sampleLight(){lightDemand.fill(0);for(const c of organisms){if(c.m<4)continue;const q=lightSource(c);if(q.index>=0)lightDemand[q.index]+=q.raw*Math.sqrt(c.m/22)*c.traits[0]}}
 function illumination(c){return lightSource(c).raw}
 function lightShare(index){return Math.min(1,lightCapacity(lights[index])/Math.max(.00001,lightDemand[index]))}
 function lightAccess(c){const q=lightSource(c),share=q.index<0?1:lightShare(q.index);return {raw:q.raw,effective:q.raw*share,share}}
 function lightZones(){return lights.map((l,i)=>({x:l.x,y:l.y,r:l.r,share:lightShare(i)}))}

 function confine(c){const radius=r(c);c.x=clamp(c.x,radius,W-radius);c.y=clamp(c.y,radius,H-radius)}
 function spawn(x,y,team=2,m=22,traits=[.12,.12,.12],energy=32,stage=0){
  if(organisms.length>=MAX_ORGANISMS||!Number.isInteger(stage)||!STAGES[stage]||!Number.isFinite(m)||m<4||m>STAGES[stage].capacity||!Number.isFinite(energy)||energy<0||energy>m*2.7)return null;
  traits=balanceDiet(traits.slice());
  const c={id:++id,x,y,team,m,energy,stage,adultStage:team===1?3:Math.min(3,stage+(id%4===0?1:0)),vx:0,vy:0,heading:rand()*Math.PI*2,phase:rand()*Math.PI*2,age:0,cd:0,damage:0,traits:traits.slice(),genome:[...traits,.12,.12,.12,.12],adapt:[0,0,0,0],roles:[0,0,0],tissue:[0,0,0,0],niche:[0,0,0,0],experience:[0,0,0,0],practice:[0,0,0,0,0,0,0],neural:0,networkExperience:0,pulseUntil:0,relay:[0,0,0],alarm:0,intake:[0,0,0],chemical:[0,0,0],resting:0,filterClock:0,host:0,partner:0,founder:id,founders:[id],generation:0,parent:0,evolutionTime:0,growth:0,degree:0};
  confine(c);organisms.push(c);lineages.set(c.id,{id:c.id,parent:0,founder:c.id,team,generation:0,born:time,dead:null,stage});
  if(team===1&&playerId===null)playerId=c.id;
  return c;
 }
 const player=()=>organisms.find(c=>c.id===playerId&&c.m>=4)||(collective.active?ownMembers().reduce((a,c)=>!a||c.m>a.m?c:a,null):null);
 function canEnterCollective(){const members=ownMembers();return !collective.active&&!!player()&&members.length>=2&&members.some(c=>c.stage>=1)}
 function enterCollective(){if(!canEnterCollective())return false;collective.active=true;collective.enteredAt=time;collective.lastSample=time;coordination.lastSample=time;return true}
 function canPulse(){return collective.active&&ownMembers().some(c=>c.stage>=2)}
 function pulse(x,y){
  if(!canPulse()||!Number.isFinite(x)||!Number.isFinite(y))return false;
  const candidates=ownMembers().filter(c=>c.stage>=2&&dist(c,{x,y})<=180&&c.pulseUntil<=time&&c.energy>=Math.max(3,c.m*.025)+c.m*.40);
  candidates.sort((a,b)=>dist(a,{x,y})-dist(b,{x,y})||a.id-b.id);
  const c=candidates[0];if(!c)return false;
  const cost=Math.max(3,c.m*.025);c.energy-=cost;ledger.metabolism+=cost;coordination.spent+=cost;
  c.neural=clamp(c.neural+.16,0,1);c.pulseUntil=time+3;coordination.impulses++;
  coordination.waves.push({id:c.id,x:c.x,y:c.y,born:time,until:time+3,received:[c.id]});
  if(coordination.waves.length>8)coordination.waves.shift();
  return true;
 }
 function updateCoordination(){
  if(!collective.active||time-coordination.lastSample<.5)return;
  const dt=time-coordination.lastSample;coordination.lastSample=time;
  const members=ownMembers(),adj=new Map(members.map(c=>[c.id,[]]));
  const links=[];for(let i=0;i<members.length;i++)for(let j=i+1;j<members.length;j++){
   const a=members[i],b=members[j];
   if(dist(a,b)>Math.min(260,r(a)+r(b)+100))continue;
   adj.get(a.id).push(b);adj.get(b.id).push(a);links.push([a.id,b.id]);
  }
  // An impulse travels one physical link per sample, cannot jump territory,
  // and expires. Every receiving organism pays for electrical activity.
  coordination.waves=coordination.waves.filter(w=>w.until>time);
  for(const wave of coordination.waves){
   const seen=new Set(wave.received),next=[];
   for(const id of wave.received)for(const c of adj.get(id)||[]){
    if(seen.has(c.id))continue;seen.add(c.id);
    const cost=Math.max(.15,c.m*.002);
    if(c.energy<cost+c.m*.20)continue;
    c.energy-=cost;ledger.metabolism+=cost;coordination.spent+=cost;
    c.pulseUntil=Math.max(c.pulseUntil,time+2);next.push(c.id);
   }
   wave.received.push(...next);
  }
  const pending=new Set(members),groups=[];
  while(pending.size){
   const root=pending.values().next().value,group=[root];pending.delete(root);
   for(let i=0;i<group.length;i++)for(const c of adj.get(group[i].id))if(pending.delete(c))group.push(c);
   for(const c of group){
    const connected=adj.get(c.id).length>0;
    c.networkExperience=clamp(c.networkExperience+dt*(connected?.035:-.02),0,1);
    c.neural=Math.max(0,c.neural-dt*.002);
   }
   // The centre is acquired through repeated stimulation of a mature body.
   // Isolated bodies never become a remote-control hub.
   const hubs=group.filter(c=>c.stage>=2&&c.neural>=.25&&c.energy>=c.m*.45&&adj.get(c.id).length>=2).sort((a,b)=>b.neural-a.neural||a.id-b.id);
   const hub=hubs[0]||null,distributed=!hub&&group.length>=2&&group.some(c=>c.networkExperience>.20);
   const mode=hub?'central':distributed?'distributed':'decentralized';
   const senders=new Map(group.map(c=>[c.id,{chemical:c.chemical.slice(),alarm:c.alarm,ratio:c.energy/c.m}]));
   // Signals reach an adjacent body through its own neighbors; a central
   // centre integrates the local observations and relays the result.
   // This is a physiological response, never a commanded destination.
   let integrated=[0,0,0],danger=0;
   if(hub){
    for(const c of group){const p=senders.get(c.id);for(let i=0;i<3;i++)integrated[i]=Math.max(integrated[i],p.chemical[i]);danger=Math.max(danger,p.alarm)}
    const cost=dt*(.15+.04*(group.length-1));
    if(hub.energy>=cost){hub.energy-=cost;ledger.metabolism+=cost;coordination.spent+=cost}
   }
   for(const c of group){
    const neighbors=adj.get(c.id);let values=[0,0,0],alert=0;
    if(hub){values=integrated;alert=danger}
    else if(distributed){for(const n of neighbors){const p=senders.get(n.id);for(let i=0;i<3;i++)values[i]=Math.max(values[i],p.chemical[i]);alert=Math.max(alert,p.alarm)}}
    const strength=hub?.32:distributed?.20*c.networkExperience:0;
    for(let i=0;i<3;i++)c.relay[i]=clamp(values[i]*strength,0,.32);
    c.relay[1]=Math.max(c.relay[1],alert*strength);
    if(c.pulseUntil>time)c.relay[1]=Math.max(c.relay[1],.75);
   }
   // Distributed organisms share a small surplus with hungry neighbors.
   // No energy is created; one central failure cannot disable these links.
   if(distributed)for(const a of group)for(const b of adj.get(a.id)){
    if(a.id>=b.id)continue;
    const donor=a.energy/a.m>b.energy/b.m?a:b,receiver=donor===a?b:a;
    if(donor.energy<donor.m*1.65||receiver.energy>receiver.m*.95)continue;
    const amount=Math.max(0,Math.min(dt*.65,donor.energy-donor.m*1.65,receiver.m*.95-receiver.energy));
    if(amount>0){donor.energy-=amount;receiver.energy+=amount;coordination.shared+=amount;coordination.transfers++}
   }
   groups.push({ids:group.map(c=>c.id),mode,hub:hub?.id??null});
  }
  coordination.links=links;coordination.groups=groups;
 }
 function coordinationStatus(){
  const counts={decentralized:0,distributed:0,central:0},live=new Set(ownMembers().map(c=>c.id)),covered=new Set();
  for(const g of coordination.groups){for(const id of g.ids)if(live.has(id)){counts[g.hub!==null&&!live.has(g.hub)?'distributed':g.mode]++;covered.add(id)}}
  counts.decentralized+=live.size-covered.size;
  const order=['central','distributed','decentralized'].sort((a,b)=>counts[b]-counts[a]);
  const mode=counts[order[0]]?order[0]:'decentralized';
  return {mode,counts,groups:coordination.groups,links:coordination.links,impulses:coordination.impulses,transfers:coordination.transfers,shared:coordination.shared,spent:coordination.spent};
 }
 function colonyStatus(){
  const members=ownMembers(),groups=[],remaining=new Set(members);
  let mass=0,energy=0,highest=0;const traits=Array(7).fill(0);
  for(const c of members){mass+=c.m;energy+=c.energy;highest=Math.max(highest,c.stage);for(let i=0;i<7;i++)traits[i]+=(i<3?c.traits[i]:c.niche[i-3])*c.m}
  // Spatial connectivity is evaluated on actual separate bodies. No internal
  // tissue simulation and no new particles are spawned for a colony.
  while(remaining.size){
   const group=[remaining.values().next().value];remaining.delete(group[0]);
   for(let i=0;i<group.length;i++)for(const c of remaining){if(dist(group[i],c)<=COLONY_RULES.groupRadius){group.push(c);remaining.delete(c)}}
   const count=group.length,x=group.reduce((v,c)=>v+c.x,0)/count,y=group.reduce((v,c)=>v+c.y,0)/count,m=group.reduce((v,c)=>v+c.m,0),e=group.reduce((v,c)=>v+c.energy,0);
   const radius=group.reduce((v,c)=>Math.max(v,Math.hypot(c.x-x,c.y-y)+r(c)),0);
   groups.push({count,x,y,radius,mass:m,energy:e,viable:count>=2&&e>=m*.85,ids:group.map(c=>c.id)});
  }
  const viable=groups.filter(g=>g.viable);let separation=0;
  for(let i=0;i<viable.length;i++)for(let j=i+1;j<viable.length;j++)separation=Math.max(separation,dist(viable[i],viable[j]));
  const separated=separation>=COLONY_RULES.separation;
  return {count:members.length,mass,energy,highest,traits:traits.map(v=>mass?v/mass:0),groups,viableGroups:viable.length,separation,ready:members.length>=COLONY_RULES.minMembers&&separated,stable:collective.stable,supercolony:collective.supercolony};
 }
 function updateCollective(){if(!collective.active||time-collective.lastSample<.5)return;const dt=time-collective.lastSample;collective.lastSample=time;const status=colonyStatus();collective.stable=status.ready?Math.min(COLONY_RULES.hold,collective.stable+dt):0;collective.supercolony=collective.stable>=COLONY_RULES.hold;if(collective.supercolony&&collective.establishedAt===null)collective.establishedAt=time}

 function pellet(x=rand()*W,y=rand()*H,type=Math.floor(rand()*3),mass=1.5+rand()*2){food.push({x,y,type,mass,phase:rand()*6.28})}
 function renew(){
  const type=Math.floor(rand()*3);
  if(type===0&&rand()<.72){const l=lights[Math.floor(rand()*lights.length)],a=rand()*Math.PI*2,d=Math.sqrt(rand())*l.r;pellet(clamp(l.x+Math.cos(a)*d,0,W),clamp(l.y+Math.sin(a)*d,0,H),0)}
  else if(type===2&&rand()<.65){const x=rand()<.5?W*.18:W*.83;pellet(clamp(x+(rand()-.5)*W*.25,0,W),rand()*H,2)}
  else pellet(rand()*W,rand()*H,type);
 }
 function limitEnergy(c){const excess=Math.max(0,c.energy-c.m*2.7);c.energy-=excess;ledger.overflow+=excess}
 function consume(c,p,amount=p.mass){
  amount=Math.min(p.mass,amount);if(amount<=0)return;
  p.mass-=amount;c.intake[p.type]+=amount;const nutrition=feedingYield(c,p.type),potential=amount*nutrition.mass,gain=Math.min(potential,Math.max(0,capacity(c)-c.m)),energy=amount*nutrition.energy+(potential-gain)*1.5;
  c.m+=gain;c.energy+=energy;ledger.foodMass+=gain;ledger.foodEnergy+=energy;
  const scale=Math.max(1,Math.sqrt(c.m/22));
  for(let i=0;i<3;i++)c.traits[i]=clamp(c.traits[i]+(i===p.type?.034:-.009)*amount/(2*scale),0,1);
  // Carrion trains feeding anatomy, not host exploitation.
  balanceDiet(c.traits,p.type);
  if(p.type<2){const channel=p.type===1?5:6;c.practice[channel]=clamp(c.practice[channel]+amount*.05/scale,0,1)}
  if(c.team===1)stats.eaten[p.type]+=amount;
  limitEnergy(c);
 }
 // An evolutionary boundary is a change to an individual, not a population event.
 // A fixed functional vector survives; no children, member IDs or internal bodies.
 function evolve(c,dt){
  if(!organisms.includes(c)||!Number.isFinite(dt)||dt<=0)return false;
  const threshold=STAGES[c.stage].evolve;
  // Ordinary species have a stable mature body plan; not every creature must become an organ-stage giant.
  if(threshold===null||c.stage>=c.adultStage)return false;
  if(c.m<threshold||c.energy<c.m*1.1){c.evolutionTime=0;return false}
  c.evolutionTime+=dt;if(c.evolutionTime<3)return false;
  c.stage++;c.evolutionTime=0;const record=lineages.get(c.id);record.stage=c.stage;
  stats.evolutions++;if(c.id===playerId)stats.ownEvolutions++;
  return true;
 }
 function canSplit(c){
  if(!c||!organisms.includes(c)||c.m<STAGES[c.stage].reproduce||c.energy<Math.max(24,c.m*1.1)||c.cd>0||organisms.length>=MAX_ORGANISMS)return false;
  // Leave a small reproductive opportunity for the player's lineage. This
  // is a safety allocation within the existing world budget, not extra bodies.
  if(c.team!==1&&organisms.length>=MAX_ORGANISMS-COLONY_RULES.reserve&&organisms.length>=MAX_ORGANISMS-Math.max(0,COLONY_RULES.reserve-ownMembers().length))return false;
  return true;
 }
 function split(c,angle=c.heading+Math.PI/2){
  if(!canSplit(c))return null;
  const m=c.m/2,energy=c.energy/2,d=4.1*Math.sqrt(m)*1.05;
  const n=spawn(c.x+Math.cos(angle)*d,c.y+Math.sin(angle)*d,c.team,m,c.traits,energy,c.stage);
  if(!n)return null;
  c.m=m;c.energy=energy;c.x-=Math.cos(angle)*d;c.y-=Math.sin(angle)*d;confine(c);
  n.adultStage=c.adultStage;c.cd=n.cd=10;c.evolutionTime=n.evolutionTime=0;c.growth=0;n.parent=c.id;n.founder=c.founder;n.founders=c.founders.slice();n.generation=c.generation+1;
  for(const key of ['adapt','roles','tissue','niche','experience'])n[key]=c[key].slice();
  n.practice=c.practice.map(v=>v*.65);n.neural=c.neural*.45;n.networkExperience=c.networkExperience*.65;
  const expressed=[...c.traits,...c.niche];n.genome=c.genome.map((v,i)=>clamp(v*.6+expressed[i]*.4+(rand()-.5)*.045,0,1));
  n.traits=balanceDiet(n.traits.map((v,i)=>v*.8+n.genome[i]*.2));n.niche=n.niche.map((v,i)=>v*.8+n.genome[i+3]*.2);
  Object.assign(lineages.get(n.id),{parent:c.id,founder:c.founder,generation:n.generation});
  if(c.team===1)stats.divisions++;return n;
 }
 function canFuse(a,b){return !!a&&!!b&&a!==b&&organisms.includes(a)&&organisms.includes(b)&&a.m>=4&&b.m>=4&&a.team===b.team&&a.stage===b.stage&&a.cd<=0&&b.cd<=0&&a.m+b.m<=capacity(a)&&dist(a,b)<=r(a)+r(b)+7}
 function fuse(a,b){
  if(!canFuse(a,b))return false;
  if(b.id===playerId)[a,b]=[b,a]; // controlled identity always survives
  const m=a.m+b.m,wa=a.m/m,wb=b.m/m;
  for(const key of ['x','y','vx','vy'])a[key]=a[key]*wa+b[key]*wb;
  for(const key of ['traits','adapt','roles','niche','experience','genome','tissue','chemical','practice'])a[key]=a[key].map((v,i)=>v*wa+b[key][i]*wb);
  a.neural=a.neural*wa+b.neural*wb;a.networkExperience=a.networkExperience*wa+b.networkExperience*wb;
  a.intake=a.intake.map((v,i)=>v+b.intake[i]);a.m=m;a.energy+=b.energy;a.adultStage=Math.max(a.adultStage,b.adultStage);a.cd=5;a.evolutionTime=0;confine(a);
  a.founders=[...new Set([...a.founders,...b.founders])];a.generation=Math.max(a.generation,b.generation);
  Object.assign(lineages.get(a.id),{founders:a.founders.slice(),generation:a.generation});
  Object.assign(lineages.get(b.id),{dead:time,mergedInto:a.id});organisms.splice(organisms.indexOf(b),1);b.m=b.energy=0;
  for(const c of organisms){if(c.host===b.id)c.host=0;if(c.partner===b.id)c.partner=0}
  if(a.team===1)stats.fusions++;return true;
 }
 function mark(x,y,type=0){
  if(!Number.isInteger(type)||type<0||type>4||!Number.isFinite(x)||!Number.isFinite(y)||(type>=2&&!(collective.active?ownMembers().some(c=>c.stage>=1):player()?.stage>=1)))return false;
  x=clamp(x,0,W);y=clamp(y,0,H);const persistent=collective.active;
  if(persistent){const existing=signals.find(q=>q.persistent&&q.type===type&&Math.hypot(q.x-x,q.y-y)<25);if(existing){existing.x=x;existing.y=y;existing.life=18;signals.splice(signals.indexOf(existing),1);signals.push(existing);stats.signal++;return true}}
  if(signals.length>=8)signals.shift();signals.push({x,y,type,life:18,radius:type<2?650:260,persistent});stats.signal++;return true;
 }
 // Relocate or erase one existing field without disturbing other territories.
 function moveMarker(marker,x,y){
  if(!collective.active||!marker?.persistent||!signals.includes(marker)||!Number.isFinite(x)||!Number.isFinite(y))return false;
  marker.x=clamp(x,0,W);marker.y=clamp(y,0,H);stats.signal++;return true;
 }
 function removeMarker(marker){const i=signals.indexOf(marker);if(!collective.active||i<0)return false;signals.splice(i,1);return true}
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
 function ecologyTraits(c,dt,light,speed,k=1-Math.exp(-dt/18)){
  const slow=1-clamp(speed/(55/Math.pow(c.m/22,.22)),0,1), hungry=1-clamp(c.energy/(c.m*1.6),0,1);
  const organic=c.traits[0]+c.traits[1];
  for(let i=0;i<4;i++){const v=c.niche[i],target=clamp(c.experience[i]*.88+c.genome[i+3]*.12,0,1);c.niche[i]=clamp(v+(target-v)*k,0,1)}
  c.experience[0]=clamp(c.experience[0]+dt*(slow*.055*(.45+organic*.35)-.009),0,1);
  c.experience[1]=clamp(c.experience[1]-dt*.008,0,1);
  c.experience[2]=clamp(c.experience[2]-dt*.012,0,1);
  c.experience[3]=clamp(c.experience[3]+dt*(slow*hungry*.11-.008),0,1);
  c.resting=slow*hungry*c.niche[3];
  if(light>.4&&c.traits[0]>.24){c.traits[0]=clamp(c.traits[0]+dt*.006*light*(1-c.traits[0]),0,1);balanceDiet(c.traits,0)}
  for(let i=0;i<c.practice.length;i++)c.practice[i]=Math.max(0,c.practice[i]-dt*.004);
  if(c.team===1){stats.resting+=dt*c.resting;stats.solar+=dt*light*c.traits[0]*(5.5+3*c.roles[0])}
 }
 function relations(dt,contacts) {
  const byId=new Map(organisms.filter(c=>c.m>=4).map(c=>[c.id,c]));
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
     small.practice[2]=clamp(small.practice[2]+amount*.08/Math.max(1,Math.sqrt(small.m/22)),0,1);
     if(small.team===1)stats.stolen+=amount;
    }
   }else if(d<contact+8&&a.traits[1]<.35&&b.traits[1]<.35&&Math.abs(a.traits[0]-b.traits[0])+Math.abs(a.traits[2]-b.traits[2])>.25){
    for(const c of [a,b])c.experience[2]=clamp(c.experience[2]+dt*.11,0,1);
    if(a.niche[2]+b.niche[2]>.18){
     const donor=a.energy/a.m>b.energy/b.m?a:b,receiver=donor===a?b:a;
     const amount=Math.min(donor.energy,Math.max(0,receiver.m*2.7-receiver.energy),Math.max(0,donor.energy/donor.m-receiver.energy/receiver.m)*dt*1.6);
     donor.energy-=amount;receiver.energy+=amount;a.partner=b.id;b.partner=a.id;
     for(const c of [a,b])c.practice[4]=clamp(c.practice[4]+amount*.12/Math.max(1,Math.sqrt(c.m/22)),0,1);
     if(a.team===1||b.team===1)stats.exchanged+=amount;
    }
   }
  }
  for(const c of byId.values()){if(!c.host)continue;const host=byId.get(c.host);if(!host||dist(c,host)>r(c)+r(host)+35)c.host=0}
 }
 function physiology(c,dt,light,speed,threat,k=1-Math.exp(-dt/22),f=1-Math.exp(-dt/9)){
  const a=c.adapt,t=c.tissue,q=c.roles;
  const target=[light,clamp(speed/100,0,1),threat,c.stage/3];
  for(let i=0;i<4;i++)a[i]+=(target[i]-a[i])*k;
  const roles=[c.traits[0]*(.4+.6*a[0]),c.traits[1]*(.5+.5*a[1]),c.traits[2]*(.45+.35*a[2]+.2*a[3])];
  for(let i=0;i<3;i++)q[i]+=(roles[i]-q[i])*k;
  const funcs=[light*c.traits[0],clamp(.15*c.stage+.4*c.niche[2]+.2*c.energy/(c.m*2.7),0,1),clamp(threat*.65+c.traits[2]*.2+c.chemical[1]*.55,0,1),clamp(c.energy/(c.m*2.7)+c.chemical[2]*.3,0,1)];
  for(let i=0;i<4;i++)t[i]+=(funcs[i]-t[i])*f;
 }
 function census(){
  const populations=new Map();
  for(const c of organisms){if(c.m<4)continue;let p=populations.get(c.team);if(!p){p={team:c.team,count:0,mass:0,mean:Array(7).fill(0),stages:[0,0,0,0]};populations.set(c.team,p)}p.count++;p.mass+=c.m;p.stages[c.stage]++;[...c.traits,...c.niche].forEach((v,i)=>p.mean[i]+=v*c.m)}
  return [...populations.values()].map(p=>({...p,mean:p.mean.map(v=>v/p.mass)})).sort((a,b)=>a.team-b.team);
 }
 function totals(){return {mass:organisms.reduce((v,c)=>v+c.m,0),energy:organisms.reduce((v,c)=>v+c.energy,0),bodies:organisms.length,stages:organisms.reduce((a,c)=>(a[c.stage]++,a),[0,0,0,0])}}
 function step(dt,input={}){
  if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(.05,dt);time+=dt;
  for(let i=signals.length-1;i>=0;i--){if(signals[i].persistent)continue;signals[i].life-=dt;if(signals[i].life<=0)signals.splice(i,1)}
  sampleLight();
  const core=collective.active?null:player(),near=spatial(organisms),nutrients=spatial(food),scratch=[],foodScratch=[],smooth=1-Math.exp(-dt*3.5),chemicalK=1-Math.exp(-dt*5),physK=1-Math.exp(-dt/22),tissueK=1-Math.exp(-dt/9),ecoK=1-Math.exp(-dt/18);
  for(const c of organisms){
   if(c.m<4)continue;c.age+=dt;c.cd=Math.max(0,c.cd-dt);c.damage=Math.max(0,c.damage-dt*3);
   let ax=0,ay=0,threat=c.damage;const steer=(x,y,k)=>{const dx=x-c.x,dy=y-c.y,d=Math.hypot(dx,dy);if(d>2){ax+=dx/d*k;ay+=dy/d*k}};
   const local=[0,0,0];let sx=0,sy=0;
   if(c.team===1)for(const q of signals){const d=dist(c,q);if(d>=q.radius)continue;const w=q.life/18*(1-d/q.radius);if(q.type>=2){if(c.stage>=1)local[q.type-2]+=w}else if(d>2){const k=(q.type===0?2.3:-2.7)*w;sx+=(q.x-c.x)/d*k;sy+=(q.y-c.y)/d*k}}
   if(collective.active&&c.team===1){for(let i=0;i<3;i++)local[i]=Math.max(local[i],c.relay[i]);if(c.pulseUntil>time)local[1]=Math.max(local[1],.75)}
   for(let i=0;i<3;i++)c.chemical[i]+=(clamp(local[i],0,1)-c.chemical[i])*chemicalK;
   const light=illumination(c);
   if(c===core&&input.target)steer(input.target.x,input.target.y,1.8);
   else if(c!==core||!input.manualIdle){
    // Food pheromones change the foraging decision, not just movement speed.
    // Hungry organisms prioritize the energy in a patch; well-fed organisms
    // seek biomass. Larger food patches justify a longer journey.
    let best=null,score=0;const focus=c.chemical[0],hunger=clamp(1-c.energy/Math.max(1,c.m*1.65),0,1),reach=340+r(c)*.5+180*focus;
    const yields=focus>.01?[0,1,2].map(type=>feedingYield(c,type)):null;
    for(const f of nutrients(c,reach,foodScratch)){if(f.mass<=0||Math.abs(f.x-c.x)>reach||Math.abs(f.y-c.y)>reach)continue;const d=dist(c,f);if(d>reach)continue;
     let value=1+2*c.traits[f.type];if(yields){const y=yields[f.type],utility=(1-hunger)*y.mass/.82+hunger*y.energy/4.6;value=value*(1-focus)+focus*2*utility*Math.sqrt(Math.min(16,f.mass))}
     const v=value/(d+25);if(v>score){best=f;score=v}}
    if(best)steer(best.x,best.y,.9*(1-.65*c.niche[0])*(1+c.chemical[0]*1.3)*(1-.65*c.chemical[1])*(1-.75*light*c.traits[0]));
    else {ax=Math.cos(c.phase+time*.33)*.45;ay=Math.sin(c.phase+time*.31)*.45}
    for(const o of near(c,300,scratch)){
     if(o===c||o.m<4||o.team===c.team)continue;const d=dist(c,o),range=170+r(c)+r(o);if(d>range)continue;
     if(o.m>c.m*1.15&&o.traits[1]>.22)threat=Math.max(threat,1-d/range);
     if(o.m>c.m*1.45&&c.niche[1]>.15&&c.traits[1]>.22)steer(o.x,o.y,1.3*c.niche[1]);
     else if(o.m>c.m*1.35&&o.traits[1]>.22)steer(o.x,o.y,-1.7*(1+c.chemical[1]*.65));
     else if(c.traits[1]>.34&&c.m>o.m*1.25&&c.energy<c.m*1.95)steer(o.x,o.y,1.5*c.traits[1]*(1-c.energy/(c.m*2.7)));
    }
    if(c.traits[0]>.28){const l=lights.reduce((a,b)=>dist(c,a)/a.r<dist(c,b)/b.r?a:b);steer(l.x,l.y,c.traits[0]*(.8+1.6*light)*(1-.6*c.chemical[0]))}
   }
   if(c!==core||!input.target){ax+=sx;ay+=sy}
   c.alarm=threat;
   const speed=100*(1-.55*c.resting-.22*c.niche[0])*(1-.45*c.chemical[1])*(1-.38*c.traits[2])*(1+.35*c.adapt[1]-.22*c.roles[0]-.18*c.tissue[0]-.12*c.tissue[1])/Math.pow(c.m/22,.22);
   const norm=Math.max(1,Math.hypot(ax,ay));c.vx+=(ax/norm*speed-c.vx)*smooth;c.vy+=(ay/norm*speed-c.vy)*smooth;
   const movement=Math.hypot(c.vx,c.vy);if(movement>3)c.heading=Math.atan2(c.vy,c.vx);
   c.x+=c.vx*dt;c.y+=c.vy*dt;confine(c);
   const illuminationNow=lightAccess(c).effective;physiology(c,dt,illuminationNow,movement,threat,physK,tissueK);ecologyTraits(c,dt,illuminationNow,movement,ecoK);
   // All costs and production are continuous functions of body mass, not
   // sums over retained cells. Larger organisms have proportionate reserves.
   const scale=Math.sqrt(c.m/22),production=dt*scale*illuminationNow*c.traits[0]*(7.2+3*c.roles[0]+2*c.tissue[0]);c.energy+=production;ledger.solarEnergy+=production;c.practice[0]=clamp(c.practice[0]+production*.016/Math.max(1,scale),0,1);
   const cost=dt*scale*((.43+c.m*.004)*(1-.75*c.resting)+movement*.011*(1-.2*c.adapt[1])+c.roles[2]*.12+c.niche[0]*.15+.28*c.chemical[0]+.48*c.chemical[1]+.12*c.chemical[2]);
   const paid=Math.min(c.energy,cost);c.energy-=paid;ledger.metabolism+=paid;if(paid<cost){const loss=Math.min(c.m,(cost-paid)*.5);c.m-=loss;ledger.starvation+=loss}
   if(c.m<4)continue;
   if(illuminationNow>.25&&c.traits[0]>.35){const gain=Math.min(Math.max(0,capacity(c)-c.m),Math.max(0,c.energy-c.m*1.65)/8,dt*scale*illuminationNow*c.traits[0]*(1.6+c.tissue[0]*1.5)*(1+.4*c.chemical[2]));c.energy-=gain*8;c.m+=gain;ledger.solarMass+=gain;ledger.growthEnergy+=gain*8;if(c.team===1)stats.solarGrowth+=gain}
   for(const f of nutrients(c,r(c)+4,foodScratch)){if(f.mass<=0)continue;const reach=r(c)+3;if(Math.abs(f.x-c.x)>=reach||Math.abs(f.y-c.y)>=reach)continue;if(dist(c,f)<reach)consume(c,f)}
   if(c.niche[0]>.085&&movement<55/Math.pow(c.m/22,.22)){c.filterClock+=dt*(.4+c.niche[0]*2)*(1+c.chemical[0]*.85);if(c.filterClock>=1){c.filterClock-=1;let nearest=null,best=r(c)+20+c.niche[0]*95;for(const f of nutrients(c,best,foodScratch)){if(f.mass<=0||f.type===2||Math.abs(f.x-c.x)>=best||Math.abs(f.y-c.y)>=best)continue;const d=dist(c,f);if(d<best){best=d;nearest=f}}if(nearest){const amount=Math.min(nearest.mass,(.6+c.niche[0]*1.3)*scale);consume(c,nearest,amount);c.practice[3]=clamp(c.practice[3]+amount*.09/Math.max(1,scale),0,1);c.experience[0]=clamp(c.experience[0]+amount*.045/scale,0,1);if(c.team===1)stats.filtered+=amount}}}
   limitEnergy(c);evolve(c,dt);
  }
  // One broad-phase circle per living organism, including mixed stages.
  const contactNear=spatial(organisms),contacts=[],maxRadius=organisms.reduce((v,c)=>Math.max(v,r(c)),0);
  for(const a of organisms)if(a.m>=4)for(const b of contactNear(a,r(a)+maxRadius+16,scratch))if(a.id<b.id&&b.m>=4&&dist(a,b)<=r(a)+r(b)+16)contacts.push([a,b]);
  relations(dt,contacts);
  for(const [a,b] of contacts){
   if(a.m<4||b.m<4)continue;
   const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),over=r(a)+r(b)-d;if(over<=0)continue;
   const big=a.m>b.m?a:b,small=big===a?b:a;
   if(big.team!==small.team&&big.m>small.m*1.3&&big.traits[1]>.27&&big.energy<big.m*2.35){
    const bite=Math.min(small.m,dt*Math.sqrt(big.m/22)*(1.6+big.traits[1]*6+big.roles[1]*3)*(1-small.traits[2]*.42-small.roles[2]*.22-small.tissue[2]*.22)*(1-.45*small.chemical[1]));
    const amount=bite*(small.host===big.id?.55:1)*(.35+.65*(1-big.energy/(big.m*2.7))),stored=small.energy*amount/small.m,gain=Math.min(amount*.65,Math.max(0,capacity(big)-big.m));
    small.m-=amount;small.energy-=stored;small.damage=1;big.m+=gain;big.energy+=stored+amount*3;ledger.predationWaste+=amount-gain;ledger.predationEnergy+=amount*3;big.practice[1]=clamp(big.practice[1]+amount*.06/Math.max(1,Math.sqrt(big.m/22)),0,1);big.traits[1]=clamp(big.traits[1]+bite*.009,0,1);balanceDiet(big.traits,1);limitEnergy(big);
    if(small.m<4&&big.team===1)stats.kills++;
   }
   const nx=d>1e-8?dx/d:Math.cos(a.id*2.39996+b.id),ny=d>1e-8?dy/d:Math.sin(a.id*2.39996+b.id),total=a.m+b.m;
   if(total>0){const force=over*.9;a.x-=nx*force*b.m/total;a.y-=ny*force*b.m/total;b.x+=nx*force*a.m/total;b.y+=ny*force*a.m/total}
  }
  for(const c of organisms.slice()){
   if(c.m<4){if(c.m>0)pellet(c.x,c.y,1,c.m);ledger.detritusMass+=c.m;ledger.detritusEnergy+=c.energy;c.m=c.energy=0;lineages.get(c.id).dead=time;organisms.splice(organisms.indexOf(c),1);continue}
   confine(c);
   if((collective.active||c.id!==playerId)&&canSplit(c)){
    const localDensity=contactNear(c,180,scratch).filter(o=>o!==c&&o.m>=4&&dist(c,o)<180).length;
    if(localDensity<6){c.growth+=dt*(.09+.13*c.tissue[3]+.3*c.chemical[2]);if(c.growth>=1){if(split(c)&&c.team===1)stats.autoBirths++}}
    else c.growth=Math.max(0,c.growth-dt*.1);
   }else c.growth=Math.max(0,c.growth-dt*.1);
  }
  for(let i=food.length-1;i>=0;i--)if(food[i].mass<=0)food.splice(i,1);
  if(options.renew!==false){const rate=Math.min(65,Math.max(0,(Math.min(900,600+organisms.length*2)-food.length)*.17));for(let n=rate*dt;n>0;n--)if(rand()<Math.min(1,n))renew()}
  updateCollective();updateCoordination();
  if(time>=nextCensus){history.push({time,populations:census()});if(history.length>300)history.shift();nextCensus=time+5}
 }
 if(!options.empty){
  spawn(W/2,H/2,1,22,[.12,.12,.12],46);
  // Different evolutionary levels inhabit the same arena from the first second.
  for(let i=0;i<60;i++){
   const stage=i<42?0:i<54?1:i<58?2:3;let x,y;do{x=rand()*W;y=rand()*H}while(Math.hypot(x-W/2,y-H/2)<(stage>=2?600:210));
   const m=stage===0?12+rand()*30:STAGES[stage].minimum*(1+rand()*.32);
   spawn(x,y,2+i%8,m,[rand()*.5,rand()*.45,rand()*.4],m*1.6,stage);
  }
  for(let i=0;i<650;i++)pellet();
  for(let i=0;i<48;i++)pellet(W/2+(rand()-.5)*330,H/2+(rand()-.5)*330,i%3);
 }
 // cells is a read-only compatibility alias for the existing cell-effect renderer.
 // It is the same array of independent bodies, not an internal simulation.
 return {W,H,organisms,get cells(){return organisms},food,signals,lights,stats,ledger,lineages,history,r,capacity,player,spawn,step,mark,moveMarker,removeMarker,consume,evolve,canSplit,split,canFuse,fuse,illumination,lightAccess,lightZones,census,totals,collective,COLONY_RULES,ownMembers,canEnterCollective,enterCollective,colonyStatus,coordination,coordinationStatus,canPulse,pulse,MAX_ORGANISMS,get time(){return time},get nutrientRandomState(){return s}};
}
const api={createOrganismWorld,STAGES,DIET_BUDGET,SPECIALIZATIONS,specialization,feedingYield};if(typeof module!=="undefined")module.exports=api;else root.OrganismWorld=api;
})(typeof window==="undefined"?globalThis:window);
