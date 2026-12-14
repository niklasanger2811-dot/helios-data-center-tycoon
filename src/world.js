import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { GRID } from "./sim.js";

const std = (color, metalness = 0.4, roughness = 0.55) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });

const M = {
  wall: std(0x1b222a, 0.15, 0.82),
  wallDark: std(0x11171d, 0.2, 0.8),
  steel: std(0x4a545e, 0.85, 0.35),
  steelDark: std(0x272f37, 0.8, 0.4),
  black: std(0x080b0f, 0.3, 0.7),
  rubber: std(0x0c0f12, 0.05, 0.92),
  concrete: std(0x3b4248, 0.1, 0.9),
  yellow: std(0xd7a02b, 0.3, 0.5),
  red: std(0x9e322c, 0.3, 0.5),
  white: std(0xc8d0d6, 0.2, 0.6),
  wood: std(0x4a3a2b, 0.05, 0.8),
  screen: std(0x07121b, 0.2, 0.3),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x9ec4e8, metalness: 0.1, roughness: 0.06, transparent: true, opacity: 0.16,
    side: THREE.DoubleSide, depthWrite: false,
  }),
  emissiveWarm: new THREE.MeshStandardMaterial({ color: 0x0c0905, emissive: 0xffd8a1, emissiveIntensity: 2.1 }),
  emissiveCool: new THREE.MeshStandardMaterial({ color: 0x03101a, emissive: 0x7cc6ff, emissiveIntensity: 2.2 }),
  emissiveGreen: new THREE.MeshStandardMaterial({ color: 0x02140a, emissive: 0x63e6a0, emissiveIntensity: 1.7 }),
  emissiveAmber: new THREE.MeshStandardMaterial({ color: 0x140d02, emissive: 0xf2b544, emissiveIntensity: 1.5 }),
  emissiveRed: new THREE.MeshStandardMaterial({ color: 0x180302, emissive: 0xff4030, emissiveIntensity: 1.8 }),
};

const TEX = new Map();

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rx !== 1 || ry !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  return t;
}

/* ── textures ──────────────────────────────────────────────── */
function floorTexture() {
  const key = "floor";
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(1024, 1024);
  const x = c.getContext("2d");
  x.fillStyle = "#141a20";
  x.fillRect(0, 0, 1024, 1024);
  // epoxy mottling
  for (let i = 0; i < 2600; i++) {
    const px = Math.random() * 1024;
    const py = Math.random() * 1024;
    const r = Math.random() * 46 + 4;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const a = Math.random() * 0.035;
    g.addColorStop(0, `rgba(160,180,200,${a})`);
    g.addColorStop(1, "rgba(160,180,200,0)");
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  }
  // tire scuffs / streaks
  for (let i = 0; i < 18; i++) {
    x.strokeStyle = `rgba(0,0,0,${Math.random() * 0.12 + 0.03})`;
    x.lineWidth = Math.random() * 5 + 1;
    x.beginPath();
    const sy = Math.random() * 1024;
    x.moveTo(Math.random() * 1024, sy);
    x.lineTo(Math.random() * 1024, sy + (Math.random() - 0.5) * 60);
    x.stroke();
  }
  // raised floor tile seams (0.6 m tiles, texture covers 6 m)
  const step = 1024 / 10;
  for (let i = 0; i <= 10; i++) {
    x.strokeStyle = "rgba(0,0,0,.34)"; x.lineWidth = 3;
    x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, 1024); x.stroke();
    x.beginPath(); x.moveTo(0, i * step); x.lineTo(1024, i * step); x.stroke();
    x.strokeStyle = "rgba(140,165,185,.045)"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(i * step + 2, 0); x.lineTo(i * step + 2, 1024); x.stroke();
  }
  // corner screws
  for (let ix = 0; ix < 10; ix++) {
    for (let iy = 0; iy < 10; iy++) {
      x.fillStyle = "rgba(0,0,0,.35)";
      x.beginPath(); x.arc(ix * step + 8, iy * step + 8, 2, 0, Math.PI * 2); x.fill();
    }
  }
  // faint hazard edge wear
  x.strokeStyle = "rgba(214,160,43,.10)";
  x.lineWidth = 20;
  x.beginPath(); x.moveTo(0, 60); x.lineTo(1024, 60); x.stroke();
  const t = tex(c, 6, 5);
  TEX.set(key, t);
  return t;
}

function wallTexture() {
  const key = "wall";
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(1024, 512);
  const x = c.getContext("2d");
  x.fillStyle = "#1c232b"; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 1400; i++) {
    x.fillStyle = `rgba(255,255,255,${Math.random() * 0.02})`;
    x.fillRect(Math.random() * 1024, Math.random() * 512, Math.random() * 3 + 1, Math.random() * 2 + 1);
  }
  // vertical panel seams
  for (let i = 0; i <= 8; i++) {
    x.strokeStyle = "rgba(0,0,0,.4)"; x.lineWidth = 4;
    x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 512); x.stroke();
    x.strokeStyle = "rgba(255,255,255,.045)"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(i * 128 + 3, 0); x.lineTo(i * 128 + 3, 512); x.stroke();
  }
  // horizontal band
  x.fillStyle = "rgba(0,0,0,.16)";
  x.fillRect(0, 352, 1024, 54);
  x.fillStyle = "rgba(214,160,43,.08)";
  x.fillRect(0, 352, 1024, 3);
  // stains
  for (let i = 0; i < 12; i++) {
    const g = x.createLinearGradient(0, 0, 0, 150);
    g.addColorStop(0, "rgba(0,0,0,.14)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(Math.random() * 1024, 0, Math.random() * 30 + 4, 150);
  }
  // bolt heads
  for (let i = 0; i < 20; i++) {
    x.fillStyle = "rgba(0,0,0,.4)";
    x.beginPath(); x.arc(Math.random() * 1024, Math.random() * 512, 2.5, 0, Math.PI * 2); x.fill();
  }
  const t = tex(c, 4, 1.4);
  TEX.set(key, t);
  return t;
}

function stripeTexture() {
  if (TEX.has("stripeTex")) return TEX.get("stripeTex");
  const c = canvas(512, 64);
  const x = c.getContext("2d");
  x.fillStyle = "#15181b"; x.fillRect(0, 0, 512, 64);
  x.fillStyle = "#d8a22b";
  for (let i = -64; i < 600; i += 96) {
    x.beginPath();
    x.moveTo(i, 64); x.lineTo(i + 48, 64); x.lineTo(i + 96, 0); x.lineTo(i + 48, 0);
    x.closePath(); x.fill();
  }
  x.fillStyle = "rgba(0,0,0,.2)";
  for (let i = 0; i < 512; i += 4) x.fillRect(i, 0, 1, 64);
  const t = tex(c, 10, 1);
  TEX.set("stripeTex", t);
  return t;
}

function floorTextTexture(text, sub = "", color = "#d8a22b", align = "left") {
  const c = canvas(1024, 256);
  const x = c.getContext("2d");
  x.clearRect(0, 0, 1024, 256);
  x.fillStyle = color;
  x.globalAlpha = 0.72;
  x.font = "800 128px Bahnschrift, Arial, sans-serif";
  x.textAlign = align;
  x.fillText(text, align === "center" ? 512 : 24, 148);
  x.globalAlpha = 0.45;
  x.font = "600 40px Consolas, monospace";
  x.fillText(sub, align === "center" ? 512 : 28, 208);
  x.globalAlpha = 1;
  return tex(c);
}

function signTexture(title, sub, accent = "#f2b544", brand = "HELIOS SYSTEMS") {
  const key = "sign" + title + sub;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(1024, 320);
  const x = c.getContext("2d");
  x.fillStyle = "#0a0f14"; x.fillRect(0, 0, 1024, 320);
  x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 4; x.strokeRect(6, 6, 1012, 308);
  x.fillStyle = accent; x.fillRect(24, 24, 8, 272);
  x.fillStyle = "#e9f0f7";
  x.font = "800 94px Bahnschrift, Arial, sans-serif";
  x.fillText(title, 60, 128);
  x.fillStyle = accent;
  x.font = "600 34px Consolas, monospace";
  x.fillText(sub, 62, 188);
  x.fillStyle = "rgba(210,224,238,.4)";
  x.font = "500 24px Consolas, monospace";
  x.fillText(brand, 62, 264);
  // rivets
  for (let i = 0; i < 6; i++) {
    x.fillStyle = "rgba(255,255,255,.14)";
    x.beginPath(); x.arc(56 + i * 180, 292, 5, 0, Math.PI * 2); x.fill();
  }
  const t = tex(c);
  TEX.set(key, t);
  return t;
}

function heroSignTexture() {
  if (TEX.has("hero")) return TEX.get("hero");
  const c = canvas(2048, 512);
  const x = c.getContext("2d");
  x.fillStyle = "#080c11"; x.fillRect(0, 0, 2048, 512);
  // glow
  const g = x.createRadialGradient(600, 250, 20, 600, 250, 700);
  g.addColorStop(0, "rgba(214,160,43,.12)");
  g.addColorStop(1, "rgba(214,160,43,0)");
  x.fillStyle = g; x.fillRect(0, 0, 2048, 512);
  x.fillStyle = "#f2f6fa";
  x.font = "800 190px Bahnschrift, Arial, sans-serif";
  x.letterSpacing = "26px";
  x.fillText("HELIOS", 96, 250);
  x.fillStyle = "#d8a22b";
  x.fillRect(96, 300, 380, 6);
  x.font = "600 40px Consolas, monospace";
  x.fillStyle = "rgba(220,233,245,.75)";
  x.fillText("NEXUS CAMPUS  //  HALL 01", 100, 372);
  x.fillStyle = "rgba(200,220,240,.22)";
  x.font = "500 26px Consolas, monospace";
  x.fillText("AUTONOMOUS COMPUTE · 24/7", 104, 428);
  // right-side hall number
  x.textAlign = "right";
  x.fillStyle = "rgba(216,162,43,.16)";
  x.font = "800 300px Bahnschrift, Arial, sans-serif";
  x.fillText("01", 1940, 330);
  const t = tex(c);
  TEX.set("hero", t);
  return t;
}

function skylineTexture() {
  if (TEX.has("sky")) return TEX.get("sky");
  const c = canvas(1600, 900);
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 900);
  g.addColorStop(0, "#03050c");
  g.addColorStop(0.45, "#081526");
  g.addColorStop(0.72, "#0e2236");
  g.addColorStop(1, "#132b40");
  x.fillStyle = g; x.fillRect(0, 0, 1600, 900);
  // stars
  for (let i = 0; i < 180; i++) {
    x.fillStyle = `rgba(210,230,255,${Math.random() * 0.5 + 0.08})`;
    x.fillRect(Math.random() * 1600, Math.random() * 430, Math.random() * 2 + 1, Math.random() * 2 + 1);
  }
  // moon
  const mg = x.createRadialGradient(1230, 160, 5, 1230, 160, 150);
  mg.addColorStop(0, "rgba(220,236,255,.9)");
  mg.addColorStop(0.16, "rgba(210,230,255,.85)");
  mg.addColorStop(0.2, "rgba(180,215,255,.25)");
  mg.addColorStop(1, "rgba(140,190,255,0)");
  x.fillStyle = mg; x.beginPath(); x.arc(1230, 160, 150, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#e6f0ff"; x.beginPath(); x.arc(1230, 160, 34, 0, Math.PI * 2); x.fill();
  // clouds
  for (let i = 0; i < 8; i++) {
    const cg = x.createRadialGradient(Math.random() * 1600, 300 + Math.random() * 150, 5, 0, 0, 0);
    const cx = Math.random() * 1600, cy = 260 + Math.random() * 180;
    const rg = x.createRadialGradient(cx, cy, 5, cx, cy, 180);
    rg.addColorStop(0, "rgba(60,90,120,.16)");
    rg.addColorStop(1, "rgba(60,90,120,0)");
    x.fillStyle = rg;
    x.save(); x.translate(cx, cy); x.scale(2.6, 0.55);
    x.beginPath(); x.arc(0, 0, 180, 0, Math.PI * 2); x.fill(); x.restore();
  }
  // skyline
  let start = -40;
  while (start < 1640) {
    const w = 50 + Math.random() * 110;
    const h = 120 + Math.random() * 340;
    x.fillStyle = "#050a10";
    x.fillRect(start, 900 - h - 100, w, h + 100);
    // lit windows
    for (let wy = 900 - h - 80; wy < 880; wy += 18) {
      for (let wx = start + 10; wx < start + w - 10; wx += 16) {
        if (Math.random() < 0.18) {
          x.fillStyle = Math.random() < 0.7 ? "rgba(242,200,120,.45)" : "rgba(120,190,240,.4)";
          x.fillRect(wx, wy, 5, 7);
        }
      }
    }
    // antenna
    if (Math.random() < 0.18) {
      x.fillStyle = "#050a10";
      x.fillRect(start + w / 2, 900 - h - 160, 4, 60);
      x.fillStyle = "rgba(255,70,50,.6)";
      x.fillRect(start + w / 2, 900 - h - 160, 4, 4);
    }
    start += w + 6 + Math.random() * 20;
  }
  // horizon haze
  const hz = x.createLinearGradient(0, 640, 0, 900);
  hz.addColorStop(0, "rgba(20,50,75,0)");
  hz.addColorStop(1, "rgba(22,50,72,.55)");
  x.fillStyle = hz; x.fillRect(0, 640, 1600, 260);
  const t = tex(c);
  TEX.set("sky", t);
  return t;
}

function displayTexture() {
  if (TEX.has("display")) return TEX.get("display");
  const c = canvas(512, 256);
  const x = c.getContext("2d");
  x.fillStyle = "#050a0d"; x.fillRect(0, 0, 512, 256);
  x.strokeStyle = "rgba(120,200,220,.25)"; x.lineWidth = 2;
  x.strokeRect(8, 8, 496, 240);
  x.fillStyle = "#4fd8ef";
  x.font = "700 22px Consolas, monospace";
  x.fillText("HALL 01 // TELEMETRY", 24, 42);
  x.fillStyle = "#63e6a0";
  x.font = "700 38px Consolas, monospace";
  x.fillText("22.4 °C", 24, 96);
  x.fillStyle = "rgba(180,205,225,.7)";
  x.font = "500 18px Consolas, monospace";
  x.fillText("POWER   0.0 kW", 24, 136);
  x.fillText("COOLING 0.0 kW", 24, 164);
  x.fillText("RACKS   00", 24, 192);
  x.fillStyle = "#f2b544";
  x.fillText("NIGHT SHIFT", 24, 228);
  x.fillStyle = "#63e6a0";
  x.beginPath(); x.arc(470, 44, 6, 0, Math.PI * 2); x.fill();
  x.font = "500 13px Consolas, monospace";
  x.fillText("LIVE", 440, 72);
  const t = tex(c);
  TEX.set("display", t);
  return t;
}

function monitorTexture(kind = "a") {
  const key = "mon" + kind;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(512, 320);
  const x = c.getContext("2d");
  x.fillStyle = kind === "a" ? "#061018" : "#08120d";
  x.fillRect(0, 0, 512, 320);
  const accent = kind === "a" ? "#4fd8ef" : "#63e6a0";
  x.strokeStyle = "rgba(100,180,220,.12)";
  for (let i = 0; i < 512; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 320); x.stroke(); }
  for (let i = 0; i < 320; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
  x.fillStyle = accent;
  x.font = "700 18px Consolas, monospace";
  x.fillText(kind === "a" ? "FACILITY // OPS" : "THERMAL // LOOP", 20, 34);
  x.strokeStyle = accent; x.lineWidth = 2;
  x.beginPath();
  for (let i = 0; i < 34; i++) {
    const px = 20 + i * 14;
    const py = 160 + Math.sin(i * 0.55 + (kind === "a" ? 0 : 2)) * 34 - i * 1.5;
    i ? x.lineTo(px, py) : x.moveTo(px, py);
  }
  x.stroke();
  x.fillStyle = "rgba(190,215,235,.65)";
  x.font = "500 14px Consolas, monospace";
  for (let i = 0; i < 4; i++) x.fillText(["PWR 12.4 kW", "FLOW 17.5 L/m", "TEMP 22.4 C", "UPTIME 99.99%"][i], 20, 230 + i * 22);
  x.fillStyle = "rgba(255,255,255,.03)";
  for (let i = 0; i < 320; i += 3) x.fillRect(0, i, 512, 1);
  const t = tex(c);
  TEX.set(key, t);
  return t;
}

/* ── helpers ───────────────────────────────────────────────── */
function box(w, h, d, mat, x, y, z, parent, cast = true, recv = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = recv;
  parent.add(m);
  return m;
}
function round(w, h, d, mat, x, y, z, parent, r = 0.05) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cyl(rt, rb, h, mat, x, y, z, parent, rx = 0, rz = 0, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx; m.rotation.z = rz;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function plane(w, h, mat, x, y, z, parent, rx = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx; m.rotation.y = ry;
  parent.add(m);
  return m;
}
function screenPlane(w, h, texture, x, y, z, parent, ry = 0) {
  const mat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  return plane(w, h, mat, x, y, z, parent, 0, ry);
}

function crate(parent, x, z, s = 1, rot = 0, color = M.wood) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  parent.add(g);
  const w = 0.85 * s, h = 0.7 * s, d = 0.85 * s;
  round(w, h, d, color, 0, h / 2 + 0.02, 0, g, 0.02);
  box(w + 0.02, 0.05, 0.08, M.steelDark, 0, h * 0.72, 0, g);
  box(w + 0.02, 0.05, 0.08, M.steelDark, 0, h * 0.32, 0, g);
  const tape = new THREE.MeshStandardMaterial({ color: 0xb8a078, roughness: 0.75 });
  box(0.12, 0.72 * s, d + 0.02, tape, 0, h / 2 + 0.02, 0, g);
  const label = new THREE.MeshBasicMaterial({ map: signTexture("FRAGILE", "HALL 01 · RACKS", "#d8a22b", "HANDLE WITH CARE"), toneMapped: false });
  plane(0.42, 0.13, label, 0, h * 0.62, d / 2 + 0.011, g);
  return g;
}

function pallet(parent, x, z, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  parent.add(g);
  for (let i = 0; i < 5; i++) box(1.15, 0.035, 0.16, M.wood, 0, 0.12, -0.42 + i * 0.21, g);
  for (let i = 0; i < 3; i++) box(1.1, 0.1, 0.1, M.wood, 0, 0.05, -0.42 + i * 0.42, g);
  // boxes
  round(1.0, 0.55, 0.85, std(0x7c6449, 0.05, 0.85), 0, 0.42, 0, g, 0.015);
  const tape = new THREE.MeshStandardMaterial({ color: 0xbfae8b, roughness: 0.8 });
  box(0.1, 0.56, 0.86, tape, 0, 0.42, 0, g);
  return g;
}

function cabling(parent, x1, y1, z1, x2, y2, z2, radius = 0.03) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x1, y1, z1),
    new THREE.Vector3((x1 + x2) / 2, Math.max(y1, y2) + 0.15, (z1 + z2) / 2),
    new THREE.Vector3(x2, y2, z2),
  ]);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 5, false), M.black);
  m.castShadow = false;
  parent.add(m);
  return m;
}

/* ── world ─────────────────────────────────────────────────── */
export function createWorld(scene) {
  const world = new THREE.Group();
  scene.add(world);
  const colliders = [];
  const updaters = [];
  const refs = {};

  const HALL_W = 36, HALL_D = 28, HALL_H = 6.4;

  /* floor */
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTexture(), color: 0xffffff, metalness: 0.1, roughness: 0.57,
  });
  const floor = plane(HALL_W, HALL_D, floorMat, 0, 0, 0, world, -Math.PI / 2);
  floor.receiveShadow = true;

  // painted perimeter hazard band
  const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.6, metalness: 0.1 });
  for (const z of [-HALL_D / 2 + 0.55, HALL_D / 2 - 0.55]) {
    plane(HALL_W - 1, 0.26, stripeMat, 0, 0.012, z, world, -Math.PI / 2);
  }
  for (const x of [-HALL_W / 2 + 0.55, HALL_W / 2 - 0.55]) {
    plane(0.26, HALL_D - 1, stripeMat, x, 0.012, 0, world, -Math.PI / 2, Math.PI / 2);
  }

  // buildable zone border (dashed)
  const borderPts = [];
  const bx0 = GRID.minX, bx1 = GRID.maxX + 1, bz0 = GRID.minZ, bz1 = GRID.maxZ + 1;
  borderPts.push(new THREE.Vector3(bx0, 0.018, bz0), new THREE.Vector3(bx1, 0.018, bz0));
  borderPts.push(new THREE.Vector3(bx1, 0.018, bz0), new THREE.Vector3(bx1, 0.018, bz1));
  borderPts.push(new THREE.Vector3(bx1, 0.018, bz1), new THREE.Vector3(bx0, 0.018, bz1));
  borderPts.push(new THREE.Vector3(bx0, 0.018, bz1), new THREE.Vector3(bx0, 0.018, bz0));
  const border = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(borderPts),
    new THREE.LineDashedMaterial({ color: 0xd8a22b, dashSize: 0.36, gapSize: 0.28, transparent: true, opacity: 0.55 }),
  );
  border.computeLineDistances();
  world.add(border);

  // build grid
  const gridPts = [];
  for (let x = GRID.minX; x <= GRID.maxX + 1; x++) {
    gridPts.push(new THREE.Vector3(x, 0.008, GRID.minZ), new THREE.Vector3(x, 0.008, GRID.maxZ + 1));
  }
  for (let z = GRID.minZ; z <= GRID.maxZ + 1; z++) {
    gridPts.push(new THREE.Vector3(GRID.minX, 0.008, z), new THREE.Vector3(GRID.maxX + 1, 0.008, z));
  }
  const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPts);
  const gridMat = new THREE.LineBasicMaterial({ color: 0x3f748c, transparent: true, opacity: 0.045 });
  const grid = new THREE.LineSegments(gridGeo, gridMat);
  world.add(grid);

  // corner brackets on the build zone
  const markMat = new THREE.MeshBasicMaterial({ color: 0xd8a22b, transparent: true, opacity: 0.5 });
  for (const [x, z] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]]) {
    plane(0.9, 0.06, markMat, x, 0.02, z, world, -Math.PI / 2);
    plane(0.06, 0.9, markMat, x, 0.02, z, world, -Math.PI / 2);
  }

  // Live site boundary: the leased build floor can change when the company
  // relocates. The physical hall stays; this line marks the active grid.
  const zoneGroup = new THREE.Group();
  world.add(zoneGroup);
  const zoneMat = new THREE.LineDashedMaterial({
    color: 0x5fd8ff, dashSize: 0.42, gapSize: 0.24, transparent: true, opacity: 0.72,
  });
  world.setBuildBounds = (b) => {
    for (const child of [...zoneGroup.children]) {
      zoneGroup.remove(child);
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    }
    const x0 = b.minX, x1 = b.maxX + 1, z0 = b.minZ, z1 = b.maxZ + 1;
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x0, 0.024, z0), new THREE.Vector3(x1, 0.024, z0),
        new THREE.Vector3(x1, 0.024, z1), new THREE.Vector3(x0, 0.024, z1),
      ]),
      zoneMat,
    );
    line.computeLineDistances();
    zoneGroup.add(line);
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0.5, depthWrite: false });
    for (const [x, z, w, d] of [[x0, z0, 1.2, 0.06], [x0, z0, 0.06, 1.2], [x1, z0, 1.2, 0.06], [x1, z0, 0.06, 1.2], [x0, z1, 1.2, 0.06], [x0, z1, 0.06, 1.2], [x1, z1, 1.2, 0.06], [x1, z1, 0.06, 1.2]]) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tickMat);
      tick.rotation.x = -Math.PI / 2;
      tick.position.set(x + (w > d ? 0.6 : 0), 0.026, z + (d > w ? 0.6 : 0));
      zoneGroup.add(tick);
    }
    // A small label at the south edge shows the active grid footprint.
    const label = new THREE.Sprite(new THREE.SpriteMaterial({
      map: floorTextTexture(`GRID ${x1 - x0} × ${z1 - z0} M`, "", "#5fd8ff", "center"),
      transparent: true, opacity: 0.42, depthWrite: false,
    }));
    label.scale.set(4.6, 1.15, 1);
    label.position.set((x0 + x1) / 2, 0.12, z1 + 0.45);
    zoneGroup.add(label);
  };

  // floor paint
  const addFloorText = (text, sub, x, z, w, color = "#d8a22b", ry = 0) => {
    const mat = new THREE.MeshBasicMaterial({
      map: floorTextTexture(text, sub, color), transparent: true, opacity: 0.44, depthWrite: false,
    });
    const p = plane(w, w * 0.25, mat, x, 0.016, z, world, -Math.PI / 2, ry);
    return p;
  };
  addFloorText("HALL 01", "HELIOS SYSTEMS · NEXUS CAMPUS", -13.4, 11.4, 5.2);
  addFloorText("A1", "COMPUTE", -15.2, -8.2, 1.7, "#4fc3f7");
  addFloorText("A2", "COMPUTE", -15.2, 0.2, 1.7, "#4fc3f7");
  addFloorText("B1", "POWER & COOLING", 12.6, -8.2, 3.4, "#d8a22b");
  addFloorText("KEEP CLEAR", "FIRE LANE", 0, 11.8, 3.2, "#e0524a", Math.PI);
  // arrows
  for (let i = 0; i < 3; i++) {
    const c = canvas(256, 128);
    const cx = c.getContext("2d");
    cx.fillStyle = "rgba(216,162,43,.7)";
    for (let k = 0; k < 2; k++) {
      cx.beginPath();
      const ox = 20 + k * 90;
      cx.moveTo(ox, 28); cx.lineTo(ox + 60, 64); cx.lineTo(ox, 100);
      cx.lineTo(ox + 24, 100); cx.lineTo(ox + 84, 64); cx.lineTo(ox + 24, 28);
      cx.closePath(); cx.fill();
    }
    const texA = new THREE.CanvasTexture(c);
    texA.colorSpace = THREE.SRGBColorSpace;
    plane(1.2, 0.6, new THREE.MeshBasicMaterial({ map: texA, transparent: true, opacity: 0.4, depthWrite: false }),
      5.5, 0.017, 4 + i * 1.5, world, -Math.PI / 2, Math.PI);
  }

  /* walls */
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTexture(), color: 0xffffff, metalness: 0.16, roughness: 0.7,
  });
  const addWall = (w, h, d, x, y, z) => {
    const m = box(w, h, d, wallMat, x, y, z, world, false, true);
    return m;
  };
  addWall(HALL_W, HALL_H, 0.4, 0, HALL_H / 2, -HALL_D / 2);
  addWall(HALL_W, HALL_H, 0.4, 0, HALL_H / 2, HALL_D / 2);
  addWall(0.4, HALL_H, HALL_D, -HALL_W / 2, HALL_H / 2, 0);
  // east wall has a doorway? solid
  addWall(0.4, HALL_H, HALL_D, HALL_W / 2, HALL_H / 2, 0);
  // skirt hazard bands
  for (const z of [-HALL_D / 2 + 0.22, HALL_D / 2 - 0.22]) {
    plane(HALL_W - 0.4, 0.6, stripeMat, 0, 0.3, z + (z < 0 ? 0.21 : -0.21), world, 0, z < 0 ? 0 : Math.PI);
  }
  for (const x of [-HALL_W / 2 + 0.22, HALL_W / 2 - 0.22]) {
    plane(0.6, HALL_D - 0.4, stripeMat, x + (x < 0 ? 0.21 : -0.21), 0.3, 0, world, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  // wall ribs / columns
  for (let i = 0; i <= 8; i++) {
    const x = -HALL_W / 2 + i * 4.5;
    if (x > -17.5 && x < 17.5) {
      box(0.28, HALL_H, 0.34, M.steelDark, x, HALL_H / 2, HALL_D / 2 - 0.28, world, true, false);
    }
  }
  for (const x of [-17.6, 17.6]) {
    for (const z of [-13.6, -4.5, 4.5, 13.6]) {
      const col = box(0.7, HALL_H, 0.7, M.concrete, x, HALL_H / 2, z, world, true, true);
      box(0.76, 0.7, 0.76, stripeMat, x, 0.36, z, world, false, false);
      box(0.72, 0.08, 0.72, M.steelDark, x, HALL_H - 0.2, z, world, false, false);
    }
  }

  // north wall hero sign
  const heroMat = new THREE.MeshStandardMaterial({
    map: heroSignTexture(), emissiveMap: heroSignTexture(), emissive: 0xffffff,
    emissiveIntensity: 0.42, roughness: 0.55, metalness: 0.1,
  });
  box(10.0, 2.8, 0.08, M.steelDark, -4.8, 4.55, -HALL_D / 2 + 0.22, world, false);
  plane(9.6, 2.4, heroMat, -4.8, 4.55, -HALL_D / 2 + 0.28, world);
  // outer frame accent
  for (const dx of [-5.05, 5.05]) box(0.05, 2.8, 0.1, M.emissiveAmber, -4.8 + dx, 4.55, -HALL_D / 2 + 0.29, world, false);

  // north wall telemetry screen
  const displayMat = new THREE.MeshBasicMaterial({ map: displayTexture(), toneMapped: false });
  box(2.5, 1.35, 0.12, M.black, 8.6, 3.9, -HALL_D / 2 + 0.22, world, false);
  const display = plane(2.3, 1.15, displayMat, 8.6, 3.9, -HALL_D / 2 + 0.29, world);
  refs.display = displayMat;
  refs.displayTex = displayMat.map;

  // north wall rack-zone signage
  const hallSignMat = new THREE.MeshStandardMaterial({
    map: signTexture("COMPUTE HALL", "ZONE A · COLD AISLE", "#4fc3f7", "HELIOS SYSTEMS"),
    emissiveMap: signTexture("COMPUTE HALL", "ZONE A · COLD AISLE", "#4fc3f7", "HELIOS SYSTEMS"),
    emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.6,
  });
  box(3.7, 1.3, 0.08, M.steelDark, -12.6, 3.4, -HALL_D / 2 + 0.22, world, false);
  plane(3.5, 1.1, hallSignMat, -12.6, 3.4, -HALL_D / 2 + 0.27, world);

  // clock
  const clockC = canvas(256, 256);
  const cx = clockC.getContext("2d");
  cx.fillStyle = "#0a0f14"; cx.beginPath(); cx.arc(128, 128, 120, 0, Math.PI * 2); cx.fill();
  cx.strokeStyle = "#3b454f"; cx.lineWidth = 6; cx.stroke();
  cx.strokeStyle = "rgba(220,235,250,.7)"; cx.lineWidth = 3;
  cx.font = "600 20px Consolas, monospace"; cx.fillStyle = "rgba(220,235,250,.8)"; cx.textAlign = "center";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    cx.fillText(String(i === 0 ? 12 : i), 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92 + 7);
  }
  const clockTex = new THREE.CanvasTexture(clockC);
  clockTex.colorSpace = THREE.SRGBColorSpace;
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false });
  const clock = plane(0.72, 0.72, clockMat, 16.4, 3.5, -HALL_D / 2 + 0.29, world);
  const hourHand = box(0.02, 0.18, 0.01, M.white, 0, 0, 0.012, clock, false);
  const minHand = box(0.015, 0.27, 0.01, M.white, 0, 0, 0.014, clock, false);
  hourHand.geometry.translate(0, 0.09, 0);
  minHand.geometry.translate(0, 0.135, 0);
  refs.hourHand = hourHand; refs.minHand = minHand; refs.clock = clock;

  /* windows on the west wall */
  const sky = new THREE.MeshBasicMaterial({ map: skylineTexture(), toneMapped: false });
  // wall segments around window band: windows from z -8..8, y 2.1..5.3
  // The west wall base wall already exists; cut illusion with dark recess panels and bright glass in front.
  const windowCount = 4;
  const winW = 3.7, gap = 0.35;
  const totalW = windowCount * winW + (windowCount - 1) * gap;
  for (let i = 0; i < windowCount; i++) {
    const z = -totalW / 2 + winW / 2 + i * (winW + gap);
    const g = new THREE.Group();
    g.position.set(-HALL_W / 2 + 0.22, 3.7, z);
    g.rotation.y = Math.PI / 2;
    world.add(g);
    // dark backing in front of the wall
    box(winW, 3.2, 0.06, M.black, 0, 0, 0.0, g, false);
    // night view
    plane(winW - 0.14, 3.06, sky, 0, 0, 0.045, g).castShadow = false;
    // glass
    const gp = plane(winW - 0.08, 3.12, M.glass, 0, 0, 0.075, g);
    gp.castShadow = false;
    // frame
    box(winW + 0.12, 0.12, 0.16, M.steelDark, 0, 1.62, 0.09, g);
    box(winW + 0.12, 0.12, 0.16, M.steelDark, 0, -1.62, 0.09, g);
    box(0.1, 3.3, 0.16, M.steelDark, -winW / 2, 0, 0.09, g);
    box(0.1, 3.3, 0.16, M.steelDark, winW / 2, 0, 0.09, g);
    // mullions
    for (let m = 1; m < 3; m++) box(0.05, 3.1, 0.1, M.steelDark, -winW / 2 + (winW / 3) * m, 0, 0.11, g, false);
    box(winW, 0.05, 0.1, M.steelDark, 0, 0.3, 0.11, g, false);
    // sill
    box(winW + 0.2, 0.1, 0.28, M.steel, 0, -1.7, 0.15, g);
  }
  // window wall background glow
  const windowGlow = new THREE.PointLight(0x7aa7d8, 26, 24, 2);
  windowGlow.position.set(-14, 4.2, 0);
  world.add(windowGlow);

  /* entrance door on south wall */
  const doorX = -8.4;
  box(4.6, 4.5, 0.18, M.steelDark, doorX, 2.25, HALL_D / 2 - 0.23, world, false);
  // ribs on roller door
  for (let i = 0; i < 15; i++) {
    box(4.3, 0.045, 0.06, std(0x454f59, 0.8, 0.4), doorX, 0.32 + i * 0.28, HALL_D / 2 - 0.32, world, false);
  }
  box(4.9, 0.28, 0.3, M.yellow, doorX, 4.62, HALL_D / 2 - 0.26, world, false);
  // door sign
  const exitMat = new THREE.MeshBasicMaterial({
    map: signTexture("EXIT", "HALL 01 · NEXUS", "#63e6a0", "EMERGENCY ROUTE"), toneMapped: false,
  });
  plane(1.1, 0.35, exitMat, doorX, 4.95, HALL_D / 2 - 0.05, world, 0, Math.PI);
  // wall control panel beside door
  box(0.7, 0.9, 0.12, M.steelDark, doorX + 2.9, 1.5, HALL_D / 2 - 0.26, world, false);
  screenPlane(0.5, 0.35, monitorTexture("a"), doorX + 2.9, 1.6, HALL_D / 2 - 0.33, world, Math.PI);
  // bollards
  for (const x of [doorX - 2.9, doorX + 2.9]) {
    cyl(0.09, 0.11, 1.0, M.yellow, x, 0.5, HALL_D / 2 - 1.1, world);
    box(0.24, 0.04, 0.24, M.steelDark, x, 1.0, HALL_D / 2 - 1.1, world, false);
  }

  /* ceiling */
  const ceiling = plane(HALL_W, HALL_D, std(0x0a0e12, 0.2, 0.85), 0, HALL_H, 0, world, Math.PI / 2);
  ceiling.receiveShadow = true;
  // beams
  for (let i = 0; i <= 6; i++) {
    const z = -HALL_D / 2 + i * (HALL_D / 6);
    box(HALL_W, 0.32, 0.26, M.steelDark, 0, HALL_H - 0.18, z, world, false, false);
  }
  for (const x of [-9, 0, 9]) {
    box(0.22, 0.26, HALL_D, M.steelDark, x, HALL_H - 0.4, 0, world, false, false);
  }
  // cable trays
  for (const z of [-5.4, 1.2, 7.2]) {
    const y = 4.82;
    box(HALL_W - 2, 0.1, 0.82, M.steelDark, 0, y, z, world, false);
    box(HALL_W - 2, 0.19, 0.05, M.steel, 0, y + 0.1, z - 0.42, world, false);
    box(HALL_W - 2, 0.19, 0.05, M.steel, 0, y + 0.1, z + 0.42, world, false);
    for (let i = -2; i <= 2; i++) {
      cyl(0.018, 0.018, HALL_W - 4, std(i % 2 ? 0x1b2127 : 0x232c34, 0.2, 0.8), 0, y + 0.09, z + i * 0.15, world, 0, Math.PI / 2, 8).castShadow = false;
    }
    // hangers
    for (let x = -16; x <= 16; x += 8) {
      box(0.04, 1.4, 0.04, M.steelDark, x, y + 0.8, z, world, false);
    }
  }
  // HVAC duct
  const duct = round(HALL_W - 8, 0.8, 1.6, std(0x5b656d, 0.7, 0.35), 0, 5.55, -10.5, world, 0.06);
  duct.castShadow = true;
  for (let x = -12; x <= 12; x += 4) {
    box(0.1, 1.1, 0.1, M.steelDark, x, 5.9, -10.5, world, false);
    cyl(0.16, 0.16, 0.08, M.steelDark, x, 5.12, -10.5, world, 0, 0, 12);
  }
  // sprinkler pipes
  for (const z of [-12.8, 12.8]) {
    cyl(0.07, 0.07, HALL_W - 2, M.red, 0, 5.55, z, world, 0, Math.PI / 2, 12).castShadow = false;
    for (let x = -15; x <= 15; x += 3) {
      box(0.02, 0.22, 0.02, M.red, x, 5.4, z, world, false);
      cyl(0.035, 0.05, 0.08, M.steel, x, 5.28, z, world, 0, 0, 8).castShadow = false;
    }
  }

  /* lights */
  const hemi = new THREE.HemisphereLight(0x9bb6d6, 0x161c22, 0.64);
  world.add(hemi);
  const moon = new THREE.DirectionalLight(0xa8c8f0, 0.72);
  moon.position.set(-22, 12, 6);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -22;
  moon.shadow.camera.right = 22;
  moon.shadow.camera.top = 18;
  moon.shadow.camera.bottom = -18;
  moon.shadow.camera.near = 1;
  moon.shadow.camera.far = 60;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.03;
  world.add(moon);
  world.add(moon.target);
  moon.target.position.set(0, 0, 0);

  const key = new THREE.DirectionalLight(0xffdcae, 1.22);
  key.position.set(10, 16, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -20;
  key.shadow.camera.right = 20;
  key.shadow.camera.top = 18;
  key.shadow.camera.bottom = -18;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 50;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  world.add(key);

  const fixtures = [];
  const fixturePositions = [
    [-10, 4.55, -4], [0, 4.55, -4], [10, 4.55, -4],
    [-10, 4.55, 5], [0, 4.55, 5], [10, 4.55, 5],
  ];
  for (let i = 0; i < fixturePositions.length; i++) {
    const [x, y, z] = fixturePositions[i];
    const g = new THREE.Group();
    g.position.set(x, y, z);
    world.add(g);
    // slim industrial housing with a recessed lens
    box(2.55, 0.088, 0.38, M.steelDark, 0, 0, 0, g, false);
    box(2.45, 0.045, 0.28, M.black, 0, -0.045, 0, g, false);
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x0c0b08, emissive: i % 2 ? 0xffdfb8 : 0xffd096, emissiveIntensity: 1.05,
    });
    plane(2.3, 0.16, glowMat, 0, -0.058, 0, g, Math.PI / 2);
    // tiny end caps
    box(0.035, 0.11, 0.4, M.yellow, -1.28, 0, 0, g, false);
    box(0.035, 0.11, 0.4, M.yellow, 1.28, 0, 0, g, false);
    // hanging rods
    box(0.03, 1.75, 0.03, M.steelDark, -0.8, 0.88, 0, g, false);
    box(0.03, 1.75, 0.03, M.steelDark, 0.8, 0.88, 0, g, false);
    fixtures.push(glowMat);
    if (i === 0 || i === 2 || i === 4 || i === 5) {
      const pl = new THREE.PointLight(0xffd6a1, 18, 16, 2);
      pl.position.set(x, y - 0.45, z);
      world.add(pl);
    }
  }
  // cool fill lights
  const fill1 = new THREE.PointLight(0x4f8fc4, 10, 18, 2);
  fill1.position.set(-14, 3.2, 6);
  world.add(fill1);
  const fill2 = new THREE.PointLight(0x4f8fc4, 6, 16, 2);
  fill2.position.set(14, 3.5, -6);
  world.add(fill2);

  /* dust */
  const dustCount = 300;
  const dustGeo = new THREE.BufferGeometry();
  const positions = new Float32Array(dustCount * 3);
  const speeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 34;
    positions[i * 3 + 1] = Math.random() * 5.4 + 0.3;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    speeds[i] = Math.random() * 0.06 + 0.01;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffe3b8, size: 0.017, transparent: true, opacity: 0.18,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  world.add(dust);
  refs.dust = dust;
  refs.dustSpeeds = speeds;

  /* props outside the build zone */
  crate(world, -14.6, 11.2, 1.1, 0.1);
  crate(world, -13.6, 12.0, 0.9, -0.2);
  crate(world, -15.3, 12.2, 0.8, 0.35);
  pallet(world, -16.1, 10.1, 0.2);
  colliders.push({ minX: -16.8, maxX: -12.6, minZ: 9.4, maxZ: 13.2 });

  // rolling cart
  const cart = new THREE.Group();
  cart.position.set(5.6, 0, 11.3);
  world.add(cart);
  box(1.35, 0.07, 0.72, M.steelDark, 0, 0.28, 0, cart);
  for (const [x, z] of [[-0.55, -0.27], [0.55, -0.27], [-0.55, 0.27], [0.55, 0.27]]) {
    cyl(0.055, 0.055, 0.09, M.rubber, x, 0.06, z, cart, Math.PI / 2, 0, 12);
  }
  box(1.2, 0.7, 0.6, std(0x8a6b4f, 0.05, 0.9), 0, 0.66, 0, cart);
  box(1.22, 0.06, 0.62, M.steelDark, 0, 0.35, 0, cart);
  box(0.03, 0.55, 0.03, M.steel, -0.62, 0.95, 0.3, cart);
  box(0.03, 0.55, 0.03, M.steel, 0.62, 0.95, 0.3, cart);
  box(1.3, 0.03, 0.03, M.steel, 0, 1.22, 0.3, cart);
  colliders.push({ minX: 4.7, maxX: 6.5, minZ: 10.7, maxZ: 12.0 });

  // ops desk
  const desk = new THREE.Group();
  desk.position.set(11.2, 0, 11.6);
  desk.rotation.y = Math.PI;
  world.add(desk);
  box(3.1, 0.08, 1.0, M.steelDark, 0, 0.82, 0, desk);
  box(3.0, 0.72, 0.9, std(0x2c343c, 0.3, 0.6), 0, 0.4, 0.02, desk);
  for (let i = 0; i < 3; i++) {
    box(0.94, 0.02, 0.8, M.darkPanel || M.black, -1.02 + i * 1.02, 0.88, 0, desk, false);
  }
  // monitors
  for (let i = 0; i < 3; i++) {
    const mx = -1.0 + i * 1.0;
    box(0.06, 0.34, 0.06, M.steelDark, mx, 1.02, -0.3, desk);
    box(0.78, 0.48, 0.04, M.black, mx, 1.35, -0.3, desk);
    screenPlane(0.7, 0.4, monitorTexture(i === 1 ? "b" : "a"), mx, 1.35, -0.275, desk);
    box(0.02, 0.07, 0.02, M.emissiveGreen, mx + 0.3, 1.14, -0.27, desk, false);
  }
  // keyboard + mug + papers
  box(0.55, 0.025, 0.18, M.black, 0, 0.88, 0.22, desk);
  cyl(0.055, 0.045, 0.11, M.white, 0.65, 0.92, 0.25, desk);
  box(0.3, 0.005, 0.22, std(0xd8d5ca, 0, 0.9), -0.4, 0.875, 0.25, desk, false);
  // chair
  const chair = new THREE.Group();
  chair.position.set(0, 0, 0.85);
  desk.add(chair);
  box(0.5, 0.08, 0.5, M.darkChair || M.black, 0, 0.5, 0, chair);
  box(0.5, 0.55, 0.08, M.black, 0, 0.82, 0.26, chair);
  cyl(0.03, 0.03, 0.45, M.steelDark, 0, 0.25, 0, chair);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    box(0.28, 0.04, 0.04, M.steelDark, Math.cos(a) * 0.16, 0.06, Math.sin(a) * 0.16, chair);
  }
  colliders.push({ minX: 9.2, maxX: 13.2, minZ: 10.6, maxZ: 13.3 });

  // coffee machine on side table
  const sideTable = new THREE.Group();
  sideTable.position.set(15.8, 0, 11.9);
  world.add(sideTable);
  box(1.1, 0.06, 0.6, M.steelDark, 0, 0.9, 0, sideTable);
  for (const [x, z] of [[-0.45, -0.2], [0.45, -0.2], [-0.45, 0.2], [0.45, 0.2]]) {
    box(0.05, 0.9, 0.05, M.steel, x, 0.45, z, sideTable);
  }
  round(0.52, 0.62, 0.48, M.black, 0, 1.24, 0, sideTable, 0.04);
  screenPlane(0.32, 0.2, monitorTexture("b"), 0, 1.32, 0.245, sideTable);
  cyl(0.035, 0.035, 0.06, M.steel, -0.12, 1.1, 0.2, sideTable);
  cyl(0.035, 0.035, 0.06, M.steel, 0.08, 1.1, 0.2, sideTable);
  const cup = cyl(0.05, 0.04, 0.1, M.white, -0.12, 1.03, 0.2, sideTable);
  colliders.push({ minX: 15.1, maxX: 16.5, minZ: 11.4, maxZ: 12.4 });

  // water cooler along the west wall
  const cooler = new THREE.Group();
  cooler.position.set(-17.15, 0, 4.4);
  world.add(cooler);
  box(0.42, 0.98, 0.42, M.white, 0, 0.49, 0, cooler);
  cyl(0.16, 0.16, 0.46, new THREE.MeshStandardMaterial({
    color: 0x3f8fb5, roughness: 0.2, transparent: true, opacity: 0.8, metalness: 0.1,
  }), 0, 1.25, 0, cooler);
  box(0.3, 0.1, 0.05, M.steelDark, 0, 0.72, 0.23, cooler);
  colliders.push({ minX: -17.5, maxX: -16.8, minZ: 4.0, maxZ: 4.8 });

  // fire extinguisher on a column
  cyl(0.11, 0.11, 0.5, M.red, -17.4, 1.2, -6.2, world);
  cyl(0.04, 0.04, 0.12, M.black, -17.4, 1.48, -6.2, world);
  box(0.16, 0.06, 0.02, M.emissiveRed, -17.4, 1.3, -6.02, world, false);
  // wall breaker cabinets on east wall
  for (let i = 0; i < 3; i++) {
    const z = -3.2 + i * 2.6;
    box(0.2, 1.7, 1.5, std(0x39424b, 0.6, 0.45), 17.55, 2.1, z, world, false);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        box(0.03, 0.16, 0.18, M.steelDark, 17.43, 1.55 + row * 0.34, z - 0.45 + col * 0.45, world, false);
        box(0.03, 0.04, 0.05, col === 0 && row === 0 ? M.emissiveGreen : M.black, 17.41, 1.55 + row * 0.34, z - 0.45 + col * 0.45, world, false);
      }
    }
    const cm = new THREE.MeshBasicMaterial({ map: signTexture("POWER", "400 V · DO NOT OPEN", "#f2b544", "ELECTRICAL"), toneMapped: false });
    plane(0.9, 0.28, cm, 17.42, 3.1, z, world, 0, -Math.PI / 2);
  }
  // pipe run on east wall with blue cool water
  cyl(0.1, 0.1, 12, M.steel, 17.6, 4.6, 2, world, Math.PI / 2, 0, 12).castShadow = false;
  cyl(0.09, 0.09, 10, std(0x2b6f86, 0.6, 0.4), 17.6, 4.25, 3, world, Math.PI / 2, 0, 12).castShadow = false;
  for (let z = -3; z <= 9; z += 3) {
    const valve = cyl(0.16, 0.16, 0.06, M.red, 17.6, 4.25, z, world, 0, Math.PI / 2, 12);
    valve.castShadow = false;
  }
  // wall ladders / tool cabinet
  const cab = new THREE.Group();
  cab.position.set(16.8, 0, -10.4);
  world.add(cab);
  box(0.9, 1.9, 0.55, std(0x4a5a48, 0.4, 0.6), 0, 0.95, 0, cab);
  for (let i = 0; i < 4; i++) {
    box(0.8, 0.02, 0.02, M.steelDark, 0, 0.4 + i * 0.38, 0.28, cab, false);
    box(0.2, 0.02, 0.02, M.steel, 0, 0.4 + i * 0.38, 0.3, cab, false);
  }
  colliders.push({ minX: 16.2, maxX: 17.6, minZ: -11.0, maxZ: -9.8 });

  // plant for some life
  const plant = new THREE.Group();
  plant.position.set(-16.6, 0, 8.4);
  world.add(plant);
  cyl(0.26, 0.2, 0.42, std(0x33302c, 0.2, 0.8), 0, 0.21, 0, plant);
  const leafMat = std(0x2c5f3f, 0.05, 0.75);
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), leafMat);
    leaf.scale.set(0.6, 1.6, 0.4);
    leaf.position.set(Math.cos(i * 2.1) * 0.18, 0.6 + Math.random() * 0.3, Math.sin(i * 2.1) * 0.18);
    leaf.rotation.z = Math.cos(i) * 0.7;
    plant.add(leaf);
  }
  colliders.push({ minX: -17.0, maxX: -16.2, minZ: 8.0, maxZ: 8.8 });

  // wall clock hands update
  updaters.push((t) => {
    const minutes = (2 * 60 + 14 + t / 60) % 720; // 02:14 start
    const minuteAngle = -((minutes % 60) / 60) * Math.PI * 2;
    const hourAngle = -(minutes / 720) * Math.PI * 2;
    refs.minHand.rotation.z = minuteAngle;
    refs.hourHand.rotation.z = hourAngle;
  });

  /* outside skyline silhouette blocks for parallax */
  const cityMat = new THREE.MeshBasicMaterial({ color: 0x050a10, fog: false });
  for (let i = 0; i < 12; i++) {
    const b = box(2 + Math.random() * 4, 5 + Math.random() * 14, 2 + Math.random() * 4, cityMat,
      -24 - Math.random() * 10, 2, -18 + i * 3.4, world, false, false);
    b.castShadow = false;
  }
  // moon glow sprite behind windows
  const moonTexC = canvas(128, 128);
  const mx = moonTexC.getContext("2d");
  const mg = mx.createRadialGradient(64, 64, 2, 64, 64, 64);
  mg.addColorStop(0, "rgba(230,242,255,1)");
  mg.addColorStop(0.18, "rgba(210,232,255,.8)");
  mg.addColorStop(1, "rgba(180,215,255,0)");
  mx.fillStyle = mg; mx.beginPath(); mx.arc(64, 64, 64, 0, Math.PI * 2); mx.fill();
  const moonSpr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(moonTexC), transparent: true, depthWrite: false, fog: false,
  }));
  moonSpr.position.set(-30, 7.2, 8);
  moonSpr.scale.set(3.4, 3.4, 1);
  world.add(moonSpr);

  /* floating status markers get added by the game */
  /* ambient dust drift */
  updaters.push((t, dt) => {
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < dustCount; i++) {
      arr[i * 3 + 1] += Math.sin(t * 0.2 + i) * 0.0006 + 0.0009;
      arr[i * 3] += Math.cos(t * 0.13 + i * 0.4) * 0.0009;
      if (arr[i * 3 + 1] > 5.7) arr[i * 3 + 1] = 0.2;
    }
    dustGeo.attributes.position.needsUpdate = true;
  });

  // flicker one fixture rarely
  updaters.push((t) => {
    const f = fixtures[2];
    if (f) {
      const v = Math.sin(t * 30) > 0.998 || Math.sin(t * 7.3) > 0.999 ? 0.7 : 2.4;
      f.emissiveIntensity = v;
    }
  });

  const buildModeGrid = (on) => {
    gridMat.opacity = on ? 0.3 : 0.045;
    border.material.opacity = on ? 0.9 : 0.42;
  };

  const updateDisplay = (stats) => {
    const c = refs.displayTex.image;
    const x = c.getContext("2d");
    x.fillStyle = "#050a0d"; x.fillRect(0, 0, 512, 256);
    x.strokeStyle = "rgba(120,200,220,.25)"; x.lineWidth = 2; x.strokeRect(8, 8, 496, 240);
    x.fillStyle = "#4fd8ef"; x.font = "700 22px Consolas, monospace"; x.fillText("HALL 01 // TELEMETRY", 24, 42);
    x.fillStyle = stats.temp > 40 ? "#ff6b5f" : "#63e6a0";
    x.font = "700 38px Consolas, monospace"; x.fillText(`${stats.temp.toFixed(1)} °C`, 24, 96);
    x.fillStyle = "rgba(180,205,225,.75)"; x.font = "500 18px Consolas, monospace";
    x.fillText(`POWER   ${stats.powerUse.toFixed(1)} / ${stats.powerCap.toFixed(1)} kW`, 24, 136);
    x.fillText(`COOLING ${(stats.coolUse.air + stats.coolUse.liquid).toFixed(1)} kW`, 24, 164);
    x.fillText(`RACKS   ${String(stats.onlineRacks).padStart(2, "0")} / ${String(stats.racks).padStart(2, "0")}`, 24, 192);
    x.fillStyle = "#f2b544"; x.fillText("NIGHT SHIFT", 24, 228);
    x.fillStyle = "#63e6a0"; x.beginPath(); x.arc(470, 44, 6, 0, Math.PI * 2); x.fill();
    x.font = "500 13px Consolas, monospace"; x.fillText("LIVE", 440, 72);
    refs.displayTex.needsUpdate = true;
  };

  const update = (t, dt) => {
    for (const fn of updaters) fn(t, dt);
  };

  return {
    world, colliders, update, updateDisplay, buildModeGrid, setBuildBounds: world.setBuildBounds,
    spawn: new THREE.Vector3(0, 1.7, 11.2),
    bounds: { x0: -17.5, x1: 17.5, z0: -13.5, z1: 13.5 },
    refs,
  };
}
