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
