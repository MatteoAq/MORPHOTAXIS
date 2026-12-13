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
parser.add_argument('--candidate', type=Path, help='compare an isolated candidate renderer without changing the game')
parser.add_argument('--seconds', type=float, default=3)
parser.add_argument('--zoom', type=float, default=.53)
parser.add_argument('--screenshot', type=Path)
parser.add_argument('--profile', action='store_true', help='instrument JS stages in a separate diagnostic run (not comparable to ABBA)')
parser.add_argument('--retention-sweep', action='store_true', help='compare adaptive, direct-only and retained-only paths on the same runner')
parser.add_argument('--policy-sweep', action='store_true', help='compare bounded adaptive fallback candidates')
parser.add_argument('--motion', choices=('natural','pan'), default='natural', help='natural tracking or repeated manual camera motion')
parser.add_argument('--opaque-sweep', action='store_true', help='compare alpha:false for the opaque main canvas, without modifying the game')
parser.add_argument('--cache-reasons', action='store_true', help='diagnostic: classify cache rejection and rebuild reasons; not a performance comparison')
args = parser.parse_args()
if args.seconds < 1 or args.zoom <= 0:
    parser.error('seconds >= 1 and zoom > 0 required')
r = Path(__file__).parent
source = (r / 'live.html').read_text()
data = json.loads(args.fixture.read_text())
if sum((bool(args.baseline),bool(args.candidate),args.retention_sweep,args.policy_sweep,args.opaque_sweep))>1:
    parser.error('select only one comparison mode')
variants = (['adaptive','brief','patient','retained','retained','patient','brief','adaptive'] if args.policy_sweep else
            ['adaptive','direct','retained','retained','direct','adaptive'] if args.retention_sweep else
            ['old','new','new','old'] if args.baseline or args.candidate or args.opaque_sweep else ['new','new'])
results = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'), headless=True, args=['--no-sandbox','--disable-dev-shm-usage'])
    pg = b.new_page(viewport={'width':1440,'height':900})
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    for variant in variants:
        def inline(m):
            name = m[1]
            path = (args.baseline if variant == 'old' else args.candidate) if name == 'tissue-render.js' else None
            path = path or r / name
            code = path.read_text()
            if name == 'tissue-render.js' and (args.retention_sweep or args.policy_sweep):
                if variant == 'direct':
                    old = 'if(directRemaining>0){directRemaining--;saved=null;stats.directFrames++;'
                    assert code.count(old) == 1
                    code = code.replace(old, 'if(true){directRemaining=0;saved=null;stats.directFrames++;')
                elif variant in ('adaptive','brief','patient'):
                    old = '++streak>=3){directRemaining=4;'
                    assert code.count(old) == 1
                    threshold = '5' if variant == 'patient' else '3'
                    burst = '8' if variant == 'adaptive' else '4'
                    code = code.replace(old, '++streak>='+threshold+'){directRemaining='+burst+';')
                elif variant == 'retained':
                    old = 'if(options.adaptiveDirect!==false){'
                    assert code.count(old) == 1
                    code = code.replace(old, 'if(false){')
            if args.cache_reasons and name == 'tissue-render.js':
                from cache_reason_instrumentation import instrument
                code = instrument(code)
            if args.profile and name == 'tissue-render.js':
                composite = 'ctx.drawImage(surface,view.w/2+dx-w/2,view.h/2+dy-h/2,w,h);'
                assert code.count(composite) == 1
                code = code.replace(composite, '{const start=performance.now();'+composite+"window.__profileAdd?.('composite',performance.now()-start)}")
                clear = 'c.clearRect(0,0,w,h);'
                assert code.count(clear) == 1
                code = code.replace(clear, '{const start=performance.now();'+clear+"window.__profileAdd?.('surfaceClear',performance.now()-start)}")
                for fn in ('organContour', 'renderOrganOverview', 'drawAnatomy', 'prepareGeometry', 'scope', 'snapshot', 'canReuse', 'drawEffects'):
                    original = 'function '+fn+'('
                    replacement = ("function "+fn+"(...args){const start=performance.now();try{return "+fn+
                                   "Impl(...args)}finally{window.__profileAdd?.('"+fn+"',performance.now()-start)}}\nfunction "+fn+"Impl(")
                    assert code.count(original) == 1, fn
                    code = code.replace(original, replacement)
            return '<script>'+code+'</script>'
        html = re.sub(r'<script src="([^"]+)"></script>', inline, source)
        if args.opaque_sweep and variant == 'new':
            old = 'ctx=cv.getContext("2d")'
            assert html.count(old) == 1
            html = html.replace(old, 'ctx=cv.getContext("2d",{alpha:false})')
        pg.set_content(html)
        pg.click('#start')
        scene = pg.evaluate('''({data,zoom:requestedZoom})=>{
          paused=true;world=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},{...data,W:data.W||2600,H:data.H||1800});
          live={stage:'tissue',current:world,step:dt=>{world.step(dt);return false}};cam={x:world.W/2,y:world.H/2};zoom=requestedZoom;
          autoZoom=false;acc=0;updateHUD();render(world.time);const q=TissueRender.renderTissues(ctx,world,{...cam,zoom},view,world.time,false);
          const living=world.patches.filter(p=>p.mass>0),organs=new Map();for(const p of living){const key=p.team+':'+p.role+':'+p.organ;organs.set(key,(organs.get(key)||0)+1)}
          return {...q,active:living.length,organs:organs.size,solo:[...organs.values()].filter(n=>n===1).length};
        }''', {'data':data,'zoom':args.zoom})
        if args.profile:
            pg.evaluate("""()=>{
              window.__profile={};window.__profileAdd=(name,ms)=>{const a=window.__profile[name]||=([]);a.push(ms)};
              const wrap=(fn,name)=>function(...args){const start=performance.now();try{return fn.apply(this,args)}finally{window.__profileAdd(name,performance.now()-start)}};
              render=wrap(render,'render');visualWater=wrap(visualWater,'water');visualFood=wrap(visualFood,'food');visualVignette=wrap(visualVignette,'vignette');
              lightLayer.render=wrap(lightLayer.render,'light');tissueLayer.render=wrap(tissueLayer.render,'tissue');
              if(membraneGPU)membraneGPU.render=wrap(membraneGPU.render,'gpu');world.step=wrap(world.step,'simulation');updateHUD=wrap(updateHUD,'HUD');
            }""")
        if args.motion == 'pan':
            # Exercise the same rendering and simulation with repeatable camera motion.
            # Drive the camera during the frame callback using simulated time, not FPS.
            pg.evaluate("""baseZoom=>{
              const original=render,origin=world.time;
              render=function(t){const u=t-origin;cam.x=world.W/2+Math.sin(u*2.7)*230;cam.y=world.H/2+Math.cos(u*2.1)*140;
                zoom=baseZoom*(1+.12*Math.sin(u*3.1));return original(t)};
            }""", args.zoom)
        if args.cache_reasons:
            pg.evaluate('window.__cacheReasons={}')
        pg.evaluate('paused=false')
        result = pg.evaluate('''duration=>new Promise(resolve=>{const start=performance.now(),simStart=world.time,s={...tissueLayer.stats};let n=0,last=null;const intervals=[];
          function measure(t){if(last!==null)intervals.push(t-last);last=t;n++;if(t-start<duration)requestAnimationFrame(measure);else {paused=true;const elapsed=t-start;resolve({fps:(n-1)*1000/elapsed,simulated:world.time-simStart,wall:elapsed/1000,p95FrameMs:intervals.sort((a,b)=>a-b)[Math.min(intervals.length-1,Math.floor(intervals.length*.95))]??null,stats:Object.fromEntries(Object.entries(tissueLayer.stats).map(([k,v])=>[k,v-(s[k]||0)]))})}}
          requestAnimationFrame(measure)})''', args.seconds*1000)
        q = {'variant':variant,'motion':args.motion,'scene':scene,**result}
        if args.cache_reasons:
            q['cacheReasons'] = pg.evaluate('window.__cacheReasons')
        if args.profile:
            q['profile'] = pg.evaluate("""()=>Object.fromEntries(Object.entries(window.__profile).map(([k,a])=>[k,{calls:a.length,totalMs:a.reduce((s,v)=>s+v,0),meanMs:a.reduce((s,v)=>s+v,0)/a.length}]))""")
            q['gpuStats'] = pg.evaluate('membraneGPU?.stats ?? null')
        results.append(q);print(json.dumps(q),flush=True)
        if args.screenshot and variant in ('new','adaptive'):
            pg.screenshot(path=str(args.screenshot))
        pg.goto('about:blank')
    b.close()
    assert not errors, errors
print(json.dumps({'means':{v:statistics.mean(q['fps'] for q in results if q['variant']==v) for v in set(variants)},'errors':errors}),flush=True)
