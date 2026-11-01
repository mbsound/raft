// One session with a DSA815-TG over VXI-11, and the firmware quirks a test
// needs to know about. Checked against firmware 00.01.19.00.02:
//
//   - Optional SCPI keywords are not optional. `:SOUR:POW?` times out; it has
//     to be `:SOUR:POW:LEV:IMM:AMPL?`. An unknown query never answers, so a
//     timed-out query is followed by a device_clear.
//   - Normalize is `:CALC:NTD ON|OFF`. `:SOUR:TRAC:REF:STAT` is accepted but
//     is the "Ref Trace" view, not normalization.
//   - Storing the reference (`:SOUR:TRAC:STOR`) while the unit is in single
//     sweep wedges the trace: every later `:INIT:IMM;*OPC?` answers in ~20 ms
//     and the trace never changes again until continuous sweep is turned back
//     on. Store the reference while sweeping continuously, then go single.
//   - `:SENS:AVER:TRAC1:STAT` is an undefined header on this firmware.
//   - 601 points per sweep, so a 400-1000 MHz span lands one point per MHz.

import { Vxi11Client } from './vxi11.js';
import { parseTrace, POINT_COUNT } from './dsa815.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Instrument {
  #vxi = null;
  #lastTrace = null;

  constructor({ host, localAddress }) {
    this.host = host;
    this.localAddress = localAddress || undefined;
    this.identity = null;
  }

  get connected() {
    return !!this.#vxi?.connected;
  }

  async connect() {
    const vxi = new Vxi11Client({
      host: this.host,
      localAddress: this.localAddress,
      connectTimeoutMs: 3_000,
      ioTimeoutMs: 5_000,
    });
    vxi.onFatal = () => {
      this.#vxi = null;
    };
    await vxi.connect();
    this.#vxi = vxi;
    try {
      await vxi.clear();
      const [manufacturer, model, serial, firmware] = (await vxi.query('*IDN?'))
        .split(',')
        .map((s) => s.trim());
      if (!model) throw new Error(`${this.host} did not identify itself`);
      this.identity = { manufacturer, model, serial, firmware };
      await this.drainErrors();
      return this.identity;
    } catch (err) {
      await this.close();
      throw err;
    }
  }

  async close() {
    const vxi = this.#vxi;
    this.#vxi = null;
    if (vxi) await vxi.close();
  }

  #require() {
    if (!this.#vxi?.connected) throw new Error('Not connected to an analyzer');
    return this.#vxi;
  }

  async write(command) {
    await this.#require().write(command);
  }

  async query(command, timeoutMs = 5_000) {
    const vxi = this.#require();
    try {
      return await vxi.query(command, { timeoutMs });
    } catch (err) {
      // an unknown query never answers; flush it so the next one works
      await vxi.clear().catch(() => {});
      throw err;
    }
  }

  async drainErrors() {
    const out = [];
    for (let i = 0; i < 20; i++) {
      const reply = await this.query(':SYST:ERR?');
      if (/^\s*\+?0\s*,/.test(reply)) break;
      out.push(reply);
    }
    return out;
  }

  async #sweepTimeMs() {
    return Math.round(Number(await this.query(':SENS:SWE:TIME?')) * 1000) || 100;
  }

  async #readTrace() {
    const vxi = this.#require();
    try {
      await vxi.write(':TRAC:DATA? TRACE1');
      return parseTrace(await vxi.read({ timeoutMs: 5_000 }));
    } catch (err) {
      // a half-read trace left in the output buffer would be read as the reply to the next query
      await vxi.clear().catch(() => {});
      throw err;
    }
  }

  /** One fresh single sweep. Detects (and recovers from) a wedged trace. */
  async #singleSweep(timeoutMs) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const done = await this.query(':INIT:IMM;*OPC?', timeoutMs);
      if (done !== '1') throw new Error(`*OPC? answered "${done}"`);
      const trace = await this.#readTrace();
      const stale =
        this.#lastTrace && trace.every((v, i) => v === this.#lastTrace[i]);
      this.#lastTrace = trace;
      if (!stale) return trace;
      // the trace froze (see header); a burst of continuous sweep clears it
      await this.write(':INIT:CONT ON');
      await sleep(800);
      await this.write(':INIT:CONT OFF');
    }
    throw new Error('The analyzer returned the same trace twice; its sweep is stuck');
  }

  /**
   * `count` single sweeps of trace 1, averaged point by point (in dB, which is
   * what a tech's eye averages too). Returns the frequency axis with it.
   */
  async sweep({ count = 1 } = {}) {
    await this.write(':INIT:CONT OFF');
    const startHz = Number(await this.query(':SENS:FREQ:STAR?'));
    const stopHz = Number(await this.query(':SENS:FREQ:STOP?'));
    const timeoutMs = Math.max(5_000, (await this.#sweepTimeMs()) * 2 + 2_000);
    const sum = new Array(POINT_COUNT).fill(0);
    for (let n = 0; n < count; n++) {
      const trace = await this.#singleSweep(timeoutMs);
      for (let i = 0; i < POINT_COUNT; i++) sum[i] += trace[i];
    }
    return {
      startHz,
      stopHz,
      sweeps: count,
      points: sum.map((v) => v / count),
      normalized: (await this.query(':CALC:NTD?')) === '1',
    };
  }

  /**
   * Store the current trace as the normalization reference and turn
   * Normalize on. The tracking generator must already be on with the thru
   * connection in place.
   */
  async normalize({ refPositionPct = 50 } = {}) {
    const sweepMs = await this.#sweepTimeMs();
    await this.write(':CALC:NTD OFF');
    await this.write(':INIT:CONT ON');
    await sleep(sweepMs * 3 + 600); // a few full sweeps through the thru
    await this.write(':SOUR:TRAC:STOR');
    await sleep(sweepMs * 2 + 400);
    await this.write(':CALC:NTD ON');
    await this.write(`:DISP:WIN:TRAC:Y:SCAL:NRP ${refPositionPct}`);
    await sleep(sweepMs * 2 + 400);
    await this.write(':INIT:CONT OFF');
    this.#lastTrace = null;
    if ((await this.query(':CALC:NTD?')) !== '1') {
      throw new Error('The analyzer did not turn Normalize on');
    }
  }

  /** Hand the front panel back: TG off, Normalize off, coupled RBW and attenuator, continuous sweep. */
  async release() {
    await this.write(':CALC:NTD OFF');
    await this.write(':SENS:BAND:RES:AUTO ON');
    await this.write(':SENS:POW:RF:ATT:AUTO ON');
    await this.write(':CALC:MARK1:STAT OFF');
    await this.write(':DISP:WIN:TRAC:Y:SCAL:NRP 100');
    await this.write(':OUTP OFF');
    await this.write(':INIT:CONT ON');
    this.#lastTrace = null;
  }
}
