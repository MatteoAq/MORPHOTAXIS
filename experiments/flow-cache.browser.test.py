"""Exercise flow-only mutations on stationary tissues against freshly rendered frames."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse, json, os

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('candidate',type=Path)
args=parser.parse_args()
source=args.candidate.read_text()
cases=[
    ('inter-organ positive threshold',0,1,False,.010,.014,True,True),
    ('inter-organ negative threshold',0,1,False,-.010,-.014,True,True),
    ('small unselected edge',0,1,False,.010,.014,False,True),
    ('small selected edge',0,5,False,.010,.014,False,False),
    ('mature unselected edge',0,1,False,.010,.014,None,False),
    ('inspection unselected edge',0,1,True,.010,.014,None,True),
    ('sign change inside deadband',0,1,False,.005,-.005,True,False),
]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    pg=browser.new_page(viewport={'width':960,'height':600})
    pg.set_content('<script>'+source+'</script>')
    results=pg.evaluate("""cases=>cases.map(([name,a,b,mode,before,after,group,reuse])=>{
      const patches=Array.from({length:100},(_,i)=>({id:i,x:400+i%10*36,y:400+Math.floor(i/10)*36,team:1,role:0,organ:group===null?0:group?i:Math.floor(i/10),mass:22,energy:40,rx:19,ry:19,angle:0,traits:[.85,.1,.1],chemical:[0,0,0],count:1}));
      const world={patches,edges:[{a,b,count:1,flow:before}],organs:[]};
      const camera={x:562,y:562,zoom:1.2},view={w:900,h:600,dpr:1};
      const layer=TissueRender.createTissueLayer(()=>document.createElement('canvas'),{adaptiveDirect:false});
      const c=document.createElement('canvas');c.width=900;c.height=600;const ctx=c.getContext('2d',{willReadFrequently:true});
      const draw=(l,t)=>{ctx.clearRect(0,0,900,600);const metrics=l.render(ctx,world,camera,view,t,mode);return {image:c.toDataURL(),metrics}};
      draw(layer,1);world.edges[0].flow=after;
      const actual=draw(layer,1.02),reused=layer.stats.reuses===1;
      const fresh=draw(TissueRender.createTissueLayer(()=>document.createElement('canvas'),{adaptiveDirect:false}),1.02);
      return {name,reused,expected:reuse,pixels:actual.image===fresh.image,metrics:JSON.stringify(actual.metrics)===JSON.stringify(fresh.metrics)};
    })""",cases)
    browser.close()
print(json.dumps(results),flush=True)
assert all(x['reused']==x['expected'] and x['pixels'] and x['metrics'] for x in results),results
