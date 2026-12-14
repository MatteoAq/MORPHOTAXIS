/* Shared test-only chemical steering policy. Not part of gameplay. */
(function(root){
'use strict';
function steer(w,o,policy,i){
 const c=o.reduce((a,b)=>a.mass>b.mass?a:b),l=w.lights.reduce((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)<Math.hypot(b.x-c.x,b.y-c.y)?a:b),mass=o.reduce((a,b)=>a+b.mass,0),energy=o.reduce((a,b)=>a+b.energy,0);
 let chosen=null;
 w.signals.splice(0);
  if(policy==='baseline'||i<240*60){w.mark(l.x,l.y,0);w.mark(c.x,c.y,4)}
  else if(policy==='light'){
   // Route by a reachable next waypoint. Keep photosynthetic tissue in
   // illuminated regions rather than chasing food into permanent darkness.
   const center={x:o.reduce((s,p)=>s+p.x*p.mass,0)/mass,y:o.reduce((s,p)=>s+p.y*p.mass,0)/mass};
   const foreign=w.patches.filter(p=>p.team!==1&&p.mass>0);
   let best=-Infinity,target=null;
   for(const l of w.lights){
    for(const f of [0,.25,.5])for(let a=0;a<(f===0?1:12);a++){
     const x=l.x+Math.cos(a*Math.PI/6)*l.r*f,y=l.y+Math.sin(a*Math.PI/6)*l.r*f;
     const d=Math.hypot(x-center.x,y-center.y);
     if(x<40||y<40||x>w.W-40||y>w.H-40)continue;
     let crowd=0;
     for(const p of foreign)crowd+=Math.max(0,1-Math.hypot(p.x-x,p.y-y)/150)*p.mass/100;
     const score=(1-f)*9-crowd*.7-d*.004;
     if(score>best){best=score;target={x,y}}
    }
   }
   if(!target)target=l;
   const d=Math.hypot(target.x-c.x,target.y-c.y),scale=Math.min(1,420/Math.max(1,d));
   chosen={x:c.x+(target.x-c.x)*scale,y:c.y+(target.y-c.y)*scale};
   w.mark(chosen.x,chosen.y,0);
   // Feeding cues reduce phototaxis; use them only after reaching light,
   // and do not stimulate growth while reserves are inadequate.
   if(energy/mass>=1.8&&c.light>.3)w.mark(c.x,c.y,4);
   else if(c.light>.35&&energy/mass<1.2)w.mark(c.x,c.y,2);
  }
  else {
   const foreign=w.patches.filter(p=>p.team!==1&&p.mass>0),center={x:o.reduce((s,p)=>s+p.x*p.mass,0)/mass,y:o.reduce((s,p)=>s+p.y*p.mass,0)/mass};
   const targets=[];for(const l of w.lights){targets.push(l);for(const fraction of [.28,.52,.76])for(let a=0;a<8;a++)targets.push({x:l.x+Math.cos(a*Math.PI/4)*l.r*fraction,y:l.y+Math.sin(a*Math.PI/4)*l.r*fraction})}
   for(const p of w.food)if(p.type!==2&&Math.hypot(p.x-center.x,p.y-center.y)<550)targets.push(p);
   let best=-Infinity,target=null;for(const p of targets){
    const d=Math.hypot(p.x-center.x,p.y-center.y);if(d>650||p.x<40||p.y<40||p.x>w.W-40||p.y>w.H-40)continue;
    const light=Math.max(0,...w.lights.map(l=>1-Math.hypot(l.x-p.x,l.y-p.y)/l.r));let crowd=0,food=0;
    for(const f of foreign){const d=Math.hypot(f.x-p.x,f.y-p.y);crowd+=Math.max(0,1-d/220)*f.mass/100}
    for(const f of w.food){const d=Math.hypot(f.x-p.x,f.y-p.y);if(d<150)food+=f.mass*(f.type===1?1.4:f.type===0?1:.2)*(1-d/150)}
    const v=light*6+food*.075-crowd*.65-d*.004;if(v>best){best=v;target=p}
   }
   chosen=target||l;w.mark(chosen.x,chosen.y,0);
   if(energy/mass<1.6){w.mark(c.x,c.y,2);w.mark(chosen.x,chosen.y,2)}else w.mark(c.x,c.y,4);
  }

 return chosen;
}
const api={steer};if(typeof module!=='undefined')module.exports=api;else root.StrategyPolicy=api;
})(typeof window==='undefined'?globalThis:window);
