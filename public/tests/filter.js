// UHF channel bandpass filters: the Microwave Filter Company 3278(3)D(N)(50),
// 3-cavity, N female both ends, 50 Ω, factory tuned to one US DTV channel and
// retunable to any of 14–36 (data sheet 3278D). A channel is 6 MHz wide: channel
// n runs from 470 + 6(n − 14) MHz. From the sheet, for the 3-cavity model:
//   channel insertion loss   2.0 dB max
//   rejection                25 dB typical at Fo ± 11 MHz
//   return loss              14 dB min (VSWR 1.5)
// Rejection is only given as typical, so it is judged on the shop's limits:
// Pass at 25 dB or more, Check from 20 dB.
//
// Two tests and a suite that runs both:
//   Filter Insertion Loss & Rejection: through two N test leads, normalized joined
//     by an N barrel, swept 440–640 MHz (every channel and its ±11 MHz points, at
//     a third of a MHz a point). It also finds where the filter is actually tuned,
//     which catches one retuned to another channel than its label says.
//   Filter Return Loss: through the VB1032 with a 50 Ω load on the far end, judged
//     on the worst point in the channel; the same bridge calibration as Cable VSWR.

import {
  mean, escHtml, titleCase, traceAt, setupSweep, levelAcrossBands, storeReference,
  bandChart, downloadCsv, analyzerColumns, saveToHistory, savedStatus, fullHistoryLink,
} from './common.js';
import { createVswrTest, fmtVswr, vswrFromRl } from './vswr.js';
import { createSuite } from './suite.js';

const RESPONSE_ID = 'filter-response';
const SPAN = { startHz: 440e6, stopHz: 640e6 };
const SWEEP = { id: 'sweep', name: '440–640', lo: 440, hi: 640 };
const TG_DBM = -20;
const LOSS = { pass: 2.0, check: 2.5 }; // 2.0 dB max; Check allows for the leads and the analyzer
const REJECT = { pass: 25, check: 20, offset: 11 };
const RL_MIN_DB = 14;
const GEAR = { type: 'Bandpass Filter', maker: 'Microwave Filter Company' };

const channel = (ch) => {
  const lo = 470 + 6 * (ch - 14);
  return { ch, lo, hi: lo + 6, fo: lo + 3 };
};
/** One entry per channel the filter can be tuned to. */
export const FILTERS = Array.from({ length: 23 }, (_, i) => {
  const c = channel(14 + i);
  return { id: `mfc-3278-3-ch${c.ch}`, ...c, label: `Microwave Filter Co. 3278(3)D(N)(50) · channel ${c.ch} · ${c.lo}–${c.hi} MHz` };
});
const filterOf = (form) => FILTERS.find((f) => f.id === form.filter) ?? FILTERS[3]; // channel 17, the shop's
const channelOfMHz = (mhz) => (mhz >= 470 && mhz < 608 ? 14 + Math.floor((mhz - 470) / 6) : null);

const FIELDS = [
  { id: 'filter', label: 'Filter (match the label on it)', type: 'select', options: FILTERS.map((f) => [f.id, f.label]), default: 'mfc-3278-3-ch17' },
  { id: 'cableId', label: 'Serial number', placeholder: 'optional — needed to save to history' },
];

const VERDICTS = [
  { label: 'Pass', tone: 'ok' },
  { label: 'Check', tone: 'warn' },
  { label: 'Fail', tone: 'bad' },
];
const RANK = { ok: 0, warn: 1, bad: 2 };
const worse = (a, b) => (RANK[b.tone] > RANK[a.tone] ? b : a);
const lossVerdict = (db) => (db <= LOSS.pass ? VERDICTS[0] : db <= LOSS.check ? VERDICTS[1] : VERDICTS[2]);
const rejectVerdict = (db) => (db >= REJECT.pass ? VERDICTS[0] : db >= REJECT.check ? VERDICTS[1] : VERDICTS[2]);

/** Loss in the channel, rejection either side, and where the passband actually sits. */
export function analyzeFilter(trace, f) {
  const lossAt = (mhz) => -traceAt(trace, mhz);
  const inChannel = [];
  for (let m = f.lo; m <= f.hi + 1e-9; m += 0.25) inChannel.push({ mhz: +m.toFixed(2), db: lossAt(m) });
  const worst = inChannel.reduce((a, b) => (b.db > a.db ? b : a));
  // the passband: the least loss near the label's channel, then out to 3 dB more either side
  let best = { mhz: f.fo, db: lossAt(f.fo) };
  for (let m = f.fo - 20; m <= f.fo + 20; m += 0.25) if (m >= SWEEP.lo && m <= SWEEP.hi && lossAt(m) < best.db) best = { mhz: m, db: lossAt(m) };
  let lo3 = best.mhz;
  let hi3 = best.mhz;
  while (lo3 - 0.25 >= SWEEP.lo && lossAt(lo3 - 0.25) <= best.db + 3) lo3 -= 0.25;
  while (hi3 + 0.25 <= SWEEP.hi && lossAt(hi3 + 0.25) <= best.db + 3) hi3 += 0.25;
  const centre = (lo3 + hi3) / 2;
  return {
    loss: worst,
    averageLoss: mean(inChannel.map((p) => p.db)),
    below: { mhz: f.fo - REJECT.offset, db: lossAt(f.fo - REJECT.offset) },
    above: { mhz: f.fo + REJECT.offset, db: lossAt(f.fo + REJECT.offset) },
    centre,
    bandwidth3: hi3 - lo3,
    tunedTo: channelOfMHz(centre),
  };
}

// --- Filter Insertion Loss & Rejection ---------------------------------------

function responseRow(m) {
  const a = m.result;
  return {
    time: m.at.toISOString(),
    serial: m.cableId,
    model: '3278(3)D(N)(50)',
    channel: m.filter.ch,
    channel_loss_db: +a.loss.db.toFixed(2),
    channel_loss_worst_mhz: a.loss.mhz,
    rejection_below_db: +a.below.db.toFixed(1),
    rejection_above_db: +a.above.db.toFixed(1),
    centre_mhz: +a.centre.toFixed(2),
    bandwidth_3db_mhz: +a.bandwidth3.toFixed(2),
    tuned_to_channel: a.tunedTo ?? '',
    verdict: m.verdict.label,
    norm_flatness_db: m.normFlatness === undefined ? '' : +m.normFlatness.toFixed(3),
    ...analyzerColumns(m.analyzer),
  };
}

function renderResponse(state, history) {
  const last = state.last;
  if (!last) return '';
  const { result: a, filter: f } = last;
  const v = last.verdict;
  const row = (name, value, should, verdict) => `<tr><td>${name}</td><td><b>${value}</b></td><td>${should}</td><td class="${verdict.tone === 'ok' ? 'ok-text' : 'bad-text'}">${verdict.label}</td></tr>`;
  const hero = `
    <div class="result-hero">
      <div class="result-label">Channel ${f.ch} Filter${last.cableId ? ` · ${escHtml(last.cableId)}` : ''}</div>
      <div class="result-value">${a.loss.db.toFixed(1)}<span> dB loss</span></div>
      <div class="result-sub">worst in channel ${f.ch} (${f.lo}–${f.hi} MHz) at ${a.loss.mhz} MHz · rejection ${a.below.db.toFixed(0)} dB below, ${a.above.db.toFixed(0)} dB above</div>
      <div class="result-extremes"><span class="best"><b>Tuned to</b> ${a.centre.toFixed(1)} MHz${a.tunedTo ? ` (channel ${a.tunedTo})` : ''}</span></div>
      <div class="verdict verdict-${v.tone}">${escHtml(v.label)}</div>
    </div>
    ${(last.warnings ?? []).map((w) => `<div class="alert warn">${escHtml(w)}</div>`).join('')}
    ${savedStatus(last)}`;
  const hist = history.slice().reverse()
    .map((h) => `<tr><td>${h.filter.ch}</td><td>${escHtml(h.cableId || '—')}</td><td><b>${h.result.loss.db.toFixed(1)} dB</b></td><td>${Math.min(h.result.below.db, h.result.above.db).toFixed(0)} dB</td><td>${escHtml(h.verdict.label)}</td><td>${h.at.toLocaleTimeString()}</td></tr>`)
    .join('');
  const details = `
    ${bandChart({
      value: (m) => Math.max(-60, Math.min(2, traceAt(last.trace, m))),
      bands: [{ lo: f.lo, hi: f.hi }],
      // ±40 MHz around the channel, kept inside the sweep for the channels at either end
      fMin: Math.max(SWEEP.lo, f.fo - 40),
      fMax: Math.min(SWEEP.hi, f.fo + 40),
      yMin: -60,
      yMax: 2,
      yStep: 10,
      yUnit: 'dB',
      vlines: [{ f: f.fo - REJECT.offset, label: `−${REJECT.offset}` }, { f: f.fo + REJECT.offset, label: `+${REJECT.offset}` }],
      lines: [
        { y: -LOSS.pass, label: `−${LOSS.pass} dB`, cls: 'limit' },
        { y: -REJECT.pass, label: `−${REJECT.pass} dB`, cls: 'limit' },
      ],
      label: `Response of the channel ${f.ch} filter`,
    })}
    <table class="data">
      <thead><tr><th>Check</th><th>Reading</th><th>Should be</th><th>Verdict</th></tr></thead>
      <tbody>
        ${row(`Loss in channel ${f.ch}`, `${a.loss.db.toFixed(2)} dB`, `≤ ${LOSS.pass} dB`, lossVerdict(a.loss.db))}
        ${row(`Rejection at ${a.below.mhz} MHz`, `${a.below.db.toFixed(1)} dB`, `≥ ${REJECT.pass} dB (typical)`, rejectVerdict(a.below.db))}
        ${row(`Rejection at ${a.above.mhz} MHz`, `${a.above.db.toFixed(1)} dB`, `≥ ${REJECT.pass} dB (typical)`, rejectVerdict(a.above.db))}
      </tbody>
    </table>
    <p class="fine">Loss is the worst point across the 6 MHz channel; rejection is read ${REJECT.offset} MHz either side of the
    channel centre (${f.fo} MHz). Microwave Filter rates the 3-cavity 3278 at ${LOSS.pass} dB loss max and ${REJECT.pass} dB rejection typical,
    so loss up to ${LOSS.check} dB and rejection down to ${REJECT.check} dB are a Check. "Tuned to" is the middle of its 3 dB passband
    (${a.bandwidth3.toFixed(1)} MHz wide).</p>
    ${history.length
      ? `<details class="history" ${history.length > 1 ? 'open' : ''}><summary>${titleCase('Filters tested this session')} (${history.length})</summary>
          <table class="data"><thead><tr><th>Channel</th><th>Serial</th><th>Loss</th><th>Rejection</th><th>Verdict</th><th>Time</th></tr></thead><tbody>${hist}</tbody></table>
          <button class="btn small" data-action="csv">Download session CSV</button></details>`
      : ''}
    ${fullHistoryLink(RESPONSE_ID)}`;
  return { hero, details };
}

export const filterResponse = {
  id: RESPONSE_ID,
  group: 'Accessory',
  name: 'Filter Insertion Loss & Rejection',
  summary: 'Loss through a UHF channel bandpass filter, its rejection either side, and the channel it is really tuned to.',
  gear: GEAR,
  bands: [SWEEP],
  renderResult: renderResponse,
  actions: { csv: (state, history) => downloadCsv(history.map(responseRow), RESPONSE_ID) },
  steps: [
    {
      id: 'normalize',
      title: 'Normalize the Test Leads',
      intro: `
        <p>Normalizing measures the analyzer and both test leads and calls that <b>0 dB</b>. Then the barrel comes out and
        the filter goes between the leads, so the reading is the filter's own loss.</p>
        <p>Sweep: <b>440 – 640 MHz</b>, every channel from 14 to 36 with room either side, tracking generator at <b>${TG_DBM} dBm</b>.</p>`,
      action: `
        <ol>
          <li>Make sure the analyzer has been <b>on for 30 minutes</b>.</li>
          <li>Screw an <b>N male–N male test lead</b> straight onto <b>GEN OUTPUT</b> and another onto <b>RF INPUT</b>. No adaptors.</li>
          <li>Join the two leads' free ends with an <b>N female–female barrel</b>.</li>
        </ol>`,
      connection: 'nleads-barrel',
      attention: ['gen', 'rf'],
      calibration: { standard: 'Two N test leads joined by an N barrel', span: SPAN, rbwKHz: 100, attDb: 0, refDbm: -20, tgDbm: TG_DBM, refPosPct: 100, bands: [SWEEP], tolDb: 0.1 },
      button: 'Normalize',
      async run(ctx) {
        const { panel, inst } = ctx;
        await setupSweep(ctx, { refDbm: -20, rbwKHz: 100, attDb: 0, span: SPAN, bands: [SWEEP], tgDbm: TG_DBM });
        ctx.say('Checking the signal through the leads');
        const raw = await inst.sweep(2);
        panel.setTrace(raw.points, raw);
        const thru = levelAcrossBands(raw, [SWEEP]);
        ctx.log(`Through the leads: ${thru.toFixed(1)} dBm (generator at ${TG_DBM} dBm)`);
        if (thru < TG_DBM - 15) {
          throw new Error(`Only ${thru.toFixed(1)} dBm is arriving at RF INPUT. Check both leads are tight on the analyzer and joined by the barrel, then try again.`);
        }
        await storeReference(ctx, { refPosPct: 100 });
        ctx.say('Verifying the normalization is flat');
        const check = await inst.sweep(4);
        panel.setTrace(check.points, check);
        if (!check.normalized) throw new Error('The analyzer reports Normalize is off after storing the reference.');
        let spread = 0;
        for (let m = SWEEP.lo; m <= SWEEP.hi; m++) spread = Math.max(spread, Math.abs(traceAt(check, m)));
        ctx.state.normalizedAt = new Date();
        ctx.state.normFlatness = spread;
        ctx.log(`Normalized: flat within ±${spread.toFixed(2)} dB`, spread > 0.15 ? 'warn' : 'ok');
      },
    },
    {
      id: 'measure',
      title: 'Measure the Filter',
      intro: (s) => `
        <p>Normalization is held, so you can test one filter after another, any channel.
        ${s.normalizedAt ? `Normalized at ${s.normalizedAt.toLocaleTimeString()}, flat within ±${s.normFlatness.toFixed(2)} dB.` : ''}</p>
        <p>Pick the channel printed on the filter's label (the number after the dash: <b>3278(3)D(N)(50)-17</b> is channel 17).</p>`,
      action: `
        <ol>
          <li><b>Take the barrel off</b> and keep it for next time.</li>
          <li>Connect the <b>GEN lead</b> to one end of the filter and the <b>RF lead</b> to the other. Either way round.</li>
          <li>Keep the filter on the bench, away from the analyzer's screen and fans.</li>
        </ol>`,
      fields: FIELDS,
      connection: (form) => `nleads-filter:${filterOf(form).ch}`,
      attention: [],
      button: 'Measure',
      async run(ctx) {
        const { panel, inst, state, form } = ctx;
        const f = filterOf(form);
        ctx.inst.hint?.({ filter: { fo: f.fo } });
        panel.setBands([{ lo: f.lo, hi: f.hi }]);
        ctx.say(`Sweeping the channel ${f.ch} filter`);
        const trace = await inst.sweep(4);
        panel.setTrace(trace.points, trace);
        if (!trace.normalized) throw new Error('Normalize is off on the analyzer. Go back and normalize the leads again.');
        const a = analyzeFilter(trace, f);
        if (a.loss.db < 0.05 && a.below.db < 1 && a.above.db < 1) {
          throw new Error('The signal came through untouched, as if the barrel were still joining the leads. Put the filter between them.');
        }
        const warnings = [];
        if (a.tunedTo !== f.ch) {
          warnings.push(`This filter passes best around ${a.centre.toFixed(1)} MHz${a.tunedTo ? `, which is channel ${a.tunedTo}` : ''}, not channel ${f.ch}. Check the label, and the channel you picked.`);
        }
        const verdict = [lossVerdict(a.loss.db), rejectVerdict(a.below.db), rejectVerdict(a.above.db)].reduce(worse);
        ctx.log(`Channel ${f.ch}: loss ${a.loss.db.toFixed(2)} dB (worst at ${a.loss.mhz} MHz), rejection ${a.below.db.toFixed(1)} / ${a.above.db.toFixed(1)} dB, tuned to ${a.centre.toFixed(1)} MHz`, verdict.tone === 'ok' ? 'ok' : 'warn');
        warnings.forEach((w) => ctx.log(w, 'warn'));
        const last = { at: new Date(), filter: f, cableId: (form.cableId || '').trim(), result: a, verdict, warnings, trace, normFlatness: state.normFlatness, analyzer: ctx.analyzer };
        state.last = last;
        ctx.history.push(last);
        await saveToHistory(ctx, last, responseRow(last), { loss_db_by_mhz: Array.from({ length: 201 }, (_, i) => [440 + i, +(-traceAt(trace, 440 + i)).toFixed(2)]) });
        ctx.say(`Channel ${f.ch} filter: ${verdict.label}`);
      },
    },
    {
      id: 'result',
      title: 'Result — Filter',
      result: true,
      action: `
        <ol>
          <li>Take the filter off the leads.</li>
          <li>Check or Fail? Re-seat both N connectors and measure it again before setting it aside.</li>
          <li>Next filter: press <b>Test Another Filter</b>. No need to normalize again.</li>
        </ol>`,
      button: 'Test Another Filter',
      next: 'measure',
      clearFields: ['cableId'],
      secondary: { label: 'Finish', title: 'Turn the TG and Normalize off and hand the analyzer back', action: 'finish' },
    },
  ],
};

// --- Filter Return Loss -------------------------------------------------------

export const filterReturnLoss = createVswrTest({
  id: 'filter-return-loss',
  kind: 'filter',
  noun: 'filter',
  group: 'Accessory',
  name: 'Filter Return Loss',
  summary: 'How well a UHF channel bandpass filter matches 50 Ω in its channel, through the VB1032.',
  gear: GEAR,
  connection: (form) => `bridge-filter:${filterOf(form).ch}`,
  // the bridge's usual sweep and calibration, so it carries over from Cable VSWR and Attenuator VSWR
  calibrateBands: [{ id: 'uhf', name: 'Channels 14–36', lo: 470, hi: 608 }],
  measureFields: FIELDS,
  limits: [],
  setupFor(form) {
    const f = filterOf(form);
    const max = vswrFromRl(-RL_MIN_DB);
    return {
      label: `channel ${f.ch} filter`,
      bands: [{ id: 'channel', name: `Channel ${f.ch}`, lo: f.lo, hi: f.hi }],
      limits: [
        { max, label: 'Pass', tone: 'ok', note: `At least ${RL_MIN_DB} dB return loss (VSWR ${fmtVswr(max)}) across channel ${f.ch}, as rated.` },
        { max: 2.0, label: 'Check', tone: 'warn', note: 'Below its rating. Re-seat the adaptor and the load, then measure again.' },
        { max: Infinity, label: 'Fail', tone: 'bad', note: 'A poor match in its own channel: likely detuned or damaged. Set it aside.' },
      ],
    };
  },
  chartFor: (su) => ({ fMin: su.bands[0].lo - 12, fMax: su.bands[0].hi + 12 }),
  simHint: (su) => ({ band: { lo: su.bands[0].lo, hi: su.bands[0].hi } }),
  edges: true,
  loadAdvice: 'Use an N 50 Ω load rated to at least 1 GHz screwed straight onto the DUT port,',
  openWarning: 'Nearly everything reflected. Is the filter on the DUT port, with the 50 Ω load on its other end?',
  measureIntro: `
    <p>Pick the channel printed on the filter's label. Outside its channel a bandpass filter reflects almost everything, so only
    the channel itself is judged, on its worst point. Microwave Filter rates it at ${RL_MIN_DB} dB return loss minimum.</p>`,
  measureAction: `
    <ol>
      <li>Take the 50 Ω load off the bridge.</li>
      <li>Screw an <b>N male–male adaptor</b> onto the bridge's <b>DUT</b> port, and the filter onto that. Either end.</li>
      <li>Screw the <b>N 50 Ω load</b> onto the filter's other end.</li>
    </ol>`,
  resultAction: `
    <ol>
      <li>Take the load and the filter off the bridge.</li>
      <li>Check or Fail? Re-seat everything and measure again before setting it aside.</li>
      <li>Next filter: press <b>Test another filter</b>. No need to calibrate again.</li>
    </ol>`,
  footnote: 'Judged on the worst VSWR across the 6 MHz channel; the plot shows a little either side, where a bandpass filter reflects nearly everything.',
});

// --- the suite ---------------------------------------------------------------

export const filterSuite = createSuite({
  id: 'suite-filter',
  group: 'Accessory',
  name: 'Filter Check',
  summary: 'Everything for a UHF channel filter: loss and rejection through the leads, then return loss on the bridge.',
  gear: GEAR,
  parts: [
    { key: 'response', test: filterResponse },
    { key: 'match', test: filterReturnLoss },
  ],
  resultAction: () => `
    <ol>
      <li>Take the load and the filter off the bridge.</li>
      <li>Check or Fail? Re-seat everything and run the check again before setting it aside.</li>
      <li>Next filter: press <b>Test Another</b>. It starts again at normalizing the leads, because the bridge calibration replaced it.</li>
    </ol>`,
});
