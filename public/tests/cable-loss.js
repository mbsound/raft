// Cable line-loss: normalize the tracking generator through a short jumper,
// then measure a cable and reduce its loss across the wireless bands we use
// to one number to write on the cable.

import {
  BANDS, SPAN, mean, escHtml, titleCase, fmtDb, bandFrequencies, traceAt,
  setupSweep, levelAcrossBands, storeReference, markBandCentres,
  bandChart, downloadCsv, analyzerColumns, saveToHistory, savedStatus, serialHistoryTable, fullHistoryLink,
} from './common.js';

export { BANDS, SPAN, bandFrequencies, traceAt };

const TEST_ID = 'cable-line-loss';

/** Belden 9913F7 attenuation per 100 ft, from the shop's documentation. */
const BELDEN_9913F7 = [
  [200, 2.0],
  [400, 3.0],
  [700, 4.0],
  [1000, 5.0],
];

export const CABLE_TYPES = {
  '9913F7': { name: 'Belden 9913F7', table: BELDEN_9913F7 },
};

export function expectedLoss(cableType, lengthFt, mhz) {
  const table = CABLE_TYPES[cableType]?.table;
  if (!table || !(lengthFt > 0)) return null;
  let per100;
  if (mhz <= table[0][0]) per100 = table[0][1];
  else if (mhz >= table[table.length - 1][0]) per100 = table[table.length - 1][1];
  else {
    const k = table.findIndex(([f]) => f >= mhz);
    const [f0, a0] = table[k - 1];
    const [f1, a1] = table[k];
    per100 = a0 + ((a1 - a0) * (mhz - f0)) / (f1 - f0);
  }
  return -(per100 * lengthFt) / 100;
}

/**
 * Reduce a normalized trace (dB, negative = loss) to the line-loss figure.
 * `average` is every sample point weighted equally — what "average at every
 * N MHz across the bands" means. `bandAverage` weights the three bands
 * equally instead, so the wide UHF band does not dominate.
 */
export function analyze(trace, { stepMHz = 1, cableType, lengthFt } = {}) {
  const bands = BANDS.map((band) => {
    const freqs = bandFrequencies(band, stepMHz);
    const values = freqs.map((f) => traceAt(trace, f));
    const worstIdx = values.indexOf(Math.min(...values));
    return {
      ...band,
      points: freqs.length,
      average: mean(values),
      worst: { mhz: freqs[worstIdx], db: values[worstIdx] },
      samples: freqs.map((mhz, i) => ({ mhz, db: values[i] })),
    };
  });
  const all = bands.flatMap((b) => b.samples);
  const worst = all.reduce((w, s) => (s.db < w.db ? s : w));
  const expected = expectedLoss(cableType, lengthFt, 500) === null
    ? null
    : mean(all.map((s) => expectedLoss(cableType, lengthFt, s.mhz)));
  return {
    stepMHz,
    points: all.length,
    average: mean(all.map((s) => s.db)),
    bandAverage: mean(bands.map((b) => b.average)),
    worst,
    bands,
    expected,
  };
}

/** The figure written on the tape: one decimal, rounded once from the full value. */
// halves round away from zero, so -2.25 dB goes on the tape as -2.3 (the more cautious figure)
const tapeDb = (db) => ((Math.sign(db) * Math.round(Math.abs(db) * 10)) / 10 || 0).toFixed(1);

// --- presentation -----------------------------------------------------------

/**
 * One measurement as a flat row. The session CSV and the permanent log in the
 * app's data folder use the same columns, so files from either line up.
 */
function summaryRow(m) {
  const r = m.result;
  return {
    time: m.at.toISOString(),
    serial: m.cableId,
    length_ft: m.lengthFt ?? '',
    cable_type: m.cableType ? CABLE_TYPES[m.cableType]?.name ?? m.cableType : '',
    tape_db: tapeDb(r.average),
    line_loss_db: +r.average.toFixed(3),
    band_weighted_db: +r.bandAverage.toFixed(2),
    ...Object.fromEntries(r.bands.map((b) => [`avg_${b.lo}_${b.hi}_db`, +b.average.toFixed(2)])),
    worst_db: +r.worst.db.toFixed(2),
    worst_mhz: r.worst.mhz,
    expected_db: r.expected === null ? '' : +r.expected.toFixed(2),
    norm_flatness_db: m.normFlatness === undefined ? '' : +m.normFlatness.toFixed(3),
    step_mhz: r.stepMHz,
    ...analyzerColumns(m.analyzer),
  };
}

function renderResult(state, history) {
  const last = state.last;
  if (!last) return '';
  const r = last.result;
  const exp = r.expected;
  const rows = r.bands
    .map((b) => `<tr><td>${b.lo}–${b.hi} MHz</td><td>${b.points}</td><td>${fmtDb(b.average)}</td><td>${fmtDb(b.worst.db)} <small>@ ${b.worst.mhz}</small></td></tr>`)
    .join('');
  const hist = history
    .slice()
    .reverse()
    .map((h) => `<tr><td>${escHtml(h.cableId || '—')}</td><td>${h.lengthFt ?? '—'}</td><td><b>${tapeDb(h.result.average)} dB</b></td><td>${h.at.toLocaleTimeString()}</td></tr>`)
    .join('');
  const hero = `
    <div class="result-hero">
      <div class="result-label">Line-loss ${last.cableId ? `· ${escHtml(last.cableId)}` : ''}</div>
      <div class="result-value">${tapeDb(r.average)}<span> dB</span></div>
      <div class="result-sub">Average of ${r.points} points, every ${r.stepMHz} MHz across the three bands (${(Math.round(r.average * 100) / 100 || 0).toFixed(2)} dB)</div>
    </div>
    ${(last.warnings ?? []).map((w) => `<div class="alert warn">${escHtml(w)}</div>`).join('')}
    ${savedStatus(last)}`;

  const change = r.average;
  const details = `
    ${serialHistoryTable(last, {
      unitLabel: 'Loss',
      show: (p) => `${p.tape_db ?? tapeDb(p.line_loss_db)} dB`,
      delta: (p, first) => {
        const d = p.line_loss_db - first.line_loss_db;
        return `${d > 0.005 ? '+' : ''}${d.toFixed(2)} dB`;
      },
      drift: (first) => {
        const d = change - first.line_loss_db;
        return `Loss has changed ${d > 0.005 ? '+' : ''}${d.toFixed(2)} dB since the first one${d < -0.5 ? ' — the cable may be degrading' : ''}.`;
      },
      extra: (p) => (p ? `<td>${escHtml(p.length_ft || '—')}</td>` : '<th>ft</th>'),
    })}
    ${bandChart({
      value: (f) => traceAt(last.trace, f),
      yMin: Math.min(-1, Math.floor(r.worst.db - 0.5)),
      yMax: 0.5,
      yUnit: 'dB',
      lines: [{ y: r.average, label: `avg ${r.average.toFixed(2)} dB` }],
      label: 'Loss versus frequency',
    })}
    <table class="data">
      <thead><tr><th>Band</th><th>Points</th><th>Average</th><th>Worst</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="fine">Each band weighted equally: ${fmtDb(r.bandAverage)}. Worst point overall: ${fmtDb(r.worst.db)} at ${r.worst.mhz} MHz.</p>
    ${exp !== null
      ? `<p class="fine">Datasheet expectation for ${last.lengthFt} ft of ${CABLE_TYPES[last.cableType].name}: ${fmtDb(exp)} over the same points
         (measured is ${Math.abs(r.average - exp).toFixed(1)} dB ${r.average < exp ? 'more loss' : 'less loss'}; connectors add a little).</p>`
      : ''}
    ${history.length
      ? `<details class="history" ${history.length > 1 ? 'open' : ''}><summary>${titleCase('Cables tested this session')} (${history.length})</summary>
          <table class="data"><thead><tr><th>Cable</th><th>ft</th><th>Loss</th><th>Time</th></tr></thead><tbody>${hist}</tbody></table>
          <button class="btn small" data-action="csv">Download session CSV</button></details>`
      : ''}
    ${fullHistoryLink(TEST_ID)}`;
  return { hero, details };
}

// --- the procedure ---------------------------------------------------------

export default {
  id: TEST_ID,
  group: 'Cable',
  name: 'Cable Line-Loss',
  gear: { type: 'Coax Cable' },
  summary: 'Average loss across 470–620, 653–663 and 941–960 MHz.',
  bands: BANDS,
  renderResult,
  actions: {
    csv: (state, history) => downloadCsv(history.map(summaryRow), TEST_ID),
  },

  steps: [
    {
      id: 'normalize',
      title: 'Normalize',
      intro: `
        <p>Normalizing measures the analyzer, its adaptors and the jumper and calls that <b>0 dB</b>.
        The cable then goes in the jumper's place, so the loss the analyzer shows is the cable's.
        Use the <b>shortest jumper</b> you have: its own small loss comes off every reading.</p>
        <p>The analyzer will be set to sweep <b>400 MHz – 1 GHz</b> with the tracking generator
        at <b>-20 dBm</b>.</p>`,
      action: `
        <ol>
          <li>Make sure the analyzer has been <b>on for 30 minutes</b> so it has warmed up.</li>
          <li>Fit the <b>N-to-BNC adaptors</b> on <b>GEN OUTPUT</b> and <b>RF INPUT</b>.</li>
          <li>Connect the <b>short BNC jumper</b> between the two adaptors.</li>
        </ol>`,
      connection: 'jumper',
      attention: ['gen', 'rf'],
      // the same reference as the Fixed Attenuator test (jumper on the two adaptors,
      // same settings), so either can reuse the other's; the cable then replaces the jumper
      calibration: { standard: 'Short BNC jumper on N-to-BNC adaptors', span: SPAN, rbwKHz: 100, attDb: 0, refDbm: -10, refPosPct: 50, bands: BANDS, tolDb: 0.1 },
      button: 'Normalize',
      async run(ctx) {
        const { panel, inst } = ctx;
        // RBW 100 kHz and no input attenuation, as in the Fixed Attenuator test: a lower
        // noise floor, and the same settings let the two tests share one normalization
        await setupSweep(ctx, { refDbm: -10, rbwKHz: 100, attDb: 0 });

        ctx.say('Checking the signal through the jumper');
        const raw = await inst.sweep(2);
        panel.setTrace(raw.points, raw);
        const thru = levelAcrossBands(raw);
        ctx.log(`Through the jumper: ${thru.toFixed(1)} dBm (generator at -20 dBm)`);
        if (thru < -35) {
          throw new Error(
            `Only ${thru.toFixed(1)} dBm is arriving at RF INPUT, about ${(-20 - thru).toFixed(0)} dB below the generator. ` +
              'Check the jumper is connected from GEN OUTPUT to RF INPUT, then try again.'
          );
        }

        await storeReference(ctx, { refPosPct: 50 });

        ctx.say('Verifying the normalization is flat');
        const check = await inst.sweep(4);
        panel.setTrace(check.points, check);
        if (!check.normalized) throw new Error('The analyzer reports Normalize is off after storing the reference.');
        const a = analyze(check, { stepMHz: 1 });
        const spread = Math.max(...a.bands.flatMap((b) => b.samples.map((s) => Math.abs(s.db))));
        ctx.state.normalizedAt = new Date();
        ctx.state.normFlatness = spread;
        ctx.log(`Normalized: flat within ±${spread.toFixed(2)} dB across all three bands`, spread > 0.3 ? 'warn' : 'ok');
        if (spread > 0.3) {
          ctx.log('More than ±0.3 dB through the jumper: check the jumper is seated and the analyzer has warmed up.', 'warn');
        }
        ctx.say('Normalized — 0 dB reference line at 50%');
      },
    },

    {
      id: 'measure',
      title: 'Measure the cable',
      intro: (s) => `
        <p>Normalization is held, so you can test cable after cable without redoing it.
        ${s.normalizedAt ? `Normalized at ${s.normalizedAt.toLocaleTimeString()}, flat within ±${s.normFlatness.toFixed(2)} dB.` : ''}</p>
        <p>The analyzer will average 8 sweeps and read the loss at every 1 MHz across the three bands.</p>`,
      action: `
        <ol>
          <li><b>Remove the jumper</b>. Leave the adaptors on the analyzer.</li>
          <li>Connect the <b>cable under test</b> straight onto the two adaptors, from <b>GEN OUTPUT</b> to <b>RF INPUT</b>.
          No extra adaptors.</li>
        </ol>`,
      fields: [
        { id: 'cableId', label: 'Serial number', placeholder: 'e.g. ANT-50-014 — needed to save to history' },
        { id: 'lengthFt', label: 'Length (ft)', type: 'number', placeholder: 'optional' },
        { id: 'cableType', label: 'Cable type', type: 'select', options: [['9913F7', 'Belden 9913F7'], ['', 'Other / unknown']] },
      ],
      connection: 'dut',
      attention: ['gen', 'rf'],
      button: 'Measure',
      async run(ctx) {
        const { panel, inst, form } = ctx;
        ctx.say('Sweeping the cable under test');
        const trace = await inst.sweep(8);
        panel.setTrace(trace.points, trace);
        if (!trace.normalized) throw new Error('Normalize is off on the analyzer. Go back and normalize again.');

        const lengthFt = Number(form.lengthFt) > 0 ? Number(form.lengthFt) : null;
        const result = analyze(trace, { stepMHz: 1, cableType: form.cableType, lengthFt });
        if (result.average < -40) {
          throw new Error(
            `The signal dropped ${(-result.average).toFixed(0)} dB, which looks like an open connection rather than cable loss. ` +
              'Check both ends of the cable and try again.'
          );
        }
        const warnings = [];
        if (result.average > -0.05 && (!lengthFt || lengthFt > 3)) {
          warnings.push('Almost no loss measured. Is the jumper still connected instead of the cable?');
        }
        if (result.average > 0.1) {
          warnings.push('The cable measured a gain, which a passive cable cannot have. Normalize again and re-measure.');
        }
        warnings.forEach((w) => ctx.log(w, 'warn'));

        await markBandCentres(ctx, trace, result.bands);
        for (const band of result.bands) {
          ctx.log(`${band.name} MHz: average ${fmtDb(band.average)}, worst ${fmtDb(band.worst.db)} at ${band.worst.mhz} MHz`);
        }

        const last = {
          at: new Date(),
          cableId: (form.cableId || '').trim(),
          lengthFt,
          cableType: form.cableType,
          normFlatness: ctx.state.normFlatness,
          analyzer: ctx.analyzer,
          trace,
          result,
          warnings,
        };
        ctx.state.last = last;
        ctx.history.push(last);
        const samples = result.bands.flatMap((b) => b.samples.map((x) => [x.mhz, +x.db.toFixed(3)]));
        await saveToHistory(ctx, last, summaryRow(last), { loss_db_by_mhz: samples });
        ctx.say(`Line-loss ${tapeDb(result.average)} dB`);
      },
    },

    {
      id: 'result',
      title: 'Result — mark the cable',
      result: true,
      action: (s) => `
        <ol>
          <li>Disconnect the cable from the analyzer.</li>
          <li>On <b>both ends</b>, 1&Prime; from the connector, put a flag of electrical tape and write
          <b>${s.last ? tapeDb(s.last.result.average) : '—'} dB</b>.</li>
        </ol>`,
      button: 'Test another cable',
      next: 'measure',
      clearFields: ['cableId'],
      secondary: { label: 'Finish', title: 'Turn the TG and Normalize off and hand the analyzer back', action: 'finish' },
    },
  ],
};
