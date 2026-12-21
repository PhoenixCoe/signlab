"""Convert the sign alphabets into compact path data the layout engine can place.

UK units: 100 = 1 stroke width (sw). Tile 800, x-height 400, capitals 560, baseline at y = 0.
US units: 1000 = capital letter height, baseline at y = 0.
Both are written with y pointing down, ready for SVG.

Run with:  python3 -I tools/build_fonts.py <vendor dir>
"""
import json, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen

VENDOR = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'fonts')
os.makedirs(OUT, exist_ok=True)


def fmt(v):
    r = round(v)
    return str(int(r))


# ---------------------------------------------------------------- Transport
def bounds(rec):
    bp = BoundsPen(None)
    rec.replay(bp)
    return bp.bounds


def contours(rec):
    out, cur = [], []
    for op, args in rec.value:
        cur.append((op, args))
        if op in ('closePath', 'endPath'):
            out.append(cur)
            cur = []
    return out


def contour_bounds(c):
    pts = [p for _, args in c for p in args if p]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def load_ttf(path):
    """Returns {char: (advance, recording)} normalised to 100 units per stroke width, y up."""
    font = TTFont(path)
    cmap, gs = font.getBestCmap(), font.getGlyphSet()
    h = BoundsPen(gs)
    gs[cmap[ord('H')]].draw(h)
    baseline, top = h.bounds[1], h.bounds[3]
    k = 560.0 / (top - baseline)          # capitals are 5.6 sw
    out = {}
    for code, name in cmap.items():
        rec = DecomposingRecordingPen(gs)
        gs[name].draw(TransformPen(rec, (k, 0, 0, k, 0, -baseline * k)))
        out[chr(code)] = (gs[name].width * k, rec)
    return out


def is_blank(glyphs, ch):
    return ch not in glyphs or bounds(glyphs[ch][1]) is None


def emit(glyphs, keep, ident, meta):
    data = {}
    for ch, (adv, rec) in glyphs.items():
        if not keep(ch):
            continue
        sp = SVGPathPen(None, ntos=fmt)
        rec.replay(TransformPen(sp, (1, 0, 0, -1, 0, 0)))   # flip to SVG's y-down
        b = bounds(rec)
        ink = [round(b[0]), round(-b[3]), round(b[2]), round(-b[1])] if b else None
        data[ch] = [round(adv), sp.getCommands(), ink]
    json.dump({**meta, 'glyphs': data}, open(os.path.join(OUT, ident + '.json'), 'w'),
              ensure_ascii=False, separators=(',', ':'))
    print(f'{ident}: {len(data)} glyphs, {os.path.getsize(os.path.join(OUT, ident + ".json")) // 1024} KB')


def uk_keep(ch):
    o = ord(ch)
    return 32 <= o <= 0x17F or ch in '‘’‚“”–—…•′″⅓⅔←↑→↓'


# Only alphabets that may be republished are written into the repository.
# Transport Heavy: AG Transport Heavy, traced from the DfT Schedule 17 working drawings (OGL).
# Transport Medium is not bundled: the app reads it from a file the user supplies.
heavy = load_ttf(os.path.join(VENDOR, 'uk-ire-road-sign-fonts/build/ttf/AG-Transport-Heavy.ttf'))
for ch in [c for c in heavy if c != ' ' and bounds(heavy[c][1]) is None]:
    del heavy[ch]

emit(heavy, uk_keep, 'transport-heavy', {
    'id': 'transport-heavy', 'label': 'Transport Heavy', 'unit': 'sw100', 'cap': 560, 'x': 400,
    'source': 'AG Transport Heavy (smugpie), traced from DfT Schedule 17 working drawings. Crown copyright, Open Government Licence v3.0.'})


# ---------------------------------------------------------------- FHWA
def parse_glyph(path):
    text = open(path, encoding='utf-8', errors='replace').read()
    enc = re.search(r'^Encoding: (-?\d+) (-?\d+) (\d+)', text, re.M)
    if not enc:
        return None
    g = {'uni': int(enc.group(2)), 'gid': int(enc.group(3)),
         'adv': int(re.search(r'^Width: (-?\d+)', text, re.M).group(1)),
         'refs': [], 'contours': [], 'kern': []}
    fore = text.split('\nFore\n', 1)
    if len(fore) == 2:
        body = fore[1]
        for m in re.finditer(r'^Refer: (\d+) (-?\d+) \S ([-\d. ]+)', body, re.M):
            nums = [float(v) for v in m.group(3).split()[:6]]
            g['refs'].append((int(m.group(1)), nums))
        ss = re.search(r'SplineSet\n(.*?)EndSplineSet', body, re.S)
        if ss:
            cur = None
            for line in ss.group(1).splitlines():
                parts = line.split()
                for i, tok in enumerate(parts):
                    if tok in ('m', 'l', 'c'):
                        vals = [float(v) for v in parts[:i]]
                        if tok == 'm':
                            cur = []
                            g['contours'].append(cur)
                        if cur is not None:
                            cur.append((tok, vals))
                        break
    k = re.search(r'^Kerns2: (.*)$', text, re.M)
    if k:
        g['kern'] = [(int(a), int(b)) for a, b in re.findall(r'(\d+) (-?\d+) "', k.group(1))]
    return g


def outline(g, by_gid, xf=(1, 0, 0, 1, 0, 0), depth=0):
    a, b, c, d, e, f = xf

    def pt(x, y):
        return a * x + c * y + e, b * x + d * y + f

    segs = []
    for cont in g['contours']:
        cur = []
        for tok, v in cont:
            pts = [pt(v[i], v[i + 1]) for i in range(0, len(v), 2)]
            cur.append((tok, pts))
        segs.append(cur)
    if depth < 4:
        for gid, m in g['refs']:
            if gid in by_gid:
                a2, b2, c2, d2, e2, f2 = m
                composed = (a * a2 + c * b2, b * a2 + d * b2, a * c2 + c * d2, b * c2 + d * d2,
                            a * e2 + c * f2 + e, b * e2 + d * f2 + f)
                segs += outline(by_gid[gid], by_gid, composed, depth + 1)
    return segs


def svg_path(segs):
    out, xs, ys = [], [], []
    for cont in segs:
        for tok, pts in cont:
            flat = []
            for x, y in pts:
                xs.append(x)
                ys.append(-y)
                flat.append(f'{fmt(x)} {fmt(-y)}')
            out.append({'m': 'M', 'l': 'L', 'c': 'C'}[tok] + ' '.join(flat))
        out.append('Z')
    ink = [round(min(xs)), round(min(ys)), round(max(xs)), round(max(ys))] if xs else None
    return ''.join(out), ink


for series, ident, label in (('B', 'fhwa-b', 'FHWA Series B'), ('C', 'fhwa-c', 'FHWA Series C'),
                             ('D', 'fhwa-d', 'FHWA Series D'), ('E', 'fhwa-e', 'FHWA Series E'),
                             ('EM', 'fhwa-em', 'FHWA Series E(Modified)'), ('F', 'fhwa-f', 'FHWA Series F')):
    folder = os.path.join(VENDOR, 'roadgeek-fonts', series + '.sfdir')
    glyphs = [parse_glyph(os.path.join(folder, n)) for n in os.listdir(folder) if n.endswith('.glyph')]
    glyphs = [g for g in glyphs if g]
    by_gid = {g['gid']: g for g in glyphs}
    cap = None
    for g in glyphs:
        if g['uni'] == ord('H'):
            cap = max(y for c in g['contours'] for _, v in c for y in v[1::2])
    k = 1000.0 / cap
    data, kern = {}, {}
    for g in glyphs:
        u = g['uni']
        if not (32 <= u <= 0x17F or chr(max(u, 0)) in '‘’“”–—…•←↑→↓½¼¾'):
            continue
        d, ink = svg_path(outline(g, by_gid, (k, 0, 0, k, 0, 0)))
        data[chr(u)] = [round(g['adv'] * k), d, ink]
        for other, val in g['kern']:
            if other in by_gid and 32 <= by_gid[other]['uni'] <= 0x7E:
                kern[chr(u) + chr(by_gid[other]['uni'])] = round(val * k)
    x_ink = data['x'][2]
    json.dump({'id': ident, 'label': label, 'unit': 'cap1000', 'cap': 1000, 'x': -x_ink[1],
               'source': 'Roadgeek 2014 (Sammi De Guzman, MIT), a recreation of the FHWA Standard Alphabets.',
               'kern': kern, 'glyphs': data},
              open(os.path.join(OUT, ident + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'{ident}: {len(data)} glyphs, {len(kern)} kern pairs, x-height {-x_ink[1]}, '
          f'{os.path.getsize(os.path.join(OUT, ident + ".json")) // 1024} KB')
