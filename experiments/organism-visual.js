/* Constant-complexity anatomy: a single silhouette plus functional motifs.
 * No per-cell or per-tissue geometry survives a stage transition. */
function visualOrganism(c,t){
 if(c.stage===0){visualCell(c,t);return}
 const r=world.r(c),v=c.traits,n=c.niche,ownBody=c.id===world.player()?.id,scale=r*zoom,morph=smoothMorph(c,t);
 const hue=visualPalette({traits:morph.v}),detail=visualDetail(scale,ownBody,visualDensity);
 const color=(l,a=1)=>'hsla('+hue+',46%,'+l+'%,'+a+')';
 const stage=c.stage,elong=[1,1.10,1.25,1.38][stage]+v[1]*.12-v[0]*.05,width=1/elong;
 ctx.save();ctx.translate(c.x,c.y);ctx.rotate(morph.heading);
 const points=Array.from({length:24},(_,i)=>{const a=i*Math.PI/12,front=Math.cos(a),side=Math.sin(a);
  const lobes=stage===1?.095*Math.cos(a*3+c.phase):stage===2?.055*Math.cos(a*4):.04*Math.cos(a*6);
  const f=1+lobes+.10*v[0]*Math.cos(a*2)+.10*v[1]*Math.max(0,front)-.06*n[0]*Math.abs(side);
  return [r*elong*front*f,r*width*side*f]});
 function body(f=1){ctx.beginPath();const last=points[23],first=points[0];ctx.moveTo((last[0]+first[0])*f/2,(last[1]+first[1])*f/2);for(let i=0;i<24;i++){const a=points[i],b=points[(i+1)%24];ctx.quadraticCurveTo(a[0]*f,a[1]*f,(a[0]+b[0])*f/2,(a[1]+b[1])*f/2)}ctx.closePath()}
 if(scale<8){ctx.beginPath();ctx.ellipse(0,0,r*elong,r*width,0,0,Math.PI*2);ctx.fillStyle=color(28);ctx.fill();ctx.strokeStyle=color(61);ctx.lineWidth=1/zoom;ctx.stroke();ctx.restore();return}
 // Paired locomotor lobes belong to the same body, not additional colliders.
 if(stage>=2&&detail>.06){
  ctx.fillStyle=color(30,.88);ctx.strokeStyle=color(58,.85);ctx.lineWidth=Math.max(.7/zoom,r*.018);
  const sweep=Math.sin(t*5+c.phase)*r*.07;
  for(const sign of [-1,1]){ctx.beginPath();ctx.moveTo(-r*.64,sign*r*.25);ctx.quadraticCurveTo(-r*.85,sign*(r*.94+sweep),-r*.19,sign*r*.86);ctx.quadraticCurveTo(r*.07,sign*r*.57,r*.02,sign*r*.34);ctx.closePath();ctx.fill();ctx.stroke()}
  if(stage===3){ctx.beginPath();ctx.moveTo(-r*1.03,-r*.15);ctx.quadraticCurveTo(-r*1.52,-r*.42,-r*1.39,0);ctx.quadraticCurveTo(-r*1.52,r*.42,-r*1.03,r*.15);ctx.closePath();ctx.fill();ctx.stroke()}
 }
 body();const grad=ctx.createRadialGradient(-r*.25,-r*.3,r*.06,0,0,r*1.35);grad.addColorStop(0,color(39));grad.addColorStop(.64,color(23));grad.addColorStop(1,color(12));ctx.fillStyle=grad;ctx.fill();ctx.strokeStyle=ownBody?'#c3efcf':color(62);ctx.lineWidth=Math.max(1/zoom,r*.025);ctx.stroke();
 if(detail>.04){
  ctx.save();body();ctx.clip();
  const roleColors=['#a1ce71','#85b9da','#e79a76','#d6cb91'],roles=c.tissue;
  // Four bounded zones become increasingly specialized; anatomy is drawn as
  // continuous bands/cavities, never as repeated predecessor units.
  if(stage===1){
   ctx.fillStyle=color(46,.6);ctx.beginPath();ctx.ellipse(-r*.11,0,r*.47,r*.34,0,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle=color(74,.4);ctx.lineWidth=r*.045;ctx.stroke();
  }else{
   ctx.fillStyle=color(45,.55);ctx.beginPath();ctx.ellipse(-r*.15,0,r*.69,r*.33,0,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle=color(72,.37);ctx.lineWidth=r*.032;ctx.stroke();
   ctx.beginPath();ctx.moveTo(-r*.82,0);ctx.bezierCurveTo(-r*.4,-r*.18,r*.16,r*.16,r*.91,0);ctx.strokeStyle='#bdded46b';ctx.lineWidth=r*.042;ctx.stroke();
  }
  for(let i=0;i<4;i++){const side=i%2?1:-1,x=(i<2?-.40:.38)*r,y=side*r*.30,amount=.12+.34*roles[i];ctx.fillStyle=rgba(roleColors[i],(tissueView&&ownBody?.66:.18)+roles[i]*.32);ctx.beginPath();ctx.ellipse(x,y,r*(.24+amount*.48),r*(.09+amount*.21),side*.27,0,Math.PI*2);ctx.fill()}
  if(stage===3){ctx.strokeStyle=color(80,.65);ctx.lineWidth=r*.035;ctx.beginPath();ctx.arc(r*.57,0,r*.2,-1.2,1.2);ctx.stroke()}
  ctx.restore();
 }
 if(v[1]>.22){ctx.fillStyle='#bd876ab0';ctx.beginPath();ctx.moveTo(r*elong*.87,-r*.18);ctx.quadraticCurveTo(r*elong*1.16,-r*.27,r*elong*1.08,-r*.05);ctx.lineTo(r*elong*.94,0);ctx.lineTo(r*elong*1.08,r*.05);ctx.quadraticCurveTo(r*elong*1.16,r*.27,r*elong*.87,r*.18);ctx.closePath();ctx.fill()}
 if(v[2]>.16&&detail>.1){body(.94);ctx.strokeStyle='#9dcde49c';ctx.lineWidth=r*.035;ctx.stroke()}
 if(c.damage>.1||c.chemical[1]>.08){body(1.035);ctx.strokeStyle=c.damage>.1?rgba('#f0a58c',Math.min(1,c.damage*.85)):rgba('#85b9da',c.chemical[1]);ctx.lineWidth=2/zoom;ctx.stroke()}
 ctx.restore();
 if(ownBody){
  const rr=r*elong+5/zoom,energy=Math.max(0,Math.min(1,c.energy/(c.m*2.7)));ctx.save();ctx.translate(c.x,c.y);ctx.strokeStyle='#bdeede40';ctx.lineWidth=1.4/zoom;ctx.beginPath();ctx.arc(0,0,rr,-Math.PI/2,Math.PI*1.5);ctx.stroke();ctx.strokeStyle='#b7f5de';ctx.lineWidth=2/zoom;ctx.beginPath();ctx.arc(0,0,rr,-Math.PI/2,-Math.PI/2+energy*Math.PI*2);ctx.stroke();ctx.restore();
 }
}
