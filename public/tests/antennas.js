// LPDA and omni antennas, model by model, through the VB1032 bridge.
//
// Every model is judged on its average VSWR across its own rated range. Limits
// come from the makers' sheets where they give one; most don't, and use the
// common 2:1:
//   Wisycom ADB2/ADN2   < 1.5 across 430–960 MHz and < 1.9 across 430–1160 MHz
//   Wisycom ADB3/ADN3   < 1.9 across 430–1260 MHz
//   Shure UA860SWB      < 2:1 (470–1100 MHz);  UA860V < 2:1 (174–216 MHz)
//   Wisycom LBP/LNP     SWR < 1.2 on the booster's input/output
//
// Active antennas take 12 V up the coax from a bias tee, with a Mini-Circuits
// BLK-222+ DC block between it and the bridge: the bridge and the analyzer must
// never see DC. Calibrating with the block and the tee in place puts 0 dB at
// the tee's antenna port, so their loss drops out of the reading. Where a booster
// has a bypass (Wisycom LBNA2, LFA, ADFA; Sennheiser AD 3700, A 3700) it is
// measured in bypass, so the sweep sees the antenna itself; the UA874, LBP/LNP
// and ABN00-32 have none, so what the bridge sees is the booster's output.
//
// Left out: anything the DSA815 can't reach (it stops at 1.5 GHz): Shure
// PA805DB-RSMA and PA805Z2-RSMA (2.4/5 GHz), UA874Z17 and Z18, Sennheiser ADP
// UHF 1200–1800 MHz.

import { createVswrTest, fmtVswr } from './vswr.js';

const SPAN = { startHz: 100e6, stopHz: 1300e6 };
const CAL_BANDS = [{ id: 'all', name: 'Every antenna 130–1300', lo: 130, hi: 1300 }];
const STD = { vswr: 2.0, basis: 'standard 2:1 limit' };

/**
 * One model: `name` is what the drawing is labelled with, `style` which drawing.
 * Wisycom makes most models with either connector under two names (LBP has BNC,
 * LNP has N); those are one entry, with `conn` naming which is which.
 */
const ant = (id, name, lo, hi, style, extra = {}) => ({ id, name, label: `${name} · ${lo}–${hi} MHz`, lo, hi, style, limit: STD, conn: 'BNC', ...extra });

// --- the models -------------------------------------------------------------

/** Passive LPDAs. The S8090 has no published drawing; it is drawn on the A 2003-UHF's board. */
export const PASSIVE_LPDAS = [
  ant('pws-s8090', 'PWS S8090', 460, 900, 'pws-fin'),
  ant('shure-pa805swb', 'Shure PA805SWB', 470, 952, 'shure-fin'),
  ant('shure-pa805x', 'Shure PA805X', 944, 952, 'shure-fin-small'),
  ant('sennheiser-adp-uhf', 'Sennheiser ADP UHF', 470, 1075, 'senn-adp'),
  ant('sennheiser-a2003-uhf', 'Sennheiser A 2003-UHF', 450, 960, 'senn-a2003'),
  ant('wisycom-lbn2', 'Wisycom LBN2 / LNN2', 420, 1300, 'wisy-fin', { conn: { BNC: 'LBN2', N: 'LNN2' } }),
];

const UA874 = { setting: 'Slide the <b>gain switch</b> under the amplifier box to <b>0 dB</b>. The <b>0 dB</b> light comes on once the bias tee is powered.' };
const SENN_BYPASS = { setting: 'Turn the <b>amplification selector</b> on the booster to <b>bypass</b>. Its light shows <b>red</b> once the bias tee is powered.' };
const LBNA2 = { setting: 'Once powered: press <b>MENU/SAVE</b>, press <b>−</b> until the display shows <b>bP</b> (bypass), then press <b>MENU/SAVE</b> again. The light turns <b>yellow</b>.' };
const WISY_MENU = { setting: 'Once powered: in the menu, set <b>Gain</b> to <b>Bypass</b> and save it (hold <b>MENU/SAVE</b> for 2 seconds). The light turns <b>orange</b>.' };
const LBP = {
  setting: 'No switches: its booster runs whenever it is powered.',
  limit: { vswr: 1.2, basis: "Wisycom's booster SWR 1.2:1" },
};

/**
 * Active LPDAs. LBP/LNP -X and -W only give a top frequency; they are judged from
 * 435 MHz, where the -L starts.
 */
export const ACTIVE_LPDAS = [
  ant('shure-ua874us', 'Shure UA874US', 470, 698, 'ua874', UA874),
  ant('shure-ua874e', 'Shure UA874E', 470, 790, 'ua874', UA874),
  ant('shure-ua874wb', 'Shure UA874WB', 470, 900, 'ua874', UA874),
  ant('shure-ua874x', 'Shure UA874X', 925, 952, 'ua874-small', UA874),
  ant('shure-ua874xa', 'Shure UA874XA', 902, 960, 'ua874-small', UA874),
  ant('shure-ua874z16', 'Shure UA874Z16', 1240, 1260, 'ua874-small', UA874),
  ant('shure-ua874v', 'Shure UA874V', 174, 216, 'ua874v', UA874),
  ant('sennheiser-ad3700', 'Sennheiser AD 3700', 470, 866, 'ad3700', SENN_BYPASS),
  ...[['L', 435, 700], ['H', 566, 800], ['X', 435, 960], ['W', 435, 1300]].map(([band, lo, hi]) =>
    ant(`wisycom-lbp-${band.toLowerCase()}`, `Wisycom LBP-${band} / LNP-${band}`, lo, hi, 'lbp', { ...LBP, conn: { BNC: `LBP-${band}`, N: `LNP-${band}` } })
  ),
  ant('wisycom-lbna2', 'Wisycom LBNA2 / LNNA2', 420, 1300, 'lbna2', { ...LBNA2, conn: { BNC: 'LBNA2', N: 'LNNA2' } }),
  ant('wisycom-lfa', 'Wisycom LFA-B / LFA-N', 410, 1300, 'lfa', { ...WISY_MENU, conn: { BNC: 'LFA-B', N: 'LFA-N' } }),
];

// Wisycom groundplane elements: the code is on each element and sets the range.
// [code, lo, hi, element length mm], from the AGN00/ABN00-32 sheet.
const RX_ELEMENTS = [
  ['B0+', 450, 530, 130], ['B1', 470, 550, 125], ['B1+', 470, 566, 125], ['B2', 520, 590, 112], ['B2A', 500, 600, 112],
  ['B2+', 518, 606, 112], ['B3', 560, 660, 99], ['B3+', 558, 678, 98], ['B4', 630, 730, 89], ['B4+', 630, 750, 88],
  ['B5', 700, 800, 78], ['B5+', 700, 822, 75], ['B6', 770, 870, 70], ['N1', 450, 570, 125], ['N2', 550, 680, 98], ['N3', 660, 800, 80],
];
const TX_ELEMENTS = [
  ['1', 380, 430, 162.5], ['2', 405, 460, 151], ['12', 410, 480, 144], ['3', 435, 490, 139], ['4', 470, 530, 127.5],
  ['5', 502, 566, 119], ['14', 540, 620, 108.5], ['6', 542, 610, 108.5], ['7', 582, 654, 100.5], ['8', 598, 662, 95.5],
  ['13', 610, 690, 94], ['9', 630, 710, 92], ['10', 686, 774, 84], ['11', 822, 926, 67],
  ['V1', 135, 151, 485], ['V2', 140, 150, 450], ['V3', 150, 160, 437], ['V4', 152, 165, 430], ['V5', 160, 170, 415],
  ['V6', 163, 180, 392], ['V7', 172, 195, 373], ['V8', 190, 210, 345], ['V9', 203, 227, 315], ['V10', 221, 249, 288],
];
const groundplane = (model, style, elements, extra = {}) =>
  elements.map(([code, lo, hi, len]) =>
    ant(`wisycom-${model.toLowerCase()}-${code.toLowerCase().replace('+', 'plus')}`, `Wisycom ${model} · element ${code}`, lo, hi, `${style}@${len}`, { conn: 'N', element: code, ...extra })
  );

/** Passive omnis. */
export const PASSIVE_OMNIS = [
  ant('sennheiser-a1031-u', 'Sennheiser A 1031-U', 430, 960, 'a1031'),
  ant('shure-ua860swb', 'Shure UA860SWB', 470, 1100, 'ua860swb', { limit: { vswr: 2.0, basis: "Shure's 2:1 rating" } }),
  ant('shure-ua860v', 'Shure UA860V', 174, 216, 'ua860v', {
    limit: { vswr: 2.0, basis: "Shure's 2:1 rating" },
    mount: 'Screw the <b>UA8 174–216 MHz</b> whip into the top plate, and keep the antenna <b>upright</b> with the <b>ground plate level</b>.',
  }),
  ant('wisycom-adb2', 'Wisycom ADB2 / ADN2', 430, 1160, 'adb', {
    conn: { BNC: 'ADB2', N: 'ADN2' },
    // two ratings: tighter up to 960 MHz
    bands: [{ lo: 430, hi: 960, limit: { vswr: 1.5, basis: "Wisycom's 1.5:1 rating" } }, { lo: 430, hi: 1160, limit: { vswr: 1.9, basis: "Wisycom's 1.9:1 rating" } }],
  }),
  ant('wisycom-adb3', 'Wisycom ADB3 / ADN3', 430, 1260, 'adb', { conn: { BNC: 'ADB3', N: 'ADN3' }, limit: { vswr: 1.9, basis: "Wisycom's 1.9:1 rating" } }),
  ...groundplane('AGN00', 'agn', [...RX_ELEMENTS, ...TX_ELEMENTS], {
    mount: 'All four elements screwed in, each with the code you picked. Stand it <b>upright</b>, rod up.',
  }),
];

/** Active omnis. */
export const ACTIVE_OMNIS = [
  ant('sennheiser-a3700', 'Sennheiser A 3700', 470, 866, 'a3700', SENN_BYPASS),
  ant('wisycom-adfa', 'Wisycom ADFA-B / ADFA-N', 430, 1160, 'adfa', { ...WISY_MENU, conn: { BNC: 'ADFA-B', N: 'ADFA-N' } }),
  ...groundplane('ABN00-32', 'abn', RX_ELEMENTS, {
    setting: 'No switches: its booster runs whenever it is powered.',
    mount: 'All four elements screwed in, each with the code you picked. Stand it <b>upright</b>, rod up.',
  }),
];

// --- shared wording ----------------------------------------------------------

const modelOf = (list, form) => list.find((a) => a.id === form.model) ?? list[0];

const N_ADAPTOR = 'fit an <b>N-to-BNC adaptor</b> on the antenna, then the cable';
const connectorNote = (a) =>
  typeof a.conn === 'object'
    ? `The <b>${a.conn.BNC}</b> has a BNC connector. The <b>${a.conn.N}</b> has an N connector: ${N_ADAPTOR}.`
    : a.conn === 'N'
      ? `It has an <b>N connector</b>: ${N_ADAPTOR}.`
      : 'It has a <b>BNC connector</b>.';

function setupFor(list, form, kind) {
  const a = modelOf(list, form);
  const ranges = a.bands ?? [{ lo: a.lo, hi: a.hi, limit: a.limit }];
  const limitsFor = (r) => [
    { max: r.limit.vswr, label: 'Pass', tone: 'ok', note: `Averages within ${fmtVswr(r.limit.vswr)} across ${r.lo}–${r.hi} MHz (${r.limit.basis}).` },
    { max: 3.0, label: 'Marginal', tone: 'warn', note: `Average is over the limit across ${r.lo}–${r.hi} MHz. Measure again with more space around it, then check the connector, the cable and the ${kind === 'omni' ? 'radiator' : 'elements'}.` },
    { max: Infinity, label: 'Fail', tone: 'bad', note: `Average is over 3:1 across ${r.lo}–${r.hi} MHz — a damaged ${kind === 'omni' ? 'radiator' : 'element'}, feed or connector is likely.` },
  ];
  const bands = ranges.map((r, i) => ({
    id: `rated${i}`,
    name: `Rated ${r.lo}–${r.hi}`,
    lo: r.lo,
    hi: r.hi,
    ...(ranges.length > 1 ? { label: `${r.lo}–${r.hi} MHz · rated ${fmtVswr(r.limit.vswr)}`, limits: limitsFor(r) } : {}),
  }));
  return { label: a.label, bands, limits: limitsFor(ranges[0]) };
}

/** Everything shared by the four tests; `active` adds the DC block and bias tee. */
function antennaTest({ id, name, summary, list, kind, active }) {
  const gear = { type: `${active ? 'Active' : 'Passive'} ${kind === 'omni' ? 'Omni' : 'LPDA'}` };
  const hookup = active ? 'active' : 'passive';
  const placing = kind === 'omni'
    ? `Mount it <b>upright</b> on a <b>mic stand</b> at head height, at least <b>1 m clear</b> of the analyzer, walls, metal racks and people.`
    : `Mount it on a <b>mic stand</b> at head height, pointing at open space, with at least <b>1 m clear</b> of the analyzer, walls, metal racks and people.`;
  return createVswrTest({
    id,
    kind: 'antenna',
    group: 'Antenna',
    name,
    summary,
    gear,
    connection: (form) => {
      const a = modelOf(list, form);
      return `bridge-ant:${hookup}:${a.style}:${encodeURIComponent(a.name)}`;
    },
    // the same sweep as the dipole and helical tests: passive ones share one calibration
    span: SPAN,
    calibrateBands: CAL_BANDS,
    sweepText: '100 MHz – 1.3 GHz',
    judgeBy: 'average',
    measureFields: [
      { id: 'model', label: 'Antenna (match the label on it)', type: 'select', options: list.map((a) => [a.id, a.label]) },
      { id: 'cableId', label: 'Serial number', placeholder: 'optional — needed to save to history' },
    ],
    limits: [],
    setupFor: (form) => setupFor(list, form, kind),
    chartFor: (su) => {
      const lo = Math.min(...su.bands.map((b) => b.lo));
      const hi = Math.max(...su.bands.map((b) => b.hi));
      const pad = Math.max(40, (hi - lo) * 0.15);
      return { fMin: Math.max(100, lo - pad), fMax: Math.min(1300, hi + pad) };
    },
    simHint: (su) => ({ limitVswr: su.limits[0].max, band: { lo: Math.min(...su.bands.map((b) => b.lo)), hi: Math.max(...su.bands.map((b) => b.hi)) } }),
    fieldNote: (form) => {
      const a = modelOf(list, form);
      return `<div class="callout-title">This model</div><ul>
        ${a.setting ? `<li>${a.setting}</li>` : ''}
        ${a.mount ? `<li>${a.mount}</li>` : ''}
        <li>${connectorNote(a)}</li>
        <li>Judged across <b>${a.bands ? a.bands.map((b) => `${b.lo}–${b.hi} MHz (${fmtVswr(b.limit.vswr)})`).join(' and ') : `${a.lo}–${a.hi} MHz (${fmtVswr(a.limit.vswr)})`}</b>, ${a.bands ? 'Wisycom\'s ratings' : a.limit.basis}.</li>
      </ul>`;
    },
    ...(active ? ACTIVE_HOOKUP : {}),
    measureIntro: `
      <p>Pick the model that matches the label on the antenna. The drawing changes to show it, so you can check it
      looks like the antenna in front of you. It is judged across its own rated range only. The analyzer averages
      8 sweeps, then turns the tracking generator off for a moment to check off-air signals aren't upsetting the reading.</p>
      ${active
        ? `<p>${kind === 'omni' ? 'Antennas with a bypass (A 3700, ADFA) are' : 'Antennas with a bypass (AD 3700, LBNA2, LFA) are'} measured in bypass, so
          the sweep sees the antenna itself and the light shows power is reaching it. The others have no bypass, so the
          reading is the booster's output: it catches a bad connector, cable or output stage, but not a weak amplifier.</p>`
        : `<p><b>Passive antennas only.</b> The bridge does not allow DC and is rated to +27 dBm. Never connect an
          active (powered) antenna, a bias tee or a powered splitter straight to it; active antennas have their own test.</p>`}`,
    measureAction: active
      ? `
        <ol>
          <li>Check the bias tee's power is <b>unplugged</b>, then take the 50 Ω load off its <b>antenna</b> port.</li>
          <li>${placing}</li>
          <li>Connect it to the bias tee's <b>antenna</b> port (RF+DC) with a <b>short, known-good 50 Ω cable</b> (about 1 m).</li>
          <li>Plug in the bias tee's <b>12 V</b> power, then set the antenna as shown under <b>This model</b>.</li>
          <li>Step back — don't stand near it while it sweeps.</li>
        </ol>`
      : `
        <ol>
          <li>Remove the 50 Ω load from the bridge.</li>
          <li>${placing} <b>Don't leave it on the desk</b> — the bench and the analyzer become part of the antenna.</li>
          <li>Connect it to the bridge's <b>DUT</b> port with a <b>short, known-good 50 Ω cable</b> (about 1 m).</li>
          <li>Step back — don't stand near it while it sweeps.</li>
        </ol>`,
    resultAction: `
      <ol>
        ${active ? '<li><b>Unplug the bias tee\'s power first</b>, then disconnect the antenna.</li>' : '<li>Disconnect the antenna.</li>'}
        <li>Marginal or Fail? Measure it again with more space around it, then inspect the ${kind === 'omni' ? 'radiator' : 'elements'}, the cover and the connector.</li>
        <li>Next antenna: press <b>Test another antenna</b> and pick its model. No need to calibrate again.</li>
      </ol>`,
    footnote: `Judged on the average VSWR across the rated range (every MHz counted equally); the worst point is shown for reference, and the plot shows a little either side for context.${active ? ' The DC block and bias tee are calibrated out.' : ''}`,
  });
}

/** The DC block and bias tee: calibrated with the tee's antenna port open, power off. */
const ACTIVE_HOOKUP = {
  calibrate: {
    standard: 'VB1032 bridge + BLK-222+ DC block + bias tee, antenna port open',
    connection: 'bridge-chain-open',
    hookupCheck: ', and the DC block and bias tee are connected',
    storedNote: 'Stor Ref with the bias tee\'s antenna port open: the DC block and the tee are now part of 0 dB.',
    intro: `
      <p>Active antennas take <b>12 V</b> up the coax from a <b>bias tee</b>. The <b>DC block</b> between the bias tee
      and the bridge keeps that 12 V out of the bridge and the analyzer, which must never see DC.</p>
      <p>Calibrating with the DC block and bias tee already in place, and the bias tee's antenna port open, makes
      that port <b>0 dB</b>: their loss drops out, and the reading is the antenna's alone.</p>
      <p>Sweep: <b>100 MHz – 1.3 GHz</b>, tracking generator at <b>-20 dBm</b>.</p>`,
    action: `
      <ol>
        <li>Make sure the analyzer has been <b>on for 30 minutes</b>.</li>
        <li>Fit the <b>VB1032 VSWR bridge</b> with the two N-N adaptors:
          bridge <b>IN</b> to <b>GEN OUTPUT</b>, bridge <b>OUT</b> to <b>RF INPUT</b>.</li>
        <li>Fit an <b>N-to-BNC adaptor</b> on the bridge's <b>DUT</b> port, and push the <b>Mini-Circuits BLK-222+</b> DC block's
          male end onto it. Use the BLK-222+, not the BLK-222-75+: that one is 75 Ω and would read as a bad match itself.</li>
        <li>Connect the DC block to the bias tee's <b>receiver</b> port (RF only) with a short BNC cable.</li>
        <li>Leave the bias tee's <b>antenna</b> port (RF+DC) <b>open</b>, and its power <b>unplugged</b>.</li>
      </ol>`,
  },
  loadConnection: 'bridge-chain-load',
  loadIntro: `
    <p>A good 50 Ω load on the bias tee's antenna port should reflect almost nothing. This proves the bridge, DC block,
    bias tee and load are all right before you judge an antenna with them. Expect a reading under <b>1.3</b>.</p>`,
  loadAction: `
    <ol>
      <li>Push the <b>50 Ω BNC load</b> onto the bias tee's <b>antenna</b> port (RF+DC).</li>
      <li>Keep the bias tee's power <b>unplugged</b>: 12 V into a load only heats it.</li>
    </ol>`,
  loadAdvice: 'Try a different 50 Ω BNC load and make sure every BNC is locked,',
};

export const passiveLpdaVswr = antennaTest({
  id: 'antenna-lpda-vswr',
  name: 'Passive LPDA Antenna VSWR',
  summary: 'PWS, Shure, Sennheiser and Wisycom LPDAs, each judged across its own rated range, through the VB1032.',
  list: PASSIVE_LPDAS,
  kind: 'lpda',
});

export const activeLpdaVswr = antennaTest({
  id: 'antenna-active-lpda-vswr',
  name: 'Active LPDA Antenna VSWR',
  summary: 'Powered LPDAs (UA874, AD 3700, LBP, LBNA2, LFA) through a DC block and bias tee.',
  list: ACTIVE_LPDAS,
  kind: 'lpda',
  active: true,
});

export const passiveOmniVswr = antennaTest({
  id: 'antenna-omni-vswr',
  name: 'Passive Omni Antenna VSWR',
  summary: 'Sennheiser, Shure and Wisycom omnis, each judged across its own rated range, through the VB1032.',
  list: PASSIVE_OMNIS,
  kind: 'omni',
});

export const activeOmniVswr = antennaTest({
  id: 'antenna-active-omni-vswr',
  name: 'Active Omni Antenna VSWR',
  summary: 'Powered omnis (A 3700, ADFA, ABN00-32) through a DC block and bias tee.',
  list: ACTIVE_OMNIS,
  kind: 'omni',
  active: true,
});
