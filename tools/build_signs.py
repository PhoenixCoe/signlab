"""Build the sign library from the parsed drawing list.
Every colour is snapped to the official palette of its own standard (UK: DfT, US: MUTCD).
Run: python3 -I tools/build_signs.py <dir holding uk.json and us.json>"""
import colorsys, json, os, re, sys

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'signs')
PAL = {
    'uk': dict(white='#FFFFFF', black='#000000', red='#E31837', blue='#0079C1', yellow='#FFD200', green='#00703C',
               brown='#794400', lightGreen='#5E9732', orange='#FAA634', yellowGreen='#5E9732', purple=None, pink='#E31837'),
    'us': dict(white='#FFFFFF', black='#000000', red='#AF272F', blue='#002F6C', yellow='#FED141', green='#006747',
               brown='#693F23', lightGreen='#006747', orange='#E57200', yellowGreen='#C4D600', purple='#59315F', pink='#DF4661'),
}
NAMED = dict(white='#ffffff', black='#000000', red='#ff0000', blue='#0000ff', yellow='#ffff00', green='#008000',
             gray='#808080', grey='#808080', orange='#ffa500')


def snap(country, hexv):
    h6 = hexv.lstrip('#')
    if len(h6) == 3:
        h6 = ''.join(c * 2 for c in h6)
    r, g, b = (int(h6[i:i + 2], 16) / 255 for i in (0, 2, 4))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    h *= 360
    p = PAL[country]
    if l < 0.14 or (l < 0.2 and s < 0.35):
        return p['black']
    if l > 0.93:
        return p['white']
    if s < 0.2:
        return '#' + h6.upper()          # greys (road surfaces, markings) stay as drawn
    if h >= 345 or h < 15:
        key = 'red'
    elif h < 40:
        key = 'brown' if l < 0.34 else ('red' if h < 20 else 'orange')
    elif h < 63:
        key = 'brown' if l < 0.3 else 'yellow'
    elif h < 82:
        key = 'yellowGreen'
    elif h < 150:
        key = 'green' if l < 0.3 else 'lightGreen'
    elif h < 178:
        key = 'green'
    elif h < 200 and l > 0.4:
        return '#' + h6.upper()          # cyan used inside a few pictograms
    elif h < 255:
        key = 'blue'
    elif h < 325:
        key = 'purple'
    else:
        key = 'pink'
    return p[key] or '#' + h6.upper()


def recolour(country, svg):
    svg = re.sub(r'#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])',
                 lambda m: m.group(0) if svg[max(0, m.start() - 5):m.start()] in ('url("', "url('") or svg[m.start() - 4:m.start()] == 'url(' or svg[m.start() - 6:m.start()] == 'href="' else snap(country, m.group(0)), svg)
    svg = re.sub(r'((?:fill|stroke|stop-color)\s*(?::|=")\s*)(white|black|red|blue|yellow|green|gray|grey|orange)\b',
                 lambda m: m.group(1) + snap(country, NAMED[m.group(2)]), svg)
    return svg


def clean(svg):
    # The source library rounded a scale of .125 up to .13 on some drawings, which pushes them past their own edges.
    svg = svg.replace('matrix(.13 0 0 -.13 ', 'matrix(.125 0 0 -.125 ')
    svg = re.sub(r'<\?xml.*?\?>|<!--.*?-->|<!DOCTYPE[^>]*>', '', svg, flags=re.S)
    svg = re.sub(r'<(script|foreignObject|metadata|title|desc|sodipodi:namedview)\b.*?</\1>', '', svg, flags=re.S)
    svg = re.sub(r'<sodipodi:namedview[^>]*/>', '', svg)
    svg = re.sub(r'\s(?:on\w+|(?:inkscape|sodipodi):[\w-]+|xmlns:(?:inkscape|sodipodi|rdf|cc|dc))="[^"]*"', '', svg)
    svg = re.sub(r'\s(?:xlink:)?href="(?!#)[^"]*"', '', svg)
    svg = re.sub(r'(?<![\w#])(\d*\.\d{4,})', lambda m: f'{float(m.group(1)):.4f}'.rstrip('0').rstrip('.'), svg)
    return re.sub(r'>\s+<', '><', re.sub(r'\s{2,}', ' ', svg)).strip()


def viewbox(svg):
    head = svg[:svg.find('>') + 1]
    m = re.search(r'viewBox="([^"]+)"', head)
    if m:
        v = [float(t) for t in re.split(r'[ ,]+', m.group(1).strip())]
        return v[2], v[3]
    w = re.search(r'\swidth="([\d.]+)', head); h = re.search(r'\sheight="([\d.]+)', head)
    return (float(w.group(1)), float(h.group(1))) if w and h else (100.0, 100.0)


def main(src):
    os.makedirs(OUT, exist_ok=True)
    index, report = [], {}
    for country in ('uk', 'us'):
        cats, seen, dropped = {}, {}, dict(raster=0, duplicate=0, empty=0, live_text=0)
        for i, x in enumerate(json.load(open(os.path.join(src, country + '.json'), encoding='utf-8'))):
            svg = x.get('svg') or ''
            if not svg: dropped['empty'] += 1; continue
            if '<image' in svg: dropped['raster'] += 1; continue
            if '<text' in svg: dropped['live_text'] += 1; continue
            svg = recolour(country, clean(svg))
            name = re.sub(r'\[[a-z0-9]{1,2}\]', '', x.get('name') or '').strip().rstrip('.').strip()
            code = (x.get('diagram') if country == 'uk' else x.get('code')) or ''
            key = (svg)
            if key in seen: dropped['duplicate'] += 1; continue
            seen[key] = True
            if 'viewBox' not in svg[:svg.find('>') + 1]:
                w, h = viewbox(svg)
                svg = svg.replace('<svg ', f'<svg viewBox="0 0 {w:g} {h:g}" ', 1)
            w, h = viewbox(svg)
            head = svg[:svg.find('>') + 1]
            bare = re.sub(r'\s(width|height)="[^"]*"', '', head)
            svg = bare + svg[len(head):]
            if 'xmlns=' not in bare:
                svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
            if 'xlink:' in svg and 'xmlns:xlink' not in svg:
                svg = svg.replace('<svg ', '<svg xmlns:xlink="http://www.w3.org/1999/xlink" ', 1)
            cat = x['category']
            lst = cats.setdefault(cat, [])
            sid = f'{country}-{cat}-{len(lst)}'
            lst.append(svg)
            index.append([sid, country, cat, code, name, round(w, 2), round(h, 2)])
        for cat, lst in cats.items():
            json.dump(lst, open(os.path.join(OUT, f'{country}-{cat}.json'), 'w'), separators=(',', ':'))
        report[country] = dict(kept={c: len(v) for c, v in cats.items()}, total=sum(map(len, cats.values())), dropped=dropped)
    json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print(json.dumps(report))


if __name__ == "__main__":
    main(sys.argv[1])
