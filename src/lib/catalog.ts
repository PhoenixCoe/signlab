/** How the signs are grouped, and how each starting point becomes a sign that can be edited. */
import { makeItem } from '@/engine/free';
import { isOfficialRow, officialFor } from '@/engine/official';
import { defaultDoc, freeStart, type Doc } from '@/engine/model';
import { entryById, LIBRARY, type Entry } from '@/engine/picture';
import { newDoc, pickSign } from './docs';
import { typeOf } from './fields';

export type Country = 'uk' | 'us';
export interface Section { id: string; name: string; short: string; cats: string[]; templates: string[]; match?: (e: Entry) => boolean }

export const SECTIONS: Record<Country, Section[]> = {
  uk: [
    { id: 'direction', name: 'Direction and tourist', short: 'Direction', cats: ['dft-direction-and-tourist-signs'], templates: ['roundabout', 'junction', 'stack', 'flag', 'confirm'] },
    { id: 'diversion', name: 'Diversion routes', short: 'Diversion', cats: [], templates: [], match: (e) => /^(S56|270[2346]|2716)/.test(e[3]) },
    { id: 'emergency', name: 'Emergency routes and phones', short: 'Emergency', cats: [], templates: [], match: (e) => /^(2708|2710|2711|2713)/.test(e[3]) },
    { id: 'tourist', name: 'Tourist symbols', short: 'Tourist', cats: [], templates: [], match: (e) => /^T\d/.test(e[3]) },
    { id: 'motorway', name: 'Motorway', short: 'Motorway', cats: ['dft-motorway-signs'], templates: ['motorway', 'lanes'] },
    { id: 'warning', name: 'Warning', short: 'Warning', cats: ['dft-warning-signs', 'warning'], templates: [] },
    { id: 'rules', name: 'Rules and speed', short: 'Rules', cats: ['dft-regulatory-signs', 'dft-speed-limit-signs', 'dft-traffic-calming', 'regulatory'], templates: [] },
    { id: 'works', name: 'Road works', short: 'Road works', cats: ['dft-road-works-and-temporary'], templates: [] },
    { id: 'parking', name: 'Parking and bus', short: 'Parking', cats: ['dft-on-street-parking', 'dft-bus-and-cycle-signs', 'dft-tram-signs'], templates: [] },
    { id: 'walking', name: 'Walking and cycling', short: 'Walking', cats: ['dft-signs-for-cyclists-and-pedestrians', 'dft-pedestrian-cycle-equestrian', 'dft-pedestrian-zone-signs'], templates: [] },
    { id: 'crossings', name: 'Crossings and bridges', short: 'Crossings', cats: ['dft-level-crossing-signs', 'dft-low-bridge-signs'], templates: [] },
    { id: 'information', name: 'Information', short: 'Information', cats: ['dft-information-signs', 'information'], templates: ['plate', 'border'] },
    { id: 'other', name: 'Lane control and other', short: 'Other', cats: ['dft-tidal-flow-lane-control', 'dft-miscellaneous'], templates: ['custom', 'free'] },
  ],
  us: [
    { id: 'direction', name: 'Direction and guide', short: 'Direction', cats: ['guide'], templates: ['guide', 'conventional', 'street', 'marker'] },
    { id: 'warning', name: 'Warning', short: 'Warning', cats: ['warning'], templates: ['warning'] },
    { id: 'rules', name: 'Rules and speed', short: 'Rules', cats: ['regulatory'], templates: ['speed', 'regulatory'] },
    { id: 'works', name: 'Road works', short: 'Road works', cats: ['construction'], templates: [] },
    { id: 'school', name: 'School', short: 'School', cats: ['school'], templates: [] },
    { id: 'information', name: 'Information', short: 'Information', cats: ['informational'], templates: [] },
    { id: 'recreation', name: 'Recreation', short: 'Recreation', cats: ['recreational'], templates: [] },
    { id: 'other', name: 'Make your own', short: 'Other', cats: [], templates: ['custom', 'free'] },
  ],
};

export const TEMPLATES: Record<string, { name: string; line: string }> = {
  roundabout: { name: 'Roundabout map', line: 'Exits round a ring' },
  junction: { name: 'Junction map', line: 'Roads ahead, left and right' },
  stack: { name: 'Stack', line: 'One arrow per row' },
  flag: { name: 'Flag sign', line: 'Points down a side road' },
  confirm: { name: 'Route and miles', line: 'Seen after a junction' },
  motorway: { name: 'Motorway junction', line: 'Exit and distance' },
  lanes: { name: 'Lane drop', line: 'Which lane goes where' },
  plate: { name: 'Text plate', line: 'Your own words' },
  custom: { name: 'Other scripts', line: 'Arabic, Chinese and more' },
  border: { name: 'Country border', line: 'Welcome plate, speed limit, units' },
  free: { name: 'Blank square', line: 'Anything you like, no rules' },
  guide: { name: 'Freeway guide sign', line: 'Exits and shields' },
  conventional: { name: 'Destination sign', line: 'Places and distances' },
  street: { name: 'Street name', line: 'Name on a blade' },
  marker: { name: 'Route marker', line: 'Shield and direction' },
  speed: { name: 'Speed limit', line: 'Black on white' },
  regulatory: { name: 'Rule sign', line: 'Words on white' },
  warning: { name: 'Warning diamond', line: 'Black on yellow' },
};

export const signsIn = (country: Country): Entry[] => LIBRARY.filter((e) => e[1] === country);
export const sectionOf = (e: Entry): Section | undefined => {
  const list = SECTIONS[e[1] as Country];
  return list.find((s) => s.match?.(e)) ?? list.find((s) => s.cats.includes(e[2]));
};
/** Whether a sign belongs in a group: a group picked out by sign number takes those signs from the group of their category. */
export const inSection = (s: Section, e: Entry): boolean => sectionOf(e) === s;

/** An empty square with a border, for starting from nothing. */
export function blankDoc(country: Country): Doc {
  const inch = country === 'us';
  const side = inch ? 24 : 600;
  const free = { ...freeStart(inch ? 'in' : 'mm'), w: side, h: side, bg: '#FFFFFF', border: '#000000', borderW: inch ? 0.75 : 20, radius: inch ? 1.5 : 40, items: [] };
  const d = { ...defaultDoc(), country, free };
  return country === 'uk' ? { ...d, uk: { ...d.uk, type: 'free' } } : { ...d, us: { ...d.us, type: 'free' } };
}

/**
 * The sign at the border of Northern Ireland: a welcome plate, the speed limit roundel (diagram 670)
 * and a plate giving the units, one below the next with nothing behind them. It is built from parts you can change.
 */
export function borderDoc(): Doc {
  const W = 900, gap = 40;
  const board = { w: W, h: 1400, unit: 'mm' as const, bg: '' };
  const plate = (y: number, h: number, id: string) => ({ ...makeItem(board, { kind: 'shape', shape: 'rect', x: W / 2, y, w: W, h, fill: '#FFFFFF', stroke: '#000000', strokeW: 14, radius: 30 }), id });
  const line = (text: string, y: number, h: number) => makeItem(board, { kind: 'text', text, font: 'transport-medium', fill: '#000000', align: 'centre', x: W / 2, y, h });
  const top = 430, ring = 600, low = 270;
  const ringTop = top + gap, lowTop = ringTop + ring + gap;
  const items = [
    plate(top / 2, top, 'welcome'), line('Welcome to', 105, 52), line('NORTHERN', 215, 84), line('IRELAND', 320, 84),
    makeItem(board, { kind: 'sign', sign: 'uk-dft-speed-limit-signs-5', x: W / 2, y: ringTop + ring / 2, w: ring, h: ring }),
    plate(lowTop + low / 2, low, 'units'), line('Speed limits in', lowTop + 85, 52), line('miles per hour', lowTop + 185, 52),
  ];
  const free = { ...freeStart('mm'), w: W, h: lowTop + low, bg: '', border: '#000000', borderW: 0, radius: 0, grow: false, items };
  const d = defaultDoc();
  return { ...d, country: 'uk', free, uk: { ...d.uk, type: 'free' } };
}

export const templateDoc = (country: Country, type: string): Doc => (type === 'free' ? blankDoc(country) : type === 'border' ? borderDoc() : newDoc({ ...defaultDoc(), country }, type));

/** A sign from the library, ready to edit. The DfT's own signs keep their sizes and plates. */
export function libraryDoc(e: Entry): Doc {
  const d = defaultDoc();
  const country = e[1] as Country;
  if (country === 'uk' && isOfficialRow(e[0], e[2])) return { ...d, country, uk: { ...d.uk, type: 'official', official: pickSign(e[0]) } };
  // Others are a picture whose longer side starts at 600 mm or 30 inches.
  const longest = country === 'us' ? 30 : 600;
  return { ...d, country, picture: { id: e[0], width: Math.round((longest * e[5]) / Math.max(e[5], e[6])) } };
}

export const libraryName = (e: Entry) => { const n = e[4].replace(/\n/g, ' '); return `${n.length > 48 ? `${n.slice(0, 46).trimEnd()}…` : n} (${e[3]})`; };

/** The word under a saved sign, such as "Warning". */
export function kindOf(doc: Doc): string {
  const byEntry = (id: string) => { const e = entryById(id); return (e && sectionOf(e)?.short) || 'Sign'; };
  if (doc.picture) return byEntry(doc.picture.id);
  const type = typeOf(doc);
  if (type === 'official') return byEntry(officialFor(doc.uk.official).id);
  if (type === 'free') return 'Your own';
  if (type === 'custom') return 'Other scripts';
  return SECTIONS[doc.country as Country].find((s) => s.templates.includes(type))?.short ?? 'Sign';
}

export function ago(then: number, now = Date.now()): string {
  const min = Math.floor((now - then) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} ${min === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  return new Date(then).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
