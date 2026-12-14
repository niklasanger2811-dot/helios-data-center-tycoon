import {
  ITEMS, ITEM_LIST, CATEGORIES, OBJECTIVES, LEVELS, levelForXp, statLine,
} from "./data.js";
import { fmtMoney, fmtMoneyExact, fmtNum, fmtRate, fmtTime, fmtKW, clamp } from "./util.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const icon = (name) => `<svg class="icon"><use href="#i-${name}"/></svg>`;

const CAT_ICON = { compute: "compute", power: "power", cooling: "cooling", network: "network", facility: "facility" };
const TOAST_ICON = {
  build: "build", sell: "cash", project: "projects", level: "check", fault: "warning",
  warn: "warning", fix: "facility", objective: "check", info: "info",
};

function meterClass(v) {
  if (v >= 0.98) return "over";
  if (v >= 0.8) return "warn";
  return "";
}

export class UI {
  constructor(sim, actions) {
    this.sim = sim;
    this.actions = actions;
    this.thumbs = {};
    this.buildCat = "compute";
    this.armed = null;
    this.rackUid = null;
    this.modalKind = null;
    this.hoverUid = null;
    this.hoverSig = "";
    this.alertSig = "";
    this.toastCount = 0;
    this.muted = false;
    this.lastRackRender = 0;
    this.started = false;
    this.cacheDom();
    this.bind();
  }

  cacheDom() {
    this.dom = {
      start: $("#start-screen"),
      enter: $("#btn-enter"),
      continueBtn: $("#btn-continue"),
      continueMeta: $("#continue-meta"),
      hud: $("#hud"),
      money: $("#money-value"),
      moneyRate: $("#money-rate"),
      levelBtn: $("#level-btn"),
      tokens: $("#token-total"),
      tokenRate: $("#token-rate"),
      xpFill: $("#xp-mini-fill"),
      hallLive: $(".hall-id .live-dot"),

      powerValue: $("#power-value"),
      powerBar: $("#power-bar"),
      metricPower: $("#metric-power"),
      coolValue: $("#cool-value"),
      coolBar: $("#cool-bar"),
      metricCool: $("#metric-cooling"),
      netValue: $("#net-value"),
      netBar: $("#net-bar"),
      metricNet: $("#metric-network"),
      tempValue: $("#temp-value"),
      tempBar: $("#temp-bar"),
      metricTemp: $("#metric-temp"),

      objectiveCount: $("#objective-count"),
      objectiveTitle: $("#objective-title"),
      objectiveText: $("#objective-text"),
      objectiveProgress: $("#objective-progress"),
      objectiveBar: $("#objective-bar"),
      objectiveReward: $("#objective-card .reward"),

      projectTracker: $("#project-tracker"),
      projectName: $("#project-name"),
      projectKind: $("#project-kind"),
      projectEta: $("#project-eta"),
      projectBar: $("#project-bar"),
      projectPct: $("#project-pct"),
      projectReward: $("#project-reward"),
      projectTrainrate: $("#project-trainrate"),

      alerts: $("#alerts"),
      toasts: $("#toasts"),
      hover: $("#hover-card"),
      crosshair: $("#crosshair"),
      prompt: $("#interact-prompt"),
      promptLabel: $("#interact-label"),
      promptExtra: $("#interact-prompt em"),
      selectionHint: $("#selection-hint"),
      selectionName: $("#selection-name"),
      selectionCost: $("#selection-cost"),
      hintbar: $("#hintbar"),

      buildDrawer: $("#build-drawer"),
      tabs: $("#cat-tabs"),
      catHint: $("#cat-hint"),
      catalog: $("#catalog"),
      buildBudget: $("#build-budget"),
      buildGridInfo: $("#build-grid-info"),

      rackDrawer: $("#rack-drawer"),
      rackKicker: $("#rack-kicker"),
      rackTitle: $("#rack-title"),
      rackImage: $("#rack-image"),
      rackStatus: $("#rack-status"),
      rackTier: $("#rack-tier"),
      rackBody: $("#rack-body"),
      rackActions: $("#rack-actions"),
      rackHero: $("#rack-hero"),

      backdrop: $("#modal-backdrop"),
      modal: $("#modal"),
      modalIcon: $("#modal-icon"),
      modalTitle: $("#modal-title"),
      modalSub: $("#modal-sub"),
      modalMeta: $("#modal-meta"),
      modalBody: $("#modal-body"),
      modalClose: $("#modal-close"),

      pause: $("#pause-screen"),
      pauseSaveState: $("#pause-save-state"),
      speedBtn: $("#speed-btn"),
      soundBtn: $("#sound-btn"),
      clickToPlay: $("#click-to-play"),
      navRail: $("#nav-rail"),
    };
  }

  bind() {
    const d = this.dom;
    d.enter.addEventListener("click", () => this.actions.startGame(false));
    d.continueBtn.addEventListener("click", () => this.actions.startGame(true));
    this.dom.hallLive?.classList.add("live");
    $("#menu-btn").addEventListener("click", () => this.actions.openPause());
    $("#speed-btn").addEventListener("click", () => this.actions.cycleSpeed());
    $("#sound-btn").addEventListener("click", () => this.actions.toggleSound());
    $("#level-btn").addEventListener("click", () => this.actions.openPanel("company"));

    $$("#nav-rail .nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const open = btn.dataset.open;
        if (open === "build") this.actions.openBuild();
        else this.actions.openPanel(open);
      });
    });

    d.tabs.addEventListener("click", (e) => {
      const tab = e.target.closest(".cat-tab");
      if (!tab) return;
      this.buildCat = tab.dataset.cat;
      this.renderCatalog();
    });

    d.catalog.addEventListener("click", (e) => {
      const card = e.target.closest(".item-card");
      if (!card || card.classList.contains("locked")) return;
      this.actions.armItem(card.dataset.item);
    });

    $$("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const which = btn.dataset.close;
        if (which === "build") this.actions.closeBuild();
        else if (which === "rack") this.actions.closeRack();
      });
    });

    d.modalClose.addEventListener("click", () => this.actions.closeModal());
    d.backdrop.addEventListener("click", (e) => {
      if (e.target === d.backdrop) this.actions.closeModal();
    });

    d.rackDrawer.addEventListener("click", (e) => {
      const modeBtn = e.target.closest("[data-mode]");
      if (modeBtn) {
        this.actions.setMode(this.rackUid, modeBtn.dataset.mode);
        return;
      }
      const actBtn = e.target.closest("[data-act]");
      if (!actBtn) return;
      const act = actBtn.dataset.act;
      if (act === "upgrade") this.actions.upgrade(this.rackUid);
      else if (act === "service") this.actions.service(this.rackUid);
      else if (act === "sell") this.actions.sell(this.rackUid);
    });

    d.modalBody.addEventListener("click", (e) => {
      const accept = e.target.closest("[data-accept]");
      if (accept) { this.actions.acceptContract(accept.dataset.accept); this.renderModal(); return; }
      const abandon = e.target.closest("[data-abandon]");
      if (abandon) { this.actions.abandonContract(); this.renderModal(); return; }
      const goBuild = e.target.closest("[data-gobuild]");
      if (goBuild) { this.actions.openBuild("compute"); return; }
      const openCompany = e.target.closest("[data-company]");
      if (openCompany) { this.renderModal(); return; }
      const reset = e.target.closest("[data-reset]");
      if (reset) { this.renderResetConfirm(); return; }
      const resetYes = e.target.closest("[data-reset-yes]");
      if (resetYes) { this.actions.resetGame(); return; }
      const resetNo = e.target.closest("[data-reset-no]");
      if (resetNo) { this.renderModal(); return; }
    });

    $("#resume-btn").addEventListener("click", () => this.actions.resume());
    $("#pause-build-btn").addEventListener("click", () => this.actions.openBuild());
    $("#pause-save-btn").addEventListener("click", () => {
      const ok = this.actions.saveNow();
      d.pauseSaveState.textContent = ok ? "Saved just now" : "Save failed · storage blocked";
    });
    $("#pause-quit-btn").addEventListener("click", () => this.actions.quitToTitle());
  }

  /* ── start screen ─────────────────────────────────────────── */
  showStart(hasSave, meta = "") {
    this.dom.start.classList.remove("hidden");
    this.dom.hud.classList.add("hidden");
    if (hasSave) {
      this.dom.continueBtn.classList.remove("hidden");
      this.dom.continueMeta.textContent = meta;
      this.dom.enter.querySelector("span").textContent = "START NEW COMPANY";
    } else {
      this.dom.continueBtn.classList.add("hidden");
      this.dom.enter.querySelector("span").textContent = "ENTER THE HALL";
    }
    this.dom.enter.disabled = false;
    this.started = false;
  }

  hideStart() {
    this.dom.start.classList.add("hidden");
    this.dom.hud.classList.remove("hidden");
    this.started = true;
  }

  showHud(show) {
    this.dom.hud.classList.toggle("hidden", !show);
  }

  /* ── badges / toasts ──────────────────────────────────────── */
  toast(msg, type = "info") {
    const wrap = this.dom.toasts;
    const el = document.createElement("div");
    el.className = "toast " + type;
    el.innerHTML = `${icon(TOAST_ICON[type] || "info")}<span>${esc(msg)}</span>`;
    wrap.appendChild(el);
    this.toastCount++;
    while (wrap.children.length > 4) wrap.removeChild(wrap.firstElementChild);
    setTimeout(() => {
      el.classList.add("out");
      setTimeout(() => el.remove(), 260);
    }, type === "level" ? 5200 : 3400);
  }

  /* ── hud refresh ──────────────────────────────────────────── */
  updateHud() {
    if (!this.started) return;
    const sim = this.sim;
    const s = sim.stats;
    const d = this.dom;

    d.money.textContent = fmtMoney(sim.cash);
    const net = s.net;
    d.moneyRate.textContent = (net >= 0 ? "+" : "−") + fmtMoney(Math.abs(net)) + " /min";
    d.moneyRate.style.color = net >= 0 ? "" : "#e88a80";

    d.tokens.textContent = fmtNum(sim.lifetimeTokens);
    d.tokenRate.textContent = "+" + fmtRate(s.tokensRate);

    const lvl = LEVELS[Math.max(0, sim.level - 1)];
    d.levelBtn.querySelector(".lvl").textContent = sim.level;
    d.levelBtn.querySelector("b").textContent = lvl.name;
    d.xpFill.style.width = (sim.xpProgress() * 100).toFixed(1) + "%";

    const pw = s.powerUse;
    const pc = s.powerCap;
    d.powerValue.textContent = `${pw.toFixed(pw < 10 ? 1 : 0)} / ${pc.toFixed(pc < 10 ? 1 : 0)} kW`;
    d.powerBar.style.width = `${clamp(pc > 0 ? (pw / pc) * 100 : pw > 0 ? 100 : 0, 0, 100)}%`;
    d.metricPower.classList.toggle("over", pw > pc + 0.001 || (pw > 0 && pc === 0));

    const cu = s.coolUse.air + s.coolUse.liquid;
    const cc = s.coolCap.air + s.coolCap.liquid;
    d.coolValue.textContent = `${cu.toFixed(cu < 10 ? 1 : 0)} / ${cc.toFixed(cc < 10 ? 1 : 0)} kW`;
    d.coolBar.style.width = `${clamp(cc > 0 ? (cu / cc) * 100 : cu > 0 ? 100 : 0, 0, 100)}%`;
    d.metricCool.classList.toggle("over", cu > cc + 0.001 || (cu > 0 && cc === 0));

    d.netValue.textContent = `${s.portUse} / ${s.portCap}`;
    d.netBar.style.width = `${clamp(s.portCap > 0 ? (s.portUse / s.portCap) * 100 : s.portUse > 0 ? 100 : 0, 0, 100)}%`;
    d.metricNet.classList.toggle("over", s.portUse > s.portCap);

    d.tempValue.textContent = `${sim.temp.toFixed(1)} °C`;
    d.tempBar.style.width = `${clamp(((sim.temp - 18) / 40) * 100, 0, 100)}%`;
    d.metricTemp.classList.toggle("over", sim.temp > 40);

    const obj = sim.objective();
    if (obj) {
      const [cur, target] = sim.objectiveProgress();
      d.objectiveCount.textContent = `${Math.min(sim.objectiveIndex + 1, OBJECTIVES.length)} / ${OBJECTIVES.length}`;
      d.objectiveTitle.textContent = obj.title;
      d.objectiveText.textContent = obj.text;
      d.objectiveProgress.textContent = `${cur} / ${target}`;
      d.objectiveBar.style.width = `${clamp((cur / target) * 100, 0, 100)}%`;
      d.objectiveReward.textContent = "+" + fmtMoney(obj.reward);
    } else {
      d.objectiveCount.textContent = "COMPLETE";
      d.objectiveTitle.textContent = "Hall is operational";
      d.objectiveText.textContent = "Every objective is done. The hall is yours — keep scaling, or chase the AGI Lab.";
      d.objectiveProgress.textContent = "—";
      d.objectiveBar.style.width = "100%";
      d.objectiveReward.textContent = "";
    }

    const contract = sim.contract;
    d.projectTracker.classList.toggle("hidden", !contract);
    if (contract) {
      const pct = clamp(contract.progress / contract.tokens, 0, 1);
      d.projectName.textContent = contract.name;
      d.projectKind.textContent = `${contract.kind} · ${contract.variant}`;
      d.projectBar.style.width = `${(pct * 100).toFixed(1)}%`;
      d.projectPct.textContent = `${Math.floor(pct * 100)}%`;
      d.projectEta.textContent = fmtTime(sim.contractEta());
      const payout = Math.round(contract.reward * (1 + sim.bonusProject()));
      d.projectReward.textContent = "+" + fmtMoney(payout);
      d.projectTrainrate.textContent = `${fmtNum(s.trainingRate)} tok/s training`;
    }

    this.updateAlerts();
    this.updateHover();
    if (!d.buildDrawer.classList.contains("hidden")) this.dom.buildBudget.textContent = fmtMoney(sim.cash);
  }

  updateAlerts() {
    const alerts = this.sim.getAlerts();
    const sig = alerts.map((a) => a.title + a.sub).join("|");
    if (sig === this.alertSig) return;
    this.alertSig = sig;
    const shown = alerts.slice(0, 3);
    let html = shown.map((a) => `
      <div class="alert ${a.severity}">
        ${icon(a.severity === "critical" ? "warning" : "info")}
        <div class="a-body"><b>${esc(a.title)}</b><span>${esc(a.sub)}</span></div>
      </div>`).join("");
    if (alerts.length > 3) {
      html += `<div class="alert"><div class="a-body"><b>+${alerts.length - 3} more issue${alerts.length - 3 > 1 ? "s" : ""}</b><span>Open Company for the full picture</span></div></div>`;
    }
    this.dom.alerts.innerHTML = html;
  }

  /* ── crosshair, hover & prompt ────────────────────────────── */
  setCrosshairHot(hot) {
    this.dom.crosshair.classList.toggle("hot", !!hot);
  }

  setPrompt(text, extra = "") {
    if (!text) {
      this.dom.prompt.classList.add("hidden");
      return;
    }
    this.dom.prompt.classList.remove("hidden");
    this.dom.promptLabel.textContent = text;
    this.dom.promptExtra.textContent = extra;
  }

  setHoverUid(uid) {
    if (uid !== this.hoverUid) {
      this.hoverUid = uid;
      this.hoverSig = "";
    }
  }

  updateHover() {
    const el = this.dom.hover;
    if (!this.hoverUid) { el.classList.add("hidden"); return; }
    const item = this.sim.items.find((i) => i.uid === this.hoverUid);
    if (!item) { el.classList.add("hidden"); return; }
    const d = ITEMS[item.type];
    let status = "ONLINE";
    let statusColor = "green";
    if (item.fault) { status = "FAULT"; statusColor = "red"; }
    else if (item.noPower) { status = "NO POWER"; statusColor = "red"; }
    else if (item.noNet) { status = "NO NETWORK"; statusColor = "red"; }
    else if (item.noCool) { status = "NO COOLING"; statusColor = "red"; }
    else if (item.hot) { status = "THERMAL"; statusColor = "red"; }
    else if (d.cat === "compute" && item.health < 0.35) { status = "SERVICE DUE"; statusColor = "amber"; }
    else if (d.cat === "compute" && !item.online) { status = "OFFLINE"; statusColor = "amber"; }

    const bonus = this.sim.bonusRevenue();
    const dEff = ITEMS[item.type];
    let s1label = "OUTPUT", s1 = "—";
    let s2label = "DRAW", s2 = fmtKW(dEff.power || 0);
    let s3label = "STATUS", s3 = status;
    if (dEff.cat === "compute" && dEff.tokens) {
      const train = item.mode === "train";
      s1label = train ? "TRAINING" : "REVENUE";
      s1 = train ? `${fmtNum(dEff.trainTokens)} tok/s` : fmtMoney(dEff.cash * (1 + bonus)) + "/m";
      s2label = "COOLING";
      s2 = dEff.cooling === "liquid" ? "LIQUID" : "AIR";
      s3label = "STATUS";
    } else if (dEff.cat === "power") {
      s1label = "CAPACITY"; s1 = fmtKW(dEff.cap);
      s2label = "FUEL"; s2 = "$" + dEff.fuel + "/kWm";
      s3label = "MODE"; s3 = item.fault ? "FAULT" : "GRID";
    } else if (dEff.cat === "cooling") {
      s1label = "CAPACITY"; s1 = fmtKW(dEff.cap);
      s2label = "TYPE"; s2 = dEff.kind === "both" ? "HYBRID" : dEff.kind.toUpperCase();
      s3label = "DRAW"; s3 = fmtKW(dEff.power);
    } else if (dEff.cat === "network") {
      s1label = "PORTS"; s1 = dEff.ports || "—";
      s2label = "BONUS"; s2 = dEff.incomeBonus ? `+${Math.round(dEff.incomeBonus * 100)}%` : "—";
      s3label = "DRAW"; s3 = fmtKW(dEff.power);
    } else if (dEff.projectBonus) {
      s1label = "BONUS"; s1 = `+${Math.round(dEff.projectBonus * 100)}%`;
      s2label = "PORTS"; s2 = dEff.ports;
      s3label = "DRAW"; s3 = fmtKW(dEff.power);
    } else {
      s1label = "EFFECT"; s1 = dEff.sub;
      s2label = "DRAW"; s2 = fmtKW(dEff.power);
    }
    const sig = `${item.uid}|${status}|${item.mode}|${item.health < 0.35}`;
    if (sig === this.hoverSig) { el.classList.remove("hidden"); return; }
    this.hoverSig = sig;
    const tier = dEff.tier ? "T" + dEff.tier : (dEff.cat === "compute" ? "STORAGE" : dEff.cat.toUpperCase());
    el.innerHTML = `
      <div class="hc-top"><span class="hc-name">${esc(dEff.name)}</span><span class="hc-tier">${esc(tier)}</span></div>
      <div class="hc-sub">${esc(dEff.chip || dEff.sub)}</div>
      <div class="hc-stats">
        <div><span>${s1label}</span><b>${esc(String(s1))}</b></div>
        <div><span>${s2label}</span><b class="${statusColor}">${esc(String(s2))}</b></div>
        <div><span>${s3label}</span><b>${esc(String(s3))}</b></div>
      </div>
      ${item.fault ? `<div class="hc-warn">${icon("warning")} Faulted · press E to repair</div>` :
        (item.health !== undefined && dEff.cat === "compute" && dEff.tokens && item.health < 0.35) ? `<div class="hc-warn">${icon("warning")} Service due · press E</div>` :
        `<div class="hc-warn ok">${icon("check")} Linked · press E to inspect</div>`}
    `;
    el.classList.remove("hidden");
  }

  setArmed(id) {
    this.armed = id;
    const def = id ? ITEMS[id] : null;
    this.dom.selectionHint.classList.toggle("hidden", !def);
    if (def) {
      this.dom.selectionName.textContent = def.name;
      this.dom.selectionCost.textContent = fmtMoney(def.price);
    }
    $$(".item-card", this.dom.catalog).forEach((el) => {
      el.classList.toggle("armed", el.dataset.item === id);
    });
  }

  /* ── build catalog ────────────────────────────────────────── */
  openBuildDrawer() {
    this.dom.buildDrawer.classList.remove("hidden");
    this.dom.selectionHint.classList.add("hidden");
    this.dom.buildDrawer.style.animation = "none";
    void this.dom.buildDrawer.offsetWidth;
    this.dom.buildDrawer.style.animation = "";
    this.renderCatalog();
    document.body.classList.add("ui-open");
  }

  collapseBuildDrawer() {
    this.dom.buildDrawer.classList.add("hidden");
    if (this.armed) this.dom.selectionHint.classList.remove("hidden");
    if (!this.isBlocking()) document.body.classList.remove("ui-open");
  }

  closeBuildDrawer() {
    this.dom.buildDrawer.classList.add("hidden");
    this.armed = null;
    this.dom.selectionHint.classList.add("hidden");
    if (!this.isBlocking()) document.body.classList.remove("ui-open");
  }

  renderCatalog() {
    const d = this.dom;
    d.buildBudget.textContent = fmtMoney(this.sim.cash);
    d.tabs.innerHTML = CATEGORIES.map((c) => `
      <button class="cat-tab ${c.id === this.buildCat ? "active" : ""}" data-cat="${c.id}">
        ${icon(CAT_ICON[c.id])}<span>${c.label.toUpperCase()}</span>
      </button>`).join("");
    const cat = CATEGORIES.find((c) => c.id === this.buildCat);
    d.catHint.textContent = cat.hint;
    const items = ITEM_LIST.filter((i) => i.cat === this.buildCat).sort((a, b) => a.level - b.level || a.price - b.price);
    d.catalog.innerHTML = items.map((it) => {
      const locked = this.sim.lockedReason(it.id);
      const armed = this.armed === it.id;
      const thumb = this.thumbs[it.id];
      const tierLabel = it.tier ? "T" + it.tier : (it.cat === "network" ? (it.ports || 0) + "P" : it.sub.split("·")[1]?.trim() || "—");
      const chips = `<span class="price-chip">${fmtMoney(it.price)}</span>${it.tier ? `<span class="tier-chip">T${it.tier}</span>` : ""}${this.chipsFor(it)}`;
      return `
      <button class="item-card ${locked ? "locked" : ""} ${armed ? "armed" : ""}" data-item="${it.id}" ${locked ? 'aria-disabled="true"' : ""}>
        <div class="item-thumb">
          ${thumb ? `<img src="${thumb}" alt="" draggable="false"/>` : `<span class="thumb-glyph">${icon(CAT_ICON[it.cat])}</span>`}
        </div>
        <div class="item-info">
          <div class="item-name">${esc(it.name)}</div>
          <div class="item-meta">${chips}</div>
          <div class="item-desc">${esc(it.desc)}</div>
        </div>
        ${locked ? `<div class="item-lock">${icon("lock")} ${esc(locked)}</div>` : ""}
      </button>`;
    }).join("");
  }

  chipsFor(it) {
    if (it.cat === "compute" && it.tokens) return `<span class="kw-chip">${fmtKW(it.power)}</span><span class="cool-chip">${it.cooling === "liquid" ? "LIQUID" : "AIR"}</span>`;
    if (it.cat === "power") return `<span class="kw-chip">${fmtKW(it.cap)}</span>`;
    if (it.cat === "cooling") return `<span class="cool-chip">${fmtKW(it.cap)} ${it.kind === "both" ? "" : it.kind.toUpperCase()}</span>`;
    if (it.cat === "network") return `<span class="tier-chip">${it.ports || 0} PORTS</span>`;
    if (it.projectBonus) return `<span class="tier-chip">+${Math.round(it.projectBonus * 100)}% PAYOUT</span>`;
    return `<span class="tier-chip">${esc(it.sub)}</span>`;
  }

  setThumbnails(thumbs) {
    this.thumbs = thumbs;
    if (!this.dom.buildDrawer.classList.contains("hidden")) this.renderCatalog();
    if (this.rackUid) this.renderRack();
  }

  /* ── rack inspector ───────────────────────────────────────── */
  openRack(uid) {
    this.rackUid = uid;
    this.dom.rackDrawer.classList.remove("hidden");
    this.dom.rackDrawer.style.animation = "none";
    void this.dom.rackDrawer.offsetWidth;
    this.dom.rackDrawer.style.animation = "";
    this.renderRack();
    document.body.classList.add("ui-open");
  }

  closeRackDrawer() {
    this.rackUid = null;
    this.dom.rackDrawer.classList.add("hidden");
    if (!this.isBlocking()) document.body.classList.remove("ui-open");
  }

  refreshRack() {
    if (this.rackUid && !this.dom.rackDrawer.classList.contains("hidden")) {
      const now = performance.now();
      if (now - this.lastRackRender > 420) {
        this.lastRackRender = now;
        this.renderRack();
      }
    }
  }

  renderRack() {
    const item = this.sim.items.find((i) => i.uid === this.rackUid);
    if (!item) { this.closeRackDrawer(); return; }
    const d = ITEMS[item.type];
    const dom = this.dom;
    dom.rackKicker.textContent = `${d.cat.toUpperCase()} · ${d.sub}`;
    dom.rackTitle.textContent = d.name;
    dom.rackTier.textContent = d.tier ? "TIER " + d.tier : d.cat === "compute" ? "STORAGE" : d.cat.toUpperCase();
    const thumb = this.thumbs[item.type];
    if (thumb) { dom.rackImage.src = thumb; dom.rackImage.style.display = ""; }
    else { dom.rackImage.style.display = "none"; }

    let status = "ONLINE", statusCls = "";
    if (item.fault) { status = "FAULT"; statusCls = "offline"; }
    else if (item.noPower) { status = "NO POWER"; statusCls = "offline"; }
    else if (item.noNet) { status = "NO NETWORK"; statusCls = "offline"; }
    else if (item.noCool) { status = "NO COOLING"; statusCls = "offline"; }
    else if (item.hot) { status = "THERMAL SHUTDOWN"; statusCls = "offline"; }
    else if (d.cat === "compute" && d.tokens && !item.online) { status = "THROTTLED"; statusCls = "warn"; }
    else if (d.cat === "compute" && d.tokens && item.health < 0.35) { status = "SERVICE DUE"; statusCls = "warn"; }
    else if (item.fault) { status = "FAULT"; statusCls = "offline"; }
    dom.rackStatus.textContent = status;
    dom.rackStatus.className = "rack-status " + statusCls;

    const bonus = this.sim.bonusRevenue();
    const projBonus = this.sim.bonusProject();
    const healthPct = item.health != null ? Math.round(item.health * 100) : 100;
    const isRack = d.cat === "compute" && !!d.tokens;
    const isStorage = d.cat === "compute" && !d.tokens;
    const isFacility = ["power", "cooling", "network", "facility"].includes(d.cat);
    const chips = [
      d.tier ? `<span class="rack-chip accent">TIER ${d.tier}</span>` : "",
      d.cooling ? `<span class="rack-chip">${d.cooling === "liquid" ? "LIQUID COOLED" : "AIR COOLED"}</span>` : "",
      d.chip ? `<span class="rack-chip">${esc(d.chip)}</span>` : "",
      item.online ? `<span class="rack-chip live">● LINKED</span>` : "",
      `<span class="rack-chip">GRID ${item.x}, ${item.z}</span>`,
    ].join("");

    let body = `<div class="rack-chip-line">${chips}</div><p class="rack-desc">${esc(d.desc)}</p>`;

    if (isRack) {
      const train = item.mode === "train";
      const healthFactor = clamp(0.55 + item.health * 0.45, 0, 1);
      const factor = item.online ? healthFactor * this.sim.stats.throttle : 0;
      const cash = (train ? d.trainCash : d.cash) * (1 + bonus) * factor;
      const toks = (d.tokens || 0) * factor;
      const trainRate = d.trainTokens * factor;
      body += `
        <div class="stat-grid">
          <div class="stat"><span>${train ? "TRAINING OUTPUT" : "EST. REVENUE"}</span><b class="${factor > 0 ? "green" : "red"}">${train ? fmtNum(trainRate) + " tok/s" : fmtMoney(cash) + "/min"}</b></div>
          <div class="stat"><span>TOKENS PRODUCED</span><b class="cyan">${fmtNum(toks)}/s</b></div>
          <div class="stat"><span>POWER DRAW</span><b>${fmtKW(d.power)}</b></div>
          <div class="stat"><span>HEAT LOAD</span><b class="amber">${fmtKW(d.heat)}</b></div>
          <div class="stat"><span>NETWORK</span><b>${d.ports} port${d.ports > 1 ? "s" : ""}</b></div>
          <div class="stat"><span>PROJECT BONUS</span><b>${projBonus > 0 ? "+" + Math.round(projBonus * 100) + "%" : "—"}</b></div>
        </div>
        <div class="rack-section">
          <div class="section-title"><span>WORKLOAD MODE</span><span>${train ? "PROJECT FEED" : "CUSTOMER INFERENCE"}</span></div>
          <div class="mode-select">
            <button class="mode-btn ${!train ? "active" : ""}" data-mode="cloud">
              <b>${icon("network")} Cloud</b>
              <span>${fmtMoney(d.cash * (1 + bonus))}/min · ${fmtNum(d.tokens)} tok/s</span>
            </button>
            <button class="mode-btn ${train ? "active" : ""}" data-mode="train">
              <b>${icon("projects")} Training</b>
              <span>${fmtNum(d.trainTokens)} tok/s · ${fmtMoney(d.trainCash)}/min</span>
            </button>
          </div>
          ${train && !this.sim.contract ? `<div class="rack-notice">${icon("warning")} Training output is idle. Accept a project to put it to work.</div>` : ""}
          ${train && this.sim.contract ? `<div class="rack-notice ok">${icon("projects")} Feeding <b>&nbsp;${esc(this.sim.contract.name)}&nbsp;</b> · ${this.sim.contractEta() < Infinity ? fmtTime(this.sim.contractEta()) + " remaining" : "waiting for another rack"}</div>` : ""}
        </div>
        <div class="rack-section">
          <div class="section-title"><span>CONDITION</span><span>${healthPct}%</span></div>
          <div class="wear-row"><div class="meter"><i style="width:${healthPct}%;background:${healthPct > 55 ? "linear-gradient(90deg,#2f9568,#61e0a2)" : healthPct > 30 ? "linear-gradient(90deg,#b98322,#f2c055)" : "linear-gradient(90deg,#a33b32,#ff6d5e)"}"></i></div><span>${healthPct > 80 ? "NOMINAL" : healthPct > 45 ? "WORN" : "SERVICE REQUIRED"}</span></div>
          ${item.fault ? `<div class="rack-notice critical">${icon("warning")} Fault logged on this unit. Repair it before it drags the hall down.</div>` : ""}
          ${item.noPower ? `<div class="rack-notice critical">${icon("power")} Out of power range. Place a generator closer, or add one.</div>` : ""}
          ${item.noCool ? `<div class="rack-notice critical">${icon("cooling")} No ${d.cooling} cooling in range. Extend the loop.</div>` : ""}
          ${item.noNet ? `<div class="rack-notice critical">${icon("network")} No network link. Add a switch in range or free up ports.</div>` : ""}
          ${this.sim.temp > 40 ? `<div class="rack-notice critical">${icon("temp")} Room at ${this.sim.temp.toFixed(1)} °C. Thermal throttling is active.</div>` : ""}
          ${this.sim.stats.powerRatio < 0.999 ? `<div class="rack-notice critical">${icon("power")} Grid overloaded: ${this.sim.stats.powerRatio * 100 | 0}% power delivered.</div>` : ""}
          ${!item.fault && !item.noPower && !item.noCool && !item.noNet && !item.hot && healthPct > 80 && this.sim.temp <= 40 ? `<div class="rack-notice ok">${icon("check")} All services nominal. The rack is earning.</div>` : ""}
        </div>`;
    } else if (isStorage) {
      const vaultOn = !item.noPower && !item.noNet;
      body += `
        <div class="stat-grid">
          <div class="stat"><span>POWER DRAW</span><b>${fmtKW(d.power)}</b></div>
          <div class="stat"><span>HEAT LOAD</span><b class="amber">${fmtKW(d.heat)}</b></div>
          <div class="stat"><span>NETWORK</span><b>${d.ports} port${d.ports > 1 ? "s" : ""}</b></div>
          <div class="stat"><span>PROJECT BONUS</span><b class="green">+${Math.round((d.projectBonus || 0) * 100)}%</b></div>
        </div>
        <div class="rack-section">
          <div class="section-title"><span>VAULT STATUS</span><span>${vaultOn ? "LINKED" : "OFFLINE"}</span></div>
          <div class="rack-notice ${vaultOn ? "ok" : "critical"}">${icon(vaultOn ? "check" : "warning")} ${vaultOn ? "Token vault online. Every project payout is boosted while this array is installed." : "The vault needs power and a free network port to count."}</div>
        </div>`;
    } else if (isFacility) {
      const dEff = d;
      let s1 = "—", s2 = "—", s3 = "—", s4 = "—";
      if (dEff.cat === "power") { s1 = fmtKW(dEff.cap) + " capacity"; s2 = "$" + dEff.fuel + " /kW/min"; s3 = dEff.range + " m power radius"; s4 = "Feeds the hall bus"; }
      else if (dEff.cat === "cooling") { s1 = fmtKW(dEff.cap) + " cooling"; s2 = dEff.kind === "both" ? "Air + liquid" : dEff.kind + " loop"; s3 = dEff.range + " m loop radius"; s4 = "Consumes " + fmtKW(dEff.power); }
      else if (dEff.cat === "network") { s1 = (dEff.ports || 0) + " ports"; s2 = dEff.incomeBonus ? "+" + Math.round(dEff.incomeBonus * 100) + "% revenue" : "L2 switching"; s3 = dEff.range + " m cable radius"; s4 = "Consumes " + fmtKW(dEff.power); }
      else if (dEff.cat === "facility") { s1 = dEff.sub; s2 = "Consumes " + fmtKW(dEff.power); s3 = dEff.requires ? "Required for T6" : "Passive support"; s4 = "Installed in HALL 01"; }
      body += `
        <div class="stat-grid">
          <div class="stat"><span>CAPACITY / ROLE</span><b class="green">${esc(s1)}</b></div>
          <div class="stat"><span>OPERATING COST</span><b>${esc(s2)}</b></div>
          <div class="stat"><span>RANGE / EFFECT</span><b>${esc(s3)}</b></div>
          <div class="stat"><span>NOTES</span><b>${esc(s4)}</b></div>
        </div>
        <div class="rack-section">
          <div class="section-title"><span>FLOOR POSITION</span><span>${d.size[0]} × ${d.size[1]} CELLS</span></div>
          <div class="stat-grid">
            <div class="stat"><span>TILE ORIGIN</span><b>${item.x}, ${item.z}</b></div>
            <div class="stat"><span>ROTATION</span><b>${item.rot}°</b></div>
          </div>
          ${item.fault ? `<div class="rack-notice critical">${icon("warning")} Faulted. Output is cut in half until repaired.</div>` : `<div class="rack-notice ok">${icon("check")} No faults logged. Operating within spec.</div>`}
        </div>`;
    }

    if (d.id === "workbench") {
      body += `<div class="rack-section"><div class="rack-notice ok">${icon("facility")} Service costs −30%. Unlocks the Mainframe T6 in the build catalog.</div></div>`;
    }
    if (d.id === "botstation") {
      body += `<div class="rack-section"><div class="rack-notice ok">${icon("facility")} The bot repairs faults in ~18 s and services worn racks automatically.</div></div>`;
    }

    dom.rackBody.innerHTML = body;

    // footer
    let actions = "";
    if (d.upgrade) {
      const next = ITEMS[d.upgrade];
      const cost = Math.max(200, Math.round(next.price - d.price * 0.35));
      const locked = this.sim.level < next.level;
      const needBench = next.requires && !this.sim.hasBench();
      actions += `<div class="action-row">
        <button class="btn blue" data-act="upgrade" ${locked || needBench || this.sim.cash < cost ? "disabled" : ""}>
          ${icon("arrow")} UPGRADE TO ${next.name.toUpperCase()} · ${fmtMoney(cost)}
        </button>
      </div>`;
    }
    const svc = item.fault ? this.sim.repairCost(item) : this.sim.serviceCost(item);
    const svcLabel = item.fault ? "REPAIR" : d.cat === "compute" ? "SERVICE" : "DIAGNOSTIC";
    const canService = item.fault || (d.cat === "compute" && item.health < 0.995);
    const sellValue = Math.round(d.price * 0.55 * (0.85 + item.health * 0.15));
    actions += `<div class="action-row">
      <button class="btn ghost" data-act="service" ${canService && this.sim.cash >= svc ? "" : "disabled"}>${svgWrench()} ${svcLabel} · $${svc.toLocaleString("en-US")}</button>
      <button class="btn ghost danger" data-act="sell">${icon("close")} SELL · +${fmtMoney(sellValue)}</button>
    </div>
    <div class="mini-note">${esc(d.name)} · ${esc(d.chip || d.sub)} · HELIOS SYSTEMS</div>`;
    dom.rackActions.innerHTML = actions;
  }

  /* ── modals ───────────────────────────────────────────────── */
  openModal(kind) {
    this.modalKind = kind;
    this.dom.backdrop.classList.remove("hidden");
    this.renderModal();
    document.body.classList.add("ui-open");
  }

  closeModal() {
    this.modalKind = null;
    this.dom.backdrop.classList.add("hidden");
    if (!this.isBlocking()) document.body.classList.remove("ui-open");
  }

  renderModal() {
    const kind = this.modalKind;
    if (!kind) return;
    const dom = this.dom;
    dom.modalBody.scrollTop = 0;
    if (kind === "company") this.renderCompany();
    else if (kind === "projects") this.renderProjects();
    else if (kind === "codex") this.renderCodex();
  }

  renderCompany() {
    const sim = this.sim;
    const s = sim.stats;
    const d = this.dom;
    const lvl = LEVELS[sim.level - 1];
    const next = LEVELS[Math.min(LEVELS.length - 1, sim.level)];
    d.modalIcon.innerHTML = icon("company");
    d.modalTitle.textContent = "Company";
    d.modalSub.textContent = "Your company at a glance";
    d.modalMeta.innerHTML = `<div class="money-pill"><span class="coin">$</span><b>${fmtMoney(sim.cash)}</b></div>`;
    const powerRatio = s.powerCap > 0 ? s.powerUse / s.powerCap : s.powerUse > 0 ? 2 : 0;
    const coolRatio = (s.coolCap.air + s.coolCap.liquid) > 0 ? (s.coolUse.air + s.coolUse.liquid) / (s.coolCap.air + s.coolCap.liquid) : (s.coolUse.air + s.coolUse.liquid) > 0 ? 2 : 0;
    const obj = sim.objective();
    const [ocur, otarget] = sim.objectiveProgress();

    const roadmap = LEVELS.map((l) => {
      const state = l.n < sim.level ? "done" : l.n === sim.level ? "current" : "future";
      return `<div class="road-node ${state}"><span class="road-dot"></span><span>${state === "done" ? "✓" : "LV " + l.n}</span><b>${esc(l.name)}</b></div>`;
    }).join("");

    d.modalBody.innerHTML = `
      <div class="stat-cards">
        <div class="big-stat"><div class="bs-label">${icon("cash")} NET / MIN</div><div class="bs-value ${s.net >= 0 ? "green" : ""}">${s.net >= 0 ? "+" : "−"}${fmtMoney(Math.abs(s.net))}</div><div class="bs-sub">${fmtMoney(s.income)} revenue · ${fmtMoney(s.fuel)} fuel</div></div>
        <div class="big-stat"><div class="bs-label">${icon("compute")} LIFETIME TOKENS</div><div class="bs-value violet">${fmtNum(sim.lifetimeTokens)}</div><div class="bs-sub">${fmtRate(s.tokensRate)} right now</div></div>
        <div class="big-stat"><div class="bs-label">${icon("network")} RACKS ONLINE</div><div class="bs-value">${s.onlineRacks}<span style="font-size:12px;color:#5f7589"> / ${s.racks}</span></div><div class="bs-sub">${s.portUse} of ${s.portCap} ports in use</div></div>
        <div class="big-stat"><div class="bs-label">${icon("check")} LEVEL ${sim.level}</div><div class="bs-value amber">${esc(lvl.name)}</div><div class="bs-sub">${fmtNum(sim.xp)} XP · ${next.n > sim.level ? fmtNum(Math.max(0, next.xp - sim.xp)) + " to next" : "maximum tier"}</div></div>
      </div>
      <div class="company-grid">
        <div class="company-col">
          <div class="card">
            <div class="card-head">${icon("company")}<h3>Datacenter</h3><span class="head-right">HALL 01 · NEXUS</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("power")}</span><span class="kv-label">POWER</span><div class="meter ${powerRatio >= 1 ? "over" : ""}"><i style="width:${clamp(powerRatio * 100, 0, 100)}%;background:linear-gradient(90deg,#b98322,#f2c055)"></i></div><span class="kv-value ${powerRatio >= 0.95 ? "warn" : ""}">${fmtKW(s.powerUse)} / ${fmtKW(s.powerCap)}</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("cooling")}</span><span class="kv-label">COOLING</span><div class="meter"><i style="width:${clamp(coolRatio * 100, 0, 100)}%;background:linear-gradient(90deg,#2b93a8,#5fe1f5)"></i></div><span class="kv-value ${coolRatio >= 0.95 ? "warn" : ""}">${fmtKW(s.coolUse.air + s.coolUse.liquid)} / ${fmtKW(s.coolCap.air + s.coolCap.liquid)}</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("network")}</span><span class="kv-label">NETWORK</span><span class="kv-value">${s.portUse} / ${s.portCap} ports</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("temp")}</span><span class="kv-label">HALL TEMP</span><span class="kv-value ${sim.temp > 40 ? "crit" : ""}">${sim.temp.toFixed(1)} °C</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("compute")}</span><span class="kv-label">LOCATION</span><span class="kv-value">Nexus Campus · Hall 01</span></div>
          </div>
          <div class="card">
            <div class="card-head">${icon("projects")}<h3>Level ${sim.level} · ${esc(lvl.name)}</h3><span class="head-right">${fmtNum(sim.xp)} XP</span></div>
            <div class="xp-bar-big">
              <div class="meter"><i style="width:${(sim.xpProgress() * 100).toFixed(1)}%"></i></div>
              <div class="xp-bar-labels"><span>${esc(lvl.name)}</span><span>${next.n > sim.level ? `${fmtNum(next.xp - sim.xp)} XP → ${esc(next.name)}` : "MAX LEVEL"}</span></div>
            </div>
            <div class="roadmap">${roadmap}</div>
            <div class="info-strip">${icon("info")}<p><b>Raise rounds.</b> XP comes from building, revenue and completed projects. Each level unlocks new hardware and pays a cash bonus.</p></div>
          </div>
        </div>
        <div class="company-col">
          <div class="card">
            <div class="card-head">${icon("cash")}<h3>Finance</h3><span class="head-right">THIS MINUTE</span></div>
            <div class="finance-rows">
              <div class="fin-row"><span>Compute revenue</span><b class="pos">+${fmtMoney(s.income)}</b></div>
              <div class="fin-row"><span>Generator fuel</span><b class="neg">−${fmtMoney(s.fuel)}</b></div>
              <div class="fin-row"><span>Project payouts</span><b>on completion</b></div>
              <div class="fin-row total"><span>Net</span><b>${s.net >= 0 ? "+" : "−"}${fmtMoney(Math.abs(s.net))}</b></div>
            </div>
            <div class="finance-rows" style="margin-top:8px">
              <div class="fin-row"><span>Book value of hardware</span><b>${fmtMoney(s.assetValue)}</b></div>
              <div class="fin-row"><span>Completed projects</span><b>${sim.completedContracts}</b></div>
              <div class="fin-row"><span>Project payout bonus</span><b class="pos">+${Math.round(sim.bonusProject() * 100)}%</b></div>
            </div>
          </div>
          <div class="card">
            <div class="card-head">${icon("check")}<h3>Objective</h3><span class="head-right">${Math.min(sim.objectiveIndex + 1, OBJECTIVES.length)} / ${OBJECTIVES.length}</span></div>
            ${obj ? `<div style="font-family:var(--display);font-size:15px;margin-bottom:4px">${esc(obj.title)}</div>
              <p style="margin:0 0 10px;font-size:9.5px;line-height:1.55;color:var(--muted)">${esc(obj.text)}</p>
              <div class="ap-progress"><div class="meter"><i style="width:${clamp(ocur / otarget * 100, 0, 100)}%;background:var(--amber)"></i></div></div>
              <div class="ap-labels" style="margin-top:5px"><span>${ocur} / ${otarget}</span><span>+${fmtMoney(obj.reward)}</span></div>` : `<div class="project-empty" style="padding:18px">${icon("check")} Every objective complete. Build your own storyline.</div>`}
            <div class="menu-options">
              <button class="btn ghost" data-reset="1">RESET COMPANY</button>
              <button class="btn ghost" data-company="1">REFRESH</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  renderProjects() {
    const sim = this.sim;
    const d = this.dom;
    d.modalIcon.innerHTML = icon("projects");
    d.modalTitle.textContent = "Projects";
    d.modalSub.textContent = "Where your training output goes";
    d.modalMeta.innerHTML = `<div class="money-pill"><span class="coin">$</span><b>${fmtMoney(sim.cash)}</b></div>`;
    const c = sim.contract;
    const active = c ? this.activeProjectHtml(c) : `
      <div class="active-project">
        <div class="ap-client">NO ACTIVE PROJECT</div>
        <h3>Select a contract</h3>
        <p class="ap-hint">Accept an open contract, then switch racks to <b>Training</b> in the inspector. Training racks feed the project automatically.</p>
        <div class="project-empty" style="border:0;padding:18px 0 8px">${icon("projects")} The board is open. Pick one.</div>
        <button class="btn ghost" data-gobuild="1" style="width:100%;margin-top:8px">GO TO COMPUTE</button>
      </div>`;

    const offers = sim.offers.map((o) => {
      const eta = this.etaFor(o.tokens);
      return `<div class="offer">
        <div class="of-top">
          <div>
            <div class="of-client">${esc(o.client)}</div>
            <h4>${esc(o.name)}</h4>
            <div class="of-kind">${esc(o.kind)}</div>
            <div class="of-variant">${esc(o.variant)} · ${fmtNum(o.tokens)} tokens</div>
          </div>
          <span class="tier-chip">LV ${o.level}</span>
        </div>
        <div class="of-reward">+${fmtMoney(Math.round(o.reward * (1 + sim.bonusProject())))}</div>
        <div class="of-tokens"><span>payout · ${fmtNum(o.xp)} XP</span><span>${eta}</span></div>
        <button class="btn ${c ? "ghost" : "blue"}" data-accept="${o.id}" ${c ? "disabled" : ""}>${c ? "PROJECT RUNNING" : "ACCEPT PROJECT"}</button>
      </div>`;
    }).join("");

    d.modalBody.innerHTML = `
      <div class="projects-wrap">
        <div>
          <div class="card-head" style="margin-bottom:9px">${icon("projects")}<h3>Open contracts</h3><span class="head-right">${sim.offers.length} OFFERS · LV ${sim.level}</span></div>
          <div class="offer-grid">${offers || `<div class="project-empty">${icon("projects")} No offers on the board. Complete a project to refresh.</div>`}</div>
          <div class="info-strip">${icon("info")}<p><b>How training works.</b> Each rack can run in Cloud mode for revenue or Training mode for project tokens. Training pays less cash but the payout at the end is much larger.</p></div>
          <div class="info-strip">${icon("storage")}<p><b>Vault bonus.</b> Storage arrays add ${Math.round(sim.bonusProject() * 100)}% to project payouts. The bonus applies when a project ships.</p></div>
        </div>
        <div>${active}</div>
      </div>`;
  }

  activeProjectHtml(c) {
    const sim = this.sim;
    const pct = clamp(c.progress / c.tokens, 0, 1);
    const payout = Math.round(c.reward * (1 + sim.bonusProject()));
    const eta = sim.contractEta();
    return `<div class="active-project">
      <div class="ap-client">IN DEVELOPMENT · ${esc(c.client)}</div>
      <h3>${esc(c.name)}</h3>
      <div class="of-kind" style="color:var(--muted);font-size:9px">${esc(c.kind)} · ${esc(c.variant)}</div>
      <div class="ap-progress">
        <div class="meter violet"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
        <div class="ap-labels" style="margin-top:7px"><span>${fmtNum(c.progress)} / ${fmtNum(c.tokens)} tokens</span><span>${(pct * 100).toFixed(0)}%</span></div>
      </div>
      <div class="ap-numbers">
        <div><span>ETA</span><b>${fmtTime(eta)}</b></div>
        <div><span>PAYOUT</span><b style="color:var(--green)">+${fmtMoney(payout)}</b></div>
        <div><span>TRAINING RATE</span><b>${fmtNum(sim.stats.trainingRate)} tok/s</b></div>
        <div><span>TRAINING RACKS</span><b>${sim.stats.trainingRacks}</b></div>
      </div>
      <p class="ap-hint">${sim.stats.trainingRate > 0.1 ? "Tokens are flowing. Keep the racks cool to hold the rate." : "No training output. Open a rack and set its workload to Training."}</p>
      <div class="action-row">
        <button class="btn ghost" data-gobuild="1" style="flex:1">RACKS</button>
        <button class="btn ghost danger" data-abandon="1" style="flex:1">ABANDON</button>
      </div>
    </div>`;
  }

  etaFor(tokens) {
    const r = this.sim.stats.trainingRate;
    if (r < 0.1) return "no training";
    return "~" + fmtTime(tokens / r);
  }

  renderCodex() {
    const sim = this.sim;
    const d = this.dom;
    d.modalIcon.innerHTML = icon("codex");
    d.modalTitle.textContent = "Codex";
    d.modalSub.textContent = "How the hall works — and what to build next";
    d.modalMeta.innerHTML = `<span class="tier-chip">${ITEM_LIST.length} MODULES</span>`;
    const cats = CATEGORIES.map((c) => {
      const items = ITEM_LIST.filter((i) => i.cat === c.id);
      const rows = items.map((it) => `
        <div class="codex-item ${sim.level < it.level ? "locked" : ""}">
          <div class="ci-top"><b>${esc(it.name)}</b><span class="ci-lvl">${sim.level < it.level ? "LV " + it.level : esc(it.sub)}</span></div>
          <p>${esc(it.desc)}</p>
          <p style="color:#536a7e;font-family:var(--mono);font-size:7.5px;margin-top:4px">${esc(statLine(it))}</p>
        </div>`).join("");
      return `<div class="codex-cat">
        <div class="codex-cat-head"><span style="color:${c.accent}">${icon(CAT_ICON[c.id])}</span><h4>${c.label}</h4><span>${items.length} ITEMS</span></div>
        ${rows}
      </div>`;
    }).join("");

    d.modalBody.innerHTML = `
      <div class="info-strip" style="margin:0 0 12px">${icon("info")}<p><b>The loop.</b> Generation → power coverage → cooling coverage → network ports → racks → tokens → projects → cash → bigger racks. Capacity is shared across the hall; cable coverage is local.</p></div>
      <div class="codex-grid">${cats}</div>
      <div style="margin-top:12px" class="card">
        <div class="card-head">${icon("build")}<h3>Field manual</h3><span class="head-right">CONTROLS</span></div>
        <div class="controls-grid">
          <div><span>Walk the hall</span><kbd>W A S D</kbd></div>
          <div><span>Sprint</span><kbd>SHIFT</kbd></div>
          <div><span>Inspect / repair</span><kbd>E</kbd></div>
          <div><span>Build catalog</span><kbd>B</kbd></div>
          <div><span>Rotate module</span><kbd>R</kbd></div>
          <div><span>Projects</span><kbd>P</kbd></div>
          <div><span>Company</span><kbd>O</kbd></div>
          <div><span>Free the cursor</span><kbd>ESC</kbd></div>
        </div>
      </div>`;
  }

  renderResetConfirm() {
    const d = this.dom;
    d.modalIcon.innerHTML = icon("warning");
    d.modalTitle.textContent = "Reset company";
    d.modalSub.textContent = "This cannot be undone";
    d.modalMeta.innerHTML = "";
    d.modalBody.innerHTML = `
      <div class="card" style="border-color:rgba(255,95,84,.3);max-width:620px">
        <div class="card-head">${icon("warning")}<h3>Erase this hall?</h3><span class="head-right" style="color:var(--red)">DESTRUCTIVE</span></div>
        <p style="font-size:11px;line-height:1.7;color:var(--muted);margin:0 0 16px">
          Every rack, generator, cooler, project and milestone in Hall 01 will be deleted.
          Your save is removed from this browser. The hall goes back to an empty shell and
          you start again with $45,000.
        </p>
        <div class="action-row">
          <button class="btn ghost" data-reset-no="1" style="flex:1">KEEP MY COMPANY</button>
          <button class="btn ghost danger" data-reset-yes="1" style="flex:1">YES, ERASE THE HALL</button>
        </div>
      </div>`;
  }

  /* ── pause & misc ─────────────────────────────────────────── */
  showPause() {
    this.dom.pause.classList.remove("hidden");
    this.dom.pauseSaveState.textContent = "Auto-save on";
    document.body.classList.add("ui-open");
  }

  hidePause() {
    this.dom.pause.classList.add("hidden");
    if (!this.isBlocking()) document.body.classList.remove("ui-open");
  }

  isPausedScreen() {
    return !this.dom.pause.classList.contains("hidden");
  }

  isBlocking() {
    return !this.dom.buildDrawer.classList.contains("hidden")
      || !this.dom.rackDrawer.classList.contains("hidden")
      || !this.dom.backdrop.classList.contains("hidden")
      || !this.dom.pause.classList.contains("hidden");
  }

  isBuildOpen() { return !this.dom.buildDrawer.classList.contains("hidden"); }
  isRackOpen() { return !this.dom.rackDrawer.classList.contains("hidden"); }
  isModalOpen() { return !this.dom.backdrop.classList.contains("hidden"); }

  closeAllPanels() {
    this.dom.buildDrawer.classList.add("hidden");
    this.dom.rackDrawer.classList.add("hidden");
    this.dom.backdrop.classList.add("hidden");
    this.dom.pause.classList.add("hidden");
    this.rackUid = null;
    this.modalKind = null;
    this.setArmed(null);
    if (!this.isBlocking()) document.body.classList.remove("ui-open");
  }

  setSpeedLabel(speed) {
    this.dom.speedBtn.textContent = speed + "×";
  }

  setMuted(muted) {
    this.muted = muted;
    this.dom.soundBtn.innerHTML = icon(muted ? "mute" : "sound");
    this.dom.soundBtn.classList.toggle("muted", muted);
  }

  setClickToPlay(show) {
    this.dom.clickToPlay.classList.toggle("hidden", !show);
  }

  setBuildBudget() {
    this.dom.buildBudget.textContent = fmtMoney(this.sim.cash);
  }

  updateNav() {
    // reserved for nav active states
  }
}

function svgWrench() {
  return `<svg class="icon" viewBox="0 0 24 24"><path d="M14.5 3.5a4.5 4.5 0 0 0-5.7 5.7l-5 5a2.1 2.1 0 0 0 3 3l5-5a4.5 4.5 0 0 0 5.7-5.7l-2.8 2.8-2.3-2.3z"/></svg>`;
}
