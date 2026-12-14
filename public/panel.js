// The DSA815-TG front panel as an SVG, laid out from Figure 1-5 of the DSA800
// User's Guide. Tests drive it to show which keys a person would press, what
// the screen would show, and what is plugged into the connectors.

import { drawAntenna } from './antenna-art.js';

const NS = 'http://www.w3.org/2000/svg';

const SOFT_Y = [180, 227, 274, 321, 368, 415, 462];

// id, centre x, centre y, width, height, label, style
const KEYS = [
  ['preset', 75, 248, 40, 70, 'Preset', 'green', -90],
  ['print', 75, 322, 40, 50, '⎙', 'light', 0],
  ['help', 75, 392, 40, 60, 'Help', 'light', -90],
  ['softBack', 858, 128, 52, 34, '↩', 'soft'],
  ...SOFT_Y.map((y, i) => [`soft${i + 1}`, 858, y, 52, 36, '', 'soft']),
  ['softMore', 858, 515, 52, 34, '▼', 'soft'],
  ['freq', 928, 128, 54, 40, 'FREQ', 'dark'],
  ['span', 928, 180, 54, 40, 'SPAN', 'dark'],
  ['ampt', 928, 229, 54, 40, 'AMPT', 'dark'],
  ['bwdet', 1000, 105, 52, 36, 'BW/\nDet', 'light'],
  ['sweep', 1060, 105, 52, 36, 'Sweep/\nTrig', 'light'],
  ['trace', 1000, 150, 52, 36, 'Trace/\nP/F', 'light'],
  ['tg', 1060, 150, 52, 36, 'TG', 'blue'],
  ['marker', 1137, 105, 52, 36, 'Marker', 'light'],
  ['markerTo', 1197, 105, 52, 36, 'Marker\n→', 'light'],
  ['markerFctn', 1137, 150, 52, 36, 'Marker\nFctn', 'light'],
  ['peak', 1197, 150, 52, 36, 'Peak', 'light'],
  ['auto', 1268, 105, 48, 36, 'Auto', 'blue'],
  ['userKey', 1268, 150, 48, 36, 'User\nKey', 'light'],
  ['meas', 1000, 207, 52, 32, 'Meas', 'blue'],
  ['measSetup', 1063, 207, 52, 32, 'Meas\nSetup', 'light'],
  ['demod', 1127, 207, 52, 32, 'Demod', 'light'],
  ['system', 1000, 258, 52, 32, 'System', 'light'],
  ['printSetup', 1063, 258, 52, 32, 'Print\nSetup', 'light'],
  ['storage', 1127, 258, 52, 32, 'Storage', 'light'],
  ['esc', 1125, 377, 46, 36, 'Esc', 'grey'],
  ['backspace', 1125, 422, 46, 36, 'Back', 'grey'],
  ['enter', 1125, 467, 46, 36, 'Enter', 'grey'],
  ['down', 1205, 410, 54, 30, '▼', 'dark'],
  ['up', 1285, 410, 54, 30, '▲', 'dark'],
  ['power', 190, 622, 66, 40, '⏻', 'power'],
];

const KEYPAD = [
  ['1', 'A/a'], ['2', 'abc'], ['3', 'def'],
  ['4', 'ghi'], ['5', 'jkl'], ['6', 'mno'],
  ['7', 'pqrs'], ['8', 'tuv'], ['9', 'wxyz'],
  ['.', '#'], ['0', '␣'], ['+/-', 'CH/EN'],
];
const KEYPAD_ID = { '.': 'kDot', '+/-': 'kSign' };
KEYPAD.forEach(([d, sub], i) => {
  KEYS.push([KEYPAD_ID[d] ?? `k${d}`, [940, 997, 1053][i % 3], [355, 397, 437, 478][Math.floor(i / 3)], 44, 30, d, 'pad', 0, sub]);
});

/** Plain-language names for the key log. */
export const KEY_NAMES = {
  softBack: 'Menu Return', softMore: 'Menu ▼', kDot: '.', kSign: '+/-',
  bwdet: 'BW/Det', sweep: 'Sweep/Trig', trace: 'Trace/P/F', tg: 'TG',
  marker: 'Marker', markerTo: 'Marker→', markerFctn: 'Marker Fctn', peak: 'Peak',
  meas: 'Meas', measSetup: 'Meas Setup', freq: 'FREQ', span: 'SPAN', ampt: 'AMPT',
  backspace: 'Back', enter: 'Enter', esc: 'Esc', knob: 'Knob', up: '▲', down: '▼',
};
for (let i = 1; i <= 7; i++) KEY_NAMES[`soft${i}`] = `Softkey ${i}`;
for (let i = 0; i <= 9; i++) KEY_NAMES[`k${i}`] = String(i);

// LCD geometry (inside the screen rect 125,123 → 790,535)
const G = { x0: 142, x1: 672, y0: 160, y1: 500 };
const MENU_X = 686;

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent?.appendChild(node);
  return node;
}

function text(parent, x, y, str, attrs = {}) {
  const lines = String(str).split('\n');
  const t = el('text', { x, y, 'text-anchor': 'middle', ...attrs }, parent);
  const lh = Number(attrs['data-lh'] ?? 11);
  lines.forEach((line, i) => {
    const span = el('tspan', { x, dy: i === 0 ? -((lines.length - 1) * lh) / 2 : lh }, t);
    span.textContent = line;
  });
  return t;
}

const fmtMHz = (hz) => (hz >= 1e9 ? `${(hz / 1e9).toFixed(4)} GHz` : `${(hz / 1e6).toFixed(2)} MHz`);

export function createPanel(host) {
  const svg = el('svg', {
    viewBox: '0 0 1420 860',
    class: 'panel-svg',
    role: 'img',
    'aria-label': 'Rigol DSA815-TG front panel',
  });
  host.appendChild(svg);

  const defs = el('defs', {}, svg);
  defs.innerHTML = `
    <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f4f5f7"/><stop offset="1" stop-color="#dfe1e5"/>
    </linearGradient>
    <radialGradient id="knob" cx="0.4" cy="0.35" r="0.75">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9ccd2"/>
    </radialGradient>
    <radialGradient id="ring" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0.55" stop-color="#e7c46b"/><stop offset="1" stop-color="#a7822a"/>
    </radialGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;

  // chassis
  el('rect', { x: 12, y: 18, width: 1396, height: 672, rx: 42, fill: 'url(#body)', stroke: '#6b6f76', 'stroke-width': 3 }, svg);
  el('rect', { x: 28, y: 32, width: 1364, height: 644, rx: 32, fill: 'none', stroke: '#9a9ea6', 'stroke-width': 1.5 }, svg);
  el('path', { d: 'M1175 225 L1330 225 Q1345 225 1345 240 L1345 440 L1260 520 L1260 560 L1225 560 L1225 520 L1160 455 L1160 240 Q1160 225 1175 225 Z', fill: '#cfdcea' }, svg);
  el('path', { d: 'M650 580 L1395 580 L1395 676 L620 676 Z', fill: '#cfdcea' }, svg);
  el('path', { d: 'M110 160 L110 450 L50 400 L50 205 Z', fill: '#d4d7dc', stroke: '#9a9ea6' }, svg);
  el('path', { d: 'M130 588 L420 588 L460 655 L130 655 Z', fill: '#d4d7dc', stroke: '#9a9ea6' }, svg);

  // branding
  el('rect', { x: 150, y: 52, width: 92, height: 26, fill: '#f2b200', rx: 2 }, svg);
  text(svg, 196, 70, 'RIGOL', { 'font-size': 20, 'font-weight': 800, fill: '#7a1010', 'font-family': 'Georgia, serif' });
  text(svg, 284, 70, 'DSA815-TG', { 'font-size': 18, 'font-weight': 700, fill: '#222' });
  text(svg, 470, 70, 'Spectrum Analyzer   9 kHz – 1.5 GHz', { 'font-size': 14, fill: '#333' });
  text(svg, 700, 640, 'Spectrum Analyzer', { 'font-size': 13, fill: '#777' });

  // group frames
  const frame = (x, y, w, h, label, lx, ly) => {
    el('rect', { x, y, width: w, height: h, rx: 8, fill: 'none', stroke: '#8d929a', 'stroke-width': 3 }, svg);
    if (label) text(svg, lx, ly, label, { 'font-size': 13, 'font-weight': 700, fill: '#7f8ea3' });
  };
  frame(968, 80, 124, 94, 'Control', 1062, 76);
  frame(1106, 80, 124, 94, 'Marker', 1135, 76);
  frame(1238, 80, 60, 94);
  frame(968, 186, 254, 42, 'Measure', 1190, 198);
  frame(968, 236, 192, 42, 'Utility', 1002, 294);
  frame(900, 104, 58, 150);
  frame(906, 332, 260, 168, 'Edit', 995, 324);

  // screen
  el('rect', { x: 100, y: 88, width: 722, height: 472, rx: 14, fill: '#2b2e33', stroke: '#6b6f76', 'stroke-width': 2 }, svg);
  const lcd = el('g', { class: 'lcd' }, svg);
  el('rect', { x: 125, y: 123, width: 665, height: 412, fill: '#07090c' }, lcd);

  // graticule
  for (let i = 0; i <= 10; i++) {
    const x = G.x0 + ((G.x1 - G.x0) * i) / 10;
    el('line', { x1: x, x2: x, y1: G.y0, y2: G.y1, stroke: '#26303b', 'stroke-width': 1 }, lcd);
  }
  for (let i = 0; i <= 10; i++) {
    const y = G.y0 + ((G.y1 - G.y0) * i) / 10;
    el('line', { x1: G.x0, x2: G.x1, y1: y, y2: y, stroke: '#26303b', 'stroke-width': 1 }, lcd);
  }
  const bandLayer = el('g', {}, lcd);
  const refLine = el('line', { x1: G.x0, x2: G.x1, y1: G.y0, y2: G.y0, visibility: 'hidden', stroke: '#3fa7ff', 'stroke-dasharray': '4 4', 'stroke-width': 1 }, lcd);
  const tracePath = el('polyline', { fill: 'none', stroke: '#f5d90a', 'stroke-width': 1.6, points: '' }, lcd);
  const markerLayer = el('g', {}, lcd);

  const status = {
    top: el('text', { x: G.x0, y: 146, fill: '#c9d4e0', 'font-size': 12, 'font-family': 'ui-monospace, Menlo, Consolas, monospace' }, lcd),
    bottom: el('text', { x: G.x0, y: 522, fill: '#c9d4e0', 'font-size': 12, 'font-family': 'ui-monospace, Menlo, Consolas, monospace' }, lcd),
    bottomR: el('text', { x: G.x1, y: 522, fill: '#c9d4e0', 'font-size': 12, 'text-anchor': 'end', 'font-family': 'ui-monospace, Menlo, Consolas, monospace' }, lcd),
    tg: el('text', { x: G.x1, y: 146, fill: '#3fe08c', 'font-size': 12, 'text-anchor': 'end', 'font-weight': 700, 'font-family': 'ui-monospace, Menlo, Consolas, monospace' }, lcd),
  };
  status.top.textContent = 'Ref 0.00 dBm   10 dB/div';
  status.bottom.textContent = 'Start 0 Hz';
  status.bottomR.textContent = 'Stop 1.5000 GHz';

  // softkey menu column on the right edge of the screen
  const menu = el('g', { class: 'lcd-menu' }, lcd);
  const menuTitle = el('g', {}, menu);
  el('rect', { x: MENU_X, y: 126, width: 100, height: 28, fill: '#1d4f91' }, menuTitle);
  const menuTitleText = text(menuTitle, MENU_X + 50, 145, '', { 'font-size': 13, 'font-weight': 700, fill: '#fff' });
  const menuItems = SOFT_Y.map((y) => {
    const g = el('g', {}, menu);
    const box = el('rect', { x: MENU_X, y: y - 21, width: 100, height: 42, fill: '#16202c', stroke: '#33475e' }, g);
    const label = el('text', { x: MENU_X + 50, y: y - 4, 'text-anchor': 'middle', 'font-size': 11.5, fill: '#e8eef5' }, g);
    const value = el('text', { x: MENU_X + 50, y: y + 12, 'text-anchor': 'middle', 'font-size': 11, fill: '#f5d90a' }, g);
    return { g, box, label, value };
  });

  // numeric entry box
  const entry = el('g', { visibility: 'hidden' }, lcd);
  el('rect', { x: G.x0 + 6, y: G.y0 + 6, width: 210, height: 50, fill: '#0f2340', stroke: '#3fa7ff' }, entry);
  const entryLabel = el('text', { x: G.x0 + 16, y: G.y0 + 25, fill: '#9fc6ff', 'font-size': 12 }, entry);
  const entryValue = el('text', { x: G.x0 + 16, y: G.y0 + 46, fill: '#fff', 'font-size': 17, 'font-family': 'ui-monospace, Menlo, Consolas, monospace' }, entry);

  // keys
  const keyNodes = {};
  const STYLE = {
    light: ['#f7f8fa', '#3b3f45', '#222'],
    blue: ['#cfe0f5', '#3b3f45', '#1b2b44'],
    dark: ['#3a3e45', '#1d1f23', '#fff'],
    grey: ['#6c7078', '#2c2f34', '#fff'],
    green: ['#79b84a', '#3d6b21', '#13300a'],
    soft: ['#a9adb4', '#4a4e55', '#222'],
    pad: ['#f7f8fa', '#3b3f45', '#111'],
    power: ['#5a5d63', '#2a2c30', '#f08a24'],
  };
  for (const [id, x, y, w, h, label, style, rot = 0, sub] of KEYS) {
    const [fill, stroke, ink] = STYLE[style];
    const g = el('g', { class: 'key', 'data-key': id, transform: `translate(${x} ${y})` }, svg);
    const inner = el('g', { class: 'key-inner' }, g);
    el('rect', { class: 'key-halo', x: -w / 2 - 7, y: -h / 2 - 7, width: w + 14, height: h + 14, rx: 12 }, inner);
    el('rect', { class: 'key-cap', x: -w / 2, y: -h / 2, width: w, height: h, rx: 8, fill, stroke, 'stroke-width': 2.5 }, inner);
    if (label) {
      const t = text(inner, sub ? -6 : 0, sub ? 4 : 4, label, {
        'font-size': label.length > 6 || label.includes('\n') ? 10.5 : style === 'pad' ? 15 : 13,
        'font-weight': 700,
        fill: ink,
        'data-lh': 11,
        ...(rot ? { transform: `rotate(${rot})` } : {}),
      });
      t.classList.add('key-label');
    }
    if (sub) text(inner, 9, 11, sub, { 'font-size': 8, fill: ink });
    keyNodes[id] = g;
  }

  // knob
  const knob = el('g', { class: 'key', 'data-key': 'knob', transform: 'translate(1255 300)' }, svg);
  el('circle', { class: 'key-halo', r: 74 }, knob);
  el('circle', { r: 64, fill: '#9aa0a8' }, knob);
  const knobDial = el('g', { class: 'knob-dial' }, knob);
  el('circle', { r: 58, fill: 'url(#knob)', stroke: '#6b6f76', 'stroke-width': 2 }, knobDial);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    el('circle', { cx: Math.cos(a) * 50, cy: Math.sin(a) * 50, r: 4, fill: '#8a9099' }, knobDial);
  }
  el('circle', { cx: 0, cy: -36, r: 5, fill: '#4a4e55' }, knobDial);
  keyNodes.knob = knob;
  let knobAngle = 0;

  // ports
  const port = (id, x, y, l1, l2) => {
    const g = el('g', { class: 'port', 'data-port': id, transform: `translate(${x} ${y})` }, svg);
    el('circle', { class: 'port-pulse', r: 46 }, g);
    el('circle', { r: 32, fill: '#c8ccd2', stroke: '#555', 'stroke-width': 2.5 }, g);
    el('circle', { r: 22, fill: '#eef0f2', stroke: '#777', 'stroke-width': 2 }, g);
    el('circle', { r: 9, fill: '#555' }, g);
    text(g, 0, -56, l1, { 'font-size': 12, 'font-weight': 700, fill: '#222' });
    text(g, 0, -42, l2, { 'font-size': 10, fill: '#333' });
    return g;
  };
  const ports = {
    gen: port('gen', 918, 600, 'GEN OUTPUT 50Ω', 'MAX 50V DC'),
    rf: port('rf', 1240, 600, 'RF INPUT 50Ω', 'MAX +20dBm / 50V DC'),
  };
  el('rect', { x: 245, y: 603, width: 60, height: 24, rx: 3, fill: '#fff', stroke: '#444', 'stroke-width': 2 }, svg);
  el('circle', { cx: 390, cy: 615, r: 17, fill: '#fff', stroke: '#444', 'stroke-width': 2 }, svg);
  el('circle', { cx: 390, cy: 615, r: 7, fill: '#444' }, svg);

  // cables (drawn on top so they read as plugged in)
  const cables = el('g', { class: 'cables' }, svg);
  const jumper = el('g', { visibility: 'hidden' }, cables);
  el('path', { d: 'M918 600 L918 690 C918 760 1240 760 1240 690 L1240 600', fill: 'none', stroke: '#1a1a1a', 'stroke-width': 13, 'stroke-linecap': 'round' }, jumper);
  el('path', { d: 'M918 600 L918 690 C918 760 1240 760 1240 690 L1240 600', fill: 'none', stroke: '#4a4a4a', 'stroke-width': 4, 'stroke-linecap': 'round' }, jumper);
  text(jumper, 1079, 774, 'Short BNC jumper (thru)', { 'font-size': 15, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
  const dut = el('g', { visibility: 'hidden' }, cables);
  const dutPath = 'M918 600 L918 700 C918 790 760 800 700 780 C600 745 640 690 720 715 C800 740 760 820 640 830 C520 840 470 760 560 740 C700 710 1000 845 1180 820 C1250 810 1240 760 1240 700 L1240 600';
  el('path', { d: dutPath, fill: 'none', stroke: '#0e0e0e', 'stroke-width': 17, 'stroke-linecap': 'round' }, dut);
  el('path', { d: dutPath, fill: 'none', stroke: '#3c3c3c', 'stroke-width': 5, 'stroke-linecap': 'round' }, dut);
  text(dut, 1010, 812, 'Cable under test', { 'font-size': 15, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
  // the thru hookups use an N-to-BNC adaptor on each port, with BNC plugs below them
  const nToBnc = (g, x) => {
    el('rect', { x: x - 19, y: 584, width: 38, height: 20, rx: 3, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 2 }, g); // N coupling nut
    for (let i = x - 13; i <= x + 13; i += 6.5) el('line', { x1: i, x2: i, y1: 587, y2: 601, stroke: '#8a9099', 'stroke-width': 1 }, g);
    el('rect', { x: x - 11, y: 603, width: 22, height: 15, rx: 2, fill: '#d5d9de', stroke: '#444', 'stroke-width': 1.5 }, g); // BNC socket
  };
  const plug = (g, x, y = 616) => {
    el('rect', { x: x - 14, y, width: 28, height: 30, rx: 4, fill: '#b9bec5', stroke: '#444', 'stroke-width': 2 }, g);
    el('line', { x1: x - 14, x2: x + 14, y1: y + 9, y2: y + 9, stroke: '#7d838b', 'stroke-width': 1.5 }, g); // bayonet collar
  };
  [jumper, dut].forEach((g) => { nToBnc(g, 918); nToBnc(g, 1240); plug(g, 918); plug(g, 1240); });

  // the jumper with a fixed attenuator (BNC male–female barrel) inserted at RF INPUT
  const atten = el('g', { visibility: 'hidden' }, cables);
  const attPath = 'M918 600 L918 700 C918 770 1240 770 1240 700 L1240 600';
  el('path', { d: attPath, fill: 'none', stroke: '#1a1a1a', 'stroke-width': 13, 'stroke-linecap': 'round' }, atten);
  el('path', { d: attPath, fill: 'none', stroke: '#4a4a4a', 'stroke-width': 4, 'stroke-linecap': 'round' }, atten);
  nToBnc(atten, 918);
  nToBnc(atten, 1240);
  plug(atten, 918);
  // the attenuator's male end in the RF INPUT adaptor, the jumper's plug on its female end
  el('rect', { x: 1222, y: 616, width: 36, height: 74, rx: 6, fill: '#c9ced5', stroke: '#3b3f45', 'stroke-width': 2 }, atten);
  el('rect', { x: 1218, y: 642, width: 44, height: 20, rx: 3, fill: '#2f6db5', stroke: '#1d3f6b', 'stroke-width': 1.5 }, atten);
  text(atten, 1240, 656, 'dB', { 'font-size': 11, 'font-weight': 800, fill: '#fff' });
  el('rect', { x: 1228, y: 688, width: 24, height: 22, rx: 3, fill: '#b9bec5', stroke: '#444', 'stroke-width': 1.5 }, atten);
  text(atten, 1079, 782, 'Jumper + attenuator at RF INPUT', { 'font-size': 15, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });

  // VB1032 VSWR bridge, hung from both connectors on N-N adaptors (VB1032 User's Guide)
  const bridge = el('g', { visibility: 'hidden' }, cables);
  [918, 1240].forEach((x) => {
    el('rect', { x: x - 13, y: 590, width: 26, height: 62, rx: 3, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 2 }, bridge);
    el('rect', { x: x - 17, y: 618, width: 34, height: 10, fill: '#a9aeb5', stroke: '#444', 'stroke-width': 1.5 }, bridge);
  });
  // 115 × 62 mm in real life; IN and OUT sit over the analyzer's connectors
  el('rect', { x: 872, y: 650, width: 414, height: 224, rx: 12, fill: '#e9ebee', stroke: '#3b3f45', 'stroke-width': 2.5 }, bridge);
  text(bridge, 918, 682, 'IN', { 'font-size': 16, 'font-weight': 700, fill: '#222' });
  text(bridge, 918, 700, '(DSA TG)', { 'font-size': 11, fill: '#444' });
  text(bridge, 1240, 682, 'OUT', { 'font-size': 16, 'font-weight': 700, fill: '#222' });
  text(bridge, 1240, 700, '(DSA RF)', { 'font-size': 11, fill: '#444' });
  el('rect', { x: 986, y: 728, width: 80, height: 28, fill: '#f2b200' }, bridge);
  text(bridge, 1026, 748, 'RIGOL', { 'font-size': 17, 'font-weight': 800, fill: '#7a1010', 'font-family': 'Georgia, serif' });
  text(bridge, 1118, 749, 'VB1032', { 'font-size': 19, 'font-weight': 700, fill: '#222' });
  text(bridge, 1079, 780, 'VSWR Bridge', { 'font-size': 14, 'font-weight': 600, fill: '#333' });
  text(bridge, 1079, 798, '1 MHz – 3200 MHz', { 'font-size': 11.5, fill: '#444' });
  el('path', { d: 'M918 712 L918 842 L1048 842 M1110 842 L1240 842 L1240 714', fill: 'none', stroke: '#333', 'stroke-width': 2 }, bridge);
  el('path', { d: 'M1232 728 L1240 714 L1248 728', fill: 'none', stroke: '#333', 'stroke-width': 2 }, bridge);
  text(bridge, 1079, 847, 'DUT', { 'font-size': 14, 'font-weight': 700, fill: '#222' });
  const dutPort = el('g', { class: 'port', 'data-port': 'dut', transform: 'translate(1079 886)' }, bridge);
  el('circle', { class: 'port-pulse', r: 30 }, dutPort);
  el('rect', { x: -14, y: -12, width: 28, height: 28, rx: 3, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 2 }, dutPort);
  el('circle', { cx: 0, cy: 16, r: 5, fill: '#555' }, dutPort);
  ports.dut = dutPort;

  // what hangs off the DUT port (drawn for a port at y 752, moved down to the real one)
  const DUT_DROP = 134;
  const load = el('g', { visibility: 'hidden', transform: `translate(0 ${DUT_DROP})` }, cables);
  el('rect', { x: 1066, y: 768, width: 26, height: 40, rx: 4, fill: '#d9b44a', stroke: '#6b5310', 'stroke-width': 2 }, load);
  el('rect', { x: 1070, y: 806, width: 18, height: 12, rx: 3, fill: '#b48e2a', stroke: '#6b5310', 'stroke-width': 1.5 }, load);
  text(load, 1146, 796, '50 Ω load', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });

  // a fixed attenuator on the DUT port (via an N-to-BNC adaptor), terminated in 50 Ω
  const attLoad = el('g', { visibility: 'hidden', transform: `translate(0 ${DUT_DROP})` }, cables);
  el('rect', { x: 1068, y: 766, width: 22, height: 16, rx: 3, fill: '#b9bec5', stroke: '#444', 'stroke-width': 1.5 }, attLoad);
  el('rect', { x: 1061, y: 780, width: 36, height: 54, rx: 6, fill: '#c9ced5', stroke: '#3b3f45', 'stroke-width': 2 }, attLoad);
  el('rect', { x: 1057, y: 798, width: 44, height: 18, rx: 3, fill: '#2f6db5', stroke: '#1d3f6b', 'stroke-width': 1.5 }, attLoad);
  text(attLoad, 1079, 811, 'dB', { 'font-size': 11, 'font-weight': 800, fill: '#fff' });
  el('rect', { x: 1066, y: 832, width: 26, height: 26, rx: 4, fill: '#d9b44a', stroke: '#6b5310', 'stroke-width': 2 }, attLoad);
  el('rect', { x: 1070, y: 856, width: 18, height: 8, rx: 3, fill: '#b48e2a', stroke: '#6b5310', 'stroke-width': 1.5 }, attLoad);
  text(attLoad, 1150, 812, 'Attenuator', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
  text(attLoad, 1150, 848, '50 Ω load', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });

  const terminator = (g, x, y) => {
    el('rect', { x: x - 26, y: y - 12, width: 30, height: 24, rx: 4, fill: '#d9b44a', stroke: '#6b5310', 'stroke-width': 2 }, g);
    el('rect', { x: x - 34, y: y - 8, width: 10, height: 16, rx: 2, fill: '#b48e2a', stroke: '#6b5310', 'stroke-width': 1.5 }, g);
  };
  const cableLoad = el('g', { visibility: 'hidden', transform: `translate(0 ${DUT_DROP})` }, cables);
  const clPath = 'M1079 768 L1079 800 C1079 845 980 845 900 820 C800 790 760 760 680 790 C620 812 600 835 560 830';
  el('path', { d: clPath, fill: 'none', stroke: '#0e0e0e', 'stroke-width': 15, 'stroke-linecap': 'round' }, cableLoad);
  el('path', { d: clPath, fill: 'none', stroke: '#3c3c3c', 'stroke-width': 4, 'stroke-linecap': 'round' }, cableLoad);
  terminator(cableLoad, 556, 830);
  text(cableLoad, 760, 846, 'Cable under test → 50 Ω load', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });

  // antennas stand in free space on a mic stand, fed from the DUT port by a short
  // 50 Ω cable that runs along the floor and up the stand
  const STAND_X = 560;
  const FLOOR = 1068;
  const feed = (g, d) => {
    el('path', { d, fill: 'none', stroke: '#0e0e0e', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    el('path', { d, fill: 'none', stroke: '#5a5a5a', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  };

  // a half-wave dipole held upright at arm's length, gripped on the cable just
  // below its BNC so the hand stays off the rod
  const dipole = el('g', { visibility: 'hidden' }, cables);
  const SKIN = '#c9a185';
  const SKIN_EDGE = '#7a5a45';
  feed(dipole, `M1079 902 L1079 975 C1079 1056 1000 1062 900 1062 C720 1062 610 1040 578 992 L566 962`);
  el('line', { x1: 562, y1: 972, x2: 468, y2: 1110, stroke: SKIN_EDGE, 'stroke-width': 47, 'stroke-linecap': 'round' }, dipole);
  el('line', { x1: 562, y1: 972, x2: 468, y2: 1110, stroke: SKIN, 'stroke-width': 43, 'stroke-linecap': 'round' }, dipole);
  el('line', { x1: 505, y1: 1058, x2: 455, y2: 1130, stroke: '#3d4a5c', 'stroke-width': 56, 'stroke-linecap': 'round' }, dipole); // sleeve
  el('rect', { x: STAND_X - 9, y: 898, width: 18, height: 24, rx: 3, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.5 }, dipole); // BNC plug on the cable
  el('rect', { x: STAND_X - 23, y: 916, width: 48, height: 52, rx: 15, fill: SKIN, stroke: SKIN_EDGE, 'stroke-width': 2 }, dipole); // fist
  [929, 941, 953].forEach((y) => el('line', { x1: STAND_X - 8, x2: STAND_X + 24, y1: y, y2: y, stroke: SKIN_EDGE, 'stroke-width': 1.5, 'stroke-linecap': 'round' }, dipole));
  el('ellipse', { cx: STAND_X - 17, cy: 940, rx: 8, ry: 15, fill: SKIN, stroke: SKIN_EDGE, 'stroke-width': 2, transform: `rotate(-12 ${STAND_X - 17} 940)` }, dipole); // thumb
  el('rect', { x: STAND_X - 8, y: 876, width: 16, height: 22, rx: 3, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.5 }, dipole); // dipole's BNC
  for (let y = 880; y < 896; y += 4) el('line', { x1: STAND_X - 8, x2: STAND_X + 8, y1: y, y2: y, stroke: '#8a9099', 'stroke-width': 1 }, dipole);
  el('circle', { cx: STAND_X, cy: 870, r: 7, fill: '#1d1e21', stroke: '#8a9099', 'stroke-width': 1.5 }, dipole); // swivel
  el('rect', { x: STAND_X - 4.5, y: 676, width: 9, height: 188, rx: 4.5, fill: '#1d1e21', stroke: '#8a9099', 'stroke-width': 1.5 }, dipole);
  text(dipole, 400, 800, 'Half-wave dipole', { 'font-size': 15, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
  text(dipole, 400, 820, 'held upright, arm out, 1 m clear', { 'font-size': 12, fill: 'currentColor', class: 'cable-label' });

  // passive helicals on a mic stand, seen from the side with the front pointing
  // away from the bench. One drawing per model family, from the spec-sheet photos,
  // at 18 units per inch (the 14" ground plate is 252 tall):
  //   tube    PWS HA-8089 / S8089 — clear tube 14" long, copper coil, 14" plate, BNC box below
  //   stl     PWS HA-8241 — the same at 12", thinner tube, more turns
  //   ts      PWS S4540 TS — short smoked tube, two turns showing through
  //   dome    PWS S8091 — black dome on the plate
  //   radome  Sennheiser A 5000-CP — black acrylic radome 5.5" deep on a thin black anodized plate,
  //           bracket and connector on the back
  const helical = el('g', { visibility: 'hidden' }, cables);
  const HX = 600; // ground plate, edge-on
  const HY = 840; // axis
  const helicalStyles = {};
  const stand = (g, x, top) => {
    [[-72, 0], [72, 0], [-30, 4]].forEach(([dx, dy]) =>
      el('line', { x1: x, y1: FLOOR - 34, x2: x + dx, y2: FLOOR + dy, stroke: '#6b7078', 'stroke-width': 6, 'stroke-linecap': 'round' }, g)
    );
    el('rect', { x: x - 5, y: top, width: 10, height: FLOOR - 34 - top, rx: 3, fill: '#7d838b', stroke: '#3b3f45', 'stroke-width': 1.5 }, g);
    el('rect', { x: x - 8, y: FLOOR - 40, width: 16, height: 10, rx: 2, fill: '#4a4e55', stroke: '#9aa0a8', 'stroke-width': 1 }, g);
  };
  const plate = (g, r, thin) =>
    el('ellipse', thin
      ? { cx: HX, cy: HY, rx: 6, ry: r, fill: '#1c1d20', stroke: '#6b7078', 'stroke-width': 2 }
      : { cx: HX, cy: HY, rx: 10, ry: r, fill: '#2a2c30', stroke: '#111', 'stroke-width': 4 }, g);
  const coil = (g, { x0, len, r, turns, opacity = 1 }) => {
    const n = Math.round(turns * 40);
    const at = (k) => {
      const a = 2 * Math.PI * turns * (k / n);
      return { x: x0 - len * (k / n) + 0.2 * r * Math.sin(a), y: HY - r * Math.cos(a), front: Math.sin(a) > 0 };
    };
    for (let k = 0; k < n; k++) {
      const p = at(k);
      const q = at(k + 1);
      el('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, stroke: '#c07a3a', 'stroke-width': p.front ? 3.5 : 2, opacity: (p.front ? 1 : 0.35) * opacity, 'stroke-linecap': 'round' }, g);
    }
  };
  const tube = (g, { len, r, fill, opacity, edge }) => {
    const x1 = HX - 8 - len;
    el('rect', { x: x1, y: HY - r, width: len, height: 2 * r, fill, 'fill-opacity': opacity, stroke: edge, 'stroke-width': 1.5 }, g);
    el('ellipse', { cx: x1, cy: HY, rx: Math.max(8, r * 0.22), ry: r, fill, 'fill-opacity': opacity, stroke: edge, 'stroke-width': 1.5 }, g);
  };
  // PWS: the right-angle BNC comes out of a black box at the foot of the plate, where the stand mounts
  const pwsBox = (g, r) => {
    const y = HY + r - 16;
    el('rect', { x: HX - 30, y, width: 30, height: 34, rx: 4, fill: '#1f2023', stroke: '#55585e', 'stroke-width': 1.5 }, g);
    el('rect', { x: HX, y: y + 14, width: 22, height: 16, rx: 3, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.5 }, g);
    return { standX: HX - 15, standTop: y + 34, plugX: HX + 22, plugY: y + 22 };
  };
  const helicalFeed = (g, x, y, riseX) =>
    feed(g, `M1079 902 L1079 975 C1079 1056 1000 1062 920 1062 L${riseX + 40} 1062 C${riseX + 12} 1062 ${riseX} 1050 ${riseX} 1030 L${riseX} ${y + 20} C${riseX} ${y + 8} ${riseX - 6} ${y} ${x + 8} ${y}`);
  const pws = (name, r, front) => {
    const g = el('g', { visibility: 'hidden' }, helical);
    helicalStyles[name] = g;
    const box = pwsBox(el('g', {}, g), r);
    stand(g, box.standX, box.standTop);
    g.appendChild(g.firstChild); // the box sits in front of the stand
    helicalFeed(g, box.plugX, box.plugY, 652);
    front(g);
    plate(g, r, false);
  };
  pws('tube', 126, (g) => {
    tube(g, { len: 252, r: 52, fill: '#cfe3f2', opacity: 0.3, edge: '#8fb2cc' });
    coil(g, { x0: HX - 10, len: 248, r: 50, turns: 4.5 });
  });
  pws('stl', 108, (g) => {
    tube(g, { len: 216, r: 33, fill: '#cfe3f2', opacity: 0.3, edge: '#8fb2cc' });
    coil(g, { x0: HX - 10, len: 212, r: 31, turns: 6 });
  });
  pws('ts', 126, (g) => {
    coil(g, { x0: HX - 10, len: 90, r: 64, turns: 1.6, opacity: 0.8 });
    tube(g, { len: 96, r: 68, fill: '#2f343a', opacity: 0.55, edge: '#1b1d20' });
  });
  pws('dome', 126, (g) => {
    el('path', { d: `M${HX - 6} ${HY - 112} A 92 112 0 0 0 ${HX - 6} ${HY + 112} Z`, fill: '#1c1d20', stroke: '#6b7078', 'stroke-width': 2 }, g);
    el('path', { d: `M${HX - 40} ${HY - 92} A 70 90 0 0 0 ${HX - 82} ${HY - 10}`, fill: 'none', stroke: '#5a5e66', 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.7 }, g); // sheen
  });
  {
    // Sennheiser: bracket on the back of the plate, N socket in the middle of the back
    const g = el('g', { visibility: 'hidden' }, helical);
    helicalStyles.radome = g;
    stand(g, HX + 24, HY + 126);
    el('rect', { x: HX + 4, y: HY + 50, width: 34, height: 76, rx: 3, fill: '#dfe6ee', 'fill-opacity': 0.8, stroke: '#8a9099', 'stroke-width': 1.5 }, g); // Lexan bracket
    el('rect', { x: HX + 6, y: HY - 10, width: 16, height: 20, rx: 2, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.5 }, g); // N socket
    el('rect', { x: HX + 22, y: HY - 8, width: 18, height: 16, rx: 2, fill: '#b9bec5', stroke: '#444', 'stroke-width': 1.5 }, g); // N-to-BNC adaptor
    helicalFeed(g, HX + 40, HY, 676);
    el('path', { d: `M${HX - 4} ${HY - 82} L${HX - 72} ${HY - 82} Q${HX - 103} ${HY - 82} ${HX - 103} ${HY - 50} L${HX - 103} ${HY + 50} Q${HX - 103} ${HY + 82} ${HX - 72} ${HY + 82} L${HX - 4} ${HY + 82} Z`, fill: '#141518', stroke: '#6b7078', 'stroke-width': 2 }, g);
    el('line', { x1: HX - 92, y1: HY - 50, x2: HX - 92, y2: HY + 30, stroke: '#4a4e55', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.7 }, g); // sheen
    plate(g, 126, true);
  }
  text(helical, 200, 1000, 'Passive helical', { 'font-size': 15, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
  text(helical, 200, 1020, 'on a mic stand, 2 m open in front', { 'font-size': 12, fill: 'currentColor', class: 'cable-label' });

  // --- LPDAs and omnis, model by model (antenna-art.js) ----------------------------
  // 'bridge-ant:<passive|active>:<style>:<name>': the antenna on a mic stand, fed from the
  // DUT port, or for an active one from a bias tee behind a DC block. 'bridge-chain-open'
  // and 'bridge-chain-load' are that hookup being calibrated. Redrawn on each change.
  const antLayer = el('g', { visibility: 'hidden' }, cables);
  const ANT_BOX = { x0: 110, x1: 800, y0: 706, y1: 1056 };
  const TEE = { x: 936, y: 1012, w: 76, h: 48 }; // bias tee box; antenna port on the left, receiver port on the right
  const teeAnt = { x: TEE.x - 12, y: TEE.y + 24 };

  function drawChain(g, state) {
    // N-to-BNC adaptor on DUT, BLK-222+ DC block on that, a short lead to the bias tee's receiver port
    el('rect', { x: 1068, y: 900, width: 22, height: 20, rx: 3, fill: '#b9bec5', stroke: '#444', 'stroke-width': 1.5 }, g);
    el('rect', { x: 1068, y: 920, width: 22, height: 58, rx: 5, fill: '#d4d7dc', stroke: '#444', 'stroke-width': 1.5 }, g);
    el('rect', { x: 1068, y: 936, width: 22, height: 14, fill: '#2f6db5' }, g);
    text(g, 1150, 942, 'DC block', { 'font-size': 13, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
    text(g, 1150, 958, 'BLK-222+', { 'font-size': 11, fill: 'currentColor', class: 'cable-label' });
    feed(g, `M1079 978 C1079 1022 1056 ${teeAnt.y} ${TEE.x + TEE.w + 12} ${teeAnt.y}`);
    el('rect', { x: TEE.x, y: TEE.y, width: TEE.w, height: TEE.h, rx: 6, fill: '#3a3d42', stroke: '#9aa0a8', 'stroke-width': 1.5 }, g);
    text(g, TEE.x + TEE.w / 2, TEE.y + 18, 'BIAS TEE', { 'font-size': 11, 'font-weight': 800, fill: '#e8ebef' });
    text(g, TEE.x + 16, TEE.y + 40, 'RF+DC', { 'font-size': 8, fill: '#c9cdd2' });
    text(g, TEE.x + TEE.w - 10, TEE.y + 40, 'RF', { 'font-size': 8, fill: '#c9cdd2' });
    for (const x of [TEE.x - 12, TEE.x + TEE.w]) el('rect', { x, y: teeAnt.y - 7, width: 12, height: 14, rx: 2, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.2 }, g);
    text(g, TEE.x + TEE.w / 2, TEE.y - 8, 'Bias tee', { 'font-size': 13, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
    // 12 V supply: plugged in only while an antenna is on
    const on = state === 'antenna';
    el('rect', { x: 1150, y: 1030, width: 60, height: 34, rx: 5, fill: '#26282c', stroke: '#9aa0a8', 'stroke-width': 1.5 }, g);
    text(g, 1180, 1052, '12 V', { 'font-size': 12, 'font-weight': 800, fill: on ? '#3fe08c' : '#8a9099' });
    feed(g, on ? `M${TEE.x + TEE.w / 2} ${TEE.y + TEE.h} L${TEE.x + TEE.w / 2} 1064 L1150 1064` : 'M1104 1064 L1150 1064');
    if (!on) text(g, 1100, 1084, 'unplugged', { 'font-size': 11, fill: 'currentColor', class: 'cable-label' });
    if (on) el('circle', { cx: TEE.x + TEE.w - 10, cy: TEE.y + 10, r: 3.5, fill: '#3fe08c' }, g);
    if (state === 'open') {
      el('circle', { cx: teeAnt.x, cy: teeAnt.y, r: 16, fill: 'none', stroke: '#3fa7ff', 'stroke-width': 3, filter: 'url(#glow)' }, g);
      text(g, teeAnt.x - 70, teeAnt.y + 4, 'left open', { 'font-size': 12, fill: 'currentColor', class: 'cable-label' });
    }
    if (state === 'load') {
      terminator(g, teeAnt.x, teeAnt.y);
      text(g, teeAnt.x - 78, teeAnt.y + 4, '50 Ω load', { 'font-size': 12, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
    }
  }

  function drawAnt(kind) {
    antLayer.replaceChildren();
    if (kind === 'bridge-chain-open' || kind === 'bridge-chain-load') {
      drawChain(antLayer, kind === 'bridge-chain-open' ? 'open' : 'load');
      return;
    }
    const [, hookup, style, name = ''] = kind.split(':');
    const active = hookup === 'active';
    if (active) drawChain(antLayer, 'antenna');
    // draw the antenna in millimetres, then fit it into the space left of the bridge
    const art = el('g', {}, antLayer);
    const inner = el('g', {}, art);
    const { mount, plug, frame } = drawAntenna(inner, style, { el, text });
    const bb = frame ?? inner.getBBox();
    // keep some stand showing under a tall antenna
    const s = Math.min(0.72, (ANT_BOX.y1 - ANT_BOX.y0) / bb.height, (ANT_BOX.x1 - ANT_BOX.x0) / bb.width, (FLOOR - 110 - ANT_BOX.y0) / (mount.y - bb.y));
    const standTop = ANT_BOX.y0 + (mount.y - bb.y) * s;
    let standX = 455 - s * (bb.x + bb.width / 2 - mount.x);
    standX = Math.min(Math.max(standX, ANT_BOX.x0 + s * (mount.x - bb.x)), ANT_BOX.x1 - s * (bb.x + bb.width - mount.x));
    art.setAttribute('transform', `translate(${standX} ${standTop}) scale(${s}) translate(${-mount.x} ${-mount.y})`);
    const stg = el('g', {}, antLayer);
    if (standTop < FLOOR - 40) stand(stg, standX, standTop);
    antLayer.insertBefore(stg, art);
    // the cable: along the floor, up beside the stand, into the antenna's socket
    const px = standX + s * (plug.x - mount.x);
    const py = standTop + s * (plug.y - mount.y);
    const rise = plug.dir === 'left' ? px - 26 : plug.dir === 'right' ? px + 26 : px + 18;
    const up = Math.min(py + 30, 1030);
    const start = active ? `M${teeAnt.x} ${teeAnt.y} C${teeAnt.x - 24} ${teeAnt.y} ${teeAnt.x - 30} 1062 ${teeAnt.x - 56} 1062` : 'M1079 902 L1079 975 C1079 1056 1000 1062 920 1062';
    const into = plug.dir === 'left' ? `C${rise} ${py + 8} ${rise + 10} ${py} ${px} ${py}`
      : plug.dir === 'right' ? `C${rise} ${py + 8} ${rise - 10} ${py} ${px} ${py}`
        : `C${rise} ${py + 14} ${px} ${py + 20} ${px} ${py}`;
    feed(antLayer, `${start} L${rise + 40} 1062 C${rise + 12} 1062 ${rise} 1052 ${rise} 1030 L${rise} ${up} ${into}`);
    text(antLayer, 30, 1044, decodeURIComponent(name), { 'font-size': 15, 'font-weight': 700, fill: 'currentColor', class: 'cable-label', 'text-anchor': 'start' });
    text(antLayer, 30, 1064, active ? 'powered through the bias tee, 1 m clear' : 'on a mic stand, 1 m clear', { 'font-size': 12, fill: 'currentColor', class: 'cable-label', 'text-anchor': 'start' });
  }

  // --- UHF channel bandpass filter (Microwave Filter Co. 3278(3)D) -----------------
  // From the data-sheet photo: a light grey box on a flanged baseplate, one domed cap
  // per cavity (three), its label on the side, an N socket at each end.
  // 'nleads-barrel' | 'nleads-filter' | 'bridge-filter'. Redrawn on each change.
  const filterLayer = el('g', { visibility: 'hidden' }, cables);
  /** The filter laid along x, centred on 0,0; returns where its sockets are. */
  function filterBox(g, ch = 17) {
    el('rect', { x: -132, y: 30, width: 264, height: 10, rx: 2, fill: '#bdbab2', stroke: '#55585e', 'stroke-width': 1.5 }, g); // baseplate
    [-118, 118].forEach((cx) => el('circle', { cx, cy: 35, r: 3, fill: '#55585e' }, g));
    [-70, 0, 70].forEach((cx) => el('rect', { x: cx - 30, y: -46, width: 60, height: 26, rx: 12, fill: '#cfccc3', stroke: '#55585e', 'stroke-width': 1.5 }, g)); // cavity caps
    el('rect', { x: -104, y: -26, width: 208, height: 56, rx: 4, fill: '#dad8d1', stroke: '#55585e', 'stroke-width': 1.5 }, g); // body
    el('rect', { x: -48, y: -16, width: 96, height: 34, rx: 2, fill: '#f4f4f1', stroke: '#9aa0a8', 'stroke-width': 1 }, g); // label
    text(g, 0, -3, `3278(3)D-${ch}`, { 'font-size': 11, 'font-weight': 800, fill: '#1b1f24' });
    text(g, 0, 11, 'BANDPASS FILTER', { 'font-size': 8, 'font-weight': 700, fill: '#1b1f24' });
    for (const sx of [-1, 1]) {
      el('rect', { x: sx < 0 ? -122 : 104, y: -8, width: 18, height: 22, rx: 2, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.5 }, g); // N socket
    }
    return { left: { x: -122, y: 3 }, right: { x: 122, y: 3 } };
  }
  const nPlug = (g, x) => {
    // an N male lead straight onto the analyzer's port: coupling nut, then the cable
    el('rect', { x: x - 19, y: 584, width: 38, height: 24, rx: 3, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 2 }, g);
    for (let i = x - 13; i <= x + 13; i += 6.5) el('line', { x1: i, x2: i, y1: 587, y2: 605, stroke: '#8a9099', 'stroke-width': 1 }, g);
    el('rect', { x: x - 10, y: 608, width: 20, height: 30, rx: 3, fill: '#2a2c30', stroke: '#555', 'stroke-width': 1.5 }, g); // strain relief
  };
  function drawFilter(kind) {
    filterLayer.replaceChildren();
    // 'nleads-filter:17' and 'bridge-filter:17' carry the channel on the label
    const ch = Number(kind.split(':')[1]) || 17;
    if (kind.startsWith('bridge-filter')) {
      // N male–male adaptor on DUT, the filter hanging from it, the 50 Ω load on its far end
      el('rect', { x: 1068, y: 900, width: 22, height: 22, rx: 3, fill: '#b9bec5', stroke: '#444', 'stroke-width': 1.5 }, filterLayer);
      const k = 0.55;
      const g = el('g', { transform: `translate(1081 ${922 + 122 * k}) rotate(90) scale(${k})` }, filterLayer);
      filterBox(g, ch);
      const bottom = 922 + 244 * k;
      el('rect', { x: 1066, y: bottom, width: 26, height: 22, rx: 4, fill: '#d9b44a', stroke: '#6b5310', 'stroke-width': 2 }, filterLayer);
      text(filterLayer, 1170, 960, 'Filter', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
      text(filterLayer, 1170, bottom + 16, '50 Ω load', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
      return;
    }
    nPlug(filterLayer, 918);
    nPlug(filterLayer, 1240);
    if (kind === 'nleads-barrel') {
      feed(filterLayer, 'M918 638 L918 700 C918 790 990 822 1056 822');
      feed(filterLayer, 'M1240 638 L1240 700 C1240 790 1168 822 1102 822');
      el('rect', { x: 1052, y: 810, width: 54, height: 24, rx: 4, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.5 }, filterLayer);
      text(filterLayer, 1079, 864, 'N leads joined by an N barrel', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
      return;
    }
    // 'nleads-filter': the filter on the bench between the two leads
    const cx = 1079;
    const cy = 880;
    const g = el('g', { transform: `translate(${cx} ${cy})` }, filterLayer);
    const { left, right } = filterBox(g, ch);
    feed(filterLayer, `M918 638 L918 720 C918 ${cy} ${cx + left.x - 40} ${cy + left.y} ${cx + left.x} ${cy + left.y}`);
    feed(filterLayer, `M1240 638 L1240 720 C1240 ${cy} ${cx + right.x + 40} ${cy + right.y} ${cx + right.x} ${cy + right.y}`);
    text(filterLayer, 870, 760, 'GEN lead', { 'font-size': 13, 'font-weight': 700, fill: '#3fe08c' });
    text(filterLayer, 1290, 760, 'RF lead', { 'font-size': 13, 'font-weight': 700, fill: '#ff8a00' });
    text(filterLayer, cx, cy + 66, 'Filter between the leads, either way round', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
  }

  // --- antenna distribution (Wisycom SPL2216/SPL2208/MAT244/MAT288) -------------
  // Two BNC test leads from the analyzer's N-to-BNC adaptors: joined by a barrel to
  // normalize, then on the unit's rear panel. The rear panels follow the quick-guide
  // and manual photos: SPL rows A (top) and B, outputs 16–9 | IN 2, IN 1 | CASCADE |
  // outputs 8–1; MAT244 one row W X Y Z | 8…1; MAT288 the same in rows a and b.
  // 19" = 1280 units, so 1U (44 mm) is about 117 tall. Redrawn on each change.
  const distLayer = el('g', { visibility: 'hidden' }, cables);
  const RACK = { x0: 70, x1: 1350, y0: 930, h: 117 };
  const ROW = { top: RACK.y0 + 35, bottom: RACK.y0 + 83, single: RACK.y0 + 58 };
  const splCols = (outputs) => {
    const cols = [];
    if (outputs === 16) for (let k = 0; k < 8; k++) cols.push({ id: `${16 - k}`, x: 272 + k * 55 });
    cols.push({ id: 'in-2', x: 715 }, { id: 'in-1', x: 760 }, { id: 'casc', x: 813 });
    for (let k = 0; k < 8; k++) cols.push({ id: `${8 - k}`, x: 880 + k * 51.6 });
    return cols;
  };
  /** Every socket on a unit's rear panel: id → { x, y, text }. */
  // Shure and Sennheiser rear panels, connector order from each user guide; x in rack units
  const famOf = (unit) => ['ua844', 'ua845', 'axt', 'ewd', 'asa3000'].find((f) => unit.startsWith(f)) ?? null;
  const OTHER_PORTS = {
    // ANT B, CASCADE B, RF OUTPUT B 4–1, (logo), RF OUTPUT A 4–1, CASCADE A, ANT A, all one row
    ua844: () => ({
      'in-B': [330, 's', 'ANT B'], 'casc-B': [395, 's', 'CASC B'],
      ...Object.fromEntries([4, 3, 2, 1].map((n, i) => [`out-B${n}`, [462 + i * 58, 's', `B${n}`]])),
      ...Object.fromEntries([4, 3, 2, 1].map((n, i) => [`out-A${n}`, [772 + i * 58, 's', `A${n}`]])),
      'casc-A': [1015, 's', 'CASC A'], 'in-A': [1080, 's', 'ANT A'],
    }),
    // the same order, RF outputs on the lower row with the receiver DC jacks above them
    ua845: () => ({
      'in-B': [330, 's', 'ANT B IN'], 'casc-B': [400, 's', 'CASC B'],
      ...Object.fromEntries([4, 3, 2, 1].map((n, i) => [`out-B${n}`, [470 + i * 56, 'b', `B${n}`]])),
      ...Object.fromEntries([4, 3, 2, 1].map((n, i) => [`out-A${n}`, [770 + i * 56, 'b', `A${n}`]])),
      'casc-A': [1015, 's', 'CASC A'], 'in-A': [1085, 's', 'ANT A IN'],
    }),
    // RF outputs 4B–1B and 4A–1A in two boxes, then antenna in over cascade out, B left of A
    axt: () => ({
      ...Object.fromEntries([4, 3, 2, 1].map((n, i) => [`out-B${n}`, [470 + i * 58, 's', `${n}B`]])),
      ...Object.fromEntries([4, 3, 2, 1].map((n, i) => [`out-A${n}`, [770 + i * 58, 's', `${n}A`]])),
      'in-B': [1100, 't', 'IN B'], 'in-A': [1185, 't', 'IN A'], 'casc-B': [1100, 'b', 'CASC B'], 'casc-A': [1185, 'b', 'CASC A'],
    }),
    // A1–A4 over A5–A8, input module A, input module B, B1–B4 over B5–B8
    asa3000: () => ({
      ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`out-A${n}`, [410 + ((n - 1) % 4) * 55, n <= 4 ? 't' : 'b', `A${n}`]])),
      'in-A': [690, 's', 'ANT. A'], 'in-B': [850, 's', 'ANT. B'],
      ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`out-B${n}`, [935 + ((n - 1) % 4) * 55, n <= 4 ? 't' : 'b', `B${n}`]])),
    }),
    // a desktop box: six sockets over five (Sennheiser's drawing doesn't label them; this order is assumed)
    ewd: () => ({
      'in-A': [520, 't', 'in A'], 'out-A1': [590, 't', 'A1'], 'out-A2': [660, 't', 'A2'], 'out-A3': [730, 't', 'A3'], 'out-A4': [800, 't', 'A4'], 'out-A': [870, 't', 'out A'],
      'in-B': [555, 'b', 'in B'], 'out-B1': [625, 'b', 'B1'], 'out-B2': [695, 'b', 'B2'], 'out-B3': [765, 'b', 'B3'], 'out-B4': [835, 'b', 'B4'],
    }),
  };

  function distPorts(unit) {
    const ports = {};
    const fam = famOf(unit);
    if (fam) {
      const rowY = { s: ROW.single, t: ROW.top, b: ROW.bottom };
      for (const [id, [x, r, label]] of Object.entries(OTHER_PORTS[fam]())) ports[id] = { x, y: rowY[r], text: label };
      return ports;
    }
    if (unit.startsWith('spl')) {
      for (const [side, y] of [['A', ROW.top], ['B', ROW.bottom]]) {
        for (const c of splCols(unit === 'spl2216' ? 16 : 8)) {
          if (c.id === 'in-2' || c.id === 'in-1') ports[`in-${c.id.slice(3)}${side}`] = { x: c.x, y, text: c.id.slice(3) };
          else if (c.id === 'casc') ports[`casc-${side}`] = { x: c.x, y, text: 'CASC' };
          else ports[`out-${side}${c.id}`] = { x: c.x, y, text: c.id };
        }
      }
    } else {
      const rows = unit === 'mat288' ? [['a', ROW.top], ['b', ROW.bottom]] : [['', ROW.single]];
      const outX = unit === 'mat288' ? [559, 623, 684, 748] : [545, 607, 676, 740];
      const inX = unit === 'mat288' ? [810, 873, 936, 999, 1063, 1126, 1191, 1258] : [810, 874, 944, 1008, 1083, 1148, 1212, 1276];
      for (const [row, y] of rows) {
        ['W', 'X', 'Y', 'Z'].forEach((o, i) => (ports[`out-${o}${row}`] = { x: outX[i], y, text: o }));
        inX.forEach((x, i) => (ports[`in-${8 - i}${row}`] = { x, y, text: String(8 - i) }));
      }
    }
    return ports;
  }
  const portName = (id) =>
    id.startsWith('in-') ? `IN ${id.slice(3)}` : id.startsWith('casc-') ? `CASCADE ${id.slice(5)}` : `OUT ${id.slice(4)}`;

  /** The Shure and Sennheiser panels: everything but the sockets, which drawRack adds. */
  function drawOtherPanel(g, fam) {
    const { y0, h } = RACK;
    const ink = { 'font-size': 10, 'font-weight': 800, fill: '#e8ebef' };
    const box = (x, y, w, hh, fill = '#0b0c0e') => el('rect', { x, y, width: w, height: hh, rx: 4, fill, stroke: '#8a9099' }, g);
    const jack = (x, y, r = 9) => el('circle', { cx: x, cy: y, r, fill: '#2b2e33', stroke: '#8a9099', 'stroke-width': 1.5 }, g);
    if (fam === 'ua844') {
      jack(150, ROW.single, 11); text(g, 150, y0 + h - 12, 'POWER IN', ink);
      [[215, ROW.top], [250, ROW.top], [215, ROW.bottom], [250, ROW.bottom]].forEach(([x, y]) => jack(x, y));
      text(g, 232, y0 + 14, 'POWER OUT', ink);
      text(g, 617, y0 + 14, 'RF OUTPUT B', ink); text(g, 927, y0 + 14, 'RF OUTPUT A', ink);
      text(g, 712, ROW.single + 5, 'SHURE', { 'font-size': 15, 'font-weight': 900, 'font-style': 'italic', fill: '#e8ebef' });
    }
    if (fam === 'ua845') {
      box(110, y0 + 30, 50, 56); text(g, 135, y0 + h - 12, 'AC IN', ink);
      box(180, y0 + 30, 50, 56); text(g, 205, y0 + h - 12, 'AC OUT', ink);
      [498, 554, 798, 854].forEach((x) => jack(x, ROW.top));
      text(g, 526, y0 + 14, 'RF OUTPUT B', { ...ink, 'font-size': 9 }); text(g, 826, y0 + 14, 'RF OUTPUT A', { ...ink, 'font-size': 9 });
    }
    if (fam === 'axt') {
      el('rect', { x: 100, y: y0 + 40, width: 22, height: 36, rx: 3, fill: '#2b2e33', stroke: '#8a9099' }, g); // AC switch
      box(140, y0 + 30, 54, 56); box(210, y0 + 30, 54, 56); text(g, 202, y0 + h - 12, 'AC IN · OUT', ink);
      box(290, y0 + 18, 38, 30); box(290, y0 + 62, 38, 30); text(g, 345, y0 + 64, 'NET', ink);
      for (const x0 of [440, 740]) el('rect', { x: x0, y: y0 + 22, width: 238, height: 72, rx: 6, fill: 'none', stroke: '#8a9099', 'stroke-width': 1.5 }, g);
      text(g, 559, y0 + 16, 'RF OUTPUTS', ink); text(g, 859, y0 + 16, 'RF OUTPUTS', ink);
      el('circle', { cx: 1142, cy: ROW.top, r: 5, fill: '#3fe08c' }, g); // antenna input status
      text(g, 1060, ROW.top + 4, 'antenna in', { ...ink, 'font-size': 9, 'text-anchor': 'end' });
      text(g, 1060, ROW.bottom + 4, 'cascade out', { ...ink, 'font-size': 9, 'text-anchor': 'end' });
    }
    if (fam === 'asa3000') {
      box(105, y0 + 30, 60, 56); text(g, 135, y0 + h - 12, '100–240V AC', { ...ink, 'font-size': 8 });
      box(190, y0 + 26, 140, 64, '#2b2e33'); text(g, 260, y0 + 52, 'ASA 3000', ink); text(g, 260, y0 + 68, 'SPLITTER 2x 1:8', { ...ink, 'font-size': 8 });
      for (const x of [640, 800]) {
        el('rect', { x, y: y0 + 8, width: 100, height: h - 16, rx: 4, fill: 'none', stroke: '#8a9099', 'stroke-width': 1.5 }, g);
        text(g, x + 50, y0 + 20, 'DC FEED 12V', { ...ink, 'font-size': 8, 'font-weight': 700 });
      }
      el('rect', { x: 812, y: ROW.single - 10, width: 18, height: 20, rx: 2, fill: '#2b2e33', stroke: '#8a9099' }, g); // DC feed switch
      el('circle', { cx: 770, cy: ROW.single, r: 4, fill: '#8a9099' }, g); // module screw
    }
    if (fam === 'ewd') {
      jack(940, ROW.bottom, 7); text(g, 940, y0 + h - 3, 'DC IN', { ...ink, 'font-size': 8 });
      text(g, 720, ROW.single + 4, 'socket order assumed', { ...ink, 'font-size': 8, 'font-weight': 600, fill: '#8a9099' });
    }
  }
  const lead = (g, x0, x, y) => feed(g, `M${x0} 646 L${x0} 700 C${x0} 840 ${x} 830 ${x} ${y}`);
  const bncSocket = (g, x, y) => {
    el('circle', { cx: x, cy: y, r: 17, fill: '#c4c8ce', stroke: '#2b2e33', 'stroke-width': 2 }, g);
    el('circle', { cx: x, cy: y, r: 9, fill: '#7d838b', stroke: '#2b2e33', 'stroke-width': 1.5 }, g);
    el('circle', { cx: x, cy: y, r: 2.5, fill: '#e8ebef' }, g);
  };

  function drawRack(g, unit) {
    const { x0, x1, y0, h } = RACK;
    const fam = famOf(unit);
    if (fam === 'ewd') {
      // the EW-D ASA is a desktop box, 212 mm wide
      el('rect', { x: 460, y: y0, width: 520, height: h, rx: 8, fill: '#1f2226', stroke: '#5a5e66', 'stroke-width': 2 }, g);
    } else {
      el('rect', { x: x0, y: y0, width: x1 - x0, height: h, rx: 4, fill: '#1f2226', stroke: '#5a5e66', 'stroke-width': 2 }, g);
      for (const x of [x0 + 24, x1 - 24]) {
        for (const y of [y0 + 26, y0 + h - 26]) el('rect', { x: x - 11, y: y - 6, width: 22, height: 12, rx: 6, fill: '#0f1113', stroke: '#5a5e66' }, g);
      }
    }
    const ports = distPorts(unit);
    if (fam) {
      drawOtherPanel(g, fam);
      for (const p of Object.values(ports)) {
        bncSocket(g, p.x, p.y);
        // a top-row label goes above its socket, a lower-row one below, so two rows don't collide
        const ly = p.y === ROW.top ? y0 + 13 : p.y === ROW.bottom ? y0 + h - 3 : y0 + h - 12;
        text(g, p.x, ly, p.text, { 'font-size': 9.5, 'font-weight': 700, fill: '#e8ebef' });
      }
      text(g, fam === 'ewd' ? 940 : x1 - 95, fam === 'ewd' ? ROW.single + 4 : y0 + h - 8, ({ ua844: 'UA844+', ua845: 'UA845UWB', axt: unit.toUpperCase(), ewd: 'EW-D ASA', asa3000: 'ASA 3000' })[fam], { 'font-size': 11, 'font-weight': 700, fill: '#8a9099' });
      return ports;
    }
    const xs = Object.values(ports).map((p) => p.x);
    const lo = Math.min(...xs) - 30;
    const hi = Math.max(...xs) + 30;
    if (unit.startsWith('spl')) {
      // blue strip for side A, green for side B, black block around the inputs
      el('rect', { x: lo, y: ROW.top - 23, width: hi - lo, height: 46, fill: '#2f6db5', opacity: 0.45 }, g);
      el('rect', { x: lo, y: ROW.bottom - 23, width: hi - lo, height: 46, fill: '#3d9a4a', opacity: 0.45 }, g);
      el('rect', { x: 690, y: y0 + 6, width: 95, height: h - 12, rx: 6, fill: '#0b0c0e', stroke: '#8a9099' }, g);
      text(g, 737, y0 + 62, 'IN', { 'font-size': 11, 'font-weight': 800, fill: '#e8ebef' });
      text(g, hi + 14, ROW.top + 4, 'A', { 'font-size': 14, 'font-weight': 800, fill: '#e8ebef' });
      text(g, hi + 14, ROW.bottom + 4, 'B', { 'font-size': 14, 'font-weight': 800, fill: '#e8ebef' });
      el('rect', { x: 118, y: y0 + 22, width: 34, height: 26, rx: 3, fill: '#0b0c0e', stroke: '#8a9099' }, g); // Ethernet
      el('circle', { cx: 198, cy: y0 + 60, r: 20, fill: '#2b2e33', stroke: '#8a9099', 'stroke-width': 2 }, g); // DC XLR
    } else {
      const two = unit === 'mat288';
      if (two) {
        // rear photo: row a on blue, row b on green
        el('rect', { x: lo, y: ROW.top - 23, width: hi - lo, height: 46, fill: '#2f6db5', opacity: 0.45 }, g);
        el('rect', { x: lo, y: ROW.bottom - 23, width: hi - lo, height: 46, fill: '#3d9a4a', opacity: 0.45 }, g);
        // row letters at the left end; the right end is too close to the rack ear
        text(g, lo - 14, ROW.top + 4, 'a', { 'font-size': 14, 'font-weight': 800, fill: '#e8ebef' });
        text(g, lo - 14, ROW.bottom + 4, 'b', { 'font-size': 14, 'font-weight': 800, fill: '#e8ebef' });
      } else {
        el('rect', { x: lo, y: y0 + 8, width: hi - lo, height: 18, fill: '#3d9a4a', opacity: 0.5 }, g);
        el('rect', { x: lo, y: y0 + h - 28, width: hi - lo, height: 20, fill: '#d6c84a', opacity: 0.85 }, g);
      }
      const outEnd = two ? 779 : 770;
      // a single row leaves room for OUT / IN headings above the sockets; two rows don't
      if (!two) {
        text(g, (lo + outEnd) / 2, y0 + 21, 'OUT', { 'font-size': 11, 'font-weight': 800, fill: '#e8ebef' });
        text(g, (outEnd + hi) / 2, y0 + 21, 'IN', { 'font-size': 11, 'font-weight': 800, fill: '#e8ebef' });
      }
      el('line', { x1: outEnd, x2: outEnd, y1: y0 + 8, y2: y0 + h - 8, stroke: '#8a9099', 'stroke-width': 1.5 }, g);
      el('rect', { x: two ? 145 : 118, y: y0 + 30, width: two ? 92 : 52, height: 58, rx: 4, fill: '#0b0c0e', stroke: '#8a9099' }, g); // AC inlet
      el('circle', { cx: two ? 352 : 400, cy: y0 + 60, r: two ? 26 : 18, fill: '#2b2e33', stroke: '#8a9099', 'stroke-width': 2 }, g); // DC XLR
      el('rect', { x: two ? 462 : 455, y: y0 + 18, width: two ? 44 : 32, height: 34, rx: 3, fill: '#0b0c0e', stroke: '#8a9099' }, g); // Ethernet
      if (two) {
        // the 4:2 pairs as marked on the panel: W X with inputs 1–4 in yellow, Y Z with inputs 5–8 in red
        for (const y of [ROW.top, ROW.bottom]) {
          for (const [x, fill, ink] of [[591, '#e2c62a', '#1b1f24'], [716, '#d0342c', '#fff']]) {
            el('rect', { x: x - 13, y: y - 8, width: 26, height: 16, rx: 2, fill }, g);
            text(g, x, y + 4, '4:2', { 'font-size': 10, 'font-weight': 800, fill: ink });
          }
        }
        text(g, 654, ROW.top + 28, 'OUT', { 'font-size': 10, 'font-weight': 800, fill: '#e8ebef' });
        text(g, 1031, ROW.top + 28, 'IN', { 'font-size': 10, 'font-weight': 800, fill: '#e8ebef' });
      }
    }
    for (const [id, p] of Object.entries(ports)) {
      if (unit === 'mat288') {
        const yellow = /^out-[WX]/.test(id) || /^in-[1-4]/.test(id);
        el('circle', { cx: p.x, cy: p.y, r: 21, fill: 'none', stroke: yellow ? '#e2c62a' : '#d0342c', 'stroke-width': 3.5 }, g);
      }
      // X is the 8→1 output, boxed on the panel
      if (!unit.startsWith('spl') && /^out-X/.test(id) && p.y !== ROW.bottom) {
        const by = unit === 'mat288' ? ROW.top + 16 : y0 + h - 25;
        el('rect', { x: p.x - 9, y: by, width: 18, height: 16, rx: 2, fill: '#fff', stroke: '#1b1f24', 'stroke-width': 1.5 }, g);
      }
      bncSocket(g, p.x, p.y);
      const labelY = unit.startsWith('spl') || unit === 'mat288' ? (p.y === ROW.top ? ROW.top + 28 : ROW.bottom - 21) : y0 + h - 13;
      const boxed = !unit.startsWith('spl') && /^out-X/.test(id);
      text(g, p.x, labelY, p.text, { 'font-size': 10, 'font-weight': 700, fill: unit.startsWith('mat244') || boxed ? '#1b1f24' : '#e8ebef' });
    }
    text(g, x0 + 70, y0 + h - 8, ({ spl2216: 'SPL2216', spl2208: 'SPL2208', mat288: 'MAT288' })[unit] ?? 'MAT244', { 'font-size': 11, 'font-weight': 700, fill: '#8a9099' });
    return ports;
  }

  function drawDist(kind) {
    distLayer.replaceChildren();
    nToBnc(distLayer, 918);
    nToBnc(distLayer, 1240);
    if (kind === 'leads-barrel') {
      feed(distLayer, 'M918 646 L918 700 C918 790 990 822 1058 822');
      feed(distLayer, 'M1240 646 L1240 700 C1240 790 1168 822 1100 822');
      el('rect', { x: 1056, y: 812, width: 46, height: 20, rx: 4, fill: '#c4c8ce', stroke: '#444', 'stroke-width': 1.5 }, distLayer);
      text(distLayer, 1079, 860, 'GEN lead and RF lead joined by a BNC barrel', { 'font-size': 14, 'font-weight': 700, fill: 'currentColor', class: 'cable-label' });
      plug(distLayer, 918);
      plug(distLayer, 1240);
      return;
    }
    // 'dist:<unit>' or 'dist:<unit>:<gen port>:<rf port>'
    const [, unit, gen, rf, mode, genName, rfName] = kind.split(':');
    const ports = drawRack(distLayer, unit);
    text(distLayer, 710, RACK.y0 + RACK.h + 26, 'Rear panel', { 'font-size': 12, fill: 'currentColor', class: 'cable-label' });
    if (gen && rf && ports[gen] && ports[rf]) {
      for (const [id, x0, colour, name] of [[gen, 918, '#3fe08c', 'GEN'], [rf, 1240, '#ff8a00', 'RF']]) {
        const p = ports[id];
        lead(distLayer, x0, p.x, p.y);
        el('circle', { cx: p.x, cy: p.y, r: 12, fill: '#b9bec5', stroke: '#444', 'stroke-width': 1.5 }, distLayer); // plug
        el('circle', { cx: p.x, cy: p.y, r: 24, fill: 'none', stroke: colour, 'stroke-width': 4, filter: 'url(#glow)' }, distLayer);
        text(distLayer, x0 + (name === 'GEN' ? -52 : 52), 712, `${name} lead`, { 'font-size': 13, 'font-weight': 700, fill: colour });
      }
      text(distLayer, 710, 885, `${genName || portName(gen)}  →  ${rfName || portName(rf)}${mode ? `  (${mode})` : ''}`, { 'font-size': 18, 'font-weight': 800, fill: 'currentColor', class: 'cable-label' });
    }
    plug(distLayer, 918);
    plug(distLayer, 1240);
  }

  // --- state rendering ------------------------------------------------------

  let view = { startHz: 0, stopHz: 1.5e9, refDbm: 0, normalized: false, refPosPct: 100 };

  function yFor(db) {
    // 10 dB/div. Raw: the top line is the reference level. Normalized: 0 dB
    // sits at Norm Ref Pos (0% bottom, 100% top).
    const div = (G.y1 - G.y0) / 10;
    const y = view.normalized
      ? G.y0 + ((100 - view.refPosPct) / 100) * (G.y1 - G.y0) - (db / 10) * div
      : G.y0 + ((view.refDbm - db) / 10) * div;
    return Math.min(G.y1, Math.max(G.y0, y));
  }
  const xFor = (hz) => G.x0 + ((hz - view.startHz) / (view.stopHz - view.startHz)) * (G.x1 - G.x0);

  function renderStatus() {
    status.top.textContent = view.normalized
      ? `Norm Ref 0.00 dB @ ${view.refPosPct}%   10 dB/div   (dB)`
      : `Ref ${view.refDbm.toFixed(2)} dBm   10 dB/div`;
    status.bottom.textContent = `Start ${fmtMHz(view.startHz)}`;
    status.bottomR.textContent = `Stop ${fmtMHz(view.stopHz)}`;
    // the 0 dB normalization reference, shown only while Normalize is on
    refLine.setAttribute('visibility', view.normalized ? 'visible' : 'hidden');
    if (view.normalized) {
      refLine.setAttribute('y1', yFor(0));
      refLine.setAttribute('y2', yFor(0));
    }
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let pace = 1;
  let currentMenu = { title: '', items: [] };

  const api = {
    svg,
    setPace(p) {
      pace = p;
    },

    currentMenu: () => ({ ...currentMenu, items: currentMenu.items.map((i) => ({ ...i })) }),

    /** Light up a key the way a finger would press it. */
    async press(id, holdMs = 420) {
      const node = keyNodes[id];
      if (!node) throw new Error(`No key "${id}" on the panel`);
      node.classList.add('pressed');
      await sleep(holdMs * pace);
      node.classList.remove('pressed');
      node.classList.add('was-pressed');
      setTimeout(() => node.classList.remove('was-pressed'), 1400);
      await sleep(160 * pace);
    },

    async turnKnob(clicks) {
      const node = keyNodes.knob;
      node.classList.add('pressed');
      const steps = Math.min(Math.abs(clicks), 12);
      for (let i = 0; i < steps; i++) {
        knobAngle += Math.sign(clicks) * 20;
        node.querySelector('.knob-dial').setAttribute('transform', `rotate(${knobAngle})`);
        await sleep(90 * pace);
      }
      node.classList.remove('pressed');
      await sleep(120 * pace);
    },

    setMenu(title, items = []) {
      // a copy of its own: values entered on this menu are kept here (see setMenuValue),
      // and must not write through into the shared menu definitions
      currentMenu = { title, items: items.map((i) => ({ ...i })) };
      menuTitleText.querySelector('tspan').textContent = title;
      menuItems.forEach((m, i) => {
        const item = items[i] ?? {};
        m.label.textContent = item.label ?? '';
        m.value.textContent = item.value ?? '';
        m.box.setAttribute('fill', item.active ? '#1d4f91' : '#16202c');
        m.box.setAttribute('stroke', '#33475e'); // a new menu starts with nothing picked
      });
    },

    /** Highlight the menu item behind softkey n (1-7). */
    selectSoft(n) {
      menuItems.forEach((m, i) => m.box.setAttribute('stroke', i === n - 1 ? '#3fa7ff' : '#33475e'));
    },

    setMenuValue(n, value, active) {
      const m = menuItems[n - 1];
      // remembered as well as drawn: entering the next number leaves this menu and comes back
      // to it, and it has to come back showing what was set, not its defaults
      const item = (currentMenu.items[n - 1] ??= {});
      if (value !== undefined) {
        m.value.textContent = value;
        item.value = value;
      }
      if (active !== undefined) {
        m.box.setAttribute('fill', active ? '#1d4f91' : '#16202c');
        item.active = active;
      }
    },

    setEntry(label, value) {
      if (label === null) {
        entry.setAttribute('visibility', 'hidden');
        return;
      }
      entry.setAttribute('visibility', 'visible');
      entryLabel.textContent = label;
      entryValue.textContent = value;
    },

    setView(patch) {
      view = { ...view, ...patch };
      renderStatus();
    },

    setTg(on, levelDbm = -20) {
      status.tg.textContent = on ? `TG ${levelDbm.toFixed(0)} dBm` : '';
      keyNodes.tg.classList.toggle('lit', !!on);
    },

    setTrace(points, { startHz, stopHz, normalized } = {}) {
      if (startHz !== undefined) view = { ...view, startHz, stopHz, normalized: !!normalized };
      renderStatus();
      if (!points?.length) {
        tracePath.setAttribute('points', '');
        return;
      }
      const n = points.length - 1;
      tracePath.setAttribute(
        'points',
        points.map((v, i) => `${(G.x0 + ((G.x1 - G.x0) * i) / n).toFixed(1)},${yFor(v).toFixed(1)}`).join(' ')
      );
    },

    /** Shade frequency bands on the screen: [{ lo, hi }] in MHz. */
    setBands(bands = []) {
      bandLayer.replaceChildren();
      for (const b of bands) {
        const x0 = Math.max(G.x0, xFor(b.lo * 1e6));
        const x1 = Math.min(G.x1, xFor(b.hi * 1e6));
        if (x1 > x0) el('rect', { x: x0, y: G.y0, width: Math.max(2, x1 - x0), height: G.y1 - G.y0, fill: '#3fa7ff', opacity: 0.13 }, bandLayer);
      }
    },

    setMarker(hz, db, unit = 'dB') {
      markerLayer.replaceChildren();
      if (hz === null || hz === undefined) return;
      const x = xFor(hz);
      const y = yFor(db);
      el('path', { d: `M${x} ${y - 2} l-7 -12 h14 z`, fill: '#3fe08c' }, markerLayer);
      text(markerLayer, x, y - 18, '1', { 'font-size': 11, fill: '#3fe08c', 'font-weight': 700 });
      const t = el('text', { x: G.x0 + 8, y: G.y0 + 18, fill: '#3fe08c', 'font-size': 13, 'font-family': 'ui-monospace, Menlo, Consolas, monospace' }, markerLayer);
      t.textContent = `Mkr1 ${fmtMHz(hz)}`;
      const t2 = el('text', { x: G.x0 + 8, y: G.y0 + 36, fill: '#3fe08c', 'font-size': 15, 'font-weight': 700, 'font-family': 'ui-monospace, Menlo, Consolas, monospace' }, markerLayer);
      t2.textContent = `${db >= 0 ? ' ' : ''}${db.toFixed(2)} ${unit}`;
    },

    /** 'none' | 'jumper' | 'jumper-atten' | 'dut' | 'bridge-open' | 'bridge-load' | 'bridge-cable' | 'bridge-dipole' | 'bridge-helical[:tube|stl|ts|dome|radome]' | 'bridge-ant:<passive|active>:<style>:<name>' | 'bridge-chain-open' | 'bridge-chain-load' | 'bridge-atten' | 'leads-barrel' | 'dist:<unit>[:<gen port>:<rf port>[:<mode>:<gen name>:<rf name>]]' */
    setConnection(kind) {
      const show = (node, on) => node.setAttribute('visibility', on ? 'visible' : 'hidden');
      // the bridge and what hangs off it need room below the analyzer
      const isDist = kind === 'leads-barrel' || kind.startsWith('dist:');
      const isAnt = kind.startsWith('bridge-ant:') || kind.startsWith('bridge-chain');
      const isFilter = kind === 'nleads-barrel' || kind.startsWith('nleads-filter') || kind.startsWith('bridge-filter');
      svg.setAttribute('viewBox', isDist || isAnt || kind === 'bridge-dipole' || kind.startsWith('bridge-filter') || kind.startsWith('bridge-helical') ? '0 0 1420 1090' : kind.startsWith('bridge') || isFilter ? '0 0 1420 1015' : '0 0 1420 860');
      show(filterLayer, isFilter);
      if (isFilter) drawFilter(kind);
      else filterLayer.replaceChildren();
      show(antLayer, isAnt);
      if (isAnt) drawAnt(kind);
      else antLayer.replaceChildren();
      show(distLayer, isDist);
      if (isDist) drawDist(kind);
      show(jumper, kind === 'jumper');
      show(atten, kind === 'jumper-atten');
      show(dut, kind === 'dut');
      show(bridge, kind.startsWith('bridge'));
      show(load, kind === 'bridge-load');
      show(attLoad, kind === 'bridge-atten');
      show(cableLoad, kind === 'bridge-cable');
      show(dipole, kind === 'bridge-dipole');
      show(helical, kind.startsWith('bridge-helical'));
      // 'bridge-helical:dome' and so on pick the model's drawing
      // (only while a helical is up: a child set visible shows even inside a hidden group)
      const style = kind.startsWith('bridge-helical') ? kind.split(':')[1] ?? 'tube' : null;
      for (const [name, g] of Object.entries(helicalStyles)) show(g, name === style);
    },

    /** Pulse the connectors a person has to touch. */
    attention(portIds = []) {
      for (const [id, node] of Object.entries(ports)) node.classList.toggle('attention', portIds.includes(id));
    },
  };

  api.setMenu('', []);
  renderStatus();
  return api;
}
