"""Trace letters from the alphabet drawings printed in TSRGD 2016 Schedule 17 (Open Government Licence).
Writes official.json: tile widths for the Transport alphabets, and outlines for the characters no
shareable font gets right (Transport fractions, feet and inches; the whole motorway alphabet).
Units: 100 = 1 stroke width, y down, baseline 0."""
import json, re, subprocess, sys, tempfile, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage
from fontTools.svgLib.path import parse_path
from fontTools.pens.recordingPen import RecordingPen
from tiles import tiles, load, ROWS, runs

# Usage: python3 extract.py <folder holding g814.gif to g817.gif>, the Schedule 17 drawings from
# https://www.legislation.gov.uk/uksi/2016/362/schedule/17/made (images uksi_20160362_en_814 to 817).
# Then: python3 makefonts.py ../../public/fonts official.json
SRC = os.path.join(sys.argv[1], '')
UP = 12

def trace(mask):
    """mask: glyph coverage at drawing resolution -> potrace outline in drawing pixels."""
    h, w = mask.shape
    big = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((w * UP, h * UP), Image.BICUBIC), float) / 255
    bit = big >= 0.5
    with tempfile.TemporaryDirectory() as d:
        Image.fromarray(np.where(bit, 0, 255).astype(np.uint8)).convert('1').save(d + '/g.pbm')
        subprocess.run(['potrace', d + '/g.pbm', '-s', '-t', '220', '-a', '0.9', '-O', '0.4', '-o', d + '/g.svg'], check=True)
        svg = open(d + '/g.svg').read()
    m = re.search(r'translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+),([-\d.]+)\)', svg)
    tx, ty, sx, sy = map(float, m.groups())
    pen = RecordingPen()
    for dd in re.findall(r'<path d="([^"]+)"', svg):
        parse_path(dd.replace('\n', ' '), pen)
    f = lambda p: ((p[0] * sx + tx) / UP, (p[1] * sy + ty) / UP)
    return [(op, [f(p) for p in args]) for op, args in pen.value]

def path_d(ops, ox, baseline, k):
    out = []
    for op, args in ops:
        if op == 'closePath' or op == 'endPath':
            out.append('Z'); continue
        cmd = {'moveTo': 'M', 'lineTo': 'L', 'curveTo': 'C', 'qCurveTo': 'Q'}[op]
        out.append(cmd + ' '.join(f'{round((x - ox) * k)} {round((y - baseline) * k)}' for x, y in args))
    return ''.join(out)

def ink(mask, ox, baseline, k):
    ys, xs = np.where(mask > 0.5)
    if not len(xs):
        return None
    return [round((xs.min() - ox) * k), round((ys.min() - baseline) * k), round((xs.max() + 1 - ox) * k), round((ys.max() + 1 - baseline) * k)]

# ---------------------------------------------------------------- Transport
def transport(name, dark):
    c = load(SRC + name + '.gif', dark)
    t = tiles(SRC + name + '.gif', dark)
    H = float(np.median([tl['h'] for row in t for tl in row]))
    k = 800.0 / H
    widths, glyphs = {}, {}
    KEY = {'′': '′', '″': '″', 'slashA': None}
    for row, chars in zip(t, ROWS):
        for tl, ch in zip(row, chars):
            key = KEY.get(ch, ch)
            if key is None:
                continue
            adv = int(round(tl['w'] / H * 800 / 2) * 2)
            widths[key] = adv
            if key in '¼½¾⅓⅔′″':
                ex0 = tl['x0'] + (1 - c[tl['y0'] + 1, tl['x0']])
                m = np.clip(1 - c[tl['y0'] + 1:tl['y1'] - 1, tl['x0'] + 1:tl['x1'] - 1], 0, 1)
                m = np.pad(m, 1)
                ox, base = ex0 - tl['x0'], 6 * H / 8 + (tl['y0'] - tl['y0'])
                glyphs[key] = [adv, path_d(trace(m), ox, base, k), ink(m, ox, base, k)]
    return widths, glyphs, H

# ---------------------------------------------------------------- Motorway
MOTOR_ROWS = [list('0123456789ABM'), ['Toll', '(', ')', ',', '&', '/', '(N)', '(S)', '(E)', '(W)']]

def motorway(name, dark):
    """dark: the tiles are dark (Part 3, white letters); otherwise white tiles with black letters (Part 4)."""
    c = load(SRC + name + '.gif', dark)            # coverage of the tile colour
    letter = 1 - c                                  # coverage of the letter / page colour
    strong = ndimage.binary_opening(c > 0.6, structure=np.ones((5, 5)))
    lab, n = ndimage.label(strong)
    boxes = [s for s in ndimage.find_objects(lab) if s[0].stop - s[0].start > 25]
    ys = sorted(set((b[0].start, b[0].stop) for b in boxes))
    # rows: cluster by vertical centre
    rows = []
    for b in sorted(boxes, key=lambda b: (b[0].start + b[0].stop)):
        cy = (b[0].start + b[0].stop) / 2
        if rows and abs(rows[-1]['cy'] - cy) < 20:
            rows[-1]['b'].append(b)
        else:
            rows.append(dict(cy=cy, b=[b]))
    out, H = {}, None
    for r in rows[:2]:
        y0 = int(np.median([b[0].start for b in r['b']])); y1 = int(np.median([b[0].stop for b in r['b']]))
        band = c[y0:y1]
        prof = np.quantile(band, 0.97, axis=0)
        r['y'] = (y0, y1)
        r['x'] = runs(prof > 0.5, 9)
    hs = []
    for r in rows[:2]:
        y0, y1 = r['y']
        x0, x1 = r['x'][0]
        col = c[max(0, y0 - 2):y1 + 2, x0 + 1]
        hs.append(float(col.sum()))
    H = float(np.median(hs))
    k = 800.0 / H
    for i, (r, chars) in enumerate(zip(rows[:2], MOTOR_ROWS)):
        if i and len(r['x']) == len(chars) - 1:          # Part 4 has no "Toll" tile
            chars = chars[1:]
        y0, y1 = r['y']
        assert len(r['x']) == len(chars), (name, len(r['x']), len(chars), r['x'])
        for (x0, x1), ch in zip(r['x'], chars):
            top, bot = max(0, y0 - 12), min(c.shape[0], y1 + 12)
            crop = letter[top:bot, x0:x1].copy()
            ty0, ty1 = y0 - top, y1 - top
            # outside the tile only what is enclosed by its drawn outline belongs to the letter
            outside = np.ones_like(crop, bool); outside[ty0:ty1] = False
            free = (crop > 0.5) & outside
            seeds = np.zeros_like(free); seeds[0] = free[0]; seeds[-1] = free[-1]
            page = ndimage.binary_propagation(seeds, mask=free)
            page = ndimage.binary_dilation(page, iterations=1) & outside
            crop[page] = 0
            left = (c[y0 + 1:y1 - 1, x0].max()); right = (c[y0 + 1:y1 - 1, x1 - 1].max())
            w = (x1 - x0 - 2) + left + right
            out[ch] = dict(mask=np.pad(crop, 1), w=w, ox=1 + (1 - left), base=ty1 + 1, H=H)
    return out, k, H

def emit_motorway(name, dark):
    g, k, H = motorway(name, dark)
    glyphs = {}
    def put(ch, mask, ox, base, adv, parts=1):
        # keep only the letter itself: the drawings leave the odd speck beside it
        lab, n = ndimage.label(mask > 0.5)
        sizes = ndimage.sum_labels(np.ones_like(mask), lab, range(1, n + 1))
        ids = list(np.argsort(sizes)[::-1][:parts] + 1)
        others = np.isin(lab, [i for i in range(1, n + 1) if i not in ids])
        mask = np.where(ndimage.binary_dilation(others, iterations=2) & ~np.isin(lab, ids), 0, mask)
        glyphs[ch] = [int(round(adv / 2) * 2), path_d(trace(mask), ox, base, k), ink(mask, ox, base, k)]
    for ch, t in g.items():
        if ch.startswith('(') and len(ch) == 3:
            continue
        if ch == 'Toll':                  # one tile, so it keeps the official spacing; private-use code point
            put('\ue000', t['mask'], t['ox'], t['base'], t['w'] * k, parts=4)
        else:
            put(ch, t['mask'], t['ox'], t['base'], t['w'] * k)
    # compass letters are only drawn between brackets: lift the middle shape out of "(N)" etc.
    for ch in 'NSEW':
        t = g['(' + ch + ')']
        lab, n = ndimage.label(t['mask'] > 0.5)
        W = t['mask'].shape[1]
        ids = [i + 1 for i, sl in enumerate(ndimage.find_objects(lab))
               if 0.27 < (sl[1].start + sl[1].stop) / 2 / W < 0.73 and sl[0].stop - sl[0].start > 0.6 * H]
        assert ids, ch
        keep = np.zeros_like(t['mask'])
        near = ndimage.binary_dilation(np.isin(lab, ids), iterations=2) & ~np.isin(lab, [i for i in range(1, n + 1) if i not in ids])
        keep[near] = t['mask'][near]
        xs = np.where(keep.max(0) > 0.5)[0]
        ref = g['M']                      # side bearings as on the letter M
        inkM = np.where(ref['mask'].max(0) > 0.5)[0]
        lsb = inkM[0] - ref['ox']; rsb = ref['w'] - (inkM[-1] + 1 - ref['ox'])
        ox = xs[0] - lsb
        put(ch, keep, ox, t['base'], (xs[-1] + 1 - xs[0] + lsb + rsb) * k)
    return glyphs, H

if __name__ == '__main__':
    mw, mg, H1 = transport('g814', True)
    hw, hg, H2 = transport('g815', False)
    mp, H3 = emit_motorway('g816', True)
    mt, H4 = emit_motorway('g817', False)
    # Part 4's comma tail hangs off the tile onto the dark page and cannot be separated from it,
    # so the temporary comma takes the shape of the permanent one on its own tile width.
    dx = (mt[','][0] - mp[','][0]) / 2
    shift = re.sub(r'([MLQC])([^MLQCZ]*)', lambda m: m.group(1) + ' '.join(
        str(round(float(v) + (0 if j % 2 else dx))) for j, v in enumerate(m.group(2).split())), mp[','][1])
    mt[','] = [mt[','][0], shift, [mp[','][2][0] + round(dx), mp[','][2][1], mp[','][2][2] + round(dx), mp[','][2][3]]]
    json.dump({'medium': {'widths': mw, 'glyphs': mg}, 'heavy': {'widths': hw, 'glyphs': hg},
               'motorway-permanent': mp, 'motorway-temporary': mt}, open('official.json', 'w'), ensure_ascii=False)
    print('tile heights px', H1, H2, H3, H4)
    print('motorway widths (sw)', {k: v[0] / 100 for k, v in mp.items()})
    print('motorway temp widths', {k: v[0] / 100 for k, v in mt.items()})
    print('medium A..Z', {k: mw[k] / 100 for k in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'})
