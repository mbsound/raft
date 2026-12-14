// Active antenna distribution, insertion gain through every port once: Wisycom
// SPL2216, SPL2208, MAT244, MAT288; Shure UA844+, UA845UWB, AXT630/631/632;
// Sennheiser EW-D ASA, ASA 3000.
//
// All are active, so "insertion loss" is a gain. From the manuals:
//   SPL2216/SPL2208  input → output +5 dB approx, input → cascade +1.5 dB approx,
//                    170–1260 MHz, linearity ±1 dB typical. The overload LED
//                    trips at −20 dBm in (−10 dBm in the quick guide's text).
//   MAT244           8:4 matrix 0 dB, 8:1 and 4:2 7 dB; top frequency by
//                    version: 840 (MAT244), 960 (_X), 1260 MHz (_X1).
//   MAT288           8:4 matrix 0 dB, 8:1 and 2×4:2 6 dB (specification table; its
//                    brief description says 7 dB for 8:1); 150–1160 MHz.
//   UA844+           any input → any output (cascade included) −1 to +1 dB; V 174–216,
//                    SWB 470–960 MHz.
//   UA845UWB         outputs 1–4 −2 to +2 dB, cascade −1 to +1 dB; the band is picked
//                    on the front panel (174–216 or 470–960 MHz).
//   AXT630/631/632   outputs 0 dB at RF Gain 0 dB with the cascade on (−15 to 0 dB);
//                    cascade out −3.5 dB (block diagram; "< 5 dB" insertion loss).
//                    Band Wideband: 470–698, 606–814, 470–787 MHz. Cascade must be On,
//                    not Auto: Auto only opens it when it senses 12 V from the next unit.
//   EW-D ASA         in → every out 0 ± 1 dB, including the link out A; Q-R-S
//                    470–694, T-U-V 694–1075 MHz.
//   ASA 3000         "distribution attenuation +3/−1 dB", taken as +1 dB ±2; 470–870 MHz.
// Left out: anything above the DSA815's 1.5 GHz (UA844+Z17/Z18, UA845UWB bands 4–5,
// EW-D ASA X-Y, the GLXD+FM's 2.4/5.8 GHz) and the 1240–1260 MHz versions (UA844+Z16,
// UA845UWB band 3, EW-D ASA W), which the 150–1160 MHz sweep doesn't reach.
// Some of these put DC on their antenna inputs (and the EW-D ASA on A1–A4); the
// analyzer's ports take up to 50 V DC, so no DC block is needed.
// The MATs go through 8:4 first, where every input reaches every output, so
// that routing covers all the sockets. 8:1 and 4:2 then get two readings each:
// they run through switch positions 8:4 never uses (8:1 goes straight to X
// past the splitters; 4:2 skips the combiner), so a fault there would not show.
//
// The generator runs at −30 dBm, well under the SPL's overload threshold. The
// two test leads are normalized joined by a BNC barrel, so both cancel out.
// Every unit is swept 150–1160 MHz. The verdict stops at 960 MHz, the top of the
// US STL band the shop works in, and stays inside the unit's own rated range:
// average gain within ±1.5 dB of the rating passes, ±2.5 dB is Check (±2 and ±3 for the
// ASA 3000 and UA845UWB, whose makers allow that much). Above 960
// MHz the gain is reported but does not count. A port more than 1 dB off the
// unit's other ports is also a Check: one weak output on a splitter matters even
// when it's inside the limit.
//
// Isolation (its own test, and part of the suite): signal into one output, read at
// its neighbour on the same side, every output in one pair; and input A into side
// B's first output and the reverse (crosstalk). Judged on the worst point across
// the unit's range. Shure rates output isolation at 30 dB typical (UA844+) and
// > 25 dB (UA845UWB); the others give none, so the shop's limits apply to all:
// outputs Pass ≥ 25 dB, Check ≥ 20 dB; crosstalk Pass ≥ 40 dB, Check ≥ 30 dB.
// The makers measure with every other port terminated; here they are open.
//
// The SPL's input buttons get tested too: an input switched off must drop at least
// 20 dB. Bias buttons are not tested: the analyzer measures RF only and its inputs
// ignore DC, so it can't see them. Nor is LOCK: a locked unit reads the same as a
// press that never happened, so a pass would prove nothing.

import {
  mean, escHtml, titleCase, traceAt,
  setupSweep, levelAcrossBands, storeReference,
  bandChart, downloadCsv, analyzerColumns, saveToHistory, savedStatus, fullHistoryLink,
} from './common.js';

const TEST_ID = 'antenna-distribution';
const ISO_ID = 'distribution-isolation';
const SPAN = { startHz: 150e6, stopHz: 1160e6 };
const SWEEP = { id: 'sweep', name: '150–1160', lo: 150, hi: 1160 };
const JUDGED_TOP = 960;
const TG_DBM = -30;
const PASS_DB = 1.5;
const CHECK_DB = 2.5;
const BALANCE_DB = 1.0;
// no figure in the manuals for this; the shop's limit
const INPUT_OFF_DROP_DB = 20;
// isolation, in dB (higher is better): the shop's limits
const ISO_LIMITS = { out: { pass: 25, check: 20 }, xtalk: { pass: 40, check: 30 } };

/** The units, as the shop names them. `top` is the unit's highest rated frequency. */
export const UNITS = [
  { id: 'spl2216', label: 'Wisycom SPL2216 · 16+16 outputs', model: 'SPL2216', family: 'spl', outputs: 16, low: 170, top: 1260 },
  { id: 'spl2208', label: 'Wisycom SPL2208 · 8+8 outputs', model: 'SPL2208', family: 'spl', outputs: 8, low: 170, top: 1260 },
  { id: 'mat244', label: 'Wisycom MAT244 · 150–840 MHz', model: 'MAT244', family: 'mat244', low: 150, top: 840 },
  { id: 'mat244-x', label: 'Wisycom MAT244_X · 150–960 MHz', model: 'MAT244_X', family: 'mat244', low: 150, top: 960 },
  { id: 'mat244-x1', label: 'Wisycom MAT244_X1 · 150–1260 MHz', model: 'MAT244_X1', family: 'mat244', low: 150, top: 1260 },
  { id: 'mat288', label: 'Wisycom MAT288 · 150–1160 MHz', model: 'MAT288', family: 'mat288', low: 150, top: 1160 },
  { id: 'ua844-v', label: 'Shure UA844+V · 174–216 MHz', model: 'UA844+V', family: 'ua844', outputs: 4, low: 174, top: 216 },
  { id: 'ua844-swb', label: 'Shure UA844+SWB · 470–960 MHz', model: 'UA844+SWB', family: 'ua844', outputs: 4, low: 470, top: 960 },
  { id: 'ua845-174', label: 'Shure UA845UWB · band 174–216 MHz', model: 'UA845UWB', family: 'ua845', outputs: 4, low: 174, top: 216 },
  { id: 'ua845-470', label: 'Shure UA845UWB · band 470–960 MHz', model: 'UA845UWB', family: 'ua845', outputs: 4, low: 470, top: 960 },
  { id: 'axt630', label: 'Shure AXT630 · 470–698 MHz', model: 'AXT630', family: 'axt', outputs: 4, low: 470, top: 698 },
  { id: 'axt631', label: 'Shure AXT631 · 606–814 MHz', model: 'AXT631', family: 'axt', outputs: 4, low: 606, top: 814 },
  { id: 'axt632', label: 'Shure AXT632 · 470–787 MHz', model: 'AXT632', family: 'axt', outputs: 4, low: 470, top: 787 },
  { id: 'ewd-asa-qrs', label: 'Sennheiser EW-D ASA (Q-R-S) · 470–694 MHz', model: 'EW-D ASA (Q-R-S)', family: 'ewd', outputs: 4, low: 470, top: 694 },
  { id: 'ewd-asa-tuv', label: 'Sennheiser EW-D ASA (T-U-V) · 694–1075 MHz', model: 'EW-D ASA (T-U-V)', family: 'ewd', outputs: 4, low: 694, top: 1075 },
  { id: 'asa3000', label: 'Sennheiser ASA 3000 · 470–870 MHz', model: 'ASA 3000', family: 'asa3000', outputs: 8, low: 470, top: 870 },
];
const unitOf = (id) => UNITS.find((u) => u.id === id) ?? UNITS[0];
/** What the verdict covers: the unit's rated range, up to 960 MHz. */
const rangeOf = (u) => {
  const lo = Math.max(SWEEP.lo, u.low);
  const hi = Math.min(JUDGED_TOP, u.top);
  return { id: 'judged', name: `${lo}–${hi}`, lo, hi };
};
/** The rest of the sweep the unit is rated for, reported but not judged; null if none. */
const aboveOf = (u) => {
  const hi = Math.min(SWEEP.hi, u.top);
  return hi > JUDGED_TOP ? { lo: JUDGED_TOP, hi } : null;
};

/** The SPL's input buttons: each one switched off in turn. */
function addSplButtons(plan) {
  const inputs = ['1A', '2A', '1B', '2B'];
  let backOn = '';
  for (const name of inputs) {
    const rf = `out-${name[1]}1`;
    plan.push({
      kind: 'input-off', button: `INPUT ${name}`, tag: `${name} OFF`, gen: `in-${name}`, genLabel: `IN ${name}`, rf, rfLabel: `OUT ${name[1]}1`, rated: 5,
      before: `${backOn}Press the <b>ANTENNA INPUT ${name}</b> button <b>off</b> (its light goes out).`,
    });
    backOn = `Press ${name} back <b>on</b>. `;
  }
}

/**
 * Every port once, ordered so the leads move as little as possible: the GEN
 * lead stays on one input while the RF lead walks the outputs. Port ids are
 * what the panel drawing uses ('in-1A', 'out-A3', 'casc-A', 'in-3', 'out-W', 'in-3a', 'out-Wa').
 * `mode` marks a MAT reading taken in another routing, after the 8→4 pass.
 */
export function planFor(u) {
  const plan = [];
  const add = (gen, genLabel, rf, rfLabel, rated, kind = 'out', mode = null) => plan.push({ gen, genLabel, rf, rfLabel, rated, kind, mode });
  if (u.family === 'spl') {
    for (const side of ['A', 'B']) {
      for (let n = 1; n <= u.outputs; n++) add(`in-1${side}`, `IN 1${side}`, `out-${side}${n}`, `OUT ${side}${n}`, 5);
      add(`in-1${side}`, `IN 1${side}`, `casc-${side}`, `CASCADE ${side}`, 1.5, 'cascade');
      add(`in-2${side}`, `IN 2${side}`, `out-${side}1`, `OUT ${side}1`, 5);
    }
    addSplButtons(plan);
  } else if (['ua844', 'ua845', 'axt', 'asa3000', 'ewd'].includes(u.family)) {
    // one input per side feeding its outputs (and cascade, where there is one); the
    // names are as printed on each unit's panel
    const names = {
      ua844: { in: (s) => `ANTENNA ${s}`, out: (s, n) => `RF OUTPUT ${s}${n}`, casc: (s) => `CASCADE ${s}` },
      ua845: { in: (s) => `ANTENNA ${s} IN`, out: (s, n) => `RF OUTPUT ${s}${n}`, casc: (s) => `CASCADE ${s}` },
      axt: { in: (s) => `ANTENNA IN ${s}`, out: (s, n) => `RF OUT ${n}${s}`, casc: (s) => `CASCADE OUT ${s}` },
      asa3000: { in: (s) => `ANT. ${s}`, out: (s, n) => `RF OUT ${s}${n}`, casc: null },
      ewd: { in: (s) => `in ${s}`, out: (s, n) => `${s}${n}`, casc: (s) => (s === 'A' ? 'out A' : null) },
    }[u.family];
    const cascRated = u.family === 'axt' ? -3.5 : 0;
    // two makers give a wider figure than the shop's ±1.5 dB, and a unit inside its own spec must pass:
    // ASA 3000 +3/−1 dB (so +1 ±2), UA845UWB −2 to +2 dB
    const outRated = u.family === 'asa3000' ? 1 : 0;
    const outTol = u.family === 'asa3000' || u.family === 'ua845' ? 2 : undefined;
    for (const side of ['A', 'B']) {
      for (let n = 1; n <= u.outputs; n++) {
        add(`in-${side}`, names.in(side), `out-${side}${n}`, names.out(side, n), outRated);
        if (outTol) plan[plan.length - 1].tol = outTol;
      }
      const casc = names.casc?.(side);
      if (casc) add(`in-${side}`, names.in(side), u.family === 'ewd' ? `out-${side}` : `casc-${side}`, casc, cascRated, 'cascade');
    }
  } else if (u.family === 'mat244') {
    for (const o of ['W', 'X', 'Y', 'Z']) add('in-1', 'IN 1', `out-${o}`, `OUT ${o}`, 0);
    for (let n = 2; n <= 8; n++) add(`in-${n}`, `IN ${n}`, 'out-W', 'OUT W', 0);
    add('in-1', 'IN 1', 'out-X', 'OUT X', 7, 'routing', '8→1');
    add('in-5', 'IN 5', 'out-X', 'OUT X', 7, 'routing', '8→1');
    add('in-1', 'IN 1', 'out-W', 'OUT W', 7, 'routing', '4→2');
    add('in-5', 'IN 5', 'out-Y', 'OUT Y', 7, 'routing', '4→2');
  } else {
    for (const row of ['a', 'b']) {
      for (const o of ['W', 'X', 'Y', 'Z']) add(`in-1${row}`, `IN 1${row}`, `out-${o}${row}`, `OUT ${o}${row}`, 0);
      for (let n = 2; n <= 8; n++) add(`in-${n}${row}`, `IN ${n}${row}`, `out-W${row}`, `OUT W${row}`, 0);
    }
    for (const row of ['a', 'b']) {
      add(`in-1${row}`, `IN 1${row}`, `out-X${row}`, `OUT X${row}`, 6, 'routing', '8→1');
      add(`in-5${row}`, `IN 5${row}`, `out-X${row}`, `OUT X${row}`, 6, 'routing', '8→1');
    }
    for (const row of ['a', 'b']) {
      add(`in-1${row}`, `IN 1${row}`, `out-W${row}`, `OUT W${row}`, 6, 'routing', '2×4→2');
      add(`in-5${row}`, `IN 5${row}`, `out-Y${row}`, `OUT Y${row}`, 6, 'routing', '2×4→2');
    }
  }
  return plan;
}

/**
 * Isolation readings from the gain plan's own sockets and names: outputs in pairs
 * within each side (every output once), then each side's input into the next
 * side's first output.
 */
export function isolationPlanFor(u) {
  const sides = new Map(); // input → its outputs, in plan order
  const seen = new Set();
  for (const p of planFor(u)) {
    if (p.kind !== 'out' || seen.has(p.rf)) continue;
    seen.add(p.rf);
    if (!sides.has(p.gen)) sides.set(p.gen, { gen: p.gen, genLabel: p.genLabel, outs: [] });
    sides.get(p.gen).outs.push({ id: p.rf, label: p.rfLabel });
  }
  const plan = [];
  const groups = [...sides.values()];
  for (const g of groups) {
    for (let i = 0; i + 1 < g.outs.length; i += 2) {
      plan.push({ kind: 'iso', pair: 'out', gen: g.outs[i].id, genLabel: g.outs[i].label, rf: g.outs[i + 1].id, rfLabel: g.outs[i + 1].label });
    }
  }
  if (groups.length > 1) {
    groups.forEach((g, i) => {
      const other = groups[(i + 1) % groups.length];
      plan.push({ kind: 'iso', pair: 'xtalk', gen: g.gen, genLabel: g.genLabel, rf: other.outs[0].id, rfLabel: other.outs[0].label });
    });
  }
  return plan;
}

/**
 * The readings a test takes: gain ports, then isolation, then the SPL's buttons last.
 * A MAT's readings in another routing (`mode`) come after isolation, so isolation is
 * measured in 8→4 like the Isolation test on its own, and the routing changes only once.
 */
function readingsFor(u, include) {
  const gain = include.gain ? planFor(u) : [];
  const ports = gain.filter((p) => !p.button);
  return [
    ...ports.filter((p) => !p.mode),
    ...(include.isolation ? isolationPlanFor(u) : []),
    ...ports.filter((p) => p.mode),
    ...gain.filter((p) => p.button),
  ];
}

const isoVerdict = (p, worstDb) => {
  const lim = ISO_LIMITS[p.pair];
  return worstDb >= lim.pass ? VERDICTS[0] : worstDb >= lim.check ? VERDICTS[1] : VERDICTS[2];
};
const isoName = (p) => (p.pair === 'out' ? `${p.genLabel} ↔ ${p.rfLabel}` : `${p.genLabel} → ${p.rfLabel}`);

/** Isolation across the judged range: the worst (lowest) point and the average. */
function analyzeIsolation(trace, range) {
  const pts = [];
  for (let f = range.lo; f <= range.hi; f++) pts.push({ mhz: f, db: -traceAt(trace, f) });
  const worst = pts.reduce((a, b) => (b.db < a.db ? b : a));
  return { worst, average: mean(pts.map((x) => x.db)) };
}

function summarizeIso(iso) {
  const verdict = iso.map((r) => r.verdict).reduce(worse, VERDICTS[0]);
  const count = (label) => iso.filter((r) => r.verdict.label === label).length;
  const worst = iso.reduce((a, b) => (b.worst.db < a.worst.db ? b : a));
  return { verdict, pass: count('Pass'), check: count('Check'), fail: count('Fail'), worst };
}

// a value that rounds to zero shows as +0.0, never −0.0
const sign = (db) => (db >= 0 || Math.abs(db) < 0.05 ? '+' : '−');
const fmtGain = (db) => `${sign(db)}${Math.abs(db).toFixed(1)} dB`;
const fmtDev = (db) => `${sign(db)}${Math.abs(db).toFixed(1)}`;

const VERDICTS = [
  { max: PASS_DB, label: 'Pass', tone: 'ok' },
  { max: CHECK_DB, label: 'Check', tone: 'warn' },
  { max: Infinity, label: 'Fail', tone: 'bad' },
];
const RANK = { Pass: 0, Check: 1, Fail: 2 };
/** `tol`: the ± that passes, when the maker's own is wider than the shop's (Check is always 1 dB more). */
const verdictFor = (dev, tol = PASS_DB) => VERDICTS.find((v) => Math.abs(dev) <= v.max + (tol - PASS_DB));
const tolOf = (ports) => Math.max(PASS_DB, ...ports.map((p) => p.tol ?? PASS_DB));
const worse = (a, b) => (RANK[b.label] > RANK[a.label] ? b : a);

/** Gain across the judged range of one port's normalized sweep. */
function analyzePort(trace, range, above) {
  const pts = [];
  for (let f = range.lo; f <= range.hi; f++) pts.push({ mhz: f, db: traceAt(trace, f) });
  const lowest = pts.reduce((a, b) => (b.db < a.db ? b : a));
  const highest = pts.reduce((a, b) => (b.db > a.db ? b : a));
  let aboveAverage = null;
  if (above) {
    const up = [];
    for (let f = above.lo + 1; f <= above.hi; f++) up.push(traceAt(trace, f));
    aboveAverage = mean(up);
  }
  return { average: mean(pts.map((p) => p.db)), lowest, highest, flatness: highest.db - lowest.db, aboveAverage };
}

/** The unit's verdict from its ports, including the balance check across outputs. */
export function summarize(u, ports, buttons = []) {
  const outs = ports.filter((p) => p.kind === 'out' && !p.skipped);
  const sorted = outs.map((p) => p.average).sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  for (const p of ports) {
    p.offBalance = p.kind === 'out' && Math.abs(p.average - median) > BALANCE_DB ? p.average - median : null;
    p.verdict = verdictFor(p.dev, p.tol);
    if (p.offBalance !== null && p.verdict.label === 'Pass') p.verdict = VERDICTS[1];
  }
  const verdict = [...ports, ...buttons].map((p) => p.verdict).reduce(worse, VERDICTS[0]);
  const count = (label) => ports.filter((p) => p.verdict.label === label).length;
  const worst = ports.reduce((a, b) => (Math.abs(b.dev) > Math.abs(a.dev) ? b : a));
  return {
    verdict,
    pass: count('Pass'),
    check: count('Check'),
    fail: count('Fail'),
    buttonsFailed: buttons.filter((b) => b.verdict.label !== 'Pass').length,
    outputAverage: outs.length ? mean(outs.map((p) => p.average)) : NaN,
    lowest: outs.reduce((a, b) => (b.average < a.average ? b : a), outs[0]),
    highest: outs.reduce((a, b) => (b.average > a.average ? b : a), outs[0]),
    median,
    worst,
  };
}

const pathName = (p) => `${p.genLabel} → ${p.rfLabel}${p.mode ? ` (${p.mode})` : ''}`;

// --- presentation -----------------------------------------------------------

function summaryRow(m) {
  const s = m.summary;
  return {
    time: m.at.toISOString(),
    serial: m.cableId,
    model: m.unit.model,
    range_mhz: `${m.range.lo}-${m.range.hi}`,
    ports_tested: m.ports.length,
    ports_pass: s.pass,
    ports_check: s.check,
    ports_fail: s.fail,
    buttons_tested: m.buttons.length,
    buttons_failed: s.buttonsFailed,
    output_gain_avg_db: +s.outputAverage.toFixed(2),
    output_gain_low_db: +s.lowest.average.toFixed(2),
    output_gain_low_path: pathName(s.lowest),
    output_gain_high_db: +s.highest.average.toFixed(2),
    output_gain_high_path: pathName(s.highest),
    worst_path: pathName(s.worst),
    worst_vs_rated_db: +s.worst.dev.toFixed(2),
    verdict: s.verdict.label,
    norm_flatness_db: m.normFlatness === undefined ? '' : +m.normFlatness.toFixed(3),
    ...analyzerColumns(m.analyzer),
  };
}

const portRow = Object.assign((p) => ({
  path: pathName(p),
  routing: p.mode ?? '',
  rated_db: p.rated,
  gain_db: +p.average.toFixed(2),
  vs_rated_db: +p.dev.toFixed(2),
  low_db: +p.lowest.db.toFixed(2),
  low_mhz: p.lowest.mhz,
  high_db: +p.highest.db.toFixed(2),
  high_mhz: p.highest.mhz,
  flatness_db: +p.flatness.toFixed(2),
  above_960_db: p.aboveAverage === null ? '' : +p.aboveAverage.toFixed(2),
  off_balance_db: p.offBalance === null ? '' : +p.offBalance.toFixed(2),
  verdict: p.verdict.label,
}), {
  // the columns, so a button's row can line up with the ports'
  shape: { path: 0, routing: 0, rated_db: 0, gain_db: 0, vs_rated_db: 0, low_db: 0, low_mhz: 0, high_db: 0, high_mhz: 0, flatness_db: 0, above_960_db: 0, off_balance_db: 0, verdict: 0 },
});

const buttonRow = (b) => ({
  ...Object.fromEntries(Object.keys(portRow.shape).map((k) => [k, ''])),
  path: `${b.button}: ${b.reading} (should be ${b.expected})`,
  verdict: b.verdict.label,
});

function isoSummaryRow(m) {
  const s = m.isoSummary;
  return {
    time: m.at.toISOString(),
    serial: m.cableId,
    model: m.unit.model,
    range_mhz: `${m.range.lo}-${m.range.hi}`,
    pairs_tested: m.iso.length,
    pairs_pass: s.pass,
    pairs_check: s.check,
    pairs_fail: s.fail,
    worst_isolation_db: +s.worst.worst.db.toFixed(1),
    worst_isolation_mhz: s.worst.worst.mhz,
    worst_pair: isoName(s.worst),
    verdict: s.verdict.label,
    norm_flatness_db: m.normFlatness === undefined ? '' : +m.normFlatness.toFixed(3),
    ...analyzerColumns(m.analyzer),
  };
}

const isoRow = (r) => ({
  pair: isoName(r),
  type: r.pair === 'out' ? 'output to output' : 'A/B crosstalk',
  worst_db: +r.worst.db.toFixed(1),
  worst_mhz: r.worst.mhz,
  average_db: +r.average.toFixed(1),
  pass_at_least_db: ISO_LIMITS[r.pair].pass,
  verdict: r.verdict.label,
});

function isoNote(m) {
  const s = m.isoSummary;
  if (s.verdict.label === 'Pass') return `All ${m.iso.length} pairs keep their signals apart: outputs by at least ${ISO_LIMITS.out.pass} dB${m.iso.some((r) => r.pair === 'xtalk') ? `, A and B by at least ${ISO_LIMITS.xtalk.pass} dB` : ''}.`;
  const parts = [];
  if (s.fail) parts.push(`${s.fail} pair${s.fail === 1 ? '' : 's'} leaking badly`);
  if (s.check) parts.push(`${s.check} pair${s.check === 1 ? '' : 's'} to check`);
  return `${parts.join(', ')}. Re-seat the leads on those sockets and measure again before taking the unit out of service.`;
}

function isoDetails(last) {
  const rows = last.iso
    .map((r) => `<tr><td>${escHtml(isoName(r))}</td><td><b>${r.worst.db.toFixed(1)} dB</b> <small>@ ${r.worst.mhz}</small></td><td>${r.average.toFixed(1)} dB</td><td>${ISO_LIMITS[r.pair].pass} dB</td>
      <td class="${r.verdict.tone === 'ok' ? 'ok-text' : 'bad-text'}">${escHtml(r.verdict.label)}</td></tr>`)
    .join('');
  return `
    <table class="data">
      <thead><tr><th>Isolation</th><th>Worst</th><th>Average</th><th>Pass at</th><th>Verdict</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <button class="btn small" data-action="isolation">Download this unit's isolation as CSV</button>
    <p class="fine">Isolation is how much a signal is blocked between two sockets, judged on its worst point across
    ${last.range.lo}–${last.range.hi} MHz. Outputs pass at ${ISO_LIMITS.out.pass} dB or more (Check from ${ISO_LIMITS.out.check} dB);
    A to B pass at ${ISO_LIMITS.xtalk.pass} dB or more (Check from ${ISO_LIMITS.xtalk.check} dB). The other sockets are left open,
    where the makers terminate them, so a reading can be a little lower than the spec. Readings above about 50 dB are near the
    analyzer's floor and mean "at least that much".</p>`;
}

function verdictNote(m) {
  const s = m.summary;
  const n = m.ports.length;
  if (s.verdict.label === 'Pass') return `All ${n} ports within ±${tolOf(m.ports)} dB of the rated gain, and the outputs agree with each other.${m.buttons.length ? ` The ${m.buttons.length} input buttons work.` : ''}`;
  const parts = [];
  if (s.fail) parts.push(`${s.fail} port${s.fail === 1 ? '' : 's'} more than ±${tolOf(m.ports) + CHECK_DB - PASS_DB} dB off the rated gain`);
  if (s.check) parts.push(`${s.check} port${s.check === 1 ? '' : 's'} to check`);
  if (s.buttonsFailed) parts.push(`${s.buttonsFailed} button${s.buttonsFailed === 1 ? '' : 's'} not working`);
  return `${parts.join(', ')}. See the tables below; re-seat the leads and measure again before taking the unit out of service.`;
}

function renderResult(state, history) {
  const last = state.last;
  if (!last) return '';
  const gain = last.ports.length ? renderGain(last) : null;
  const iso = last.iso.length ? isoDetails(last) : '';
  const hist = history
    .slice()
    .reverse()
    .map((h) => `<tr><td>${escHtml(h.unit.model)}</td><td>${escHtml(h.cableId || '—')}</td>
      ${h.ports.length ? `<td><b>${fmtGain(h.summary.outputAverage)}</b></td>` : ''}${h.iso.length ? `<td><b>${h.isoSummary.worst.worst.db.toFixed(1)} dB</b></td>` : ''}
      <td>${escHtml(h.verdict.label)}</td><td>${h.at.toLocaleTimeString()}</td></tr>`)
    .join('');
  const tail = `
    ${history.length
      ? `<details class="history" ${history.length > 1 ? 'open' : ''}><summary>${titleCase('Units tested this session')} (${history.length})</summary>
          <table class="data"><thead><tr><th>Model</th><th>Serial</th>${last.ports.length ? '<th>Output gain</th>' : ''}${last.iso.length ? '<th>Worst isolation</th>' : ''}<th>Verdict</th><th>Time</th></tr></thead><tbody>${hist}</tbody></table>
          <button class="btn small" data-action="csv">Download session CSV</button></details>`
      : ''}
    ${last.ports.length ? fullHistoryLink(TEST_ID) : ''}${last.iso.length ? fullHistoryLink(ISO_ID) : ''}`;

  if (gain && !iso) return { hero: gain.hero, details: gain.details + tail };
  const isoHero = (label) => `
    <div class="result-hero">
      <div class="result-label">${label} · ${escHtml(last.unit.model)}${last.cableId ? ` · ${escHtml(last.cableId)}` : ''}</div>
      <div class="result-value">${last.isoSummary.worst.worst.db.toFixed(1)}<span> dB</span></div>
      <div class="result-sub">worst isolation, ${escHtml(isoName(last.isoSummary.worst))} at ${last.isoSummary.worst.worst.mhz} MHz · ${last.iso.length} pairs</div>
      <div class="verdict verdict-${last.isoSummary.verdict.tone}">${escHtml(last.isoSummary.verdict.label)}</div>
      <div class="result-sub">${escHtml(isoNote(last))}</div>
    </div>`;
  if (!gain) return { hero: isoHero('Isolation') + savedStatus(last), details: iso + tail };
  // the suite: one verdict for the unit, then each part
  const v = last.verdict;
  const hero = `
    <div class="result-hero">
      <div class="result-label">Antenna Distribution Check · ${escHtml(last.unit.model)}${last.cableId ? ` · ${escHtml(last.cableId)}` : ''}</div>
      <div class="verdict verdict-${v.tone}" style="font-size:1.6em">${escHtml(v.label)}</div>
      <div class="result-sub"><b>Gain:</b> ${escHtml(last.summary.verdict.label)} — average ${fmtGain(last.summary.outputAverage)} over ${last.ports.filter((p) => p.kind === 'out').length} outputs</div>
      <div class="result-sub"><b>Isolation:</b> ${escHtml(last.isoSummary.verdict.label)} — worst ${last.isoSummary.worst.worst.db.toFixed(1)} dB on ${escHtml(isoName(last.isoSummary.worst))}</div>
    </div>
    ${savedStatus(last)}`;
  return { hero, details: `<h3>${titleCase('Gain')}</h3>${gain.hero.replace(savedStatus(last), '')}${gain.details}<h3>${titleCase('Isolation')}</h3>${iso}${tail}` };
}

function renderGain(last) {
  const s = last.summary;
  const v = s.verdict;
  const off = last.ports.filter((p) => p.offBalance !== null);
  const hero = `
    <div class="result-hero">
      <div class="result-label">Output Gain · ${escHtml(last.unit.model)}${last.cableId ? ` · ${escHtml(last.cableId)}` : ''}</div>
      <div class="result-value">${fmtGain(s.outputAverage).replace(' dB', '')}<span> dB</span></div>
      <div class="result-sub">average of ${last.ports.filter((p) => p.kind === 'out').length} input-to-output paths${last.ports.some((p) => p.kind !== 'out') ? ' (the others are in the table)' : ''} · rated ${fmtGain(last.ports.find((p) => p.kind === 'out').rated)} · across ${last.range.lo}–${last.range.hi} MHz</div>
      <div class="result-extremes">
        <span class="best"><b>Lowest</b> ${fmtGain(s.lowest.average)} on ${escHtml(pathName(s.lowest))}</span>
        <span class="worst"><b>Highest</b> ${fmtGain(s.highest.average)} on ${escHtml(pathName(s.highest))}</span>
      </div>
      <div class="verdict verdict-${v.tone}">${escHtml(v.label)}</div>
      <div class="result-sub">${escHtml(verdictNote(last))}</div>
    </div>
    ${off.length ? `<div class="alert warn">${off.length === 1 ? 'One output reads' : `${off.length} outputs read`} more than ${BALANCE_DB} dB away from the others: ${escHtml(off.map((p) => `${p.rfLabel} (${fmtDev(p.offBalance)} dB)`).join(', '))}. Check the connector on ${off.length === 1 ? 'it' : 'each'}.</div>` : ''}
    ${savedStatus(last)}`;

  const w = s.worst;
  const top = Math.max(w.rated + CHECK_DB + 1, Math.ceil(w.highest.db + 0.5));
  const bottom = Math.min(w.rated - CHECK_DB - 1, Math.floor(w.lowest.db - 0.5));
  const hasAbove = last.ports.some((p) => p.aboveAverage !== null);
  const rows = last.ports
    .map((p) => `<tr>
      <td>${escHtml(pathName(p))}</td>
      <td><b>${fmtGain(p.average)}</b></td>
      <td>${fmtDev(p.dev)}${p.offBalance !== null ? ` <small class="bad-text">(${fmtDev(p.offBalance)} vs others)</small>` : ''}</td>
      <td>${p.flatness.toFixed(1)}</td>
      ${hasAbove ? `<td>${p.aboveAverage === null ? '—' : fmtGain(p.aboveAverage)}</td>` : ''}
      <td class="${p.verdict.tone === 'ok' ? 'ok-text' : 'bad-text'}">${escHtml(p.verdict.label)}</td></tr>`)
    .join('');
  const details = `
    ${bandChart({
      value: (f) => Math.max(bottom, Math.min(top, traceAt(w.trace, f))),
      bands: [last.range],
      edges: true,
      fMin: SWEEP.lo,
      fMax: SWEEP.hi,
      yMin: bottom,
      yMax: top,
      yStep: top - bottom > 8 ? 2 : 1,
      yUnit: 'dB',
      lines: [
        { y: w.rated + (w.tol ?? PASS_DB), label: `+${w.tol ?? PASS_DB} dB`, cls: 'limit' },
        { y: w.rated - (w.tol ?? PASS_DB), label: `−${w.tol ?? PASS_DB} dB`, cls: 'limit' },
        { y: w.rated, label: `rated ${fmtGain(w.rated)}` },
      ],
      label: `Gain versus frequency, ${pathName(w)}`,
    })}
    <p class="fine">The plot shows the port furthest from its rating: ${escHtml(pathName(w))}.</p>
    <table class="data">
      <thead><tr><th>Path</th><th>Gain</th><th>vs rated</th><th>Flatness</th>${hasAbove ? '<th>Above 960</th>' : ''}<th>Verdict</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${last.buttons.length
      ? `<table class="data"><thead><tr><th>Button</th><th>Reading</th><th>Should be</th><th>Verdict</th></tr></thead><tbody>${last.buttons
          .map((b) => `<tr><td>${escHtml(b.button)}</td><td><b>${escHtml(b.reading)}</b></td><td>${escHtml(b.expected)}</td><td class="${b.verdict.tone === 'ok' ? 'ok-text' : 'bad-text'}">${escHtml(b.verdict.label)}</td></tr>`)
          .join('')}</tbody></table>`
      : ''}
    <button class="btn small" data-action="ports">Download this unit's ports as CSV</button>
    <p class="fine">Gain is the average across ${last.range.lo}–${last.range.hi} MHz.${hasAbove ? ' Gain above 960 MHz is shown for reference and does not affect the verdict.' : ''} Pass is within ±${tolOf(last.ports)} dB of the
    rated gain, Check within ±${tolOf(last.ports) + CHECK_DB - PASS_DB} dB, and an output more than ${BALANCE_DB} dB off the others is a Check too.
    Flatness is the spread from lowest to highest across the range; the manuals give ±1 dB typical.${last.buttons.length ? ' The antenna bias and LOCK buttons are not part of this test.' : ''}</p>`;
  return { hero, details };
}

// --- instructions -------------------------------------------------------------

function prepareAction(u) {
  const plain = (extra = '') => `
    <ol>
      <li>Power the ${u.model} and switch it on.</li>
      ${extra}
      <li>Disconnect everything else from the back panel.</li>
    </ol>`;
  if (u.family === 'ua844' || u.family === 'ewd' || u.family === 'asa3000') return plain();
  if (u.family === 'ua845') {
    return plain(`<li><b>Pick the band:</b> press and hold <b>SET</b> until the green band light flashes, press <b>SET</b> until the
      <b>${u.low}–${u.top} MHz</b> light is lit, then wait. The band is set when the light stops flashing.</li>`);
  }
  if (u.family === 'axt') {
    return plain(`<li>On the front panel, with the arrows and <b>SET</b>: <b>Band</b> to <b>Wideband</b>, <b>RF Gain</b> to <b>0 dB</b>, and
      <b>Antenna Cascade</b> to <b>On</b>. On Auto the cascade ports stay closed, because the analyzer doesn't send them 12 V.</li>`);
  }
  if (u.family === 'spl') {
    return `
      <ol>
        <li>Power the ${u.model} from its DC adaptor and switch it on.</li>
        <li><b>Unlock</b> it: press and hold the <b>LOCK</b> button until its light goes out.</li>
        <li><b>ANTENNA BIAS:</b> all four buttons <b>off</b> (no yellow light). Never test with bias on.</li>
        <li><b>ANTENNA INPUT:</b> switch on <b>1A, 1B, 2A and 2B</b> (all green).</li>
        <li>Disconnect everything else from the back panel.</li>
      </ol>`;
  }
  return `
    <ol>
      <li>Power the ${u.model} and switch it on.</li>
      <li><b>Unlock</b> it with the lock button (its yellow light goes out).</li>
      <li><b>SETUP › RF Matrix:</b> choose <b>8→4</b>.</li>
      <li>For <b>every input</b>, using the knob: RF <b>AB</b> (on), DC <b>--</b> (no booster power; the square
      button lights green, not blue), and attenuation <b>0 dB</b> on A and B.</li>
      ${u.family === 'mat244' ? `<li>Check the label on the back says <b>${u.top} MHz</b>, to match the model you picked.</li>` : ''}
      <li>Disconnect everything else from the back panel.</li>
    </ol>
    <p>The test starts in 8→4 and tells you when to change the routing near the end.</p>`;
}

function portAction(s) {
  const p = s.plan?.[s.portIdx];
  if (!p) return '';
  const prev = s.plan[s.portIdx - 1];
  const genMoves = !prev || prev.gen !== p.gen;
  const rfMoves = !prev || prev.rf !== p.rf;
  const lines = [];
  if (p.kind === 'iso' && prev?.kind !== 'iso') {
    lines.push('<b>Isolation now:</b> the signal goes into one socket and is read at another. Most of it should be blocked: the reading is how much, so higher is better.');
  }
  if (p.before) lines.push(p.before);
  if (p.mode && (!prev || prev.mode !== p.mode)) {
    const menu = p.mode.replace('→', '->');
    lines.push(`<b>Change the routing:</b> on the unit, <b>SETUP › RF Matrix › ${menu}</b>. Check every input is still RF on, DC off and attenuation 0 dB.`);
  }
  if (genMoves) lines.push(`Connect the <b>GEN lead</b> to <b>${p.genLabel}</b>.`);
  if (rfMoves) lines.push(`${genMoves ? 'Connect' : 'Move'} the <b>RF lead</b> to <b>${p.rfLabel}</b>.`);
  if (!genMoves) lines.push(`The GEN lead stays on ${p.genLabel}.`);
  if (!rfMoves) lines.push(`The RF lead stays on ${p.rfLabel}.`);
  return `<ol>${lines.map((l) => `<li>${l}</li>`).join('')}<li>Make sure both BNCs are locked, then press <b>Measure</b>.</li></ol>`;
}

function portIntro(s) {
  const n = s.plan?.length ?? 0;
  const i = s.portIdx ?? 0;
  const done = (s.recent ?? []).slice(-4).reverse()
    .map((r) => `<tr><td>${escHtml(r.name)}</td><td><b>${escHtml(r.value)}</b></td><td>${escHtml(r.verdict)}</td></tr>`)
    .join('');
  return `
    <p><b>Reading ${Math.min(i + 1, n)} of ${n}</b> on the ${escHtml(s.unitModel ?? '')}. The drawing shows which sockets to use: GEN lead in green, RF lead in orange. Each one takes a few seconds.</p>
    ${done ? `<table class="data"><thead><tr><th>Last measured</th><th>Reading</th><th>Verdict</th></tr></thead><tbody>${done}</tbody></table>` : ''}`;
}

// --- the procedure ---------------------------------------------------------

/**
 * The gain test, the isolation test and the suite that does both are one
 * procedure: the same normalization (so one serves all three), unit and setup,
 * with `include` picking which readings it takes. Each part saves to its own
 * test's history, whichever of the three took it.
 */
function createDistributionTest({ id, name, summary, include, suite = false }) {
  const both = include.gain && include.isolation;
  const sessionRow = (m) => ({
    ...(m.ports.length ? summaryRow(m) : isoSummaryRow(m)),
    ...(both ? { worst_isolation_db: +m.isoSummary.worst.worst.db.toFixed(1), isolation_verdict: m.isoSummary.verdict.label, overall_verdict: m.verdict.label } : {}),
  });
  return {
  id,
  group: 'Distribution',
  name,
  summary,
  suite,
  gear: { type: 'Distribution Amplifier' },
  bands: [SWEEP],
  renderResult,
  actions: {
    csv: (state, history) => downloadCsv(history.map(sessionRow), id),
    ports: (state) => state.last && downloadCsv([...state.last.ports.map(portRow), ...state.last.buttons.map(buttonRow)], `${TEST_ID}-${state.last.unit.model}-ports`),
    isolation: (state) => state.last && downloadCsv(state.last.iso.map(isoRow), `${ISO_ID}-${state.last.unit.model}`),
  },

  steps: [
    {
      id: 'normalize',
      title: 'Normalize the Test Leads',
      intro: `
        <p>Normalizing measures the analyzer, its adaptors and both test leads and calls that <b>0 dB</b>.
        Then the barrel comes out and the unit goes between the leads, so the reading is the unit's own${include.gain ? ' gain' : ''}${both ? ', and' : ''}${include.isolation ? ' isolation' : ''}.</p>
        <p>Sweep: <b>150 MHz – 1160 MHz</b>, tracking generator at <b>${TG_DBM} dBm</b>, low enough not to overload the unit.</p>`,
      action: `
        <ol>
          <li>Make sure the analyzer has been <b>on for 30 minutes</b>.</li>
          <li>Fit the <b>N-to-BNC adaptors</b> on <b>GEN OUTPUT</b> and <b>RF INPUT</b>.</li>
          <li>Connect a <b>BNC test lead</b> to each adaptor. These are the GEN lead and the RF lead.</li>
          <li>Join the two leads' free ends with a <b>BNC female-female barrel</b>.</li>
        </ol>`,
      connection: 'leads-barrel',
      attention: ['gen', 'rf'],
      calibration: { standard: 'Two BNC test leads joined by a barrel', span: SPAN, rbwKHz: 100, attDb: 0, refDbm: -20, tgDbm: TG_DBM, refPosPct: 50, bands: [SWEEP], tolDb: 0.1 },
      button: 'Normalize',
      async run(ctx) {
        const { panel, inst } = ctx;
        // RBW 100 kHz and no input attenuation: a quiet floor even at −30 dBm
        await setupSweep(ctx, { refDbm: -20, rbwKHz: 100, attDb: 0, span: SPAN, bands: [SWEEP], tgDbm: TG_DBM });

        ctx.say('Checking the signal through the leads');
        const raw = await inst.sweep(2);
        panel.setTrace(raw.points, raw);
        const thru = levelAcrossBands(raw, [SWEEP]);
        ctx.log(`Through the leads: ${thru.toFixed(1)} dBm (generator at ${TG_DBM} dBm)`);
        if (thru < TG_DBM - 15) {
          throw new Error(
            `Only ${thru.toFixed(1)} dBm is arriving at RF INPUT. Check both leads are on the adaptors and joined by the barrel, then try again.`
          );
        }

        // 0 dB halfway up the screen, so the unit's gain shows above it
        await storeReference(ctx, { refPosPct: 50 });

        ctx.say('Verifying the normalization is flat');
        const check = await inst.sweep(4);
        panel.setTrace(check.points, check);
        if (!check.normalized) throw new Error('The analyzer reports Normalize is off after storing the reference.');
        let spread = 0;
        for (let f = SWEEP.lo; f <= SWEEP.hi; f++) spread = Math.max(spread, Math.abs(traceAt(check, f)));
        ctx.state.normalizedAt = new Date();
        ctx.state.normFlatness = spread;
        ctx.log(`Normalized: flat within ±${spread.toFixed(2)} dB`, spread > 0.15 ? 'warn' : 'ok');
        if (spread > 0.15) ctx.log('More than ±0.15 dB through the leads. Re-seat the leads and the barrel, then normalize again.', 'warn');
      },
    },

    {
      id: 'unit',
      title: 'Choose the Unit',
      intro: (s) => `
        <p>Normalization is held, so you can test one unit after another, any model.
        ${s.normalizedAt ? `Normalized at ${s.normalizedAt.toLocaleTimeString()}, flat within ±${s.normFlatness.toFixed(2)} dB.` : ''}</p>
        <p>Pick the model printed on the unit. Every port is tested once${both ? ', first for gain, then for isolation' : ''}, and the next step says how many readings that is.</p>`,
      action: `
        <ol>
          <li><b>Take the barrel off</b> the leads and keep it for next time.</li>
          <li>Pick the model, and enter the serial number to keep the result in the history.</li>
        </ol>`,
      fields: [
        { id: 'unit', label: 'Unit (match the label on it)', type: 'select', options: UNITS.map((u) => [u.id, u.label]) },
        { id: 'cableId', label: 'Serial number', placeholder: 'optional — needed to save to history' },
      ],
      connection: (form) => `dist:${unitOf(form.unit).id}`,
      button: 'Next',
      async run(ctx) {
        const u = unitOf(ctx.form.unit);
        Object.assign(ctx.state, {
          unitId: u.id,
          unitModel: u.model,
          cableId: (ctx.form.cableId || '').trim(),
          plan: readingsFor(u, include),
          portIdx: 0,
          ports: [],
          buttons: [],
          iso: [],
          recent: [],
        });
        ctx.say(`${u.model}: ${ctx.state.plan.length} ports to test`);
      },
    },

    {
      id: 'prepare',
      title: 'Prepare the Unit',
      intro: (s) => `<p>Set the ${escHtml(s.unitModel ?? 'unit')} so every port passes signal at its rated gain:
        ${s.plan?.length ?? 0} readings in all${both ? `, ${(s.plan ?? []).filter((p) => p.kind === 'iso').length} of them isolation` : ''}.</p>`,
      action: (s) => prepareAction(unitOf(s.unitId)),
      connection: (form, s) => `dist:${s.unitId ?? unitOf(form.unit).id}`,
      button: 'Start',
    },

    {
      id: 'measure',
      title: 'Measure Each Port',
      intro: portIntro,
      action: portAction,
      connection: (form, s) => {
        const p = s.plan?.[s.portIdx];
        const tag = p?.mode ?? p?.tag;
        // the sockets' own names ride along, so the drawing's caption says what the instructions say
        return p ? `dist:${s.unitId}:${p.gen}:${p.rf}:${tag ?? ''}:${p.genLabel}:${p.rfLabel}` : `dist:${s.unitId}`;
      },
      attention: [],
      button: 'Measure',
      secondary: (s) =>
        s.portIdx > 0
          ? {
              label: 'Back One Port',
              title: 'Measure the previous port again',
              action: (st) => {
                st.portIdx -= 1;
                const p = st.plan[st.portIdx];
                (p.kind === 'iso' ? st.iso : p.button ? st.buttons : st.ports).pop();
                st.recent.pop();
              },
            }
          : null,
      next: (s) => (s.portIdx < s.plan.length ? 'measure' : 'result'),
      async run(ctx) {
        const { panel, inst, state } = ctx;
        const u = unitOf(state.unitId);
        const range = rangeOf(u);
        const p = state.plan[state.portIdx];

        const isOff = p.kind === 'input-off';
        // pretend unit only: an input switched off passes almost nothing, isolation leaks a little
        ctx.inst.hint?.({ gainDb: p.kind === 'iso' ? (p.pair === 'out' ? -32 : -52) : isOff ? p.rated - 50 : p.rated });
        panel.setBands([range]);
        ctx.say(p.button ? `Checking the ${p.button} button` : p.kind === 'iso' ? `Isolation ${isoName(p)}` : `Sweeping ${pathName(p)}`);
        const trace = await inst.sweep(4);
        panel.setTrace(trace.points, trace);
        if (!trace.normalized) throw new Error('Normalize is off on the analyzer. Go back and normalize the leads again.');
        const a = analyzePort(trace, range, aboveOf(u));
        if (p.kind === 'iso') {
          const r = { ...p, ...analyzeIsolation(trace, range) };
          // nearly everything through: both leads on one socket, or the barrel still joining them
          // The first time, that is taken for a mistake and not recorded. If the same reading comes
          // back again it is the unit's own fault, and it has to be possible to record that.
          if (r.average < 6 && state.doubtAt !== state.portIdx) {
            state.doubtAt = state.portIdx;
            throw new Error(`Almost all of the signal came through (${(Math.round(r.average * 10) / 10 || 0).toFixed(1)} dB of isolation). Check the GEN lead is on ${p.genLabel} and the RF lead on ${p.rfLabel}, two different sockets. If they are, press Try again to record this as it is.`);
          }
          r.verdict = isoVerdict(p, r.worst.db);
          state.iso.push(r);
          state.recent.push({ name: isoName(r), value: `${r.worst.db.toFixed(1)} dB isolation`, verdict: r.verdict.label });
          ctx.log(`${isoName(r)}: isolation ${r.worst.db.toFixed(1)} dB worst at ${r.worst.mhz} MHz, ${r.average.toFixed(1)} dB average`, r.verdict.tone === 'ok' ? 'ok' : 'warn');
          ctx.say(`${isoName(r)}: ${r.worst.db.toFixed(1)} dB — ${r.verdict.label}`);
        } else if (isOff) {
          const drop = p.rated - a.average;
          const good = drop >= INPUT_OFF_DROP_DB;
          state.buttons.push({
            button: p.button,
            reading: `${drop.toFixed(0)} dB drop when off`,
            expected: `at least ${INPUT_OFF_DROP_DB} dB drop`,
            verdict: good ? VERDICTS[0] : VERDICTS[2],
          });
          ctx.log(`${p.button} off: signal down ${drop.toFixed(0)} dB`, good ? 'ok' : 'warn');
          state.recent.push({ name: p.button, value: `${drop.toFixed(0)} dB drop`, verdict: good ? 'Pass' : 'Fail' });
        } else {
          // Nothing through: most often a lead on the wrong socket or an input switched off, so the
          // first time it is not recorded. The same reading a second time is a dead socket, and a
          // unit with one has to be able to get its Fail.
          if (a.average < p.rated - 15 && state.doubtAt !== state.portIdx) {
            state.doubtAt = state.portIdx;
            throw new Error(
              `Almost no signal came through (${fmtGain(a.average)}). Check the GEN lead is on ${p.genLabel} and the RF lead on ${p.rfLabel}, and that the input is switched on. If all of that is right, press Try again to record this socket as failed.`
            );
          }
          const port = { ...p, ...a, dev: a.average - p.rated, trace };
          port.verdict = verdictFor(port.dev, port.tol);
          state.ports.push(port);
          state.recent.push({ name: pathName(p), value: fmtGain(a.average), verdict: port.verdict.label });
          ctx.log(`${pathName(p)}: ${fmtGain(a.average)} (${fmtDev(port.dev)} vs rated), flatness ${a.flatness.toFixed(1)} dB`, port.verdict.tone === 'ok' ? 'ok' : 'warn');
          ctx.say(`${p.rfLabel}: ${fmtGain(a.average)} — ${port.verdict.label}`);
        }
        state.doubtAt = null;
        state.portIdx += 1;

        if (state.portIdx < state.plan.length) return;
        const last = {
          at: new Date(),
          unit: u,
          range,
          cableId: state.cableId,
          ports: state.ports,
          buttons: state.buttons,
          iso: state.iso,
          normFlatness: state.normFlatness,
          analyzer: ctx.analyzer,
          demo: ctx.demo,
        };
        if (last.ports.length) last.summary = summarize(u, last.ports, last.buttons);
        if (last.iso.length) last.isoSummary = summarizeIso(last.iso);
        last.verdict = [last.summary?.verdict, last.isoSummary?.verdict].filter(Boolean).reduce(worse, VERDICTS[0]);
        state.last = last;
        ctx.history.push(last);
        // each part to its own test's history, so a suite's results sit with the single tests'
        // (saveToHistory writes its outcome onto what it is given: one scratch copy per part, so the
        // second save cannot report "saved" over a first that failed)
        const saves = [];
        const savePart = async (row, detail, records) => {
          const part = { cableId: last.cableId };
          await saveToHistory(ctx, part, row, detail, records);
          saves.push(part);
        };
        if (last.ports.length) await savePart(summaryRow(last), { ports: last.ports.map(portRow), buttons: last.buttons }, ctx.recordsFor(TEST_ID));
        if (last.iso.length) await savePart(isoSummaryRow(last), { isolation: last.iso.map(isoRow) }, ctx.recordsFor(ISO_ID));
        const failed = saves.find((p) => !p.saved);
        last.saved = saves.length > 0 && !failed;
        if (failed) last.notSavedReason = failed.notSavedReason;
        last.serialHistory = saves.find((p) => p.serialHistory)?.serialHistory;
        ctx.say(`${u.model}: ${last.verdict.label}`);
      },
    },

    {
      id: 'result',
      title: 'Result — Antenna Distribution',
      result: true,
      action: (s) => `
        <ol>
          <li>Take the leads off the unit.</li>
          ${s.last?.buttons.length ? '<li>Press <b>ANTENNA INPUT 2B</b> back <b>on</b>. The test leaves it off.</li>' : ''}
          ${['mat244', 'mat288'].includes(s.last?.unit.family) ? '<li>Set the RF Matrix back to the routing the unit normally uses.</li>' : ''}
          ${s.last?.unit.family === 'axt' ? '<li>Set <b>RF Gain</b>, <b>Band</b> and <b>Antenna Cascade</b> back to how the unit is normally used.</li>' : ''}
          <li>${s.last?.verdict.label === 'Pass' ? 'Return it to stock.' : 'Check or Fail? Re-seat the leads on the flagged ports and measure the unit again before taking it out of service.'}</li>
          <li>Next unit: press <b>Test Another Unit</b>. No need to normalize again.</li>
        </ol>`,
      button: 'Test Another Unit',
      next: 'unit',
      clearFields: ['cableId'],
      secondary: { label: 'Finish', title: 'Turn the TG and Normalize off and hand the analyzer back', action: 'finish' },
    },
  ],
  };
}

export default createDistributionTest({
  id: TEST_ID,
  name: 'Antenna Distribution Insertion Loss',
  summary: 'Gain through every port of a Wisycom, Shure or Sennheiser antenna distribution unit, against its rating.',
  include: { gain: true },
});

export const distributionIsolation = createDistributionTest({
  id: ISO_ID,
  name: 'Antenna Distribution Isolation',
  summary: 'How well a distribution unit keeps its outputs, and its A and B sides, apart.',
  include: { isolation: true },
});

export const distributionSuite = createDistributionTest({
  id: 'suite-antenna-distribution',
  name: 'Antenna Distribution Check',
  summary: 'Everything for a distribution unit in one pass: gain through every port, then isolation.',
  include: { gain: true, isolation: true },
  suite: true,
});
