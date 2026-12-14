/* Differential regression of exact contact support reuse against a supplied
 * prior tissue-world.js. Run with Node.js, no browser or resource injection.
 * Usage: node experiments/contact-support-compare.js /tmp/contact-baseline.js
 */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
assert.ok(process.argv[2],'provide a baseline tissue-world.js');
const oldModule={exports:{}};
new Function('module',fs.readFileSync(process.argv[2],'utf8'))(oldModule);
const old=oldModule.exports.createTissueWorld,newer=require('./tissue-world.js').createTissueWorld;
let rng=123;
const rand=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
const patches=Array.from({length:600},(_,id)=>{
 const mass=15+rand()*55,rx=4.1*Math.sqrt(mass),ratio=1+rand()*2;
 return {id,x:200+rand()*2200,y:150+rand()*1500,team:1+id%9,angle:rand()*Math.PI,rx:rx*Math.sqrt(ratio),ry:rx/Math.sqrt(ratio),role:id%4,count:mass/22,mass,energy:mass*rand()*2.5,traits:[rand(),rand(),rand()],tissue:[rand(),rand(),rand(),rand()],members:[id]};
});
const edges=[];
for(let i=9;i<600;i++)if(i%3===0)edges.push({a:i-9,b:i,count:1,conductance:1});
const env={food:Array.from({length:850},()=>({x:rand()*2600,y:rand()*1800,mass:1.5+rand()*2,type:Math.floor(rand()*3),phase:0})),lights:[{x:500,y:420,r:480},{x:2050,y:1250,r:520}],nutrientRenewal:true};
const make=(create,cache)=>create({patches,edges},{...env,contactCache:cache});
const snap=w=>JSON.stringify({patches:w.patches,edges:w.edges,food:w.food,ledger:w.ledger,combat:w.combatStats,ecology:w.ecologyStats,rng:w.nutrientRandomState});
for(const cache of [true,false]){
 const a=make(old,cache),b=make(newer,cache);
 for(let n=0;n<120;n++){a.step(1/60);b.step(1/60);assert.equal(snap(a),snap(b),'tick '+n)}
 console.log(JSON.stringify({exact:true,active:a.totals().active,cache,ticks:120,combat:a.combatStats}));
}
for(const [variant,create] of [['old',old],['new',newer],['new',newer],['old',old]]){
 const w=make(create,true);
 for(let n=0;n<60;n++)w.step(1/60);
 const start=performance.now();for(let n=0;n<300;n++)w.step(1/60);
 console.log(JSON.stringify({variant,msPerStep:(performance.now()-start)/300,totals:w.totals()}));
}
