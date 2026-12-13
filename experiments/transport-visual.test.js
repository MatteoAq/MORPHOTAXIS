const assert=require('node:assert/strict');
const {geometry,transportRoutes,renderTissues}=require('./tissue-render.js');
const patches=[],edges=[];
for(let y=0;y<20;y++)for(let x=0;x<25;x++){
 const id=patches.length;patches.push({id,x:550+x*38,y:550+y*38,mass:22,rx:19,ry:19,angle:0,team:1,role:0,organ:0,energy:40,traits:[.85,.1,.1],chemical:[0,0,0],count:1});
 if(x)edges.push({a:id-1,b:id,count:1,flow:y%2===0?.8:-.8});
 if(y)edges.push({a:id-25,b:id,count:1,flow:x%2===0?.05:-.05});
}
const parts=patches.map(geometry),bonds=edges.map(e=>({a:parts[e.a],b:parts[e.b],e})),sizes=new Map([['1:0:0',500]]);
function directed(b){return b.e.flow>0?b.e.a+':'+b.e.b:b.e.b+':'+b.e.a}
const real=new Set(bonds.map(directed));
function validate(q){let n=0;const used=new Set();for(const path of q.paths){assert.ok(path.length>=2);for(let i=1;i<path.length;i++){const key=path[i-1].p.id+':'+path[i].p.id;assert.ok(real.has(key),'not a directed simulation edge');assert.ok(!used.has(key),'duplicate segment');used.add(key);n++}}assert.equal(n,q.segments);assert.ok(q.paths.some(p=>p.length>2));return used}
const before=JSON.stringify({patches,edges}),q=transportRoutes(bonds,1.2,sizes),used=validate(q),reference=bonds.filter(({e})=>(e.a*17+e.b*31)%5===0&&Math.abs(e.flow)>.012);
assert.ok(q.segments<reference.length);assert.equal(q.fine.length,0);assert.equal(q.candidates,bonds.length);assert.deepEqual(validate(transportRoutes(bonds.slice().reverse(),1.2,sizes)),used);assert.equal(JSON.stringify({patches,edges}),before);
assert.deepEqual(transportRoutes(bonds,1.2,sizes,true).fine,reference);assert.deepEqual(transportRoutes(bonds,3,sizes).fine,reference);assert.deepEqual(transportRoutes(bonds,1.2,new Map([['1:0:0',25]])).fine,reference);
// An inactive inter-organ connection remains visible; no invented flow crosses it.
patches[499].organ=499;edges[edges.length-1].flow=0;const changed=transportRoutes(bonds,1.2,sizes);assert.ok(changed.fine.includes(bonds.at(-1)));assert.ok(changed.fine.some(b=>b.b.p.id===499));assert.ok(changed.paths.every(path=>path.every(p=>p.p.organ===0)));
// Verify the actual render pass uses the network, not just the standalone helper.
let pathCount=0;global.Path2D=class{constructor(){pathCount++}moveTo(){}lineTo(){}quadraticCurveTo(){}closePath(){}ellipse(){}};
const ctx=new Proxy({}, {get(o,k){if(k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='measureText')return s=>({width:s.length*7});return()=>{}},set(){return true}});
patches[499].organ=0;edges[edges.length-1].flow=.05;const world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},camera={x:1006,y:911,zoom:1.2},view={w:1440,h:1000};const stats=renderTissues(ctx,world,camera,view,1,false);assert.equal(stats.transportSegments,q.segments);assert.equal(stats.transportPaths,q.paths.length);
console.log('PASS real directed transport routes, no duplicated or invented segments, small organs, inspection and inter-organ links',{candidates:q.candidates,previousSegments:reference.length,segments:q.segments,paths:q.paths.length});
