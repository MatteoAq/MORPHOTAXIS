"""Exact pixel/metrics parity against the previous renderer on live tissue steps."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture', type=Path)
parser.add_argument('baseline', type=Path)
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
            path = args.baseline if variant == 'before' and name == 'tissue-render.js' else r / name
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
        result = pg.evaluate("""data=>{
          paused=true;
          const w=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},{...data,W:data.W||2600,H:data.H||1800});
          const c=document.createElement('canvas');c.width=640;c.height=400;
          const cc=c.getContext('2d',{willReadFrequently:true});
          const layer=TissueRender.createTissueLayer(()=>document.createElement('canvas'));
          const view={w:640,h:400,dpr:1},out=[];window.__geometryCalls=0;
          for(let i=0;i<16;i++){
            const camera={x:w.W/2+((i%5)-2)*8,y:w.H/2+i*2,zoom:i>=8?.71:.53};
            cc.clearRect(0,0,640,400);
            const result=layer.render(cc,w,camera,view,w.time,i>=12);
            out.push({image:c.toDataURL(),result,stats:{...layer.stats}});
            for(let j=0;j<2;j++)w.step(1/60);
          }
          return {out,calls:window.__geometryCalls};
        }""", data)
        counts.append(result['calls'])
        results.append(result['out'])
        pg.goto('about:blank')
    browser.close()
    assert not errors, errors
assert results[0] == results[1], 'pixels, render results or retention counters differ'
assert counts[1] < counts[0], counts
print(json.dumps({'identicalFrames':len(results[0]),'geometryCallsBefore':counts[0],'geometryCallsAfter':counts[1],'reduction':1-counts[1]/counts[0],'errors':errors}))
