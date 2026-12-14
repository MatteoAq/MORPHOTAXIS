/* Population evolution measurements must not reset at the live handoff. */
const assert=require('node:assert/strict');
const {createWorld}=require('../sim.js');
const {importLivingWorld}=require('./live-transition.js');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const source=createWorld(43);
for(let i=0;i<60;i++)source.step(1/60);
const before=source.census(),frozen=JSON.stringify(source.history);
const tissue=importLivingWorld(source),after=tissue.census();
assert.equal(before.length,after.length);
for(let i=0;i<before.length;i++){
 const a=before[i],b=after[i];assert.equal(a.team,b.team);near(a.mass,b.mass);near(a.count,b.count);
 assert.equal(a.generation,b.generation);assert.equal(a.founders,b.founders);
 for(let j=0;j<7;j++)near(a.mean[j],b.mean[j]);
 assert.ok(b.patchCount<=b.count);
}
assert.equal(tissue.history.length,source.history.length);
assert.notEqual(tissue.history,source.history);
assert.notEqual(tissue.history[0].populations[0].mean,source.history[0].populations[0].mean);
for(let i=0;i<720;i++)tissue.step(1/60);
assert.equal(JSON.stringify(source.history),frozen);
assert.ok(tissue.history.some(q=>q.stage==='cell')&&tissue.history.some(q=>q.stage==='tissue'));
assert.ok(tissue.history.every((q,i,a)=>i===0||q.time>a[i-1].time));
assert.ok(tissue.history.every(q=>q.populations.every(p=>p.mean.every(v=>Number.isFinite(v)&&v>=0&&v<=1+1e-12))));
const sums=tissue.census().reduce((s,p)=>({mass:s.mass+p.mass,count:s.count+p.count,patches:s.patches+p.patchCount}),{mass:0,count:0,patches:0}),totals=tissue.totals();
near(sums.mass,totals.mass);near(sums.count,totals.cellEquivalents);assert.equal(sums.patches,totals.active);
console.log('PASS cross-stage population history, mass-weighted adaptation and independent census', {samples:tissue.history.length,populations:after.length});
