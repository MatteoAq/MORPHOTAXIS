"""GPU visual acceptance test. MORPH_REQUIRE_GPU=1 turns a skip into failure."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

source = Path(__file__).with_name('membrane-gpu.js').read_text()
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'), args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page()
    page.set_content('<html></html>')
    page.add_script_tag(content=source)
    results = page.evaluate('''()=>{
      const factory=()=>document.createElement('canvas'),gpu=MembraneGPU.createMembraneGPU(factory),results=[];
      function shape(loops){const points=loops.flat();return {loops:loops.map(a=>new Float64Array(a)),x0:Math.min(...points.filter((_,i)=>!(i%2))),x1:Math.max(...points.filter((_,i)=>!(i%2))),y0:Math.min(...points.filter((_,i)=>i%2)),y1:Math.max(...points.filter((_,i)=>i%2))}}
      const base=shape([[40,40,300,40,300,130,170,130,170,250,40,250],[65,75,65,125,115,125,115,75],[340,60,390,60,390,110,340,110]]),region=shape([[185,58,280,58,280,108,185,108]]),regions=[{shape:region,colors:[[130,155,96],[106,140,83],[71,90,54]]}],color=[23,61,58],border=[112,169,154];
      const rgb=a=>'rgb('+a.join(',')+')';
      function path(q){const p=new Path2D();for(const a of q.loops){const n=a.length;p.moveTo((a[n-2]+a[0])/2,(a[n-1]+a[1])/2);for(let i=0;i<n;i+=2){const j=(i+2)%n;p.quadraticCurveTo(a[i],a[i+1],(a[i]+a[j])/2,(a[i+1]+a[j+1])/2)}p.closePath()}return p}
      for(const dpr of [1,2])for(const zoom of [.68,1.2,2.1]){
        const view={w:480,h:320,dpr},camera={x:215,y:145,zoom},a=factory(),b=factory();a.width=b.width=view.w*dpr;a.height=b.height=view.h*dpr;
        const ca=a.getContext('2d'),cb=b.getContext('2d');for(const c of [ca,cb]){c.setTransform(dpr,0,0,dpr,0,0);c.translate(view.w/2,view.h/2);c.scale(zoom,zoom);c.translate(-camera.x,-camera.y)}
        if(!gpu.render(ca,camera,view,base,regions,color,border))return {status:'skipped',reason:gpu.stats.reason,results};
        cb.fillStyle=rgb(color);cb.fill(path(base));for(const r of regions){const q=r.shape,g=cb.createLinearGradient(q.x0,q.y0,q.x1,q.y1);g.addColorStop(0,rgb(r.colors[0]));g.addColorStop(.55,rgb(r.colors[1]));g.addColorStop(1,rgb(r.colors[2]));cb.fillStyle=g;cb.fill(path(q))}cb.strokeStyle=rgb(border);cb.lineWidth=1.5/zoom;cb.stroke(path(base));
        const W=a.width,H=a.height,A=ca.getImageData(0,0,W,H).data,B=cb.getImageData(0,0,W,H).data;let union=0,mismatch=0,interior=0,sum=0;
        for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){const i=4*(x+y*W),aa=A[i+3]>=128,bb=B[i+3]>=128;if(aa||bb){union++;if(aa!==bb)mismatch++}if(B[i+3]!==255||A[i+3]!==255)continue;let smooth=true;for(const k of [-2,2,-2*W,2*W]){const j=i+4*k;if(B[j+3]!==255||[0,1,2].some(c=>Math.abs(B[j+c]-B[i+c])>10))smooth=false}if(smooth){interior++;for(let c=0;c<3;c++)sum+=Math.abs(A[i+c]-B[i+c])}}
        const q={dpr,zoom,silhouetteMismatch:mismatch/union,interiorMean:sum/(interior*3),interior};if(!interior||q.silhouetteMismatch>.035||q.interiorMean>3)throw Error('GPU visual mismatch '+JSON.stringify(q));results.push(q);
      }return {status:'passed',results,stats:gpu.stats};
    }''')
    print(json.dumps(results, indent=2))
    browser.close()
    if results['status'] != 'passed' and os.environ.get('MORPH_REQUIRE_GPU') == '1':
        raise SystemExit('GPU visual acceptance required but unavailable')
