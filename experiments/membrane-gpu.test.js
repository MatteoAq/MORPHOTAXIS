const assert=require('node:assert/strict');
const {flatten,mesh,createMembraneGPU}=require('./membrane-gpu.js');
const {geometry,organContour}=require('./tissue-render.js');
global.Path2D=class{moveTo(){}quadraticCurveTo(){}closePath(){}};
// Test signed triangle fans against the independent polygon winding rule.
// A nonzero winding fill must leave the hole transparent and retain concavity.
const outer=[0,0,120,0,120,40,70,40,70,120,0,120],hole=[15,15,15,55,45,55,45,15],island=[150,0,180,0,180,30,150,30];
const loops=[outer,hole,island],zoom=1.2,dpr=2,m=mesh(loops,zoom,dpr),polygons=loops.map(p=>flatten(p,zoom,dpr));
function winding(poly,x,y){let w=0;for(let i=0;i<poly.length;i+=2){const j=(i+2)%poly.length,a=poly[i],b=poly[i+1],c=poly[j],d=poly[j+1],cross=(c-a)*(y-b)-(d-b)*(x-a);if(b<=y&&d>y&&cross>0)w++;if(b>y&&d<=y&&cross<0)w--}return w}
function triangleWinding(v,x,y){let w=0;for(let i=0;i<v.length;i+=6){const [a,b,c,d,e,f]=v.slice(i,i+6),area=(c-a)*(f-b)-(d-b)*(e-a),u=(c-a)*(y-b)-(d-b)*(x-a),p=(e-c)*(y-d)-(f-d)*(x-c),q=(a-e)*(y-f)-(b-f)*(x-e);if(area>1e-8&&u>0&&p>0&&q>0)w++;else if(area< -1e-8&&u<0&&p<0&&q<0)w--}return w}
let points=0;for(let y=-5.371;y<130;y+=2.117)for(let x=-5.137;x<190;x+=2.213){const w=polygons.reduce((n,p)=>n+winding(p,x,y),0);assert.equal(triangleWinding(m.fill,x,y),w);points++}
assert.equal(triangleWinding(m.fill,30,30),0);assert.ok(triangleWinding(m.fill,164.23,15.77)!==0);assert.ok(triangleWinding(m.fill,95,90)===0);assert.ok(m.stroke.length>0&&m.stroke.every(Number.isFinite));
// Actual extracted tissue contours, including rotation, sparse links and holes.
const q=Array.from({length:36},(_,id)=>geometry({id,x:100+(id%6)*45,y:100+Math.floor(id/6)*45,mass:22,rx:23,ry:16,angle:id*.13}));
const bonds=q.flatMap((p,i)=>i%6?[{a:q[i-1],b:p,e:{a:i-1,b:i,count:1}}]:[]);const shape=organContour(q,bonds,1.43);assert.ok(shape.loops.length&&shape.loops.every(a=>a.length>=6&&a.every(Number.isFinite)));const v=mesh(shape.loops,1.43,2);assert.ok(v.fill.length>0&&v.fill.every(Number.isFinite));
// Failed context creation is permanent for this instance, and does not draw
// anything into the destination. The caller therefore has an exact fallback.
let attempts=0,composites=0;const gpu=createMembraneGPU(()=>({getContext(){attempts++;return null}})),ctx={drawImage(){composites++}};for(let i=0;i<5;i++)assert.equal(gpu.render(ctx,{x:200,y:200,zoom:1.43},{w:600,h:400,dpr:2},shape,[],[23,61,58],[112,169,154]),false);assert.equal(attempts,1);assert.equal(composites,0);assert.equal(gpu.stats.reason,'WebGL2 unavailable');assert.equal(gpu.stats.fallbacks,1);
console.log('PASS signed winding, holes, concavity, extracted contour mesh and context fallback',{points,triangles:m.fill.length/6});

// Ownership uses the same screen-space outline widths in both backends.
// Width changes must not affect the winding fill, at any camera scale or DPR.
let widthChecks=0;
for(const z of [.22,.53,1,2.6])for(const dpr of [1,2]){
 const shapeLoops=[[0,0,120,0,120,100,0,100],[30,30,30,70,70,70,70,30]];
 const foreign=mesh(shapeLoops,z,dpr),own=mesh(shapeLoops,z,dpr,2.25);
 assert.deepEqual(own.fill,foreign.fill);assert.equal(own.stroke.length,foreign.stroke.length);
 for(let j=0;j<foreign.stroke.length;j+=12){
  const width=v=>Math.hypot(v[j]-v[j+2],v[j+1]-v[j+3]);
  assert.ok(Math.abs(width(own.stroke)/width(foreign.stroke)-1.5)<1e-4);
  widthChecks++;
 }
}
console.log('PASS GPU ownership stroke width and unchanged fill geometry',widthChecks);
