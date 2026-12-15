/* Regression strategy for the early colony: use resource territories and
 * relocate markers as the population spreads. No changes to organisms,
 * resources or stages outside normal game actions. */
(function(root){
'use strict';
function createTerritoryPilot(world,hooks={}){
 const w=world,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const divide=hooks.divide||(()=>w.split(w.player())),enter=hooks.enter||(()=>w.enterCollective());
 const mark=hooks.mark||((x,y,type)=>w.mark(x,y,type)),move=hooks.move||((s,x,y)=>w.moveMarker(s,x,y)),removeMarker=hooks.remove||((s)=>w.removeMarker(s));
 const advance=hooks.advance||((dt,input)=>w.step(dt,input));
 let target,lastMark=-20,home,outpost,enteredAt,ticks=0,managed={};
 function put(key,x,y,type){const marker=managed[key];if(marker&&w.signals.includes(marker)){move(marker,x,y)}else if(mark(x,y,type)){managed[key]=w.signals.at(-1)}}
 function remove(key){if(managed[key])removeMarker(managed[key]);delete managed[key]}
 function clamp(v,max){return Math.max(50,Math.min(max-50,v))}
 function step(){
  const p=w.player(),t=w.time;if(!p||w.collective.supercolony)return false;
  if(!w.collective.active){if(ticks%20===0){let best=-1;for(const f of w.food){const v=f.mass*(f.type===0?2:1)/(dist(p,f)+25);if(v>best){best=v;target=f}}}if(p.stage>=1&&w.canSplit(p)){divide();enter();if(w.collective.active)enteredAt=t}}
  if(w.collective.active&&t-lastMark>8){lastMark=t;const members=w.ownMembers(),status=w.colonyStatus(),center=members.reduce((a,c)=>({x:a.x+c.x/members.length,y:a.y+c.y/members.length}),{x:0,y:0});
   if(!home)home=w.lights.reduce((a,b)=>dist(center,a)/a.r<dist(center,b)/b.r?a:b);
   if(!outpost&&members.length>=4){home=w.lights.reduce((a,b)=>dist(center,a)/a.r<dist(center,b)/b.r?a:b);outpost=w.lights.filter(l=>l!==home&&dist(l,home)>600).sort((a,b)=>dist(a,home)-dist(b,home))[0]}
   if(!outpost){put('home',home.x,home.y,0);put('growHome',center.x,center.y,4)}else{
    const d=dist(home,outpost),dx=(outpost.x-home.x)/d,dy=(outpost.y-home.y)/d;
    const sorted=members.slice().sort((a,b)=>dist(a,outpost)-dist(b,outpost));const front=sorted.slice(0,Math.max(2,Math.floor(members.length/2))),rear=sorted.slice(front.length);
    const centroid=ps=>ps.reduce((a,c)=>({x:a.x+c.x/ps.length,y:a.y+c.y/ps.length}),{x:0,y:0});const f=centroid(front),r=centroid(rear);
    const fd=dist(f,outpost),stride=Math.min(300,fd),goal={x:f.x+(outpost.x-f.x)*stride/Math.max(1,fd),y:f.y+(outpost.y-f.y)*stride/Math.max(1,fd)};
    put('home',clamp(home.x-dx*100,w.W),clamp(home.y-dy*100,w.H),0);put('migration',clamp(goal.x,w.W),clamp(goal.y,w.H),0);
    if(status.viableGroups<2){const mid={x:(f.x+r.x)/2,y:(f.y+r.y)/2};put('repel',mid.x,mid.y,1)}else remove('repel');
    put('growHome',r.x,r.y,4);put('growAway',f.x,f.y,4);
   }
   const hungry=members.filter(c=>c.energy<c.m*.95&&w.lightAccess(c).effective*c.traits[0]<.35).sort((a,b)=>a.energy/a.m-b.energy/b.m);
   if(hungry.length)put('feed',hungry[0].x,hungry[0].y,2);else remove('feed');
  }
  advance(1/60,w.collective.active?{}:{target});ticks++;return true;
 }
 return {step,get ticks(){return ticks},get enteredAt(){return enteredAt}};
}
if(typeof module!=='undefined')module.exports={createTerritoryPilot};else root.createTerritoryPilot=createTerritoryPilot;
})(typeof window==='undefined'?globalThis:window);
