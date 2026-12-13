const assert=require('node:assert/strict');const {buildTissues,exchangeTissues}=require('./tissues.js');const {createWorld}=require('../sim.js');
// Deliberately constructed, connected colony. It is not a recorded normal playthrough.
const w=createWorld(42);w.cells.splice(0);w.food.splice(0);w.links.splice(0);
const make=(x,y,i,role)=>{const c=w.cell(x,y,1,22,[role===0?.85:.22,role===2?.8:.18,role===1?.7:.15],i%2?25:50);c.tissue[role]=.85;return c};
const cells=[];for(let y=0;y<20;y++)for(let x=0;x<25;x++){const role=x<8?0:x<17?1:2;const c=make(100+x*37,100+y*37,x+y,role);cells.push(c);if(x>0)w.links.push({a:c.id,b:cells[cells.length-2].id,strain:0});if(y>0&&x%3===0)w.links.push({a:c.id,b:cells[cells.length-26].id,strain:0})}
const model=buildTissues(w.cells,w.links);const sum=(list,k)=>list.reduce((v,c)=>v+c[k],0);assert.equal(sum(model.patches,'count'),500);assert.equal(sum(model.patches,'mass'),sum(w.cells,'m'));assert.equal(sum(model.patches,'energy'),sum(w.cells,'energy'));assert.ok(model.patches.every(p=>p.count<=16&&p.members.every(id=>w.cells.find(c=>c.id===id).tissue[p.role]===.85)));assert.equal(new Set(model.patches.flatMap(p=>p.members)).size,500);
const before=sum(model.patches,'energy');for(let i=0;i<1200;i++)exchangeTissues(model,1/60);assert.ok(Math.abs(sum(model.patches,'energy')-before)<1e-8);assert.ok(model.patches.every(p=>p.energy>=0&&p.energy<=p.mass*2.7));
// Isolated cells and different teams must never be merged.
const a=make(1300,1000,0,0),b=make(1301,1000,1,0);b.team=2;const separate=buildTissues([a,b],[{a:a.id,b:b.id}]);assert.equal(separate.patches.length,2);assert.equal(separate.edges.length,0);
console.log(JSON.stringify({cells:500,tissues:model.patches.length,cellLinks:w.links.length,tissueLinks:model.edges.length,energyBefore:before,energyAfter:sum(model.patches,'energy'),passed:true}));
