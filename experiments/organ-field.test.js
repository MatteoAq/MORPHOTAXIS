const assert=require('node:assert/strict');
const {geometry,organContour,organContourPitch,renderTissues}=require('./tissue-render.js');
global.Path2D=class{moveTo(){}lineTo(){}quadraticCurveTo(){}closePath(){}ellipse(){}};
const patches=[],edges=[];
for(let y=0;y<20;y++)for(let x=0;x<25;x++){const id=patches.length;patches.push({id,x:550+x*38,y:550+y*38,mass:22,rx:19,ry:19,angle:0,team:1,role:0,organ:0,energy:40,traits:[.85,.1,.1],chemical:[0,0,0],count:1});if(x)edges.push({a:id-1,b:id,count:1,flow:.1});if(y)edges.push({a:id-25,b:id,count:1,flow:.1})}
const parts=patches.map(geometry),bonds=edges.map(e=>({a:parts[e.a],b:parts[e.b],e}));
const pitch=organContourPitch(parts,1.2,500,false);assert.equal(pitch,4.5);assert.equal(organContourPitch(parts,1.2,500,true),3);assert.equal(organContourPitch(parts,2.4,500,false),3);assert.equal(organContourPitch(parts,1.2,100,false),3);assert.equal(organContourPitch([...parts,geometry({...patches[0],mass:2})],1.2,500,false),3);
const exact=organContour(parts,bonds,1.2),coarse=organContour(parts,bonds,1.2,exact.field,null,pitch),restored=organContour(parts,bonds,1.2,coarse.field,null,3);assert.equal(coarse.field.cell,3.75);assert.ok(coarse.field.mask.length<exact.field.mask.length*.6);assert.deepEqual(restored.field.mask,exact.field.mask);assert.deepEqual(restored.loops,exact.loops);
const world={patches,edges,organs:[{id:0,role:0,team:1,members:patches.map(p=>p.id)}]},cam={x:1006,y:911,zoom:1.2},view={w:1440,h:1000};
// Probe actual selected contour via the optional backend without drawing GPU commands.
let seen;const ctx=new Proxy({}, {get(o,k){if(k==='createLinearGradient')return()=>({addColorStop(){}});if(k==='measureText')return s=>({width:s.length*7});return()=>{}},set(){return true}});
const {createTissueLayer}=require('./tissue-render.js'),layer=createTissueLayer(()=>({width:0,height:0,getContext:()=>ctx}),{gpu:{render(_ctx,_cam,_v,shape){seen=shape.field.cell;return false}},adaptiveDirect:false});
layer.render(ctx,world,cam,view,1,false);assert.equal(seen,3.75);layer.render(ctx,world,cam,view,1,true);assert.equal(seen,2.5);layer.render(ctx,world,cam,view,1,false);assert.equal(seen,3.75);
patches[250].organ=250;layer.render(ctx,world,cam,view,1,false);assert.equal(seen,2.5,'multi-organ silhouette stays exact');
console.log('PASS mature field pitch, sample reduction, exact restoration, thin tissue and mixed organs',{fineSamples:exact.field.mask.length,coarseSamples:coarse.field.mask.length});
