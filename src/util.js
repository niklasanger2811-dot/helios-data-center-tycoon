export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const uid = () => Math.random().toString(36).slice(2, 10);

export function fmtMoney(v, decimals = false) {
  const n = Math.max(0, v);
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + "M";
  if (n >= 1e4) return "$" + (n / 1e3).toFixed(1) + "k";
  if (n >= 1e3) return "$" + Math.round(n).toLocaleString("en-US");
  return "$" + n.toFixed(decimals ? 2 : 0);
}

export function fmtMoneyExact(v) {
  return "$" + Math.round(v).toLocaleString("en-US");
}

export function fmtNum(v) {
  if (v >= 1e9) return (v / 1e9).toFixed(2) + "B";
  if (v >= 1e6) return (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + "M";
  if (v >= 1e4) return (v / 1e3).toFixed(1) + "k";
  if (v >= 1e3) return (v / 1e3).toFixed(1) + "k";
  return Math.round(v).toString();
}

export function fmtRate(v) {
  if (v >= 1e6) return (v / 1e6).toFixed(2) + "M/s";
  if (v >= 1e3) return (v / 1e3).toFixed(1) + "k/s";
  return v.toFixed(v < 10 ? 1 : 0) + "/s";
}

export function fmtTime(seconds) {
  if (!isFinite(seconds) || seconds <= 0) return "—";
  if (seconds >= 3600) return Math.floor(seconds / 3600) + "h " + Math.floor((seconds % 3600) / 60) + "m";
  const m = Math.floor(seconds / 60);
  const s = Math.ceil(seconds % 60);
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}` : `${s}s`;
}

export function fmtKW(v) {
  if (v >= 1000) return (v / 1000).toFixed(2) + " MW";
  return (v < 10 ? v.toFixed(2) : v.toFixed(1)) + " kW";
}

export function weightedFuel(items, load) {
  const gens = items.filter((i) => i.cat === "power");
  if (!gens.length) return 0;
  const totalCap = gens.reduce((a, g) => a + g.cap, 0);
  if (!totalCap) return 0;
  const avg = gens.reduce((a, g) => a + (g.fuel || 0) * g.cap, 0) / totalCap;
  return load * avg;
}
