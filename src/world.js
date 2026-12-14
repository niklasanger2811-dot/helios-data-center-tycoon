import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { SITES, siteById } from "./data.js";

const std = (color, metalness = 0.4, roughness = 0.55) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });

const M = {
  steel: std(0x4a545e, 0.85, 0.35),
  steelDark: std(0x272f37, 0.8, 0.4),
  steelLight: std(0x8a949d, 0.8, 0.35),
  black: std(0x080b0f, 0.3, 0.7),
  rubber: std(0x0c0f12, 0.05, 0.92),
  concrete: std(0x3b4248, 0.1, 0.9),
  white: std(0xc8d0d6, 0.2, 0.6),
  offWhite: std(0xe2e6e8, 0.15, 0.55),
  yellow: std(0xd7a02b, 0.3, 0.5),
  red: std(0x9e322c, 0.3, 0.5),
  bluePaint: std(0x2b6f86, 0.5, 0.45),
  wood: std(0x4a3a2b, 0.05, 0.8),
  woodLight: std(0x9a6f45, 0.05, 0.72),
  screen: std(0x07121b, 0.2, 0.3),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x9ec4e8, metalness: 0.1, roughness: 0.06, transparent: true, opacity: 0.16,
    side: THREE.DoubleSide, depthWrite: false,
  }),
  glassClear: new THREE.MeshPhysicalMaterial({
    color: 0xcfe2f2, metalness: 0.05, roughness: 0.04, transparent: true, opacity: 0.1,
    side: THREE.DoubleSide, depthWrite: false,
  }),
  emissiveGreen: new THREE.MeshStandardMaterial({ color: 0x02140a, emissive: 0x63e6a0, emissiveIntensity: 1.7 }),
  emissiveAmber: new THREE.MeshStandardMaterial({ color: 0x140d02, emissive: 0xf2b544, emissiveIntensity: 1.5 }),
  emissiveRed: new THREE.MeshStandardMaterial({ color: 0x180302, emissive: 0xff4030, emissiveIntensity: 1.8 }),
  emissiveBlue: new THREE.MeshStandardMaterial({ color: 0x03101a, emissive: 0x7cc6ff, emissiveIntensity: 2.0 }),
  emissiveCool: new THREE.MeshStandardMaterial({ color: 0x0a1014, emissive: 0xcfe8ff, emissiveIntensity: 2.6 }),
  emissiveMagenta: new THREE.MeshStandardMaterial({ color: 0x14040f,   emissive: 0xff3fae, emissiveIntensity: 1.6 }),
};

/* ── textures ──────────────────────────────────────────────── */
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

/* Grayscale copy of a surface texture. Used as a bump map so seams, joints
   and grime catch the light instead of looking painted on. */
function bumpTexture(src, rx, ry) {
  // Half resolution is enough for a bump map and keeps the texture budget low.
  const bw = Math.max(64, Math.round(src.width / 2));
  const bh = Math.max(64, Math.round(src.height / 2));
  const c = canvas(bw, bh);
  const x = c.getContext("2d");
  x.filter = "grayscale(1) contrast(1.35) brightness(1.08)";
  x.drawImage(src, 0, 0, bw, bh);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}

function floorBump(kind, rx, ry) {
  const key = `fbump:${kind}:${rx}:${ry}`;
  if (TEX.has(key)) return TEX.get(key);
  const t = bumpTexture(floorTexture(kind, rx, ry).image, rx, ry);
  TEX.set(key, t);
  return t;
}

function wallBump(kind, rx, ry) {
  const key = `wbump:${kind}:${rx}:${ry}`;
  if (TEX.has(key)) return TEX.get(key);
  const t = bumpTexture(wallTexture(kind, rx, ry).image, rx, ry);
  TEX.set(key, t);
  return t;
}

function ceilingTexture(kind, rx, ry) {
  const key = `ceil:${kind}:${rx}:${ry}`;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(1024, 1024);
  const x = c.getContext("2d");

  if (kind === "tile") {
    x.fillStyle = "#c2c7c9";
    x.fillRect(0, 0, 1024, 1024);
    const step = 1024 / 10;
    for (let ix = 0; ix < 10; ix++) {
      for (let iy = 0; iy < 10; iy++) {
        const v = Math.random() * 14 - 7;
        x.fillStyle = `rgb(${196 + v},${201 + v},${203 + v})`;
        x.fillRect(ix * step + 3, iy * step + 3, step - 6, step - 6);
        x.fillStyle = "rgba(255,255,255,.28)";
        x.fillRect(ix * step + 6, iy * step + 6, step - 12, 4);
        if ((ix * 5 + iy * 7) % 23 === 0) {
          const g = x.createRadialGradient(ix * step + step / 2, iy * step + step / 2, 2, ix * step + step / 2, iy * step + step / 2, step * 0.5);
          g.addColorStop(0, "rgba(80,86,88,.18)");
          g.addColorStop(1, "rgba(80,86,88,0)");
          x.fillStyle = g;
          x.fillRect(ix * step, iy * step, step, step);
        }
      }
    }
    x.strokeStyle = "rgba(58,64,68,.55)"; x.lineWidth = 5;
    for (let i = 0; i <= 10; i++) {
      x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, 1024); x.stroke();
      x.beginPath(); x.moveTo(0, i * step); x.lineTo(1024, i * step); x.stroke();
    }
    x.strokeStyle = "rgba(255,255,255,.18)"; x.lineWidth = 1.5;
    for (let i = 0; i <= 10; i++) {
      x.beginPath(); x.moveTo(i * step + 3, 0); x.lineTo(i * step + 3, 1024); x.stroke();
      x.beginPath(); x.moveTo(0, i * step + 3); x.lineTo(1024, i * step + 3); x.stroke();
    }
  } else if (kind === "deck") {
    x.fillStyle = "#30363c";
    x.fillRect(0, 0, 1024, 1024);
    for (let py = 0; py < 1024; py += 32) {
      const g = x.createLinearGradient(0, py, 0, py + 32);
      g.addColorStop(0, "#4a5259");
      g.addColorStop(0.4, "#3a4248");
      g.addColorStop(0.75, "#252b30");
      g.addColorStop(1, "#1c2126");
      x.fillStyle = g;
      x.fillRect(0, py, 1024, 32);
      x.fillStyle = "rgba(255,255,255,.09)";
      x.fillRect(0, py + 2, 1024, 2);
      x.fillStyle = "rgba(0,0,0,.35)";
      x.fillRect(0, py + 30, 1024, 2);
    }
    for (let px = 0; px <= 1024; px += 256) {
      x.fillStyle = "rgba(0,0,0,.4)";
      x.fillRect(px - 2, 0, 5, 1024);
      x.fillStyle = "rgba(255,255,255,.1)";
      x.fillRect(px + 3, 0, 1, 1024);
    }
    for (let i = 0; i < 14; i++) {
      const px = Math.random() * 1024;
      const g = x.createLinearGradient(0, 0, 0, 1024);
      g.addColorStop(0, "rgba(80,58,38,.18)");
      g.addColorStop(0.7, "rgba(80,58,38,.03)");
      g.addColorStop(1, "rgba(80,58,38,0)");
      x.fillStyle = g;
      x.fillRect(px, 0, Math.random() * 26 + 4, 1024);
    }
    for (let i = 0; i < 40; i++) {
      x.fillStyle = "rgba(0,0,0,.22)";
      x.beginPath(); x.arc(Math.random() * 1024, Math.random() * 1024, 1.6, 0, Math.PI * 2); x.fill();
    }
  } else if (kind === "tech") {
    x.fillStyle = "#211f29";
    x.fillRect(0, 0, 1024, 1024);
    for (let py = 0; py < 1024; py += 20) {
      for (let px = 0; px < 1024; px += 20) {
        x.fillStyle = "rgba(0,0,0,.6)";
        x.beginPath(); x.arc(px + 10, py + 10, 3, 0, Math.PI * 2); x.fill();
        x.fillStyle = "rgba(130,120,160,.09)";
        x.beginPath(); x.arc(px + 9, py + 9, 1.4, 0, Math.PI * 2); x.fill();
      }
    }
    for (let px = 0; px <= 1024; px += 256) {
      x.fillStyle = "rgba(0,0,0,.55)";
      x.fillRect(px - 2, 0, 5, 1024);
    }
    for (let i = 0; i < 9; i++) {
      const g = x.createLinearGradient(0, 0, 0, 1024);
      g.addColorStop(0, "rgba(255,63,174,.09)");
      g.addColorStop(1, "rgba(255,63,174,0)");
      x.fillStyle = g;
      x.fillRect(Math.random() * 1024, 0, 70 + Math.random() * 120, 1024);
    }
  } else {
    // concrete soffit with formwork seams and tie holes
    x.fillStyle = "#6e7274";
    x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 5200; i++) {
      const g = 90 + Math.random() * 80;
      x.fillStyle = `rgba(${g},${g},${g - 2},${Math.random() * 0.14})`;
      x.beginPath(); x.arc(Math.random() * 1024, Math.random() * 1024, Math.random() * 2.4 + 0.4, 0, Math.PI * 2); x.fill();
    }
    for (let i = 0; i < 22; i++) {
      const px = Math.random() * 1024, py = Math.random() * 1024, r = 40 + Math.random() * 170;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(0,0,0,.1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    x.strokeStyle = "rgba(40,42,43,.5)"; x.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, 1024); x.stroke();
      x.beginPath(); x.moveTo(0, i * 256); x.lineTo(1024, i * 256); x.stroke();
    }
    x.fillStyle = "rgba(35,37,38,.55)";
    for (let px = 64; px < 1024; px += 128) {
      for (let py = 64; py < 1024; py += 128) {
        x.beginPath(); x.arc(px, py, 4, 0, Math.PI * 2); x.fill();
      }
    }
  }
  const t = tex(c, rx, ry);
  TEX.set(key, t);
  return t;
}

function ceilingBump(kind, rx, ry) {
  const key = `cbump:${kind}:${rx}:${ry}`;
  if (TEX.has(key)) return TEX.get(key);
  const t = bumpTexture(ceilingTexture(kind, rx, ry).image, rx, ry);
  TEX.set(key, t);
  return t;
}

/* Soft shadow gradients for wall bases, ceiling corners and floor contact. */
function aoTexture() {
  if (TEX.has("aoStripe")) return TEX.get("aoStripe");
  const c = canvas(64, 256);
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(0,0,0,.6)");
  g.addColorStop(0.22, "rgba(0,0,0,.34)");
  g.addColorStop(0.62, "rgba(0,0,0,.1)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  TEX.set("aoStripe", t);
  return t;
}

function baseGrimeTexture() {
  if (TEX.has("baseGrime")) return TEX.get("baseGrime");
  const c = canvas(64, 256);
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.35, "rgba(0,0,0,.12)");
  g.addColorStop(0.78, "rgba(0,0,0,.34)");
  g.addColorStop(1, "rgba(0,0,0,.5)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  TEX.set("baseGrime", t);
  return t;
}

function shadowTexture() {
  if (TEX.has("contact")) return TEX.get("contact");
  const c = canvas(256, 256);
  const x = c.getContext("2d");
  const g = x.createRadialGradient(128, 128, 6, 128, 128, 126);
  g.addColorStop(0, "rgba(0,0,0,.62)");
  g.addColorStop(0.45, "rgba(0,0,0,.3)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.beginPath(); x.ellipse(128, 128, 126, 126, 0, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  TEX.set("contact", t);
  return t;
}

function contactShadow(root, x, z, w, d, opacity = 0.4) {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTexture(), transparent: true, opacity, depthWrite: false,
  });
  const m = plane(w, d, mat, x, 0.011, z, root, -Math.PI / 2);
  m.renderOrder = 1;
  return m;
}

function hemi(root, sky, ground, intensity) {
  const l = new THREE.HemisphereLight(sky, ground, intensity);
  root.add(l);
  return l;
}

function floorTexture(kind, rx, ry) {
  const key = `floor:${kind}:${rx}:${ry}`;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(1024, 1024);
  const x = c.getContext("2d");

  if (kind === "concrete" || kind === "dark") {
    x.fillStyle = kind === "dark" ? "#26262b" : "#4c4d4c";
    x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 4200; i++) {
      const g = 120 + Math.random() * 90;
      x.fillStyle = `rgba(${g},${g},${g - 4},${Math.random() * 0.14})`;
      x.beginPath();
      x.arc(Math.random() * 1024, Math.random() * 1024, Math.random() * 2.6 + 0.4, 0, Math.PI * 2);
      x.fill();
    }
    // big cloudy stains
    for (let i = 0; i < 26; i++) {
      const px = Math.random() * 1024, py = Math.random() * 1024, r = 40 + Math.random() * 160;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      const dark = Math.random() < 0.6;
      g.addColorStop(0, dark ? "rgba(0,0,0,.13)" : "rgba(210,210,200,.06)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    // oil drips
    for (let i = 0; i < 7; i++) {
      const px = Math.random() * 1024, py = Math.random() * 1024, r = 14 + Math.random() * 46;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(5,6,7,.4)");
      g.addColorStop(0.6, "rgba(5,6,7,.16)");
      g.addColorStop(1, "rgba(5,6,7,0)");
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    // cracks
    x.strokeStyle = "rgba(0,0,0,.22)";
    for (let i = 0; i < 12; i++) {
      x.lineWidth = Math.random() * 1.6 + 0.4;
      let px = Math.random() * 1024, py = Math.random() * 1024;
      x.beginPath(); x.moveTo(px, py);
      for (let s = 0; s < 8; s++) {
        px += (Math.random() - 0.5) * 90;
        py += (Math.random() - 0.5) * 90;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    // saw-cut control joints
    x.strokeStyle = "rgba(0,0,0,.32)"; x.lineWidth = 3;
    for (let i = 0; i <= 2; i++) {
      x.beginPath(); x.moveTo(i * 512, 0); x.lineTo(i * 512, 1024); x.stroke();
      x.beginPath(); x.moveTo(0, i * 512); x.lineTo(1024, i * 512); x.stroke();
    }
  } else if (kind === "tile") {
    x.fillStyle = "#c9cdcd";
    x.fillRect(0, 0, 1024, 1024);
    const step = 1024 / 10;
    for (let ix = 0; ix < 10; ix++) {
      for (let iy = 0; iy < 10; iy++) {
        const v = Math.random();
        x.fillStyle = `rgba(${180 + v * 30},${186 + v * 28},${188 + v * 26},.55)`;
        x.fillRect(ix * step + 2, iy * step + 2, step - 4, step - 4);
        // vent tile
        if ((ix * 7 + iy * 3) % 17 === 0) {
          x.fillStyle = "rgba(60,70,76,.55)";
          for (let gx = 0; gx < 9; gx++) {
            for (let gy = 0; gy < 9; gy++) {
              x.beginPath();
              x.arc(ix * step + 15 + gx * 9, iy * step + 15 + gy * 9, 2, 0, Math.PI * 2);
              x.fill();
            }
          }
        }
        // speckle
        for (let s = 0; s < 24; s++) {
          x.fillStyle = "rgba(0,0,0,.05)";
          x.fillRect(ix * step + Math.random() * step, iy * step + Math.random() * step, 1.4, 1.4);
        }
      }
    }
    x.strokeStyle = "rgba(40,45,48,.4)"; x.lineWidth = 3;
    for (let i = 0; i <= 10; i++) {
      x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, 1024); x.stroke();
      x.beginPath(); x.moveTo(0, i * step); x.lineTo(1024, i * step); x.stroke();
    }
  } else if (kind === "polished") {
    x.fillStyle = "#a9a7a1";
    x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 5200; i++) {
      const g = 120 + Math.random() * 110;
      x.fillStyle = `rgba(${g},${g - 3},${g - 8},${Math.random() * 0.2})`;
      x.beginPath(); x.arc(Math.random() * 1024, Math.random() * 1024, Math.random() * 3 + 0.4, 0, Math.PI * 2); x.fill();
    }
    // soft polish clouds
    for (let i = 0; i < 16; i++) {
      const px = Math.random() * 1024, py = Math.random() * 1024, r = 90 + Math.random() * 220;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(255,255,255,.07)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    // control joints
    x.strokeStyle = "rgba(50,48,44,.4)"; x.lineWidth = 2.5;
    for (let i = 0; i <= 2; i++) {
      x.beginPath(); x.moveTo(i * 512, 0); x.lineTo(i * 512, 1024); x.stroke();
      x.beginPath(); x.moveTo(0, i * 512); x.lineTo(1024, i * 512); x.stroke();
    }
  } else {
    // epoxy (industrial)
    x.fillStyle = "#141a20";
    x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 2600; i++) {
      const px = Math.random() * 1024, py = Math.random() * 1024, r = Math.random() * 46 + 4;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(160,180,200,${Math.random() * 0.035})`);
      g.addColorStop(1, "rgba(160,180,200,0)");
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    for (let i = 0; i < 18; i++) {
      x.strokeStyle = `rgba(0,0,0,${Math.random() * 0.12 + 0.03})`;
      x.lineWidth = Math.random() * 5 + 1;
      x.beginPath();
      const sy = Math.random() * 1024;
      x.moveTo(Math.random() * 1024, sy);
      x.lineTo(Math.random() * 1024, sy + (Math.random() - 0.5) * 60);
      x.stroke();
    }
    const step = 1024 / 10;
    for (let i = 0; i <= 10; i++) {
      x.strokeStyle = "rgba(0,0,0,.34)"; x.lineWidth = 3;
      x.beginPath(); x.moveTo(i * step, 0); x.lineTo(i * step, 1024); x.stroke();
      x.beginPath(); x.moveTo(0, i * step); x.lineTo(1024, i * step); x.stroke();
      x.strokeStyle = "rgba(140,165,185,.045)"; x.lineWidth = 1;
      x.beginPath(); x.moveTo(i * step + 2, 0); x.lineTo(i * step + 2, 1024); x.stroke();
    }
    for (let ix = 0; ix < 10; ix++) {
      for (let iy = 0; iy < 10; iy++) {
        x.fillStyle = "rgba(0,0,0,.35)";
        x.beginPath(); x.arc(ix * step + 8, iy * step + 8, 2, 0, Math.PI * 2); x.fill();
      }
    }
    x.strokeStyle = "rgba(214,160,43,.10)";
    x.lineWidth = 20;
    x.beginPath(); x.moveTo(0, 60); x.lineTo(1024, 60); x.stroke();
  }
  const t = tex(c, rx, ry);
  TEX.set(key, t);
  return t;
}

function wallTexture(kind, rx = 4, ry = 1.4) {
  const key = `wall:${kind}:${rx}:${ry}`;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(1024, 512);
  const x = c.getContext("2d");

  if (kind === "block") {
    x.fillStyle = "#8f8b7d";
    x.fillRect(0, 0, 1024, 512);
    const bw = 256, bh = 128;
    for (let row = 0; row < 4; row++) {
      for (let col = -1; col < 5; col++) {
        const ox = row % 2 ? bw / 2 : 0;
        const px = col * bw + ox, py = row * bh;
        const v = Math.random() * 16 - 8;
        x.fillStyle = `rgb(${143 + v},${139 + v},${125 + v})`;
        x.fillRect(px + 3, py + 3, bw - 6, bh - 6);
        x.fillStyle = "rgba(0,0,0,.14)";
        x.fillRect(px + 3, py + bh - 9, bw - 6, 6);
      }
    }
    // grime streaks and stains
    for (let i = 0; i < 40; i++) {
      const px = Math.random() * 1024;
      const g = x.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, "rgba(30,28,22,.16)");
      g.addColorStop(0.6, "rgba(30,28,22,.05)");
      g.addColorStop(1, "rgba(30,28,22,0)");
      x.fillStyle = g;
      x.fillRect(px, 0, Math.random() * 22 + 3, 512);
    }
    for (let i = 0; i < 16; i++) {
      const px = Math.random() * 1024, py = Math.random() * 512, r = 20 + Math.random() * 70;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(40,38,30,.14)");
      g.addColorStop(1, "rgba(40,38,30,0)");
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
  } else if (kind === "acoustic") {
    x.fillStyle = "#cfd4d6";
    x.fillRect(0, 0, 1024, 512);
    // woven fabric: short fibres in both directions
    for (let i = 0; i < 26000; i++) {
      const light = Math.random() < 0.5;
      x.fillStyle = light
        ? `rgba(255,255,255,${Math.random() * 0.05})`
        : `rgba(40,45,48,${Math.random() * 0.05})`;
      x.fillRect(Math.random() * 1024, Math.random() * 512, Math.random() < 0.5 ? 2 : 1, Math.random() < 0.5 ? 2 : 1);
    }
    // large panel seams, 600 mm apart
    for (let i = 0; i <= 4; i++) {
      x.fillStyle = "rgba(64,72,78,.5)";
      x.fillRect(i * 256 - 2, 0, 4, 512);
      x.fillStyle = "rgba(255,255,255,.65)";
      x.fillRect(i * 256 + 2, 0, 2, 512);
    }
    x.fillStyle = "rgba(64,72,78,.42)";
    x.fillRect(0, 254, 1024, 4);
    x.fillStyle = "rgba(255,255,255,.5)";
    x.fillRect(0, 258, 1024, 2);
    // subtle stains and streaks so the panels are not flat white
    for (let i = 0; i < 26; i++) {
      const px = Math.random() * 1024, py = Math.random() * 512, r = 20 + Math.random() * 90;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, "rgba(95,102,106,.09)");
      g.addColorStop(1, "rgba(95,102,106,0)");
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    for (let i = 0; i < 18; i++) {
      const px = Math.random() * 1024;
      const g = x.createLinearGradient(0, 0, 0, 300);
      g.addColorStop(0, "rgba(70,76,80,.1)");
      g.addColorStop(1, "rgba(70,76,80,0)");
      x.fillStyle = g;
      x.fillRect(px, 0, Math.random() * 14 + 2, 300);
    }
  } else if (kind === "ribbed") {
    x.fillStyle = "#b9bec2";
    x.fillRect(0, 0, 1024, 512);
    for (let px = 0; px < 1024; px += 64) {
      const g = x.createLinearGradient(px, 0, px + 64, 0);
      g.addColorStop(0, "#8e959b");
      g.addColorStop(0.18, "#d5dadd");
      g.addColorStop(0.55, "#c2c8cc");
      g.addColorStop(0.82, "#9aa1a7");
      g.addColorStop(1, "#878e94");
      x.fillStyle = g;
      x.fillRect(px, 0, 64, 512);
      x.fillStyle = "rgba(0,0,0,.22)";
      x.fillRect(px + 61, 0, 3, 512);
    }
    // horizontal seams
    x.strokeStyle = "rgba(0,0,0,.18)"; x.lineWidth = 3;
    for (let py = 0; py <= 512; py += 256) {
      x.beginPath(); x.moveTo(0, py); x.lineTo(1024, py); x.stroke();
    }
    x.fillStyle = "rgba(255,255,255,.05)";
    x.fillRect(0, 0, 1024, 8);
  } else if (kind === "tech") {
    x.fillStyle = "#2a2733";
    x.fillRect(0, 0, 1024, 512);
    for (let py = 12; py < 512; py += 24) {
      for (let px = 12; px < 1024; px += 24) {
        x.fillStyle = "rgba(0,0,0,.55)";
        x.beginPath(); x.arc(px, py, 3.4, 0, Math.PI * 2); x.fill();
        x.fillStyle = "rgba(120,130,150,.12)";
        x.beginPath(); x.arc(px - 1, py - 1, 1.6, 0, Math.PI * 2); x.fill();
      }
    }
    // panel seams + magenta spill from lighting
    for (let px = 0; px <= 1024; px += 256) {
      x.fillStyle = "rgba(0,0,0,.6)"; x.fillRect(px - 2, 0, 5, 512);
    }
    for (let i = 0; i < 8; i++) {
      const g = x.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, "rgba(255,63,174,.05)");
      g.addColorStop(1, "rgba(255,63,174,0)");
      x.fillStyle = g;
      x.fillRect(Math.random() * 1024, 0, 60 + Math.random() * 140, 512);
    }
  } else {
    // industrial painted metal
    x.fillStyle = "#1c232b"; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 1400; i++) {
      x.fillStyle = `rgba(255,255,255,${Math.random() * 0.02})`;
      x.fillRect(Math.random() * 1024, Math.random() * 512, Math.random() * 3 + 1, Math.random() * 2 + 1);
    }
    for (let i = 0; i <= 8; i++) {
      x.strokeStyle = "rgba(0,0,0,.4)"; x.lineWidth = 4;
      x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 512); x.stroke();
      x.strokeStyle = "rgba(255,255,255,.045)"; x.lineWidth = 1;
      x.beginPath(); x.moveTo(i * 128 + 3, 0); x.lineTo(i * 128 + 3, 512); x.stroke();
    }
    x.fillStyle = "rgba(0,0,0,.16)";
    x.fillRect(0, 352, 1024, 54);
    x.fillStyle = "rgba(214,160,43,.08)";
    x.fillRect(0, 352, 1024, 3);
    for (let i = 0; i < 12; i++) {
      const g = x.createLinearGradient(0, 0, 0, 150);
      g.addColorStop(0, "rgba(0,0,0,.14)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g;
      x.fillRect(Math.random() * 1024, 0, Math.random() * 30 + 4, 150);
    }
  }
  const t = tex(c, rx, ry);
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

function grilleTexture(dark = false) {
  const key = "grille" + (dark ? "D" : "L");
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(256, 256);
  const x = c.getContext("2d");
  x.fillStyle = dark ? "#101216" : "#c6ccd1";
  x.fillRect(0, 0, 256, 256);
  for (let y = 8; y < 256; y += 12) {
    x.fillStyle = dark ? "rgba(0,0,0,.85)" : "rgba(58,66,72,.62)";
    x.fillRect(6, y, 244, 5);
    x.fillStyle = dark ? "rgba(150,170,200,.12)" : "rgba(255,255,255,.5)";
    x.fillRect(6, y - 1.6, 244, 1.2);
  }
  x.strokeStyle = dark ? "rgba(120,130,150,.25)" : "rgba(70,80,88,.5)";
  x.lineWidth = 6; x.strokeRect(3, 3, 250, 250);
  const t = tex(c);
  TEX.set(key, t);
  return t;
}

function fenceTexture() {
  if (TEX.has("fence")) return TEX.get("fence");
  const c = canvas(256, 256);
  const x = c.getContext("2d");
  x.clearRect(0, 0, 256, 256);
  x.strokeStyle = "rgba(196,206,216,.8)";
  x.lineWidth = 2.4;
  for (let i = -256; i < 512; i += 30) {
    x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 256, 256); x.stroke();
    x.beginPath(); x.moveTo(i, 256); x.lineTo(i + 256, 0); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1.6);
  t.anisotropy = 4;
  TEX.set("fence", t);
  return t;
}

function leafTexture() {
  if (TEX.has("leaf")) return TEX.get("leaf");
  const c = canvas(512, 512);
  const x = c.getContext("2d");
  x.fillStyle = "#16281a"; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const g = 70 + Math.random() * 90;
    x.fillStyle = `rgba(${20 + Math.random() * 30},${g},${30 + Math.random() * 30},${Math.random() * 0.65 + 0.25})`;
    x.save();
    x.translate(Math.random() * 512, Math.random() * 512);
    x.rotate(Math.random() * Math.PI);
    x.beginPath();
    x.ellipse(0, 0, Math.random() * 9 + 3, Math.random() * 4 + 1.5, 0, 0, Math.PI * 2);
    x.fill();
    x.restore();
  }
  const t = tex(c, 2, 1);
  TEX.set("leaf", t);
  return t;
}

function woodSlatTexture() {
  if (TEX.has("woodSlat")) return TEX.get("woodSlat");
  const c = canvas(1024, 512);
  const x = c.getContext("2d");
  x.fillStyle = "#2a1d13"; x.fillRect(0, 0, 1024, 512);
  for (let px = 0; px < 1024; px += 42) {
    const v = Math.random() * 26;
    x.fillStyle = `rgb(${128 + v},${88 + v * 0.6},${52 + v * 0.4})`;
    x.fillRect(px + 5, 0, 30, 512);
    x.fillStyle = "rgba(255,220,170,.16)";
    x.fillRect(px + 5, 0, 3, 512);
    x.fillStyle = "rgba(0,0,0,.35)";
    x.fillRect(px + 35, 0, 2, 512);
    for (let i = 0; i < 26; i++) {
      x.fillStyle = `rgba(60,38,20,${Math.random() * 0.2})`;
      x.fillRect(px + 5, Math.random() * 512, 30, Math.random() * 2 + 0.5);
    }
  }
  const t = tex(c, 3, 1);
  TEX.set("woodSlat", t);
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
  for (let i = 0; i < 6; i++) {
    x.fillStyle = "rgba(255,255,255,.14)";
    x.beginPath(); x.arc(56 + i * 180, 292, 5, 0, Math.PI * 2); x.fill();
  }
  const t = tex(c);
  TEX.set(key, t);
  return t;
}

function heroSignTexture(title, sub, accent = "#d8a22b", brand = "HELIOS", mark = "") {
  const key = "hero:" + title + sub + mark;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(2048, 512);
  const x = c.getContext("2d");
  x.fillStyle = "#080c11"; x.fillRect(0, 0, 2048, 512);
  const g = x.createRadialGradient(600, 250, 20, 600, 250, 700);
  g.addColorStop(0, `${accent}22`);
  g.addColorStop(1, `${accent}00`);
  x.fillStyle = g; x.fillRect(0, 0, 2048, 512);
  x.fillStyle = "#f2f6fa";
  x.font = "800 180px Bahnschrift, Arial, sans-serif";
  x.letterSpacing = "22px";
  x.fillText(title, 96, 250);
  x.fillStyle = accent;
  x.fillRect(96, 300, 380, 6);
  x.font = "600 40px Consolas, monospace";
  x.fillStyle = "rgba(220,233,245,.75)";
  x.fillText(sub, 100, 372);
  x.fillStyle = "rgba(200,220,240,.22)";
  x.font = "500 26px Consolas, monospace";
  x.fillText(brand + " · 24/7", 104, 428);
  if (mark) {
    x.textAlign = "right";
    x.fillStyle = `${accent}33`;
    x.font = "800 300px Bahnschrift, Arial, sans-serif";
    x.fillText(mark, 1940, 330);
  }
  const t = tex(c);
  TEX.set(key, t);
  return t;
}

function windowTexture(kind) {
  const key = "win:" + kind;
  if (TEX.has(key)) return TEX.get(key);
  const c = canvas(1024, 640);
  const x = c.getContext("2d");

  if (kind === "street") {
    const g = x.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, "#8fa3b4");
    g.addColorStop(0.55, "#c7d3d8");
    g.addColorStop(1, "#b3b8b6");
    x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
    // distant blocks
    for (let i = 0; i < 9; i++) {
      const w = 80 + Math.random() * 130;
      const h = 90 + Math.random() * 180;
      const px = i * 120 - 30;
      x.fillStyle = `rgba(${96 + Math.random() * 30},${102 + Math.random() * 26},${104 + Math.random() * 24},1)`;
      x.fillRect(px, 420 - h, w, h + 40);
      for (let wy = 430 - h; wy < 430; wy += 20) {
        for (let wx = px + 12; wx < px + w - 10; wx += 22) {
          x.fillStyle = "rgba(210,220,225,.22)";
          x.fillRect(wx, wy, 9, 10);
        }
      }
    }
    // asphalt
    x.fillStyle = "#4c4f50"; x.fillRect(0, 455, 1024, 185);
    x.fillStyle = "#8b8e8b"; x.fillRect(0, 440, 1024, 24);
    // kerb + road lines
    x.fillStyle = "rgba(220,220,210,.55)";
    for (let i = 0; i < 12; i++) x.fillRect(i * 96 + 20, 560, 50, 6);
    // parked white van
    x.fillStyle = "#d7d9d6";
    x.fillRect(90, 400, 250, 90);
    x.fillRect(110, 350, 190, 56);
    x.fillStyle = "rgba(70,90,110,.85)";
    x.fillRect(126, 362, 74, 38);
    x.fillRect(208, 362, 74, 38);
    x.fillStyle = "#22262a";
    x.beginPath(); x.arc(150, 492, 20, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(288, 492, 20, 0, Math.PI * 2); x.fill();
    // lamp post
    x.strokeStyle = "#3c4246"; x.lineWidth = 8;
    x.beginPath(); x.moveTo(860, 460); x.lineTo(860, 170); x.stroke();
    x.beginPath(); x.moveTo(860, 175); x.lineTo(930, 175); x.stroke();
    x.fillStyle = "rgba(240,225,180,.85)";
    x.fillRect(915, 176, 26, 10);
    // dirt on glass
    for (let i = 0; i < 40; i++) {
      x.fillStyle = `rgba(30,30,25,${Math.random() * 0.04})`;
      x.fillRect(Math.random() * 1024, Math.random() * 640, Math.random() * 30, Math.random() * 30);
    }
  } else if (kind === "corridor") {
    // clean office corridor seen through glass
    const g = x.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, "#eef3f6"); g.addColorStop(1, "#c9d2d7");
    x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
    // floor
    x.fillStyle = "#aeb6bb"; x.fillRect(0, 500, 1024, 140);
    x.fillStyle = "rgba(255,255,255,.25)";
    for (let i = 0; i < 8; i++) x.fillRect(i * 140, 500, 4, 140);
    // perspective ceiling lights
    for (let i = 0; i < 6; i++) {
      const w = 150 - i * 18;
      x.fillStyle = "rgba(255,255,255,.95)";
      x.fillRect(512 - w / 2, 70 + i * 52, w, 12);
    }
    // side walls with doors
    x.fillStyle = "#b9c3c9";
    x.beginPath(); x.moveTo(0, 0); x.lineTo(260, 210); x.lineTo(260, 500); x.lineTo(0, 640); x.closePath(); x.fill();
    x.fillStyle = "#b9c3c9";
    x.beginPath(); x.moveTo(1024, 0); x.lineTo(764, 210); x.lineTo(764, 500); x.lineTo(1024, 640); x.closePath(); x.fill();
    // end door
    x.fillStyle = "#7d8d94"; x.fillRect(430, 290, 164, 300);
    x.fillStyle = "rgba(220,240,255,.35)"; x.fillRect(444, 306, 136, 260);
    x.fillStyle = "#0b3a2a"; x.fillRect(478, 226, 68, 26);
    x.fillStyle = "#63e6a0"; x.font = "700 18px Consolas, monospace"; x.fillText("EXIT", 490, 245);
    // door frames on side walls
    x.strokeStyle = "rgba(70,80,88,.5)"; x.lineWidth = 3;
    x.beginPath(); x.moveTo(30, 200); x.lineTo(180, 260); x.lineTo(180, 470); x.lineTo(30, 540); x.stroke();
    x.beginPath(); x.moveTo(994, 200); x.lineTo(844, 260); x.lineTo(844, 470); x.lineTo(994, 540); x.stroke();
    // glass reflections
    x.fillStyle = "rgba(255,255,255,.10)";
    x.beginPath(); x.moveTo(0, 0); x.lineTo(320, 0); x.lineTo(80, 640); x.lineTo(0, 640); x.closePath(); x.fill();
  } else if (kind === "atrium") {
    const g = x.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, "#cfe4f4"); g.addColorStop(0.6, "#e7f2f7"); g.addColorStop(1, "#d8e6dc");
    x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
    // glass roof structure
    x.strokeStyle = "rgba(255,255,255,.65)"; x.lineWidth = 6;
    for (let i = 0; i < 7; i++) {
      x.beginPath(); x.moveTo(i * 170, 0); x.lineTo(300 + i * 70, 640); x.stroke();
    }
    x.strokeStyle = "rgba(255,255,255,.4)"; x.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      x.beginPath(); x.moveTo(0, 150 + i * 130); x.lineTo(1024, 120 + i * 130); x.stroke();
    }
    // big trees
    for (let t = 0; t < 4; t++) {
      const bx = 120 + t * 250, by = 470;
      x.fillStyle = "#4a3a2b"; x.fillRect(bx - 7, by - 170, 14, 170);
      for (let i = 0; i < 12; i++) {
        const gx = bx + (Math.random() - 0.5) * 150;
        const gy = by - 190 - Math.random() * 120;
        const r = 34 + Math.random() * 34;
        const gg = x.createRadialGradient(gx, gy, 0, gx, gy, r);
        gg.addColorStop(0, "rgba(90,150,90,.9)");
        gg.addColorStop(1, "rgba(60,110,70,0)");
        x.fillStyle = gg;
        x.beginPath(); x.arc(gx, gy, r, 0, Math.PI * 2); x.fill();
      }
    }
    // floor and railing
    x.fillStyle = "#c3c8c1"; x.fillRect(0, 540, 1024, 100);
    x.fillStyle = "rgba(120,130,124,.5)";
    for (let i = 0; i < 30; i++) x.fillRect(i * 36, 540, 2, 100);
  } else {
    // night skyline
    const g = x.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, "#03050c");
    g.addColorStop(0.45, "#081526");
    g.addColorStop(0.72, "#0e2236");
    g.addColorStop(1, "#132b40");
    x.fillStyle = g; x.fillRect(0, 0, 1024, 640);
    for (let i = 0; i < 160; i++) {
      x.fillStyle = `rgba(210,230,255,${Math.random() * 0.5 + 0.08})`;
      x.fillRect(Math.random() * 1024, Math.random() * 300, Math.random() * 2 + 1, Math.random() * 2 + 1);
    }
    const mg = x.createRadialGradient(820, 120, 5, 820, 120, 120);
    mg.addColorStop(0, "rgba(220,236,255,.9)");
    mg.addColorStop(0.16, "rgba(210,230,255,.85)");
    mg.addColorStop(0.2, "rgba(180,215,255,.25)");
    mg.addColorStop(1, "rgba(140,190,255,0)");
    x.fillStyle = mg; x.beginPath(); x.arc(820, 120, 120, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#e6f0ff"; x.beginPath(); x.arc(820, 120, 28, 0, Math.PI * 2); x.fill();
    let start = -40;
    while (start < 1064) {
      const w = 50 + Math.random() * 100;
      const h = 100 + Math.random() * 300;
      x.fillStyle = "#050a10";
      x.fillRect(start, 640 - h, w, h);
      for (let wy = 640 - h + 20; wy < 620; wy += 18) {
        for (let wx = start + 10; wx < start + w - 10; wx += 16) {
          if (Math.random() < 0.18) {
            x.fillStyle = Math.random() < 0.7 ? "rgba(242,200,120,.45)" : "rgba(120,190,240,.4)";
            x.fillRect(wx, wy, 5, 7);
          }
        }
      }
      start += w + 8 + Math.random() * 18;
    }
    const hz = x.createLinearGradient(0, 440, 0, 640);
    hz.addColorStop(0, "rgba(20,50,75,0)");
    hz.addColorStop(1, "rgba(22,50,72,.55)");
    x.fillStyle = hz; x.fillRect(0, 440, 1024, 200);
  }
  const t = tex(c);
  TEX.set(key, t);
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
  m.rotation.x = rx;
  m.rotation.y = ry;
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
  const tape = std(0xb8a078, 0, 0.75);
  box(0.12, 0.72 * s, d + 0.02, tape, 0, h / 2 + 0.02, 0, g);
  return g;
}

function pallet(parent, x, z, rot = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  parent.add(g);
  for (let i = 0; i < 5; i++) box(1.15, 0.035, 0.16, M.wood, 0, 0.12, -0.42 + i * 0.21, g);
  for (let i = 0; i < 3; i++) box(1.1, 0.1, 0.1, M.wood, 0, 0.05, -0.42 + i * 0.42, g);
  round(1.0, 0.55, 0.85, std(0x7c6449, 0.05, 0.85), 0, 0.42, 0, g, 0.015);
  const tape = std(0xbfae8b, 0, 0.8);
  box(0.1, 0.56, 0.86, tape, 0, 0.42, 0, g);
  return g;
}

function point(root, color, intensity, dist, x, y, z) {
  const l = new THREE.PointLight(color, intensity, dist, 2);
  l.position.set(x, y, z);
  root.add(l);
  return l;
}

function keyLight(root, opts = {}) {
  const l = new THREE.DirectionalLight(opts.color ?? 0xffffff, opts.intensity ?? 1);
  l.position.set(opts.x ?? 10, opts.y ?? 14, opts.z ?? 8);
  if (opts.shadow !== false) {
    l.castShadow = true;
    const e = opts.extent ?? 20;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.camera.left = -e;
    l.shadow.camera.right = e;
    l.shadow.camera.top = e;
    l.shadow.camera.bottom = -e;
    l.shadow.camera.near = 1;
    l.shadow.camera.far = opts.far ?? 55;
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.03;
  }
  root.add(l);
  const t = new THREE.Object3D();
  t.position.set(0, 0, 0);
  root.add(t);
  l.target = t;
  return l;
}

function wallSign(root, texture, x, y, z, w, h, ry = 0, frame = true) {
  if (frame) {
    const fr = box(w + 0.16, h + 0.16, 0.06, M.steelDark,
      x - Math.sin(ry) * 0.04, y, z - Math.cos(ry) * 0.04, root, false, false);
    fr.rotation.y = ry;
  }
  return screenPlane(w, h, texture, x + Math.sin(ry) * 0.02, y, z + Math.cos(ry) * 0.02, root, ry);
}

function telemetry(ctx, x, y, z, ry = 0, w = 2.3, h = 1.15) {
  const c = canvas(512, 256);
  const t = ctx.tex(tex(c));
  ctx.refs.displayCanvas = c;
  ctx.refs.displayTex = t;
  const frame = box(w + 0.2, h + 0.2, 0.1, M.black, x - Math.sin(ry) * 0.06, y, z - Math.cos(ry) * 0.06, ctx.root, false, false);
  frame.rotation.y = ry;
  screenPlane(w, h, t, x, y, z, ctx.root, ry);
}

function wallClock(ctx, x, y, z, ry = 0) {
  const clockC = canvas(256, 256);
  const cx = clockC.getContext("2d");
  cx.fillStyle = "#0a0f14"; cx.beginPath(); cx.arc(128, 128, 120, 0, Math.PI * 2); cx.fill();
  cx.strokeStyle = "#3b454f"; cx.lineWidth = 6; cx.stroke();
  cx.fillStyle = "rgba(220,235,250,.8)"; cx.font = "600 20px Consolas, monospace"; cx.textAlign = "center";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    cx.fillText(String(i === 0 ? 12 : i), 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92 + 7);
  }
  const clockTex = ctx.tex(new THREE.CanvasTexture(clockC));
  clockTex.colorSpace = THREE.SRGBColorSpace;
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false });
  const clock = plane(0.72, 0.72, clockMat, x, y, z, ctx.root, 0, ry);
  const hourHand = box(0.02, 0.18, 0.01, M.white, 0, 0, 0.012, clock, false);
  const minHand = box(0.015, 0.27, 0.01, M.white, 0, 0, 0.014, clock, false);
  hourHand.geometry.translate(0, 0.09, 0);
  minHand.geometry.translate(0, 0.135, 0);
  const refs = ctx.refs;
  refs.hourHand = hourHand; refs.minHand = minHand;
  ctx.updaters.push((t) => {
    const minutes = (2 * 60 + 14 + t / 60) % 720;
    refs.minHand.rotation.z = -((minutes % 60) / 60) * Math.PI * 2;
    refs.hourHand.rotation.z = -(minutes / 720) * Math.PI * 2;
  });
}

function floorMark(ctx, text, sub, x, z, w, color = "#d8a22b", ry = 0, opacity = 0.44) {
  const mat = new THREE.MeshBasicMaterial({
    map: ctx.tex(floorTextTexture(text, sub, color)), transparent: true, opacity, depthWrite: false,
  });
  return plane(w, w * 0.25, mat, x, 0.016, z, ctx.root, -Math.PI / 2, ry);
}

function shell(ctx, opts = {}) {
  const { w: W, d: D, h: H } = ctx.site.map;
  const fRep = opts.floorRepeat ?? [W / 6, D / 6];
  const floorKind = opts.floor ?? "epoxy";
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTexture(floorKind, fRep[0], fRep[1]),
    bumpMap: floorBump(floorKind, fRep[0], fRep[1]),
    bumpScale: opts.floorBump ?? 0.018,
    color: opts.floorTint ?? 0xffffff,
    metalness: opts.metalness ?? 0.1,
    roughness: opts.roughness ?? 0.58,
    envMapIntensity: opts.floorEnv ?? 0.5,
  });
  const floor = plane(W, D, floorMat, 0, 0, 0, ctx.root, -Math.PI / 2);
  floor.receiveShadow = true;

  // Backing boxes seal the hall. The visible inner faces are separate planes
  // with a texture repeat in metres, so blocks, panels and ribs keep a real
  // size on every wall length.
  const backMat = new THREE.MeshStandardMaterial({ color: 0x0a0d10, roughness: 0.95, metalness: 0 });
  box(W + 0.08, H, 0.4, backMat, 0, H / 2, -D / 2, ctx.root, false, true);
  box(W + 0.08, H, 0.4, backMat, 0, H / 2, D / 2, ctx.root, false, true);
  box(0.4, H, D + 0.08, backMat, -W / 2, H / 2, 0, ctx.root, false, true);
  box(0.4, H, D + 0.08, backMat, W / 2, H / 2, 0, ctx.root, false, true);

  const wallKind = opts.wall ?? "metal";
  const modW = opts.wallModule?.[0] ?? 2.4;
  const modH = opts.wallModule?.[1] ?? 1.2;
  const face = (len) => new THREE.MeshStandardMaterial({
    map: wallTexture(wallKind, len / modW, H / modH),
    bumpMap: wallBump(wallKind, len / modW, H / modH),
    bumpScale: opts.wallBump ?? 0.024,
    color: opts.wallTint ?? 0xffffff,
    metalness: opts.wallMetal ?? 0.12,
    roughness: opts.wallRough ?? 0.75,
    envMapIntensity: opts.wallEnv ?? 0.4,
  });
  const longMat = face(W);
  const sideMat = face(D);
  const walls = [
    plane(W, H, longMat, 0, H / 2, -D / 2 + 0.205, ctx.root),
    plane(W, H, longMat, 0, H / 2, D / 2 - 0.205, ctx.root, 0, Math.PI),
    plane(D, H, sideMat, -W / 2 + 0.205, H / 2, 0, ctx.root, 0, Math.PI / 2),
    plane(D, H, sideMat, W / 2 - 0.205, H / 2, 0, ctx.root, 0, -Math.PI / 2),
  ];
  for (const w of walls) w.receiveShadow = true;

  const ceilKind = opts.ceilingKind ?? "concrete";
  const cRep = opts.ceilingRepeat ?? [W / 6, D / 6];
  const ceiling = plane(W, D, new THREE.MeshStandardMaterial({
    map: ceilingTexture(ceilKind, cRep[0], cRep[1]),
    bumpMap: ceilingBump(ceilKind, cRep[0], cRep[1]),
    bumpScale: opts.ceilingBump ?? 0.014,
    color: opts.ceiling ?? 0xffffff, roughness: 0.88, metalness: 0.1,
    envMapIntensity: 0.3,
  }), 0, H, 0, ctx.root, Math.PI / 2);
  ceiling.receiveShadow = true;

  // Baseboard, floor/ceiling contact shading and soft shadow gradients ground
  // the room instead of leaving flat walls on a flat floor.
  const baseMat = new THREE.MeshStandardMaterial({
    color: opts.baseColor ?? 0x14181d, roughness: 0.82, metalness: 0.08,
  });
  box(W, 0.12, 0.05, baseMat, 0, 0.06, -D / 2 + 0.23, ctx.root, false, true);
  box(W, 0.12, 0.05, baseMat, 0, 0.06, D / 2 - 0.23, ctx.root, false, true);
  box(0.05, 0.12, D, baseMat, -W / 2 + 0.23, 0.06, 0, ctx.root, false, true);
  box(0.05, 0.12, D, baseMat, W / 2 - 0.23, 0.06, 0, ctx.root, false, true);

  const cornerMat = new THREE.MeshStandardMaterial({
    color: opts.cornerColor ?? 0x20262b, roughness: 0.55, metalness: 0.35,
  });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(0.18, H, 0.18, cornerMat, sx * (W / 2 - 0.25), H / 2, sz * (D / 2 - 0.25), ctx.root, false, true);
    }
  }

  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTexture(), transparent: true, opacity: opts.ao ?? 0.66, depthWrite: false,
  });
  const floorAO = (w, d, x, z, ry) => {
    const m = plane(w, d, aoMat, x, 0.019, z, ctx.root, -Math.PI / 2, ry);
    m.renderOrder = 1;
  };
  floorAO(W, 1.30, 0, -D / 2 + 0.66, 0);
  floorAO(W, 1.30, 0, D / 2 - 0.66, Math.PI);
  floorAO(D, 1.30, -W / 2 + 0.66, 0, Math.PI / 2);
  floorAO(D, 1.30, W / 2 - 0.66, 0, -Math.PI / 2);
  plane(W, 0.58, aoMat, 0, H - 0.29, -D / 2 + 0.215, ctx.root, 0, 0);
  plane(W, 0.58, aoMat, 0, H - 0.29, D / 2 - 0.215, ctx.root, 0, Math.PI);
  plane(D, 0.58, aoMat, -W / 2 + 0.215, H - 0.29, 0, ctx.root, 0, Math.PI / 2);
  plane(D, 0.58, aoMat, W / 2 - 0.215, H - 0.29, 0, ctx.root, 0, -Math.PI / 2);

  const grime = opts.baseGrime ?? 0;
  if (grime > 0) {
    const grimeMat = new THREE.MeshBasicMaterial({
      map: baseGrimeTexture(), transparent: true, opacity: grime, depthWrite: false,
    });
    plane(W, 1.15, grimeMat, 0, 0.58, -D / 2 + 0.212, ctx.root);
    plane(W, 1.15, grimeMat, 0, 0.58, D / 2 - 0.212, ctx.root, 0, Math.PI);
    plane(D, 1.15, grimeMat, -W / 2 + 0.212, 0.58, 0, ctx.root, 0, Math.PI / 2);
    plane(D, 1.15, grimeMat, W / 2 - 0.212, 0.58, 0, ctx.root, 0, -Math.PI / 2);
  }
}

/* ── map: industrial hall ──────────────────────────────────── */
function buildIndustrial(ctx) {
  const { root, addCollider } = ctx;
  shell(ctx, {
    floor: "epoxy", wall: "metal", ceiling: 0xa2a8ae, ceilingKind: "deck", ceilingRepeat: [9, 7], ceilingBump: 0.024,
    wallTint: 0xe2e6e8, wallModule: [4.5, 3.2], floorRepeat: [6, 4.67], floorBump: 0.02, wallBump: 0.03,
    wallEnv: 0.65, baseColor: 0x181c20, baseGrime: 0.3,
  });
  const { w: W, d: D, h: H } = ctx.site.map;
  const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.6, metalness: 0.1 });

  for (const z of [-D / 2 + 0.55, D / 2 - 0.55]) {
    plane(W - 1, 0.26, stripeMat, 0, 0.012, z, root, -Math.PI / 2);
  }
  for (const x of [-W / 2 + 0.55, W / 2 - 0.55]) {
    plane(0.26, D - 1, stripeMat, x, 0.012, 0, root, -Math.PI / 2, Math.PI / 2);
  }

  floorMark(ctx, "HALL 01", "HELIOS SYSTEMS · NEXUS CAMPUS", -13.4, 11.4, 5.2);
  floorMark(ctx, "A1", "COMPUTE", -15.2, -8.2, 1.7, "#4fc3f7");
  floorMark(ctx, "A2", "COMPUTE", -15.2, 0.2, 1.7, "#4fc3f7");
  floorMark(ctx, "B1", "POWER & COOLING", 12.6, -8.2, 3.4);
  floorMark(ctx, "KEEP CLEAR", "FIRE LANE", 0, 11.8, 3.2, "#e0524a", Math.PI);

  // floor arrows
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
    const texA = ctx.tex(new THREE.CanvasTexture(c));
    texA.colorSpace = THREE.SRGBColorSpace;
    plane(1.2, 0.6, new THREE.MeshBasicMaterial({ map: texA, transparent: true, opacity: 0.4, depthWrite: false }),
      5.5, 0.017, 4 + i * 1.5, root, -Math.PI / 2, Math.PI);
  }

  // west windows with night city
  const sky = new THREE.MeshBasicMaterial({ map: windowTexture("night"), toneMapped: false });
  for (let i = 0; i < 4; i++) {
    const z = -6.15 + i * 4.1;
    const g = new THREE.Group();
    g.position.set(-W / 2 + 0.22, 3.7, z);
    g.rotation.y = Math.PI / 2;
    root.add(g);
    box(3.7, 3.2, 0.06, M.black, 0, 0, 0, g, false);
    plane(3.56, 3.06, sky, 0, 0, 0.045, g);
    const gp = plane(3.62, 3.12, M.glass, 0, 0, 0.075, g);
    gp.castShadow = false;
    box(3.82, 0.12, 0.16, M.steelDark, 0, 1.62, 0.09, g);
    box(3.82, 0.12, 0.16, M.steelDark, 0, -1.62, 0.09, g);
    box(0.1, 3.3, 0.16, M.steelDark, -1.85, 0, 0.09, g);
    box(0.1, 3.3, 0.16, M.steelDark, 1.85, 0, 0.09, g);
    for (let m = 1; m < 3; m++) box(0.05, 3.1, 0.1, M.steelDark, -1.85 + (3.7 / 3) * m, 0, 0.11, g, false);
    box(3.7, 0.05, 0.1, M.steelDark, 0, 0.3, 0.11, g, false);
    box(3.86, 0.1, 0.28, M.steel, 0, -1.7, 0.15, g);
  }
  point(root, 0x7aa7d8, 26, 24, -14, 4.2, 0);

  // hero sign + telemetry + clock + hall sign
  const heroMat = new THREE.MeshStandardMaterial({
    map: heroSignTexture("HELIOS", "NEXUS CAMPUS  //  HALL 01", "#d8a22b", "HELIOS", "01"),
    emissiveMap: heroSignTexture("HELIOS", "NEXUS CAMPUS  //  HALL 01", "#d8a22b", "HELIOS", "01"),
    emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 0.55, metalness: 0.1,
  });
  box(10.0, 2.8, 0.08, M.steelDark, -4.8, 4.55, -D / 2 + 0.22, root, false);
  plane(9.6, 2.4, heroMat, -4.8, 4.55, -D / 2 + 0.28, root);
  for (const dx of [-5.05, 5.05]) box(0.05, 2.8, 0.1, M.emissiveAmber, -4.8 + dx, 4.55, -D / 2 + 0.29, root, false);

  telemetry(ctx, 8.6, 3.9, -D / 2 + 0.22);
  wallClock(ctx, 16.4, 3.5, -D / 2 + 0.24);
  wallSign(root, signTexture("COMPUTE HALL", "ZONE A · COLD AISLE", "#4fc3f7", "HELIOS SYSTEMS"),
    -12.6, 3.4, -D / 2 + 0.24, 3.5, 1.1);
  wallSign(root, signTexture("EXIT", "HALL 01 · NEXUS", "#63e6a0", "EMERGENCY ROUTE"),
    -8.4, 4.95, D / 2 - 0.24, 1.1, 0.35, Math.PI);

  // roller door on south wall
  const doorX = -8.4;
  box(4.6, 4.5, 0.18, M.steelDark, doorX, 2.25, D / 2 - 0.23, root, false);
  for (let i = 0; i < 15; i++) {
    box(4.3, 0.045, 0.06, std(0x454f59, 0.8, 0.4), doorX, 0.32 + i * 0.28, D / 2 - 0.32, root, false);
  }
  box(4.9, 0.28, 0.3, M.yellow, doorX, 4.62, D / 2 - 0.26, root, false);
  box(0.7, 0.9, 0.12, M.steelDark, doorX + 2.9, 1.5, D / 2 - 0.26, root, false);
  screenPlane(0.5, 0.35, monitorTexture("a"), doorX + 2.9, 1.6, D / 2 - 0.33, root, Math.PI);
  for (const x of [doorX - 2.9, doorX + 2.9]) {
    cyl(0.09, 0.11, 1.0, M.yellow, x, 0.5, D / 2 - 1.1, root);
    box(0.24, 0.04, 0.24, M.steelDark, x, 1.0, D / 2 - 1.1, root, false);
  }

  // structural columns + wall ribs
  for (let i = 0; i <= 8; i++) {
    const x = -W / 2 + i * 4.5;
    if (x > -17.5 && x < 17.5) box(0.28, H, 0.34, M.steelDark, x, H / 2, D / 2 - 0.28, root, true, false);
  }
  for (const x of [-17.6, 17.6]) {
    for (const z of [-13.6, -4.5, 4.5, 13.6]) {
      box(0.7, H, 0.7, M.concrete, x, H / 2, z, root, true, true);
      box(0.76, 0.7, 0.76, stripeMat, x, 0.36, z, root, false, false);
      box(0.72, 0.08, 0.72, M.steelDark, x, H - 0.2, z, root, false, false);
    }
  }

  // ceiling services
  for (let i = 0; i <= 6; i++) {
    const z = -D / 2 + i * (D / 6);
    box(W, 0.32, 0.26, M.steelDark, 0, H - 0.18, z, root, false, false);
  }
  for (const x of [-9, 0, 9]) box(0.22, 0.26, D, M.steelDark, x, H - 0.4, 0, root, false, false);

  for (const z of [-5.4, 1.2, 7.2]) {
    const y = H - 1.58;
    box(W - 2, 0.1, 0.82, M.steelDark, 0, y, z, root, false);
    box(W - 2, 0.19, 0.05, M.steel, 0, y + 0.1, z - 0.42, root, false);
    box(W - 2, 0.19, 0.05, M.steel, 0, y + 0.1, z + 0.42, root, false);
    for (let i = -2; i <= 2; i++) {
      cyl(0.018, 0.018, W - 4, std(i % 2 ? 0x1b2127 : 0x232c34, 0.2, 0.8), 0, y + 0.09, z + i * 0.15, root, 0, Math.PI / 2, 8).castShadow = false;
    }
    for (let x = -16; x <= 16; x += 8) box(0.04, 1.4, 0.04, M.steelDark, x, y + 0.8, z, root, false);
  }

  const duct = round(W - 8, 0.8, 1.6, std(0x5b656d, 0.7, 0.35), 0, H - 0.85, -10.5, root, 0.06);
  duct.castShadow = true;
  for (let x = -12; x <= 12; x += 4) {
    box(0.1, 1.1, 0.1, M.steelDark, x, H - 0.5, -10.5, root, false);
    cyl(0.16, 0.16, 0.08, M.steelDark, x, H - 1.28, -10.5, root, 0, 0, 12);
  }
  for (const z of [-12.8, 12.8]) {
    cyl(0.07, 0.07, W - 2, M.red, 0, H - 0.85, z, root, 0, Math.PI / 2, 12).castShadow = false;
    for (let x = -15; x <= 15; x += 3) {
      box(0.02, 0.22, 0.02, M.red, x, H - 1.0, z, root, false);
      cyl(0.035, 0.05, 0.08, M.steel, x, H - 1.12, z, root, 0, 0, 8).castShadow = false;
    }
  }

  // ceiling fixtures
  const fixtures = [];
  const fixturePositions = [
    [-10, H - 1.85, -4], [0, H - 1.85, -4], [10, H - 1.85, -4],
    [-10, H - 1.85, 5], [0, H - 1.85, 5], [10, H - 1.85, 5],
  ];
  for (let i = 0; i < fixturePositions.length; i++) {
    const [x, y, z] = fixturePositions[i];
    const g = new THREE.Group();
    g.position.set(x, y, z);
    root.add(g);
    box(2.55, 0.088, 0.38, M.steelDark, 0, 0, 0, g, false);
    box(2.45, 0.045, 0.28, M.black, 0, -0.045, 0, g, false);
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x0c0b08, emissive: i % 2 ? 0xffdfb8 : 0xffd096, emissiveIntensity: 1.05,
    });
    plane(2.3, 0.16, glowMat, 0, -0.058, 0, g, Math.PI / 2);
    box(0.035, 0.11, 0.4, M.yellow, -1.28, 0, 0, g, false);
    box(0.035, 0.11, 0.4, M.yellow, 1.28, 0, 0, g, false);
    box(0.03, 1.75, 0.03, M.steelDark, -0.8, 0.88, 0, g, false);
    box(0.03, 1.75, 0.03, M.steelDark, 0.8, 0.88, 0, g, false);
    fixtures.push(glowMat);
    if (i === 0 || i === 2 || i === 4 || i === 5) point(root, 0xffd6a1, 18, 16, x, y - 0.45, z);
  }
  ctx.updaters.push((t) => {
    const f = fixtures[2];
    if (f) f.emissiveIntensity = Math.sin(t * 30) > 0.998 || Math.sin(t * 7.3) > 0.999 ? 0.7 : 2.4;
  });

  point(root, 0x4f8fc4, 10, 18, -14, 3.2, 6);
  point(root, 0x4f8fc4, 6, 16, 14, 3.5, -6);

  hemi(root, 0x9ab8d6, 0x2a3038, 0.52);
  point(root, 0xffd9b0, 4, 10, -W / 2 + 1.3, 2.4, -6);
  point(root, 0xa8c8f0, 4, 10, -W / 2 + 1.3, 2.4, 6);
  keyLight(root, { color: 0xffdcae, intensity: 1.02, x: 10, y: 16, z: 8, extent: 20 });
  keyLight(root, { color: 0xa8c8f0, intensity: 0.6, x: -22, y: 12, z: 6, extent: 22, far: 60 });

  // props
  crate(root, -14.6, 11.2, 1.1, 0.1);
  crate(root, -13.6, 12.0, 0.9, -0.2);
  crate(root, -15.3, 12.2, 0.8, 0.35);
  pallet(root, -16.1, 10.1, 0.2);
  addCollider(-16.8, -12.6, 9.4, 13.2);

  const cart = new THREE.Group();
  cart.position.set(5.6, 0, 11.3);
  root.add(cart);
  box(1.35, 0.07, 0.72, M.steelDark, 0, 0.28, 0, cart);
  for (const [x, z] of [[-0.55, -0.27], [0.55, -0.27], [-0.55, 0.27], [0.55, 0.27]]) {
    cyl(0.055, 0.055, 0.09, M.rubber, x, 0.06, z, cart, Math.PI / 2, 0, 12);
  }
  box(1.2, 0.7, 0.6, std(0x8a6b4f, 0.05, 0.9), 0, 0.66, 0, cart);
  box(1.22, 0.06, 0.62, M.steelDark, 0, 0.35, 0, cart);
  box(0.03, 0.55, 0.03, M.steel, -0.62, 0.95, 0.3, cart);
  box(0.03, 0.55, 0.03, M.steel, 0.62, 0.95, 0.3, cart);
  box(1.3, 0.03, 0.03, M.steel, 0, 1.22, 0.3, cart);
  addCollider(4.7, 6.5, 10.7, 12.0);

  const desk = new THREE.Group();
  desk.position.set(11.2, 0, 11.6);
  desk.rotation.y = Math.PI;
  root.add(desk);
  box(3.1, 0.08, 1.0, M.steelDark, 0, 0.82, 0, desk);
  box(3.0, 0.72, 0.9, std(0x2c343c, 0.3, 0.6), 0, 0.4, 0.02, desk);
  for (let i = 0; i < 3; i++) {
    const mx = -1.0 + i * 1.0;
    box(0.06, 0.34, 0.06, M.steelDark, mx, 1.02, -0.3, desk);
    box(0.78, 0.48, 0.04, M.black, mx, 1.35, -0.3, desk);
    screenPlane(0.7, 0.4, monitorTexture(i === 1 ? "b" : "a"), mx, 1.35, -0.275, desk);
  }
  box(0.55, 0.025, 0.18, M.black, 0, 0.88, 0.22, desk);
  cyl(0.055, 0.045, 0.11, M.white, 0.65, 0.92, 0.25, desk);
  addCollider(9.2, 13.2, 10.6, 13.3);

  const plant = new THREE.Group();
  plant.position.set(-16.6, 0, 8.4);
  root.add(plant);
  cyl(0.26, 0.2, 0.42, std(0x33302c, 0.2, 0.8), 0, 0.21, 0, plant);
  const leafMat = std(0x2c5f3f, 0.05, 0.75);
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), leafMat);
    leaf.scale.set(0.6, 1.6, 0.4);
    leaf.position.set(Math.cos(i * 2.1) * 0.18, 0.6 + Math.random() * 0.3, Math.sin(i * 2.1) * 0.18);
    leaf.rotation.z = Math.cos(i) * 0.7;
    plant.add(leaf);
  }
  addCollider(-17.0, -16.2, 8.0, 8.8);

  // breaker cabinets + coolant pipes on east wall
  for (let i = 0; i < 3; i++) {
    const z = -3.2 + i * 2.6;
    box(0.2, 1.7, 1.5, std(0x39424b, 0.6, 0.45), W / 2 - 0.45, 2.1, z, root, false);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        box(0.03, 0.16, 0.18, M.steelDark, W / 2 - 0.57, 1.55 + row * 0.34, z - 0.45 + col * 0.45, root, false);
      }
    }
  }
  cyl(0.1, 0.1, 12, M.steel, W / 2 - 0.4, 4.6, 2, root, Math.PI / 2, 0, 12).castShadow = false;
  cyl(0.09, 0.09, 10, M.bluePaint, W / 2 - 0.4, 4.25, 3, root, Math.PI / 2, 0, 12).castShadow = false;
  for (let z = -3; z <= 9; z += 3) {
    cyl(0.16, 0.16, 0.06, M.red, W / 2 - 0.4, 4.25, z, root, 0, Math.PI / 2, 12).castShadow = false;
  }

  // skyline blocks outside the windows
  const cityMat = new THREE.MeshBasicMaterial({ color: 0x050a10, fog: false });
  for (let i = 0; i < 12; i++) {
    box(2 + Math.random() * 4, 5 + Math.random() * 14, 2 + Math.random() * 4, cityMat,
      -24 - Math.random() * 10, 2, -18 + i * 3.4, root, false, false);
  }
  const moonC = canvas(128, 128);
  const mx = moonC.getContext("2d");
  const mg = mx.createRadialGradient(64, 64, 2, 64, 64, 64);
  mg.addColorStop(0, "rgba(230,242,255,1)");
  mg.addColorStop(0.18, "rgba(210,232,255,.8)");
  mg.addColorStop(1, "rgba(180,215,255,0)");
  mx.fillStyle = mg; mx.beginPath(); mx.arc(64, 64, 64, 0, Math.PI * 2); mx.fill();
  const moonTex = ctx.tex(new THREE.CanvasTexture(moonC));
  const moonSpr = new THREE.Sprite(new THREE.SpriteMaterial({
    map: moonTex, transparent: true, depthWrite: false, fog: false,
  }));
  moonSpr.position.set(-30, 7.2, 8);
  moonSpr.scale.set(3.4, 3.4, 1);
  root.add(moonSpr);

  contactShadow(root, -14.7, 11.7, 6.4, 4.4, 0.42);
  contactShadow(root, 5.6, 11.3, 2.6, 1.4, 0.36);
  contactShadow(root, 11.4, 11.7, 4.0, 1.7, 0.34);
  contactShadow(root, -16.6, 8.4, 1.5, 1.5, 0.34);
  contactShadow(root, 17.5, 1.8, 1.2, 8.0, 0.34);
  contactShadow(root, -16.4, -12.2, 3.0, 2.2, 0.3);
  ctx.accent = "#4fd8ef";
}

/* ── map: garage unit 7 ────────────────────────────────────── */
function buildGarage(ctx) {
  const { root, addCollider } = ctx;
  shell(ctx, {
    floor: "concrete", wall: "block", ceiling: 0x9c8a74, ceilingKind: "deck", ceilingRepeat: [5.5, 4], ceilingBump: 0.03,
    wallTint: 0xd6cfbc, wallModule: [2.4, 1.2], floorTint: 0x9a9a96, roughness: 0.8, metalness: 0.04,
    wallRough: 0.9, wallMetal: 0.04,     floorRepeat: [4.4, 3.2], floorBump: 0.04, wallBump: 0.05,
    baseColor: 0x2a2922, baseGrime: 0.34,
  });
  const { w: W, d: D, h: H } = ctx.site.map;

  // painted lower wall band
  const band = std(0x3f4d43, 0.1, 0.85);
  plane(W - 0.5, 1.05, band, 0, 0.62, -D / 2 + 0.225, root);
  plane(W - 0.5, 1.05, band, 0, 0.62, D / 2 - 0.225, root, 0, Math.PI);
  plane(D - 0.5, 1.05, band, -W / 2 + 0.225, 0.62, 0, root, 0, Math.PI / 2);
  plane(D - 0.5, 1.05, band, W / 2 - 0.225, 0.62, 0, root, 0, -Math.PI / 2);

  // oil-stained floor markings
  floorMark(ctx, "BAY 07", "GARAGE WORKSHOP", -5.6, 6.4, 4.4, "#d8a22b", 0, 0.4);
  floorMark(ctx, "KEEP CLEAR", "ROLLER DOOR", 3.2, 6.6, 2.4, "#cf5d45", Math.PI, 0.34);
  floorMark(ctx, "NO PARKING", "", 8.6, -5.6, 2.6, "#cfd0c6", 0, 0.28);

  // ceiling joists + warm cage lamps
  for (let i = 0; i < 6; i++) {
    const z = -D / 2 + 1.6 + i * 2.6;
    box(W - 0.6, 0.16, 0.12, M.steelDark, 0, H - 0.24, z, root, false, false);
  }
  box(0.3, 0.2, D - 1, M.steelDark, -6.4, H - 0.32, 0, root, false, false);
  box(0.3, 0.2, D - 1, M.steelDark, 6.0, H - 0.32, 0, root, false, false);

  const lamps = [[-4.4, 1.8], [1.8, -1.6], [6.0, 4.2]];
  for (const [x, z] of lamps) {
    box(0.03, 0.85, 0.03, M.black, x, H - 0.42, z, root, false);
    cyl(0.02, 0.02, 0.02, M.black, x, H - 0.9, z, root, 0, 0, 6);
    cyl(0.02, 0.26, 0.24, std(0x2a2a28, 0.5, 0.4), x, H - 1.0, z, root, 0, 0, 18).castShadow = false;
    const bulb = cyl(0.11, 0.09, 0.1, new THREE.MeshStandardMaterial({
      color: 0x1a1408, emissive: 0xffcf8a, emissiveIntensity: 1.9,
    }), x, H - 1.12, z, root, 0, 0, 14);
    bulb.castShadow = false;
    point(root, 0xffc27a, 11, 10, x, H - 1.2, z);
  }

  // roller garage door on south wall
  const doorX = 3.2, doorW = 6.4, doorH = 3.0;
  box(doorW + 0.5, doorH + 0.55, 0.22, M.steelDark, doorX, (doorH + 0.55) / 2, D / 2 - 0.24, root, false);
  for (let i = 0; i < 13; i++) {
    box(doorW, 0.2, 0.07, std(0x5b5f5c, 0.6, 0.5), doorX, 0.18 + i * 0.215, D / 2 - 0.33, root, false);
  }
  for (let i = 0; i < 4; i++) {
    box(0.06, 0.06, 0.04, M.emissiveCool, doorX - doorW / 2 + 0.3 + i * (doorW - 0.6) / 3, doorH - 0.12, D / 2 - 0.36, root, false);
  }
  // daylight under the door
  const spill = new THREE.MeshStandardMaterial({ color: 0x1a1b16, emissive: 0xdfe8f0, emissiveIntensity: 1.5 });
  box(doorW - 0.2, 0.05, 0.06, spill, doorX, 0.04, D / 2 - 0.4, root, false, false);
  point(root, 0xcfe0ea, 10, 8, doorX, 0.6, D / 2 - 1.0);

  // street window on the east wall
  const winZ = 2.2, winW = 3.4, winH = 1.5;
  const g = new THREE.Group();
  g.position.set(W / 2 - 0.24, 2.15, winZ);
  g.rotation.y = -Math.PI / 2;
  root.add(g);
  box(winW + 0.36, winH + 0.36, 0.1, M.steelDark, 0, 0, 0, g, false);
  plane(winW, winH, new THREE.MeshBasicMaterial({ map: windowTexture("street"), toneMapped: false }), 0, 0, 0.05, g);
  plane(winW, winH, M.glass, 0, 0, 0.08, g);
  box(winW + 0.14, 0.07, 0.12, M.steelDark, 0, 0, 0.1, g);
  box(0.06, winH, 0.12, M.steelDark, 0, 0, 0.1, g);
  box(winW + 0.4, 0.12, 0.26, M.steel, 0, -winH / 2 - 0.1, 0.14, g);
  point(root, 0xb9cfe0, 8, 9, W / 2 - 1.2, 2.2, winZ);

  // workbench + pegboard on the north wall
  const benchZ = -D / 2 + 0.85;
  box(4.8, 0.09, 0.78, M.woodLight, 0, 0.94, benchZ, root);
  for (const x of [-2.2, 0, 2.2]) box(0.09, 0.9, 0.68, M.steelDark, x, 0.47, benchZ, root);
  box(4.9, 0.06, 0.82, M.steelDark, 0, 1.0, benchZ, root, false);
  box(4.5, 1.0, 0.06, std(0x574c3e, 0.2, 0.85), 0, 1.62, -D / 2 + 0.42, root, false);
  // tools on the pegboard
  for (let i = 0; i < 7; i++) {
    box(0.05, 0.26, 0.04, M.steelLight, -1.9 + i * 0.55, 1.62, -D / 2 + 0.47, root, false);
    box(0.12, 0.05, 0.04, M.steelDark, -1.9 + i * 0.55, 1.47, -D / 2 + 0.47, root, false);
  }
  // vice + toolbox
  box(0.4, 0.22, 0.3, M.bluePaint, 1.6, 1.12, benchZ, root);
  box(0.5, 0.24, 0.3, M.red, -1.5, 1.13, benchZ, root);
  addCollider(-2.6, 2.6, -D / 2 + 0.1, benchZ + 0.5);

  // shelving unit on the east wall
  const shelf = new THREE.Group();
  shelf.position.set(W / 2 - 0.7, 0, -2.6);
  root.add(shelf);
  for (const z of [-1.5, 1.5]) {
    box(0.08, 2.3, 0.08, M.steelDark, 0, 1.15, z, shelf);
    box(0.08, 2.3, 0.08, M.steelDark, -1.0, 1.15, z, shelf);
  }
  for (let i = 0; i < 4; i++) {
    box(1.1, 0.05, 3.1, M.steelDark, -0.5, 0.5 + i * 0.55, 0, shelf);
    for (let b = 0; b < 3; b++) {
      if (Math.random() < 0.7) {
        box(0.65, 0.34, 0.5, std(0x8d7a58, 0.05, 0.9), -0.5, 0.72 + i * 0.55, -0.9 + b * 0.9, shelf);
      }
    }
  }
  addCollider(W / 2 - 1.3, W / 2 - 0.2, -4.3, -0.9);

  // oil drums, tyres, hand truck
  for (const [x, z, c] of [[-9.1, 5.5, 0x3f4a43], [-8.35, 6.3, 0x6b3a2c]]) {
    cyl(0.32, 0.32, 0.94, std(c, 0.4, 0.6), x, 0.47, z, root, 0, 0, 18);
    cyl(0.33, 0.33, 0.04, M.steelDark, x, 0.94, z, root, 0, 0, 18);
    cyl(0.33, 0.33, 0.04, M.steelDark, x, 0.1, z, root, 0, 0, 18);
  }
  addCollider(-9.6, -7.9, 5.0, 6.8);

  for (let i = 0; i < 3; i++) {
    const ty = cyl(0.36, 0.36, 0.22, M.rubber, 8.8, 0.12 + i * 0.23, 5.7, root, 0, 0, 20);
    ty.castShadow = true;
  }
  addCollider(8.3, 9.3, 5.2, 6.2);

  const truck = new THREE.Group();
  truck.position.set(-5.2, 0, 5.9);
  truck.rotation.y = 0.4;
  root.add(truck);
  box(0.6, 0.06, 0.34, M.steelDark, 0, 0.12, 0, truck);
  box(0.05, 1.2, 0.05, M.steel, -0.26, 0.72, 0, truck);
  box(0.05, 1.2, 0.05, M.steel, 0.26, 0.72, 0, truck);
  box(0.58, 0.05, 0.05, M.steel, 0, 1.3, 0, truck);
  cyl(0.16, 0.16, 0.07, M.rubber, -0.28, 0.16, 0, truck, 0, Math.PI / 2, 12);
  cyl(0.16, 0.16, 0.07, M.rubber, 0.28, 0.16, 0, truck, 0, Math.PI / 2, 12);
  addCollider(-5.6, -4.8, 5.5, 6.3);

  // steel column + wall fan
  box(0.42, H, 0.42, M.steelDark, 9.4, H / 2, -6.6, root);
  addCollider(9.1, 9.7, -6.9, -6.3);
  const fan = new THREE.Group();
  fan.position.set(9.7, 2.5, 0.8);
  fan.rotation.y = -Math.PI / 2;
  root.add(fan);
  box(0.14, 1.5, 1.5, M.steelDark, 0, 0, 0, fan, false);
  const blades = new THREE.Group();
  fan.add(blades);
  const bladeMat = std(0x5a6166, 0.6, 0.45);
  for (let i = 0; i < 3; i++) {
    const b = box(0.03, 1.2, 0.28, bladeMat, 0, 0, 0, blades, false);
    b.rotation.x = (i / 3) * Math.PI * 2;
    b.position.set(0.09, 0, 0);
  }
  cyl(0.2, 0.2, 0.1, M.black, 0.1, 0, 0, fan, 0, Math.PI / 2, 16);
  ctx.updaters.push((t) => { blades.rotation.x = t * 2.2; });

  // signage
  wallSign(root, signTexture("UNIT 7", "GARAGE WORKSHOP · HELIOS", "#d9b25a", "PRIVATE BAY"),
    -6.2, 2.75, -D / 2 + 0.22, 3.3, 1.05);
  wallSign(root, signTexture("NO SMOKING", "FLAMMABLE STORE", "#e0524a", "UNIT 7"),
    8.6, 2.2, -D / 2 + 0.22, 1.9, 0.6);
  telemetry(ctx, 4.9, 2.15, -D / 2 + 0.22, 0, 1.5, 0.75);
  wallSign(root, signTexture("FIRE EXIT", "KEEP CLEAR", "#63e6a0", "EMERGENCY"),
    -W / 2 + 0.24, 2.6, -3.4, 1.5, 0.5, Math.PI / 2);

  // work lamp over the bench
  box(0.03, 0.55, 0.03, M.black, 0.8, 2.6, -D / 2 + 0.6, root, false);
  cyl(0.13, 0.05, 0.12, std(0x2c2a24, 0.4, 0.5), 0.8, 2.28, -D / 2 + 0.6, root, 0, 0, 16).castShadow = false;
  const workBulb = new THREE.MeshStandardMaterial({ color: 0x20180c, emissive: 0xffd7a0, emissiveIntensity: 2.4 });
  cyl(0.08, 0.08, 0.05, workBulb, 0.8, 2.2, -D / 2 + 0.6, root, 0, 0, 12).castShadow = false;
  point(root, 0xffd7a0, 9, 7, 0.8, 2.1, -D / 2 + 0.9);

  contactShadow(root, 0, -7.3, 5.6, 1.5, 0.4);
  contactShadow(root, 10.2, -2.6, 1.8, 4.0, 0.34);
  contactShadow(root, -8.8, 5.9, 2.4, 2.2, 0.36);
  contactShadow(root, 8.8, 5.7, 1.6, 1.6, 0.3);
  contactShadow(root, -5.2, 5.9, 1.7, 1.4, 0.3);

  // fire extinguisher + wall cabinet
  cyl(0.11, 0.11, 0.5, M.red, W / 2 - 0.35, 1.2, -5.2, root);
  cyl(0.04, 0.04, 0.12, M.black, W / 2 - 0.35, 1.48, -5.2, root);
  box(0.16, 0.06, 0.02, M.emissiveRed, W / 2 - 0.35, 1.3, -5.02, root, false);

  // low warm fill + daylight through window
  hemi(root, 0xd6c3a2, 0x3a2c1e, 0.44);
  point(root, 0xffd2a0, 13, 14, 0, 2.6, 0);
  point(root, 0x4f6a80, 7, 12, -8, 1.8, -3);
  keyLight(root, { color: 0xffd7a8, intensity: 0.6, x: 6, y: 8, z: 7, extent: 12, far: 32 });
  ctx.accent = "#e8b45a";
}

/* ── map: riverside server room ────────────────────────────── */
function buildServerRoom(ctx) {
  const { root, addCollider } = ctx;
  shell(ctx, {
    floor: "tile", wall: "acoustic", ceiling: 0xf3f5f5, ceilingKind: "tile", ceilingRepeat: [4.33, 3], ceilingBump: 0.012,
    wallTint: 0xd9dee0, wallModule: [2.4, 1.2], floorTint: 0xf2f4f4, roughness: 0.38, metalness: 0.14,
    wallRough: 0.78, wallMetal: 0.04, floorRepeat: [4.33, 3], floorBump: 0.008, wallBump: 0.012,
    floorEnv: 0.6, baseColor: 0x3c464d,
  });
  const { w: W, d: D, h: H } = ctx.site.map;

  // dark base skirting + muted lower wall band
  const skirt = std(0x3c464d, 0.35, 0.55);
  const band = std(0x7f8e96, 0.2, 0.7);
  for (const [w, x, z, ry] of [
    [W - 0.5, 0, -D / 2 + 0.225, 0], [W - 0.5, 0, D / 2 - 0.225, Math.PI],
    [D - 0.5, -W / 2 + 0.225, 0, Math.PI / 2], [D - 0.5, W / 2 - 0.225, 0, -Math.PI / 2],
  ]) {
    plane(w, 0.12, skirt, x, 0.06, z, root, 0, ry);
    plane(w, 0.74, band, x, 0.52, z, root, 0, ry);
  }
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x59c8ff, transparent: true, opacity: 0.55 });
  plane(W - 1.2, 0.05, lineMat, 0, 0.94, -D / 2 + 0.228, root);
  plane(W - 1.2, 0.05, lineMat, 0, 0.94, D / 2 - 0.228, root, 0, Math.PI);
  plane(D - 1.2, 0.05, lineMat, -W / 2 + 0.228, 0.94, 0, root, 0, Math.PI / 2);
  plane(D - 1.2, 0.05, lineMat, W / 2 - 0.228, 0.94, 0, root, 0, -Math.PI / 2);

  // suspended ceiling with recessed LED panels
  const ceilY = H - 0.06;
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xf2f6f8, emissive: 0xeaf6ff, emissiveIntensity: 1.0 });
  for (const x of [-7.2, 0, 7.2]) {
    for (const z of [-3.4, 3.4]) {
      box(1.35, 0.04, 0.62, ledMat, x, ceilY - 0.03, z, root, false, false);
      plane(1.2, 0.52, ledMat, x, ceilY - 0.06, z, root, Math.PI / 2);
    }
  }

  // blue LED cove around the room
  const coveMat = new THREE.MeshStandardMaterial({ color: 0x04121a, emissive: 0x59c8ff, emissiveIntensity: 0.95 });
  for (const z of [-D / 2 + 0.26, D / 2 - 0.26]) {
    box(W - 1.2, 0.04, 0.05, coveMat, 0, H - 0.28, z, root, false, false);
  }
  for (const x of [-W / 2 + 0.26, W / 2 - 0.26]) {
    box(0.05, 0.04, D - 1.2, coveMat, x, H - 0.28, 0, root, false, false);
  }

  // corridor glass on the east wall
  const g = new THREE.Group();
  g.position.set(W / 2 - 0.24, 1.95, 0.2);
  g.rotation.y = -Math.PI / 2;
  root.add(g);
  box(5.0, 2.05, 0.1, M.steelDark, 0, 0, 0, g, false);
  plane(4.84, 1.9, new THREE.MeshBasicMaterial({ map: windowTexture("corridor"), toneMapped: false }), 0, 0, 0.05, g);
  plane(4.9, 1.95, M.glassClear, 0, 0, 0.08, g);
  box(5.1, 0.09, 0.14, M.steelDark, 0, 1.0, 0.1, g);
  box(5.1, 0.09, 0.14, M.steelDark, 0, -1.0, 0.1, g);
  for (let i = 0; i < 4; i++) box(0.06, 2.0, 0.14, M.steelDark, -2.4 + i * 1.6, 0, 0.1, g, false);
  point(root, 0xdff0ff, 10, 9, W / 2 - 1.4, 2.2, 0);

  // CRAC units on the north wall
  for (const x of [-5.2, 3.6]) {
    const g2 = new THREE.Group();
    g2.position.set(x, 0, -D / 2 + 0.65);
    root.add(g2);
    box(2.3, 2.05, 0.9, M.offWhite, 0, 1.02, 0, g2);
    box(2.36, 0.1, 0.94, M.steelLight, 0, 2.08, 0, g2);
    const gr = new THREE.MeshStandardMaterial({ map: grilleTexture(), roughness: 0.5, metalness: 0.4, color: 0xe8ecee });
    plane(1.5, 1.15, gr, 0, 1.35, 0.46, g2);
    box(0.62, 0.4, 0.03, M.black, 0.72, 1.55, 0.47, g2, false);
    screenPlane(0.52, 0.3, monitorTexture("b"), 0.72, 1.55, 0.49, g2);
    box(0.06, 0.05, 0.04, M.emissiveGreen, -0.86, 0.55, 0.47, g2, false);
    box(0.06, 0.05, 0.04, M.emissiveAmber, -0.68, 0.55, 0.47, g2, false);
    // top duct + pipe
    box(0.7, 0.32, 0.7, M.steelLight, 0, H - 0.18, 0, g2, false);
    cyl(0.1, 0.1, 1.2, M.steel, 0.85, 2.6, 0.2, g2, 0, 0, 12);
    addCollider(x - 1.2, x + 1.2, -D / 2 + 0.15, -D / 2 + 1.15);
  }
  // UPS row on the west wall
  for (let i = 0; i < 3; i++) {
    const z = -2.6 + i * 1.15;
    box(0.95, 1.95, 1.0, M.offWhite, -W / 2 + 0.7, 0.98, z, root);
    box(0.99, 0.08, 1.04, M.steelLight, -W / 2 + 0.7, 1.98, z, root, false);
    box(0.02, 0.22, 0.6, M.black, -W / 2 + 1.19, 1.55, z, root, false);
    for (let l = 0; l < 4; l++) {
      box(0.02, 0.04, 0.05, l === 0 ? M.emissiveGreen : M.emissiveBlue, -W / 2 + 1.2, 1.66 - l * 0.09, z - 0.18 + l * 0.12, root, false);
    }
  }
  addCollider(-W / 2 + 0.2, -W / 2 + 1.25, -3.2, 0.9);

  // cable ladder overhead: two narrow runs down the room
  for (const x of [-0.55, 0.55]) {
    const y = H - 0.3;
    for (const zr of [-0.52, 0.52]) {
      box(0.05, 0.14, D - 2, M.steelLight, x + zr, y, 0, root, false);
    }
    for (let zz = -D / 2 + 1.2; zz <= D / 2 - 1.2; zz += 0.6) {
      box(1.1, 0.05, 0.04, M.steelLight, x, y, zz, root, false);
    }
    for (let i = 0; i < 3; i++) {
      cyl(0.035, 0.035, D - 2, std(i === 0 ? 0x2a3036 : 0x1e2327, 0.2, 0.8),
        x - 0.2 + i * 0.2, y + 0.11, 0, root, Math.PI / 2, 0, 8).castShadow = false;
    }
  }

  // EPO button + badge reader by the door
  const doorX = 7.6;
  box(1.25, 2.15, 0.12, std(0x3a444b, 0.55, 0.45), doorX, 1.08, D / 2 - 0.25, root, false);
  box(0.14, 0.02, 0.14, M.steelLight, doorX + 0.4, 1.05, D / 2 - 0.33, root, false);
  box(0.18, 0.18, 0.1, M.red, -2.6, 1.55, D / 2 - 0.28, root, false);
  cyl(0.06, 0.06, 0.06, M.emissiveRed, -2.6, 1.55, D / 2 - 0.34, root, Math.PI / 2, 0, 12);
  wallSign(root, signTexture("EPO", "EMERGENCY POWER OFF", "#ff5f54", "ROOM B"),
    -2.6, 2.0, D / 2 - 0.26, 1.5, 0.5, Math.PI);
  box(0.18, 0.28, 0.08, M.offWhite, doorX + 1.1, 1.25, D / 2 - 0.28, root, false);
  box(0.04, 0.04, 0.02, M.emissiveGreen, doorX + 1.1, 1.32, D / 2 - 0.33, root, false);

  // floor vents in the aisle
  const ventMat = new THREE.MeshStandardMaterial({ map: grilleTexture(), roughness: 0.7, metalness: 0.4 });
  for (const [x, z] of [[-6.2, 7.2], [0, 7.2], [6.2, 7.2], [-6.2, -7.0], [6.2, -7.0]]) {
    plane(0.62, 0.62, ventMat, x, 0.012, z, root, -Math.PI / 2);
  }

  // signage
  wallSign(root, signTexture("ROOM B", "RIVERSIDE WORKS · HELIOS", "#4fc3f7", "SERVER ROOM"),
    -7.2, 2.55, -D / 2 + 0.22, 3.4, 1.05);
  wallSign(root, signTexture("KEEP CLOSED", "COLD AISLE · DOOR SEAL", "#4fc3f7", "RIVERSIDE WORKS"),
    -W / 2 + 0.24, 2.35, 4.4, 2.4, 0.75, Math.PI / 2);
  telemetry(ctx, 8.4, 2.35, -D / 2 + 0.22, 0, 1.8, 0.9);

  // cable bundles under the floor hint (grille strips)
  for (let i = 0; i < 3; i++) {
    box(0.05, 0.02, 8, M.black, -9.4 + i * 0.18, 0.014, 0, root, false, false);
  }

  // coolant pipes above the CRAC units
  cyl(0.09, 0.09, W - 2, M.steel, 0, H - 0.35, -D / 2 + 0.55, root, 0, Math.PI / 2, 12).castShadow = false;
  cyl(0.07, 0.07, W - 2, std(0x2b6f86, 0.6, 0.4), 0, H - 0.5, -D / 2 + 0.9, root, 0, Math.PI / 2, 12).castShadow = false;

  contactShadow(root, -5.2, -8.35, 3.2, 1.6, 0.4);
  contactShadow(root, 3.6, -8.35, 3.2, 1.6, 0.4);
  contactShadow(root, -12.3, -1.5, 1.9, 4.4, 0.36);
  contactShadow(root, 5.6, -8.4, 3.0, 1.2, 0.32);

  hemi(root, 0xe6f2ff, 0x6b767c, 0.5);
  point(root, 0xeaf4ff, 7, 22, 0, 2.8, 0);
  point(root, 0xeaf4ff, 4, 16, -8, 2.7, 5);
  point(root, 0xbfe0ff, 3.5, 16, 9, 2.7, -5);
  keyLight(root, { color: 0xf2f8ff, intensity: 0.16, x: 5, y: 9, z: 6, extent: 16, far: 30 });
  ctx.accent = "#59c8ff";
}

/* ── map: Ironline colocation hall ─────────────────────────── */
function buildColo(ctx) {
  const { root, addCollider } = ctx;
  shell(ctx, {
    floor: "polished", wall: "ribbed", ceiling: 0xd2d8dd, ceilingKind: "deck", ceilingRepeat: [11.5, 8], ceilingBump: 0.024,
    wallTint: 0xd6dade, wallModule: [6.4, 4.8], floorTint: 0xbcbcb4, roughness: 0.38, metalness: 0.16,
    wallRough: 0.55, wallMetal: 0.35, floorRepeat: [4.6, 3.2], floorBump: 0.012, wallBump: 0.04,
    floorEnv: 0.75, baseColor: 0x2a3036, baseGrime: 0.22,
  });
  const { w: W, d: D, h: H } = ctx.site.map;

  // aisle paint
  floorMark(ctx, "HALL C", "IRONLINE COLO · CUSTOMER FLOOR", -17.6, 12.6, 5.6, "#d8a22b", 0, 0.4);
  floorMark(ctx, "A1", "COLD AISLE", -18.2, -7.2, 1.9, "#4fc3f7");
  floorMark(ctx, "A2", "COLD AISLE", -18.2, 0, 1.9, "#4fc3f7");
  floorMark(ctx, "A3", "COLD AISLE", -18.2, 7.2, 1.9, "#4fc3f7");
  floorMark(ctx, "KEEP CLEAR", "LOADING DOCK", 4, 13.2, 3.4, "#e0524a", Math.PI);

  // hazard bands by the dock
  const stripeMat = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.6, metalness: 0.1 });
  plane(10, 0.3, stripeMat, 4, 0.014, 10.6, root, -Math.PI / 2);
  for (let i = 0; i < 2; i++) {
    plane(0.3, 4.2, stripeMat, -1.2 + i * 10.4, 0.014, 12.8, root, -Math.PI / 2);
  }

  // ceiling trusses + services
  for (let z = -D / 2 + 2; z < D / 2; z += 4) {
    box(W, 0.34, 0.3, M.steelDark, 0, H - 0.2, z, root, false, false);
    for (let x = -W / 2 + 3; x < W / 2; x += 6) {
      box(0.16, 0.7, 0.16, M.steelDark, x, H - 0.55, z, root, false, false);
    }
  }
  for (const z of [-7.6, 0.2, 7.8]) {
    const y = H - 1.15;
    box(W - 2, 0.12, 0.92, M.steelDark, 0, y, z, root, false);
    box(W - 2, 0.2, 0.05, M.steelLight, 0, y + 0.12, z - 0.47, root, false);
    box(W - 2, 0.2, 0.05, M.steelLight, 0, y + 0.12, z + 0.47, root, false);
    for (let x = -W / 2 + 4; x < W / 2; x += 8) {
      box(0.04, 1.0, 0.04, M.steelDark, x, y + 0.6, z, root, false);
    }
    // coloured cable bundles
    for (let i = 0; i < 4; i++) {
      cyl(0.05, 0.05, W - 3, std([0x1c2127, 0x3d2c2a, 0x1f2f3a, 0x31302a][i], 0.1, 0.8),
        0, y + 0.14 + i * 0.02, z - 0.3 + i * 0.2, root, 0, Math.PI / 2, 8).castShadow = false;
    }
  }

  // overhead busway with tap-off boxes
  for (const z of [-3.4, 3.6]) {
    box(W - 8, 0.26, 0.34, std(0x6c747c, 0.8, 0.3), 0, H - 2.2, z, root, false, false);
    for (let x = -16; x <= 16; x += 8) {
      box(0.42, 0.5, 0.5, std(0x444c53, 0.7, 0.4), x, H - 2.55, z, root, false);
      box(0.16, 0.1, 0.34, M.emissiveAmber, x, H - 2.82, z, root, false);
    }
  }

  // high bay lights
  for (const x of [-14, -4.6, 4.6, 14]) {
    for (const z of [-8.2, 8.2]) {
      const g = new THREE.Group();
      g.position.set(x, H - 1.9, z);
      root.add(g);
      cyl(0.03, 0.03, 1.7, M.steelDark, 0, 0.85, 0, g, 0, 0, 6);
      cyl(0.02, 0.34, 0.26, M.steelDark, 0, 0.05, 0, g, 0, 0, 20);
      const glow = new THREE.MeshStandardMaterial({ color: 0x0d1114, emissive: 0xdff0ff, emissiveIntensity: 2.3 });
      cyl(0.22, 0.3, 0.03, glow, 0, -0.09, 0, g, 0, 0, 20).castShadow = false;
      point(root, 0xdfefff, 14, 18, x, H - 2.3, z);
    }
  }

  // customer cages along the north wall
  const fenceMat = new THREE.MeshStandardMaterial({
    map: fenceTexture(), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide,
    metalness: 0.7, roughness: 0.4, color: 0xcdd6de, depthWrite: false,
  });
  for (let i = 0; i < 5; i++) {
    const cx = -16 + i * 8;
    const cz = -D / 2 + 2.6;
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    root.add(g);
    // posts
    for (const dx of [-3.4, 3.4]) {
      for (const dz of [-1.3, 1.3]) {
        box(0.08, 2.55, 0.08, M.steelLight, dx, 1.27, dz, g);
      }
    }
    box(6.8, 0.08, 0.08, M.steelLight, 0, 2.55, 1.3, g);
    box(6.8, 0.08, 0.08, M.steelLight, 0, 2.55, -1.3, g);
    box(6.8, 0.06, 0.06, M.steelLight, 0, 2.55, 0, g);
    const panels = [
      [6.8, 2.5, 0, 1.28, 0],
      [6.8, 2.5, 0, -1.28, 0],
      [2.6, 2.5, -3.38, 0, Math.PI / 2],
      [2.6, 2.5, 3.38, 0, Math.PI / 2],
    ];
    for (const [w, h, px, pz, ry] of panels) {
      const p = plane(w, h, fenceMat, px, 1.28, pz, g, 0, ry);
      p.castShadow = false;
    }
    // a rack silhouette inside each cage
    box(1.1, 2.05, 1.0, std(0x1c2329, 0.4, 0.6), -1.4, 1.02, 0, g, false);
    box(1.1, 2.05, 1.0, std(0x1c2329, 0.4, 0.6), 0.3, 1.02, 0, g, false);
    for (let l = 0; l < 5; l++) {
      box(0.05, 0.03, 0.03, l % 2 ? M.emissiveGreen : M.emissiveBlue, -0.95, 1.5 + l * 0.08, 0.52, g, false);
      box(0.05, 0.03, 0.03, l % 2 ? M.emissiveBlue : M.emissiveGreen, 0.75, 1.5 + l * 0.08, 0.52, g, false);
    }
    wallSign(root, signTexture(`C${i + 1}`, "CUSTOMER CAGE · 12 kW", "#4fc3f7", "IRONLINE COLO"),
      cx, 3.0, cz + 1.34, 1.9, 0.55);
  }
  addCollider(-20.4, 20.4, -D / 2 + 0.2, -D / 2 + 4.0);

  // perimeter cages on east and west
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const cz = -5 + i * 10;
      const cx = side * (W / 2 - 1.4);
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);
      root.add(g);
      for (const dz of [-3.6, 3.6]) box(0.08, 2.55, 0.08, M.steelLight, 0, 1.27, dz, g);
      box(0.08, 2.55, 0.08, M.steelLight, 0, 1.27, 0, g);
      box(0.08, 0.08, 7.2, M.steelLight, 0, 2.55, 0, g);
      const p = plane(7.2, 2.5, fenceMat, 0, 1.28, 0, g, 0, Math.PI / 2);
      p.castShadow = false;
      box(1.7, 2.0, 1.0, std(0x20262c, 0.4, 0.6), -side * 0.5, 1.0, 0, g, false);
      wallSign(root, signTexture(`C${6 + i + (side > 0 ? 2 : 0)}`, "COLOCATION SUITE", "#4fc3f7", "IRONLINE"),
        cx + side * 0.14, 3.0, cz, 1.9, 0.55, side > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
    addCollider(side * (W / 2 - 2.2), side * (W / 2 - 0.2), -8.8, 8.8);
  }

  // containment frame + strip curtains north of the build floor
  const frameMat = std(0xb9c1c8, 0.7, 0.35);
  for (const x of [-12, -4, 4, 12]) {
    box(0.12, 2.7, 0.12, frameMat, x, 1.35, -10.4, root);
  }
  box(28, 0.12, 0.14, frameMat, 0, 2.7, -10.4, root, false);
  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0xbfe6f2, transparent: true, opacity: 0.28, side: THREE.DoubleSide, roughness: 0.35, depthWrite: false,
  });
  for (let i = 0; i < 9; i++) {
    plane(0.55, 2.5, curtainMat, -10.6 + i * 2.6, 1.35, -10.4, root);
  }

  // loading dock on the south wall
  const dockX = 4, dockW = 8, dockH = 5;
  box(dockW + 0.6, dockH + 0.7, 0.26, M.steelDark, dockX, (dockH + 0.7) / 2, D / 2 - 0.26, root, false);
  for (let i = 0; i < 14; i++) {
    box(dockW, 0.34, 0.08, std(0x596269, 0.6, 0.45), dockX, 0.24 + i * 0.35, D / 2 - 0.36, root, false);
  }
  box(dockW + 0.9, 0.24, 0.3, M.yellow, dockX, dockH + 0.45, D / 2 - 0.3, root, false);
  plane(dockW, 0.9, new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.6 }),
    dockX, 0.02, D / 2 - 1.2, root, -Math.PI / 2);
  // dock plate + bumpers
  box(5.4, 0.06, 2.2, std(0x7b848b, 0.8, 0.35), dockX, 0.03, D / 2 - 1.7, root, false);
  for (const dx of [-3.4, 3.4]) {
    box(0.5, 0.4, 0.3, M.rubber, dockX + dx, 0.55, D / 2 - 0.55, root);
  }
  wallSign(root, signTexture("DOCK C", "LOADING · KEEP CLEAR", "#d8a22b", "IRONLINE COLO"),
    dockX, dockH + 0.95, D / 2 - 0.28, 3.6, 0.9, Math.PI);

  // security turnstile near the dock
  const turn = new THREE.Group();
  turn.position.set(-6.2, 0, 12.4);
  root.add(turn);
  box(0.24, 1.05, 1.3, M.steelLight, -0.7, 0.52, 0, turn);
  box(0.24, 1.05, 1.3, M.steelLight, 0.7, 0.52, 0, turn);
  cyl(0.07, 0.07, 1.4, M.steel, 0, 1.0, 0, turn, 0, Math.PI / 2, 12);
  box(0.4, 0.16, 0.25, M.black, 0, 1.12, 0, turn, false);
  box(0.18, 0.08, 0.16, M.emissiveGreen, 0, 1.12, 0.14, turn, false);
  addCollider(-7.2, -5.2, 11.6, 13.2);

  // pallet of hardware
  pallet(root, 14.4, 12.2, 0.3);
  crate(root, 16.6, 12.8, 1.2, -0.2);
  crate(root, 17.6, 11.4, 0.9, 0.4);
  addCollider(13.4, 18.4, 10.6, 13.6);

  // big brand wall
  const heroMat = new THREE.MeshStandardMaterial({
    map: heroSignTexture("IRONLINE", "COLO HALL C  //  CUSTOMER FLOOR", "#5fb4ff", "IRONLINE COLO", "C"),
    emissiveMap: heroSignTexture("IRONLINE", "COLO HALL C  //  CUSTOMER FLOOR", "#5fb4ff", "IRONLINE COLO", "C"),
    emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.5, metalness: 0.2,
  });
  box(13.2, 3.0, 0.1, M.steelDark, 0, 5.2, -D / 2 + 0.24, root, false);
  plane(12.8, 2.7, heroMat, 0, 5.2, -D / 2 + 0.31, root);
  telemetry(ctx, 15.4, 4.2, -D / 2 + 0.22, 0, 2.6, 1.3);
  wallSign(root, signTexture("SECURITY", "BADGE REQUIRED BEYOND THIS POINT", "#e0524a", "HALL C"),
    -10.8, 4.9, -D / 2 + 0.22, 4.2, 1.1);

  // fire lane stripe down the west aisle
  plane(0.3, D - 8, stripeMat, -W / 2 + 1.2, 0.012, 0, root, -Math.PI / 2);

  contactShadow(root, 0, -13.4, 42.0, 3.2, 0.38);
  contactShadow(root, -21.8, 0, 2.6, 20.0, 0.34);
  contactShadow(root, 21.8, 0, 2.6, 20.0, 0.34);
  contactShadow(root, -6.2, 12.4, 2.4, 1.8, 0.36);
  contactShadow(root, 14.4, 12.2, 3.2, 2.2, 0.34);

  hemi(root, 0xdfeaff, 0x4c545c, 0.68);
  keyLight(root, { color: 0xeaf4ff, intensity: 0.75, x: 8, y: 18, z: 6, extent: 26, far: 60 });
  keyLight(root, { color: 0xbcd6ec, intensity: 0.4, x: -20, y: 14, z: -8, extent: 26, far: 60 });
  point(root, 0xdfefff, 12, 26, 0, 5.4, 0);
  ctx.accent = "#5fb4ff";
}

/* ── map: Helios west campus hall ──────────────────────────── */
function buildCampus(ctx) {
  const { root, addCollider } = ctx;
  shell(ctx, {
    floor: "polished", wall: "acoustic", ceiling: 0xd8dad6, ceilingKind: "concrete", ceilingRepeat: [5, 3.75], ceilingBump: 0.016,
    wallTint: 0xd6d5cf, wallModule: [2.4, 1.2], floorTint: 0xd9d6cd, roughness: 0.34, metalness: 0.16,
    wallRough: 0.8, wallMetal: 0.05, floorRepeat: [5, 3.75], floorBump: 0.012, wallBump: 0.012,
    floorEnv: 0.55, baseColor: 0x33322d,
  });
  const { w: W, d: D, h: H } = ctx.site.map;

  // brass inlay rectangle around the build floor
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08d4c, metalness: 0.9, roughness: 0.35 });
  const bx0 = -17.2, bx1 = 16.2, bz0 = -10.2, bz1 = 10.2;
  for (const [w, d, x, z] of [
    [bx1 - bx0, 0.06, (bx0 + bx1) / 2, bz0],
    [bx1 - bx0, 0.06, (bx0 + bx1) / 2, bz1],
    [0.06, bz1 - bz0, bx0, (bz0 + bz1) / 2],
    [0.06, bz1 - bz0, bx1, (bz0 + bz1) / 2],
  ]) {
    plane(w, d, brass, x, 0.013, z, root, -Math.PI / 2);
  }
  floorMark(ctx, "HELIOS", "WEST HALL · CAMPUS", 0, 12.6, 6.4, "#d8a22b", 0, 0.34);

  // skylight strips
  for (let i = 0; i < 3; i++) {
    const z = -8 + i * 8;
    box(30, 0.12, 2.0, std(0x394046, 0.5, 0.5), 0, H - 0.08, z, root, false, false);
    const skyMat = new THREE.MeshStandardMaterial({ color: 0xdcecf9, emissive: 0xeaf6ff, emissiveIntensity: 0.95 });
    plane(29.4, 1.7, skyMat, 0, H - 0.16, z, root, Math.PI / 2);
    for (let x = -14; x <= 14; x += 4) {
      box(0.08, 0.08, 2.0, M.steelDark, x, H - 0.2, z, root, false, false);
    }
  }

  // acoustic baffles
  const baffleMat = std(0x3f3d38, 0.05, 0.85);
  for (let i = 0; i < 5; i++) {
    const z = -7.4 + i * 3.7;
    for (let x = -12; x <= 12; x += 6) {
      box(0.06, 0.44, 2.6, baffleMat, x, H - 1.05, z, root, false, false);
    }
  }

  // west glass wall to the atrium
  for (let i = 0; i < 5; i++) {
    const z = -10 + i * 5;
    const g = new THREE.Group();
    g.position.set(-W / 2 + 0.24, 3.1, z);
    g.rotation.y = Math.PI / 2;
    root.add(g);
    box(4.9, 4.2, 0.08, M.steelDark, 0, 0, 0, g, false);
    plane(4.74, 4.04, new THREE.MeshBasicMaterial({ map: windowTexture("atrium"), toneMapped: false }), 0, 0, 0.05, g);
    plane(4.8, 4.1, M.glassClear, 0, 0, 0.075, g);
    box(5.0, 0.1, 0.16, M.steelDark, 0, 2.12, 0.1, g);
    box(5.0, 0.1, 0.16, M.steelDark, 0, 0.06, 0.1, g);
    for (let m = 1; m < 3; m++) box(0.06, 4.1, 0.14, M.steelDark, -2.45 + m * 1.63, 0, 0.1, g, false);
  }
  point(root, 0xdff0ff, 30, 22, -13, 4.0, 0);

  // wood feature wall + backlit HELIOS mark on the north wall
  box(15, 5.6, 0.16, new THREE.MeshStandardMaterial({ map: woodSlatTexture(), roughness: 0.7, metalness: 0.05 }),
    -6.0, 2.8, -D / 2 + 0.24, root, false, true);
  for (const dx of [-13.2, 1.2]) box(0.12, 5.6, 0.22, M.steelDark, -6.0 + dx, 2.8, -D / 2 + 0.3, root, false);
  const heroMat = new THREE.MeshStandardMaterial({
    map: heroSignTexture("HELIOS", "WEST HALL  //  CAMPUS", "#e8b96b", "HELIOS SYSTEMS", "WH"),
    emissiveMap: heroSignTexture("HELIOS", "WEST HALL  //  CAMPUS", "#e8b96b", "HELIOS SYSTEMS", "WH"),
    emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.5, metalness: 0.1,
  });
  box(7.2, 1.9, 0.08, M.black, -6.0, 4.4, -D / 2 + 0.34, root, false);
  plane(6.9, 1.65, heroMat, -6.0, 4.4, -D / 2 + 0.4, root);
  for (const dx of [-3.55, 3.55]) box(0.04, 1.9, 0.1, M.emissiveAmber, -6.0 + dx, 4.4, -D / 2 + 0.41, root, false);
  point(root, 0xffd9a6, 10, 9, -6.0, 4.2, -D / 2 + 1.6);

  telemetry(ctx, 6.6, 3.0, -D / 2 + 0.22, 0, 2.2, 1.1);
  wallClock(ctx, 12.0, 3.6, -D / 2 + 0.24);
  wallSign(root, signTexture("WEST HALL", "WORKSHOP · BUILD FLOOR", "#e8b96b", "HELIOS CAMPUS"),
    15.0, 2.2, -D / 2 + 0.22, 3.4, 1.05);
  wallSign(root, signTexture("ENTRANCE", "RECEPTION · VISITORS", "#63e6a0", "HELIOS CAMPUS"),
    0, 4.2, D / 2 - 0.24, 2.6, 0.8, Math.PI);

  // glass entrance on the south wall with daylight behind
  box(7.4, 4.8, 0.18, M.steelDark, 0, 2.4, D / 2 - 0.24, root, false);
  plane(7.0, 4.4, new THREE.MeshStandardMaterial({
    color: 0xc7d7e2, emissive: 0xdfeefb, emissiveIntensity: 0.75, roughness: 0.5,
  }), 0, 2.4, D / 2 - 0.33, root);
  for (let i = 0; i < 3; i++) box(0.07, 4.4, 0.12, M.steelDark, -2.34 + i * 2.34, 2.4, D / 2 - 0.36, root, false);
  point(root, 0xeaf4ff, 18, 12, 0, 2.2, D / 2 - 1.4);

  // living wall + planters
  box(7.5, 2.9, 0.24, new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.9 }),
    W / 2 - 0.3, 2.0, -4.5, root, false, true);
  box(7.8, 0.18, 0.36, M.steelDark, W / 2 - 0.34, 3.46, -4.5, root, false);
  box(7.8, 0.18, 0.36, M.steelDark, W / 2 - 0.34, 0.55, -4.5, root, false);
  addCollider(W / 2 - 0.9, W / 2 - 0.1, -8.3, -0.7);

  for (const [x, z] of [[-17.4, 11.6], [16.6, 10.6], [-17.4, -10.2]]) {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    root.add(p);
    cyl(0.55, 0.42, 0.85, std(0x5a5147, 0.2, 0.85), 0, 0.42, 0, p);
    cyl(0.07, 0.09, 1.7, M.wood, 0, 1.35, 0, p);
    for (let i = 0; i < 8; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), std(0x3c6f45, 0.05, 0.8));
      leaf.scale.set(1, 0.7, 1);
      leaf.position.set(Math.cos(i * 1.7) * 0.4, 2.0 + Math.random() * 0.5, Math.sin(i * 1.7) * 0.4);
      p.add(leaf);
    }
    addCollider(x - 0.62, x + 0.62, z - 0.62, z + 0.62);
  }

  // lounge in the south-west corner
  const rug = new THREE.MeshStandardMaterial({ color: 0x4a423a, roughness: 0.95 });
  plane(6.4, 4.2, rug, -11.2, 0.012, 11.8, root, -Math.PI / 2);
  const sofa = new THREE.Group();
  sofa.position.set(-11.4, 0, 13.0);
  sofa.rotation.y = Math.PI;
  root.add(sofa);
  box(4.8, 0.42, 1.4, std(0x596b5f, 0.1, 0.85), 0, 0.42, 0, sofa);
  box(4.8, 0.72, 0.42, std(0x4d5f54, 0.1, 0.85), 0, 0.9, 0.5, sofa);
  for (const dx of [-2.2, 2.2]) box(0.36, 0.58, 1.4, std(0x4d5f54, 0.1, 0.85), dx, 0.62, 0, sofa);
  addCollider(-13.9, -8.9, 12.2, 13.8);
  const table = new THREE.Group();
  table.position.set(-11.2, 0, 10.6);
  root.add(table);
  box(1.8, 0.08, 0.9, M.woodLight, 0, 0.42, 0, table);
  for (const [dx, dz] of [[-0.75, -0.32], [0.75, -0.32], [-0.75, 0.32], [0.75, 0.32]]) {
    box(0.06, 0.42, 0.06, M.steelDark, dx, 0.21, dz, table);
  }
  cyl(0.1, 0.12, 0.06, M.white, 0.4, 0.48, 0, table);
  addCollider(-12.2, -10.2, 10.1, 11.1);

  // coffee bar in the south-east corner
  const bar = new THREE.Group();
  bar.position.set(10.4, 0, 13.2);
  bar.rotation.y = Math.PI;
  root.add(bar);
  box(4.4, 0.95, 0.9, std(0x333a40, 0.3, 0.6), 0, 0.48, 0, bar);
  box(4.6, 0.08, 1.0, M.woodLight, 0, 0.98, 0, bar);
  round(0.55, 0.66, 0.5, M.black, -1.1, 1.35, 0, bar, 0.04);
  screenPlane(0.34, 0.22, monitorTexture("b"), -1.1, 1.44, 0.26, bar);
  for (let i = 0; i < 3; i++) {
    cyl(0.05, 0.04, 0.12, M.white, 0.7 + i * 0.22, 1.08, 0.1, bar);
  }
  addCollider(7.9, 12.9, 12.4, 13.9);

  // glass office along the east wall
  const officeGlass = new THREE.MeshStandardMaterial({
    color: 0xcfe2f2, transparent: true, opacity: 0.22, roughness: 0.06, side: THREE.DoubleSide, depthWrite: false,
  });
  plane(9.6, 3.4, officeGlass, 18.0, 1.75, 2.0, root, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++) box(0.09, 3.5, 0.09, M.steelDark, 18.0, 1.75, -2.8 + i * 3.2, root, false);
  box(0.12, 0.1, 9.8, M.steelDark, 18.0, 3.5, 2.0, root, false);
  box(0.1, 0.1, 9.8, M.steelDark, 18.0, 0.04, 2.0, root, false);
  addCollider(17.8, 18.3, -3.0, 7.2);
  for (const z of [0.4, 3.4]) {
    box(2.6, 0.08, 1.1, M.woodLight, 19.0, 0.74, z, root);
    box(0.08, 0.72, 0.9, M.steelDark, 18.2, 0.37, z, root, false);
    box(0.08, 0.72, 0.9, M.steelDark, 19.8, 0.37, z, root, false);
    box(0.7, 0.42, 0.04, M.black, 19.0, 1.0, z, root, false);
    screenPlane(0.62, 0.36, monitorTexture("a"), 19.0, 1.0, z + 0.03, root);
    box(0.5, 0.45, 0.5, std(0x2f3539, 0.2, 0.7), 19.4, 0.22, z - 0.6, root);
  }

  // pendant lights over the lounge
  for (const [x, z] of [[-12.4, 11.6], [-9.8, 11.6], [9.4, 12.4], [11.6, 12.4]]) {
    cyl(0.02, 0.02, 2.6, M.black, x, H - 1.3, z, root, 0, 0, 6).castShadow = false;
    cyl(0.2, 0.08, 0.18, std(0x2c2a24, 0.4, 0.5), x, H - 2.55, z, root, 0, 0, 18).castShadow = false;
    const b = new THREE.MeshStandardMaterial({ color: 0x20180c, emissive: 0xffcf94, emissiveIntensity: 2.3 });
    cyl(0.11, 0.11, 0.06, b, x, H - 2.66, z, root, 0, 0, 14).castShadow = false;
    point(root, 0xffcf94, 10, 11, x, H - 2.8, z);
  }

  contactShadow(root, -11.4, 13.0, 5.6, 2.4, 0.38);
  contactShadow(root, -11.2, 10.6, 2.8, 1.8, 0.34);
  contactShadow(root, 10.4, 13.2, 5.2, 2.0, 0.36);
  contactShadow(root, 3.0, 8.6, 1.8, 1.8, 0.3);
  contactShadow(root, 19.0, 1.9, 3.0, 4.0, 0.34);
  contactShadow(root, 19.5, -4.5, 1.4, 8.4, 0.34);
  contactShadow(root, -19.4, 3.0, 1.6, 1.6, 0.3);

  hemi(root, 0xf2f8ff, 0x5a5040, 0.55);
  keyLight(root, { color: 0xf4f7ff, intensity: 0.62, x: -12, y: 17, z: 8, extent: 24, far: 60 });
  keyLight(root, { color: 0xcfe0f0, intensity: 0.24, x: 16, y: 12, z: -10, extent: 24, far: 60 });
  point(root, 0xdcefff, 7.5, 26, 0, 5.4, 0);
  ctx.accent = "#e8b96b";
}

/* ── map: Aurora high-density lab ──────────────────────────── */
function buildHighDensity(ctx) {
  const { root, addCollider } = ctx;
  shell(ctx, {
    floor: "dark", wall: "tech", ceiling: 0xb8b2c6, ceilingKind: "tech", ceilingRepeat: [11.7, 9.2], ceilingBump: 0.02,
    wallTint: 0xb2abbf, wallModule: [2.4, 1.2], floorTint: 0xb3aeba, roughness: 0.58, metalness: 0.1,
    wallRough: 0.6, wallMetal: 0.3, floorRepeat: [4.67, 3.67], floorBump: 0.016, wallBump: 0.03,
    baseColor: 0x1c1a22, baseGrime: 0.18,
  });
  const { w: W, d: D, h: H } = ctx.site.map;

  // magenta cove lines + floor glow strips
  for (const z of [-D / 2 + 0.26, D / 2 - 0.26]) {
    box(W - 1, 0.035, 0.05, M.emissiveMagenta, 0, 3.9, z, root, false, false);
    box(W - 1, 0.02, 0.05, M.emissiveBlue, 0, 0.14, z, root, false, false);
  }
  for (const x of [-W / 2 + 0.26, W / 2 - 0.26]) {
    box(0.05, 0.035, D - 1, M.emissiveMagenta, x, 3.9, 0, root, false, false);
    box(0.05, 0.02, D - 1, M.emissiveBlue, x, 0.14, 0, root, false, false);
  }
  const gx0 = -12.6, gx1 = 12.6, gz0 = -7.6, gz1 = 7.6;
  for (const [w, d, x, z] of [
    [gx1 - gx0, 0.05, 0, gz0], [gx1 - gx0, 0.05, 0, gz1],
    [0.05, gz1 - gz0, gx0, 0], [0.05, gz1 - gz0, gx1, 0],
  ]) {
    plane(w, d, new THREE.MeshBasicMaterial({ color: 0xff3fae, transparent: true, opacity: 0.6 }), x, 0.013, z, root, -Math.PI / 2);
  }
  // hazard chevrons at the entry
  const chev = new THREE.MeshBasicMaterial({ map: stripeTexture(), transparent: true, opacity: 0.55 });
  plane(4.4, 0.5, chev, 0, 0.014, 8.4, root, -Math.PI / 2);
  floorMark(ctx, "LAB 09", "AURORA LABS · LIQUID COOLED", -8.6, 9.2, 4.4, "#ff3fae", 0, 0.36);
  floorMark(ctx, "CDU", "COOLANT", 10.6, -8.6, 1.7, "#5fd8ff", 0, 0.4);
  floorMark(ctx, "DRAIN", "", 0, 9.6, 1.5, "#5fd8ff", 0, 0.3);

  // ceiling pipe runs + trays
  for (let i = 0; i < 5; i++) {
    const z = -8 + i * 4;
    cyl(0.09, 0.09, W - 2, i % 2 ? std(0x7a2b2b, 0.5, 0.45) : std(0x224a63, 0.5, 0.45),
      0, H - 0.5, z, root, 0, Math.PI / 2, 12).castShadow = false;
    for (let x = -W / 2 + 2; x < W / 2; x += 5) {
      box(0.04, 0.5, 0.04, M.steelDark, x, H - 0.26, z, root, false, false);
    }
  }
  for (const z of [-4.4, 3.2]) {
    box(W - 3, 0.08, 0.7, M.steelDark, 0, H - 0.78, z, root, false, false);
    for (let i = 0; i < 3; i++) {
      cyl(0.035, 0.035, W - 4, std(i === 0 ? 0x2a3036 : 0x1e2327, 0.2, 0.8),
        0, H - 0.71 + i * 0.03, z - 0.2 + i * 0.2, root, 0, Math.PI / 2, 8).castShadow = false;
    }
  }
  const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x5a4a6a, 1.1);
  root.add(hemiLight);

  // magenta ceiling strip lights
  for (const x of [-8, 0, 8]) {
    box(0.24, 0.04, D - 5, M.emissiveMagenta, x, H - 0.14, 0, root, false, false);
    point(root, 0xff3fae, 6, 10, x, H - 0.5, 0);
  }
  point(root, 0x5fd8ff, 14, 14, -8, 2.6, 6);
  point(root, 0xcfd8ff, 12, 14, 4, 2.2, 2);
  point(root, 0xdfe8ff, 10, 10, 0, 2.2, -8.2);

  // CDU row on the north wall
  for (let i = 0; i < 3; i++) {
    const x = -6.2 + i * 6.2;
    const g = new THREE.Group();
    g.position.set(x, 0, -D / 2 + 0.85);
    root.add(g);
    box(2.4, 2.35, 1.15, std(0x26262d, 0.55, 0.42), 0, 1.17, 0, g);
    box(2.46, 0.1, 1.2, std(0x3b3b44, 0.7, 0.35), 0, 2.38, 0, g);
    const gr = new THREE.MeshStandardMaterial({ map: grilleTexture(true), roughness: 0.5, metalness: 0.5 });
    plane(1.3, 1.2, gr, -0.4, 1.2, 0.59, g);
    box(0.7, 0.44, 0.04, M.black, 0.6, 1.75, 0.58, g, false);
    screenPlane(0.6, 0.36, monitorTexture(i === 1 ? "b" : "a"), 0.6, 1.75, 0.6, g);
    // gauges
    for (let k = 0; k < 3; k++) {
      cyl(0.09, 0.09, 0.04, M.steelLight, 0.45 + k * 0.26, 1.25, 0.59, g, Math.PI / 2, 0, 14);
      cyl(0.07, 0.07, 0.02, k === 2 ? M.emissiveRed : M.emissiveBlue, 0.45 + k * 0.26, 1.25, 0.62, g, Math.PI / 2, 0, 14);
    }
    // pipes up to the ceiling
    cyl(0.11, 0.11, H - 2.4, std(0x7a2b2b, 0.5, 0.45), -0.7, 2.4 + (H - 2.4) / 2, -0.2, g, 0, 0, 12);
    cyl(0.11, 0.11, H - 2.4, std(0x224a63, 0.5, 0.45), -0.35, 2.4 + (H - 2.4) / 2, -0.2, g, 0, 0, 12);
    cyl(0.2, 0.2, 0.22, M.steelDark, -0.7, 2.5, -0.2, g, 0, 0, 14);
    addCollider(x - 1.25, x + 1.25, -D / 2 + 0.2, -D / 2 + 1.5);
  }

  // coolant manifold on the east wall
  const manifold = new THREE.Group();
  manifold.position.set(W / 2 - 0.45, 0, 1.4);
  root.add(manifold);
  for (let i = 0; i < 2; i++) {
    const z = -1.6 + i * 3.2;
    cyl(0.13, 0.13, 3.2, std(i ? 0x224a63 : 0x7a2b2b, 0.6, 0.4), 0, 1.8, z, manifold, 0, 0, 12);
    for (let v = 0; v < 4; v++) {
      cyl(0.18, 0.18, 0.07, M.red, 0, 0.7 + v * 0.7, z, manifold, Math.PI / 2, 0, 14);
    }
    cyl(0.16, 0.16, 0.5, M.steelLight, 0, 3.45, z, manifold, 0, 0, 14);
  }
  box(0.25, 2.9, 7.2, std(0x1d1d23, 0.5, 0.5), W / 2 - 0.2, 1.5, 1.4, root, false);
  addCollider(W / 2 - 0.9, W / 2 - 0.1, -2.4, 5.2);

  // rear-door heat exchangers on the west wall
  for (const z of [-3.4, 2.6]) {
    const g = new THREE.Group();
    g.position.set(-W / 2 + 0.6, 0, z);
    root.add(g);
    for (const dz of [-1.1, 1.1]) box(0.12, 2.2, 0.12, M.steelDark, 0, 1.1, dz, g);
    for (const dz of [-1.1, 1.1]) box(0.12, 0.12, 2.2, M.steelDark, -0.5, 2.2, 0, g);
    const coil = new THREE.MeshStandardMaterial({ map: grilleTexture(true), roughness: 0.55, metalness: 0.6 });
    plane(0.06, 2.0, coil, 0.04, 1.15, 0, g, 0, Math.PI / 2);
    cyl(0.07, 0.07, 0.7, std(0x224a63, 0.6, 0.4), 0.25, 2.3, 0.7, g, 0, 0, 10);
    addCollider(-W / 2 + 0.1, -W / 2 + 0.85, z - 1.25, z + 1.25);
  }

  // nitrogen cylinders + toolbox
  for (let i = 0; i < 2; i++) {
    const x = -11.8 + i * 0.7;
    cyl(0.19, 0.19, 1.5, std(0x2f3a42, 0.55, 0.4), x, 0.75, 8.4, root, 0, 0, 16);
    cyl(0.12, 0.12, 0.16, M.steelLight, x, 1.56, 8.4, root, 0, 0, 12);
    cyl(0.06, 0.06, 0.2, M.steelDark, x, 1.7, 8.4, root, 0, 0, 8);
  }
  addCollider(-12.3, -10.8, 8.0, 8.8);

  const tool = new THREE.Group();
  tool.position.set(11.2, 0, 7.4);
  root.add(tool);
  box(1.2, 0.85, 0.55, std(0x4a2530, 0.45, 0.5), 0, 0.43, 0, tool);
  for (let i = 0; i < 3; i++) box(1.16, 0.03, 0.02, M.steelDark, 0, 0.24 + i * 0.22, 0.28, tool, false);
  box(0.36, 0.06, 0.3, M.steelLight, 0, 0.9, 0, tool, false);
  addCollider(10.5, 11.9, 7.0, 7.8);

  // drainage grate + floor markings
  const grate = new THREE.MeshStandardMaterial({ map: grilleTexture(true), roughness: 0.5, metalness: 0.6 });
  plane(1.2, 0.7, grate, 0, 0.016, 9.6, root, -Math.PI / 2);

  // containment frame with strip curtains at the south entry
  for (const x of [-9, -3, 3, 9]) box(0.1, 2.4, 0.1, M.steelDark, x, 1.2, 7.6, root);
  box(18.2, 0.1, 0.12, M.steelDark, 0, 2.4, 7.6, root, false);
  const strip = new THREE.MeshStandardMaterial({
    color: 0xcfc7d8, transparent: true, opacity: 0.2, side: THREE.DoubleSide, roughness: 0.4, depthWrite: false,
  });
  for (let i = 0; i < 12; i++) plane(0.42, 2.2, strip, -8.7 + i * 1.58, 1.15, 7.6, root);

  // doors + signage
  box(1.5, 2.3, 0.12, std(0x2b2b33, 0.6, 0.4), -4.6, 1.15, D / 2 - 0.26, root, false);
  box(0.05, 0.24, 0.04, M.emissiveGreen, -5.1, 1.15, D / 2 - 0.33, root, false);
  wallSign(root, signTexture("AURORA LABS", "LAB 09 · HIGH DENSITY", "#ff3fae", "LIQUID COOLED"),
    6.2, 3.3, -D / 2 + 0.22, 4.2, 1.3);
  wallSign(root, signTexture("DANGER", "COOLANT LOOP · 40 °C", "#ff5f54", "AURORA LABS"),
    -W / 2 + 0.24, 2.9, -1.8, 2.4, 0.75, Math.PI / 2);
  wallSign(root, signTexture("KEEP OUT", "AUTHORISED STAFF ONLY", "#e0524a", "LAB 09"),
    W / 2 - 0.24, 2.8, 6.8, 2.2, 0.7, -Math.PI / 2);
  telemetry(ctx, 8.2, 2.4, D / 2 - 0.22, Math.PI, 1.7, 0.85);

  // gauge wall + warning beacons
  box(2.4, 0.9, 0.12, std(0x17171c, 0.5, 0.5), 0, 2.9, -D / 2 + 0.24, root, false);
  for (let i = 0; i < 5; i++) {
    cyl(0.1, 0.1, 0.03, i > 3 ? M.emissiveAmber : M.emissiveBlue, -0.8 + i * 0.4, 2.9, -D / 2 + 0.31, root, Math.PI / 2, 0, 14);
  }
  const beacon = new THREE.Group();
  beacon.position.set(0, H - 1.9, -8.4);
  root.add(beacon);
  cyl(0.14, 0.14, 0.1, M.emissiveRed, 0, 0, 0, beacon, 0, 0, 14);
  ctx.updaters.push((t) => {
    beacon.visible = Math.sin(t * 2.2) > -0.2;
  });

  contactShadow(root, -6.2, -10.15, 3.2, 1.7, 0.36);
  contactShadow(root, 0, -10.15, 3.2, 1.7, 0.36);
  contactShadow(root, 6.2, -10.15, 3.2, 1.7, 0.36);
  contactShadow(root, 13.6, 1.4, 1.6, 7.4, 0.34);
  contactShadow(root, -13.5, -3.4, 1.6, 3.2, 0.32);
  contactShadow(root, -13.5, 2.6, 1.6, 3.2, 0.32);
  contactShadow(root, -11.4, 8.4, 2.4, 1.5, 0.3);
  contactShadow(root, 11.2, 7.4, 1.9, 1.2, 0.3);

  keyLight(root, { color: 0xb9c4ff, intensity: 0.95, x: 4, y: 9, z: 6, extent: 16, far: 34 });
  for (const [x, z] of [[-8, -6], [8, -6], [-8, 6], [8, 6]]) {
    point(root, 0xb9a8e0, 7, 12, x, 2.1, z);
  }
  point(root, 0x9fd8ff, 14, 16, 0, 2.4, 0);
  ctx.accent = "#ff3fae";
}

const BUILDERS = {
  industrial: buildIndustrial,
  garage: buildGarage,
  serverroom: buildServerRoom,
  colo: buildColo,
  campus: buildCampus,
  highdensity: buildHighDensity,
};

const SHOTS = {
  industrial: { pos: [6.8, 2.28, 9.4], look: [-4.3, 3.4, -12.9] },
  garage: { pos: [7.2, 2.0, 6.2], look: [-5.5, 1.45, -6.6] },
  serverroom: { pos: [4.9, 2.0, 6.5], look: [-3.2, 1.8, -7.5] },
  colo: { pos: [8.6, 2.3, 11.6], look: [-5.4, 3.6, -14.4] },
  campus: { pos: [6.8, 2.35, 10.6], look: [-5.0, 3.8, -13.2] },
  highdensity: { pos: [4.8, 2.05, 7.6], look: [-3.4, 2.4, -9.6] },
};

/* ── world rig ─────────────────────────────────────────────── */
export function createWorld(scene) {
  const world = new THREE.Group();
  scene.add(world);

  const mapRoot = new THREE.Group();
  world.add(mapRoot);
  const zoneGroup = new THREE.Group();
  world.add(zoneGroup);
  const gridGroup = new THREE.Group();
  world.add(gridGroup);

  const colliders = [];
  const mapUpdaters = [];
  const rigUpdaters = [];
  const refs = {};

  let site = SITES[0];
  let currentId = null;
  let stats = null;

  let zoneLabel = null;
  let mapTextures = [];
  const gridMat = new THREE.LineBasicMaterial({ color: 0x3f748c, transparent: true, opacity: 0.045 });
  const borderMat = new THREE.LineDashedMaterial({ color: 0xd8a22b, dashSize: 0.36, gapSize: 0.28, transparent: true, opacity: 0.42 });
  const markMat = new THREE.MeshBasicMaterial({ color: 0xd8a22b, transparent: true, opacity: 0.5 });
  const zoneMat = new THREE.LineDashedMaterial({
    color: 0x5fd8ff, dashSize: 0.42, gapSize: 0.24, transparent: true, opacity: 0.72,
  });

  // ambient dust (kept across sites, tinted per hall)
  const dustCount = 300;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 34;
    dustPos[i * 3 + 1] = Math.random() * 5.4 + 0.3;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 26;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffe3b8, size: 0.017, transparent: true, opacity: 0.18,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  world.add(dust);
  rigUpdaters.push(() => {
    const arr = dustGeo.attributes.position.array;
    for (let i = 0; i < dustCount; i++) {
      arr[i * 3 + 1] += Math.sin(performance.now() * 0.0002 + i) * 0.0006 + 0.0009;
      arr[i * 3] += Math.cos(performance.now() * 0.00013 + i * 0.4) * 0.0009;
      if (arr[i * 3 + 1] > 5.7) arr[i * 3 + 1] = 0.2;
    }
    dustGeo.attributes.position.needsUpdate = true;
  });

  const spawn = new THREE.Vector3(0, 1.7, 11.2);
  const bounds = { x0: -17.15, x1: 17.15, z0: -13.15, z1: 13.15 };
  const cinematic = {
    pos: new THREE.Vector3(6.8, 2.28, 9.4),
    look: new THREE.Vector3(-4.3, 3.4, -12.9),
  };

  function disposeGroup(group) {
    group.traverse((o) => {
      if (o.isMesh || o.isLine || o.isPoints) o.geometry?.dispose?.();
      if (o.isLight) {
        o.shadow?.map?.dispose?.();
        o.dispose?.();
      }
    });
    for (const child of [...group.children]) group.remove(child);
  }

  function setBuildBounds(b) {
    for (const child of [...zoneGroup.children]) {
      zoneGroup.remove(child);
      child.geometry?.dispose?.();
      if (child.material && child.material !== zoneMat) {
        child.material.map?.dispose?.();
        child.material.dispose?.();
      }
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
    for (const [x, z, w, d] of [
      [x0, z0, 1.2, 0.06], [x0, z0, 0.06, 1.2], [x1, z0, 1.2, 0.06], [x1, z0, 0.06, 1.2],
      [x0, z1, 1.2, 0.06], [x0, z1, 0.06, 1.2], [x1, z1, 1.2, 0.06], [x1, z1, 0.06, 1.2],
    ]) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tickMat);
      tick.rotation.x = -Math.PI / 2;
      tick.position.set(x + (w > d ? 0.6 : 0), 0.026, z + (d > w ? 0.6 : 0));
      zoneGroup.add(tick);
    }
    const label = new THREE.Sprite(new THREE.SpriteMaterial({
      map: floorTextTexture(`GRID ${x1 - x0} × ${z1 - z0} M`, "", "#5fd8ff", "center"),
      transparent: true, opacity: 0.42, depthWrite: false,
    }));
    label.scale.set(4.6, 1.15, 1);
    label.position.set((x0 + x1) / 2, 0.12, z1 + 0.45);
    label.visible = false;
    zoneGroup.add(label);
    zoneLabel = label;
  }

  function rebuildGrid(g) {
    for (const child of [...gridGroup.children]) {
      gridGroup.remove(child);
      child.geometry?.dispose?.();
    }
    const x0 = g.minX, x1 = g.maxX + 1, z0 = g.minZ, z1 = g.maxZ + 1;
    const gridPts = [];
    for (let x = x0; x <= x1; x++) {
      gridPts.push(new THREE.Vector3(x, 0.008, z0), new THREE.Vector3(x, 0.008, z1));
    }
    for (let z = z0; z <= z1; z++) {
      gridPts.push(new THREE.Vector3(x0, 0.008, z), new THREE.Vector3(x1, 0.008, z));
    }
    gridGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gridPts), gridMat));

    const borderPts = [];
    borderPts.push(new THREE.Vector3(x0, 0.018, z0), new THREE.Vector3(x1, 0.018, z0));
    borderPts.push(new THREE.Vector3(x1, 0.018, z0), new THREE.Vector3(x1, 0.018, z1));
    borderPts.push(new THREE.Vector3(x1, 0.018, z1), new THREE.Vector3(x0, 0.018, z1));
    borderPts.push(new THREE.Vector3(x0, 0.018, z1), new THREE.Vector3(x0, 0.018, z0));
    const border = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(borderPts), borderMat);
    border.computeLineDistances();
    gridGroup.add(border);

    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      const a = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.06), markMat);
      a.rotation.x = -Math.PI / 2;
      a.position.set(x, 0.02, z);
      gridGroup.add(a);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.9), markMat);
      b.rotation.x = -Math.PI / 2;
      b.position.set(x, 0.02, z);
      gridGroup.add(b);
    }
  }

  function drawDisplay() {
    const c = refs.displayCanvas;
    if (!c) return;
    const x = c.getContext("2d");
    const s = stats || {};
    const temp = s.temp ?? 19;
    const powerUse = s.powerUse ?? 0, powerCap = s.powerCap ?? 0;
    const cool = (s.coolUse?.air ?? 0) + (s.coolUse?.liquid ?? 0);
    const online = s.onlineRacks ?? 0, racks = s.racks ?? 0;
    const accent = ctxAccent();
    x.fillStyle = "#050a0d"; x.fillRect(0, 0, 512, 256);
    x.strokeStyle = "rgba(120,200,220,.25)"; x.lineWidth = 2; x.strokeRect(8, 8, 496, 240);
    x.fillStyle = accent; x.font = "700 22px Consolas, monospace";
    x.fillText(`${site.hall} // TELEMETRY`, 24, 42);
    x.fillStyle = temp > 40 ? "#ff6b5f" : "#63e6a0";
    x.font = "700 38px Consolas, monospace"; x.fillText(`${temp.toFixed(1)} °C`, 24, 96);
    x.fillStyle = "rgba(180,205,225,.75)"; x.font = "500 18px Consolas, monospace";
    x.fillText(`POWER   ${powerUse.toFixed(1)} / ${powerCap.toFixed(1)} kW`, 24, 136);
    x.fillText(`COOLING ${cool.toFixed(1)} kW`, 24, 164);
    x.fillText(`RACKS   ${String(online).padStart(2, "0")} / ${String(racks).padStart(2, "0")}`, 24, 192);
    x.fillStyle = accent; x.font = "500 16px Consolas, monospace";
    x.fillText(site.facility.toUpperCase(), 24, 228);
    x.fillStyle = "#63e6a0"; x.beginPath(); x.arc(470, 44, 6, 0, Math.PI * 2); x.fill();
    x.font = "500 13px Consolas, monospace"; x.fillText("LIVE", 440, 72);
    refs.displayTex.needsUpdate = true;
  }

  let accent = "#4fd8ef";
  function ctxAccent() { return accent; }

  function loadSite(next) {
    if (!next) return;
    if (next.id === currentId) return;
    for (const t of mapTextures) t.dispose?.();
    mapTextures.length = 0;
    refs.displayCanvas = null;
    refs.displayTex = null;
    refs.hourHand = null;
    refs.minHand = null;
    disposeGroup(mapRoot);
    colliders.length = 0;
    mapUpdaters.length = 0;
    currentId = next.id;
    site = next;
    stats = null;
    accent = "#4fd8ef";
    const meta = next.map || { w: 36, d: 28, h: 6.4 };
    const ctx = {
      root: mapRoot,
      site: next,
      refs,
      updaters: mapUpdaters,
      accent: accent,
      tex: (t) => { mapTextures.push(t); return t; },
      addCollider: (a, b, c, d) => colliders.push({ minX: a, maxX: b, minZ: c, maxZ: d }),
    };
    const build = BUILDERS[next.id] || buildIndustrial;
    build(ctx);
    accent = ctx.accent || "#4fd8ef";
    const shot = SHOTS[next.id] || SHOTS.industrial;
    cinematic.pos.set(shot.pos[0], shot.pos[1], shot.pos[2]);
    cinematic.look.set(shot.look[0], shot.look[1], shot.look[2]);
    spawn.set(0, 1.7, meta.spawnZ ?? (meta.d / 2 - 2.2));
    bounds.x0 = -(meta.w / 2 - 0.85);
    bounds.x1 = meta.w / 2 - 0.85;
    bounds.z0 = -(meta.d / 2 - 0.85);
    bounds.z1 = meta.d / 2 - 0.85;
    dustMat.color.set(next.id === "garage" ? 0xe8d4b0 : next.id === "highdensity" ? 0xd9c6ff : 0xffe3b8);
    dustMat.opacity = next.id === "garage" ? 0.12 : next.id === "highdensity" ? 0.1 : 0.18;
    rebuildGrid(next.grid);
    setBuildBounds(next.grid);
    drawDisplay();
  }

  const api = {
    world,
    colliders,
    refs,
    spawn,
    bounds,
    cinematic,
    get site() { return site; },
    get siteId() { return currentId; },
    loadSite,
    setBuildBounds,
    buildModeGrid(on) {
      gridMat.opacity = on ? 0.3 : 0.045;
      borderMat.opacity = on ? 0.9 : 0.42;
      markMat.opacity = on ? 0.9 : 0.5;
      if (zoneLabel) zoneLabel.visible = on;
    },
    update(t, dt) {
      for (const fn of rigUpdaters) fn(t, dt);
      for (const fn of mapUpdaters) fn(t, dt);
    },
    updateDisplay(nextStats) {
      stats = nextStats;
      drawDisplay();
    },
  };

  // The first site is always available, so the title screen has a hall.
  loadSite(siteById("industrial"));

  return api;
}
