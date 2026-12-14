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
if(typeof module!=="undefined")module.exports={createColonyPilot};else root.createColonyPilot=createColonyPilot;
})(typeof window==="undefined"?globalThis:window);
