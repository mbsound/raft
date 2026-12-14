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
  // test id -> results this session. Simulated results are kept apart from real ones, so
  // practising in demo mode never puts pretend rows in a real session's tables or CSV.
  histories: { real: {}, demo: {} },
  get history() {
    return this.histories[this.demo ? 'demo' : 'real'];
  },
  // the reference stored on the analyzer right now, from whichever test stored it last:
  // { key, label, demo, at, checkedAt, state }
  cal: null,
};

// A stored calibration is offered for reuse for this long after it was made or last checked.
// The check sweep is what proves it still holds; the time limit just keeps old ones from
// being offered at all.
const CAL_REUSE_MS = 2 * 60 * 60 * 1000;

// What a calibrate step leaves in a run's state for the later steps to read. Only these are
// carried over when a calibration is reused: never another run's results or load check.
const CAL_STATE_KEYS = ['normalizedAt', 'normFlatness', 'calibratedAt'];
/** Where `step` keeps its state: a suite gives each of its parts a slice of its own. */
const calSlice = (step, state) => (step.stateKey ? (state[step.stateKey] ??= {}) : state);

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
    checks: { step, cal }, // what this stands in for, so it can be put back
    async run(ctx) {
      // the screen may have been open a while: reconnecting, another analyzer or the time limit
      // all mean this is no longer the calibration it offered to check
      if (reusableCal(step) !== cal) throw new Error('The analyzer is no longer holding that calibration. Press Calibrate Again.');
      const off = await checkCalibration(ctx, step.calibration);
      Object.assign(calSlice(step, ctx.state), cal.state);
      // flatness as just checked across this test's own bands, not as first calibrated
      if ('normFlatness' in cal.state) calSlice(step, ctx.state).normFlatness = off;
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

const ipToInt = (ip) => ip.split('.').reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
// four numbers, none over 255: "192.168.4.300" is a slip of the finger, not an address on another network
const isIp = (host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host) && host.split('.').every((o) => Number(o) <= 255);
/** Is `host` an address on this interface's own subnet? */
const nicReaches = (n, host) => isIp(host) && (ipToInt(n.address) & ipToInt(n.netmask)) === (ipToInt(host) & ipToInt(n.netmask));

// Interfaces are told apart by address, not name: on Windows one adapter can hold
// several addresses, and they all share its name.
const selectedNic = () => app.nics.find((n) => n.address === nicSelect.value) ?? null;

/**
 * The interface whose subnet holds `host`. Two interfaces can both claim it
 * (10.240.0.5 with a 255.0.0.0 mask, which is what Windows fills in for a 10.x
 * address, also covers 10.242.x.x), so the narrowest subnet wins, not the first listed.
 */
function nicFor(host) {
  return app.nics.filter((n) => nicReaches(n, host)).sort((a, b) => b.prefix - a.prefix)[0] ?? null;
}

/**
 * Point the interface list at one that can reach `host`. The interface already
 * chosen stays whenever it can: the tech's choice is never swapped for another
 * interface that merely also covers the address.
 */
function matchNicTo(host) {
  const current = selectedNic();
  if (current && nicReaches(current, host)) return;
  const match = nicFor(host);
  if (match) nicSelect.value = match.address;
}

function rememberNic() {
  const nic = selectedNic();
  if (!nic) return;
  store.set('nic', nic.name);
  store.set('nicAddress', nic.address);
}

/**
 * Read this computer's interfaces and fill the list. Called at start and again before
 * discovering or connecting: cables get plugged in and addresses handed out after the page
 * has loaded, on Windows especially.
 */
async function loadNics({ matchSavedAddress = false } = {}) {
  const chosen = nicSelect.value; // what is picked now stays picked if it is still there
  try {
    app.nics = await bridge.nics();
  } catch {
    app.nics = [];
  }
  nicSelect.innerHTML = app.nics.length
    ? app.nics.map((n) => `<option value="${esc(n.address)}">${esc(n.name)} — ${esc(n.address)}/${n.prefix}</option>`).join('')
    : '<option value="">No network interfaces found</option>';
  // the remembered interface (by address, or by name if its address has changed since),
  // unless it cannot reach the remembered analyzer and another one can
  const savedAddress = store.get('nicAddress', '');
  const savedName = store.get('nic', '');
  const pick = app.nics.find((n) => n.address === chosen) ?? app.nics.find((n) => n.address === savedAddress) ?? app.nics.find((n) => n.name === savedName) ?? app.nics[0];
  if (pick) nicSelect.value = pick.address;
  // only when the page opens: later the tech's own choice stands until they connect
  if (matchSavedAddress) matchNicTo(ipInput.value.trim());
}

function renderStatus() {
  const chip = statusChip;
  chip.className = 'status-chip';
  if (app.demo) {
    chip.classList.add('demo');
    chip.textContent = 'Demo mode — simulated analyzer';
  } else if (app.connected) {
    chip.classList.add('ok');
    chip.textContent = `${app.identity.model} · ${app.identity.serial} · ${app.host ?? ipInput.value.trim()}`;
  } else {
    chip.textContent = 'Not connected';
  }
  $('#connect').textContent = app.connected ? 'Disconnect' : 'Connect';
  $('#connect').disabled = app.demo || !!app.connecting;
  $('#demo').checked = app.demo;
  captureFields();
  renderSteps();
}

/** A step's fields; a function of state when they change as the step repeats. */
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

/**
 * Connect to the address in the IP box. `viaNic` is the interface a discovered
 * analyzer answered on: it is used as is. Otherwise the chosen interface is kept
 * if it can reach the address.
 */
async function connect(viaNic) {
  if (app.demo) return;
  if (app.run?.busy) return toast('Wait for the current step to finish.', 'warn');
  // one at a time: a second press while the first is still at it (a first connect can take a
  // quarter of a minute) would drop the analyzer and start all over again
  if (app.connecting) return;
  app.connecting = true;
  $('#connect').disabled = true;
  const host = ipInput.value.trim();
  statusChip.className = 'status-chip busy';
  statusChip.textContent = `Connecting to ${host}…`;
  try {
    await loadNics();
    const found = viaNic && app.nics.some((n) => n.address === viaNic);
    if (found) nicSelect.value = viaNic;
    else matchNicTo(host);
    // Tie the connection to the chosen interface only when the analyzer is on that interface's
    // own network (or was found through it). A name, or an address reached through a router,
    // is for the computer to route: tied to the wrong interface it would never get there.
    const nic = selectedNic();
    const from = nic && (found || nicReaches(nic, host)) ? nic.address : undefined;
    const r = await bridge.connect(host, from);
    idleScreenUp = true; // connecting puts the lettering up itself
    active();
    app.connected = true;
    app.host = r.host ?? host;
    app.identity = r.identity;
    app.cal = null; // whatever is on this analyzer was not calibrated through this session
    store.set('ip', host);
    rememberNic();
    if (!/^DSA8/i.test(r.identity.model)) toast(`${r.identity.model} is not a DSA800-series analyzer; tests may not work.`, 'warn');
  } catch (err) {
    app.connected = false;
    toast(err.message, 'error');
  } finally {
    app.connecting = false;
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
ipInput.addEventListener('change', () => matchNicTo(ipInput.value.trim()));
nicSelect.addEventListener('change', rememberNic);

/** One found analyzer as a row to click; `nic` is the interface it answered on. */
const deviceRow = (d, nic, elsewhere) => `<button class="dd-item" data-host="${esc(d.host)}" data-nic="${esc(nic.address)}">
    <b>${esc(d.model)}</b> <span>${esc(d.host)}</span><small>${esc(d.manufacturer)} · S/N ${esc(d.serial)} · FW ${esc(d.firmware)}${elsewhere ? ` · on ${esc(nic.name)}` : ''}</small>
  </button>`;

$('#discover').addEventListener('click', async () => {
  const btn = $('#discover');
  btn.disabled = true;
  btn.textContent = 'Searching…';
  discoverList.hidden = false;
  discoverList.innerHTML = '<div class="dd-note">Looking for analyzers…</div>';
  try {
    // an interface plugged in or given an address since the page loaded has to be on the list first
    await loadNics();
    const nic = selectedNic();
    if (!nic) {
      discoverList.innerHTML = '<div class="dd-note">This computer has no network interface with an address. Plug in the network cable, or join the Wi-Fi network, then press Discover again.</div>';
      return;
    }
    discoverList.innerHTML = `<div class="dd-note">Looking for analyzers on ${esc(nic.name)} (${esc(nic.address)})…</div>`;
    const first = await bridge.discover(nic.address);
    if (first.devices.length) {
      discoverList.innerHTML = first.devices.map((d) => deviceRow(d, nic, false)).join('');
      return;
    }
    // Nothing on the interface chosen. The analyzer is very often on one of the others (the list
    // starts on whichever Windows names first), so look there too before giving up.
    const rows = [];
    let partial = first.partial;
    for (const other of app.nics.filter((n) => n.address !== nic.address)) {
      discoverList.innerHTML = `<div class="dd-note">Nothing on ${esc(nic.name)}. Looking on ${esc(other.name)} (${esc(other.address)})…</div>`;
      const r = await bridge.discover(other.address).catch(() => ({ devices: [], partial: false }));
      partial ||= r.partial;
      rows.push(...r.devices.map((d) => deviceRow(d, other, true)));
    }
    discoverList.innerHTML = rows.length
      ? rows.join('')
      : `<div class="dd-note">No analyzer answered on ${app.nics.length > 1 ? 'any network interface' : esc(nic.name)}.
         ${partial
           ? `One of these networks is too large to search all of it, so the analyzer may still be there. Read its IP address on the
              analyzer under <b>System › I/O Setting › LAN</b>, type it into the Analyzer IP box and press Connect.`
           : `On the analyzer, check <b>System › I/O Setting › LAN</b>: it needs an IP address on this computer's network, and its
              subnet mask should be <b>${esc(nic.netmask)}</b>, the same as this computer's.`}</div>`;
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
  // before anything is dropped: in demo mode connect() does nothing, and the live connection would just be lost
  if (app.demo) return toast('Untick Demo first, then choose the analyzer again.', 'warn');
  ipInput.value = item.dataset.host;
  // connect through the interface the analyzer was found on, whatever else could also reach it
  const viaNic = item.dataset.nic;
  (app.connected ? disconnect() : Promise.resolve()).then(() => connect(viaNic));
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.discover-wrap')) discoverList.hidden = true;
});

// --- the analyzer's screen when nobody is using it ---------------------------
//
// After five minutes with no click, key press or running step, the lettering
// goes back on the analyzer's own screen. It is kept to a test's first step or
// its result, so nobody looks up part-way through a test to find the trace
// gone. The bridge puts the analyzer back as it was, calibration included, the
// moment the next step runs.

const IDLE_MS = 5 * 60 * 1000;
let lastActivity = Date.now();
let idleScreenUp = false; // the lettering is up and nothing has been done since
const active = () => {
  lastActivity = Date.now();
};
// scrolling counts: somebody reading down a result is not away
for (const type of ['pointerdown', 'keydown', 'input', 'wheel', 'scroll', 'touchmove']) document.addEventListener(type, active, { capture: true, passive: true });

async function showIdleScreen() {
  const run = app.run;
  if (idleScreenUp || app.demo || !app.connected || !run || run.busy) return;
  if (Date.now() - lastActivity < IDLE_MS) return;
  const step = run.test.steps[run.stepIdx];
  if (run.stepIdx !== 0 && !step.result) return;
  idleScreenUp = true; // one try per quiet spell, whether or not it works
  // Nothing else may start while the analyzer is being taken over, but the page is left exactly
  // as it is: somebody may be reading a result on it, and a redraw would scroll it out from under them.
  run.busy = true;
  const buttons = [...document.querySelectorAll('#step-footer button')].filter((b) => !b.disabled);
  buttons.forEach((b) => (b.disabled = true));
  // if RAFT has stopped or the analyzer has gone, the next real action will say so
  await bridge.splash().catch(() => {});
  run.busy = false;
  buttons.forEach((b) => (b.disabled = false));
}
setInterval(showIdleScreen, 15 * 1000);

// --- settings ----------------------------------------------------------------

const settingsPanel = $('#settings-panel');
const locationSelect = $('#set-location');
const locationNote = $('#set-location-note');
let settings = null; // { location, locations: [{ id, place, label }] }

function renderSettings() {
  if (!settings) {
    locationSelect.innerHTML = '<option value="">Not available</option>';
    locationSelect.disabled = true;
    locationNote.textContent = 'Settings could not be loaded. Check RAFT is running, then reload this page.';
    return;
  }
  locationSelect.disabled = false;
  locationSelect.innerHTML = settings.locations.map((l) => `<option value="${esc(l.id)}">${esc(l.place)}</option>`).join('');
  locationSelect.value = settings.location;
  const now = settings.locations.find((l) => l.id === settings.location);
  locationNote.textContent = `When RAFT connects, the analyzer's own screen reads "${now?.label ?? ''}" until the first test starts.`;
}

async function loadSettings() {
  settings = await bridge.settings().catch(() => null);
  renderSettings();
}

$('#settings').addEventListener('click', () => {
  settingsPanel.hidden = !settingsPanel.hidden;
  $('#settings').setAttribute('aria-expanded', String(!settingsPanel.hidden));
  if (!settingsPanel.hidden) {
    // open toward whichever side has room: the button sits at the right on a wide window, at the left on a narrow one
    const button = $('#settings').getBoundingClientRect();
    const fitsLeftward = button.right - settingsPanel.offsetWidth >= 8;
    settingsPanel.style.right = fitsLeftward ? '0' : 'auto';
    settingsPanel.style.left = fitsLeftward ? 'auto' : '0';
  }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('.settings-wrap')) return;
  settingsPanel.hidden = true;
  $('#settings').setAttribute('aria-expanded', 'false');
});

locationSelect.addEventListener('change', async () => {
  if (app.run?.busy) {
    locationSelect.value = settings.location;
    return toast('Wait for the current step to finish.', 'warn');
  }
  const place = settings.locations.find((l) => l.id === locationSelect.value)?.place ?? '';
  locationSelect.disabled = true;
  // with an idle analyzer connected the new screen is drawn straight away, which takes a little while
  locationNote.textContent = app.connected && !app.demo ? 'Saving, and updating the analyzer\'s screen. This can take 20 seconds…' : 'Saving…';
  try {
    const saved = await bridge.saveSettings({ location: locationSelect.value });
    settings = saved;
    toast(saved.shown ? `Location set to ${place}. The analyzer's screen has been updated.` : `Location set to ${place}. The analyzer shows it the next time RAFT connects.`, 'ok');
  } catch (err) {
    toast(err.message, 'error');
  }
  renderSettings();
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

// Groups the tech has folded away, remembered on this computer. A search opens them all.
const collapsed = new Set((() => {
  try {
    return JSON.parse(store.get('collapsedGroups', '[]'));
  } catch {
    return [];
  }
})());

// The list shows single tests, suites (several tests in one flow), or the equipment
// with what can test each piece; the choice is remembered on this computer.
let testsView = ['tests', 'equipment', 'suites'].includes(store.get('testsView')) ? store.get('testsView') : 'tests';
// folds are kept per view: plain group names for Tests, 'suites:…' and 'eq:…' for the others
const foldKey = (group) => (testsView === 'tests' ? group : `${testsView === 'suites' ? 'suites' : 'eq'}:${group}`);

/** Every piece of gear the tests offer, by group, with each test or suite that covers it. */
function equipmentIndex() {
  const items = new Map();
  for (const t of TESTS) {
    if (t.comingSoon) continue;
    const byModel = new Map();
    for (const o of optionsOf(t)) {
      if (!byModel.has(o.model)) byModel.set(o.model, []);
      byModel.get(o.model).push(o);
    }
    for (const [model, opts] of byModel) {
      // the maker is the model's first word unless the test names it (attenuators don't carry a brand)
      const maker = t.gear?.maker ?? model.split(' ')[0];
      const type = t.gear?.type ?? 'Other';
      const key = `${t.group}|${maker}|${type}|${model}`;
      // under its maker's heading the brand isn't repeated: "PA805SWB", not "Shure PA805SWB"
      const name = model.startsWith(`${maker} `) ? model.slice(maker.length + 1) : model;
      if (!items.has(key)) items.set(key, { group: t.group, maker, type, model, name, uses: [] });
      // pre-pick the model only when one entry is it (not when it has several ranges)
      items.get(key).uses.push({ test: t, field: opts[0].field, value: opts.length === 1 ? opts[0].value : '' });
    }
  }
  return [...items.values()];
}

function groupHead(group, open, count) {
  return `<h3><button class="test-group-head" data-group="${esc(group)}" aria-expanded="${open}">
    <span class="chev" aria-hidden="true">▾</span>${esc(group)}<span class="test-count">${count}</span>
  </button></h3>`;
}

function renderEquipment(query) {
  const words = query.split(/\s+/).map(squash).filter(Boolean);
  const items = equipmentIndex().filter((it) => {
    const text = squash(`${it.model} ${it.maker} ${it.type} ${it.group} ${it.uses.map((u) => u.test.name).join(' ')}`);
    return words.every((w) => text.includes(w));
  });
  if (!items.length) {
    $('#tests').innerHTML = `<p class="test-none">No equipment matches “${esc(query)}”.</p>`;
    return;
  }
  const groups = {};
  for (const it of items) (groups[it.group] ??= []).push(it);
  $('#tests').innerHTML = Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([group, list]) => {
      const open = !!query || !collapsed.has(foldKey(group));
      // group › maker › type › model, each level in alphabetical order
      const makers = {};
      for (const it of list) ((makers[it.maker] ??= {})[it.type] ??= []).push(it);
      return `
      <div class="test-group ${open ? '' : 'collapsed'}">
        ${groupHead(group, open, list.length)}
        <div class="eq-body">${Object.entries(makers)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([maker, types]) => {
            const mKey = `${group}›${maker}`;
            const mOpen = !!query || !collapsed.has(foldKey(mKey));
            const count = Object.values(types).reduce((n, l) => n + l.length, 0);
            return `<div class="eq-maker ${mOpen ? '' : 'collapsed'}">
              <button class="eq-maker-head test-group-head" data-group="${esc(mKey)}" aria-expanded="${mOpen}">
                <span class="chev" aria-hidden="true">▾</span>${esc(maker)}<span class="test-count">${count}</span>
              </button>
              <div class="eq-types">${Object.entries(types)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([type, models]) => `<div class="eq-type">${esc(type)}</div>${models
                  .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
                  .map((it) => `<div class="eq-item">
            <div class="eq-name">${esc(it.name)}</div>
            <div class="eq-uses">${it.uses
              .map((u) => `<button class="eq-use ${u.test.suite ? 'suite' : ''}" data-test="${u.test.id}" data-field="${esc(u.field)}" data-value="${esc(u.value)}"
                title="${esc(u.test.summary)}">${u.test.suite ? 'Suite · ' : ''}${esc(titleCase(u.test.name))}</button>`)
              .join('')}</div>
          </div>`)
                  .join('')}`)
                .join('')}</div>
            </div>`;
          })
          .join('')}</div>
      </div>`;
    })
    .join('');
}

function renderTests() {
  const query = $('#test-search').value.trim();
  document.querySelectorAll('.tests-views [data-view]').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === testsView);
    b.setAttribute('aria-selected', b.dataset.view === testsView);
  });
  $('#test-search').placeholder = testsView === 'equipment' ? 'Search equipment or a model number' : 'Search tests or a model number';
  if (testsView === 'equipment') return renderEquipment(query);
  const groups = {};
  const found = {};
  for (const t of TESTS.filter((t) => !!t.suite === (testsView === 'suites'))) {
    found[t.id] = searchTest(t, query);
    if (found[t.id].show) (groups[t.group] ??= []).push(t);
  }
  const gearLine = (gear) =>
    gear.length ? `<span class="test-gear">${esc(gear.slice(0, 3).join(', '))}${gear.length > 3 ? ` and ${gear.length - 3} more` : ''}</span>` : '';
  if (!Object.keys(groups).length) {
    $('#tests').innerHTML = query
      ? `<p class="test-none">Nothing matches “${esc(query)}”. Try the model number printed on the gear, or part of a test name.</p>`
      : '<p class="test-none">No suites yet.</p>';
    return;
  }
  $('#tests').innerHTML = Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([group, tests]) => {
      const open = !!query || !collapsed.has(foldKey(group));
      return `
      <div class="test-group ${open ? '' : 'collapsed'}">
        ${groupHead(group, open, tests.length)}
        ${tests
          .map(
            (t) => `<button class="test-item ${app.run?.test.id === t.id ? 'active' : ''}" data-test="${t.id}" ${t.comingSoon ? 'disabled' : ''}>
              <span class="test-name">${esc(titleCase(t.name))}</span>
              <span class="test-sum">${esc(t.comingSoon ? 'Coming soon' : t.summary)}</span>
              ${gearLine(found[t.id].gear)}
            </button>`
          )
          .join('')}
      </div>`;
    })
    .join('');
}
$('#test-search').addEventListener('input', renderTests);
document.querySelectorAll('.tests-views [data-view]').forEach((b) =>
  b.addEventListener('click', () => {
    testsView = b.dataset.view;
    store.set('testsView', testsView);
    renderTests();
  })
);
$('#test-search').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.target.value = '';
    renderTests();
  }
});
$('#tests').addEventListener('click', (e) => {
  const head = e.target.closest('.test-group-head');
  if (head) {
    // while searching every group stays open, so there is nothing to fold
    if ($('#test-search').value.trim()) return;
    const g = foldKey(head.dataset.group);
    if (collapsed.has(g)) collapsed.delete(g);
    else collapsed.add(g);
    store.set('collapsedGroups', JSON.stringify([...collapsed]));
    renderTests();
    return;
  }
  const use = e.target.closest('.eq-use');
  if (use) {
    if (app.run?.busy) return toast('Wait for the current step to finish.', 'warn');
    // opened from a piece of equipment: have it already picked
    selectTest(use.dataset.test);
    if (use.dataset.field && use.dataset.value) {
      app.run.form[use.dataset.field] = use.dataset.value;
      renderSteps();
    }
    return;
  }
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
  run.enteredAt = Date.now();
  // Coming back round to a "Check the Calibration" step (a suite's Test Another) after the run
  // itself has calibrated for something else: that calibration is gone, so the check could only
  // fail. The full step goes back in its place, and the run keeps everything else it has.
  const stood = run.test.steps[idx].checks;
  if (stood && reusableCal(stood.step) !== stood.cal) {
    run.test = { ...run.test, steps: run.test.steps.map((st, i) => (i === idx ? stood.step : st)) };
  }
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
    /** Another test's history: a suite saves each part with the test it belongs to. */
    recordsFor: (testId) => ({
      save: (summary, detail) => bridge.saveRecord(testId, summary, detail),
      list: (serial) => bridge.listRecords(testId, serial),
    }),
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
  // The button for the next step appears where the last one was. The second half of a
  // double-click must not press it: that would measure before anything had been changed over.
  if (Date.now() - (run.enteredAt ?? 0) < 400) return;
  const step = run.test.steps[run.stepIdx];
  const go = (target) => enterStep(typeof target === 'string' ? run.test.steps.findIndex((s) => s.id === target) : target);
  active();
  idleScreenUp = false;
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
      app.cal = { key: calibrationKey(step.calibration), label: titleCase(run.test.name), demo: app.demo, at: now, checkedAt: now, state: Object.fromEntries(CAL_STATE_KEYS.filter((k) => k in calSlice(step, run.state)).map((k) => [k, calSlice(step, run.state)[k]])) };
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
    checkStillConnected();
  }
}

/** After a failed step: if the analyzer has gone (power, cable, server restarted), say so up top. */
async function checkStillConnected() {
  if (app.demo || !app.connected) return;
  const s = await bridge.status().catch(() => null);
  if (!s || s.connected || !app.connected) return;
  app.connected = false;
  app.cal = null;
  renderStatus();
  toast('The connection to the analyzer was lost. Check its power and network cable, then press Connect.', 'error');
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
    idleScreenUp = false; // releasing clears the analyzer's screen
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
            ? `<select id="f-${f.id}" ${run.busy ? 'disabled' : ''}>${f.options.map(([o, l]) => `<option value="${esc(o)}" ${(run.form[f.id] ?? f.default) === o ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
            : `<input id="f-${f.id}" type="${f.type ?? 'text'}" value="${v}" placeholder="${esc(f.placeholder ?? '')}" ${f.type === 'number' ? 'min="0" step="any"' : ''} ${run.busy ? 'disabled' : ''}>`;
        return `<label class="field"><span>${esc(f.label)}</span>${input}</label>`;
      })
      .join('')}
    ${step.fieldNote ? `<div class="callout" id="field-note">${step.fieldNote(run.form)}</div>` : ''}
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
  // a pick can change the drawing, and the note under the fields (a model's own settings)
  if (typeof step.connection === 'function' || step.fieldNote) {
    for (const f of fieldsOf(step, run.state)) {
      document.getElementById(`f-${f.id}`)?.addEventListener('change', (e) => {
        run.form[f.id] = e.target.value;
        if (typeof step.connection === 'function') setConnection(step.connection(run.form, run.state));
        if (step.fieldNote) $('#field-note').innerHTML = step.fieldNote(run.form);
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
  await loadNics({ matchSavedAddress: true });
  loadSettings();
  try {
    const s = await bridge.status();
    if (s.connected) {
      app.connected = true;
      app.identity = s.identity;
      ipInput.value = s.host;
      app.host = s.host;
      // show the interface the connection is really using
      if (app.nics.some((n) => n.address === s.localAddress)) nicSelect.value = s.localAddress;
      else matchNicTo(s.host);
    }
  } catch {
    toast('The RAFT server is not running. Start it with start-mac.command or start-windows.bat.', 'error');
  }
  renderStatus();
  if (!app.run) selectTest(TESTS.find((t) => !t.comingSoon).id);
}

init();
