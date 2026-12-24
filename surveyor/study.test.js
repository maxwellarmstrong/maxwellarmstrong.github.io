const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { create, run } = require("./model");
const { study, csv } = require("./study");
const { render } = require("./tables");
const evidence = study();
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
test("ten-second turn has first-order endpoint error", () => {
  assert.deepEqual(
    evidence.arcs.map((a) => a.ms),
    [80, 40, 20, 10, 5],
  );
  evidence.arcs.slice(1).forEach(({ order, error }, i) => {
    assert.ok(error > 0 && error < evidence.arcs[i].error);
    assert.ok(order >= 0.95 && order <= 1.05);
  });
});
test("full matrix includes every unique checkpoint and valid reference metrics", () => {
  const seen = new Set();
  for (const r of evidence.rows) {
    seen.add([r.group, r.wind, r.model, r.ms, r.seconds].join("/"));
    for (const x of [r.mean, r.mae]) assert.ok(x >= 0 && x <= 1);
    for (const x of [r.count, r.flips])
      assert.ok(Number.isInteger(x) && x >= 0 && x <= 100);
    if (r.group === "Refinement" ? r.ms === 5 : r.model === "Baseline") {
      assert.equal(r.mae, 0);
      assert.equal(r.flips, 0);
    }
  }
  assert.equal(seen.size, 78);
  assert.equal(evidence.rows.length, 78);
});
test("study agrees with browser presets at every default checkpoint", () => {
  for (const [wind, name] of [
    ["Calm", "calm"],
    ["Published", "wind"],
  ]) {
    for (const t of [120, 240, 360]) {
      const state = run(name, t);
      const matches = evidence.rows.filter(
        (r) =>
          r.wind === wind &&
          r.ms === 40 &&
          r.seconds === t &&
          r.model === "Baseline",
      );
      assert.equal(matches.length, 2);
      for (const r of matches) {
        assert.equal(r.count, state.covered);
        assert.equal(r.mean, state.cells.reduce((a, b) => a + b, 0) / 100);
      }
    }
  }
});
test("study parameters reject bad values", () => {
  for (const opts of [
    { dt: 0 },
    { dt: Infinity },
    { windVector: [1] },
    { windVector: [0, NaN] },
    { sigma: -1 },
    { bankExponent: -1 },
  ])
    assert.throws(() => create(opts), RangeError);
});
test("published CSV and static tables match a fresh run", () => {
  const data = csv(evidence);
  assert.equal(data, read("results.csv"));
  const lines = data.trim().split("\n");
  assert.equal(lines.length, 88);
  assert.ok(lines.every((line) => line.split(",").length === 16));
  const html = read("results.html");
  assert.equal(render(html, evidence), html);
});
