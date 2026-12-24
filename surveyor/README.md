# Surveyor | Civil aerial survey simulation

Open index.html locally and choose a preset. Jump to four or six minutes to recompute from the same initial state and pause. Resume to explore, or reset to the selected preset. Presets replay from tick zero. Manual inputs are temporary and are not recorded. Playback speed only changes how many model steps the display requests. Slow frames discard wall time beyond 100 ms to limit catch-up work.

Run `node --test surveyor/model.test.js` from the portfolio root with Node 22. No install or build is required. The browser and tests use the same model.js file. For a single result run `node -p "require('./surveyor/model').run('wind',240).covered"`.

## Simulated results

Cells with exposure ≥ 0.70 out of 100, sampled after 3,000, 6,000 and 9,000 fixed steps.

| Preset | 120 s | 240 s | 360 s |
| --- | ---: | ---: | ---: |
| Calm air | 38 | 74 | 94 |
| Steady wind | 43 | 80 | 94 |
| Scanner off in calm air | 0 | 0 | 0 |

Wind changes where the aircraft spends time. The six-cell advantage at four minutes disappears by six minutes. Equal counts need not mean identical covered cells. This single comparison cannot establish a general benefit from wind or isolate the effect of adaptive revisits.

## Model and assumptions

Local x and y are horizontal metres, z is height above a flat reference. Start at (−720, −720, 220) with heading along +x, wings level. Airspeed V stays at 42 m/s. Wind w is zero or (+6, −4) m/s. Angles below are radians. Each 0.04 s step first slews bank φ and pitch θ toward their commands at up to 30°/s and 12°/s, then updates heading ψ and finally position using that new heading.

    Δψ = Δt · 9.81 tan(φ) / V
    Δx = Δt · (V cos(θ) cos(ψ) + wx)
    Δy = Δt · (V cos(θ) sin(ψ) + wy)
    Δz = Δt · V sin(θ)

The coordinated level-turn approximation also applies during pitch changes. Height clips to 50–500 m. Manual bank and pitch requests are ±35° and ±9°. Automatic mode requests 1.4 times the wrapped heading error (limited to ±40°) and 0.003 times height error in metres (limited to ±10°). Desired heading is the direction of V times the unit vector to the next point minus wind, an approximate correction.

Five alternating 1,440 m passes are spaced 360 m apart. The model advances within 85 m of each waypoint. After the sweep it picks the cell minimizing exposure plus 0.00008 times distance in metres plus 0.15 times absolute heading error, adding 2 for cells closer than 500 m. It selects again within 180 m or after 30 s. This heuristic has no optimality or convergence guarantee.

The 1,800 m square has 100 cells spaced 180 m apart. Each starts at zero. For horizontal distance d to each cell centre, accumulate after moving, capped at one, only with the scanner enabled.

    Δq = 0.18 Δt exp(−((z − 220)/140)²) cos⁴(φ) exp(−d²/(2 · 125²))

Exposure is a dimensionless illustrative score. The ring marks one Gaussian scale length. There is no hard cutoff. Terrain, clouds and the enlarged aircraft are decorative. No lift or drag model, propulsion, measured sensor response, terrain clearance or hardware interface is included. Tests check mathematical consistency and software regressions only. No physical flight, hardware-in-loop or certification evidence is claimed.

## Numerical study protocol

The case list in protocol.json is fixed before running the study. Report every case. These are synthetic stress tests, with no measured wind distribution or physical calibration.

1. Isolate time integration. Hold the existing manual left turn in calm air with scanning off. After two seconds the bank has reached 35°. Starting at each run’s own state there, compare the next ten seconds against an exact constant-rate circle. For angular rate ω = 9.81 tan(35°)/42, initial heading a and final angle b = a + 10ω, the exact displacement is 42/ω times (sin b − sin a, cos a − cos b). Report Euclidean endpoint error in metres. Require decreasing error and observed order log₂(coarse error / fine error) between 0.95 and 1.05 for every halving, consistent with first-order endpoint integration.
2. Repeat the complete calm and published wind scenarios at each step. At 120, 240 and 360 seconds report counts, mean score, mean absolute cell score difference and number of cells whose threshold classification differs from the matching 5 ms run. The finest run is a numerical reference only. Discrete changes of waypoint, revisit choice and threshold crossing can prevent smooth convergence. No order requirement applies to these runs.
3. Cross all four constant winds with all four exposure assumptions at the published 40 ms step. Vary Gaussian width by ±20% or remove the cos⁴ bank penalty, one change at a time. Hold the peak rate fixed, so widening the footprint increases total exposure. Compare each map with the same wind’s baseline at the same time. Revisit decisions depend on exposure, so later differences include feedback. Report both mean score and counts at 0.70. No fitted parameters, best-case selection or statistical inference.

## Reproduce the report

From the portfolio root with Node 22, run the following commands to generate a fresh CSV, compare it to the published dataset and run the tests.

```sh
node surveyor/study.js > /tmp/surveyor-study-local.csv
diff -u surveyor/results.csv /tmp/surveyor-study-local.csv
node --test surveyor/*.test.js
```

To intentionally update the evidence after a model change, redirect study.js output to surveyor/results.csv and run `node surveyor/tables.js`. Review the interpretation separately. The [results view](results.html) contains static semantic tables. The test compares those tables and the complete CSV with a fresh run. CSV blanks mean inapplicable, and floating-point outputs are rounded to eight decimals. Arc time excludes warm-up. Mean absolute differences use the corresponding reference in the protocol above. Classification changes count disagreements in either direction. The four Exploratory rows record when the baseline first entered revisits during 360 seconds, a diagnostic added after inspecting the wind cases. They are separate from the original comparisons.

## Passive instrumentation experiment

[Case study](observations.html) · [Synthetic log](observations.csv)

Run `node surveyor/observations.js` with Node 22. Standard output is the CSV, standard error is the three-way summary. To check the dataset on macOS or Linux, run `node surveyor/observations.js | cmp - surveyor/observations.csv`. The test suite includes this comparison.

The offline script copies bank in degrees every 25 ticks of a completed 40 ms calm replay, at seconds 1 through 360. It never changes model inputs. With seed 2026 the generator advances once per scheduled second, even in gaps. The recurrence is x ← (1664525x + 1013904223) mod 2³². Add 2x/2³² − 1 degrees, then round to tenths using JavaScript Math.round. Keep the complete synthetic stream for comparison. In a second copy suppress seconds 32–36 inclusive and repeat second 79 at 80–83 inclusive. These fixed faults occur near turns and intentionally stress the analysis. This example cannot estimate real sensor noise or failure rates.

scheduled_s is simulated log time. source_s is the original measurement time. Both source time and reading are blank for missing entries. Stale readings retain their old source time. A valid reading must be present and current, including a numeric zero. Invalid rows have blank residuals. Bias and RMSE use unrounded simulation truth, with truth and residual exported to six decimals. The deliberately flawed comparison fills gaps with zero and treats old samples as current. The valid-only estimate describes the available subset, with no estimate of the missing values.
