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
# Expose the private overlay only in the test document. Production stays unchanged.
html=html.replace('const api={geometry,renderTissues,organContour,','root.__energyTest=drawTissueEnergy;const api={geometry,renderTissues,organContour,',1)
fixture=json.loads(args.fixture.read_text())
with sync_playwright() as pw:
    executable=os.environ.get('CHROMIUM') or shutil.which('chromium')
    browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    for width,height in [(1440,900),(1281,700),(1280,700),(1200,700),(1160,700),(1101,700),(1024,768),(851,700),(850,700),(800,600),(561,700),(560,700),(480,800),(390,844),(320,640)]:
        pg=browser.new_page(viewport={'width':width,'height':height},has_touch=width<=500)
        errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.set_content(html)
        pg.click('#start')
        if width==1440:
            reserve_pixels=pg.evaluate("""()=>{
              const c=document.createElement('canvas');c.width=300;c.height=200;
              const ctx=c.getContext('2d'),parts=[{id:0,x:85,y:100,mass:60,energy:0,team:1,rx:35,ry:30,angle:.5},{id:1,x:215,y:100,mass:60,energy:0,team:2,rx:35,ry:30,angle:.5}];
              function draw(e,z=1){
                parts[0].energy=e;ctx.clearRect(0,0,300,200);
                const g=new Map(parts.map(p=>[p.id,TissueRender.geometry(p)]));
                __energyTest(ctx,g,()=>true,z);
                const data=ctx.getImageData(0,0,300,200).data;let own=0,foreign=0,bright=0;
                for(let i=0;i<data.length;i+=4)if(data[i+3]){if(i/4%300<150){own++;if(data[i+3]>180)bright++}else foreign++}
                return {own,foreign,bright};
              }
              const reserves={zero:draw(0),half:draw(81),full:draw(162),lowZoom:draw(162,.1)};
              // A single visible lobe of a 500-member organ must use the
              // full organ size, even if its other members are off-screen.
              const mature=Array.from({length:500},(_,id)=>TissueRender.geometry({id,x:id?10000+id*40:85,y:100,mass:22,energy:40,team:1,role:0,organ:0,rx:19,ry:19,angle:0}));
              const g=new Map(mature.map(q=>[q.p.id,q])),visible=q=>q.x<300;
              function large(inspect,z){ctx.clearRect(0,0,300,200);__energyTest(ctx,g,visible,z,inspect);const d=ctx.getImageData(0,0,300,200).data;let pixels=0;for(let i=3;i<d.length;i+=4)if(d[i])pixels++;return pixels}
              return {...reserves,matureOverview:large(false,1.2),matureInspection:large(true,1.2),matureClose:large(false,3)};
            }""")
            assert reserve_pixels['zero']['own']>0 and reserve_pixels['zero']['bright']==0,reserve_pixels
            assert reserve_pixels['full']['bright']>reserve_pixels['half']['bright']>0,reserve_pixels
            assert all(reserve_pixels[k]['foreign']==0 for k in ['zero','half','full','lowZoom']),reserve_pixels
            assert reserve_pixels['matureOverview']==0,reserve_pixels
            assert reserve_pixels['matureInspection']>0 and reserve_pixels['matureClose']>0,reserve_pixels
            assert reserve_pixels['lowZoom']['own']==0,reserve_pixels
            print('PASS spatial energy reserve pixels',json.dumps(reserve_pixels),flush=True)
        assert pg.locator('#inspect').is_hidden()
        assert pg.locator('#energyPercent').inner_text().endswith('%')
        assert pg.locator('#value0').inner_text().endswith('%')
        # The button and keyboard share the real eligibility predicate.
        if width in (1440,390):
            for stage in ('cell','tissue'):
                pg.evaluate("""stage=>{
                  if(stage==='cell'){
                    world=createWorld(43);world.cells.splice(0);world.links.splice(0);world.food.splice(0);
                    world.cell(1000,900,1,110,[.3,.2,.1],100);
                    world.cell(1010,900,1,90,[.3,.2,.1],100);
                    world.cell(1040,900,1,60,[.3,.2,.1],100);
                  }else{
                    const mk=(id,x,mass)=>({id,x,y:900,team:1,angle:0,rx:30,ry:30,role:1,count:3,mass,energy:100,traits:[.3,.2,.1],tissue:[0,.8,0,0],members:[id]});
                    world=TissueWorld.createTissueWorld({patches:[mk(0,1000,110),mk(1,1010,90),mk(2,1040,60)],edges:[]},{food:[],lights:[]});
                  }
                  live={stage,current:world,step:dt=>{world.step(dt);return false}};
                  cam={x:1020,y:900};paused=false;dead=false;tissueView=false;
                  const [a,b,c]=own();window.__fusionFixture={a,b,c};
                  c.x=1600;updateHUD();
                }""",stage)
                assert pg.locator('#fusion').is_disabled(),stage
                pg.keyboard.press('e')
                assert pg.evaluate('own().length===3'),stage
                pg.evaluate("""()=>{
                  const {c}=window.__fusionFixture;c.x=1040;
                  if(macro())c.fuseAfter=world.time+10;else c.cd=10;
                  updateHUD();
                }""")
                assert pg.locator('#fusion').is_disabled(),stage
                pg.evaluate("""()=>{
                  const {c}=window.__fusionFixture;
                  if(macro())c.fuseAfter=0;else c.cd=0;
                  updateHUD();
                }""")
                assert pg.locator('#fusion').is_enabled(),stage
                pg.click('#pause')
                assert pg.locator('#fusion').is_disabled(),stage
                pg.keyboard.press('e')
                assert pg.evaluate('own().length===3'),stage
                pg.click('#pause')
                assert pg.locator('#fusion').is_enabled(),stage
                if width<=500:pg.tap('#fusion')
                else:pg.keyboard.press('e')
                assert pg.evaluate("""()=>{
                  const {a,b,c}=window.__fusionFixture;
                  return own().length===2&&own().includes(a)&&own().includes(b)&&!own().includes(c)&&biomass(a)===110&&biomass(b)===150&&b.energy===200
                }"""),stage
                assert pg.locator('#fusion').is_disabled(),stage
                print('PASS fusion eligibility, nearest valid pair, cooldown and pause',stage,width,flush=True)
            pg.click('#restart')
        pg.evaluate("""data=>{
          world=TissueWorld.createTissueWorld({patches:data.patches,edges:data.edges},data);
          live={stage:'tissue',current:world,step:dt=>{world.step(dt);return false}};
          const o=own();cam={x:o.reduce((n,p)=>n+p.x/o.length,0),y:o.reduce((n,p)=>n+p.y/o.length,0)};
          zoom=.75;autoZoom=false;updateHUD();render(world.time);
        }""",fixture)
        assert pg.locator('#inspect').is_visible()
        assert pg.locator('#split').is_hidden()
        assert pg.locator('#fusion').is_visible()
        assert pg.locator('#countLabel').inner_text()=='Ткани'
        pg.click('#guard')
        assert pg.locator('#guard').get_attribute('aria-pressed')=='true'
        pg.mouse.click(width/2,height*.35)
        assert pg.evaluate('world.signals.at(-1).type')==3
        pg.click('#clear')
        assert pg.evaluate('world.signals.length')==0
        # The map is a real world-coordinate control, not a decorative overlay.
        target=pg.evaluate("""()=>{
          const o=own(),corners=[.08,.92].flatMap(x=>[.08,.92].map(y=>({x,y})));
          return corners.sort((a,b)=>Math.min(...o.map(p=>Math.hypot(p.x-b.x*world.W,p.y-b.y*world.H)))-Math.min(...o.map(p=>Math.hypot(p.x-a.x*world.W,p.y-a.y*world.H))))[0];
        }""")
        box=pg.locator('#mini').bounding_box()
        x,y=box['x']+box['width']*target['x'],box['y']+box['height']*target['y']
        if width<=500:pg.touchscreen.tap(x,y)
        else:pg.mouse.click(x,y)
        mark=pg.evaluate('({signal:world.signals.at(-1),length:world.signals.length,W:world.W,H:world.H})')
        assert mark['length']==1 and mark['signal']['type']==3 and mark['signal']['radius']==260,mark
        assert abs(mark['signal']['x']/mark['W']-target['x'])<=2/box['width'],mark
        assert abs(mark['signal']['y']/mark['H']-target['y'])<=2/box['height'],mark
        out=pg.evaluate('!own().some(p=>Math.hypot(p.x-world.signals.at(-1).x,p.y-world.signals.at(-1).y)<world.signals.at(-1).radius)')
        if out:assert 'вне досягаемости' in pg.locator('#message').inner_text()
        pg.click('#pause')
        pg.mouse.click(x,y)
        assert pg.evaluate('world.signals.length')==1
        pg.click('#pause')
        pg.click('#clear')
        pg.evaluate('$("message").classList.remove("show")')
        pg.click('#attract')
        ownPoint=pg.evaluate('({x:own()[0].x/world.W,y:own()[0].y/world.H})')
        pg.mouse.click(box['x']+box['width']*ownPoint['x'],box['y']+box['height']*ownPoint['y'])
        assert pg.evaluate('world.signals.length===1&&world.signals[0].type===0&&world.signals[0].radius===650')
        assert not pg.locator('#message').evaluate("e=>e.classList.contains('show')")
        pg.click('#clear')
        original=pg.evaluate('({energy:own().map(p=>p.energy),phot:own().map(p=>p.traits[0]),lights:world.lights.map(l=>({...l}))})')
        def own_mark():
            mx=box['x']+box['width']*ownPoint['x']
            my=box['y']+box['height']*ownPoint['y']
            if width<=500:pg.touchscreen.tap(mx,my)
            else:pg.mouse.click(mx,my)
        pg.evaluate('for(const p of own())p.energy=p.mass*.1;updateHUD()')
        pg.click('#grow')
        own_mark()
        assert pg.evaluate('world.signals.length===1&&world.signals[0].type===4')
        assert '60%' in pg.locator('#message').inner_text()
        message=pg.locator('#message').bounding_box()
        assert message['x']>=0 and message['x']+message['width']<=width,message
        for selector in ['.stats','.bottom','.mini','.state','.right','.top']:
            rect=pg.locator(selector).bounding_box()
            assert message['x']+message['width']<=rect['x'] or rect['x']+rect['width']<=message['x'] or message['y']+message['height']<=rect['y'] or rect['y']+rect['height']<=message['y'],(selector,message,rect)
        pg.click('#clear')
        pg.evaluate('for(const p of own())p.energy=p.mass*2;$("message").classList.remove("show")')
        own_mark()
        assert not pg.locator('#message').evaluate("e=>e.classList.contains('show')")
        pg.click('#clear')
        pg.evaluate('for(const p of own())p.traits[0]=.8;world.lights.splice(0);$("message").classList.remove("show");updateHUD()')
        assert pg.locator('#lightValue').inner_text()=='0%'
        assert pg.locator('#lightValue').evaluate("e=>e.classList.contains('low-light')")
        pg.click('#feed')
        own_mark()
        assert pg.evaluate('world.signals.length===1&&world.signals[0].type===2')
        assert 'ослабляет движение к свету' in pg.locator('#message').inner_text()
        pg.click('#clear')
        pg.evaluate('world.lights.push({x:own()[0].x,y:own()[0].y,r:10000});$("message").classList.remove("show");updateHUD()')
        assert not pg.locator('#lightValue').evaluate("e=>e.classList.contains('low-light')")
        own_mark()
        assert not pg.locator('#message').evaluate("e=>e.classList.contains('show')")
        pg.click('#clear')
        pg.evaluate('d=>{own().forEach((p,i)=>{p.energy=d.energy[i];p.traits[0]=d.phot[i]});world.lights.splice(0,world.lights.length,...d.lights);updateHUD()}',original)
        pg.keyboard.press('t')
        assert pg.locator('#inspect').get_attribute('aria-pressed')=='true'
        pg.click('#pause')
        assert pg.evaluate('paused')
        pg.keyboard.press('t')
        assert pg.locator('#inspect').get_attribute('aria-pressed')=='false'
        pg.keyboard.press('t')
        assert pg.locator('#inspect').get_attribute('aria-pressed')=='true'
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
        hint=pg.locator('.hint').bounding_box()
        if hint:
            for rect in [pg.locator('.mini').bounding_box(),pg.locator('.bottom').bounding_box()]:
                assert hint['x']+hint['width']<=rect['x'] or rect['x']+rect['width']<=hint['x'] or hint['y']+hint['height']<=rect['y'] or rect['y']+rect['height']<=hint['y'],(width,hint,rect)
        assert layout['energy']['height']==3 and layout['energy']['width']>0,layout
        reserve=pg.evaluate('Math.round(100*own().reduce((s,p)=>s+p.energy,0)/Math.max(1,2.7*own().reduce((s,p)=>s+biomass(p),0)))')
        assert layout['val']==f'{reserve}%',layout
        pg.evaluate('for(const p of own())p.energy=p.mass*.1;updateHUD()')
        assert pg.locator('#energyTrack').evaluate("e=>e.classList.contains('low')")
        # A controlled nearby pair tests the real action without depending
        # on whether the random mature fixture happens to contain one.
        pg.evaluate("""()=>{
          const mk=(id,x)=>({id,x,y:900,team:1,angle:0,rx:30,ry:30,role:1,count:3,mass:60,energy:100,traits:[.3,.2,.1],tissue:[0,.8,0,0],members:[id]});
          world=TissueWorld.createTissueWorld({patches:[mk(0,1000),mk(1,1040)],edges:[{a:0,b:1,count:1,conductance:1}]},{food:[],lights:[]});
          live={stage:'tissue',current:world,step:dt=>{world.step(dt);return false}};
          cam={x:1020,y:900};paused=false;tissueView=false;updateHUD();
        }""")
        assert pg.locator('#fusion').is_enabled()
        if width<=500:pg.tap('#fusion')
        else:pg.keyboard.press('e')
        assert pg.evaluate('world.fusionStats.ownFusions===1&&own().length===1&&own()[0].mass===120&&own()[0].energy===200')
        assert pg.locator('#count').inner_text()=='1'
        assert pg.locator('#fusion').is_disabled()
        pg.click('#restart')
        assert pg.evaluate('!paused&&!macro()&&!tissueView&&playing')
        assert pg.locator('#inspect').is_hidden()
        assert not errors,errors
        print('PASS playable HUD',width,height,json.dumps(layout),flush=True)
        pg.close()
    browser.close()
