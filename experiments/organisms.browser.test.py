"""Exercise the actual organism game; benchmark natural mixed-stage progression."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re, shutil, platform

parser=argparse.ArgumentParser()
parser.add_argument('--output',type=Path,default=Path('organism-audit'))
parser.add_argument('--seed',type=int,default=42)
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
root=Path(__file__).parent
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>'+ (root/m[1]).read_text()+'</script>',(root/'organisms.html').read_text())
# The public entry point and the exact offline build tested below must be
# identical. No old prototype may remain at the repository root.
published=(root.parent/'index.html').read_text(encoding='utf-8')
assert published==html,'index.html is stale; run python build.py'
(args.output/'MORPHOTAXIS_organisms.html').write_text(html,encoding='utf-8')
frozen=html.replace('<body>','<body><script>window.__realRAF=requestAnimationFrame.bind(window);window.requestAnimationFrame=()=>0;</script>',1)
def intersects(a,b):
    return min(a['x']+a['width'],b['x']+b['width'])>max(a['x'],b['x']) and min(a['y']+a['height'],b['y']+b['height'])>max(a['y'],b['y'])
with sync_playwright() as pw:
    chromium=os.environ.get('CHROMIUM') or shutil.which('chromium')
    browser=pw.chromium.launch(executable_path=chromium,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    # Headless runners can switch between different CPU/GPU configurations.
    # Record the actual Chromium rendering backend, rather than treating
    # every FPS sample from a different host as a paired comparison.
    session=browser.new_browser_cdp_session()
    try:
        gpu=session.send('SystemInfo.getInfo').get('gpu',{})
    finally:
        session.detach()
    quota=Path('/sys/fs/cgroup/cpu.max')
    environment={'browser':browser.version,'platform':platform.platform(),
                 'logicalCPUs':os.cpu_count(),
                 'availableCPUs':len(os.sched_getaffinity(0)) if hasattr(os,'sched_getaffinity') else os.cpu_count(),
                 'cpuQuota':quota.read_text().strip() if quota.is_file() else None,
                 'graphicsFeatures':gpu.get('featureStatus',{}),
                 'graphicsDevices':[{k:d.get(k) for k in ('vendorId','deviceId','vendorString','deviceString','driverVendor','driverVersion')} for d in gpu.get('devices',[])]}
    (args.output/'environment.json').write_text(json.dumps(environment,indent=2))
    print('BENCHMARK_ENVIRONMENT '+json.dumps(environment),flush=True)
    for width,height in [(1440,900),(1280,700),(850,700),(560,700),(390,844),(320,640)]:
        pg=browser.new_page(viewport={'width':width,'height':height},has_touch=width<=500)
        errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.set_content(frozen)
        pg.click('#start')
        assert pg.locator('#count').inner_text()=='1'
        assert pg.locator('#feed').is_hidden()
        assert pg.locator('#inspect').is_hidden()
        # Read-only observation is discoverable before the first evolution.
        pg.click('#observe')
        assert pg.locator('#observation').is_visible() and pg.evaluate('paused')
        assert pg.locator('#obsTraits li').count()==7
        assert pg.locator('#obsNutrition tr').count()==3
        assert pg.locator('#obsNutrition tr').first.inner_text().split()==['Растения','0.82','4.6']
        assert 'Потомство: ещё' in pg.locator('#obsReproduction').inner_text()
        assert '55' in pg.locator('#obsEvolution').inner_text()
        pg.evaluate('observer.scrollTop=observer.scrollHeight')
        close_box=pg.locator('#obsClose').bounding_box()
        assert close_box['y']>=0 and close_box['y']+close_box['height']<=height,close_box
        pg.keyboard.press('Escape')
        pg.wait_for_function('!observer.open&&!paused',polling=50)
        pg.click('#pause')
        pg.click('#observe')
        pg.click('#obsClose')
        pg.wait_for_function('!observer.open&&paused',polling=50)
        pg.click('#pause')
        assert pg.evaluate('world.totals().stages.every(n=>n>0)')
        pg.keyboard.down('d')
        assert pg.evaluate('input().target.x>core().x')
        pg.keyboard.up('d')
        # The path readout follows actual consumption, not a selection menu.
        assert pg.locator('#phenotype').inner_text()=='Универсал'
        pg.evaluate('world.consume(core(),{type:1,mass:90});updateHUD()')
        assert pg.locator('#phenotype').inner_text()=='Падальщик'
        pg.evaluate('world.consume(core(),{type:2,mass:180});updateHUD()')
        assert pg.locator('#phenotype').inner_text()=='Минерализатор'
        assert pg.evaluate('core().experience[1]===0&&core().traits.reduce((a,b)=>a+b,0)<=DIET_BUDGET+1e-10')
        for stage in range(1,4):
            info=pg.evaluate("""stage=>{
              const p=core(),count=world.organisms.length,id=p.id;
              p.m=STAGES[stage-1].evolve;p.energy=p.m*1.6;
              for(let i=0;i<181;i++)world.evolve(p,1/60);
              updateHUD();cam={x:p.x,y:p.y};zoom=Math.min(2.1,view.w*.15/world.r(p));render(world.time);
              return {same:core()===p&&p.id===id,bodies:world.organisms.length,expected:count,stage:p.stage};
            }""",stage)
            assert info['same'] and info['bodies']==info['expected'] and info['stage']==stage,info
            assert pg.locator('#count').inner_text()==str(stage+1)
            assert pg.locator('#feed').is_visible() and pg.locator('#inspect').is_visible()
            if stage==1:
                pg.click('#inspect');assert pg.locator('#inspect').get_attribute('aria-pressed')=='true'
                pg.click('#inspect')
                pg.click('#guard')
                assert pg.evaluate('mode===3')
                pg.evaluate('placeSignal({x:core().x,y:core().y})')
                assert pg.evaluate('world.signals.at(-1).type===3')
                pg.click('#clear')
                assert pg.evaluate('world.signals.length===0')
            if width in (1440,390):
                pg.screenshot(path=str(args.output/f'stage-{stage+1}-{width}.png'))
            boxes={key:pg.locator(sel).bounding_box() for key,sel in {'stats':'.stats','bottom':'.bottom','mini':'.mini','top':'.top','state':'.state','right':'.right'}.items()}
            for name,b in boxes.items():
                assert b['x']>=-1 and b['y']>=-1 and b['x']+b['width']<=width+1 and b['y']+b['height']<=height+1,(width,stage,name,b)
            for a,b in [('stats','bottom'),('mini','bottom'),('mini','stats'),('top','right'),('state','top'),('state','right')]:
                assert not intersects(boxes[a],boxes[b]),(width,stage,a,b,boxes)
        # Unchanged readouts must not recreate text, trigger attribute writes,
        # or replace the control hint every 100 ms. Real changes still update
        # accessibility, the displayed energy, and button eligibility immediately.
        hud_info=pg.evaluate("""()=>{
          updateHUD();
          const observer=new MutationObserver(()=>{});
          observer.observe(document.getElementById('hud'),{attributes:true,childList:true,characterData:true,subtree:true});
          const p=core(),energy=p.energy,controls=$('controls').firstChild;
          try{
            for(let i=0;i<60;i++)updateHUD();
            const unchanged=observer.takeRecords().length;
            p.energy=0;updateHUD();
            const low=$('energyTrack').getAttribute('aria-valuenow')==='0'&&$('energyTrack').classList.contains('low')&&$('energy').textContent==='0'&&$('split').disabled;
            const changed=observer.takeRecords().length;
            p.energy=energy;updateHUD();
            const restored=$('energy').textContent===energy.toFixed(0)&&$('energyTrack').getAttribute('aria-valuenow')===String(Math.round(Math.min(100,energy/(p.m*2.7)*100)));
            return {unchanged,low,changed,restored,sameControls:controls===$('controls').firstChild};
          }finally{p.energy=energy;updateHUD();observer.disconnect()}
        }""")
        assert hud_info['unchanged']==0 and hud_info['changed']>0,hud_info
        assert hud_info['low'] and hud_info['restored'] and hud_info['sameControls'],hud_info
        # Cached mature bodies require no contour reconstruction on a cache hit.
        # Damage and camera/scale changes still calculate exact geometry.
        cache_info=pg.evaluate("""()=>{
          const c=world.organisms.find(p=>p.stage>0&&p.team!==1),original=organismShape;
          if(!c)throw new Error('Missing mature creature');
          const old={zoom,damage:c.damage,guard:c.chemical[1]},t=world.time;
          let calls=0;
          organismShape=function(...args){calls++;return original(...args)};
          try{
            zoom=.53;c.damage=0;c.chemical[1]=0;
            const cached=organismArt.get(c.id);
            if(cached){organismArtPixels-=cached.size*cached.size;organismArt.delete(c.id)}
            visualOrganism(c,t);const initial=calls;
            visualOrganism(c,t+.005);const hit=calls-initial;
            c.damage=.8;const beforeDamage=calls;
            visualOrganism(c,t+.010);const damage=calls-beforeDamage;
            c.damage=0;zoom=.70;const beforeZoom=calls;
            visualOrganism(c,t+.015);const refresh=calls-beforeZoom;
            return {initial,hit,damage,refresh};
          }finally{organismShape=original;zoom=old.zoom;c.damage=old.damage;c.chemical[1]=old.guard}
        }""")
        assert cache_info=={'initial':1,'hit':0,'damage':1,'refresh':1},cache_info
        # Slow backdrop and fixed vignette must not change foreground geometry,
        # input coordinates or canvas resolution. Small time deltas reuse only
        # the backdrop; a camera move or resize invalidates it immediately.
        layer_info=pg.evaluate("""()=>{
          const dimensions=()=>[waterCanvas,cv,vignetteCanvas].map(c=>[c.width,c.height]);
          const p=core(),x=cam.x,y=cam.y,t=world.time;
          render(t);const first=lastBackground;
          render(t+.005);const reused=first===lastBackground;
          render(t+.05);const refreshed=first!==lastBackground;
          const second=lastBackground;cam.x+=4/zoom;render(t+.05);
          const cameraRefresh=second!==lastBackground;
          cam.x=x;cam.y=y;render(t);updateHUD();
          return {dimensions:dimensions(),expected:[cv.width,cv.height],reused,refreshed,cameraRefresh,
                  pointer:document.elementFromPoint(view.w/2,view.h/2)?.id,
                  own:core()===p};
        }""")
        assert all(d==layer_info['expected'] for d in layer_info['dimensions']),layer_info
        assert layer_info['reused'] and layer_info['refreshed'] and layer_info['cameraRefresh'] and layer_info['own'],layer_info
        assert layer_info['pointer']=='field',layer_info
        pg.set_viewport_size({'width':width+10,'height':height+10})
        pg.wait_for_function('view.w===innerWidth && view.h===innerHeight && cv.width===waterCanvas.width && cv.height===vignetteCanvas.height', polling=50, timeout=10000)
        pg.evaluate('render(world.time);updateHUD()')
        assert pg.evaluate('waterCanvas.width===cv.width && vignetteCanvas.height===cv.height && lastBackground.world===world')
        pg.set_viewport_size({'width':width,'height':height})
        pg.wait_for_function('view.w===innerWidth && view.h===innerHeight', polling=50, timeout=10000)
        # Reach the collective mode via the actual reproduction button.
        pg.evaluate('core().m=740;core().energy=1300;core().cd=0;updateHUD()')
        assert pg.locator('#split').is_enabled()
        pg.click('#split')
        assert pg.locator('#collective').is_visible()
        assert pg.evaluate('world.ownMembers().length===2')
        pg.click('#collective')
        pg.evaluate("core().traits=[1,.15,.1];core().practice=[1,0,0,0,0,0,0];const child=world.ownMembers().find(c=>c!==core());child.traits=[.1,1,.1];child.practice=[0,1,0,0,0,0,0];updateHUD()")
        assert 'Фототроф ×1' in pg.locator('#phenotype').inner_text() and 'Хищник ×1' in pg.locator('#phenotype').inner_text()
        assert pg.locator('#state').inner_text()=='Колония'
        assert pg.locator('#count').inner_text()=='2'
        assert pg.locator('#scaleLabel').inner_text()=='Популяция'
        assert pg.locator('#split').is_hidden() and pg.locator('#fusion').is_hidden()
        assert pg.locator('#inspect').is_hidden() and pg.locator('#collective').is_hidden()
        assert pg.locator('#colonyGoal').is_visible()
        # Inspect actual descendants and locate them without issuing orders.
        pg.click('#observe')
        assert pg.locator('#obsMember option').count()==2
        assert 'Живых: 2' in pg.locator('#obsCensus').inner_text()
        pg.locator('#obsMember').select_option(index=1)
        assert 'Хищник' in pg.locator('#obsPath').inner_text()
        if width in (1440,390,320):
            pg.screenshot(path=str(args.output/f'observation-{width}.png'))
        pg.click('#obsLocate')
        pg.wait_for_function('!observer.open&&!paused&&observedId===world.ownMembers()[1].id&&!autoZoom',polling=50)
        pg.click('#observe')
        pg.click('#obsAll')
        pg.wait_for_function('!observer.open&&!paused&&autoZoom&&observedId===null',polling=50)
        if width<=500:
            touch=pg.context.new_cdp_session(pg)
            pg.evaluate('cam={x:world.W/2,y:world.H/2};zoom=.53;world.signals.splice(0)')
            x,y=width*.45,150
            cx=pg.evaluate('cam.x')
            touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
            touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+40,'y':y}]})
            touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            assert pg.evaluate('world.signals.length===0&&!autoZoom')
            assert pg.evaluate('cam.x')<cx-10
            pg.touchscreen.tap(x,y)
            assert pg.evaluate('world.signals.length===1')
            assert 'в зоне' in pg.locator('#message').inner_text()
            pg.click('#clear')
            touch.detach()
        pg.evaluate('cam={x:core().x,y:core().y};zoom=.53;autoZoom=true;updateHUD()')
        pg.keyboard.down('d')
        assert pg.evaluate('Object.keys(input()).length===0')
        pg.keyboard.up('d')
        pg.keyboard.press('t')
        assert pg.evaluate('!tissueView')
        pg.click('#grow')
        pg.mouse.click(width/2,height/2)
        assert pg.evaluate('world.signals.at(-1)?.type===4&&world.signals.at(-1)?.persistent')
        pg.evaluate('cam={x:core().x,y:core().y};zoom=.53;render(world.time);updateHUD()')
        if width in (1440,390,320):
            pg.screenshot(path=str(args.output/f'colony-{width}.png'))
        boxes={key:pg.locator(sel).bounding_box() for key,sel in {'stats':'.stats','bottom':'.bottom','mini':'.mini','top':'.top','state':'.state','right':'.right'}.items()}
        for name,b in boxes.items():
            assert b['x']>=-1 and b['y']>=-1 and b['x']+b['width']<=width+1 and b['y']+b['height']<=height+1,(width,'colony',name,b)
        for a,b in [('stats','bottom'),('mini','bottom'),('mini','stats'),('top','right'),('state','top'),('state','right')]:
            assert not intersects(boxes[a],boxes[b]),(width,'colony',a,b,boxes)
        pg.evaluate('window.lostFounder=core();core().m=3;advance(1/60,{});updateHUD()')
        assert pg.evaluate('world.collective.active&&core()&&core()!==window.lostFounder&&playing&&!dead')
        assert pg.locator('#count').inner_text()=='1'
        # Exercise the electrical tool through the real toolbar and field.
        # A controlled fixture isolates network logic from food/random motion.
        pg.evaluate("""()=>{
          world=createOrganismWorld(19,{empty:true,renew:false});playing=true;paused=false;dead=false;tissueView=false;
          const a=world.spawn(1300,900,1,160,[.1,.1,.1],400,2),b=world.spawn(1410,900,1,80,[.1,.1,.1],50,1),c=world.spawn(1190,900,1,80,[.1,.1,.1],50,1),d=world.spawn(2400,900,1,80,[.1,.1,.1],100,1);
          window.networkFixture={a,b,c,d};
          window.pinNetwork=steps=>{for(let i=0;i<steps;i++){for(const [p,x] of [[a,1300],[b,1410],[c,1190],[d,2400]]){p.x=x;p.y=900;p.vx=p.vy=0}advance(1/60,{})}cam={x:1300,y:900};zoom=.53;render(world.time);updateHUD()};
          select(0);cam={x:1300,y:900};zoom=.53;lightLayer.clear();updateHUD();render(world.time);
        }""")
        assert pg.locator('#pulse').is_hidden()
        pg.click('#collective')
        assert pg.locator('#pulse').is_visible()
        pg.evaluate('pinNetwork(480)')
        assert 'Распределённая сеть' in pg.locator('#network').inner_text()
        assert pg.evaluate('world.coordination.shared>0')
        pg.click('#pulse')
        pg.mouse.click(width/2,height/2)
        assert pg.evaluate('world.coordination.impulses===1')
        pg.evaluate('pinNetwork(210)')
        pg.mouse.click(width/2,height/2)
        assert pg.evaluate('world.coordination.impulses===2')
        pg.evaluate('pinNetwork(40)')
        assert 'Нервный центр' in pg.locator('#network').inner_text()
        assert pg.evaluate('world.coordinationStatus().counts.central===3 && networkFixture.d.pulseUntil<=world.time && networkFixture.b.pulseUntil>world.time')
        if width in (1440,390,320):
            pg.screenshot(path=str(args.output/f'nerve-centre-{width}.png'))
        boxes={key:pg.locator(sel).bounding_box() for key,sel in {'stats':'.stats','bottom':'.bottom','mini':'.mini','top':'.top','state':'.state','right':'.right'}.items()}
        for name,b in boxes.items():
            assert b['x']>=-1 and b['y']>=-1 and b['x']+b['width']<=width+1 and b['y']+b['height']<=height+1,(width,'network',name,b)
        for a,b in [('stats','bottom'),('mini','bottom'),('mini','stats'),('top','right'),('state','top'),('state','right')]:
            assert not intersects(boxes[a],boxes[b]),(width,'network',a,b,boxes)
        # The automatic mobile camera must keep bodies in the free playfield,
        # not centered behind the lower HUD as the network readout grows.
        pg.evaluate('autoZoom=true;for(let i=0;i<240;i++)updateCamera(1/60,core());render(world.time);updateHUD()')
        if width<=560:
            framing=pg.evaluate("""()=>{
              const bottom=document.querySelector('.stats').getBoundingClientRect().top;
              const bodies=world.ownMembers().map(c=>({id:c.id,x:(c.x-cam.x)*zoom+view.w/2,y:(c.y-cam.y)*zoom+view.h/2,r:world.r(c)*1.5*zoom}));
              return {bottom,bodies,focusArea,zoom};
            }""")
            assert all(b['y']+b['r']<framing['bottom'] and b['y']-b['r']>=50 for b in framing['bodies']),framing
            pg.screenshot(path=str(args.output/f'nerve-auto-camera-{width}.png'))
        pg.evaluate('networkFixture.a.m=3;pinNetwork(40)')
        assert pg.evaluate('world.coordinationStatus().counts.central===0&&core()&&world.collective.active')
        assert pg.locator('#pulse').is_hidden()
        assert pg.evaluate('mode===0')
        print('PASS colony network and pulse controls',width,height,flush=True)
        pg.click('#pause')
        assert pg.locator('#split').is_disabled()
        pg.click('#pause')
        pg.click('#restart')
        assert pg.evaluate('playing&&!paused&&core().stage===0')
        # Earn a result via the actual 30-second territorial hold. The
        # fixture pins bodies only to isolate the session state machine.
        pg.evaluate("""()=>{
          world=createOrganismWorld(8,{empty:true,renew:false});lightLayer.clear();
          const positions=[400,480,560,1800,1880,1960],group=positions.map(x=>world.spawn(x,900,1,80,[.7,.1,.1],180,1));
          world.enterCollective();cam={x:1200,y:900};zoom=.53;
          for(let i=0;i<60*31&&!completed;i++){for(let j=0;j<group.length;j++){group[j].x=positions[j];group[j].y=900;group[j].vx=group[j].vy=0}advance(1/60,{})}
          render(world.time);updateHUD();
        }""")
        assert pg.locator('#menu').is_visible() and pg.locator('#continue').is_visible()
        assert pg.locator('#menuTitle').inner_text()=='Сверхколония сформирована'
        assert pg.evaluate('completed&&paused&&!dead&&world.collective.supercolony')
        assert pg.locator('#resultLiving').inner_text()=='6'
        finish_time=pg.evaluate('world.time')
        pg.keyboard.press('Escape')
        pg.evaluate('frame(10000)')
        assert pg.evaluate('paused&&world.time')==finish_time
        for id in ['menuTitle','outcomeCopy','outcomeSummary','start','continue']:
            box=pg.locator('#'+id).bounding_box()
            assert box['x']>=-1 and box['y']>=-1 and box['x']+box['width']<=width+1 and box['y']+box['height']<=height+1,(width,id,box)
        if width in (1440,390,320):
            pg.screenshot(path=str(args.output/f'outcome-{width}.png'))
        pg.click('#continue')
        assert pg.locator('#menu').is_hidden() and pg.evaluate('completed&&!paused&&!dead')
        # Restoration after the first result must not interrupt free play again.
        pg.evaluate('world.collective.supercolony=false;world.collective.stable=30;advance(.05,{});render(world.time);updateHUD()')
        assert pg.locator('#menu').is_hidden()
        pg.evaluate('world.organisms.forEach(c=>c.m=3);acc=1/60;frame(10020)')
        assert pg.locator('#menu').is_visible() and pg.locator('#continue').is_hidden()
        assert pg.locator('#menuTitle').inner_text()=='Колония погибла'
        pg.click('#start')
        assert pg.evaluate('!completed&&!paused&&!dead&&core().stage===0')
        assert pg.locator('#message').inner_text()=='' and not pg.evaluate("$('message').classList.contains('show')")
        assert pg.locator('#menu').is_hidden()
        print('PASS session result, continued life, extinction and restart',width,height,flush=True)
        assert not errors,errors
        if width==1440:
            parity=pg.evaluate("""()=>{
              let max=0,total=0,n=0;
              for(let type=0;type<5;type++)for(const fade of [1,.5,.1])for(const size of [96,384,1024]){
                const a=document.createElement('canvas'),b=document.createElement('canvas');a.width=a.height=b.width=b.height=size;const x=a.getContext('2d'),y=b.getContext('2d');
                for(const c of [x,y]){c.fillStyle='#10272a';c.fillRect(0,0,size,size)}
                const r=size/2,g=x.createRadialGradient(r,r,0,r,r,r);g.addColorStop(0,rgba(signalColors[type],fade*.13));g.addColorStop(1,rgba(signalColors[type],0));x.fillStyle=g;x.fillRect(0,0,size,size);
                y.globalAlpha=fade;y.drawImage(signalGlow(type),0,0,size,size);y.globalAlpha=1;
                const u=x.getImageData(0,0,size,size).data,v=y.getImageData(0,0,size,size).data;for(let i=0;i<u.length;i++){const d=Math.abs(u[i]-v[i]);max=Math.max(max,d);total+=d;n++}
              }
              return {max,mae:total/n,cache:signalGlows.size,reused:signalGlow(0)===signalGlow(0)};
            }""")
            assert parity['max']<=8 and parity['mae']<1 and parity['cache']==5 and parity['reused'],parity
            print('PASS signal glow color and fade parity '+json.dumps(parity),flush=True)
        # Controlled ecological feedback fixture: the player sees effective
        # rather than nominal light, actual dietary yields and a dispersal hint.
        pg.evaluate("""()=>{
          world=createOrganismWorld(5,{empty:true,renew:false});lightLayer.clear();
          for(let i=0;i<8;i++){const a=i*Math.PI/4;world.spawn(1300+Math.cos(a)*24,900+Math.sin(a)*24,i<5?1:2,160,[.95,.05,.05],264,2)}
          world.enterCollective();world.step(1/60,{});cam={x:1300,y:900};zoom=.53;updateHUD();render(world.time);
        }""")
        assert 'не хватает света' in pg.locator('#colonyGoal').inner_text()
        assert pg.evaluate('world.lightZones()[3].share<.6')
        pg.click('#observe')
        assert pg.locator('#obsLightWarning').is_visible()
        assert pg.locator('#obsNutrition tr').first.inner_text().split()==['Растения','0.92','6.3']
        assert pg.evaluate("Number.parseInt($('obsLight').textContent)===Math.round(world.lightAccess(core()).effective*100)")
        if width in (1440,390,320):
            pg.locator('#obsNutrition').scroll_into_view_if_needed()
            pg.screenshot(path=str(args.output/f'nutrition-{width}.png'))
        pg.click('#obsClose')
        pg.wait_for_function('!observer.open&&!paused',polling=50)
        assert not errors,errors
        print('PASS resource pressure feedback',width,height,flush=True)
        # Real toolbar/scene/minimap controls must allow changing one territory
        # without destroying the other ecological decisions.
        pg.evaluate("""()=>{
          world=createOrganismWorld(5,{empty:true,renew:false});lightLayer.clear();
          world.spawn(1300,600,1,65,[.10,.10,.7],30,1);
          world.spawn(1450,600,1,125,[.1,.1,.7],160,1);
          world.spawn(2200,1400,1,65,[.1,.1,.7],100,1);
          world.enterCollective();world.mark(1300,600,2);world.mark(1350,600,4);world.mark(2200,1400,0);
          world.step(1/60,{});cam={x:1300,y:600};zoom=.53;updateHUD();render(world.time);
          window.markerBefore=world.signals.slice();
        }""")
        assert 'метки 3/8' in pg.locator('#network').inner_text()
        pg.click('#network')
        assert pg.locator('#obsMarkerCount').inner_text()=='3/8'
        assert 'мало энергии: 1' in pg.locator('.marker-row').first.inner_text()
        if width in (1440,390,320):
            pg.screenshot(path=str(args.output/f'markers-{width}.png'))
        pg.get_by_role('button',name='Убрать метку 2',exact=True).click()
        assert pg.locator('#obsMarkerCount').inner_text()=='2/8'
        assert pg.evaluate('world.signals.length===2&&world.signals[0]===markerBefore[0]&&world.signals[1]===markerBefore[2]')
        pg.get_by_role('button',name='Перенести метку 1',exact=True).click()
        pg.wait_for_function('!observer.open&&!paused&&movingMarker===markerBefore[0]',polling=50)
        assert 'Перенос' in pg.locator('#network').inner_text()
        mini=pg.locator('#mini').bounding_box()
        pg.mouse.click(mini['x']+mini['width']*.75,mini['y']+mini['height']*.75)
        assert pg.evaluate('world.signals.length===2&&world.signals[0]===markerBefore[0]&&Math.abs(world.signals[0].x-world.W*.75)<20&&movingMarker===null')
        pg.click('#network')
        pg.get_by_role('button',name='Перенести метку 2',exact=True).click()
        pg.wait_for_function('!observer.open&&!paused&&movingMarker===markerBefore[2]',polling=50)
        pg.keyboard.press('Escape')
        assert pg.evaluate('!paused&&movingMarker===null&&world.signals.length===2')
        pg.click('#network')
        pg.get_by_role('button',name='Перенести метку 1',exact=True).click()
        pg.wait_for_function('!observer.open&&!paused&&movingMarker===markerBefore[0]',polling=50)
        pg.click('#feed')
        assert pg.evaluate('movingMarker===null&&world.signals.length===2')
        assert not errors,errors
        print('PASS individual marker editing',width,height,flush=True)
        print('PASS organism HUD',width,height,flush=True)
        pg.close()

    pg=browser.new_page(viewport={'width':1440,'height':900})
    errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.set_content(html)
    pg.evaluate("""seed=>{
      paused=true;playing=true;dead=false;tissueView=false;autoZoom=false;zoom=.53;acc=0;
      world=createOrganismWorld(seed);document.getElementById('menu').hidden=true;
      lightLayer.clear();
      let ticks=0,rendered=0,target=null;
      const start=world.totals(),original=advance,originalRender=render;
      advance=function(dt){
        const p=core();if(!p)return;
        if(ticks%20===0){let best=-1;for(const f of world.food){const d=Math.hypot(f.x-p.x,f.y-p.y),v=f.mass*(f.type===0?2:1)/(d+25);if(v>best){best=v;target=f}}}
        ticks++;original(dt,{target});
      };
      render=function(t){rendered++;originalRender(t)};
      function snapshot(){
        const a=world.totals(),l=world.ledger,p=core();
        return {...a,stage:p?.stage,time:world.time,player:p?.id,finite:world.organisms.every(c=>Number.isFinite(c.m)&&Number.isFinite(c.energy)&&c.m>=4&&c.energy>=0),
          massError:a.mass-start.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste+l.detritusMass,
          energyError:a.energy-start.energy-l.foodEnergy-l.solarEnergy-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow+l.detritusEnergy};
      }
      window.__organismAudit={
        growTo(seconds){paused=true;while(ticks<seconds*60&&core())advance(1/60);const p=core();if(p)cam={x:p.x,y:p.y};updateHUD();render(world.time);return snapshot()},
        snapshot,rendered:()=>rendered
      };
    }""",args.seed)
    def measure():
        return pg.evaluate("""duration=>new Promise(resolve=>{
          const start=performance.now(),simStart=world.time,framesStart=window.__organismAudit.rendered();let previous=null;const intervals=[];
          function measure(now){if(previous!==null)intervals.push(now-previous);previous=now;if(now-start<duration){requestAnimationFrame(measure);return}
            paused=true;const wall=(now-start)/1000,frames=window.__organismAudit.rendered()-framesStart;intervals.sort((a,b)=>a-b);
            resolve({fps:frames/wall,frames,wall,simulatedPerWallSecond:(world.time-simStart)/wall,p95FrameMs:intervals[Math.floor(intervals.length*.95)],p99FrameMs:intervals[Math.floor(intervals.length*.99)],longestFrameMs:intervals.at(-1),frameIntervals:intervals.length,intervalsOver20Ms:intervals.filter(v=>v>20).length,intervalsOver33_5Ms:intervals.filter(v=>v>33.5).length,after:window.__organismAudit.snapshot()});
          }requestAnimationFrame(measure);
        })""",8000)

    reports=[]
    for seconds in [30,90,240,600]:
        scene=pg.evaluate('s=>window.__organismAudit.growTo(s)',seconds)
        assert scene['finite'] and scene['player'] and scene['bodies']<=120 and max(abs(scene['massError']),abs(scene['energyError']))<1e-5,scene
        assert scene['stages'][0]>0 and sum(scene['stages'][1:])>0,scene
        pg.screenshot(path=str(args.output/f'overview-{seconds}.png'))
        pg.evaluate('acc=0;paused=false')
        result=measure()
        row={'seed':args.seed,'requestedAge':seconds,'scene':scene,**result,'pageErrors':errors.copy()}
        reports.append(row);(args.output/'report.json').write_text(json.dumps(reports,indent=2))
        print(json.dumps(row),flush=True)
        assert result['frames']>0 and result['after']['player'] and not errors,row
        assert 0<=result['intervalsOver33_5Ms']<=result['intervalsOver20Ms']<=result['frameIntervals'],row
        assert 0<result['p95FrameMs']<=result['p99FrameMs']<=result['longestFrameMs'],row
        assert result['simulatedPerWallSecond']>.8,row
        assert result['after']['finite'] and max(abs(result['after']['massError']),abs(result['after']['energyError']))<1e-5,row
    assert reports[2]['scene']['stage']==3,reports[2]
    assert reports[3]['scene']['stage']==3,reports[3]
    assert all(n>0 for n in reports[3]['after']['stages']),reports[3]
    # Also exercise the actual player camera after the wide-zoom stress test.
    # This is a separate measurement, not a replacement for the four overview samples.
    pg.evaluate('autoZoom=true;acc=0;paused=false')
    pg.wait_for_timeout(2000)
    pg.evaluate('paused=true')
    normal_scene=pg.evaluate('window.__organismAudit.snapshot()')
    camera=pg.evaluate('({zoom,autoZoom,dpr:view.dpr,width:view.w,height:view.h})')
    pg.screenshot(path=str(args.output/'normal-camera-mature.png'))
    pg.evaluate('acc=0;paused=false')
    normal_result=measure()
    normal_row={'seed':args.seed,'mode':'auto-camera','camera':camera,'scene':normal_scene,**normal_result,'pageErrors':errors.copy()}
    (args.output/'normal-camera-report.json').write_text(json.dumps(normal_row,indent=2))
    print(json.dumps(normal_row),flush=True)
    assert camera['autoZoom'] and normal_result['frames']>0 and normal_result['after']['player'] and not errors,normal_row
    assert 0<=normal_result['intervalsOver33_5Ms']<=normal_result['intervalsOver20Ms']<=normal_result['frameIntervals'],normal_row
    assert 0<normal_result['p95FrameMs']<=normal_result['p99FrameMs']<=normal_result['longestFrameMs'],normal_row
    assert normal_result['simulatedPerWallSecond']>.8,normal_row
    assert normal_result['after']['finite'] and max(abs(normal_result['after']['massError']),abs(normal_result['after']['energyError']))<1e-5,normal_row
    assert normal_result['after']['stage']==3 and all(n>0 for n in normal_result['after']['stages']),normal_row
    # Evolution is governed by available resources, not a wall-clock deadline.
    # Keep performance measurements on real gameplay, without spawning fixtures.
    print('PASS ten-minute browser evolution and mixed-stage coexistence',flush=True)
    pg.close()
    # Natural cell-to-supercolony playthrough using real game controls and
    # the same world-step path as interactive gameplay; no stage/mass fixtures.
    pg=browser.new_page(viewport={'width':1440,'height':900})
    errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.set_content(frozen)
    pg.click('#start')
    pg.add_script_tag(content=(root/'territory-replay.js').read_text())
    outcome=pg.evaluate("""()=>{
      world=createOrganismWorld(42);playing=true;paused=false;dead=false;tissueView=false;
      lightLayer.clear();select(0);const p=core(),initial=world.totals();
      const pilot=createTerritoryPilot(world,{divide,enter:enterColony,mark(x,y,type){select(type);return placeSignal({x,y})},move(s,x,y){select(s.type);movingMarker=s;return placeSignal({x,y})},remove(s){return world.removeMarker(s)},advance});
      for(let i=0;i<60*720&&pilot.step();i++){}
      const enteredAt=pilot.enteredAt;
      const status=world.colonyStatus(),totals=world.totals(),l=world.ledger,own=world.ownMembers();
      if(own.length){cam={x:own.reduce((v,c)=>v+c.x,0)/own.length,y:own.reduce((v,c)=>v+c.y,0)/own.length};zoom=.53}
      render(world.time);updateHUD();
      return {enteredAt,establishedAt:world.collective.establishedAt,status,totals,stats:world.stats,paths:own.map(c=>specialization(c).id),coordination:world.coordinationStatus(),dietBound:world.organisms.every(c=>c.traits.reduce((a,b)=>a+b,0)<=DIET_BUDGET+1e-10&&c.practice.length===7),
         massError:totals.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste+l.detritusMass,
         energyError:totals.energy-initial.energy-l.foodEnergy-l.solarEnergy-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow+l.detritusEnergy};
    }""")
    print('NATURAL_SUPERCOLONY '+json.dumps(outcome),flush=True)
    (args.output/'supercolony-report.json').write_text(json.dumps(outcome,indent=2))
    assert outcome['status']['supercolony'] and outcome['status']['ready'] and outcome['status']['count']>=6,outcome
    assert outcome['dietBound'] and len(outcome['paths'])==outcome['status']['count'],outcome
    assert outcome['enteredAt'] is not None and outcome['establishedAt'] is not None and outcome['stats']['autoBirths']>0,outcome
    assert max(abs(outcome['massError']),abs(outcome['energyError']))<1e-5 and not errors,outcome
    assert pg.locator('#menuTitle').inner_text()=='Сверхколония сформирована'
    assert pg.locator('#resultLiving').inner_text()==str(outcome['status']['count'])
    assert pg.locator('#resultBirths').inner_text()==str(outcome['stats']['divisions'])
    assert pg.evaluate('completed&&paused&&!dead')
    pg.screenshot(path=str(args.output/'natural-victory.png'))
    pg.click('#continue')
    assert pg.locator('#menu').is_hidden() and pg.evaluate('completed&&!paused&&!dead')
    assert pg.locator('#state').inner_text()=='Сверхколония'
    assert pg.locator('#count').inner_text()==str(outcome['status']['count'])
    pg.screenshot(path=str(args.output/'supercolony.png'))
    print('PASS natural cell-to-supercolony browser gameplay',flush=True)
    pg.close()
    # Full natural game using each mature coordination path. No mass,
    # evolution or population fixtures; all actions pass through game controls.
    for strategy in ('central','distributed'):
        pg=browser.new_page(viewport={'width':1440,'height':900})
        errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.set_content(frozen)
        pg.click('#start')
        pg.add_script_tag(content=(root/'colony-replay.js').read_text())
        pg.evaluate("""strategy=>{
          world=createOrganismWorld(42);lightLayer.clear();select(0);
          window.matureInitial=world.totals();
          window.maturePilot=createMatureColonyPilot(world,{
            divide,enter:enterColony,mark(x,y,type){select(type);placeSignal({x,y})},
            clear:()=>$('clear').click(),pulse(x,y){select(5);return placeSignal({x,y})},advance,
            resume(){window.matureVictory={time:world.time,title:$('menuTitle').textContent,completed,paused};$('continue').click()}
          },strategy)
        }""",strategy)
        # Bound each evaluation to ten seconds of simulated play.
        for chunk in range(90):
            running=pg.evaluate("""()=>{let running=true;for(let i=0;i<600&&running;i++)running=maturePilot.step();return running}""")
            if not running:break
        result=pg.evaluate("""()=>{
          const report=maturePilot.report(),totals=world.totals(),l=world.ledger,initial=matureInitial;
          return {...report,time:world.time,victory:window.matureVictory,completed,paused,dead,
            massError:totals.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste+l.detritusMass,
            energyError:totals.energy-initial.energy-l.foodEnergy-l.solarEnergy-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow+l.detritusEnergy}
        }""")
        print('MATURE_BROWSER_STRATEGY '+json.dumps(result),flush=True)
        (args.output/f'mature-{strategy}-report.json').write_text(json.dumps(result,indent=2))
        assert result['status']['supercolony'] and result['status']['ready'] and result['held']>=30,result
        assert result['completed'] and not result['paused'] and not result['dead'],result
        assert result['victory']['title']=='Сверхколония сформирована' and result['victory']['completed'] and result['victory']['paused'],result
        if strategy=='central':
            assert result['network']['counts']['central']>0 and result['hubAt'] is not None and result['network']['impulses']>0,result
        else:
            assert result['network']['counts']['distributed']>0 and result['network']['impulses']==0 and not result['everCentral'],result
        assert max(abs(result['massError']),abs(result['energyError']))<1e-5 and not errors,result
        pg.evaluate('autoZoom=true;updateHUD();for(let i=0;i<240;i++)updateCamera(1/60,core());render(world.time);updateHUD()')
        assert pg.locator('#menu').is_hidden() and pg.locator('#state').inner_text()=='Сверхколония'
        pg.screenshot(path=str(args.output/f'mature-{strategy}.png'))
        print('PASS natural mature browser strategy',strategy,flush=True)
        # Measure actual live rendering and simulation with the same naturally
        # evolved colony, not just an isolated mature organism or a fixture.
        pg.evaluate("""()=>{
          const originalRender=render,start=matureInitial;let rendered=0;
          render=function(t){rendered++;originalRender(t)};
          window.__organismAudit={rendered:()=>rendered,snapshot(){
            const a=world.totals(),l=world.ledger,p=core();
            return {...a,time:world.time,player:p?.id,own:world.ownMembers().length,signals:world.signals.length,network:world.coordinationStatus().mode,supercolony:world.collective.supercolony,finite:world.organisms.every(c=>Number.isFinite(c.m)&&Number.isFinite(c.energy)&&c.m>=4&&c.energy>=0),
            massError:a.mass-start.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste+l.detritusMass,
            energyError:a.energy-start.energy-l.foodEnergy-l.solarEnergy-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow+l.detritusEnergy};
          }};
          window.requestAnimationFrame=window.__realRAF;last=0;acc=0;requestAnimationFrame(frame);
        }""")
        scene=pg.evaluate('window.__organismAudit.snapshot()')
        timing=measure()
        mature_row={'strategy':strategy,'mode':'live-supercolony','scene':scene,**timing,'pageErrors':errors.copy()}
        print('MATURE_FRAME_TIMING '+json.dumps(mature_row),flush=True)
        (args.output/f'mature-{strategy}-timing.json').write_text(json.dumps(mature_row,indent=2))
        assert timing['frames']>0 and timing['simulatedPerWallSecond']>.8 and timing['after']['player'] and timing['after']['finite'] and not errors,mature_row
        assert max(abs(timing['after']['massError']),abs(timing['after']['energyError']))<1e-5,mature_row
        assert 0<timing['p95FrameMs']<=timing['p99FrameMs']<=timing['longestFrameMs'],mature_row
        pg.screenshot(path=str(args.output/f'mature-{strategy}-live.png'))
        pg.close()
    browser.close()
