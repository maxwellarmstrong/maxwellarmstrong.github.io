// Offline only. Finish the entire truth run before simulating any observations.
const { create, DT, RAD, scenarios } = require("./model");
const seed = 2026;
function truth() {
  const sim = create(),
    rows = [];
  for (let tick = 1; tick <= 360 / DT; tick++) {
    sim.step(scenarios.calm);
    if (tick % (1 / DT) === 0)
      rows.push({ time: tick * DT, bank: sim.read().plane.bank / RAD });
  }
  return rows;
}
function observe(samples, initial = seed) {
  let state = initial;
  return samples.map(({ time, bank }) => {
    // One draw per scheduled sample, including dropped and repeated slots.
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const noise = 2 * (state / 2 ** 32) - 1;
    const rounded = Math.round((bank + noise) * 10) / 10;
    return {
      time,
      bank,
      source: time,
      reading: Object.is(rounded, -0) ? 0 : rounded,
    };
  });
}
function classify({ time, bank, source, reading }) {
  const status =
    source == null || reading == null
      ? "missing"
      : source === time
        ? "fresh"
        : "stale";
  const valid = status === "fresh";
  return {
    time,
    bank,
    source,
    reading,
    status,
    valid,
    residual: valid ? reading - bank : null,
  };
}
function experiment(initial = seed) {
  const complete = observe(truth(), initial);
  const log = complete.map((row) => {
    if (row.time >= 32 && row.time <= 36)
      return classify({ ...row, source: null, reading: null });
    if (row.time >= 80 && row.time <= 83) {
      const prior = complete.find((r) => r.time === 79);
      return classify({ ...row, source: prior.time, reading: prior.reading });
    }
    return classify(row);
  });
  return { complete: complete.map(classify), log };
}
function metrics(rows) {
  const errors = rows.filter((r) => r.valid).map((r) => r.residual);
  if (!errors.length) return { count: 0, bias: null, rmse: null };
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return {
    count: errors.length,
    bias: mean(errors),
    rmse: Math.sqrt(mean(errors.map((x) => x * x))),
  };
}
function summarize({ complete, log }) {
  // Deliberately flawed comparison for teaching only.
  const naive = log.map((r) =>
    classify({ ...r, source: r.time, reading: r.reading ?? 0 }),
  );
  return {
    complete: metrics(complete),
    fresh: metrics(log),
    naive: metrics(naive),
  };
}
function csv(log) {
  const header =
    "scheduled_s,truth_bank_deg,source_s,reading_deg,status,valid,residual_deg";
  return (
    [
      header,
      ...log.map((r) =>
        [
          r.time,
          r.bank.toFixed(6),
          r.source,
          r.reading?.toFixed(1),
          r.status,
          r.valid,
          r.residual?.toFixed(6),
        ].join(","),
      ),
    ].join("\n") + "\n"
  );
}
module.exports = {
  truth,
  observe,
  classify,
  experiment,
  metrics,
  summarize,
  csv,
};
if (require.main === module) {
  const run = experiment();
  console.error(JSON.stringify(summarize(run), null, 2));
  process.stdout.write(csv(run.log));
}
