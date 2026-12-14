import {
  ITEMS, START_CASH, LEVELS, levelForXp, contractScale, PROJECTS, OBJECTIVES,
} from "./data.js";
import { clamp, pick, rand, uid } from "./util.js";

export const GRID = {
  minX: -16, maxX: 15, minZ: -9, maxZ: 9,
  cell: 1,
};

export const SAVE_KEY = "helios_hall01_save_v1";

const def = (item) => ITEMS[item.type];
export const unitsOf = (item) => (def(item)?.tier === 6 ? 2 : 1);

export function footprint(type, rot) {
  const [w, d] = ITEMS[type].size;
  return rot % 180 === 0 ? [w, d] : [d, w];
}

export class Sim {
  constructor(hooks = {}) {
    this.hooks = hooks;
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
    this.stats = this.blankStats();
    for (let i = 0; i < 3; i++) this.offers.push(this.makeOffer());
    this.evaluate();
  }

  blankStats() {
    return {
      powerCap: 0, powerUse: 0, powerRatio: 1,
      coolCap: { air: 0, liquid: 0 }, coolUse: { air: 0, liquid: 0 },
      portCap: 0, portUse: 0, racks: 0, onlineRacks: 0, offlineRacks: 0,
      income: 0, fuel: 0, net: 0, tokensRate: 0, trainingRate: 0,
      trainingRacks: 0, cloudRacks: 0, assetValue: 0,
      temp: 19, throttle: 1, airOver: 0, liquidOver: 0,
      bonus: 0, projectBonus: 0, faults: 0,
    };
  }

  /* ── helpers ─────────────────────────────────────────────── */
  defOf(item) { return ITEMS[item.type]; }

  lockedReason(type) {
    const d = ITEMS[type];
    if (!d) return "Unknown module.";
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
    if (x < GRID.minX || z < GRID.minZ || x + fw - 1 > GRID.maxX || z + fd - 1 > GRID.maxZ) {
      return { ok: false, reason: "Outside the buildable floor." };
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

  countProviders(item, cat, kind = null) {
    const c = this.centerOf(item);
    let n = 0;
    for (const other of this.items) {
      if (other === item) continue;
      const d = def(other);
      if (d.cat !== cat) continue;
      if (kind) {
        const ok = d.kind === kind || d.kind === "both";
        if (!ok) continue;
      }
      if (cat === "power" && (d.cap || 0) <= 0) continue;
      if (cat === "cooling" && (d.cap || 0) <= 0) continue;
      if (cat === "network" && (d.ports || 0) <= 0) continue;
      const o = this.centerOf(other);
      const dist = Math.hypot(o.x - c.x, o.z - c.z);
      if (dist <= (d.range || 0)) n++;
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
      if (kind) {
        const ok = d.kind === kind || d.kind === "both";
        if (!ok) continue;
      }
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
    s.temp = this.temp;
    s.bonus = this.bonusRevenue();
    s.projectBonus = this.bonusProject();

    const computeItems = [];
    let fuelCap = 0;
    let fuelWeighted = 0;

    for (const item of this.items) {
      const d = def(item);
      s.assetValue += d.price;
      if (item.fault) s.faults++;

      if (d.cat === "power") {
        s.powerCap += this.powerCapOf(item);
        fuelCap += d.cap || 0;
        fuelWeighted += (d.fuel || 0) * (d.cap || 0);
        continue;
      }
      if (d.cat === "cooling") {
        const cap = this.coolCapOf(item);
        if (d.kind === "air" || d.kind === "both") s.coolCap.air += cap;
        if (d.kind === "liquid" || d.kind === "both") s.coolCap.liquid += cap;
      }
      if (d.cat === "network") s.portCap += this.portCapOf(item);

      if (d.cat !== "compute") s.powerUse += d.power || 0;
      if (d.cat === "compute") {
        computeItems.push(item);
        if ((d.tokens || 0) > 0) s.racks += unitsOf(item);
      }
    }

    // connectivity + heat per compute unit
    const links = [];
    const netLinks = new Map();
    for (const item of computeItems) {
      const d = def(item);
      item.noPower = !this.nearestProvider(item, "power");
      if (!item.noPower) {
        const p = this.nearestProvider(item, "power");
        links.push({ from: p.uid, to: item.uid, kind: "power" });
      }

      const needsNet = (d.ports || 0) > 0;
      item.noNet = false;
      if (needsNet) {
        const n = this.nearestProvider(item, "network");
        if (!n) item.noNet = true;
        else {
          s.portUse += d.ports || 1;
          netLinks.set(item.uid, n.uid);
        }
      }

      item.noCool = false;
      if (d.cooling) {
        const c = this.nearestProvider(item, "cooling", d.cooling);
        if (!c) item.noCool = true;
        else {
          if (!item.noPower) s.coolUse[d.cooling] += d.heat || 0;
          links.push({ from: c.uid, to: item.uid, kind: d.cooling === "liquid" ? "liquid" : "air" });
        }
      }
    }

    // powered units draw from the bus; unpowered units are physically isolated
    for (const item of computeItems) {
      if (!item.noPower) s.powerUse += def(item).power || 0;
    }
    s.powerRatio = s.powerUse > 0 && s.powerCap < s.powerUse ? clamp(s.powerCap / s.powerUse, 0, 1) : 1;

    // port overflow: last racks in build order lose their link
    if (s.portUse > s.portCap) {
      let left = s.portCap;
      for (const item of computeItems) {
        const d = def(item);
        if (!d.ports) continue;
        if (!netLinks.has(item.uid)) continue;
        if (left >= d.ports) left -= d.ports;
        else { netLinks.delete(item.uid); item.noNet = true; }
      }
    }
    for (const [to, from] of netLinks) links.push({ from, to, kind: "net" });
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
      item.online = !(item.noPower || item.noNet || item.noCool || hot || s.powerRatio <= 0.01);
      item.hot = hot;
      if (!d.tokens) continue;
      if (item.online) racksUnitsOnline += unitsOf(item);
      else s.offlineRacks += unitsOf(item);
    }

    // income + rates
    for (const item of computeItems) {
      const d = def(item);
      if (!item.online || !d.tokens) continue;
      const health = clamp(0.55 + item.health * 0.45, 0, 1);
      const factor = health * s.powerRatio * thermal;
      const train = item.mode === "train";
      s.income += (train ? d.trainCash : d.cash) * factor;
      s.tokensRate += (d.tokens || 0) * factor;
      if (train) {
        s.trainingRate += (d.trainTokens || 0) * factor;
        s.trainingRacks++;
      } else s.cloudRacks++;
    }

    s.onlineRacks = Math.max(0, racksUnitsOnline);
    s.temp = this.temp;
    s.throttle = thermal * s.powerRatio;
    s.income *= 1 + s.bonus;
    s.fuel = s.powerUse * (fuelCap > 0 ? fuelWeighted / fuelCap : 0);
    s.net = s.income - s.fuel;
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
      mode: d.tokens > 0 ? "cloud" : "idle",
      health: 1, fault: false, faultAt: 0,
    };
    this.items.push(item);
    this.evaluate();
    this.hooks.onPlaced?.(item);
    this.hooks.onTopologyChange?.();
    this.hooks.onToast?.(`${d.name} installed · −${this.moneyStr(d.price)}`, "build");
    return { ok: true, item };
  }

  remove(uidStr) {
    const idx = this.items.findIndex((i) => i.uid === uidStr);
    if (idx < 0) return { ok: false, reason: "Not found." };
    const item = this.items[idx];
    const d = def(item);
    const value = Math.round(d.price * 0.55 * (0.85 + item.health * 0.15));
    if (d.cat === "facility" && d.requires) {
      // removing a dependency is allowed; dependents still stand
    }
    this.items.splice(idx, 1);
    this.cash += value;
    this.addXp(0);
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
    if (this.level < next.level) return { ok: false, reason: `Next tier unlocks at level ${next.level}.` };
    if (next.requires && !this.items.some((i) => i.type === next.requires)) {
      return { ok: false, reason: `Needs a ${ITEMS[next.requires].name}.` };
    }
    const [nfw, nfd] = footprint(next.id, item.rot);
    if (item.x < GRID.minX || item.z < GRID.minZ || item.x + nfw - 1 > GRID.maxX || item.z + nfd - 1 > GRID.maxZ) {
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
    if (item.mode === "idle" && next.tokens > 0) item.mode = "cloud";
    this.evaluate();
    this.hooks.onTopologyChange?.();
    this.hooks.onUpgraded?.(item);
    this.hooks.onToast?.(`Rack upgraded to ${next.name} · −${this.moneyStr(cost)}`, "build");
    return { ok: true, item, cost };
  }

  setMode(uidStr, mode) {
    const item = this.items.find((i) => i.uid === uidStr);
    if (!item || !def(item).tokens) return { ok: false };
    item.mode = mode === "train" ? "train" : "cloud";
    this.evaluate();
    this.hooks.onRackChange?.(item);
    return { ok: true, item };
  }

  serviceCost(item) {
    const d = def(item);
    return Math.max(50, Math.round(d.price * 0.06 * this.serviceDiscount()));
  }

  repairCost(item) {
    const d = def(item);
    return Math.max(120, Math.round(d.price * 0.09 * this.serviceDiscount()));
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

    // room temperature inertia
    this.temp += (this.tempTarget - this.temp) * Math.min(1, dt * 0.22);
    this.temp = clamp(this.temp, 18, 60);

    // wear
    for (const item of this.items) {
      const d = def(item);
      if (d.cat !== "compute" || !d.tokens) continue;
      if (item.online) item.health = clamp(item.health - dt * 0.0035, 0.08, 1);
    }

    // income, tokens, contract
    const sec = dt / 60;
    const earned = this.stats.income * sec;
    this.cash += earned;
    this.cash = Math.max(0, this.cash - this.stats.fuel * sec);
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

    // objectives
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

    // random facility faults (after grace)
    if (this.time > this.faultGrace && !this.fault && this.items.length >= 6) {
      if (Math.random() < dt / 150) this.triggerFault();
    }

    // bots fix things
    if (this.hasBot()) {
      // auto-repair a fault after 18 s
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
          .filter((i) => def(i).cat === "compute" && def(i).tokens && i.health < 0.55)
          .sort((a, b) => a.health - b.health)[0];
        if (worn) {
          worn.health = 1;
          this.hooks.onToast?.(`Bot serviced ${def(worn).name}`, "fix");
        }
      }
    }

    // cache status for UI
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
    if (noCool) alerts.push({ severity: "warn", title: `${noCool} rack${noCool > 1 ? "s" : ""} without cooling`, sub: "Add a cooler in range", kind: "cooling" });
    const noPower = this.items.filter((i) => i.noPower).length;
    if (noPower) alerts.push({ severity: "warn", title: `${noPower} module${noPower > 1 ? "s" : ""} off-grid`, sub: "Extend power coverage", kind: "power" });
    const noNet = this.items.filter((i) => i.noNet).length;
    if (noNet) alerts.push({ severity: "warn", title: `${noNet} link${noNet > 1 ? "s" : ""} down`, sub: "Free ports or a closer switch", kind: "network" });
    const worn = this.items.filter((i) => def(i).cat === "compute" && def(i).tokens && i.health < 0.3).length;
    if (worn) alerts.push({ severity: "warn", title: `${worn} rack${worn > 1 ? "s" : ""} need service`, sub: "Inspect with E", kind: "compute" });
    return alerts;
  }

  moneyStr(v) {
    if (v >= 1e6) return "$" + (v / 1e6).toFixed(2) + "M";
    return "$" + Math.round(v).toLocaleString("en-US");
  }

  /* ── persistence ─────────────────────────────────────────── */
  serialize() {
    return {
      v: 1, cash: this.cash, xp: this.xp, level: this.level, tokens: this.tokens,
      lifetimeTokens: this.lifetimeTokens, completedContracts: this.completedContracts,
      items: this.items.map(({ uid: id, type, x, z, rot, mode, health, fault }) => ({ id, type, x, z, rot, mode, health, fault })),
      offers: this.offers, contract: this.contract, objectiveIndex: this.objectiveIndex,
      completedObjectives: this.completedObjectives, time: this.time, temp: this.temp,
    };
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.serialize()));
      return true;
    } catch { return false; }
  }

  hasSave() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.v !== 1 || !Array.isArray(data.items)) return false;
      this.cash = Number.isFinite(Number(data.cash)) ? Number(data.cash) : START_CASH;
      this.xp = Number(data.xp) || 0;
      this.level = clamp(Number(data.level) || levelForXp(this.xp).n, 1, 12);
      this.tokens = Number(data.tokens) || 0;
      this.lifetimeTokens = Number(data.lifetimeTokens) || 0;
      this.completedContracts = Number(data.completedContracts) || 0;
      this.items = data.items.filter((i) => ITEMS[i.type]).map((i) => ({
        uid: i.id || uid(), type: i.type, x: i.x, z: i.z, rot: i.rot || 0,
        mode: i.mode || "cloud", health: typeof i.health === "number" ? i.health : 1,
        fault: !!i.fault, faultAt: 0,
      }));
      this.offers = (data.offers || []).slice(0, 3);
      while (this.offers.length < 3) this.offers.push(this.makeOffer());
      this.contract = data.contract || null;
      this.objectiveIndex = clamp(Number(data.objectiveIndex) || 0, 0, OBJECTIVES.length);
      this.completedObjectives = data.completedObjectives || [];
      this.time = Number(data.time) || 0;
      this.temp = Number(data.temp) || 19;
      this.speed = 1;
      this.fault = this.items.find((i) => i.fault) ? { uid: this.items.find((i) => i.fault).uid } : null;
      this.evaluate();
      return true;
    } catch { return false; }
  }

  clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* noop */ }
  }
}
