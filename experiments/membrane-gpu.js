/* Optional WebGL2 membrane backend. No texture assets; geometry is streamed. */
(function(root){
'use strict';
// The controls are the same points used by Canvas quadraticCurveTo. A quadratic
// deviates from its chord by |a-2b+c|/4 at most; uniform subdivision bounds error.
function flatten(loop,zoom,dpr=1){
 const n=loop.length/2,points=[];if(n<3)return points;
 let x=(loop[2*n-2]+loop[0])/2,y=(loop[2*n-1]+loop[1])/2;
 points.push(x,y);const error=.18/Math.max(.001,zoom*dpr);
 for(let i=0;i<n;i++){const j=2*i,k=2*((i+1)%n),cx=loop[j],cy=loop[j+1],ex=(cx+loop[k])/2,ey=(cy+loop[k+1])/2;
  const count=Math.max(1,Math.ceil(Math.sqrt(Math.hypot(x-2*cx+ex,y-2*cy+ey)/(4*error))));
  for(let a=1;a<=count;a++){if(i===n-1&&a===count)continue;const t=a/count,u=1-t;points.push(u*u*x+2*u*t*cx+t*t*ex,u*u*y+2*u*t*cy+t*t*ey)}x=ex;y=ey;
 }return points;
}
// Signed triangle fans preserve winding for concave polygons and holes. The
// GPU increments/decrements stencil for front/back faces, then fills nonzero.
function mesh(loops,zoom,dpr=1,strokeWidth=1.5){
 const fill=[],stroke=[],half=strokeWidth*.5/zoom;
 for(const loop of loops){const p=flatten(loop,zoom,dpr),n=p.length/2;if(n<3)continue;
  for(let i=1;i<n-1;i++)fill.push(p[0],p[1],p[2*i],p[2*i+1],p[2*i+2],p[2*i+3]);
  const sides=[];
  for(let i=0;i<n;i++){const j=2*i,a=2*((i+n-1)%n),b=2*((i+1)%n),x=p[j],y=p[j+1],d1=Math.hypot(x-p[a],y-p[a+1]),d2=Math.hypot(p[b]-x,p[b+1]-y);
   const ax=d1?-(y-p[a+1])/d1:0,ay=d1?(x-p[a])/d1:0,bx=d2?-(p[b+1]-y)/d2:0,by=d2?(p[b]-x)/d2:0,dot=1+ax*bx+ay*by;
   const k=dot>.2?half/dot:half,dx=(ax+bx)*k,dy=(ay+by)*k;sides.push(x+dx,y+dy,x-dx,y-dy);
  }
  for(let i=0;i<n;i++){const a=4*i,b=4*((i+1)%n);stroke.push(sides[a],sides[a+1],sides[a+2],sides[a+3],sides[b],sides[b+1],sides[b],sides[b+1],sides[a+2],sides[a+3],sides[b+2],sides[b+3])}
 }return {fill:new Float32Array(fill),stroke:new Float32Array(stroke)};
}
// Limit stencil clears and fragment work to the projected control-point
// bounds. Quadratic curves lie inside their control polygon. A one-pixel
// margin covers antialias samples and floating-point rounding.
function projectedBounds(loops,camera,view){
 const dpr=view.dpr||1,w=Math.ceil(view.w*dpr),h=Math.ceil(view.h*dpr),sx=w/view.w*camera.zoom,sy=h/view.h*camera.zoom;
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const loop of loops)for(let i=0;i<loop.length;i+=2){x0=Math.min(x0,loop[i]);x1=Math.max(x1,loop[i]);y0=Math.min(y0,loop[i+1]);y1=Math.max(y1,loop[i+1])}
 if(!Number.isFinite(x0+y0+x1+y1))return null;
 const clamp=(n,m)=>Math.max(0,Math.min(m,n));
 const l=clamp(Math.floor(w/2+(x0-camera.x)*sx)-1,w),r=clamp(Math.ceil(w/2+(x1-camera.x)*sx)+1,w),b=clamp(Math.floor(h/2-(y1-camera.y)*sy)-1,h),t=clamp(Math.ceil(h/2-(y0-camera.y)*sy)+1,h);
 return r>l&&t>b?{x:l,y:b,w:r-l,h:t-b}:null;
}
function createMembraneGPU(makeCanvas){
 let canvas,gl,program,buffer,loc,disabled=false,meshes=new WeakMap();const stats={frames:0,fallbacks:0,reason:null,fillPasses:0,culledFills:0,stencilPixels:0,unboundedStencilPixels:0};
 function fail(reason){disabled=true;stats.reason=String(reason);stats.fallbacks++;return false}
 function init(){if(disabled)return false;if(gl)return !gl.isContextLost()||fail('context lost');try{
  canvas=makeCanvas();gl=canvas.getContext('webgl2',{alpha:true,antialias:true,stencil:true,depth:false,premultipliedAlpha:true,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true});if(!gl)return fail('WebGL2 unavailable');
  if(gl.getParameter(gl.STENCIL_BITS)<8||gl.getParameter(gl.SAMPLES)<2)return fail('multisampled stencil unavailable');
  const vertex='#version 300 es\n in vec2 point; uniform vec2 center; uniform vec2 scale; out vec2 world; void main(){world=point;gl_Position=vec4((point-center)*scale,0.,1.);}';
  const fragment='#version 300 es\n precision highp float; in vec2 world; uniform vec2 start; uniform vec2 axis; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; out vec4 color; void main(){float t=clamp(dot(world-start,axis),0.,1.);color=vec4(t<.55?mix(c0,c1,t/.55):mix(c1,c2,(t-.55)/.45),1.);}';
  function compile(kind,source){const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
  const v=compile(gl.VERTEX_SHADER,vertex),f=compile(gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  buffer=gl.createBuffer();loc={point:gl.getAttribLocation(program,'point')};for(const k of ['center','scale','start','axis','c0','c1','c2'])loc[k]=gl.getUniformLocation(program,k);
  canvas.addEventListener?.('webglcontextlost',()=>fail('context lost'));return true;
 }catch(e){return fail(e.message)}}
 function render(ctx,camera,view,shape,regions,base,border,strokeWidth=1.5){
  // Fallback contours may not have vector loops. Do not mix partial results.
  if(!shape.loops||regions.some(r=>!r.shape.loops)||!init())return false;
  try{const dpr=view.dpr||1,w=Math.ceil(view.w*dpr),h=Math.ceil(view.h*dpr),z=camera.zoom;
   if(w>gl.getParameter(gl.MAX_VIEWPORT_DIMS)[0]||h>gl.getParameter(gl.MAX_VIEWPORT_DIMS)[1]||w*h>16000000)return false;
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   gl.viewport(0,0,w,h);gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(loc.point);gl.vertexAttribPointer(loc.point,2,gl.FLOAT,false,0,0);
   gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.stencilMask(255);gl.clearColor(0,0,0,0);gl.clearStencil(0);gl.clear(gl.COLOR_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
   gl.uniform2f(loc.center,camera.x,camera.y);gl.uniform2f(loc.scale,2*z/view.w,-2*z/view.h);
   const x0=camera.x-view.w/(2*z),x1=camera.x+view.w/(2*z),y0=camera.y-view.h/(2*z),y1=camera.y+view.h/(2*z),quad=new Float32Array([x0,y0,x1,y0,x0,y1,x0,y1,x1,y0,x1,y1]);
   function draw(v){if(!v.length)return;gl.bufferData(gl.ARRAY_BUFFER,v,gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLES,0,v.length/2)}
   function data(q){let a=meshes.get(q.loops);if(!a||a.z!==z||a.dpr!==dpr||a.strokeWidth!==strokeWidth){a={...mesh(q.loops,z,dpr,strokeWidth),z,dpr,strokeWidth};meshes.set(q.loops,a)}return a}
   function pigment(q,colors){const dx=q.x1-q.x0,dy=q.y1-q.y0,d=dx*dx+dy*dy||1;gl.uniform2f(loc.start,q.x0,q.y0);gl.uniform2f(loc.axis,dx/d,dy/d);for(let i=0;i<3;i++)gl.uniform3f(loc['c'+i],...colors[i].map(v=>v/255))}
   function fill(q,colors){const rect=projectedBounds(q.loops,camera,view);if(!rect){stats.culledFills++;return}stats.fillPasses++;stats.stencilPixels+=rect.w*rect.h;stats.unboundedStencilPixels+=w*h;gl.enable(gl.SCISSOR_TEST);gl.scissor(rect.x,rect.y,rect.w,rect.h);gl.enable(gl.STENCIL_TEST);gl.stencilMask(255);gl.clear(gl.STENCIL_BUFFER_BIT);gl.colorMask(false,false,false,false);gl.stencilFunc(gl.ALWAYS,0,255);gl.stencilOpSeparate(gl.FRONT,gl.KEEP,gl.KEEP,gl.INCR_WRAP);gl.stencilOpSeparate(gl.BACK,gl.KEEP,gl.KEEP,gl.DECR_WRAP);draw(data(q).fill);gl.colorMask(true,true,true,true);gl.stencilFunc(gl.NOTEQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);pigment(q,colors);draw(quad);gl.disable(gl.STENCIL_TEST);gl.disable(gl.SCISSOR_TEST)}
   fill(shape,[base,base,base]);for(const r of regions)fill(r.shape,r.colors);pigment(shape,[border,border,border]);draw(data(shape).stroke);
   if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return fail('WebGL draw failed');
   // Composite only after the whole team succeeded; Canvas handles every
   // effect and the exact fallback if the GPU becomes unavailable mid-frame.
   ctx.drawImage(canvas,x0,y0,view.w/z,view.h/z);stats.frames++;return true;
  }catch(e){return fail(e.message)}
 }
 return {render,stats};
}
const api={flatten,mesh,projectedBounds,createMembraneGPU};if(typeof module!=='undefined')module.exports=api;else root.MembraneGPU=api;
})(typeof window==='undefined'?globalThis:window);
