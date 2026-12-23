/**
 * Diagram 515, sharp deviation of route: a black board with white chevrons at 45 degrees. TSRGD 2016 Sch 2 Pt 6 item 3 lets the
 * number of chevrons be varied and the chevrons point to the right as well as to the left; drawing P515 adds one chevron
 * for every 600 mm of board at its 400 mm height, and the working drawing in the library has three.
 * Units are tenths of a millimetre inside the drawing, as in the DfT's own artwork.
 */
export const CHEVRON = { base: 3, min: 1, max: 8, step: 594, edge: 2, height: 400, chevron: 200 };

export const chevronCount = (n?: number) => Math.min(CHEVRON.max, Math.max(CHEVRON.min, Math.round(n ?? CHEVRON.base)));
/** Width of the board in the artwork's units (a tenth of a millimetre). */
const boardWidth = (n: number) => n * CHEVRON.step + CHEVRON.edge;
export const chevronViewWidth = (n: number) => boardWidth(n) / 10;

/** The board with `n` chevrons, pointing left as drawn or, with `right`, to the right. */
export function chevronSvg(n: number, right: boolean): { svg: string; vw: number; vh: number } {
  const count = chevronCount(n), w = boardWidth(count), h = CHEVRON.height, c = CHEVRON.chevron;
  const at = (x: number) => (right ? w - x : x);
  const one = (i: number) => {
    const o = i * CHEVRON.step;
    const pts: [number, number][] = [[c + o, 0], [o, c], [c + o, h], [c + c - 2 + o, h], [c - 2 + o, c], [c + c - 2 + o, 0]];
    return `M${pts.map(([x, y]) => `${+at(x).toFixed(2)} ${y}`).join(' L')}Z`;
  };
  const chevrons = Array.from({ length: count }, (_, i) => one(i)).join(' ');
  const vw = chevronViewWidth(count);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${+vw.toFixed(2)} ${h / 10}"><g transform="scale(0.1)"><path fill="#000000" d="M0 0H${w}V${h}H0Z"/><path fill="#FFFFFF" d="${chevrons}"/></g></svg>`;
  return { svg, vw, vh: h / 10 };
}
