const assert=require('node:assert/strict');
const {geometry,organContour}=require('./tissue-render.js');
global.Path2D=class{constructor(){this.commands=[]}moveTo(...a){this.commands.push(['M',...a])}quadraticCurveTo(...a){this.commands.push(['Q',...a])}closePath(){this.commands.push(['Z'])}};
const patches=[],edges=[];for(let y=0;y<20;y++)for(let x=0;x<25;x++){const id=y*25+x;patches.push({id,x:550+x*38,y:550+y*38,mass:22,rx:19,ry:19,angle:0});if(x)edges.push({a:id-1,b:id,count:1});if(y)edges.push({a:id-25,b:id,count:1})}
function build(prev,crop,zoom=1.2){const g=new Map(patches.filter(p=>p.mass>0).map(p=>[p.id,geometry(p)]));return organContour([...g.values()],edges.filter(e=>g.has(e.a)&&g.has(e.b)).map(e=>({a:g.get(e.a),b:g.get(e.b),e})),zoom,prev,crop)}
function equal(a,b){assert.ok(a&&b);for(const k of ['cell','ix','iy','nx','ny'])assert.equal(a.field[k],b.field[k]);assert.deepEqual(a.field.mask,b.field.mask);assert.deepEqual(a.path.commands,b.path.commands);assert.equal(a.vertices,b.vertices)}
let a=build(null,null),before=a.field.mask.slice(),b=build(a.field,null);assert.equal(b.path,a.path);assert.equal(b.painted,0);equal(b,a);
patches[252].x+=8;patches[252].angle=.3;b=build(a.field,null);equal(b,build(null,null));assert.ok(b.skipped>1000&&b.painted<300);assert.deepEqual(a.field.mask,before);console.log('local primitives',{painted:b.painted,skipped:b.skipped});
let shifted=0,frames=0;let crop={x0:650,y0:600,x1:1250,y1:1150};a=build(null,crop);
for(let i=1;i<=30;i++){
 crop={x0:650+i*9,y0:600+i*3,x1:1250+i*9,y1:1150+i*3};
 if(i===5)patches[252].mass=0;if(i===7)edges.push({a:5,b:480,count:1});if(i===11)patches[240].x+=30;if(i===16)patches[252].mass=22;if(i===20)edges.pop();
 const old=a.field.mask.slice();b=build(a.field,crop);equal(b,build(null,crop));assert.deepEqual(a.field.mask,old);if(b.shifted){assert.ok(b.reused>0);shifted++}a=b;frames++;
}
assert.ok(shifted>=2);console.log('PASS shifted overlapping fields, local painting, deletion, birth, bridge and immutable previous masks',{frames,shifted});
