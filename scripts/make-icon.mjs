/* Generates build/icon.png: a dark rounded tile with an amber H. No dependencies. */

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const SIZE = 512;
const SS = 2; // supersampling for smooth edges

function mix(a, b, t) {
  return a + (b - a) * t;
}

function inRect(x, y, x0, y0, x1, y1) {
  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

function roundedAlpha(x, y, inset, radius) {
  const min = inset;
  const max = SIZE - inset;
  if (x < min || y < min || x > max || y > max) return 0;
  const cx = Math.min(Math.max(x, min + radius), max - radius);
  const cy = Math.min(Math.max(y, min + radius), max - radius);
  const d = Math.hypot(x - cx, y - cy);
  return d <= radius ? 1 : 0;
}

function colorAt(x, y) {
  const alpha = roundedAlpha(x, y, 8, 104);
  if (!alpha) return [0, 0, 0, 0];

  // Vertical gradient background.
  const t = y / SIZE;
  let r = mix(13, 5, t);
  let g = mix(26, 9, t);
  let b = mix(39, 15, t);

  // Soft amber glow behind the H.
  const d = Math.hypot(x - SIZE / 2, y - SIZE / 2);
  const glow = Math.max(0, 1 - d / 235) ** 2 * 0.22;
  r += 242 * glow;
  g += 181 * glow;
  b += 68 * glow;

  // Faint grid dots.
  if ((x + 4) % 36 < 6 && (y + 4) % 36 < 6) {
    r += 12;
    g += 16;
    b += 20;
  }

  // Amber H.
  const bar1 = inRect(x, y, 148, 118, 204, 394);
  const bar2 = inRect(x, y, 308, 118, 364, 394);
  const cross = inRect(x, y, 148, 236, 364, 276);
  if (bar1 || bar2 || cross) {
    const shade = mix(1, 0.86, (y - 118) / 276);
    r = 255 * shade;
    g = 198 * shade;
    b = 88 * shade;
  }

  return [r, g, b, alpha * 255];
}

const raw = Buffer.alloc(SIZE * SIZE * 4);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const c = colorAt(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
        r += c[0] * c[3];
        g += c[1] * c[3];
        b += c[2] * c[3];
        a += c[3];
      }
    }
    const i = (y * SIZE + x) * 4;
    if (a > 0) {
      raw[i] = Math.round(r / a);
      raw[i + 1] = Math.round(g / a);
      raw[i + 2] = Math.round(b / a);
    }
    raw[i + 3] = Math.round(a / (SS * SS));
  }
}

const table = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA

const lines = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  lines[y * (SIZE * 4 + 1)] = 0;
  raw.copy(lines, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(lines, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

mkdirSync("build", { recursive: true });
writeFileSync("build/icon.png", png);
console.log(`build/icon.png ${png.length} bytes`);
