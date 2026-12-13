const assert=require('node:assert/strict');
const {createTissueLayer}=require('./tissue-render.js');
let depth=0,commands=0,composites=0,liveStrokes=0;
const call=(...a)=>{assert.ok(a.every(v=>typeof v!=='number'||Number.isFinite(v)));commands++};
global.Path2D=class{constructor(){this.count=0}moveTo(...a){call(...a);this.count++}quadraticCurveTo(...a){call(...a);this.count++}lineTo(...a){call(...a);this.count++}ellipse(...a){call(...a);this.count++}closePath(){}};
function makeContext(live=false){return new Proxy({}, {get(o,k){if(k==='save')return()=>depth++;if(k==='restore')return()=>{depth--;assert.ok(depth>=0)};if(k==='createLinearGradient'||k==='createRadialGradient')return(...args)=>{call(...args);return{addColorStop:call}};if(k==='measureText')return text=>({width:text.length*7});if(k==='drawImage')return(...args)=>{call(...args.slice(1));composites++};if(k==='stroke')return path=>{if(live&&path?.count)liveStrokes++};return call},set(){return true}})}
const ctx=makeContext(true),buffer=makeContext(),layer=createTissueLayer(()=>({width:0,height:0,getContext:()=>buffer}));
const patches=[],edges=[];for(let i=0;i<100;i++){patches.push({id:i,x:400+i%10*36,y:400+Math.floor(i/10)*36,team:1,role:0,organ:0,mass:22,energy:40,rx:19,ry:19,angle:0,traits:[.85,.1,.1],chemical:[0,0,0],count:1});if(i%10)edges.push({a:i-1,b:i,count:1,flow:.1});if(i>=10)edges.push({a:i-10,b:i,count:1,flow:.1})}
const world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},camera={x:562,y:562,zoom:1.2},view={w:900,h:600,dpr:1};
function draw(t,mode=false,cam=camera,v=view){const before=JSON.stringify(world);layer.render(ctx,world,cam,v,t,mode);assert.equal(JSON.stringify(world),before);assert.equal(depth,0)}
draw(1);for(let i=1;i<=3;i++){patches[0].x+=8;draw(1+i/60)}
assert.equal(layer.stats.rebuilds,3);assert.equal(layer.stats.directFrames,1);const copied=composites;
for(let i=4;i<=10;i++){patches[0].x+=8;draw(1+i/60)}
assert.equal(layer.stats.directFrames,8);assert.equal(composites,copied);
const before=liveStrokes;patches[0].damage=1;patches[1].chemical[1]=.9;draw(1+11/60);assert.ok(liveStrokes>before);assert.equal(layer.stats.rebuilds,4);
draw(1+12/60);assert.equal(layer.stats.reuses,1);
// Rewinding time or clearing the layer must not retain a direct burst.
for(let i=13;i<=15;i++){patches[0].x+=8;draw(1+i/60)}assert.equal(layer.stats.directFrames,9);
const d=layer.stats.directFrames;draw(.1);assert.equal(layer.stats.directFrames,d);layer.clear();draw(.2);assert.equal(layer.stats.directFrames,d);
console.log('PASS adaptive direct rendering, no copy during burst and recovery',layer.stats);
