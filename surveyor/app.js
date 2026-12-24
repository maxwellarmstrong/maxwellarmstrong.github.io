const $ = (id) => document.getElementById(id),
  canvas = $("view"),
  ctx = canvas.getContext("2d");

const { N, HALF, V, RAD, DT, scenarios } = Survey;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  keys = {};
let sim,
  auto,
  wind,
  scanning,
  paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
  timeScale = 4,
  last,
  carry;
function resetMission() {
  loadPreset(0);
}
function loadPreset(seconds) {
  const name = $("preset").value,
    config = scenarios[name];
  sim = Survey.create();
  auto = true;
  wind = !!config.wind;
  scanning = config.scanning !== false;
  for (let i = 0; i < seconds / DT; i++) sim.step(config);
  if (seconds) paused = true;
  paintButton("mode", auto, "Autopilot: ");
  paintButton("wind", wind, "Wind: ");
  paintButton("scan", scanning, "Scanner: ");
  $("pause").textContent = paused ? "Resume" : "Pause";
  $("pause").classList.toggle("active", paused);
  carry = 0;
  last = performance.now();
  $("summary").textContent = seconds
    ? "Preset result at " +
      seconds / 60 +
      " min · " +
      sim.read().covered +
      " of 100 cells"
    : "Preset loaded · sweep followed by adaptive revisits";
  draw();
}
$("preset").onchange = resetMission;
$("four").onclick = () => loadPreset(240);
$("six").onclick = () => loadPreset(360);
$("rate").onclick = () => {
  timeScale = timeScale === 4 ? 1 : 4;
  $("rate").textContent = "Speed: " + timeScale + "x";
};
function paintButton(id, on, label) {
  $(id).setAttribute("aria-pressed", on);
  $(id).classList.toggle("active", on);
  $(id).textContent = label + (on ? "ON" : "OFF");
}
$("mode").onclick = () => {
  auto = !auto;
  paintButton("mode", auto, "Autopilot: ");
};
$("scan").onclick = () => {
  scanning = !scanning;
  paintButton("scan", scanning, "Scanner: ");
};
$("wind").onclick = () => {
  wind = !wind;
  paintButton("wind", wind, "Wind: ");
};
function togglePause() {
  paused = !paused;
  $("pause").textContent = paused ? "Resume" : "Pause";
  $("pause").classList.toggle("active", paused);
}
$("pause").onclick = togglePause;
$("reset").onclick = resetMission;
window.addEventListener("keydown", (e) => {
  if (e.target.matches("button,select") && e.key === " ") return;
  const k = e.key.toLowerCase();
  if (["a", "d", "w", "s", " "].includes(k)) {
    e.preventDefault();
    if (k === " " && !e.repeat) togglePause();
    else keys[k] = true;
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});
window.addEventListener("blur", () => {
  for (const k in keys) keys[k] = false;
});
function draw() {
  const { plane, cells, leg, target, phase, simTime, covered, legs } =
    sim.read();
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = window.devicePixelRatio || 1;
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  $("alt").textContent = Math.round(plane.z) + " m";
  $("speed").textContent = V + " m/s";
  $("bank").textContent = Math.round(plane.bank / RAD) + "°";
  $("clock").textContent =
    Math.floor(simTime / 60) +
    ":" +
    String(Math.floor(simTime % 60)).padStart(2, "0");
  $("coverage").textContent = covered + "%";
  $("bar").style.width = covered + "%";
  $("status").textContent = auto
    ? phase === "sweep"
      ? "Systematic sweep · waypoint " + (leg + 1) + " of " + legs
      : "Adaptive revisit · seeking low-confidence cells"
    : "Manual flight · autopilot disengaged";
  const c = Math.cos(plane.heading),
    s = Math.sin(plane.heading),
    tilt = 0.2,
    cp = Math.cos(tilt),
    sp = Math.sin(tilt),
    cam = { x: plane.x - 300 * c, y: plane.y - 300 * s, z: plane.z + 105 },
    f = h * 1.1,
    cx = w / 2,
    cy = h * 0.47;
  const project3 = (x, y, z) => {
    const dx = x - cam.x,
      dy = y - cam.y,
      dz = z - cam.z,
      side = -dx * s + dy * c,
      forward = dx * c + dy * s,
      depth = forward * cp - dz * sp,
      up = forward * sp + dz * cp;
    if (depth < 25) return null;
    return [cx + (f * side) / depth, cy - (f * up) / depth, depth];
  };
  const poly3 = (p, color) => {
    if (p.some((q) => !q)) return;
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  };
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#205682");
  sky.addColorStop(0.42, "#a7c3cb");
  sky.addColorStop(0.7, "#c3c0a7");
  sky.addColorStop(1, "#6d7259");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 13; i++) {
    const drift = plane.heading * 0.18 + plane.x / 16000,
      xx = ((((i * 0.317 + drift) % 1) + 1) % 1) * w,
      yy = h * (0.07 + (i % 4) * 0.055),
      r = h * (0.025 + (i % 3) * 0.009);
    ctx.fillStyle = "rgba(246,249,244,0.40)";
    for (let j = 0; j < 4; j++) {
      ctx.beginPath();
      ctx.ellipse(
        xx + (j - 1.5) * r * 0.75,
        yy - Math.sin(j * 1.1) * r * 0.3,
        r * (0.7 + (j % 2) * 0.18),
        r * 0.45,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }
  const ground = (x, y) =>
      -180 +
      120 * Math.sin(x / 620) * Math.cos(y / 810) +
      80 * Math.sin((x + y) / 350) +
      45 * Math.cos((x - y) / 260) +
      12 * Math.sin(x / 110) * Math.cos(y / 170),
    patches = [],
    stepSize = 240,
    baseX = Math.floor(cam.x / stepSize) * stepSize,
    baseY = Math.floor(cam.y / stepSize) * stepSize;
  for (let ix = -14; ix < 14; ix++)
    for (let iy = -14; iy < 14; iy++) {
      const x = baseX + ix * stepSize,
        y = baseY + iy * stepSize,
        z0 = ground(x, y),
        z1 = ground(x + stepSize, y),
        z2 = ground(x + stepSize, y + stepSize),
        z3 = ground(x, y + stepSize),
        p = [
          project3(x, y, z0),
          project3(x + stepSize, y, z1),
          project3(x + stepSize, y + stepSize, z2),
          project3(x, y + stepSize, z3),
        ];
      if (p.some((q) => !q)) continue;
      const depth = (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4;
      if (
        depth > 4700 ||
        p.every((q) => q[0] < -w || q[0] > 2 * w || q[1] > h * 1.5)
      )
        continue;
      const light = clamp(42 + (z0 - z1) * 0.08 + (z0 - z3) * 0.09, 28, 57),
        fog = clamp(depth / 5000, 0, 0.78);
      patches.push({
        p,
        depth,
        color: `hsl(${38 + fog * 10},${24 - fog * 10}%,${light + fog * 22}%)`,
      });
    }
  patches.sort((a, b) => b.depth - a.depth);
  for (const patch of patches) poly3(patch.p, patch.color);
  if (scanning) {
    const ring = [];
    for (let k = 0; k <= 48; k++) {
      const a = (k * Math.PI * 2) / 48,
        x = plane.x + 125 * Math.cos(a),
        y = plane.y + 125 * Math.sin(a);
      ring.push(project3(x, y, ground(x, y) + 3));
    }
    ctx.beginPath();
    let started = false;
    for (const q of ring) {
      if (!q) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(q[0], q[1]);
        started = true;
      } else ctx.lineTo(q[0], q[1]);
    }
    ctx.strokeStyle = "rgba(74,238,214,0.75)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const B = Math.cos(plane.bank),
    R = Math.sin(plane.bank),
    P = Math.cos(plane.pitch),
    Q = Math.sin(plane.pitch),
    vertex = (u, v, z) => {
      const side = v * B - z * R,
        up = v * R + z * B,
        forward = u * P - up * Q,
        az = u * Q + up * P;
      return project3(
        plane.x + forward * c - side * s,
        plane.y + forward * s + side * c,
        plane.z + az,
      );
    };
  const faces = [
    {
      v: [
        [-7, -8, 0],
        [9, -12, 0],
        [3, -75, -2],
        [-13, -77, -2],
        [-22, -8, 0],
      ],
      color: "#dde4df",
    },
    {
      v: [
        [-7, 8, 0],
        [9, 12, 0],
        [3, 75, -2],
        [-13, 77, -2],
        [-22, 8, 0],
      ],
      color: "#c6d1ce",
    },
    {
      v: [
        [-32, -3, 3],
        [-28, -29, 2],
        [-38, -31, 2],
        [-42, -3, 3],
      ],
      color: "#bccbc9",
    },
    {
      v: [
        [-32, 3, 3],
        [-28, 29, 2],
        [-38, 31, 2],
        [-42, 3, 3],
      ],
      color: "#dbe4de",
    },
    {
      v: [
        [-40, 0, 2],
        [-34, 0, 25],
        [-25, 0, 5],
      ],
      color: "#a8b9b8",
    },
    {
      v: [
        [46, 0, 0],
        [20, -7, 5],
        [-28, -5, 5],
        [-44, 0, 2],
        [-28, 5, 5],
        [20, 7, 5],
      ],
      color: "#edf2e9",
    },
    {
      v: [
        [46, 0, 0],
        [20, -7, 5],
        [-28, -5, 5],
        [-44, 0, 2],
        [-30, -4, -4],
        [15, -7, -5],
      ],
      color: "#95a9a9",
    },
    {
      v: [
        [46, 0, 0],
        [20, 7, 5],
        [-28, 5, 5],
        [-44, 0, 2],
        [-30, 4, -4],
        [15, 7, -5],
      ],
      color: "#b6c6c3",
    },
    {
      v: [
        [23, -3, 6],
        [12, -5, 9],
        [-2, -4, 8],
        [-5, 0, 9],
        [-2, 4, 8],
        [12, 5, 9],
        [23, 3, 6],
      ],
      color: "#365569",
    },
    {
      v: [
        [-5, -72, -1],
        [-12, -74, -1],
        [-14, -62, 0],
        [-7, -61, 0],
      ],
      color: "#e6a65e",
    },
    {
      v: [
        [-5, 72, -1],
        [-12, 74, -1],
        [-14, 62, 0],
        [-7, 61, 0],
      ],
      color: "#e6a65e",
    },
  ];
  const projected = faces.map((face) => {
    const p = face.v.map((v) => vertex(...v));
    return {
      p,
      color: face.color,
      depth: p.every(Boolean) ? p.reduce((a, q) => a + q[2], 0) / p.length : 0,
    };
  });
  projected.sort((a, b) => b.depth - a.depth);
  for (const face of projected) poly3(face.p, face.color);
  const size = Math.min(160, h * 0.28),
    mx = w - size - 18,
    my = 28,
    cell = size / N;
  ctx.fillStyle = "rgba(9,25,34,0.72)";
  ctx.fillRect(mx - 9, my - 22, size + 18, size + 37);
  ctx.font = "11px sans-serif";
  ctx.fillStyle = "#d4eef0";
  ctx.textAlign = "left";
  ctx.fillText("EXPOSURE", mx, my - 8);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const q = cells[j * N + i];
      ctx.fillStyle = `rgba(64,225,194,${0.08 + 0.75 * q})`;
      ctx.fillRect(mx + i * cell, my + (N - 1 - j) * cell, cell - 1, cell - 1);
    }
  const mapX = (x) => mx + ((x + HALF) / (2 * HALF)) * size,
    mapY = (y) => my + size - ((y + HALF) / (2 * HALF)) * size;
  ctx.fillStyle = "#ffcb82";
  if (auto && target) {
    ctx.beginPath();
    ctx.arc(mapX(target.x), mapY(target.y), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(mapX(plane.x), mapY(plane.y), 3, 0, Math.PI * 2);
  ctx.fill();
  $("sceneStatus").textContent =
    (paused ? "PAUSED - " : "") + timeScale + "× · stylized terrain";
}

let dirty = true;
window.addEventListener("resize", () => (dirty = true));
document.addEventListener("click", () => (dirty = true));
document.addEventListener("keydown", () => (dirty = true));
function frame(now) {
  if (!paused) {
    carry += Math.max(0, Math.min((now - last) / 1000, 0.1)) * timeScale;
    while (carry >= DT) {
      sim.step({ auto, wind, scanning, keys });
      carry -= DT;
    }
  }
  last = now;
  if (!paused || dirty) {
    draw();
    dirty = false;
  }
  requestAnimationFrame(frame);
}
resetMission();
requestAnimationFrame(frame);
