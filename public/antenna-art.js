// The shop's LPDA and omni antennas, side on, drawn from the makers' photos and
// dimensioned drawings. Each is drawn in millimetres with y down; the panel
// scales it and stands it on a mic stand at `mount`, and runs the cable to `plug`.
// A drawing can give a fixed `frame` to fit by instead of its own outline, to keep
// one scale across a family.
//
// LPDAs lie along the boom, side on. Shure's boards are traced from Shure's own
// drawing, wide end left as Shure draws them; the others have the narrow (front)
// end left. Omnis stand upright. Sizes from the sheets:
//   PA805SWB 378 × 334   PA805X 234 × 226   UA874 359 × 316   UA874X/XA/Z 234 × 224
//   UA874V 559 × 435     ADP UHF 309 × 319 (traced from Sennheiser's drawing)  AD 3700 329 × 322 (traced from the photo in Sennheiser's SketchUp model)  LBN2/LBP/LBNA2/LFA 336 × 276
//   A 1031-U 274 × 131   A 3700 250 × 165 (booster on the face at its foot)   ADB2/ADB3 ~288 × 110   ADFA 305 × 111
//   UA860SWB 284 × Ø39 (traced from Shure's photo)   AGN00/ABN00-32 Ø78 body, element length from its code
// The S8090 has no published size; it is drawn on the A 2003-UHF's board (273 × 274).
// The UA860V is from Shure's CAD file; its whip isn't in it.

const BLACK = '#222428';
const EDGE = '#8a9099';
const SILVER = '#c4c8ce';
const DARK = '#2a2c30';
const WHITE = '#e8ebef';

let maskSeq = 0;

export function drawAntenna(g, style, { el, text }) {
  const [name, arg] = style.split('@');
  const draw = STYLES[name] ?? STYLES['shure-fin'];
  return draw(g, { el, text, arg: Number(arg) || 0 });
}

// --- pieces ------------------------------------------------------------------

/** A BNC socket pointing down from y; the cable plugs in at its foot. */
function bncDown(h, g, x, y, big = false) {
  const w = big ? 10 : 7;
  const len = big ? 20 : 16;
  h.el('rect', { x: x - w, y, width: 2 * w, height: len, rx: 2, fill: SILVER, stroke: '#444', 'stroke-width': 1.5 }, g);
  for (let k = 4; k < len - 2; k += 4) h.el('line', { x1: x - w, x2: x + w, y1: y + k, y2: y + k, stroke: '#8a9099', 'stroke-width': 1 }, g);
  return { x, y: y + len, dir: 'down' };
}

/** A stand mount block hanging below y; the stand meets its foot. */
function mountBlock(h, g, x, y, { w = 22, len = 20, fill = '#4a4e55' } = {}) {
  h.el('rect', { x: x - w / 2, y, width: w, height: len, rx: 3, fill, stroke: '#9aa0a8', 'stroke-width': 1 }, g);
  return { x, y: y + len };
}

function logo(h, g, x, y, str, { size = 16, fill = WHITE, rotate = 0, italic = false, weight = 800, spacing = 0 } = {}) {
  h.text(g, x, y, str, {
    'font-size': size,
    'font-weight': weight,
    fill,
    'font-style': italic ? 'italic' : 'normal',
    'letter-spacing': spacing,
    'data-lh': size * 1.1,
    ...(rotate ? { transform: `rotate(${rotate} ${x} ${y})` } : {}),
  });
}

/** A plain LPDA board along x (0 = narrow end), centred on y = 0: the PWS S8090. */
function fin(h, g, { L, h0, h1, elements = 0, boom = false, fill = BLACK }) {
  const lerp = (a, b, t) => a + (b - a) * t;
  const top = (x) => lerp(-h0 / 2, -h1 / 2, x / L);
  const bot = (x) => lerp(h0 / 2, h1 / 2, x / L);
  const d = `M0 ${top(0)} L${L} ${top(L)} L${L} ${bot(L)} L0 ${bot(0)} Z`;
  h.el('path', { d, fill, stroke: EDGE, 'stroke-width': 2, 'stroke-linejoin': 'round' }, g);
  if (boom) h.el('rect', { x: 10, y: -1.5, width: L - 20, height: 3, rx: 1.5, fill: '#4a4d53' }, g);
  for (let k = 1; k <= elements; k++) {
    // the dipole pairs under the cover, longest at the wide end
    const x = L * (0.18 + (0.72 * k) / elements);
    h.el('line', { x1: x, x2: x, y1: top(x) * 0.82, y2: bot(x) * 0.82, stroke: '#34363b', 'stroke-width': 3 }, g);
  }
  return { top, bot };
}

// --- the antennas ----------------------------------------------------------------

/**
 * Shure's directional boards, traced from Shure's UA874 dimension drawing (in that
 * drawing's pixels, mapped to millimetres by the group's transform): the large
 * board (UA874US/E/WB, and the PA805SWB) and the small one (UA874X/XA/Z, PA805X).
 * Wide end left with the amplifier box on its neck, narrow end right, dipole arms
 * alternating up and down off the boom, the SHURE plate above it, the swivel mount
 * underneath. The PA805s are the same boards with a plain BNC where the box would be.
 */
const SHURE_BOARDS = {
  large: {
    x0: 190, y0: 65, w: 800, h: 680,
    outline: 'M395 70 L972 288 Q990 295 988 314 L988 498 Q988 514 972 521 L628 662 Q596 676 578 696 L512 714 L432 739 Q380 750 374 704 L362 562 Q357 541 300 528 L238 515 L232 330 Q338 316 359 286 L374 96 Q377 68 395 70 Z',
    boom: { x1: 388, x2: 975, y: 405, blocks: [388, 548, 757, 940] },
    up: [[513, 118], [616, 180], [719, 230], [823, 265], [927, 293]],
    down: [[461, 695], [565, 632], [668, 580], [772, 548], [876, 520]],
    plate: { x: 455, y: 287, w: 350, h: 88, size: 70 },
    box: { x: 222, y: 355, w: 146, h: 113, leds: false },
    bnc: { x: 262, y: 468 },
    mount: { x: 540, y: 688 },
  },
  small: {
    x0: 255, y0: 1005, w: 695, h: 620,
    outline: 'M440 1050 Q470 1018 515 1015 L928 1088 Q948 1094 948 1112 L948 1420 Q948 1432 936 1437 L540 1588 L470 1598 L372 1590 Q346 1585 336 1555 L265 1405 L262 1262 Q262 1250 270 1240 Z',
    boom: { x1: 448, x2: 935, y: 1338, blocks: [448, 680, 902] },
    up: [],
    down: [],
    plate: { x: 455, y: 1262, w: 425, h: 0, size: 70, textY: 1318 },
    box: { x: 262, y: 1255, w: 162, h: 150, leds: true },
    bnc: { x: 300, y: 1405 },
    mount: { x: 490, y: 1585 },
    hole: [888, 1113],
  },
};

function shureBoard(g, h, size, { W, H, box }) {
  const b = SHURE_BOARDS[size];
  const sx = W / b.w;
  const sy = H / b.h;
  const mm = (x, y) => ({ x: (x - b.x0) * sx, y: (y - b.y0) * sy });
  const d = h.el('g', { transform: `matrix(${sx} 0 0 ${sy} ${-b.x0 * sx} ${-b.y0 * sy})` }, g);
  const line = { stroke: EDGE, 'stroke-width': 3.5, 'stroke-linejoin': 'round' };
  h.el('path', { d: b.outline, fill: BLACK, ...line }, d);
  // dipole arms, then the boom over them
  const arm = (x, y1, y2) => h.el('rect', { x: x - 10, y: Math.min(y1, y2), width: 20, height: Math.abs(y2 - y1), fill: '#2f3238', stroke: '#7d838b', 'stroke-width': 2.5 }, d);
  b.up.forEach(([x, y]) => arm(x, y, b.boom.y));
  b.down.forEach(([x, y]) => arm(x, b.boom.y, y));
  h.el('line', { x1: b.boom.x1, x2: b.boom.x2, y1: b.boom.y, y2: b.boom.y, stroke: '#9aa0a8', 'stroke-width': 4 }, d);
  b.boom.blocks.forEach((x) => h.el('rect', { x, y: b.boom.y - 6, width: 36, height: 12, fill: '#55585e' }, d));
  if (b.hole) h.el('circle', { cx: b.hole[0], cy: b.hole[1], r: 6, fill: 'none', stroke: '#7d838b', 'stroke-width': 2.5 }, d);
  // the SHURE plate (the small board has the word alone, below its top edge)
  const p = b.plate;
  if (p.h) h.el('rect', { x: p.x, y: p.y, width: p.w, height: p.h, fill: '#2a2c30', stroke: '#7d838b', 'stroke-width': 2.5 }, d);
  const ty = p.textY ?? p.y + p.h * 0.78;
  h.text(d, p.x + p.w / 2, ty, 'SHURE', { 'font-size': p.size, 'font-weight': 900, 'font-style': 'italic', fill: 'none', stroke: WHITE, 'stroke-width': 3, 'letter-spacing': 4 });
  // swivel mount
  const m = b.mount;
  h.el('path', { d: `M${m.x - 32} ${m.y + 92} L${m.x - 28} ${m.y + 28} Q${m.x} ${m.y - 6} ${m.x + 28} ${m.y + 28} L${m.x + 32} ${m.y + 92} Z`, fill: '#3a3c41', stroke: '#9aa0a8', 'stroke-width': 3 }, d);
  h.el('rect', { x: m.x - 11, y: m.y + 22, width: 22, height: 44, rx: 11, fill: '#24262a', stroke: '#9aa0a8', 'stroke-width': 2.5 }, d);
  let plug;
  if (box) {
    // the amplifier box on the neck: four screws, gain lights on the small one, BNC underneath
    const x = b.box;
    h.el('rect', { x: x.x, y: x.y, width: x.w, height: x.h, rx: 10, fill: '#151618', stroke: '#9aa0a8', 'stroke-width': 3 }, d);
    for (const [cx, cy] of [[x.x + 12, x.y + 12], [x.x + x.w - 12, x.y + 12], [x.x + 12, x.y + x.h - 12], [x.x + x.w - 12, x.y + x.h - 12]]) {
      h.el('circle', { cx, cy, r: 7, fill: 'none', stroke: '#9aa0a8', 'stroke-width': 2 }, d);
      h.el('path', { d: `M${cx - 4} ${cy} H${cx + 4} M${cx} ${cy - 4} V${cy + 4}`, stroke: '#9aa0a8', 'stroke-width': 2 }, d);
    }
    if (x.leds) {
      // +12, +6, 0, −6: the 0 dB light on, for the test's setting
      [0, 1, 2, 3].forEach((i) => h.el('circle', { cx: x.x + 23, cy: x.y + 52 + i * 18, r: 5, fill: i === 2 ? '#3fe08c' : '#3a3d42', stroke: '#9aa0a8', 'stroke-width': 1.5 }, d));
      h.el('circle', { cx: x.x + 133, cy: x.y + 52, r: 5, fill: '#3a3d42', stroke: '#9aa0a8', 'stroke-width': 1.5 }, d); // RF overload
    }
    const n = b.bnc;
    h.el('path', { d: `M${n.x - 16} ${n.y} H${n.x + 16} L${n.x + 13} ${n.y + 12} H${n.x - 13} Z`, fill: '#9aa0a8', stroke: '#444', 'stroke-width': 2 }, d); // nut
    h.el('rect', { x: n.x - 11, y: n.y + 12, width: 22, height: 34, rx: 3, fill: SILVER, stroke: '#444', 'stroke-width': 2 }, d);
    for (let k = 18; k < 44; k += 6) h.el('line', { x1: n.x - 11, x2: n.x + 11, y1: n.y + k, y2: n.y + k, stroke: '#8a9099', 'stroke-width': 1.5 }, d);
    plug = { ...mm(n.x, n.y + 46), dir: 'down' };
  } else {
    // PA805: a BNC on the neck, pointing out of the wide end
    const nx = size === 'large' ? 236 : 264;
    const ny = size === 'large' ? 420 : 1330;
    h.el('rect', { x: nx - 34, y: ny - 14, width: 34, height: 28, rx: 3, fill: SILVER, stroke: '#444', 'stroke-width': 2 }, d);
    plug = { ...mm(nx - 34, ny), dir: 'left' };
  }
  return { mount: mm(m.x, m.y + 92), plug };
}

/**
 * Wisycom's skeleton LPDA, traced from Wisycom's LBN2/LBNA2/LBP drawings and the
 * LFA line drawing (in the LFA drawing's pixels, 0.56 mm each, onto 336 × 276 mm):
 * narrow end left with the tilt bracket on its edge, two rows of slanted slots,
 * the notched wide end right. What sits on the neck is the model:
 *   plate   LBN2/LNN2: the square connector flange, connector pointing down
 *   lbna2   LBNA2/LNNA2: box with the 2-digit display, light and four buttons
 *   lbp     LBP/LNP: the ribbed aluminium amplifier
 *   lfa     LFA: the amplifier block from its line drawing (eared flange, gasketed
 *           lid, colour screen, button cross, RF IN on top, RF OUT below), mounted
 *           on the neck as in the LFA brochure photo
 */
function wisyBoard(g, h, kind) {
  const k = 0.56;
  const d = h.el('g', { transform: `matrix(${k} 0 0 ${k} ${-485 * k} ${-60 * k})` }, g);
  const outline = 'M530 205 Q585 200 610 175 L682 66 Q692 55 705 62 L1075 236 Q1086 242 1080 252 L1040 298 L1082 345 Q1088 356 1076 362 L712 547 Q698 553 690 542 L618 435 Q590 405 530 400 Z';
  const mask = `antmask${++maskSeq}`;
  const m = h.el('mask', { id: mask, maskUnits: 'userSpaceOnUse' }, d);
  h.el('path', { d: outline, fill: '#fff' }, m);
  const slots = [];
  const slot = (x1, y1, x2, y2) => {
    h.el('line', { x1, y1, x2, y2, stroke: '#000', 'stroke-width': 17, 'stroke-linecap': 'round' }, m);
    slots.push({ x1, y1, x2, y2 });
  };
  for (let i = 0; i < 12; i++) {
    const x = 722 + i * 28;
    // upper row leans one way, lower row the other, each stopping short of the edge
    const top = 66 + 0.4326 * (x - 682) + 30;
    if (252 - top > 14) slot(x - 7, top, x + 7, 252);
    const bot = 547 - 0.508 * (x - 712) - 30;
    if (bot - 336 > 14) slot(x + 7, 336, x - 7, bot);
  }
  h.el('path', { d: outline, fill: '#26282c', stroke: EDGE, 'stroke-width': 3.5, 'stroke-linejoin': 'round', mask: `url(#${mask})` }, d);
  // each slot's edge, as the drawings show it: a ring masked out of a band of edge colour
  const ring = `antmask${++maskSeq}`;
  const rm = h.el('mask', { id: ring, maskUnits: 'userSpaceOnUse' }, d);
  for (const sl of slots) h.el('line', { ...sl, stroke: '#fff', 'stroke-width': 21, 'stroke-linecap': 'round' }, rm);
  for (const sl of slots) h.el('line', { ...sl, stroke: '#000', 'stroke-width': 16, 'stroke-linecap': 'round' }, rm);
  h.el('rect', { x: 600, y: 50, width: 500, height: 510, fill: EDGE, mask: `url(#${ring})` }, d);
  h.text(d, 742, 306, 'WISYCOM', { 'font-size': 30, 'font-weight': 800, fill: WHITE, 'letter-spacing': 3 });
  h.text(d, 742, 324, 'VOX INFRAGILIS', { 'font-size': 10, 'font-weight': 600, fill: WHITE, 'letter-spacing': 5 });
  // screws in the board around the neck
  for (const [cx, cy] of [[606, 238], [606, 368], [548, 222]]) h.el('circle', { cx, cy, r: 5, fill: 'none', stroke: '#9aa0a8', 'stroke-width': 2 }, d);
  // tilt bracket on the narrow edge: two hinges, the bar between, the locking lever hanging down
  h.el('rect', { x: 513, y: 225, width: 18, height: 168, rx: 4, fill: '#8f8a80', stroke: '#55585e', 'stroke-width': 2 }, d);
  for (const cy of [245, 355]) {
    h.el('circle', { cx: 498, cy, r: 18, fill: '#a9a397', stroke: '#55585e', 'stroke-width': 2.5 }, d);
    h.el('circle', { cx: 498, cy, r: 7, fill: '#55585e' }, d);
  }
  h.el('circle', { cx: 518, cy: 302, r: 7, fill: 'none', stroke: '#55585e', 'stroke-width': 2 }, d);
  h.el('rect', { x: 487, y: 362, width: 24, height: 110, rx: 12, fill: '#2a2c30', stroke: '#9aa0a8', 'stroke-width': 2.5, transform: 'rotate(4 499 362)' }, d);

  const conn = (x, y) => {
    // connector pointing down, knurled, with its nut
    h.el('rect', { x: x - 14, y, width: 28, height: 10, fill: '#9aa0a8', stroke: '#444', 'stroke-width': 2 }, d);
    h.el('rect', { x: x - 11, y: y + 10, width: 22, height: 30, rx: 3, fill: SILVER, stroke: '#444', 'stroke-width': 2 }, d);
    for (let yy = y + 15; yy < y + 38; yy += 6) h.el('line', { x1: x - 11, x2: x + 11, y1: yy, y2: yy, stroke: '#8a9099', 'stroke-width': 1.5 }, d);
    return { x: (x - 485) * k, y: (y + 40 - 60) * k, dir: 'down' };
  };
  const screws = (x1, y1, x2, y2) => {
    for (const [cx, cy] of [[x1, y1], [x2, y1], [x1, y2], [x2, y2]]) {
      h.el('circle', { cx, cy, r: 6, fill: '#9aa0a8', stroke: '#55585e', 'stroke-width': 1.5 }, d);
      h.el('path', { d: `M${cx - 3} ${cy} H${cx + 3} M${cx} ${cy - 3} V${cy + 3}`, stroke: '#55585e', 'stroke-width': 1.5 }, d);
    }
  };
  let plug;
  if (kind === 'plate') {
    h.el('rect', { x: 542, y: 238, width: 48, height: 48, rx: 4, fill: '#b7b2a8', stroke: '#55585e', 'stroke-width': 2 }, d);
    screws(551, 247, 581, 277);
    h.el('rect', { x: 556, y: 252, width: 20, height: 20, rx: 2, fill: SILVER, stroke: '#444', 'stroke-width': 1.5 }, d);
    plug = conn(566, 286);
  } else if (kind === 'lfa') {
    // the block: eared flange, lid with gasket, screen, light, button cross; RF IN on top
    h.el('rect', { x: 524, y: 196, width: 104, height: 218, rx: 8, fill: '#d4d7dc', stroke: '#55585e', 'stroke-width': 2.5 }, d);
    h.el('rect', { x: 534, y: 202, width: 16, height: 7, rx: 3.5, fill: '#8a9099' }, d);
    h.el('rect', { x: 602, y: 400, width: 16, height: 7, rx: 3.5, fill: '#8a9099' }, d);
    h.el('rect', { x: 532, y: 222, width: 88, height: 172, rx: 10, fill: '#c9cdd2', stroke: '#55585e', 'stroke-width': 2 }, d);
    h.el('rect', { x: 540, y: 230, width: 72, height: 156, rx: 7, fill: 'none', stroke: '#8a9099', 'stroke-width': 1.5 }, d);
    screws(542, 232, 610, 384);
    h.el('circle', { cx: 576, cy: 246, r: 4, fill: '#ff9a2e' }, d); // orange: bypassed
    h.el('rect', { x: 552, y: 256, width: 48, height: 52, rx: 3, fill: '#13281b', stroke: '#444', 'stroke-width': 1.5 }, d);
    h.text(d, 576, 286, 'BYPASS', { 'font-size': 10, 'font-weight': 800, fill: '#7fe0a2' });
    for (const [cx, cy] of [[576, 324], [558, 342], [594, 342], [576, 360]]) h.el('circle', { cx, cy, r: 9, fill: '#b9bec5', stroke: '#55585e', 'stroke-width': 1.5 }, d);
    h.el('rect', { x: 566, y: 184, width: 20, height: 14, rx: 2, fill: SILVER, stroke: '#444', 'stroke-width': 1.5 }, d); // RF IN, from the board
    plug = conn(576, 414); // RF OUT
  } else {
    // LBNA2 and LBP: the amplifier box on the neck, connector out of its foot
    const bronze = kind === 'lbp';
    h.el('rect', { x: 529, y: 230, width: 96, height: 152, rx: 6, fill: bronze ? '#a8977c' : '#c9cdd2', stroke: '#55585e', 'stroke-width': 2.5 }, d);
    screws(539, 240, 615, 372);
    if (bronze) {
      for (let y = 252; y <= 360; y += 9) h.el('line', { x1: 538, x2: 616, y1: y, y2: y, stroke: '#7c6e58', 'stroke-width': 3 }, d); // cooling ribs
    } else {
      h.el('rect', { x: 547, y: 252, width: 40, height: 40, rx: 3, fill: '#1a1214', stroke: '#444', 'stroke-width': 1.5 }, d);
      h.text(d, 567, 281, 'bP', { 'font-size': 22, 'font-weight': 800, fill: '#ff4a3a', 'font-family': 'ui-monospace, Menlo, monospace' });
      h.el('circle', { cx: 603, cy: 258, r: 4.5, fill: '#f2d03b' }, d); // yellow: bypassed
      for (const [cx, cy] of [[577, 316], [561, 332], [593, 332], [577, 348]]) h.el('circle', { cx, cy, r: 7.5, fill: '#b9bec5', stroke: '#55585e', 'stroke-width': 1.5 }, d);
    }
    plug = conn(577, 382);
  }
  return { mount: { x: (498 - 485) * k, y: (380 - 60) * k }, plug };
}

/**
 * Sennheiser's A 2003-UHF drawing (A2003-UHF.dxf, front view), in millimetres:
 * blunt narrow end left, rounded wide end right, the boom running to a right-angle
 * BNC near the wide end, the stand block under the board. The PWS S8090 is the same
 * board shape without the Sennheiser name.
 */
const A2003 = {
  outline: 'M216.4 262.5 L266.3 168.0 L269.7 159.2 L271.9 150.3 L273.0 141.1 L273.0 131.9 L271.9 122.8 L270.9 118.3 L268.1 109.4 L266.3 105.1 L214.4 6.8 L213.1 4.7 L211.4 3.0 L209.5 1.7 L207.4 0.7 L205.2 0.2 L202.9 0.0 L200.5 0.3 L198.2 1.0 L7.7 82.4 L6.0 83.3 L3.2 85.7 L1.2 88.7 L0.1 92.2 L0.0 178.9 L0.1 180.8 L1.2 184.3 L3.2 187.4 L4.5 188.7 L7.7 190.6 L177.4 263.1 Z',
  block: 'M214.8 226.7 L179.0 226.7 L177.4 228.3 L177.4 272.3 L179.0 273.8 L214.8 273.8 L216.4 272.3 L216.4 228.3 L214.8 226.7 Z',
  detail: 'M237.8 131.7 L236.8 129.9 L235.5 128.3 L234.0 127.0 L232.4 126.0 L230.5 125.2 L228.6 124.8 L226.6 124.7 L224.5 125.0 L222.6 125.6 L220.8 126.5 L219.2 127.7 L217.8 129.1 L216.7 130.7 L215.9 132.5 L215.4 134.5 L215.2 136.5 L215.4 138.6 L215.9 140.5 L216.7 142.3 L217.8 144.0 L219.2 145.4 L220.8 146.6 L222.6 147.5 L224.5 148.1 L226.6 148.3 L228.6 148.2 L230.5 147.8 L232.4 147.1 L234.0 146.0 L235.5 144.7 L236.8 143.1 L237.8 141.3 M8.4 137.8 L8.4 135.3 L6.0 135.3 L5.1 135.7 L4.9 136.4 L5.0 137.1 L5.5 137.6 L6.2 137.8 L209.1 137.8 L210.0 137.4 L210.5 136.5 L210.0 135.6 L209.1 135.3 L206.9 135.3 L206.9 137.8 M235.8 141.3 L235.6 143.7 L235.0 144.5 L234.2 145.1 L233.2 145.3 L220.8 145.3 L219.8 145.1 L219.0 144.5 L218.4 143.7 L218.2 142.7 L218.2 130.3 L218.4 129.3 L219.0 128.5 L219.8 128.0 L220.8 127.8 L233.2 127.8 L234.2 128.0 L235.0 128.5 L235.6 129.3 L235.8 131.7 M221.7 143.1 L221.2 141.5 L220.5 138.2 L220.5 130.0 L221.7 130.0 L221.2 131.6 L220.5 134.8 L220.5 143.1 L232.3 143.1 L233.2 139.9 L233.6 136.5 L233.2 133.2 L232.3 130.0 L221.7 130.0 M233.6 141.3 L245.1 141.3 L245.1 131.7 L233.6 131.7 M232.3 130.0 L233.6 130.0 L233.6 130.1 L233.6 143.1 L232.3 143.1 M220.5 131.9 L219.9 131.6 L219.3 130.8 L219.2 130.2 L219.7 129.2 L220.7 128.7 L221.2 128.8 L222.1 129.4 L222.3 130.0 M222.3 143.1 L222.1 143.6 L221.2 144.3 L220.7 144.3 L219.7 143.9 L219.2 142.9 L219.3 142.3 L219.9 141.4 L220.5 141.2 M231.7 130.0 L231.9 129.4 L232.8 128.8 L234.0 128.9 L234.7 129.7 L234.8 130.3 L234.6 131.1 L234.0 131.7 M234.0 141.3 L234.6 141.9 L234.8 142.7 L234.7 143.3 L234.0 144.2 L232.8 144.3 L231.9 143.6 L231.7 143.1 M255.1 168.3 L255.4 169.2 L256.3 169.6 L257.3 169.2 L257.6 168.3 L257.3 167.4 L256.3 167.0 L255.4 167.4 L255.1 168.3 Z M219.5 168.3 L219.9 169.2 L220.8 169.6 L221.7 169.2 L222.1 168.3 L221.7 167.4 L220.8 167.0 L219.9 167.4 L219.5 168.3 Z M255.1 104.8 L255.4 105.7 L256.3 106.1 L257.3 105.7 L257.6 104.8 L257.3 103.9 L256.3 103.5 L255.4 103.9 L255.1 104.8 Z M219.5 104.8 L219.9 105.7 L220.8 106.1 L221.7 105.7 L222.1 104.8 L221.7 103.9 L220.8 103.5 L219.9 103.9 L219.5 104.8 Z M236.2 107.2 L236.5 108.0 L237.3 108.4 L238.1 108.0 L238.4 107.2 L238.1 106.4 L237.3 106.1 L236.5 106.4 L236.2 107.2 Z M231.1 107.2 L231.4 108.0 L232.2 108.4 L233.0 108.0 L233.4 107.2 L233.0 106.4 L232.2 106.1 L231.4 106.4 L231.1 107.2 Z M226.0 107.2 L226.3 108.0 L227.1 108.4 L227.9 108.0 L228.3 107.2 L227.9 106.4 L227.1 106.1 L226.3 106.4 L226.0 107.2 Z M239.5 136.5 L239.8 137.2 L240.5 137.5 L241.2 137.2 L241.5 136.5 L241.2 135.8 L240.5 135.5 L239.8 135.8 L239.5 136.5 Z M209.2 137.8 L208.5 137.4 L208.1 136.5 L208.5 135.7 L209.2 135.3 M6.1 137.8 L6.8 137.4 L7.2 136.5 L6.8 135.7 L6.1 135.3 L6.8 135.7 L7.2 136.5 L6.8 137.4 L6.1 137.8 Z M216.4 272.3 L177.4 272.3 M177.4 228.3 L216.4 228.3 M206.9 135.3 L8.4 135.3',
  logo: 'M46.0 106.7 L44.2 107.1 L42.9 108.3 L42.0 110.0 L40.3 116.2 L39.5 117.9 L38.2 119.0 L36.4 119.5 L32.7 119.5 L32.7 122.3 L41.8 122.3 L43.7 121.9 L45.0 120.7 L45.8 119.0 L47.5 112.9 L48.4 111.2 L49.7 110.0 L51.5 109.6 L55.2 109.6 L55.2 106.7 L46.0 106.7 L44.2 107.1 L42.9 108.3 L42.0 110.0 L40.3 116.2 L39.5 117.9 L38.2 119.0 L36.4 119.5 L37.4 119.4 L38.2 119.0 L39.0 118.5 L39.6 117.7 L40.5 115.7 L42.3 109.4 L43.1 108.0 L44.2 107.1 L46.0 106.7 L45.0 106.8 L44.1 107.2 L43.3 107.8 L42.6 108.7 L41.8 110.7 L40.5 115.8 L39.6 117.7 L39.0 118.5 L38.2 119.0 L37.4 119.4 L36.4 119.5 M34.2 119.0 L32.7 119.0 L32.7 106.7 L43.9 106.7 L43.7 106.8 L42.4 108.2 L34.2 108.2 L34.2 119.0 Z M53.7 110.1 L55.2 110.1 L55.2 122.3 L43.9 122.3 L44.2 122.2 L45.5 120.9 L53.7 120.9 L53.7 110.1 Z M41.8 122.3 L42.9 122.2 L43.8 121.9 L44.6 121.2 L45.2 120.3 L46.1 118.3 L47.5 113.0 L48.5 111.0 L49.8 109.9 L51.5 109.6 M182.8 115.5 L185.5 119.5 L181.7 119.5 L179.1 115.5 L177.8 115.5 L177.8 119.5 L173.4 119.5 L173.4 109.6 L182.5 109.6 L183.6 109.8 L184.6 110.4 L185.2 111.3 L185.5 112.4 L185.3 113.5 L184.8 114.4 L183.9 115.1 L182.8 115.5 Z M118.8 113.6 L122.1 113.6 L122.1 109.6 L126.3 109.6 L126.3 119.5 L122.1 119.5 L122.1 115.5 L118.8 115.5 L118.8 119.5 L114.6 119.5 L114.6 109.6 L118.8 109.6 L118.8 113.6 Z M102.2 113.3 L102.2 119.5 L100.4 119.5 L100.4 109.6 L104.7 109.6 L108.7 115.7 L108.7 109.6 L110.6 109.6 L110.6 119.5 L106.3 119.5 L102.2 113.3 Z M88.1 113.3 L88.1 119.5 L86.3 119.5 L86.3 109.6 L90.6 109.6 L94.6 115.7 L94.6 109.6 L96.5 109.6 L96.5 119.5 L92.2 119.5 L88.1 113.3 Z M69.3 119.5 L62.8 119.5 L62.8 117.6 L66.7 117.6 L63.1 112.0 L63.1 111.0 L63.5 110.1 L64.4 109.6 L64.9 109.6 L71.5 109.6 L71.5 111.5 L67.6 111.5 L71.1 117.0 L71.2 118.0 L70.7 118.9 L69.8 119.4 L69.3 119.5 Z M156.4 119.5 L149.9 119.5 L149.9 117.6 L153.8 117.6 L150.2 112.0 L150.2 111.0 L150.6 110.1 L151.5 109.6 L152.0 109.6 L158.6 109.6 L158.6 111.5 L154.7 111.5 L158.2 117.0 L158.3 118.0 L157.8 118.9 L156.9 119.4 L156.4 119.5 Z M138.6 111.5 L134.5 111.5 L134.5 113.6 L138.6 113.6 L138.6 115.5 L134.5 115.5 L134.5 117.6 L138.6 117.6 L138.6 119.5 L130.2 119.5 L130.2 109.6 L138.6 109.6 L138.6 111.5 Z M169.9 111.5 L165.7 111.5 L165.7 113.6 L169.9 113.6 L169.9 115.5 L165.7 115.5 L165.7 117.6 L169.9 117.6 L169.9 119.5 L161.4 119.5 L161.4 109.6 L169.9 109.6 L169.9 111.5 Z M82.5 111.5 L78.4 111.5 L78.4 113.6 L82.5 113.6 L82.5 115.5 L78.4 115.5 L78.4 117.6 L82.5 117.6 L82.5 119.5 L74.1 119.5 L74.1 109.6 L82.5 109.6 L82.5 111.5 Z M146.5 119.5 L142.1 119.5 L142.1 109.6 L146.5 109.6 L146.5 119.5 Z M177.8 111.5 L177.8 113.6 L180.9 113.5 L181.4 112.9 L181.5 112.5 L181.4 112.1 L180.9 111.5 L177.8 111.5 Z M42.4 108.2 L43.1 107.3 L43.9 106.7',
};

function a2003Board(g, h, brand) {
  h.el('path', { d: A2003.outline, fill: BLACK, stroke: EDGE, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, g);
  h.el('rect', { x: 218, y: 127, width: 19, height: 18, rx: 2, fill: SILVER }, g); // BNC body under its outline
  h.el('path', { d: A2003.detail, fill: 'none', stroke: '#9aa0a8', 'stroke-width': 0.8, 'stroke-linejoin': 'round' }, g);
  if (brand === 'sennheiser') h.el('path', { d: A2003.logo, fill: 'none', stroke: WHITE, 'stroke-width': 0.7 }, g);
  else logo(h, g, 110, 106, 'PROFESSIONAL\nWIRELESS SYSTEMS', { size: 11, weight: 700, spacing: 0.5 });
  h.el('path', { d: A2003.block, fill: '#2a2c30', stroke: EDGE, 'stroke-width': 1.4 }, g);
  return { mount: { x: 196.9, y: 273.8 }, plug: { x: 237.8, y: 136.2, dir: 'right' } };
}

const STYLES = {
  'pws-fin': (g, h) => a2003Board(g, h, 'pws'),
  'senn-a2003': (g, h) => a2003Board(g, h, 'sennheiser'),
  'shure-fin': (g, h) => shureBoard(g, h, 'large', { W: 378, H: 334 }),
  'shure-fin-small': (g, h) => shureBoard(g, h, 'small', { W: 234, H: 226 }),
  ua874: (g, h) => shureBoard(g, h, 'large', { W: 359, H: 316, box: true }),
  'ua874-small': (g, h) => shureBoard(g, h, 'small', { W: 234, H: 224, box: true }),
  // no drawing of the VHF one: the large board at its 559 × 435 mm
  ua874v: (g, h) => shureBoard(g, h, 'large', { W: 559, H: 435, box: true }),

  // traced from Sennheiser's ADP UHF dimension drawing (in its pixels, onto 309 × 319 mm):
  // wide end left, narrow end right (the MAIN DIRECTION arrow), upright slots broken by
  // the name, the label plate, BNC flange and stand socket block on the lower left
  'senn-adp': (g, h) => {
    const sx = 309 / 360;
    const sy = 319 / 350;
    const d = h.el('g', { transform: `matrix(${sx} 0 0 ${sy} ${-50 * sx} ${-45 * sy})` }, g);
    const outline = 'M60 45 Q50 45 50 58 L50 335 Q50 346 62 346 L207 346 L207 300 Q210 296 216 293 L404 216 Q410 213 410 206 L410 158 Q410 151 404 149 L72 46 Q66 44 60 45 Z';
    const topEdge = (x) => 45 + 0.302 * (x - 60);
    const botEdge = (x) => (x <= 216 ? 290 : 293 - 0.41 * (x - 216));
    const slots = [];
    for (let i = 0; i < 12; i++) {
      const x = 120 + i * 25;
      const top = topEdge(x) + 16;
      if (178 - top > 10) slots.push([x, top, 178]);
      const bot = Math.min(botEdge(x) - 16, 290);
      if (bot - 208 > 10) slots.push([x, 208, bot]);
    }
    const mask = `antmask${++maskSeq}`;
    const m = h.el('mask', { id: mask, maskUnits: 'userSpaceOnUse' }, d);
    h.el('path', { d: outline, fill: '#fff' }, m);
    for (const [x, y1, y2] of slots) h.el('line', { x1: x, x2: x, y1, y2, stroke: '#000', 'stroke-width': 10, 'stroke-linecap': 'round' }, m);
    h.el('path', { d: outline, fill: BLACK, stroke: EDGE, 'stroke-width': 2.2, 'stroke-linejoin': 'round', mask: `url(#${mask})` }, d);
    const ring = `antmask${++maskSeq}`;
    const rm = h.el('mask', { id: ring, maskUnits: 'userSpaceOnUse' }, d);
    for (const [x, y1, y2] of slots) h.el('line', { x1: x, x2: x, y1, y2, stroke: '#fff', 'stroke-width': 12.5, 'stroke-linecap': 'round' }, rm);
    for (const [x, y1, y2] of slots) h.el('line', { x1: x, x2: x, y1, y2, stroke: '#000', 'stroke-width': 9.5, 'stroke-linecap': 'round' }, rm);
    h.el('rect', { x: 100, y: 40, width: 320, height: 270, fill: EDGE, mask: `url(#${ring})` }, d);
    // name with the Sennheiser mark, the MAIN DIRECTION tag, the label plate
    h.el('rect', { x: 150, y: 183, width: 20, height: 17, rx: 1, fill: 'none', stroke: WHITE, 'stroke-width': 1.6 }, d);
    h.el('path', { d: 'M155 197 Q158 187 160 191 Q162 196 165 186', fill: 'none', stroke: WHITE, 'stroke-width': 1.6 }, d);
    h.text(d, 238, 199, 'SENNHEISER', { 'font-size': 15, 'font-weight': 700, fill: WHITE, 'letter-spacing': 1.5 });
    h.el('path', { d: 'M333 191 H396 L402 197 L396 203 H333 Z', fill: 'none', stroke: WHITE, 'stroke-width': 1 }, d);
    h.text(d, 365, 199.5, 'MAIN DIRECTION', { 'font-size': 5, 'font-weight': 700, fill: WHITE });
    h.el('rect', { x: 58, y: 95, width: 52, height: 55, rx: 2, fill: '#3a3c41', stroke: '#7d838b', 'stroke-width': 1 }, d);
    for (let y = 103; y < 146; y += 7) h.el('line', { x1: 63, x2: y < 110 ? 90 : 104, y1: y, y2: y, stroke: '#9aa0a8', 'stroke-width': 1.2 }, d);
    // BNC on a square flange, facing out of the board
    h.el('rect', { x: 62, y: 220, width: 24, height: 24, rx: 2, fill: '#9aa0a8', stroke: '#444', 'stroke-width': 1.2 }, d);
    for (const [cx, cy] of [[66, 224], [82, 224], [66, 240], [82, 240]]) h.el('circle', { cx, cy, r: 1.6, fill: '#55585e' }, d);
    h.el('circle', { cx: 74, cy: 232, r: 7, fill: SILVER, stroke: '#444', 'stroke-width': 1.2 }, d);
    h.el('circle', { cx: 74, cy: 232, r: 2, fill: '#55585e' }, d);
    // the stand socket block hanging below the board
    h.el('path', { d: 'M156 385 L156 318 Q156 300 176 300 L190 300 Q210 300 210 318 L210 385 Z', fill: '#2a2c30', stroke: EDGE, 'stroke-width': 1.6 }, d);
    h.el('line', { x1: 158, x2: 208, y1: 334, y2: 334, stroke: '#55585e', 'stroke-width': 1.2 }, d);
    const mm = (x, y) => ({ x: (x - 50) * sx, y: (y - 45) * sy });
    return { mount: mm(183, 385), plug: { ...mm(74, 232), dir: 'down' } };
  },

  'wisy-fin': (g, h) => wisyBoard(g, h, 'plate'),
  lbp: (g, h) => wisyBoard(g, h, 'lbp'),
  lbna2: (g, h) => wisyBoard(g, h, 'lbna2'),
  lfa: (g, h) => wisyBoard(g, h, 'lfa'),

  // traced from the product photo in Sennheiser's SketchUp model (in that photo's
  // pixels, mapped onto 329 × 322 mm): blunt narrow tip left, curved wide end right,
  // the booster on the wide end's edge with its BNC and thread underneath
  ad3700: (g, h) => {
    const sx = 329 / 320;
    const sy = 322 / 330;
    const d = h.el('g', { transform: `matrix(${sx} 0 0 ${sy} ${-15 * sx} ${-30 * sy})` }, g);
    h.el('path', { d: 'M22 136 Q140 72 288 31 Q306 27 309 45 C322 120 340 240 322 336 Q316 360 296 356 Q150 300 22 220 Q14 216 14 208 L14 146 Q14 138 22 136 Z', fill: BLACK, stroke: EDGE, 'stroke-width': 2, 'stroke-linejoin': 'round' }, d);
    // the elements show faintly through the cover
    for (const x of [62, 98, 134, 170, 206, 242]) {
      const t = x / 300;
      h.el('line', { x1: x, x2: x, y1: 136 - 103 * t + 6, y2: 220 + 132 * t - 6, stroke: '#34373c', 'stroke-width': 1.6 }, d);
    }
    h.el('rect', { x: 48, y: 186, width: 30, height: 22, rx: 1.5, fill: 'none', stroke: WHITE, 'stroke-width': 2.2 }, d);
    h.el('path', { d: 'M56 204 Q60 192 63 197 Q66 203 70 190', fill: 'none', stroke: WHITE, 'stroke-width': 2.2 }, d);
    h.text(d, 166, 205, 'SENNHEISER', { 'font-size': 19, 'font-weight': 800, fill: WHITE, 'letter-spacing': 1.2 });
    // the booster: dark grey, rounded top, Sennheiser badge low on its face, red light (bypass) on top
    h.el('path', { d: 'M266 250 L266 186 Q266 172 282 172 L316 172 Q332 172 332 186 L332 250 Z', fill: '#3d3f44', stroke: '#9aa0a8', 'stroke-width': 1.6 }, d);
    h.el('path', { d: 'M270 186 Q299 178 328 186', fill: 'none', stroke: '#5c5f66', 'stroke-width': 3 }, d);
    h.el('rect', { x: 288, y: 222, width: 20, height: 14, rx: 1, fill: 'none', stroke: '#b9bec5', 'stroke-width': 1.4 }, d);
    h.el('circle', { cx: 299, cy: 176, r: 2.6, fill: '#ff4a3a' }, d);
    // BNC and its cable down from the left of the box bottom; the stand thread at its right
    h.el('rect', { x: 276, y: 250, width: 12, height: 8, fill: '#9aa0a8', stroke: '#444', 'stroke-width': 1 }, d);
    h.el('rect', { x: 277, y: 258, width: 10, height: 18, rx: 2, fill: SILVER, stroke: '#444', 'stroke-width': 1 }, d);
    for (let y = 262; y < 274; y += 3) h.el('line', { x1: 277, x2: 287, y1: y, y2: y, stroke: '#8a9099', 'stroke-width': 0.8 }, d);
    h.el('rect', { x: 308, y: 250, width: 16, height: 14, rx: 2, fill: '#4a4e55', stroke: '#9aa0a8', 'stroke-width': 1 }, d);
    const mm = (x, y) => ({ x: (x - 15) * sx, y: (y - 30) * sy });
    return { mount: mm(316, 264), plug: { ...mm(282, 276), dir: 'down' } };
  },

  a1031: (g, h) => {
    h.el('path', { d: 'M-52 -28 L52 -28 L52 -188 L65.5 -296 Q0 -312 -65.5 -296 L-52 -188 Z', fill: BLACK, stroke: EDGE, 'stroke-width': 2, 'stroke-linejoin': 'round' }, g);
    logo(h, g, 0, -170, 'SENNHEISER', { size: 17, rotate: -90, spacing: 2 });
    h.el('rect', { x: -16, y: -30, width: 32, height: 30, rx: 6, fill: DARK, stroke: EDGE, 'stroke-width': 1.5 }, g);
    const plug = bncDown(h, g, 26, -18);
    return { mount: { x: 0, y: 0 }, plug };
  },

  // from Sennheiser's A 3700 overview drawing, at 165 mm wide and 250 mm tall: the paddle
  // flares up from its narrow foot, SENNHEISER runs down it, and the booster sits on the
  // face at the foot, inside the paddle's outline, with the BNC (RF out) and the stand
  // thread on its underside
  a3700: (g, h) => {
    h.el('path', { d: 'M-48 0 L48 0 Q60 -120 82 -235 Q84 -247 72 -249 Q0 -262 -72 -251 Q-86 -249 -84 -236 Q-70 -110 -48 0 Z', fill: BLACK, stroke: EDGE, 'stroke-width': 2, 'stroke-linejoin': 'round' }, g);
    logo(h, g, 14, -180, 'SENNHEISER', { size: 14, rotate: 90, italic: true, spacing: 1.5 });
    h.el('rect', { x: 6, y: -120, width: 14, height: 11, rx: 1, fill: 'none', stroke: WHITE, 'stroke-width': 1.4 }, g);
    h.el('circle', { cx: 40, cy: -14, r: 2.2, fill: 'none', stroke: '#9aa0a8', 'stroke-width': 1 }, g); // screw
    // the booster: rounded top with the gain light, Sennheiser badge low on its face
    h.el('path', { d: 'M-42 0 L-42 -78 Q-42 -92 -28 -92 L28 -92 Q42 -92 42 -78 L42 0 Z', fill: DARK, stroke: '#9aa0a8', 'stroke-width': 1.6 }, g);
    h.el('path', { d: 'M-8 -90 Q0 -60 8 -90', fill: 'none', stroke: '#4a4d53', 'stroke-width': 2 }, g);
    h.el('rect', { x: -13, y: -38, width: 26, height: 20, rx: 1.5, fill: 'none', stroke: '#b9bec5', 'stroke-width': 1.4 }, g);
    h.el('path', { d: 'M-6 -21 Q-3 -33 0 -28 Q3 -23 6 -35', fill: 'none', stroke: '#b9bec5', 'stroke-width': 1.4 }, g);
    h.el('circle', { cx: 24, cy: -86, r: 2.6, fill: '#ff4a3a' }, g); // red: bypass
    const plug = bncDown(h, g, -26, 0);
    return { mount: mountBlock(h, g, 24, 0, { w: 18, len: 14 }), plug };
  },

  adb: (g, h) => {
    h.el('rect', { x: -55, y: -318, width: 110, height: 288, rx: 20, fill: '#24262a', stroke: EDGE, 'stroke-width': 2 }, g);
    logo(h, g, -8, -176, 'WISYCOM', { size: 26, rotate: -90, spacing: 2 });
    logo(h, g, 24, -176, 'VOX INFRAGILIS', { size: 8, rotate: -90, weight: 600, spacing: 5 });
    // metal block with the connector facing out, the mounting stub below it
    h.el('rect', { x: -15, y: -52, width: 30, height: 26, rx: 3, fill: '#b7b2a8', stroke: '#55585e', 'stroke-width': 1.2 }, g);
    h.el('circle', { cx: 0, cy: -39, r: 8, fill: SILVER, stroke: '#444', 'stroke-width': 1.2 }, g);
    h.el('rect', { x: -9, y: -26, width: 18, height: 26, rx: 3, fill: '#8a7a5a', stroke: '#55585e', 'stroke-width': 1 }, g);
    return { mount: { x: 0, y: 0 }, plug: { x: 0, y: -39, dir: 'down' } };
  },

  adfa: (g, h) => {
    h.el('rect', { x: -55.5, y: -335, width: 111, height: 305, rx: 20, fill: '#24262a', stroke: EDGE, 'stroke-width': 2 }, g);
    logo(h, g, 0, -230, 'WISYCOM', { size: 24, rotate: -90, spacing: 2 });
    // the metal base: colour screen, four buttons, light
    h.el('rect', { x: -40, y: -112, width: 80, height: 86, rx: 6, fill: '#c9cdd2', stroke: '#55585e', 'stroke-width': 1.5 }, g);
    h.el('rect', { x: -26, y: -102, width: 52, height: 36, rx: 2, fill: '#13281b' }, g);
    h.text(g, 0, -80, 'BYPASS', { 'font-size': 8, 'font-weight': 800, fill: '#7fe0a2' });
    [-24, -8, 8, 24].forEach((x) => h.el('rect', { x: x - 5, y: -58, width: 10, height: 7, rx: 1.5, fill: '#9aa0a8' }, g));
    h.el('circle', { cx: 0, cy: -40, r: 3.5, fill: '#ff9a2e' }, g); // orange: bypassed
    const plug = bncDown(h, g, 22, -26, true);
    h.el('rect', { x: -22, y: -26, width: 18, height: 26, rx: 3, fill: '#8a7a5a', stroke: '#55585e', 'stroke-width': 1 }, g);
    return { mount: { x: -13, y: 0 }, plug };
  },

  // traced from Shure's product photo at its 284 mm × Ø39 mm: rounded top cap, slimmer
  // upper tube, collar, mid tube, base sleeve with SHURE down it, stub at the foot,
  // standing in its stand adapter
  ua860swb: (g, h) => {
    const part = (y1, y2, r, rx = 2) => h.el('rect', { x: -r, y: y1, width: 2 * r, height: y2 - y1, rx, fill: BLACK, stroke: EDGE, 'stroke-width': 1.6 }, g);
    part(-103, -46.7, 19.5);
    part(-179, -103, 16);
    part(-209.4, -179, 19.5);
    part(-281, -209.4, 15.5);
    part(-314, -280.8, 17.8, 7);
    for (const y of [-280.8, -209.4, -179, -103]) h.el('line', { x1: -19.5, x2: 19.5, y1: y, y2: y, stroke: '#4a4d53', 'stroke-width': 1 }, g);
    h.el('rect', { x: -11, y: -312, width: 4, height: 260, rx: 2, fill: '#3a3d42', opacity: 0.8 }, g); // the light catching the tube
    logo(h, g, 2, -75, 'SHURE', { size: 13, rotate: 90, italic: true, fill: '#b9bec5', spacing: 0.5 });
    h.el('rect', { x: -5.8, y: -46.7, width: 11.6, height: 16.7, rx: 1.5, fill: BLACK, stroke: EDGE, 'stroke-width': 1.2 }, g); // stub
    h.el('rect', { x: -12, y: -30, width: 24, height: 30, rx: 3, fill: '#9aa0a8', stroke: '#55585e', 'stroke-width': 1.2 }, g); // stand adapter
    const plug = bncDown(h, g, 24, -24);
    return { mount: { x: 0, y: 0 }, plug };
  },

  // side elevation from Shure's UA860V CAD file (ua860v-cad-file.dxf), in millimetres:
  // the 269 × 200 mm hexagonal ground plate seen edge-on and level, the body tube
  // under it with the BNC out of its end, the whip stud on top, the swivel mount
  // hanging off the plate's far end. The UA8 whip isn't in the file: drawn 380 mm,
  // a quarter wave at 195 MHz.
  ua860v: (g, h) => {
    h.el('rect', { x: 253, y: -379, width: 4, height: 380, rx: 2, fill: '#9aa0a8', stroke: '#55585e', 'stroke-width': 0.8 }, g); // UA8 whip
    h.el('path', { d: 'M3 58 L5 42 Q14 36 26 42 L28 58 L29 80 L0 80 Z', fill: '#3a3c41', stroke: EDGE, 'stroke-width': 1 }, g); // swivel
    h.el('path', { d: 'M17 44 L17 34 Q17 15 34 15', fill: 'none', stroke: '#2a2c30', 'stroke-width': 3 }, g); // strap
    h.el('rect', { x: 65, y: 17.5, width: 205, height: 35, rx: 3, fill: '#2a2c30', stroke: EDGE, 'stroke-width': 1 }, g); // body
    h.el('rect', { x: 22, y: 14.5, width: 268, height: 3, fill: BLACK, stroke: EDGE, 'stroke-width': 0.8 }, g); // ground plate
    h.el('rect', { x: 50, y: 28, width: 15, height: 15, rx: 1.5, fill: SILVER }, g); // BNC
    h.el('rect', { x: 248, y: 1, width: 14, height: 14, rx: 1.5, fill: SILVER }, g); // whip stud
    h.el('path', { d: 'M258.8 5.4 L258.8 10.7 M258.8 0.0 L258.8 2.8 M249.2 0.0 L249.2 2.8 M249.2 5.4 L249.2 10.7 M26.9 69.2 L27.4 79.9 M0.6 68.8 L1.9 67.3 M4.9 48.9 L5.1 45.1 M3.5 62.5 L4.9 50.2 M3.1 64.6 L3.5 62.5 M2.2 66.8 L3.1 64.6 M16.5 63.2 L16.7 49.4 M9.5 39.4 L5.2 42.2 M22.2 42.2 L17.8 39.4 M24.3 64.6 L25.1 66.8 M25.5 67.3 L26.8 68.8 M22.3 45.1 L22.4 48.9 M22.5 50.2 L23.9 62.5 M23.9 62.5 L24.3 64.6 M67.3 38.7 L66.8 21.6 M269.5 18.2 L268.7 41.0 M264.5 52.6 L70.0 52.6 M56.8 31.0 L61.4 31.0 M51.4 31.0 L54.2 31.0 M51.4 40.6 L54.2 40.6 M56.8 40.6 L61.4 40.6 M247.2 10.7 L254.0 10.7 M254.1 10.7 L260.9 10.7 M247.2 13.5 L253.9 13.5 M254.1 13.5 L260.9 13.5 M260.9 13.5 L258.6 13.2 M263.2 13.2 L260.9 13.5 M260.9 10.7 L263.2 11.0 M258.6 11.0 L260.9 10.7 M254.0 13.5 L249.4 13.2 M258.6 13.2 L254.0 13.5 M254.0 10.7 L258.6 11.0 M249.4 11.0 L254.0 10.7 M247.1 13.5 L244.9 13.2 M249.4 13.2 L247.1 13.5 M247.1 10.7 L249.4 11.0 M244.9 11.0 L247.1 10.7 M259.1 20.4 L259.1 17.5 M259.1 17.5 L254.0 17.5 M261.6 17.5 L259.1 17.5 M264.1 17.5 L261.6 17.5 M246.5 17.5 L243.9 17.5 M249.0 17.5 L246.5 17.5 M254.0 17.5 L249.0 17.5 M258.8 0.0 L254.0 0.0 M259.2 20.7 L263.8 20.7 M254.0 2.8 L258.8 2.8 M255.0 13.7 L257.8 13.6 M251.4 13.6 L248.9 13.7 M254.0 13.6 L251.6 13.6 M254.0 2.8 L254.0 0.0 M249.2 2.8 L254.0 2.8 M254.0 0.0 L249.2 0.0 M254.0 10.7 L254.0 5.4 M254.0 4.1 L258.6 4.1 M258.8 5.4 L254.0 5.4 M249.4 4.1 L254.0 4.1 M254.0 5.4 L249.2 5.4 M262.0 14.1 L254.0 14.1 M254.0 14.9 L262.0 14.9 M254.0 14.1 L246.0 14.1 M246.0 14.9 L254.0 14.9 M0.0 79.9 L27.4 79.9 M0.5 69.2 L0.0 79.9 M13.7 67.0 L2.2 67.0 M13.7 67.0 L25.1 67.0 M1.8 67.6 L0.5 69.2 M5.1 48.8 L5.2 44.9 M3.2 64.7 L3.6 62.5 M2.2 67.0 L3.2 64.7 M17.6 63.5 L16.6 65.7 M16.8 40.1 L16.7 49.4 M17.8 39.4 L17.7 49.3 M17.7 49.3 L17.6 63.2 M16.5 63.2 L16.1 64.8 L14.9 65.8 M17.6 63.2 L16.7 65.5 L14.5 66.8 M9.8 63.2 L11.0 65.8 L13.7 66.8 M10.8 63.2 L10.7 49.4 M9.8 63.2 L9.6 49.3 M10.7 49.3 L10.6 40.1 M9.6 49.3 L9.5 39.4 M22.3 49.3 L17.7 49.3 M22.3 50.2 L23.8 62.5 M3.6 62.5 L5.0 50.2 M5.1 49.3 L9.6 49.3 M25.1 67.0 L24.2 64.7 M25.5 67.6 L26.9 69.2 M22.1 44.9 L22.3 48.8 M23.8 62.5 L24.2 64.7 M208.2 23.3 L216.0 23.3 M208.4 23.5 L215.8 23.5 M88.8 23.3 L96.7 23.3 M89.1 23.5 L96.4 23.5 M66.5 18.1 L66.3 20.5 M65.0 18.1 L64.8 20.5 M259.1 21.0 L256.5 18.6 M259.2 20.5 L256.6 18.2 M265.4 18.2 L265.2 20.5 M263.9 18.2 L263.8 20.5 M70.4 22.0 L70.6 18.0 M64.8 20.5 L65.5 40.7 M66.3 20.5 L67.0 40.7 M67.0 40.7 L67.9 50.2 L68.5 51.5 L69.2 50.3 M65.5 40.7 L66.1 48.5 L67.1 51.5 M70.6 18.0 L66.5 18.1 M69.1 18.0 L65.0 18.1 M67.3 38.7 L70.0 39.5 M69.5 22.4 L67.4 22.2 L66.8 21.5 M70.8 18.6 L70.9 22.4 M211.0 18.8 L227.5 18.8 M78.2 18.8 L91.7 18.8 M268.5 48.1 L268.7 41.0 M264.7 45.5 L265.2 50.2 L266.0 51.9 M264.4 41.0 L264.7 45.5 M265.9 41.0 L267.0 51.3 L267.4 51.8 L267.8 51.5 L268.5 48.1 M263.8 20.5 L264.4 41.0 M265.2 20.5 L265.9 41.0 M268.7 41.0 L269.5 18.2 M269.5 18.2 L265.4 18.2 M263.8 21.7 L260.6 22.4 M261.2 39.5 L264.4 38.8 M265.1 49.6 L264.6 51.1 L263.9 49.9 L263.0 41.0 M265.3 50.5 L264.6 52.6 L263.8 51.4 L262.9 41.4 M68.4 41.4 L69.1 49.6 L70.0 52.6 M91.7 18.8 L211.0 18.8 M261.2 39.5 L260.6 22.4 M262.9 40.9 L259.7 40.9 M68.4 41.4 L262.9 41.4 M71.6 40.9 L68.4 40.9 M69.5 22.4 L70.0 39.5 M77.2 21.3 L77.1 18.6 M88.8 19.8 L78.7 19.8 M208.2 19.8 L96.7 19.8 M227.8 19.8 L216.0 19.8 M229.3 18.6 L229.4 21.3 M256.5 18.6 L229.3 18.6 M70.8 18.6 L77.1 18.6 M263.0 40.5 L259.9 40.5 M71.5 40.5 L68.6 40.5 M77.3 18.2 L71.0 18.2 M77.4 20.8 L77.3 18.2 M256.6 18.2 L229.4 18.2 M10.9 37.8 L10.9 63.2 M16.4 63.2 L16.4 37.8 M22.7 45.9 L22.7 53.2 M4.6 53.2 L4.6 45.9 M65.0 42.1 L64.4 40.7 L64.2 35.8 M61.7 42.6 L61.3 35.9 M61.3 35.7 L61.7 29.0 M64.4 42.6 L64.0 35.9 M64.0 35.7 L64.4 29.0 M64.4 28.9 L63.7 31.2 M61.7 28.9 L62.4 26.6 M64.0 35.8 L63.7 40.4 M63.7 31.2 L64.0 35.8 M61.3 35.8 L61.6 31.2 M61.6 40.4 L61.3 35.8 M63.7 40.4 L64.4 42.7 M62.4 45.0 L61.7 42.7 M64.2 35.8 L64.9 29.4 M67.9 40.8 L68.3 43.4 M51.4 31.0 L50.9 35.8 M53.7 35.8 L54.3 31.0 M64.4 34.8 L64.4 32.0 M64.3 32.1 L64.3 34.9 M64.4 38.5 L64.7 40.9 M64.3 35.8 L64.4 38.2 M67.9 40.9 L68.5 44.5 M53.7 35.8 L50.9 35.8 M54.3 40.6 L53.7 35.8 M50.9 35.8 L51.4 40.6 M61.3 35.8 L56.3 35.8 M55.0 35.8 L55.4 31.2 M56.8 31.0 L56.3 35.8 M55.4 40.4 L55.0 35.8 M56.3 35.8 L56.8 40.6 M65.1 28.6 L64.7 35.8 M64.7 35.8 L65.5 43.8 M94.5 24.8 L91.0 24.8 M94.0 25.3 L91.5 25.3 M213.9 24.8 L210.3 24.8 M213.4 25.3 L210.8 25.3 M15.5 22.8 L17.9 20.1 M12.5 31.6 L13.2 27.5 M14.0 32.3 L15.2 26.6 L18.4 21.7 L23.3 18.5 L29.0 17.3 M29.0 15.8 L22.6 17.1 L17.4 20.6 L13.8 25.9 L12.5 32.3 M12.5 32.3 L12.5 57.1 M14.0 32.3 L14.0 57.1 M12.5 57.1 L12.5 65.5 M14.0 57.1 L14.0 65.5 M130.1 17.3 L107.9 17.3 M130.1 15.8 L107.9 15.8 M272.3 17.3 L130.1 17.3 M272.3 15.8 L130.1 15.8 M289.0 17.3 L272.3 17.3 M289.0 15.8 L272.3 15.8 M107.9 17.3 L29.0 17.3 M107.9 15.8 L29.0 15.8', fill: 'none', stroke: '#9aa0a8', 'stroke-width': 0.5, 'stroke-linejoin': 'round' }, g);
    return { mount: { x: 14, y: 80 }, plug: { x: 50, y: 35.5, dir: 'left' } };
  },

  // groundplanes: rod up, four radials sloping down (three in view), length from the element code
  agn: (g, h, ) => groundplane(g, h, false),
  abn: (g, h) => groundplane(g, h, true),
};

function groundplane(g, h, active) {
  const L = h.arg || 125;
  const hub = active ? -300 : -64; // where the rod and radials leave the body
  const radial = (x1, y1, dx, dy) => {
    h.el('line', { x1, y1, x2: x1 + dx, y2: y1 + dy, stroke: '#7d838b', 'stroke-width': 8, 'stroke-linecap': 'round' }, g);
    h.el('line', { x1, y1, x2: x1 + dx, y2: y1 + dy, stroke: '#d4d7dc', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
  };
  const r = L * 0.7;
  radial(-24, hub + 22, -r, r); // left
  radial(24, hub + 22, r, r); // right
  if (active) {
    // ABN00-32: long silver body with the booster inside, plug and N socket at the foot
    h.el('rect', { x: -39, y: hub + 14, width: 78, height: -hub - 38, rx: 8, fill: '#c9cdd2', stroke: '#6b6f76', 'stroke-width': 1.5 }, g);
    h.el('path', { d: `M-39 ${hub + 16} L-14 ${hub} L14 ${hub} L39 ${hub + 16} Z`, fill: '#b9bec5', stroke: '#6b6f76', 'stroke-width': 1.5 }, g);
  } else {
    // AGN00: a cone-shaped hub
    h.el('path', { d: `M-39 -26 L39 -26 L12 ${hub} L-12 ${hub} Z`, fill: '#c9cdd2', stroke: '#6b6f76', 'stroke-width': 1.5 }, g);
  }
  radial(6, hub + 26, r * 0.25, r * 0.9); // toward you
  h.el('rect', { x: -7, y: hub - 12, width: 14, height: 12, rx: 2, fill: '#eef0f2', stroke: '#9aa0a8', 'stroke-width': 1 }, g); // insulator
  h.el('rect', { x: -3.5, y: hub - 12 - L, width: 7, height: L, rx: 3.5, fill: '#d4d7dc', stroke: '#7d838b', 'stroke-width': 1.2 }, g);
  h.el('rect', { x: -24, y: -26, width: 18, height: 26, rx: 3, fill: '#8a7a5a', stroke: '#55585e', 'stroke-width': 1 }, g); // 3/8" plug
  const plug = bncDown(h, g, 16, -26, true); // N socket
  // one frame for the whole family, sized for its longest element, so the body is drawn
  // the same size whatever the element code and only the rod and radials change
  const longest = active ? 130 : 485;
  const reach = 24 + 0.7 * longest;
  const top = hub - 12 - longest - 4;
  const bottom = Math.max(hub + 22 + 0.7 * longest, hub + 26 + 0.63 * longest, 0) + 4;
  return { mount: { x: -15, y: 0 }, plug, frame: { x: -reach - 4, y: top, width: 2 * reach + 8, height: bottom - top } };
}
