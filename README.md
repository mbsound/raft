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

**Finding the analyzer on the network.** The interface you pick is the one
RAFT connects through, even when another interface could also reach the
analyzer's address: on a large network such as 255.252.0.0, Wi-Fi and
Ethernet are often both inside the same range. An analyzer picked from the
Discover list is reached through the interface it answered on.

Discover broadcasts on the chosen interface; if nothing answers there it
tries the computer's other interfaces and says which one found the analyzer.
When broadcasts get no answer (some switches drop them, and Windows Firewall
can drop the replies) it tries every address the computer has recently heard
from, then the 1,022 addresses nearest its own. That covers all of a small
network but only a sliver of a large one, and the app says so: read the
analyzer's address from **System › I/O Setting › LAN** and type it in.

The analyzer's own subnet mask has to match the computer's. With a narrower
one it can hear RAFT and still be unable to answer, and Connect times out.

**The list on the left** has three views, switched at the top:
- **Tests:** every single test, grouped as Accessory, Antenna, Cable and
  Distribution.
- **Suites:** combined flows that run several tests in one pass, for techs who
  shouldn't have to know which tests a unit needs: the **Antenna Distribution
  Check** (gain, then isolation) and the **Filter Check** (loss and rejection,
  then return loss).
- **Equipment:** every piece of gear the tests cover, by group, each with a
  button for every test and suite that covers it. Opening one picks that model
  in the test, when the model has only one entry.

Each group heading folds its list away. Folds and the chosen view are
remembered on this computer, and a search opens every group.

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
| Cable VSWR, Attenuator VSWR, Filter Return Loss | Bridge, DUT port open, 400 MHz – 1 GHz | ±0.5 dB |
| Passive LPDA, Passive Omni, Passive Dipole and Passive Helical Antenna VSWR | Bridge, DUT port open, 100 MHz – 1.3 GHz | ±0.5 dB |
| Active LPDA and Active Omni Antenna VSWR | Bridge, BLK-222+ DC block and bias tee, the tee's antenna port open, 100 MHz – 1.3 GHz | ±0.5 dB |
| Cable Line-Loss, Fixed Attenuator | Short BNC jumper on the N-to-BNC adaptors, 400 MHz – 1 GHz | ±0.1 dB |
| Antenna Distribution Insertion Loss, Antenna Distribution Isolation, Antenna Distribution Check (suite) | Two BNC test leads joined by a barrel, 150–1160 MHz, generator at −30 dBm | ±0.1 dB |
| Filter Insertion Loss & Rejection, Filter Check (suite) | Two N male test leads joined by an N barrel, 440–640 MHz | ±0.1 dB |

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

## Cable VSWR and the antenna VSWR tests (LPDA, Omni, Dipole, Helical)

These tests use the **Rigol VB1032 VSWR bridge**. Fit it on its two N-N
adaptors: IN to GEN OUTPUT, OUT to RF INPUT.

| Step | You do | The app does |
|---|---|---|
| 1. Calibrate | Fit the bridge; leave its DUT port open (active antennas: DC block and bias tee fitted, the tee's antenna port open) | Sweeps 400 MHz – 1 GHz (100 MHz – 1.3 GHz for antennas) at ref -20 dBm, RBW 100 kHz and 0 dB attenuation for about 21 dB more dynamic range; checks the open-port reflection is there; Stor Ref + Normalize On, which is the guide's **Cal Open** |
| 2. Load check | Put the 50 Ω load straight on the DUT port (or **Skip**) | Expects VSWR under 1.3 (loads normally read worse toward 1 GHz), which proves the bridge, adaptors and load are fit to judge against the limits |
| 3. Measure | Cable: cable on DUT, 50 Ω load on its far end. LPDA, omni and helical: on a **mic stand**; dipole: **held** by the cable below its BNC. All 1 m clear of the analyzer, walls, metal and people (helicals 2 m clear in front), fed by a short known-good 50 Ω cable; never on the desk or screwed onto the bridge | Averages 8 sweeps and works out VSWR at every 1 MHz: across all three bands for cables, and each antenna model's own rated range. For antennas it also turns the TG off briefly and flags frequencies where off-air signals could upset the reading |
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
- **Antennas:** model by model; see the dipole, helical, and LPDA and omni
  sections below.

A cable's own loss hides reflections at its far end, so check line-loss as
well as VSWR. **Never put DC on the bridge:** no active antennas, bias-Ts or powered
splitters straight onto it. Active antennas have their own tests, with a DC block
in front of the bridge.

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

### LPDA and Omni Antenna VSWR

Four tests, each with its own list of models taken from the makers' sheets:
**Passive LPDA**, **Active LPDA**, **Passive Omni** and **Active Omni**. Each
model is judged on its **average** VSWR across its own rated range, like the
helicals. The drawing changes to the model picked, from the makers' photos and
drawings, and a **This model** box under the pick list gives its settings, its
connector and what it is judged across.

- **Same sweep as the dipoles and helicals** (100 MHz – 1.3 GHz), so the passive
  tests share one bridge calibration with them. The two active tests share one
  of their own.
- **Active antennas** take 12 V up the coax from a **bias tee**. A
  **Mini-Circuits BLK-222+** DC block sits between the bridge and the bias tee,
  so the bridge and the analyzer never see DC. Calibrating with the DC block and
  bias tee already fitted, the tee's antenna port open, puts 0 dB at that port,
  so their loss drops out of the reading.
  - Hookup: N-to-BNC adaptor on the bridge's DUT port, the BLK-222+ on that, a
    short BNC cable to the bias tee's receiver port (RF), the antenna cable on
    its antenna port (RF+DC).
  - Use the **BLK-222+**, not the BLK-222-75+: that one is 75 Ω, and in this
    50 Ω hookup it would read as a mismatch itself.
  - The bias tee must pass 100 MHz – 1.3 GHz and supply 12 V at **200 mA** or
    more (the LBP/LNP draws 200 mA). Its power stays **unplugged** for the
    calibration and the load check, goes on once the antenna is connected, and
    comes off again before it is disconnected.
  - **Bypass where there is one.** The Sennheiser AD 3700 and A 3700 and the
    Wisycom LBNA2, LFA and ADFA are measured in bypass, so the sweep sees the
    antenna itself and the booster's light shows power is reaching it. The
    UA874, LBP/LNP and ABN00-32 have no bypass, so the bridge sees the booster's
    output: that catches a bad connector, cable or output stage, but not a weak
    amplifier.
- **Limits.** Pass is the maker's figure where there is one, otherwise 2:1.
  Marginal is up to 3:1, Fail above that.

| Test | Model | Range (MHz) | Pass limit |
|---|---|---|---|
| Passive LPDA | PWS S8090 | 460–900 | 2:1 (no figure given) |
| | Shure PA805SWB / PA805X | 470–952 / 944–952 | 2:1 (no figure given) |
| | Sennheiser ADP UHF | 470–1075 | 2:1 (no figure given) |
| | Sennheiser A 2003-UHF | 450–960 | 2:1 (no figure given) |
| | Wisycom LBN2 / LNN2 | 420–1300 | 2:1 (no figure given) |
| Active LPDA | Shure UA874US / E / WB | 470–698 / 470–790 / 470–900 | 2:1; gain switch on 0 dB |
| | Shure UA874X / XA / Z16 / V | 925–952 / 902–960 / 1240–1260 / 174–216 | 2:1; gain switch on 0 dB |
| | Sennheiser AD 3700 | 470–866 | 2:1; selector on bypass |
| | Wisycom LBP / LNP -L, -H, -X, -W | 435–700, 566–800, 435–960, 435–1300 | **1.2:1**, Wisycom's booster SWR |
| | Wisycom LBNA2 / LNNA2 | 420–1300 | 2:1; bypass (bP) |
| | Wisycom LFA-B / LFA-N | 410–1300 | 2:1; Gain set to Bypass |
| Passive Omni | Sennheiser A 1031-U | 430–960 | 2:1 (no figure given) |
| | Shure UA860SWB | 470–1100 | 2:1, Shure's rating |
| | Shure UA860V (with its UA8 whip, plate level) | 174–216 | 2:1, Shure's rating |
| | Wisycom ADB2 / ADN2 | 430–960 and 430–1160 | 1.5:1 to 960 MHz and 1.9:1 to 1160 MHz, both must pass |
| | Wisycom ADB3 / ADN3 | 430–1260 | 1.9:1, Wisycom's rating |
| | Wisycom AGN00, by element code (B, N, 1–14, V1–V10) | the element's range | 2:1 (no figure given) |
| Active Omni | Sennheiser A 3700 | 470–866 | 2:1; selector on bypass |
| | Wisycom ADFA-B / ADFA-N | 430–1160 | 2:1; Gain set to Bypass |
| | Wisycom ABN00-32, by element code (B, N) | the element's range | 2:1 (no figure given) |

Worth knowing:
- **The LBP/LNP limit is tight.** Wisycom's 1.2:1 is for the booster's port.
  Through a 1 m cable and the bridge (which reads nothing much under 1.07), a
  healthy one may land close to it.
- **Assumed edges.** The LBP/LNP -X and -W sheets give only a top frequency, so
  they are judged from 435 MHz, where the -L starts. The ABN00-32's 32 MHz
  switching window isn't tied to its element codes in the sheet, so it is judged
  across the element's range.
- **Narrow ranges get few points.** At 2 MHz a point, a 20 MHz range such as
  the UA874Z16 is about 11 points.
- **Left out**, because the DSA815 stops at 1.5 GHz: Shure PA805DB-RSMA and
  PA805Z2-RSMA (2.4/5 GHz), UA874Z17 and Z18, and Sennheiser ADP UHF
  1200–1800 MHz.
- **Drawings with no published drawing:** the S8090 is drawn on the A 2003-UHF's
  board (from Sennheiser's DXF) with the PWS name. The UA860V comes from Shure's
  CAD file, but its UA8 whip isn't in it: that is drawn 380 mm long, a quarter
  wave at 195 MHz.

Wisycom makes most models in a BNC version and an N version under two names
(LBP has BNC, LNP has N). Each pair is one entry, and the **This model** box
says which has which connector.

To change a list, edit `public/tests/antennas.js`. Each entry's `style` picks
its drawing in `public/antenna-art.js`.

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

## UHF Channel Filters

For the **Microwave Filter Company 3278(3)D(N)(50)**: a 3-cavity bandpass
filter for one US DTV channel, with N female sockets at both ends, 50 Ω. The
channel is on its label (`-17` is channel 17, 488–494 MHz). Microwave Filter
tunes it to any of channels 14–36, so the test offers those (channel 37 is
reserved for radio astronomy, with no DTV). Channel *n* runs from
470 + 6(*n* − 14) MHz.

**Filter Insertion Loss & Rejection**
- **Hookup:** two **N male–N male test leads** straight onto GEN OUTPUT and RF
  INPUT, no adaptors, normalized joined by an **N female–female barrel**. Then
  the filter goes between them, either way round.
- **Sweep:** 440–640 MHz, every channel with room either side, at a third of a
  MHz a point. One normalization serves any channel.
- **What it judges:**

  | Check | Pass | Check | Fail | Rating |
  |---|---|---|---|---|
  | Loss, worst point in the channel | 2.0 dB or less | up to 2.5 dB | more | 2.0 dB max |
  | Rejection 11 MHz below and above the centre | 25 dB or more | 20–25 dB | less | 25 dB typical |

- **Where it's tuned:** the middle of its 3 dB passband. If that's a different
  channel from the one picked, the result says so: a filter retuned without its
  label changing, or the wrong channel picked.

**Filter Return Loss**
- **Hookup:** the VB1032 as for Cable VSWR, an **N male–male adaptor** on DUT,
  the filter on that, an **N 50 Ω load** on its far end.
- **What it judges:** the worst VSWR across the channel. Pass at the rated
  14 dB return loss (VSWR 1.5), Check up to 2:1. Outside its channel a bandpass
  filter reflects almost everything, so only the channel counts.
- **Calibration:** the bridge's usual 400 MHz – 1 GHz, shared with Cable VSWR
  and Attenuator VSWR.

**Filter Check (suite)** runs both: normalize the leads, measure, then fit the
bridge, calibrate, check the load and measure again, ending on one verdict.
Each part is saved with its own test's history. The bridge calibration replaces
the leads' normalization, so **Test Another** starts again from normalizing.

## Antenna Distribution Insertion Loss

Gain through every port of an active antenna distribution unit, against the
rating in its manual: Wisycom SPL2216, SPL2208, MAT244 (three frequency
versions) and MAT288; Shure UA844+, UA845UWB and AXT630/631/632; Sennheiser
EW-D ASA and ASA 3000. All are active, so the "loss" is a gain, shown as
`+5.1 dB` and so on. On the SPLs, the input buttons are tested too.

| Step | You do | The app does |
|---|---|---|
| 1. Normalize the Test Leads | N-to-BNC adaptors on GEN OUTPUT and RF INPUT, a BNC test lead on each, the leads joined by a BNC female-female barrel | Sweeps **150–1160 MHz** with the generator at **−30 dBm**, below the SPL's overload light, at RBW 100 kHz and 0 dB attenuation; stores both leads as 0 dB, halfway up the screen |
| 2. Choose the Unit | Take the barrel off; pick the model; optionally enter its serial | Plans the readings |
| 3. Prepare the Unit | Wisycom: unlock it; antenna bias / booster power **off**; SPL: inputs 1A 1B 2A 2B on; MAT: RF Matrix **8→4**, every input RF on, DC off, attenuation 0 dB. UA845UWB: pick the band. AXT63x: Band Wideband, RF Gain 0 dB, Antenna Cascade On. UA844+, EW-D ASA, ASA 3000: nothing to set | Shows the unit's rear panel |
| 4. Measure Each Port | Move the leads where the drawing shows (GEN lead green, RF lead orange); change the routing or press a button when told; **Back One Port** re-measures the last one | Averages 4 sweeps per reading, refuses a port with almost no signal (wrong socket or input off) rather than recording it |
| 5. Result | SPL: switch input 2B back on; return it, or re-seat and re-test what's flagged | Average gain, lowest and highest paths, a verdict, every reading in tables (downloadable as CSV), the furthest-off port plotted |

| Unit | Readings | Rated gain |
|---|---|---|
| SPL2216 | 40: IN 1A to all 16 A outputs and CASCADE A, IN 2A to OUT A1, the same for B, then 4 button checks | +5 dB to outputs, +1.5 dB to cascade |
| SPL2208 | 24: the same with 8 outputs a side | +5 dB, +1.5 dB to cascade |
| MAT244 / _X / _X1 | 15: IN 1 to W, X, Y, Z and IN 2–8 to W in 8→4; IN 1 and IN 5 to X in 8→1; IN 1 to W and IN 5 to Y in 4→2 | 0 dB in 8→4, +7 dB in 8→1 and 4→2 |
| MAT288 | 30: the MAT244 pattern in row a and row b | 0 dB in 8→4, +6 dB in 8→1 and 2×4→2 |
| Shure UA844+V / +SWB | 10: ANTENNA A to RF OUTPUT A1–A4 and CASCADE A, the same for B | 0 dB (Shure: −1 to +1 dB) |
| Shure UA845UWB, band 174–216 or 470–960 | 10: the same; the band is picked on the front panel | 0 dB (Shure: outputs ±2 dB, cascade ±1 dB) |
| Shure AXT630 / 631 / 632 | 10: ANTENNA IN A to RF OUT 1A–4A and CASCADE OUT A, the same for B; Band Wideband, RF Gain 0 dB, Antenna Cascade On | 0 dB to outputs, −3.5 dB to cascade |
| Sennheiser EW-D ASA (Q-R-S) / (T-U-V) | 9: in A to A1–A4 and out A, in B to B1–B4 | 0 dB (Sennheiser: ±1 dB) |
| Sennheiser ASA 3000 | 16: ANT. A to A1–A8, ANT. B to B1–B8 | 0 dB (Sennheiser: "distribution attenuation +3/−1 dB") |

- **Why three routings on the MATs.** 8→4 sends every input to every output, so
  it reaches every socket. But 8→1 and 4→2 use switch positions 8→4 never does:
  8→1 goes straight to X past the splitters, and 4→2 skips the combiner. So each
  gets two readings of its own. They are judged on their own rating and are left
  out of the output balance check and the headline average.
- **Shure and Sennheiser units** are judged on the same shop limits as the
  Wisycom ones. Notes:
  - **AXT63x cascade:** set Antenna Cascade to **On**. On Auto the cascade
    ports only open when they sense 12 V from the next unit, which the analyzer
    doesn't send. Its cascade is rated −3.5 dB from Shure's block diagram (the
    spec says under 5 dB of loss).
  - **DC on the ports:** the UA844+, UA845UWB, AXT63x, EW-D ASA and ASA 3000 can
    put 12–15 V on their antenna inputs, and the EW-D ASA puts 12 V on A1–A4.
    The analyzer's GEN OUTPUT and RF INPUT take up to 50 V DC, so no DC block is
    needed.
  - **EW-D ASA drawing:** Sennheiser's drawing doesn't label its sockets, so the
    order drawn is assumed. Go by the labels on the unit.
  - **Left out:** bands above the DSA815's 1.5 GHz (UA844+Z17/Z18, UA845UWB bands
    4–5, EW-D ASA X-Y), the 1240–1260 MHz versions the 150–1160 MHz sweep doesn't
    reach (UA844+Z16, UA845UWB band 3, EW-D ASA W), and the GLXD+FM, which works
    at 2.4 and 5.8 GHz.
- **MAT288 rating.** The specification table says 6 dB for 8→1, and the manual's
  description says 7 dB. The test uses the table.
- **SPL buttons:**
  - **ANTENNA INPUT (4):** with the button off, the signal must drop at least
    20 dB.
  - **LOCK:** not tested. A locked unit reads the same as a press that never
    happened, so a pass would prove nothing.
  - **ANTENNA BIAS (4):** not tested. The analyzer measures RF only and its
    inputs ignore DC, so it can't see bias. These stay off for the whole test.
  - The manuals give no limit for the input drop; it is the shop's.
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

## Antenna Distribution Isolation

How well a distribution unit keeps signals apart. It uses the same
normalization, unit list and setup as the insertion-loss test, so one
normalization serves both, and the drawing shows where each lead goes.

- **Outputs in pairs:** the signal goes into one output and is read at its
  neighbour on the same side: 1–2, 3–4 and so on, so every output is in one
  pair (W–X and Y–Z on the MATs).
- **A to B crosstalk:** each side's input into the other side's first output,
  on units with two sides.
- **Judged on the worst point** across the unit's range, the way isolation is
  specified.

| Pair | Pass | Check | Fail |
|---|---|---|---|
| Output to output | 25 dB or more | 20–25 dB | under 20 dB |
| A to B | 40 dB or more | 30–40 dB | under 30 dB |

Shure rates output isolation at 30 dB typical on the UA844+ and over 25 dB on
the UA845UWB. The other makers give no figure, so these are the shop's limits
for every unit. The makers measure with the other sockets terminated in 50 Ω;
here they're left open, so a reading can be a little lower than the spec.
Readings above about 50 dB are near the analyzer's floor and mean "at least
that much".

## Antenna Distribution Check (suite)

The insertion-loss and isolation tests in one pass, under **Suites**:
normalize, pick the unit, set it up, then every gain reading followed by every
isolation reading (the SPLs' input-button checks come last). The result gives
one verdict for the unit (the worse of the two) with each part's tables below.
Each part is saved with its own test's history, so a unit's results are in the
same place however it was tested.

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
| Active LPDA Antenna VSWR | `antenna-active-lpda-vswr.*` |
| Passive Omni Antenna VSWR | `antenna-omni-vswr.*` |
| Active Omni Antenna VSWR | `antenna-active-omni-vswr.*` |
| Passive Helical Antenna VSWR | `antenna-helical-vswr.*` |
| Antenna Distribution Insertion Loss | `antenna-distribution.*` |
| Antenna Distribution Isolation | `distribution-isolation.*` |
| Filter Insertion Loss & Rejection | `filter-response.*` |
| Filter Return Loss | `filter-return-loss.*` |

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
public/antenna-art.js  the LPDA and omni antennas, model by model, for the panel drawing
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
- `:TRAC:DATA TRACEn,<block>` (loading a trace) is accepted and ignored: no
  error, no data.
- Saved trace files go by number, not name: `D:\Trace0:` to `D:\Trace6:`. A
  number past 6 takes a save without an error and keeps nothing. A trace file
  carries the analyzer's settings, and recalling it puts them back.
- Limit-line commands (`:CALC:LLIN...`) are accepted but draw nothing, and
  their queries never answer.

### The lettering on the analyzer's screen

When RAFT connects, the analyzer's own screen shows "CLAIR GLOBAL" until the
first test starts or the analyzer is released, between -10 and -50 dBm on the
screen. It is drawn with the three traces (`lib/splash.js` explains how) and
kept in trace file 6 on the analyzer, so a connect normally just recalls it,
in about two seconds. The first connect to an analyzer draws it and saves it,
which takes about fifteen seconds; so does the first connect after the
lettering or the location is changed. Whatever was in trace file 6 is
replaced.

The lettering also comes back after five minutes with no click, key press or
running step in the app, as long as a test is not part-way through: only on a
test's first step or on its result. A calibration held on the analyzer is
kept: the bridge notes the analyzer's settings before the lettering goes up
and puts them back, with Normalize on again, when the next step runs. The
reference Normalize works from stays in the analyzer throughout.

**Settings › Location** in the app picks the screen: no location (the
default, the name alone at full width), Lititz, Nashville or L.A. With a
location, the name is drawn smaller at the upper left and the location lower
down to its right. It cannot go directly under the name: each trace draws one
piece of ink per screen column, the name already uses all three, and there is
no fourth. Changing the location redraws the screen straight away if the
analyzer is connected and idle; otherwise it shows at the next connect. The
choice is kept in `settings.json` in the data folder.

The analyzer's own readout of the last setting changed ("Sweep Time ...")
sits at the left of the screen around -40 to -50 dBm and overlaps the foot of
the full-width lettering. This firmware has no command to move or clear it;
on the analyzer it is **System › Display › Active Fctn**.

Set `RAFT_SPLASH=0` before starting RAFT to leave the analyzer's screen alone.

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

**Suites** are built from existing tests with `createSuite` in
`public/tests/suite.js`: give it the tests in order and it chains their steps
(each keeps its own state and saves to its own history) and ends on one
combined result. Mark it `suite: true` (`createSuite` does) and it lists under
**Suites**. `filterSuite` in `public/tests/filter.js` is the example. A test's
`gear: { type, maker? }` decides where its pick-list models file under
**Equipment**.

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
