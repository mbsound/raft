// Fixed attenuators: normalize through a jumper, insert the attenuator, and
// check its attenuation holds to its rating where the shop uses it: 470–960 MHz.
//
// Figures come from the manufacturer's spec sheets (Mini-Circuits
// HAT-A series, BNC male–female, rated DC–2000 MHz):
//   - Nominal attenuation ± 0.3 dB (1–5 dB and 30 dB sheets). The 6–20 dB
//     files are typical-performance tables only and state no tolerance; the
//     series' ± 0.3 dB is used for them.
//   - Typical flatness ("variation over band divided by 2") and VSWR for
//     DC–500, DC–1000 and DC–2000 MHz; for the 6–20 dB models worked out from
//     their typical tables. 470–960 MHz falls in DC–1000, so that figure is the
//     reference shown.
// Only 470–960 MHz decides the verdict. The sweep is 400 MHz – 1 GHz, one point
// per MHz, like the other tests.

import {
  mean, escHtml, titleCase, traceAt,
  setupSweep, levelAcrossBands, storeReference,
  bandChart, downloadCsv, analyzerColumns,
} from './common.js';

const TEST_ID = 'attenuator';
const SPAN = { startHz: 400e6, stopHz: 1000e6 };
/** The range that matters for the shop's use, and the only one judged. */
export const ATTENUATOR_RANGE = { id: 'use', name: '470–960', lo: 470, hi: 960 };
const RANGE = ATTENUATOR_RANGE;

/** Tolerance on nominal from the spec sheets, and the extra the analyzer is allowed before Fail. */
const TOLERANCE_DB = 0.3;
const ANALYZER_ALLOWANCE_DB = 0.2;

// [nominal dB, typical flatness DC–500, DC–1000, DC–2000, typical VSWR DC–500, DC–1000, DC–2000]
// For the 6–20 dB models both are taken from the typical tables (VSWR: the
// highest value in each range).
const SHEETS = [
  [1, 0.10, 0.15, 0.20, 1.10, 1.15, 1.35],
  [2, 0.10, 0.15, 0.20, 1.10, 1.15, 1.30],
  [3, 0.10, 0.15, 0.20, 1.15, 1.20, 1.30],
  [4, 0.10, 0.20, 0.20, 1.20, 1.20, 1.25],
  [5, 0.15, 0.15, 0.20, 1.10, 1.15, 1.20],
  [6, 0.05, 0.075, 0.13, 1.06, 1.09, 1.13],
  [7, 0.045, 0.08, 0.135, 1.08, 1.12, 1.16],
  [8, 0.05, 0.085, 0.13, 1.13, 1.16, 1.16],
  [9, 0.045, 0.08, 0.125, 1.12, 1.15, 1.17],
  [10, 0.055, 0.085, 0.135, 1.13, 1.16, 1.16],
  [12, 0.055, 0.09, 0.15, 1.15, 1.19, 1.19],
  [15, 0.055, 0.09, 0.16, 1.14, 1.18, 1.19],
  [20, 0.05, 0.09, 0.175, 1.17, 1.20, 1.20],
  [30, 0.20, 0.30, 0.60, 1.30, 1.30, 1.40],
];

export const ATTENUATORS = SHEETS.map(([db, f500, f1000, f2000, v500, v1000, v2000]) => ({
  id: `hat-${db}a`,
  model: `HAT-${db}A+`,
  label: `HAT-${db}A+ · ${db} dB`,
  nominal: db,
  ranges: [
    { id: 'r500', name: 'DC–500 MHz', hi: 500, flatness: f500, vswr: v500 },
    { id: 'r1000', name: 'DC–1000 MHz', hi: 1000, flatness: f1000, vswr: v1000 },
    { id: 'r2000', name: 'DC–2000 MHz', hi: 2000, flatness: f2000, vswr: v2000 },
  ],
}));

/** Every sweep point inside `lo`–`hi` MHz, as attenuation in dB. */
function pointsIn(trace, lo, hi) {
  const { points, startHz, stopHz } = trace;
  const step = (stopHz - startHz) / (points.length - 1);
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const mhz = (startHz + i * step) / 1e6;
    if (mhz >= lo - 1e-6 && mhz <= hi + 1e-6) out.push({ mhz: Math.round(mhz * 10) / 10, db: -points[i] });
  }
  return out;
}

export function analyzeAttenuator(trace, att) {
  const pts = pointsIn(trace, RANGE.lo, RANGE.hi);
  const lowest = pts.reduce((a, b) => (b.db < a.db ? b : a));
  const highest = pts.reduce((a, b) => (b.db > a.db ? b : a));
  const deviation = Math.max(...pts.map((p) => Math.abs(p.db - att.nominal)));
  return {
    average: mean(pts.map((p) => p.db)),
    lowest,
    highest,
    flatness: (highest.db - lowest.db) / 2,
    typicalFlatness: att.ranges.find((r) => r.id === 'r1000').flatness,
    deviation,
    within: deviation <= TOLERANCE_DB,
    points: pts,
  };
}

const VERDICTS = [
  { max: TOLERANCE_DB, label: 'Pass', tone: 'ok', note: `Holds within ± ${TOLERANCE_DB} dB of its rating across ${RANGE.lo}–${RANGE.hi} MHz.` },
  { max: TOLERANCE_DB + ANALYZER_ALLOWANCE_DB, label: 'Check', tone: 'warn', note: 'Slightly outside its rating. Re-seat the connectors and test again; if it repeats, set it aside.' },
  { max: Infinity, label: 'Fail', tone: 'bad', note: 'Well outside its rating. Take it out of service.' },
];
const verdictFor = (dev) => VERDICTS.find((v) => dev <= v.max) ?? VERDICTS[VERDICTS.length - 1];

const fmtAtt = (db) => `${db.toFixed(2)} dB`;

// --- presentation -----------------------------------------------------------

function summaryRow(m) {
  const r = m.result;
  return {
    time: m.at.toISOString(),
    model: m.att.model,
    nominal_db: m.att.nominal,
    range_mhz: `${RANGE.lo}-${RANGE.hi}`,
    average_db: +r.average.toFixed(3),
    lowest_db: +r.lowest.db.toFixed(3),
    lowest_mhz: r.lowest.mhz,
    highest_db: +r.highest.db.toFixed(3),
    highest_mhz: r.highest.mhz,
    max_deviation_db: +r.deviation.toFixed(3),
    flatness_db: +r.flatness.toFixed(3),
    verdict: m.verdict.label,
    norm_flatness_db: m.normFlatness === undefined ? '' : +m.normFlatness.toFixed(3),
    ...analyzerColumns(m.analyzer),
  };
}

function renderResult(state, history) {
  const last = state.last;
  if (!last) return '';
  const r = last.result;
  const att = last.att;
  const v = last.verdict;
  const hero = `
    <div class="result-hero">
      <div class="result-label">Average attenuation · ${escHtml(att.label)}</div>
      <div class="result-value">${(Math.round(r.average * 100) / 100 || 0).toFixed(2)}<span> dB</span></div>
      <div class="result-sub">rated ${att.nominal} ± ${TOLERANCE_DB} dB · across ${RANGE.lo}–${RANGE.hi} MHz</div>
      <div class="result-extremes">
        <span class="best"><b>Lowest</b> ${fmtAtt(r.lowest.db)} at ${r.lowest.mhz} MHz</span>
        <span class="worst"><b>Highest</b> ${fmtAtt(r.highest.db)} at ${r.highest.mhz} MHz</span>
      </div>
      <div class="verdict verdict-${v.tone}">${escHtml(v.label)}</div>
      <div class="result-sub">${escHtml(v.note)}</div>
    </div>
    ${(last.warnings ?? []).map((w) => `<div class="alert warn">${escHtml(w)}</div>`).join('')}`;

  const hist = history
    .slice()
    .reverse()
    .map((h) => `<tr><td>${escHtml(h.att.model)}</td><td><b>${h.result.average.toFixed(2)} dB</b></td><td>${escHtml(h.verdict.label)}</td><td>${h.at.toLocaleTimeString()}</td></tr>`)
    .join('');
  const span = 0.6;
  const details = `
    ${bandChart({
      value: (f) => -traceAt(last.trace, f),
      bands: [RANGE],
      edges: true,
      fMin: 400,
      fMax: 1000,
      yMin: att.nominal - span,
      yMax: att.nominal + span,
      yStep: 0.2,
      yUnit: 'dB',
      lines: [
        { y: att.nominal + TOLERANCE_DB, label: `+${TOLERANCE_DB} dB`, cls: 'limit' },
        { y: att.nominal - TOLERANCE_DB, label: `−${TOLERANCE_DB} dB`, cls: 'limit' },
        { y: att.nominal, label: `rated ${att.nominal} dB` },
      ],
      marks: [
        { f: r.lowest.mhz, y: r.lowest.db, label: `lowest ${r.lowest.mhz}`, cls: 'best' },
        { f: r.highest.mhz, y: r.highest.db, label: `highest ${r.highest.mhz}`, cls: 'worst' },
      ],
      label: 'Attenuation versus frequency',
    })}
    <table class="data">
      <thead><tr><th>Range</th><th>Average</th><th>Low–High</th><th>Flatness</th><th>±${TOLERANCE_DB}</th></tr></thead>
      <tbody><tr>
        <td>${RANGE.lo}–${RANGE.hi} MHz</td>
        <td>${fmtAtt(r.average)}</td>
        <td>${r.lowest.db.toFixed(2)}–${r.highest.db.toFixed(2)}</td>
        <td>${r.flatness.toFixed(2)} <small>(typ. ${r.typicalFlatness.toFixed(2)})</small></td>
        <td><b class="${r.within ? 'ok-text' : 'bad-text'}">${r.within ? '✓' : '✗'}</b></td>
      </tr></tbody>
    </table>
    <p class="fine">Only ${RANGE.lo}–${RANGE.hi} MHz counts; the plot shows a little either side for context.
    Flatness is half the spread across the range, the same way the spec sheet states it.</p>
    ${history.length
      ? `<details class="history" ${history.length > 1 ? 'open' : ''}><summary>${titleCase('Attenuators tested this session')} (${history.length})</summary>
          <table class="data"><thead><tr><th>Model</th><th>Average</th><th>Verdict</th><th>Time</th></tr></thead><tbody>${hist}</tbody></table>
          <button class="btn small" data-action="csv">Download session CSV</button></details>`
      : ''}`;
  return { hero, details };
}

// --- the procedure ---------------------------------------------------------

export default {
  id: TEST_ID,
  group: 'Accessory',
  name: 'Fixed Attenuator',
  gear: { type: 'Attenuator', maker: 'Mini-Circuits' },
  summary: `Checks an attenuator holds its rated value across ${RANGE.lo}–${RANGE.hi} MHz.`,
  bands: [RANGE],
  renderResult,
  actions: {
    csv: (state, history) => downloadCsv(history.map(summaryRow), TEST_ID),
  },

  steps: [
    {
      id: 'normalize',
      title: 'Normalize',
      intro: `
        <p>Normalizing measures the analyzer, its adaptors and the jumper and calls that <b>0 dB</b>. The
        jumper stays in place and the attenuator goes in line with it, so the drop the analyzer shows is the attenuator's alone.</p>
        <p>Sweep: <b>400 MHz – 1 GHz</b>, tracking generator at <b>-20 dBm</b>.</p>`,
      action: `
        <ol>
          <li>Make sure the analyzer has been <b>on for 30 minutes</b>.</li>
          <li>Fit the <b>N-to-BNC adaptors</b> on <b>GEN OUTPUT</b> and <b>RF INPUT</b>.</li>
          <li>Connect the <b>short BNC jumper</b> between the two adaptors.</li>
        </ol>`,
      connection: 'jumper',
      attention: ['gen', 'rf'],
      // the same reference as Cable Line-Loss (jumper on the two adaptors, same settings);
      // here the attenuator goes in line with the jumper
      calibration: { standard: 'Short BNC jumper on N-to-BNC adaptors', span: SPAN, rbwKHz: 100, attDb: 0, refDbm: -10, refPosPct: 100, bands: [RANGE], tolDb: 0.1 },
      button: 'Normalize',
      async run(ctx) {
        const { panel, inst } = ctx;
        // RBW 100 kHz and no input attenuation keep even a 30 dB attenuator ~34 dB
        // above the noise floor, so noise cannot pull the reading
        await setupSweep(ctx, { refDbm: -10, rbwKHz: 100, attDb: 0, span: SPAN, bands: [RANGE] });

        ctx.say('Checking the signal through the jumper');
        const raw = await inst.sweep(2);
        panel.setTrace(raw.points, raw);
        const thru = levelAcrossBands(raw, [RANGE]);
        ctx.log(`Through the jumper: ${thru.toFixed(1)} dBm (generator at -20 dBm)`);
        if (thru < -35) {
          throw new Error(
            `Only ${thru.toFixed(1)} dBm is arriving at RF INPUT. Check the jumper is connected from GEN OUTPUT to RF INPUT, then try again.`
          );
        }

        await storeReference(ctx, { refPosPct: 100 });

        ctx.say('Verifying the normalization is flat');
        const check = await inst.sweep(4);
        panel.setTrace(check.points, check);
        if (!check.normalized) throw new Error('The analyzer reports Normalize is off after storing the reference.');
        const spread = Math.max(...pointsIn(check, RANGE.lo, RANGE.hi).map((p) => Math.abs(p.db)));
        ctx.state.normalizedAt = new Date();
        ctx.state.normFlatness = spread;
        ctx.log(`Normalized: flat within ±${spread.toFixed(2)} dB`, spread > 0.15 ? 'warn' : 'ok');
        if (spread > 0.15) {
          ctx.log('More than ±0.15 dB through the jumper. Re-seat the jumper and adaptors, then normalize again before testing.', 'warn');
        }
      },
    },

    {
      id: 'measure',
      title: 'Measure the attenuator',
      intro: (s) => `
        <p>Normalization is held, so you can test one attenuator after another, any value.
        ${s.normalizedAt ? `Normalized at ${s.normalizedAt.toLocaleTimeString()}, flat within ±${s.normFlatness.toFixed(2)} dB.` : ''}</p>
        <p>Pick the model printed on the attenuator. The analyzer averages 8 sweeps and checks it holds within
        <b>± ${TOLERANCE_DB} dB</b> of its rating across <b>${RANGE.lo}–${RANGE.hi} MHz</b>.</p>`,
      action: `
        <ol>
          <li>Unplug the jumper from the <b>RF INPUT</b> adaptor.</li>
          <li>Screw the attenuator's <b>female</b> end onto the jumper and push its <b>male</b> end into the RF INPUT adaptor,
          so it sits in line. Arrow or input marking toward the jumper, if it has one.</li>
          <li>Make sure every BNC is fully locked.</li>
        </ol>`,
      fields: [
        { id: 'attenuator', label: 'Attenuator (match the label on it)', type: 'select', options: ATTENUATORS.map((a) => [a.id, a.label]) },
      ],
      connection: 'jumper-atten',
      attention: ['rf'],
      button: 'Measure',
      async run(ctx) {
        const { panel, inst, form } = ctx;
        const att = ATTENUATORS.find((a) => a.id === form.attenuator) ?? ATTENUATORS[0];
        ctx.inst.hint?.({ attenDb: att.nominal });
        ctx.say(`Sweeping the ${att.nominal} dB attenuator`);
        const trace = await inst.sweep(8);
        panel.setTrace(trace.points, trace);
        if (!trace.normalized) throw new Error('Normalize is off on the analyzer. Go back and normalize again.');
        const result = analyzeAttenuator(trace, att);

        const warnings = [];
        if (result.average < 0.3) {
          warnings.push('Almost no drop measured. Is the attenuator in line, or is the jumper still connected straight through?');
        } else {
          const nearest = ATTENUATORS.reduce((a, b) => (Math.abs(b.nominal - result.average) < Math.abs(a.nominal - result.average) ? b : a));
          if (nearest.nominal !== att.nominal && Math.abs(nearest.nominal - result.average) < 0.5) {
            warnings.push(`This measures like a ${nearest.nominal} dB attenuator, not ${att.nominal} dB. Check the model you picked matches the label.`);
          }
        }
        warnings.forEach((w) => ctx.log(w, 'warn'));

        ctx.say(`Marker: read the attenuation across ${RANGE.lo}–${RANGE.hi} MHz`);
        await ctx.press('marker', 'Marker');
        await inst.write(':CALC:MARK1:STAT ON');
        for (const mhz of [RANGE.lo, 715, RANGE.hi]) {
          await ctx.knob(4, `Marker → ${mhz} MHz`);
          await inst.write(`:CALC:MARK1:X ${mhz * 1e6}`);
          panel.setMarker(mhz * 1e6, traceAt(trace, mhz));
          ctx.log(`${mhz} MHz: ${fmtAtt(-traceAt(trace, mhz))}`);
        }
        ctx.log(
          `${RANGE.lo}–${RANGE.hi} MHz: ${fmtAtt(result.lowest.db)} – ${fmtAtt(result.highest.db)}, ${result.within ? 'within' : 'outside'} ± ${TOLERANCE_DB} dB`,
          result.within ? 'ok' : 'warn'
        );

        const last = {
          at: new Date(),
          att,
          normFlatness: ctx.state.normFlatness,
          analyzer: ctx.analyzer,
          verdict: verdictFor(result.deviation),
          trace,
          result,
          warnings,
        };
        ctx.state.last = last;
        ctx.history.push(last);
        ctx.say(`${att.nominal} dB attenuator: ${result.average.toFixed(2)} dB average — ${last.verdict.label}`);
      },
    },

    {
      id: 'result',
      title: 'Result — attenuator',
      result: true,
      action: (s) => `
        <ol>
          <li>Unscrew the attenuator and plug the jumper back into RF INPUT.</li>
          <li>${s.last?.verdict.label === 'Pass' ? 'Return it to stock.' : 'Check or Fail? Re-seat it and test again before setting it aside.'}</li>
          <li>Next one: press <b>Test another attenuator</b> and pick its model. No need to normalize again.</li>
        </ol>`,
      button: 'Test another attenuator',
      next: 'measure',
      secondary: { label: 'Finish', title: 'Turn the TG and Normalize off and hand the analyzer back', action: 'finish' },
    },
  ],
};
