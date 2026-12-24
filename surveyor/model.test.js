const { test } = require("node:test");
const assert = require("node:assert/strict");
const { create, DT, run, scenarios, RAD } = require("./model");
function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + " vs " + expected);
}
test("level motion agrees with constant velocity plus wind", () => {
  for (const wind of [false, true]) {
    const sim = create();
    for (let i = 0; i < 10 / DT; i++) sim.step({ auto: false, wind });
    const { plane } = sim.read();
    close(plane.x, -720 + 10 * (42 + (wind ? 6 : 0)));
    close(plane.y, -720 - (wind ? 40 : 0));
    close(plane.z, 220);
  }
});
test("bank ramp, saturated coordinated turn and altitude stops", () => {
  const sim = create();
  const turn = () => sim.step({ auto: false, keys: { a: true, w: true } });
  turn();
  close(sim.read().plane.bank, 30 * RAD * DT);
  for (let i = 1; i < 50; i++) turn();
  const { plane } = sim.read();
  close(plane.bank, 35 * RAD);
  const before = plane.heading;
  turn();
  close(plane.heading - before, (DT * 9.81 * Math.tan(35 * RAD)) / 42);
  for (let i = 0; i < 1500; i++) turn();
  close(plane.z, 500);
  for (let i = 0; i < 2000; i++) sim.step({ auto: false, keys: { s: true } });
  close(plane.z, 50);
});
test("first cell integrates a Gaussian exposure and holds when disabled", () => {
  const sim = create();
  sim.step();
  const q = sim.read().cells[0];
  close(
    q,
    DT * 0.18 * Math.exp(-((90 + 42 * DT) ** 2 + 90 ** 2) / (2 * 125 ** 2)),
  );
  sim.step({ scanning: false });
  assert.equal(sim.read().cells[0], q);
});
for (const [name, four, six] of [
  ["calm", 74, 94],
  ["wind", 80, 94],
  ["blind", 0, 0],
]) {
  test(name + " replay, sweep completion and monotonic exposure", () => {
    const sim = create();
    let prev = Array(100).fill(0);
    for (let i = 1; i <= 9000; i++) {
      sim.step(scenarios[name]);
      const { cells, plane, phase, covered } = sim.read();
      assert.ok(Object.values(plane).every(Number.isFinite));
      assert.ok(cells.every((q, j) => q >= prev[j] && q <= 1));
      prev = cells.slice();
      if (i === 6000) {
        assert.equal(phase, "revisit");
        assert.equal(covered, four);
      }
    }
    assert.equal(sim.read().covered, six);
    assert.deepEqual(sim.read(), run(name));
    console.log(name, run(name, 120).covered, four, six);
  });
}
test("bad runs fail explicitly", () => {
  assert.throws(() => run("unknown"), RangeError);
  assert.throws(() => run("wind", Infinity), RangeError);
});
