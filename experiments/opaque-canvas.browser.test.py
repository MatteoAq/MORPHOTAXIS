"""Compare full game pixels with and without the main canvas alpha channel."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
from base64 import b64decode
from io import BytesIO
import argparse, json, os, re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture', type=Path)
parser.add_argument('--dpr', type=int, choices=(1,2), default=1)
parser.add_argument('--output', type=Path, help='save first pixel mismatch and amplified difference')
args = parser.parse_args()
r = Path(__file__).parent
source = (r / 'live.html').read_text()
data = json.loads(args.fixture.read_text())
html = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>'+ (r/m[1]).read_text()+'</script>',source)
old = 'ctx=cv.getContext("2d")'
assert html.count(old) == 1
candidate = html.replace(old, 'ctx=cv.getContext("2d",{alpha:false})')
results = []
errors = []
# Freeze automatic frames before the first game script runs; render only explicit frames.
prelude = '<script>window.requestAnimationFrame=()=>0;</script>'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    for alpha, source in ((True,html),(True,html),(False,candidate)):
        pg = browser.new_page(viewport={'width':960,'height':600},device_scale_factor=args.dpr)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.set_content(source.replace('<script>', prelude+'<script>', 1))
        result = pg.evaluate("""data=>{
          paused=true;playing=true;dead=false;tissueLayer.clear();lightLayer.clear();cv.width=cv.width;world=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},{...data,W:data.W||2600,H:data.H||1800});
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
        pg.close()
    browser.close()
assert not errors, errors
def decode(frame):
    return Image.open(BytesIO(b64decode(frame['image'].split(',',1)[1]))).convert('RGBA')

def compare(a,b,label):
    report=[]
    for i,(f,g) in enumerate(zip(a,b)):
        A,B=decode(f),decode(g)
        channels=ImageChops.difference(A,B).split()
        maximum=channels[0]
        for channel in channels[1:]:
            maximum=ImageChops.lighter(maximum,channel)
        count=sum(maximum.histogram()[1:])
        report.append({'frame':i,'changedPixels':count,'totalPixels':A.width*A.height,'maxChannelDelta':maximum.getextrema()[1],'cacheEqual':f['stats']==g['stats']})
        if count and args.output and not any(x['changedPixels'] for x in report[:-1]):
            args.output.mkdir(parents=True,exist_ok=True)
            A.save(args.output/f'{label}-before-dpr{args.dpr}.png')
            B.save(args.output/f'{label}-after-dpr{args.dpr}.png')
            maximum.point(lambda v:min(255,v*32)).save(args.output/f'{label}-diff-dpr{args.dpr}.png')
    return report

control=compare(results[0],results[1],'control')
test=compare(results[0],results[2],'opaque')
print(json.dumps({'dpr':args.dpr,'control':control,'candidate':test,'cache':results[0][-1]['stats'],'errors':errors}),flush=True)
assert all(x['changedPixels']==0 and x['cacheEqual'] for x in control), 'baseline itself is nondeterministic'
assert all(x['changedPixels']==0 and x['cacheEqual'] for x in test), 'opaque canvas differs from deterministic baseline'
