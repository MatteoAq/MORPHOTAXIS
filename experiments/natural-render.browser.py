"""Benchmark the actual live frame loop on a naturally grown scene.
Generate the fixture using: node experiments/natural-render-fixture.js fixture.json
The world is reconstructed from that fixture; this is not a save/load fidelity test.
Optional --baseline points to a previous tissue-render.js for ABBA comparison.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re, statistics

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture', type=Path)
parser.add_argument('--baseline', type=Path)
parser.add_argument('--seconds', type=float, default=3)
parser.add_argument('--zoom', type=float, default=.53)
parser.add_argument('--screenshot', type=Path)
args = parser.parse_args()
if args.seconds < 1 or args.zoom <= 0:
    parser.error('seconds >= 1 and zoom > 0 required')
r = Path(__file__).parent
source = (r / 'live.html').read_text()
data = json.loads(args.fixture.read_text())
variants = ['old','new','new','old'] if args.baseline else ['new','new']
results = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'), headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    pg = b.new_page(viewport={'width':1440,'height':900})
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    for variant in variants:
        def inline(m):
            name = m[1]
            path = args.baseline if variant == 'old' and name == 'tissue-render.js' else r / name
            return '<script>'+path.read_text()+'</script>'
        pg.set_content(re.sub(r'<script src="([^"]+)"></script>', inline, source))
        pg.click('#start')
        scene = pg.evaluate('''({data,zoom:requestedZoom})=>{
          paused=true;world=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},{...data,W:data.W||2600,H:data.H||1800});
          live={stage:'tissue',current:world,step:dt=>{world.step(dt);return false}};cam={x:world.W/2,y:world.H/2};zoom=requestedZoom;
          autoZoom=false;acc=0;updateHUD();render(world.time);const q=TissueRender.renderTissues(ctx,world,{...cam,zoom},view,world.time,false);
          const living=world.patches.filter(p=>p.mass>0),organs=new Map();for(const p of living){const key=p.team+':'+p.role+':'+p.organ;organs.set(key,(organs.get(key)||0)+1)}
          return {...q,active:living.length,organs:organs.size,solo:[...organs.values()].filter(n=>n===1).length};
        }''', {'data':data,'zoom':args.zoom})
        pg.evaluate('paused=false')
        result = pg.evaluate('''duration=>new Promise(resolve=>{const start=performance.now(),simStart=world.time,s={...tissueLayer.stats};let n=0;
          function measure(t){n++;if(t-start<duration)requestAnimationFrame(measure);else {paused=true;const elapsed=t-start;resolve({fps:(n-1)*1000/elapsed,simulated:world.time-simStart,wall:elapsed/1000,stats:Object.fromEntries(Object.entries(tissueLayer.stats).map(([k,v])=>[k,v-(s[k]||0)]))})}}
          requestAnimationFrame(measure)})''', args.seconds*1000)
        q = {'variant':variant,'scene':scene,**result}
        results.append(q);print(json.dumps(q),flush=True)
        if args.screenshot and variant == 'new':
            pg.screenshot(path=str(args.screenshot))
        pg.goto('about:blank')
    b.close()
    assert not errors, errors
print(json.dumps({'means':{v:statistics.mean(q['fps'] for q in results if q['variant']==v) for v in set(variants)},'errors':errors}),flush=True)
