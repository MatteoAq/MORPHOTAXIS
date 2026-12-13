const assert=require('node:assert/strict');
const {geometry,transportRoutes,createTransportCache,renderTissues,createTissueLayer}=require('./tissue-render.js');
const patches=[],edges=[];
for(let y=0;y<20;y++)for(let x=0;x<25;x++){const id=patches.length;patches.push({id,x:550+x*38,y:550+y*38,mass:22,rx:19,ry:19,angle:0,team:1,role:0,organ:0,energy:40,traits:[.85,.1,.1],chemical:[0,0,0],count:1});if(x)edges.push({a:id-1,b:id,count:1,flow:y%2===0?.8:-.8});if(y)edges.push({a:id-25,b:id,count:1,flow:x%2===0?.05:-.05})}
const sizes=new Map([['1:0:0',500]]),cache=createTransportCache();
function current(){const g=new Map(patches.map(p=>[p.id,geometry(p)]));return edges.map(e=>({a:g.get(e.a),b:g.get(e.b),e}))}
function signature(r){return {fine:r.fine.map(b=>[b.e.a,b.e.b]),paths:r.paths.map(p=>p.map(q=>[q.p.id,q.x,q.y])),candidates:r.candidates,segments:r.segments}}
function check(z=1.2,inspect=false){const bonds=current(),r=cache.update(bonds,z,sizes,inspect),ref=transportRoutes(bonds,z,sizes,inspect);assert.deepEqual(signature(r),signature(ref));return r}
assert.equal(check().reused,false);assert.equal(check().reused,true);
for(let i=0;i<60;i++){for(const e of edges)e.flow*=1+.00001*Math.sin(i+e.a);assert.ok(check().reused)}
// Current coordinates must be used on a cache hit, even during deformation.
const selected=check().paths[0][0].p.id;patches[selected].x+=.001;const moved=check();assert.ok(moved.reused);assert.ok(moved.paths.flat().some(p=>p.p.id===selected&&p.x===patches[selected].x));
// Reversal, edge removal, role change, zoom and inspection all compare to exact recomputation.
edges[0].flow*=-1;assert.equal(check().reused,false);edges[0].flow*= -1;assert.equal(check().reused,false);assert.ok(cache.stats.bypasses===0);for(let i=0;i<16;i++){edges[1].flow*=-1;assert.equal(check().reused,false)}assert.equal(cache.stats.bypasses,16);
assert.equal(check().reused,false);assert.equal(check().reused,true);edges.splice(5,1);assert.equal(check().reused,false);patches[10].role=1;check();check(2.4);check(1.2,true);check(1.2,false);
// Verify the actual renderer reports a cache hit and follows direction changes.
let pathCount=0;global.Path2D=class{constructor(){pathCount++}moveTo(){}lineTo(){}quadraticCurveTo(){}closePath(){}ellipse(){}};
const ctx=new Proxy({}, {get(o,k){if(k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='measureText')return s=>({width:s.length*7});return()=>{}},set(){return true}});
patches[10].role=0;const world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},cam={x:1006,y:911,zoom:1.2},view={w:1440,h:1000};const r1=renderTissues(ctx,world,cam,view,1,false),r2=renderTissues(ctx,world,cam,view,1.016,false);assert.equal(r1.transportReuses,0);assert.equal(r2.transportReuses,1);assert.equal(r1.transportSegments,r2.transportSegments);edges[0].flow*=-1;assert.equal(renderTissues(ctx,world,cam,view,1.032,false).transportReuses,0);
console.log('PASS exact route reuse, deformation, flow reversals, topology, inspection and adaptive backoff',cache.stats);
// Test cache invalidation separately from the cooldown path.
for(const change of [()=>{edges[0].flow*=2},()=>{patches[0].x+=145},()=>{patches[0].role=1},()=>{edges.reverse()}]){
 const c=createTransportCache();const a=current();c.update(a,1.2,sizes);assert.ok(c.update(a,1.2,sizes).reused);change();const b=current(),r=c.update(b,1.2,sizes);assert.equal(r.reused,false);assert.deepEqual(signature(r),signature(transportRoutes(b,1.2,sizes)));
}
const layer=createTissueLayer(()=>({width:0,height:0,getContext:()=>ctx}),{adaptiveDirect:false});layer.render(ctx,world,cam,view,2,false);layer.render(ctx,world,cam,view,2,false);assert.equal(layer.stats.reuses,1);edges[0].flow*=-1;layer.render(ctx,world,cam,view,2,false);assert.equal(layer.stats.rebuilds,2,'flow reversal invalidates the retained body even while paused');
console.log('PASS independent rank, tile, role, order and retained flow invalidation');
