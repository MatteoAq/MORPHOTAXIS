/* Regression pilot, never included in the playable build.
 * Plays using food-directed movement before colony control, then only markers.
 * The same strategy is used by Node and by the actual game UI in Chromium. */
(function(root){
"use strict";
function createColonyPilot(world,hooks={}){
 const divide=hooks.divide||(()=>world.split(world.player()));
 const enter=hooks.enter||(()=>world.enterCollective());
 const mark=hooks.mark||((x,y,type)=>world.mark(x,y,type));
 const clear=hooks.clear||(()=>world.signals.splice(0));
 const advance=hooks.advance||((dt,input)=>world.step(dt,input));
 let target=null,lastMark=-20,zones=null,ticks=0,enteredAt=null;
 function step(){
  const p=world.player();if(!p||world.collective.supercolony)return false;
  if(!world.collective.active){
   if(ticks%20===0){let best=-1;for(const f of world.food){const d=Math.hypot(p.x-f.x,p.y-f.y),v=f.mass*(f.type===0?2:1)/(d+25);if(v>best){best=v;target=f}}}
   if(p.stage>=1&&world.canSplit(p)){divide();if(world.canEnterCollective()){enter();if(world.collective.active)enteredAt=world.time}}
  }
  if(world.collective.active&&world.time-lastMark>12){
   lastMark=world.time;const members=world.ownMembers();
   if(members.length<4){for(const c of members.slice(0,3))mark(c.x,c.y,4)}
   else{
    const groups=world.colonyStatus().groups,m=members.reduce((a,c)=>({x:a.x+c.x/members.length,y:a.y+c.y/members.length}),{x:0,y:0});
    if(!zones){
     const far=members.reduce((a,c)=>Math.hypot(c.x-m.x,c.y-m.y)>Math.hypot(a.x-m.x,a.y-m.y)?c:a);
     const angle=Math.atan2(far.y-m.y,far.x-m.x);
     zones=[-1,1].map(s=>({x:Math.max(180,Math.min(world.W-180,m.x+Math.cos(angle)*s*500)),y:Math.max(180,Math.min(world.H-180,m.y+Math.sin(angle)*s*500))}));
    }
    clear();for(const z of zones){mark(z.x,z.y,0);mark(z.x,z.y,4)}
    if(groups.length===1){const g=groups[0];mark(g.x,g.y,1)}
    else for(const g of groups.filter(g=>g.count>=2).slice(0,2))mark(g.x,g.y,4);
   }
  }
  advance(1/60,world.collective.active?{}:{target});ticks++;return true;
 }
 return {step,get ticks(){return ticks},get enteredAt(){return enteredAt},get zones(){return zones}};
}
// An alternative complete playthrough: mature before dividing, build a
// viable local population, then spread by chemical territories. Electrical
// pulses are optional. No fixtures, direct colony commands or state writes.
function createMatureColonyPilot(world,hooks={},strategy='central'){
 const divide=hooks.divide||(()=>world.split(world.player()));
 const enter=hooks.enter||(()=>world.enterCollective());
 const mark=hooks.mark||((x,y,type)=>world.mark(x,y,type));
 const clear=hooks.clear||(()=>world.signals.splice(0));
 const pulse=hooks.pulse||((x,y)=>world.pulse(x,y));
 const advance=hooks.advance||((dt,input)=>world.step(dt,input));
 const resume=hooks.resume||(()=>{});
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 let target=null,lastMark=-20,zones=null,enteredAt=null,hubAt=null,everDistributed=false,everCentral=false,maxCount=0,lastPulse=-20,holdSince=null,anchor=null,ticks=0,resumed=false;
 function step(){
  const p=world.player(),t=world.time;if(!p)return false;
  if(!world.collective.active){
   if(ticks%20===0){let best=-1;for(const f of world.food){const v=f.mass*(f.type===0?2:1)/(dist(p,f)+25);if(v>best){best=v;target=f}}}
   if(p.stage>=2&&world.canSplit(p)){divide();if(world.canEnterCollective()){enter();if(world.collective.active)enteredAt=t}}
  }
  if(world.collective.active&&ticks%20===0){
   const members=world.ownMembers(),n=world.coordinationStatus();everDistributed||=n.counts.distributed>0;everCentral||=n.counts.central>0;maxCount=Math.max(maxCount,members.length);
   if(everCentral&&hubAt===null)hubAt=t;
   if(strategy==='central'&&t-lastPulse>3.1){
    const candidates=members.filter(c=>c.stage>=2&&c.energy>=c.m*.6&&c.pulseUntil<=t&&members.filter(o=>o!==c&&dist(o,c)<=Math.min(260,world.r(o)+world.r(c)+100)).length>=2).sort((a,b)=>b.neural-a.neural||b.energy/b.m-a.energy/a.m);
    if(candidates.length&&(candidates[0].neural<.42||!everCentral)){if(pulse(candidates[0].x,candidates[0].y))lastPulse=t}
   }
   if(t-lastMark>12){
    lastMark=t;
    if((strategy==='central'&&!everCentral)||members.length<6){
     if(!anchor)anchor=world.lights.reduce((a,b)=>dist(p,a)<dist(p,b)?a:b);
     clear();mark(anchor.x,anchor.y,0);mark(anchor.x,anchor.y,4);for(const c of members.slice(0,4))mark(c.x,c.y,4);
    }else{
     const groups=world.colonyStatus().groups,m=members.reduce((a,c)=>({x:a.x+c.x/members.length,y:a.y+c.y/members.length}),{x:0,y:0});
     if(!zones){const far=members.reduce((a,c)=>dist(c,m)>dist(a,m)?c:a);const angle=Math.atan2(far.y-m.y,far.x-m.x);zones=[-1,1].map(s=>({x:Math.max(180,Math.min(world.W-180,m.x+Math.cos(angle)*s*500)),y:Math.max(180,Math.min(world.H-180,m.y+Math.sin(angle)*s*500))}))}
     clear();for(const z of zones){mark(z.x,z.y,0);mark(z.x,z.y,4)}if(groups.length===1){const g=groups[0];mark(g.x,g.y,1)}else for(const g of groups.filter(g=>g.count>=2).slice(0,2))mark(g.x,g.y,4);
    }
   }
   if(world.collective.supercolony&&(strategy!=='central'||everCentral)){
    if(holdSince===null)holdSince=t;
    if(t-holdSince>=30&&world.colonyStatus().ready&&(strategy==='central'?n.counts.central>0:n.counts.distributed>0))return false;
   }else holdSince=null;
  }
  advance(1/60,world.collective.active?{}:{target});ticks++;
  if(!resumed&&world.collective.establishedAt!==null){resumed=true;resume()}
  return true;
 }
 function report(){return {strategy,enteredAt,hubAt,everDistributed,everCentral,maxCount,held:holdSince===null?0:world.time-holdSince,status:world.colonyStatus(),network:world.coordinationStatus()}}
 return {step,report,get ticks(){return ticks}};
}
if(typeof module!=="undefined")module.exports={createColonyPilot,createMatureColonyPilot};else {root.createColonyPilot=createColonyPilot;root.createMatureColonyPilot=createMatureColonyPilot;}
})(typeof window==="undefined"?globalThis:window);
