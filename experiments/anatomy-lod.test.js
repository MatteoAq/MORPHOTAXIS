/* Compare secondary anatomy LOD against a pinned renderer on a natural fixture.
   node experiments/natural-render-fixture.js /tmp/scene.json 43 240
   git show d1a39ee169444dc8d53b381fa5a839b6694815d7:experiments/tissue-render.js > /tmp/anatomy-before.js
   node experiments/anatomy-lod.test.js /tmp/scene.json /tmp/anatomy-before.js
   Path2D recording tests geometry and draw packets, not browser FPS. */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
assert.ok(process.argv[2]&&process.argv[3],'provide fixture JSON and baseline renderer JS');
const data=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
class RecordedPath{
 constructor(){this.ops=[]}
 moveTo(...a){this.ops.push(['M',...a])}
 ellipse(...a){this.ops.push(['E',...a])}
 closePath(){this.ops.push(['Z'])}
 quadraticCurveTo(...a){this.ops.push(['Q',...a])}
 lineTo(...a){this.ops.push(['L',...a])}
}
function load(file){
 const s=fs.readFileSync(file,'utf8'),marker='const api={geometry,';
 assert.equal(s.split(marker).length,2,'renderer test hook');
 const m={exports:{}};
 new Function('module','Path2D',s.replace(marker,'const api={drawAnatomy,geometry,'))(m,RecordedPath);
 return m.exports;
}
const old=load(process.argv[3]),neo=load(path.join(__dirname,'tissue-render.js'));
const parts=data.patches.filter(p=>p.mass>0).map(p=>old.geometry(p)),byId=new Map(parts.map(q=>[q.p.id,q])),sizes=new Map();
for(const q of parts){const p=q.p,key=p.organ==null?null:p.team+':'+p.role+':'+p.organ;sizes.set(key,(sizes.get(key)||0)+1)}
const groups=[...new Set(parts.map(q=>q.p.team))].map(team=>({parts:parts.filter(q=>q.p.team===team),bonds:data.edges.map(e=>({a:byId.get(e.a),b:byId.get(e.b),e})).filter(b=>b.a&&b.b&&b.a.p.team===team&&b.b.p.team===team)}));
const coreKeys=new Set(parts.map(q=>JSON.stringify([q.x,q.y,q.rx*.16,q.ry*.17,q.angle])));
function measure(api,zoom,inspect,staticOnly,bondsOnly=false){
 const out=[],ctx={fill(p){out.push(['F',this.fillStyle,p.ops])},stroke(p){out.push(['S',this.strokeStyle,p.ops])}};
 let batches=0,cores=0;
 for(const g of groups){const r=api.drawAnatomy(ctx,bondsOnly?[]:g.parts,g.bonds,zoom,data.time,inspect,parts.length,staticOnly,sizes);batches+=r.batches;cores+=r.organelleCount}
 const core=out.flatMap(([kind,color,ops])=>ops.filter(o=>o[0]==='E'&&coreKeys.has(JSON.stringify(o.slice(1,6)))).map(o=>JSON.stringify([kind,color,o]))).sort();
 return {batches,cores,core,ops:out.reduce((s,x)=>s+x[2].length,0),signature:JSON.stringify(out)};
}
const rows=[];let tests=0;
for(const zoom of [.4,.53,.8,1.2,3])for(const inspect of [false,true])for(const staticOnly of [false,true]){
 const x=measure(old,zoom,inspect,staticOnly),y=measure(neo,zoom,inspect,staticOnly);
 assert.equal(x.cores,y.cores,'core count');assert.deepEqual(x.core,y.core,'core geometry/color/alpha');
 assert.equal(measure(old,zoom,inspect,staticOnly,true).signature,measure(neo,zoom,inspect,staticOnly,true).signature,'transport geometry/color/alpha');
 if(inspect||parts.every(q=>q.ry*zoom>=24))assert.equal(x.signature,y.signature,'inspection/full detail must be exact');
 assert.ok(y.batches<=x.batches,'packet count must not rise');assert.ok(y.ops<=x.ops,'path commands must not rise');
 if(!staticOnly)rows.push({zoom,inspect,batches:[x.batches,y.batches],operations:[x.ops,y.ops],cores:x.core.length,identical:x.signature===y.signature});
 tests++;
}
const overview=rows.find(r=>r.zoom===.53&&!r.inspect);
if(data.meta?.seed===43&&data.meta?.postTransitionSeconds===240)assert.ok(overview.batches[1]<overview.batches[0],'dense fixture should reduce packets');
console.log(JSON.stringify({tests,active:parts.length,edges:data.edges.length,organs:sizes.size,rows},null,2));
