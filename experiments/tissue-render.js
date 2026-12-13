/* Continuous vector tissue silhouettes. No member-cell drawing or texture assets. */
(function(root){
'use strict';
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const palette=[[126,184,108],[105,174,168],[186,135,105],[184,171,103]];
function physiologyColor(p){
 const colors=[[126,184,108],[205,130,95],[111,166,205]],base=[111,159,153],v=p.traits,total=v.reduce((s,n)=>s+n,0),strength=Math.min(.94,total*.85);return base.map((n,i)=>Math.round(n*(1-strength)+strength*colors.reduce((s,c,j)=>s+c[i]*v[j],0)/Math.max(.001,total)));
}
function rgb(c,a=1){return `rgba(${c.join(',')},${a})`}
function geometry(p){
 const r=Math.sqrt(p.mass)*4.1;
 // Covariance supplies the direction; biomass limits the cross-sectional area.
 const ratio=clamp(p.rx/Math.max(1,p.ry),1,4.2),rx=r*Math.sqrt(ratio),ry=r/Math.sqrt(ratio);
 return {x:p.x,y:p.y,rx,ry,angle:p.angle||0,r,p};
}
function lobe(path,g,f,t){
 const {x,y,rx,ry,angle,p}=g,co=Math.cos(angle),si=Math.sin(angle),n=18;
 const points=[];for(let i=0;i<n;i++){const a=i*TAU/n,k=f*(1+.045*Math.sin(a*3+p.id*1.7)+.018*Math.sin(a*5+t*1.25+p.id));const u=Math.cos(a)*rx*k,v=Math.sin(a)*ry*k;points.push([x+co*u-si*v,y+si*u+co*v])}
 const last=points[n-1],first=points[0];path.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2);
 for(let i=0;i<n;i++){const a=points[i],b=points[(i+1)%n];path.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}path.closePath();
}
function bridge(path,a,b,e,f){
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<.001)return;
 const nx=-dy/d,ny=dx/d,wa=Math.min(a.ry*.81,d*.45)*f,wb=Math.min(b.ry*.81,d*.45)*f,w=Math.min(wa,wb)*(.72+.16*Math.min(1,e.count/3)),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
 // Positive winding, like the lobes, removes internal borders with nonzero fill.
 path.moveTo(a.x-nx*wa,a.y-ny*wa);path.quadraticCurveTo(mx-nx*w,my-ny*w,b.x-nx*wb,b.y-ny*wb);path.lineTo(b.x+nx*wb,b.y+ny*wb);path.quadraticCurveTo(mx+nx*w,my+ny*w,a.x+nx*wa,a.y+ny*wa);path.closePath();
}
function renderTissues(ctx,world,camera,viewport,t=world.time||0,viewMode=false){
 const {x,y,zoom}=camera,{w,h}=viewport;
 const g=new Map(),groups=new Map(),visible=(p,r)=>Math.abs(p.x-x)<w/zoom/2+r&&Math.abs(p.y-y)<h/zoom/2+r;
 for(const p of world.patches){if(p.mass<=0)continue;const q=geometry(p);g.set(p.id,q);if(!groups.has(p.team))groups.set(p.team,{outer:new Path2D(),inner:new Path2D(),parts:[],edges:[]});const group=groups.get(p.team);if(visible(q,q.rx*1.2)){lobe(group.outer,q,1.035,t);lobe(group.inner,q,1,t);group.parts.push(q)}}
 for(const e of world.edges){const a=g.get(e.a),b=g.get(e.b);if(!a||!b||a.p.team!==b.p.team)continue;const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};if(!visible(mid,Math.hypot(a.x-b.x,a.y-b.y)/2+Math.max(a.rx,b.rx)))continue;const group=groups.get(a.p.team);bridge(group.outer,a,b,e,1.09);bridge(group.inner,a,b,e,1);group.edges.push({a,b,e})}
 ctx.save();ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-x,-y);
 for(const [team,group] of [...groups].sort((a,b)=>(a[0]===1)-(b[0]===1))){
  ctx.fillStyle=team===1?'#70a99a':'#597977';ctx.fill(group.outer);ctx.fillStyle=team===1?'#173d3a':'#203237';ctx.fill(group.inner);
  ctx.save();ctx.clip(group.inner);
  for(const q of group.parts){const p=q.p,base=viewMode?(palette[p.role]||palette[1]):physiologyColor(p),c=viewMode?base:[Math.round(base[0]*.78),Math.round(base[1]*.83),Math.round(base[2]*.86)],grad=ctx.createRadialGradient(q.x-q.ry*.18,q.y-q.ry*.22,0,q.x,q.y,q.rx);
   grad.addColorStop(0,rgb(c,.66));grad.addColorStop(.55,rgb(c,.25));grad.addColorStop(1,rgb(c,0));ctx.fillStyle=grad;ctx.fillRect(q.x-q.rx,q.y-q.rx,q.rx*2,q.rx*2);
  }
  // Network lines indicate transport, not artificial borders between patches.
  for(const {a,b,e} of group.edges){const flow=e.flow||0,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,bend=Math.sin(e.a*1.7+e.b)*Math.min(14,d*.07),mx=(a.x+b.x)/2-dy/d*bend,my=(a.y+b.y)/2+dx/d*bend;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.strokeStyle=viewMode&&a.p.organ!=null&&a.p.organ===b.p.organ?rgb(palette[a.p.role],.65):flow>=0?'#b3d8b14d':'#a2cde257';ctx.lineWidth=Math.max(.65/zoom,Math.min(a.ry,b.ry)*.05);ctx.lineCap='round';ctx.stroke();
   if(Math.abs(flow)>.035&&zoom>.25){const u=((t*.35*Math.sign(flow)+e.a*.137)%1+1)%1;ctx.beginPath();ctx.arc((1-u)**2*a.x+2*u*(1-u)*mx+u*u*b.x,(1-u)**2*a.y+2*u*(1-u)*my+u*u*b.y,1.5/zoom,0,TAU);ctx.fillStyle='#d5f1c8';ctx.fill()}
  }
  for(const q of group.parts){const p=q.p,detail=q.ry*zoom;if(detail<4)continue;const color=viewMode?(palette[p.role]||palette[1]):physiologyColor(p);ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.angle);
   const energy=clamp(p.energy/(p.mass*2.7),0,1);ctx.globalAlpha=.35+energy*.5;
   if(!viewMode&&p.traits[0]>.24){const amount=Math.min(6,Math.ceil(p.traits[0]*5));ctx.fillStyle=rgb([121,189,106],.76);ctx.strokeStyle=rgb([178,220,150],.64);ctx.lineWidth=Math.max(.65/zoom,q.ry*.028);ctx.beginPath();for(let i=0;i<amount;i++){const u=(i+.5)/amount*2-1,x=u*q.rx*.69,y=Math.sin(i*2.4+p.id)*q.ry*.26,rx=q.rx*.15,ry=q.ry*.10;ctx.moveTo(x+rx,y);ctx.ellipse(x,y,rx,ry,0,0,TAU)}ctx.fill();ctx.stroke()}
   if(p.role===1){ctx.strokeStyle=rgb(color,.55);ctx.lineWidth=Math.max(.65/zoom,q.ry*.05);ctx.beginPath();ctx.moveTo(-q.rx*.68,0);ctx.bezierCurveTo(-q.rx*.18,q.ry*.13,q.rx*.18,-q.ry*.13,q.rx*.68,0);ctx.stroke()}
   if(p.count<=4){ctx.fillStyle=rgb(color,.5);ctx.strokeStyle=rgb(color,.85);ctx.lineWidth=Math.max(.65/zoom,q.ry*.035);ctx.beginPath();ctx.ellipse(-q.rx*.05,q.ry*.04,q.rx*.15,q.ry*.19,0,0,TAU);ctx.fill();ctx.stroke()}
   if(p.role===0){ctx.strokeStyle=rgb(color,.7);ctx.lineWidth=Math.max(.7/zoom,q.ry*.065);ctx.beginPath();for(let i=-1;i<=1;i++){ctx.moveTo(-q.rx*.48,i*q.ry*.26);ctx.bezierCurveTo(-q.rx*.14,(i+.32)*q.ry*.26,q.rx*.14,(i-.32)*q.ry*.26,q.rx*.48,i*q.ry*.26)}ctx.stroke()}
   else if(p.role===2){ctx.strokeStyle=rgb(color,.7);ctx.lineWidth=Math.max(.7/zoom,q.ry*.075);ctx.beginPath();for(let i=-1;i<=1;i++){ctx.moveTo(i*q.rx*.24,-q.ry*.38);ctx.quadraticCurveTo((i+.32)*q.rx*.24,0,i*q.rx*.24,q.ry*.38)}ctx.stroke()}
   else if(p.role===3){ctx.fillStyle=rgb(color,.65);ctx.beginPath();ctx.ellipse(0,0,q.rx*.24,q.ry*.25,0,0,TAU);ctx.fill()}
   ctx.restore();
  }
  ctx.restore();
  // Damage and chemical protection are derived from simulation, not decorative animation.
  for(const q of group.parts){const p=q.p,guard=p.chemical?.[1]||0,damage=p.damage||0;if(guard<.08&&damage<.08)continue;
   if(guard>=.08){const membrane=new Path2D();lobe(membrane,q,1.08,t);ctx.strokeStyle=rgb([151,190,224],Math.min(.8,guard*.85));ctx.lineWidth=1.5/zoom;ctx.stroke(membrane)}
   if(damage>=.08){const membrane=new Path2D();lobe(membrane,q,1.025,t);ctx.strokeStyle=rgb([242,139,112],damage*.85);ctx.lineWidth=2/zoom;ctx.stroke(membrane)}
  }
 }
 // Connections between organisms are transient ecological relations, not tissue bonds.
 for(const q of g.values()){const p=q.p;
  if(p.filterPulse>.01&&visible(q,q.rx+30/zoom)){ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.angle);ctx.strokeStyle=rgb([151,209,187],p.filterPulse*.65);ctx.lineWidth=1.2/zoom;ctx.beginPath();for(let i=0;i<8;i++){const a=i*TAU/8+t*.45,co=Math.cos(a),si=Math.sin(a),k=1.07+(1-p.filterPulse)*.18;ctx.moveTo(co*q.rx,si*q.ry);ctx.quadraticCurveTo(co*q.rx*k-si*5/zoom,si*q.ry*k+co*5/zoom,co*q.rx*(k+.12),si*q.ry*(k+.12))}ctx.stroke();ctx.restore()}
  const parasite=p.host!=null,other=parasite?g.get(p.host):p.partner!=null&&p.id<p.partner?g.get(p.partner):null;if(!other||(!visible(q,q.rx)&&!visible(other,other.rx)))continue;
  const a=other,b=q,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<.001)continue;
  const nx=-dy/d,ny=dx/d,mx=(a.x+b.x)/2+nx*Math.min(12,d*.12),my=(a.y+b.y)/2+ny*Math.min(12,d*.12);
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.strokeStyle=parasite?'#bc8ad4c0':'#d0ca8db0';ctx.lineWidth=1.7/zoom;ctx.stroke();
  const phase=(t*.9+p.id*.13)%1,u=!parasite&&p.partnerFlow<0?1-phase:phase,v=1-u;ctx.beginPath();ctx.arc(v*v*a.x+2*u*v*mx+u*u*b.x,v*v*a.y+2*u*v*my+u*u*b.y,2/zoom,0,TAU);ctx.fillStyle=parasite?'#e1b4ef':'#e5e0b1';ctx.fill();
 }
 if(viewMode&&world.organs){
  const names=['Фотосинтез','Транспорт','Защита','Рост'],labels=[];
  ctx.font=(12/zoom)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(const organ of world.organs){if(organ.team!==1)continue;
   const parts=organ.members.map(id=>g.get(id)).filter(q=>q&&q.p.organ===organ.id&&q.p.role===organ.role);if(!parts.length)continue;
   const mass=parts.reduce((s,q)=>s+q.p.mass,0),px=parts.reduce((s,q)=>s+q.x*q.p.mass,0)/mass,py=Math.min(...parts.map(q=>q.y-Math.hypot(q.rx*Math.sin(q.angle),q.ry*Math.cos(q.angle))))-10/zoom;
   const sx=(px-x)*zoom+w/2,sy=(py-y)*zoom+h/2,label=names[organ.role]+(parts.length>1?' · '+parts.length:'');
   const width=ctx.measureText(label).width*zoom+12;if(sx-width/2<8||sx+width/2>w-8||sy<75||sy>h-125||labels.some(q=>Math.abs(q.x-sx)<(q.w+width)/2&&Math.abs(q.y-sy)<21))continue;
   labels.push({x:sx,y:sy,w:width});ctx.strokeStyle='#07191d';ctx.lineWidth=3.4/zoom;ctx.strokeText(label,px,py);ctx.fillStyle=rgb(palette[organ.role]);ctx.fillText(label,px,py);
  }
 }
 ctx.restore();
 return {patches:g.size,visible:[...groups.values()].reduce((s,q)=>s+q.parts.length,0),links:[...groups.values()].reduce((s,q)=>s+q.edges.length,0),membranes:groups.size*2};
}
const api={geometry,renderTissues};if(typeof module!=='undefined')module.exports=api;else root.TissueRender=api;
})(typeof window==='undefined'?globalThis:window);
