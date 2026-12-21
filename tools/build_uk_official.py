"""Add the Department for Transport's own sign artwork to the library (Crown copyright, OGL v3).

Run: python3 -I tools/build_uk_official.py <folder holding SVGs/MANIFEST.csv>
The folder is the "National (TSRGD 2016)" set of https://github.com/wr-rusty/traffic-signage, built from
the "Traffic sign images" packs on GOV.UK. UK signs that pack does not hold are kept from the community
library and marked as such. Run after tools/build_signs.py.
"""
import csv, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_signs import OUT, clean, recolour, viewbox

WARNING_SIZES = (600, 750, 900, 1200, 1500)
# The pack's artwork for these has no white behind it: the white of the sign was taken for the page.
NEEDS_WHITE = {'523.1', '524.1', '2933'}
# Current signs the pack lacks. The rest of the community set is left out: much of it is withdrawn or not a sign.
COMMUNITY = {'512.3', '515', '543', '551.3', '605.2', '622.9', '976', '2123', '2124'}
base = lambda code: (re.match(r'\d+(\.\d+)?', code) or [code])[0]
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


PERMITS = json.load(open(os.path.join(OUT, '..', 'permits.json'), encoding='utf-8'))


def add_white(svg):
    outline = re.search(r'<path [^>]*d="(M[^"]*?)(?=M|")', svg)
    at = svg.index('<path ')
    return f'{svg[:at]}<path fill="#FFFFFF" d="{outline[1]}"/>{svg[at:]}'


def main(src):
    rows = list(csv.DictReader(open(os.path.join(src, 'SVGs', 'MANIFEST.csv'), encoding='utf-8-sig')))
    index = json.load(open(os.path.join(OUT, 'index.json'), encoding='utf-8'))
    community = [e for e in index if e[1] == 'uk' and not e[2].startswith('dft-')]
    others = [e for e in index if e[1] != 'uk']
    art = {e[0]: None for e in community}
    for cat in {e[2] for e in community}:
        lst = json.load(open(os.path.join(OUT, f'uk-{cat}.json'), encoding='utf-8'))
        for e in community:
            if e[2] == cat:
                art[e[0]] = lst[int(e[0].rsplit('-', 1)[1])]

    cats, entries, have = {}, [], set()
    for r in rows:
        family = os.path.join(src, 'SVGs', r['family'])
        path = os.path.join(family, os.path.basename(r['file'] or ''))
        if not r['file'] or not os.path.isfile(path):
            continue
        svg = recolour('uk', clean(open(path, encoding='utf-8').read()))
        vw, vh = viewbox(svg)
        head = svg[:svg.find('>') + 1]
        svg = re.sub(r'\s(width|height|version)="[^"]*"', '', head) + svg[len(head):]
        if r['code'] in NEEDS_WHITE:
            svg = add_white(svg)
        cat = 'dft-' + slug(r['family'])
        lst = cats.setdefault(cat, [])
        group = re.sub(r'\.0$', '', r['diagram'] or r['code'])
        # A size is only given where a law table or a triangle's drawing states it; other figures read off the
        # drawings are lettering heights or stroke widths, not sizes, so those signs keep proportions only.
        ratio = vw / vh
        code = group
        sizes = shape = None
        if code in PERMITS['heights']:
            sizes, shape = PERMITS['heights'][code], 'triangle' if code == '602' else 'octagon'
        elif code in PERMITS['circle'] and 0.97 < ratio < 1.03:
            sizes, shape = PERMITS['circle'][code]['sizes'], 'circle'
        elif r['family'] == 'Warning Signs' and 1.12 < ratio < 1.155:
            listed = {int(n) for n in re.findall(r'\d+', r['notes'] or '')} & set(WARNING_SIZES)
            sizes, shape = sorted(listed) or [600], 'triangle'
        elif code in ('670', '671', '672', '673') and 0.97 < ratio < 1.03:
            listed = {int(n) for n in re.findall(r'\d+', r['notes'] or '')} & {300, 450, 600, 750, 900, 1200, 1500}
            sizes, shape = sorted(listed | {600}), 'circle'
        name = r['name'].strip().rstrip('.')
        entries.append([f'uk-{cat}-{len(lst)}', 'uk', cat, r['code'], name, round(vw, 2), round(vh, 2), group, sizes, shape])
        lst.append(svg)
        have.add(r['code'])
        have.add(base(r['code']))

    extra = [e for e in community if str(e[3]) in COMMUNITY and str(e[3]) not in have]
    kept = {}
    for e in extra:
        lst = kept.setdefault(e[2], [])
        entries.append([f'uk-{e[2]}-{len(lst)}', 'uk', e[2], e[3], e[4], e[5], e[6], base(str(e[3])) if e[3] else '', None, None])
        lst.append(art[e[0]])
    for f in os.listdir(OUT):
        if f.startswith('uk-'):
            os.remove(os.path.join(OUT, f))
    for cat, lst in {**cats, **kept}.items():
        json.dump(lst, open(os.path.join(OUT, f'uk-{cat}.json'), 'w'), separators=(',', ':'))
    json.dump(entries + others, open(os.path.join(OUT, 'index.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    print({c: len(v) for c, v in cats.items()}, 'official', sum(map(len, cats.values())), 'community extras', len(extra))


if __name__ == '__main__':
    main(sys.argv[1])
