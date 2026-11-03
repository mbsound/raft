// Wisycom active antenna distribution (SPL2216, SPL2208, MAT244, MAT288):
// insertion gain through every port once.
//
// All four are active, so "insertion loss" is a gain. From the manuals:
//   SPL2216/SPL2208  input → output +5 dB approx, input → cascade +1.5 dB approx,
//                    170–1260 MHz, linearity ±1 dB typical. The overload LED
//                    trips at −20 dBm in (−10 dBm in the quick guide's text).
//   MAT244           8:4 matrix 0 dB, 8:1 and 4:2 7 dB; top frequency by
//                    version: 840 (MAT244), 960 (_X), 1260 MHz (_X1).
//   MAT288           8:4 matrix 0 dB, 8:1 and 2×4:2 6 dB (specification table; its
//                    brief description says 7 dB for 8:1); 150–1160 MHz.
// The MATs go through 8:4 first, where every input reaches every output, so
// that routing covers all the sockets. 8:1 and 4:2 then get two readings each:
// they run through switch positions 8:4 never uses (8:1 goes straight to X
// past the splitters; 4:2 skips the combiner), so a fault there would not show.
//
// The generator runs at −30 dBm, well under the SPL's overload threshold. The
// two test leads are normalized joined by a BNC barrel, so both cancel out.
// Every unit is swept 150–1160 MHz. The verdict stops at 960 MHz, the top of the
// US STL band the shop works in, and stays inside the unit's own rated range:
// average gain within ±1.5 dB of the rating passes, ±2.5 dB is Check. Above 960
// MHz the gain is reported but does not count. A port more than 1 dB off the
// unit's other ports is also a Check: one weak output on a splitter matters even
// when it's inside the limit.
//
// SPL buttons get tested too. Input buttons and the lock show up in the signal: an
// input switched off must drop at least 20 dB, and a locked unit must ignore a
// press. Bias can't: the analyzer measures RF only and its inputs ignore DC, so
// each bias button is a multimeter reading typed in, on (+12 V) and off.

import {
  mean, escHtml, titleCase, traceAt,
  setupSweep, levelAcrossBands, storeReference,
  bandChart, downloadCsv, analyzerColumns, saveToHistory, savedStatus, fullHistoryLink,
} from './common.js';

const TEST_ID = 'antenna-distribution';
const SPAN = { startHz: 150e6, stopHz: 1160e6 };
const SWEEP = { id: 'sweep', name: '150–1160', lo: 150, hi: 1160 };
const JUDGED_TOP = 960;
const TG_DBM = -30;
const PASS_DB = 1.5;
const CHECK_DB = 2.5;
const BALANCE_DB = 1.0;
// no figures in the manuals for these; the shop's limits
const INPUT_OFF_DROP_DB = 20;
const BIAS_ON_V = { lo: 11, hi: 13 };
const BIAS_OFF_MAX_V = 1;

/** The units, as the shop names them. `top` is the unit's highest rated frequency. */
export const UNITS = [
  { id: 'spl2216', label: 'Wisycom SPL2216 · 16+16 outputs', model: 'SPL2216', family: 'spl', outputs: 16, low: 170, top: 1260 },
  { id: 'spl2208', label: 'Wisycom SPL2208 · 8+8 outputs', model: 'SPL2208', family: 'spl', outputs: 8, low: 170, top: 1260 },
  { id: 'mat244', label: 'Wisycom MAT244 · 150–840 MHz', model: 'MAT244', family: 'mat244', low: 150, top: 840 },
  { id: 'mat244-x', label: 'Wisycom MAT244_X · 150–960 MHz', model: 'MAT244_X', family: 'mat244', low: 150, top: 960 },
  { id: 'mat244-x1', label: 'Wisycom MAT244_X1 · 150–1260 MHz', model: 'MAT244_X1', family: 'mat244', low: 150, top: 1260 },
  { id: 'mat288', label: 'Wisycom MAT288 · 150–1160 MHz', model: 'MAT288', family: 'mat288', low: 150, top: 1160 },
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

/** Every front-panel button on an SPL: inputs off, the lock, then bias by meter. */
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
  plan.push({
    kind: 'lock', button: 'LOCK', tag: 'LOCKED', gen: 'in-1A', genLabel: 'IN 1A', rf: 'out-A1', rfLabel: 'OUT A1', rated: 5,
    before: `${backOn}Press <b>LOCK</b> (its light turns orange), then press the <b>ANTENNA INPUT 1A</b> button once. It should do nothing.`,
  });
  let first = `Press and hold <b>LOCK</b> until its light goes out. Take <b>both leads</b> off the unit. `;
  for (const name of inputs) {
    plan.push({
      kind: 'bias', button: `BIAS ${name}`, gen: `in-${name}`, genLabel: `IN ${name}`, rf: 'meter', rfLabel: 'meter',
      before: `${first}Set a multimeter to <b>DC volts</b> and put its probes on <b>IN ${name}</b>: red on the centre pin, black on the outer shell.`,
    });
    first = '';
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

const fmtGain = (db) => `${db >= 0 ? '+' : '−'}${Math.abs(db).toFixed(1)} dB`;
const fmtDev = (db) => `${db >= 0 ? '+' : '−'}${Math.abs(db).toFixed(1)}`;

const VERDICTS = [
  { max: PASS_DB, label: 'Pass', tone: 'ok' },
  { max: CHECK_DB, label: 'Check', tone: 'warn' },
  { max: Infinity, label: 'Fail', tone: 'bad' },
];
const RANK = { Pass: 0, Check: 1, Fail: 2 };
const verdictFor = (dev) => VERDICTS.find((v) => Math.abs(dev) <= v.max);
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
    p.verdict = verdictFor(p.dev);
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

function verdictNote(m) {
  const s = m.summary;
  const n = m.ports.length;
  if (s.verdict.label === 'Pass') return `All ${n} ports within ±${PASS_DB} dB of the rated gain, and the outputs agree with each other.${m.buttons.length ? ` All ${m.buttons.length} buttons work.` : ''}`;
  const parts = [];
  if (s.fail) parts.push(`${s.fail} port${s.fail === 1 ? '' : 's'} more than ±${CHECK_DB} dB off the rated gain`);
  if (s.check) parts.push(`${s.check} port${s.check === 1 ? '' : 's'} to check`);
  if (s.buttonsFailed) parts.push(`${s.buttonsFailed} button${s.buttonsFailed === 1 ? '' : 's'} not working`);
  return `${parts.join(', ')}. See the tables below; re-seat the leads and measure again before taking the unit out of service.`;
}

function renderResult(state, history) {
  const last = state.last;
  if (!last) return '';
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
  const hist = history
    .slice()
    .reverse()
    .map((h) => `<tr><td>${escHtml(h.unit.model)}</td><td>${escHtml(h.cableId || '—')}</td><td><b>${fmtGain(h.summary.outputAverage)}</b></td><td>${escHtml(h.summary.verdict.label)}</td><td>${h.at.toLocaleTimeString()}</td></tr>`)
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
        { y: w.rated + PASS_DB, label: `+${PASS_DB} dB`, cls: 'limit' },
        { y: w.rated - PASS_DB, label: `−${PASS_DB} dB`, cls: 'limit' },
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
    <p class="fine">Gain is the average across ${last.range.lo}–${last.range.hi} MHz.${hasAbove ? ' Gain above 960 MHz is shown for reference and does not affect the verdict.' : ''} Pass is within ±${PASS_DB} dB of the
    rated gain, Check within ±${CHECK_DB} dB, and an output more than ${BALANCE_DB} dB off the others is a Check too.
    Flatness is the spread from lowest to highest across the range; the manuals give ±1 dB typical.</p>
    ${history.length
      ? `<details class="history" ${history.length > 1 ? 'open' : ''}><summary>${titleCase('Units tested this session')} (${history.length})</summary>
          <table class="data"><thead><tr><th>Model</th><th>Serial</th><th>Output gain</th><th>Verdict</th><th>Time</th></tr></thead><tbody>${hist}</tbody></table>
          <button class="btn small" data-action="csv">Download session CSV</button></details>`
      : ''}
    ${fullHistoryLink(TEST_ID)}`;
  return { hero, details };
}

// --- instructions -------------------------------------------------------------

function prepareAction(u) {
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
  if (p.kind === 'bias') {
    return `<ol>
      <li>${p.before}</li>
      <li>Press the <b>ANTENNA BIAS ${p.button.slice(5)}</b> button <b>on</b> and type the meter reading in the first box. About <b>12 V</b> is right. Its light may blink with only a meter connected; that is normal.</li>
      <li>Press it back <b>off</b> and type the reading in the second box. About <b>0 V</b> is right.</li>
    </ol>`;
  }
  const lines = [];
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
  const done = (s.ports ?? []).slice(-4).reverse()
    .map((p) => `<tr><td>${escHtml(pathName(p))}</td><td><b>${fmtGain(p.average)}</b></td><td>${fmtDev(p.dev)}</td></tr>`)
    .join('');
  return `
    <p><b>Reading ${Math.min(i + 1, n)} of ${n}</b> on the ${escHtml(s.unitModel ?? '')}. ${s.plan?.[i]?.kind === 'bias'
      ? 'The analyzer can\'t measure DC, so this one is a meter reading. The drawing shows which socket.'
      : 'The drawing shows which sockets to use: GEN lead in green, RF lead in orange. Each one takes a few seconds.'}</p>
    ${done ? `<table class="data"><thead><tr><th>Last measured</th><th>Gain</th><th>vs rated</th></tr></thead><tbody>${done}</tbody></table>` : ''}`;
}

// --- the procedure ---------------------------------------------------------

export default {
  id: TEST_ID,
  group: 'Antenna Distribution',
  name: 'Antenna Distribution Insertion Loss',
  summary: 'Gain through every port of an active splitter or combiner, against its rating.',
  bands: [SWEEP],
  renderResult,
  actions: {
    csv: (state, history) => downloadCsv(history.map(summaryRow), TEST_ID),
    ports: (state) => state.last && downloadCsv([...state.last.ports.map(portRow), ...state.last.buttons.map(buttonRow)], `${TEST_ID}-${state.last.unit.model}-ports`),
  },

  steps: [
    {
      id: 'normalize',
      title: 'Normalize the Test Leads',
      intro: `
        <p>Normalizing measures the analyzer, its adaptors and both test leads and calls that <b>0 dB</b>.
        Then the barrel comes out and the unit goes between the leads, so the reading is the unit's own gain.</p>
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
        <p>Pick the model printed on the unit. Every port is tested once: about ${planFor(UNITS[0]).length} ports on an SPL2216,
        ${planFor(UNITS[1]).length} on an SPL2208, ${planFor(UNITS[2]).length} on a MAT244 and ${planFor(UNITS[5]).length} on a MAT288.</p>`,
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
          plan: planFor(u),
          portIdx: 0,
          ports: [],
          buttons: [],
        });
        ctx.say(`${u.model}: ${ctx.state.plan.length} ports to test`);
      },
    },

    {
      id: 'prepare',
      title: 'Prepare the Unit',
      intro: (s) => `<p>Set the ${escHtml(s.unitModel ?? 'unit')} so every port passes signal at its rated gain, with nothing powered
        on its inputs. The analyzer's generator must never see antenna bias.</p>`,
      action: (s) => prepareAction(unitOf(s.unitId)),
      connection: (form, s) => `dist:${s.unitId ?? unitOf(form.unit).id}`,
      button: 'Start',
    },

    {
      id: 'measure',
      title: 'Measure Each Port',
      fields: (s) =>
        s.plan?.[s.portIdx]?.kind === 'bias'
          ? [
              { id: 'biasOn', label: `${s.plan[s.portIdx].button} on: meter reading (V)`, type: 'number', placeholder: 'about 12' },
              { id: 'biasOff', label: `${s.plan[s.portIdx].button} off: meter reading (V)`, type: 'number', placeholder: 'about 0' },
            ]
          : [],
      intro: portIntro,
      action: portAction,
      connection: (form, s) => {
        const p = s.plan?.[s.portIdx];
        const tag = p?.mode ?? p?.tag;
        return p ? `dist:${s.unitId}:${p.gen}:${p.rf}${tag ? `:${tag}` : ''}` : `dist:${s.unitId}`;
      },
      attention: [],
      button: (s) => (s.plan?.[s.portIdx]?.kind === 'bias' ? 'Record' : 'Measure'),
      secondary: (s) =>
        s.portIdx > 0
          ? {
              label: 'Back One Port',
              title: 'Measure the previous port again',
              action: (st) => {
                st.portIdx -= 1;
                (st.plan[st.portIdx].button ? st.buttons : st.ports).pop();
              },
            }
          : null,
      next: (s) => (s.portIdx < s.plan.length ? 'measure' : 'result'),
      async run(ctx) {
        const { panel, inst, state, form } = ctx;
        const u = unitOf(state.unitId);
        const range = rangeOf(u);
        const p = state.plan[state.portIdx];

        if (p.kind === 'bias') {
          const on = Number(form.biasOn);
          const off = Number(form.biasOff);
          if (form.biasOn === '' || form.biasOff === '' || !Number.isFinite(on) || !Number.isFinite(off)) {
            throw new Error('Type both meter readings first.');
          }
          const good = on >= BIAS_ON_V.lo && on <= BIAS_ON_V.hi && Math.abs(off) <= BIAS_OFF_MAX_V;
          state.buttons.push({
            button: p.button,
            reading: `${on.toFixed(1)} V on, ${off.toFixed(1)} V off`,
            expected: `${BIAS_ON_V.lo}–${BIAS_ON_V.hi} V on, under ${BIAS_OFF_MAX_V} V off`,
            verdict: good ? VERDICTS[0] : VERDICTS[2],
          });
          delete form.biasOn;
          delete form.biasOff;
          ctx.log(`${p.button}: ${on.toFixed(1)} V on, ${off.toFixed(1)} V off`, good ? 'ok' : 'warn');
        } else {
          const isOff = p.kind === 'input-off';
          // pretend unit only: an input switched off passes almost nothing
          ctx.inst.hint?.({ gainDb: isOff ? p.rated - 50 : p.rated });
          panel.setBands([range]);
          ctx.say(p.button ? `Checking the ${p.button} button` : `Sweeping ${pathName(p)}`);
          const trace = await inst.sweep(4);
          panel.setTrace(trace.points, trace);
          if (!trace.normalized) throw new Error('Normalize is off on the analyzer. Go back and normalize the leads again.');
          const a = analyzePort(trace, range, aboveOf(u));
          if (isOff) {
            const drop = p.rated - a.average;
            const good = drop >= INPUT_OFF_DROP_DB;
            state.buttons.push({
              button: p.button,
              reading: `${drop.toFixed(0)} dB drop when off`,
              expected: `at least ${INPUT_OFF_DROP_DB} dB drop`,
              verdict: good ? VERDICTS[0] : VERDICTS[2],
            });
            ctx.log(`${p.button} off: signal down ${drop.toFixed(0)} dB`, good ? 'ok' : 'warn');
          } else if (p.kind === 'lock') {
            const good = Math.abs(a.average - p.rated) <= CHECK_DB;
            state.buttons.push({
              button: p.button,
              reading: good ? 'ignored the press' : `gain fell to ${fmtGain(a.average)}`,
              expected: 'input stays on while locked',
              verdict: good ? VERDICTS[0] : VERDICTS[2],
            });
            ctx.log(`LOCK: gain ${fmtGain(a.average)} after pressing a button while locked`, good ? 'ok' : 'warn');
          } else {
            // nothing through: a lead on the wrong socket or an input switched off; don't record it
            if (a.average < p.rated - 15) {
              throw new Error(
                `Almost no signal came through (${fmtGain(a.average)}). Check the GEN lead is on ${p.genLabel} and the RF lead on ${p.rfLabel}, and that the input is switched on.`
              );
            }
            const port = { ...p, ...a, dev: a.average - p.rated, trace };
            port.verdict = verdictFor(port.dev);
            state.ports.push(port);
            ctx.log(`${pathName(p)}: ${fmtGain(a.average)} (${fmtDev(port.dev)} vs rated), flatness ${a.flatness.toFixed(1)} dB`, port.verdict.tone === 'ok' ? 'ok' : 'warn');
            ctx.say(`${p.rfLabel}: ${fmtGain(a.average)} — ${port.verdict.label}`);
          }
        }
        state.portIdx += 1;

        if (state.portIdx < state.plan.length) return;
        const last = {
          at: new Date(),
          unit: u,
          range,
          cableId: state.cableId,
          ports: state.ports,
          buttons: state.buttons,
          normFlatness: state.normFlatness,
          analyzer: ctx.analyzer,
          demo: ctx.demo,
        };
        last.summary = summarize(u, last.ports, last.buttons);
        state.last = last;
        ctx.history.push(last);
        await saveToHistory(ctx, last, summaryRow(last), { ports: last.ports.map(portRow), buttons: last.buttons });
        ctx.say(`${u.model}: ${last.summary.verdict.label} — ${last.summary.pass} of ${last.ports.length} ports pass`);
      },
    },

    {
      id: 'result',
      title: 'Result — Antenna Distribution',
      result: true,
      action: (s) => `
        <ol>
          <li>Take the leads off the unit${s.last?.unit.family === 'spl' ? ' and check all the bias buttons are off' : ''}.</li>
          ${s.last?.unit.family !== 'spl' ? '<li>Set the RF Matrix back to the routing the unit normally uses.</li>' : ''}
          <li>${s.last?.summary.verdict.label === 'Pass' ? 'Return it to stock.' : 'Check or Fail? Re-seat the leads on the flagged ports and measure the unit again before taking it out of service.'}</li>
          <li>Next unit: press <b>Test Another Unit</b>. No need to normalize again.</li>
        </ol>`,
      button: 'Test Another Unit',
      next: 'unit',
      clearFields: ['cableId'],
      secondary: { label: 'Finish', title: 'Turn the TG and Normalize off and hand the analyzer back', action: 'finish' },
    },
  ],
};
