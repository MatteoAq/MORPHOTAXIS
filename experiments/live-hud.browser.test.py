"""Exercise actual playable HUD controls at desktop and narrow viewports."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re, shutil

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture',type=Path)
parser.add_argument('--output',type=Path,default=Path('audit/hud'))
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
root=Path(__file__).parent
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>'+ (root/m[1]).read_text()+'</script>',(root/'live.html').read_text())
# Freeze real-time callbacks to avoid nondeterministic simulation between clicks;
# actual handlers, rendering and game state remain unmodified.
html=html.replace('<body>','<body><script>window.requestAnimationFrame=()=>0;</script>',1)
fixture=json.loads(args.fixture.read_text())
with sync_playwright() as pw:
    executable=os.environ.get('CHROMIUM') or shutil.which('chromium')
    browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    for width,height in [(1440,900),(1101,700),(1024,768),(800,600),(561,700),(560,700),(480,800),(390,844),(320,640)]:
        pg=browser.new_page(viewport={'width':width,'height':height})
        errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.set_content(html)
        pg.click('#start')
        assert pg.locator('#inspect').is_hidden()
        assert pg.locator('#energyPercent').inner_text().endswith('%')
        assert pg.locator('#value0').inner_text().endswith('%')
        pg.evaluate("""data=>{
          world=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},data);
          live={stage:'tissue',current:world,step:dt=>{world.step(dt);return false}};
          const o=own();cam={x:o.reduce((n,p)=>n+p.x/o.length,0),y:o.reduce((n,p)=>n+p.y/o.length,0)};
          zoom=.75;autoZoom=false;updateHUD();render(world.time);
        }""",fixture)
        assert pg.locator('#inspect').is_visible()
        assert pg.locator('#split').is_hidden()
        assert pg.locator('#fusion').is_hidden()
        assert pg.locator('#countLabel').inner_text()=='Ткани'
        pg.click('#guard')
        assert pg.locator('#guard').get_attribute('aria-pressed')=='true'
        pg.mouse.click(width/2,height*.35)
        assert pg.evaluate('world.signals.at(-1).type')==3
        pg.click('#clear')
        assert pg.evaluate('world.signals.length')==0
        pg.keyboard.press('t')
        assert pg.locator('#inspect').get_attribute('aria-pressed')=='true'
        pg.click('#pause')
        assert pg.evaluate('paused')
        pg.click('#inspect')
        assert pg.locator('#inspect').get_attribute('aria-pressed')=='false'
        pg.click('#inspect')
        assert pg.locator('#inspect').get_attribute('aria-pressed')=='true'
        pg.evaluate('render(world.time)')
        pg.screenshot(path=str(args.output/f'inspection-{width}.png'))
        pg.click('#inspect')
        pg.evaluate('render(world.time)')
        pg.screenshot(path=str(args.output/f'overview-{width}.png'))
        layout=pg.evaluate("""()=>{
          const rect=s=>{const b=document.querySelector(s).getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}};
          return {stats:rect('.stats'),bottom:rect('.bottom'),right:rect('.right'),top:rect('.top'),mini:rect('.mini'),state:rect('.state'),energy:rect('#energyTrack'),val:document.querySelector('#energyPercent').textContent};
        }""")
        stats, bottom, mini = layout['stats'],layout['bottom'],layout['mini']
        assert layout['top']['right']<layout['right']['x'],layout
        assert stats['right']<=width,layout
        assert stats['bottom']<=bottom['y'] or stats['right']<=bottom['x'],layout
        assert stats['right']<=mini['x'] or stats['y']>=mini['bottom'],layout
        assert mini['y']>=layout['state']['bottom'] or mini['x']>=layout['state']['right'],layout
        assert layout['energy']['height']==3 and layout['energy']['width']>0,layout
        reserve=pg.evaluate('Math.round(100*own().reduce((s,p)=>s+p.energy,0)/Math.max(1,2.7*own().reduce((s,p)=>s+biomass(p),0)))')
        assert layout['val']==f'{reserve}%',layout
        pg.evaluate('for(const p of own())p.energy=p.mass*.1;updateHUD()')
        assert pg.locator('#energyTrack').evaluate("e=>e.classList.contains('low')")
        pg.click('#restart')
        assert pg.evaluate('!paused&&!macro()&&!tissueView&&playing')
        assert pg.locator('#inspect').is_hidden()
        assert not errors,errors
        print('PASS playable HUD',width,height,json.dumps(layout),flush=True)
        pg.close()
    browser.close()
