/* Continuous vector tissue silhouettes. No member-cell drawing or texture assets. */
(function(root){
'use strict';
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const littleEndian=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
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
// Local reserve is a live spatial cue, not part of the retained membrane.
// Two batched vector paths keep the player-only indicators inexpensive.
function drawTissueEnergy(ctx,g,visible,zoom,inspect=false,organSizes=null){
 // Use the entire live organ, not its visible subset, for scale-dependent
 // detail. Inspection explicitly restores local anatomy and energy cues.
 if(!organSizes&&!inspect){
  organSizes=new Map();
  for(const q of g.values())if(q.p.team===1){const key=organKey(q.p);if(key!==null)organSizes.set(key,(organSizes.get(key)||0)+1)}
 }
 const batches=new Map();
 function arc(path,q,rx,ry,start,end){
  const co=Math.cos(q.angle),si=Math.sin(q.angle),u=rx*Math.cos(start),v=ry*Math.sin(start);
  path.moveTo(q.x+co*u-si*v,q.y+si*u+co*v);path.ellipse(q.x,q.y,rx,ry,q.angle,start,end);
 }
 for(const q of g.values()){
  const p=q.p;if(p.team!==1||q.ry*zoom<7||!visible(q,q.rx+8/zoom))continue;
  const weight=organAnatomyWeight(q,zoom,organSizes?.get(organKey(p))||1,inspect);
  const alpha=Math.round(weight*8);if(!alpha)continue;
  let batch=batches.get(alpha);if(!batch){batch={track:new Path2D(),fill:new Path2D()};batches.set(alpha,batch)}
  const rx=q.rx+4/zoom,ry=q.ry+4/zoom,span=Math.PI*.65,start=-Math.PI/2-q.angle-span/2;
  const energy=clamp(p.energy/(p.mass*2.7),0,1);arc(batch.track,q,rx,ry,start,start+span);
  if(energy>0)arc(batch.fill,q,rx,ry,start,start+span*energy);
 }
 if(!batches.size)return;
 ctx.save();ctx.lineCap='round';
 for(const [alpha,b] of batches){ctx.globalAlpha=alpha/8;ctx.strokeStyle='rgba(189,238,222,.26)';ctx.lineWidth=1.3/zoom;ctx.stroke(b.track);
 ctx.strokeStyle='#b7f5de';ctx.lineWidth=1.9/zoom;ctx.stroke(b.fill)}
 ctx.restore();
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
function pathForLoops(loops){
 const path=new Path2D();for(const a of loops){const n=a.length;path.moveTo((a[n-2]+a[0])/2,(a[n-1]+a[1])/2);for(let i=0;i<n;i+=2){const j=(i+2)%n;path.quadraticCurveTo(a[i],a[i+1],(a[i]+a[j])/2,(a[i+1]+a[j+1])/2)}path.closePath()}return path;
}
function vectorPath(vector){return vector.path||(vector.path=pathForLoops(vector.loops))}
function organContour(parts,bonds,zoom,previous=null,crop=null,pixelStep=3){
 if(!parts.length)return null;
 const cell=clamp(pixelStep/zoom,1.2,12),block=32,quant=cell/4,snap=v=>Math.round(v/quant)*quant;
 if(previous&&previous.cell!==cell)previous=null;
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 const shapes=new Map(),primitives=new Map();
 function add(p,x0,y0,x1,y1){p.x0=Math.floor(x0/cell-.5);p.y0=Math.floor(y0/cell-.5);p.x1=Math.ceil(x1/cell-.5);p.y1=Math.ceil(y1/cell-.5);primitives.set(p.key,p)}
 for(const q of parts){minX=Math.min(minX,q.x-q.rx*1.1);maxX=Math.max(maxX,q.x+q.rx*1.1);minY=Math.min(minY,q.y-q.rx*1.1);maxY=Math.max(maxY,q.y+q.rx*1.1);
  const x=snap(q.x),y=snap(q.y),rx=Math.max(quant,snap(q.rx)),ry=Math.max(quant,snap(q.ry)),angle=Math.round(q.angle/.025)*.025,key=q.p.id,old=previous?.primitives.get(key);
  if(old&&old.x===x&&old.y===y&&old.rx===rx&&old.ry===ry&&old.angle===angle){shapes.set(key,old);primitives.set(key,old);continue}
  const co=Math.cos(angle),si=Math.sin(angle),xx=1/(rx*rx),yy=1/(ry*ry),p={key,x,y,rx,ry,angle,A:co*co*xx+si*si*yy,B:2*co*si*(xx-yy),C:si*si*xx+co*co*yy};shapes.set(key,p);add(p,x-rx,y-rx,x+rx,y+rx);
 }
 for(const {a,b} of bonds){const A=shapes.get(a.p.id),B=shapes.get(b.p.id),key='b'+a.p.id+':'+b.p.id,old=previous?.primitives.get(key);if(old&&old.a===A&&old.b===B){primitives.set(key,old);continue}const dx=B.x-A.x,dy=B.y-A.y,d2=dx*dx+dy*dy;if(d2<1e-6)continue;const width=Math.min(A.ry,B.ry,Math.sqrt(d2)*.55)*.76;
  add({key,a:A,b:B,x:A.x,y:A.y,dx,dy,d2,w:width*Math.sqrt(d2)},Math.min(A.x,B.x)-width,Math.min(A.y,B.y)-width,Math.max(A.x,B.x)+width,Math.max(A.y,B.y)+width);
 }
 // Align the temporary field to a world lattice so small bounds changes do
 // not invalidate unrelated regions. All contour edges are traced together.
 // Only the field is cropped. The original bounds still define organ pigment.
 const fx0=crop?Math.max(minX,crop.x0):minX,fy0=crop?Math.max(minY,crop.y0):minY,fx1=crop?Math.min(maxX,crop.x1):maxX,fy1=crop?Math.min(maxY,crop.y1):maxY;
 if(fx1<fx0||fy1<fy0)return null;
 const ix=Math.floor((fx0/cell-2)/block)*block,iy=Math.floor((fy0/cell-2)/block)*block,nx=Math.ceil((fx1/cell+3-ix)/block)*block,ny=Math.ceil((fy1/cell+3-iy)/block)*block;if(nx*ny>360000)return null;
 const cols=nx/block,rows=ny/block,dirty=new Uint8Array(cols*rows);let rebuilt=0;
 let mask;
 const same=previous&&previous.cell===cell&&previous.ix===ix&&previous.iy===iy&&previous.nx===nx&&previous.ny===ny;
 const overlap=previous&&Math.max(ix,previous.ix)<Math.min(ix+nx,previous.ix+previous.nx)&&Math.max(iy,previous.iy)<Math.min(iy+ny,previous.iy+previous.ny);
 function flag(i,j){const k=i+j*cols;if(!dirty[k]){dirty[k]=1;rebuilt++}}
 function invalidate(p){if(!p)return;const x0=Math.max(0,Math.floor((p.x0-ix)/block)),x1=Math.min(cols-1,Math.floor((p.x1-ix)/block)),y0=Math.max(0,Math.floor((p.y0-iy)/block)),y1=Math.min(rows-1,Math.floor((p.y1-iy)/block));for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){const k=i+j*cols;if(!dirty[k]){dirty[k]=1;rebuilt++}}}
 // The lattice is world-aligned. If its bounds shift, retain overlapping
 // interior blocks. The old and new one-cell clipping rims must be repainted.
 if(overlap&&!same){for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=ix+i*block,y=iy+j*block;
  if(x<previous.ix||y<previous.iy||x+block>previous.ix+previous.nx||y+block>previous.iy+previous.ny||
   i===0||j===0||i===cols-1||j===rows-1||x===previous.ix||y===previous.iy||x+block===previous.ix+previous.nx||y+block===previous.iy+previous.ny)flag(i,j);
 }}
 if(overlap){const limit=dirty.length*.6;for(const [k,p] of primitives){if(rebuilt>limit)break;const old=previous.primitives.get(k);if(old!==p){invalidate(old);invalidate(p)}}if(rebuilt<=limit)for(const [k,p] of previous.primitives){if(rebuilt>limit)break;if(!primitives.has(k))invalidate(p)}}else rebuilt=dirty.length;
 const full=!overlap||rebuilt>dirty.length*.6;
 if(!full&&!rebuilt&&same&&previous.vector)return {get path(){return vectorPath(previous.vector)},loops:previous.loops,vertices:previous.vertices,x0:minX,y0:minY,x1:maxX,y1:maxY,field:{...previous,primitives},rebuilt:0,reused:dirty.length,painted:0,skipped:primitives.size,shifted:false};
 if(full){mask=new Uint8Array(nx*ny);rebuilt=dirty.length}else{
  mask=same?previous.mask.slice():new Uint8Array(nx*ny);
  if(!same){const x0=Math.max(ix,previous.ix),x1=Math.min(ix+nx,previous.ix+previous.nx),y0=Math.max(iy,previous.iy),y1=Math.min(iy+ny,previous.iy+previous.ny);
   for(let y=y0;y<y1;y++){const start=(y-previous.iy)*previous.nx+x0-previous.ix;mask.set(previous.mask.subarray(start,start+x1-x0),(y-iy)*nx+x0-ix)}
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)if(dirty[i+j*cols])for(let y=j*block;y<(j+1)*block;y++)mask.fill(0,y*nx+i*block,y*nx+(i+1)*block);
 }
 // Integral image of dirty blocks: reject primitives that cannot paint a
 // changed sample before solving their ellipse or bridge scanlines.
 const pitch=cols+1,prefix=full?null:new Uint16Array(pitch*(rows+1));
 if(prefix)for(let y=0;y<rows;y++){let row=0;for(let x=0;x<cols;x++){row+=dirty[x+y*cols];prefix[(y+1)*pitch+x+1]=prefix[y*pitch+x+1]+row}}
 function touchesDirty(p){const x0=Math.max(0,Math.floor((p.x0-ix)/block)),x1=Math.min(cols-1,Math.floor((p.x1-ix)/block)),y0=Math.max(0,Math.floor((p.y0-iy)/block)),y1=Math.min(rows-1,Math.floor((p.y1-iy)/block));if(x0>x1||y0>y1)return false;return prefix[(y1+1)*pitch+x1+1]-prefix[y0*pitch+x1+1]-prefix[(y1+1)*pitch+x0]+prefix[y0*pitch+x0]>0}
 let painted=0,skipped=0;
 function paint(p){const y0=Math.max(1,p.y0-iy),y1=Math.min(ny-2,p.y1-iy);for(let y=y0;y<=y1;y++){
  const dy=(iy+y+.5)*cell-p.y;let lo,hi;
  if(p.A){const B=p.B*dy,D=B*B-4*p.A*(p.C*dy*dy-1);if(D<0)continue;const root=Math.sqrt(D);lo=(-B-root)/(2*p.A);hi=(-B+root)/(2*p.A)}
  else{lo=-Infinity;hi=Infinity;const d=p.dx, e=p.dy,b=dy*e,c=dy*d;
   if(Math.abs(d)<1e-10){if(b<0||b>p.d2)continue}else{const l=-b/d,h=(p.d2-b)/d;lo=Math.min(l,h);hi=Math.max(l,h)}
   if(Math.abs(e)<1e-10){if(Math.abs(c)>p.w)continue}else{const l=(c-p.w)/e,h=(c+p.w)/e;lo=Math.max(lo,Math.min(l,h));hi=Math.min(hi,Math.max(l,h))}if(lo>hi)continue;
  }
  const l=Math.max(1,Math.ceil((p.x+lo)/cell-ix-.5-1e-9)),h=Math.min(nx-2,Math.floor((p.x+hi)/cell-ix-.5+1e-9));if(l>h)continue;
  if(full)mask.fill(1,y*nx+l,y*nx+h+1);else{const row=Math.floor(y/block)*cols;for(let i=Math.floor(l/block);i<=Math.floor(h/block);i++)if(dirty[row+i])mask.fill(1,y*nx+Math.max(l,i*block),y*nx+Math.min(h+1,(i+1)*block))}
 }}
 if(full){for(const p of primitives.values())paint(p);painted=primitives.size}else if(rebuilt)for(const p of primitives.values())if(touchesDirty(p)){paint(p);painted++}else skipped++;
 const reused=dirty.length-rebuilt;
 // Join all local occupancy blocks before tracing. Internal block edges do
 // not enter the path. Packed directed edges avoid allocating an object per side.
 const stride=nx+1,edges=new Uint8Array(stride*(ny+1)),starts=[];
 // A solitary primitive has no occupied samples outside its conservative
 // paint bounds. Keep the same world lattice, traversal order and contour.
 const only=primitives.size===1?primitives.values().next().value:null;
 const scanY0=only?Math.max(1,only.y0-iy):1,scanY1=only?Math.min(ny-1,only.y1-iy+1):ny-1;
 const scanX0=only?Math.max(1,only.x0-ix):1,scanX1=only?Math.min(nx-1,only.x1-ix+1):nx-1;
 function mark(v,bit){if(!edges[v])starts.push(v);edges[v]|=bit}
 // Each byte is 0 or 1. Scan four samples at a time; a word with no
 // exposed side cannot contribute to a contour. Preserve row-major edge
 // insertion order, including ambiguous diagonal contacts.
 if(littleEndian){const words=new Uint32Array(mask.buffer,mask.byteOffset,mask.byteLength/4),pitch=nx/4;
 const firstWord=only?Math.floor(scanX0/4):0,lastWord=only?Math.ceil(scanX1/4):pitch;
 for(let j=scanY0;j<scanY1;j++)for(let i=firstWord;i<lastWord;i++){const k=i+j*pitch,v=words[k];if(!v)continue;
  const top=v&~words[k-pitch],bottom=v&~words[k+pitch],left=v&~((v<<8)|(i?words[k-1]>>>24:0)),right=v&~((v>>>8)|(i+1<pitch?words[k+1]<<24:0));
  let bits=top|bottom|left|right;while(bits){const bit=bits&-bits,offset=(31-Math.clz32(bit))>>>3,a=i*4+offset+j*stride,b=a+1,c=b+stride,d=a+stride;
   if(top&bit)mark(a,1);if(right&bit)mark(b,2);if(bottom&bit)mark(c,4);if(left&bit)mark(d,8);bits^=bit;
  }
 }
 }else{
  // The byte-alignment trick is little-endian; preserve the scalar reference
  // on other architectures.
  for(let j=scanY0;j<scanY1;j++)for(let i=scanX0;i<scanX1;i++){const k=i+j*nx;if(!mask[k])continue;const a=i+j*stride,b=a+1,c=b+stride,d=a+stride;if(!mask[k-nx])mark(a,1);if(!mask[k+1])mark(b,2);if(!mask[k+nx])mark(c,4);if(!mask[k-1])mark(d,8)}
 }
 const loops=[];let vertices=0;
 for(const first of starts)while(edges[first]){let a=first,last=0,firstDir=0,closed=false;const turns=[];
  do{const bits=edges[a],dir=bits&1?1:bits&2?2:bits&8?8:bits&4?4:0;if(!dir)break;if(!firstDir)firstDir=dir;if(dir!==last)turns.push(a);last=dir;edges[a]&=~dir;a+=dir===1?1:dir===2?stride:dir===4?-1:-stride;if(a===first){closed=true;break}}while(true);
  if(!closed)continue;if(last===firstDir)turns.shift();if(turns.length<3)continue;
  const n=turns.length;vertices+=n;
  // Contour runs are axis-aligned. Use scalar coordinates rather than
  // allocating two arrays of point objects and evaluating two hypot per turn.
  const xy=new Float64Array(n*2);
  for(let i=0;i<n;i++){const a=turns[(i+n-1)%n],p=turns[i],b=turns[(i+1)%n],ax=(ix+a%stride)*cell,ay=(iy+Math.floor(a/stride))*cell,px=(ix+p%stride)*cell,py=(iy+Math.floor(p/stride))*cell,bx=(ix+b%stride)*cell,by=(iy+Math.floor(b/stride))*cell;
   const k1=Math.min(.22,cell*.65/Math.max(cell,Math.abs(px-ax)+Math.abs(py-ay))),k2=Math.min(.22,cell*.65/Math.max(cell,Math.abs(bx-px)+Math.abs(by-py)));
   xy[2*i]=px+(ax-px)*k1+(bx-px)*k2;xy[2*i+1]=py+(ay-py)*k1+(by-py)*k2;
  }
  loops.push(xy);
 }
 // Materialize the exact Canvas path only if it is actually drawn. Dense
 // overview rendering may use a much smaller display path or the GPU loops.
 const vector={loops,path:null};
 return {get path(){return vectorPath(vector)},loops,vertices,x0:minX,y0:minY,x1:maxX,y1:maxY,field:{cell,ix,iy,nx,ny,mask,primitives,vector,loops,vertices},rebuilt,reused,painted,skipped,shifted:!same&&!full};
}
function drawOrganLabels(ctx,world,g,camera,viewport){
 const {x,y,zoom}=camera,{w,h}=viewport;
 if(world.organs){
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
}
const overviewCache=new WeakMap(),overviewRevisions=new WeakMap();
// At overview scale, preserve the connected footprint but shade functional
// regions as units. No per-lobe gradient, clipping, organelle or flow particle.
// Screen-space detail is continuous. All anatomy uses vector paths, batched
// by pigment and opacity; no per-tissue clipping or offscreen textures.
function smoothstep(a,b,x){const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)}
function detailWeight(q,zoom,density){return smoothstep(9,24,q.ry*zoom)*(1-.84*smoothstep(70,450,density))}
// Mature organs are painted as a continuous functional region at overview
// scales. Keep individual cores only where they are large enough to read.
// Use the full live organ size, independent of the camera's visible subset.
function organAnatomyWeight(q,zoom,size,inspect){return inspect?1:1-smoothstep(48,180,size)*(1-smoothstep(24,44,q.ry*zoom))}
function organKey(p){return p.organ==null?null:p.team+':'+p.role+':'+p.organ}
// Overview transport follows real flux, not a random subset of tissue IDs.
// A mature organ has one dominant route seed per projected 128px region.
// Extend it by an actual downstream edge, then join unbranched runs.
function createTransportCollector(zoom,organSizes,inspect=false){
 const fine=[],seeds=new Map(),outgoing=new Map();let candidates=0;
 function better(a,b){return !b||a.rank>b.rank||(a.rank===b.rank&&(a.from.p.id<b.from.p.id||(a.from.p.id===b.from.p.id&&a.to.p.id<b.to.p.id)))}
 function add(bond){const {a,b,e}=bond,key=a.renderOrganKey===undefined?organKey(a.p):a.renderOrganKey,other=b.renderOrganKey===undefined?organKey(b.p):b.renderOrganKey,flow=e.flow||0;
  if(key===null||key!==other){fine.push(bond);return}
  if(Math.abs(flow)<=.012)return;
  const size=organSizes.get(key)||1;
  if(inspect||size<=48||organAnatomyWeight(a,zoom,size,false)>.1||organAnatomyWeight(b,zoom,size,false)>.1){if((e.a*17+e.b*31)%5===0)fine.push(bond);return}
  const from=flow>0?a:b,to=flow>0?b:a,rank=Math.floor(Math.log2(Math.abs(flow)/.012)*4),route={from,to,e,rank};candidates++;
  if(better(route,outgoing.get(from.p.id)))outgoing.set(from.p.id,route);
  const tile=key+':'+Math.floor((a.x+b.x)*zoom/256)+':'+Math.floor((a.y+b.y)*zoom/256);
  if(better(route,seeds.get(tile)))seeds.set(tile,route);
 }
 function finish(){const selected=new Set();for(const route of seeds.values()){selected.add(route);const next=outgoing.get(route.to.p.id);if(next&&next.to.p.id!==route.from.p.id)selected.add(next)}
  const ins=new Map(),outs=new Map(),paths=[],seen=new Set();
  function link(map,id,r){let arr=map.get(id);if(!arr){arr=[];map.set(id,arr)}arr.push(r)}
  for(const r of selected){link(outs,r.from.p.id,r);link(ins,r.to.p.id,r)}
  function walk(r){const path=[r.from];while(r&&!seen.has(r)){seen.add(r);path.push(r.to);const id=r.to.p.id,next=outs.get(id);r=next?.length===1&&ins.get(id)?.length===1?next[0]:null}paths.push(path)}
  for(const r of selected)if(!seen.has(r)&&(ins.get(r.from.p.id)?.length!==1||outs.get(r.from.p.id)?.length!==1))walk(r);
  for(const r of selected)if(!seen.has(r))walk(r);
  return {fine,paths,candidates,segments:selected.size,selected};
 }
 return {add,finish};
}
function transportRoutes(bonds,zoom,organSizes,inspect=false){const c=createTransportCollector(zoom,organSizes,inspect);for(const b of bonds)c.add(b);return c.finish()}
// Only route topology is retained. Current coordinates are always supplied
// by the caller. A changed edge classification, rank, tile or organ invalidates
// the plan before any route is drawn.
function createTransportCache(){
 let previous=null,misses=0,cooldown=0;const stats={builds:0,reuses:0,bypasses:0};
 function update(bonds,zoom,sizes,inspect=false){
  const n=bonds.length;
  if(cooldown>0){cooldown--;stats.bypasses++;return {...transportRoutes(bonds,zoom,sizes,inspect),reused:false}}
  function classify(b,i,stamp,write){
   const {a,b:q,e}=b,key=a.renderOrganKey===undefined?organKey(a.p):a.renderOrganKey,other=q.renderOrganKey===undefined?organKey(q.p):q.renderOrganKey,flow=e.flow||0;
   let kind=0,rank=0,tx=0,ty=0;
   if(key===null||key!==other)kind=1;
   else if(Math.abs(flow)>.012){const size=sizes.get(key)||1;
    if(inspect||size<=48||organAnatomyWeight(a,zoom,size,false)>.1||organAnatomyWeight(q,zoom,size,false)>.1)kind=(e.a*17+e.b*31)%5===0?1:0;
    else{kind=flow>0?2:3;rank=Math.floor(Math.log2(Math.abs(flow)/.012)*4);tx=Math.floor((a.x+q.x)*zoom/256);ty=Math.floor((a.y+q.y)*zoom/256)}
   }
   const j=i*6;
   if(write){stamp.data[j]=e.a;stamp.data[j+1]=e.b;stamp.data[j+2]=kind;stamp.data[j+3]=rank;stamp.data[j+4]=tx;stamp.data[j+5]=ty;stamp.keys[i]=kind>=2?key:null;return true}
   return stamp.data[j]===e.a&&stamp.data[j+1]===e.b&&stamp.data[j+2]===kind&&stamp.data[j+3]===rank&&stamp.data[j+4]===tx&&stamp.data[j+5]===ty&&stamp.keys[i]===(kind>=2?key:null);
  }
  if(previous&&previous.n===n&&previous.inspect===inspect&&bonds.every((b,i)=>classify(b,i,previous,false))){
   stats.reuses++;misses=0;
   const fine=previous.fine.map(i=>bonds[i]),paths=previous.paths.map(p=>p.map(([i,side])=>side?bonds[i].b:bonds[i].a));
   return {fine,paths,candidates:previous.candidates,segments:previous.segments,reused:true};
  }
  const r=transportRoutes(bonds,zoom,sizes,inspect);stats.builds++;
  if(!r.candidates||(previous&&++misses>=2)){previous=null;misses=0;cooldown=16;return {...r,reused:false}}
  const stamp={n,inspect,data:new Float64Array(n*6),keys:new Array(n),candidates:r.candidates,segments:r.segments,fine:[],paths:[]},indices=new Map(),vertices=new Map();
  for(let i=0;i<n;i++){const b=bonds[i];classify(b,i,stamp,true);indices.set(b,i);vertices.set(b.a.p.id,[i,0]);vertices.set(b.b.p.id,[i,1])}
  stamp.fine=r.fine.map(b=>indices.get(b));stamp.paths=r.paths.map(path=>path.map(q=>vertices.get(q.p.id)));previous=stamp;
  return {...r,reused:false};
 }
 return {update,stats};
}
const transportCache=new WeakMap();
function drawAnatomy(ctx,parts,bonds,zoom,t,viewMode,density,staticOnly=false,organSizes=null){
 const batches=new Map();let detail=0,organelleCount=0,tile=0;const side=64/zoom;const tileOf=q=>Math.floor(q.x/side)+':'+Math.floor(q.y/side);
 function batch(color,alpha,stroke=false){const bucket=Math.round(clamp(alpha,0,1)*12);if(!bucket)return null;const key=tile+':'+color.join(',')+':'+bucket+':'+stroke;let b=batches.get(key);if(!b){b={path:new Path2D(),color,alpha:bucket/12,stroke};batches.set(key,b)}return b.path}
 function oval(path,q,x,y,rx,ry){if(!path)return;const co=Math.cos(q.angle),si=Math.sin(q.angle),px=q.x+co*x-si*y,py=q.y+si*x+co*y;path.moveTo(px+co*rx,py+si*rx);path.ellipse(px,py,rx,ry,q.angle,0,TAU);path.closePath()}
 function curve(path,q,x0,y0,x1,y1,x2,y2){if(!path)return;const co=Math.cos(q.angle),si=Math.sin(q.angle);path.moveTo(q.x+co*x0-si*y0,q.y+si*x0+co*y0);path.quadraticCurveTo(q.x+co*x1-si*y1,q.y+si*x1+co*y1,q.x+co*x2-si*y2,q.y+si*x2+co*y2)}
 for(const q of parts){const p=q.p,a=detailWeight(q,zoom,density)*organAnatomyWeight(q,zoom,organSizes?.get(organKey(p))||1,viewMode);if(a<.03)continue;tile=tileOf(q);const energy=clamp(p.energy/(p.mass*2.7),0,1);detail+=a;organelleCount++;
  const color=viewMode?palette[p.role]||palette[1]:palette[p.traits.indexOf(Math.max(...p.traits))===1?2:p.traits[0]>=p.traits[2]?0:1];
  // A single functional core stays readable under high density. Fine anatomy
  // fades in only when projected detail is high enough to distinguish it.
  const rich=a*smoothstep(.18,.65,a);
  oval(batch(color,a*(.44+.16*energy)),q,0,0,q.rx*.16,q.ry*.17);
  // Layered translucent cross-sections restore local volume without a gradient per lobe.
  oval(batch(color,rich*.18),q,-q.rx*.07,-q.ry*.10,q.rx*.77,q.ry*.70);
  oval(batch(color,rich*.12),q,-q.rx*.12,-q.ry*.19,q.rx*.48,q.ry*.39);
  if(!viewMode&&p.traits[0]>.24){const path=batch([157,211,118],rich*(.36+.24*energy)),n=Math.min(5,Math.ceil(p.traits[0]*5));for(let i=0;i<n;i++)oval(path,q,((i+.5)/n*2-1)*q.rx*.62,Math.sin(i*2.4+p.id)*q.ry*.24,q.rx*.115,q.ry*.095)}
  const line=batch(color,rich*(.35+.32*energy),true);
  if(p.role===0){for(let i=-1;i<=1;i++)curve(line,q,-q.rx*.48,i*q.ry*.24,0,(i+.32)*q.ry*.24,q.rx*.48,i*q.ry*.24)}
  else if(p.role===1)curve(line,q,-q.rx*.68,0,0,q.ry*.19,q.rx*.68,0);
  else if(p.role===2){for(let i=-1;i<=1;i++)curve(line,q,i*q.rx*.24,-q.ry*.36,(i+.32)*q.rx*.24,0,i*q.rx*.24,q.ry*.36)}
  else oval(batch(color,rich*.52),q,0,0,q.rx*.22,q.ry*.24);
  if(p.count<=4){oval(batch(color,rich*.42),q,-q.rx*.05,q.ry*.04,q.rx*.14,q.ry*.18);oval(line,q,-q.rx*.05,q.ry*.04,q.rx*.14,q.ry*.18)}
 }
 for(const {a,b,e} of bonds){tile=tileOf(a);const weight=Math.min(detailWeight(a,zoom,density),detailWeight(b,zoom,density)),flow=e.flow||0;if(weight<.18)continue;const rich=weight*smoothstep(.18,.65,weight);const line=batch(flow>=0?[179,216,177]:[162,205,226],rich*.34,true);if(line){line.moveTo(a.x,a.y);line.lineTo(b.x,b.y)}if(!staticOnly&&Math.abs(flow)>.035){const u=((t*.35*Math.sign(flow)+e.a*.137)%1+1)%1,spot=batch([213,241,200],rich*.85);if(spot){const x=a.x+(b.x-a.x)*u,y=a.y+(b.y-a.y)*u,r=1.3/zoom;spot.moveTo(x+r,y);spot.ellipse(x,y,r,r,0,0,TAU);spot.closePath()}}}
 ctx.lineWidth=1.05/zoom;ctx.lineCap='round';for(const b of batches.values()){if(b.stroke){ctx.strokeStyle=rgb(b.color,b.alpha);ctx.stroke(b.path)}else{ctx.fillStyle=rgb(b.color,b.alpha);ctx.fill(b.path)}}
 return {detail,organelleCount,batches:batches.size};
}
// Display-only LOD for dense colonies: progressively close minute interior
// cavities, not the exterior or the original occupancy field. The functional
// inspection mode bypasses this reduction. Reuse an unchanged display path.
const membraneLODCache=new WeakMap();
function membraneLOD(shape,zoom,density){
 const limit=9*smoothstep(120,450,density),band=Math.min(3,limit*.5);
 if(limit<=0||!shape.loops||shape.loops.length<2)return shape;
 const old=membraneLODCache.get(shape);if(old&&old.zoom===zoom&&old.limit===limit)return old.result;
 const bounds=shape.loops.map(a=>{let area=0,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;const n=a.length;
  for(let i=0;i<n;i+=2){const j=(i+2)%n,x=a[i],y=a[i+1];area+=x*a[j+1]-a[j]*y;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  return {a,area,x0,x1,y0,y1};
 }),islands=bounds.filter(b=>b.area>0),loops=[];let omitted=0,reduced=0;
 for(const {a,area,x0,x1,y0,y1} of bounds){const diameter=Math.max(x1-x0,y1-y0)*zoom;
  if(area>=0||diameter>=limit+band||islands.some(b=>b.x0>=x0&&b.x1<=x1&&b.y0>=y0&&b.y1<=y1)){loops.push(a);continue}
  // Geometrically close cavities over a small projected interval. Retain
  // nested independent islands and all exterior loops, without touching
  // the source loop arrays used by the functional inspection view.
  const f=smoothstep(limit,limit+band,diameter);if(f*diameter<.5){omitted++;continue}
  const n=a.length,b=new Float64Array(n),cx=(x0+x1)/2,cy=(y0+y1)/2;for(let i=0;i<n;i+=2){b[i]=cx+(a[i]-cx)*f;b[i+1]=cy+(a[i+1]-cy)*f}loops.push(b);reduced++;
 }
 let result=shape;
 if(omitted||reduced){const vector={loops,path:null},vertices=loops.reduce((n,a)=>n+a.length/2,0);
  // Inherit the exact geometry and bounds without spreading its lazy getter.
  result=Object.create(shape,{path:{get:()=>vectorPath(vector),enumerable:true},loops:{value:loops,enumerable:true},vertices:{value:vertices,enumerable:true},omitted:{value:omitted,enumerable:true},reduced:{value:reduced,enumerable:true}});
 }
 membraneLODCache.set(shape,{zoom,limit,result});return result;
}
// A mature, unified organ is sampled at a coarser screen-space pitch only
// while its smallest visible tissue can support at least five samples per
// minor radius. Inspection and highly magnified anatomy use the exact grid.
function organContourPitch(parts,zoom,size,inspect){
 if(inspect||size<=160||!parts.length)return 3;
 let minor=Infinity;for(const q of parts)minor=Math.min(minor,q.ry*zoom);
 return Math.min(3+1.5*smoothstep(160,280,size)*(1-smoothstep(24,44,minor)),Math.max(3,minor/5));
}
// One geometry snapshot per synchronous render. Never retain across simulation steps.
function prepareGeometry(world){
 const g=new Map(),bonds=[];
 for(const p of world.patches)if(p.mass>0)g.set(p.id,geometry(p));
 for(const e of world.edges){const a=g.get(e.a),b=g.get(e.b);if(!a||!b||a.p.team!==b.p.team)continue;
  bonds.push({a,b,e,mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},radius:Math.hypot(a.x-b.x,a.y-b.y)/2+Math.max(a.rx,b.rx)});
 }return {g,bonds};
}
function renderOrganOverview(ctx,world,camera,viewport,t,viewMode,staticOnly=false,gpu=null,prepared=prepareGeometry(world)){
 const revision=world.slotRevision??0;
 if(overviewRevisions.get(world)!==revision){overviewCache.delete(world);transportCache.delete(world);overviewRevisions.set(world,revision)}
 const {x,y,zoom}=camera,{w,h}=viewport,{g,bonds}=prepared,teams=new Map(),visible=(p,r)=>Math.abs(p.x-x)<w/zoom/2+r&&Math.abs(p.y-y)<h/zoom/2+r;
 const lod=new Map(),organSizes=new Map();let count=0,links=0;
 function group(p){let a=teams.get(p.team);if(!a){a={regions:new Map(),parts:[],bonds:[],veins:new Path2D(),damage:new Path2D(),guard:new Path2D()};teams.set(p.team,a)}return a}
 function region(a,p){const key=p.organ==null?'p'+p.id:'o'+p.role+':'+p.organ;let r=a.regions.get(key);if(!r){r={mass:0,energy:0,traits:[0,0,0],role:p.role,parts:[],bonds:[]};a.regions.set(key,r)}return r}
 function ellipse(path,q,f){path.moveTo(q.x+Math.cos(q.angle)*q.rx*f,q.y+Math.sin(q.angle)*q.rx*f);path.ellipse(q.x,q.y,q.rx*f,q.ry*f,q.angle,0,TAU);path.closePath()}
 function include(q){const p=q.p;if(lod.has(p.id))return;const a=group(p),r=region(a,p);lod.set(p.id,r);a.parts.push(q);r.parts.push(q);r.mass+=p.mass;r.energy+=p.energy;for(let i=0;i<3;i++)r.traits[i]+=p.traits[i]*p.mass;
  if(!staticOnly){if(p.damage>.08)ellipse(a.damage,q,1.025);if(p.chemical?.[1]>.08)ellipse(a.guard,q,1.08)}
 }
 for(const q of g.values()){const p=q.p,key=q.renderOrganKey=organKey(p);if(key!==null)organSizes.set(key,(organSizes.get(key)||0)+1);if(visible(q,q.rx*1.2)){count++;include(q)}}
 for(const {a,b,e,mid,radius} of bonds){if(!visible(mid,radius))continue;links++;include(a);include(b);const k=group(a.p);const bond={a,b,e};k.bonds.push(bond);const ra=lod.get(e.a),rb=lod.get(e.b);if(ra===rb)ra.bonds.push({a,b,e});
 }
 ctx.save();ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-x,-y);
 let cache=overviewCache.get(world);if(!cache){cache=new Map();overviewCache.set(world,cache)}const used=new Set();
 let routesByTeam=transportCache.get(world);if(!routesByTeam){routesByTeam=new Map();transportCache.set(world,routesByTeam)}for(const team of routesByTeam.keys())if(!teams.has(team))routesByTeam.delete(team);
 let regions=0,detail=0,organelleCount=0,batches=0,transportSegments=0,transportCandidates=0,transportPaths=0,transportReuses=0;for(const [team,a] of [...teams].sort((a,b)=>(a[0]===1)-(b[0]===1))){
  function outline(key,parts,bonds,pixelStep=3){if(!parts.length)return null;used.add(key);let c=cache.get(key);const screen={x0:x-w/zoom/2,y0:y-h/zoom/2,x1:x+w/zoom/2,y1:y+h/zoom/2},margin=24/zoom;
   const outside=c?.crop&&(screen.x0<c.crop.x0+margin||screen.y0<c.crop.y0+margin||screen.x1>c.crop.x1-margin||screen.y1>c.crop.y1-margin);
   const changed=!c||outside||Math.abs(c.pixelStep-pixelStep)>.05||(pixelStep===3&&c.pixelStep!==3)||c.parts.length!==parts.length||c.bonds.length!==bonds.length||bonds.some((b,i)=>c.bonds[i]!==b.e.a+":"+b.e.b+":"+b.e.count)||Math.abs(c.zoom-zoom)>.04||t<c.time||parts.some((q,i)=>{const z=c.parts[i];return !z||z.id!==q.p.id||Math.abs(z.x-q.x)*zoom>1.3||Math.abs(z.y-q.y)*zoom>1.3||Math.abs(z.rx-q.rx)*zoom>1||Math.abs(z.ry-q.ry)*zoom>1||Math.abs(z.angle-q.angle)>.06});
   if(changed){let crop=null,v=organContour(parts,bonds,zoom,c?.field,null,pixelStep);if(!v){const pad=96/zoom;crop=!outside&&c?.crop?c.crop:{x0:screen.x0-pad,y0:screen.y0-pad,x1:screen.x1+pad,y1:screen.y1+pad};v=organContour(parts,bonds,zoom,c?.field,crop,pixelStep)}if(!v){crop=null;const path=new Path2D();for(const q of parts)ellipse(path,q,1);for(const {a,b,e} of bonds)bridge(path,a,b,e,1);v={path,x0:Math.min(...parts.map(q=>q.x-q.rx)),x1:Math.max(...parts.map(q=>q.x+q.rx)),y0:Math.min(...parts.map(q=>q.y-q.rx)),y1:Math.max(...parts.map(q=>q.y+q.rx))}}c=Object.assign(v,{crop,pixelStep,parts:parts.map(q=>({id:q.p.id,x:q.x,y:q.y,rx:q.rx,ry:q.ry,angle:q.angle})),bonds:bonds.map(b=>b.e.a+":"+b.e.b+":"+b.e.count),zoom,time:t});cache.set(key,c)}return c;
  }
  const single=a.regions.size===1&&a.regions.values().next().value.bonds.length===a.bonds.length,step=single?organContourPitch(a.parts,zoom,organSizes.get(a.parts[0].renderOrganKey)||1,viewMode):3;
  const display=q=>q&&!viewMode?membraneLOD(q,zoom,count):q,shape=display(outline('team'+team,a.parts,a.bonds,step));if(!shape)continue;const pigments=[],base=team===1?[23,61,58]:[32,50,55],border=team===1?[195,236,205]:[89,121,119];
  for(const [key,r] of a.regions){regions++;const q=a.regions.size===1&&r.parts.length===a.parts.length&&r.bonds.length===a.bonds.length?shape:outline('region'+team+key,r.parts,r.bonds);if(!q)continue;const traits=r.traits.map(v=>v/r.mass),color=viewMode?palette[r.role]||palette[1]:physiologyColor({traits}),energy=clamp(r.energy/(r.mass*2.7),0,1),strength=.28+.30*energy;const c=color.map((v,i)=>Math.round(base[i]*(1-strength)+v*strength));pigments.push({shape:q,colors:[c.map(v=>Math.min(255,v+15)),c,c.map(v=>Math.round(v*.65))]})}
  if(!gpu||!gpu.render(ctx,camera,viewport,shape,pigments,base,border,team===1?2.25:1.5)){
   ctx.fillStyle=team===1?'#173d3a':'#203237';ctx.fill(shape.path);
   for(const r of pigments){const q=r.shape,grad=ctx.createLinearGradient(q.x0,q.y0,q.x1,q.y1);grad.addColorStop(0,rgb(r.colors[0]));grad.addColorStop(.55,rgb(r.colors[1]));grad.addColorStop(1,rgb(r.colors[2]));ctx.fillStyle=grad;ctx.fill(q.path)}
   ctx.strokeStyle=rgb(border);ctx.lineWidth=(team===1?2.25:1.5)/zoom;ctx.stroke(shape.path);
  }
  const d=drawAnatomy(ctx,a.parts,a.bonds,zoom,t,viewMode,count,staticOnly,organSizes);detail+=d.detail;organelleCount+=d.organelleCount;batches+=d.batches;
  let planner=routesByTeam.get(team);if(!planner){planner=createTransportCache();routesByTeam.set(team,planner)}const routes=planner.update(a.bonds,zoom,organSizes,viewMode);if(routes.reused)transportReuses++;transportSegments+=routes.segments+routes.fine.length;transportCandidates+=routes.candidates;transportPaths+=routes.paths.length+routes.fine.length;
  for(const {a:q,b:r} of routes.fine){a.veins.moveTo(q.x,q.y);a.veins.lineTo(r.x,r.y)}
  for(const route of routes.paths){a.veins.moveTo(route[0].x,route[0].y);for(let i=1;i<route.length;i++)a.veins.lineTo(route[i].x,route[i].y)}
  ctx.strokeStyle='#c2dfbd40';ctx.lineWidth=1/zoom;ctx.lineCap='round';ctx.stroke(a.veins);if(!staticOnly){ctx.strokeStyle='#91bfe0b0';ctx.lineWidth=1.5/zoom;ctx.stroke(a.guard);ctx.strokeStyle='#f28b70d9';ctx.lineWidth=2/zoom;ctx.stroke(a.damage)}
 }
 for(const key of cache.keys())if(!used.has(key))cache.delete(key);if(!staticOnly){drawRelations(ctx,g,visible,zoom,t);drawTissueEnergy(ctx,g,visible,zoom,viewMode,organSizes);if(viewMode)drawOrganLabels(ctx,world,g,camera,viewport)}
 ctx.restore();return {patches:g.size,visible:count,links,membranes:teams.size*2,regions,overview:true,detail,organelleCount,batches,transportSegments,transportCandidates,transportPaths,transportReuses};
}
function renderTissues(ctx,world,camera,viewport,t=world.time||0,viewMode=false){
 if(world.organs&&world.patches.length>=80)return renderOrganOverview(ctx,world,camera,viewport,t,viewMode);
 const {x,y,zoom}=camera,{w,h}=viewport;
 const g=new Map(),groups=new Map(),visible=(p,r)=>Math.abs(p.x-x)<w/zoom/2+r&&Math.abs(p.y-y)<h/zoom/2+r;
 for(const p of world.patches){if(p.mass<=0)continue;const q=geometry(p);g.set(p.id,q);if(!groups.has(p.team))groups.set(p.team,{outer:new Path2D(),inner:new Path2D(),parts:[],edges:[]});const group=groups.get(p.team);if(visible(q,q.rx*1.2)){lobe(group.outer,q,1.035,t);lobe(group.inner,q,1,t);group.parts.push(q)}}
 for(const e of world.edges){const a=g.get(e.a),b=g.get(e.b);if(!a||!b||a.p.team!==b.p.team)continue;const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};if(!visible(mid,Math.hypot(a.x-b.x,a.y-b.y)/2+Math.max(a.rx,b.rx)))continue;const group=groups.get(a.p.team);bridge(group.outer,a,b,e,1.09);bridge(group.inner,a,b,e,1);group.edges.push({a,b,e})}
 ctx.save();ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-x,-y);
 for(const [team,group] of [...groups].sort((a,b)=>(a[0]===1)-(b[0]===1))){
  ctx.fillStyle=team===1?'#c3eccd':'#597977';ctx.fill(group.outer);ctx.fillStyle=team===1?'#173d3a':'#203237';ctx.fill(group.inner);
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
 drawRelations(ctx,g,visible,zoom,t);drawTissueEnergy(ctx,g,visible,zoom,viewMode);
 if(viewMode)drawOrganLabels(ctx,world,g,camera,viewport);
 ctx.restore();
 return {patches:g.size,visible:[...groups.values()].reduce((s,q)=>s+q.parts.length,0),links:[...groups.values()].reduce((s,q)=>s+q.edges.length,0),membranes:groups.size*2};
}
// Retain the native-resolution, procedurally drawn membrane layer while its
// projection is stable. This is a private framebuffer, not an image asset.
function flowDirection(e){const flow=e.flow||0;return flow>.012?1:flow<-.012?-1:0}
function createTissueLayer(makeCanvas,options={}){
 let saved=null,surface=null,streak=0,directRemaining=0,worldRef=null,lastTime=-Infinity,lastRevision=-1;
 const stats={rebuilds:0,reuses:0,translated:0,directFrames:0};
 function clear(){saved=null;surface=null;streak=0;directRemaining=0;worldRef=null;lastTime=-Infinity;lastRevision=-1}
 const pad=48;
 // Capture only the body geometry that the padded layer actually renders.
 // Long bridges can enter the view even when both endpoint membranes are outside.
 function scope(prepared,camera,w,h){
  const {x,y,zoom}=camera,{g,bonds}=prepared,parts=new Map(),edges=[];
  const visible=(p,r)=>Math.abs(p.x-x)<w/zoom/2+r&&Math.abs(p.y-y)<h/zoom/2+r;
  for(const q of g.values())if(visible(q,q.rx*1.2))parts.set(q.p.id,q.p);
  for(const {a,b,e,mid,radius} of bonds){if(!visible(mid,radius))continue;
   edges.push(e);parts.set(a.p.id,a.p);parts.set(b.p.id,b.p);
  }return {parts,edges};
 }
 function snapshot(prepared,camera,w,h){const current=scope(prepared,camera,w,h);return {parts:new Map([...current.parts].map(([id,p])=>[id,{id,team:p.team,role:p.role,organ:p.organ,mass:p.mass,x:p.x,y:p.y,rx:p.rx,ry:p.ry,angle:p.angle||0,energy:p.energy/p.mass,traits:p.traits.slice()}])),edges:current.edges.map(e=>({a:e.a,b:e.b,count:e.count,direction:flowDirection(e)}))}}
 function canReuse(world,camera,view,t,mode,prepared){
  if(!saved||saved.world!==world||saved.mode!==mode||saved.w!==view.w||saved.h!==view.h||saved.dpr!==(view.dpr||1)||t<saved.time||t-saved.time>.16)return null;
  const z=camera.zoom,scale=z/saved.zoom;if(Math.abs(scale-1)>.035)return null;
  // Estimate common translation from the previously rendered tissue, not the
  // camera. Residual deformation and changed visible topology still invalidate.
  let tx=0,ty=0,mass=0;
  for(const p of world.patches){const q=saved.parts.get(p.id);if(!q||p.mass<=0)continue;const m=Math.min(p.mass,q.mass);tx+=(p.x-q.x)*m;ty+=(p.y-q.y)*m;mass+=m}
  if(mass){tx/=mass;ty/=mass}
  function valid(tx,ty){const dx=(saved.x+tx-camera.x)*z,dy=(saved.y+ty-camera.y)*z;
   if(Math.abs(dx)+view.w/2>(view.w/2+pad)*scale||Math.abs(dy)+view.h/2>(view.h/2+pad)*scale)return null;
   const current=scope(prepared,{x:saved.x+tx,y:saved.y+ty,zoom:saved.zoom},view.w+2*pad,view.h+2*pad);
   if(current.parts.size!==saved.parts.size||current.edges.length!==saved.edges.length)return null;
   for(const [id,p] of current.parts){const q=saved.parts.get(id);if(!q||p.team!==q.team||p.role!==q.role||p.organ!==q.organ)return null;
    if(Math.abs(p.x-q.x-tx)*z>1.2||Math.abs(p.y-q.y-ty)*z>1.2||Math.abs(Math.sqrt(p.mass)-Math.sqrt(q.mass))*4.1*z>.85||Math.abs(p.rx-q.rx)*z>.85||Math.abs(p.ry-q.ry)*z>.85||Math.abs((p.angle||0)-q.angle)>.06||Math.abs(p.energy/p.mass-q.energy)>.06||p.traits.some((v,j)=>Math.abs(v-q.traits[j])>.035))return null;
   }
   for(let i=0;i<current.edges.length;i++){const e=current.edges[i],q=saved.edges[i];if(e.a!==q.a||e.b!==q.b||e.count!==q.count||flowDirection(e)!==q.direction)return null}
   return {tx,ty};
  }
  return valid(tx,ty)||(Math.abs(tx)+Math.abs(ty)>1e-8?valid(0,0):null);
 }
 function drawEffects(ctx,world,camera,view,t,mode,prepared){
  const {x,y,zoom}=camera,{w,h}=view,{g,bonds}=prepared,visible=(p,r)=>Math.abs(p.x-x)<w/zoom/2+r&&Math.abs(p.y-y)<h/zoom/2+r;
  const guard=new Path2D(),damage=new Path2D(),flows=new Map();let density=0;
  for(const q of g.values()){const p=q.p;if(!visible(q,q.rx*1.2))continue;density++;
   for(const [active,path,f] of [[p.damage>.08,damage,1.025],[p.chemical?.[1]>.08,guard,1.08]])if(active){path.moveTo(q.x+Math.cos(q.angle)*q.rx*f,q.y+Math.sin(q.angle)*q.rx*f);path.ellipse(q.x,q.y,q.rx*f,q.ry*f,q.angle,0,TAU);path.closePath()}
  }
  ctx.save();ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-x,-y);
  for(const {a,b,e} of bonds){if(Math.abs(e.flow||0)<=.035||(!visible(a,a.rx)&&!visible(b,b.rx)))continue;const weight=Math.min(detailWeight(a,zoom,density),detailWeight(b,zoom,density));const alpha=Math.round(weight*smoothstep(.18,.65,weight)*.85*12);if(weight<.18||alpha<1)continue;const key=Math.floor(a.x*zoom/64)+':'+Math.floor(a.y*zoom/64)+':'+alpha;let f=flows.get(key);if(!f){f={path:new Path2D(),alpha:alpha/12};flows.set(key,f)}const flow=f.path,u=((t*.35*Math.sign(e.flow)+e.a*.137)%1+1)%1,px=a.x+(b.x-a.x)*u,py=a.y+(b.y-a.y)*u,r=1.3/zoom;flow.moveTo(px+r,py);flow.ellipse(px,py,r,r,0,0,TAU);flow.closePath()}
  for(const f of flows.values()){ctx.fillStyle=rgb([213,241,200],f.alpha);ctx.fill(f.path)}ctx.strokeStyle='#91bfe0b0';ctx.lineWidth=1.5/zoom;ctx.stroke(guard);ctx.strokeStyle='#f28b70d9';ctx.lineWidth=2/zoom;ctx.stroke(damage);drawRelations(ctx,g,visible,zoom,t);drawTissueEnergy(ctx,g,visible,zoom,mode);if(mode)drawOrganLabels(ctx,world,g,camera,view);ctx.restore();
 }
 function render(ctx,world,camera,view,t,mode=false){
  if(!world.organs||world.patches.length<80||(view.w+2*pad)*(view.h+2*pad)*(view.dpr||1)**2>16000000){clear();return renderTissues(ctx,world,camera,view,t,mode)}
  // A framebuffer is useful when it survives several frames. If successive
  // frames invalidate it, skip the redundant full-screen clear and copy.
  // Probe retention again after a bounded burst so calm tissue recovers reuse.
  if(worldRef!==world||t<lastTime||lastRevision!==(world.slotRevision??0)){clear();worldRef=world;lastRevision=world.slotRevision??0}
  const advanced=t>lastTime;lastTime=t;
  const prepared=prepareGeometry(world);
  let offset=canReuse(world,camera,view,t,mode,prepared);
  if(options.adaptiveDirect!==false){
   if(offset)streak=0;
   else if(saved&&advanced&&++streak>=3){directRemaining=4;streak=0}
   if(directRemaining>0){directRemaining--;saved=null;stats.directFrames++;
    ctx.save();ctx.translate(-pad,-pad);
    const result=renderOrganOverview(ctx,world,camera,{w:view.w+2*pad,h:view.h+2*pad,dpr:view.dpr||1},t,mode,true,options.gpu,prepared);
    ctx.restore();drawEffects(ctx,world,camera,view,t,mode,prepared);return result;
   }
  }
  if(!offset){
   if(!surface)surface=makeCanvas();const w=view.w+pad*2,h=view.h+pad*2,dpr=view.dpr||1,sw=Math.ceil(w*dpr),sh=Math.ceil(h*dpr);if(surface.width!==sw||surface.height!==sh){surface.width=sw;surface.height=sh}const c=surface.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
   const result=renderOrganOverview(c,world,camera,{w,h,dpr},t,mode,true,options.gpu,prepared);
   saved={world,mode,time:t,x:camera.x,y:camera.y,zoom:camera.zoom,w:view.w,h:view.h,dpr,result,...snapshot(prepared,camera,w,h)};stats.rebuilds++;offset={tx:0,ty:0};
  }else {stats.reuses++;if(Math.abs(offset.tx)+Math.abs(offset.ty)>.05)stats.translated++}
  const scale=camera.zoom/saved.zoom,dx=(saved.x+offset.tx-camera.x)*camera.zoom,dy=(saved.y+offset.ty-camera.y)*camera.zoom,w=(view.w+2*pad)*scale,h=(view.h+2*pad)*scale;
  ctx.drawImage(surface,view.w/2+dx-w/2,view.h/2+dy-h/2,w,h);drawEffects(ctx,world,camera,view,t,mode,prepared);return saved.result;
 }
 return {render,stats,clear};
}
const api={geometry,renderTissues,organContour,detailWeight,organAnatomyWeight,organContourPitch,transportRoutes,createTransportCache,membraneLOD,createTissueLayer};if(typeof module!=='undefined')module.exports=api;else root.TissueRender=api;
})(typeof window==='undefined'?globalThis:window);
