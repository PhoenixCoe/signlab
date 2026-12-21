"""Turn the traced outlines into real OpenType font files."""
import json, re, sys, os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen

OUT = sys.argv[1]
d = json.load(open(sys.argv[2]))
NOTE = 'Traced from the alphabet drawings in The Traffic Signs Regulations and General Directions 2016, Schedule 17. Crown copyright. Contains public sector information licensed under the Open Government Licence v3.0.'

def charstring(path, width):
    pen = T2CharStringPen(width, None)
    for cmd, args in re.findall(r'([MLCQZ])([^MLCQZ]*)', path):
        n = [float(v) for v in args.split()]
        pts = [(n[i], -n[i + 1]) for i in range(0, len(n), 2)]
        if cmd == 'M': pen.moveTo(pts[0])
        elif cmd == 'L': pen.lineTo(pts[0])
        elif cmd == 'C': pen.curveTo(*pts)
        elif cmd == 'Q': pen.qCurveTo(*pts)
        else: pen.closePath()
    return pen.getCharString()

def build(file, family, glyphs, cap):
    glyphs = dict(glyphs)
    if 'H' not in glyphs:                      # loaders measure the capital height from H
        glyphs['H'] = [0, f'M0 {-cap}L1 {-cap}L1 0L0 0Z', None]
    order, cmap, cs, metrics = ['.notdef', 'space'], {32: 'space'}, {}, {'.notdef': (500, 0), 'space': (250, 0)}
    cs['.notdef'] = charstring('', 500); cs['space'] = charstring('', 250)
    for ch, (adv, path, ink) in glyphs.items():
        name = 'uni%04X' % ord(ch)
        order.append(name); cmap[ord(ch)] = name
        cs[name] = charstring(path, adv); metrics[name] = (adv, ink[0] if ink else 0)
    fb = FontBuilder(1000, isTTF=False)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
    ps = family.replace(' ', '')
    fb.setupCFF(ps, {'FullName': family}, cs, {})
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=900, descent=-250)
    fb.setupNameTable({'familyName': family, 'styleName': 'Regular', 'copyright': NOTE, 'licenseDescription': 'Open Government Licence v3.0'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-250, usWinAscent=900, usWinDescent=250, sCapHeight=cap)
    fb.setupPost()
    fb.save(os.path.join(OUT, file))
    print(file, len(glyphs), os.path.getsize(os.path.join(OUT, file)))

build('motorway-permanent.otf', 'SignLab Motorway Permanent', d['motorway-permanent'], 800)
build('motorway-temporary.otf', 'SignLab Motorway Temporary', d['motorway-temporary'], 800)
build('transport-medium-extras.otf', 'SignLab Transport Medium Extras', d['medium']['glyphs'], 560)
build('transport-heavy-extras.otf', 'SignLab Transport Heavy Extras', d['heavy']['glyphs'], 560)
