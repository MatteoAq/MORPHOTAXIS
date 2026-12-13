const assert=require('node:assert/strict');
const {geometry,organContour}=require('./tissue-render.js');
global.Path2D=class{constructor(){this.commands=[]}moveTo(...a){this.commands.push(['M',...a])}quadraticCurveTo(...a){this.commands.push(['Q',...a])}closePath(){this.commands.push(['Z'])}};
const patches=[],edges=[];
for(let y=0;y<20;y++)for(let x=0;x<25;x++){
 const id=y*25+x;patches.push({id,x:550+x*38,y:550+y*38,mass:22,rx:19,ry:19,angle:0});if(x)edges.push({a:id-1,b:id,count:1});if(y)edges.push({a:id-25,b:id,count:1});
}
function build(previous=null,zoom=1.2){const g=new Map(patches.filter(p=>p.mass>0).map(p=>[p.id,geometry(p)]));return organContour([...g.values()],edges.filter(e=>g.has(e.a)&&g.has(e.b)).map(e=>({a:g.get(e.a),b:g.get(e.b),e})),zoom,previous)}
function equal(a,b){assert.equal(a.vertices,b.vertices);assert.deepEqual(a.field.mask,b.field.mask);assert.deepEqual(a.path.commands,b.path.commands);assert.ok(a.path.commands.flat().every(v=>typeof v!=='number'||Number.isFinite(v)))}
let a=build();assert.ok(a.rebuilt>50);const frozen=a.field.mask.slice();const all=a.rebuilt;
let b=build(a.field);assert.equal(b.rebuilt,0);assert.equal(b.reused,all);equal(a,b);
patches[252].x+=8;patches[252].angle=.3;b=build(a.field);equal(b,build());assert.ok(b.rebuilt>0&&b.rebuilt<all*.2);assert.deepEqual(a.field.mask,frozen);console.log('local movement',{rebuilt:b.rebuilt,reused:b.reused});
a=b;patches[253].mass*=2;patches[253].rx*=1.4;patches[253].ry*=1.4;b=build(a.field);equal(b,build());a=b;
patches[252].mass=0;b=build(a.field);equal(b,build());a=b;
edges.splice(edges.findIndex(e=>e.a===253||e.b===253),1);edges.push({a:5,b:450,count:1});b=build(a.field);equal(b,build());a=b;
// A moved primitive must invalidate both the old and new region.
patches[250].x+=220;patches[250].y-=100;b=build(a.field);equal(b,build());
// A different lattice cannot reuse stale primitive bounds.
a=build(b.field,1.43);equal(a,build(null,1.43));
console.log('PASS regional contour equality, local motion, growth, death, topology, long bridges, zoom');
