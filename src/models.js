import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ITEMS } from "./data.js";

/* ── palette ───────────────────────────────────────────────── */
const std = (color, metalness = 0.45, roughness = 0.5) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });

const MAT = {
  dark: std(0x141a21, 0.7, 0.36),
  dark2: std(0x0c1015, 0.5, 0.55),
  shell: std(0x1b222b, 0.6, 0.42),
  black: std(0x070a0e, 0.4, 0.62),
  steel: std(0x69737d, 0.92, 0.28),
  steelDark: std(0x333c45, 0.85, 0.35),
  white: std(0xd7dde2, 0.28, 0.48),
  offwhite: std(0xb8c1c8, 0.35, 0.5),
  gray: std(0x8b959d, 0.5, 0.45),
  yellow: std(0xd9a12b, 0.35, 0.45),
  yellowDark: std(0xa67918, 0.4, 0.5),
  orange: std(0xc26a2a, 0.4, 0.5),
  red: std(0xb33a32, 0.4, 0.48),
  rubber: std(0x0c0e10, 0.05, 0.9),
  glass: new THREE.MeshStandardMaterial({
    color: 0x8fb7d9, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.16, depthWrite: false,
  }),
  glassDark: new THREE.MeshStandardMaterial({
    color: 0x2a3a4a, metalness: 0.3, roughness: 0.12, transparent: true, opacity: 0.28, depthWrite: false,
  }),
  screen: new THREE.MeshBasicMaterial({ color: 0x0a1a26, toneMapped: false }),
  amberEm: new THREE.MeshStandardMaterial({ color: 0x2a1c05, emissive: 0xf2b544, emissiveIntensity: 1.8 }),
  greenEm: new THREE.MeshStandardMaterial({ color: 0x04140a, emissive: 0x63e6a0, emissiveIntensity: 1.6 }),
  blueEm: new THREE.MeshStandardMaterial({ color: 0x03101f, emissive: 0x4b9bff, emissiveIntensity: 1.7 }),
  cyanEm: new THREE.MeshStandardMaterial({ color: 0x032027, emissive: 0x4fd8ef, emissiveIntensity: 1.6 }),
  purpleEm: new THREE.MeshStandardMaterial({ color: 0x120722, emissive: 0xa77bff, emissiveIntensity: 1.6 }),
  redEm: new THREE.MeshStandardMaterial({ color: 0x1c0503, emissive: 0xff4b3a, emissiveIntensity: 1.5 }),
  whiteEm: new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xd8eaff, emissiveIntensity: 1.2 }),
  wood: std(0x3b2f24, 0.1, 0.75),
};

const TEX = new Map();

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

function toTexture(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  return t;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ── procedural face textures ──────────────────────────────── */
function rackFaceTexture(def) {
  const key = "rackface:" + def.id;
  if (TEX.has(key)) return TEX.get(key);
  const wide = def.id === "mainframe";
  const modular = def.id === "modular";
  const W = wide ? 1024 : 512;
  const H = wide ? 768 : 1024;
  const c = canvas(W, H);
  const x = c.getContext("2d");
  const accent = def.accent;

  // face plate
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, def.id === "mainframe" ? "#c8ced2" : "#0b1015");
  bg.addColorStop(0.55, def.id === "mainframe" ? "#b9c1c6" : "#0d1218");
  bg.addColorStop(1, def.id === "mainframe" ? "#9aa4aa" : "#070a0e");
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);

  // side rails
  x.fillStyle = def.id === "mainframe" ? "#8f989e" : "#1a2128";
  x.fillRect(0, 0, 18, H);
  x.fillRect(W - 18, 0, 18, H);
  for (let y = 30; y < H; y += 74) {
    x.fillStyle = "rgba(255,255,255,.18)";
    x.beginPath(); x.arc(9, y, 2.2, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(W - 9, y, 2.2, 0, Math.PI * 2); x.fill();
  }

  // top accent band
  x.fillStyle = accent;
  x.fillRect(18, 0, W - 36, 5);
  x.fillStyle = "rgba(255,255,255,.07)";
  x.fillRect(0, 5, W, 1);

  // header
  x.fillStyle = accent;
  x.font = modular ? "800 64px Bahnschrift, Arial, sans-serif" : "800 78px Bahnschrift, Arial, sans-serif";
  x.fillText(modular ? "42U" : wide ? "T6" : `T${def.tier}`, 36, 106);
  x.fillStyle = def.id === "mainframe" ? "#1a2026" : "#e8eef5";
  x.font = "700 27px Bahnschrift, Arial, sans-serif";
  x.fillText(def.name.toUpperCase(), modular ? 166 : wide ? 150 : 160, 62);
  x.fillStyle = def.id === "mainframe" ? "#4c565d" : "#7d8b99";
  x.font = "500 15px Consolas, monospace";
  x.fillText(wide ? "HELIOS · 8 BLADE BAYS · LIQUID" : modular ? "MODULAR CHASSIS · 5 PART TYPES · AIR" : (def.chip || "").toUpperCase().slice(0, 34), wide ? 152 : 36, 92);
  x.fillStyle = accent;
  x.fillRect(36, 118, W - 72, 2);

  // screen
  const screenY = wide ? 150 : 140;
  const screenH = wide ? 190 : 150;
  const sx = 36, sw = W - 72;
  x.fillStyle = "#05090d";
  rr(x, sx, screenY, sw, screenH, 6); x.fill();
  x.strokeStyle = "rgba(255,255,255,.10)"; x.lineWidth = 1; rr(x, sx, screenY, sw, screenH, 6); x.stroke();
  // chart grid
  x.strokeStyle = "rgba(120,160,190,.10)";
  for (let gx = sx + 12; gx < sx + sw; gx += 34) {
    x.beginPath(); x.moveTo(gx, screenY + 8); x.lineTo(gx, screenY + screenH - 8); x.stroke();
  }
  for (let gy = screenY + 12; gy < screenY + screenH; gy += 26) {
    x.beginPath(); x.moveTo(sx + 8, gy); x.lineTo(sx + sw - 8, gy); x.stroke();
  }
  // live chart
  x.strokeStyle = accent; x.lineWidth = 2.4;
  x.beginPath();
  const pts = wide ? 26 : 18;
  for (let i = 0; i < pts; i++) {
    const px = sx + 14 + (i / (pts - 1)) * (sw - 28);
    const py = screenY + screenH * 0.58 + Math.sin(i * 0.85) * 18 + Math.sin(i * 2.3) * 7 - i * 1.1;
    i ? x.lineTo(px, py) : x.moveTo(px, py);
  }
  x.stroke();
  x.fillStyle = "rgba(255,255,255,.04)";
  x.lineTo(sx + sw - 14, screenY + screenH - 10);
  x.lineTo(sx + 14, screenY + screenH - 10);
  x.closePath(); x.fill();
  // screen labels
  x.fillStyle = "rgba(219,234,250,.9)";
  x.font = "600 14px Consolas, monospace";
  x.fillText("TOKENS / s", sx + 14, screenY + 24);
  x.fillStyle = accent;
  x.font = "700 26px Consolas, monospace";
  const tokRate = def.tokens ? (def.tokens * 1.1).toFixed(1) + "k" : modular ? "42U" : "IDLE";
  x.fillText(tokRate, sx + 14, screenY + 52);
  x.fillStyle = "rgba(160,180,200,.75)";
  x.font = "500 13px Consolas, monospace";
  x.fillText(`PWR ${(def.power || 0).toFixed(2)} kW`, sx + 14, screenY + screenH - 16);
  x.fillText(`FAN ${def.cooling === "liquid" ? "LQ" : "AIR"}`, sx + 150, screenY + screenH - 16);
  x.fillStyle = "#63e6a0";
  x.fillText("● LINK", sx + sw - 80, screenY + screenH - 16);

  // bays
  const top = screenY + screenH + 26;
  const bottom = H - 46;
  if (def.id === "storage" || def.id === "allflash") {
    const rows = 6;
    const rowH = (bottom - top - 5 * 10) / rows;
    for (let i = 0; i < rows; i++) {
      const y = top + i * (rowH + 10);
      x.fillStyle = i % 3 === 1 ? "#161e25" : "#10161c";
      rr(x, 36, y, W - 72, rowH, 4); x.fill();
      x.strokeStyle = "rgba(255,255,255,.07)"; x.stroke();
      x.fillStyle = "#202a33";
      rr(x, 48, y + rowH * 0.22, W - 96, rowH * 0.56, 3); x.fill();
      x.fillStyle = "rgba(120,140,160,.4)";
      for (let v = 0; v < 18; v++) x.fillRect(60 + v * 19, y + rowH * 0.3, 10, rowH * 0.4);
      // handle
      x.fillStyle = "#3a464f";
      rr(x, W - 106, y + rowH * 0.3, 50, rowH * 0.4, 3); x.fill();
      // LEDs
      for (let l = 0; l < 3; l++) {
        x.fillStyle = l === 0 ? "#63e6a0" : l === 1 ? "#4fd8ef" : "#f2b544";
        x.beginPath(); x.arc(52 + l * 16, y + 12, 2.6, 0, Math.PI * 2); x.fill();
      }
      x.fillStyle = "rgba(200,215,230,.6)";
      x.font = "500 11px Consolas, monospace";
      x.fillText(def.id === "allflash" ? `NVME ${i + 1} · 30.7 TB` : `SLED ${i + 1} · HDD`, 110, y + 15);
    }
  } else if (wide) {
    // mainframe: two columns of vertical blade bays
    const cols = 2, rows = 4;
    const cw = (W - 90) / cols, ch = (bottom - top - 3 * 11) / rows;
    for (let cx = 0; cx < cols; cx++) {
      for (let ry = 0; ry < rows; ry++) {
        const bx = 36 + cx * (cw + 18), by = top + ry * (ch + 11);
        x.fillStyle = ry % 2 ? "#171e24" : "#1c242b";
        rr(x, bx, by, cw, ch, 4); x.fill();
        x.strokeStyle = "rgba(0,0,0,.4)"; x.stroke();
        // blade face
        x.fillStyle = "#2b353d";
        rr(x, bx + 12, by + 8, cw - 60, ch - 16, 3); x.fill();
        x.fillStyle = "rgba(255,255,255,.14)";
        for (let v = 0; v < 7; v++) x.fillRect(bx + 22 + v * 16, by + 20, 7, ch - 40);
        // handle
        x.fillStyle = "#0e1418";
        rr(x, bx + cw - 40, by + 12, 24, ch - 24, 3); x.fill();
        // LEDs
        for (let l = 0; l < 2; l++) {
          x.fillStyle = l ? "#63e6a0" : accent;
          x.fillRect(bx + 18 + l * 12, by + ch - 18, 5, 4);
        }
        // yellow blade label
        x.fillStyle = accent;
        x.fillRect(bx + 14, by + 6, 44, 4);
        x.fillStyle = "rgba(235,242,248,.65)";
        x.font = "500 10px Consolas, monospace";
        x.fillText(`BLADE ${cx * 4 + ry + 1}`, bx + cw - 100, by + ch - 12);
      }
    }
  } else if (modular) {
    // empty 42U field: blank rails and U labels, no fake node LEDs
    const rows = 12;
    const gap = 6;
    const rowH = (bottom - top - gap * (rows - 1)) / rows;
    for (let i = 0; i < rows; i++) {
      const y = top + i * (rowH + gap);
      x.fillStyle = i % 2 ? "#111820" : "#0d141b";
      rr(x, 36, y, W - 72, rowH, 2.5); x.fill();
      x.strokeStyle = "rgba(255,255,255,.05)"; x.lineWidth = 1; x.stroke();
      x.fillStyle = "rgba(3,5,8,.8)";
      for (let v = 0; v < 16; v++) x.fillRect(52 + v * 12, y + rowH * 0.3, 7, rowH * 0.4);
      x.fillStyle = "rgba(170,190,210,.28)";
      x.font = "500 9px Consolas, monospace";
      x.fillText(`U${String(42 - i * 3).padStart(2, "0")}`, W - 186, y + rowH / 2 + 3);
      x.fillStyle = "#0b1015";
      rr(x, W - 66, y + 3, 12, rowH - 6, 2); x.fill();
      x.fillStyle = "rgba(255,255,255,.12)";
      x.fillRect(W - 64, y + 4, 1, rowH - 8);
    }
    x.fillStyle = accent;
    x.font = "600 12px Consolas, monospace";
    x.fillText("EMPTY BAYS · INSTALL PARTS", 48, top + 18);
  } else {
    const rows = 13;
    const gap = 5;
    const rowH = (bottom - top - gap * (rows - 1)) / rows;
    for (let i = 0; i < rows; i++) {
      const y = top + i * (rowH + gap);
      const accentRow = i === 3;
      x.fillStyle = accentRow ? "#232b33" : i % 2 ? "#161d24" : "#121920";
      rr(x, 36, y, W - 72, rowH, 2.5); x.fill();
      x.fillStyle = "rgba(255,255,255,.06)";
      x.fillRect(36, y, W - 72, 1);
      // vents
      x.fillStyle = "rgba(3,5,8,.75)";
      for (let v = 0; v < 14; v++) x.fillRect(50 + v * 13, y + rowH * 0.26, 8, rowH * 0.48);
      // status LEDs
      const leds = 2 + (i % 3 === 0 ? 2 : 0);
      for (let l = 0; l < leds; l++) {
        x.fillStyle = i === 7 && l === 1 ? "#f2b544" : l === 2 ? "#4fd8ef" : "#63e6a0";
        x.beginPath(); x.arc(W - 116 + l * 13, y + rowH / 2, 2.4, 0, Math.PI * 2); x.fill();
      }
      // unit label + handle
      x.fillStyle = "rgba(170,190,210,.38)";
      x.font = "500 9px Consolas, monospace";
      x.fillText(`U${String(42 - i * 3).padStart(2, "0")}`, W - 176, y + rowH / 2 + 3);
      x.fillStyle = "#0b1015";
      rr(x, W - 66, y + 3, 12, rowH - 6, 2); x.fill();
      x.fillStyle = "rgba(255,255,255,.14)";
      x.fillRect(W - 64, y + 4, 1, rowH - 8);
    }
  }

  // bottom label
  x.fillStyle = def.id === "mainframe" ? "#7c868c" : "#111820";
  x.fillRect(18, H - 42, W - 36, 42);
  x.fillStyle = accent;
  x.fillRect(18, H - 42, 4, 42);
  x.fillStyle = "rgba(200,214,228,.55)";
  x.font = "600 12px Consolas, monospace";
  x.fillText("HELIOS SYSTEMS", 34, H - 16);
  x.fillStyle = "rgba(200,214,228,.35)";
  x.fillText(`SN ${modular ? "M42" : def.id.toUpperCase() + "-" + String(def.tier || 0).padStart(2, "0")} · ${def.cooling ? def.cooling.toUpperCase() : "AIR"}-COOLED`, W - 300, H - 16);

  // subtle scanline / glow
  x.fillStyle = "rgba(90,150,200,.035)";
  for (let yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 1);

  const tex = toTexture(c);
  TEX.set(key, tex);
  return tex;
}

function switchFaceTexture(core = false) {
  const key = "switchface:" + core;
  if (TEX.has(key)) return TEX.get(key);
  const W = 512, H = 1024;
  const c = canvas(W, H);
  const x = c.getContext("2d");
  x.fillStyle = "#080c11"; x.fillRect(0, 0, W, H);
  x.fillStyle = "#141c24";
  rr(x, 20, 20, W - 40, H - 60, 6); x.fill();
  x.strokeStyle = "rgba(255,255,255,.08)"; x.stroke();
  // header
  x.fillStyle = core ? "#5b8cff" : "#4b9bff";
  x.fillRect(20, 20, 8, H - 60);
  x.font = "700 34px Bahnschrift, Arial";
  x.fillStyle = "#e8eef5";
  x.fillText(core ? "CORE SWITCH" : "NETWORK", 48, 76);
  x.font = "500 14px Consolas, monospace";
  x.fillStyle = "#7d8b99";
  x.fillText(core ? "32×100G · L3" : "8×10G · L2", 48, 100);
  x.fillStyle = core ? "#63e6a0" : "#4b9bff";
  x.fillText("● UPLINK LIVE", W - 150, 76);
  // port matrix
  const rows = core ? 16 : 8;
  const startY = 150;
  const rowH = (H - startY - 110) / rows;
  for (let r = 0; r < rows; r++) {
    const y = startY + r * rowH;
    x.fillStyle = "rgba(0,0,0,.35)";
    x.fillRect(48, y - 6, W - 120, rowH - 6);
    for (let p = 0; p < 4; p++) {
      const px = 60 + p * 82;
      x.fillStyle = "#0a0e12";
      x.fillRect(px, y, 66, rowH - 20);
      x.strokeStyle = "rgba(120,150,180,.18)";
      x.strokeRect(px, y, 66, rowH - 20);
      x.fillStyle = "#1b242c";
      rr(x, px + 7, y + 4, 52, rowH - 28, 2); x.fill();
      const led = (r * 4 + p) % 7 === 0 ? "#f2b544" : "#4b9bff";
      x.fillStyle = led;
      x.beginPath(); x.arc(px + 10, y + 8, 2.3, 0, Math.PI * 2); x.fill();
      x.fillStyle = "rgba(150,175,200,.35)";
      x.font = "500 9px Consolas, monospace";
      x.fillText(String(r * 4 + p + 1).padStart(2, "0"), px + 16, y + 11);
    }
    x.fillStyle = "rgba(190,210,230,.28)";
    x.font = "500 10px Consolas, monospace";
    x.fillText(`PORT GROUP ${r + 1}`, W - 140, y + 12);
  }
  x.fillStyle = "#63e6a0";
  x.font = "700 18px Consolas, monospace";
  x.fillText("0% DROP", 48, H - 52);
  x.fillStyle = "rgba(200,215,230,.4)";
  x.font = "500 12px Consolas, monospace";
  x.fillText("HELIOS NETWORKING", W - 220, H - 52);
  const tex = toTexture(c);
  TEX.set(key, tex);
  return tex;
}

function deviceFaceTexture(kind) {
  const key = "device:" + kind;
  if (TEX.has(key)) return TEX.get(key);
  const W = 512, H = 1024;
  const c = canvas(W, H);
  const x = c.getContext("2d");
  x.fillStyle = "#0a0e13"; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(255,255,255,.07)";
  for (let y = 0; y < H; y += 64) x.strokeRect(20, y + 20, W - 40, 44);

  if (kind === "ups") {
    x.fillStyle = "#121920"; rr(x, 22, 22, W - 44, H - 50, 5); x.fill();
    x.fillStyle = "#4fd8ef"; x.fillRect(22, 22, 6, H - 50);
    x.fillStyle = "#e8eef5"; x.font = "700 32px Bahnschrift, Arial"; x.fillText("UPS 8 kW", 44, 74);
    x.fillStyle = "#7d8b99"; x.font = "500 14px Consolas, monospace"; x.fillText("ONLINE · BATTERY 100%", 44, 98);
    // battery modules
    for (let i = 0; i < 4; i++) {
      const y = 130 + i * 176;
      x.fillStyle = "#161f27"; rr(x, 40, y, W - 80, 150, 4); x.fill();
      x.strokeStyle = "rgba(120,150,180,.15)"; x.stroke();
      x.fillStyle = "#4fd8ef";
      x.fillRect(60, y + 20, 5, 110);
      x.fillStyle = "rgba(200,220,235,.65)"; x.font = "600 15px Consolas, monospace";
      x.fillText(`BATTERY PACK ${i + 1}`, 82, y + 36);
      x.fillStyle = "#63e6a0"; x.fillRect(82, y + 54, 280, 10);
      x.fillStyle = "rgba(120,140,160,.5)";
      for (let v = 0; v < 12; v++) x.fillRect(82 + v * 26, y + 84, 16, 38);
      x.fillStyle = "rgba(200,220,235,.35)"; x.font = "500 12px Consolas, monospace";
      x.fillText("SOC 100% · 41.2V", 82, y + 136);
    }
    x.fillStyle = "#7d8b99"; x.font = "500 12px Consolas, monospace";
    x.fillText("HELIOS POWER SYSTEMS · SN UPS-08-114", 40, H - 34);
  } else if (kind === "cdu") {
    x.fillStyle = "#0e151c"; rr(x, 22, 22, W - 44, H - 50, 5); x.fill();
    x.fillStyle = "#4fd8ef"; x.fillRect(22, 22, 6, H - 50);
    x.fillStyle = "#e8eef5"; x.font = "700 28px Bahnschrift, Arial"; x.fillText("COOLANT DISTRIBUTION", 44, 66);
    x.fillStyle = "#4fd8ef"; x.font = "700 18px Consolas, monospace"; x.fillText("UNIT · 40 kW", 44, 92);
    // display
    x.fillStyle = "#04080c"; rr(x, 44, 118, W - 88, 210, 5); x.fill();
    x.strokeStyle = "rgba(79,216,239,.4)"; x.stroke();
    x.fillStyle = "#4fd8ef"; x.font = "700 44px Consolas, monospace"; x.fillText("35.6 °C", 66, 178);
    x.fillStyle = "rgba(180,215,230,.7)"; x.font = "500 15px Consolas, monospace"; x.fillText("SUPPLY  18.2 °C", 66, 206);
    x.fillText("FLOW  17.5 L/min", 66, 230);
    x.fillText("PRESSURE  4.1 bar", 66, 254);
    x.strokeStyle = "#4fd8ef"; x.lineWidth = 2;
    x.beginPath();
    for (let i = 0; i < 20; i++) {
      const px = 66 + i * 18;
      const py = 300 + Math.sin(i * 0.9) * 12;
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.stroke();
    // sight glass
    x.fillStyle = "rgba(10,26,32,.9)"; rr(x, 44, 370, 100, 430, 10); x.fill();
    x.fillStyle = "rgba(79,216,239,.28)"; rr(x, 48, 440, 92, 356, 8); x.fill();
    x.fillStyle = "rgba(79,216,239,.55)";
    for (let i = 0; i < 12; i++) {
      x.beginPath(); x.arc(80 + (i % 3) * 20, 480 + i * 26, 2 + (i % 2), 0, Math.PI * 2); x.fill();
    }
    x.strokeStyle = "rgba(79,216,239,.4)"; rr(x, 44, 370, 100, 430, 10); x.stroke();
    // pump rows
    for (let i = 0; i < 3; i++) {
      const y = 380 + i * 135;
      x.fillStyle = "#161f27"; rr(x, 175, y, W - 220, 110, 4); x.fill();
      x.fillStyle = "rgba(200,220,235,.6)"; x.font = "600 14px Consolas, monospace";
      x.fillText(`PUMP ${i + 1}`, 196, y + 28);
      x.fillStyle = i === 2 ? "#f2b544" : "#63e6a0";
      x.fillText(i === 2 ? "STANDBY" : "RUNNING", 196, y + 52);
      x.fillStyle = "rgba(120,140,160,.25)"; x.fillRect(196, y + 70, 220, 8);
      x.fillStyle = i === 2 ? "#f2b544" : "#63e6a0";
      x.fillRect(196, y + 70, i === 2 ? 40 : 160, 8);
    }
    x.fillStyle = "rgba(160,185,205,.35)"; x.font = "500 12px Consolas, monospace";
    x.fillText("WATER IN · DRAIN OUT · KEEP CLEAR", 44, H - 40);
  } else if (kind === "uplink") {
    x.fillStyle = "#0c1118"; rr(x, 22, 22, W - 44, H - 50, 5); x.fill();
    x.fillStyle = "#a77bff"; x.fillRect(22, 22, 6, H - 50);
    x.fillStyle = "#e8eef5"; x.font = "700 28px Bahnschrift, Arial"; x.fillText("FIBRE UPLINK", 44, 68);
    x.fillStyle = "#a77bff"; x.font = "600 15px Consolas, monospace"; x.fillText("DWDM · 400G · PRIMARY", 44, 92);
    // fibre coils
    for (let i = 0; i < 5; i++) {
      x.strokeStyle = ["#a77bff", "#4b9bff", "#63e6a0", "#f2b544", "#4fd8ef"][i];
      x.lineWidth = 2.5;
      x.beginPath(); x.arc(256, 300 + i * 7, 90 - i * 11, 0, Math.PI * 2); x.stroke();
    }
    x.fillStyle = "#05090d"; x.fillRect(44, 430, W - 88, 280);
    x.strokeStyle = "rgba(167,123,255,.3)"; x.strokeRect(44, 430, W - 88, 280);
    x.fillStyle = "#63e6a0"; x.font = "700 30px Consolas, monospace"; x.fillText("400 Gbps", 70, 480);
    x.fillStyle = "rgba(180,200,220,.5)"; x.font = "500 14px Consolas, monospace";
    x.fillText("LATENCY  1.8 ms", 70, 512);
    x.fillText("JITTER  0.02 ms", 70, 536);
    x.fillText("LOSS  0.000%", 70, 560);
    x.fillStyle = "#a77bff"; x.font = "700 22px Consolas, monospace"; x.fillText("+10% REVENUE", 70, 620);
    x.fillStyle = "rgba(200,215,230,.4)"; x.font = "500 12px Consolas, monospace";
    x.fillText("HELIOS NETWORKING · SN UPL-400-02", 44, H - 40);
  }
  const tex = toTexture(c);
  TEX.set(key, tex);
  return tex;
}

function signTexture(title, sub, accent = "#f2b544") {
  const key = "sign:" + title + sub + accent;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(512, 160);
  const x = c.getContext("2d");
  x.fillStyle = "#0a0e13"; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 3; x.strokeRect(3, 3, 506, 154);
  x.fillStyle = accent; x.fillRect(16, 16, 6, 128);
  x.fillStyle = "#e8eef5"; x.font = "700 42px Bahnschrift, Arial"; x.fillText(title, 40, 70);
  x.fillStyle = accent; x.font = "600 22px Consolas, monospace"; x.fillText(sub, 40, 112);
  x.fillStyle = "rgba(255,255,255,.25)"; x.font = "500 14px Consolas, monospace";
  x.fillText("HELIOS SYSTEMS // HALL 01", 40, 142);
  const tex = toTexture(c);
  TEX.set(key, tex);
  return tex;
}

function hazardTexture() {
  if (TEX.has("hazard")) return TEX.get("hazard");
  const c = canvas(256, 64);
  const x = c.getContext("2d");
  x.fillStyle = "#171a1e"; x.fillRect(0, 0, 256, 64);
  x.fillStyle = "#e0a82c";
  for (let i = -64; i < 320; i += 64) {
    x.beginPath();
    x.moveTo(i, 64); x.lineTo(i + 32, 64); x.lineTo(i + 64, 0); x.lineTo(i + 32, 0);
    x.closePath(); x.fill();
  }
  x.fillStyle = "rgba(0,0,0,.25)";
  for (let i = 0; i < 256; i += 4) x.fillRect(i, 0, 1, 64);
  const tex = toTexture(c, 2, 1);
  TEX.set("hazard", tex);
  return tex;
}

function louverTexture(col = "#141b22") {
  const key = "louver:" + col;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(256, 256);
  const x = c.getContext("2d");
  x.fillStyle = "#0b0f14"; x.fillRect(0, 0, 256, 256);
  for (let y = 8; y < 256; y += 16) {
    const g = x.createLinearGradient(0, y, 0, y + 12);
    g.addColorStop(0, "#39434c"); g.addColorStop(0.5, col); g.addColorStop(1, "#05080b");
    x.fillStyle = g; x.fillRect(8, y, 240, 12);
  }
  x.strokeStyle = "rgba(255,255,255,.1)"; x.lineWidth = 4; x.strokeRect(2, 2, 252, 252);
  const tex = toTexture(c);
  TEX.set(key, tex);
  return tex;
}

function monitorTexture(kind = "ops") {
  const key = "monitor:" + kind;
  if (TEX.has(key)) return TEX.get(key);
  const W = 512, H = 320;
  const c = canvas(W, H);
  const x = c.getContext("2d");
  x.fillStyle = "#061019"; x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(90,160,220,.12)";
  for (let gx = 0; gx < W; gx += 32) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
  for (let gy = 0; gy < H; gy += 32) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
  if (kind === "ops") {
    x.fillStyle = "#4fd8ef"; x.font = "700 20px Consolas, monospace"; x.fillText("HALL 01 // OPS", 20, 36);
    x.strokeStyle = "#4fd8ef"; x.lineWidth = 2;
    x.beginPath();
    for (let i = 0; i < 40; i++) {
      const px = 20 + i * 12;
      const py = 200 - Math.sin(i * 0.4) * 40 - (i % 7) * 4;
      i ? x.lineTo(px, py) : x.moveTo(px, py);
    }
    x.stroke();
    x.fillStyle = "#63e6a0"; x.font = "600 14px Consolas, monospace";
    x.fillText("POWER  NOMINAL", 20, 250);
    x.fillText("COOLING  NOMINAL", 20, 274);
    x.fillStyle = "#f2b544"; x.fillText("TEMP  22.4 °C", 20, 298);
    x.fillStyle = "rgba(120,160,190,.35)";
    x.fillRect(300, 20, 190, 120);
    x.fillStyle = "#4fd8ef";
    x.font = "600 12px Consolas, monospace";
    x.fillText("RACKS", 314, 44);
    x.fillText("TOKENS", 314, 70);
    x.fillText("UPTIME", 314, 96);
  } else {
    x.fillStyle = "#5b8cff"; x.font = "700 18px Consolas, monospace"; x.fillText("BLADE // SCHEMATIC", 20, 34);
    x.strokeStyle = "#5b8cff"; x.lineWidth = 1.4;
    x.strokeRect(50, 70, 190, 160);
    for (let i = 0; i < 6; i++) x.strokeRect(60, 80 + i * 24, 170, 16);
    x.strokeStyle = "#f2b544";
    x.strokeRect(280, 80, 180, 80);
    x.beginPath(); x.moveTo(240, 150); x.lineTo(280, 120); x.stroke();
    x.fillStyle = "#63e6a0"; x.font = "500 12px Consolas, monospace";
    x.fillText("BLADE 04 · FLASH OK", 280, 190);
    x.fillText("THERMAL  PASS", 280, 210);
  }
  x.fillStyle = "rgba(255,255,255,.04)";
  for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1);
  const tex = toTexture(c);
  TEX.set(key, tex);
  return tex;
}

function screenMaterial(kind) {
  return new THREE.MeshBasicMaterial({ map: monitorTexture(kind), toneMapped: false });
}

/* ── low-level helpers ─────────────────────────────────────── */
function mesh(geo, mat, x, y, z, parent, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const roundGeo = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 2, r);

function box(w, h, d, mat, x, y, z, parent, cast = true) {
  return mesh(boxGeo(w, h, d), mat, x, y, z, parent, cast);
}
function round(w, h, d, mat, x, y, z, parent, r = 0.03, cast = true) {
  return mesh(roundGeo(w, h, d, r), mat, x, y, z, parent, cast);
}
function cyl(rt, rb, h, mat, x, y, z, parent, rx = 0, rz = 0, seg = 20) {
  const m = mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, parent);
  m.rotation.x = rx; m.rotation.z = rz;
  return m;
}
function plane(w, h, mat, x, y, z, parent, rx = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx; m.rotation.y = ry;
  parent.add(m);
  return m;
}
function sign(parent, title, sub, accent, w, h, x, y, z, ry = 0) {
  const mat = new THREE.MeshStandardMaterial({ map: signTexture(title, sub, accent), roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.06 });
  const p = plane(w, h, mat, x, y, z, parent, 0, ry);
  return p;
}

function beacon(parent, x, y, z, color = 0xff4b3a) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x160603, emissive: color, emissiveIntensity: 0.3,
    transparent: true, opacity: 0.9, roughness: 0.2,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  dome.position.set(x, y, z);
  parent.add(dome);
  const base = cyl(0.05, 0.055, 0.03, MAT.steelDark, x, y - 0.005, z, parent);
  base.castShadow = false;
  parent.userData.beaconMat = mat;
  parent.userData.beacon = dome;
  return dome;
}

function fan(parent, radius, x, y, z, face = "z", accent = null, guard = true) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (face === "y") g.rotation.x = -Math.PI / 2;
  parent.add(g);

  const housing = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.07, 10, 40), MAT.steelDark);
  housing.castShadow = true;
  g.add(housing);
  const back = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.98, 32), MAT.black);
  back.position.z = -0.035;
  g.add(back);

  const rotor = new THREE.Group();
  g.add(rotor);
  const bladeMat = accent ? new THREE.MeshStandardMaterial({ color: 0x333d46, metalness: 0.7, roughness: 0.35, emissive: accent, emissiveIntensity: 0.06 }) : MAT.steelDark;
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(boxGeo(radius * 0.82, radius * 0.34, 0.018), bladeMat);
    const a = (i / 7) * Math.PI * 2;
    b.position.set(Math.cos(a) * radius * 0.46, Math.sin(a) * radius * 0.46, 0.01);
    b.rotation.z = a;
    b.rotation.y = 0.35;
    rotor.add(b);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, 0.06, 16), MAT.steel);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);

  if (guard) {
    const grille = new THREE.Group();
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(boxGeo(radius * 1.9, 0.01, 0.012), MAT.steelDark);
      bar.position.z = 0.06;
      bar.rotation.z = i * 0.28;
      grille.add(bar);
    }
    g.add(grille);
  }
  g.userData.rotor = rotor;
  if (!parent.userData.rotors) parent.userData.rotors = [];
  parent.userData.rotors.push(rotor);
  return g;
}

function cableTube(parent, points, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, 24, radius, 6, false);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  parent.add(m);
  return m;
}

function addSmoke(parent, x, y, z) {
  const c = canvas(64, 64);
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, "rgba(160,168,175,.55)");
  g.addColorStop(0.55, "rgba(110,120,128,.22)");
  g.addColorStop(1, "rgba(80,90,100,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const puffs = [];
  for (let i = 0; i < 4; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false, color: 0xaeb6bd,
    }));
    spr.scale.setScalar(0.25 + i * 0.08);
    spr.userData.phase = i * 0.24;
    group.add(spr);
    puffs.push(spr);
  }
  parent.add(group);
  parent.userData.smoke = { group, puffs };
}

function feet(parent, w, d, h = 0.07) {
  const positions = [
    [-w / 2 + 0.08, -d / 2 + 0.08], [w / 2 - 0.08, -d / 2 + 0.08],
    [-w / 2 + 0.08, d / 2 - 0.08], [w / 2 - 0.08, d / 2 - 0.08],
  ];
  for (const [x, z] of positions) {
    const f = cyl(0.04, 0.045, h, MAT.rubber, x, h / 2, z, parent, 0, 0, 10);
    f.castShadow = false;
  }
}

function skid(parent, w, d, mat = MAT.steelDark) {
  box(w, 0.08, d, mat, 0, 0.04, 0, parent);
  box(w * 0.92, 0.04, d * 0.92, MAT.rubber, 0, 0.11, 0, parent);
  feet(parent, w, d, 0.04);
}

function localLabel(parent, title, sub, accent, w, h, x = 0, y = 0.9, z = 0.4, ry = 0) {
  return sign(parent, title, sub, accent, w, h, x, y, z, ry);
}

function deviceScreen(parent, kind, w, h, x, y, z, ry = 0) {
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMaterial(kind));
  face.position.set(x, y, z);
  face.rotation.y = ry;
  parent.add(face);
  return face;
}

/* ── rack ──────────────────────────────────────────────────── */
const RACK_H = {
  starter: 2.02, standard: 2.1, enterprise: 2.18, hpc: 2.3, aipod: 2.42,
  mainframe: 2.42, modular: 2.2, storage: 1.96, allflash: 2.04,
};

function buildRack(def) {
  const g = new THREE.Group();
  const wide = def.id === "mainframe";
  const w = wide ? 1.86 : 0.86;
  const d = wide ? 0.98 : 0.86;
  const h = RACK_H[def.id] || 2.1;
  const light = wide;
  const shellMat = light ? MAT.offwhite : def.id === "aipod" ? MAT.dark : MAT.shell;

  skid(g, w + 0.04, d + 0.04, MAT.black);
  const body = round(w, h - 0.14, d, shellMat, 0, (h - 0.14) / 2 + 0.1, 0, g, 0.03);
  body.castShadow = true;

  // side vents / accent strips
  const sideMat = light ? MAT.gray : MAT.dark2;
  box(0.012, h * 0.86, d * 0.82, sideMat, -w / 2 - 0.002, h * 0.5, 0, g);
  box(0.012, h * 0.86, d * 0.82, sideMat, w / 2 + 0.002, h * 0.5, 0, g);

  // top cap
  round(w + 0.04, 0.08, d + 0.04, MAT.dark, 0, h + 0.015, 0, g, 0.02);
  // top tier label strip
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x111111, emissive: def.accent, emissiveIntensity: 1.25,
  });
  const topStripe = box(w * 0.88, 0.016, 0.02, accentMat, 0, h + 0.06, d * 0.3, g);
  topStripe.castShadow = false;
  // front light bar that identifies the tier from the floor
  const frontBar = box(w * 0.86, 0.015, 0.018, accentMat, 0, h * 0.925, d / 2 + 0.025, g, false);
  frontBar.castShadow = false;
  // small side status light
  const sideLedMat = new THREE.MeshStandardMaterial({ color: 0x04140a, emissive: 0x63e6a0, emissiveIntensity: 1.1 });
  box(0.012, 0.1, 0.012, sideLedMat, w * 0.46, h * 0.86, d / 2 + 0.018, g, false);

  // face texture
  const faceMat = new THREE.MeshStandardMaterial({
    map: rackFaceTexture(def), emissiveMap: rackFaceTexture(def),
    emissive: 0xffffff, emissiveIntensity: 0.54, metalness: 0.35, roughness: 0.5,
  });
  const face = plane(w * 0.9, h * 0.82, faceMat, 0, h * 0.5 + 0.02, d / 2 + 0.006, g);
  face.castShadow = false;

  // front frame
  const frameMat = light ? MAT.steelDark : MAT.dark;
  box(0.035, h * 0.9, 0.05, frameMat, -w * 0.46, h * 0.51, d / 2 + 0.015, g);
  box(0.035, h * 0.9, 0.05, frameMat, w * 0.46, h * 0.51, d / 2 + 0.015, g);
  box(w * 0.95, 0.03, 0.05, frameMat, 0, h * 0.065, d / 2 + 0.015, g);
  // handles
  box(0.026, 0.4, 0.05, MAT.steel, w * 0.39, h * 0.6, d / 2 + 0.055, g);
  if (wide) box(0.026, 0.4, 0.05, MAT.steel, -w * 0.39, h * 0.6, d / 2 + 0.055, g);

  // glass, very subtle
  const glass = plane(w * 0.86, h * 0.8, MAT.glass, 0, h * 0.5 + 0.02, d / 2 + 0.02, g);
  glass.castShadow = false;

  // rear door
  const rearMat = new THREE.MeshStandardMaterial({ map: louverTexture("#10161c"), metalness: 0.3, roughness: 0.7 });
  plane(w * 0.82, h * 0.76, rearMat, 0, h * 0.48, -d / 2 - 0.004, g, 0, Math.PI);

  // modular node handles: dense front, reads as 42U of mixed parts
  if (def.id === "modular") {
    for (let i = 0; i < 12; i++) {
      const y = 0.3 + i * 0.135;
      box(w * 0.7, 0.026, 0.028, i % 3 === 0 ? MAT.steel : MAT.steelDark, 0, y, d / 2 + 0.035, g, false);
    }
  }

  // storage sled handles
  if (def.id === "storage" || def.id === "allflash") {
    for (let i = 0; i < 6; i++) {
      const y = 0.4 + i * 0.24;
      box(w * 0.72, 0.035, 0.035, MAT.steelDark, 0, y, d / 2 + 0.035, g, false);
      const led = box(0.012, 0.012, 0.008, def.id === "allflash" ? MAT.purpleEm : MAT.greenEm, w * 0.28, y, d / 2 + 0.055, g, false);
      led.castShadow = false;
    }
  }

  // liquid loops
  if (def.cooling === "liquid") {
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0x0b2830, metalness: 0.3, roughness: 0.2, emissive: 0x1a7c8c, emissiveIntensity: 0.35,
    });
    cableTube(g, [
      [-w / 2 - 0.015, 0.16, -d * 0.32], [-w / 2 - 0.03, h * 0.35, -d * 0.36],
      [-w / 2 - 0.025, h * 0.72, -d * 0.22], [-w / 2 + 0.02, h * 0.9, -d * 0.12],
    ], 0.016, tubeMat);
    cableTube(g, [
      [w / 2 + 0.015, 0.16, -d * 0.32], [w / 2 + 0.03, h * 0.4, -d * 0.36],
      [w / 2 + 0.025, h * 0.76, -d * 0.2], [w / 2 - 0.02, h * 0.9, -d * 0.1],
    ], 0.016, tubeMat);
    const manifold = cyl(0.03, 0.03, 0.36, MAT.steel, -w / 2 - 0.03, h * 0.4, -d * 0.36, g, Math.PI / 2, 0, 10);
    manifold.castShadow = false;
  }

  // power cable at the back
  cableTube(g, [
    [w * 0.2, 0.15, -d / 2 + 0.02], [w * 0.25, h * 0.35, -d / 2 - 0.06],
    [w * 0.3, h * 0.7, -d / 2 - 0.04], [w * 0.2, h * 0.94, -d / 2 + 0.02],
  ], 0.012, MAT.rubber);

  // activity strip
  const actMat = new THREE.MeshStandardMaterial({
    color: 0x101010, emissive: def.accent, emissiveIntensity: 1.4,
  });
  const act = box(w * 0.28, 0.012, 0.01, actMat, -w * 0.22, h * 0.94, d / 2 + 0.012, g, false);
  act.castShadow = false;
  actMat.userData.baseHex = def.accent;
  g.userData.activity = actMat;

  // warning overlay
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0, depthWrite: false });
  const warn = plane(w * 0.88, h * 0.8, warnMat, 0, h * 0.5 + 0.02, d / 2 + 0.03, g);
  warn.castShadow = false;
  g.userData.warnMat = warnMat;

  if (wide) {
    // yellow corner posts
    for (const sx of [-1, 1]) {
      box(0.035, h * 0.9, 0.035, MAT.yellow, sx * (w / 2 - 0.01), h * 0.5, d / 2 + 0.02, g);
    }
    const big = sign(g, "08", "MAINFRAME T6", "#f2b544", 0.5, 0.16, -w * 0.28, h * 0.88, d / 2 + 0.026);
    big.renderOrder = 1;
  }

  beacon(g, w * 0.36, h + 0.09, d * 0.24, 0xff4b3a);
  g.userData.kind = "rack";
  return g;
}

/* ── power ─────────────────────────────────────────────────── */
function buildDiesel() {
  const g = new THREE.Group();
  skid(g, 1.96, 1.02);
  const body = round(1.86, 1.0, 0.9, MAT.yellow, 0, 0.66, 0, g, 0.05);
  body.castShadow = true;
  // roof
  round(1.76, 0.12, 0.82, MAT.yellowDark, 0, 1.22, 0, g, 0.03);
  // side louvers both sides
  const lm = new THREE.MeshStandardMaterial({ map: louverTexture("#1b2024"), metalness: 0.2, roughness: 0.7 });
  for (const sx of [-1, 1]) {
    plane(1.24, 0.58, lm, sx * 0.936, 0.63, 0, g, 0, sx * Math.PI / 2);
    box(1.3, 0.045, 0.02, MAT.yellowDark, 0, 1.02, sx * 0.45, g);
  }
  // front panel
  box(0.62, 0.54, 0.02, MAT.dark, 0.48, 0.68, 0.456, g);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.22), screenMaterial("ops"));
  scr.position.set(0.48, 0.76, 0.47);
  g.add(scr);
  box(0.5, 0.14, 0.015, MAT.black, 0.48, 0.55, 0.466, g);
  for (let i = 0; i < 4; i++) box(0.035, 0.035, 0.014, i === 0 ? MAT.greenEm : MAT.steelDark, 0.28 + i * 0.09, 0.55, 0.475, g, false);
  // exhaust
  cyl(0.09, 0.11, 0.7, MAT.steelDark, -0.58, 1.55, -0.18, g);
  cyl(0.12, 0.12, 0.06, MAT.black, -0.58, 1.9, -0.18, g);
  // fuel cap
  cyl(0.075, 0.075, 0.04, MAT.steel, 0.62, 1.3, -0.16, g);
  // warning hazard strip
  const hz = new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.7 });
  plane(1.8, 0.09, hz, 0, 0.215, 0.464, g);
  sign(g, "DIESEL", "6 kW · GEN 01", "#f2b544", 0.6, 0.19, -0.5, 0.68, 0.466);
  // latch details
  box(0.03, 0.12, 0.02, MAT.steel, -0.08, 0.66, 0.47, g, false);
  addSmoke(g, -0.58, 2.0, -0.18);
  beacon(g, 0.7, 1.3, 0.28, 0xff4b3a);
  g.userData.kind = "gen";
  return g;
}

function buildGasGen() {
  const g = new THREE.Group();
  skid(g, 1.96, 1.06);
  const body = round(1.86, 1.22, 0.98, MAT.white, 0, 0.76, 0, g, 0.04);
  body.castShadow = true;
  round(1.8, 0.1, 0.94, MAT.offwhite, 0, 1.4, 0, g, 0.02);
  // doors
  box(0.86, 0.92, 0.02, MAT.offwhite, 0.45, 0.75, 0.495, g);
  box(0.84, 0.9, 0.02, MAT.offwhite, -0.46, 0.75, 0.495, g);
  for (const sx of [0.45, -0.46]) {
    box(0.025, 0.2, 0.03, MAT.steel, sx + 0.36, 0.72, 0.518, g);
    box(0.65, 0.025, 0.02, MAT.gray, sx, 0.42, 0.508, g, false);
  }
  // vents
  const lm = new THREE.MeshStandardMaterial({ map: louverTexture("#1b2024"), metalness: 0.2, roughness: 0.7 });
  plane(0.7, 0.5, lm, -0.87, 0.78, 0, g, 0, -Math.PI / 2);
  plane(0.7, 0.5, lm, 0.87, 0.78, 0, g, 0, Math.PI / 2);
  // control screen
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.24), screenMaterial("ops"));
  scr.position.set(0.05, 0.92, 0.512);
  g.add(scr);
  sign(g, "GAS", "16 kW · FUSE MAG", "#63e6a0", 0.55, 0.17, -0.46, 0.62, 0.51);
  // roof exhaust + vent
  box(0.5, 0.2, 0.5, MAT.gray, -0.5, 1.52, -0.18, g);
  for (let i = 0; i < 4; i++) box(0.04, 0.24, 0.02, MAT.steelDark, -0.5 + i * 0.09, 1.54, -0.18 + 0.26, g);
  cyl(0.07, 0.08, 0.32, MAT.steelDark, 0.58, 1.58, 0.16, g);
  beacon(g, 0.72, 1.48, 0.32, 0xff4b3a);
  addSmoke(g, 0.58, 1.82, 0.16);
  g.userData.kind = "gen";
  return g;
}

function buildTurbine() {
  const g = new THREE.Group();
  skid(g, 2.85, 1.9, MAT.steelDark);
  // main enclosure
  round(2.6, 1.4, 1.45, MAT.white, 0, 0.9, 0.12, g, 0.06);
  // turbine barrel
  const barrel = cyl(0.62, 0.68, 1.45, MAT.offwhite, -0.1, 1.35, -0.42, g, 0, Math.PI / 2);
  barrel.castShadow = true;
  // fins on barrel
  for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.026, 8, 32), MAT.steelDark);
    ring.position.set(-0.8 + i * 0.24, 1.35, -0.42);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
  }
  // intake grille
  fan(g, 0.54, 0.75, 1.35, -0.42, "z", 0x4b9bff);
  // blue accent
  box(2.5, 0.06, 0.02, MAT.blueEm, 0, 0.55, 0.845, g, false);
  // vents
  const lm = new THREE.MeshStandardMaterial({ map: louverTexture("#1b2024"), metalness: 0.2, roughness: 0.7 });
  plane(1.1, 0.6, lm, 0.4, 0.93, 0.855, g);
  // control cabinet
  box(0.5, 1.0, 0.5, MAT.gray, 1.13, 0.62, 0.2, g);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), screenMaterial("ops"));
  scr.position.set(1.13, 0.85, 0.455);
  g.add(scr);
  // exhaust stack
  cyl(0.16, 0.22, 1.1, MAT.steelDark, -1.08, 2.4, 0.45, g);
  cyl(0.24, 0.24, 0.08, MAT.black, -1.08, 2.98, 0.45, g);
  // hazard trim
  const hz = new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.7 });
  plane(2.5, 0.1, hz, 0, 0.2, 0.92, g);
  sign(g, "GAS TURBINE", "42 kW · MV OUT", "#f2b544", 0.9, 0.24, -0.6, 1.1, 0.84);
  beacon(g, 1.2, 1.35, 0.4, 0xff4b3a);
  g.userData.kind = "gen";
  return g;
}

function buildReactor(mini = false) {
  const g = new THREE.Group();
  const w = mini ? 3.6 : 2.8;
  const d = mini ? 1.8 : 1.7;
  // concrete pad
  box(w, 0.16, d, MAT.gray, 0, 0.08, 0, g);
  const hz = new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.7 });
  plane(w * 0.86, 0.08, hz, 0, 0.17, d / 2 + 0.005, g);
  // core body
  round(mini ? 1.4 : 1.05, 1.45, mini ? 1.3 : 1.06, MAT.shell, -0.3, 0.9, 0, g, 0.06);
  // dome
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(mini ? 0.75 : 0.62, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    MAT.offwhite,
  );
  dome.position.set(-0.3, 1.62, 0);
  dome.castShadow = true;
  g.add(dome);
  // bands + glow ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(mini ? 0.78 : 0.66, 0.025, 8, 32), MAT.cyanEm);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(-0.3, 1.64, 0);
  g.add(ring);
  // pipes
  const pipeMat = MAT.steelDark;
  for (let i = 0; i < 3; i++) {
    cyl(0.045, 0.045, 1.4, pipeMat, -0.3 + (i - 1) * 0.35, 0.85, (mini ? 0.66 : 0.55), g, 0, 0, 10);
  }
  cableTube(g, [
    [0.4, 0.5, 0.2], [0.95, 0.55, 0.3], [1.15, 0.35, 0.5], [1.15, 0.15, 0.6],
  ], 0.035, pipeMat);
  // radiator fins
  for (let i = 0; i < 5; i++) box(0.05, 0.9, 0.85, MAT.gray, 0.35 + i * 0.12, 0.85, -0.02, g);
  // warning sign + beacon
  sign(g, mini ? "MINI REACTOR" : "MICRO REACTOR", mini ? "320 kW · HV" : "140 kW · HV", "#ff7a59", 0.9, 0.22, mini ? 0.4 : 0.25, 0.58, (d / 2) + 0.01);
  beacon(g, 0.6, 1.65, 0.4, 0xff4b3a);
  addSmoke(g, 0.9, 1.1, 0.4);
  g.userData.kind = "gen";
  return g;
}

function buildUPS() {
  const g = new THREE.Group();
  const w = 0.86, d = 0.92, h = 1.92;
  skid(g, w + 0.02, d + 0.02, MAT.black);
  round(w, h - 0.12, d, MAT.dark, 0, (h - 0.12) / 2 + 0.08, 0, g, 0.03);
  const faceMat = new THREE.MeshStandardMaterial({
    map: deviceFaceTexture("ups"), emissiveMap: deviceFaceTexture("ups"),
    emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.45, metalness: 0.35,
  });
  plane(w * 0.86, h * 0.8, faceMat, 0, h * 0.51, d / 2 + 0.006, g);
  // cyan edge
  const edgeMat = MAT.cyanEm.clone();
  edgeMat.userData.baseHex = 0x4fd8ef;
  const edge = box(0.025, h * 0.78, 0.02, edgeMat, -w * 0.43, h * 0.51, d / 2 + 0.02, g, false);
  // vent top
  const lm = new THREE.MeshStandardMaterial({ map: louverTexture("#141b22"), metalness: 0.2, roughness: 0.7 });
  plane(w * 0.7, 0.14, lm, 0, h - 0.1, d / 2 + 0.012, g);
  beacon(g, w * 0.34, h + 0.02, d * 0.3, 0x4fd8ef);
  g.userData.kind = "power";
  g.userData.activity = edge.material;
  return g;
}

/* ── cooling ───────────────────────────────────────────────── */
function buildAirHandler() {
  const g = new THREE.Group();
  skid(g, 1.9, 1.02, MAT.steelDark);
  const body = round(1.82, 1.02, 0.94, MAT.white, 0, 0.64, 0, g, 0.05);
  body.castShadow = true;
  round(1.76, 0.1, 0.9, MAT.offwhite, 0, 1.2, 0, g, 0.03);
  // fan front
  fan(g, 0.4, 0, 0.62, 0.49, "z", 0x4fd8ef);
  box(0.9, 0.04, 0.04, MAT.steelDark, -0.42, 0.25, 0.48, g);
  // top duct
  box(0.55, 0.32, 0.55, MAT.offwhite, -0.45, 1.32, -0.12, g);
  const ductCap = new THREE.MeshStandardMaterial({ color: 0x0b2b33, emissive: 0x4fd8ef, emissiveIntensity: 0.45, roughness: 0.45 });
  box(0.5, 0.05, 0.5, ductCap, -0.45, 1.5, -0.12, g, false);
  // side grille
  const lm = new THREE.MeshStandardMaterial({ map: louverTexture("#1a222a"), metalness: 0.2, roughness: 0.7 });
  plane(0.78, 0.72, lm, 0.915, 0.68, 0, g, 0, Math.PI / 2);
  // control panel
  box(0.34, 0.28, 0.02, MAT.dark, 0.6, 0.78, 0.48, g);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.14), screenMaterial("ops"));
  scr.position.set(0.6, 0.81, 0.492);
  g.add(scr);
  sign(g, "AIR HANDLER", "4 kW · T1", "#4fd8ef", 0.5, 0.15, 0.5, 0.42, 0.48);
  // feet
  feet(g, 1.8, 0.9, 0.06);
  beacon(g, 0.72, 1.28, 0.22, 0x4fd8ef);
  g.userData.kind = "cool";
  return g;
}

function buildChiller() {
  const g = new THREE.Group();
  skid(g, 1.9, 1.9, MAT.steelDark);
  const body = round(1.82, 1.4, 1.8, MAT.white, 0, 0.85, 0, g, 0.05);
  body.castShadow = true;
  round(1.74, 0.1, 1.72, MAT.offwhite, 0, 1.6, 0, g, 0.03);
  // top fan
  fan(g, 0.66, 0, 1.69, 0, "y", 0x4fd8ef);
  // side louvers
  const lm = new THREE.MeshStandardMaterial({ map: louverTexture("#161e25"), metalness: 0.2, roughness: 0.7 });
  plane(1.5, 0.9, lm, 0.912, 0.92, 0, g, 0, Math.PI / 2);
  plane(1.5, 0.9, lm, -0.912, 0.92, 0, g, 0, -Math.PI / 2);
  // front panel
  box(0.5, 0.5, 0.02, MAT.dark, -0.4, 0.85, 0.905, g);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.3), screenMaterial("ops"));
  scr.position.set(-0.4, 0.88, 0.917);
  g.add(scr);
  sign(g, "CHILLER", "16 kW · T2", "#4fd8ef", 0.5, 0.17, 0.42, 0.82, 0.91);
  // pipes
  cableTube(g, [
    [0.7, 1.5, -0.9], [0.9, 1.0, -0.94], [0.86, 0.3, -0.9], [0.7, 0.08, -0.94],
  ], 0.045, MAT.steel);
  cableTube(g, [
    [0.82, 1.4, -0.82], [0.95, 0.8, -0.8], [0.9, 0.2, -0.78], [0.75, 0.06, -0.8],
  ], 0.03, MAT.cyanEm);
  beacon(g, 0.72, 1.7, 0.7, 0x4fd8ef);
  g.userData.kind = "cool";
  return g;
}

function buildCDU() {
  const g = new THREE.Group();
  const w = 1.0, d = 0.9, h = 1.98;
  skid(g, w, d, MAT.black);
  round(w, h - 0.12, d, MAT.dark, 0, (h - 0.12) / 2 + 0.08, 0, g, 0.03);
  const face = new THREE.MeshStandardMaterial({
    map: deviceFaceTexture("cdu"), emissiveMap: deviceFaceTexture("cdu"),
    emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.5, metalness: 0.3,
  });
  plane(w * 0.88, h * 0.82, face, 0, h * 0.51, d / 2 + 0.006, g);
  // pipes up
  for (const sx of [-0.28, 0.28]) {
    cableTube(g, [
      [sx, h - 0.1, -0.2], [sx * 1.1, h + 0.3, -0.28], [sx * 1.2, h + 0.7, -0.1],
    ], 0.028, sx < 0 ? MAT.steel : MAT.cyanEm);
  }
  box(0.03, h * 0.8, 0.02, MAT.cyanEm, -w * 0.43, h * 0.5, d / 2 + 0.02, g, false);
  beacon(g, w * 0.36, h + 0.04, d * 0.3, 0x4fd8ef);
  g.userData.kind = "cool";
  return g;
}

function buildImmersion() {
  const g = new THREE.Group();
  skid(g, 1.9, 1.9, MAT.steelDark);
  // outer tank
  round(1.8, 1.0, 1.8, MAT.dark, 0, 0.62, 0, g, 0.04);
  // liquid
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b5566, emissive: 0x0f7c8f, emissiveIntensity: 0.4,
    metalness: 0.2, roughness: 0.12, transparent: true, opacity: 0.82,
  });
  box(1.6, 0.06, 1.6, liquidMat, 0, 1.0, 0, g, false);
  // glass lid
  const lid = box(1.72, 0.04, 1.72, MAT.glass, 0, 1.18, 0, g, false);
  lid.castShadow = false;
  // clamps
  for (let i = 0; i < 4; i++) {
    box(0.16, 0.08, 0.14, MAT.steel, (i % 2 ? 1 : -1) * 0.78, 1.18, (i < 2 ? 1 : -1) * 0.54, g);
  }
  // edge trim
  box(1.84, 0.05, 0.05, MAT.cyanEm, 0, 1.14, 0.9, g, false);
  // pipes
  cableTube(g, [
    [-0.86, 1.0, -0.7], [-1.05, 0.7, -0.8], [-1.0, 0.2, -0.7], [-0.86, 0.05, -0.6],
  ], 0.05, MAT.steel);
  cableTube(g, [
    [0.86, 0.95, -0.7], [1.05, 0.65, -0.8], [1.0, 0.18, -0.7], [0.86, 0.05, -0.6],
  ], 0.04, MAT.cyanEm);
  sign(g, "IMMERSION", "100 kW · SEALED", "#4fd8ef", 0.7, 0.18, 0, 0.55, 0.905);
  beacon(g, 0.7, 1.25, 0.7, 0x4fd8ef);
  // bubbles
  const bubMat = new THREE.MeshBasicMaterial({ color: 0x7fe8f5, transparent: true, opacity: 0.45 });
  const bubbles = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.012 + Math.random() * 0.016, 6, 5), bubMat);
    b.position.set((Math.random() - 0.5) * 1.2, 1.02, (Math.random() - 0.5) * 1.2);
    b.userData.phase = Math.random();
    bubbles.add(b);
  }
  g.add(bubbles);
  g.userData.bubbles = bubbles;
  g.userData.kind = "cool";
  return g;
}

function buildCoolingTower() {
  const g = new THREE.Group();
  skid(g, 2.9, 1.9, MAT.steelDark);
  const body = round(2.8, 1.65, 1.8, MAT.offwhite, 0, 0.95, 0, g, 0.04);
  body.castShadow = true;
  // louvers
  const lm = new THREE.MeshStandardMaterial({ map: louverTexture("#1a2128"), metalness: 0.2, roughness: 0.7 });
  plane(2.4, 1.0, lm, 0, 0.9, 0.905, g);
  plane(1.5, 1.0, lm, -1.405, 0.9, 0, g, 0, -Math.PI / 2);
  plane(1.5, 1.0, lm, 1.405, 0.9, 0, g, 0, Math.PI / 2);
  // top fan
  fan(g, 0.85, 0, 1.8, 0, "y", 0x4fd8ef);
  // safety cage
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    box(0.035, 0.55, 0.035, MAT.yellow, Math.cos(a) * 0.95, 2.1, Math.sin(a) * 0.95, g);
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.025, 6, 40), MAT.yellow);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 2.38;
  g.add(rail);
  // pipes + control
  cyl(0.14, 0.14, 0.8, MAT.steel, -1.2, 0.35, -0.75, g, 0, Math.PI / 2);
  box(0.42, 0.5, 0.04, MAT.dark, 0.85, 0.8, 0.92, g);
  sign(g, "COOLING TOWER", "180 kW · HYBRID", "#4fd8ef", 0.9, 0.24, -0.5, 0.55, 0.91);
  beacon(g, 1.1, 1.8, 0.75, 0x4fd8ef);
  g.userData.kind = "cool";
  return g;
}

/* ── network / facility ───────────────────────────────────── */
function buildNetwork(core = false) {
  const g = new THREE.Group();
  const w = 0.84, d = 0.78, h = core ? 1.8 : 1.58;
  skid(g, w, d, MAT.black);
  round(w, h - 0.1, d, MAT.dark, 0, (h - 0.1) / 2 + 0.06, 0, g, 0.03);
  const face = new THREE.MeshStandardMaterial({
    map: switchFaceTexture(core), emissiveMap: switchFaceTexture(core),
    emissive: 0xffffff, emissiveIntensity: 0.38, roughness: 0.45, metalness: 0.3,
  });
  plane(w * 0.9, h * 0.84, face, 0, h * 0.52, d / 2 + 0.006, g);
  box(0.02, h * 0.8, 0.02, MAT.blueEm, -w * 0.44, h * 0.5, d / 2 + 0.02, g, false);
  // cable arc
  cableTube(g, [
    [w * 0.2, h - 0.1, d / 2], [w * 0.7, h - 0.02, d * 0.3], [w * 0.72, 0.4, -d * 0.1], [w * 0.3, 0.2, -d * 0.3],
  ], 0.014, MAT.rubber);
  beacon(g, w * 0.34, h + 0.03, d * 0.24, 0x4b9bff);
  g.userData.kind = "net";
  return g;
}

function buildUplink() {
  const g = new THREE.Group();
  const w = 0.84, d = 0.78, h = 1.86;
  skid(g, w, d, MAT.black);
  round(w, h - 0.1, d, MAT.dark, 0, (h - 0.1) / 2 + 0.06, 0, g, 0.03);
  const faceMat = new THREE.MeshStandardMaterial({
    map: deviceFaceTexture("uplink"), emissiveMap: deviceFaceTexture("uplink"),
    emissive: 0xffffff, emissiveIntensity: 0.34, roughness: 0.45, metalness: 0.3,
  });
  plane(w * 0.88, h * 0.82, faceMat, 0, h * 0.52, d / 2 + 0.006, g);
  // fibre coil outside
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 6, 24), MAT.purpleEm);
  coil.position.set(w * 0.32, 0.32, d / 2 + 0.06);
  g.add(coil);
  const coil2 = coil.clone();
  coil2.scale.setScalar(0.72);
  coil2.position.set(-w * 0.28, 0.3, d / 2 + 0.06);
  g.add(coil2);
  box(0.02, h * 0.8, 0.02, MAT.purpleEm, -w * 0.44, h * 0.5, d / 2 + 0.02, g, false);
  beacon(g, w * 0.34, h + 0.03, d * 0.24, 0xa77bff);
  g.userData.kind = "net";
  return g;
}

function buildWorkbench() {
  const g = new THREE.Group();
  // bench
  box(1.82, 0.07, 0.86, MAT.wood, 0, 0.95, 0, g);
  box(1.78, 0.04, 0.82, MAT.steelDark, 0, 0.9, 0, g);
  for (const sx of [-0.82, 0.82]) {
    for (const sz of [-0.34, 0.34]) {
      box(0.06, 0.88, 0.06, MAT.steelDark, sx, 0.47, sz, g);
    }
  }
  box(1.7, 0.05, 0.06, MAT.steelDark, 0, 0.22, 0.33, g);
  // drawer unit
  box(0.52, 0.62, 0.58, MAT.dark, -0.55, 0.35, -0.02, g);
  for (let i = 0; i < 3; i++) {
    box(0.46, 0.02, 0.02, MAT.steel, -0.55, 0.18 + i * 0.18, 0.285, g, false);
    box(0.12, 0.02, 0.02, MAT.steel, -0.55, 0.18 + i * 0.18, 0.3, g, false);
  }
  // red toolchest on bench
  box(0.5, 0.28, 0.36, MAT.red, 0.5, 1.12, -0.12, g);
  for (let i = 0; i < 2; i++) box(0.44, 0.015, 0.02, MAT.steel, 0.5, 1.06 + i * 0.09, 0.065, g, false);
  // blade on bench
  box(0.58, 0.06, 0.4, MAT.shell, -0.2, 1.02, 0.1, g);
  for (let i = 0; i < 5; i++) box(0.02, 0.018, 0.3, MAT.greenEm, -0.42 + i * 0.1, 1.05, 0.1, g, false);
  // anti-static mat
  box(0.72, 0.008, 0.42, MAT.dark2, 0.12, 0.995, 0.18, g);
  // pegboard
  const peg = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.8, metalness: 0.05 });
  box(1.7, 0.85, 0.035, peg, 0, 1.44, -0.36, g);
  for (let i = 0; i < 8; i++) box(0.05, 0.16, 0.02, MAT.steelDark, -0.66 + i * 0.18, 1.48, -0.335, g, false);
  // monitor
  box(0.06, 0.28, 0.06, MAT.steelDark, 0.62, 1.16, -0.28, g);
  box(0.56, 0.34, 0.04, MAT.black, 0.62, 1.45, -0.28, g);
  deviceScreen(g, "blade", 0.5, 0.28, 0.62, 1.45, -0.255);
  // lamp
  cyl(0.02, 0.02, 0.5, MAT.steelDark, -0.74, 1.22, -0.3, g, 0.2, 0);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.16, 16, 1, true), MAT.dark);
  shade.position.set(-0.66, 1.48, -0.2);
  g.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), MAT.amberEm);
  bulb.position.set(-0.66, 1.42, -0.2);
  g.add(bulb);
  // small light pool
  const lampLight = new THREE.PointLight(0xffcf8a, 2.2, 2.4, 2);
  lampLight.position.set(-0.66, 1.36, -0.2);
  g.add(lampLight);
  // stool
  cyl(0.2, 0.2, 0.05, MAT.dark, 0.3, 0.62, 0.62, g);
  cyl(0.035, 0.035, 0.6, MAT.steel, 0.3, 0.3, 0.62, g);
  g.userData.kind = "facility";
  return g;
}

function buildBotStation() {
  const g = new THREE.Group();
  const w = 0.86, d = 0.86, h = 1.24;
  skid(g, w, d, MAT.black);
  round(w, h, d, MAT.dark, 0, h / 2 + 0.06, 0, g, 0.04);
  // hatch
  box(0.66, 0.6, 0.02, MAT.dark2, 0, 0.55, d / 2 + 0.005, g);
  const hatMat = box(0.32, 0.16, 0.012, MAT.purpleEm, 0, 0.72, d / 2 + 0.02, g, false);
  // charging pad
  box(0.7, 0.06, 0.7, MAT.shell, 0, h + 0.1, 0, g);
  box(0.5, 0.012, 0.5, MAT.purpleEm, 0, h + 0.14, 0, g, false);
  for (let i = 0; i < 4; i++) {
    box(0.02, 0.012, 0.3, MAT.cyanEm, -0.15 + i * 0.1, h + 0.145, 0, g, false);
  }
  // drone
  const drone = new THREE.Group();
  drone.position.set(0, h + 0.62, 0);
  const bodyD = box(0.26, 0.1, 0.26, MAT.offwhite, 0, 0, 0, drone);
  box(0.18, 0.06, 0.18, MAT.dark, 0, -0.07, 0, drone);
  const eye = box(0.06, 0.03, 0.02, MAT.blueEm, 0, 0, 0.14, drone, false);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(0.03, 0.02, 0.03, MAT.steelDark, sx * 0.2, 0, sz * 0.2, drone);
      const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 4, 16), MAT.steelDark);
      rotor.rotation.x = Math.PI / 2;
      rotor.position.set(sx * 0.26, 0.04, sz * 0.26);
      drone.add(rotor);
      if (!drone.userData.rotors) drone.userData.rotors = [];
      drone.userData.rotors.push(rotor);
    }
  }
  // scan cone
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.36, 0.55, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xa77bff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }),
  );
  cone.position.set(0, -0.34, 0);
  drone.add(cone);
  g.add(drone);
  g.userData.drone = drone;
  sign(g, "BOT STATION", "MX-7 · AUTO SERVICE", "#a77bff", 0.5, 0.15, 0, 0.4, d / 2 + 0.02);
  beacon(g, w * 0.34, h + 0.1, d * 0.3, 0xa77bff);
  g.userData.kind = "facility";
  return g;
}

function buildPatchPanel() {
  const g = new THREE.Group();
  const w = 0.84, d = 0.66, h = 1.46;
  skid(g, w, d, MAT.black);
  round(w, h - 0.1, d, MAT.dark, 0, (h - 0.1) / 2 + 0.06, 0, g, 0.03);
  // 24 ports: 3 rows of 8, each with a tiny numbered bezel
  const portMat = new THREE.MeshStandardMaterial({ color: 0x071018, metalness: 0.2, roughness: 0.4 });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x03140a, emissive: 0x4b9bff, emissiveIntensity: 1.4 });
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 8; col++) {
      const px = -w * 0.36 + col * (w * 0.72 / 7);
      const py = 0.42 + row * 0.32;
      box(0.055, 0.08, 0.012, portMat, px, py, d / 2 + 0.012, g, false);
      box(0.006, 0.006, 0.004, ledMat, px + 0.018, py + 0.028, d / 2 + 0.021, g, false);
      // cable loop from the back into the tray
      if ((row + col) % 3 === 0) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 4, 12), MAT.blueEm);
        loop.position.set(px, py - 0.07, d / 2 + 0.03);
        loop.rotation.x = Math.PI / 2;
        g.add(loop);
      }
    }
  }
  // label strip
  box(w * 0.78, 0.09, 0.008, MAT.offwhite, 0, 0.25, d / 2 + 0.008, g, false);
  sign(g, "PATCH 24", "PASSIVE · TIA-568", "#4b9bff", 0, 0.1, 0, 0.42, d / 2 + 0.02);
  beacon(g, w * 0.34, h + 0.03, d * 0.24, 0x4b9bff);
  g.userData.kind = "net";
  return g;
}

function buildPDU() {
  const g = new THREE.Group();
  const w = 0.62, d = 0.56, h = 1.52;
  skid(g, w, d, MAT.black);
  round(w, h - 0.1, d, MAT.dark, 0, (h - 0.1) / 2 + 0.06, 0, g, 0.03);
  // breaker
  box(0.4, 0.16, 0.03, MAT.shell, 0, h - 0.33, d / 2 + 0.01, g, false);
  box(0.08, 0.08, 0.03, MAT.red, 0.1, h - 0.33, d / 2 + 0.03, g, false);
  box(0.08, 0.08, 0.03, MAT.steel, -0.05, h - 0.33, d / 2 + 0.03, g, false);
  // 8 outlets in two columns
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const px = col === 0 ? -0.14 : 0.14;
      const py = 0.45 + row * 0.24;
      box(0.13, 0.13, 0.025, MAT.black, px, py, d / 2 + 0.02, g, false);
      box(0.025, 0.065, 0.01, MAT.steel, px - 0.03, py, d / 2 + 0.036, g, false);
      box(0.025, 0.065, 0.01, MAT.steel, px + 0.03, py, d / 2 + 0.036, g, false);
      box(0.006, 0.006, 0.004, MAT.greenEm, px + 0.05, py + 0.05, d / 2 + 0.036, g, false);
    }
  }
  // thick feed cable into the top
  cableTube(g, [
    [0, h - 0.02, -d * 0.1], [0.28, h + 0.1, -d * 0.3], [0.48, 0.55, -d * 0.4], [0.52, 0.08, -d * 0.5],
  ], 0.026, MAT.rubber);
  sign(g, "PDU 8", "8 OUTLETS · 16 A", "#f2b544", 0, 0.1, 0, 0.36, d / 2 + 0.02);
  beacon(g, w * 0.34, h + 0.03, d * 0.24, 0xf2b544);
  g.userData.kind = "power";
  return g;
}

function buildManifold() {
  const g = new THREE.Group();
  const w = 0.92, d = 0.6, h = 1.12;
  skid(g, w, d, MAT.black);
  round(w, 0.18, d, MAT.steelDark, 0, 0.15, 0, g, 0.03);
  // supply / return drums
  cyl(0.16, 0.16, 0.8, MAT.steel, -0.22, 0.58, 0, g, 0, 0);
  cyl(0.16, 0.16, 0.8, MAT.steel, 0.22, 0.58, 0, g, 0, 0);
  // blue/red bands
  for (const [x, mat] of [[-0.22, MAT.blueEm], [0.22, MAT.redEm]]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.163, 0.018, 6, 20), mat);
    band.position.set(x, 0.9, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
  }
  // 8 valve branches
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const z = -0.18 + i * 0.12;
      box(0.2, 0.025, 0.025, MAT.steel, side * 0.43, 0.55 + i * 0.09, z, g, false);
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 8), MAT.cyanEm);
      valve.position.set(side * 0.54, 0.55 + i * 0.09, z);
      valve.rotation.z = Math.PI / 2;
      g.add(valve);
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.009, 4, 12), MAT.rubber);
      hose.position.set(side * 0.59, 0.52 + i * 0.09, z);
      hose.rotation.y = Math.PI / 2;
      g.add(hose);
    }
  }
  // pump box
  box(0.28, 0.22, 0.16, MAT.dark2, 0, 0.3, d / 2 - 0.02, g);
  const pumpLed = box(0.03, 0.03, 0.01, MAT.greenEm, 0.08, 0.32, d / 2 + 0.07, g, false);
  pumpLed.userData.isLed = true;
  sign(g, "MANIFOLD", "8 PORTS · LIQUID", "#4fd8ef", 0, 0.08, 0, 0.4, d / 2 + 0.02);
  beacon(g, -0.38, h + 0.02, 0.2, 0x4fd8ef);
  g.userData.kind = "cool";
  return g;
}

/* ── public API ────────────────────────────────────────────── */
export function rackLabelTexture({ name, tier, status, detail, accent = "#f2b544", tone = "ok" }) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const x = c.getContext("2d");
  const rr = (x0, y0, w, h, r) => {
    x.beginPath();
    x.moveTo(x0 + r, y0);
    x.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
    x.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
    x.arcTo(x0, y0 + h, x0, y0, r);
    x.arcTo(x0, y0, x0 + w, y0, r);
    x.closePath();
  };
  x.clearRect(0, 0, 512, 160);
  x.fillStyle = "rgba(5, 12, 19, 0.92)";
  rr(4, 4, 504, 152, 10);
  x.fill();
  x.strokeStyle = "rgba(126, 162, 194, 0.34)";
  x.lineWidth = 2;
  rr(4, 4, 504, 152, 10);
  x.stroke();
  x.fillStyle = accent;
  x.fillRect(4, 4, 8, 152);

  x.textAlign = "left";
  x.fillStyle = accent;
  x.font = "700 22px Bahnschrift, Arial, sans-serif";
  x.fillText(tier, 28, 40);
  x.fillStyle = "#e8f1fa";
  x.font = "700 30px Bahnschrift, Arial, sans-serif";
  x.fillText(name.toUpperCase(), 28, 78);

  const color = tone === "bad" ? "#ff5f54" : tone === "warn" ? "#f2b544" : tone === "train" ? "#a77bff" : "#43dd9a";
  x.fillStyle = color;
  x.beginPath();
  x.arc(34, 116, 7, 0, Math.PI * 2);
  x.fill();
  x.font = "600 22px Consolas, monospace";
  x.fillText(status.toUpperCase(), 50, 124);
  x.textAlign = "right";
  x.fillStyle = "#8ba0b5";
  x.font = "500 20px Consolas, monospace";
  x.fillText(detail, 486, 124);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function buildModel(type) {
  const def = ITEMS[type];
  if (!def) throw new Error("Unknown model " + type);
  let g;
  switch (type) {
    case "starter":
    case "standard":
    case "enterprise":
    case "hpc":
    case "aipod":
    case "mainframe":
    case "modular":
    case "storage":
    case "allflash":
      g = buildRack(def); break;
    case "diesel": g = buildDiesel(); break;
    case "gas": g = buildGasGen(); break;
    case "turbine": g = buildTurbine(); break;
    case "micro": g = buildReactor(false); break;
    case "mini": g = buildReactor(true); break;
    case "ups": g = buildUPS(); break;
    case "airhandler": g = buildAirHandler(); break;
    case "chiller": g = buildChiller(); break;
    case "cdu": g = buildCDU(); break;
    case "immersion": g = buildImmersion(); break;
    case "coolingtower": g = buildCoolingTower(); break;
    case "netswitch": g = buildNetwork(false); break;
    case "coreswitch": g = buildNetwork(true); break;
    case "patchpanel": g = buildPatchPanel(); break;
    case "pdu": g = buildPDU(); break;
    case "manifold": g = buildManifold(); break;
    case "uplink": g = buildUplink(); break;
    case "workbench": g = buildWorkbench(); break;
    case "botstation": g = buildBotStation(); break;
    default: g = new THREE.Group();
  }
  g.userData.type = type;
  g.userData.def = def;
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.castShadow !== false;
  });
  return g;
}

export function animateModel(group, t, state = {}) {
  if (!group) return;
  const u = group.userData;
  if (u.rotors) for (const r of u.rotors) r.rotation.z += 0.045;
  if (u.bubbles) {
    for (const b of u.bubbles.children) {
      b.position.y = 1.03 + ((t * 0.18 + b.userData.phase) % 1) * 0.1;
      b.material.opacity = 0.3;
    }
  }
  if (u.drone) {
    u.drone.position.y = 1.92 + Math.sin(t * 1.6) * 0.05;
    u.drone.rotation.y = Math.sin(t * 0.4) * 0.18;
    if (u.drone.userData.rotors) for (const r of u.drone.userData.rotors) r.rotation.z = t * 26;
  }
  if (u.beaconMat) {
    const bad = state.offline || state.fault;
    const warn = state.warn;
    let target = bad ? 2.2 + Math.sin(t * 7) * 1.4 : warn ? 0.9 : 0.16;
    u.beaconMat.emissiveIntensity = target;
  }
  if (u.activity) {
    const base = u.activity.userData.baseHex || 0x4fd8ef;
    u.activity.emissive.setHex(state.offline ? 0x3a1512 : base);
    u.activity.emissiveIntensity = state.offline ? 0.12 : 1.1 + Math.sin(t * 2.2 + (group.position.x + group.position.z)) * 0.45;
  }
  if (u.warnMat) {
    u.warnMat.opacity = state.offline ? 0.10 + Math.sin(t * 3) * 0.03 : 0;
  }
  if (u.smoke) {
    u.smoke.group.visible = !!state.fault;
    if (state.fault) {
      for (const puff of u.smoke.puffs) {
        const p = (t * 0.35 + puff.userData.phase) % 1;
        puff.position.set(Math.sin(p * 6 + puff.userData.phase * 9) * 0.08, p * 0.8, Math.cos(p * 4) * 0.06);
        puff.material.opacity = Math.max(0, 0.32 * (1 - p));
        puff.scale.setScalar(0.22 + p * 0.5);
      }
    }
  }
}

export function disposeModel(group) {
  group.traverse((o) => {
    if (o.isMesh) {
      o.geometry?.dispose();
      if (o.material && o.material.__clonedForGhost) o.material.dispose();
    }
  });
}
