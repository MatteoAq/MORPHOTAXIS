/* Vector-only renderer. Shapes and hues follow the live physiological state. */
function visualPalette(c){
 const [p,h,m]=c.traits, total=p+h+m+.2, a=(p+.07)/total,b=(h+.06)/total,d=(m+.07)/total;
 const hue=Math.atan2(a*Math.sin(2.15)+b*Math.sin(.28)+d*Math.sin(3.95),a*Math.cos(2.15)+b*Math.cos(.28)+d*Math.cos(3.95))*180/Math.PI;
 return (hue+360)%360;
}
const morphCache=new Map();let morphWorld=null,morphTime=-1,visualDensity=0;
const unit48=Array.from({length:48},(_,j)=>{const a=j*Math.PI/24;return [a,Math.cos(a),Math.sin(a)]});
const unit24=unit48.filter((_,i)=>i%2===0),unit32=Array.from({length:32},(_,j)=>{const a=j*Math.PI/16;return [a,Math.cos(a),Math.sin(a)]});
function beginVisualFrame(t,count){
 if(morphWorld!==world){morphWorld=world;morphCache.clear();morphTime=-1}
 visualDensity=count;
 if(t!==morphTime){for(const [id,q] of morphCache)if(t-q.time>2)morphCache.delete(id);morphTime=t}
}
function smoothMorph(c,t){
 let q=morphCache.get(c.id);
 if(!q||t<q.time){q={time:t,v:c.traits.slice(),n:c.niche.slice(),heading:c.heading};morphCache.set(c.id,q);return q}
 const dt=Math.max(0,t-q.time),k=1-Math.exp(-dt*5),turn=Math.atan2(Math.sin(c.heading-q.heading),Math.cos(c.heading-q.heading));
 for(let i=0;i<3;i++)q.v[i]+=(c.traits[i]-q.v[i])*k;
 for(let i=0;i<4;i++)q.n[i]+=(c.niche[i]-q.n[i])*k;
 q.heading+=turn*(1-Math.exp(-dt*12));q.time=t;return q;
}
function visualCell(c,t){
 const r=world.r(c),morph=smoothMorph(c,t),v=morph.v,n=morph.n,heading=morph.heading,ownCell=c.team===1,scale=r*zoom,compact=!ownCell&&visualDensity>28&&scale<72;
 const hue=tissueView&&ownCell?[96,190,20,47][c.tissue.indexOf(Math.max(...c.tissue))]:visualPalette({traits:v}),sat=34+Math.max(...v)*24,light=ownCell?72:62;
 const color=(l,a=1,s=sat)=>`hsla(${hue},${s}%,${l}%,${a})`;
 const q=(ang,f=1)=>{const a=ang-heading,co=Math.cos(a),front=Math.max(0,co),back=Math.max(0,-co),p=v[0],h=v[1],m=v[2];const leaf=.32*p*Math.cos(2*a),jaw=.31*h*front**4-.16*h*back**2,armor=.115*m*Math.cos(6*ang+c.phase),filter=.12*n[0]*Math.cos(8*ang+c.phase);const shape=1+.035*Math.sin(3*ang+c.phase)+.028*Math.sin(5*ang-t*1.6+c.phase)+leaf+jaw+armor+filter;return [Math.cos(ang)*r*f*shape,Math.sin(ang)*r*f*shape]};
 let points;
 const getPoints=()=>{if(!points){const co=Math.cos(heading),si=Math.sin(heading),phase=c.phase,osc=t*1.6-phase;points=(scale<20?unit24:compact?unit32:unit48).map(([a,x,y])=>{const f=x*co+y*si,front=Math.max(0,f),back=Math.max(0,-f),shape=1+.035*Math.sin(3*a+phase)+.028*Math.sin(5*a-osc)+.32*v[0]*(2*f*f-1)+.31*v[1]*front**4-.16*v[1]*back**2+.115*v[2]*Math.cos(6*a+phase)+.12*n[0]*Math.cos(8*a+phase);return [x*r*shape,y*r*shape]})}return points};
 const membrane=(f=1)=>{const points=getPoints();ctx.beginPath();for(let j=0;j<points.length;j++){const [x,y]=points[j];j?ctx.lineTo(x*f,y*f):ctx.moveTo(x*f,y*f)}ctx.closePath()};
 ctx.save();ctx.translate(c.x,c.y);
 // Dark, filled silhouettes remain legible even when colonies overlap.
 if(scale<10){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=color(28,.98);ctx.fill();ctx.strokeStyle=color(light,.85);ctx.lineWidth=1.1/zoom;ctx.stroke();ctx.restore();return}
 if(scale>20&&ownCell){const outer=ctx.createRadialGradient(0,0,r*.83,0,0,r*1.32);outer.addColorStop(0,color(52,.09));outer.addColorStop(1,color(50,0));ctx.fillStyle=outer;ctx.fillRect(-r*1.32,-r*1.32,r*2.64,r*2.64)}
 if(scale<20||compact){membrane();ctx.fillStyle=color(16);ctx.fill();ctx.strokeStyle=color(light,.85);ctx.lineWidth=Math.max(.85/zoom,r*.035);ctx.stroke();
  if(scale>=20){membrane(.86);ctx.fillStyle=color(27);ctx.fill();ctx.beginPath();ctx.ellipse(-r*.08,r*.03,r*.24,r*.18,heading,0,Math.PI*2);ctx.fillStyle=color(53,.72);ctx.fill();ctx.fillStyle=color(73,.65);ctx.beginPath();for(let i=0;i<Math.floor(v[0]*5);i++){const a=i*2.39996+c.phase,x=Math.cos(a)*r*.49,y=Math.sin(a)*r*.49;ctx.moveTo(x+Math.cos(a)*r*.12,y+Math.sin(a)*r*.12);ctx.ellipse(x,y,r*.12,r*.055,a,0,Math.PI*2)}ctx.fill();if(v[1]>.22){ctx.save();ctx.rotate(heading);ctx.globalAlpha=Math.min(1,(v[1]-.22)*7);ctx.fillStyle='#be9078';ctx.beginPath();for(const sign of [-1,1]){ctx.moveTo(r*.79,sign*r*.28);ctx.quadraticCurveTo(r*(1.02+v[1]*.45),sign*r*.32,r*(1.02+v[1]*.45),sign*r*.10);ctx.lineTo(r*.83,sign*r*.13);ctx.closePath()}ctx.fill();ctx.restore()}}
  ctx.beginPath();ctx.arc(-r*.09,r*.02,r*.075,0,Math.PI*2);ctx.fillStyle=color(70,.65);ctx.fill();ctx.restore();return}
 // Flagellar propulsion and the radial filter feeding apparatus are different silhouettes.
 ctx.strokeStyle=color(light,.62);ctx.lineWidth=Math.max(.65,r*.055);ctx.lineCap='round';
 const tails=c.degree>=2||v[0]>.64?0:v[2]>.5?1:v[1]>.5?2:1;
 for(let k=0;k<tails;k++){const a=heading+Math.PI+(k-(tails-1)/2)*.3,co=Math.cos(a),si=Math.sin(a);ctx.beginPath();for(let j=0;j<=16;j++){const u=j/16,len=r*(.82+u*(.65+c.adapt[1]*1.1)*(c.degree?.65:1)),off=Math.sin(j*.57-t*7+c.phase+k)*r*.19*u,x=co*len-si*off,y=si*len+co*off;j?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke()}
 if(n[0]>.085){const count=12;const extent=Math.max(0,Math.min(1,(n[0]-.085)*3));ctx.strokeStyle=color(74,.55*extent);ctx.lineWidth=Math.max(.55,r*.025);ctx.beginPath();for(let j=0;j<count;j++){let a=j*Math.PI*2/count+c.phase,[x,y]=q(a,.97),len=r*(.99+extent*(.17+n[0]*.63));ctx.moveTo(x,y);ctx.quadraticCurveTo(Math.cos(a+.13)*len,Math.sin(a+.13)*len,Math.cos(a+.3)*len,Math.sin(a+.3)*len)}ctx.stroke()}
 membrane();const g=ctx.createRadialGradient(-r*.34,-r*.38,r*.04,0,0,r*1.12);g.addColorStop(0,color(42));g.addColorStop(.65,color(25));g.addColorStop(1,color(15));ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=color(light,.95);ctx.lineWidth=Math.max(.85,r*.047);ctx.stroke();
 membrane(.86);ctx.strokeStyle=color(74,.27);ctx.lineWidth=Math.max(.5,r*.021);ctx.stroke();
 // Organelles use vector geometry rather than decorative texture or image assets.
 ctx.save();membrane(.82);ctx.clip();
 const k=Math.min(11,Math.ceil(v[0]*6+c.roles[0]*5)),organs=[];ctx.fillStyle='rgba(112,177,128,.68)';ctx.strokeStyle='rgba(179,224,153,.74)';ctx.lineWidth=r*.023;ctx.beginPath();
 for(let i=0;i<k;i++){const a=i*2.39996+c.phase,rr=r*(.40+.16*Math.sin(i*1.8)**2),x=Math.cos(a)*rr,y=Math.sin(a)*rr,angle=a+.8,rx=r*(.14+v[0]*.13)*Math.min(1,Math.max(0,v[0]*6+c.roles[0]*5-i)),co=Math.cos(angle),si=Math.sin(angle);ctx.moveTo(x+co*rx,y+si*rx);ctx.ellipse(x,y,rx,r*.063*Math.min(1,Math.max(0,v[0]*6+c.roles[0]*5-i)),angle,0,Math.PI*2);organs.push([x,y,co,si])}ctx.fill();ctx.stroke();ctx.beginPath();for(const [x,y,co,si] of organs){ctx.moveTo(x-co*r*.07,y-si*r*.07);ctx.lineTo(x+co*r*.07,y+si*r*.07)}ctx.stroke();
 if(v[1]>.22){ctx.save();ctx.rotate(heading);for(let i=0;i<3;i++){ctx.beginPath();ctx.ellipse(r*(.37-i*.20),r*.36*(i%2?1:-1),r*.11,r*.065,.7,0,Math.PI*2);ctx.fillStyle='rgba(236,120,87,.66)';ctx.fill()}ctx.restore()}
 const nucleus=ctx.createRadialGradient(-r*.17,-r*.12,0,-r*.10,r*.03,r*.28);nucleus.addColorStop(0,color(76,.86));nucleus.addColorStop(.45,color(43,.9));nucleus.addColorStop(1,color(17,.96));ctx.fillStyle=nucleus;ctx.strokeStyle=color(78,.65);ctx.lineWidth=r*.027;ctx.beginPath();ctx.ellipse(-r*.10,r*.03,r*(.22+v[1]*.07),r*(.18+v[2]*.08),c.phase,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.restore();
 if(v[2]>.22){const count=6+Math.floor(v[2]*6);ctx.strokeStyle='rgba(157,205,234,.76)';ctx.lineWidth=r*.055;for(let i=0;i<count;i++){const a=i*2*Math.PI/count+c.phase;ctx.beginPath();let p=q(a-.16,1.015);ctx.moveTo(...p);p=q(a,1.08);ctx.lineTo(...p);p=q(a+.16,1.015);ctx.lineTo(...p);ctx.stroke()}}
 if(v[1]>.18){ctx.save();ctx.rotate(heading);ctx.globalAlpha=Math.min(1,(v[1]-.18)*8);const l=r*(.14+v[1]*.48);ctx.fillStyle='rgba(196,126,97,.89)';ctx.strokeStyle='#e2b59b';ctx.lineWidth=r*.022;for(const sign of [-1,1]){ctx.beginPath();ctx.moveTo(r*.85,sign*r*.28);ctx.quadraticCurveTo(r+l,sign*r*.33,r+l,sign*r*.10);ctx.quadraticCurveTo(r*.98,sign*r*.22,r*.84,sign*r*.12);ctx.closePath();ctx.fill();ctx.stroke()}ctx.restore()}
 if(c.damage>.1){membrane(1.02);ctx.strokeStyle=`rgba(255,154,111,${c.damage*.75})`;ctx.lineWidth=r*.07;ctx.stroke()}
 if(ownCell){const energy=Math.max(0,Math.min(1,c.energy/(c.m*2.7)));const ring=r*(1+.32*v[0]+.31*v[1]+.115*v[2])+4,span=c.degree?Math.PI*.65:Math.PI*2;ctx.strokeStyle='rgba(189,238,222,.20)';ctx.lineWidth=1.4/zoom;ctx.beginPath();ctx.arc(0,0,ring,-Math.PI/2-span/2,-Math.PI/2+span/2);ctx.stroke();ctx.strokeStyle='#b7f5de';ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,ring,-Math.PI/2-span/2,-Math.PI/2-span/2+energy*span);ctx.stroke();for(let i=0;i<3;i++){const s=c.chemical[i];if(s<.08)continue;ctx.strokeStyle=rgba(signalColors[i+2],Math.min(.9,s));ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,ring+4,-Math.PI/2+i*2.09,-Math.PI/2+i*2.09+s*1.75);ctx.stroke()}}
 ctx.restore();
}
const waterRandom=Array.from({length:1000},(_,i)=>{const x=Math.sin(i*78.233+4.61)*43758.5453;return x-Math.floor(x)});
function visualWater(t){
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
