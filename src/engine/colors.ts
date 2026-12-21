/** UK: the DfT "Traffic sign images" palette. US: MUTCD Pantone references as screen approximations. */
export interface Swatch { hex: string; name: string; ref: string }

export const UK = {
  white: { hex: '#FFFFFF', name: 'White', ref: 'retroreflective white' },
  black: { hex: '#000000', name: 'Black', ref: 'BS 381C black' },
  red: { hex: '#E31837', name: 'Red', ref: 'Pantone 186 · CMYK 0/100/81/4' },
  blue: { hex: '#0079C1', name: 'Blue', ref: 'Pantone 300 · CMYK 100/44/0/0' },
  yellow: { hex: '#FFD200', name: 'Yellow', ref: 'Pantone 116 · CMYK 0/16/100/0' },
  green: { hex: '#00703C', name: 'Dark green', ref: 'Pantone 349 · CMYK 100/0/91/42' },
  brown: { hex: '#794400', name: 'Brown', ref: 'Pantone 469 · CMYK 0/52/100/62' },
  lightGreen: { hex: '#5E9732', name: 'Light green', ref: 'Pantone 370 · CMYK 56/0/100/27' },
  orange: { hex: '#FAA634', name: 'Orange', ref: 'Pantone 1375 · CMYK 0/40/90/0' },
} satisfies Record<string, Swatch>;

export const US = {
  white: { hex: '#FFFFFF', name: 'White', ref: 'retroreflective white' },
  black: { hex: '#000000', name: 'Black', ref: 'non-reflective black' },
  red: { hex: '#AF272F', name: 'Red', ref: 'Pantone 1805 C (screen approximation)' },
  blue: { hex: '#002F6C', name: 'Blue', ref: 'Pantone 294 C (screen approximation)' },
  green: { hex: '#006747', name: 'Green', ref: 'Pantone 342 C (screen approximation)' },
  yellow: { hex: '#FED141', name: 'Yellow', ref: 'Pantone 122 C (screen approximation)' },
  orange: { hex: '#E57200', name: 'Orange', ref: 'Pantone 152 C (screen approximation)' },
  brown: { hex: '#693F23', name: 'Brown', ref: 'Pantone 469 C (screen approximation)' },
  pink: { hex: '#DF4661', name: 'Pink', ref: 'Pantone 198 C (screen approximation)' },
  yellowGreen: { hex: '#C4D600', name: 'Fluorescent yellow-green', ref: 'Pantone 382 C (no true match)' },
  purple: { hex: '#59315F', name: 'Purple', ref: 'Pantone 519 C (screen approximation)' },
} satisfies Record<string, Swatch>;

export type UkStatus = 'motorway' | 'primary' | 'nonprimary' | 'local' | 'tourist' | 'temporary' | 'mod' | 'parking' | 'goods' | 'cycle' | 'pedestrian';
export interface Scheme { bg: string; fg: string; border: string; route: string; font: 'transport-medium' | 'transport-heavy'; label: string; arm: number }

const W = UK.white.hex, K = UK.black.hex;
export const UK_SCHEMES: Record<UkStatus, Scheme> = {
  motorway: { bg: UK.blue.hex, fg: W, border: W, route: W, font: 'transport-medium', label: 'Motorway (blue)', arm: 6 },
  primary: { bg: UK.green.hex, fg: W, border: W, route: UK.yellow.hex, font: 'transport-medium', label: 'Primary route (green)', arm: 6 },
  nonprimary: { bg: W, fg: K, border: K, route: K, font: 'transport-heavy', label: 'Non-primary (white)', arm: 4 },
  local: { bg: W, fg: K, border: K, route: K, font: 'transport-heavy', label: 'Local road (white)', arm: 2.5 },
  tourist: { bg: UK.brown.hex, fg: W, border: W, route: W, font: 'transport-medium', label: 'Tourist (brown)', arm: 4 },
  temporary: { bg: UK.yellow.hex, fg: K, border: K, route: K, font: 'transport-heavy', label: 'Temporary / diversion (yellow)', arm: 4 },
  mod: { bg: W, fg: K, border: UK.red.hex, route: K, font: 'transport-heavy', label: 'Ministry of Defence (red border)', arm: 4 },
  parking: { bg: UK.blue.hex, fg: W, border: W, route: W, font: 'transport-medium', label: 'Parking places (blue)', arm: 4 },
  goods: { bg: K, fg: W, border: W, route: W, font: 'transport-medium', label: 'Goods vehicle route (black)', arm: 4 },
  cycle: { bg: UK.blue.hex, fg: W, border: W, route: W, font: 'transport-medium', label: 'Cycle route (blue)', arm: 4 },
  // Schedule 12 Part 2 item 9 allows any contrasting colours; these are the DfT image's.
  pedestrian: { bg: K, fg: UK.yellow.hex, border: UK.yellow.hex, route: UK.yellow.hex, font: 'transport-medium', label: 'Pedestrian route (your colours)', arm: 4 },
};
