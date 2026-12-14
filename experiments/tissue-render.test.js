const assert=require('node:assert/strict');
const {createWorld}=require('../sim.js');
const {buildTissues}=require('./tissues.js');
const {createTissueWorld}=require('./tissue-world.js');
const {makeFixture}=require('./fixture.js');
const {geometry,renderTissues}=require('./tissue-render.js');
let depth=0,commands=0;
function call(...args){assert.ok(args.every(a=>typeof a!=='number'||Number.isFinite(a)));commands++}
global.Path2D=class{moveTo(...a){call(...a)}quadraticCurveTo(...a){call(...a)}lineTo(...a){call(...a)}ellipse(...a){assert.equal(a.length,7);assert.ok(a[2]>0&&a[3]>0);call(...a)}closePath(){call()}};
const ctx=new Proxy({}, {get(o,k){if(k==='save')return()=>depth++;if(k==='restore')return()=>{depth--;assert.ok(depth>=0)};if(k==='createRadialGradient')return(...args)=>{call(...args);return{addColorStop:call}};return call},set(){return true}});
for(const kind of ['grid','branch']){
 const s=makeFixture(createWorld,kind);assert.equal(s.cells.length,500);assert.ok(s.cells.every(c=>c.x>=0&&c.x<=s.W&&c.y>=0&&c.y<=s.H));
 const w=createTissueWorld(buildTissues(s.cells,s.links),s);const before=JSON.stringify(w);
 // The renderer must be entirely independent of cell arrays and member identity.
 const readMembers=()=>{throw Error('renderer accessed member cells')};
 const patches=w.patches.map(p=>{const q={...p};Object.defineProperty(q,'members',{get:readMembers});return q});
 const renderModel={patches,edges:w.edges,time:w.time};Object.defineProperty(renderModel,'cells',{get:readMembers});
 for(const p of patches){const q=geometry(p);assert.ok(Math.abs(q.rx*q.ry-p.mass*4.1**2)<1e-8);assert.ok(q.rx/q.ry<=4.2+1e-8)}
 const stats=renderTissues(ctx,renderModel,{x:1300,y:900,zoom:.35},{w:1440,h:900});assert.equal(stats.patches,kind==='grid'?52:36);assert.equal(stats.links,w.edges.length);assert.equal(stats.membranes,2);assert.equal(depth,0);assert.equal(JSON.stringify(w),before);
 const far=renderTissues(ctx,renderModel,{x:-10000,y:-10000,zoom:1},{w:390,h:844});assert.equal(far.visible,0);assert.equal(far.links,0);assert.equal(depth,0);
 console.log('PASS',kind,stats);
}
assert.ok(commands>0);
