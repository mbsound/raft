#!/usr/bin/env node
// RAFT (Rigol Automated Frequency Tester): a local bridge between the browser and a Rigol DSA815-TG.
//
// Browsers cannot open raw TCP sockets, so this small server speaks VXI-11 to
// the analyzer and exposes a JSON API on 127.0.0.1. It also serves the UI.
// No dependencies beyond Node 18+, so it runs the same on macOS and Windows.

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { Instrument } from './lib/instrument.js';
import { listNics, nicContains, discover } from './lib/discovery.js';
import { createRecords } from './lib/records.js';
import { SPLASHES, DEFAULT_SPLASH } from './lib/splash.js';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(APP_DIR, 'public');
// where measurements are kept for the long term; RAFT_DATA moves it (e.g. to a shared drive)
const DATA_DIR = process.env.RAFT_DATA || path.join(APP_DIR, 'data');
const records = createRecords(DATA_DIR);
const PORT = Number(process.env.PORT) || 8815;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
};

let instrument = null;
// when the analyzer was last given anything to do, and how long it must then be left alone
// before the lettering may go back up (a little under the app's own five minutes)
let lastUsed = 0;
const QUIET_MS = 4.5 * 60 * 1000;
const USES_ANALYZER = new Set(['/api/write', '/api/query', '/api/sweep', '/api/normalize', '/api/release']);

// Settings chosen in the app, kept beside the measurements so they survive a restart.
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const settings = { location: DEFAULT_SPLASH };
const isLocation = (v) => typeof v === 'string' && Object.hasOwn(SPLASHES, v);
try {
  // a data folder on a network share that is not answering must not hold up starting for long
  const read = fs.readFile(SETTINGS_FILE, 'utf8');
  read.catch(() => {});
  const text = await Promise.race([read, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 3000).unref())]);
  const saved = JSON.parse(text);
  if (isLocation(saved?.location)) settings.location = saved.location;
} catch {
  // no settings saved yet, or a file that cannot be read: start from the defaults
}
const settingsView = () => ({
  location: settings.location,
  locations: Object.entries(SPLASHES).map(([id, s]) => ({ id, place: s.place, label: s.label })),
});

// What a newly connected analyzer shows on its own screen until the first test starts:
// the lettering for the chosen location. RAFT_SPLASH=0 leaves the screen alone.
async function greet(inst) {
  if (process.env.RAFT_SPLASH === '0' || !/^DSA8/i.test(inst.identity?.model ?? '')) return false;
  const label = SPLASHES[settings.location].label;
  try {
    const how = await inst.showSplash(settings.location);
    console.log(`Analyzer screen: "${label}" ${how}.`);
    return true;
  } catch (err) {
    // a nicety: never a reason for connecting to fail
    console.log(`Analyzer screen: could not show "${label}" (${err.message}).`);
    return false;
  }
}

/** A bad request from the browser: answered 400, not 500. */
class BadRequest extends Error {}

const num = (v, lo, hi, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
};
const text = (v, what) => {
  if (typeof v !== 'string' || !v.trim()) throw new BadRequest(`${what} is missing`);
  return v.trim();
};

function requireInstrument() {
  if (!instrument?.connected) throw new Error('Not connected to an analyzer');
  return instrument;
}

const api = {
  'GET /api/nics': () => listNics(),

  'GET /api/status': () => ({
    connected: !!instrument?.connected,
    host: instrument?.host ?? null,
    localAddress: instrument?.localAddress ?? null,
    identity: instrument?.connected ? instrument.identity : null,
  }),

  'POST /api/discover': async ({ nic }) => {
    // by address first: on Windows several addresses can share one adapter name
    const nics = listNics();
    const target = nics.find((n) => n.address === nic) ?? nics.find((n) => n.name === nic);
    if (!target) throw new Error(`No IPv4 interface named "${nic}"`);
    return discover(target);
  },

  'POST /api/connect': async ({ host, localAddress }) => {
    if (typeof host !== 'string' || !host.trim()) throw new BadRequest('Enter the analyzer IP address');
    const from = typeof localAddress === 'string' && localAddress ? localAddress : undefined;
    // an adapter unplugged or re-addressed since the page loaded would otherwise fail as a cryptic bind error
    if (from && !listNics().some((n) => n.address === from))
      throw new BadRequest('That network interface is no longer available. Reload the page and choose it again.');
    if (instrument) await instrument.close();
    instrument = new Instrument({ host: host.trim(), localAddress: from });
    try {
      const identity = await instrument.connect();
      await greet(instrument);
      return { connected: true, host: instrument.host, identity };
    } catch (err) {
      instrument = null;
      const hints = [];
      if (process.platform === 'darwin' && /EHOSTUNREACH|EPERM/.test(err.message)) {
        hints.push('If the analyzer answers ping, macOS may be blocking local-network access: allow Terminal (or Node) under System Settings › Privacy & Security › Local Network, then restart RAFT.');
      }
      // The commonest cause on a large network: the analyzer's own subnet mask is narrower than the
      // network's (255.255.255.0 on a 255.252.0.0 network, say). It hears this computer but takes it
      // to be on another network, and its answer goes to its gateway or nowhere.
      const nic = from && listNics().find((n) => n.address === from);
      if (nic && /did not accept a connection|ETIMEDOUT|EHOSTUNREACH/.test(err.message)) {
        hints.push(
          nicContains(nic, host.trim())
            ? `On the analyzer, check System › I/O Setting › LAN: its subnet mask should be ${nic.netmask}, the same as this computer's. With a different one it may hear this computer and still be unable to answer.`
            : `That address is not on the network of the interface chosen (${nic.name}, ${nic.address}). Check the address, or choose the interface on the analyzer's network.`
        );
      }
      const hint = hints.length ? ` ${hints.join(' ')}` : '';
      throw new Error(`Could not reach an analyzer at ${host}: ${err.message}.${hint}`);
    }
  },

  'GET /api/settings': () => settingsView(),

  /** { location } — remembered, and shown straight away if the analyzer is sitting idle with the lettering up. */
  'POST /api/settings': async ({ location }) => {
    if (!isLocation(location)) throw new BadRequest('Choose a location from the list');
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(SETTINGS_FILE, JSON.stringify({ location }, null, 2));
    settings.location = location; // only once it is safely written
    // never over a test in progress: redrawing changes the analyzer's settings
    const shown = instrument?.connected && instrument.splashShowing ? await greet(instrument) : false;
    return { ...settingsView(), shown };
  },

  'POST /api/disconnect': async () => {
    if (instrument) await instrument.close();
    instrument = null;
    return { connected: false };
  },

  /** { commands: [':OUTP ON', ...] } — writes in order, then reports SCPI errors. */
  'POST /api/write': async ({ commands }) => {
    const inst = requireInstrument();
    for (const c of [].concat(commands)) await inst.write(text(c, 'A command'));
    return { errors: await inst.drainErrors() };
  },

  'POST /api/query': async ({ command, timeoutMs }) => ({
    reply: await requireInstrument().query(text(command, 'The query'), timeoutMs === undefined || timeoutMs === null ? undefined : Math.round(num(timeoutMs, 100, 120000, 5000))),
  }),

  'POST /api/sweep': async ({ count }) => requireInstrument().sweep({ count: Math.floor(num(count, 1, 32, 1)) }),

  'POST /api/normalize': async ({ refPositionPct }) => {
    await requireInstrument().normalize({ refPositionPct: Math.round(num(refPositionPct, 0, 100, 100)) });
    return { normalized: true };
  },

  /** { test, summary, detail } — append one measurement to the long-term log. */
  'POST /api/records': async ({ test, summary, detail }) => {
    if (!summary || typeof summary !== 'object') throw new Error('Nothing to save');
    return records.append(test, summary, detail);
  },

  'POST /api/records/list': async ({ test, serial }) =>
    records.list(test, { serial: serial === undefined || serial === null ? undefined : String(serial) }),

  /**
   * Put the lettering back on an analyzer that has been sitting unused. The app decides
   * when (it knows whether a test is part-way through); this just does it.
   */
  'POST /api/splash': async () => {
    if (!instrument?.connected) return { shown: false };
    if (instrument.splashShowing) return { shown: true };
    // The app asks after five quiet minutes of its own. With RAFT open in two tabs, the idle
    // one must not put the lettering up over a test the other is running.
    if (Date.now() - lastUsed < QUIET_MS) return { shown: false };
    return { shown: await greet(instrument) };
  },

  'POST /api/release': async () => {
    if (instrument?.connected) await instrument.release();
    return { released: true };
  },
};

const MAX_BODY = 1024 * 1024; // the biggest real request, a saved measurement, is a few tens of kB

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new BadRequest('Request too large');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks).toString('utf8');
  if (!body) return {};
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    throw new BadRequest('Request is not valid JSON');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new BadRequest('Request must be a JSON object');
  return data;
}

function send(res, status, data, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(data) : data);
}

/**
 * Only this machine's own browser tab may use the server. The server listens on
 * 127.0.0.1, but any web page the tech has open can still send requests to it,
 * so:
 * - the Host header must name this server, which defeats DNS rebinding (a
 *   hostile domain pointed at 127.0.0.1);
 * - a POST must come from this origin (or from no web page at all, like curl)
 *   and carry a JSON body, which forces the browser's cross-site check before
 *   any other site's request gets through.
 */
const OWN_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
function refuse(req) {
  if (!OWN_HOSTS.has(String(req.headers.host).toLowerCase())) return 'Unknown host';
  if (req.method === 'GET' || req.method === 'HEAD') return null;
  const origin = req.headers.origin;
  if (origin !== undefined && !OWN_HOSTS.has(origin.replace(/^http:\/\//, '').toLowerCase())) return 'Cross-site request refused';
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return 'Requests must be JSON';
  return null;
}

// one instrument, one conversation: API calls run strictly in order
let queue = Promise.resolve();
const serial = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

const server = http.createServer(async (req, res) => {
  const refused = refuse(req);
  if (refused) {
    req.resume();
    return send(res, 403, { error: refused });
  }
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    // a path like "//" is not a URL; thrown here it would be an unhandled rejection and stop the server
    req.resume();
    return send(res, 400, { error: 'Bad request' });
  }
  const handler = api[`${req.method} ${url.pathname}`];
  if (handler) {
    try {
      const body = req.method === 'POST' ? await readJson(req) : {};
      if (USES_ANALYZER.has(url.pathname)) lastUsed = Date.now();
      const result = await (url.pathname === '/api/status' || url.pathname === '/api/nics' || (req.method === 'GET' && url.pathname === '/api/settings') || url.pathname.startsWith('/api/records')
        ? handler(body)
        : serial(() => handler(body)));
      send(res, 200, result);
    } catch (err) {
      send(res, err instanceof BadRequest ? 400 : 500, { error: err.message });
    }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/records.csv') {
    // the whole history for one test, as the CSV in the data folder
    try {
      const test = url.searchParams.get('test') ?? '';
      const data = await fs.readFile(records.csvPath(test));
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${test}-history.csv"`,
        'Cache-Control': 'no-store',
      });
      res.end(data);
    } catch {
      send(res, 404, 'No measurements have been saved for this test yet.', 'text/plain');
    }
    return;
  }
  if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'Unknown endpoint' });

  const file = path.normalize(path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname));
  // inside public/ itself, not a sibling like public2/ (path.sep is \ on Windows, / elsewhere)
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
  try {
    const data = await fs.readFile(file);
    // raw bytes, never re-encoded (send() would JSON-encode a .json file)
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    send(res, 404, 'Not found', 'text/plain');
  }
});

function openBrowser(url) {
  if (process.env.NO_BROWSER) return;
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : ['xdg-open', [url]];
  spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref();
}

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`RAFT is already running at http://localhost:${PORT}. Opening it in the browser.`);
    openBrowser(`http://localhost:${PORT}`);
  } else {
    console.error(`RAFT could not start: ${err.message}`);
  }
  process.exitCode = 1;
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`RAFT is running at ${url}  (Ctrl+C to stop)`);
  console.log(`Measurements are saved in ${records.dir}`);
  openBrowser(url);
});

let stopping = false;
async function shutdown() {
  // a second Ctrl+C means "now"
  if (stopping) process.exit(0);
  stopping = true;
  // Leave the analyzer as a person expects to find it, but don't wait behind a long sweep for
  // more than a few seconds. The one thing worth waiting out is the lettering being drawn: cut
  // off part-way, it leaves a correction table switched on in the analyzer.
  const giveUp = new Promise((resolve) => setTimeout(resolve, instrument?.drawing ? 25_000 : 4000).unref());
  // in the queue like every other command, so it cannot land in the middle of one
  const release = serial(async () => {
    if (instrument?.connected) {
      await instrument.release();
      await instrument.close();
    }
  }).catch(() => {});
  await Promise.race([release, giveUp]);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown); // the Windows console window being closed
