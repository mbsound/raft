// VSWR through a Rigol VB1032 bridge: cables (into a 50 Ω load), antennas,
// attenuators. The LPDA and omni antenna tests are built in antennas.js.
//
// This analyzer's VSWR measurement option is not licensed (`:SYST:OPT?` lists
// VSWR-DSA800 as an inactive trial), so the instrument's Meas › VSWR screen
// is not available. It does not need to be: that screen stores a sweep with
// the DUT port open ("Cal Open") and subtracts it from a sweep with the device
// connected. Storing the open-port sweep as the normalization reference does
// the same thing with the tracking generator alone — the normalized trace is
// the return loss — and the app turns return loss into VSWR:
//
//   |Γ| = 10^(RL/20)      VSWR = (1 + |Γ|) / (1 − |Γ|)
//
// The bridge's directivity (≥ 30 dB, VB1032 User's Guide) is the best return
// loss it can resolve, so VSWR below about 1.07 reads as ~1.07.

import {
  BANDS, SPAN, MENUS, mean, escHtml, titleCase, bandFrequencies, traceAt,
  setupSweep, levelAcrossBands, storeReference, markBandCentres,
  bandChart, downloadCsv, analyzerColumns, saveToHistory, savedStatus, serialHistoryTable, fullHistoryLink,
} from './common.js';
import { ATTENUATORS, ATTENUATOR_RANGE } from './attenuator.js';

// Past this a VSWR figure means nothing more than "reflects nearly everything", and the number
// runs away (0.01 dB from total reflection is over 1700). Left uncapped, one such point in a
// range drags an average that should read 1.5 up past 20.
export const VSWR_MAX = 20;

/** VSWR from return loss in dB (negative = power reflected less than all of it), at most VSWR_MAX. */
export function vswrFromRl(rlDb) {
  const gamma = Math.min((VSWR_MAX - 1) / (VSWR_MAX + 1), 10 ** (Math.min(0, rlDb) / 20));
  return (1 + gamma) / (1 - gamma);
}

// A reflection this far down is better than the bridge can tell apart from nothing at all (its
// own leakage sits around 30 dB down). It is what a sweep of plain noise looks like: the bridge
// has come off the analyzer since calibrating. Read as a result, that is a perfect 1.01.
const NOTHING_BACK_DB = -40;
const NOTHING_BACK = 'Nothing is coming back from the bridge at all, which no real part does. Check the bridge is still connected to GEN OUTPUT and RF INPUT, then try again. If it has been moved, calibrate again.';

export const fmtVswr = (v) => (!Number.isFinite(Number(v)) ? '—' : v >= VSWR_MAX - 1e-9 ? `>${VSWR_MAX}` : Number(v).toFixed(2));

export function analyzeVswr(trace, bands, stepMHz = 1) {
  const perBand = bands.map((band) => {
    const samples = bandFrequencies(band, stepMHz).map((mhz) => {
      const rl = traceAt(trace, mhz);
      return { mhz, rl, vswr: vswrFromRl(rl) };
    });
    const worst = samples.reduce((w, s) => (s.vswr > w.vswr ? s : w));
    return { ...band, points: samples.length, samples, worst, averageVswr: mean(samples.map((s) => s.vswr)), averageRl: mean(samples.map((s) => s.rl)) };
  });
  // ranges can overlap (DC–500 sits inside DC–1000): count each frequency once overall
  const all = [...new Map(perBand.flatMap((b) => b.samples).map((x) => [x.mhz, x])).values()];
  return {
    stepMHz,
    points: all.length,
    bands: perBand,
    worst: all.reduce((w, s) => (s.vswr > w.vswr ? s : w)),
    best: all.reduce((b, s) => (s.vswr < b.vswr ? s : b)),
    averageVswr: mean(all.map((s) => s.vswr)),
    averageRl: mean(all.map((s) => s.rl)),
  };
}

/**
 * The worst a load may read and still be fit to judge against our limits.
 * Real terminators get worse toward 1 GHz (their body and connector add a
 * little inductance and capacitance a DC ohmmeter cannot see); one at 1.3
 * moves a 1.5 or 2.0 verdict very little. The bridge itself resolves ~1.07.
 */
const LOAD_OK_VSWR = 1.3;

const verdictFor = (limits, vswr) => limits.find((l) => vswr <= l.max) ?? limits[limits.length - 1];
const TONE_RANK = { ok: 0, warn: 1, bad: 2 };

/**
 * Where an antenna is actually tuned: its best match inside `fMin`–`fMax`,
 * and the unbroken stretch around it that stays within `limit`.
 */
export function tuning(trace, fMin, fMax, limit) {
  const pts = [];
  for (let f = Math.ceil(fMin); f <= fMax; f++) pts.push({ mhz: f, vswr: vswrFromRl(traceAt(trace, f)) });
  const bestIdx = pts.reduce((b, p, i) => (p.vswr < pts[b].vswr ? i : b), 0);
  let lo = bestIdx;
  let hi = bestIdx;
  if (pts[bestIdx].vswr <= limit) {
    while (lo > 0 && pts[lo - 1].vswr <= limit) lo--;
    while (hi < pts.length - 1 && pts[hi + 1].vswr <= limit) hi++;
  }
  return {
    best: pts[bestIdx],
    within: pts[bestIdx].vswr <= limit ? { lo: pts[lo].mhz, hi: pts[hi].mhz } : null,
  };
}

/**
 * Build a VSWR test. `kind` is 'cable' or 'antenna'; the differences are the
 * hookup, the fields, the pass limits and (antennas only) an off-air check.
 * `cfg.calibrate` swaps the open-port standard for another (an active antenna's
 * DC block and bias tee); a band with its own `limits` is judged on them, and
 * the verdict is the worst band's.
 */
export function createVswrTest(cfg) {
  const { id, kind, limits, bands: testBands = BANDS } = cfg;
  const noun = cfg.noun ?? (kind === 'cable' ? 'cable' : 'antenna');
  // the sweep and the open-port calibration are fixed per test; what is judged
  // can depend on what the tech picks on the Measure step (the dipole test)
  const span = cfg.span ?? SPAN;
  const calBands = cfg.calibrateBands ?? testBands;
  const keepsHistory = cfg.history !== false;
  // the figure the verdict and headline use: worst-case (default) or the average across the range
  const byAverage = cfg.judgeBy === 'average';
  const judged = (r) => (byAverage ? r.averageVswr : r.worst.vswr);
  const setupFor = (form) => (cfg.setupFor ? cfg.setupFor(form) : { bands: testBands, limits });

  function summaryRow(m) {
    const r = m.result;
    return {
      time: m.at.toISOString(),
      ...(keepsHistory ? { serial: m.cableId } : {}),
      ...(kind === 'cable'
        ? { length_ft: m.lengthFt ?? '', cable_type: m.cableType ?? '' }
        : { model: m.model ?? '' }),
      worst_vswr: +r.worst.vswr.toFixed(3),
      worst_mhz: r.worst.mhz,
      worst_rl_db: +r.worst.rl.toFixed(2),
      average_vswr: +r.averageVswr.toFixed(3),
      // judged on a range picked with the model (dipoles, helicals): record that range;
      // otherwise one column per fixed band
      ...(cfg.setupFor && !cfg.bands
        ? {
            rated_lo_mhz: Math.min(...m.bands.map((b) => b.lo)),
            rated_hi_mhz: Math.max(...m.bands.map((b) => b.hi)),
            limit_vswr: +m.limits[0].max.toFixed(3),
            best_mhz: r.best.mhz,
            best_vswr: +r.best.vswr.toFixed(3),
            ...(cfg.tuning
              ? { within_limit_lo_mhz: m.tuning?.within?.lo ?? '', within_limit_hi_mhz: m.tuning?.within?.hi ?? '' }
              : {}),
          }
        : Object.fromEntries(testBands.map((b) => {
            const band = r.bands.find((x) => x.id === b.id);
            return [`worst_vswr_${b.lo}_${b.hi}`, band ? +band.worst.vswr.toFixed(3) : ''];
          }))),
      verdict: m.verdict.label,
      load_check_vswr: m.loadCheck === undefined ? '' : +m.loadCheck.toFixed(3),
      ...(kind === 'antenna' ? { offair_warning: m.offAir?.length ? m.offAir.map((o) => `${o.lo}-${o.hi}`).join(' ') : '' } : {}),
      ...analyzerColumns(m.analyzer),
    };
  }

  function renderResult(state, history) {
    const last = state.last;
    if (!last) return '';
    const r = last.result;
    const v = last.verdict;
    const lim = last.limits ?? limits;
    const t = last.tuning;
    const rows = r.bands
      .map((b) => `<tr><td>${b.label ?? `${b.lo}–${b.hi} MHz`}</td><td><b>${fmtVswr(b.worst.vswr)}</b> <small>@ ${b.worst.mhz}${b.typical ? ` · typ. ${fmtVswr(b.typical)}` : ''}</small></td><td>${fmtVswr(b.averageVswr)}</td><td>${b.worst.rl.toFixed(1)} dB</td></tr>`)
      .join('');
    const hero = `
      <div class="result-hero">
        <div class="result-label">${byAverage ? 'Average' : 'Worst'} VSWR${[last.antennaLabel, last.cableId].filter(Boolean).map((x) => ` · ${escHtml(x)}`).join('')}</div>
        <div class="result-value">${fmtVswr(judged(r))}<span> : 1</span></div>
        <div class="result-sub">${byAverage
          ? `across ${Math.min(...r.bands.map((b) => b.lo))}–${Math.max(...r.bands.map((b) => b.hi))} MHz, ${r.points} points`
          : `at ${r.worst.mhz} MHz (return loss ${r.worst.rl.toFixed(1)} dB) · average ${fmtVswr(r.averageVswr)} over ${r.points} points`}</div>
        ${byAverage
          ? `<div class="result-extremes">
              <span class="best"><b>Best</b> ${fmtVswr(r.best.vswr)} at ${r.best.mhz} MHz</span>
              <span class="worst"><b>Worst</b> ${fmtVswr(r.worst.vswr)} at ${r.worst.mhz} MHz</span>
            </div>`
          : ''}
        <div class="verdict verdict-${v.tone}">${escHtml(v.label)}</div>
        <div class="result-sub">${escHtml(v.note)}</div>
        ${t
          ? `<div class="result-sub"><b>Tuned to:</b> ${
              t.within
                ? `within ${fmtVswr(lim[0].max)} from ${t.within.lo} to ${t.within.hi} MHz`
                : `nowhere within ${fmtVswr(lim[0].max)}; its best is ${fmtVswr(t.best.vswr)} at ${t.best.mhz} MHz`
            }</div>`
          : ''}
      </div>
      ${(last.warnings ?? []).map((w) => `<div class="alert warn">${escHtml(w)}</div>`).join('')}
      ${keepsHistory ? savedStatus(last) : ''}`;
    const top = Math.max(lim[lim.length - 2].max + 0.5, Math.min(6, Math.ceil(r.worst.vswr + 0.3)));
    const hist = history
      .slice()
      .reverse()
      .map((h) => `<tr><td>${escHtml((keepsHistory ? h.cableId : h.antennaLabel) || '—')}</td><td><b>${fmtVswr(judged(h.result))}</b></td><td>${escHtml(h.verdict.label)}</td><td>${h.at.toLocaleTimeString()}</td></tr>`)
      .join('');
    const details = `
      ${keepsHistory ? serialHistoryTable(last, {
        unitLabel: byAverage ? 'Average VSWR' : 'Worst VSWR',
        show: (p) => fmtVswr(byAverage ? p.average_vswr : p.worst_vswr),
        delta: (p, first) => {
          const d = byAverage ? p.average_vswr - first.average_vswr : p.worst_vswr - first.worst_vswr;
          return `${d > 0.005 ? '+' : ''}${d.toFixed(2)}`;
        },
        drift: (first) => {
          const d = byAverage ? r.averageVswr - first.average_vswr : r.worst.vswr - first.worst_vswr;
          return `${byAverage ? 'Average' : 'Worst'} VSWR has changed ${d > 0.005 ? '+' : ''}${d.toFixed(2)} since the first one${d > 0.3 ? ` — the ${noun} may be degrading` : ''}.`;
        },
      }) : ''}
      ${bandChart({
        value: (f) => Math.min(top, vswrFromRl(traceAt(last.trace, f))),
        bands: last.bands,
        yMin: 1,
        yMax: top,
        yStep: top > 4 ? 1 : 0.5,
        yUnit: 'VSWR',
        lines: [
          ...lim.slice(0, -1).map((l) => ({ y: l.max, label: `${l.max.toFixed(2)} ${l.label.toLowerCase()} limit`, cls: 'limit' })),
          ...(byAverage ? [{ y: r.averageVswr, label: `average ${fmtVswr(r.averageVswr)}` }] : []),
        ],
        marks: byAverage
          ? [
              { f: r.best.mhz, y: Math.min(top, r.best.vswr), label: `best ${r.best.mhz}`, cls: 'best' },
              { f: r.worst.mhz, y: Math.min(top, r.worst.vswr), label: `worst ${r.worst.mhz}`, cls: 'worst' },
            ]
          : [],
        label: 'VSWR versus frequency',
        edges: cfg.edges ?? kind === 'antenna',
        vlines: cfg.chartVlines ?? [],
        ...(last.chart ?? cfg.chart ?? {}),
      })}
      <table class="data">
        <thead><tr><th>Band</th><th>Worst VSWR</th><th>Average</th><th>Worst RL</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${last.loadCheck !== undefined ? `<p class="fine">Setup check with the 50 Ω load: VSWR ${fmtVswr(last.loadCheck)}.</p>` : ''}
      ${cfg.footnote ? `<p class="fine">${cfg.footnote}</p>` : ''}
      ${history.length
        ? `<details class="history" ${history.length > 1 ? 'open' : ''}><summary>${titleCase(`${noun}s tested this session`)} (${history.length})</summary>
            <table class="data"><thead><tr><th>${keepsHistory ? 'Serial' : 'Model'}</th><th>${byAverage ? 'Average' : 'Worst'} VSWR</th><th>Verdict</th><th>Time</th></tr></thead><tbody>${hist}</tbody></table>
            <button class="btn small" data-action="csv">Download session CSV</button></details>`
        : ''}
      ${keepsHistory ? fullHistoryLink(id) : ''}`;
    return { hero, details };
  }

  const cal = cfg.calibrate ?? {};
  const fields = cfg.measureFields ? [...cfg.measureFields] : [{ id: 'cableId', label: 'Serial number', placeholder: 'needed to save to history' }];
  if (kind === 'cable') {
    fields.push(
      { id: 'lengthFt', label: 'Length (ft)', type: 'number', placeholder: 'optional' },
      { id: 'cableType', label: 'Cable type', type: 'select', options: [['Belden 9913F7', 'Belden 9913F7'], ['', 'Other / unknown']] }
    );
  } else if (!cfg.setupFor) {
    fields.push(
      { id: 'model', label: 'Antenna model', placeholder: 'optional — as written on the antenna' }
    );
  }

  return {
    id,
    group: cfg.group,
    name: cfg.name,
    summary: cfg.summary,
    // what the Equipment view files this test's gear under: { type, maker? }
    gear: cfg.gear,
    bands: testBands,
    renderResult,
    actions: { csv: (state, history) => downloadCsv(history.map(summaryRow), id) },

    steps: [
      {
        id: 'calibrate',
        title: 'Calibrate the bridge',
        intro: cal.intro ?? `
          <p>With nothing on the bridge's DUT port, all of the signal reflects back. The analyzer
          stores that sweep as <b>0 dB</b> — this is the guide's <b>Cal Open</b>. Anything you connect
          afterwards reflects less, and how much less is its <b>return loss</b>, which the app turns into VSWR.</p>
          <p>Sweep: <b>${cfg.sweepText ?? '400 MHz – 1 GHz'}</b>, tracking generator at <b>-20 dBm</b>.</p>`,
        action: cal.action ?? `
          <ol>
            <li>Make sure the analyzer has been <b>on for 30 minutes</b>.</li>
            <li>Fit the <b>VB1032 VSWR bridge</b> with the two N-N adaptors:
              bridge <b>IN</b> to <b>GEN OUTPUT</b>, bridge <b>OUT</b> to <b>RF INPUT</b>.</li>
            <li>Leave the bridge's <b>DUT</b> port <b>open</b> — nothing connected.</li>
          </ol>`,
        connection: cal.connection ?? 'bridge-open',
        attention: ['gen', 'rf'],
        // every bridge test calibrates the same way; only the sweep and what is open can differ
        calibration: { standard: cal.standard ?? 'VB1032 bridge, DUT port open', span, rbwKHz: 100, attDb: 0, refDbm: -20, refPosPct: 100, bands: calBands, tolDb: 0.5 },
        button: 'Calibrate',
        async run(ctx) {
          const { panel, inst } = ctx;
          // narrow RBW and no attenuation lower the noise floor ~21 dB (-63 → -84 dBm
          // measured), so good loads and well-matched antennas are not read as noise
          await setupSweep(ctx, { refDbm: -20, rbwKHz: 100, attDb: 0, bands: calBands, span });

          ctx.say('Checking the reflection from the open DUT port');
          const raw = await inst.sweep(2);
          panel.setTrace(raw.points, raw);
          const open = levelAcrossBands(raw, calBands);
          ctx.log(`Open-port reflection: ${open.toFixed(1)} dBm (generator at -20 dBm)`);
          if (open < -60) {
            throw new Error(
              `Almost nothing is coming back (${open.toFixed(1)} dBm). Check the bridge is fitted with IN on GEN OUTPUT and OUT on RF INPUT${cal.hookupCheck ?? ''}.`
            );
          }
          if (open > -24) {
            ctx.log('The signal is barely reduced, which looks like a direct jumper rather than the bridge. Check the hookup.', 'warn');
          }

          await storeReference(ctx, { refPosPct: 100 });
          ctx.log(cal.storedNote ?? 'Stor Ref with the DUT port open is the same as Cal Open.');
          const check = await inst.sweep(4);
          panel.setTrace(check.points, check);
          if (!check.normalized) throw new Error('The analyzer reports Normalize is off after storing the reference.');
          const spread = Math.max(...calBands.flatMap((b) => bandFrequencies(b, 1)).map((f) => Math.abs(traceAt(check, f))));
          ctx.state.calibratedAt = new Date();
          ctx.log(`Calibrated: open port flat within ±${spread.toFixed(2)} dB`, spread > 0.3 ? 'warn' : 'ok');
          ctx.say('Calibrated (Cal Open) — 0 dB at the top of the screen');
        },
      },

      {
        id: 'load-check',
        title: 'Check with the 50 Ω load',
        intro: cfg.loadIntro ?? `
          <p>A good 50 Ω load on the DUT port should reflect almost nothing. This proves the bridge,
          adaptors and load are all right before you judge any ${noun} with them. Expect a reading under
          <b>${LOAD_OK_VSWR}</b>; most loads read a little worse toward the top of the range than at the bottom, which is normal.</p>`,
        action: cfg.loadAction ?? `
          <ol>
            <li>Screw the <b>50 Ω load</b> directly onto the bridge's <b>DUT</b> port.</li>
          </ol>`,
        connection: cfg.loadConnection ?? 'bridge-load',
        attention: ['dut'],
        button: 'Check load',
        secondary: { label: 'Skip', title: 'Go straight to measuring', action: 'skip' },
        async run(ctx) {
          const { panel, inst } = ctx;
          ctx.say('Sweeping the 50 Ω load');
          // as when measuring: with the generator or Normalize off, noise reads as a perfect load
          await inst.write(':OUTP ON');
          panel.setTg(true, -20);
          const trace = await inst.sweep(4);
          panel.setTrace(trace.points, trace);
          if (!trace.normalized) throw new Error('Normalize is off on the analyzer. Go back and calibrate again.');
          const r = analyzeVswr(trace, calBands, 1);
          if (r.averageRl < NOTHING_BACK_DB) throw new Error(NOTHING_BACK);
          ctx.state.loadCheck = r.worst.vswr;
          ctx.log(`Load check: worst VSWR ${fmtVswr(r.worst.vswr)} (return loss ${r.worst.rl.toFixed(1)} dB at ${r.worst.mhz} MHz)`, r.worst.vswr <= LOAD_OK_VSWR ? 'ok' : 'warn');
          if (r.worst.rl > -10) {
            throw new Error(
              `The load reflects almost everything (return loss ${r.worst.rl.toFixed(1)} dB). Is it screwed onto the DUT port? If it is, the load is faulty.`
            );
          }
          if (r.worst.vswr > LOAD_OK_VSWR) {
            ctx.log(
              `Over ${LOAD_OK_VSWR} is more than a load should add. ${cfg.loadAdvice ?? 'Use an N-type load rated to at least 1 GHz screwed straight onto the DUT port (no BNC adaptor),'} ` +
                `check it is tight, and try another load before trusting ${noun} results.`,
              'warn'
            );
          }
        },
      },

      {
        id: 'measure',
        title: `Measure the ${noun}`,
        intro: (s) => `
          <p>Calibration is held while the bridge stays fitted, so you can test one ${noun} after another.
          ${s.calibratedAt ? `Calibrated at ${s.calibratedAt.toLocaleTimeString()}.` : ''}
          ${s.loadCheck !== undefined ? `Load check: VSWR ${fmtVswr(s.loadCheck)}.` : ''}</p>
          ${cfg.measureIntro}`,
        action: cfg.measureAction,
        fields,
        fieldNote: cfg.fieldNote,
        connection: cfg.connection ?? 'bridge-cable',
        attention: ['dut'],
        button: 'Measure',
        async run(ctx) {
          const { panel, inst, form } = ctx;
          const su = setupFor(form);
          ctx.inst.hint?.(cfg.simHint ? cfg.simHint(su) : { dipoleMHz: (su.bands[0].lo + su.bands[0].hi) / 2 });
          const bands = su.bands;
          panel.setBands(cfg.shade === false ? [] : bands);
          ctx.say(`Sweeping the ${noun}`);
          // the generator must be on: an earlier off-air check that failed part-way could have
          // left it off, and noise against the open-port reference reads as a perfect match
          await inst.write(':OUTP ON');
          panel.setTg(true, -20);
          const trace = await inst.sweep(8);
          panel.setTrace(trace.points, trace);
          if (!trace.normalized) throw new Error('Normalize is off on the analyzer. Go back and calibrate again.');
          const result = analyzeVswr(trace, bands, 1);
          if (result.averageRl < NOTHING_BACK_DB) throw new Error(NOTHING_BACK);

          const warnings = [];
          if (result.averageRl > -1.5) {
            warnings.push(
              cfg.openWarning ??
                (kind === 'cable'
                  ? 'Nearly everything reflected. Is the cable connected to the DUT port, with the 50 Ω load on its far end?'
                  : 'Nearly everything reflected. Is the antenna connected to the DUT port?')
            );
          }

          let offAir = [];
          if (kind === 'antenna') {
            // TG off: whatever the antenna still picks up is off-air signal, and
            // where that is close to the reflection the reading is not trustworthy
            ctx.say('Checking for off-air signals with the TG off');
            await ctx.press('tg', 'TG');
            panel.setMenu('TG', MENUS.tg);
            await ctx.press('soft1', 'TG Off');
            panel.setMenuValue(1, 'Off', false);
            let ambient;
            try {
              await inst.write(':OUTP OFF');
              panel.setTg(false);
              ambient = await inst.sweep(4);
            } finally {
              // back on whatever happened, so nothing after this runs without the generator
              await inst.write(':OUTP ON').catch(() => {});
              panel.setTg(true, -20);
            }
            await ctx.press('soft1', 'TG On');
            panel.setMenuValue(1, 'On', true);
            // widest first, skipping a range that sits inside one already checked (ADB2: 430–960 in 430–1160)
            const checked = [];
            for (const b of [...result.bands].sort((x, y) => y.hi - y.lo - (x.hi - x.lo))) {
              if (checked.some((c) => c.lo <= b.lo && c.hi >= b.hi)) continue;
              checked.push(b);
              const hit = b.samples.filter((s) => traceAt(ambient, s.mhz) > s.rl - 10);
              if (hit.length) offAir.push({ lo: hit[0].mhz, hi: hit[hit.length - 1].mhz, count: hit.length });
            }
            if (offAir.length) {
              warnings.push(
                `Off-air signals were strong enough to disturb the reading at ${offAir.map((o) => `${o.lo}–${o.hi} MHz`).join(', ')}. ` +
                  'Re-test pointed away from nearby transmitters, or treat those frequencies with caution.'
              );
            } else {
              ctx.log('No off-air signals strong enough to disturb the reading.', 'ok');
            }
            panel.setTrace(trace.points, trace);
          }
          let tuned = null;
          let chart = null;
          if (cfg.tuning) {
            const b = bands[0];
            const w = b.hi - b.lo;
            chart = {
              fMin: Math.max(span.startHz / 1e6, b.lo - w),
              fMax: Math.min(span.stopHz / 1e6, b.hi + w),
            };
            tuned = tuning(trace, chart.fMin, chart.fMax, su.limits[0].max);
            ctx.log(`Tuned to ${tuned.best.mhz} MHz (best ${fmtVswr(tuned.best.vswr)})`);
            if (tuned.best.mhz < b.lo || tuned.best.mhz > b.hi) {
              warnings.push(
                `For information: this antenna matches best at ${tuned.best.mhz} MHz, outside its labelled ${b.lo}–${b.hi} MHz. ` +
                  'A dipole matches well over a wide stretch, so a good one can peak a little outside a narrow range: the verdict is what counts. ' +
                  'If it is a long way outside, check the model you picked matches the label, and hold the antenna well clear of everything.'
              );
            }
          } else if (cfg.chartFor) {
            chart = cfg.chartFor(su);
          }
          warnings.forEach((w) => ctx.log(w, 'warn'));

          await markBandCentres(ctx, trace, result.bands);
          for (const b of result.bands) {
            ctx.log(`${b.name} MHz: worst VSWR ${fmtVswr(b.worst.vswr)} at ${b.worst.mhz} MHz, average ${fmtVswr(b.averageVswr)}`);
          }

          const last = {
            at: new Date(),
            cableId: (form.cableId || '').trim(),
            lengthFt: Number(form.lengthFt) > 0 ? Number(form.lengthFt) : null,
            cableType: form.cableType,
            model: cfg.measureFields ? su.label ?? '' : (form.model || '').trim(),
            bands,
            loadCheck: ctx.state.loadCheck,
            analyzer: ctx.analyzer,
            limits: su.limits,
            antennaLabel: su.label,
            tuning: tuned,
            chart,
            // each band against its own limits where it has them; the worst band decides
            verdict: result.bands
              .map((b) => verdictFor(b.limits ?? su.limits, byAverage ? b.averageVswr : b.worst.vswr))
              .reduce((a, v) => (TONE_RANK[v.tone] > TONE_RANK[a.tone] ? v : a)),
            offAir,
            trace,
            result,
            warnings,
          };
          ctx.state.last = last;
          ctx.history.push(last);
          const samples = result.bands.flatMap((b) => b.samples.map((s) => [s.mhz, +s.rl.toFixed(2)]));
          if (keepsHistory) await saveToHistory(ctx, last, summaryRow(last), { rl_db_by_mhz: samples });
          ctx.say(`${byAverage ? 'Average' : 'Worst'} VSWR ${fmtVswr(judged(result))} : 1 — ${last.verdict.label}`);
        },
      },

      {
        id: 'result',
        title: `Result — ${noun} VSWR`,
        result: true,
        action: cfg.resultAction,
        button: `Test another ${noun}`,
        next: 'measure',
        clearFields: keepsHistory ? ['cableId'] : [],
        secondary: { label: 'Finish', title: 'Turn the TG and Normalize off and hand the analyzer back', action: 'finish' },
      },
    ],
  };
}

export const cableVswr = createVswrTest({
  id: 'cable-vswr',
  kind: 'cable',
  group: 'Cable',
  name: 'Cable VSWR',
  gear: { type: 'Coax Cable' },
  summary: 'Worst-case VSWR into a 50 Ω load, through the VB1032 bridge.',
  // shop documentation: Belden 9913F7 ideally reads 1.43; over 3 goes to repair
  limits: [
    { max: 1.5, label: 'Good', tone: 'ok', note: 'In line with a healthy run of 9913F7 (ideal about 1.43).' },
    { max: 3.0, label: 'Usable', tone: 'warn', note: 'Higher than ideal. Inspect the connectors and look for kinks or crush damage.' },
    { max: Infinity, label: 'Send to repair', tone: 'bad', note: 'Over 3:1 — place this cable into repair.' },
  ],
  measureIntro: `
    <p>The analyzer will average 8 sweeps and work out VSWR at every 1 MHz across the three bands.
    A cable's own loss hides reflections from its far end — every dB of loss improves the reading by 2 dB of
    return loss — so a long, lossy cable can read better than it is. Line-loss and VSWR together tell the full story.</p>`,
  measureAction: `
    <ol>
      <li>Remove the 50 Ω load from the bridge.</li>
      <li>Connect one end of the <b>cable under test</b> to the bridge's <b>DUT</b> port.</li>
      <li>Fit the <b>50 Ω load</b> on the cable's <b>far end</b>.</li>
    </ol>`,
  resultAction: `
    <ol>
      <li>Disconnect the cable and keep the 50 Ω load for the next one.</li>
      <li>Over 3:1? Tag the cable for repair.</li>
    </ol>`,
  footnote: 'Worst-case VSWR is the figure that matters: one bad frequency is enough to cause trouble.',
});

// --- half-wave dipoles -------------------------------------------------------

/**
 * Half-wave dipoles are narrowband: each is cut for one range and only judged
 * there. The shop's choices, with the limit each manufacturer gives.
 * Sennheiser's spec sheet (Half Wave Dipole, v1.1): return loss -10 dB across
 * the range, i.e. VSWR 1.92. No Shure spec sheet was provided, so UA8s use the
 * common 2:1 until one is. Sennheiser (Y) 1785–1805 MHz is above the DSA815's
 * 1.5 GHz and is left out.
 */
const SENNHEISER_LIMIT = { vswr: vswrFromRl(-10), basis: "Sennheiser's limit" };
const SHURE_LIMIT = { vswr: 2.0, basis: 'standard 2:1 limit' };

export const DIPOLES = [
  ...[
    ['Q', 470, 550], ['R', 520, 608], ['S', 606, 694], ['T1-7', 694, 758],
    ['T12-14', 806, 823], ['U', 823, 865], ['V', 902, 960], ['W', 1240, 1260],
  ].map(([v, lo, hi]) => ({ id: `sennheiser-${v}`, label: `Sennheiser Half Wave Dipole (${v}) · ${lo}–${hi} MHz`, lo, hi, limit: SENNHEISER_LIMIT })),
  ...[
    [174, 216], [470, 530], [470, 542], [470, 636], [500, 560], [518, 578], [518, 598], [554, 590],
    [554, 626], [554, 638], [572, 596], [578, 638], [626, 698], [638, 698], [900, 1000],
  ].map(([lo, hi]) => ({ id: `shure-ua8-${lo}-${hi}`, label: `Shure UA8 · ${lo}–${hi} MHz`, lo, hi, limit: SHURE_LIMIT })),
];

export const dipoleVswr = createVswrTest({
  id: 'antenna-dipole-vswr',
  kind: 'antenna',
  group: 'Antenna',
  name: 'Passive Dipole VSWR',
  gear: { type: 'Half-Wave Dipole' },
  summary: 'Half-wave dipole judged across its own labelled range, through the VB1032.',
  connection: 'bridge-dipole',
  // one calibration covers every dipole on the list (174–1260 MHz), so the tech
  // can change model between antennas; 1200 MHz over 601 points is 2 MHz a point,
  // plenty for a dipole's smooth response
  span: { startHz: 100e6, stopHz: 1300e6 },
  calibrateBands: [{ id: 'all', name: 'Every dipole 174–1260', lo: 174, hi: 1260 }],
  sweepText: '100 MHz – 1.3 GHz',
  history: false,
  tuning: true,
  judgeBy: 'average',
  measureFields: [
    { id: 'dipole', label: 'Antenna (match the label on it)', type: 'select', options: DIPOLES.map((d) => [d.id, d.label]) },
  ],
  limits: [],
  setupFor(form) {
    const d = DIPOLES.find((x) => x.id === form.dipole) ?? DIPOLES[0];
    return {
      label: d.label,
      bands: [{ id: 'rated', name: `Rated ${d.lo}–${d.hi}`, lo: d.lo, hi: d.hi }],
      limits: [
        { max: d.limit.vswr, label: 'Pass', tone: 'ok', note: `Averages within ${fmtVswr(d.limit.vswr)} across ${d.lo}–${d.hi} MHz (${d.limit.basis}).` },
        { max: 3.0, label: 'Marginal', tone: 'warn', note: 'Average is over the limit across its range. Measure again held well clear, then inspect the rod and BNC.' },
        { max: Infinity, label: 'Fail', tone: 'bad', note: 'Average is over 3:1 across its own range — a damaged rod, joint or BNC is likely.' },
      ],
    };
  },
  measureIntro: `
    <p>Pick the model that matches the label on the antenna. A half-wave dipole is only matched across the range it was cut for, so it is judged there and nowhere
    else. The result also shows where it is actually tuned, which catches a dipole with the wrong label.
    The analyzer will average 8 sweeps, then turn the tracking generator off for a moment to check for off-air signals.</p>
    <p>Your hand is close enough to change the reading a little, which is why the grip is on the cable below the
    connector and the same every time: then results from one antenna to the next compare fairly.</p>
    <p><b>Passive antennas only.</b> The bridge does not allow DC and is rated to +27 dBm.</p>`,
  measureAction: `
    <ol>
      <li>Remove the 50 Ω load from the bridge.</li>
      <li>Connect the dipole to the bridge's <b>DUT</b> port with a <b>short, known-good 50 Ω cable</b> (about 1 m).
      <b>Don't screw it straight onto the bridge or leave it on the desk.</b></li>
      <li><b>Hold it in your hand in free space</b>: grip the <b>cable just below the dipole's BNC</b> — never the rod —
      with the antenna upright and your arm out to the side, at least <b>1 m</b> from the analyzer, walls and metal.</li>
      <li>Keep still, with the same grip for every antenna, until the sweep finishes.</li>
    </ol>`,
  resultAction: `
    <ol>
      <li>Disconnect the dipole.</li>
      <li>Marginal or Fail? Measure it again held well away from everything, then inspect the rod, the swivel joint and the BNC.</li>
      <li>Next antenna: press <b>Test another antenna</b> and pick its model. No need to calibrate again.</li>
    </ol>`,
  footnote: 'Judged on the average VSWR across the labelled range (every MHz counted equally); the worst point is shown for reference, and the plot shows the antenna either side for context.',
});

// --- helical antennas --------------------------------------------------------

/**
 * Passive helicals, judged across each model's rated range. Limits from the
 * manufacturers' spec sheets: the Sennheiser A 5000-CP
 * is rated SWR < 1.5:1; PWS gives no VSWR figure for the HA-8089 (S8089), the
 * S8091 domed, the S4540 TS or the HA-8241,
 * so those use the common 2:1. The HA-8241 (900–1200 MHz) is the STL helical.
 */
export const HELICALS = [
  { id: 'pws-ha-8089', style: 'tube', label: 'PWS Helical HA-8089 / S8089 · 460–900 MHz (UHF)', lo: 460, hi: 900, limit: { vswr: 2.0, basis: 'standard 2:1 limit' } },
  { id: 'pws-s8091', style: 'dome', label: 'PWS Domed Helical S8091 · 460–900 MHz (UHF)', lo: 460, hi: 900, limit: { vswr: 2.0, basis: 'standard 2:1 limit' } },
  { id: 'pws-s4540', style: 'ts', label: 'PWS TS Helical S4540 · 460–900 MHz (UHF)', lo: 460, hi: 900, limit: { vswr: 2.0, basis: 'standard 2:1 limit' } },
  { id: 'sennheiser-a5000-cp', style: 'radome', label: 'Sennheiser A 5000-CP · 450–970 MHz (UHF)', lo: 450, hi: 970, limit: { vswr: 1.5, basis: "Sennheiser's 1.5:1 rating" } },
  { id: 'pws-ha-8241', style: 'stl', label: 'PWS Helical HA-8241 · 900–1200 MHz (STL)', lo: 900, hi: 1200, limit: { vswr: 2.0, basis: 'standard 2:1 limit' } },
];
const helicalFor = (form) => HELICALS.find((x) => x.id === form.helical) ?? HELICALS[0];

export const helicalVswr = createVswrTest({
  id: 'antenna-helical-vswr',
  kind: 'antenna',
  group: 'Antenna',
  name: 'Passive Helical Antenna VSWR',
  gear: { type: 'Passive Helical' },
  summary: 'UHF or STL helical judged across its own rated range, through the VB1032.',
  // the drawing follows the model picked, so the tech sees the antenna in their hands
  connection: (form) => `bridge-helical:${helicalFor(form).style}`,
  // the same sweep as the dipole test, so one bridge calibration serves both and
  // UHF and STL models can be mixed; 2 MHz a point is plenty for a helical's
  // smooth, broad response judged on its average over 300 MHz or more
  span: { startHz: 100e6, stopHz: 1300e6 },
  calibrateBands: [{ id: 'all', name: 'Every helical 450–1200', lo: 450, hi: 1200 }],
  sweepText: '100 MHz – 1.3 GHz',
  judgeBy: 'average',
  measureFields: [
    { id: 'helical', label: 'Antenna (match the label on it)', type: 'select', options: HELICALS.map((h) => [h.id, h.label]) },
    { id: 'cableId', label: 'Serial number', placeholder: 'optional — needed to save to history' },
  ],
  limits: [],
  setupFor(form) {
    const h = helicalFor(form);
    return {
      label: h.label,
      bands: [{ id: 'rated', name: `Rated ${h.lo}–${h.hi}`, lo: h.lo, hi: h.hi }],
      limits: [
        { max: h.limit.vswr, label: 'Pass', tone: 'ok', note: `Averages within ${fmtVswr(h.limit.vswr)} across ${h.lo}–${h.hi} MHz (${h.limit.basis}).` },
        { max: 3.0, label: 'Marginal', tone: 'warn', note: 'Average is over the limit across its range. Measure again with more open space in front, then check the connector, the coil and the cable.' },
        { max: Infinity, label: 'Fail', tone: 'bad', note: 'Average is over 3:1 across its own range — a damaged coil, feed or connector is likely.' },
      ],
    };
  },
  // the rated range with a little either side for context, inside the sweep
  chartFor: (su) => {
    const b = su.bands[0];
    const pad = Math.max(40, (b.hi - b.lo) * 0.15);
    return { fMin: Math.max(100, b.lo - pad), fMax: Math.min(1300, b.hi + pad) };
  },
  simHint: (su) => ({ band: { lo: su.bands[0].lo, hi: su.bands[0].hi } }),
  measureIntro: `
    <p>Pick the model that matches the label on the antenna. The drawing on the analyzer changes to show the
    model you pick, so you can check it looks like the antenna in front of you. It is judged across its own range only.
    The analyzer will average 8 sweeps, then turn the tracking generator off for a moment to check that
    off-air signals (TV, mics, STL links already on air) are not upsetting the reading.</p>
    <p><b>Passive antennas only.</b> The bridge does not allow DC and is rated to +27 dBm. Never connect an
    active (powered) antenna, a bias-T, or a powered splitter.</p>`,
  measureAction: `
    <ol>
      <li>Remove the 50 Ω load from the bridge.</li>
      <li>Mount the helical on a <b>sturdy mic stand</b> by its 5/8″ thread, at head height, with one leg of the
      stand under the antenna so it can't tip — it is heavy.</li>
      <li>Point the front (the coil or the dome) at <b>open space</b>: at least <b>2 m clear</b> in front of it, and 1 m clear of the analyzer,
      walls, metal racks and people everywhere else. <b>Don't lay it on the desk or point it at a wall.</b></li>
      <li>Connect it to the bridge's <b>DUT</b> port with a <b>short, known-good 50 Ω cable</b> (about 1 m).
      If the antenna has an <b>N connector</b>, use the N-to-BNC adaptor that came with it.</li>
      <li>Step back — don't stand in front of it while it sweeps.</li>
    </ol>`,
  resultAction: `
    <ol>
      <li>Disconnect the antenna.</li>
      <li>Marginal or Fail? Measure it again with more open space in front, then inspect the coil or dome, the cover and the connector.</li>
      <li>Next antenna: press <b>Test another antenna</b> and pick its model. No need to calibrate again.</li>
    </ol>`,
  footnote: 'Judged on the average VSWR across the rated range (every MHz counted equally); the worst point is shown for reference, and the plot shows a little either side for context.',
});

// --- fixed attenuators -------------------------------------------------------

/**
 * Attenuators terminated in 50 Ω. The spec sheets give only typical VSWR
 * (1.06–1.40), right where the bridge (~1.07 floor) and a real load sit, so
 * those figures are shown for reference and the verdict uses practical limits.
 * Above ~10 dB the load is hidden by the attenuator and the reading is the
 * attenuator's own; at 1–3 dB it is mostly the load's.
 */
export const attenuatorVswr = createVswrTest({
  id: 'attenuator-vswr',
  kind: 'attenuator',
  noun: 'attenuator',
  group: 'Accessory',
  name: 'Attenuator VSWR',
  gear: { type: 'Attenuator', maker: 'Mini-Circuits' },
  summary: `Checks an attenuator is a good 50 Ω match across ${ATTENUATOR_RANGE.lo}–${ATTENUATOR_RANGE.hi} MHz, through the VB1032.`,
  connection: 'bridge-atten',
  // judged only where the shop uses attenuators, the same range as the Fixed Attenuator test
  calibrateBands: [ATTENUATOR_RANGE],
  bands: [ATTENUATOR_RANGE],
  sweepText: '400 MHz – 1 GHz',
  edges: true,
  measureFields: [
    { id: 'attenuator', label: 'Attenuator (match the label on it)', type: 'select', options: ATTENUATORS.map((a) => [a.id, a.label]) },
  ],
  history: false,
  limits: [],
  setupFor(form) {
    const a = ATTENUATORS.find((x) => x.id === form.attenuator) ?? ATTENUATORS[0];
    return {
      label: a.label,
      nominal: a.nominal,
      // 470–960 MHz falls in the sheet's DC–1000 range, so that typical figure is the reference
      bands: [{ ...ATTENUATOR_RANGE, typical: a.ranges.find((r) => r.id === 'r1000').vswr }],
      limits: [
        { max: 1.5, label: 'Pass', tone: 'ok', note: `A good 50 Ω match across ${ATTENUATOR_RANGE.lo}–${ATTENUATOR_RANGE.hi} MHz.` },
        { max: 2.0, label: 'Check', tone: 'warn', note: 'Higher than it should be. Look at the centre pins and re-seat everything, then test again.' },
        { max: Infinity, label: 'Fail', tone: 'bad', note: 'Poor match — a damaged connector or body is likely. Take it out of service.' },
      ],
    };
  },
  simHint: (su) => ({ attenDb: su.nominal }),
  loadAction: `
    <ol>
      <li>Fit the <b>N-to-BNC adaptor</b> on the bridge's <b>DUT</b> port.</li>
      <li>Push the <b>50 Ω BNC load</b> you will use on the attenuators onto it.</li>
    </ol>`,
  loadAdvice: 'Try a different 50 Ω BNC load and make sure the adaptor is tight,',
  openWarning: 'Nearly everything reflected. Is the attenuator on the DUT port, with the 50 Ω load on its other end?',
  measureIntro: `
    <p>Pick the model printed on the attenuator. The analyzer averages 8 sweeps and finds the worst match
    across <b>${ATTENUATOR_RANGE.lo}–${ATTENUATOR_RANGE.hi} MHz</b>.</p>
    <p>On 1–3 dB attenuators most of what you see is the load on the end, so keep that load in good shape.</p>`,
  measureAction: `
    <ol>
      <li>Take the load off the adaptor.</li>
      <li>Push the attenuator's <b>male</b> end onto the adaptor on the <b>DUT</b> port.</li>
      <li>Put the <b>50 Ω BNC load</b> on the attenuator's <b>female</b> end. Make sure every BNC is locked.</li>
    </ol>`,
  resultAction: `
    <ol>
      <li>Take the load off and remove the attenuator.</li>
      <li>Check or Fail? Look at both centre pins, re-seat it and test again before setting it aside.</li>
      <li>Next one: press <b>Test another attenuator</b> and pick its model. No need to calibrate again.</li>
    </ol>`,
  footnote: `Only ${ATTENUATOR_RANGE.lo}–${ATTENUATOR_RANGE.hi} MHz counts. The typical value comes from the spec sheet and is shown for reference; the bridge and the load on the end limit how low a reading can go.`,
});
