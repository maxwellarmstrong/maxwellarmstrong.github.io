const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { run, RAD } = require("./model");
const { experiment, metrics, summarize, csv } = require("./observations");
const replay = experiment();
const { complete, log } = replay;
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");

test("seed reproduces every reading, changing it preserves simulation truth", () => {
  assert.deepEqual(experiment(2026), replay);
  const other = experiment(2027);
  assert.notDeepEqual(other.complete, complete);
  assert.deepEqual(
    other.log.map((r) => r.bank),
    log.map((r) => r.bank),
  );
  for (const t of [1, 34, 82, 120, 240, 360])
    assert.equal(log[t - 1].bank, run("calm", t).plane.bank / RAD);
});
test("one observation per second with bounded noise plus rounding", () => {
  assert.equal(log.length, 360);
  complete.forEach((r, i) => {
    assert.equal(r.time, i + 1);
    assert.equal(r.source, r.time);
    assert.ok(r.valid);
    assert.ok(Math.abs(r.residual) <= 1.05);
    assert.equal(r.residual, r.reading - r.bank);
  });
});
test("gaps and stale repeats have no residual, fresh zero survives", () => {
  assert.equal(log[5].reading, 0);
  assert.equal(log[5].valid, true);
  assert.equal(log[5].residual, 0);
  log.forEach((r, i) => {
    const t = i + 1;
    assert.equal(r.time, t);
    if (t >= 32 && t <= 36) {
      assert.equal(r.status, "missing");
      assert.equal(r.source, null);
      assert.equal(r.reading, null);
    } else if (t >= 80 && t <= 83) {
      assert.equal(r.status, "stale");
      assert.equal(r.source, 79);
      assert.equal(r.reading, log[78].reading);
    } else return assert.deepEqual(r, complete[i]);
    assert.equal(r.residual, null);
    assert.equal(r.valid, false);
  });
  assert.deepEqual(metrics(log.slice(31, 36)), {
    count: 0,
    bias: null,
    rmse: null,
  });
});
test("bias and RMS use only valid rows, including valid zeros", () => {
  const result = metrics([
    { valid: true, residual: 0 },
    { valid: false, residual: 50 },
    { valid: true, residual: -2 },
  ]);
  assert.deepEqual(result, { count: 2, bias: -1, rmse: Math.SQRT2 });
});
test("download and report agree with independent fixed-seed replay", () => {
  assert.equal(csv(log), read("observations.csv"));
  const html = read("observations.html");
  const summary = summarize(replay);
  assert.deepEqual(
    Object.values(summary).map((r) => r.count),
    [360, 351, 360],
  );
  for (const [name, label] of [
    ["complete", "Before faults"],
    ["fresh", "Fresh only"],
    ["naive", "Ignore flags"],
  ]) {
    const { count, bias, rmse } = summary[name];
    const signed = (bias < 0 ? "−" : "+") + Math.abs(bias).toFixed(3);
    assert.ok(
      html.includes(
        label +
          "</th><td>" +
          count +
          "</td><td>" +
          signed +
          "</td><td>" +
          rmse.toFixed(3) +
          "</td>",
      ),
    );
  }
});
