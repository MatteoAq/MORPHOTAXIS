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
draw(1);assert.equal(layer.stats.rebuilds,1);draw(1.02);assert.equal(layer.stats.reuses,1);
const before=liveStrokes;patches[0].damage=1;patches[1].chemical[1]=.9;draw(1.04);assert.equal(layer.stats.rebuilds,1);assert.ok(liveStrokes>before,'damage and protection do not wait for body cache');
draw(1.05,false,{...camera,x:camera.x+5});assert.equal(layer.stats.rebuilds,1);draw(1.06,false,{...camera,x:camera.x+100});assert.equal(layer.stats.rebuilds,2);
patches[0].x+=20;draw(1.07);assert.equal(layer.stats.rebuilds,3);patches[0].mass+=10;draw(1.08);assert.equal(layer.stats.rebuilds,4);
edges[0]={a:0,b:99,count:1};draw(1.09);assert.equal(layer.stats.rebuilds,5);draw(1.1,true);assert.equal(layer.stats.rebuilds,6);draw(1.3,true);assert.equal(layer.stats.rebuilds,7);draw(1.32,true,camera,{...view,dpr:2});assert.equal(layer.stats.rebuilds,8);layer.clear();draw(1.33,true);assert.equal(layer.stats.rebuilds,9);assert.ok(composites>=9&&commands>0);console.log('PASS retained layer invalidation and live effects',layer.stats);
