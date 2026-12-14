/* Pruned pursuit must be exactly equivalent to the original fine perception. */
const assert=require('node:assert/strict');
const {createTissueWorld}=require('./tissue-world.js');
let rng=814;const rand=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
function model(n,ratio){const patches=Array.from({length:n},(_,id)=>{const mass=15+rand()*120,ry=4.1*Math.sqrt(mass),pred=rand()<ratio;return{id,x:50+rand()*2500,y:50+rand()*1700,team:1+id%9,angle:rand()*6.28,rx:ry,ry,role:1,count:mass/22,mass,energy:mass*rand()*2.7,traits:[rand()*.5,pred?.56+rand()*.44:rand()*.54,rand()*.5],tissue:[0,.8,0,0],members:[id]}});return{patches,edges:[]}}
for(const ratio of [0,.10,.5,1]){
 const m=model(300,ratio),env={W:2600,H:1800,food:[],lights:[],autonomousForaging:true},fine=createTissueWorld(m,{...env,organPhysics:false}),fast=createTissueWorld(m,env);
 for(let i=0;i<90;i++){fine.step(1/60);fast.step(1/60)}
 assert.deepEqual(fast.patches,fine.patches);
 assert.deepEqual(fast.edges,fine.edges);
 assert.deepEqual(fast.ledger,fine.ledger);
 if(ratio===0)assert.equal(fast.physicsStats.localCandidates,0);
 console.log('PASS exact pursuit parity',ratio,fast.physicsStats.localCandidates);
}
