/* Vector-only renderer. Shapes and hues follow the live physiological state. */
function visualPalette(c){
 const [p,h,m]=c.traits, total=p+h+m+.2, a=(p+.07)/total,b=(h+.06)/total,d=(m+.07)/total;
 const hue=Math.atan2(a*Math.sin(2.15)+b*Math.sin(.28)+d*Math.sin(3.95),a*Math.cos(2.15)+b*Math.cos(.28)+d*Math.cos(3.95))*180/Math.PI;
 return (hue+360)%360;
}
const morphCache=new Map(),bodyCache=new Map();let morphWorld=null,morphTime=-1,visualDensity=0,bodyPixels=0;
const BODY_PIXEL_BUDGET=12000000;
const unit48=Array.from({length:48},(_,j)=>{const a=j*Math.PI/24;return [a,Math.cos(a),Math.sin(a)]});
const unit24=unit48.filter((_,i)=>i%2===0),unit32=Array.from({length:32},(_,j)=>{const a=j*Math.PI/16;return [a,Math.cos(a),Math.sin(a)]});
function beginVisualFrame(t,count){
 if(morphWorld!==world){morphWorld=world;morphCache.clear();bodyCache.clear();bodyPixels=0;morphTime=-1}
 visualDensity=count;
 if(t!==morphTime){for(const [id,q] of morphCache)if(t-q.time>2)morphCache.delete(id);for(const [id,q] of bodyCache)if(t-q.seen>1){bodyPixels-=q.size*q.size;bodyCache.delete(id)}morphTime=t}
}
function smoothMorph(c,t){
 let q=morphCache.get(c.id);
 if(!q||t<q.time){q={time:t,v:c.traits.slice(),n:c.niche.slice(),heading:c.heading};morphCache.set(c.id,q);return q}
 const dt=Math.max(0,t-q.time),k=1-Math.exp(-dt*5),turn=Math.atan2(Math.sin(c.heading-q.heading),Math.cos(c.heading-q.heading));
 for(let i=0;i<3;i++)q.v[i]+=(c.traits[i]-q.v[i])*k;
 for(let i=0;i<4;i++)q.n[i]+=(c.niche[i]-q.n[i])*k;
 q.heading+=turn*(1-Math.exp(-dt*12));q.time=t;return q;
}
function visualDetail(scale,own,density){
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 const pressure=smooth((density-18)/64),threshold=own?12:18+pressure*24;
 return smooth((scale-threshold)/(own?16:32));
}
function visualCell(c,t){
 const r=world.r(c),morph=smoothMorph(c,t),v=morph.v,n=morph.n,heading=morph.heading,ownCell=c.team===1,scale=r*zoom;
 const detail=visualDetail(scale,ownCell,visualDensity),hue=tissueView&&ownCell?[96,190,20,47][c.tissue.indexOf(Math.max(...c.tissue))]:visualPalette({traits:v}),sat=34+Math.max(...v)*24,light=ownCell?72:62;
 const color=(l,a=1,s=sat)=>`hsla(${hue},${s}%,${l}%,${a})`;
 const co=Math.cos(heading),si=Math.sin(heading),phase=c.phase,osc=t*1.6-phase,outline=Math.min(1,scale/13),unit=scale<18?unit24:unit32;
 const shape=(a,f)=>1+outline*(.035*Math.sin(3*a+phase)+.028*Math.sin(5*a-osc)+.32*v[0]*(2*f*f-1)+.31*v[1]*Math.max(0,f)**4-.16*v[1]*Math.max(0,-f)**2+.115*v[2]*Math.cos(6*a+phase)+.12*n[0]*Math.cos(8*a+phase));
 let points;
 const contour=()=>points||(points=unit.map(([a,x,y])=>{const s=r*shape(a,x*co+y*si);return [x*s,y*s]}));
 const globalContext=ctx;
 const membrane=(f=1,ctx=globalContext)=>{const points=contour();ctx.beginPath();const last=points[points.length-1],first=points[0];ctx.moveTo((last[0]+first[0])*f/2,(last[1]+first[1])*f/2);for(let j=0;j<points.length;j++){const [x,y]=points[j],next=points[(j+1)%points.length];ctx.quadraticCurveTo(x*f,y*f,(x+next[0])*f/2,(y+next[1])*f/2)}ctx.closePath()};
 ctx.save();ctx.translate(c.x,c.y);
 // The same membrane, radial lighting and nucleus at every readable zoom.
 if(scale<6){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=color(28);ctx.fill();ctx.strokeStyle=color(light,.85);ctx.lineWidth=.85/zoom;ctx.stroke();ctx.restore();return}
 const tail=(1-Math.min(1,c.degree*.5))*Math.max(0,Math.min(1,(.68-v[0])*5))*detail;
 if(tail>.015){ctx.strokeStyle=color(light,.56*tail);ctx.lineWidth=Math.max(.65,r*.055);ctx.lineCap='round';ctx.beginPath();for(let j=0;j<=12;j++){const u=j/12,len=r*(.83+u*(.65+c.adapt[1]*1.1)*tail),off=Math.sin(j*.68-t*7+phase)*r*.19*u*tail,x=-co*len+si*off,y=-si*len-co*off;j?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke()}
 const filter=Math.max(0,Math.min(1,(n[0]-.085)*3))*detail;
 if(filter>.015){ctx.strokeStyle=color(74,.55*filter);ctx.lineWidth=Math.max(.55,r*.025);ctx.beginPath();for(let j=0;j<12;j++){const a=j*Math.PI/6+phase,rr=r*shape(a,Math.cos(a-heading))*.97,len=r*(1+filter*(.17+n[0]*.63));ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);ctx.quadraticCurveTo(Math.cos(a+.13)*len,Math.sin(a+.13)*len,Math.cos(a+.3)*len,Math.sin(a+.3)*len)}ctx.stroke()}
 const drawBody=bc=>{
 membrane(1,bc);const g=bc.createRadialGradient(-r*.34,-r*.38,r*.04,0,0,r*1.12);g.addColorStop(0,color(39));g.addColorStop(.65,color(25));g.addColorStop(1,color(15));bc.fillStyle=g;bc.fill();bc.strokeStyle=color(light,.95);bc.lineWidth=Math.max(.85/zoom,r*.047);bc.stroke();
 if(detail>.02){membrane(.86,bc);bc.strokeStyle=color(74,.25*detail);bc.lineWidth=Math.max(.5,r*.021);bc.stroke()}
 // Organelle shapes stay inside the membrane without a per-cell clipping pass.
 const amount=Math.min(11,v[0]*(5+detail)+c.roles[0]*(2+3*detail)),organs=[];bc.fillStyle='rgba(112,177,128,.68)';bc.beginPath();
 for(let i=0;i<Math.ceil(amount);i++){const a=i*2.39996+phase,rr=r*(.33+.13*Math.sin(i*1.8)**2),x=Math.cos(a)*rr,y=Math.sin(a)*rr,angle=a+.8,size=Math.min(1,amount-i),rx=r*(.11+v[0]*.08)*size,ry=r*.055*size,cx=Math.cos(angle),sy=Math.sin(angle);bc.moveTo(x+cx*rx,y+sy*rx);bc.ellipse(x,y,rx,ry,angle,0,Math.PI*2);organs.push([x,y,cx,sy,rx])}bc.fill();
 if(detail>.04){bc.strokeStyle=`rgba(179,224,153,${.62*detail})`;bc.lineWidth=r*.023;bc.stroke();bc.beginPath();for(const [x,y,cx,sy,rx] of organs){bc.moveTo(x-cx*rx*.45,y-sy*rx*.45);bc.lineTo(x+cx*rx*.45,y+sy*rx*.45)}bc.stroke()}
 const nrx=r*(.22+v[1]*.07),nry=r*(.18+v[2]*.08);bc.beginPath();bc.ellipse(-r*.10,r*.03,nrx,nry,phase,0,Math.PI*2);bc.fillStyle=color(48,.92);bc.fill();bc.strokeStyle=color(78,.42+.23*detail);bc.lineWidth=Math.max(.5,r*.027);bc.stroke();bc.beginPath();bc.ellipse(-r*.15,-r*.035,nrx*.42,nry*.38,phase,0,Math.PI*2);bc.fillStyle=color(75,.60);bc.fill();
 const armor=Math.max(0,Math.min(1,(v[2]-.18)*4))*detail;
 if(armor>.015){bc.strokeStyle=`rgba(157,205,234,${.76*armor})`;bc.lineWidth=r*.055;bc.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4+phase;for(let j=-1;j<=1;j++){const aa=a+j*.16,rr=r*shape(aa,Math.cos(aa-heading))*(j===0?1+.08*armor:1.015);j===-1?bc.moveTo(Math.cos(aa)*rr,Math.sin(aa)*rr):bc.lineTo(Math.cos(aa)*rr,Math.sin(aa)*rr)}}bc.stroke()}
 };
 // Reuse the full vector body at readable overview sizes; do not replace its anatomy.
 if(ownCell||scale<6||visualDensity<15)drawBody(ctx);
 else {
  const distant=scale<18,px=Math.ceil(zoom*view.dpr*8)/8,extent=r*1.52,size=Math.ceil(extent*2*px/16)*16;
  const period=distant?.32:.10;

  let cache=bodyCache.get(c.id);
  const distance=cache?Math.abs(Math.atan2(Math.sin(heading-cache.heading),Math.cos(heading-cache.heading))):Infinity;
  const drift=cache?Math.max(...v.map((x,i)=>Math.abs(x-cache.v[i])),Math.abs(n[0]-cache.n0)):Infinity;
  if(size>1024||bodyPixels-(cache?cache.size*cache.size:0)+size*size>BODY_PIXEL_BUDGET){drawBody(ctx)}else{
  if(!cache||cache.size!==size||Math.abs(cache.px-px)>.015||Math.abs(cache.r-r)>(distant?.35/zoom:.15)||Math.abs(cache.detail-detail)>.05||distance>(distant?.32:.15)||drift>(distant?.045:.018)||t>cache.due||t<cache.time){
   const fresh=!cache;
   if(fresh){const canvas=document.createElement("canvas");cache={canvas,bc:canvas.getContext("2d")};bodyCache.set(c.id,cache)}
   const canvas=cache.canvas;if(cache.size!==size){bodyPixels+=size*size-(cache.size||0)**2;canvas.width=canvas.height=size}
   const bc=cache.bc;bc.setTransform(1,0,0,1,0,0);bc.clearRect(0,0,size,size);bc.setTransform(px,0,0,px,size/2,size/2);bc.lineCap=ctx.lineCap;bc.lineJoin=ctx.lineJoin;drawBody(bc);
   Object.assign(cache,{size,px,r,detail,heading,v:v.slice(),n0:n[0],due:t+(fresh?period*(.15+.85*(c.id%17)/17):period),time:t});
  }
  cache.seen=t;const d=cache.size/cache.px;ctx.drawImage(cache.canvas,-d/2,-d/2,d,d);
  }
 }
 const jaw=Math.max(0,Math.min(1,(v[1]-.18)*8));if(jaw>.015){ctx.save();ctx.rotate(heading);ctx.globalAlpha=jaw;const l=r*(.14+v[1]*.48);ctx.fillStyle='rgba(196,126,97,.89)';ctx.strokeStyle='#e2b59b';ctx.lineWidth=r*.022;ctx.beginPath();for(const sign of [-1,1]){ctx.moveTo(r*.85,sign*r*.28);ctx.quadraticCurveTo(r+l,sign*r*.33,r+l,sign*r*.10);ctx.quadraticCurveTo(r*.98,sign*r*.22,r*.84,sign*r*.12);ctx.closePath()}ctx.fill();if(detail>.35)ctx.stroke();ctx.restore()}
 if(c.damage>.1){membrane(1.02);ctx.strokeStyle=`rgba(255,154,111,${c.damage*.75})`;ctx.lineWidth=r*.07;ctx.stroke()}
 if(ownCell){const energy=Math.max(0,Math.min(1,c.energy/(c.m*2.7))),ring=r*(1+.32*v[0]+.31*v[1]+.115*v[2])+4,span=c.degree?Math.PI*.65:Math.PI*2;ctx.strokeStyle='rgba(189,238,222,.20)';ctx.lineWidth=1.4/zoom;ctx.beginPath();ctx.arc(0,0,ring,-Math.PI/2-span/2,-Math.PI/2+span/2);ctx.stroke();ctx.strokeStyle='#b7f5de';ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,ring,-Math.PI/2-span/2,-Math.PI/2-span/2+energy*span);ctx.stroke();for(let i=0;i<3;i++){const s=c.chemical[i];if(s<.08)continue;ctx.strokeStyle=rgba(signalColors[i+2],Math.min(.9,s));ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,ring+4,-Math.PI/2+i*2.09,-Math.PI/2+i*2.09+s*1.75);ctx.stroke()}}
 ctx.restore();
}
function visualFood(t,visible){
 const small=zoom<.4,groups=[[],[],[]];for(const p of world.food)if(visible(p))groups[p.type].push(p);
 for(let type=0;type<3;type++){ctx.beginPath();for(const p of groups[type]){const r=2+Math.sqrt(p.mass),a=p.phase+t*.12,co=Math.cos(a),si=Math.sin(a);if(small)ctx.rect(p.x-r/2,p.y-r/2,r,r);else if(type===0){ctx.moveTo(p.x+co*r*1.5,p.y+si*r*1.5);ctx.ellipse(p.x,p.y,r*1.5,r*.7,a,0,Math.PI*2)}else if(type===1){ctx.moveTo(p.x+r,p.y);ctx.arc(p.x,p.y,r,0,Math.PI*2)}else{ctx.moveTo(p.x-co*r,p.y-si*r);ctx.lineTo(p.x+si*r,p.y-co*r);ctx.lineTo(p.x+co*r,p.y+si*r);ctx.lineTo(p.x-si*r,p.y+co*r);ctx.closePath()}}
 ctx.fillStyle=rgba(cols[type],small?.45:.65);ctx.fill();if(!small){ctx.strokeStyle=rgba(cols[type],.9);ctx.lineWidth=.9;ctx.stroke()}}
}
const waterRandom=Array.from({length:1000},(_,i)=>{const x=Math.sin(i*78.233+4.61)*43758.5453;return x-Math.floor(x)});
function visualWater(t,target=ctx){
 const ctx=target;
 // Three vector depth planes; static seed, slow camera parallax, no raster textures.
 const w=view.w,h=view.h;const g=ctx.createLinearGradient(0,0,w,h),warm=.5+.5*Math.sin(cam.x*.003+cam.y*.002),cool=Math.round(24+warm*14);g.addColorStop(0,'#081921');g.addColorStop(.53,`rgb(11,${cool+12},${cool+17})`);g.addColorStop(1,'#07131d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const hash=i=>waterRandom[i];const wrap=(v,m)=>(v%m+m)%m;
 for(let layer=0;layer<2;layer++){ctx.beginPath();for(let i=0;i<80;i++){if((i%4===0)!==(layer===0))continue;let x=wrap(hash(i*3)*w-cam.x*.08+t*(i%3-1)*.7,w),y=wrap(hash(i*3+1)*h-cam.y*.08+t*.32,h),r=.7+hash(i*3+2)*2.1;ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2)}ctx.fillStyle=layer===0?'#84cdbb26':'#90b8c315';ctx.fill()}
 for(let i=0;i<3;i++){let x=wrap(hash(900+i)*w-cam.x*.035,w),y=wrap(hash(920+i)*h-cam.y*.035,h),r=85+hash(940+i)*170;let haze=ctx.createRadialGradient(x,y,0,x,y,r);haze.addColorStop(0,i%3===0?'#367e7030':'#31577424');haze.addColorStop(1,'#10263200');ctx.fillStyle=haze;ctx.fillRect(x-r,y-r,r*2,r*2)}
 ctx.lineWidth=.8;ctx.strokeStyle='#82c9c014';ctx.beginPath();for(let i=0;i<9;i++){const x=wrap(hash(310+i)*w-cam.x*.12+t*.9,w),y=wrap(hash(330+i)*h-cam.y*.12+t*.5,h),span=100+hash(350+i)*200;ctx.moveTo(x-span,y);ctx.bezierCurveTo(x-span*.5,y-40,x+span*.4,y+50,x+span,y-12)}ctx.stroke();
 // Sparse distant organic filaments have no simulation or resource role.
 ctx.strokeStyle='#9acbb510';ctx.lineWidth=1.2;ctx.beginPath();for(let i=0;i<5;i++){const x=wrap(hash(510+i)*w-cam.x*.19,w),y=wrap(hash(530+i)*h-cam.y*.19,h),a=hash(550+i)*6.28,co=Math.cos(a),si=Math.sin(a);ctx.moveTo(x,y);ctx.quadraticCurveTo(x+co*42-si*15,y+si*42+co*15,x+co*82,y+si*82);ctx.moveTo(x+co*42,y+si*42);ctx.quadraticCurveTo(x+co*55+si*18,y+si*55-co*18,x+co*65+si*27,y+si*65-co*27)}ctx.stroke();
}

function visualBond(l,a,b,t){
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;if(d>700)return;
 const nx=-dy/d,ny=dx/d,ra=world.r(a),rb=world.r(b),own=a.team===1,stress=Math.min(1,l.stress||0),flow=l.flow||0;
 const bend=Math.sin(t*1.2+l.a)*Math.min(8,d*.08),mx=(a.x+b.x)/2+nx*bend,my=(a.y+b.y)/2+ny*bend;
 const w=Math.min(ra,rb)*(.19+.15*Math.min(a.tissue[1],b.tissue[1]))/(1+Math.min(2,l.strain||0)*.6),end=w*1.5;
 ctx.beginPath();ctx.moveTo(a.x+nx*end,a.y+ny*end);ctx.quadraticCurveTo(mx+nx*w,my+ny*w,b.x+nx*end,b.y+ny*end);ctx.lineTo(b.x-nx*end,b.y-ny*end);ctx.quadraticCurveTo(mx-nx*w,my-ny*w,a.x-nx*end,a.y-ny*end);ctx.closePath();ctx.fillStyle=stress>.55?'#8f5e4d95':own?'#457e739c':'#38564b85';ctx.fill();ctx.strokeStyle=stress>.55?'#dca28d99':own?'#8dc6b49c':'#7198895c';ctx.lineWidth=.85/zoom;ctx.stroke();
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx,my,b.x,b.y);ctx.strokeStyle=own?'#a2d4b366':'#8baa9260';ctx.lineWidth=Math.max(.65,w*.24);ctx.stroke();
 if(zoom>.55&&Math.abs(flow)>.035){for(let j=0;j<3;j++){const u=((t*(.22+Math.min(1,Math.abs(flow))*.18)*Math.sign(flow)+j/3)%1+1)%1,iv=1-u,x=iv*iv*a.x+2*iv*u*mx+u*u*b.x,y=iv*iv*a.y+2*iv*u*my+u*u*b.y;ctx.beginPath();ctx.arc(x,y,Math.max(1/zoom,w*.16),0,Math.PI*2);ctx.fillStyle=own?'#c5f6ce':'#a9c5b0';ctx.fill()}}
}
let visualHistoryWorld=null,visualHistory=new Map(),visualEvents=[],visualLastTime=-1;
function visualEffects(t){
 if(visualHistoryWorld!==world){visualHistoryWorld=world;visualHistory.clear();visualEvents=[];visualLastTime=-1}
 if(t!==visualLastTime){visualLastTime=t;const next=new Map();
 for(const c of world.cells){const old=visualHistory.get(c.id),intake=c.intake||[0,0,0];next.set(c.id,{intake:intake.slice(),damage:c.damage});if(!old)continue;
  for(let i=0;i<3;i++){const gain=intake[i]-old.intake[i];if(gain>.01&&visualEvents.length<100)visualEvents.push({id:c.id,x:c.x,y:c.y,time:t,color:cols[i],kind:0,strength:Math.min(1,gain/2)})}
  if(c.damage>old.damage+.2&&visualEvents.length<100)visualEvents.push({id:c.id,x:c.x,y:c.y,time:t,color:'#f0a58c',kind:1,strength:c.damage});
 }
 visualHistory=next;visualEvents=visualEvents.filter(e=>t-e.time<.55&&t>=e.time)}if(!visualEvents.length)return;const map=new Map(world.cells.map(c=>[c.id,c]));
 for(const e of visualEvents){const c=map.get(e.id);if(!c)continue;const u=(t-e.time)/.55,r=world.r(c);ctx.save();ctx.translate(c.x,c.y);ctx.globalAlpha=(1-u)*(.4+.5*e.strength);ctx.strokeStyle=e.color;ctx.fillStyle=e.color;ctx.lineWidth=1.1/zoom;
  if(e.kind){ctx.beginPath();ctx.arc(0,0,r*(1.04+u*.36),c.heading-.9,c.heading+.9);ctx.stroke()}
  else for(let j=0;j<4;j++){const a=j*Math.PI/2+c.phase,rr=r*(1.15-u*.65);ctx.beginPath();ctx.arc(Math.cos(a)*rr,Math.sin(a)*rr,Math.max(.7,r*.045*(1-u*.5)),0,Math.PI*2);ctx.fill()}
  ctx.restore();
 }
}

// Raster backing surfaces are private framebuffers, generated exclusively from vector gradients.
// They do not contain image assets and are rebuilt at the exact output resolution.
let vignetteBuffer=null,vignetteKey="";
function visualVignette(target=ctx){
 const ctx=target;
 const w=cv.width,h=cv.height,key=w+":"+h+":"+view.dpr;
 if(key!==vignetteKey||!vignetteBuffer){
  vignetteBuffer=document.createElement("canvas");vignetteBuffer.width=w;vignetteBuffer.height=h;const c=vignetteBuffer.getContext("2d");c.setTransform(view.dpr,0,0,view.dpr,0,0);
  const g=c.createRadialGradient(view.w/2,view.h/2,Math.min(view.w,view.h)*.24,view.w/2,view.h/2,Math.hypot(view.w,view.h)*.58);g.addColorStop(0,"#07161700");g.addColorStop(1,"#041010a0");c.fillStyle=g;c.fillRect(0,0,view.w,view.h);vignetteKey=key;
 }
 ctx.drawImage(vignetteBuffer,0,0,view.w,view.h);
}
