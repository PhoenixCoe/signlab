/** The rules SignLab works to, with how far each has been checked against the published pages. */
import { UK, US } from '../engine/colors';
import { LETTERS } from '../engine/us';
import { X_TABLE } from '../lint/audit';

export type Status = 'checked' | 'open';
export interface Block { heading?: string; list?: string[]; head?: string[]; rows?: string[][] }
export interface Section { title: string; status: Status; source: string; blocks: Block[] }

const TSM = 'Traffic Signs Manual, Chapter 7 (2018)';

const mph = (table: readonly (readonly [number, number, number])[], limit: number) => {
  const row = table.find(([top]) => limit <= top);
  return row ? `${row[1]} (${row[2]})` : 'none';
};

const UK_SECTIONS: Section[] = [
  {
    title: 'Units and tiles', status: 'checked', source: `${TSM}, section 2`,
    blocks: [{ list: [
      'All UK sizes are in stroke widths (sw). One stroke width is a quarter of the x-height.',
      'Each character sits on a tile 8 sw high. Capitals are 5.6 sw, with 0.4 sw above and 2 sw below.',
      'Motorway numerals are 8 sw and fill the tile.',
      'Spacing is measured to tile edges, not to the ink.',
      'Standard x-heights are 50, 60, 75, 100, 125, 150, 200, 250, 300 and 400 mm.',
      'Lines of one message butt together. A separate message starts 2 sw lower.',
    ] }],
  },
  {
    title: 'Alphabets', status: 'checked', source: `${TSM}, 2.1`,
    blocks: [{ head: ['Alphabet', 'Used for'], rows: [
      ['Transport Medium', 'White lettering on green, blue, brown, red or black'],
      ['Transport Heavy', 'Black lettering on white, yellow or orange'],
      ['Motorway', 'Route numbers on motorway signs'],
    ] }, { list: [
      'Route numbers on a primary route are yellow.',
      'Only the first word has a capital unless the words are a proper name.',
      'SignLab ships all of them as font files. Transport Medium is the Roadgeek 2005 drawing of it, spaced on the Schedule 17 tile widths; the Motorway numerals are traced from Schedule 17 Parts 3 and 4.',
      'The included Transport Heavy file has no accented letters.',
    ] }],
  },
  {
    title: 'Spacing within a line', status: 'checked', source: `${TSM}, Figures 2-2 and 2-3`,
    blocks: [{ head: ['Between', 'sw'], rows: [
      ['Words, and figures with “yards”, “miles” or “Junction”', '2.5'],
      ['Border and arrow, arrow and legend, legend and panel or patch', '2.5'],
      ['Route letter and number', '1'],
      ['A figure and “m”, or “J” and a number', '1'],
      ['A price and “m”, as in £25m', '0.5'],
      ['A figure and yds, am, pm or mins; around “&” between initials', '1.5'],
      ['After a comma, or after a shortened word such as “M.”', '1.5'],
      ['Each side of a hyphen', '1.5'],
      ['Extra after an apostrophe before b, h, k or l', '0.5'],
    ] }],
  },
  {
    title: 'Borders, panels and patches', status: 'checked', source: `${TSM}, 2.5, 3.2, 3.3 and Figure 3-9`,
    blocks: [{ list: [
      'The sign border is 1.5 sw. The inner corner radius equals the border width.',
      'Text plates: 2.5 sw at the sides and top, 1.5 sw at the bottom. All capitals: 2.8 sw above and 1.2 sw below the tiles.',
      'A panel shows the status of the road turned onto: 2.5 sw at the sides and top, 1.5 sw at the bottom.',
      'A patch shows a route number of higher status: 1 sw at the sides, 1.5 sw above, nothing below.',
      'Only a dark panel or patch on a dark sign has a white border, 0.5 sw wide.',
      'A panel is never placed on another panel. White signs have black borders.',
    ] }],
  },
  {
    title: 'Line and block spacing', status: 'checked', source: `${TSM}, Figures 3-16 and 3-17`,
    blocks: [{ head: ['Between', 'sw'], rows: [
      ['Two lines of one legend', '0'],
      ['A bracketed route number below a name', '0.5'],
      ['Two panels within a block', '2.5'],
      ['A panel and the legend below it', '2'],
      ['Two legend blocks', '2'],
      ['A legend block and a panel', '2.5'],
      ['A panel and the legend block below it', '4'],
      ['A name and its distance, at least', '7'],
    ] }],
  },
  {
    title: 'x-height by speed', status: 'checked', source: `${TSM}, Appendix E and Table 2-1`,
    blocks: [
      { heading: 'Recommended x-height in mm, with the minimum in brackets, by 85th percentile speed', head: ['Up to mph', 'Advance', 'Direction', 'Confirmatory'],
        rows: [20, 30, 40, 50, 60, 70].map((v) => [String(v), mph(X_TABLE.advance, v), mph(X_TABLE.direction, v), v === 20 ? 'none' : mph(X_TABLE.confirm, v)]) },
      { list: ['Motorway signs: 300 mm, at least 250 mm.', 'Overall sizes are rounded up: to 5 mm below 125 mm x-height, 10 mm up to 200 mm, 15 mm up to 300 mm and 20 mm at 400 mm.'] },
    ],
  },
  {
    title: 'Stack signs', status: 'checked', source: `${TSM}, section 4`,
    blocks: [{ list: [
      'No more than three directions. Ahead comes first, then left turns, then right turns.',
      'Arrows are 16 sw long and 8 sw wide, or 14 sw for a vertical arrow beside one line of legend.',
      'Arrows sit 2.5 sw from the border and from the legend. All legend is ranged left.',
      'Dividers between routes are 1 sw; the divider under a junction name is 1.5 sw.',
      'Where the arrow sets the height of a row, the gap above the tiles is 1 sw more than below.',
    ] }],
  },
  {
    title: 'Map signs and roundabouts', status: 'checked', source: `${TSM}, section 5`,
    blocks: [{ head: ['Arm', 'Width in sw'], rows: [
      ['Motorway or primary route', '6'], ['Numbered non-primary road', '4'], ['Minor or local road', '2.5'], ['Grade separated junction', '5'],
    ] }, { list: [
      'A forward arm reaches at least 12.5 sw above a side arm. A side arm ends two thirds of the way along its longest legend.',
      'Legend sits 1.5 sw above and 2.5 sw below a side arm, and at least 4 sw from the forward arm.',
      'Unrelated legends are kept 12 sw apart, or 14 sw below a panel, patch or symbol.',
      'Roundabout ring: outer radius 12 sw, inner radius 7 sw, broken by 30 degrees beside the approach.',
      'Exit arms are at least 12 sw from the ring and the approach at least 8.5 sw. Legend stays outside a radius of 14.5 sw.',
      'Arms and rings stay 4 sw inside the border; the approach ends 1.5 sw above it.',
    ] }],
  },
  {
    title: 'Flag-type direction signs', status: 'checked', source: `${TSM}, section 7 and Figure 7-1`,
    blocks: [{ head: ['Sign height in sw', 'Chevron width in sw'], rows: [
      ['Under 19', '3'], ['19 to under 27', '4'], ['27 to under 35', '5'], ['35 to under 43', '6'], ['43 to under 51', '7'], ['51 to under 59', '8'],
    ] }, { list: [
      'The point is cut at 60 degrees. The chevron sits half its width inside the edge.',
      'Legend stops 2 sw short of the chevron.',
    ] }],
  },
  {
    title: 'Route confirmatory signs', status: 'checked', source: `${TSM}, section 8`,
    blocks: [{ list: [
      'The route number is centred, 1.5 sw above the first place, or 3 sw when the number is in a patch.',
      'Distances are in miles, lined up in one column at least 7 sw from the names.',
      'A second route number section starts 4 sw lower.',
    ] }],
  },
  {
    title: 'Motorway signs', status: 'checked', source: `${TSM}, 10.1 to 10.3 and Figure 5-11`,
    blocks: [{ list: [
      'Junction number patch: 8, 14 or 20 sw wide for one, two or three characters, drawn at 80 per cent.',
      'The legend is at least 5 sw above the junction patch and the distance at least 7 sw from it.',
      'Arms are 5 sw wide. The side arm leaves at 60 degrees and its centre line is at least 24 sw long.',
      'The forward arm sits 4 sw inside the border and starts 1.5 sw above it.',
    ] }],
  },
  {
    title: 'Backing boards', status: 'checked', source: 'Traffic Signs Manual Chapter 7 section 14.9.4, Chapter 4 section 1.12 and Chapter 1 section 7.2',
    blocks: [{ list: [
      'A grey backing board can carry an assembly of signs, such as a sign with plates below it.',
      'The space between any sign and the edge of the backing board should be at least 50 mm. SignLab keeps that space when a board of your own colour is put behind several signs.',
      'A yellow backing board must be rectangular; a grey one may have another shape. Yellow ones are intrusive and used sparingly, and direction signs are not mounted on them.',
    ] }],
  },
  {
    title: 'Permitted wording variants (Schedules 7 to 10)', status: 'checked', source: 'TSRGD 2016 Schedule 7 Parts 1 and 2, as made',
    blocks: [{ list: [
      'Items 1, 3, 4, 5, 7, 8, 9, 10, 11, 16 and 17 (diagrams 664, 664.1, 664.2, 640.5, 647, 642.4, 642.5, 663.4, 664.3, 667.2 and 668.2) have no permitted variants. Their wording is fixed.',
      'Diagram 646: the days of the week may be varied, and the times in the am and pm panels may be any other periods.',
      'Diagram 666: the number on the lorry symbol may be varied, and the lorry or the bus symbol may be left out.',
      'Diagrams 667 and 668: an arrow pointing left or right may be added.',
      'Diagrams 667.1 and 668.1: an arrow may be added in the lower panel, “In marked bays” may be added or put in place of the times, and the time period may be varied.',
      'Schedules 8 and 10, and the tables of Schedule 9 that list variants, are read the same way: pedestrian zone and charging signs (618.3B, 618.3C, 677, 678, 818.6, 818.7, 894), junction and other regulatory signs (651, 626.2A, 622.10, 784.1, 959.1, 959B, 2602.3, 2901, 2930) and speed limit signs (670, 672 to 675A).',
      'SignLab checks these when the words of one of these signs are typed over.',
    ] }],
  },
  {
    title: 'Signs not yet in the library', status: 'open', source: 'Diagram numbers in the sign tables of TSRGD 2016 Schedules 2 to 15, compared with the library',
    blocks: [{ heading: 'Diagrams the schedules give that the library does not have yet (road markings, 1000 series, are not included)', list: [
      'Schedule 2: 554B, 554C, 513.1A, 528.1, 530A, 531.1A, 532.4, 530.2, 560.',
      'Schedule 3: 629A, 956.1, 956.2, 953A, 953B, 953.1A, 953.1B, 953.1C.',
      'Schedule 7: 664.1, 664.2, 642.4, 642.5, 663.4, 664.3, 668.1.',
      'Schedule 8: 618.3B, 618.3C, 618.4A, 618.4B, 677, 678, 818.6, 818.7, 894, 679.',
      'Schedule 9: 622.10, 960.2, 959B.',
      'Schedule 10: 675A, 675B, 676.',
      'Schedule 11: 811A, 816.1, 887, 888, 889, 890, 891, 820A, 882, 886, 962.2, 857A, 857B, 2714, 2715, 2718, 2712, 880.1, 785.1, 971, 2401, 2403.1, 2404, 864.2, 865.',
      'Schedule 12: 2917.1, 2308.1, 2309.1, 2904.2, 2017.1, 2019.1, 2141, 2215, 2301.1, 2301.2, 2703.1, 2711.1, 2801, 818.5.',
      'Schedule 13: 554A, 554D, 7009.1, 7006.1, 7007.1, 7008, 7101.1, 7102, 7103, 7104, 7105, 7402, 7403, 7202.1, 7243, 7244, 7245, 633.1, 636, 636.1, 636.2, 640.1, 7025, 7026, 7029, 7014.1, 7003.1, 7005, 7006, 830.3, 832.1B.',
      'Schedule 14: 3000, 3000.1, 3000.2, 3000.2A, 3014, 4003.8, 4003.1A, 4003.4A, 4003.7A, 4004, 605.3, 4005, 4007, 548.1A, 7011.2, 545.1, 3013, 3013.1, 3013.2, 3013.3, 3013.4, 3013.5, 3001.4.',
      'Schedule 15: 6002, 6002.1, 6008.2, 6021, 6022, 6023, 6031.2, 6032.1.',
    ] }],
  },
  {
    title: 'Welsh and Gaelic', status: 'checked', source: `${TSM}, sections 15 and 16`,
    blocks: [
      { heading: 'Wales', list: [
        'Welsh goes above English in the same colour, ranged left.',
        'Every pair of names, or single name, is 4 sw from the next. On other signs the languages are 3 sw apart.',
        'The x-height is not reduced. Bilingual direction signs need Welsh Government authorisation.',
      ] },
      { heading: 'Scotland', list: [
        'Gaelic goes above English. On green and brown signs it is yellow; on white signs it is dark green.',
        'Names spelt the same in both languages appear once.',
        'Further pairs are 2 sw apart, or 3 sw when the top line has an accented capital.',
      ] },
    ],
  },
  {
    title: 'Colours', status: 'open', source: 'DfT traffic sign images palette. BS 381C and BS EN 12899-1 not yet consulted.',
    blocks: [{ head: ['Colour', 'Screen', 'Print reference'], rows: Object.values(UK).map((s) => [s.name, s.hex, s.ref]) },
      { head: ['Colour', 'BS 381C'], rows: [['Yellow', '355'], ['Orange', '557'], ['Red', '537'], ['Blue', '109'], ['Green', '225'], ['Dark green', '226'], ['Brown', '411'], ['Grey', '693']] }],
  },
  {
    title: 'Credits and licences', status: 'checked', source: 'Licence files shipped with the fonts',
    blocks: [{ heading: 'Lettering', list: [
      'Transport Medium and Transport Heavy are the Roadgeek 2005 drawings by Michael D. Adams. They are free to use on the web, for hobby and for teaching. Their licence says they must not be used for commercial work off the web, including making real road signs.',
      'The FHWA alphabets are the Roadgeek 2014 re-creations by Sammi De Guzman, under the MIT licence.',
      'Roadgeek says none of these fonts is a claim to meet any specification. For signs that will be made and put up, use the official fonts and artwork from the road authority.',
    ] }, { heading: 'Sign artwork', list: [
      'Official UK sign shapes and pictures are redrawn from the Department for Transport traffic sign images. They are Crown copyright.',
      'Pictures you add yourself, and fonts you upload, are yours. SignLab marks them as not part of any standard.',
    ] }],
  },
  {
    title: 'Still to be checked', status: 'open', source: 'Not yet read page by page',
    blocks: [{ list: [
      'Chapter 7 sections 11 to 14 and appendices A, B, C, F and G.',
      'The other chapters of the Traffic Signs Manual.',
      'The parts of the TSRGD 2016 schedules other than Schedule 7 Parts 1 and 2: Schedules 1, 4, 6 and 16 to 19, the rest of Schedule 9, and the variants in Schedules 11 to 15.',
      'The working drawings for individual signs.',
    ] }],
  },
];

const CLASSES = ['majorA', 'majorB', 'intermediate', 'minor', 'overhead'] as const;
const letterRows = (road: keyof typeof LETTERS) => ([['upper', 'Destination capitals'], ['distance', 'Distance figures'], ['words', 'Words'], ['cardinal', 'Cardinal directions']] as const)
  .map(([k, label]) => [label, ...CLASSES.map((c) => String(+LETTERS[road][k][c].toFixed(2)))]);
const HEAD = ['Inches', 'Major A', 'Major B', 'Intermediate', 'Minor', 'Overhead'];

const US_SECTIONS: Section[] = [
  {
    title: 'Guide sign letter heights', status: 'open', source: 'MUTCD Tables 2E-2 and 2E-4. Not yet re-checked against the printed tables.',
    blocks: [{ heading: 'Freeway', head: HEAD, rows: letterRows('freeway') }, { heading: 'Expressway', head: HEAD, rows: letterRows('expressway') }],
  },
  {
    title: 'Guide sign layout', status: 'open', source: 'MUTCD Chapter 2E and Standard Highway Signs. Not yet checked against the drawings.',
    blocks: [{ list: [
      'No more than two destination names and three lines of legend.',
      'Space between lines is about three quarters of the capital height. Side margins are about one capital height.',
      'Border: 2 in on signs larger than 120 × 72 in, otherwise 1.25 in. 2.5 in from 240 × 120 in.',
      'Corner radius: about an eighth of the smaller side, at most 12 in.',
      'Overall sizes are multiples of 6 in.',
    ] }],
  },
  {
    title: 'Alphabets', status: 'open', source: 'FHWA Standard Alphabets',
    blocks: [{ list: [
      'Series B, C, D, E, E(modified) and F, from narrowest to widest.',
      'SignLab uses the Roadgeek 2014 re-creations of these alphabets.',
      'Where words do not fit, the series is narrowed from E towards B.',
    ] }],
  },
  {
    title: 'Colours', status: 'open', source: 'Screen values are approximations of the Pantone references.',
    blocks: [{ head: ['Colour', 'Screen', 'Reference'], rows: Object.values(US).map((s) => [s.name, s.hex, s.ref]) },
      { head: ['Colour', 'Federal Standard 595, approximate'], rows: [['Brown', '10055'], ['Red', '11086'], ['Orange', '12243'], ['School bus yellow', '13415'], ['Yellow', '13507'], ['Green', '14066'], ['Blue', '15065']] },
      { list: ['Neither standard specifies RAL colours.'] }],
  },
  {
    title: 'Daytime colour limits', status: 'open', source: '23 CFR 655 Subpart F. To be re-checked.',
    blocks: [
      { heading: 'Chromaticity corners (CIE x, y)', head: ['Colour', '1', '2', '3', '4'], rows: [
        ['White', '.303, .300', '.368, .366', '.340, .393', '.274, .329'], ['Red', '.648, .351', '.735, .265', '.629, .281', '.565, .346'],
        ['Orange', '.558, .352', '.636, .364', '.570, .429', '.506, .404'], ['Brown', '.430, .340', '.430, .390', '.518, .434', '.570, .382'],
        ['Yellow', '.498, .412', '.557, .442', '.479, .520', '.438, .472'], ['Green', '.026, .399', '.166, .364', '.286, .446', '.207, .771'],
        ['Blue', '.078, .171', '.150, .220', '.210, .160', '.137, .038'],
      ] },
      { heading: 'Luminance factor Y, per cent', head: ['Colour', 'Types I to III and VI', 'Types IV, VII and VIII'], rows: [
        ['White', 'at least 27', 'at least 40'], ['Red', '2.5 to 12', '3 to 15'], ['Orange', '14 to 30', '12 to 30'], ['Brown', '4 to 9', '1 to 6'],
        ['Yellow', '15 to 45', '24 to 45'], ['Green', '3 to 9', '3 to 12'], ['Blue', '1 to 10', '1 to 10'],
      ] },
    ],
  },
  {
    title: 'Credits and licences', status: 'checked', source: 'Licence files shipped with the fonts',
    blocks: [{ heading: 'Lettering', list: [
      'Transport Medium and Transport Heavy are the Roadgeek 2005 drawings by Michael D. Adams. They are free to use on the web, for hobby and for teaching. Their licence says they must not be used for commercial work off the web, including making real road signs.',
      'The FHWA alphabets are the Roadgeek 2014 re-creations by Sammi De Guzman, under the MIT licence.',
      'Roadgeek says none of these fonts is a claim to meet any specification. For signs that will be made and put up, use the official fonts and artwork from the road authority.',
    ] }, { heading: 'Sign artwork', list: [
      'Official UK sign shapes and pictures are redrawn from the Department for Transport traffic sign images. They are Crown copyright.',
      'Pictures you add yourself, and fonts you upload, are yours. SignLab marks them as not part of any standard.',
    ] }],
  },
  {
    title: 'Still to be checked', status: 'open', source: 'Not yet read page by page',
    blocks: [{ list: [
      'MUTCD 11th Edition, including Revision 1.',
      'Standard Highway Signs drawings for each sign.',
      'Minimum retroreflectivity, Table 2A-5.',
    ] }],
  },
];

export const RULEBOOK = { uk: UK_SECTIONS, us: US_SECTIONS };
