"""Build the experimental viewport-cropped compositor, without modifying the game."""
from pathlib import Path
import sys

source = Path(__file__).with_name('tissue-render.js').read_text()
old = 'ctx.drawImage(surface,view.w/2+dx-w/2,view.h/2+dy-h/2,w,h);'
new = """const ox=view.w/2+dx-w/2,oy=view.h/2+dy-h/2,fx=w/surface.width,fy=h/surface.height;
  const sx=Math.max(0,Math.floor(-ox/fx)-2),sy=Math.max(0,Math.floor(-oy/fy)-2),ex=Math.min(surface.width,Math.ceil((view.w-ox)/fx)+2),ey=Math.min(surface.height,Math.ceil((view.h-oy)/fy)+2);
  if(ex>sx&&ey>sy)ctx.drawImage(surface,sx,sy,ex-sx,ey-sy,ox+sx*fx,oy+sy*fy,(ex-sx)*fx,(ey-sy)*fy);"""
assert source.count(old) == 1
Path(sys.argv[1]).write_text(source.replace(old, new))
