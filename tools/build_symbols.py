"""Lift the lorry, cycle, pedestrian and parking symbols out of the DfT sign images.

Each is written to src/data/symbols.json in stroke widths, at the width its official
drawing gives (lorry P2805, cycle S24, pedestrian S2, parking P2501).

    python3 -I tools/build_symbols.py <folder of DfT SVGs> src/data/symbols.json
"""
import json
import re
import sys
from pathlib import Path

# symbol: (file, which paths, width in stroke widths)
SOURCES = {
    'lorry': ('Direction And Tourist Signs/JUNCTION_AHEAD_LEADING_TO_A_DESTINATION_ADVISED_FOR_GOODS_VEHICLES_2805.svg', [4, 5, 6], 24),
    'walker': ('Signs For Cyclists And Pedestrians/DIRECTION_OF_ROUTE_TO_DESTINATION_SHOWN_FOR_PEDESTRIANS_2607.svg', [11], 10),
    'parking': ('Information Signs/DISTANCE_TO_A_PARKING_PLACE_AHEAD_2501.svg', [10, 11], 12),
    'cycle': ('Bus And Cycle Signs/PARKING_PLACE_FOR_PEDAL_CYCLES_968.svg', [7, 8, 9, 10, 11, 12, 13], 17),
}


def parse(d):
    """Absolute M, L, H, V, C and Z commands as (letter, [points])."""
    tokens = re.findall(r'[MLHVCZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    out, i, cmd, here = [], 0, '', (0.0, 0.0)
    while i < len(tokens):
        if tokens[i].isalpha():
            cmd = tokens[i]
            i += 1
        if cmd == 'Z':
            out.append(('Z', []))
            continue
        take = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6}[cmd]
        n = [float(v) for v in tokens[i:i + take]]
        i += take
        if cmd == 'H':
            out.append(('L', [(n[0], here[1])]))
        elif cmd == 'V':
            out.append(('L', [(here[0], n[0])]))
        else:
            out.append((cmd, list(zip(n[0::2], n[1::2]))))
        here = out[-1][1][-1]
        if cmd == 'M':
            cmd = 'L'
    return out


def extremes(segments):
    """Points the outline really passes through, curves sampled."""
    here = (0.0, 0.0)
    for cmd, pts in segments:
        if cmd == 'C':
            a, b, c = pts
            for k in range(33):
                t = k / 32
                u = 1 - t
                yield tuple(u ** 3 * here[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t ** 3 * c[j] for j in (0, 1))
        else:
            yield from pts
        if pts:
            here = pts[-1]


def main(folder, target):
    result = {}
    for name, (file, wanted, width) in SOURCES.items():
        text = (Path(folder) / file).read_text()
        paths = re.findall(r'<path[^>]*? d="([^"]*)"', text)
        segments = [s for i in wanted for s in parse(paths[i])]
        xs, ys = zip(*extremes(segments))
        x0, y0 = min(xs), min(ys)
        k = width / (max(xs) - x0)
        d = ''.join(cmd + ' '.join(f'{round((x - x0) * k, 3):g} {round((y - y0) * k, 3):g}' for x, y in pts) for cmd, pts in segments)
        result[name] = {'w': width, 'h': round((max(ys) - y0) * k, 2), 'd': d}
        print(name, result[name]['w'], 'x', result[name]['h'])
    Path(target).write_text(json.dumps(result, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
