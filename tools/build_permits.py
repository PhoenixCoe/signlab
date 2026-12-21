"""What TSRGD 2016 lets go under each warning and round sign, written to src/data/permits.json.

Taken from the Schedule 2 and Schedule 3 sign tables (and Schedule 9 for Stop and Give way).
Run: python3 -I tools/build_permits.py
"""
import json, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'permits.json')


def opt(words=None, distance='no', arrow='no', **more):
    return dict(words=words or [], distance=distance, arrow=arrow, **more)


dist = opt(distance='yes')
dist_arrow = opt(distance='yes', arrow='optional')
arrow = opt(arrow='required')
for_dist = opt(['For'], distance='yes')
camber = opt(['Adverse camber'])
low_gear = opt(['Keep in low gear'])
oncoming = opt(['Oncoming vehicles in middle of road'])
single = [dist,
          opt(['Single file traffic'], arrow='optional'),
          opt(['Single file traffic'], 'yes', 'optional'),
          opt(['Single file traffic for'], 'yes'),
          opt(['Single track road'], arrow='optional'),
          opt(['Single track road', 'Single track road for'], 'yes', 'optional'),
          oncoming]
children = ['School', 'Patrol', 'Playground', 'Disabled children', 'Blind children', 'Deaf children']
people = ['Disabled people', 'Blind people']
hazards = ['Ambulance station', 'Blasting', 'Blind summit', 'Concealed access', 'Fire station', 'Hidden dip',
           'Pedestrians crossing', 'Pedestrians and cyclists crossing', 'Road liable to flooding', 'Rising bollards']

W = {}
for c in ['504.1', '505.1', '506.1', '507.1', '508.1', '509.1', '522']:
    W[c] = [dist]
W['510'] = [dist, camber]
for c in ['512', '512.1', '512.2', '512.3']:
    W[c] = [camber, low_gear, oncoming]
W['513'] = [for_dist, camber, low_gear, oncoming]
W['516'] = W['517'] = single
W['520'] = [dist, opt(['Single file traffic'], 'optional'), opt(['Single file traffic for'], 'yes')]
W['521'] = [dist, for_dist]
W['523.1'] = W['524.1'] = [dist_arrow, for_dist, arrow, opt(['Low gear now']), low_gear, opt(['Low gear for'], 'yes')]
W['528'] = W['529.1'] = [dist_arrow, arrow, oncoming]
for c in ['529', '554B', '555', '770', '771', '772', '782']:
    W[c] = [dist_arrow, arrow]
W['544.1'] = [dist_arrow, arrow, opt(['No footway for'], 'yes')]
W['544.2'] = [dist_arrow, arrow, opt(people, arrow='optional'), opt(people, 'yes', 'optional')]
W['545'] = [opt(children, arrow='optional'), opt(children, 'yes', 'optional'), opt(['No footway for'], 'yes')]
W['950'] = [dist_arrow, arrow, opt(['Cycle crossing', 'Cycles crossing'], arrow='optional'),
            opt(['Cycle crossing', 'Cycles crossing'], 'yes', 'optional')]
for c in ['548', '549', '550', '550.2', '551', '551.2', '555.1', '558.1', '559', '581', '582']:
    W[c] = [for_dist]
W['550.1'] = [dist_arrow, arrow, for_dist]
farm = ['Farm traffic', 'Wide vehicles', 'Tractors turning']
W['553.1'] = [opt(farm), opt([f + ' for' for f in farm], 'yes')]
W['552'] = [dist_arrow, arrow, opt(['Horse drawn vehicles and animals'], arrow='required')]
W['554C'] = [opt(['For'], 'yes', 'optional'), arrow]
W['554'] = [dist_arrow, arrow, opt(['Road liable to flooding'], arrow='optional')]
W['554.1'] = [low_gear]
W['556.1'] = [opt(['Soft verges']), opt(['Soft verges for'], 'yes')]
W['557.1'] = [opt(['Hump', 'Humps'], arrow='optional-or-both'), opt(['Hump', 'Humps for'], 'yes', 'optional-or-both')]
W['558'] = [for_dist, opt(['Gliders']), opt(['Gliders for'], 'yes')]
W['583'] = [opt(['Slow lorries for'], 'yes')]
W['584'] = [opt(['Queues likely', 'Queues likely on slip road'], arrow='optional')]
W['779'] = [opt(['Safe height'], safe=True), opt(['Safe height'], 'optional', 'optional', safe=True)]
W['562'] = [opt(hazards, arrow='optional'), opt(hazards, 'yes', 'optional')]

# Second plates a warning sign may also carry: official artwork, by diagram.
EXTRA = {}
for c in ['504.1', '505.1', '506.1', '507.1', '516', '517', '520', '523.1', '524.1', '528']:
    EXTRA.setdefault(c, []).append('511')
for c in ['510', '512', '512.1', '512.2', '512.3', '513']:
    EXTRA[c] = ['511', '513.2', '513.1A'] if c != '510' else ['511', '513.1A']
for c in ['523.1', '554.1']:
    EXTRA.setdefault(c, []).append('817.2')

ALL = [270, 300, 450, 600, 750, 900, 1200, 1500]
upto = lambda lo, hi: [s for s in ALL if lo <= s <= hi]
small = [150, 300, 450, 600]
tiny = [100, 150, 270, 300, 450, 600]
access = [[8], [15], [8, 15]]
heavy = [[6], [8], [15], [8, 15]]
authorised = [[8], [17], [8, 17]]

# diagram: (permitted diameters, permitted sets of plate paragraphs from Schedule 3 Part 3)
C = {
    '606': (ALL, [[1], [2], [3]]), '609': (upto(450, 1200), [[1], [2], [3]]), '610': (ALL, [[2]]),
    '611': (ALL, []), '642': (upto(300, 1200), [[4], [5]]), '632': (upto(600, 1200), [[4], [5], [6], [7]]),
    '614': (upto(270, 1200), [[4], [5]]), '612': (upto(270, 1200), [[3], [8], [8, 3]]),
    '613': (upto(270, 1200), [[3], [8], [8, 3]]), '615': (upto(600, 1200), [[5], [9], [10]]),
    '616': (upto(270, 1200), [[11]]), '617': (upto(450, 1200), [[12], [13], [14], [14, 8], [14, 15], [14, 8, 15]]),
    '619': (upto(450, 1200), access), '622.1A': (upto(450, 1500), heavy), '622.2': (upto(450, 900), []),
    '622.4': (upto(600, 900), [[6]]), '622.8': (upto(450, 1200), [[16], [16, 8], [16, 15], [16, 8, 15]]),
    '952': (upto(450, 1200), access), '619.1': (upto(450, 1200), access), '622.7': (upto(450, 1200), access),
    '619.2': (upto(450, 1200), access), '951': ([150, 270, 300, 450, 600], []), '625.1': (small, []),
    '622.5': (small, access), '622.6': (small, access), '629.1': (upto(600, 900), heavy),
    '629A': (upto(750, 1200), heavy), '629.2A': (upto(750, 1500), []),
    '955': (tiny, []), '956': (tiny, []), '956.1': (tiny + [750], []), '956.2': (tiny + [750], []), '957': (tiny, []),
    '953': (upto(450, 900), authorised), '953A': (upto(450, 900), authorised), '953B': (upto(600, 1200), authorised),
    '953.1': (upto(450, 900), authorised), '953.1A': (upto(600, 1200), authorised),
    '953.1B': (upto(600, 1200), authorised), '953.1C': (upto(600, 1200), authorised),
}
# Schedule 9 gives these as sign heights.
HEIGHTS = {'601.1': [750, 900, 1200], '602': [600, 750, 900, 1200, 1500]}

json.dump(dict(warning=W, extra=EXTRA, circle={k: dict(sizes=s, plates=p) for k, (s, p) in C.items()}, heights=HEIGHTS),
          open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(W), 'warning,', len(C), 'round')
