const assert=require('node:assert/strict');
const {geometry,organContour}=require('./tissue-render.js');
global.Path2D=class{constructor(){this.commands=[]}moveTo(...a){this.commands.push(['M',...a])}quadraticCurveTo(...a){this.commands.push(['Q',...a])}closePath(){this.commands.push(['Z'])}};
// Scalar reference for the entire boundary walk. Read only the finished
// occupancy field so an error in the word-level scan cannot hide in this test.
function reference(field){
 const {nx,ny,ix,iy,cell,mask}=field,stride=nx+1,edges=new Uint8Array(stride*(ny+1)),starts=[];
 function mark(v,bit){if(!edges[v])starts.push(v);edges[v]|=bit}
 for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=i+j*nx;if(!mask[k])continue;const a=i+j*stride,b=a+1,c=b+stride,d=a+stride;if(!mask[k-nx])mark(a,1);if(!mask[k+1])mark(b,2);if(!mask[k+nx])mark(c,4);if(!mask[k-1])mark(d,8)}
 const path=new Path2D();let vertices=0;
 for(const first of starts)while(edges[first]){let a=first,last=0,firstDir=0,closed=false;const turns=[];
  do{const bits=edges[a],dir=bits&1?1:bits&2?2:bits&8?8:bits&4?4:0;if(!dir)break;if(!firstDir)firstDir=dir;if(dir!==last)turns.push(a);last=dir;edges[a]&=~dir;a+=dir===1?1:dir===2?stride:dir===4?-1:-stride;if(a===first){closed=true;break}}while(true);
  if(!closed)continue;if(last===firstDir)turns.shift();if(turns.length<3)continue;
  const v=turns.map(p=>[(ix+p%stride)*cell,(iy+Math.floor(p/stride))*cell]);vertices+=v.length;
  const smooth=v.map((p,i)=>{const a=v[(i+v.length-1)%v.length],b=v[(i+1)%v.length],d1=Math.hypot(p[0]-a[0],p[1]-a[1]),d2=Math.hypot(b[0]-p[0],b[1]-p[1]),k1=Math.min(.22,cell*.65/Math.max(cell,d1)),k2=Math.min(.22,cell*.65/Math.max(cell,d2));return [p[0]+(a[0]-p[0])*k1+(b[0]-p[0])*k2,p[1]+(a[1]-p[1])*k1+(b[1]-p[1])*k2]});const prev=smooth[smooth.length-1];path.moveTo((prev[0]+smooth[0][0])/2,(prev[1]+smooth[0][1])/2);for(let i=0;i<smooth.length;i++){const a=smooth[i],b=smooth[(i+1)%smooth.length];path.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2)}path.closePath();
 }return {path,vertices};
}
let seed=1234567;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let frames=0,vertices=0;
for(const zoom of [.25,.68,1.2,1.43,2.4]){
 const patches=Array.from({length:96},(_,id)=>({id,x:200+(id%12)*46+(rnd()-.5)*8,y:200+Math.floor(id/12)*46+(rnd()-.5)*8,mass:6+rnd()*40,rx:14+rnd()*26,ry:8+rnd()*12,angle:rnd()*6.28}));
 const links=patches.flatMap(p=>p.id%12&&rnd()>.2?[{a:p.id-1,b:p.id,count:1}]:[]);let prev=null;
 for(let step=0;step<12;step++){
  if(step===4)patches[10].mass=0;if(step===7)links.push({a:5,b:95,count:1});
  for(const p of patches){p.x+=(rnd()-.5)*4;p.y+=(rnd()-.5)*4;p.angle+=(rnd()-.5)*.05}
  const parts=patches.filter(p=>p.mass>0).map(geometry),byId=new Map(parts.map(q=>[q.p.id,q])),bonds=links.filter(e=>byId.has(e.a)&&byId.has(e.b)).map(e=>({a:byId.get(e.a),b:byId.get(e.b),e})),result=organContour(parts,bonds,zoom,prev),ref=reference(result.field);
  assert.equal(result.vertices,ref.vertices);assert.deepEqual(result.path.commands,ref.path.commands);prev=result.field;frames++;vertices+=result.vertices;
 }
}
console.log('PASS word boundary and scalar smoothing equivalence',{frames,vertices});
