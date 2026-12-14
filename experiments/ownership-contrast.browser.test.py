"""Player membrane contrast is intentional; foreign anatomy stays pixel-exact."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, os, shutil

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('baseline',type=Path)
args=parser.parse_args()
old=args.baseline.read_text()
new=(Path(__file__).parent/'tissue-render.js').read_text()
with sync_playwright() as pw:
    executable=os.environ.get('CHROMIUM') or shutil.which('chromium')
    b=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    pg=b.new_page(viewport={'width':800,'height':500})
    errors=[];pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.set_content('<canvas width="800" height="500"></canvas>')
    reports={}
    for version,source in [('before',old),('after',new)]:
        pg.add_script_tag(content=source)
        for dense in (False,True):
            for inspection in (False,True):
                report=pg.evaluate('''({dense,inspection})=>{
                  const cv=document.querySelector('canvas'),ctx=cv.getContext('2d');ctx.clearRect(0,0,800,500);
                  const patch=(id,x,team)=>({id,x,y:250,team,mass:90,energy:180,count:4,rx:38,ry:38,angle:0,role:0,organ:id,traits:[.6,.1,.1],tissue:[.8,.1,.1,.1],chemical:[0,0,0]});
                  const patches=[patch(0,240,1),patch(1,560,2)];const organs=patches.map(p=>({id:p.id,team:p.team,role:p.role,members:[p.id]}));
                  if(dense)for(let i=2;i<80;i++)patches.push({...patch(i,0,2),mass:0});
                  const world={patches,organs,edges:[],time:0},camera={x:400,y:250,zoom:1},view={w:800,h:500,dpr:1};
                  const metrics=TissueRender.renderTissues(ctx,world,camera,view,0,inspection);
                  function capture(x){const a=ctx.getImageData(x,100,300,300).data;let bright=0;
                    for(let i=0;i<a.length;i+=4)if(a[i+3]===255&&a[i]>=185&&a[i+1]>=225&&a[i+2]>=190)bright++;
                    const c=document.createElement('canvas');c.width=c.height=300;c.getContext('2d').putImageData(ctx.getImageData(x,100,300,300),0,0);return {bright,png:c.toDataURL()};
                  }
                  return {metrics,own:capture(90),foreign:capture(410)};
                }''',{'dense':dense,'inspection':inspection})
                key=(dense,inspection)
                if version=='before': reports[key]=report;continue
                prev=reports[key]
                assert report['foreign']['png']==prev['foreign']['png'],key
                assert report['own']['bright']>prev['own']['bright']+10,(key,report['own']['bright'],prev['own']['bright'])
                assert report['metrics']==prev['metrics'],key
                print('PASS ownership contrast',key,prev['own']['bright'],report['own']['bright'],flush=True)
    assert not errors,errors
    b.close()
