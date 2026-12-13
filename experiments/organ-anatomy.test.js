const assert=require('node:assert/strict');
const {geometry,organAnatomyWeight,renderTissues}=require('./tissue-render.js');
let ellipses=0,gradients=0,strokes=0,depth=0;
global.Path2D=class{moveTo(){}lineTo(){}quadraticCurveTo(){}closePath(){}ellipse(...a){assert.ok(a.every(Number.isFinite));ellipses++}};
const ctx=new Proxy({}, {get(o,k){if(k==='createLinearGradient')return()=>{gradients++;return {addColorStop(){}}};if(k==='measureText')return s=>({width:s.length*7});if(k==='stroke')return()=>strokes++;if(k==='save')return()=>depth++;if(k==='restore')return()=>depth--;return()=>{}},set(){return true}});
const patches=[],edges=[];for(let y=0;y<20;y++)for(let x=0;x<25;x++){const id=patches.length;patches.push({id,x:550+x*38,y:550+y*38,mass:22,rx:19,ry:19,angle:0,team:1,role:0,organ:0,energy:40,traits:[.85,.1,.1],chemical:[0,0,0],count:1});if(x)edges.push({a:id-1,b:id,count:1,flow:.1});if(y)edges.push({a:id-25,b:id,count:1,flow:.1})}
const world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},cam={x:1006,y:911,zoom:1.2},view={w:1440,h:1000,dpr:1},q=geometry(patches[0]);
assert.equal(organAnatomyWeight(q,1.2,500,false),0);assert.equal(organAnatomyWeight(q,1.2,48,false),1);assert.equal(organAnatomyWeight(q,1.2,500,true),1);assert.equal(organAnatomyWeight(q,3,500,false),1);
let last=0;for(let z=1.2;z<3;z+=.01){const a=organAnatomyWeight(q,z,500,false);assert.ok(a>=last&&a-last<.03);last=a}
function draw(camera,inspect=false){ellipses=gradients=strokes=0;const before=JSON.stringify(world),a=renderTissues(ctx,world,camera,view,1,inspect);assert.equal(JSON.stringify(world),before);assert.equal(depth,0);return {...a,ellipses,gradients,strokes}}
const overview=draw(cam),inspect=draw(cam,true),close=draw({...cam,zoom:2.4});assert.equal(overview.organelleCount,0);assert.equal(overview.ellipses,0);assert.equal(overview.regions,1);assert.equal(overview.gradients,1);assert.ok(overview.strokes>0);assert.ok(inspect.organelleCount>400&&inspect.ellipses>400);assert.ok(close.organelleCount>0);
// Pan to a narrow visible subset. The full mature organ size still applies.
const partial=draw({...cam,x:350});assert.ok(partial.visible<overview.visible&&partial.visible>0);assert.equal(partial.organelleCount,0);
// Small organs sharing a team are not mistaken for one mature organ.
for(const p of patches)p.organ=Math.floor(p.id/25)*25;world.organs=Array.from({length:20},(_,i)=>({id:i*25,role:0,team:1,members:patches.slice(i*25,i*25+25).map(p=>p.id)}));const divided=draw(cam);assert.equal(divided.regions,20);assert.equal(divided.gradients,20);assert.ok(divided.organelleCount>400&&divided.ellipses>400);
console.log('PASS mature organ LOD, smooth zoom, camera independence, inspection and separate small organs',{overview:overview.organelleCount,inspection:inspect.organelleCount,close:close.organelleCount,smallOrgans:divided.organelleCount});
