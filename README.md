# RAFT — Rigol Automated Frequency Tester

Automated RF tests for the Rigol DSA815-TG, run from a web browser. The app
walks a tech through each test step by step. It shows on a drawing of the
analyzer which keys a person would press, and it tells the tech when to
connect or swap a cable.

## Screenshots

All taken in Demo mode, which runs every test against a simulated analyzer.

**Cable Line-Loss, normalizing.** The drawing presses each key as the app
sends the command: here it's typing the start frequency. The strip at the
bottom lists every key press in the step.

![Cable Line-Loss normalizing, with the 4 key lit and the Start Freq entry on the analyzer screen](docs/screenshots/line-loss-normalizing.png)

**Cable Line-Loss result.** The figure to write on the cable, the trace and
marker on the analyzer, the cable under test in place of the jumper, and the
loss across the three bands.

![Cable Line-Loss result of -1.0 dB with the loss plot](docs/screenshots/line-loss-result.png)

**Cable VSWR through the VB1032 bridge.** The bridge hangs off GEN OUTPUT and
RF INPUT, with the cable and its 50 Ω load on the DUT port. The headline is
the worst-case VSWR, plotted against the Good and Usable limits.

![Cable VSWR result of 1.29:1 with the VB1032 bridge drawn under the analyzer](docs/screenshots/cable-vswr-result.png)

**Passive Helical Antenna VSWR.** The helical stands on a mic stand, fed from
the bridge. It's judged on its average VSWR across its rated range, with the
best and worst frequencies marked.

![Helical antenna VSWR result of 1.34:1, Pass](docs/screenshots/helical-result.png)

**The drawing follows the model picked**, so a tech can check that the
antenna in front of them matches:

![The five helical antenna drawings: PWS HA-8089, S8091 Domed, S4540 TS, Sennheiser A 5000-CP and PWS HA-8241](docs/screenshots/helical-models.png)

## Running it

You need **Node.js 18 or newer** ([nodejs.org](https://nodejs.org), LTS
installer). Nothing else has to be installed.

- **macOS:** double-click `start-mac.command`. The first time, macOS asks
  whether Terminal may find devices on your local network. Allow it, or the
  analyzer will be unreachable (`EHOSTUNREACH`) even though it answers ping.
  You can change this later under System Settings › Privacy & Security ›
  Local Network.
- **Windows:** double-click `start-windows.bat`. If Windows Firewall asks
  about Node.js, allow it on private networks so discovery broadcasts work.

The browser opens at <http://localhost:8815>. Close the terminal window (or
press Ctrl+C) to stop. On the way out the app releases the analyzer: TG off,
Normalize off, continuous sweep.

## Using it

1. **Network interface:** pick the network card the analyzer is plugged into.
2. **Analyzer IP:** type it, or press **Discover** to find DSA800s on that
   interface. Then press **Connect**.
3. Pick a test on the left. The right-hand panel says what to connect, and
   the button at the bottom runs the next step.

**Search** (under Tests) finds a test by part of its name, such as `vswr`,
or by the model number of any gear it covers, such as `HAT-3`, `UA8` or
`S8091`. When a model number is the reason a test shows up, the matching
models are listed under it. Case, spaces and dashes don't matter. Esc clears
the search. Opening a test from a model search picks that model in the test
for you (`HAT-3` picks HAT-3A+, not HAT-30A+). If the search fits several
models equally, as `UA8` does, the tech picks one. A model is found automatically once it's in a test's pick list,
so a new test needs no extra setup to be searchable.

**Demo** runs every test against a simulated analyzer. Use it for training,
or to try a test without hardware.

## Reusing a calibration between tests

When you switch tests, the app checks whether the calibration already on the
analyzer is exactly what the new test needs. To count as the same, it must
use the same thing on the ports when it was stored and the same analyzer
settings: sweep range, resolution bandwidth, input attenuation and reference
level. If it matches, the first step becomes **Check the Calibration**: with
the same hookup, one sweep must read flat. If it does, calibrating is skipped.
If it doesn't, the step stops and says why. **Calibrate Again** always does
the full calibration instead.

| Shares a calibration | Calibrated with | Check allows |
|---|---|---|
| Cable VSWR, Passive LPDA Antenna VSWR, Attenuator VSWR | Bridge, DUT port open, 400 MHz – 1 GHz | ±0.5 dB |
| Passive Dipole VSWR, Passive Helical Antenna VSWR | Bridge, DUT port open, 100 MHz – 1.3 GHz | ±0.5 dB |
| Cable Line-Loss, Fixed Attenuator | Short BNC jumper on the N-to-BNC adaptors, 400 MHz – 1 GHz | ±0.1 dB |
| Antenna Distribution Insertion Loss (on its own) | Two BNC test leads joined by a barrel, 150–1160 MHz, generator at −30 dBm | ±0.1 dB |

**Why Line-Loss and Fixed Attenuator can share.** Both normalize on the
bench's standard thru hookup: an N-to-BNC adaptor on GEN OUTPUT and on RF
INPUT, with the short BNC jumper between them. Both use the same settings too:
RBW 100 kHz, 0 dB attenuation, ref -10 dBm, TG -20 dBm. A calibration records
what was on the ports when it was stored, so it is the same for both tests.
Only the measuring differs:
- **Line-Loss** removes the jumper and connects the BNC cable straight onto the
  two adaptors. No extra adaptors are allowed.
- **Fixed Attenuator** keeps the jumper and puts the attenuator in line at RF
  INPUT.

Line-Loss can only be measured by replacing the jumper, because the cable
can't be joined to the jumper without stacking adaptors. So the jumper's own
loss is part of the 0 dB reference, and every cable reads low by that amount.
For a short BNC jumper that's roughly 0.05–0.15 dB at 470–960 MHz. That's why
the on-screen instructions ask for the shortest jumper on hand. Fixed
Attenuator is not affected, because its jumper stays in the path.

The check sweep takes about 2 s. A full calibration takes 20–40 s of key
presses, plus the time spent setting it up. On a 0.5 dB open-port error, a
return loss of 15 dB moves by less than 0.03 VSWR. 0.1 dB is a third of an
attenuator's ±0.3 dB rating.

The app forgets the stored calibration in these cases:
- **Finish**, which turns Normalize off.
- **Connect or Disconnect**.
- **Switching Demo on or off**.
- **Starting another calibration**, which changes the settings straight away.
- **After 2 hours** since it was made or last passed a check.

It is never offered from a calibration made outside the app.

## Cable line-loss

| Step | You do | The app does |
|---|---|---|
| 1. Normalize | Fit the N-to-BNC adaptors on GEN OUTPUT and RF INPUT; connect the short BNC jumper between them | 400 MHz–1 GHz span, ref -10 dBm, RBW 100 kHz, 0 dB attenuation, TG -20 dBm with 0 dB offset and on; checks signal arrives through the jumper; Stor Ref, Normalize On, Norm Ref Pos 50%; checks the result is flat |
| 2. Measure | Remove the jumper; connect the BNC cable straight onto the two adaptors (no extra adaptors); optionally enter ID, length, type | Averages 8 sweeps and reads the loss every 1 MHz in each band; moves the marker to each band centre |
| 3. Result | Write the number on tape flags on both ends | Shows the line-loss, per-band averages, a loss plot, the Belden 9913F7 datasheet figure when you give a length, this cable's past results, and a session log you can download as CSV |

## Cable VSWR and the antenna VSWR tests (LPDA, Dipole, Helical)

These tests use the **Rigol VB1032 VSWR bridge**. Fit it on its two N-N
adaptors: IN to GEN OUTPUT, OUT to RF INPUT.

| Step | You do | The app does |
|---|---|---|
| 1. Calibrate | Fit the bridge; leave its DUT port open | Sweeps 400 MHz – 1 GHz (100 MHz – 1.3 GHz for dipoles and helicals) at ref -20 dBm, RBW 100 kHz and 0 dB attenuation for about 21 dB more dynamic range; checks the open-port reflection is there; Stor Ref + Normalize On, which is the guide's **Cal Open** |
| 2. Load check | Put the 50 Ω load straight on the DUT port (or **Skip**) | Expects VSWR under 1.3 (loads normally read worse toward 1 GHz), which proves the bridge, adaptors and load are fit to judge against the limits |
| 3. Measure | Cable: cable on DUT, 50 Ω load on its far end. LPDA and helical: on a **mic stand**; dipole: **held** by the cable below its BNC. All 1 m clear of the analyzer, walls, metal and people (helicals 2 m clear in front), fed by a short known-good 50 Ω cable; never on the desk or screwed onto the bridge | Averages 8 sweeps and works out VSWR at every 1 MHz: across all three bands for cables, UHF 470–620 MHz for LPDAs, and each dipole's or helical's own rated range. For antennas it also turns the TG off briefly and flags frequencies where off-air signals could upset the reading |
| 4. Result | Tag it if needed | Cables: worst-case VSWR as the headline; antennas: average VSWR across the range, with the best and worst frequencies marked. Both show per-band figures, a VSWR plot with the limits, the verdict and (where there is a serial) its history |

**Why not Meas › VSWR?** This analyzer's VSWR option is not active:
`:SYST:OPT?` reports `VSWR-DSA800 | Trial | N`. That screen only subtracts an
open-port sweep from a DUT sweep, and the normalization above does the same
with the tracking generator alone. The app converts the resulting return
loss (RL) to VSWR using |Γ| = 10^(RL/20) and VSWR = (1+|Γ|)/(1−|Γ|). The
bridge's ≥ 30 dB directivity means nothing reads much below VSWR 1.07.

**Limits** are set in `public/tests/vswr.js`:
- **Cable:** Good ≤ 1.5, Usable ≤ 3.0, Send to repair above 3.0. This follows
  the shop documentation: 9913F7 ideally reads 1.43, and anything over 3 goes
  to repair.
- **LPDA antenna:** Pass ≤ 2.0, Marginal ≤ 3.0, Fail above 3.0, on the
  **average** VSWR across UHF 470–620 MHz only. The result also shows the best
  and worst VSWR with their frequencies, the plot marks 470 and 620 MHz with
  dashed lines, and the serial's history tracks the average. Other ranges will get tests of their own.

A cable's own loss hides reflections at its far end, so check line-loss as
well as VSWR. **Never put DC on the bridge:** no active antennas, bias-Ts or powered
splitters.

**Why free space.** An antenna left on the bench, or hanging off the
bridge, uses the analyzer case and the bench as part of itself. On this
bench, that added false dips and read a dipole at 3.6:1 when it measured
2.9:1 in free space.

### Passive Dipole VSWR

A half-wave dipole is narrowband: it's matched only across the range it was
cut for.

- **One calibration for every model.** The sweep runs from 100 MHz to
  1.3 GHz, which covers every dipole on the list (174–1260 MHz) at one point
  every 2 MHz. That's plenty for a dipole's smooth response.
- **Box of mixed antennas.** On the Measure step the tech picks the model to
  match each antenna's label. **Test another antenna** keeps the last choice,
  so a run of the same model needs no changes and a different model is one
  pick, with no recalibration.
- **Held, not stood.** The tech holds the antenna in free space: gripping the
  cable just below the dipole's BNC (never the rod), antenna upright, arm out,
  1 m from the analyzer, walls and metal, with the same grip every time. A hand
  on the rod shifts the tuning.
- **No serial numbers.** Dipole results go in the session list and session
  CSV, not the long-term history.

For each antenna the test:

- judges the **average VSWR across the labelled range** (every MHz counted
  equally): Pass up to the manufacturer's limit, Marginal up to 3.0, Fail
  above;
- shows the **best and worst VSWR in that range, with their frequencies**,
  under the headline and as dots on the plot, with dashed lines marking the
  range's start and stop;
- reports the stretch where the antenna is within the limit, and warns if its
  best match falls outside the labelled range, which usually means the wrong
  antenna or label.

| Antennas offered | Limit |
|---|---|
| Sennheiser Half Wave Dipole Q, R, S, T1-7, T12-14, U, V, W | VSWR 1.92, from the spec sheet's return loss of −10 dB |
| Shure UA8, all 15 ranges from 174–216 to 900–1000 MHz | 2:1, because no Shure spec sheet is on file yet |

Sennheiser Y (1785–1805 MHz) is left out because it's above the DSA815's
1.5 GHz. To change the list or a limit, edit `DIPOLES` in
`public/tests/vswr.js`.

### Passive Helical Antenna VSWR

Five helical models, taken from the manufacturers' spec sheets. Each one is judged across its own
rated range.

- **One calibration for every model.** The sweep runs from 100 MHz to
  1.3 GHz, the same as the dipole test, so one bridge calibration serves both
  tests. That's one point every 2 MHz, which is plenty for a helical's smooth
  response averaged over 300 MHz or more. UHF and STL helicals can be mixed
  without recalibrating.
- **The drawing matches the model.** The tech picks the model number from
  the list, and the drawing on the analyzer panel changes to that model. Each
  drawing is based on the spec-sheet photo:
  - **PWS helicals:** clear tube, short smoked tube or black dome on a round
    plate, with the BNC box at the foot.
  - **Sennheiser A 5000-CP:** black radome on a thin black plate, with the bracket
    and connector on the back.
- **Mic stand, open space.** The antenna goes on a sturdy stand pointed at
  open space, with 2 m clear in front of it and 1 m clear everywhere else.
- **Serial number is optional.** A result is saved to the long-term history
  only when a serial number is entered.
- **Verdict.** The test judges the average VSWR across the rated range. It
  shows the best and worst points and draws dashed lines at the range's start
  and stop. The plot extends a little either side of the range.

| Antenna | Range | Pass limit |
|---|---|---|
| PWS Helical HA-8089 / S8089 | 460–900 MHz | 2:1 (PWS gives no VSWR figure) |
| PWS Domed Helical S8091 | 460–900 MHz | 2:1 (no figure given) |
| PWS TS Helical S4540 | 460–900 MHz | 2:1 (no figure given) |
| Sennheiser A 5000-CP | 450–970 MHz | 1.5:1, from Sennheiser's rating |
| PWS Helical HA-8241 (STL) | 900–1200 MHz | 2:1 (no figure given) |

Marginal is up to 3.0 and Fail is above that. To change the list, edit
`HELICALS` in `public/tests/vswr.js`. Each entry's `style` picks its drawing
in `public/panel.js`.

## Fixed Attenuator

Checks that a fixed attenuator holds its rated value **across 470–960 MHz**,
the range the shop uses them in. If it's within bounds there, it passes.
The ratings come from the manufacturer's spec sheets (HAT-A series, 1–30 dB,
BNC male–female).

| Step | You do | The app does |
|---|---|---|
| 1. Normalize | Fit the N-to-BNC adaptors on GEN OUTPUT and RF INPUT; connect the short BNC jumper between them (the same hookup as Line-Loss) | Sweeps 400 MHz – 1 GHz (one point per MHz) with RBW 100 kHz and 0 dB attenuation, so even a 30 dB part sits ~34 dB above the noise; TG -20 dBm; stores the jumper as 0 dB and checks it's flat |
| 2. Measure | Pick the model printed on the attenuator; put it in line at RF INPUT | Averages 8 sweeps and puts the marker on 470, 715 and 960 MHz |
| 3. Result | Return it to stock, or re-test | Average attenuation across 470–960 MHz as the headline, lowest and highest with their frequencies, flatness, and a plot with the ± 0.3 dB limits |

- **Limits:**
  - **Pass:** every point from 470 to 960 MHz within the sheets' ± 0.3 dB of nominal.
  - **Check:** within ± 0.5 dB. That 0.2 dB allows for the analyzer's own
    accuracy on the stronger attenuators.
  - **Fail:** beyond ± 0.5 dB.
- **Reference figure:** flatness (half the spread) is shown next to the
  sheet's typical figure for DC–1000 MHz, the sheet range 470–960 falls in.
- **The 6–20 dB `_VIEW` sheets:** these are typical-performance tables only.
  For those models the series' ± 0.3 dB is used, and their typical figures are
  worked out from the tables.
- **No serial numbers:** one normalization covers every value, and the model
  choice carries over to the next attenuator. Results go in the session list
  and session CSV, not the long-term history.

To change the models or figures, edit `SHEETS` in
`public/tests/attenuator.js`. To change the range, edit `ATTENUATOR_RANGE`,
which both attenuator tests use.

## Attenuator VSWR

Checks that a fixed attenuator is a good 50 Ω match **across 470–960 MHz**,
using the VB1032 bridge and the same models as the Fixed Attenuator test.
It's best run as a second pass through a box: check attenuation for all of
them, fit the bridge, then check VSWR for all of them.

| Step | You do | The app does |
|---|---|---|
| 1. Calibrate | Fit the bridge; DUT port open | Sweeps 400 MHz – 1 GHz (RBW 100 kHz, 0 dB attenuation) and stores the open port as 0 dB |
| 2. Load check | N-to-BNC adaptor on the DUT port, with the 50 Ω BNC load you'll use on the attenuators (or **Skip**) | Proves the adaptor and load are good, expecting under 1.3 |
| 3. Measure | Pick the model; attenuator's male end on the adaptor, 50 Ω load on its female end | Averages 8 sweeps and finds the worst VSWR across 470–960 MHz |
| 4. Result | Return it, or re-test | Worst VSWR as the headline, shown beside the sheet's typical figure for DC–1000 MHz, a plot, and the verdict |

- **Limits:** Pass ≤ 1.5, Check ≤ 2.0, Fail above.
- **Why not the sheet's figures?** The spec sheets give only typical VSWR
  (1.06–1.40). That's right at the bridge's floor of about 1.07 and what a
  real load adds, so the typical figures are shown for reference only.
- **What the reading shows:** above about 10 dB the attenuator hides the
  load, so the reading is the attenuator's own. At 1–3 dB it's mostly the
  load's, so keep that load in good shape.
- **No recalibration** between models, and no serial numbers. Results go in the
  session list and session CSV, not the long-term history.

## Antenna Distribution Insertion Loss

Gain through every port of a Wisycom active splitter or combiner (SPL2216,
SPL2208, MAT244 in its three frequency versions, MAT288), against the rating
in its manual. All four are active, so the "loss" is a gain, shown as
`+5.1 dB` and so on. On the SPLs, every front-panel button is tested too.

| Step | You do | The app does |
|---|---|---|
| 1. Normalize the Test Leads | N-to-BNC adaptors on GEN OUTPUT and RF INPUT, a BNC test lead on each, the leads joined by a BNC female-female barrel | Sweeps **150–1160 MHz** with the generator at **−30 dBm**, below the SPL's overload light, at RBW 100 kHz and 0 dB attenuation; stores both leads as 0 dB, halfway up the screen |
| 2. Choose the Unit | Take the barrel off; pick the model; optionally enter its serial | Plans the readings |
| 3. Prepare the Unit | Unlock it; antenna bias / booster power **off**; SPL: inputs 1A 1B 2A 2B on; MAT: RF Matrix **8→4**, every input RF on, DC off, attenuation 0 dB | Shows the unit's rear panel |
| 4. Measure Each Port | Move the leads where the drawing shows (GEN lead green, RF lead orange); change the routing or press a button when told; type meter readings for bias; **Back One Port** re-measures the last one | Averages 4 sweeps per reading, refuses a port with almost no signal (wrong socket or input off) rather than recording it |
| 5. Result | Return it, or re-seat and re-test what's flagged | Average gain, lowest and highest paths, a verdict, every reading in tables (downloadable as CSV), the furthest-off port plotted |

| Unit | Readings | Rated gain |
|---|---|---|
| SPL2216 | 45: IN 1A to all 16 A outputs and CASCADE A, IN 2A to OUT A1, the same for B, then 9 button checks | +5 dB to outputs, +1.5 dB to cascade |
| SPL2208 | 29: the same with 8 outputs a side | +5 dB, +1.5 dB to cascade |
| MAT244 / _X / _X1 | 15: IN 1 to W, X, Y, Z and IN 2–8 to W in 8→4; IN 1 and IN 5 to X in 8→1; IN 1 to W and IN 5 to Y in 4→2 | 0 dB in 8→4, +7 dB in 8→1 and 4→2 |
| MAT288 | 30: the MAT244 pattern in row a and row b | 0 dB in 8→4, +6 dB in 8→1 and 2×4→2 |

- **Why three routings on the MATs.** 8→4 sends every input to every output, so
  it reaches every socket. But 8→1 and 4→2 use switch positions 8→4 never does:
  8→1 goes straight to X past the splitters, and 4→2 skips the combiner. So each
  gets two readings of its own. They are judged on their own rating and are left
  out of the output balance check and the headline average.
- **MAT288 rating.** The specification table says 6 dB for 8→1, and the manual's
  description says 7 dB. The test uses the table.
- **SPL buttons:**
  - **ANTENNA INPUT (4):** with the button off, the signal must drop at least
    20 dB.
  - **LOCK:** while locked, pressing an input button must change nothing.
  - **ANTENNA BIAS (4):** the analyzer measures RF only and its inputs ignore DC,
    so it can't see bias. The tech reads each input with a multimeter and types
    it in: 11–13 V with the button on (rated +12 V), under 1 V with it off.
  - The manuals give no limits for these; they are the shop's.
- **Limits:**
  - Judged from the unit's lowest rated frequency up to **960 MHz**, the top of
    the US STL band, or the unit's own top frequency if lower (840 MHz for a
    plain MAT244).
  - Gain above 960 MHz, up to the sweep's 1160 MHz, is shown but doesn't count.
  - **Pass** within ±1.5 dB of the rated gain, **Check** within ±2.5 dB, **Fail**
    beyond that.
  - An output more than 1 dB away from the unit's other outputs is a **Check**
    even inside the limit, since one weak output matters on a splitter.
  - The manuals give the gain only as "approx." with ±1 dB typical linearity, so
    these limits are the shop's, chosen with that in mind.
- **History:** with a serial number, each unit's result is saved in
  `antenna-distribution.*`: one CSV row per unit, with every reading in the JSONL.

To add a unit or change a rating, edit `UNITS` and `planFor` in
`public/tests/distribution.js`. Its rear-panel layout is in `distPorts` in
`public/panel.js`.

## Measurement history

Every measurement with a **serial number** is saved permanently in the
`data` folder next to the app. Measurements without a serial, and anything run
in Demo mode, are not saved. Each test keeps two files, and both are only ever
appended to:

| Test | History files |
|---|---|
| Cable Line-Loss | `cable-line-loss.*` |
| Cable VSWR | `cable-vswr.*` |
| Passive LPDA Antenna VSWR | `antenna-lpda-vswr.*` |
| Passive Helical Antenna VSWR | `antenna-helical-vswr.*` |
| Antenna Distribution Insertion Loss | `antenna-distribution.*` |

The dipole and both attenuator tests have no serial numbers, so they keep no
long-term history; their results go in the session CSV. The dipole and helical
session CSVs record the model chosen, its rated range, the limit applied and
the best point. For example:

- `data/cable-line-loss.csv`: one row per measurement; opens in Excel. Columns:
  - date and time, serial, length, cable type
  - the figure written on the tape and the full-precision loss
  - each band's average and the worst point
  - the datasheet expectation
  - how flat the normalization was
  - the analyzer's model, serial and firmware
- `data/cable-line-loss.jsonl`: the same rows, plus the loss at every MHz for
  each measurement, for detailed analysis later.

The result page lists earlier measurements of the same serial (matched
ignoring case and spaces) with the change since the first one. It flags
likely degradation: more than 0.5 dB of extra loss, or worst VSWR up by more
than 0.3. The VSWR files store each measurement's return loss at every MHz.

The full history downloads from the link on the result page. **Download
session CSV** gives just the items tested since the app was opened.

Back up the `data` folder. To keep it somewhere else, such as a shared drive
several benches write to, set `RAFT_DATA` to that folder before starting.
If a later version changes the CSV columns, the old file is renamed
`…-until-<date>.csv` and a new one is started, so nothing is overwritten.
A save writes both files or neither. If the CSV is open in Excel (which
locks it on Windows), the result page says to close it and measure again.

**How the number is worked out.** The bands are 470–620, 653–663 and
941–960 MHz. Their widths are 150, 10 and 19 MHz, and 10 MHz does not divide
the last one. 1 MHz divides all three. The DSA815 always sweeps 601 points, so
a 400–1000 MHz span lands exactly one point on every whole MHz, and one sweep
covers all three bands. The result averages 182 points equally: 151 + 11 + 20.

Because every point counts equally, the wide UHF band carries most of the
weight. The result page also shows the average with each band weighted
equally. To sample every 10 MHz instead, change `stepMHz` in
`public/tests/cable-loss.js`; the points are then centred in each band.

## How it is built

```
server.js              local bridge: serves the UI, speaks VXI-11 to the analyzer (127.0.0.1 only)
lib/vxi11.js           VXI-11 client (from soundbase-plugin-rigol-dsa815, + NIC binding)
lib/dsa815.js          trace parsing and limits (from the same plugin)
lib/instrument.js      one analyzer session + this firmware's quirks
lib/discovery.js       VXI-11 portmapper broadcast, with a TCP 111 subnet scan as fallback
lib/records.js         the append-only measurement history in data/
public/panel.js        the front-panel drawing and its key/knob/screen animation
public/app.js          top bar, test list, step runner
public/tests/          one file per test (common.js holds the shared sweep, normalize,
                       chart and history pieces); add a test to tests/index.js to list it
```

A browser cannot open raw TCP sockets, so `server.js` sits between the page
and the analyzer.

**Security.** The server listens on 127.0.0.1 only, so nothing else on the
network can reach it. Web pages open in the same browser could still send
requests to it, so it refuses any request whose `Host` isn't
`localhost`/`127.0.0.1` on its own port, which defeats DNS rebinding. It also
refuses any POST that comes from another site or isn't JSON, which brings in
the browser's cross-site check. Request bodies are capped at 1 MB. It uses VXI-11 rather than the raw socket on port 5555,
which wedges after a single unanswered query (see the plugin's README).

### Firmware quirks (DSA815, 00.01.19.00.02)

These were found while building this app, against a DSA815-TG on that
firmware:

- Optional SCPI keywords are not optional. `:SOUR:POW?` hangs;
  `:SOUR:POW:LEV:IMM:AMPL?` works. Unknown queries never answer, so the
  bridge sends a device clear after a timeout.
- Normalize is `:CALC:NTD ON|OFF`. `:SOUR:TRAC:REF:STAT` is the Ref Trace
  display, not normalization.
- Storing the reference (`:SOUR:TRAC:STOR`) while in single-sweep mode freezes
  the trace: later sweeps return instantly with the same data until continuous
  sweep is turned back on. The app stores the reference while sweeping
  continuously, and it detects and recovers from a frozen trace.
- `:SENS:AVER:TRAC1:STAT` is an undefined header.

### Adding a test

A test is a list of steps. Each step can have an `intro`, an `action` (what
the tech does), `fields`, a `connection` to draw, and an async `run(ctx)`.
The connections are listed at `setConnection` in `public/panel.js`; a
`connection` can also be a function of the step's fields, to draw the model
picked. A first step that stores a reference also declares a `calibration`
(see `calibrationKey` in `public/tests/common.js`), which lets other tests
reuse it. Inside `run`:

- `ctx.press(key, note)` lights a key.
- `ctx.enterNumber(...)` types a value on the keypad.
- `ctx.knob(n)` turns the knob.
- `ctx.inst.write/query/sweep/normalize` talk to the analyzer.
- `ctx.log` and `ctx.say` report progress.
- `ctx.records.save(summary, detail)` and `ctx.records.list(serial)` use the
  measurement history.

Key ids are listed in `public/panel.js`. `tests/cable-loss.js` is the worked
example.

## License

MIT. See [LICENSE](LICENSE). `lib/vxi11.js` and `lib/dsa815.js` come from
[soundbase-plugin-rigol-dsa815](https://github.com/mbsound/soundbase-plugin-rigol-dsa815),
also MIT.

## Disclaimer

RAFT is not affiliated with or endorsed by RIGOL Technologies, Shure,
Sennheiser, Professional Wireless Systems, Wisycom or Mini-Circuits. Product names are
used only to identify the equipment each test supports. Limits come from the
manufacturers' published specifications where one exists; check them against
your own requirements before relying on a verdict.
