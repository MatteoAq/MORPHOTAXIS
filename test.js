const assert = require("node:assert/strict");
const {createWorld}=require("./sim.js");
const a=createWorld(7), b=createWorld(7);
assert.deepEqual(a.food,b.food);
const p=a.cells[0],mass=p.m;
a.consume(p,{type:1,mass:6});
assert.ok(p.traits[1]>.12 && p.m>mass);
assert.equal(a.stats.eaten[1],6);
p.m=60;p.energy=60;const n=a.split(p);
assert.ok(n);assert.equal(p.m+n.m,60);assert.equal(p.energy+n.energy,60);assert.equal(a.links.length,1);
p.cd=n.cd=0;n.x=p.x;n.y=p.y;
assert.ok(a.fuse(p,n));assert.equal(p.m,60);assert.equal(n.m,0);
a.mark(p.x,p.y);
for(let i=0;i<1200;i++)a.step(1/30,{target:{x:1400,y:1000}});
assert.equal(a.signals.length,0);
assert.ok(a.cells.every(c=>[c.x,c.y,c.m,c.energy,...c.traits].every(Number.isFinite)&&c.m>=4&&c.x>=0&&c.x<=a.W&&c.y>=0&&c.y<=a.H));
const ecology=createWorld(17);
for(let i=0;i<3600;i++)ecology.step(1/60);
assert.ok(ecology.food.length>100);
const colony=createWorld(8);
colony.cells.splice(1);colony.food.splice(0);const center=colony.cells[0];center.x=1200;center.y=900;colony.cell(1250,900,1,22);colony.cell(1300,900,1,22);
colony.mark(1500,900,0);const start=colony.cells[0].x;
for(let i=0;i<60;i++)colony.step(1/60,{target:{x:800,y:900}});
assert.ok(colony.cells[0].x>start,"colony ignores opposing direct input and follows signal");
const tissue=createWorld(22);
tissue.cells.splice(1);tissue.food.splice(0);
const donor=tissue.cells[0];donor.m=60;donor.energy=60;
const receiver=tissue.split(donor);donor.energy=50;receiver.energy=5;
const energy=donor.energy+receiver.energy;
tissue.network(.05);
assert.ok(donor.energy<50&&receiver.energy>5,"direction of transfer");
assert.ok(Math.abs(donor.energy+receiver.energy-energy)<1e-8,"energy conserved");
assert.ok(tissue.links[0].flow>0,"flow visual direction");
donor.traits[0]=receiver.traits[0]=.9;
for(let i=0;i<1200;i++){tissue.physiology(donor,1/30,1,0);tissue.physiology(receiver,1/30,0,0)}
assert.ok(donor.roles[0]>receiver.roles[0]*1.5,"local light-dependent differentiation");
assert.ok(ecology.cells.every(c=>[...c.adapt,...c.roles].every(x=>Number.isFinite(x)&&x>=0&&x<=1)),"bounded adaptations");
console.log("PASS: baseline, nutrient renewal, chemical control, energy conservation, flow direction, local differentiation");

const graph=createWorld(33);
graph.cells.splice(1);graph.food.splice(0);
const root=graph.cells[0];root.x=1200;root.y=900;root.m=120;root.energy=160;
const child=graph.split(root,0);child.cd=0;child.m=60;child.energy=80;
const grandchild=graph.split(child,0);
const group=graph.topology().find(g=>g.team===1);
assert.equal(group.members.length,3);assert.equal(group.depth,2);
assert.equal(root.branch,3);assert.equal(child.branch,2);assert.equal(grandchild.depth,2);
const link=graph.links[0];child.x=root.x+200;child.y=root.y;
const before=Math.hypot(child.x-root.x,child.y-root.y);
graph.mechanics(.05);
assert.ok(Math.hypot(child.x-root.x,child.y-root.y)<before,"elastic correction");
assert.ok(link.strain>0&&root.load>0,"mechanical load");
for(let i=0;i<60;i++){child.x=root.x+400;child.y=root.y;graph.mechanics(.05)}
assert.ok(!graph.links.includes(link)&&graph.stats.ruptures>0,"persistent tension ruptures bond");
assert.ok(graph.topology().filter(g=>g.team===1).length>1,"rupture splits tissue");
assert.ok(ecology.cells.every(c=>c.degree<=3&&Number.isFinite(c.load)),"bounded degree and finite load");
console.log("PASS: recursive topology, elastic correction, stress rupture and component separation");

const niche=createWorld(12);niche.cells.splice(1);niche.food.splice(0);
const sedentary=niche.cells[0];sedentary.energy=8;
for(let i=0;i<1200;i++)niche.ecologyTraits(sedentary,1/30,0,0);
assert.ok(sedentary.niche[0]>.3&&sedentary.niche[3]>.3,"stationary hunger generates filtration and quiescence");
niche.food.push({x:sedentary.x+40,y:sedentary.y,type:0,mass:3});
for(let i=0;i<120;i++)niche.filterFeed(sedentary,1/30);
assert.ok(niche.stats.filtered>0,"feeding at a distance");
const parasite=createWorld(51);parasite.cells.splice(1);parasite.food.splice(0);
const tiny=parasite.cells[0];tiny.m=15;tiny.energy=3;tiny.traits[1]=.5;
const host=parasite.cell(tiny.x+44,tiny.y,2,70,[.1,.1,.1],130);
for(let i=0;i<1200;i++){parasite.relations(1/30);parasite.ecologyTraits(tiny,1/30,0,0)}
assert.ok(parasite.stats.stolen>0&&tiny.energy>3&&host.energy<130,"parasite learns from prolonged contact");
assert.ok(Math.abs(tiny.energy+host.energy-133)<1e-6,"parasitic exchange conserves energy");
const mutual=createWorld(52);mutual.cells.splice(1);mutual.food.splice(0);
const green=mutual.cells[0];green.traits=[.8,.1,.1];green.energy=50;
const mineral=mutual.cell(green.x+38,green.y,2,22,[.1,.1,.8],5);
for(let i=0;i<1200;i++){mutual.relations(1/30);mutual.ecologyTraits(green,1/30,0,0);mutual.ecologyTraits(mineral,1/30,0,0)}
assert.ok(mutual.stats.exchanged>0&&mineral.energy>5,"mutualism develops from complementary contact");
assert.ok(Math.abs(green.energy+mineral.energy-55)<1e-6,"mutualistic exchange conserves energy");
assert.ok(ecology.cells.every(c=>[...c.niche,...c.experience].every(v=>Number.isFinite(v)&&v>=0&&v<=1)),"bounded niche vector");
console.log("PASS: filtration, quiescence, parasitism, mutualism, energy conservation");

const heredity=createWorld(75);heredity.cells.splice(1);heredity.food.splice(0);
const ancestor=heredity.cells[0];ancestor.m=100;ancestor.energy=120;
ancestor.traits=[.86,.11,.24];ancestor.niche=[.7,.1,.2,.3];
const descendant=heredity.split(ancestor,0);
assert.equal(descendant.parent,ancestor.id);assert.equal(descendant.founder,ancestor.id);
assert.equal(descendant.generation,1);
assert.ok(descendant.genome[0]>ancestor.genome[0]&&descendant.genome[3]>ancestor.genome[3],"acquired traits affect inherited genome");
assert.ok(descendant.genome!==ancestor.genome&&descendant.traits!==ancestor.traits,"no shared genome references");
assert.equal(heredity.lineages.get(descendant.id).parent,ancestor.id);
descendant.cd=0;descendant.m=60;descendant.energy=70;
const descendant2=heredity.split(descendant,0);
assert.equal(descendant2.generation,2);assert.equal(descendant2.founder,ancestor.id);
assert.ok(heredity.census()[0].generation===2);
descendant2.m=0;heredity.step(1/60);
assert.ok(heredity.lineages.get(descendant2.id).dead!==null,"death recorded");
assert.ok(!heredity.cells.some(c=>c.id===descendant2.id));
const isolated=createWorld(97);isolated.cells.splice(1);
for(let i=0;i<600;i++)isolated.step(1/30);
assert.ok(isolated.cells.every(c=>c.team===1),"extinct populations cannot spontaneously respawn");
assert.ok(ecology.history.length>3,"periodic population census");
assert.ok(ecology.census().some(p=>p.team!==1&&p.generation>0),"autonomous reproduction");
assert.ok(ecology.cells.every(c=>c.genome.length===7&&c.genome.every(v=>Number.isFinite(v)&&v>=0&&v<=1)),"bounded genomes");
console.log("PASS: inherited genome, independent offspring, lineage tracking, extinction and population census");

const relay=createWorld(81);relay.cells.splice(1);relay.food.splice(0);
const first=relay.cells[0];first.x=600;first.y=900;let prev=first;
for(let i=1;i<=5;i++){const c=relay.cell(600+i*45,900,1,30);relay.links.push({a:prev.id,b:c.id,rest:1.04,strain:0,flow:0,stress:0});prev=c}
relay.mark(50,900,1);for(let i=0;i<240;i++)relay.relaySignals(1/60);
assert.ok(prev.x-50>650&&prev.relay[0]>.0001,"signal reaches distant cells through links");
relay.signals.splice(0);for(let i=0;i<600;i++)relay.relaySignals(1/60);
assert.ok(Math.abs(prev.relay[0])<.0001,"relay fades without source");
const grown=createWorld(91);grown.cells.splice(1);grown.food.splice(0);
const growing=grown.cells[0];growing.m=100;growing.energy=250;growing.x=500;growing.y=420;growing.traits[0]=.9;
grown.cell(550,420,1,22);grown.cell(450,420,1,22);growing.growth=.99;grown.step(.05);grown.step(.05);
assert.equal(grown.stats.autoBirths,1);assert.equal(grown.cells.length,4);
const large=createWorld(82);large.cells.splice(1);large.food.splice(0);
for(let i=0;i<499;i++)large.cell(100+(i%25)*95,100+Math.floor(i/25)*80,i<200?1:2+i%8,22,[.2,.2,.2],35);
const started=Date.now();for(let i=0;i<180;i++)large.step(1/60);
assert.ok(large.cells.length>=500&&large.cells.length<=large.MAX_CELLS,"large simulation population");
assert.ok(large.cells.every(c=>[c.x,c.y,c.m,c.energy,...c.relay].every(Number.isFinite)),"finite large simulation");
console.log("PASS: distributed signal, decay, autonomous growth, 500-cell stress test ("+(Date.now()-started)+" ms)");

const organs=createWorld(61);organs.cells.splice(1);organs.food.splice(0);
const sun=organs.cells[0];sun.x=500;sun.y=420;sun.traits=[.9,.05,.05];sun.energy=55;
const trunk=organs.cell(540,420,1,22,[.1,.1,.1],30);
const tip=organs.cell(580,420,1,22,[.1,.1,.1],12);
organs.links.push({a:sun.id,b:trunk.id,rest:1.04,strain:0,flow:0,stress:0},{a:trunk.id,b:tip.id,rest:1.04,strain:0,flow:0,stress:0});
organs.topology();
for(let i=0;i<1200;i++){trunk.throughput=5;organs.specialize(sun,1/30,1,0);organs.specialize(trunk,1/30,0,0);organs.specialize(tip,1/30,0,1)}
assert.ok(sun.tissue[0]>sun.tissue[1]&&trunk.tissue[1]>trunk.tissue[0]&&tip.tissue[2]>tip.tissue[0],"local differentiation from distinct conditions");
const regions=organs.functionalRegions();
assert.equal(regions.length,3);assert.equal(new Set(organs.cells.map(c=>c.region)).size,3);
const totalEnergy=organs.cells.reduce((sum,c)=>sum+c.energy,0);
organs.network(.05);assert.ok(Math.abs(organs.cells.reduce((sum,c)=>sum+c.energy,0)-totalEnergy)<1e-8,"regional transport conserves energy");
assert.ok(organs.stats.regionalTransport>0,"transfer between regions");
const massBefore=sun.m,energyBefore=sun.energy;
organs.solarGrowth(sun,1,0);assert.equal(sun.m,massBefore);
organs.solarGrowth(sun,1,1);assert.ok(sun.m>massBefore);
assert.ok(Math.abs((sun.m-massBefore)*8-(energyBefore-sun.energy))<1e-8,"photosynthetic growth consumes energy");
assert.ok(ecology.cells.every(c=>c.tissue.every(v=>Number.isFinite(v)&&v>=0&&v<=1)),"bounded functional tissue");
console.log("PASS: functional regions, interregional exchange and energy-limited solar growth");

const hormones=createWorld(87);hormones.cells.splice(1);hormones.food.splice(0);
const local=hormones.cells[0];local.x=500;local.y=500;
assert.equal(hormones.mark(500,500,3),false,"regional signals require colony");
const linked=hormones.cell(550,500,1,22),remote=hormones.cell(1100,500,1,22);
hormones.links.push({a:local.id,b:linked.id,strain:0,rest:1.04});
assert.equal(hormones.mark(500,500,3),true);
for(let i=0;i<180;i++)hormones.relaySignals(1/60);
assert.ok(local.chemical[1]>.5&&linked.chemical[1]>.4&&remote.chemical[1]===0,"local protective signal");
assert.equal(local.signalStrength,0,"non-movement chemical channels");
const oldDefense=local.tissue[2];for(let i=0;i<300;i++)hormones.specialize(local,1/30,0,0);
assert.ok(local.tissue[2]>oldDefense+.2,"defensive tissue response");
hormones.signals.splice(0);for(let i=0;i<600;i++)hormones.relaySignals(1/60);
assert.ok(local.chemical[1]<.0001,"chemical response fades");
local.energy=linked.energy=30;linked.chemical[2]=1;
const beforeEnergy=local.energy+linked.energy;
hormones.network(.05);assert.ok(linked.energy>30,"growth demand draws energy even at equal density");
assert.ok(Math.abs(local.energy+linked.energy-beforeEnergy)<1e-8,"growth demand conserves energy");
assert.ok(ecology.cells.every(c=>c.chemical.every(v=>Number.isFinite(v)&&v>=0&&v<=1)),"bounded chemical channels");
console.log("PASS: localized functional signals, defense response, signal decay and directed energy transfer");

const recovery=createWorld(13);recovery.cells.splice(1);recovery.food.splice(0);
const survivor=recovery.cells[0];survivor.x=1300;survivor.y=900;survivor.m=100;survivor.energy=250;
const lostA=recovery.cell(1340,900,1,22),lostB=recovery.cell(1260,900,1,22);
recovery.step(1/60);
assert.equal(recovery.colonyEstablished,true);
lostA.m=0;lostB.m=0;recovery.step(1/60);
survivor.growth=.999;recovery.step(.05);
assert.equal(recovery.stats.autoBirths,1,"surviving cell restores established colony");
const recovered=recovery.cells.find(c=>c!==survivor&&c.team===1);
assert.ok(recovered);survivor.cd=recovered.cd=0;recovered.x=survivor.x;recovered.y=survivor.y;
assert.ok(recovery.fuse(survivor,recovered),"intentional fusion");
assert.equal(recovery.colonyEstablished,false,"deliberate fusion returns to solitary growth");
const natural=createWorld(42);let established=false,peak=1;
for(let i=0;i<180*30;i++){
 const members=natural.cells.filter(c=>c.team===1);if(!members.length)break;
 const c=members[0];if(members.length>=3)established=true;
 if(!established&&i%15===0){const ready=members.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready)natural.split(ready)}
 let best=null,score=-1;
 for(const p of natural.food){if(p.mass<=0)continue;const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);if(v>score){best=p;score=v}}
 if(members.length>=3&&i%120===0){const center={x:members.reduce((a,b)=>a+b.x,0)/members.length,y:members.reduce((a,b)=>a+b.y,0)/members.length};const light=natural.lights.reduce((a,b)=>Math.hypot(a.x-center.x,a.y-center.y)<Math.hypot(b.x-center.x,b.y-center.y)?a:b);natural.signals.splice(0);natural.mark(light.x,light.y,0);natural.mark(light.x,light.y,4)}
 natural.step(1/30,best?{target:best}:{});peak=Math.max(peak,members.length);
}
assert.ok(established&&natural.time>=179&&natural.stats.autoBirths>0&&natural.cells.filter(c=>c.team===1).length>=3,"normal start reaches self-reproducing colony");
console.log("PASS: colony recovery, deliberate solitary return, natural 180-second progression (peak "+peak+")");
