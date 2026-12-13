"""Build the sparse contour row scanner without changing the checked-in renderer."""
from pathlib import Path
import sys

source = Path(__file__).with_name('tissue-render.js').read_text()

def replace(old,new):
    global source
    assert source.count(old)==1,old
    source=source.replace(old,new)

replace(
    " function mark(v,bit){",
    """ // Restrict tracing to conservative occupied intervals per row. The mask
 // and row-major edge insertion are unchanged; only empty space is skipped.
 let rowLo=null,rowHi=null;
 if(!only){rowLo=new Int32Array(ny);rowLo.fill(nx);rowHi=new Int32Array(ny);
  for(const p of primitives.values()){
   const lo=Math.max(1,p.x0-ix),hi=Math.min(nx-1,p.x1-ix+1);
   if(lo>=hi)continue;
   for(let j=Math.max(1,p.y0-iy);j<Math.min(ny-1,p.y1-iy+1);j++){
    if(lo<rowLo[j])rowLo[j]=lo;if(hi>rowHi[j])rowHi[j]=hi;
   }
  }
 }
 function mark(v,bit){""")
replace("for(let i=firstWord;i<lastWord;i++){",
        "for(let i=rowLo?Math.floor(rowLo[j]/4):firstWord;i<(rowHi?Math.ceil(rowHi[j]/4):lastWord);i++){")
replace("for(let i=scanX0;i<scanX1;i++){",
        "for(let i=rowLo?rowLo[j]:scanX0;i<(rowHi?rowHi[j]:scanX1);i++){")
Path(sys.argv[1]).write_text(source)
