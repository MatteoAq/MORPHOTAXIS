/* One procedural body per creature. Cached body art is built from vectors in
 * local coordinates, never from simulated cell/tissue members. */
const organismArt=new Map();let organismArtWorld=null,organismArtSweep=-Infinity,organismArtPixels=0;
const organismUnit=Array.from({length:32},(_,i)=>{const a=i*Math.PI/16;return [a,Math.cos(a),Math.sin(a)]});
function organismShape(c,v,n){
 const [photo,hunt,armor]=v,stage=c.stage,elong=1+.025*stage+.16*hunt-.09*photo,width=1/elong,phase=c.phase;
 const points=organismUnit.map(([a,x,y])=>{
  const lobes=(stage===1?.085:stage===2?.045:.025)*Math.cos(3*a+phase)+.065*armor*Math.cos(6*a+phase);
  const front=.17*hunt*Math.max(0,x)**3-.13*hunt*Math.max(0,-x)**2;
  const f=1+lobes+front+.12*photo*Math.cos(2*a+phase*.28)-.045*n[0]*Math.cos(8*a);
  return [x*elong*f,y*width*f];
 });
 return {points,elong,width};
}
function organismMembrane(b,points,r,f=1){
 b.beginPath();const last=points.at(-1),first=points[0],k=r*f;b.moveTo((last[0]+first[0])*k/2,(last[1]+first[1])*k/2);
 for(let i=0;i<points.length;i++){const a=points[i],q=points[(i+1)%points.length];b.quadraticCurveTo(a[0]*k,a[1]*k,(a[0]+q[0])*k/2,(a[1]+q[1])*k/2)}b.closePath();
}
function paintOrganism(b,c,r,v,n,shape,detail,own,inspect,z,t){
 const [photo,hunt,armor]=v,stage=c.stage,{points,elong,width}=shape,hue=visualPalette({traits:v}),color=(l,a=1,s=43)=>'hsla('+hue+','+s+'%,'+l+'%,'+a+')';
 const body=f=>organismMembrane(b,points,r,f),ell=(x,y,rx,ry,angle=0)=>{b.beginPath();b.ellipse(x*r,y*r,rx*r,ry*r,angle,0,Math.PI*2)},line=Math.max(.65/z,r*.017);
 // The external anatomy varies with acquired feeding and movement traits.
 if(stage>=2&&detail>.035){
  const spread=.56+.25*(1-photo)+.10*n[0],sweep=Math.sin(t*5+c.phase)*.055;
  const count=stage===3&&hunt>.32?2:1;
  for(const sign of [-1,1])for(let i=0;i<count;i++){
   const x=-.36+i*.55;b.beginPath();b.moveTo((x-.27)*r,sign*.40*r);b.bezierCurveTo((x-.53)*r,sign*(spread+sweep)*r,(x-.24)*r,sign*(spread+.25)*r,(x+.03)*r,sign*.43*r);b.closePath();b.fillStyle=color(29,.9);b.fill();b.lineWidth=line;b.strokeStyle=color(60,.72);b.stroke();
  }
  if(stage===3&&hunt>photo){b.beginPath();b.moveTo(-r*.76,-r*.10);b.quadraticCurveTo(-r*1.35,-r*.33,-r*1.22,0);b.quadraticCurveTo(-r*1.35,r*.33,-r*.76,r*.10);b.closePath();b.fillStyle=color(29);b.fill();b.stroke()}
 }
 body(1);const g=b.createRadialGradient(-r*.31,-r*.37,r*.035,0,0,r*1.23);g.addColorStop(0,color(46));g.addColorStop(.52,color(27));g.addColorStop(1,color(12));b.fillStyle=g;b.fill();b.lineWidth=own?Math.max(1.4/z,r*.022):line;b.strokeStyle=c.team===1?'#c3efcf':color(62,.88);b.stroke();
 if(detail>.035){
  b.save();body(.98);b.clip();
  body(.89);b.strokeStyle=color(72,.22+.18*armor);b.lineWidth=r*.023;b.stroke();
  // Continuous cavity, not a row of previous-stage units.
  const cavity=stage===1?.43:.63;
  ell(-.12,0,cavity,.25+.07*photo,-.10*photo);const inner=b.createRadialGradient(-r*.24,-r*.12,0,-r*.10,0,r*.67);inner.addColorStop(0,color(57,.48));inner.addColorStop(1,color(13,.18));b.fillStyle=inner;b.fill();b.strokeStyle=color(74,.30);b.lineWidth=r*.018;b.stroke();
  if(stage>=2){b.strokeStyle=color(78,.42);b.lineCap='round';b.lineWidth=r*.025;b.beginPath();b.moveTo(-r*.75,0);b.bezierCurveTo(-r*.33,-r*.17,r*.15,r*.15,r*.73,0);b.stroke();
   for(const sign of [-1,1]){b.beginPath();b.moveTo(-r*.28,0);b.quadraticCurveTo(-r*.31,sign*r*.22,-r*.52,sign*r*.37);b.moveTo(r*.21,0);b.quadraticCurveTo(r*.26,sign*r*.17,r*.48,sign*r*.34);b.strokeStyle=color(79,.23);b.lineWidth=r*.014;b.stroke()}
  }
  const f=c.tissue;
  // Four spatial functions stay distinct and their relative size follows physiology.
  for(let i=0;i<4;i++){
   const strength=f[i],sign=i%2?1:-1,x=i<2?-.37:.37,y=sign*(.30+.055*photo),size=.14+.16*strength;
   ell(x,y,size+.08,.065+.08*strength,sign*.35);b.fillStyle=rgba(['#93d28d','#84c9d7','#e7a17b','#ded394'][i],(inspect?.55:.18)+.30*strength);b.fill();b.strokeStyle=rgba(['#c8f4a8','#a7dced','#f6be9e','#f2e7ac'][i],(inspect?.60:.15)+strength*.25);b.lineWidth=r*.013;b.stroke();
  }
  // Electrical adaptation changes actual anatomy, not just the external HUD.
  if(stage>=2&&c.neural>.12){
   const strength=Math.min(1,c.neural);b.lineCap='round';b.lineJoin='round';
   b.strokeStyle=rgba('#9de5ec',.24+.60*strength);b.lineWidth=r*(.022+.018*strength);
   b.beginPath();b.moveTo(-r*.64,0);b.bezierCurveTo(-r*.18,r*.11,r*.12,-r*.10,r*.57,0);b.stroke();
   b.lineWidth=r*.014;for(const sign of [-1,1]){b.beginPath();b.moveTo(r*.12,0);b.quadraticCurveTo(r*.24,sign*r*.15,r*.42,sign*r*.29);b.moveTo(-r*.22,0);b.quadraticCurveTo(-r*.38,sign*r*.13,-r*.51,sign*r*.26);b.stroke()}
   ell(.12,0,.055+.06*strength,.07+.05*strength);b.fillStyle=rgba('#d2f9f5',.34+.45*strength);b.fill();
  }
  if(stage===3){
   // A bounded differentiated sensory structure and a polarized feeding cavity.
   ell(.59,0,.13+.06*hunt,.15,0);b.fillStyle=color(15,.8);b.fill();b.strokeStyle=color(77,.53);b.lineWidth=r*.02;b.stroke();
   ell(.62,-.045,.038,.045);b.fillStyle=color(84,.86);b.fill();
  }
  if(armor>.18){b.beginPath();for(let i=0;i<6;i++){let a=i*Math.PI/3+c.phase;const x=Math.cos(a),y=Math.sin(a);b.moveTo(x*r*.89,y*r*.89);b.lineTo(x*r*.76-y*r*.07,y*r*.76+x*r*.07)}b.strokeStyle='#a1ceda99';b.lineWidth=r*.027;b.stroke()}
  b.restore();
 }
 if(hunt>.22){const l=.07+.17*hunt,front=elong*.82;b.beginPath();b.moveTo(r*front,-r*.17);b.quadraticCurveTo(r*(front+l),-r*.25,r*(front+l),-r*.045);b.lineTo(r*(front-.035),0);b.lineTo(r*(front+l),r*.045);b.quadraticCurveTo(r*(front+l),r*.25,r*front,r*.17);b.closePath();b.fillStyle='#bd876ac0';b.fill();b.strokeStyle='#f0b59b80';b.lineWidth=line;b.stroke()}
}
function visualOrganism(c,t){
 if(organismArtWorld!==world){organismArtWorld=world;organismArt.clear();organismArtPixels=0;organismArtSweep=-Infinity}
 if(t-organismArtSweep>1){organismArtSweep=t;for(const [id,q] of organismArt)if(t-q.seen>1.5){organismArtPixels-=q.size*q.size;organismArt.delete(id)}}
 if(c.stage===0){visualCell(c,t);return}
 const r=world.r(c),v=c.traits,n=c.niche,own=!world.collective?.active&&c.id===world.player()?.id,scale=r*zoom,morph=smoothMorph(c,t),detail=visualDetail(scale,c.team===1,visualDensity);let shape;
 // A cache hit needs only its image transform. Calculate the exact contour
 // on demand for direct painting, cache refresh, inspection or live damage.
 const geometry=()=>shape||(shape=organismShape(c,morph.v,morph.n));
 ctx.save();ctx.translate(c.x,c.y);ctx.rotate(morph.heading);
 if(scale<8){ctx.beginPath();ctx.ellipse(0,0,r*geometry().elong,r*geometry().width,0,0,Math.PI*2);ctx.fillStyle='hsl('+visualPalette(c)+',40%,28%)';ctx.fill();ctx.strokeStyle='hsl('+visualPalette(c)+',40%,61%)';ctx.lineWidth=1/zoom;ctx.stroke();ctx.restore();return}
 const px=Math.ceil(zoom*view.dpr*16)/16,size=Math.ceil(r*3.1*px/16)*16,inspect=own&&tissueView;
 let art=organismArt.get(c.id);const budget=10000000;
 if(own||size>768||organismArtPixels-(art?art.size*art.size:0)+size*size>budget){paintOrganism(ctx,c,r,morph.v,morph.n,geometry(),detail,own,inspect,zoom,t)}
 else{
  const changed=!art||art.stage!==c.stage||art.size!==size||Math.abs(art.px-px)>.0001||Math.abs(art.r-r)*zoom>.9||Math.abs(art.detail-detail)>.08||morph.v.some((v,i)=>Math.abs(v-art.v[i])>.035)||morph.n.some((v,i)=>Math.abs(v-art.n[i])>.07)||c.tissue.some((v,i)=>Math.abs(v-art.functions[i])>.075)||Math.abs(c.neural-(art.neural||0))>.04||t>=art.due;
  if(changed){const fresh=!art;if(fresh){const canvas=document.createElement('canvas');art={canvas,bc:canvas.getContext('2d')};organismArt.set(c.id,art)}
   if(art.size!==size){organismArtPixels+=size*size-(art.size||0)**2;art.canvas.width=art.canvas.height=size}
   const bc=art.bc;bc.setTransform(1,0,0,1,0,0);bc.clearRect(0,0,size,size);bc.setTransform(px,0,0,px,size/2,size/2);paintOrganism(bc,c,r,morph.v,morph.n,geometry(),detail,false,false,zoom,t);
   Object.assign(art,{size,px,r,detail,stage:c.stage,v:morph.v.slice(),n:morph.n.slice(),functions:c.tissue.slice(),neural:c.neural,due:t+(fresh?.22+.45*(c.id%23)/23:.62)})
  }
  art.seen=t;const d=art.size/art.px;ctx.drawImage(art.canvas,-d/2,-d/2,d,d);
 }
 if(c.damage>.1||c.chemical[1]>.08){organismMembrane(ctx,geometry().points,r,1.035);ctx.strokeStyle=c.damage>.1?rgba('#f0a58c',Math.min(1,c.damage*.85)):rgba('#85b9da',c.chemical[1]);ctx.lineWidth=2/zoom;ctx.stroke()}
 if(own){
  // Readable reserve curve follows the actual elongated body, not a huge circle.
  const reserve=Math.max(0,Math.min(1,c.energy/(c.m*2.7))),rx=r*geometry().elong*1.17+3/zoom,ry=r*geometry().width*1.17+3/zoom,start=-Math.PI*.83,end=start+Math.PI*1.30;
  ctx.strokeStyle='#bdeede40';ctx.lineWidth=1.3/zoom;ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,start,end);ctx.stroke();ctx.strokeStyle='#b7f5de';ctx.lineWidth=2/zoom;ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,start,start+(end-start)*reserve);ctx.stroke();
 }
 ctx.restore();
}
