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
// Independent point-in-shape oracle: verify the scanline solver itself, not
// just agreement between two runs of that solver. Include a hole, rotated
// anisotropic lobes, horizontal/vertical/diagonal bridges and separate lobes.
const samples=[{id:0,x:400,y:400,mass:44,rx:42,ry:12,angle:.61},{id:1,x:540,y:400,mass:22,rx:19,ry:19,angle:0},{id:2,x:540,y:540,mass:44,rx:38,ry:15,angle:-.78},{id:3,x:400,y:540,mass:22,rx:19,ry:19,angle:0},{id:4,x:690,y:470,mass:22,rx:19,ry:19,angle:0},{id:5,x:810,y:360,mass:8,rx:15,ry:8,angle:1.2}].map(geometry);
const bonds=[[0,1],[1,2],[2,3],[3,0],[1,4]].map(([a,b])=>({a:samples[a],b:samples[b],e:{a,b,count:1}}));
const result=organContour(samples,bonds,1.2),field=result.field;
const snap=v=>Math.round(v/(field.cell/4))*(field.cell/4),ellipses=samples.map(q=>({x:snap(q.x),y:snap(q.y),rx:snap(q.rx),ry:snap(q.ry),a:Math.round(q.angle/.025)*.025}));
function contains(x,y){for(const q of ellipses){const dx=x-q.x,dy=y-q.y,c=Math.cos(q.a),s=Math.sin(q.a);if(((dx*c+dy*s)/q.rx)**2+((dy*c-dx*s)/q.ry)**2<=1+1e-10)return true}for(const {e} of bonds){const a=ellipses[e.a],b=ellipses[e.b],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),u=((x-a.x)*dx+(y-a.y)*dy)/(d*d),r=Math.min(a.ry,b.ry,d*.55)*.76;if(u>=-1e-10&&u<=1+1e-10&&(x-a.x-u*dx)**2+(y-a.y-u*dy)**2<=r*r+1e-10)return true}return false}
for(let y=0;y<field.ny;y++)for(let x=0;x<field.nx;x++)assert.equal(Boolean(field.mask[x+y*field.nx]),contains((field.ix+x+.5)*field.cell,(field.iy+y+.5)*field.cell),'independent occupancy at '+x+','+y);
assert.ok(!contains(470,470),'interior hole remains empty');assert.ok(result.path.commands.filter(c=>c[0]==='Z').length>=3,'closed exterior, interior and isolated component');
console.log('PASS independent occupancy oracle, holes and disconnected components');
