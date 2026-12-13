/* Explicitly synthetic stress/visual fixtures, never normal progression. */
(function(root){
function makeFixture(createWorld,kind='branch'){
 const w=createWorld(42);w.cells.splice(0);w.links.splice(0);
 const cell=(x,y,role,parent)=>{const c=w.cell(x,y,1,22,[role===0?.85:.22,role===2?.8:.18,role===1?.7:.15],w.cells.length%2?25:50);c.tissue[role]=.85;if(parent)w.links.push({a:parent.id,b:c.id,strain:0,rest:1.04,flow:0});return c};
 if(kind==='grid'){
  const cells=[];for(let y=0;y<20;y++)for(let x=0;x<25;x++){const role=x<8?0:x<17?1:2,c=cell(850+x*37,550+y*37,role,x>0?cells[cells.length-1]:null);cells.push(c);if(y>0&&x%3===0)w.links.push({a:c.id,b:cells[cells.length-26].id,strain:0,rest:1.04,flow:0})}
 }else{
  const hub=cell(1300,900,1,null);let leaves=[];
  function branch(parent,angle,depth,count,side){let p=parent;const role=depth===0?1:depth===1?(side<0?2:1):0;
   for(let j=0;j<count;j++){const a=angle+.13*Math.sin(j*.23+depth+side),step=depth===0?20:18;p=cell(p.x+Math.cos(a)*step,p.y+Math.sin(a)*step,role,p)}
   if(depth<2){branch(p,angle-.43-depth*.13,depth+1,depth===0?15:13,-1);branch(p,angle+.43+depth*.13,depth+1,depth===0?15:13,1)}else leaves.push({p,angle});
  }
  for(let i=0;i<5;i++)branch(hub,i*Math.PI*2/5-.48,0,15,i);
  for(let i=0;w.cells.length<500;i++){const q=leaves[i%leaves.length];q.p=cell(q.p.x+Math.cos(q.angle)*18,q.p.y+Math.sin(q.angle)*18,0,q.p)}
 }
 return w;
}
const api={makeFixture};if(typeof module!=='undefined')module.exports=api;else root.TissueFixture=api;
})(typeof window==='undefined'?globalThis:window);
