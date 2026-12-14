// Talking to the local bridge (server.js), or to a simulated analyzer when
// demo mode is on — handy for training and for trying a test with no hardware.

async function call(method, path, body) {
  // every POST is JSON: the server refuses anything else, which keeps other web pages out
  const post = method === 'POST';
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: post ? { 'Content-Type': 'application/json' } : undefined,
      body: post ? JSON.stringify(body ?? {}) : undefined,
    });
  } catch {
    // the browser's own wording ("Failed to fetch") tells a tech nothing
    throw new Error('RAFT has stopped running on this computer. Start it again with start-mac.command or start-windows.bat, then reload this page.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${path} failed (${res.status})`);
  return data;
}

export const bridge = {
  nics: () => call('GET', '/api/nics'),
  status: () => call('GET', '/api/status'),
  discover: (nic) => call('POST', '/api/discover', { nic }),
  connect: (host, localAddress) => call('POST', '/api/connect', { host, localAddress }),
  disconnect: () => call('POST', '/api/disconnect'),
  splash: () => call('POST', '/api/splash'),
  settings: () => call('GET', '/api/settings'),
  saveSettings: (changes) => call('POST', '/api/settings', changes),
  write: (...commands) => call('POST', '/api/write', { commands: commands.flat() }),
  query: (command, timeoutMs) => call('POST', '/api/query', { command, timeoutMs }).then((r) => r.reply),
  sweep: (count = 1) => call('POST', '/api/sweep', { count }),
  normalize: (refPositionPct = 50) => call('POST', '/api/normalize', { refPositionPct }),
  release: () => call('POST', '/api/release'),
  saveRecord: (test, summary, detail) => call('POST', '/api/records', { test, summary, detail }),
  listRecords: (test, serial) => call('POST', '/api/records/list', { test, serial }),
};

/**
 * A pretend DSA815-TG. `connection()` tells it what the test says is plugged
 * in, so sweeps look like a jumper or a ~50 ft run of 9913F7.
 */
export function createSimulator(connection) {
  const st = { start: 0, stop: 1.5e9, tg: false, ntd: false, ref: null, dipoleMHz: 540, attenDb: 10, band: { lo: 460, hi: 900 }, filter: { fo: 491 }, tgDbm: -20, gainDb: 5, matchDb: -17 };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const noise = () => (Math.random() - 0.5) * 0.08;
  const rawAt = (hz) => {
    if (!st.tg) return -88 + Math.random() * 4;
    const mhz = hz / 1e6;
    const jumperLoss = 1.5 + 0.0002 * mhz;
    if (connection() === 'jumper') return -20 - jumperLoss + noise();
    // a fixed attenuator in line: nominal, a touch low at 10 MHz and rising
    // ~0.15 dB by 1 GHz, as the spec sheets' typical data show
    if (connection() === 'jumper-atten') return -20 - jumperLoss - (st.attenDb - 0.05 + 0.00016 * mhz) + noise();
    if (connection() === 'dut') {
      const per100 = 0.065 * Math.sqrt(mhz) + 0.0006 * mhz; // 9913-ish
      const ripple = 0.08 * Math.sin(mhz / 9);
      return -20 - jumperLoss - per100 * 0.5 - ripple + noise();
    }
    // through a VB1032: about 8 dB in to DUT and 8 dB back out; an open port
    // reflects everything, anything else reflects its return loss below that
    // a DC block and bias tee after the bridge (active antennas): about 0.6 dB each way more
    const chain = connection().startsWith('bridge-chain') || connection().startsWith('bridge-ant:active');
    const open = -36 - 0.003 * (mhz - 400) - (chain ? 1.2 + 0.0006 * mhz : 0);
    const floor = (rl) => Math.max(rl, -33) + noise() * 6; // ~30 dB directivity
    if (connection() === 'bridge-open' || connection() === 'bridge-chain-open') return open + noise();
    if (connection() === 'bridge-load' || connection() === 'bridge-chain-load') return open + floor(-40);
    // an attenuator on a load: the load's own reflection comes back through the
    // attenuator twice, plus a little of the attenuator's own mismatch
    if (connection() === 'bridge-atten') {
      const throughLoad = -26 - 2 * st.attenDb;
      const own = -34 + 0.006 * (mhz - 10) * (st.attenDb >= 30 ? 1.6 : 1);
      return open + floor(10 * Math.log10(10 ** (throughLoad / 10) + 10 ** (own / 10)));
    }
    // a 3-cavity channel bandpass filter: matched in its channel, reflecting nearly all outside it
    if (connection().startsWith('bridge-filter')) {
      const { lo, hi } = st.band;
      const inside = mhz >= lo - 0.5 && mhz <= hi + 0.5;
      return open + floor(inside ? -21 + 2.5 * Math.sin(mhz * 1.7) : -0.6);
    }
    if (connection() === 'bridge-cable') return open + floor(-21 + 3.5 * Math.sin(mhz / 17) - 0.004 * (mhz - 400));
    if (connection() === 'bridge-dipole') {
      // a half-wave dipole resonant a little low in its range
      const c = st.dipoleMHz * 0.97;
      return open + floor(-2 - 22 * Math.exp(-(((mhz - c) / (0.16 * c)) ** 2)));
    }
    // two BNC test leads (about 0.8 dB together), joined by a barrel or with a
    // distribution unit between them: its gain, a little ripple, and each port a
    // touch different from the next, the way real outputs are
    const leads = st.tgDbm - 0.7 - 0.0003 * mhz;
    // two N test leads, through an N barrel or a channel filter (3 cavities, about 8 MHz wide at 3 dB)
    const nLeads = st.tgDbm - 0.4 - 0.0002 * mhz;
    if (connection() === 'nleads-barrel') return nLeads + noise();
    if (connection().startsWith('nleads-filter')) {
      const x = (2 * (mhz - st.filter.fo)) / 8;
      return nLeads - Math.min(1.0 + 10 * Math.log10(1 + x ** 6), 75) + noise();
    }
    if (connection() === 'leads-barrel') return leads + noise();
    if (connection().startsWith('dist:')) {
      const [, , gen, rf] = connection().split(':');
      if (!gen || !rf) return -62 + Math.random() * 6;
      const port = [...`${gen}${rf}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7) / 997 - 0.5;
      return leads + st.gainDb + 0.6 * port + 0.25 * Math.sin(mhz / 37) + noise();
    }
    if (connection().startsWith('bridge-helical') || connection().startsWith('bridge-ant:')) {
      // a broadband antenna: well matched across its rated range, a little ripple,
      // getting steadily worse outside it
      const { lo, hi } = st.band;
      const out = mhz < lo ? lo - mhz : mhz > hi ? mhz - hi : 0;
      return open + floor(st.matchDb + 2.5 * Math.sin(mhz / 23) + out * 0.06);
    }
    return -62 + Math.random() * 6;
  };
  const trace = () =>
    Array.from({ length: 601 }, (_, i) => {
      const hz = st.start + ((st.stop - st.start) * i) / 600;
      const raw = rawAt(hz);
      return st.ntd && st.ref ? raw - st.ref[i] : raw;
    });

  return {
    async write(...commands) {
      for (const c of commands.flat()) {
        let m;
        if ((m = /:SENS:FREQ:STAR (\S+)/.exec(c))) st.start = Number(m[1]);
        if ((m = /:SENS:FREQ:STOP (\S+)/.exec(c))) st.stop = Number(m[1]);
        if ((m = /:SOUR:POW:LEV:IMM:AMPL (\S+)/.exec(c))) st.tgDbm = Number(m[1]);
        if (/:OUTP ON/.test(c)) st.tg = true;
        if (/:OUTP OFF/.test(c)) st.tg = false;
        if (/:CALC:NTD ON/.test(c)) st.ntd = true;
        if (/:CALC:NTD OFF/.test(c)) st.ntd = false;
      }
      await sleep(30);
      return { errors: [] };
    },
    async query(command) {
      await sleep(20);
      if (command === ':CALC:NTD?') return st.ntd ? '1' : '0';
      if (command === ':OUTP?') return st.tg ? '1' : '0';
      return '0';
    },
    async sweep(count = 1) {
      await sleep(230 * count);
      const sum = new Array(601).fill(0);
      for (let n = 0; n < count; n++) trace().forEach((v, i) => (sum[i] += v));
      return { startHz: st.start, stopHz: st.stop, sweeps: count, normalized: st.ntd, points: sum.map((v) => v / count) };
    },
    async normalize() {
      await sleep(1200);
      st.ntd = false;
      st.ref = trace();
      st.ntd = true;
      return { normalized: true };
    },
    /** What the test says the antenna is, so the pretend one behaves like it. */
    hint(h) {
      // a pretend antenna is a good one: comfortably inside whatever limit its model is held to
      // (−17 dB return loss does for most; a 1.2 limit needs a better match than that)
      const target = h?.limitVswr ? 1 + (h.limitVswr - 1) * 0.6 : null;
      st.matchDb = target ? Math.min(-17, 20 * Math.log10((target - 1) / (target + 1))) : -17;
      if (h?.dipoleMHz) st.dipoleMHz = h.dipoleMHz;
      if (h?.attenDb !== undefined) st.attenDb = h.attenDb;
      if (h?.band) st.band = h.band;
      if (h?.filter) st.filter = h.filter;
      if (h?.gainDb !== undefined) st.gainDb = h.gainDb;
    },
    async release() {
      Object.assign(st, { tg: false, ntd: false });
      return { released: true };
    },
  };
}
