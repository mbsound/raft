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
import { listNics, discover } from './lib/discovery.js';
import { createRecords } from './lib/records.js';

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(APP_DIR, 'public');
// where measurements are kept for the long term; RAFT_DATA moves it (e.g. to a shared drive)
const records = createRecords(process.env.RAFT_DATA || path.join(APP_DIR, 'data'));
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
    identity: instrument?.connected ? instrument.identity : null,
  }),

  'POST /api/discover': async ({ nic }) => {
    const target = listNics().find((n) => n.name === nic || n.address === nic);
    if (!target) throw new Error(`No IPv4 interface named "${nic}"`);
    return discover(target);
  },

  'POST /api/connect': async ({ host, localAddress }) => {
    if (typeof host !== 'string' || !host.trim()) throw new BadRequest('Enter the analyzer IP address');
    if (instrument) await instrument.close();
    instrument = new Instrument({ host: host.trim(), localAddress: typeof localAddress === 'string' ? localAddress : undefined });
    try {
      const identity = await instrument.connect();
      return { connected: true, host: instrument.host, identity };
    } catch (err) {
      instrument = null;
      const hint =
        process.platform === 'darwin' && /EHOSTUNREACH|EPERM/.test(err.message)
          ? ' If the analyzer answers ping, macOS may be blocking local-network access: allow Terminal (or Node) under System Settings › Privacy & Security › Local Network, then restart RAFT.'
          : '';
      throw new Error(`Could not reach an analyzer at ${host}: ${err.message}.${hint}`);
    }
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
    reply: await requireInstrument().query(text(command, 'The query'), timeoutMs === undefined ? undefined : Math.round(num(timeoutMs, 100, 120000, 5000))),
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
  const url = new URL(req.url, 'http://localhost');
  const handler = api[`${req.method} ${url.pathname}`];
  if (handler) {
    try {
      const body = req.method === 'POST' ? await readJson(req) : {};
      const result = await (url.pathname === '/api/status' || url.pathname === '/api/nics' || url.pathname.startsWith('/api/records')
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
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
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
  // leave the analyzer as a person expects to find it, but don't wait behind a
  // long sweep for more than a few seconds
  const giveUp = new Promise((resolve) => setTimeout(resolve, 4000).unref());
  const release = (async () => {
    if (instrument?.connected) {
      await instrument.release();
      await instrument.close();
    }
  })().catch(() => {});
  await Promise.race([release, giveUp]);
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGHUP', shutdown); // the Windows console window being closed
