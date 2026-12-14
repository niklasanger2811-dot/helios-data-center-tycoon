import {
  ITEMS, START_CASH, LEVELS, levelForXp, contractScale, PROJECTS, OBJECTIVES,
  SITES, DEFAULT_SITE, siteById, RACK_COMPONENTS,
} from "./data.js";
import { clamp, pick, uid } from "./util.js";

export const GRID = { minX: -16, maxX: 15, minZ: -9, maxZ: 9, cell: 1 };
export const SAVE_KEY = "helios_hall01_save_v1";
export const SANDBOX_KEY = "helios_sandbox_save_v1";

export const CABLE_INFO = {
  power: { label: "Power", short: "PWR", color: "#f2b544", maxLen: 28 },
  net: { label: "Network", short: "NET", color: "#5b8cff", maxLen: 46 },
  cool: { label: "Coolant", short: "CLT", color: "#4fd8ef", maxLen: 28 },
};

const def = (item) => ITEMS[item.type];
export const unitsOf = (item) => (def(item)?.tier === 6 ? 2 : 1);

export function footprint(type, rot) {
  const [w, d] = ITEMS[type].size;
  return rot % 180 === 0 ? [w, d] : [d, w];
}

const isNode = (d) => !!d.node;
const isPowerSource = (d) => d.cat === "power" && !d.node && (d.cap || 0) > 0;
const isSwitch = (d) => d.cat === "network" && !d.node && (d.ports || 0) > 0;
const isCooler = (d) => d.cat === "cooling" && !d.node && (d.cap || 0) > 0;

export class Sim {
  constructor(hooks = {}) {
    this.hooks = hooks;
    this.sandbox = null;
    this.siteId = DEFAULT_SITE;
    this.unlockedSites = [DEFAULT_SITE];
    this.reset();
  }

  reset() {
    this.cash = START_CASH;
    this.xp = 0;
    this.level = 1;
    this.tokens = 0;
    this.lifetimeTokens = 0;
    this.completedContracts = 0;
    this.items = [];
    this.cables = [];
    this.contract = null;
    this.offers = [];
    this.objectiveIndex = 0;
    this.completedObjectives = [];
    this.time = 0;
    this.speed = 1;
    this.temp = 19;
    this.tempTarget = 19;
    this.fault = null;
    this.faultClock = 0;
    this.faultGrace = 150;
    this.botClock = 0;
    this.links = [];
    this.autoCable = true;
    this.siteId = DEFAULT_SITE;
    this.unlockedSites = [DEFAULT_SITE];
    this.bounds = { ...siteById(DEFAULT_SITE).grid };
    this.sandbox = null;
    this.stats = this.blankStats();
    for (let i = 0; i < 3; i++) this.offers.push(this.makeOffer());
    this.evaluate();
  }

  get site() { return siteById(this.siteId); }
  get saveKey() { return this.sandbox ? SANDBOX_KEY : SAVE_KEY; }
  get isSandbox() { return !!this.sandbox; }
  get allUnlocked() { return !!this.sandbox?.allUnlocked; }

  blankStats() {
    return {
      powerCap: 0, powerUse: 0, powerRatio: 1,
      coolCap: { air: 0, liquid: 0 }, coolUse: { air: 0, liquid: 0 },
      portCap: 0, portUse: 0, racks: 0, onlineRacks: 0, offlineRacks: 0,
      income: 0, fuel: 0, rent: 0, net: 0, tokensRate: 0, trainingRate: 0,
      trainingRacks: 0, cloudRacks: 0, assetValue: 0,
      temp: 19, throttle: 1, airOver: 0, liquidOver: 0,
      bonus: 0, projectBonus: 0, faults: 0, cables: 0, cableLength: 0,
    };
  }

  /* ── site helpers ───────────────────────────────────────── */
  siteUnlocked(id) {
    return this.unlockedSites.includes(id) || this.allUnlocked;
  }

  canRelocate(id) {
    const s = siteById(id);
    if (!s) return { ok: false, reason: "Unknown site." };
    if (id === this.siteId) return { ok: false, reason: "You already operate here." };
    const owned = this.siteUnlocked(id);
    if (owned) return { ok: true, owned: true, price: 0 };
    if (this.level < s.level) {
      return { ok: false, reason: `Unlocks at level ${s.level} · ${LEVELS[s.level - 1].name}` };
    }
    if (this.cash < s.price) return { ok: false, reason: "Not enough cash to buy this site." };
    return { ok: true, owned: false, price: s.price };
  }

  relocate(id) {
    const check = this.canRelocate(id);
    if (!check.ok) return check;
    const s = siteById(id);
    let refund = 0;
    for (const item of this.items) {
      refund += this.sellValue(item);
    }
    if (!check.owned) this.cash -= check.price;
    this.cash += refund;
    const previous = this.siteId;
    this.items = [];
    this.cables = [];
    this.siteId = id;
    this.bounds = { ...s.grid };
    this.temp = 19;
    this.tempTarget = 19;
    if (!this.unlockedSites.includes(id)) this.unlockedSites.push(id);
    this.evaluate();
    this.hooks.onSiteChange?.(s, previous);
    this.hooks.onTopologyChange?.();
    this.hooks.onToast?.(`Moved to ${s.name} · −$${check.price.toLocaleString("en-US")} · +$${refund.toLocaleString("en-US")} hardware sale`, "build");
    return { ok: true, site: s, refund, price: check.price };
  }

  /* ── helpers ─────────────────────────────────────────────── */
  defOf(item) { return ITEMS[item.type]; }

  lockedReason(type) {
    const d = ITEMS[type];
    if (!d) return "Unknown module.";
    if (this.allUnlocked) return null;
    if (this.level < d.level) {
      return `Unlocks at level ${d.level} · ${LEVELS[d.level - 1].name}`;
    }
    if (d.requires && !this.items.some((i) => i.type === d.requires)) {
      return `Needs a ${ITEMS[d.requires].name} in the hall.`;
    }
    return null;
  }

  canPlace(type, x, z, rot) {
    const d = ITEMS[type];
    if (!d) return { ok: false, reason: "Unknown module." };
    const lock = this.lockedReason(type);
    if (lock) return { ok: false, reason: lock };
    if (this.cash < d.price) return { ok: false, reason: "Not enough cash." };
    const [fw, fd] = footprint(type, rot);
    const b = this.bounds;
    if (x < b.minX || z < b.minZ || x + fw - 1 > b.maxX || z + fd - 1 > b.maxZ) {
      return { ok: false, reason: "Outside this site's leased floor." };
    }
    const used = this.occupied();
    for (let ix = x; ix < x + fw; ix++) {
      for (let iz = z; iz < z + fd; iz++) {
        if (used.has(`${ix},${iz}`)) return { ok: false, reason: "Floor tile already occupied." };
      }
    }
    return { ok: true };
  }

  occupied() {
    const set = new Set();
    for (const item of this.items) {
      const [fw, fd] = footprint(item.type, item.rot);
      for (let ix = item.x; ix < item.x + fw; ix++) {
        for (let iz = item.z; iz < item.z + fd; iz++) set.add(`${ix},${iz}`);
      }
    }
    return set;
  }

  centerOf(item) {
    const [fw, fd] = footprint(item.type, item.rot);
    return { x: item.x + fw / 2, z: item.z + fd / 2, fw, fd };
  }

  /* ── modular racks ───────────────────────────────────────── */
  rackComponents(item) {
    return (item.components || []).map((id) => RACK_COMPONENTS[id]).filter(Boolean);
  }
  modularSpec(item) {
    const d = def(item);
    if (!d?.modular) return null;
    const comps = this.rackComponents(item);
    let u = 0, power = d.power || 0, heat = d.heat || 0;
    let powerCap = d.basePowerCap || 0, ports = d.basePorts || 0;
    let nodes = 0, bonus = 0, heatCut = 0;
    let tokens = 0, cash = 0, trainTokens = 0, trainCash = 0;
    for (const c of comps) {
      u += c.u || 0;
      power += c.power || 0;
      heat += c.heat || 0;
      powerCap += c.powerCap || 0;
      ports += c.ports || 0;
      bonus += c.outputBonus || 0;
      heatCut += c.heatCut || 0;
      tokens += c.tokens || 0;
      cash += c.cash || 0;
      trainTokens += c.trainTokens || 0;
      trainCash += c.trainCash || 0;
      if ((c.tokens || 0) > 0) nodes++;
    }
    heatCut = Math.min(0.3, heatCut);
    bonus = Math.min(0.15, bonus);
    const powerRatio = nodes > 0 && power > 0 ? clamp(powerCap / power, 0, 1) : 1;
    return {
      components: comps, u, freeU: Math.max(0, (d.u || 42) - u),
      nodes, power, powerCap, powerRatio,
      heat, heatCut, heatEff: heat * (1 - heatCut),
      ports, portsUsed: nodes, netFree: Math.max(0, ports - nodes),
      outputBonus: bonus,
      tokens: Math.round(tokens * (1 + bonus)),
      cash: Math.round(cash * (1 + bonus)),
      trainTokens: Math.round(trainTokens * (1 + bonus)),
      trainCash: Math.round(trainCash * (1 + bonus)),
    };
  }
  rackHasCompute(item) {
    const d = def(item);
    if (!d) return false;
    if (d.modular) return this.modularSpec(item).nodes > 0;
    return (d.tokens || 0) > 0;
  }
  rackOutput(item) {
    const d = def(item);
    if (d.modular) {
      const m = this.modularSpec(item);
      return { tokens: m.tokens, cash: m.cash, trainTokens: m.trainTokens, trainCash: m.trainCash, ratio: m.powerRatio };
    }
    return { tokens: d.tokens || 0, cash: d.cash || 0, trainTokens: d.trainTokens || 0, trainCash: d.trainCash || 0, ratio: 1 };
  }
  buildCost(item) {
    const d = def(item);
    let total = (d?.price || 0) + this.bladeCost(item) * (item.blades || 0);
    if (d?.modular) for (const c of this.rackComponents(item)) total += c.price;
    return total;
  }
  sellValue(item) {
    return Math.round(this.buildCost(item) * 0.55 * (0.85 + item.health * 0.15));
  }
  componentCount(item, id) { return (item.components || []).filter((x) => x === id).length; }
  sanitizeComponents(type, list) {
    const d = ITEMS[type];
    if (!d?.modular || !Array.isArray(list)) return [];
    let u = 0;
    const out = [];
    for (const id of list) {
      const c = RACK_COMPONENTS[id];
      if (!c || u + c.u > (d.u || 42)) continue;
      out.push(id);
      u += c.u;
    }
    return out;
  }
  installComponent(uidStr, compId) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item) return { ok: false, reason: "Rack not found." };
    const d = def(item);
    if (!d?.modular) return { ok: false, reason: "This chassis is not modular." };
    const c = RACK_COMPONENTS[compId];
    if (!c) return { ok: false, reason: "Unknown component." };
    if (!this.allUnlocked && this.level < c.level) {
      return { ok: false, reason: `${c.name} unlocks at level ${c.level} · ${LEVELS[c.level - 1].name}.` };
    }
    const spec = this.modularSpec(item);
    if (spec.freeU < c.u) return { ok: false, reason: `Only ${spec.freeU}U free. Remove a part or use a new chassis.` };
    if (this.cash < c.price) return { ok: false, reason: "Not enough cash." };
    const wasEmpty = spec.nodes === 0;
    item.components = [...(item.components || []), compId];
    this.cash -= c.price;
    this.addXp(c.price * 0.5);
    if (wasEmpty && this.autoCable) this.autoWire(item);
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onRackChange?.(item);
    this.hooks.onToast?.(`${c.name} installed · −${this.moneyStr(c.price)}`, "build");
    return { ok: true, item, cost: c.price };
  }
  removeComponent(uidStr, compId) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item) return { ok: false, reason: "Rack not found." };
    const list = item.components || [];
    const idx = list.lastIndexOf(compId);
    if (idx < 0) return { ok: false, reason: "No such component installed." };
    const c = RACK_COMPONENTS[compId];
    const refund = Math.round(c.price * 0.5);
    list.splice(idx, 1);
    item.components = list;
    this.cash += refund;
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onRackChange?.(item);
    this.hooks.onToast?.(`${c.name} removed · +${this.moneyStr(refund)}`, "sell");
    return { ok: true, refund };
  }

  /* ── blades ──────────────────────────────────────────────── */
  maxBlades(item) { return ITEMS[item.type]?.blades || 0; }
  bladeCost(item) {
    const d = def(item);
    return Math.max(180, Math.round((d.price * 0.14) / 50) * 50);
  }
  bladeFactor(item) { return 1 + (item.blades || 0) * 0.18; }
  bladePowerFactor(item) { return 1 + (item.blades || 0) * 0.07; }
  effPower(item) {
    const d = def(item);
    if (d?.modular) return this.modularSpec(item).power;
    return (d?.power || 0) * this.bladePowerFactor(item);
  }
  effHeat(item) {
    const d = def(item);
    if (d?.modular) return this.modularSpec(item).heatEff;
    return (d?.heat || 0) * this.bladePowerFactor(item);
  }
  addBlade(uidStr) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item) return { ok: false, reason: "Not found." };
    if (def(item)?.modular) return { ok: false, reason: "Use the rack builder to install components." };
    const max = this.maxBlades(item);
    if (!max) return { ok: false, reason: "This unit has no free blade bays." };
    if ((item.blades || 0) >= max) return { ok: false, reason: "All blade bays are full." };
    const cost = this.bladeCost(item);
    if (this.cash < cost) return { ok: false, reason: "Not enough cash." };
    this.cash -= cost;
    item.blades = (item.blades || 0) + 1;
    this.addXp(cost * 0.4);
    this.evaluate();
    this.hooks.onRackChange?.(item);
    this.hooks.onToast?.(`Blade installed in ${def(item).name} · −${this.moneyStr(cost)}`, "build");
    return { ok: true, cost };
  }
  removeBlade(uidStr) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item || !(item.blades > 0)) return { ok: false, reason: "No blade installed." };
    const refund = Math.round(this.bladeCost(item) * 0.45);
    item.blades -= 1;
    this.cash += refund;
    this.evaluate();
    this.hooks.onRackChange?.(item);
    this.hooks.onToast?.(`Blade removed · +${this.moneyStr(refund)}`, "sell");
    return { ok: true, refund };
  }

  /* ── cable network ──────────────────────────────────────── */
  cableKindBetween(a, b) {
    if (!a || !b || a === b) return null;
    const A = def(a);
    const B = def(b);
    if (!A || !B) return null;
    const pair = (x, y) => {
      // Power: source ↔ rack/PDU, PDU ↔ rack
      if (isPowerSource(x) && (y.cat === "compute" || y.node === "power")) return "power";
      if (x.node === "power" && y.cat === "compute") return "power";
      // Network: switch ↔ rack/panel, panel ↔ rack
      if (isSwitch(x) && (y.cat === "compute" || y.node === "net")) return "net";
      if (x.node === "net" && y.cat === "compute") return "net";
      // Coolant: cooler ↔ rack/manifold, manifold ↔ rack
      if (isCooler(x) && y.cat === "compute" && y.cooling) {
        const ok = x.kind === "both" || x.kind === y.cooling;
        if (ok) return "cool";
      }
      if (isCooler(x) && y.node === "liquid") {
        const ok = x.kind === "both" || x.kind === "liquid";
        if (ok) return "cool";
      }
      if (x.node === "liquid" && y.cat === "compute" && y.cooling === "liquid") return "cool";
      return null;
    };
    return pair(A, B) || pair(B, A);
  }

  cableLength(a, b) {
    const ca = this.centerOf(a);
    const cb = this.centerOf(b);
    return Math.round((Math.abs(ca.x - cb.x) + Math.abs(ca.z - cb.z) + 1.2) * 10) / 10;
  }

  cablesFor(uidStr, kind = null) {
    return this.cables.filter((c) => (c.a === uidStr || c.b === uidStr) && (!kind || c.kind === kind));
  }

  cableCount(item, kind) {
    return this.cables.filter((c) => c.kind === kind && (c.a === item.uid || c.b === item.uid)).length;
  }

  cableSlots(item, kind) {
    const d = def(item);
    if (!d) return 0;
    if (d.cat === "compute") return d.ports > 0 && kind === "net" ? 1 : kind === "net" ? 0 : 1;
    // The uplink is a separate cable. An "8-outlet" PDU can feed 8 racks and a
    // 24-port patch panel can feed 24 racks.
    if (d.node) return (d.ports || 0) + 1;
    if (kind === "net") return d.ports || 0;
    return Infinity;
  }

  canConnect(aUid, bUid, silent = false) {
    const a = this.items.find((i) => i.uid === aUid);
    const b = this.items.find((i) => i.uid === bUid);
    if (!a || !b) return { ok: false, reason: "Device not found." };
    const kind = this.cableKindBetween(a, b);
    if (!kind) return { ok: false, reason: "These two devices use different services. A cable will not fit." };
    if (this.cables.some((c) => c.kind === kind &&
      ((c.a === a.uid && c.b === b.uid) || (c.a === b.uid && c.b === a.uid)))) {
      return { ok: false, reason: "These devices are already cabled." };
    }
    if (this.cableCount(a, kind) >= this.cableSlots(a, kind)) {
      return { ok: false, reason: `${def(a).name} has no free ${CABLE_INFO[kind].label.toLowerCase()} ports.` };
    }
    if (this.cableCount(b, kind) >= this.cableSlots(b, kind)) {
      return { ok: false, reason: `${def(b).name} has no free ${CABLE_INFO[kind].label.toLowerCase()} ports.` };
    }
    const len = this.cableLength(a, b);
    if (len > CABLE_INFO[kind].maxLen) {
      return { ok: false, reason: `Cable run is ${len.toFixed(1)} m; the limit is ${CABLE_INFO[kind].maxLen} m. Add a distribution node.` };
    }
    return { ok: true, kind, len, a, b };
  }

  connectCables(aUid, bUid) {
    const check = this.canConnect(aUid, bUid);
    if (!check.ok) return check;
    const cable = { id: uid(), kind: check.kind, a: aUid, b: bUid, len: check.len };
    this.cables.push(cable);
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onToast?.(`${CABLE_INFO[cable.kind].label} cable laid · ${cable.len.toFixed(1)} m`, "build");
    return { ok: true, cable };
  }

  cutCable(id) {
    const idx = this.cables.findIndex((c) => c.id === id);
    if (idx < 0) return { ok: false, reason: "Cable not found." };
    const cable = this.cables[idx];
    this.cables.splice(idx, 1);
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onToast?.(`${CABLE_INFO[cable.kind].label} cable cut · ${cable.len.toFixed(1)} m recovered`, "sell");
    return { ok: true };
  }

  nodeUplink(node, kind) {
    if (node.fault) return null;
    for (const cable of this.cablesFor(node.uid, kind)) {
      const other = this.items.find((i) => i.uid === (cable.a === node.uid ? cable.b : cable.a));
      if (!other || other.fault) continue;
      const d = def(other);
      if (kind === "power" && isPowerSource(d)) return other;
      if (kind === "net" && isSwitch(d)) return other;
      if (kind === "cool" && isCooler(d) &&
          (d.kind === "both" || d.kind === "liquid")) return other;
    }
    return null;
  }

  resolveSource(item, kind) {
    for (const cable of this.cablesFor(item.uid, kind)) {
      const other = this.items.find((i) => i.uid === (cable.a === item.uid ? cable.b : cable.a));
      if (!other || other.fault) continue;
      const d = def(other);
      if (kind === "power") {
        if (isPowerSource(d)) return other;
        if (d.node === "power" && this.nodeUplink(other, "power")) return other;
      } else if (kind === "net") {
        if (isSwitch(d)) return other;
        if (d.node === "net" && this.nodeUplink(other, "net")) return other;
      } else if (kind === "cool") {
        if (isCooler(d) && (d.kind === "both" || d.kind === def(item).cooling)) return other;
        if (d.node === "liquid" && this.nodeUplink(other, "cool")) return other;
      }
    }
    return null;
  }

  autoWire(item) {
    if (!this.autoCable) return 0;
    const d = def(item);
    let made = 0;
    if (d.cat === "compute") {
      if (this.autoConnectTo(item, "power")) made++;
      if (d.cooling && this.autoConnectTo(item, "cool")) made++;
      if ((d.ports || 0) > 0 && this.autoConnectTo(item, "net")) made++;
    } else if (d.node === "power") {
      if (this.autoConnectTo(item, "power")) made++;
    } else if (d.node === "liquid") {
      if (this.autoConnectTo(item, "cool")) made++;
    } else if (d.node === "net") {
      if (this.autoConnectTo(item, "net")) made++;
    }
    return made;
  }

  autoConnectTo(item, kind) {
    const candidates = [];
    const itemDef = def(item);
    for (const other of this.items) {
      if (other === item) continue;
      const od = def(other);
      // A distribution node needs an upstream provider, not another rack.
      if (isNode(itemDef)) {
        if (kind === "power" && !isPowerSource(od)) continue;
        if (kind === "net" && !isSwitch(od)) continue;
        if (kind === "cool" && !(isCooler(od) && (od.kind === "both" || od.kind === "liquid"))) continue;
      }
      // Prefer a distribution node that already has a working uplink. A dead
      // PDU must not steal a rack from a live generator.
      if (!isNode(itemDef)) {
        if (kind === "power" && od.node === "power" && !this.nodeUplink(other, "power")) continue;
        if (kind === "net" && od.node === "net" && !this.nodeUplink(other, "net")) continue;
        if (kind === "cool" && od.node === "liquid" && !this.nodeUplink(other, "cool")) continue;
      }
      const check = this.canConnect(item.uid, other.uid);
      if (!check.ok || check.kind !== kind) continue;
      const ca = this.centerOf(item);
      const cb = this.centerOf(other);
      candidates.push({ other, dist: Math.abs(ca.x - cb.x) + Math.abs(ca.z - cb.z) });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    for (const c of candidates) {
      const ok = this.canConnect(item.uid, c.other.uid);
      if (!ok.ok) continue;
      this.cables.push({ id: uid(), kind: ok.kind, a: item.uid, b: c.other.uid, len: ok.len });
      return true;
    }
    return false;
  }

  autoWireAll() {
    if (!this.autoCable) return;
    // Providers and nodes first, then the consumers.
    for (const item of this.items) if (isNode(def(item))) this.autoWire(item);
    for (const item of this.items) if (def(item).cat === "compute") this.autoWire(item);
  }

  /* ── coverage helpers kept for catalog / legacy ─────────── */
  countProviders(item, cat, kind = null) {
    const c = this.centerOf(item);
    let n = 0;
    for (const other of this.items) {
      if (other === item) continue;
      const d = def(other);
      if (d.cat !== cat) continue;
      if (kind && !(d.kind === kind || d.kind === "both")) continue;
      if (!(d.cap > 0 || d.ports > 0)) continue;
      const o = this.centerOf(other);
      if (Math.hypot(o.x - c.x, o.z - c.z) <= (d.range || 0)) n++;
    }
    return n;
  }

  nearestProvider(item, cat, kind = null) {
    const c = this.centerOf(item);
    let best = null;
    let bestD = Infinity;
    for (const other of this.items) {
      if (other === item) continue;
      const d = def(other);
      if (d.cat !== cat) continue;
      if (kind && !(d.kind === kind || d.kind === "both")) continue;
      if (!(d.cap > 0 || d.ports > 0)) continue;
      const o = this.centerOf(other);
      const dist = Math.hypot(o.x - c.x, o.z - c.z);
      if (dist <= (d.range || 0) && dist < bestD) { best = other; bestD = dist; }
    }
    return best;
  }

  powerCapOf(item) {
    const d = def(item);
    if (d.cat !== "power") return 0;
    return (d.cap || 0) * (item.fault ? 0.45 : 1);
  }

  coolCapOf(item) {
    const d = def(item);
    if (d.cat !== "cooling") return 0;
    return (d.cap || 0) * (item.fault ? 0.5 : 1);
  }

  portCapOf(item) {
    const d = def(item);
    if (d.cat !== "network" || !d.ports) return 0;
    return Math.floor(d.ports * (item.fault ? 0.5 : 1));
  }

  bonusRevenue() {
    return this.items.reduce((a, i) => a + (def(i).incomeBonus || 0), 0);
  }

  bonusProject() {
    return this.items.reduce((a, i) => a + (def(i).projectBonus || 0), 0);
  }

  hasBot() { return this.items.some((i) => i.type === "botstation"); }
  hasBench() { return this.items.some((i) => i.type === "workbench"); }

  serviceDiscount() { return this.hasBench() ? 0.7 : 1; }

  /* ── model check ─────────────────────────────────────────── */
  evaluate() {
    const s = this.blankStats();
    const site = this.site;
    s.temp = this.temp;
    s.bonus = this.bonusRevenue();
    s.projectBonus = this.bonusProject();
    s.cables = this.cables.length;
    s.cableLength = this.cables.reduce((a, c) => a + (c.len || 0), 0);

    const computeItems = [];
    let fuelCap = 0;
    let fuelWeighted = 0;

    for (const item of this.items) {
      const d = def(item);
      s.assetValue += this.buildCost(item);
      if (item.fault) s.faults++;

      if (d.cat === "power") {
        s.powerCap += this.powerCapOf(item);
        if (!d.node) {
          fuelCap += d.cap || 0;
          fuelWeighted += (d.fuel || 0) * (d.cap || 0);
        }
        continue;
      }
      if (d.cat === "cooling") {
        const cap = this.coolCapOf(item) * (site.coolMul || 1);
        if (d.kind === "air" || d.kind === "both") s.coolCap.air += cap;
        if (d.kind === "liquid" || d.kind === "both") s.coolCap.liquid += cap;
      }
      if (d.cat === "network") s.portCap += this.portCapOf(item);

      if (d.cat !== "compute") s.powerUse += this.effPower(item);
      if (d.cat === "compute") {
        computeItems.push(item);
        if (this.rackHasCompute(item)) s.racks += unitsOf(item);
      }
    }

    // Physical connections: a rack is only linked when a cable reaches a
    // provider, or a distribution node that has its own uplink.
    const links = [];
    for (const item of computeItems) {
      const d = def(item);
      const spec = d.modular ? this.modularSpec(item) : null;
      const hasCompute = d.modular ? spec.nodes > 0 : true;
      item.powerShort = false;
      item.netShort = false;

      // An empty modular chassis is just furniture until a node goes in.
      if (d.modular && !hasCompute) {
        item.noPower = false;
        item.noNet = false;
        item.noCool = false;
        item.online = false;
        continue;
      }

      const p = this.resolveSource(item, "power");
      item.noPower = !p;
      if (p) {
        s.powerUse += this.effPower(item);
        links.push({ from: p.uid, to: item.uid, kind: "power" });
      }
      if (spec) {
        item.powerShort = spec.powerRatio < 0.999;
      }

      item.noNet = false;
      item.netShort = !!(spec && spec.portsUsed > spec.ports);
      if ((d.ports || 0) > 0) {
        const n = this.resolveSource(item, "net");
        if (!n || item.netShort) item.noNet = true;
        else {
          // One cable equals one switch/panel port, even for a 2-rack mainframe.
          s.portUse += 1;
          links.push({ from: n.uid, to: item.uid, kind: "net" });
        }
      }

      item.noCool = false;
      if (d.cooling) {
        const c = this.resolveSource(item, "cool");
        if (!c) item.noCool = true;
        else {
          if (!item.noPower) s.coolUse[d.cooling] += this.effHeat(item);
          links.push({ from: c.uid, to: item.uid, kind: d.cooling === "liquid" ? "liquid" : "air" });
        }
      }
    }
    for (const item of this.items) {
      const d = def(item);
      if (d.node === "net" && this.nodeUplink(item, "net")) s.portUse += 1;
    }

    s.powerRatio = s.powerUse > 0 && s.powerCap < s.powerUse ? clamp(s.powerCap / s.powerUse, 0, 1) : 1;
    this.links = links;

    // thermal model
    const usageAir = s.coolCap.air > 0 ? s.coolUse.air / s.coolCap.air : (s.coolUse.air > 0 ? 2 : 0);
    const usageLiq = s.coolCap.liquid > 0 ? s.coolUse.liquid / s.coolCap.liquid : (s.coolUse.liquid > 0 ? 2 : 0);
    s.airOver = Math.max(0, s.coolUse.air - s.coolCap.air);
    s.liquidOver = Math.max(0, s.coolUse.liquid - s.coolCap.liquid);
    const over = s.airOver + s.liquidOver;
    const load = Math.min(2.5, (usageAir + usageLiq) / 2);
    let target = 19 + load * 6 + Math.min(30, over * 3.2);
    if (this.items.every((i) => def(i).cat !== "cooling")) target = 19 + (s.coolUse.air + s.coolUse.liquid) * 6;
    target = clamp(target, 18, 58);
    this.tempTarget = target;

    const thermal = clamp(1 - (this.temp - 40) / 14, 0, 1);
    const hot = this.temp >= 52;

    let racksUnitsOnline = 0;
    for (const item of computeItems) {
      const d = def(item);
      if (d.modular && this.modularSpec(item).nodes === 0) {
        item.online = false;
        item.hot = hot;
        continue;
      }
      item.online = !(item.noPower || item.noNet || item.noCool || hot || s.powerRatio <= 0.01);
      item.hot = hot;
      if (!this.rackHasCompute(item)) continue;
      if (item.online) racksUnitsOnline += unitsOf(item);
      else s.offlineRacks += unitsOf(item);
    }

    for (const item of computeItems) {
      const d = def(item);
      if (!item.online || !this.rackHasCompute(item)) continue;
      const health = clamp(0.55 + item.health * 0.45, 0, 1);
      const out = this.rackOutput(item);
      const factor = health * s.powerRatio * thermal * this.bladeFactor(item) * out.ratio;
      const train = item.mode === "train";
      s.income += (train ? out.trainCash : out.cash) * factor;
      s.tokensRate += out.tokens * factor;
      if (train) {
        s.trainingRate += out.trainTokens * factor;
        s.trainingRacks++;
      } else s.cloudRacks++;
    }

    s.onlineRacks = Math.max(0, racksUnitsOnline);
    s.temp = this.temp;
    s.throttle = thermal * s.powerRatio;
    s.income *= (1 + s.bonus) * (site.incomeMul || 1);
    const fuelRate = s.powerUse * (fuelCap > 0 ? fuelWeighted / fuelCap : 0);
    s.fuel = this.sandbox?.noFuel ? 0 : fuelRate * (site.fuelMul || 1);
    s.rent = this.sandbox?.noCosts || this.items.length === 0 ? 0 : site.rent;
    s.net = s.income - s.fuel - s.rent;
    this.stats = s;
    return s;
  }

  /* ── gameplay actions ────────────────────────────────────── */
  place(type, x, z, rot) {
    const check = this.canPlace(type, x, z, rot);
    if (!check.ok) return check;
    const d = ITEMS[type];
    this.cash -= d.price;
    this.addXp(d.price * 0.6);
    const item = {
      uid: uid(), type, x, z, rot: ((rot % 360) + 360) % 360,
      mode: (d.tokens > 0 || d.modular) ? "cloud" : "idle",
      health: 1, fault: false, faultAt: 0, blades: 0,
      components: [],
    };
    this.items.push(item);
    this.autoWire(item);
    this.evaluate();
    this.hooks.onPlaced?.(item);
    this.hooks.onTopologyChange?.();
    const unlinked = d.cat === "compute" && (item.noPower || item.noCool || item.noNet);
    this.hooks.onToast?.(
      `${d.name} installed · −${this.moneyStr(d.price)}` + (unlinked ? " · cable run needed" : ""),
      unlinked ? "warn" : "build",
    );
    return { ok: true, item };
  }

  remove(uidStr) {
    const idx = this.items.findIndex((i) => i.uid === uidStr);
    if (idx < 0) return { ok: false, reason: "Not found." };
    const item = this.items[idx];
    const d = def(item);
    const value = this.sellValue(item);
    this.items.splice(idx, 1);
    this.cables = this.cables.filter((c) => c.a !== item.uid && c.b !== item.uid);
    this.cash += value;
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onToast?.(`${d.name} sold · +${this.moneyStr(value)}`, "sell");
    return { ok: true, value };
  }

  upgrade(uidStr) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item) return { ok: false, reason: "Not found." };
    const d = def(item);
    if (!d.upgrade) return { ok: false, reason: "This rack is at its final tier." };
    const next = ITEMS[d.upgrade];
    if (!this.allUnlocked && this.level < next.level) return { ok: false, reason: `Next tier unlocks at level ${next.level}.` };
    if (!this.allUnlocked && next.requires && !this.items.some((i) => i.type === next.requires)) {
      return { ok: false, reason: `Needs a ${ITEMS[next.requires].name}.` };
    }
    const [nfw, nfd] = footprint(next.id, item.rot);
    const b = this.bounds;
    if (item.x < b.minX || item.z < b.minZ || item.x + nfw - 1 > b.maxX || item.z + nfd - 1 > b.maxZ) {
      return { ok: false, reason: "Not enough floor space for the larger chassis." };
    }
    const oldCells = new Set();
    const [ofw, ofd] = footprint(d.id, item.rot);
    for (let ix = item.x; ix < item.x + ofw; ix++) for (let iz = item.z; iz < item.z + ofd; iz++) oldCells.add(`${ix},${iz}`);
    const used = this.occupied();
    for (let ix = item.x; ix < item.x + nfw; ix++) {
      for (let iz = item.z; iz < item.z + nfd; iz++) {
        if (used.has(`${ix},${iz}`) && !oldCells.has(`${ix},${iz}`)) {
          return { ok: false, reason: "Clear the extra floor space for the larger chassis." };
        }
      }
    }
    const cost = Math.max(200, Math.round(next.price - d.price * 0.35));
    if (this.cash < cost) return { ok: false, reason: "Not enough cash." };
    this.cash -= cost;
    this.addXp(cost * 0.6);
    item.type = next.id;
    item.health = Math.min(1, item.health + 0.15);
    item.blades = Math.min(item.blades || 0, next.blades || 0);
    if (item.mode === "idle" && next.tokens > 0) item.mode = "cloud";
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onUpgraded?.(item);
    this.hooks.onToast?.(`Rack upgraded to ${next.name} · −${this.moneyStr(cost)}`, "build");
    return { ok: true, item, cost };
  }

  setMode(uidStr, mode) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item || !this.rackHasCompute(item)) return { ok: false };
    item.mode = mode === "train" ? "train" : "cloud";
    this.evaluate();
    this.hooks.onRackChange?.(item);
    return { ok: true, item };
  }

  serviceCost(item) {
    return Math.max(50, Math.round(this.buildCost(item) * 0.06 * this.serviceDiscount()));
  }

  repairCost(item) {
    return Math.max(120, Math.round(this.buildCost(item) * 0.09 * this.serviceDiscount()));
  }

  service(uidStr) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item) return { ok: false };
    if (item.health >= 0.995 && !item.fault) return { ok: false, reason: "Nothing to service." };
    const cost = item.fault ? this.repairCost(item) : this.serviceCost(item);
    if (this.cash < cost) return { ok: false, reason: "Not enough cash." };
    this.cash -= cost;
    item.health = 1;
    item.fault = false;
    if (this.fault?.uid === item.uid) this.fault = null;
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onToast?.(`${def(item).name} serviced · −${cost.toLocaleString("en-US")}`, "fix");
    return { ok: true, cost };
  }

  /* ── contracts ───────────────────────────────────────────── */
  makeOffer(level = this.level) {
    const base = contractScale(level);
    const project = pick(PROJECTS);
    return {
      id: uid(), name: project.name, client: project.client, kind: project.kind,
      variant: project.variant, tokens: base.tokens, reward: base.reward,
      xp: Math.round(base.reward * 0.55), level,
    };
  }

  acceptOffer(idStr) {
    if (this.contract) return { ok: false, reason: "A project is already running." };
    const idx = this.offers.findIndex((o) => o.id === idStr);
    if (idx < 0) return { ok: false, reason: "Offer expired." };
    const offer = this.offers.splice(idx, 1)[0];
    this.contract = { ...offer, progress: 0 };
    this.hooks.onContract?.();
    this.hooks.onToast?.(`Project accepted · ${offer.name}`, "project");
    return { ok: true, contract: this.contract };
  }

  abandonContract() {
    if (!this.contract) return { ok: false };
    const { progress, ...offer } = this.contract;
    this.offers.unshift(offer);
    this.contract = null;
    while (this.offers.length < 3) this.offers.push(this.makeOffer());
    this.hooks.onContract?.();
    this.hooks.onToast?.("Project abandoned", "warn");
    return { ok: true };
  }

  completeContract() {
    const c = this.contract;
    if (!c) return;
    const payout = Math.round(c.reward * (1 + this.bonusProject()));
    this.cash += payout;
    this.addXp(c.xp);
    this.completedContracts++;
    this.hooks.onContractDone?.({ ...c, payout });
    this.hooks.onToast?.(`${c.name} shipped · +${this.moneyStr(payout)}`, "project");
    this.contract = null;
    this.offers.push(this.makeOffer());
    while (this.offers.length < 3) this.offers.push(this.makeOffer());
    this.hooks.onContract?.();
  }

  contractEta() {
    if (!this.contract) return Infinity;
    const rate = this.stats.trainingRate;
    if (rate <= 0.1) return Infinity;
    return (this.contract.tokens - this.contract.progress) / rate;
  }

  /* ── objectives / levels ─────────────────────────────────── */
  objective() {
    return OBJECTIVES[this.objectiveIndex] || null;
  }

  objectiveProgress() {
    const o = this.objective();
    if (!o) return [1, 1];
    const [cur, target] = o.progress(this);
    return [Math.min(cur, target), target];
  }

  addXp(amount) {
    if (!isFinite(amount) || amount <= 0) return;
    this.xp += amount;
    let guard = 0;
    let next = LEVELS.find((l) => l.n === this.level + 1);
    while (next && this.xp >= next.xp && guard++ < 12) {
      this.level = next.n;
      this.cash += next.reward;
      this.hooks.onLevelUp?.(next);
      const unlocks = Object.values(ITEMS).filter((d) => d.level === next.n).map((d) => d.name);
      this.hooks.onToast?.(
        `LEVEL ${next.n} · ${next.name}` + (unlocks.length ? ` — ${unlocks.join(", ")} unlocked` : "") + ` · +${this.moneyStr(next.reward)}`,
        "level",
      );
      next = LEVELS.find((l) => l.n === this.level + 1);
    }
  }

  xpProgress() {
    const cur = LEVELS[Math.max(0, this.level - 1)];
    const next = LEVELS[Math.min(LEVELS.length - 1, this.level)];
    if (!next || next.n === this.level) return 1;
    return clamp((this.xp - cur.xp) / (next.xp - cur.xp), 0, 1);
  }

  /* ── faults, wear, clock ─────────────────────────────────── */
  triggerFault() {
    if (this.sandbox?.noFaults) return;
    const pool = this.items.filter((i) => ["power", "cooling"].includes(def(i).cat) && !i.fault);
    if (!pool.length) return;
    const item = pick(pool);
    item.fault = true;
    item.faultAt = this.time;
    this.fault = { uid: item.uid };
    this.hooks.onAlert?.({ severity: "critical", title: `${def(item).name} faulted`, text: "Output cut in half. Press E on it to repair, or let a bot station handle it.", uid: item.uid });
    this.hooks.onToast?.(`FAULT · ${def(item).name} — repair with E`, "fault");
    this.evaluate();
    this.hooks.onTopologyChange?.();
  }

  tick(dtSeconds) {
    const dt = Math.min(0.1, dtSeconds) * this.speed;
    this.time += dt;
    this.faultClock += dt;
    this.botClock += dt;

    this.evaluate();

    this.temp += (this.tempTarget - this.temp) * Math.min(1, dt * 0.22);
    this.temp = clamp(this.temp, 18, 60);

    if (!this.sandbox?.noFaults) {
      for (const item of this.items) {
        const d = def(item);
        if (d.cat !== "compute" || !this.rackHasCompute(item)) continue;
        if (item.online) item.health = clamp(item.health - dt * 0.0035, 0.08, 1);
      }
    }

    const sec = dt / 60;
    const earned = this.stats.income * sec;
    this.cash += earned;
    this.cash = Math.max(0, this.cash - (this.stats.fuel + this.stats.rent) * sec);
    this.tokens += this.stats.tokensRate * dt;
    this.lifetimeTokens += this.stats.tokensRate * dt;
    this.addXp(earned * 0.55);

    if (this.contract) {
      this.contract.progress += this.stats.trainingRate * dt;
      if (this.contract.progress >= this.contract.tokens) {
        this.contract.progress = this.contract.tokens;
        this.completeContract();
      }
    }

    let guard = 0;
    while (this.objective() && guard++ < 4) {
      const [cur, target] = this.objectiveProgress();
      if (cur < target) break;
      const o = this.objective();
      this.cash += o.reward;
      this.addXp(o.reward * 0.5);
      this.completedObjectives.push(o.id);
      this.objectiveIndex++;
      this.hooks.onToast?.(`OBJECTIVE COMPLETE · ${o.title} · +${this.moneyStr(o.reward)}`, "objective");
      this.hooks.onObjective?.(o);
    }

    if (!this.sandbox?.noFaults && this.time > this.faultGrace && !this.fault && this.items.length >= 6) {
      if (Math.random() < dt / 150) this.triggerFault();
    }

    if (this.hasBot()) {
      for (const item of this.items) {
        if (item.fault && this.time - item.faultAt > 18) {
          item.fault = false;
          item.health = Math.min(1, item.health + 0.05);
          if (this.fault?.uid === item.uid) this.fault = null;
          this.hooks.onToast?.(`Bot repaired ${def(item).name}`, "fix");
          this.evaluate();
          this.hooks.onTopologyChange?.();
        }
      }
      if (this.botClock > 22) {
        this.botClock = 0;
        const worn = this.items
          .filter((i) => def(i).cat === "compute" && this.rackHasCompute(i) && i.health < 0.55)
          .sort((a, b) => a.health - b.health)[0];
        if (worn) {
          worn.health = 1;
          this.hooks.onToast?.(`Bot serviced ${def(worn).name}`, "fix");
        }
      }
    }

    this.evaluate();
  }

  /* ── alerts & presentation ───────────────────────────────── */
  getAlerts() {
    const alerts = [];
    const s = this.stats;
    if (s.faults > 0) {
      const f = this.items.find((i) => i.fault);
      if (f) alerts.push({ severity: "critical", title: `${def(f).name} faulted`, sub: "Press E on it to repair", uid: f.uid });
    }
    if (s.powerRatio < 0.999) alerts.push({ severity: "critical", title: "Grid overload", sub: "Add generation or shed load", kind: "power" });
    if (s.temp > 40) alerts.push({ severity: s.temp > 48 ? "critical" : "warn", title: "Thermal throttle", sub: `${s.temp.toFixed(0)} °C · add cooling`, kind: "cooling" });
    const noCool = this.items.filter((i) => i.noCool).length;
    if (noCool) alerts.push({ severity: "warn", title: `${noCool} rack${noCool > 1 ? "s" : ""} without coolant`, sub: "Lay a coolant cable from a cooler", kind: "cooling" });
    const noPower = this.items.filter((i) => i.noPower).length;
    if (noPower) alerts.push({ severity: "warn", title: `${noPower} module${noPower > 1 ? "s" : ""} off-grid`, sub: "Lay a power cable from a source or PDU", kind: "power" });
    const noNet = this.items.filter((i) => i.noNet).length;
    if (noNet) alerts.push({ severity: "warn", title: `${noNet} link${noNet > 1 ? "s" : ""} down`, sub: "Lay a network cable to a switch or patch panel", kind: "network" });
    const worn = this.items.filter((i) => def(i).cat === "compute" && this.rackHasCompute(i) && i.health < 0.3).length;
    if (worn) alerts.push({ severity: "warn", title: `${worn} rack${worn > 1 ? "s" : ""} need service`, sub: "Inspect with E", kind: "compute" });
    if (s.net < 0) alerts.push({ severity: "warn", title: "Negative cash flow", sub: `${this.moneyStr(s.net)}/min · rent and fuel`, kind: "cash" });
    return alerts;
  }

  moneyStr(v) {
    if (v >= 1e9) return "$" + (v / 1e9).toFixed(2) + "B";
    if (v >= 1e6) return "$" + (v / 1e6).toFixed(2) + "M";
    return "$" + Math.round(v).toLocaleString("en-US");
  }

  /* ── sandbox & persistence ───────────────────────────────── */
  startSandbox(config = {}) {
    this.reset();
    this.sandbox = {
      allUnlocked: config.allUnlocked !== false,
      noFaults: config.noFaults !== false,
      noFuel: config.noFuel !== false,
      noCosts: config.noCosts !== false,
      autoCable: config.autoCable !== false,
    };
    this.autoCable = this.sandbox.autoCable;
    this.cash = config.startCash === "unlimited" ? 1e9 : Math.max(10000, Number(config.startCash) || 1e6);
    this.xp = this.sandbox.allUnlocked ? 6500000 : 0;
    this.level = this.sandbox.allUnlocked ? 12 : 1;
    this.siteId = config.siteId && siteById(config.siteId) ? config.siteId : DEFAULT_SITE;
    this.unlockedSites = SITES.map((s) => s.id);
    this.bounds = { ...this.site.grid };
    this.offers = [this.makeOffer(), this.makeOffer(), this.makeOffer()];
    this.evaluate();
    this.save();
    return true;
  }

  hasSandboxSave() {
    try { return !!localStorage.getItem(SANDBOX_KEY); } catch { return false; }
  }

  serialize() {
    return {
      v: 3, mode: this.sandbox ? "sandbox" : "career", sandbox: this.sandbox,
      siteId: this.siteId, unlockedSites: this.unlockedSites,
      cash: this.cash, xp: this.xp, level: this.level, tokens: this.tokens,
      lifetimeTokens: this.lifetimeTokens, completedContracts: this.completedContracts,
      items: this.items.map(({ uid: id, type, x, z, rot, mode, health, fault, blades, components }) => ({
        id, type, x, z, rot, mode, health, fault, blades: blades || 0,
        components: type && ITEMS[type]?.modular ? (components || []) : undefined,
      })),
      cables: this.cables,
      offers: this.offers, contract: this.contract, objectiveIndex: this.objectiveIndex,
      completedObjectives: this.completedObjectives, time: this.time, temp: this.temp,
      autoCable: this.autoCable,
    };
  }

  save() {
    try {
      localStorage.setItem(this.saveKey, JSON.stringify(this.serialize()));
      return true;
    } catch { return false; }
  }

  hasSave() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
  }

  load(mode = this.sandbox ? "sandbox" : "career") {
    try {
      const key = mode === "sandbox" ? SANDBOX_KEY : SAVE_KEY;
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.items)) return false;
      this.sandbox = mode === "sandbox" ? {
        allUnlocked: true, noFaults: true, noFuel: true, noCosts: true, autoCable: true,
        ...(data.sandbox || {}),
      } : null;
      this.cash = Number.isFinite(Number(data.cash)) ? Number(data.cash) : (mode === "sandbox" ? 1e6 : START_CASH);
      this.xp = Number(data.xp) || 0;
      this.level = clamp(Number(data.level) || levelForXp(this.xp).n, 1, 12);
      this.tokens = Number(data.tokens) || 0;
      this.lifetimeTokens = Number(data.lifetimeTokens) || 0;
      this.completedContracts = Number(data.completedContracts) || 0;
      this.siteId = data.siteId && siteById(data.siteId) ? data.siteId : DEFAULT_SITE;
      this.unlockedSites = Array.isArray(data.unlockedSites) && data.unlockedSites.length
        ? data.unlockedSites.filter((id) => siteById(id)) : [DEFAULT_SITE];
      if (!this.unlockedSites.includes(DEFAULT_SITE)) this.unlockedSites.unshift(DEFAULT_SITE);
      this.bounds = { ...this.site.grid };
      this.items = data.items.filter((i) => ITEMS[i.type]).map((i) => ({
        uid: i.id || uid(), type: i.type, x: i.x, z: i.z, rot: i.rot || 0,
        mode: i.mode || "cloud", health: typeof i.health === "number" ? i.health : 1,
        fault: !!i.fault, faultAt: 0, blades: clamp(Number(i.blades) || 0, 0, ITEMS[i.type].blades || 0),
        components: this.sanitizeComponents(i.type, i.components),
      }));
      this.cables = Array.isArray(data.cables)
        ? data.cables.filter((c) => this.items.some((i) => i.uid === c.a) && this.items.some((i) => i.uid === c.b))
        : [];
      this.offers = (data.offers || []).slice(0, 3);
      while (this.offers.length < 3) this.offers.push(this.makeOffer());
      this.contract = data.contract || null;
      this.objectiveIndex = clamp(Number(data.objectiveIndex) || 0, 0, OBJECTIVES.length);
      this.completedObjectives = data.completedObjectives || [];
      this.time = Number(data.time) || 0;
      this.temp = Number(data.temp) || 19;
      this.speed = 1;
      this.autoCable = data.autoCable !== false;
      this.fault = this.items.find((i) => i.fault) ? { uid: this.items.find((i) => i.fault).uid } : null;
      // v1 saves and old cable-less builds: create physical cables once.
      if (data.v < 2 || !Array.isArray(data.cables)) this.autoWireAll();
      this.evaluate();
      return true;
    } catch { return false; }
  }

  clearSave() {
    try { localStorage.removeItem(this.saveKey); } catch { /* noop */ }
  }
}
