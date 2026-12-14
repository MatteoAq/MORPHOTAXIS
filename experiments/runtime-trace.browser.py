"""Compare the simulation-only trace in Node.js and actual Chromium."""
from pathlib import Path
import argparse, json, os, shutil, subprocess
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--seed',type=int,default=43)
parser.add_argument('--output',type=Path,default=Path('runtime-audit'))
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
root=Path(__file__).parent
node=json.loads(subprocess.check_output(['node',str(root/'runtime-trace.js'),str(args.seed)],text=True))
with sync_playwright() as pw:
    executable=os.environ.get('CHROMIUM') or shutil.which('chromium')
    browser=pw.chromium.launch(executable_path=executable,headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page()
    page.set_content('<html></html>')
    for path in ['../sim.js','tissues.js','tissue-world.js','live-transition.js','strategy-policy.js','runtime-trace.js']:
        page.add_script_tag(content=(root/path).read_text())
    chromium=page.evaluate('seed=>RuntimeTrace.trace(seed)',args.seed)
    browser.close()
(args.output/'node.json').write_text(json.dumps(node))
(args.output/'chromium.json').write_text(json.dumps(chromium))
maximum=0.0
def compare(a,b,path):
    global maximum
    if isinstance(a,list):
        assert isinstance(b,list) and len(a)==len(b),(path,'length',len(a),len(b))
        for i,(v,w) in enumerate(zip(a,b)):
            compare(v,w,f'{path}/{i}')
    elif isinstance(a,(int,float)):
        delta=abs(a-b)
        maximum=max(maximum,delta)
        assert delta<=1e-6,(path,a,b,delta)
    else:
        assert a==b,(path,a,b)
assert len(node)==len(chromium),(len(node),len(chromium))
for a,b in zip(node,chromium):
    context=f"{a['stage']}/{a['tick']}"
    for key in ['stage','tick','rng','own','active']:
        assert a[key]==b[key],(context,key,a[key],b[key])
    for key in ['time','mass','energy','parts','food','signals']:
        compare(a[key],b[key],f'{context}/{key}')
summary={'seed':args.seed,'checkpoints':len(node),'maxNumericDifference':maximum,'lastStage':node[-1]['stage'],'lastTick':node[-1]['tick']}
(args.output/'summary.json').write_text(json.dumps(summary,indent=2))
print(json.dumps(summary),flush=True)
