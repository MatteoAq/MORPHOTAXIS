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
function drawRelations(ctx,g,visible,zoom,t){
 // Connections between organisms are transient ecological relations, not tissue bonds.
 for(const q of g.values()){const p=q.p;
  if(p.filterPulse>.01&&visible(q,q.rx+30/zoom)){ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.angle);ctx.strokeStyle=rgb([151,209,187],p.filterPulse*.65);ctx.lineWidth=1.2/zoom;ctx.beginPath();for(let i=0;i<8;i++){const a=i*TAU/8+t*.45,co=Math.cos(a),si=Math.sin(a),k=1.07+(1-p.filterPulse)*.18;ctx.moveTo(co*q.rx,si*q.ry);ctx.quadraticCurveTo(co*q.rx*k-si*5/zoom,si*q.ry*k+co*5/zoom,co*q.rx*(k+.12),si*q.ry*(k+.12))}ctx.stroke();ctx.restore()}
  const parasite=p.host!=null,other=parasite?g.get(p.host):p.partner!=null&&p.id<p.partner?g.get(p.partner):null;if(!other||(!visible(q,q.rx)&&!visible(other,other.rx)))continue;
  const a=other,b=q,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d<.001)continue;
  const nx=-dy/d,ny=dx/d,mx=(a.x+b.x)/2+nx*Math.min(12,d*.12),my=(a.y+b.y)/2+ny*Math.min(12,d*.12);
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.strokeStyle=parasite?'#bc8ad4c0':'#d0ca8db0';ctx.lineWidth=1.7/zoom;ctx.stroke();
  const phase=(t*.9+p.id*.13)%1,u=!parasite&&p.partnerFlow<0?1-phase:phase,v=1-u;ctx.beginPath();ctx.arc(v*v*a.x+2*u*v*mx+u*u*b.x,v*v*a.y+2*u*v*my+u*u*b.y,2/zoom,0,TAU);ctx.fillStyle=parasite?'#e1b4ef':'#e5e0b1';ctx.fill();
 }
}
// Vector boundary extraction from a bounded geometric occupancy grid. The grid
// is transient geometry, never a bitmap or texture drawn to the screen.
function organContour(parts,bonds,zoom){
 const cell=clamp(2/zoom,3,12);
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const q of parts){minX=Math.min(minX,q.x-q.rx*1.1);maxX=Math.max(maxX,q.x+q.rx*1.1);minY=Math.min(minY,q.y-q.rx*1.1);maxY=Math.max(maxY,q.y+q.rx*1.1)}
 const ox=Math.floor(minX/cell)*cell-cell,oy=Math.floor(minY/cell)*cell-cell,nx=Math.ceil((maxX-ox)/cell)+2,ny=Math.ceil((maxY-oy)/cell)+2;
 if(nx*ny>300000)return null;
 const mask=new Uint8Array(nx*ny);
 function paint(x0,y0,x1,y1,inside){for(let j=Math.max(1,Math.floor((y0-oy)/cell));j<Math.min(ny-1,Math.ceil((y1-oy)/cell));j++)for(let i=Math.max(1,Math.floor((x0-ox)/cell));i<Math.min(nx-1,Math.ceil((x1-ox)/cell));i++)if(inside(ox+(i+.5)*cell,oy+(j+.5)*cell))mask[i+j*nx]=1}
 for(const q of parts){const co=Math.cos(q.angle),si=Math.sin(q.angle);paint(q.x-q.rx,q.y-q.rx,q.x+q.rx,q.y+q.rx,(x,y)=>{const dx=x-q.x,dy=y-q.y;return ((dx*co+dy*si)/q.rx)**2+((dy*co-dx*si)/q.ry)**2<=1})}
 for(const {a,b} of bonds){const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;if(d2<1e-6)continue;const width=Math.min(a.ry,b.ry,Math.sqrt(d2)*.55)*.76;paint(Math.min(a.x,b.x)-width,Math.min(a.y,b.y)-width,Math.max(a.x,b.x)+width,Math.max(a.y,b.y)+width,(x,y)=>{const u=((x-a.x)*dx+(y-a.y)*dy)/d2;return u>=0&&u<=1&&((x-a.x-u*dx)**2+(y-a.y-u*dy)**2)<=width*width})}
 // Directed cell sides; trace closed loops, retaining holes and disconnected lobes.
 const stride=nx+1,next=new Map();function edge(a,b){let q=next.get(a);if(!q){q=[];next.set(a,q)}q.push(b)}
 for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=i+j*nx;if(!mask[k])continue;const a=i+j*stride,b=a+1,c=b+stride,d=a+stride;if(!mask[k-nx])edge(a,b);if(!mask[k+1])edge(b,c);if(!mask[k+nx])edge(c,d);if(!mask[k-1])edge(d,a)}
 const path=new Path2D();let vertices=0;
 while(next.size){const first=next.keys().next().value,loop=[first];let a=first;do{const q=next.get(a);if(!q||!q.length)break;const b=q.pop();if(!q.length)next.delete(a);a=b;loop.push(a)}while(a!==first);if(a!==first||loop.length<5)continue;loop.pop();
  const v=loop.filter((p,i)=>{const prev=loop[(i+loop.length-1)%loop.length],n=loop[(i+1)%loop.length];return p-prev!==n-p}).map(p=>[ox+(p%stride)*cell,oy+Math.floor(p/stride)*cell]);if(v.length<3)continue;
  vertices+=v.length;const prev=v[v.length-1];path.moveTo((prev[0]+v[0][0])/2,(prev[1]+v[0][1])/2);for(let i=0;i<v.length;i++){const a=v[i],b=v[(i+1)%v.length];path.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}path.closePath();
 }
 return {path,vertices,x0:minX,y0:minY,x1:maxX,y1:maxY};
}
const overviewCache=new WeakMap();
// At overview scale, preserve the connected footprint but shade functional
// regions as units. No per-lobe gradient, clipping, organelle or flow particle.
function renderOrganOverview(ctx,world,camera,viewport,t,viewMode){
 const {x,y,zoom}=camera,{w,h}=viewport,g=new Map(),teams=new Map(),visible=(p,r)=>Math.abs(p.x-x)<w/zoom/2+r&&Math.abs(p.y-y)<h/zoom/2+r;
 const lod=new Map();let count=0,links=0;
 function group(p){let a=teams.get(p.team);if(!a){a={outer:new Path2D(),inner:new Path2D(),regions:new Map(),parts:[],bonds:[],veins:new Path2D(),damage:new Path2D(),guard:new Path2D()};teams.set(p.team,a)}return a}
 function region(a,p){const key=p.organ==null?'p'+p.id:'o'+p.organ;let r=a.regions.get(key);if(!r){r={path:new Path2D(),mass:0,energy:0,traits:[0,0,0],role:p.role,x:0,y:0,n:0,parts:[],bonds:[]};a.regions.set(key,r)}return r}
 function ellipse(path,q,f){path.moveTo(q.x+Math.cos(q.angle)*q.rx*f,q.y+Math.sin(q.angle)*q.rx*f);path.ellipse(q.x,q.y,q.rx*f,q.ry*f,q.angle,0,TAU);path.closePath()}
 function include(q){const p=q.p;if(lod.has(p.id))return;const a=group(p),r=region(a,p);lod.set(p.id,r);a.parts.push(q);r.parts.push(q);r.mass+=p.mass;r.energy+=p.energy;r.x+=p.x*p.mass;r.y+=p.y*p.mass;r.n++;for(let i=0;i<3;i++)r.traits[i]+=p.traits[i]*p.mass;
  if(p.damage>.08)ellipse(a.damage,q,1.025);if(p.chemical?.[1]>.08)ellipse(a.guard,q,1.08);
 }
 for(const p of world.patches){if(p.mass<=0)continue;const q=geometry(p);g.set(p.id,q);if(visible(q,q.rx*1.2)){count++;include(q)}}
 for(const e of world.edges){const a=g.get(e.a),b=g.get(e.b);if(!a||!b||a.p.team!==b.p.team)continue;const d=Math.hypot(a.x-b.x,a.y-b.y),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};if(!visible(mid,d/2+Math.max(a.rx,b.rx)))continue;links++;include(a);include(b);const k=group(a.p);k.bonds.push({a,b,e});const ra=lod.get(e.a),rb=lod.get(e.b);if(ra===rb)ra.bonds.push({a,b,e});
  if(ra!==rb||((e.a*17+e.b*31)%5===0&&Math.abs(e.flow||0)>.012)){k.veins.moveTo(a.x,a.y);k.veins.lineTo(b.x,b.y)}
 }
 ctx.save();ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-x,-y);
 let cache=overviewCache.get(world);if(!cache){cache=new Map();overviewCache.set(world,cache)}const used=new Set();
 let regions=0;for(const [team,a] of [...teams].sort((a,b)=>(a[0]===1)-(b[0]===1))){
  function outline(key,parts,bonds){if(!parts.length)return null;used.add(key);let c=cache.get(key);const changed=!c||c.parts.length!==parts.length||c.bonds.length!==bonds.length||bonds.some((b,i)=>c.bonds[i]!==b.e.a+":"+b.e.b+":"+b.e.count)||Math.abs(c.zoom-zoom)>.04||t<c.time||parts.some((q,i)=>{const z=c.parts[i];return !z||z.id!==q.p.id||Math.abs(z.x-q.x)*zoom>1.3||Math.abs(z.y-q.y)*zoom>1.3||Math.abs(z.rx-q.rx)*zoom>1||Math.abs(z.ry-q.ry)*zoom>1||Math.abs(z.angle-q.angle)>.06});
   if(changed){let v=organContour(parts,bonds,zoom);if(!v){const path=new Path2D();for(const q of parts)ellipse(path,q,1);for(const {a,b,e} of bonds)bridge(path,a,b,e,1);v={path,x0:Math.min(...parts.map(q=>q.x-q.rx)),x1:Math.max(...parts.map(q=>q.x+q.rx)),y0:Math.min(...parts.map(q=>q.y-q.rx)),y1:Math.max(...parts.map(q=>q.y+q.rx))}}c={...v,parts:parts.map(q=>({id:q.p.id,x:q.x,y:q.y,rx:q.rx,ry:q.ry,angle:q.angle})),bonds:bonds.map(b=>b.e.a+":"+b.e.b+":"+b.e.count),zoom,time:t};cache.set(key,c)}return c;
  }
  const shape=outline('team'+team,a.parts,a.bonds);if(!shape)continue;ctx.fillStyle=team===1?'#173d3a':'#203237';ctx.fill(shape.path);ctx.strokeStyle=team===1?'#70a99a':'#597977';ctx.lineWidth=1.5/zoom;ctx.stroke(shape.path);
  for(const [key,r] of a.regions){regions++;const q=outline('region'+team+key,r.parts,r.bonds);if(!q)continue;const traits=r.traits.map(v=>v/r.mass),color=viewMode?palette[r.role]||palette[1]:physiologyColor({traits}),energy=clamp(r.energy/(r.mass*2.7),0,1),base=team===1?[23,61,58]:[32,50,55],strength=.28+.30*energy;const c=color.map((v,i)=>Math.round(base[i]*(1-strength)+v*strength));const grad=ctx.createLinearGradient(q.x0,q.y0,q.x1,q.y1);grad.addColorStop(0,rgb(c.map(v=>Math.min(255,v+15))));grad.addColorStop(.55,rgb(c));grad.addColorStop(1,rgb(c.map(v=>Math.round(v*.65))));ctx.fillStyle=grad;ctx.fill(q.path)}
  ctx.strokeStyle='#c2dfbd40';ctx.lineWidth=1/zoom;ctx.lineCap='round';ctx.stroke(a.veins);ctx.strokeStyle='#91bfe0b0';ctx.lineWidth=1.5/zoom;ctx.stroke(a.guard);ctx.strokeStyle='#f28b70d9';ctx.lineWidth=2/zoom;ctx.stroke(a.damage);
 }
 for(const key of cache.keys())if(!used.has(key))cache.delete(key);drawRelations(ctx,g,visible,zoom,t);
 ctx.restore();return {patches:g.size,visible:count,links,membranes:teams.size*2,regions,overview:true};
}
function renderTissues(ctx,world,camera,viewport,t=world.time||0,viewMode=false){
 if(world.organs&&world.patches.length>=80&&camera.zoom<=.8&&!viewMode)return renderOrganOverview(ctx,world,camera,viewport,t,viewMode);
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
 drawRelations(ctx,g,visible,zoom,t);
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
const api={geometry,renderTissues,organContour};if(typeof module!=='undefined')module.exports=api;else root.TissueRender=api;
})(typeof window==='undefined'?globalThis:window);
