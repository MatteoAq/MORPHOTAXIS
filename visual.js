/* Vector-only renderer. Shapes and hues follow the live physiological state. */
function visualPalette(c){
 const [p,h,m]=c.traits, total=p+h+m+.2, a=(p+.07)/total,b=(h+.06)/total,d=(m+.07)/total;
 const hue=Math.atan2(a*Math.sin(2.15)+b*Math.sin(.28)+d*Math.sin(3.95),a*Math.cos(2.15)+b*Math.cos(.28)+d*Math.cos(3.95))*180/Math.PI;
 return (hue+360)%360;
}
function visualCell(c,t){
 const r=world.r(c),v=c.traits,n=c.niche,ownCell=c.team===1,scale=r*zoom;
 const hue=tissueView&&ownCell?[96,190,20,47][c.tissue.indexOf(Math.max(...c.tissue))]:visualPalette(c),sat=34+Math.max(...v)*24,light=ownCell?72:62;
 const color=(l,a=1,s=sat)=>`hsla(${hue},${s}%,${l}%,${a})`;
 const q=(ang,f=1)=>{const a=ang-c.heading,co=Math.cos(a),front=Math.max(0,co),back=Math.max(0,-co),p=v[0],h=v[1],m=v[2];const leaf=.32*p*Math.cos(2*a),jaw=.31*h*front**4-.16*h*back**2,armor=.115*m*Math.cos(6*ang+c.phase),filter=.12*n[0]*Math.cos(8*ang+c.phase);const shape=1+.035*Math.sin(3*ang+c.phase)+.028*Math.sin(5*ang-t*1.6+c.phase)+leaf+jaw+armor+filter;return [Math.cos(ang)*r*f*shape,Math.sin(ang)*r*f*shape]};
 const points=Array.from({length:48},(_,j)=>q(j/48*Math.PI*2));
 const membrane=(f=1)=>{ctx.beginPath();for(let j=0;j<points.length;j++){const [x,y]=points[j];j?ctx.lineTo(x*f,y*f):ctx.moveTo(x*f,y*f)}ctx.closePath()};
 ctx.save();ctx.translate(c.x,c.y);
 // Dark, filled silhouettes remain legible even when colonies overlap.
 if(scale<10){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=color(28,.98);ctx.fill();ctx.strokeStyle=color(light,.85);ctx.lineWidth=1.1/zoom;ctx.stroke();ctx.restore();return}
 if(scale>20&&ownCell){const outer=ctx.createRadialGradient(0,0,r*.83,0,0,r*1.32);outer.addColorStop(0,color(52,.09));outer.addColorStop(1,color(50,0));ctx.fillStyle=outer;ctx.fillRect(-r*1.32,-r*1.32,r*2.64,r*2.64)}
 if(scale<20){membrane();ctx.fillStyle=color(29,.98);ctx.fill();ctx.strokeStyle=color(light,.85);ctx.lineWidth=1.1/zoom;ctx.stroke();ctx.beginPath();ctx.arc(0,0,r*.22,0,Math.PI*2);ctx.fillStyle=color(61,.75);ctx.fill();ctx.restore();return}
 // Flagellar propulsion and the radial filter feeding apparatus are different silhouettes.
 ctx.strokeStyle=color(light,.62);ctx.lineWidth=Math.max(.65,r*.055);ctx.lineCap='round';
 const tails=c.degree>=2||v[0]>.64?0:v[2]>.5?1:v[1]>.5?2:1;
 for(let k=0;k<tails;k++){const a=c.heading+Math.PI+(k-(tails-1)/2)*.3,co=Math.cos(a),si=Math.sin(a);ctx.beginPath();for(let j=0;j<=16;j++){const u=j/16,len=r*(.82+u*(.65+c.adapt[1]*1.1)*(c.degree?.65:1)),off=Math.sin(j*.57-t*7+c.phase+k)*r*.19*u,x=co*len-si*off,y=si*len+co*off;j?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke()}
 if(n[0]>.12){const count=7+Math.floor(n[0]*12);ctx.strokeStyle=color(74,.55);ctx.lineWidth=Math.max(.55,r*.025);for(let j=0;j<count;j++){let a=j*Math.PI*2/count+c.phase,[x,y]=q(a,.97),len=r*(1.16+n[0]*.63);ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(Math.cos(a+.13)*len,Math.sin(a+.13)*len,Math.cos(a+.3)*len,Math.sin(a+.3)*len);ctx.stroke()}}
 membrane();const g=ctx.createRadialGradient(-r*.34,-r*.38,r*.04,0,0,r*1.12);g.addColorStop(0,color(42));g.addColorStop(.65,color(25));g.addColorStop(1,color(15));ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=color(light,.95);ctx.lineWidth=Math.max(.85,r*.047);ctx.stroke();
 membrane(.86);ctx.strokeStyle=color(74,.27);ctx.lineWidth=Math.max(.5,r*.021);ctx.stroke();
 // Organelles use vector geometry rather than decorative texture or image assets.
 ctx.save();membrane(.82);ctx.clip();
 const k=Math.floor(v[0]*6+c.roles[0]*5),organs=[];ctx.fillStyle='rgba(112,177,128,.68)';ctx.strokeStyle='rgba(179,224,153,.74)';ctx.lineWidth=r*.023;ctx.beginPath();
 for(let i=0;i<k;i++){const a=i*2.39996+c.phase,rr=r*(.40+.16*Math.sin(i*1.8)**2),x=Math.cos(a)*rr,y=Math.sin(a)*rr,angle=a+.8,rx=r*(.14+v[0]*.13),co=Math.cos(angle),si=Math.sin(angle);ctx.moveTo(x+co*rx,y+si*rx);ctx.ellipse(x,y,rx,r*.063,angle,0,Math.PI*2);organs.push([x,y,co,si])}ctx.fill();ctx.stroke();ctx.beginPath();for(const [x,y,co,si] of organs){ctx.moveTo(x-co*r*.07,y-si*r*.07);ctx.lineTo(x+co*r*.07,y+si*r*.07)}ctx.stroke();
 if(v[1]>.22){ctx.save();ctx.rotate(c.heading);for(let i=0;i<3;i++){ctx.beginPath();ctx.ellipse(r*(.37-i*.20),r*.36*(i%2?1:-1),r*.11,r*.065,.7,0,Math.PI*2);ctx.fillStyle='rgba(236,120,87,.66)';ctx.fill()}ctx.restore()}
 const nucleus=ctx.createRadialGradient(-r*.17,-r*.12,0,-r*.10,r*.03,r*.28);nucleus.addColorStop(0,color(76,.86));nucleus.addColorStop(.45,color(43,.9));nucleus.addColorStop(1,color(17,.96));ctx.fillStyle=nucleus;ctx.strokeStyle=color(78,.65);ctx.lineWidth=r*.027;ctx.beginPath();ctx.ellipse(-r*.10,r*.03,r*(.22+v[1]*.07),r*(.18+v[2]*.08),c.phase,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.restore();
 if(v[2]>.22){const count=6+Math.floor(v[2]*6);ctx.strokeStyle='rgba(157,205,234,.76)';ctx.lineWidth=r*.055;for(let i=0;i<count;i++){const a=i*2*Math.PI/count+c.phase;ctx.beginPath();let p=q(a-.16,1.015);ctx.moveTo(...p);p=q(a,1.08);ctx.lineTo(...p);p=q(a+.16,1.015);ctx.lineTo(...p);ctx.stroke()}}
 if(v[1]>.22){ctx.save();ctx.rotate(c.heading);const l=r*(.14+v[1]*.48);ctx.fillStyle='rgba(196,126,97,.89)';ctx.strokeStyle='#e2b59b';ctx.lineWidth=r*.022;for(const sign of [-1,1]){ctx.beginPath();ctx.moveTo(r*.85,sign*r*.28);ctx.quadraticCurveTo(r+l,sign*r*.33,r+l,sign*r*.10);ctx.quadraticCurveTo(r*.98,sign*r*.22,r*.84,sign*r*.12);ctx.closePath();ctx.fill();ctx.stroke()}ctx.restore()}
 if(c.damage>.1){membrane(1.02);ctx.strokeStyle=`rgba(255,154,111,${c.damage*.75})`;ctx.lineWidth=r*.07;ctx.stroke()}
 if(ownCell){const energy=Math.max(0,Math.min(1,c.energy/(c.m*2.7)));const ring=r*(1+.32*v[0]+.31*v[1]+.115*v[2])+4,span=c.degree?Math.PI*.65:Math.PI*2;ctx.strokeStyle='rgba(189,238,222,.20)';ctx.lineWidth=1.4/zoom;ctx.beginPath();ctx.arc(0,0,ring,-Math.PI/2-span/2,-Math.PI/2+span/2);ctx.stroke();ctx.strokeStyle='#b7f5de';ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,ring,-Math.PI/2-span/2,-Math.PI/2-span/2+energy*span);ctx.stroke();for(let i=0;i<3;i++){const s=c.chemical[i];if(s<.08)continue;ctx.strokeStyle=rgba(signalColors[i+2],Math.min(.9,s));ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,ring+4,-Math.PI/2+i*2.09,-Math.PI/2+i*2.09+s*1.75);ctx.stroke()}}
 ctx.restore();
}
function visualWater(t){
 // Three vector depth planes; static seed, slow camera parallax, no raster textures.
 const w=view.w,h=view.h;const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#081921');g.addColorStop(.53,'#0b292c');g.addColorStop(1,'#07131d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const hash=i=>{const x=Math.sin(i*78.233+4.61)*43758.5453;return x-Math.floor(x)};const wrap=(v,m)=>(v%m+m)%m;
 for(let i=0;i<80;i++){let x=wrap(hash(i*3)*w-cam.x*.08+t*(i%3-1)*.7,w),y=wrap(hash(i*3+1)*h-cam.y*.08+t*.32,h),r=.7+hash(i*3+2)*2.1;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=i%4===0?'#84cdbb26':'#90b8c315';ctx.fill()}
 for(let i=0;i<3;i++){let x=wrap(hash(900+i)*w-cam.x*.035,w),y=wrap(hash(920+i)*h-cam.y*.035,h),r=85+hash(940+i)*170;let haze=ctx.createRadialGradient(x,y,0,x,y,r);haze.addColorStop(0,i%3===0?'#367e7030':'#31577424');haze.addColorStop(1,'#10263200');ctx.fillStyle=haze;ctx.fillRect(x-r,y-r,r*2,r*2)}
 ctx.lineWidth=.8;ctx.strokeStyle='#82c9c014';for(let i=0;i<7;i++){const y=wrap(i*h/6-cam.y*.12+t*.5,h);ctx.beginPath();ctx.moveTo(-80,y);ctx.bezierCurveTo(w*.22,y-45,w*.66,y+66,w+80,y-20);ctx.stroke()}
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
