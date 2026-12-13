"""Compare full game pixels with and without the main canvas alpha channel."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture', type=Path)
parser.add_argument('--dpr', type=int, choices=(1,2), default=1)
args = parser.parse_args()
r = Path(__file__).parent
source = (r / 'live.html').read_text()
data = json.loads(args.fixture.read_text())
html = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>'+ (r/m[1]).read_text()+'</script>',source)
old = 'ctx=cv.getContext("2d")'
assert html.count(old) == 1
candidate = html.replace(old, 'ctx=cv.getContext("2d",{alpha:false})')
results = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    pg = browser.new_page(viewport={'width':960,'height':600},device_scale_factor=args.dpr)
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    for alpha, source in ((True,html),(False,candidate)):
        pg.set_content(source)
        pg.click('#start')
        result = pg.evaluate("""data=>{
          paused=true;world=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},{...data,W:data.W||2600,H:data.H||1800});
          live={stage:'tissue',current:world,step:dt=>{world.step(dt);return false}};autoZoom=false;acc=0;updateHUD();
          const out=[];
          for(let i=0;i<16;i++){
            cam={x:world.W/2+((i%5)-2)*8,y:world.H/2+i*2};zoom=i>=8?.71:.53;tissueView=i>=12;
            render(world.time);out.push({image:cv.toDataURL(),stats:{...tissueLayer.stats}});
            if(i%4===3)for(let j=0;j<2;j++)world.step(1/60);
          }
          return {out,alpha:ctx.getContextAttributes().alpha,dpr:view.dpr};
        }""", data)
        assert result['alpha'] == alpha
        assert result['dpr'] == args.dpr
        assert result['out'][-1]['stats']['reuses'] > 0
        results.append(result['out'])
        pg.goto('about:blank')
    browser.close()
assert not errors, errors
assert results[0] == results[1], 'full game image or cache counters changed'
print(json.dumps({'identicalFrames':len(results[0]),'dpr':args.dpr,'cache':results[0][-1]['stats'],'errors':errors}))
