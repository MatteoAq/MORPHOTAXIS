"""Build a conservative cache candidate for visually irrelevant flow threshold crossings."""
from pathlib import Path
import sys

source = Path(__file__).with_name('tissue-render.js').read_text()

def replace(old,new):
    global source
    assert source.count(old)==1,old
    source=source.replace(old,new)

replace(
    "direction:flowDirection(e)}))",
    "direction:flowDirection(e),positive:(e.flow||0)>=0}))")
replace(
    "   for(let i=0;i<current.edges.length;i++){const e=current.edges[i],q=saved.edges[i];if(e.a!==q.a||e.b!==q.b||e.count!==q.count||flowDirection(e)!==q.direction)return null}",
    """   let sizes=null;
   for(let i=0;i<current.edges.length;i++){const e=current.edges[i],q=saved.edges[i];
    if(e.a!==q.a||e.b!==q.b||e.count!==q.count)return null;
    // Anatomy's static line uses the sign, not the .012 threshold.
    // Keep the existing invalidation when sign or routing could change.
    const positive=(e.flow||0)>=0;
    if(positive!==q.positive)return null;
    if(flowDirection(e)===q.direction)continue;
    const a=prepared.g.get(e.a),b=prepared.g.get(e.b),key=organKey(a.p),other=organKey(b.p);
    // Inter-organ edges always appear in the fine routing pass.
    if(key===null||key!==other)continue;
    // A selected fine edge is added/removed at the threshold.
    if((e.a*17+e.b*31)%5===0)return null;
    // Inspection uses only fine routes. For normal view, conservatively
    // require a small organ; never bypass changes in aggregated routes.
    if(mode)continue;
    if(!sizes){sizes=new Map();for(const part of prepared.g.values()){const k=organKey(part.p);if(k!==null)sizes.set(k,(sizes.get(k)||0)+1)}}
    if((sizes.get(key)||1)>48)return null;
   }""")
Path(sys.argv[1]).write_text(source)
