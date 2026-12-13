const assert=require('node:assert/strict');
const {geometry,organContour,membraneLOD,createTissueLayer}=require('./tissue-render.js');
let built=0,commands=0;
global.Path2D=class{constructor(){built++;this.commands=[]}moveTo(...a){this.commands.push(['M',...a]);commands++}quadraticCurveTo(...a){this.commands.push(['Q',...a]);commands++}closePath(){this.commands.push(['Z']);commands++}ellipse(...a){this.commands.push(['E',...a]);commands++}lineTo(...a){this.commands.push(['L',...a]);commands++}};
const patches=[],edges=[];for(let y=0;y<20;y++)for(let x=0;x<25;x++){const id=patches.length;patches.push({id,x:550+x*38,y:550+y*38,mass:22,rx:19,ry:19,angle:0,team:1,role:0,organ:0,energy:40,traits:[.85,.1,.1],chemical:[0,0,0],count:1});if(x)edges.push({a:id-1,b:id,count:1,flow:.1});if(y)edges.push({a:id-25,b:id,count:1,flow:.1})}
const parts=patches.map(geometry),bonds=edges.map(e=>({a:parts[e.a],b:parts[e.b],e}));
const exact=organContour(parts,bonds,1.2);assert.equal(built,0);assert.equal(exact.loops.length,457);assert.equal(exact.field.vector.path,null);
const reduced=membraneLOD(exact,1.2,500);assert.equal(reduced.loops.length,1);assert.equal(built,0);assert.equal(exact.field.vector.path,null);
const display=reduced.path,displayCommands=commands;assert.equal(built,1);assert.equal(reduced.path,display);assert.equal(exact.field.vector.path,null);
const retained=organContour(parts,bonds,1.2,exact.field);assert.equal(retained.rebuilt,0);assert.equal(retained.field.vector,exact.field.vector);assert.equal(built,1);
const path=retained.path,exactCommands=commands-displayCommands;assert.equal(exact.path,path);assert.equal(built,2);assert.ok(exactCommands>displayCommands*3);assert.equal(path.commands.filter(c=>c[0]==='Z').length,457);
// A real retained renderer must recover detailed inspection and zoomed views
// even if the simulation clock is paused and no patches have moved.
const painted=[];const context=new Proxy({}, {get(o,k){if(k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='measureText')return s=>({width:s.length*7});if(k==='fill')return p=>{if(p)painted.push(p.commands.filter(c=>c[0]==='Z').length)};return()=>{}},set(){return true}});
const layer=createTissueLayer(()=>({width:0,height:0,getContext:()=>context}),{adaptiveDirect:false}),world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},cam={x:1006,y:911,zoom:1.2},view={w:1440,h:1000,dpr:1};
layer.render(context,world,cam,view,1,false);assert.equal(painted[0],1);painted.length=0;layer.render(context,world,cam,view,1,true);assert.equal(painted[0],457);assert.equal(layer.stats.rebuilds,2);painted.length=0;layer.render(context,world,cam,view,1,false);assert.equal(painted[0],1);assert.equal(layer.stats.rebuilds,3);painted.length=0;layer.render(context,world,{...cam,zoom:2.1},view,1,false);assert.ok(painted[0]>1);assert.equal(layer.stats.rebuilds,4);
console.log('PASS lazy exact/display paths, unchanged field reuse, paused inspection and zoom',{exactCommands,displayCommands,avoided:exactCommands});
