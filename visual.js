/* Vector-only renderer. Shapes and hues follow the live physiological state. */
function visualPalette(c){
 const [p,h,m]=c.traits, total=p+h+m+.2, a=(p+.07)/total,b=(h+.06)/total,d=(m+.07)/total;
 const hue=Math.atan2(a*Math.sin(2.15)+b*Math.sin(.28)+d*Math.sin(3.95),a*Math.cos(2.15)+b*Math.cos(.28)+d*Math.cos(3.95))*180/Math.PI;
 return (hue+360)%360;
}
function visualCell(c,t){
 const r=world.r(c),v=c.traits,n=c.niche,ownCell=c.team===1,scale=r*zoom;
 const hue=tissueView&&ownCell?[96,190,20,47][c.tissue.indexOf(Math.max(...c.tissue))]:visualPalette(c),sat=40+Math.max(...v)*35,light=ownCell?69:56;
 const color=(l,a=1,s=sat)=>`hsla(${hue},${s}%,${l}%,${a})`;
 const q=(ang,f=1)=>{const a=ang-c.heading,front=Math.max(0,Math.cos(a));const shape=1+.09*Math.sin(3*ang+c.phase)+.045*Math.sin(5*ang-t*1.6+c.phase)+.22*v[1]*front**4+.15*v[2]*Math.cos(6*ang)+.13*v[0]*Math.cos(2*ang-c.phase);return [Math.cos(ang)*r*f*shape,Math.sin(ang)*r*f*shape]};
 const membrane=(f=1)=>{ctx.beginPath();for(let j=0;j<=64;j++){const [x,y]=q(j/64*Math.PI*2,f);j?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath()};
 ctx.save();ctx.translate(c.x,c.y);
 // Dark, filled silhouettes remain legible even when colonies overlap.
 if(scale<10){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=color(28,.98);ctx.fill();ctx.strokeStyle=color(light,.85);ctx.lineWidth=1.1/zoom;ctx.stroke();ctx.restore();return}
 const outer=ctx.createRadialGradient(0,0,r*.78,0,0,r*1.55);outer.addColorStop(0,color(50,.14));outer.addColorStop(1,color(50,0));ctx.fillStyle=outer;ctx.fillRect(-r*1.55,-r*1.55,r*3.1,r*3.1);
 // Flagellar propulsion and the radial filter feeding apparatus are different silhouettes.
 ctx.strokeStyle=color(light,.62);ctx.lineWidth=Math.max(.65,r*.055);ctx.lineCap='round';
 for(let k=0;k<(v[2]>.5?1:2);k++){ctx.beginPath();for(let j=0;j<=24;j++){const len=r*(.83+j/24*(.65+c.adapt[1]*1.3)),a=c.heading+Math.PI+(k-.5)*.24,off=Math.sin(j*.38-t*7+c.phase+k)*r*.18*j/24,x=Math.cos(a)*len-Math.sin(a)*off,y=Math.sin(a)*len+Math.cos(a)*off;j?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke()}
 if(n[0]>.085){const count=9+Math.floor(n[0]*18);ctx.strokeStyle=color(74,.55);ctx.lineWidth=Math.max(.55,r*.025);for(let j=0;j<count;j++){let a=j*Math.PI*2/count+c.phase,[x,y]=q(a,.97),len=r*(1.16+n[0]*.63);ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(Math.cos(a+.13)*len,Math.sin(a+.13)*len,Math.cos(a+.3)*len,Math.sin(a+.3)*len);ctx.stroke()}}
 membrane();ctx.fillStyle='#0a1a21';ctx.fill();const g=ctx.createRadialGradient(-r*.34,-r*.38,r*.04,0,0,r*1.12);g.addColorStop(0,color(49,.93));g.addColorStop(.52,color(27,.94));g.addColorStop(1,color(12,.98));ctx.fillStyle=g;ctx.fill();ctx.strokeStyle=color(light,.95);ctx.lineWidth=Math.max(.85,r*.047);ctx.stroke();
 membrane(.86);ctx.strokeStyle=color(74,.27);ctx.lineWidth=Math.max(.5,r*.021);ctx.stroke();
 // Organelles use vector geometry rather than decorative texture or image assets.
 ctx.save();membrane(.82);ctx.clip();
 const k=Math.floor(v[0]*9+c.roles[0]*9);for(let i=0;i<k;i++){let a=i*2.39996+c.phase,rr=r*(.42+.2*Math.sin(i*1.8)**2);ctx.save();ctx.translate(Math.cos(a)*rr,Math.sin(a)*rr);ctx.rotate(a+.8);ctx.fillStyle='rgba(113,200,101,.72)';ctx.strokeStyle='rgba(199,237,145,.76)';ctx.lineWidth=r*.023;ctx.beginPath();ctx.ellipse(0,0,r*(.12+v[0]*.1),r*.072,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-r*.07,0);ctx.lineTo(r*.07,0);ctx.stroke();ctx.restore()}
 if(v[1]>.22){ctx.save();ctx.rotate(c.heading);for(let i=0;i<3;i++){ctx.beginPath();ctx.ellipse(r*(.37-i*.20),r*.36*(i%2?1:-1),r*.11,r*.065,.7,0,Math.PI*2);ctx.fillStyle='rgba(236,120,87,.66)';ctx.fill()}ctx.restore()}
 const nucleus=ctx.createRadialGradient(-r*.17,-r*.12,0,-r*.10,r*.03,r*.28);nucleus.addColorStop(0,color(86,.9));nucleus.addColorStop(.32,color(50,.9));nucleus.addColorStop(1,color(17,.96));ctx.fillStyle=nucleus;ctx.strokeStyle=color(78,.65);ctx.lineWidth=r*.027;ctx.beginPath();ctx.ellipse(-r*.10,r*.03,r*.28,r*.23,c.phase,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.restore();
 if(v[2]>.22){const count=6+Math.floor(v[2]*6);ctx.strokeStyle='rgba(157,205,234,.76)';ctx.lineWidth=r*.055;for(let i=0;i<count;i++){const a=i*2*Math.PI/count+c.phase;ctx.beginPath();let p=q(a-.16,1.015);ctx.moveTo(...p);p=q(a,1.08);ctx.lineTo(...p);p=q(a+.16,1.015);ctx.lineTo(...p);ctx.stroke()}}
 if(v[1]>.22){ctx.save();ctx.rotate(c.heading);const l=r*(.19+v[1]*.45);ctx.fillStyle='#f0a27c';ctx.strokeStyle='#ffcc9b';ctx.lineWidth=r*.025;for(let i=-1;i<=1;i++){let y=i*r*.23;ctx.beginPath();ctx.moveTo(r*.84,y-r*.085);ctx.quadraticCurveTo(r+l,y-r*.1,r+l,y);ctx.lineTo(r*.85,y+r*.08);ctx.closePath();ctx.fill();ctx.stroke()}ctx.restore()}
 if(c.damage>.1){membrane(1.02);ctx.strokeStyle=`rgba(255,154,111,${c.damage*.75})`;ctx.lineWidth=r*.07;ctx.stroke()}
 if(ownCell){const energy=Math.max(0,Math.min(1,c.energy/(c.m*2.7)));ctx.strokeStyle='rgba(189,238,222,.19)';ctx.lineWidth=1.8/zoom;ctx.beginPath();ctx.arc(0,0,r+5,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#b7f5de';ctx.lineWidth=2.3/zoom;ctx.beginPath();ctx.arc(0,0,r+5,-Math.PI/2,-Math.PI/2+energy*Math.PI*2);ctx.stroke();for(let i=0;i<3;i++){const s=c.chemical[i];if(s<.08)continue;ctx.strokeStyle=rgba(signalColors[i+2],Math.min(.9,s));ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,r+9,-Math.PI/2+i*2.09,-Math.PI/2+i*2.09+s*1.75);ctx.stroke()}}
 ctx.restore();
}
function visualWater(t){
 // Three vector depth planes; static seed, slow camera parallax, no raster textures.
 const w=view.w,h=view.h;const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#081921');g.addColorStop(.53,'#0b292c');g.addColorStop(1,'#07131d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 const hash=i=>{const x=Math.sin(i*78.233+4.61)*43758.5453;return x-Math.floor(x)};const wrap=(v,m)=>(v%m+m)%m;
 for(let i=0;i<110;i++){let x=wrap(hash(i*3)*w-cam.x*.08+t*(i%3-1)*.7,w),y=wrap(hash(i*3+1)*h-cam.y*.08+t*.32,h),r=.7+hash(i*3+2)*2.1;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=i%4===0?'#84cdbb26':'#90b8c315';ctx.fill()}
 for(let i=0;i<9;i++){let x=wrap(hash(900+i)*w-cam.x*.035,w),y=wrap(hash(920+i)*h-cam.y*.035,h),r=85+hash(940+i)*170;let haze=ctx.createRadialGradient(x,y,0,x,y,r);haze.addColorStop(0,i%3===0?'#367e7030':'#31577424');haze.addColorStop(1,'#10263200');ctx.fillStyle=haze;ctx.fillRect(x-r,y-r,r*2,r*2)}
 ctx.lineWidth=.8;ctx.strokeStyle='#82c9c014';for(let i=0;i<7;i++){const y=wrap(i*h/6-cam.y*.12+t*.5,h);ctx.beginPath();ctx.moveTo(-80,y);ctx.bezierCurveTo(w*.22,y-45,w*.66,y+66,w+80,y-20);ctx.stroke()}
}
