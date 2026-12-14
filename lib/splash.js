// Lettering for the analyzer's own screen, drawn with its three traces.
//
// A trace is one value per screen column, joined up left to right, so on its own
// it can only draw a line that never doubles back. Two things make letters out
// of that:
//
//   - A trace that keeps switching between two levels draws a block between
//     them: that is a letter's stroke, as thick as wanted (see `traceRows` for
//     the exact pattern the screen needs).
//   - Each trace has a line it waits on while it has nothing to draw: the first
//     along the top of the letters, the other two along the bottom. A trace can
//     only leave its line, or get back to it, through ink: up a stem, along a
//     slope. That is why the words sit between two thin lines, and it decides
//     which trace draws which part of each letter.
//
// A column of a letter has at most three separate pieces of ink (an E: top,
// middle, bottom), which is why it takes all three traces, and why two lines
// of lettering can never share a column: there is no fourth trace for the
// second line. A region therefore goes lower down and to the right of the name,
// not directly under it.
//
// Everything here is in screen pixels: the trace area is 601 columns wide and
// 400 rows tall, row 0 at the top (the reference level).

export const COLUMNS = 601;
export const ROWS = 400;

// The lettering sits between these rows: -10 dBm down to -50 dBm on a 0 dBm, 10 dB/div screen.
const TOP_ROW = 40;
const BOTTOM_ROW = 200;

/** Sizes of one line of lettering: letter height and width, stroke width and height, gaps. */
const BIG = { H: BOTTOM_ROW - TOP_ROW, W: 48, SX: 10, SY: 11, GAP: 9, SPACE: 26 };
const SMALL = { H: (BOTTOM_ROW - TOP_ROW) / 2, W: 26, SX: 6, SY: 7, GAP: 5, SPACE: 14 };

/**
 * The letters, for one size. Each is drawn by up to three traces: `top` waits
 * on the line above the letters, `bottom` and `middle` on the line below. Each
 * gets a function from the column inside the letter to the piece of ink it
 * draws there, [top, bottom) in rows from the top of the letter, or null.
 *
 * `middle` can also arrive along the top line (`enter: 'top'`) and leave along
 * it (`exit: 'top'`), or be left where it stopped (`exit: 'stay'`, for a stroke
 * that ends in mid-air at the right-hand edge of the screen).
 */
function glyphs({ H, W, SX, SY }) {
  const MID = Math.round(H / 2);
  const up = Math.floor(SY / 2);
  const down = Math.ceil(SY / 2);
  const k = W / 48; // offsets below were drawn for a 48-wide letter
  const stack = (...parts) => (x) => {
    let run = null;
    for (const p of parts) {
      const r = p(x);
      if (r) run = run ? [Math.min(run[0], r[0]), Math.max(run[1], r[1])] : r;
    }
    return run;
  };
  const box = (x0, y0, x1, y1) => (x) => (x >= x0 && x < x1 ? [y0, y1] : null);
  /** A slanted stroke from (xa, ya) to (xb, yb), as thick across as an upright one. */
  const slant = (xa, ya, xb, yb) => (x) => {
    if (x < Math.min(xa, xb) || x >= Math.max(xa, xb)) return null;
    const slope = (yb - ya) / (xb - xa);
    const y = ya + slope * (x + 0.5 - xa);
    const half = (SX * Math.sqrt(1 + slope * slope)) / 2;
    const top = Math.max(0, Math.round(y - half));
    const bottom = Math.min(H, Math.round(y + half));
    return bottom > top ? [top, bottom] : null;
  };
  const stem = box(0, 0, SX, H);
  const rightStem = box(W - SX, 0, W, H);
  const topBar = (w = W) => box(0, 0, w, SY);
  const bottomBar = (w = W) => box(0, H - SY, w, H);
  const midBar = (x0, x1, y = MID) => box(x0, y - up, x1, y + down);

  const A_BAR = Math.round(H * 0.66);
  const over = Math.round(6 * k);
  const aLegs = stack(slant(0, H + over, W / 2, -over), slant(W / 2, -over, W, H + over));
  const BOWL = W - Math.round(4 * k);
  const L_W = W - Math.round(6 * k);
  const DOT = SX + 2;

  return {
    C: { w: W, top: topBar(), bottom: stack(stem, bottomBar()) },
    L: { w: L_W, bottom: stack(stem, bottomBar(L_W)) },
    // the legs meet at the top; the bar's trace climbs the left leg to reach it and leaves down the right
    A: {
      w: W,
      bottom: aLegs,
      middle: (x) => {
        const leg = aLegs(x);
        if (!leg) return null;
        return leg[0] >= A_BAR ? leg : [A_BAR - up, A_BAR + down];
      },
    },
    // An A drawn by one trace, solid from the point down to the bar. For a word where the
    // middle trace is needed along the top line straight afterwards (NASHVILLE: the S).
    a: {
      w: W,
      bottom: (x) => {
        const leg = aLegs(x);
        if (!leg) return null;
        return leg[0] >= A_BAR ? leg : [leg[0], Math.max(leg[1], A_BAR + down)];
      },
    },
    I: { w: SX, bottom: stem },
    // the bar's trace carries on down the leg, which is how it gets back to the bottom line
    R: {
      w: W,
      top: stack(topBar(BOWL), box(BOWL - SX, 0, BOWL, MID + down)),
      bottom: stem,
      middle: (x) => (x < BOWL - SX - 4 * k ? midBar(0, BOWL)(x) : slant(BOWL - SX - 12 * k, MID - 6 * k, W + 2 * k, H + 8 * k)(x)),
    },
    // no bar reaching in from the right: it would start in mid-air, with nothing for a trace to arrive along
    G: { w: W, top: topBar(), bottom: stack(stem, bottomBar(), box(W - SX, MID, W, H)) },
    O: { w: W, top: topBar(), bottom: stack(stem, bottomBar(), rightStem) },
    B: {
      w: W,
      top: stack(topBar(BOWL), box(BOWL - SX, 0, BOWL, MID)),
      bottom: stack(stem, bottomBar(), box(W - SX, MID, W, H)),
      middle: midBar(0, W - SX),
    },
    T: { w: W, top: stack(topBar(), box((W - SX) / 2, 0, (W + SX) / 2, H)) },
    // the slope's trace arrives along the bottom and is at the top when it finishes
    Z: { w: W, top: topBar(), bottom: bottomBar(), middle: slant(0, H - down, W, up), exit: 'top' },
    N: { w: W, bottom: stack(stem, slant(SX / 2, 0, W - SX / 2, H), rightStem) },
    // The bar joins only the top-left stroke, so its trace has to come down that stroke from
    // the top line. It leaves by the bottom-right stroke.
    S: {
      w: W,
      top: stack(topBar(), box(0, 0, SX, MID + down)),
      bottom: stack(bottomBar(), box(W - SX, MID - up, W, H)),
      middle: (x) => (x < SX ? [0, MID + down] : x < W - SX ? [MID - up, MID + down] : [MID - up, H]),
      enter: 'top',
    },
    H: { w: W, bottom: (x) => (x < SX || x >= W - SX ? [0, H] : [MID - up, MID + down]) },
    // hangs from the top line: it starts up there, where a trace from the bottom could not get to
    V: { w: W, top: stack(slant(0, -over, W / 2, H + over), slant(W / 2, H + over, W, -over)) },
    // the middle bar ends in mid-air, so its trace stays at that height: an E has to be the last thing on the screen
    E: {
      w: W,
      top: topBar(),
      bottom: stack(stem, bottomBar()),
      middle: (x) => (x < SX ? [MID - up, H] : [MID - up, MID + down]),
      exit: 'stay',
    },
    // taller than a bar is thick, so it does not read as the end of the bar beside it
    '.': { w: DOT, bottom: box(0, H - 2 * SY, DOT, H) },
  };
}

/**
 * One line of lettering laid into the three traces from column `x0`, with its
 * top at row `y0`. `chars` are keys of the letters above, or ' '.
 * `zone` is [first, last) column this line owns: its waiting lines run the
 * width of it.
 */
function layLine(out, chars, size, x0, y0, zone) {
  const set = glyphs(size);
  const { H, GAP, SPACE } = size;
  const [z0, z1] = zone;
  for (let x = z0; x < z1; x++) {
    out.rest.top[x] = y0;
    out.rest.bottom[x] = y0 + H - 1;
    out.rest.middle[x] = y0 + H - 1;
  }
  let at = x0;
  let middleFree = z0; // first column the middle trace has not drawn in
  chars.forEach((c, i) => {
    if (c === ' ') {
      at += SPACE;
      return;
    }
    const g = set[c];
    if (g.middle && (g.enter ?? 'bottom') === 'top' && out.rest.middle[at] !== y0) {
      // The middle trace has to change lines without being seen: inside a stroke that runs the
      // full height, somewhere since it last drew anything.
      let hide = -1;
      for (let x = at - 1; x >= middleFree; x--) {
        if ([out.runs.top[x], out.runs.bottom[x]].some((r) => r && r[0] <= y0 && r[1] >= y0 + H)) {
          hide = x;
          break;
        }
      }
      if (hide < 0) throw new Error(`No way to draw "${c}" after "${chars.slice(0, i).join('')}"`);
      for (let x = hide; x < z1; x++) out.rest.middle[x] = y0;
    }
    for (let x = 0; x < g.w; x++) {
      for (const part of ['top', 'bottom', 'middle']) {
        const run = g[part]?.(x);
        out.runs[part][at + x] = run ? [run[0] + y0, run[1] + y0] : null;
      }
    }
    if (g.middle) {
      const end = at + g.w;
      middleFree = end;
      const last = out.runs.middle[end - 1];
      const settle = g.exit === 'top' ? y0 : g.exit === 'stay' && last ? last[0] : y0 + H - 1;
      for (let x = end; x < z1; x++) out.rest.middle[x] = settle;
    }
    at += g.w + (chars[i + 1] && chars[i + 1] !== ' ' ? GAP : 0);
  });
}

function widthOf(chars, size) {
  const set = glyphs(size);
  return chars.reduce((w, c, i) => w + (c === ' ' ? size.SPACE : set[c].w + (chars[i + 1] && chars[i + 1] !== ' ' ? size.GAP : 0)), 0);
}

const NAME = [...'CLAIR GLOBAL'];

/**
 * The screens there are to choose from, by location. `place` is the name in the
 * app's settings, `label` what the screen says, `region` its second line as keys
 * of the letters above ('a' is the solid A).
 */
export const SPLASHES = {
  none: { place: 'No location', label: 'Clair Global', region: null },
  lititz: { place: 'Lititz', label: 'Clair Global, Lititz', region: [...'LITITZ'] },
  nashville: { place: 'Nashville', label: 'Clair Global, Nashville', region: [...'NaSHVILLE'] },
  la: { place: 'L.A.', label: 'Clair Global, L.A.', region: [...'L.A.'] },
};
export const DEFAULT_SPLASH = 'none';

/**
 * Where each trace draws and where it waits, column by column:
 * `runs[part][x]` is [top, bottom) in rows or null, `rest[part][x]` a row.
 */
export function layout(which = DEFAULT_SPLASH) {
  const splash = SPLASHES[which] ?? SPLASHES[DEFAULT_SPLASH];
  const blank = () => ({ top: new Array(COLUMNS).fill(null), bottom: new Array(COLUMNS).fill(null), middle: new Array(COLUMNS).fill(null) });
  const out = { runs: blank(), rest: blank() };
  if (!splash.region) {
    // the name alone, as large as the screen is wide
    layLine(out, NAME, BIG, Math.floor((COLUMNS - widthOf(NAME, BIG)) / 2), TOP_ROW, [0, COLUMNS]);
    return out;
  }
  // The name upper left, the region lower right, the pair centred on the screen. Between them
  // every trace steps down from the name's lines to the region's. A region whose last letter
  // leaves a trace in mid-air (the E) goes hard against the right-hand edge instead.
  const between = 30;
  const nameWidth = widthOf(NAME, SMALL);
  const regionWidth = widthOf(splash.region, SMALL);
  const toEdge = glyphs(SMALL)[splash.region[splash.region.length - 1]].exit === 'stay';
  const regionAt = toEdge ? COLUMNS - regionWidth : Math.floor((COLUMNS + nameWidth + between - regionWidth) / 2);
  const nameAt = regionAt - between - nameWidth;
  const step = regionAt - Math.floor(between / 2);
  if (nameAt < 2) throw new Error(`"${splash.label}" is too long to fit on the analyzer's screen`);
  layLine(out, NAME, SMALL, nameAt, TOP_ROW, [0, step]);
  layLine(out, splash.region, SMALL, regionAt, TOP_ROW + SMALL.H, [step, COLUMNS]);
  return out;
}

/**
 * The three traces as screen rows, one value per column. `rowToDbm` turns them
 * into levels.
 *
 * How the analyzer joins two neighbouring columns decides the pattern: it draws
 * the upright between them in the column of the HIGHER point only, and the lower
 * point gets a single dot. So a trace that simply alternates high, low lights
 * every other column. Two high then one low lights two columns in three, which
 * is as solid as one trace can make a block.
 */
export function traceRows(which) {
  const { runs, rest } = layout(which);
  const low = (x) => x % 3 === 2;
  return ['top', 'bottom', 'middle'].map((part) => runs[part].map((run, x) => (run ? (low(x) ? run[1] - 1 : run[0]) : rest[part][x])));
}

/** Screen row to level, for a screen showing `refDbm` at the top and 10 dB a division (ten divisions). */
export const rowToDbm = (row, refDbm = 0) => refDbm - (row * 100) / ROWS;

/** What the screen would show: 0 for nothing, 1-3 for the trace that drew last. For checking a design by eye. */
export function preview(which) {
  const grid = Array.from({ length: ROWS }, () => new Array(COLUMNS).fill(0));
  const mark = (t, x, a, b) => {
    for (let y = Math.max(0, Math.min(a, b)); y <= Math.min(ROWS - 1, Math.max(a, b)); y++) grid[y][x] = t + 1;
  };
  traceRows(which).forEach((rows, t) => {
    for (let x = 0; x < COLUMNS; x++) {
      mark(t, x, rows[x], rows[x]);
      // the upright to each neighbour is drawn in this column only if this point is the higher one (smaller row)
      for (const n of [x - 1, x + 1]) if (n >= 0 && n < COLUMNS && rows[x] < rows[n]) mark(t, x, rows[x], rows[n]);
    }
  });
  return grid;
}

// --- getting the traces onto the analyzer -----------------------------------
//
// This firmware (00.01.19) accepts `:TRACe:DATA TRACEn,<block>` without
// complaint and ignores it, so a trace cannot simply be sent. What does work is
// shaping a real sweep: with nothing but its own noise on screen the analyzer
// draws a flat line, an amplitude correction table adds any shape to that line,
// and the trace is then frozen (View). A table holds 200 points and there are
// four of them, which add together, so one trace can have a point on every one
// of its 601 columns.

/** The sweep the lettering is drawn in: one column every 100 kHz, somewhere quiet. */
export const SWEEP = { centerHz: 1.4e9, spanHz: 60e6, startHz: 1.37e9, stepHz: 1e5 };

const TABLES = 4;
const TABLE_POINTS = 200;

/**
 * `corr`: the correction wanted at each of the 601 columns, in dB. Returns the
 * data for up to four `:SENS:CORR:CSET<n>:DATA` commands which add up to it.
 * Each table carries one stretch of the trace and holds level either side of it.
 */
export function correctionTables(corr) {
  const fixed = corr.map((c) => +c.toFixed(2));
  // Points on a straight line add nothing, so most can go. Point i is kept when leaving it
  // out would put any point since the last one kept more than 0.02 dB off the line drawn
  // past it. (Judging each point against its two neighbours alone throws a gentle curve
  // away entirely: every point of it looks straight.)
  const pts = [[0, fixed[0]]];
  for (let i = 1; i < fixed.length - 1; i++) {
    const [i0, c0] = pts[pts.length - 1];
    const slope = (fixed[i + 1] - c0) / (i + 1 - i0);
    let needed = false;
    for (let j = i0 + 1; j <= i && !needed; j++) needed = Math.abs(fixed[j] - (c0 + slope * (j - i0))) > 0.02;
    if (needed) pts.push([i, fixed[i]]);
  }
  pts.push([fixed.length - 1, fixed[fixed.length - 1]]);
  const per = TABLE_POINTS - 2; // room for a holding point at each end of the sweep
  const tables = [];
  for (let k = 0; k === 0 || k * (per - 1) < pts.length - 1; k++) {
    const part = pts.slice(k * (per - 1), k * (per - 1) + per);
    const base = k === 0 ? 0 : part[0][1];
    const table = part.map(([i, c]) => [SWEEP.startHz + i * SWEEP.stepHz, +(c - base).toFixed(2)]);
    if (part[0][0] > 0) table.unshift([SWEEP.startHz, 0]);
    if (part[part.length - 1][0] < COLUMNS - 1) table.push([SWEEP.startHz + (COLUMNS - 1) * SWEEP.stepHz, table[table.length - 1][1]]);
    tables.push(table.flat().join(','));
  }
  if (tables.length > TABLES) throw new Error('The lettering needs more points than the analyzer can hold');
  return tables;
}

/** The level each trace should sit at in every column for one of the SPLASHES, on a screen with `refDbm` at the top. */
export const traceLevels = (which, refDbm = 0) => traceRows(which).map((rows) => rows.map((r) => rowToDbm(r, refDbm)));

/** Is `got` (601 levels read back from the analyzer) the trace `want`? */
export function sameTrace(got, want, tolDb = 1.5) {
  if (!got || got.length !== want.length) return false;
  const close = got.filter((v, i) => Math.abs(v - want[i]) <= tolDb).length;
  return close >= want.length * 0.95;
}
