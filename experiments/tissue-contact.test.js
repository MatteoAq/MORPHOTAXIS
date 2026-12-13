const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
function patch(id,x,y,team=1,angle=0,ratio=1,mass=40){const r=4.1*Math.sqrt(mass);return {id,x,y,team,angle,rx:r*Math.sqrt(ratio),ry:r/Math.sqrt(ratio),role:1,count:mass/22,mass,energy:mass*2,traits:[.2,.2,.3],tissue:[0,.8,0,0],members:[id]}}
const make=(patches,edges=[])=>createTissueWorld({patches,edges},{W:2600,H:1800,food:[],lights:[]});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const r=p=>4.1*Math.sqrt(p.mass);
const run=(w,n=60)=>{for(let i=0;i<n;i++)w.step(1/60)};
function balance(w,before){const after=w.totals(),l=w.ledger;assert.ok(Math.abs(after.mass-before.mass-l.foodMass-l.solarMass+l.starvation)<1e-6);assert.ok(Math.abs(after.energy-before.energy-l.foodEnergy-l.solar+l.metabolism+l.growthEnergy+l.overflow)<1e-6)}
for(const team of [1,2]){const w=make([patch(0,600,600),patch(1,600,600,team)]);const before=w.totals();run(w);assert.ok(dist(...w.patches)>=1.03*(r(w.patches[0])+r(w.patches[1])),'unlinked coincident patches separate');balance(w,before);}
const linked=make([patch(0,600,600),patch(1,630,600)],[{a:0,b:1,count:1,conductance:1}]);run(linked);assert.equal(linked.edges.length,1);assert.ok(dist(...linked.patches)<r(linked.patches[0])+r(linked.patches[1]),'linked tissue stays continuous');
const wall=make([patch(0,0,0,1,Math.PI/4,4)]);run(wall,2);const p=wall.patches[0],extent=Math.hypot(p.rx*Math.cos(p.angle),p.ry*Math.sin(p.angle))*1.04;assert.ok(p.x>=extent-1e-8&&p.y>=extent-1e-8,'rotated membrane confined');
const slim=make([patch(0,500,500,1,0,4),patch(1,500,530,2,0,4)]);run(slim);assert.ok(dist(...slim.patches)<2*r(slim.patches[0]),'long parallel tissues do not collide as bounding circles');
const dense=make(Array.from({length:500},(_,id)=>patch(id,450+id%25*37,300+Math.floor(id/25)*37,id%2+1,0,1,22)));
function overlap(w){let total=0,max=0,count=0;for(let i=0;i<w.patches.length;i++)for(let j=i+1;j<w.patches.length;j++){const a=w.patches[i],b=w.patches[j],d=Math.max(0,r(a)+r(b)-dist(a,b));if(d>.5){count++;total+=d;max=Math.max(max,d)}}return {count,total,max}}
const before=dense.totals(),initial=overlap(dense);const t=Date.now();run(dense,180);const ms=Date.now()-t,after=overlap(dense);assert.ok(after.total<initial.total*.05,'dense overlap reduced by at least 95%');balance(dense,before);assert.ok(dense.patches.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));console.log(JSON.stringify({initial,after,steps:180,ms,passed:true}));
