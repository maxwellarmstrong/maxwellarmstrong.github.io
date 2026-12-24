const { create, V, RAD, DT } = require("./model");
const protocol = require("./protocol.json");
const {
  stepsMs,
  sampleSeconds,
  assumptions,
  windCases,
  arcSeconds,
  arcWarmupSeconds,
} = protocol;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

function advance(sim, seconds, dt, input) {
  const count = Math.round(seconds / dt);
  if (Math.abs(count * dt - seconds) > 1e-10)
    throw new RangeError("Sample must align with a whole tick");
  for (let i = 0; i < count; i++) sim.step(input);
}

function arcError(ms) {
  const dt = ms / 1000,
    sim = create({ dt });
  const input = { auto: false, scanning: false, keys: { a: true } };
  advance(sim, arcWarmupSeconds, dt, input);
  const { x, y, heading: a } = sim.read().plane;
  const omega = (9.81 * Math.tan(35 * RAD)) / V;
  const b = a + omega * arcSeconds;
  advance(sim, arcSeconds, dt, input);
  const end = sim.read().plane;
  return Math.hypot(
    end.x - x - (V / omega) * (Math.sin(b) - Math.sin(a)),
    end.y - y - (V / omega) * (Math.cos(a) - Math.cos(b)),
  );
}

function samples(wind, model, ms) {
  const dt = ms / 1000;
  const sim = create({
    dt,
    windVector: windCases[wind],
    ...assumptions[model],
  });
  let elapsed = 0;
  return sampleSeconds.map((seconds) => {
    advance(sim, seconds - elapsed, dt, { wind: true });
    elapsed = seconds;
    return sim.read().cells.slice();
  });
}

function study() {
  const arcs = stepsMs.map((ms) => ({ ms, error: arcError(ms) }));
  arcs.forEach(
    (a, i) => (a.order = i ? Math.log2(arcs[i - 1].error / a.error) : null),
  );
  const rows = [];
  function record(group, wind, model, ms, reference) {
    samples(wind, model, ms).forEach((cells, i) => {
      const ref = reference[i];
      rows.push({
        group,
        wind,
        model,
        ms,
        seconds: sampleSeconds[i],
        count: cells.filter((q) => q >= 0.7).length,
        mean: mean(cells),
        mae: mean(cells.map((q, j) => Math.abs(q - ref[j]))),
        flips: cells.filter((q, j) => q >= 0.7 !== ref[j] >= 0.7).length,
      });
    });
  }
  for (const wind of ["Calm", "Published"]) {
    const ref = samples(wind, "Baseline", Math.min(...stepsMs));
    for (const ms of stepsMs) record("Refinement", wind, "Baseline", ms, ref);
  }
  for (const wind of Object.keys(windCases)) {
    const ref = samples(wind, "Baseline", DT * 1000);
    for (const model of Object.keys(assumptions))
      record("Sensitivity", wind, model, DT * 1000, ref);
  }
  return { arcs, rows };
}

// Follow-up diagnostic, separate from the prespecified comparisons.
function firstRevisit(windVector) {
  const sim = create({ windVector });
  for (let i = 0; i < 360 / DT; i++) {
    sim.step({ wind: true });
    const { phase, simTime } = sim.read();
    if (phase === "revisit") return simTime;
  }
  return null;
}
function csv({ arcs, rows }) {
  const data = [
    "study,wind,wx_m_s,wy_m_s,model,sigma_m,bank_exponent,step_ms,time_s,cells_ge_070,mean_score,mean_absolute_difference,classification_changes,arc_error_m,order,first_revisit_s",
  ];
  for (const a of arcs)
    data.push(
      [
        "Arc",
        "Calm",
        0,
        0,
        "Scanner off",
        "",
        "",
        a.ms,
        arcSeconds,
        "",
        "",
        "",
        "",
        a.error.toFixed(8),
        a.order?.toFixed(8),
        "",
      ].join(","),
    );
  for (const r of rows) {
    const { sigma, bankExponent } = assumptions[r.model];
    data.push(
      [
        r.group,
        r.wind,
        ...windCases[r.wind],
        r.model,
        sigma,
        bankExponent,
        r.ms,
        r.seconds,
        r.count,
        r.mean.toFixed(8),
        r.mae.toFixed(8),
        r.flips,
        "",
        "",
        "",
      ].join(","),
    );
  }
  for (const [name, vector] of Object.entries(windCases)) {
    const t = firstRevisit(vector);
    data.push(
      [
        "Exploratory",
        name,
        ...vector,
        "Baseline",
        assumptions.Baseline.sigma,
        assumptions.Baseline.bankExponent,
        DT * 1000,
        360,
        "",
        "",
        "",
        "",
        "",
        "",
        t?.toFixed(2),
      ].join(","),
    );
  }
  return data.join("\n") + "\n";
}
module.exports = { study, csv };
if (require.main === module) process.stdout.write(csv(study()));
