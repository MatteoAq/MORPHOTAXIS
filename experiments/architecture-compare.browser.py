"""Paired full-game benchmark using a real cellular checkpoint, not invented cells.
Cell and tissue variants replay the same seed and gameplay to the same age.
The tissue variant uses the actual handoff function. Equal biomass and energy
are asserted at the comparison point, not after divergent simulation.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os, re, statistics

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--age',type=int,default=49)
parser.add_argument('--seed',type=int,default=43)
parser.add_argument('--seconds',type=float,default=6)
parser.add_argument('--zoom',type=float,default=.53)
parser.add_argument('--single',choices=('cell','tissue'))
parser.add_argument('--output',type=Path,default=Path('architecture-audit'))
args=parser.parse_args()
assert args.age>0 and args.seconds>=1 and args.zoom>0
args.output.mkdir(parents=True,exist_ok=True)
root=Path(__file__).parent
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>'+ (root/m[1]).read_text()+'</script>',(root/'live.html').read_text())
html += '<script>'+ (root/'cell-checkpoint.js').read_text()+'</script>'
variants=[args.single] if args.single else ['cell','tissue','tissue','cell']
results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    for i,variant in enumerate(variants):
        pg=browser.new_page(viewport={'width':1440,'height':900})
        errors=[]
        pg.on('pageerror',lambda e: errors.append(str(e)))
        pg.set_content(html)
        scene=pg.evaluate("""({seed,age,variant,z})=>{
          paused=true;playing=true;dead=false;tissueView=false;autoZoom=false;acc=0;
          document.getElementById('menu').hidden=true;
          const cell=CellCheckpoint.growCellCheckpoint(createWorld,seed,age);
          const base=CellCheckpoint.cellTotals(cell);
          world=variant==='cell'?cell:LiveTransition.importLivingWorld(cell);
          live={stage:variant,current:world,step:(dt,input)=>{world.step(dt,input);return false}};
          const totals=variant==='cell'?CellCheckpoint.cellTotals(world):world.totals();
          if(Math.abs(base.mass-totals.mass)>1e-6||Math.abs(base.energy-totals.energy)>1e-6)throw Error('paired mass or energy mismatch');
          const origin={x:cell.W/2,y:cell.H/2};
          cam={...origin};zoom=z;keys.clear();pointer.down=false;
          tissueLayer.clear();lightLayer.clear();
          const original=render;let rendered=0;
          render=function(t){cam={...origin};zoom=z;rendered++;return original(t)};
          window.__rendered=()=>rendered;
          updateHUD();render(world.time);
          return {base,totals,time:world.time,zoom:z,visible:organisms().filter(c=>biomass(c)>0&&Math.abs(c.x-origin.x)<view.w/z/2+100&&Math.abs(c.y-origin.y)<view.h/z/2+100).length};
        }""",{'seed':args.seed,'age':args.age,'variant':variant,'z':args.zoom})
        pg.screenshot(path=str(args.output/f'{args.age}-{i}-{variant}.png'))
        pg.evaluate('paused=false')
        measured=pg.evaluate("""duration=>new Promise(resolve=>{
          const start=performance.now(),simStart=world.time,framesStart=window.__rendered();let previous=null;const intervals=[];
          function measure(now){if(previous!==null)intervals.push(now-previous);previous=now;
           if(now-start<duration){requestAnimationFrame(measure);return}
           paused=true;const wall=(now-start)/1000,frames=window.__rendered()-framesStart;intervals.sort((a,b)=>a-b);
           resolve({fps:frames/wall,rafFps:intervals.length/wall,frames,wall,simulated:world.time-simStart,p95FrameMs:intervals[Math.min(intervals.length-1,Math.floor(intervals.length*.95))]??null,alive:!dead});
          }requestAnimationFrame(measure);
        })""",args.seconds*1000)
        row={'variant':variant,'age':args.age,'seed':args.seed,'scene':scene,**measured,'errors':errors}
        print(json.dumps(row),flush=True);results.append(row)
        assert not errors,errors
        assert measured['frames']>0 and measured['simulated']>0 and measured['alive'],row
        pg.close()
    browser.close()
base=results[0]['scene']['base']
assert all(r['scene']['base']==base for r in results),'checkpoint replay drift'
report={'age':args.age,'base':base,'runs':results,'means':{v:{'fps':statistics.mean(q['fps'] for q in results if q['variant']==v),'simulatedPerWallSecond':statistics.mean(q['simulated']/q['wall'] for q in results if q['variant']==v)} for v in set(variants)}}
(args.output/f'paired-{args.age}.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report),flush=True)
