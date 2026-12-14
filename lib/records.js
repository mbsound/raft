// The long-term measurement log: every result saved with a serial number, kept
// in the app's data folder so degradation can be tracked over months or years.
//
// Each test gets two append-only files:
//   <test>.csv    one row per measurement, the columns the test chose; opens in Excel
//   <test>.jsonl  the same rows plus full detail (e.g. loss at every MHz), one JSON per line
//
// Nothing is ever rewritten. If a test's CSV columns change, the old file is
// renamed with today's date and a new one is started, so no row ends up under
// the wrong header.

import fs from 'node:fs/promises';
import path from 'node:path';

const TEST_ID = /^[a-z0-9-]+$/;
// names Windows reserves for devices: "nul.csv" would not be a file
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/;

function cell(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // keep spreadsheet apps from treating a serial like "=A1", "@x" or "-1+cmd" as a formula
  // (a plain negative number stays a number)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function createRecords(dir) {
  const files = (test) => {
    if (typeof test !== 'string' || !TEST_ID.test(test) || RESERVED.test(test)) throw new Error(`Bad test id "${test}"`);
    return { csv: path.join(dir, `${test}.csv`), jsonl: path.join(dir, `${test}.jsonl`) };
  };

  // appends from overlapping requests must not interleave
  let queue = Promise.resolve();
  const serial = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  /** Append, first finishing a line a crash left half-written so the two don't run together. */
  async function appendLine(file, text) {
    let fh;
    try {
      fh = await fs.open(file, 'r');
      const { size } = await fh.stat();
      if (size > 0) {
        const last = Buffer.alloc(1);
        await fh.read(last, 0, 1, size - 1);
        if (last[0] !== 0x0a) text = `\n${text}`;
      }
    } catch {
      // no file yet
    } finally {
      await fh?.close();
    }
    await fs.appendFile(file, text);
  }

  /** A name for the retired CSV that never lands on an existing file. */
  async function archiveName(csv) {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
    for (let n = 1; ; n++) {
      const name = csv.replace(/\.csv$/, `-until-${stamp}${n > 1 ? `-${n}` : ''}.csv`);
      try {
        await fs.access(name);
      } catch {
        return name;
      }
    }
  }

  return {
    dir,

    /** `summary` is a flat object (CSV columns, in order); `detail` is anything extra. */
    append(test, summary, detail = {}) {
      return serial(async () => {
        const f = files(test);
        await fs.mkdir(dir, { recursive: true });
        const header = Object.keys(summary).map(cell).join(',');
        const row = Object.values(summary).map(cell).join(',');
        // both files or neither: the CSV goes first because it is the one another program
        // can be holding open (Excel locks it on Windows), and then nothing has been written
        try {
          let existing = null;
          try {
            existing = (await fs.readFile(f.csv, 'utf8')).split(/\r?\n/, 1)[0];
          } catch (err) {
            // only a missing file means "start a new one": a file that is merely locked for a
            // moment must not get a second header written into the middle of it
            if (err.code !== 'ENOENT') throw err;
          }
          if (existing !== null && existing !== header) {
            await fs.rename(f.csv, await archiveName(f.csv));
            existing = null;
          }
          await appendLine(f.csv, `${existing === null ? `${header}\r\n` : ''}${row}\r\n`);
        } catch (err) {
          if (['EBUSY', 'EPERM', 'EACCES'].includes(err.code)) {
            throw new Error(`The history spreadsheet ${path.basename(f.csv)} is open in another program (usually Excel). Close it, then measure again to save this result.`);
          }
          throw err;
        }
        await appendLine(f.jsonl, `${JSON.stringify({ ...summary, ...detail })}\n`);
        return { csv: f.csv, jsonl: f.jsonl };
      });
    },

    /** Every saved record for a test, oldest first, optionally for one serial. */
    async list(test, { serial: wanted } = {}) {
      let text = '';
      let file;
      try {
        file = files(test).jsonl;
      } catch {
        return [];
      }
      try {
        text = await fs.readFile(file, 'utf8');
      } catch (err) {
        // nothing saved yet is an empty history; a file that could not be read is not
        if (err.code === 'ENOENT') return [];
        throw new Error(`The saved history for this test could not be read (${err.code ?? err.message}).`);
      }
      const key = wanted === undefined ? '' : String(wanted).trim().toLowerCase();
      return text
        .split('\n')
        .filter(Boolean)
        .flatMap((line) => {
          try {
            return [JSON.parse(line)];
          } catch {
            return []; // a half-written last line after a crash
          }
        })
        .filter((r) => !key || String(r.serial ?? '').trim().toLowerCase() === key);
    },

    csvPath: (test) => files(test).csv,
  };
}
