"""Diagnostic-only source instrumentation. Preserve all reuse decisions."""

def instrument(source):
    def replace(old, new):
        nonlocal source
        assert source.count(old) == 1, old
        source = source.replace(old,new)

    replace(
        """  if(!saved||saved.world!==world||saved.mode!==mode||saved.w!==view.w||saved.h!==view.h||saved.dpr!==(view.dpr||1)||t<saved.time||t-saved.time>.16)return null;
  const z=camera.zoom,scale=z/saved.zoom;if(Math.abs(scale-1)>.035)return null;""",
        """  const note=key=>{const out=window.__cacheReasons;if(out)out[key]=(out[key]||0)+1};
  const finish=key=>{note('outcome:'+key);return null};
  let reason='unknown';const reject=key=>{reason=key;return null};
  if(!saved)return finish('cold');
  if(saved.world!==world)return finish('world');
  if(saved.mode!==mode)return finish('mode');
  if(saved.w!==view.w||saved.h!==view.h||saved.dpr!==(view.dpr||1))return finish('viewport');
  if(t<saved.time)return finish('rewind');
  if(t-saved.time>.16)return finish('age');
  const z=camera.zoom,scale=z/saved.zoom;if(Math.abs(scale-1)>.035)return finish('zoom');""")
    replace(
        "if(Math.abs(dx)+view.w/2>(view.w/2+pad)*scale||Math.abs(dy)+view.h/2>(view.h/2+pad)*scale)return null;",
        "if(Math.abs(dx)+view.w/2>(view.w/2+pad)*scale||Math.abs(dy)+view.h/2>(view.h/2+pad)*scale)return reject('margin');")
    replace(
        "if(current.parts.size!==saved.parts.size||current.edges.length!==saved.edges.length)return null;",
        "if(current.parts.size!==saved.parts.size||current.edges.length!==saved.edges.length)return reject('scope');")
    replace(
        "if(!q||p.team!==q.team||p.role!==q.role||p.organ!==q.organ)return null;",
        "if(!q||p.team!==q.team||p.role!==q.role||p.organ!==q.organ)return reject('identity');")
    replace(
        """if(Math.abs(p.x-q.x-tx)*z>1.2||Math.abs(p.y-q.y-ty)*z>1.2||Math.abs(Math.sqrt(p.mass)-Math.sqrt(q.mass))*4.1*z>.85||Math.abs(p.rx-q.rx)*z>.85||Math.abs(p.ry-q.ry)*z>.85||Math.abs((p.angle||0)-q.angle)>.06||Math.abs(p.energy/p.mass-q.energy)>.06||p.traits.some((v,j)=>Math.abs(v-q.traits[j])>.035))return null;""",
        """if(Math.abs(p.x-q.x-tx)*z>1.2||Math.abs(p.y-q.y-ty)*z>1.2)return reject('deformation');
    if(Math.abs(Math.sqrt(p.mass)-Math.sqrt(q.mass))*4.1*z>.85)return reject('mass');
    if(Math.abs(p.rx-q.rx)*z>.85||Math.abs(p.ry-q.ry)*z>.85)return reject('radius');
    if(Math.abs((p.angle||0)-q.angle)>.06)return reject('angle');
    if(Math.abs(p.energy/p.mass-q.energy)>.06)return reject('energy');
    if(p.traits.some((v,j)=>Math.abs(v-q.traits[j])>.035))return reject('traits');""")
    replace(
        "if(e.a!==q.a||e.b!==q.b||e.count!==q.count||flowDirection(e)!==q.direction)return null",
        "if(e.a!==q.a||e.b!==q.b||e.count!==q.count||flowDirection(e)!==q.direction)return reject('edge')")
    replace(
        "return valid(tx,ty)||(Math.abs(tx)+Math.abs(ty)>1e-8?valid(0,0):null);",
        """const first=valid(tx,ty);
  if(first){note('outcome:reuse');return first}
  note('primary:'+reason);
  const second=Math.abs(tx)+Math.abs(ty)>1e-8?valid(0,0):null;
  if(second){note('outcome:reuse');note('zeroTranslationReuse');return second}
  return finish(reason);""")
    return source
