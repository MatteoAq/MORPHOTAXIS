const assert=require('node:assert/strict');
const {flatten,projectedBounds,createMembraneGPU}=require('./membrane-gpu.js');
// CPU test double for the command contract, not a WebGL implementation.
// A real shader/rasterization test is in membrane-gpu.browser.test.py.
function mock(){
 const calls=[],enabled=new Set();let serial=1,rect=null,failed=false,lost=false,scissorAtDraw=[];
 const gl={};for(const k of ['STENCIL_BITS','SAMPLES','MAX_VIEWPORT_DIMS','VERTEX_SHADER','FRAGMENT_SHADER','COMPILE_STATUS','LINK_STATUS','ARRAY_BUFFER','FLOAT','DEPTH_TEST','CULL_FACE','BLEND','SCISSOR_TEST','COLOR_BUFFER_BIT','STENCIL_BUFFER_BIT','STREAM_DRAW','TRIANGLES','STENCIL_TEST','ALWAYS','FRONT','BACK','KEEP','INCR_WRAP','DECR_WRAP','NOTEQUAL'])gl[k]=serial++;
 gl.NO_ERROR=0;gl.getParameter=k=>k===gl.STENCIL_BITS?8:k===gl.SAMPLES?4:[4096,4096];gl.isContextLost=()=>lost;gl.getError=()=>failed?1:0;
 gl.getShaderParameter=()=>true;gl.getProgramParameter=()=>true;gl.getAttribLocation=()=>0;gl.getUniformLocation=(_p,k)=>k;
 for(const k of ['createShader','createProgram','createBuffer'])gl[k]=()=>({});
 for(const k of ['shaderSource','compileShader','attachShader','linkProgram','deleteShader','viewport','useProgram','bindBuffer','enableVertexAttribArray','vertexAttribPointer','colorMask','stencilMask','clearColor','clearStencil','uniform2f','uniform3f','stencilFunc','stencilOpSeparate','stencilOp','bufferData'])gl[k]=(...a)=>calls.push([k,...a]);
 gl.enable=k=>enabled.add(k);gl.disable=k=>enabled.delete(k);gl.scissor=(...a)=>{rect=a;calls.push(['scissor',...a])};
 gl.clear=k=>calls.push(['clear',k,enabled.has(gl.SCISSOR_TEST)?rect:null]);
 gl.drawArrays=(_mode,_start,n)=>{assert.ok(n>0&&n%3===0);scissorAtDraw.push(enabled.has(gl.SCISSOR_TEST)?rect:null)};
 const listeners={},canvas={width:0,height:0,getContext:()=>gl,addEventListener:(k,fn)=>listeners[k]=fn};let copied=0;
 return {canvas,gl,calls,scissorAtDraw,ctx:{drawImage(){copied++}},copies:()=>copied,fail:()=>{failed=true},lose:()=>{lost=true;listeners.webglcontextlost?.()}};
}
const square=(x,y,n)=>[x,y,x+n,y,x+n,y+n,x,y+n];
const shape=(loops)=>({loops,x0:0,y0:0,x1:100,y1:100});
const base=shape([square(0,0,100)]),region=shape([square(10,10,20)]),off=shape([square(999,999,20)]),colors=[[23,61,58],[25,65,58],[16,39,35]],camera={x:50,y:50,zoom:1.2},view={w:800.5,h:600.25,dpr:2};
// Conservative bounds at fractional screen dimensions, multiple densities,
// pan and zoom. Every visible tessellated vertex is inside its scissor.
let points=0;for(const dpr of [1,1.25,2,3])for(const zoom of [.25,.68,1.2,2.4])for(const x of [-40,50,150,500]){
 const cam={x,y:50,zoom},v={...view,dpr},w=Math.ceil(v.w*dpr),h=Math.ceil(v.h*dpr),p=projectedBounds(base.loops,cam,v),poly=flatten(base.loops[0],zoom,dpr);
 for(let i=0;i<poly.length;i+=2){const px=w/2+(poly[i]-cam.x)*zoom*w/v.w,py=h/2-(poly[i+1]-cam.y)*zoom*h/v.h;if(px>=0&&px<w&&py>=0&&py<h){assert.ok(p&&px>=p.x&&px<=p.x+p.w&&py>=p.y&&py<=p.y+p.h);points++}}
}
assert.equal(projectedBounds(off.loops,camera,view),null);
const m=mock(),gpu=createMembraneGPU(()=>m.canvas);assert.ok(gpu.render(m.ctx,camera,view,base,[{shape:region,colors},{shape:off,colors}],colors[0],colors[1]));
assert.equal(m.copies(),1);assert.equal(gpu.stats.frames,1);assert.equal(gpu.stats.fillPasses,2);assert.equal(gpu.stats.culledFills,1);
assert.equal(m.scissorAtDraw.length,5);assert.deepEqual(m.scissorAtDraw[0],m.scissorAtDraw[1]);assert.deepEqual(m.scissorAtDraw[2],m.scissorAtDraw[3]);assert.equal(m.scissorAtDraw[4],null,'stroke must not be clipped by last region');
assert.ok(gpu.stats.stencilPixels<gpu.stats.unboundedStencilPixels*.1);
const scissors=m.calls.filter(a=>a[0]==='scissor');assert.equal(scissors.length,2);assert.equal(m.calls.filter(a=>a[0]==='clear'&&a[2]).length,2);
const scopedPixels=gpu.stats.stencilPixels,fullPixels=gpu.stats.unboundedStencilPixels;
const before=m.copies();m.fail();assert.equal(gpu.render(m.ctx,camera,view,base,[],colors[0],colors[1]),false);assert.equal(m.copies(),before);assert.equal(gpu.stats.reason,'WebGL draw failed');
const m2=mock(),g2=createMembraneGPU(()=>m2.canvas);assert.ok(g2.render(m2.ctx,camera,view,base,[],colors[0],colors[1]));m2.lose();assert.equal(g2.render(m2.ctx,camera,view,base,[],colors[0],colors[1]),false);assert.equal(m2.copies(),1);assert.equal(g2.stats.reason,'context lost');
console.log('PASS projected bounds, command contract, clipping, draw failure and context loss',{points,stencilPixels:scopedPixels,unboundedStencilPixels:fullPixels});
