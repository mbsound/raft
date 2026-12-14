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
//
// Reports from other firmware (00.01.18, older DSA800s; not tried here): trace
// floats came back in the other byte order, and Normalize didn't read back as
// on. So the byte order is worked out from the data, either on/off answer counts,
// and Normalize gets a second try with the guide's long `:CALC:NTD:STAT` form.
// Normalize only exists on -TG models, and *IDN? can't tell them apart (a DSA815-TG
// answers "DSA815"), so a model without a generator first shows up as that failure.

import { Vxi11Client } from './vxi11.js';
import { parseTrace, POINT_COUNT } from './dsa815.js';
import { SWEEP, traceLevels, correctionTables, sameTrace } from './splash.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** On/off answers come as 1 or ON depending on the firmware. */
const isOn = (reply) => /^\s*(1|ON)\s*$/i.test(reply ?? '');

// The analyzer keeps saved traces in seven numbered places on its own disk (0 to 6), and goes
// by the number, not the name. The lettering shown on connect lives in the last one, clear of
// the first few a person would pick from the front panel. A place that does not exist (7 and
// up) takes a save without complaint and keeps nothing.
const SPLASH_FILE = 'D:\\Trace6:RAFT.trc';
// How the analyzer is left with the lettering up: everything automatic again. The frequency
// range has to stay as drawn: a frozen trace belongs to its frequencies, and widening the span
// squeezes the whole lettering into a sliver of the screen.
const IDLE_SETTINGS = [':SENS:POW:RF:ATT:AUTO ON', ':SENS:BAND:RES:AUTO ON', ':SENS:BAND:VID:AUTO ON', ':INIT:CONT ON'];

export class Instrument {
  #vxi = null;
  #lastTrace = null;
  // The lettering on the analyzer's screen (see the end of this class). Two separate facts:
  #splashUp = false; // it is showing, complete
  #disturbed = false; // the analyzer's settings are the lettering's, not the tech's: something to undo
  #before = null; // the tech's settings, to put back; null if they could not be read
  #drawing = false; // the correction tables are in use for drawing right now
  #unanswered = new Map(); // query -> times this analyzer has failed to answer it; after two it is not asked again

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
    await this.#clearSplash();
    await this.#require().write(command);
  }

  /** Every command a splash needs, in order, without taking the splash down. */
  async #send(...commands) {
    const vxi = this.#require();
    for (const c of commands) await vxi.write(c);
  }

  async query(command, timeoutMs = 5_000) {
    // what comes back must be the tech's settings, not the lettering's
    await this.#clearSplash();
    return this.#query(command, timeoutMs);
  }

  /** A query that leaves the lettering alone. */
  async #query(command, timeoutMs = 5_000) {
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
      const reply = await this.#query(':SYST:ERR?');
      if (/^\s*\+?0\s*,/.test(reply)) break;
      out.push(reply);
    }
    return out;
  }

  async #normalizeIsOn() {
    return /^(1|ON)$/i.test(await this.query(':CALC:NTD?'));
  }

  async #sweepTimeMs() {
    return Math.round(Number(await this.query(':SENS:SWE:TIME?')) * 1000) || 100;
  }

  async #readTrace(n = 1) {
    const vxi = this.#require();
    try {
      await vxi.write(`:TRAC:DATA? TRACE${n}`);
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
    await this.#clearSplash();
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
      normalized: await this.#normalizeIsOn(),
    };
  }

  /**
   * Store the current trace as the normalization reference and turn
   * Normalize on. The tracking generator must already be on with the thru
   * connection in place.
   */
  async normalize({ refPositionPct = 50 } = {}) {
    await this.#clearSplash();
    const sweepMs = await this.#sweepTimeMs();
    for (const turnOn of [':CALC:NTD ON', ':CALC:NTD:STAT ON']) {
      await this.write(':CALC:NTD OFF');
      await this.write(':INIT:CONT ON');
      await sleep(sweepMs * 3 + 600); // a few full sweeps through the thru
      await this.write(':SOUR:TRAC:STOR');
      await sleep(sweepMs * 2 + 400);
      await this.write(turnOn);
      await this.write(`:DISP:WIN:TRAC:Y:SCAL:NRP ${refPositionPct}`);
      await sleep(sweepMs * 2 + 400);
      await this.write(':INIT:CONT OFF');
      this.#lastTrace = null;
      if (await this.#normalizeIsOn()) return;
    }
    // what's needed to chase this on firmware we don't have
    const answer = await this.query(':CALC:NTD?');
    const errors = await this.drainErrors();
    throw new Error(
      'The analyzer did not turn Normalize on. These tests need a model with a tracking generator: check the front panel says -TG and has a GEN OUTPUT socket, then try again. If it does and this keeps failing, report it with these details: ' +
        `${this.identity?.model} firmware ${this.identity?.firmware}, Normalize answered "${answer}"${errors.length ? `, analyzer errors: ${errors.join('; ')}` : ''}.`
    );
  }

  /** Hand the front panel back: TG off, Normalize off, coupled RBW and attenuator, continuous sweep. */
  async release() {
    // no need to wait for good sweeps: nothing is about to be measured
    await this.#clearSplash({ settle: false });
    await this.write(':CALC:NTD OFF');
    await this.write(':SENS:BAND:RES:AUTO ON');
    await this.write(':SENS:POW:RF:ATT:AUTO ON');
    await this.write(':CALC:MARK1:STAT OFF');
    await this.write(':DISP:WIN:TRAC:Y:SCAL:NRP 100');
    await this.write(':OUTP OFF');
    await this.write(':INIT:CONT ON');
    this.#lastTrace = null;
  }

  // --- lettering on the analyzer's screen ------------------------------------
  //
  // Showing the lettering takes the analyzer over: its range, levels and traces
  // become the lettering's. From the moment that starts until it has been undone
  // the analyzer is "disturbed", whether or not the lettering made it onto the
  // screen, and the first real command undoes it first. Keeping that apart from
  // "the lettering is showing" is what makes a failure half-way safe: the tech's
  // settings still get put back.

  /** Is the lettering on the analyzer's screen right now (nothing has been measured since it went up)? */
  get splashShowing() {
    return this.#splashUp;
  }

  /** Is the lettering being drawn at this moment? Not a time to cut the connection: see #drawSplash. */
  get drawing() {
    return this.#drawing;
  }

  /** A setting, or null if this analyzer does not answer the question (other models and firmware). */
  async #ask(command) {
    const misses = this.#unanswered.get(command) ?? 0;
    if (misses >= 2) return null;
    try {
      const reply = await this.#query(command, 2_000);
      this.#unanswered.delete(command);
      return reply === '' ? null : reply;
    } catch (err) {
      if (!this.connected) throw err; // the link has gone: that is not "no answer"
      this.#unanswered.set(command, misses + 1); // once could be a hiccup; twice is a question it does not know
      return null;
    }
  }

  /**
   * The settings the lettering disturbs, as they are now. Each is asked for on
   * its own: one this analyzer cannot answer (Normalize and the generator on a
   * model without one) is left out, not allowed to lose all the rest.
   */
  async #settingsNow() {
    const normalize = isOn(await this.#ask(':CALC:NTD?'));
    const was = {
      normalize,
      normLevel: await this.#ask(':DISP:WIN:TRAC:Y:SCAL:NRL?'),
      normPos: await this.#ask(':DISP:WIN:TRAC:Y:SCAL:NRP?'),
    };
    // With Normalize on, the reference level query answers something else (50 where the level
    // was -10). Put back as the level, that drove the automatic attenuator to 30 dB: the same
    // average, a much noisier trace. So Normalize comes off before the rest is read; the
    // lettering turns it off anyway, and the stored reference is not touched by that.
    if (normalize) await this.#send(':CALC:NTD OFF');
    try {
      Object.assign(was, {
        start: await this.#ask(':SENS:FREQ:STAR?'),
        stop: await this.#ask(':SENS:FREQ:STOP?'),
        scale: await this.#ask(':DISP:WIN:TRAC:Y:SCAL:SPAC?'),
        ref: await this.#ask(':DISP:WIN:TRAC:Y:SCAL:RLEV?'),
        perDiv: await this.#ask(':DISP:WIN:TRAC:Y:SCAL:PDIV?'),
        att: await this.#ask(':SENS:POW:RF:ATT?'),
        attAuto: isOn(await this.#ask(':SENS:POW:RF:ATT:AUTO?')),
        preamp: await this.#ask(':SENS:POW:RF:GAIN:STAT?'),
        rbw: await this.#ask(':SENS:BAND:RES?'),
        rbwAuto: isOn(await this.#ask(':SENS:BAND:RES:AUTO?')),
        vbw: await this.#ask(':SENS:BAND:VID?'),
        vbwAuto: isOn(await this.#ask(':SENS:BAND:VID:AUTO?')),
        detector: await this.#ask(':SENS:DET:FUNC?'),
        sweepTime: await this.#ask(':SENS:SWE:TIME?'),
        sweepTimeAuto: isOn(await this.#ask(':SENS:SWE:TIME:AUTO?')),
        tgLevel: await this.#ask(':SOUR:POW:LEV:IMM:AMPL?'),
        tgOffset: await this.#ask(':SOUR:CORR:OFFS?'),
        tg: await this.#ask(':OUTP?'),
        traces: [await this.#ask(':TRAC1:MODE?'), await this.#ask(':TRAC2:MODE?'), await this.#ask(':TRAC3:MODE?')],
        tablesOn: [],
        cont: await this.#ask(':INIT:CONT?'),
      });
      for (let k = 1; k <= 4; k++) was.tablesOn.push(isOn(await this.#ask(`:SENS:CORR:CSET${k}:STAT?`)));
    } catch (err) {
      // the calibration was switched off to read these: it must not stay off because reading failed
      if (normalize) await this.#send(':CALC:NTD ON').catch(() => {});
      throw err;
    }
    return was;
  }

  /**
   * Is the lettering already on this analyzer's screen, left there by an earlier
   * connection (a laptop that slept, RAFT restarted)? Then what is set now is the
   * lettering's, and must not be taken for the tech's settings.
   */
  async #letteringLeftUp() {
    for (let n = 1; n <= 3; n++) if ((await this.#ask(`:TRAC${n}:MODE?`)) !== 'VIEW') return false;
    return Number(await this.#ask(':SENS:FREQ:STAR?')) === SWEEP.startHz && Number(await this.#ask(':SENS:FREQ:SPAN?')) === SWEEP.spanHz;
  }

  /**
   * Take the lettering down and put the analyzer back as it was before it went
   * up. Called ahead of every real command, so it does nothing unless there is
   * something to undo.
   *
   * That includes a calibration. The reference Normalize works from stays in the
   * analyzer through all of this (checked through a jumper on 00.01.19: flat
   * within 0.1 dB before and after), so with the settings back and Normalize on
   * again, a test carries on as if the lettering had never been there.
   *
   * `settle: false` skips waiting for good sweeps, for when nothing is about to
   * be measured.
   */
  async #clearSplash({ settle = true } = {}) {
    if (!this.#disturbed) return;
    const was = this.#before;
    this.#disturbed = false;
    this.#splashUp = false;
    this.#before = null;
    this.#lastTrace = null;
    if (!was) {
      // nothing known to go back to: an ordinary live sweep of the whole range
      await this.#send(':TRAC2:MODE BLAN', ':TRAC3:MODE BLAN', ':TRAC1:MODE WRIT', ':SENS:FREQ:SPAN:FULL', ':INIT:CONT ON');
      return;
    }
    const cmds = [];
    const put = (cmd, value) => value !== null && value !== undefined && cmds.push(`${cmd} ${value}`);
    const auto = (flag, cmd, value) => (flag ? cmds.push(`${cmd}:AUTO ON`) : put(cmd, value));
    // traces first, a frozen trace 1 never: it would hide every sweep that followed
    const mode = (m) => (m === 'BLANK' ? 'BLAN' : m);
    put(':TRAC2:MODE', mode(was.traces[1] ?? 'BLAN'));
    put(':TRAC3:MODE', mode(was.traces[2] ?? 'BLAN'));
    put(':TRAC1:MODE', !was.traces[0] || /^(VIEW|BLAN)/.test(was.traces[0]) ? 'WRIT' : was.traces[0]);
    // start and stop in the order that never has start above stop on the way (the lettering sits at 1.37-1.43 GHz)
    const range = [[':SENS:FREQ:STAR', was.start], [':SENS:FREQ:STOP', was.stop]];
    if (Number(was.start) > SWEEP.startHz + SWEEP.spanHz) range.reverse();
    for (const [cmd, value] of range) put(cmd, value);
    put(':DISP:WIN:TRAC:Y:SCAL:SPAC', was.scale);
    put(':DISP:WIN:TRAC:Y:SCAL:RLEV', was.ref);
    put(':DISP:WIN:TRAC:Y:SCAL:PDIV', was.perDiv);
    put(':SENS:POW:RF:GAIN:STAT', was.preamp);
    auto(was.attAuto, ':SENS:POW:RF:ATT', was.att);
    auto(was.rbwAuto, ':SENS:BAND:RES', was.rbw);
    auto(was.vbwAuto, ':SENS:BAND:VID', was.vbw);
    put(':SENS:DET:FUNC', was.detector);
    auto(was.sweepTimeAuto, ':SENS:SWE:TIME', was.sweepTime);
    put(':SOUR:POW:LEV:IMM:AMPL', was.tgLevel);
    put(':SOUR:CORR:OFFS', was.tgOffset);
    was.tablesOn.forEach((on, k) => on && cmds.push(`:SENS:CORR:CSET${k + 1}:STAT ON`));
    if (was.tg !== null) cmds.push(`:OUTP ${isOn(was.tg) ? 'ON' : 'OFF'}`);
    if (was.normalize) {
      cmds.push(':CALC:NTD ON');
      put(':DISP:WIN:TRAC:Y:SCAL:NRL', was.normLevel);
      put(':DISP:WIN:TRAC:Y:SCAL:NRP', was.normPos);
    }
    await this.#send(...cmds);
    try {
      if (settle) {
        // The first sweep after all that still comes back as it was taken before the settings and
        // Normalize were back (seen as one raw sweep, 22 dB low, in an average of eight). Two sweeps
        // are thrown away here so that the next one anybody reads is a good one.
        const sweepMs = Math.round(Number(await this.#ask(':SENS:SWE:TIME?')) * 1000) || 100;
        await this.#send(':INIT:CONT OFF');
        for (let i = 0; i < 2; i++) await this.#query(':INIT:IMM;*OPC?', Math.max(15_000, sweepMs * 2 + 2_000));
      }
    } finally {
      // whatever became of those sweeps, the analyzer is not left stopped if it was running
      if (was.cont !== null) await this.#send(`:INIT:CONT ${isOn(was.cont) ? 'ON' : 'OFF'}`).catch(() => {});
    }
  }

  /**
   * Put one of the lettered screens (a key of SPLASHES in splash.js, which also
   * explains how it is drawn) on the analyzer's screen with its three traces.
   * The traces are kept in a file on the analyzer, so normally this is a recall
   * and takes about a second; the first time on an analyzer, or after the
   * lettering changes, they are drawn afresh (about fifteen seconds) and saved.
   * Returns 'recalled' or 'drawn'.
   */
  async showSplash(which) {
    const want = traceLevels(which);
    this.#splashUp = false;
    if (!this.#disturbed) {
      // Note how the analyzer is set, to put back later. Not if the lettering is still up from
      // an earlier connection: then there is nothing of the tech's here to note.
      this.#before = (await this.#letteringLeftUp()) ? null : await this.#settingsNow();
      this.#disturbed = true;
    }
    await this.#clearLeftoverTables();
    // the traces are levels in dBm: they only land in the right place on this scale
    await this.#send(':FORM:TRAC:DATA REAL,32', ':FORM:BORD SWAP', ':DISP:WIN:TRAC:Y:SCAL:SPAC LOG', ':DISP:WIN:TRAC:Y:SCAL:RLEV 0', ':DISP:WIN:TRAC:Y:SCAL:PDIV 10');
    let how = 'recalled';
    if (!(await this.#recallSplash(want))) {
      await this.#drawSplash(want);
      how = 'drawn';
    }
    await this.drainErrors();
    this.#splashUp = true;
    return how;
  }

  /** Recall the saved traces and check they really are this lettering (the file could be anyone's, or an older design). */
  async #recallSplash(want) {
    await this.#send(':TRAC1:MODE BLAN', ':TRAC2:MODE BLAN', ':TRAC3:MODE BLAN', `:MMEM:LOAD:TRAC ${SPLASH_FILE}`);
    // nothing reports that a recall has finished, or that there was no file: the traces just turn up, or don't
    for (let i = 0; i < 15; i++) {
      await sleep(100);
      if ((await this.#query(':TRAC3:MODE?')) === 'VIEW') break;
    }
    for (let n = 1; n <= 3; n++) {
      if ((await this.#query(`:TRAC${n}:MODE?`)) !== 'VIEW') return false;
      // a file of somebody else's can hold anything: unreadable is just "not the lettering"
      const got = await this.#readTrace(n).catch((err) => {
        if (!this.connected) throw err;
        return null;
      });
      if (!sameTrace(got, want[n - 1])) return false;
    }
    return true;
  }

  /** A correction table that is the lettering's own: one point per screen column, from the first column. */
  static #isLetteringTable(data) {
    return typeof data === 'string' && data.startsWith(`${SWEEP.startHz},`) && data.split(',').length > 40;
  }

  /**
   * A draw that was cut off (connection lost, RAFT closed) leaves its correction
   * tables in the analyzer, switched on, where they would be added to every
   * measurement. Find any and remove them.
   */
  async #clearLeftoverTables() {
    for (let k = 1; k <= 4; k++) {
      if (!isOn(await this.#ask(`:SENS:CORR:CSET${k}:STAT?`))) continue;
      if (Instrument.#isLetteringTable(await this.#ask(`:SENS:CORR:CSET${k}:DATA?`))) {
        await this.#send(`:SENS:CORR:CSET${k}:STAT OFF`, `:SENS:CORR:CSET${k}:DEL`);
        if (this.#before?.tablesOn) this.#before.tablesOn[k - 1] = false;
      }
    }
  }

  /** Draw the three traces from the analyzer's own noise floor, then save them for next time. */
  async #drawSplash(want) {
    // The correction tables are the one thing here that could spoil a measurement: one left
    // switched on would be added to every sweep that followed. Whatever was in them is put back,
    // unless it is the lettering's own from a draw that never finished.
    const was = [];
    for (let k = 1; k <= 4; k++) {
      const data = await this.#ask(`:SENS:CORR:CSET${k}:DATA?`);
      was.push({ on: isOn(await this.#ask(`:SENS:CORR:CSET${k}:STAT?`)), data: Instrument.#isLetteringTable(data) ? null : data });
    }
    const tablesOff = async () => {
      for (let k = 1; k <= 4; k++) await this.#send(`:SENS:CORR:CSET${k}:STAT OFF`, `:SENS:CORR:CSET${k}:DEL`);
    };
    const sweepOnce = async () => {
      const done = await this.#query(':INIT:IMM;*OPC?', 15_000);
      if (done !== '1') throw new Error(`*OPC? answered "${done}"`);
    };
    this.#drawing = true;
    try {
      await tablesOff();
      // 30 dB of attenuation lifts the analyzer's own noise well above anything coming in at the
      // input, and a narrow video filter irons that noise into a clean line to draw with
      await this.#send(
        ':OUTP OFF', ':CALC:NTD OFF',
        `:SENS:FREQ:CENT ${SWEEP.centerHz}`, `:SENS:FREQ:SPAN ${SWEEP.spanHz}`,
        ':SENS:POW:RF:GAIN:STAT OFF', ':SENS:DET:FUNC POS', ':SENS:SWE:TIME:AUTO ON',
        ':SENS:POW:RF:ATT 30', ':SENS:BAND:RES 1000000', ':SENS:BAND:VID 300',
        ':INIT:CONT OFF', ':TRAC1:MODE WRIT', ':TRAC2:MODE BLAN', ':TRAC3:MODE BLAN'
      );
      await sweepOnce();
      const raw = await this.#readTrace(1);
      // the flat line everything is drawn from: the median nearby, so a stray signal does not put a dent in a letter
      const floor = raw.map((_, i) => {
        const near = raw.slice(Math.max(0, i - 10), i + 11).sort((a, b) => a - b);
        return near[Math.floor(near.length / 2)];
      });
      for (let n = 1; n <= 3; n++) {
        const tables = correctionTables(want[n - 1].map((level, i) => level - floor[i]));
        await tablesOff();
        for (let k = 0; k < tables.length; k++) await this.#send(`:SENS:CORR:CSET${k + 1}:DATA ${tables[k]}`, `:SENS:CORR:CSET${k + 1}:STAT ON`);
        await this.#send(`:TRAC${n}:MODE WRIT`);
        await sweepOnce();
        await this.#send(`:TRAC${n}:MODE VIEW`);
      }
      // A saved trace file carries the analyzer's settings with it, and a recall puts them all
      // back. So the lettering is saved with everything automatic again and the tables off:
      // that, not the odd settings it was drawn with, is what every later connect starts from.
      await tablesOff();
      await this.#send(...IDLE_SETTINGS);
      await this.#send(`:MMEM:STOR:TRAC ALL,${SPLASH_FILE}`);
      await sleep(1200); // the save answers nothing; give it time before the next command
    } finally {
      await tablesOff().catch(() => {});
      await this.#send(...IDLE_SETTINGS).catch(() => {});
      // the tables' contents go back now; whether each is switched on is for #clearSplash, later
      for (const [k, t] of was.entries()) {
        if (t.data && t.data !== 'NULL') await this.#send(`:SENS:CORR:CSET${k + 1}:DATA ${t.data}`).catch(() => {});
        if (this.#before?.tablesOn && t.on && t.data && t.data !== 'NULL') this.#before.tablesOn[k] = true;
      }
      this.#drawing = false;
    }
  }
}
