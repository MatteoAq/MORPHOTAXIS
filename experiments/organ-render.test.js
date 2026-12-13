const assert=require('node:assert/strict');
const {geometry,renderTissues,organContour}=require('./tissue-render.js');
let depth=0,paths=0,gradients=0;
global.Path2D=class{constructor(){paths++;this.commands=[]}moveTo(...a){this.add(a)}quadraticCurveTo(...a){this.add(a)}lineTo(...a){this.add(a)}ellipse(...a){this.add(a)}closePath(){}add(a){assert.ok(a.every(Number.isFinite));this.commands.push(a)}};
const call=(...a)=>assert.ok(a.every(v=>typeof v!=='number'||Number.isFinite(v)));
const ctx=new Proxy({}, {get(o,k){if(k==='save')return()=>depth++;if(k==='restore')return()=>{depth--;assert.ok(depth>=0)};if(k==='createLinearGradient'||k==='createRadialGradient')return(...a)=>{call(...a);gradients++;return{addColorStop:call}};return call},set(){return true}});
const patches=[],edges=[];for(let y=0;y<10;y++)for(let x=0;x<10;x++){const id=y*10+x;patches.push({id,x:500+x*36,y:500+y*36,team:1,role:0,organ:0,mass:22,energy:40,rx:19,ry:19,angle:0,traits:[.85,.1,.1],chemical:[0,0,0],count:1});if(x)edges.push({a:id-1,b:id,count:1,flow:.1});if(y)edges.push({a:id-10,b:id,count:1,flow:.1})}
const world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},cam={x:662,y:662,zoom:.68},view={w:1440,h:900};
const before=JSON.stringify(world),first=renderTissues(ctx,world,cam,view,1);assert.equal(first.overview,true);assert.equal(first.regions,1);assert.equal(gradients,1);assert.equal(JSON.stringify(world),before);assert.equal(depth,0);
const n=paths;renderTissues(ctx,world,cam,view,1.016);const reused=paths-n;edges[0]={a:0,b:99,count:1,flow:.1};const m=paths;renderTissues(ctx,world,cam,view,1.032);assert.ok(paths-m>reused,'edge replacement invalidates contour even at equal edge count');
const detail=renderTissues(ctx,world,{...cam,zoom:1.2},view,1.05);assert.equal(detail.overview,undefined);assert.equal(depth,0);
const contour=organContour(patches.map(geometry),[],.68);assert.ok(contour.vertices>0);assert.ok(Number.isFinite(contour.x0));
const far=renderTissues(ctx,world,{x:-10000,y:-10000,zoom:.68},view,2);assert.equal(far.visible,0);assert.equal(far.links,0);assert.equal(depth,0);console.log('PASS overview, cache reuse, changed topology, detail and culling');
