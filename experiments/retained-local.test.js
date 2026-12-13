const assert=require('node:assert/strict');
const {createTissueLayer}=require('./tissue-render.js');
let depth=0,commands=0,composites=0,liveStrokes=0;
const call=(...a)=>{assert.ok(a.every(v=>typeof v!=='number'||Number.isFinite(v)));commands++};
global.Path2D=class{constructor(){this.count=0}moveTo(...a){call(...a);this.count++}quadraticCurveTo(...a){call(...a);this.count++}lineTo(...a){call(...a);this.count++}ellipse(...a){call(...a);this.count++}closePath(){}};
function makeContext(live=false){return new Proxy({}, {get(o,k){if(k==='save')return()=>depth++;if(k==='restore')return()=>{depth--;assert.ok(depth>=0)};if(k==='createLinearGradient'||k==='createRadialGradient')return(...args)=>{call(...args);return{addColorStop:call}};if(k==='measureText')return text=>({width:text.length*7});if(k==='drawImage')return(...args)=>{call(...args.slice(1));composites++};if(k==='stroke')return path=>{if(live&&path?.count)liveStrokes++};return call},set(){return true}})}
const ctx=makeContext(true),buffer=makeContext(),layer=createTissueLayer(()=>({width:0,height:0,getContext:()=>buffer}),{adaptiveDirect:false});
const patches=[],edges=[];for(let i=0;i<100;i++){patches.push({id:i,x:400+i%10*36,y:400+Math.floor(i/10)*36,team:1,role:0,organ:0,mass:22,energy:40,rx:19,ry:19,angle:0,traits:[.85,.1,.1],chemical:[0,0,0],count:1});if(i%10)edges.push({a:i-1,b:i,count:1,flow:.1});if(i>=10)edges.push({a:i-10,b:i,count:1,flow:.1})}
const world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},camera={x:562,y:562,zoom:1.2},view={w:900,h:600,dpr:1};
function draw(t,mode=false,cam=camera,v=view){const before=JSON.stringify(world);layer.render(ctx,world,cam,v,t,mode);assert.equal(JSON.stringify(world),before);assert.equal(depth,0)}
draw(1);assert.equal(layer.stats.rebuilds,1);
// Pure translation is a compositor operation, not a geometry rebuild.
for(const p of patches){p.x+=12;p.y-=7}draw(1.02,false,{...camera,x:camera.x+12,y:camera.y-7});assert.equal(layer.stats.rebuilds,1);assert.equal(layer.stats.translated,1);
const moved={...camera,x:camera.x+12,y:camera.y-7};
// Unseen mutations, birth, and a bond remain outside the padded scene.
const farA={...patches[0],id:100,x:1800,y:300,team:2,organ:100,traits:[.1,.8,.1]},farB={...farA,id:101,x:1850};patches.push(farA,farB);edges.push({a:100,b:101,count:1,flow:.1});draw(1.03,false,moved);assert.equal(layer.stats.rebuilds,1);
farA.x+=90;farA.mass=80;farA.role=2;draw(1.04,false,moved);assert.equal(layer.stats.rebuilds,1);
// Neither endpoint is visible, but a long bridge crosses the scene.
farA.x=30;farA.y=moved.y;farB.x=1800;farB.y=moved.y;draw(1.05,false,moved);assert.equal(layer.stats.rebuilds,2);
// Removing a visible bridge must invalidate even if edge count is unchanged.
edges[edges.length-1]={a:101,b:101,count:1};draw(1.06,false,moved);assert.equal(layer.stats.rebuilds,3);
// Entering from beyond the cache boundary is detected immediately.
farA.x=400;farA.y=400;draw(1.07,false,moved);assert.equal(layer.stats.rebuilds,4);
farA.mass=0;draw(1.08,false,moved);assert.equal(layer.stats.rebuilds,5);
// Genuine local deformation cannot be mistaken for rigid motion.
patches[0].x+=20;draw(1.09,false,moved);assert.equal(layer.stats.rebuilds,6);
const before=liveStrokes;patches[0].damage=1;draw(1.1,false,moved);assert.equal(layer.stats.rebuilds,6);assert.ok(liveStrokes>before);
console.log('PASS visible scope, rigid motion, offscreen birth, bridge, entry, death and local deformation',layer.stats);
