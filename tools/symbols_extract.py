"""Lifts single-colour pictograms out of the DfT sign artwork: solid parts are added, white parts cut out."""
import json,re,sys
import pathops
from pathops import Path, PathOp, FillType
from fontTools.svgLib.path import parse_path
from fontTools.pens.svgPathPen import SVGPathPen
import os
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','data','signs')+'/'
idx=[r for r in json.load(open(ROOT+'index.json')) if r[1]=='uk']
byc={r[3]:r for r in idx}
def paths(code):
    r=byc[code]; s=json.load(open(f'{ROOT}uk-{r[2]}.json'))[int(r[0].rsplit('-',1)[1])]
    out=[]
    for m in re.finditer(r'<path([^>]*)d="([^"]*)"',s):
        p=Path(); parse_path(m.group(2),p.getPen())
        p.fillType=FillType.EVEN_ODD if 'evenodd' in m.group(1) else FillType.WINDING
        out.append(p)
    return out
def build(code,spec):
    ps=paths(code); res=Path()
    for step in spec:
        i,mode=(step,'add') if isinstance(step,int) else step
        p=ps[i]
        if not len(list(res.segments)) and mode=='add': 
            q=Path(p); q.simplify(fix_winding=True); res=q; continue
        res=pathops.op(res,p,PathOp.UNION if mode=='add' else PathOp.DIFFERENCE,fix_winding=True)
    pen=SVGPathPen(None,ntos=lambda v:('%.2f'%v).rstrip('0').rstrip('.'))
    res.draw(pen); return pen.getCommands()
