"""Measure the current game without reconstructing the simulation from a fixture.

The driver uses ordinary steering, division and chemical signals. It advances
the same live world between checkpoints, and measures real full render frames
while that world continues playing. No artificial multiplication of biomass.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re, shutil

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--seed',type=int,default=43)
parser.add_argument('--ages',type=int,nargs='+',default=[60,240,480])
parser.add_argument('--seconds',type=float,default=8)
parser.add_argument('--output',type=Path,default=Path('playthrough-audit'))
parser.add_argument('--baseline-world',type=Path,help='paired ABBA comparison against an earlier tissue-world.js')
parser.add_argument('--profile',action='store_true',help='separate inclusive CPU stage diagnostic, not comparable to plain FPS')
parser.add_argument('--direct-compare',action='store_true',help='compare adaptive vs direct drawing on the mature live scene')
parser.add_argument('--policy',choices=['baseline','adaptive','light'],default='baseline')
args=parser.parse_args()
assert args.ages==sorted(set(args.ages)) and min(args.ages)>=1
assert args.seconds>=1
args.output.mkdir(parents=True,exist_ok=True)
root=Path(__file__).parent
def build_html(variant):
    def inline(m):
        path=args.baseline_world if args.baseline_world and variant=='old' and m[1]=='tissue-world.js' else root/m[1]
        return '<script>'+path.read_text()+'</script>'
    def profile_inline(m):
        code=inline(m)
        if args.profile:
            stages={'tissue-world.js':['fields','transport','pursuitFields','resolveContacts','growNetwork','differentiate','updateOrgans','replenishFood'],
                    'tissue-render.js':['prepareGeometry','renderOrganOverview','organContour','drawAnatomy','drawEffects','canReuse','snapshot']}
            for name in stages.get(m[1],[]):
                prefix='function '+name+'('
                assert code.count(prefix)==1,(m[1],name)
                label=m[1]+':'+name
                code=code.replace(prefix,
                    'function '+name+'(...args){const start=performance.now();try{return '+name+
                    'Measured(...args)}finally{window.__profileAdd?.('+json.dumps(label)+',performance.now()-start)}}\nfunction '+name+'Measured(')
        return code
    html=re.sub(r'<script src="([^"]+)"></script>',profile_inline,(root/'live.html').read_text())
    if args.direct_compare and variant=='new':
        old='if(directRemaining>0){directRemaining--;saved=null;stats.directFrames++;'
        assert html.count(old)==1
        html=html.replace(old,'if(true){directRemaining=0;saved=null;stats.directFrames++;')
    policy_script='<script>'+ (root/'strategy-policy.js').read_text()+'</script>'
    return html.replace('</body>',policy_script+'</body>',1)
paired=bool(args.baseline_world or args.direct_compare)
assert not (args.baseline_world and args.direct_compare)
variants=['old','new','new','old'] if paired else ['new']
if paired:
    assert len(args.ages)==1,'paired comparison must replay one exact age per variant'
driver="""({seed,policy})=>{
  paused=true;playing=true;dead=false;tissueView=false;autoZoom=false;acc=0;
  document.getElementById('menu').hidden=true;
  live=LiveTransition.createLiveWorld(seed);world=live.current;
  tissueLayer.clear();lightLayer.clear();keys.clear();pointer.down=false;
  cam={x:world.W/2,y:world.H/2};zoom=.53;
  const nearestLight=(w,c)=>w.lights.reduce((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)<Math.hypot(b.x-c.x,b.y-c.y)?a:b);
  let cellTicks=0,postTicks=0,initial=null,rendered=0;
  const original=advanceSession;
  advanceSession=function(dt,command){
    if(!macro()){
      const w=world,o=own(),c=o[0];if(!c)throw Error('player died before handoff');
      if(!w.colonyEstablished&&cellTicks%30===0){
        const ready=o.filter(c=>c.m>=39&&c.energy>=c.m*1.7&&c.cd<=0&&c.degree<3).sort((a,b)=>b.m-a.m)[0];if(ready)w.split(ready);
      }
      let best=null,score=-1;
      for(const p of w.food){const d=Math.hypot(p.x-c.x,p.y-c.y),v=p.mass*(p.type===0?2:1)/(d+25);if(v>score){best=p;score=v}}
      if(o.length>=3&&cellTicks%240===0){
        const center={x:o.reduce((s,c)=>s+c.x,0)/o.length,y:o.reduce((s,c)=>s+c.y,0)/o.length},light=nearestLight(w,center);
        w.signals.splice(0);w.mark(light.x,light.y,0);w.mark(light.x,light.y,4);
      }
      cellTicks++;
      const changed=original(dt,best?{target:best}:{});
      if(changed)initial=world.totals();
      return changed;
    }
    const o=own();
    if(postTicks%240===0&&o.length){
      StrategyPolicy.steer(world,o,policy,postTicks);
    }
    postTicks++;return original(dt,{});
  };
  const realRender=render;
  render=function(t){rendered++;return realRender(t)};
  function state(){return JSON.stringify({patches:world.patches,edges:world.edges,food:world.food,signals:world.signals,ledger:world.ledger,rng:world.nutrientRandomState,history:world.history,time:world.time})}
  function snapshot(){
    const t=world.totals(),l=world.ledger,o=own(),active=world.patches.filter(p=>p.mass>0).length;
    const errs={mass:t.mass-initial.mass-l.foodMass-l.solarMass+l.starvation+l.predationWaste,
      energy:t.energy-initial.energy-l.foodEnergy-l.solar-l.predationEnergy+l.metabolism+l.growthEnergy+l.overflow};
    return {postSeconds:postTicks/60,time:world.time,transition:live.transition,active,slots:world.patches.length,
      own:o.length,ownMass:o.reduce((s,p)=>s+p.mass,0),ownEnergy:o.reduce((s,p)=>s+p.energy,0),
      food:world.food.length,nutrients:{...world.nutrientStats},growth:{...world.growthStats},
      totals:t,errors:errs,finite:world.patches.every(p=>Number.isFinite(p.mass)&&Number.isFinite(p.energy)&&p.mass>=0&&p.energy>=0)};
  }
  window.__playthrough={
    growTo(age){
      paused=true;
      while(!macro()&&cellTicks<180*60)advanceSession(1/60,{});
      if(!macro())throw Error('natural handoff not reached');
      while(postTicks<age*60&&own().length)advanceSession(1/60,{});
      const o=own();
      if(o.length)cam={x:o.reduce((s,p)=>s+p.x/o.length,0),y:o.reduce((s,p)=>s+p.y/o.length,0)};
      const before=state();updateHUD();render(world.time);
      if(before!==state())throw Error('HUD or renderer changed simulation state');
      return snapshot();
    },
    snapshot,rendered:()=>rendered
  };
}"""
with sync_playwright() as pw:
    executable=os.environ.get('CHROMIUM') or shutil.which('chromium')
    b=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    reports=[]
    for index,variant in enumerate(variants):
        pg=b.new_page(viewport={'width':1440,'height':900})
        errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.set_content(build_html(variant))
        pg.evaluate(driver,{'seed':args.seed,'policy':args.policy})
        for age in args.ages:
            scene=pg.evaluate('age=>window.__playthrough.growTo(age)',age)
            state=pg.evaluate('JSON.stringify({patches:world.patches,edges:world.edges,food:world.food,signals:world.signals,ledger:world.ledger,rng:world.nutrientRandomState})')
            import hashlib
            stateHash=hashlib.sha256(state.encode()).hexdigest()
            if paired and reports:
                assert stateHash==reports[0]['stateHash'],'paired initial state drift'
            assert scene['finite'] and max(abs(v) for v in scene['errors'].values())<1e-5,scene
            assert scene['own']>0,scene
            pg.screenshot(path=str(args.output/f'overview-{age}-{index}-{variant}.png'))
            if args.profile:
                pg.evaluate("""()=>{
                  window.__profile={};window.__profileAdd=(name,ms)=>{const a=window.__profile[name]||=([]);a.push(ms)};
                  const wrap=(fn,name)=>function(...args){const start=performance.now();try{return fn.apply(this,args)}finally{window.__profileAdd(name,performance.now()-start)}};
                  render=wrap(render,'render');world.step=wrap(world.step,'simulation');updateHUD=wrap(updateHUD,'HUD');
                  visualWater=wrap(visualWater,'water');visualFood=wrap(visualFood,'food');visualVignette=wrap(visualVignette,'vignette');
                  tissueLayer.render=wrap(tissueLayer.render,'tissue');lightLayer.render=wrap(lightLayer.render,'light');
                }""")
            pg.evaluate('acc=0;paused=false')
            result=pg.evaluate("""duration=>new Promise(resolve=>{
              const start=performance.now(),simStart=world.time,framesStart=window.__playthrough.rendered();let previous=null;const intervals=[];
              function measure(now){if(previous!==null)intervals.push(now-previous);previous=now;
                if(now-start<duration){requestAnimationFrame(measure);return}
                paused=true;const wall=(now-start)/1000,frames=window.__playthrough.rendered()-framesStart;intervals.sort((a,b)=>a-b);
                resolve({fps:frames/wall,frames,wall,simulated:world.time-simStart,simulatedPerWallSecond:(world.time-simStart)/wall,
                  p95FrameMs:intervals[Math.min(intervals.length-1,Math.floor(intervals.length*.95))]??null,alive:!dead,after:window.__playthrough.snapshot()});
              }requestAnimationFrame(measure);
            })""",args.seconds*1000)
            row={'variant':variant,'seed':args.seed,'policy':args.policy,'requestedAge':age,'scene':scene,'stateHash':stateHash,**result,'pageErrors':errors.copy()}
            if args.profile:
                row['profile']=pg.evaluate("""()=>Object.fromEntries(Object.entries(window.__profile).map(([k,a])=>[k,{calls:a.length,totalMs:a.reduce((s,v)=>s+v,0),meanMs:a.reduce((s,v)=>s+v,0)/a.length}]))""")
            reports.append(row)
            (args.output/'report.json').write_text(json.dumps(reports,indent=2))
            print(json.dumps(row),flush=True)
            assert result['frames']>0 and result['simulated']>0 and result['alive'] and not errors,row
            assert result['after']['finite'] and max(abs(v) for v in result['after']['errors'].values())<1e-5,row
        pg.close()
    b.close()

if paired:
    import statistics
    means={v:statistics.mean(q['fps'] for q in reports if q['variant']==v) for v in variants}
    summary={'meanFPS':means,'relativePercent':100*(means['new']/means['old']-1),'stateHash':reports[0]['stateHash'],'runs':reports}
    (args.output/'paired-report.json').write_text(json.dumps(summary,indent=2))
    print(json.dumps({k:v for k,v in summary.items() if k!='runs'}),flush=True)
