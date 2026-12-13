"""Exact pixel/metrics parity against the previous renderer on live tissue steps."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture', type=Path)
parser.add_argument('baseline', type=Path)
parser.add_argument('--candidate', type=Path, help='require exact parity and equal geometry calls for a composition-only change')
parser.add_argument('--dpr', type=int, choices=(1,2), default=1)
args = parser.parse_args()
r = Path(__file__).parent
source = (r / 'live.html').read_text()
data = json.loads(args.fixture.read_text())
results = []
counts = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'), headless=True, args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    pg = browser.new_page(viewport={'width':960,'height':600})
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    for variant in ('before','after'):
        def inline(m):
            name = m[1]
            path = (args.baseline if variant == 'before' else args.candidate) if name == 'tissue-render.js' else None
            path = path or r / name
            code = path.read_text()
            if name == 'tissue-render.js':
                # Isolate shared geometry from the independently benchmarked cache policy.
                code = code.replace('++streak>=3){directRemaining=8;', '++streak>=3){directRemaining=4;')
                marker = 'function geometry(p){'
                assert code.count(marker) == 1
                code = code.replace(marker, marker+'window.__geometryCalls=(window.__geometryCalls||0)+1;')
            return '<script>'+code+'</script>'
        pg.set_content(re.sub(r'<script src="([^"]+)"></script>', inline, source))
        pg.click('#start')
        result = pg.evaluate("""({data,dpr,composite})=>{
          paused=true;
          const w=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},{...data,W:data.W||2600,H:data.H||1800});
          const w0=dpr===2?641:640,h0=dpr===2?401:400;
          const c=document.createElement('canvas');c.width=w0*dpr;c.height=h0*dpr;
          const cc=c.getContext('2d',{willReadFrequently:true});
          const layer=TissueRender.createTissueLayer(()=>document.createElement('canvas'));
          const view={w:w0,h:h0,dpr},out=[];window.__geometryCalls=0;
          for(let i=0;i<16;i++){
            const camera={x:w.W/2+((i%5)-2)*8,y:w.H/2+i*2,zoom:i>=8?.71:.53*(dpr===2?1+.02*Math.sin(i):1)};
            cc.setTransform(dpr,0,0,dpr,0,0);cc.clearRect(0,0,w0,h0);
            const result=layer.render(cc,w,camera,view,w.time,i>=12);
            out.push({image:c.toDataURL(),result,stats:{...layer.stats}});
            if(!composite||i%4===3)for(let j=0;j<2;j++)w.step(1/60);
          }
          return {out,calls:window.__geometryCalls};
        }""", {"data":data,"dpr":args.dpr,"composite":bool(args.candidate)})
        counts.append(result['calls'])
        results.append(result['out'])
        pg.goto('about:blank')
    browser.close()
    assert not errors, errors
assert results[0] == results[1], 'pixels, render results or retention counters differ'
if args.candidate:
    assert counts[1] == counts[0], counts
    assert results[1][-1]['stats']['reuses'] > 0, 'test must exercise cached composition'
else:
    assert counts[1] < counts[0], counts
print(json.dumps({'identicalFrames':len(results[0]),'geometryCallsBefore':counts[0],'geometryCallsAfter':counts[1],'reduction':1-counts[1]/counts[0],'errors':errors}))
