const Survey = (() => {
  const N = 10,
    HALF = 900,
    CELL = 180,
    V = 42,
    RAD = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const approach = (v, t, rate, dt) => v + clamp(t - v, -rate * dt, rate * dt);
  const DT = 0.04;
  function create({
    dt = DT,
    windVector = [6, -4],
    sigma = 125,
    bankExponent = 4,
  } = {}) {
    if (
      !Number.isFinite(dt) ||
      dt <= 0 ||
      dt > 0.1 ||
      !Array.isArray(windVector) ||
      windVector.length !== 2 ||
      !Number.isFinite(windVector[0]) ||
      !Number.isFinite(windVector[1]) ||
      !Number.isFinite(sigma) ||
      sigma <= 0 ||
      !Number.isFinite(bankExponent) ||
      bankExponent < 0
    )
      throw new RangeError("Invalid simulation parameters");
    const [windX, windY] = windVector;
    let ticks = 0;
    let plane, cells, route, leg, target, phase, simTime;
    function resetMission() {
      plane = { x: -720, y: -720, z: 220, heading: 0, bank: 0, pitch: 0 };
      cells = Array.from({ length: N * N }, () => 0);
      route = [];
      for (let r = 0; r < 5; r++) {
        const y = -720 + r * 360;
        route.push({ x: r % 2 === 0 ? 720 : -720, y });
        if (r < 4) route.push({ x: r % 2 === 0 ? 720 : -720, y: y + 360 });
      }
      leg = 0;
      target = route[0];
      phase = "sweep";
      simTime = 0;
    }
    function chooseRevisit() {
      let best = null,
        bestScore = Infinity;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const x = -HALF + (i + 0.5) * CELL,
            y = -HALF + (j + 0.5) * CELL,
            q = cells[j * N + i],
            score =
              q +
              0.00008 * Math.hypot(x - plane.x, y - plane.y) +
              (Math.hypot(x - plane.x, y - plane.y) < 500 ? 2 : 0) +
              0.15 *
                Math.abs(
                  wrap(Math.atan2(y - plane.y, x - plane.x) - plane.heading),
                );
          if (score < bestScore) {
            bestScore = score;
            best = { x, y, t: simTime };
          }
        }
      return best;
    }
    function step({
      auto = true,
      scanning = true,
      wind = false,
      keys = {},
    } = {}) {
      simTime = ++ticks * dt;
      const wx = wind ? windX : 0,
        wy = wind ? windY : 0;
      let bankCmd = 0,
        pitchCmd = 0;
      if (auto) {
        let dx = target.x - plane.x,
          dy = target.y - plane.y,
          d = Math.hypot(dx, dy);
        if (
          d < (phase === "revisit" ? 180 : 85) ||
          (phase === "revisit" && simTime - target.t > 30)
        ) {
          if (phase === "sweep") {
            leg++;
            if (leg < route.length) target = route[leg];
            else {
              phase = "revisit";
              target = chooseRevisit();
            }
          } else target = chooseRevisit();
          dx = target.x - plane.x;
          dy = target.y - plane.y;
          d = Math.max(1, Math.hypot(dx, dy));
        }
        const desired = Math.atan2((V * dy) / d - wy, (V * dx) / d - wx);
        bankCmd = clamp(
          1.4 * wrap(desired - plane.heading),
          -40 * RAD,
          40 * RAD,
        );
        pitchCmd = clamp((220 - plane.z) * 0.003, -10 * RAD, 10 * RAD);
      } else {
        bankCmd = ((keys.a ? 1 : 0) - (keys.d ? 1 : 0)) * 35 * RAD;
        pitchCmd = ((keys.w ? 1 : 0) - (keys.s ? 1 : 0)) * 9 * RAD;
      }
      plane.bank = approach(plane.bank, bankCmd, 30 * RAD, dt);
      plane.pitch = approach(plane.pitch, pitchCmd, 12 * RAD, dt);
      plane.heading = wrap(
        plane.heading + ((9.81 * Math.tan(plane.bank)) / V) * dt,
      );
      plane.x +=
        (V * Math.cos(plane.heading) * Math.cos(plane.pitch) + wx) * dt;
      plane.y +=
        (V * Math.sin(plane.heading) * Math.cos(plane.pitch) + wy) * dt;
      plane.z = clamp(plane.z + V * Math.sin(plane.pitch) * dt, 50, 500);
      if (scanning) {
        const quality =
          Math.exp(-Math.pow((plane.z - 220) / 140, 2)) *
          Math.pow(Math.cos(plane.bank), bankExponent);
        for (let j = 0; j < N; j++)
          for (let i = 0; i < N; i++) {
            const x = -HALF + (i + 0.5) * CELL,
              y = -HALF + (j + 0.5) * CELL,
              d2 = (x - plane.x) ** 2 + (y - plane.y) ** 2;
            cells[j * N + i] = Math.min(
              1,
              cells[j * N + i] +
                0.18 * quality * Math.exp(-d2 / (2 * sigma ** 2)) * dt,
            );
          }
      }
    }

    resetMission();
    function read() {
      return {
        plane,
        cells,
        leg,
        target,
        phase,
        simTime,
        ticks,
        legs: route.length,
        covered: cells.filter((q) => q >= 0.7).length,
      };
    }
    return { step, read };
  }
  const scenarios = {
    calm: {},
    wind: { wind: true },
    blind: { scanning: false },
  };
  function run(name, seconds = 360) {
    if (
      !Object.hasOwn(scenarios, name) ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > 3600
    )
      throw new RangeError("Expected a known scenario and 0–3600 seconds");
    const sim = create();
    for (let i = 0; i < Math.round(seconds / DT); i++)
      sim.step(scenarios[name]);
    return sim.read();
  }
  return { create, run, scenarios, N, HALF, V, RAD, DT };
})();
if (typeof module !== "undefined") module.exports = Survey;
