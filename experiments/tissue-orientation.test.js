/* Circular covariance has no principal axis. Numerical residue must not
 * choose an arbitrary angle and thereby alter contact resolution at handoff. */
const assert=require('node:assert/strict');
const {buildTissues}=require('./tissues.js');
const mk=(id,x,y,m=35.23802614319989)=>({id,x,y,m,team:1,energy:m,traits:[.1,.2,.3],tissue:[0,1,0,0]});
for(const dx of [-1e-10,0,1e-10])for(const dy of [-1e-10,0,1e-10]){
 const p=buildTissues([mk(1,504.11970002960766+dx,504.4889273234305+dy)],[]).patches[0];
 assert.equal(p.angle,0);
 assert.ok(Math.abs(p.rx-p.ry)<1e-10);
}
// An isotropic connected group also has no unique axis.
const square=[mk(1,480,480),mk(2,520,480),mk(3,520,520),mk(4,480,520)];
const edges=[{a:1,b:2},{a:2,b:3},{a:3,b:4}];
assert.equal(buildTissues(square,edges).patches[0].angle,0);
// Genuine elongation still follows the physical principal direction.
const line=[mk(1,480,480),mk(2,520,520)];
const p=buildTissues(line,[{a:1,b:2}]).patches[0];
assert.ok(Math.abs(p.angle-Math.PI/4)<1e-12);
assert.ok(p.rx>p.ry);
console.log('PASS circular covariance orientation and genuine elongated direction');
