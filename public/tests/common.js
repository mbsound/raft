// Pieces every tracking-generator test shares: the bands we work in, the
// 400–1000 MHz sweep setup, storing a normalization reference, reading the
// trace at a frequency, charts, and the long-term history.
//
// One sweep from 400 to 1000 MHz covers every band. The DSA815 always takes
// 601 points, so that span puts a point on every whole MHz: no interpolation
// at the 1 MHz step, and the three bands (150, 10 and 19 MHz wide) all divide
// evenly by it, which 10 MHz does not.

export const BANDS = [
  { id: 'uhf', name: 'UHF TV 470–620', lo: 470, hi: 620 },
  { id: 'gap', name: '653–663', lo: 653, hi: 663 },
  { id: 'stl', name: '941–960', lo: 941, hi: 960 },
];

export const SPAN = { startHz: 400e6, stopHz: 1000e6 };

const fmtMHzText = (mhz) => (mhz >= 1000 ? `${+(mhz / 1000).toFixed(3)} GHz` : `${mhz} MHz`);

export const MENUS = {
  freq: [
    { label: 'Center Freq' }, { label: 'Start Freq' }, { label: 'Stop Freq' },
    { label: 'CF Step' }, { label: 'Peak → CF' }, { label: 'CF → Step' }, { label: 'Signal Track' },
  ],
  freqUnits: [{ label: 'GHz' }, { label: 'MHz' }, { label: 'kHz' }, { label: 'Hz' }],
  ampt: [
    { label: 'Ref Level' }, { label: 'Attenuation', value: 'Auto' }, { label: 'Scale/Div', value: '10 dB' },
    { label: 'Scale Type', value: 'Log' }, { label: 'Ref Offset' }, { label: 'Units ▸' }, { label: 'More 1/2' },
  ],
  amplUnits: [{ label: 'dBm' }, { label: '-dBm' }, { label: 'mV' }, { label: 'uV' }],
  tg: [
    { label: 'TG', value: 'On  Off' }, { label: 'TG Level', value: '-20.00 dBm' }, { label: 'TG Lvl Offset', value: '0.00 dB' },
    { label: 'Power Sweep', value: 'Off' }, { label: 'Power Range', value: '0.00 dB' }, { label: 'Normalize ▸' }, {},
  ],
  normalize: [
    { label: 'Stor Ref' }, { label: 'Normalize', value: 'On  Off' }, { label: 'Norm Ref Lvl', value: '0.00 dB' },
    { label: 'Norm Ref Pos', value: '100 %' }, { label: 'Ref Trace', value: 'Blank' }, {}, {},
  ],
  dbUnits: [{ label: 'dB' }, {}, {}, {}],
  bw: [
    { label: 'RBW', value: 'Auto' }, { label: 'VBW', value: 'Auto' }, { label: 'V/R Ratio' },
    { label: 'RBW Filter' }, { label: 'Detector ▸' }, {}, {},
  ],
  marker: [
    { label: 'Select Mkr', value: '1' }, { label: 'Normal' }, { label: 'Delta' }, { label: 'Delta Pair' },
    { label: 'Span Pair' }, { label: 'Off' }, { label: 'Mkr Trace', value: 'Auto' },
  ],
};

/**
 * Headline capitalization (title case): every word capitalized except articles,
 * coordinating conjunctions and short prepositions, which stay lower case unless
 * they start or end the headline or follow a dash or colon. Words that already
 * carry capitals (VSWR, LPDA, UA8) are left alone, and hyphenated words are
 * capitalized on each side (Line-Loss).
 */
const MINOR_WORDS = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'so', 'yet', 'as', 'at', 'by', 'in', 'of', 'off', 'on', 'per', 'to', 'up', 'via', 'vs', 'with', 'from', 'into', 'onto', 'over']);
export function titleCase(text) {
  const words = String(text ?? '').split(' ');
  let afterBreak = true;
  return words
    .map((word, i) => {
      const bare = word.toLowerCase().replace(/[^a-z]/g, '');
      const last = i === words.length - 1;
      const keepLower = !afterBreak && !last && MINOR_WORDS.has(bare);
      afterBreak = /[—–:]$/.test(word) || word === '—' || word === '–';
      if (keepLower || /[A-Z]/.test(word.slice(1))) return keepLower ? word.toLowerCase() : word;
      return word.replace(/(^|-)([a-z])/g, (m, sep, ch) => sep + ch.toUpperCase());
    })
    .join(' ');
}

export const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

export const escHtml = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const fmtDb = (db) => {
  if (!Number.isFinite(db)) return '—';
  const r = Number(db.toFixed(2)) || 0; // || 0 turns -0 into 0, so -0.004 reads +0.00, not +-0.00
  return `${r >= 0 ? '+' : ''}${r.toFixed(2)} dB`;
};

/** Sample frequencies (MHz) for one band: `step` apart, centred in the band. */
export function bandFrequencies(band, stepMHz) {
  const width = band.hi - band.lo;
  const n = Math.floor(width / stepMHz + 1e-9) + 1;
  const first = band.lo + (width - (n - 1) * stepMHz) / 2;
  return Array.from({ length: n }, (_, i) => +(first + i * stepMHz).toFixed(3));
}

/** Trace value at `mhz`, linearly interpolated between sweep points. */
export function traceAt(trace, mhz) {
  const { points, startHz, stopHz } = trace;
  let pos = ((mhz * 1e6 - startHz) / (stopHz - startHz)) * (points.length - 1);
  // an analyzer that reports its span a few Hz inside what was asked still covers its own edges
  if (pos < 0 && pos > -1e-3) pos = 0;
  if (pos > points.length - 1 && pos < points.length - 1 + 1e-3) pos = points.length - 1;
  if (pos < 0 || pos > points.length - 1) throw new Error(`${mhz} MHz is outside the sweep`);
  const i = Math.floor(pos);
  const f = pos - i;
  return f === 0 ? points[i] : points[i] * (1 - f) + points[i + 1] * f;
}

// --- on the analyzer -------------------------------------------------------

/**
 * FREQ start/stop (400 MHz – 1 GHz unless `span` says otherwise), AMPT ref
 * level, TG at -20 dBm with no offset, TG on. Leaves the TG menu showing.
 * `rbwKHz` and `attDb` fix the RBW and input attenuator; left out, both stay
 * coupled (auto).
 */
export async function setupSweep(ctx, { refDbm = -10, bands = BANDS, rbwKHz, attDb, span = SPAN, tgDbm = -20 } = {}) {
  const { panel, inst } = ctx;
  const startMHz = Math.round(span.startHz / 1e6);
  const stopMHz = Math.round(span.stopHz / 1e6);
  panel.setMarker(null); // a marker left by the last measurement belongs to the old sweep
  ctx.say(`Set the frequency range to ${fmtMHzText(startMHz)} – ${fmtMHzText(stopMHz)}`);
  await ctx.press('freq', 'FREQ');
  panel.setMenu('Frequency', MENUS.freq);
  // raise stop first when moving up, lower start first when moving down, so start < stop throughout
  const setStart = async () => {
    await ctx.enterNumber(2, 'Start Freq', String(startMHz), MENUS.freqUnits, 2, 'MHz');
    await inst.write(`:SENS:FREQ:STAR ${startMHz * 1e6}`);
  };
  const setStop = async () => {
    await ctx.enterNumber(3, 'Stop Freq', String(stopMHz), MENUS.freqUnits, 2, 'MHz');
    await inst.write(`:SENS:FREQ:STOP ${stopMHz * 1e6}`);
  };
  const currentStop = Number(await inst.query(':SENS:FREQ:STOP?')) || 0;
  if (stopMHz * 1e6 > currentStop) {
    await setStop();
    await setStart();
  } else {
    await setStart();
    await setStop();
  }
  panel.setView({ startHz: span.startHz, stopHz: span.stopHz });
  panel.setBands(bands);

  ctx.say(`Set the reference level to ${refDbm} dBm`);
  await ctx.press('ampt', 'AMPT');
  panel.setMenu('Amplitude', MENUS.ampt);
  await ctx.enterNumber(1, 'Ref Level', String(Math.abs(refDbm)), MENUS.amplUnits, refDbm < 0 ? 2 : 1, refDbm < 0 ? '-dBm' : 'dBm');
  if (attDb !== undefined) {
    await ctx.enterNumber(2, 'Attenuation', String(attDb), MENUS.dbUnits, 1, 'dB');
  }
  await inst.write([
    ':CALC:NTD OFF',
    `:DISP:WIN:TRAC:Y:SCAL:RLEV ${refDbm}`,
    ...(attDb === undefined ? [':SENS:POW:RF:ATT:AUTO ON'] : [':SENS:POW:RF:ATT:AUTO OFF', `:SENS:POW:RF:ATT ${attDb}`]),
    ...(rbwKHz === undefined ? [':SENS:BAND:RES:AUTO ON'] : [':SENS:BAND:RES:AUTO OFF', `:SENS:BAND:RES ${rbwKHz * 1000}`]),
    ':SENS:BAND:VID:AUTO ON',
    ':TRAC1:MODE WRIT',
    ':UNIT:POW DBM',
    ':FORM:TRAC:DATA REAL,32',
    ':FORM:BORD SWAP',
  ]);
  panel.setView({ refDbm, normalized: false });

  if (rbwKHz !== undefined) {
    ctx.say(`Set the resolution bandwidth to ${rbwKHz} kHz`);
    await ctx.press('bwdet', 'BW/Det');
    panel.setMenu('BW/Det', MENUS.bw);
    await ctx.enterNumber(1, 'RBW', String(rbwKHz), MENUS.freqUnits, 3, 'kHz');
  }

  ctx.say(`Tracking generator: ${tgDbm} dBm, no offset, on`);
  await ctx.press('tg', 'TG');
  panel.setMenu('TG', MENUS.tg);
  await ctx.enterNumber(2, 'TG Level', String(Math.abs(tgDbm)), MENUS.amplUnits, tgDbm < 0 ? 2 : 1, tgDbm < 0 ? '-dBm' : 'dBm');
  await inst.write(`:SOUR:POW:LEV:IMM:AMPL ${tgDbm}`);
  await ctx.enterNumber(3, 'TG Lvl Offset', '0', MENUS.dbUnits, 1, 'dB');
  await inst.write(':SOUR:CORR:OFFS 0');
  await ctx.press('soft1', 'TG On');
  panel.setMenuValue(1, 'On', true);
  await inst.write(':OUTP ON');
  panel.setTg(true, tgDbm);
}

/** Mean raw level (dBm) across the bands, every 10 MHz: "is the signal getting through?" */
export function levelAcrossBands(trace, bands = BANDS) {
  return mean(bands.flatMap((b) => bandFrequencies(b, 10)).map((f) => traceAt(trace, f)));
}

/**
 * From the TG menu: Normalize ▸ Stor Ref, Normalize On, and optionally Norm
 * Ref Pos. Whatever is connected now becomes 0 dB.
 */
/**
 * A calibration step describes what it leaves on the analyzer:
 *   { standard, span, rbwKHz, attDb, refDbm, tgDbm, refPosPct, bands, tolDb }
 * `standard` is what was on the ports when the reference was stored (a
 * particular jumper, or the bridge with its DUT port open). Two steps with the
 * same key leave the same reference, so one can reuse the other's — after a
 * check sweep with that same standard on the ports. `bands` and `tolDb` are
 * where and how closely that check looks, and are not part of the key.
 */
export const calibrationKey = (c) =>
  JSON.stringify([c.standard, c.span.startHz, c.span.stopHz, c.rbwKHz ?? 'auto', c.attDb ?? 'auto', c.refDbm, c.tgDbm ?? -20]);

/**
 * Confirm a stored calibration still holds: Normalize still on, the same sweep,
 * and the calibration standard reading flat within `tolDb` across `bands`.
 * Throws, in plain words, if anything is off.
 */
export async function checkCalibration(ctx, cal) {
  const { panel, inst } = ctx;
  ctx.say('Checking the calibration is still good');
  panel.setView({ startHz: cal.span.startHz, stopHz: cal.span.stopHz, refDbm: cal.refDbm, normalized: true, refPosPct: cal.refPosPct });
  panel.setBands(cal.bands);
  panel.setTg(true, cal.tgDbm ?? -20);
  if (!/^(1|ON)$/i.test(String(await inst.query(':CALC:NTD?')).trim())) {
    throw new Error('The analyzer is no longer calibrated (Normalize is off). Press Calibrate Again.');
  }
  const trace = await inst.sweep(4);
  panel.setTrace(trace.points, trace);
  const sameSweep = Math.abs(trace.startHz - cal.span.startHz) < 1e3 && Math.abs(trace.stopHz - cal.span.stopHz) < 1e3;
  if (!trace.normalized || !sameSweep) {
    throw new Error('The analyzer settings have changed since it was calibrated. Press Calibrate Again.');
  }
  // Line-Loss shows 0 dB halfway down, the others at the top; this only moves the display
  await inst.write(`:DISP:WIN:TRAC:Y:SCAL:NRP ${cal.refPosPct}`);
  const off = Math.max(...cal.bands.flatMap((b) => bandFrequencies(b, 1)).map((f) => Math.abs(traceAt(trace, f))));
  ctx.log(`Calibration check: within ±${off.toFixed(2)} dB of flat (allowed ±${cal.tolDb} dB)`, off <= cal.tolDb ? 'ok' : 'warn');
  if (off > cal.tolDb) {
    throw new Error(
      `It reads up to ${off.toFixed(2)} dB away from flat, more than the ${cal.tolDb} dB allowed. ` +
        'Make sure the hookup matches the picture and every connector is tight, then check again, or press Calibrate Again.'
    );
  }
  ctx.say('Calibration still good');
  return off;
}

export async function storeReference(ctx, { refPosPct = 100 } = {}) {
  const { panel, inst } = ctx;
  ctx.say('Store the reference and turn Normalize on');
  await ctx.press('soft6', 'Normalize ▸');
  panel.setMenu('Normalize', MENUS.normalize);
  await ctx.press('soft1', 'Stor Ref');
  await ctx.press('soft2', 'Normalize On');
  panel.setMenuValue(2, 'On', true);
  await inst.normalize(refPosPct);
  panel.setView({ normalized: true, refPosPct: 100 });
  if (refPosPct !== 100) {
    await ctx.enterNumber(4, 'Norm Ref Pos', String(refPosPct), null, null, 'Enter');
    panel.setMenuValue(4, `${refPosPct} %`);
    panel.setView({ refPosPct });
  }
}

/** Marker 1 to the centre of each band, the way a tech would read them. */
export async function markBandCentres(ctx, trace, bands, unit = 'dB') {
  const { panel, inst } = ctx;
  ctx.say('Marker: read the centre of each band');
  await ctx.press('marker', 'Marker');
  panel.setMenu('Marker', MENUS.marker);
  await inst.write(':CALC:MARK1:STAT ON');
  for (const band of bands) {
    const mhz = (band.lo + band.hi) / 2;
    await ctx.knob(4, `Marker → ${mhz} MHz`);
    await inst.write(`:CALC:MARK1:X ${Math.round(mhz * 1e6)}`);
    panel.setMarker(mhz * 1e6, traceAt(trace, mhz), unit);
  }
}

// --- presentation ----------------------------------------------------------

/**
 * A small line chart across 460–970 MHz with the bands shaded.
 * `value(f)` gives the y value; `lines` are labelled horizontal rules.
 */
export function bandChart({ value, bands = BANDS, lines = [], marks = [], edges = false, vlines = [], yMin, yMax, yUnit, yStep, label, fMin = 460, fMax = 970 }) {
  // T leaves a strip above the plot for the unit label, clear of the top tick value
  const W = 560, H = 224, L = 44, R = 10, T = 26, B = 28;
  const f0 = fMin, f1 = fMax;
  const pts = [];
  for (let f = f0; f <= f1; f++) pts.push([f, value(f)]);
  const lo = yMin ?? Math.floor(Math.min(...pts.map((p) => p[1])));
  const hi = yMax ?? Math.ceil(Math.max(...pts.map((p) => p[1])));
  const x = (f) => L + ((f - f0) / (f1 - f0)) * (W - L - R);
  const y = (v) => T + ((hi - Math.min(hi, Math.max(lo, v))) / (hi - lo)) * (H - T - B);
  const step = yStep ?? (hi - lo > 8 ? 2 : hi - lo > 4 ? 1 : 0.5);
  let grid = '';
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid${Math.abs(v) < 1e-9 ? ' zero' : ''}"/>
      <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`;
  }
  const tick = [10, 20, 25, 50, 100, 200].find((t) => (f1 - f0) / t <= 6) ?? 200;
  for (let f = Math.ceil(f0 / tick) * tick; f <= f1 - tick * 0.6; f += tick) {
    grid += `<text x="${x(f)}" y="${H - 8}" text-anchor="middle">${f}</text>`;
  }
  const shade = bands
    .map((b) => `<rect x="${x(b.lo)}" y="${T}" width="${Math.max(3, x(b.hi) - x(b.lo))}" height="${H - T - B}" class="band"/>`)
    .join('');
  const rules = lines
    .map(
      (l) => `<line x1="${L}" x2="${W - R}" y1="${y(l.y)}" y2="${y(l.y)}" class="${l.cls ?? 'avg'}"/>
        <text x="${W - R - 4}" y="${y(l.y) - 5}" text-anchor="end" class="${l.cls ?? 'avg'}-label">${escHtml(l.label)}</text>`
    )
    .join('');
  const line = pts.map(([f, v]) => `${x(f).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  // `edges`: a vertical line at the start and stop of each band, labelled with its frequency
  const edgeLines = edges
    ? bands
        .flatMap((b) => [[b.lo, 'start'], [b.hi, 'end']])
        .filter(([f]) => f >= f0 && f <= f1)
        .map(([f, side]) => `<line x1="${x(f)}" x2="${x(f)}" y1="${T}" y2="${H - B}" class="edge"/>
          <text x="${x(f) + (side === 'start' ? 4 : -4)}" y="${T + 11}" text-anchor="${side}" class="edge-label">${f}</text>`)
        .join('')
    : '';
  // `vlines`: labelled vertical markers at given frequencies, e.g. where a range ends
  const markers = vlines
    .filter((v) => v.f >= f0 && v.f <= f1)
    .map((v) => `<line x1="${x(v.f)}" x2="${x(v.f)}" y1="${T}" y2="${H - B}" class="edge"/>
      <text x="${x(v.f) - 4}" y="${T + 11}" text-anchor="end" class="edge-label">${escHtml(v.label)}</text>`)
    .join('');
  // labelled points on the trace, e.g. the best and worst frequencies
  const dots = marks
    .map((m) => {
      const anchor = x(m.f) > W - 80 ? 'end' : x(m.f) < L + 40 ? 'start' : 'middle';
      return `<circle cx="${x(m.f)}" cy="${y(m.y)}" r="4.5" class="mark mark-${m.cls}"/>
        <text x="${x(m.f)}" y="${y(m.y) + (m.cls === 'worst' ? -9 : 16)}" text-anchor="${anchor}" class="mark-label mark-${m.cls}">${escHtml(m.label)}</text>`;
    })
    .join('');
  return `<svg class="loss-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escHtml(label ?? 'Chart')}">
    ${shade}${grid}${edgeLines}${markers}${rules}
    <polyline points="${line}" class="trace"/>
    ${dots}
    <text x="${L - 6}" y="12" text-anchor="end" class="unit">${escHtml(yUnit)}</text>
    <text x="${W - R}" y="${H - 8}" text-anchor="end" class="unit">MHz</text>
  </svg>`;
}

export function toCsv(rows) {
  const cell = (v) => {
    let t = String(v ?? '');
    // no formulas from a serial like "=A1" or "-1+cmd"; a plain negative number stays a number
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t) && !/^-\d+(\.\d+)?$/.test(t)) t = `'${t}`;
    return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [Object.keys(rows[0]), ...rows.map(Object.values)].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function downloadCsv(rows, name) {
  if (!rows.length) return;
  const blob = new Blob([toCsv(rows)], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-session-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Analyzer identity columns every saved row carries. */
export const analyzerColumns = (a) => ({
  analyzer_model: a?.model ?? '',
  analyzer_serial: a?.serial ?? '',
  analyzer_firmware: a?.firmware ?? '',
});

/**
 * Save `last` to the long-term history when it has a serial number, and load
 * that serial's earlier records onto it. Never throws: a failed save is
 * reported on the result, the measurement itself still stands.
 */
/** Save to the open test's history, or to another test's with `records` (a suite's parts). */
export async function saveToHistory(ctx, last, summary, detail, records = ctx.records) {
  last.saved = false;
  if (!last.cableId) {
    last.notSavedReason = 'No serial number entered, so this result was not saved to the long-term history.';
    return;
  }
  if (ctx.demo) {
    last.notSavedReason = 'Demo mode: simulated results are not saved to the long-term history.';
    return;
  }
  try {
    await records.save(summary, detail);
  } catch (err) {
    last.notSavedReason = `Could not save to the history: ${err.message}`;
    ctx.log(last.notSavedReason, 'error');
    return;
  }
  last.saved = true;
  try {
    last.serialHistory = await records.list(last.cableId);
    const n = last.serialHistory.length;
    ctx.log(`Saved to history (${n} measurement${n === 1 ? '' : 's'} of ${last.cableId} on file)`, 'ok');
  } catch (err) {
    // saved; only the look-up of earlier results failed
    ctx.log(`Saved to history, but earlier results could not be loaded: ${err.message}`, 'warn');
  }
}

export function savedStatus(last) {
  return last.saved
    ? `<div class="alert ok">Saved to the measurement history for ${escHtml(last.cableId)}.</div>`
    : `<div class="alert info">${escHtml(last.notSavedReason)}</div>`;
}

/**
 * This serial's saved measurements, newest first, with the change since the
 * first. `show(rec)` formats a record's headline value; `delta(rec, first)`
 * gives the change as text; `drift(first)` says whether the latest result
 * has moved far enough to mention.
 */
export function serialHistoryTable(last, { show, delta, drift, unitLabel, extra = () => '' }) {
  const past = last.serialHistory ?? [];
  if (!past.length) return '';
  const first = past[0];
  const rows = past
    .slice()
    .reverse()
    .slice(0, 12)
    .map(
      // saved records come back from the server: treat every value as text
      (p) => `<tr><td>${escHtml(new Date(p.time).toLocaleDateString())}</td><td><b>${escHtml(show(p))}</b></td>
        <td>${p === first ? '<small>first</small>' : escHtml(delta(p, first))}</td>${extra(p)}</tr>`
    )
    .join('');
  const note = past.length === 1
    ? 'First saved measurement of this serial.'
    : `${past.length} measurements since ${new Date(first.time).toLocaleDateString()}. ${drift(first) ?? ''}`;
  return `
    <h3 class="sub">History for ${escHtml(last.cableId)}</h3>
    <p class="fine">${note}</p>
    <table class="data"><thead><tr><th>Date</th><th>${escHtml(unitLabel)}</th><th>Change</th>${extra(null)}</tr></thead><tbody>${rows}</tbody></table>
    ${past.length > 12 ? '<p class="fine">Showing the latest 12.</p>' : ''}`;
}

export const fullHistoryLink = (testId) =>
  `<p class="fine"><a href="/api/records.csv?test=${testId}" download>Download the full saved history (all serials, all dates)</a></p>`;
