const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
function patch(id,x,team=1,traits=[.85,.1,.1],role=1){return {id,x,y:600,team,angle:0,rx:25,ry:25,role,count:2,mass:44,energy:100,traits,tissue:[.1,.8,.1,.1],members:[id]}}
const w=createTissueWorld({patches:[patch(0,600),patch(1,650),patch(2,1000),patch(3,1200,2)],edges:[{a:0,b:1,count:1,conductance:1}]},{W:2600,H:1800,food:[],lights:[{x:625,y:600,r:220}]});
function validate(){const ids=w.organs.flatMap(o=>o.members);assert.equal(ids.length,w.patches.filter(p=>p.mass>0).length);assert.equal(new Set(ids).size,ids.length);for(const o of w.organs)for(const id of o.members){assert.equal(w.patches[id].organ,o.id);assert.equal(w.patches[id].team,o.team)}}
validate();assert.deepEqual(w.organs[0].members,[0,1]);
for(let i=0;i<1200;i++)w.step(1/60);
validate();assert.equal(w.patches[0].role,0);assert.equal(w.patches[1].role,0);assert.equal(w.patches[0].organ,w.patches[1].organ);assert.ok(w.patches[2].role!==0);assert.ok(w.patches[2].organ!==w.patches[0].organ);
// Physical separation splits one functional organ into two, irrespective of similar traits.
w.edges.splice(0);for(let i=0;i<40;i++)w.step(1/60);validate();assert.ok(w.patches[0].organ!==w.patches[1].organ);
const guard=createTissueWorld({patches:[patch(0,600,1,[.1,.1,.9])],edges:[]},{W:2600,H:1800,food:[],lights:[]});for(let i=0;i<1800;i++){if(i%240===0){guard.signals.splice(0);guard.mark(600,600,3)}guard.step(1/60)}assert.equal(guard.patches[0].role,2);
console.log('PASS tissue differentiation, connected organs, separation and defense', {photo:w.patches[0].tissue[0],defense:guard.patches[0].tissue[2],organs:w.organs.length});
