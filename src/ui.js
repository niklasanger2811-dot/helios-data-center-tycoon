import {
  ITEMS, ITEM_LIST, CATEGORIES, OBJECTIVES, LEVELS, levelForXp, statLine,
  SITES, siteById, COMPONENT_LIST,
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
      sandboxBtn: $("#btn-sandbox"),
      sandboxSetup: $("#sandbox-setup"),
      sandboxStart: $("#sandbox-start"),
      sandboxCancel: $("#sandbox-cancel"),
      sandboxContinue: $("#sandbox-continue"),
      sandboxSaveRow: $("#sandbox-save-row"),
      sbCash: $("#sb-cash"),
      sbSite: $("#sb-site"),
      sbAll: $("#sb-all"),
      sbFaults: $("#sb-faults"),
      sbCosts: $("#sb-costs"),
      sbAuto: $("#sb-auto"),
      hallName: $("#hall-name"),
      hallFacility: $("#hall-facility"),
      hallTag: $("#hall-tag"),
      hintHall: $("#hint-hall"),
      buildKicker: $("#build-kicker"),
      pauseKicker: $("#pause-kicker"),
      startEyebrow: $("#start-eyebrow"),
      startBrand: $("#start-brand"),
      startLocation: $("#start-location"),
      startFloor: $("#start-floor"),
      modeBadge: $("#mode-badge"),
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
      overlaySwitch: $("#overlay-switch"),
      cableNavBtn: $("#cable-nav-btn"),
      cableBar: $("#cable-bar"),
      cableReadout: $("#cable-readout"),
      cablePick: $("#cable-pick"),
      cableCancel: $("#cable-cancel"),
    };
    this.sitePending = null;
  }

  bind() {
    const d = this.dom;
    d.enter.addEventListener("click", () => this.actions.startGame(false));
    d.continueBtn.addEventListener("click", () => this.actions.startGame(true));
    d.sandboxBtn.addEventListener("click", () => this.openSandboxSetup());
    d.sandboxCancel.addEventListener("click", () => this.closeSandboxSetup());
    d.sandboxStart.addEventListener("click", () => {
      const cfg = {
        startCash: d.sbCash.value,
        siteId: d.sbSite.value,
        allUnlocked: d.sbAll.checked,
        noFaults: d.sbFaults.checked,
        noFuel: d.sbCosts.checked,
        noCosts: d.sbCosts.checked,
        autoCable: d.sbAuto.checked,
      };
      this.actions.startSandbox(cfg);
    });
    d.sandboxContinue.addEventListener("click", () => this.actions.continueSandbox());
    d.overlaySwitch.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-overlay]");
      if (btn) this.actions.setOverlay(btn.dataset.overlay);
    });
    d.cableNavBtn.addEventListener("click", () => this.actions.toggleCable());
    d.cableCancel.addEventListener("click", () => this.actions.toggleCable());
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
      const bladeBtn = e.target.closest("[data-blade]");
      if (bladeBtn) {
        if (bladeBtn.dataset.blade === "add") this.actions.addBlade(this.rackUid);
        else this.actions.removeBlade(this.rackUid);
        return;
      }
      const compBtn = e.target.closest("[data-comp]");
      if (compBtn) {
        if (compBtn.dataset.compAct === "add") this.actions.addComponent(this.rackUid, compBtn.dataset.comp);
        else this.actions.removeComponent(this.rackUid, compBtn.dataset.comp);
        return;
      }
      const cutBtn = e.target.closest("[data-cut]");
      if (cutBtn) { this.actions.cutCable(cutBtn.dataset.cut); return; }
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
      const goSites = e.target.closest("[data-sites]");
      if (goSites) { this.modalKind = "sites"; this.sitePending = null; this.renderModal(); return; }
      const sitePick = e.target.closest("[data-site]");
      if (sitePick) { this.sitePending = sitePick.dataset.site; this.renderSites(); return; }
      const siteYes = e.target.closest("[data-site-yes]");
      if (siteYes) { const id = this.sitePending; this.sitePending = null; this.actions.relocateSite(id); return; }
      const siteNo = e.target.closest("[data-site-no]");
      if (siteNo) { this.sitePending = null; this.renderSites(); return; }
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
    this.closeSandboxSetup();
    this.dom.start.classList.remove("hidden");
    this.dom.hud.classList.add("hidden");
    this.setCableMode(false, null);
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

  /* ── sandbox setup ───────────────────────────────────────── */
  openSandboxSetup() {
    const d = this.dom;
    if (!d.sbSite.options.length) {
      d.sbSite.innerHTML = SITES.map((s) => `<option value="${s.id}">${esc(s.name)} · ${s.tag}</option>`).join("");
    }
    d.sbSite.value = "industrial";
    d.sandboxSaveRow.classList.toggle("hidden", !this.sim.hasSandboxSave());
    d.sandboxSetup.classList.remove("hidden");
  }

  closeSandboxSetup() {
    this.dom?.sandboxSetup?.classList.add("hidden");
  }

  isSandboxSetupOpen() {
    return !this.dom.sandboxSetup.classList.contains("hidden");
  }

  updateSite(site) {
    if (!site) return;
    const d = this.dom;
    if (d.hallName) d.hallName.textContent = site.hall;
    if (d.hallFacility) d.hallFacility.textContent = site.facility;
    if (d.hallTag) d.hallTag.textContent = site.tag;
    if (d.hintHall) d.hintHall.textContent = `${site.hall} · LIGHTS NOMINAL`;
    if (d.buildKicker) d.buildKicker.textContent = `${site.hall} · INSTALL`;
    if (d.pauseKicker) d.pauseKicker.textContent = `${site.hall} · SESSION`;
    if (d.startEyebrow) d.startEyebrow.textContent = `${site.hall} · ${site.tag}`;
    if (d.startBrand) d.startBrand.textContent = `SYSTEMS · ${site.facility}`;
    if (d.startLocation) d.startLocation.textContent = site.name;
    if (d.startFloor) d.startFloor.textContent = `${site.grid.maxX - site.grid.minX + 1} × ${site.grid.maxZ - site.grid.minZ + 1} m`;
    document.title = `${site.name} · HELIOS Data Center Tycoon`;
  }

  setSandbox(on, config = null) {
    document.body.classList.toggle("sandbox-mode", !!on);
    this.dom.modeBadge.classList.toggle("hidden", !on);
    if (on) {
      const auto = config?.autoCable ? "AUTO CABLE" : "MANUAL CABLE";
      this.dom.modeBadge.textContent = `SANDBOX · ${auto}`;
    }
  }

  setOverlayActive(kind) {
    if (!this.dom.overlaySwitch) return;
    for (const btn of this.dom.overlaySwitch.querySelectorAll("[data-overlay]")) {
      btn.classList.toggle("active", btn.dataset.overlay === kind);
    }
  }

  setCableMode(on, item = null) {
    this.dom.cableBar.classList.toggle("hidden", !on);
    this.dom.cableNavBtn.classList.toggle("active", !!on);
    if (!on) {
      this.dom.cableReadout.textContent = "Aim at a device within 12 m";
      this.dom.cablePick.textContent = "";
      return;
    }
    this.dom.cablePick.textContent = item ? `FROM · ${ITEMS[item.type].name}` : "FROM · —";
  }

  setCableReadout(text) {
    if (this.dom.cableReadout.textContent !== text) this.dom.cableReadout.textContent = text;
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
    const modular = !!d.modular;
    const hasCompute = this.sim.rackHasCompute(item);
    let status = "ONLINE";
    let statusColor = "green";
    if (modular && !hasCompute) { status = "EMPTY"; statusColor = "amber"; }
    else if (item.fault) { status = "FAULT"; statusColor = "red"; }
    else if (item.noPower) { status = "NO POWER"; statusColor = "red"; }
    else if (item.netShort) { status = "NET PORTS FULL"; statusColor = "red"; }
    else if (item.noNet) { status = "NO NETWORK"; statusColor = "red"; }
    else if (item.noCool) { status = "NO COOLING"; statusColor = "red"; }
    else if (item.hot) { status = "THERMAL"; statusColor = "red"; }
    else if (d.cat === "compute" && hasCompute && item.health < 0.35) { status = "SERVICE DUE"; statusColor = "amber"; }
    else if (d.cat === "compute" && hasCompute && !item.online) { status = "OFFLINE"; statusColor = "amber"; }

    const bonus = this.sim.bonusRevenue();
    const dEff = ITEMS[item.type];
    let s1label = "OUTPUT", s1 = "—";
    let s2label = "DRAW", s2 = fmtKW(dEff.power || 0);
    let s3label = "STATUS", s3 = status;
    if (modular) {
      const m = this.sim.modularSpec(item);
      const out = this.sim.rackOutput(item);
      const train = item.mode === "train";
      s1label = train ? "TRAINING" : "OUTPUT";
      s1 = hasCompute
        ? (train ? `${fmtNum(out.trainTokens)} tok/s` : `${fmtNum(out.tokens)} tok/s`)
        : "EMPTY CHASSIS";
      s2label = "INTERNAL";
      s2 = `${m.portsUsed}/${m.ports} ports · ${fmtKW(m.powerCap)} PSU`;
      s3label = "STATUS";
    } else if (dEff.cat === "compute" && dEff.tokens) {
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
    const sig = `${item.uid}|${status}|${item.mode}|${item.health < 0.35}|${item.components?.length || 0}|${item.netShort ? 1 : 0}|${item.powerShort ? 1 : 0}`;
    if (sig === this.hoverSig) { el.classList.remove("hidden"); return; }
    this.hoverSig = sig;
        const tier = dEff.modular ? "MODULAR" : dEff.tier ? "T" + dEff.tier : (dEff.cat === "compute" ? "STORAGE" : dEff.cat.toUpperCase());
    const statusClass = (s3label === "STATUS" || s3label === "MODE") ? statusColor : "";
    el.innerHTML = `
      <div class="hc-top"><span class="hc-name">${esc(dEff.name)}</span><span class="hc-tier">${esc(tier)}</span></div>
      <div class="hc-sub">${esc(dEff.chip || dEff.sub)}</div>
      <div class="hc-stats">
        <div><span>${s1label}</span><b>${esc(String(s1))}</b></div>
        <div><span>${s2label}</span><b>${esc(String(s2))}</b></div>
        <div><span>${s3label}</span><b class="${statusClass}">${esc(String(s3))}</b></div>
      </div>
      ${item.fault ? `<div class="hc-warn">${icon("warning")} Faulted · press E to repair</div>` :
        (modular && !hasCompute) ? `<div class="hc-warn">${icon("build")} Empty · press E to build</div>` :
        (item.health !== undefined && dEff.cat === "compute" && hasCompute && item.health < 0.35) ? `<div class="hc-warn">${icon("warning")} Service due · press E</div>` :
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
    if (it.modular) return `<span class="kw-chip">42U BUILD</span><span class="cool-chip">AIR · MODULAR</span>`;
    if (it.cat === "compute" && it.tokens) return `<span class="kw-chip">${fmtKW(it.power)}</span><span class="cool-chip">${it.cooling === "liquid" ? "LIQUID" : "AIR"}</span>`;
    if (it.node === "power") return `<span class="kw-chip">${it.ports} OUTLETS</span>`;
    if (it.node === "liquid") return `<span class="cool-chip">${it.ports} PORTS · LIQUID</span>`;
    if (it.node === "net") return `<span class="tier-chip">${it.ports} PORTS</span>`;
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
    this.dom.rackBody.scrollTop = 0;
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
      if (now - this.lastRackRender > 900) {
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
    const keepScroll = dom.rackBody.scrollTop;
    dom.rackKicker.textContent = `${d.cat.toUpperCase()} · ${d.sub}`;
    dom.rackTitle.textContent = d.name;
    dom.rackTier.textContent = d.modular ? "MODULAR · 42U" : d.tier ? "TIER " + d.tier : d.cat === "compute" ? "STORAGE" : d.cat.toUpperCase();
    const thumb = this.thumbs[item.type];
    if (thumb) { dom.rackImage.src = thumb; dom.rackImage.style.display = ""; }
    else { dom.rackImage.style.display = "none"; }

    const isModular = !!d.modular;
    const spec = isModular ? this.sim.modularSpec(item) : null;
    const hasCompute = isModular ? spec.nodes > 0 : !!d.tokens;
    let status = "ONLINE", statusCls = "";
    if (isModular && !hasCompute) { status = "EMPTY CHASSIS"; statusCls = "warn"; }
    else if (item.fault) { status = "FAULT"; statusCls = "offline"; }
    else if (item.noPower) { status = "NO POWER"; statusCls = "offline"; }
    else if (item.netShort) { status = "NET PORTS FULL"; statusCls = "offline"; }
    else if (item.noNet) { status = "NO NETWORK"; statusCls = "offline"; }
    else if (item.noCool) { status = "NO COOLING"; statusCls = "offline"; }
    else if (item.hot) { status = "THERMAL SHUTDOWN"; statusCls = "offline"; }
    else if (isModular && item.powerShort) { status = "PSU LIMIT"; statusCls = "warn"; }
    else if (d.cat === "compute" && hasCompute && !item.online) { status = "THROTTLED"; statusCls = "warn"; }
    else if (d.cat === "compute" && hasCompute && item.health < 0.35) { status = "SERVICE DUE"; statusCls = "warn"; }
    dom.rackStatus.textContent = status;
    dom.rackStatus.className = "rack-status " + statusCls;

    const bonus = this.sim.bonusRevenue();
    const projBonus = this.sim.bonusProject();
    const healthPct = item.health != null ? Math.round(item.health * 100) : 100;
    const isRack = d.cat === "compute" && (!!d.tokens || isModular);
    const isStorage = d.cat === "compute" && !d.tokens && !isModular;
    const isFacility = ["power", "cooling", "network", "facility"].includes(d.cat);
    const chips = [
      d.modular ? `<span class="rack-chip accent">42U MODULAR</span>` : d.tier ? `<span class="rack-chip accent">TIER ${d.tier}</span>` : "",
      d.cooling ? `<span class="rack-chip">${d.cooling === "liquid" ? "LIQUID COOLED" : "AIR COOLED"}</span>` : "",
      isModular ? `<span class="rack-chip">${spec.nodes} NODES · ${spec.u}U</span>` : d.chip ? `<span class="rack-chip">${esc(d.chip)}</span>` : "",
      item.online && hasCompute ? `<span class="rack-chip live">● LINKED</span>` : "",
      `<span class="rack-chip">GRID ${item.x}, ${item.z}</span>`,
    ].join("");

    let body = `<div class="rack-chip-line">${chips}</div><p class="rack-desc">${esc(d.desc)}</p>`;

    if (isRack) {
      const train = item.mode === "train";
      const healthFactor = clamp(0.55 + item.health * 0.45, 0, 1);
      const bladeMax = this.sim.maxBlades(item);
      const bladeCount = item.blades || 0;
      const bladeCost = this.sim.bladeCost(item);
      const out = this.sim.rackOutput(item);
      const psuFactor = isModular ? spec.powerRatio : 1;
      const factor = item.online ? healthFactor * this.sim.stats.throttle * (isModular ? psuFactor : this.sim.bladeFactor(item)) : 0;
      const cash = (train ? out.trainCash : out.cash) * (1 + bonus) * factor;
      const toks = out.tokens * factor;
      const trainRate = out.trainTokens * factor;
      body += `
        <div class="stat-grid">
          <div class="stat"><span>${train ? "TRAINING OUTPUT" : "EST. REVENUE"}</span><b class="${factor > 0 ? "green" : "red"}">${hasCompute ? (train ? fmtNum(trainRate) + " tok/s" : fmtMoney(cash) + "/min") : "—"}</b></div>
          <div class="stat"><span>TOKENS PRODUCED</span><b class="cyan">${hasCompute ? fmtNum(toks) + "/s" : "—"}</b></div>
          <div class="stat"><span>POWER DRAW</span><b>${fmtKW(this.sim.effPower(item))}${isModular ? ` / ${fmtKW(spec.powerCap)} PSU` : ""}</b></div>
          <div class="stat"><span>HEAT LOAD</span><b class="amber">${fmtKW(this.sim.effHeat(item))}${isModular && spec.heatCut > 0 ? ` · −${Math.round(spec.heatCut * 100)}%` : ""}</b></div>
          <div class="stat"><span>NETWORK</span><b>${isModular ? `${spec.portsUsed}/${spec.ports} internal` : `${d.ports} port${d.ports > 1 ? "s" : ""}`}</b></div>
          <div class="stat"><span>PROJECT BONUS</span><b>${projBonus > 0 ? "+" + Math.round(projBonus * 100) + "%" : "—"}</b></div>
        </div>
        ${hasCompute ? `
        <div class="rack-section">
          <div class="section-title"><span>WORKLOAD MODE</span><span>${train ? "PROJECT FEED" : "CUSTOMER INFERENCE"}</span></div>
          <div class="mode-select">
            <button class="mode-btn ${!train ? "active" : ""}" data-mode="cloud">
              <b>${icon("network")} Cloud</b>
              <span>${fmtMoney(out.cash * (1 + bonus))}/min · ${fmtNum(out.tokens)} tok/s</span>
            </button>
            <button class="mode-btn ${train ? "active" : ""}" data-mode="train">
              <b>${icon("projects")} Training</b>
              <span>${fmtNum(out.trainTokens)} tok/s · ${fmtMoney(out.trainCash)}/min</span>
            </button>
          </div>
          ${train && !this.sim.contract ? `<div class="rack-notice">${icon("warning")} Training output is idle. Accept a project to put it to work.</div>` : ""}
          ${train && this.sim.contract ? `<div class="rack-notice ok">${icon("projects")} Feeding <b>&nbsp;${esc(this.sim.contract.name)}&nbsp;</b> · ${this.sim.contractEta() < Infinity ? fmtTime(this.sim.contractEta()) + " remaining" : "waiting for another rack"}</div>` : ""}
        </div>` : `
        <div class="rack-section">
          <div class="rack-notice">${icon("build")} Empty 42U chassis. Add a compute node below, then cable the rack. A fabric card raises the internal port count.</div>
        </div>`}
        <div class="rack-section">
          <div class="section-title"><span>CONDITION</span><span>${healthPct}%</span></div>
          <div class="wear-row"><div class="meter"><i style="width:${healthPct}%;background:${healthPct > 55 ? "linear-gradient(90deg,#2f9568,#61e0a2)" : healthPct > 30 ? "linear-gradient(90deg,#b98322,#f2c055)" : "linear-gradient(90deg,#a33b32,#ff6d5e)"}"></i></div><span>${healthPct > 80 ? "NOMINAL" : healthPct > 45 ? "WORN" : "SERVICE REQUIRED"}</span></div>
          ${item.fault ? `<div class="rack-notice critical">${icon("warning")} Fault logged on this unit. Repair it before it drags the hall down.</div>` : ""}
          ${hasCompute && item.noPower ? `<div class="rack-notice critical">${icon("power")} No power cable. Lay one from a generator, UPS or PDU. Press L.</div>` : ""}
          ${hasCompute && item.netShort ? `<div class="rack-notice critical">${icon("network")} ${spec.portsUsed} compute nodes share only ${spec.ports} internal ports. Add a fabric card.</div>` : ""}
          ${hasCompute && !item.netShort && item.noNet ? `<div class="rack-notice critical">${icon("network")} No network cable. Lay one to a switch or patch panel, or free up ports.</div>` : ""}
          ${hasCompute && item.noCool ? `<div class="rack-notice critical">${icon("cooling")} No ${d.cooling} coolant line. Lay one from a matching cooler or manifold.</div>` : ""}
          ${hasCompute && isModular && item.powerShort ? `<div class="rack-notice critical">${icon("power")} Internal PSU budget ${fmtKW(spec.powerCap)} for ${fmtKW(spec.power)} draw. Install a PSU or remove a node.</div>` : ""}
          ${hasCompute && this.sim.temp > 40 ? `<div class="rack-notice critical">${icon("temp")} Room at ${this.sim.temp.toFixed(1)} °C. Thermal throttling is active.</div>` : ""}
          ${hasCompute && this.sim.stats.powerRatio < 0.999 ? `<div class="rack-notice critical">${icon("power")} Grid overloaded: ${this.sim.stats.powerRatio * 100 | 0}% power delivered.</div>` : ""}
          ${hasCompute && !item.fault && !item.noPower && !item.noCool && !item.noNet && !item.hot && !item.powerShort && healthPct > 80 && this.sim.temp <= 40 ? `<div class="rack-notice ok">${icon("check")} All services nominal. The rack is earning.</div>` : ""}
        </div>
        ${isModular ? this.renderRackBuilder(item, spec) : `
        <div class="rack-section">
          <div class="section-title"><span>RACK LOADOUT · 42U</span><span>${bladeCount * 2}U USED · ${bladeMax - bladeCount} ${bladeMax - bladeCount === 1 ? "BAY" : "BAYS"} FREE</span></div>
          <div class="loadout-bar"><i style="width:${clamp((bladeCount * 2 / 42) * 100, 0, 100)}%"></i></div>
          <div class="blade-row">
            ${Array.from({ length: bladeMax }, (_, i) => `<span class="blade-slot ${i < bladeCount ? "filled" : ""}">${i < bladeCount ? "●" : "+"}<small>2U</small></span>`).join("")}
          </div>
          <div class="loadout-stats"><span>OUTPUT <b>+${bladeCount * 18}%</b></span><span>DRAW <b>+${bladeCount * 7}%</b></span><span>FREE U <b>${42 - bladeCount * 2}U</b></span></div>
          <div class="action-row">
            <button class="btn ghost" data-blade="add" ${bladeCount >= bladeMax || this.sim.cash < bladeCost ? "disabled" : ""}>${icon("plus")} INSTALL BLADE · ${fmtMoney(bladeCost)}</button>
            <button class="btn ghost" data-blade="remove" ${bladeCount > 0 ? "" : "disabled"}>REMOVE BLADE</button>
          </div>
          <div class="mini-note">Each 2U compute blade adds 18% output and 7% power draw. This chassis holds ${bladeMax}.</div>
        </div>`}`;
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

    // Physical cable ledger for every device.
    const attached = this.sim.cablesFor(item.uid);
    const cableLen = attached.reduce((a, c) => a + (c.len || 0), 0);
    const cableRows = attached.map((c) => {
      const otherUid = c.a === item.uid ? c.b : c.a;
      const other = this.sim.items.find((i) => i.uid === otherUid);
      const info = { power: ["PWR", "power"], net: ["NET", "network"], cool: ["CLT", "cooling"] }[c.kind] || ["CBL", "network"];
      return `<div class="cable-row">
        <span class="cable-kind ${c.kind}">${info[0]}</span>
        <span class="cable-to">${esc(other ? ITEMS[other.type].name : "unknown")}</span>
        <span class="cable-len">${(c.len || 0).toFixed(1)} m</span>
        <button class="cable-cut" data-cut="${c.id}" title="Cut cable">${icon("close")}</button>
      </div>`;
    }).join("");
    body += `<div class="rack-section">
      <div class="section-title"><span>CABLE LEDGER</span><span>${attached.length} LINK${attached.length === 1 ? "" : "S"} · ${cableLen.toFixed(1)} m</span></div>
      ${cableRows || `<div class="rack-notice">${icon("network")} No cables attached. Press L to lay power, network or coolant lines.</div>`}
      <div class="mini-note">Cables are physical. Cut a link here to isolate the device.</div>
    </div>`;

    if (d.id === "workbench") {
      body += `<div class="rack-section"><div class="rack-notice ok">${icon("facility")} Service costs −30%. Unlocks the Mainframe T6 in the build catalog.</div></div>`;
    }
    if (d.id === "botstation") {
      body += `<div class="rack-section"><div class="rack-notice ok">${icon("facility")} The bot repairs faults in ~18 s and services worn racks automatically.</div></div>`;
    }

    dom.rackBody.innerHTML = body;
    dom.rackBody.scrollTop = keepScroll;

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
    const sellValue = this.sim.sellValue(item);
    actions += `<div class="action-row">
      <button class="btn ghost" data-act="service" ${canService && this.sim.cash >= svc ? "" : "disabled"}>${svgWrench()} ${svcLabel} · $${svc.toLocaleString("en-US")}</button>
      <button class="btn ghost danger" data-act="sell">${icon("close")} SELL · +${fmtMoney(sellValue)}</button>
    </div>
    <div class="mini-note">${esc(d.name)} · ${esc(d.chip || d.sub)} · HELIOS SYSTEMS</div>`;
    dom.rackActions.innerHTML = actions;
  }

  renderRackBuilder(item, spec) {
    const d = ITEMS[item.type];
    const counts = {};
    for (const c of COMPONENT_LIST) counts[c.id] = this.sim.componentCount(item, c.id);
    const units = [];
    for (const c of spec.components) for (let i = 0; i < c.u; i++) units.push(c.accent);
    while (units.length < d.u) units.push(null);
    const cards = COMPONENT_LIST.map((c) => {
      const count = counts[c.id] || 0;
      const locked = this.sim.level < c.level && !this.sim.allUnlocked;
      const noU = spec.freeU < c.u;
      const noCash = this.sim.cash < c.price;
      const tags = [];
      if (c.tokens) tags.push(`${fmtNum(c.tokens)} tok/s`, `${fmtMoney(c.cash)}/min`);
      if (c.powerCap) tags.push(`+${fmtKW(c.powerCap)} PSU`);
      if (c.ports) tags.push(`+${c.ports} ports`);
      if (c.outputBonus) tags.push(`+${Math.round(c.outputBonus * 100)}% output`);
      if (c.heatCut) tags.push(`−${Math.round(c.heatCut * 100)}% heat`);
      tags.push(`${fmtKW(c.power)} draw`);
      if (c.heat) tags.push(`${fmtKW(c.heat)} heat`);
      return `<div class="component-card ${locked ? "locked" : ""}" style="--comp:${c.accent}">
        <div class="comp-head">
          <span class="comp-badge">${c.short}</span>
          <div class="comp-name"><b>${esc(c.name)}</b><small>${c.u}U · ${locked ? `LEVEL ${c.level}` : fmtMoney(c.price)}</small></div>
          <span class="comp-qty">×${count}</span>
        </div>
        <p>${esc(c.desc)}</p>
        <div class="comp-tags">${tags.map((t) => `<span>${t}</span>`).join("")}</div>
        <div class="comp-actions">
          <button class="comp-btn" data-comp="${c.id}" data-comp-act="remove" ${count > 0 ? "" : "disabled"} title="Remove one">−</button>
          <button class="comp-btn add" data-comp="${c.id}" data-comp-act="add" ${locked || noU || noCash ? "disabled" : ""}>${icon("plus")} ${locked ? "LOCKED" : noU ? "NO FREE U" : fmtMoney(c.price)}</button>
        </div>
      </div>`;
    }).join("");
    return `<div class="rack-section modular-builder">
      <div class="section-title"><span>RACK BUILDER · ${d.u}U</span><span>${spec.u}U USED · ${spec.freeU}U FREE</span></div>
      <div class="u-map" title="${spec.u}U installed">${units.map((hex) => `<i style="${hex ? `background:${hex};box-shadow:0 0 5px ${hex}55` : ""}"></i>`).join("")}</div>
      <div class="loadout-stats">
        <span>NODES <b>${spec.nodes}</b></span>
        <span>INTERNAL PORTS <b class="${spec.portsUsed > spec.ports ? "red" : ""}">${spec.portsUsed}/${spec.ports}</b></span>
        <span>PSU <b class="${spec.powerRatio < 0.999 ? "amber" : ""}">${fmtKW(spec.powerCap)}</b></span>
      </div>
      <div class="builder-alert ${spec.powerRatio < 0.999 ? "bad" : "ok"}">
        ${icon(spec.powerRatio < 0.999 ? "warning" : "check")} PSU budget ${fmtKW(spec.powerCap)} · draw ${fmtKW(spec.power)} · ${spec.powerRatio < 0.999 ? "rack throttles" : "headroom available"}
      </div>
      <div class="builder-alert ${spec.portsUsed > spec.ports ? "bad" : "ok"}">
        ${icon(spec.portsUsed > spec.ports ? "warning" : "check")} ${spec.portsUsed} compute nodes on ${spec.ports} internal ports · ${spec.portsUsed > spec.ports ? "add a fabric card" : "all linked"}
      </div>
      <div class="component-grid">${cards}</div>
      <div class="mini-note">Every part changes the rack. PSUs set internal power, fabric cards add ports and output (bonus caps at +15%), fan trays cut heat. GPU nodes unlock at level 7.</div>
    </div>`;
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
    else if (kind === "sites") this.renderSites();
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
            <div class="card-head">${icon("company")}<h3>Datacenter</h3><span class="head-right">${esc(sim.site.hall)} · ${esc(sim.site.facility)}</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("power")}</span><span class="kv-label">POWER</span><div class="meter ${powerRatio >= 1 ? "over" : ""}"><i style="width:${clamp(powerRatio * 100, 0, 100)}%;background:linear-gradient(90deg,#b98322,#f2c055)"></i></div><span class="kv-value ${powerRatio >= 0.95 ? "warn" : ""}">${fmtKW(s.powerUse)} / ${fmtKW(s.powerCap)}</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("cooling")}</span><span class="kv-label">COOLING</span><div class="meter"><i style="width:${clamp(coolRatio * 100, 0, 100)}%;background:linear-gradient(90deg,#2b93a8,#5fe1f5)"></i></div><span class="kv-value ${coolRatio >= 0.95 ? "warn" : ""}">${fmtKW(s.coolUse.air + s.coolUse.liquid)} / ${fmtKW(s.coolCap.air + s.coolCap.liquid)}</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("network")}</span><span class="kv-label">NETWORK</span><span class="kv-value">${s.portUse} / ${s.portCap} ports</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("temp")}</span><span class="kv-label">HALL TEMP</span><span class="kv-value ${sim.temp > 40 ? "crit" : ""}">${sim.temp.toFixed(1)} °C</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("compute")}</span><span class="kv-label">SITE</span><span class="kv-value">${esc(sim.site.name)}</span></div>
            <div class="kv-row"><span class="kv-icon">${icon("cash")}</span><span class="kv-label">SITE RENT</span><span class="kv-value">${sim.stats.rent ? fmtMoney(sim.stats.rent) + " /min" : "—"}</span></div>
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
              <div class="fin-row"><span>Site rent</span><b class="neg">−${fmtMoney(s.rent)}</b></div>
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
              <button class="btn ghost" data-sites="1">SITES &amp; MAPS</button>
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
      <div class="info-strip" style="margin:0 0 12px">${icon("info")}<p><b>The loop.</b> Generator → PDU → rack. Cooler → manifold → rack. Switch → patch panel → rack. Every link is a real cable with an endpoint and a length limit. Capacity is still shared across the site.</p></div>
      <div class="info-strip" style="margin:0 0 12px">${icon("facility")}<p><b>Sites.</b> Press <b>G</b> to compare rent, fuel, cooling and contract pay. Moving sells the hardware at 55%; cash, level, XP, projects and owned sites stay.</p></div>
      <div class="codex-grid">${cats}</div>
      <div class="info-strip" style="margin:12px 0 0">${icon("network")}<p><b>Cable rules.</b> Power 28 m · coolant 28 m · network 46 m. A PDU, manifold or patch panel extends the run and adds outlets. Cut a cable in the device inspector; press <b>L</b> to lay one from the crosshair.</p></div>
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
          <div><span>Sites &amp; maps</span><kbd>G</kbd></div>
          <div><span>Lay / cut cables</span><kbd>L</kbd></div>
          <div><span>All cable overlays</span><kbd>1</kbd></div>
          <div><span>Power overlay</span><kbd>2</kbd></div>
          <div><span>Network overlay</span><kbd>3</kbd></div>
          <div><span>Coolant overlay</span><kbd>4</kbd></div>
          <div><span>Free the cursor</span><kbd>ESC</kbd></div>
        </div>
      </div>`;
  }

  renderSites() {
    const sim = this.sim;
    const d = this.dom;
    d.modalIcon.innerHTML = icon("facility");
    d.modalTitle.textContent = "Sites & maps";
    d.modalSub.textContent = "Six halls, six different maps. Pick where the next rack goes.";
    d.modalMeta.innerHTML = `<span class="tier-chip">${sim.unlockedSites.length} / ${SITES.length} SITES</span>`;
    const current = sim.site;
    const refund = sim.items.reduce((a, item) => a + sim.sellValue(item), 0);
    const plan = (site, hot) => {
      const m = site.map;
      const gx0 = m.w / 2 + site.grid.minX, gx1 = m.w / 2 + site.grid.maxX + 1;
      const gz0 = m.d / 2 + site.grid.minZ, gz1 = m.d / 2 + site.grid.maxZ + 1;
      const col = hot ? "#f2b544" : "#5fd8ff";
      let marks = "";
      if (site.id === "industrial") {
        for (let i = 0; i < 4; i++) marks += `<rect x="0.7" y="${m.d * 0.24 + i * m.d * 0.14}" width="1.1" height="${m.d * 0.08}" fill="#7cc6ff" opacity=".55"/>`;
      } else if (site.id === "garage") {
        marks += `<rect x="${m.w * 0.3}" y="${m.d - 1.6}" width="${m.w * 0.4}" height="1.2" fill="#d9b25a" opacity=".5"/>`;
        marks += `<rect x="${m.w * 0.2}" y="0.8" width="${m.w * 0.6}" height="1.4" fill="#8d7a58" opacity=".7"/>`;
      } else if (site.id === "serverroom") {
        marks += `<rect x="3" y="0.8" width="7" height="2" fill="#c8d0d6" opacity=".55"/><rect x="${m.w - 10}" y="0.8" width="7" height="2" fill="#c8d0d6" opacity=".55"/>`;
        marks += `<rect x="${m.w - 1.4}" y="${m.d * 0.3}" width="1" height="${m.d * 0.4}" fill="#7cc6ff" opacity=".55"/>`;
      } else if (site.id === "colo") {
        marks += `<rect x="1.2" y="1.0" width="${m.w - 2.4}" height="2.2" fill="#5fb4ff" opacity=".25"/>`;
        marks += `<rect x="${m.w * 0.32}" y="${m.d - 2.2}" width="${m.w * 0.36}" height="1.6" fill="#d8a22b" opacity=".5"/>`;
        for (let i = 0; i < 3; i++) marks += `<line x1="2" y1="${m.d * 0.35 + i * m.d * 0.15}" x2="${m.w - 2}" y2="${m.d * 0.35 + i * m.d * 0.15}" stroke="#7cc6ff" opacity=".28"/>`;
      } else if (site.id === "campus") {
        for (let i = 0; i < 3; i++) marks += `<rect x="${m.w * 0.14}" y="${m.d * 0.22 + i * m.d * 0.22}" width="${m.w * 0.72}" height="1.1" fill="#ffe3b8" opacity=".4"/>`;
        marks += `<rect x="0.9" y="${m.d * 0.3}" width="1" height="${m.d * 0.4}" fill="#9ad8b0" opacity=".55"/>`;
      } else if (site.id === "highdensity") {
        for (let i = 0; i < 3; i++) marks += `<rect x="${m.w * 0.16 + i * m.w * 0.25}" y="0.9" width="${m.w * 0.16}" height="2" fill="#ff3fae" opacity=".35"/>`;
        marks += `<rect x="${m.w - 1.6}" y="${m.d * 0.35}" width="1" height="${m.d * 0.3}" fill="#ff3fae" opacity=".45"/>`;
      }
      return `<svg viewBox="0 0 ${m.w} ${m.d}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <rect x=".25" y=".25" width="${m.w - 0.5}" height="${m.d - 0.5}" fill="#081018" stroke="rgba(150,180,205,.3)" stroke-width=".18"/>
        ${marks}
        <rect x="${gx0}" y="${gz0}" width="${gx1 - gx0}" height="${gz1 - gz0}" fill="${col}14" stroke="${col}" stroke-width=".2" stroke-dasharray="1.4 1"/>
      </svg>`;
    };
    const cards = SITES.map((site) => {
      const here = site.id === sim.siteId;
      const owned = sim.siteUnlocked(site.id);
      const check = sim.canRelocate(site.id);
      const locked = !owned && sim.level < site.level && !sim.allUnlocked;
      const pending = this.sitePending === site.id;
      const w = site.grid.maxX - site.grid.minX + 1;
      const h = site.grid.maxZ - site.grid.minZ + 1;
      const power = site.fuelMul === 1 ? "standard" : site.fuelMul < 1 ? `−${Math.round((1 - site.fuelMul) * 100)}% fuel` : `+${Math.round((site.fuelMul - 1) * 100)}% fuel`;
      const income = site.incomeMul === 1 ? "standard pay" : site.incomeMul > 1 ? `+${Math.round((site.incomeMul - 1) * 100)}% pay` : `−${Math.round((1 - site.incomeMul) * 100)}% pay`;
      const cool = site.coolMul === 1 ? "standard cooling" : site.coolMul > 1 ? `+${Math.round((site.coolMul - 1) * 100)}% cooling` : `−${Math.round((1 - site.coolMul) * 100)}% cooling`;
      let foot = "";
      if (here) {
        foot = `<span class="site-current-tag">${icon("check")} CURRENT SITE</span>`;
      } else if (locked) {
        foot = `<button class="btn ghost" disabled>${icon("lock")} LEVEL ${site.level} REQUIRED</button>`;
      } else if (pending) {
        foot = `<div class="site-confirm">
          <p>Sell <b>${sim.items.length}</b> installed unit${sim.items.length === 1 ? "" : "s"} for <b>${fmtMoney(refund)}</b> and move? Cash, level and site unlocks stay with the company.</p>
          <div class="action-row">
            <button class="btn ghost danger" data-site-yes="1">YES, MOVE</button>
            <button class="btn ghost" data-site-no="1">KEEP SITE</button>
          </div>
        </div>`;
      } else if (!check.ok) {
        foot = `<button class="btn ghost" disabled>${icon("lock")} ${esc(check.reason)}</button>`;
      } else {
        foot = `<button class="btn ${owned ? "ghost" : "blue"}" data-site="${site.id}">${icon("arrow")} ${owned ? "MOVE · FREE" : "BUY &amp; MOVE · " + fmtMoney(site.price)}</button>`;
      }
      return `<article class="site-card ${here ? "current" : ""} ${pending ? "pending" : ""}">
        <header><span class="site-tag">${esc(site.tag)}</span><span class="site-state">${here ? "ONLINE" : owned ? "OWNED" : locked ? "LOCKED" : "AVAILABLE"}</span></header>
        <h3>${esc(site.name)}</h3>
        <p>${esc(site.note)}</p>
        <div class="site-plan">${plan(site, here || pending)}</div>
        <div class="site-map"><span>MAP · ${esc(site.map.label)}</span><i>${esc(site.map.feature)}</i></div>
        <div class="site-stats">
          <div><span>FLOOR</span><b>${w} × ${h} m</b></div>
          <div><span>RENT</span><b>${fmtMoney(site.rent)} /min</b></div>
          <div><span>ENERGY</span><b>${power}</b></div>
          <div><span>CONTRACTS</span><b>${income}</b></div>
          <div><span>COOLING</span><b>${cool}</b></div>
          <div><span>MOVE COST</span><b>${owned ? "owned" : fmtMoney(site.price)}</b></div>
        </div>
        <footer>${foot}</footer>
      </article>`;
    }).join("");
    d.modalBody.innerHTML = `
      <div class="info-strip" style="margin:0 0 12px">${icon("info")}<p><b>Moving.</b> All racks, generators, cables and coolers at <b>${esc(current.name)}</b> are sold at 55% when you move. Cash, level, XP, projects and owned sites stay with the company.</p></div>
      <div class="site-grid">${cards}</div>`;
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
