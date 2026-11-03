import { bridge, createSimulator } from './api.js';
import { createPanel, KEY_NAMES } from './panel.js';
import { TESTS } from './tests/index.js';
import { titleCase, calibrationKey, checkCalibration } from './tests/common.js';

const $ = (sel) => document.querySelector(sel);

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const store = {
  get(k, d) {
    try {
      return localStorage.getItem(`raft.${k}`) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(`raft.${k}`, v);
    } catch {}
  },
};

const panel = createPanel($('#panel'));
let connection = 'none';
const simulator = createSimulator(() => connection);

const app = {
  nics: [],
  connected: false,
  identity: null,
  demo: store.get('demo', '0') === '1',
  run: null, // { test, stepIdx, state, form, busy, error, log }
  history: {}, // test id -> results this session
  // the reference stored on the analyzer right now, from whichever test stored it last:
  // { key, label, demo, at, checkedAt, state }
  cal: null,
};

// A stored calibration is offered for reuse for this long after it was made or last checked.
// The check sweep is what proves it still holds; the time limit just keeps old ones from
// being offered at all.
const CAL_REUSE_MS = 2 * 60 * 60 * 1000;

/** The stored calibration, if `step` would store the same one and it can still be offered. */
function reusableCal(step) {
  const c = app.cal;
  if (!c || !step?.calibration || c.demo !== app.demo) return null;
  if (Date.now() - c.checkedAt > CAL_REUSE_MS) return null;
  return c.key === calibrationKey(step.calibration) ? c : null;
}

/**
 * The calibrate step swapped for a quick check of the calibration already on
 * the analyzer: same hookup, one check sweep, and on to measuring if it still
 * reads flat. "Calibrate Again" brings back the full step.
 */
function checkStepFor(step, cal) {
  const mins = Math.max(1, Math.round((Date.now() - cal.at) / 60000));
  return {
    ...step,
    calibration: undefined,
    title: 'Check the Calibration',
    intro: `
      <p>The analyzer is still calibrated from <b>${esc(cal.label)}</b> (${mins} min ago), set up exactly the way
      this test needs. Connect it as shown and one quick sweep checks it still reads flat. If it does, you skip
      calibrating and carry on with the test. If anything is off, calibrate again.</p>`,
    button: 'Check',
    secondary: { label: 'Calibrate Again', title: 'Do the full calibration instead', action: 'recalibrate' },
    async run(ctx) {
      // the screen may have been open a while: reconnecting, another analyzer or the time limit
      // all mean this is no longer the calibration it offered to check
      if (reusableCal(step) !== cal) throw new Error('The analyzer is no longer holding that calibration. Press Calibrate Again.');
      const off = await checkCalibration(ctx, step.calibration);
      Object.assign(ctx.state, cal.state);
      // flatness as just checked across this test's own bands, not as first calibrated
      if ('normFlatness' in cal.state) ctx.state.normFlatness = off;
      cal.checkedAt = Date.now();
    },
  };
}

// --- connection bar ----------------------------------------------------------

const nicSelect = $('#nic');
const ipInput = $('#ip');
const statusChip = $('#conn-status');
const discoverList = $('#discover-results');

ipInput.value = store.get('ip', '');

function nicFor(host) {
  const toInt = (ip) => ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return null;
  return app.nics.find((n) => (toInt(n.address) & toInt(n.netmask)) === (toInt(host) & toInt(n.netmask))) ?? null;
}

async function loadNics() {
  try {
    app.nics = await bridge.nics();
  } catch {
    app.nics = [];
  }
  const saved = store.get('nic', '');
  nicSelect.innerHTML = app.nics.length
    ? app.nics.map((n) => `<option value="${esc(n.name)}">${esc(n.name)} — ${esc(n.address)}/${n.prefix}</option>`).join('')
    : '<option value="">No network interfaces found</option>';
  // the interface on the analyzer's subnet wins over a remembered one
  const pick = nicFor(ipInput.value) ?? app.nics.find((n) => n.name === saved) ?? app.nics[0];
  if (pick) nicSelect.value = pick.name;
}

const selectedNic = () => app.nics.find((n) => n.name === nicSelect.value) ?? null;

function renderStatus() {
  const chip = statusChip;
  chip.className = 'status-chip';
  if (app.demo) {
    chip.classList.add('demo');
    chip.textContent = 'Demo mode — simulated analyzer';
  } else if (app.connected) {
    chip.classList.add('ok');
    chip.textContent = `${app.identity.model} · ${app.identity.serial} · ${ipInput.value}`;
  } else {
    chip.textContent = 'Not connected';
  }
  $('#connect').textContent = app.connected ? 'Disconnect' : 'Connect';
  $('#connect').disabled = app.demo;
  $('#demo').checked = app.demo;
  captureFields();
  renderSteps();
}

/** A step's fields; a function of state when they change as the step repeats (meter readings). */
const fieldsOf = (step, state) => (typeof step.fields === 'function' ? step.fields(state) : step.fields ?? []);

/** Copy what the tech has typed on the current step into run.form, so a re-render keeps it. */
function captureFields() {
  const run = app.run;
  if (!run) return;
  for (const f of fieldsOf(run.test.steps[run.stepIdx] ?? {}, run.state)) {
    const el = document.getElementById(`f-${f.id}`);
    if (el) run.form[f.id] = el.value;
  }
}

/** Start the open test again from its first step (a stored calibration may no longer apply). */
function restartRun() {
  captureFields();
  if (app.run && !app.run.busy) selectTest(app.run.test.id, { form: app.run.form });
}

async function connect() {
  if (app.demo) return;
  if (app.run?.busy) return toast('Wait for the current step to finish.', 'warn');
  const host = ipInput.value.trim();
  const match = nicFor(host);
  if (match) nicSelect.value = match.name;
  statusChip.className = 'status-chip busy';
  statusChip.textContent = `Connecting to ${host}…`;
  try {
    const r = await bridge.connect(host, selectedNic()?.address);
    app.connected = true;
    app.identity = r.identity;
    app.cal = null; // whatever is on this analyzer was not calibrated through this session
    store.set('ip', host);
    store.set('nic', nicSelect.value);
    if (!/^DSA8/i.test(r.identity.model)) toast(`${r.identity.model} is not a DSA800-series analyzer; tests may not work.`, 'warn');
  } catch (err) {
    app.connected = false;
    toast(err.message, 'error');
  }
  restartRun();
  renderStatus();
}

async function disconnect() {
  app.cal = null;
  await bridge.release().catch(() => {});
  await bridge.disconnect().catch(() => {});
  app.connected = false;
}

$('#connect').addEventListener('click', async () => {
  if (app.connected) {
    if (app.run?.busy) return toast('Wait for the current step to finish.', 'warn');
    await disconnect();
    restartRun();
    renderStatus();
  } else {
    connect();
  }
});
ipInput.addEventListener('keydown', (e) => e.key === 'Enter' && !app.connected && connect());
ipInput.addEventListener('change', () => {
  const match = nicFor(ipInput.value.trim());
  if (match) nicSelect.value = match.name;
});
nicSelect.addEventListener('change', () => store.set('nic', nicSelect.value));

$('#discover').addEventListener('click', async () => {
  const nic = selectedNic();
  if (!nic) return toast('Choose a network interface first.', 'warn');
  const btn = $('#discover');
  btn.disabled = true;
  btn.textContent = 'Searching…';
  discoverList.hidden = false;
  discoverList.innerHTML = `<div class="dd-note">Looking for analyzers on ${esc(nic.name)} (${esc(nic.network)}/${nic.prefix})…</div>`;
  try {
    const { devices, method } = await bridge.discover(nic.name);
    discoverList.innerHTML = devices.length
      ? devices
          .map(
            (d) => `<button class="dd-item" data-host="${esc(d.host)}">
              <b>${esc(d.model)}</b> <span>${esc(d.host)}</span><small>${esc(d.manufacturer)} · S/N ${esc(d.serial)} · FW ${esc(d.firmware)}</small>
            </button>`
          )
          .join('')
      : `<div class="dd-note">No VXI-11 instruments answered on ${esc(nic.name)}${method === 'scan' ? ' (broadcast and subnet scan)' : ''}.
         Check the analyzer's LAN settings under System › I/O Setting › LAN.</div>`;
  } catch (err) {
    discoverList.innerHTML = `<div class="dd-note error">${esc(err.message)}</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Discover';
  }
});
discoverList.addEventListener('click', (e) => {
  const item = e.target.closest('.dd-item');
  if (!item) return;
  discoverList.hidden = true;
  if (app.run?.busy) return toast('Wait for the current step to finish.', 'warn');
  ipInput.value = item.dataset.host;
  (app.connected ? disconnect() : Promise.resolve()).then(connect);
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.discover-wrap')) discoverList.hidden = true;
});

$('#demo').addEventListener('change', async (e) => {
  if (app.run?.busy) {
    e.target.checked = app.demo;
    return toast('Wait for the current step to finish.', 'warn');
  }
  app.demo = e.target.checked;
  app.cal = null;
  store.set('demo', app.demo ? '1' : '0');
  resetPanel();
  restartRun();
  renderStatus();
});

// --- test list ---------------------------------------------------------------

// --- test search ---------------------------------------------------------------
// Matches a test by its name, summary or group, or by the model number of any
// gear it offers in a pick list (attenuators, dipoles, helicals, cable types).
// Case, spaces and dashes are ignored, so "hat3" finds HAT-3A+.

const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

/** Every pick-list option a test offers, with its model part (before " · ") for matching. */
const optionsOf = (test) =>
  test.steps
    .flatMap((s) => (Array.isArray(s.fields) ? s.fields : []))
    .filter((f) => f.type === 'select')
    .flatMap((f) => f.options.filter(([value]) => value !== '').map(([value, label]) => ({ field: f.id, value, model: label.split(' · ')[0] })));
const gearOf = (test) => optionsOf(test).map((o) => o.model);

/**
 * The one option a model-number search points at, to pre-select when the test
 * opens: an exact match beats a whole-number match ("HAT-3" → HAT-3A+, not
 * HAT-30A+), which beats a partial one. When several tie (a search for "UA8"
 * fits every UA8 range) nothing is picked, so the tech chooses.
 */
function presetFor(test, query) {
  const q = squash(query);
  if (!q) return null;
  // matched from the start of any word in the model ("S8091" in "PWS Domed Helical S8091"):
  // exact, then whole-number, then partial; anywhere else inside it only counts as weak (3)
  const rank = (m) => {
    let best = null;
    for (const at of [...m.matchAll(/[a-z0-9]+/gi)].map((w) => w.index)) {
      const g = squash(m.slice(at));
      const r = g === q ? 0 : g.startsWith(q) ? (/\d/.test(q.at(-1)) && /\d/.test(g[q.length]) ? 2 : 1) : null;
      if (r !== null && (best === null || r < best)) best = r;
    }
    return best ?? (squash(m).includes(q) ? 3 : null);
  };
  // a match somewhere inside a model number ("t12" in HAT-12A+) is too weak to pick it for the tech
  const hits = optionsOf(test).map((o) => ({ ...o, r: rank(o.model) })).filter((o) => o.r !== null && o.r <= 2);
  if (!hits.length) return null;
  const top = Math.min(...hits.map((o) => o.r));
  const best = hits.filter((o) => o.r === top);
  return new Set(best.map((o) => o.value)).size === 1 ? best[0] : null;
}

function searchTest(test, query) {
  const q = squash(query);
  if (!q) return { show: true, gear: [] };
  const words = query.split(/\s+/).map(squash).filter(Boolean);
  const text = squash(`${test.name} ${test.summary} ${test.group}`);
  const gear = [...new Set(gearOf(test).filter((g) => squash(g).includes(q)))];
  const byName = words.every((w) => text.includes(w));
  // list matching gear only when that is why the test showed up
  return { show: byName || gear.length > 0, gear: byName ? [] : gear, byName };
}

function renderTests() {
  const query = $('#test-search').value.trim();
  const groups = {};
  const found = {};
  for (const t of TESTS) {
    found[t.id] = searchTest(t, query);
    if (found[t.id].show) (groups[t.group] ??= []).push(t);
  }
  const gearLine = (gear) =>
    gear.length ? `<span class="test-gear">${esc(gear.slice(0, 3).join(', '))}${gear.length > 3 ? ` and ${gear.length - 3} more` : ''}</span>` : '';
  if (!Object.keys(groups).length) {
    $('#tests').innerHTML = `<p class="test-none">Nothing matches “${esc(query)}”. Try the model number printed on the gear, or part of a test name.</p>`;
    return;
  }
  $('#tests').innerHTML = Object.entries(groups)
    .map(
      ([group, tests]) => `
      <div class="test-group">
        <h3>${esc(group)}</h3>
        ${tests
          .map(
            (t) => `<button class="test-item ${app.run?.test.id === t.id ? 'active' : ''}" data-test="${t.id}" ${t.comingSoon ? 'disabled' : ''}>
              <span class="test-name">${esc(titleCase(t.name))}</span>
              <span class="test-sum">${esc(t.comingSoon ? 'Coming soon' : t.summary)}</span>
              ${gearLine(found[t.id].gear)}
            </button>`
          )
          .join('')}
      </div>`
    )
    .join('');
}
$('#test-search').addEventListener('input', renderTests);
$('#test-search').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.target.value = '';
    renderTests();
  }
});
$('#tests').addEventListener('click', (e) => {
  const item = e.target.closest('.test-item');
  if (!item || item.disabled) return;
  if (app.run?.busy) return toast('Wait for the current step to finish.', 'warn');
  selectTest(item.dataset.test);
  // opened from a model-number search: have that model already picked
  const preset = presetFor(app.run.test, $('#test-search').value.trim());
  if (preset && !searchTest(app.run.test, $('#test-search').value.trim()).byName) {
    app.run.form[preset.field] = preset.value;
    renderSteps();
  }
});

function resetPanel() {
  panel.setMenu('', []);
  panel.setEntry(null);
  panel.setTrace([]);
  panel.setMarker(null);
  panel.setBands([]);
  panel.setTg(false);
  panel.setView({ startHz: 0, stopHz: 1.5e9, refDbm: 0, normalized: false, refPosPct: 100 });
  setConnection('none');
  panel.attention([]);
  $('#keylog').innerHTML = '';
  $('#caption').textContent = 'Key presses appear here as a test runs.';
}

/** `form` carries the tech's choices over when the same test starts again (Calibrate Again, Finish). */
function selectTest(id, { fullCalibration = false, form = {} } = {}) {
  let test = TESTS.find((t) => t.id === id);
  const cal = fullCalibration ? null : reusableCal(test.steps[0]);
  if (cal) test = { ...test, steps: [checkStepFor(test.steps[0], cal), ...test.steps.slice(1)] };
  app.run = { test, stepIdx: 0, state: {}, form: { ...form }, busy: false, error: null, log: [] };
  app.history[test.id] ??= [];
  resetPanel();
  renderTests();
  enterStep(0);
}

// --- running steps -----------------------------------------------------------

function setConnection(kind) {
  connection = kind;
  panel.setConnection(kind);
}

function enterStep(idx) {
  const run = app.run;
  run.stepIdx = idx;
  run.error = null;
  const step = run.test.steps[idx];
  // a connection can depend on the step's fields (which antenna is being drawn)
  // a connection can depend on the step's fields and state (which unit, which port is being drawn)
  if (step.connection) setConnection(typeof step.connection === 'function' ? step.connection(run.form, run.state) : step.connection);
  panel.attention(step.attention ?? []);
  renderSteps();
}

const inst = {
  async write(...cmds) {
    const r = app.demo ? await simulator.write(...cmds) : await bridge.write(...cmds);
    for (const e of r.errors ?? []) ctxLog(`Analyzer reported: ${e}`, 'warn');
    return r;
  },
  query: (c, t) => (app.demo ? simulator.query(c) : bridge.query(c, t)),
  sweep: (n) => (app.demo ? simulator.sweep(n) : bridge.sweep(n)),
  normalize: (p) => (app.demo ? simulator.normalize(p) : bridge.normalize(p)),
  release: () => (app.demo ? simulator.release() : bridge.release()),
  hint: (h) => app.demo && simulator.hint(h),
};

function ctxLog(text, kind = 'info') {
  app.run?.log.push({ text, kind, at: new Date() });
  renderLog();
}

let pace = Number(store.get('pace', '1'));
panel.setPace(pace);
$('#pace').value = String(pace);
$('#pace').addEventListener('change', (e) => {
  pace = Number(e.target.value);
  panel.setPace(pace);
  store.set('pace', String(pace));
});

function addChip(key, note) {
  const log = $('#keylog');
  const chip = document.createElement('span');
  chip.className = 'chip new';
  chip.innerHTML = `<b>${esc(key)}</b>${note && note !== key ? ` ${esc(note)}` : ''}`;
  log.appendChild(chip);
  setTimeout(() => chip.classList.remove('new'), 1200);
  log.scrollLeft = log.scrollWidth;
}

const DIGIT_KEY = { '.': 'kDot', '-': 'kSign' };

function makeCtx() {
  const run = app.run;
  const ctx = {
    panel,
    inst,
    state: run.state,
    form: run.form,
    history: app.history[run.test.id],
    demo: app.demo,
    analyzer: app.demo ? null : app.identity,
    records: {
      save: (summary, detail) => bridge.saveRecord(run.test.id, summary, detail),
      list: (serial) => bridge.listRecords(run.test.id, serial),
    },
    say(text) {
      $('#caption').textContent = text;
    },
    log: ctxLog,
    async press(id, note) {
      addChip(KEY_NAMES[id] ?? id, note);
      const soft = /^soft(\d)$/.exec(id);
      if (soft) panel.selectSoft(Number(soft[1]));
      await panel.press(id);
    },
    async knob(clicks, note) {
      addChip('Knob', note);
      await panel.turnKnob(clicks);
    },
    /** Softkey → digits on the keypad → unit softkey (or Enter), as a person would. */
    async enterNumber(softN, label, digits, unitMenu, unitSoft, unitLabel) {
      const back = panel.currentMenu();
      await ctx.press(`soft${softN}`, label);
      let typed = '';
      panel.setEntry(label, '_');
      for (const ch of digits) {
        typed += ch;
        panel.setEntry(label, `${typed}_`);
        await ctx.press(DIGIT_KEY[ch] ?? `k${ch}`);
      }
      if (unitMenu) {
        panel.setMenu(label, unitMenu);
        await ctx.press(`soft${unitSoft}`, unitLabel);
      } else {
        await ctx.press('enter', 'Enter');
      }
      panel.setEntry(null);
      panel.setMenu(back.title, back.items);
      panel.setMenuValue(softN, unitMenu ? `${unitLabel.startsWith('-') ? '-' : ''}${typed} ${unitLabel.replace(/^-/, '')}` : typed);
      panel.selectSoft(softN);
    },
  };
  return ctx;
}

/** Where a step goes next: a step id or index, or a function of the run's state (a step repeated per port). */
const nextOf = (step) => (typeof step.next === 'function' ? step.next(app.run.state) : step.next);

async function runStep() {
  const run = app.run;
  const step = run.test.steps[run.stepIdx];
  const go = (target) => enterStep(typeof target === 'string' ? run.test.steps.findIndex((s) => s.id === target) : target);
  if (!step.run) {
    for (const id of step.clearFields ?? []) delete run.form[id];
    return go(nextOf(step) ?? run.stepIdx + 1);
  }

  // read the step's fields before they re-render
  for (const f of fieldsOf(step, run.state)) run.form[f.id] = document.getElementById(`f-${f.id}`)?.value ?? '';
  run.busy = true;
  run.error = null;
  ctxLog(`— ${titleCase(step.title)} —`, 'head');
  $('#keylog').innerHTML = ''; // each step starts its own key sequence
  panel.attention([]);
  renderSteps();
  // calibrating changes the analyzer's settings straight away, so the old reference is gone
  // whether or not this one finishes
  if (step.calibration) app.cal = null;
  try {
    await step.run(makeCtx());
    if (step.calibration) {
      const now = Date.now();
      app.cal = { key: calibrationKey(step.calibration), label: titleCase(run.test.name), demo: app.demo, at: now, checkedAt: now, state: { ...run.state } };
    }
    run.busy = false;
    go(nextOf(step) ?? run.stepIdx + 1);
  } catch (err) {
    run.busy = false;
    run.error = err.message;
    ctxLog(err.message, 'error');
    $('#caption').textContent = 'Stopped — see the instructions panel';
    panel.attention(step.attention ?? []);
    renderSteps();
  }
}

async function secondaryAction(action) {
  const run = app.run;
  // a test's own secondary button (e.g. "Back one port"): change state, then show the step again
  if (typeof action === 'function') {
    action(run.state);
    enterStep(run.stepIdx);
    return;
  }
  if (action === 'skip') {
    for (const id of run.test.steps[run.stepIdx].clearFields ?? []) delete run.form[id];
    enterStep(run.stepIdx + 1);
    return;
  }
  if (action === 'recalibrate') {
    captureFields();
    selectTest(run.test.id, { fullCalibration: true, form: run.form });
    return;
  }
  if (action === 'finish') {
    run.busy = true;
    renderSteps();
    app.cal = null; // releasing turns Normalize off
    try {
      await inst.release();
      toast('Analyzer released: TG off, Normalize off, continuous sweep.', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    }
    // keep the model picks for next time, not the last serial number
    const { cableId, ...keep } = run.form;
    selectTest(run.test.id, { form: keep });
  }
}

// --- right-hand panel --------------------------------------------------------

function renderLog() {
  const box = $('#activity');
  if (!box) return;
  const log = app.run?.log ?? [];
  box.innerHTML = log
    .map((l) => `<li class="log-${l.kind}">${esc(l.text)}</li>`)
    .join('');
  $('#activity-wrap').hidden = log.length === 0;
  // while a step runs, follow its newest entry; once it is done, renderSteps decides
  if (log.length && app.run?.busy) box.lastElementChild?.scrollIntoView({ block: 'nearest' });
}

function renderSteps() {
  const run = app.run;
  const body = $('#step');
  const footer = $('#step-footer');
  if (!run) {
    body.innerHTML = `<div class="empty"><h2>Choose a Test</h2><p>Pick a test on the left. Each one walks through the setup step by step: it shows the keys a person would press on the analyzer, and tells you when to connect or swap a cable.</p></div>`;
    footer.innerHTML = '';
    return;
  }
  const { test, stepIdx } = run;
  const step = test.steps[stepIdx];
  const val = (v) => (typeof v === 'function' ? v(run.state, app.history[test.id]) : v ?? '');
  const ready = app.demo || app.connected;

  $('#step-dots').innerHTML = test.steps
    .map((s, i) => `<span class="dot ${i < stepIdx ? 'done' : i === stepIdx ? 'current' : ''}" title="${esc(titleCase(s.title))}"><i>${i + 1}</i>${esc(titleCase(s.title))}</span>`)
    .join('');

  const result = step.result && test.renderResult ? test.renderResult(run.state, app.history[test.id]) : null;
  body.innerHTML = `
    <div class="step-head"><span class="step-num">Step ${stepIdx + 1} of ${test.steps.length}</span><h2>${esc(titleCase(step.title))}</h2></div>
    ${result?.hero ?? ''}
    ${step.intro ? `<div class="prose">${val(step.intro)}</div>` : ''}
    ${step.action ? `<div class="callout"><div class="callout-title">Your part</div>${val(step.action)}</div>` : ''}
    ${result?.details ?? ''}
    ${fieldsOf(step, run.state)
      .map((f) => {
        const v = esc(run.form[f.id] ?? '');
        const input =
          f.type === 'select'
            ? `<select id="f-${f.id}">${f.options.map(([o, l]) => `<option value="${esc(o)}" ${run.form[f.id] === o ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
            : `<input id="f-${f.id}" type="${f.type ?? 'text'}" value="${v}" placeholder="${esc(f.placeholder ?? '')}" ${f.type === 'number' ? 'min="0" step="any"' : ''}>`;
        return `<label class="field"><span>${esc(f.label)}</span>${input}</label>`;
      })
      .join('')}
    ${run.error ? `<div class="alert error"><b>That step did not finish.</b> ${esc(run.error)}</div>` : ''}
    <div id="activity-wrap" class="activity" hidden><div class="callout-title">Activity</div><ul id="activity"></ul></div>`;
  renderLog();
  // a finished step opens at the top, where the result and verdict (or the next
  // instruction) are; a failed one brings its error into view
  if (!run.busy) {
    body.scrollTop = 0;
    body.querySelector('.alert.error')?.scrollIntoView({ block: 'nearest' });
  }

  // a secondary button can depend on state ("Back one port" only once there is one to go back to)
  const secondary = typeof step.secondary === 'function' ? step.secondary(run.state) : step.secondary;
  const needsHw = !!step.run;
  const label = run.busy ? 'Working…' : run.error ? 'Try again' : (typeof step.button === 'function' ? step.button(run.state) : step.button) ?? 'Next';
  footer.innerHTML = `
    ${!ready && needsHw ? '<div class="footer-hint">Connect to an analyzer (top bar) or turn on Demo mode.</div>' : ''}
    <div class="footer-buttons">
      ${secondary ? `<button class="btn ghost" id="secondary" title="${esc(secondary.title ?? '')}" ${run.busy ? 'disabled' : ''}>${esc(secondary.label)}</button>` : ''}
      <button class="btn primary" id="primary" ${run.busy || (needsHw && !ready) ? 'disabled' : ''}>${esc(label)}${run.busy ? '' : ' →'}</button>
    </div>`;
  $('#primary').addEventListener('click', runStep);
  if (typeof step.connection === 'function') {
    for (const f of fieldsOf(step, run.state)) {
      document.getElementById(`f-${f.id}`)?.addEventListener('change', (e) => {
        run.form[f.id] = e.target.value;
        setConnection(step.connection(run.form, run.state));
      });
    }
  }
  $('#secondary')?.addEventListener('click', () => secondaryAction(secondary.action));
  body.querySelectorAll('[data-action]').forEach((b) =>
    b.addEventListener('click', () => test.actions?.[b.dataset.action]?.(run.state, app.history[test.id]))
  );
}

// --- misc --------------------------------------------------------------------

function toast(message, kind = 'info') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = message;
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 5200);
  setTimeout(() => t.remove(), 5600);
}

async function init() {
  renderTests();
  renderSteps();
  await loadNics();
  try {
    const s = await bridge.status();
    if (s.connected) {
      app.connected = true;
      app.identity = s.identity;
      ipInput.value = s.host;
    }
  } catch {
    toast('The RAFT server is not running. Start it with start-mac.command or start-windows.bat.', 'error');
  }
  renderStatus();
  selectTest(TESTS.find((t) => !t.comingSoon).id);
}

init();
