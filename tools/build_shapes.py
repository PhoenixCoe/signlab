"""Copy the FHWA sheet artwork (shields, arrow, speed limit) out of mutcd-ts as plain data.
The file is read as text; nothing in it is executed.  Run: python3 -I tools/build_shapes.py <vendor dir>"""
import json, os, re, sys
from fontTools.pens.boundsPen import BoundsPen
from fontTools.svgLib.path import parse_path

src = open(os.path.join(sys.argv[1], 'mutcd-ts/package/dist/index.js'), encoding='utf-8').read()
out = {}
for name in ('M1_1', 'M1_4', 'M1_5', 'R2_1', 'D1_1'):
    m = re.search(r'^var ART_%s = (\{.*?^\});' % name, src, re.M | re.S)
    body = re.sub(r',(\s*[}\]])', r'\1', m.group(1))                 # trailing commas
    body = re.sub(r'^(\s*)([A-Za-z_]\w*):', r'\1"\2":', body, flags=re.M)
    art = json.loads(body)
    for p in art['paths'] + art.get('legend', []):
        pen = BoundsPen(None); parse_path(p['d'], pen)
        x0, y0, x1, y1 = pen.bounds
        p['box'] = [round(x0, 3), round(y0, 3), round(x1 - x0, 3), round(y1 - y0, 3)]
    out[name] = art
    print(name, art['width'], art['height'], len(art['paths']), 'paths', 'legend' in art,
          sorted({p.get('fill', '-') for p in art['paths']}), sorted({k for p in art['paths'] for k in p}))
dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'us-shapes.json')
json.dump(out, open(dest, 'w'), separators=(',', ':'))
print(os.path.getsize(dest), 'bytes')
