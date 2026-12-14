import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { Sim, footprint, SAVE_KEY, CABLE_INFO } from "./sim.js";
import { ITEMS, CATEGORIES, RACK_COMPONENTS } from "./data.js";
import { buildModel, animateModel, rackLabelTexture } from "./models.js";
import { createWorld } from "./world.js";
import { UI } from "./ui.js";
import { Sound } from "./audio.js";
import { generateThumbnails } from "./thumbnails.js";
import { clamp, fmtMoney, fmtNum } from "./util.js";

const CAT_SCORE = { power: 0, cooling: 1, network: 2 };

const SITE_THEMES = {
  industrial: { bg: 0x05090f, fog: 0x060b11, density: 0.0135, exposure: 1.15 },
  garage: { bg: 0x0b0908, fog: 0x0d0a07, density: 0.028, exposure: 0.95 },
  serverroom: { bg: 0x0a1016, fog: 0x0c141b, density: 0.018, exposure: 0.94 },
  colo: { bg: 0x070b11, fog: 0x0a1118, density: 0.0085, exposure: 1.02 },
  campus: { bg: 0x0a0f16, fog: 0x0e1720, density: 0.0085, exposure: 1.02 },
  highdensity: { bg: 0x0b0710, fog: 0x120a1a, density: 0.024, exposure: 1.32 },
};

export class Game {
  constructor() {
    this.started = false;
    this.paused = false;
    this.buildMode = false;
    this.armed = null;
    this.locked = false;
    this.suppressPause = false;
    this.cinematic = true;
    this.keys = new Set();
    this.dragLook = false;
    this.time = 0;
    this.lastHud = 0;
    this.lastHoverCheck = 0;
    this.lastWorldUi = 0;
    this.lastCableSig = "";
    this.lastClickToPlay = false;
    this.hoveredUid = null;
    this.cableMode = false;
    this.cableFrom = null;
    this.overlay = "all";
    this.ghostOrigin = null;
    this.ghostValid = false;
    this.footstepTimer = 0;
    this.bobPhase = 0;
    this.cableSig = "";
    this.rackOpenAt = 0;
    this.saveMeta = "";
    this.mouseClient = { x: innerWidth / 2, y: innerHeight / 2 };
    this.player = { x: 0, z: 11.2, r: 0.34 };
    this.yaw = 0;
    this.pitch = -0.03;
    this.itemMeshes = new Map();
    this.colliders = [];
    this.thumbs = {};
    this.warnMats = {};
  }

  init() {
    this.setupRenderer();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05090f);
    this.scene.fog = new THREE.FogExp2(0x060b11, 0.0135);
    this.camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.08, 90);
    this.camera.rotation.order = "YXZ";
    this.setupEnvironment();
    this.world = createWorld(this.scene);
    this.colliders = [...this.world.colliders];
    this.setupComposer();
    this.sound = new Sound();

    this.sim = new Sim(this.makeHooks());
    this.actions = this.makeActions();
    this.ui = new UI(this.sim, this.actions);

    this.buildHelpers();
    this.world.setBuildBounds(this.sim.bounds);
    this.bindEvents();

    this.ui.updateSite(this.sim.site);
    this.ui.showStart(this.sim.hasSave(), this.getSaveMeta());
    this.updateCinematic(0);
    this.reconcileMeshes();
    this.world.updateDisplay(this.sim.stats);
    this.ui.setMuted(false);

    this.clock = new THREE.Clock();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);

    // Render the real models into catalog stills once the hall is up.
    setTimeout(() => {
      try {
        this.thumbs = generateThumbnails();
        this.ui.setThumbnails(this.thumbs);
      } catch (e) { console.warn("thumbnail pass skipped", e); }
    }, 700);

    setInterval(() => {
      if (this.started && !this.paused) this.sim.save();
    }, 12000);
  }

  setupRenderer() {
    this.canvas = document.getElementById("scene");
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  setupEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = env.texture;
      this.scene.environmentIntensity = 0.44;
      this.envTexture = env.texture;
      pmrem.dispose();
    } catch (e) { console.warn("environment unavailable", e); }
  }

  setupComposer() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.36, 0.55, 0.84);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.setSize(innerWidth, innerHeight);
  }

  makeHooks() {
    return {
      onToast: (msg, type) => this.ui?.toast(msg, type),
      onTopologyChange: () => this.reconcileMeshes(),
      onSiteChange: (site) => this.onSiteChange(site),
      onUpgraded: () => this.reconcileMeshes(),
      onContract: () => { if (this.ui?.isModalOpen()) this.ui.renderModal(); },
      onContractDone: (c) => {
        this.sound.project();
        if (this.ui?.isModalOpen()) this.ui.renderModal();
        if (this.ui?.isRackOpen()) this.ui.renderRack();
      },
      onLevelUp: () => { this.sound.levelUp(); this.ui?.updateHud(); },
      onAlert: () => { this.sound.fault(); },
      onObjective: () => { this.sound.tone(880, 0.25, "triangle", 0.04); },
      onRackChange: () => { if (this.ui?.isRackOpen()) this.ui.renderRack(); },
      onPlaced: () => {},
    };
  }

  makeActions() {
    return {
      startGame: (load) => this.startGame(load),
      startSandbox: (config) => this.startSandbox(config),
      continueSandbox: () => this.startGame(true, "sandbox"),
      openSandboxSetup: () => this.ui.openSandboxSetup(),
      closeSandboxSetup: () => this.ui.closeSandboxSetup(),
      openBuild: (category) => this.openBuild(category),
      closeBuild: () => this.closeBuild(),
      armItem: (id) => this.armItem(id),
      openRack: (uid) => this.openRack(uid),
      closeRack: () => this.closeRack(),
      openPanel: (kind) => this.openPanel(kind),
      closeModal: () => this.closeModal(),
      setMode: (uid, mode) => this.setMode(uid, mode),
      addBlade: (uid) => this.addBlade(uid),
      removeBlade: (uid) => this.removeBlade(uid),
      addComponent: (uid, compId) => this.addComponent(uid, compId),
      removeComponent: (uid, compId) => this.removeComponent(uid, compId),
      cutCable: (id) => this.cutCable(id),
      toggleCable: () => this.toggleCable(),
      setOverlay: (kind) => this.setOverlay(kind),
      relocateSite: (id) => this.relocateSite(id),
      upgrade: (uid) => this.upgradeItem(uid),
      service: (uid) => this.serviceItem(uid),
      sell: (uid) => this.sellItem(uid),
      acceptContract: (id) => this.acceptContract(id),
      abandonContract: () => this.abandonContract(),
      openPause: () => this.openPause(),
      resume: () => this.resume(),
      saveNow: () => this.saveNow(),
      quitToTitle: () => this.quitToTitle(),
      resetGame: () => this.resetGame(),
      cycleSpeed: () => this.cycleSpeed(),
      toggleSound: () => this.toggleSound(),
    };
  }

  /* ── scene helpers ───────────────────────────────────────── */
  buildHelpers() {
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 80;
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.cableGroup = new THREE.Group();
    this.scene.add(this.cableGroup);
    this.cableMats = {
      power: new THREE.MeshBasicMaterial({ color: 0xd7a03a, transparent: true, opacity: 0.42 }),
      net: new THREE.MeshBasicMaterial({ color: 0x4c7fe0, transparent: true, opacity: 0.42 }),
      cool: new THREE.MeshBasicMaterial({ color: 0x4fd8ef, transparent: true, opacity: 0.46 }),
    };

    this.ringsGroup = new THREE.Group();
    this.scene.add(this.ringsGroup);
    this.ghostRingGroup = new THREE.Group();
    this.scene.add(this.ghostRingGroup);

    this.hoverOutline = new THREE.LineLoop(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xf2b544, transparent: true, opacity: 0.9 }),
    );
    this.hoverOutline.visible = false;
    this.hoverOutline.renderOrder = 4;
    this.scene.add(this.hoverOutline);

    this.warnMats = {
      red: new THREE.SpriteMaterial({ map: this.warnTexture(), color: 0xff5f54, transparent: true, depthWrite: false }),
      amber: new THREE.SpriteMaterial({ map: this.warnTexture(), color: 0xf2b544, transparent: true, depthWrite: false }),
    };

    this.ghostRingMesh = null;
    this.ghost = null;
    this.ghostMats = [];
    this.ghostOutline = null;
    this.ghostGlow = null;
  }

  warnTexture() {
    if (this._warnTex) return this._warnTex;
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    const x = c.getContext("2d");
    x.clearRect(0, 0, 96, 96);
    // triangle
    x.beginPath();
    x.moveTo(48, 8); x.lineTo(90, 82); x.lineTo(6, 82); x.closePath();
    x.fillStyle = "rgba(6,10,14,.94)";
    x.fill();
    x.strokeStyle = "#ffffff"; x.lineWidth = 4; x.stroke();
    x.fillStyle = "#ffffff";
    x.font = "800 42px Arial, sans-serif";
    x.textAlign = "center";
    x.fillText("!", 48, 72);
    const t = new THREE.CanvasTexture(c);
    this._warnTex = t;
    return t;
  }

  /* ── item meshes ─────────────────────────────────────────── */
  reconcileMeshes() {
    for (const [uid, mesh] of [...this.itemMeshes]) {
      const item = this.sim.items.find((i) => i.uid === uid);
      if (!item || item.type !== mesh.userData.type) this.removeItemMesh(uid);
    }
    for (const item of this.sim.items) {
      if (!this.itemMeshes.has(item.uid)) this.addItemMesh(item);
    }
    this.rebuildColliders();
    this.updateCables();
    if (this.buildMode) this.buildCoverageRings();
    if (this.hoveredUid && !this.sim.items.some((i) => i.uid === this.hoveredUid)) {
      this.clearHover();
    }
  }

  addItemMesh(item) {
    const group = buildModel(item.type);
    const c = this.sim.centerOf(item);
    group.position.set(c.x, 0, c.z);
    group.rotation.y = (item.rot * Math.PI) / 180;
    group.userData.uid = item.uid;
    group.userData.type = item.type;
    group.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    const bbox = new THREE.Box3().setFromObject(group);
    const y = bbox.max.y + 0.34;
    const sprite = new THREE.Sprite(this.warnMats.red);
    sprite.scale.set(0.3, 0.3, 1);
    sprite.position.set(0, y, 0);
    sprite.visible = false;
    group.add(sprite);
    group.userData.warnSprite = sprite;
    group.userData.warnY = y;

    if (ITEMS[item.type].cat === "compute") {
      const label = new THREE.Sprite(new THREE.SpriteMaterial({
        transparent: true, depthWrite: false, depthTest: true, toneMapped: false, fog: false,
      }));
      label.scale.set(1.45, 0.45, 1);
      label.position.set(0, y + 0.38, 0);
      label.renderOrder = 6;
      label.visible = false;
      label.userData.isRackLabel = true;
      group.add(label);
      group.userData.labelSprite = label;
      group.userData.labelKey = "";
    }
    if (item.type === "modular") this.addComponentLeds(group);
    this.scene.add(group);
    this.itemMeshes.set(item.uid, group);
    this.syncModularMesh(item);
  }

  addComponentLeds(group) {
    const geo = new THREE.BoxGeometry(0.028, 0.013, 0.008);
    const leds = [];
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 3; col++) {
        const mat = new THREE.MeshBasicMaterial({ color: 0x0a141b, toneMapped: false });
        const led = new THREE.Mesh(geo, mat);
        led.position.set(-0.3 + col * 0.052, 0.38 + row * 0.16, 0.456);
        led.castShadow = false;
        led.receiveShadow = false;
        group.add(led);
        leds.push(led);
      }
    }
    group.userData.compLeds = leds;
  }

  syncModularMesh(item) {
    const mesh = this.itemMeshes.get(item.uid);
    const leds = mesh?.userData.compLeds;
    if (!leds) return;
    const comps = item.components || [];
    leds.forEach((led, i) => {
      const c = i < comps.length ? RACK_COMPONENTS[comps[i]] : null;
      led.visible = !!c;
      if (c) led.material.color.set(c.accent);
    });
  }

  removeItemMesh(uid) {
    const mesh = this.itemMeshes.get(uid);
    if (!mesh) return;
    this.scene.remove(mesh);
    mesh.traverse((o) => {
      if (o.isMesh) o.geometry?.dispose();
      if (o.isSprite && o.userData.isRackLabel) {
        o.material?.map?.dispose?.();
        o.material?.dispose?.();
      }
    });
    if (this.hoveredUid === uid) this.clearHover();
    this.itemMeshes.delete(uid);
  }

  clearAllMeshes() {
    for (const uid of [...this.itemMeshes.keys()]) this.removeItemMesh(uid);
    this.itemMeshes.clear();
    this.clearGhost();
    this.updateCables(true);
    this.hoverOutline.visible = false;
  }

  rebuildColliders() {
    this.colliders = [...this.world.colliders];
    for (const item of this.sim.items) {
      const c = this.sim.centerOf(item);
      const [fw, fd] = footprint(item.type, item.rot);
      this.colliders.push({
        minX: c.x - fw / 2 + 0.02, maxX: c.x + fw / 2 - 0.02,
        minZ: c.z - fd / 2 + 0.02, maxZ: c.z + fd / 2 - 0.02,
      });
    }
  }

  updateCables(force = false) {
    const sig = this.sim.cables.map((c) => `${c.id}:${c.a}>${c.b}:${c.kind}:${c.len}`).join("|");
    if (!force && sig === this.cableSig) return;
    this.cableSig = sig;
    for (const child of [...this.cableGroup.children]) {
      this.cableGroup.remove(child);
      child.geometry?.dispose();
    }
    const byUid = new Map(this.sim.items.map((i) => [i.uid, i]));
    for (const cable of this.sim.cables) {
      const a = byUid.get(cable.a);
      const b = byUid.get(cable.b);
      if (!a || !b) continue;
      const ca = this.sim.centerOf(a);
      const cb = this.sim.centerOf(b);
      const y = cable.kind === "power" ? 0.032 : cable.kind === "cool" ? 0.058 : 0.045;
      // L-shaped service route along the raised floor. Offset each cable a
      // little so parallel runs stay readable.
      let h = 0;
      for (let i = 0; i < cable.id.length; i++) h = (h * 31 + cable.id.charCodeAt(i)) % 997;
      const lane = ((h % 5) - 2) * 0.045;
      const midX = ca.x + (cb.x - ca.x) * 0.5 + lane;
      const pts = [
        new THREE.Vector3(ca.x, y, ca.z),
        new THREE.Vector3(midX, y, ca.z),
        new THREE.Vector3(midX, y, cb.z),
        new THREE.Vector3(cb.x, y, cb.z),
      ];
      const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.08);
      const radius = cable.kind === "power" ? 0.025 : cable.kind === "cool" ? 0.028 : 0.017;
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 26, radius, 5, false),
        this.cableMats[cable.kind] || this.cableMats.net,
      );
      tube.castShadow = false;
      tube.renderOrder = 1;
      tube.userData.cableId = cable.id;
      tube.userData.kind = cable.kind;
      this.cableGroup.add(tube);
    }
    this.applyCableOverlay();
  }

  applyCableOverlay() {
    const dim = { power: 0.05, net: 0.05, cool: 0.04 };
    if (this.cableMode) {
      for (const m of Object.values(this.cableMats)) m.opacity = 0.7;
      return;
    }
    const focus = this.overlay;
    for (const [kind, mat] of Object.entries(this.cableMats)) {
      if (focus === "all") mat.opacity = this.buildMode ? 0.8 : 0.46;
      else mat.opacity = focus === kind ? 0.95 : dim[kind];
    }
    const active = focus === "all" ? 0.46 : 0.95;
    if (this.cableGroup) this.cableGroup.visible = true;
    this.ui?.setOverlayActive(focus, active);
  }

  updateCableBrightness() {
    this.applyCableOverlay();
  }

  setOverlay(kind) {
    if (!["all", "power", "net", "cool"].includes(kind)) return;
    this.overlay = kind;
    this.applyCableOverlay();
    this.ui?.setOverlayActive(kind);
    this.ui?.toast(
      kind === "all" ? "Overlay · all services" :
      kind === "power" ? "Overlay · power cables" :
      kind === "net" ? "Overlay · network cables" : "Overlay · coolant lines",
      "info",
    );
    this.sound?.tone(700, 0.04, "sine", 0.02);
  }

  buildCoverageRings() {
    for (const child of [...this.ringsGroup.children]) {
      this.ringsGroup.remove(child);
      child.geometry?.dispose();
      child.material?.dispose?.();
    }
    for (const child of [...this.ghostRingGroup.children]) {
      this.ghostRingGroup.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
    this.ghostRingMesh = null;
    if (!this.buildMode) return;
    for (const item of this.sim.items) {
      const d = ITEMS[item.type];
      if (!d.range || d.range <= 0) continue;
      if (!["power", "cooling", "network"].includes(d.cat)) continue;
      const color = d.cat === "power" ? 0xf2b544 : d.cat === "network" ? 0x5b8cff : 0x4fd8ef;
      const c = this.sim.centerOf(item);
      const fillMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.022, depthWrite: false, side: THREE.DoubleSide });
      const lineMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide });
      const fill = new THREE.Mesh(new THREE.CircleGeometry(d.range, 64), fillMat);
      fill.rotation.x = -Math.PI / 2;
      fill.position.set(c.x, 0.016, c.z);
      const ring = new THREE.Mesh(new THREE.RingGeometry(d.range - 0.05, d.range, 64), lineMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(c.x, 0.018, c.z);
      this.ringsGroup.add(fill, ring);
    }
    // ghost coverage ring, updated every frame
    const ringFill = new THREE.Mesh(
      new THREE.CircleGeometry(1, 64),
      new THREE.MeshBasicMaterial({ color: 0x5ee8a3, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide }),
    );
    ringFill.rotation.x = -Math.PI / 2;
    const ringLine = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0x5ee8a3, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    );
    ringLine.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(ringFill, ringLine);
    g.visible = false;
    this.ghostRingGroup.add(g);
    this.ghostRingMesh = { group: g, fill: ringFill, line: ringLine };
  }

  /* ── game start / stop ───────────────────────────────────── */
  startGame(loadSave, mode = "career", sandboxConfig = null) {
    this.sound.ensure();
    this.sound.startAmbient();
    this.sound.setPaused(false);
    this.clearAllMeshes();
    this.clearGhost();
    this.buildMode = false;
    this.exitCableMode(false);
    document.body.classList.remove("building", "ui-open");
    this.world.buildModeGrid(false);
    this.ui.closeAllPanels();
    this.ui.hidePause();
    this.ui.hideStart();
    this.ui.closeSandboxSetup();
    this.ui.showHud(true);

    if (mode === "sandbox") {
      if (loadSave) {
        const ok = this.sim.load("sandbox");
        if (!ok) {
          this.sim.startSandbox(sandboxConfig || {});
          this.ui.toast("No sandbox save found · a fresh sandbox is open", "warn");
        }
      } else {
        this.sim.startSandbox(sandboxConfig || {});
      }
    } else if (loadSave) {
      this.sim.sandbox = null;
      const ok = this.sim.load("career");
      if (!ok) {
        this.sim.reset();
        this.ui.toast("Save could not be read · new company started", "warn");
      }
    } else {
      this.sim.sandbox = null;
      this.sim.clearSave();
      this.sim.reset();
    }
    this.sim.speed = 1;
    this.ui.setSpeedLabel(1);
    this.started = true;
    this.paused = false;
    this.cinematic = false;
    this.world.loadSite(this.sim.site);
    this.player.x = this.world.spawn.x;
    this.player.z = this.world.spawn.z;
    this.yaw = 0;
    this.pitch = -0.035;
    this.hoveredUid = null;
    this.armed = null;
    this.world.setBuildBounds(this.sim.bounds);
    this.applySiteTheme(this.sim.site);
    this.ui.updateSite(this.sim.site);
    this.ui.setSandbox(!!this.sim.isSandbox, this.sim.sandbox);
    this.ui.setOverlayActive(this.overlay);
    this.reconcileMeshes();
    this.updateCables(true);
    this.buildCoverageRings();
    this.ui.setArmed(null);
    this.ui.updateHud();
    this.world.updateDisplay(this.sim.stats);
    this.ui.toast(loadSave ? `Save loaded · ${this.sim.site.name}` : `Company registered · ${this.sim.site.name}`, "project");
    this.ui.toast("Press B to build · L to lay cables · E to inspect", "info");
    this.suppressPause = false;
    this.lock();
    setTimeout(() => {
      if (this.started && !this.locked) this.ui.setClickToPlay(true);
    }, 380);
    this.saveNow();
  }

  startSandbox(config) {
    this.startGame(false, "sandbox", config);
  }

  applySiteTheme(site) {
    const theme = SITE_THEMES[site?.id] || SITE_THEMES.industrial;
    this.scene.background = new THREE.Color(theme.bg);
    if (this.scene.fog) {
      this.scene.fog.color = new THREE.Color(theme.fog);
      this.scene.fog.density = theme.density;
    }
    this.renderer.toneMappingExposure = theme.exposure;
  }

  onSiteChange(site) {
    this.world.loadSite(site);
    this.player.x = this.world.spawn.x;
    this.player.z = this.world.spawn.z;
    this.yaw = 0;
    this.pitch = -0.035;
    this.world.setBuildBounds(this.sim.bounds);
    this.applySiteTheme(site);
    this.ui.updateSite(site);
    this.ui.setSandbox(!!this.sim.isSandbox, this.sim.sandbox);
    this.rebuildColliders();
    this.updateCables(true);
  }

  relocateSite(id) {
    const res = this.sim.relocate(id);
    if (!res.ok) {
      this.ui.toast(res.reason || "Cannot move this site.", "warn");
      this.sound.error();
      return;
    }
    this.exitCableMode(false);
    this.closeRack();
    this.saveNow();
    this.ui.renderModal();
    this.ui.updateHud();
    this.sound.uiOpen();
  }

  quitToTitle() {
    if (this.started) this.sim.save();
    this.started = false;
    this.paused = true;
    this.suppressPause = true;
    this.exitCableMode(false);
    this.clearBuildState(false);
    this.ui.closeSandboxSetup();
    this.ui.closeAllPanels();
    this.ui.hidePause();
    this.ui.showHud(false);
    this.ui.updateSite(this.sim.site);
    this.ui.showStart(this.sim.hasSave(), this.getSaveMeta());
    this.ui.setClickToPlay(false);
    this.cinematic = true;
    this.sound.setPaused(true);
    if (document.pointerLockElement) document.exitPointerLock();
    this.keys.clear();
  }

  resetGame() {
    const wasSandbox = this.sim.isSandbox;
    if (wasSandbox) {
      const cfg = { ...this.sim.sandbox, startCash: "unlimited" };
      this.sim.startSandbox(cfg);
    } else {
      this.sim.clearSave();
      this.sim.reset();
    }
    this.ui.setSpeedLabel(1);
    this.world.loadSite(this.sim.site);
    this.world.setBuildBounds(this.sim.bounds);
    this.applySiteTheme(this.sim.site);
    this.ui.updateSite(this.sim.site);
    this.ui.setSandbox(!!this.sim.isSandbox, this.sim.sandbox);
    this.clearAllMeshes();
    this.clearBuildState(false);
    this.ui.closeAllPanels();
    this.ui.hidePause();
    this.ui.showHud(true);
    this.ui.hideStart();
    this.started = true;
    this.paused = false;
    this.cinematic = false;
    this.player.x = this.world.spawn.x;
    this.player.z = this.world.spawn.z;
    this.yaw = 0;
    this.pitch = -0.035;
    this.reconcileMeshes();
    this.updateCables(true);
    this.ui.updateHud();
    this.sound.tone(520, 0.2, "triangle", 0.04);
    this.ui.toast("Company reset · empty hall, clean ledger", "warn");
    this.suppressPause = false;
    this.lock();
  }

  saveNow() {
    if (!this.started) return false;
    const ok = this.sim.save();
    if (ok) this.saveMeta = this.getSaveMeta();
    return ok;
  }

  getSaveMeta() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return "";
      const d = JSON.parse(raw);
      if (!d) return "";
      const racks = (d.items || []).filter((i) =>
        ITEMS[i.type]?.tokens > 0 ||
        (ITEMS[i.type]?.modular && (i.components || []).some((id) => RACK_COMPONENTS[id]?.tokens > 0))
      ).reduce((a, i) => a + (ITEMS[i.type].tier === 6 ? 2 : 1), 0);
      return `LV ${d.level || 1} · ${fmtMoney(d.cash || 0)} · ${racks} rack${racks === 1 ? "" : "s"}`;
    } catch { return ""; }
  }

  /* ── pointer lock & pause ────────────────────────────────── */
  lock() {
    if (!this.started) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => this.onLockFail());
    } catch { this.onLockFail(); }
  }

  onLockFail() {
    if (this.started && !this.ui.isBlocking()) this.ui.setClickToPlay(true);
  }

  onPointerLockChange() {
    const was = this.locked;
    this.locked = document.pointerLockElement === this.canvas;
    if (this.locked) {
      this.ui.setClickToPlay(false);
      return;
    }
    if (was && this.started && !this.suppressPause && !this.ui.isBlocking()) {
      this.openPause();
    }
  }

  openPause() {
    if (!this.started || this.ui.isPausedScreen()) return;
    if (this.cableMode) this.exitCableMode(false);
    if (this.buildMode) this.clearBuildState(false);
    if (this.ui.isModalOpen()) this.ui.dom.backdrop.classList.add("hidden");
    if (this.ui.isRackOpen()) this.ui.closeRackDrawer();
    this.ui.closeModal();
    this.paused = true;
    this.suppressPause = true;
    this.ui.showPause();
    this.ui.setPrompt(null);
    this.ui.setHoverUid(null);
    this.ui.setCrosshairHot(false);
    this.sound.setPaused(true);
    this.keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  resume() {
    this.ui.hidePause();
    this.ui.setClickToPlay(false);
    this.paused = false;
    this.suppressPause = false;
    this.sound.setPaused(false);
    this.lock();
  }

  /* ── build mode ──────────────────────────────────────────── */
  suggestedCategory() {
    const obj = this.sim.objective();
    if (!obj) return "compute";
    return { power: "power", cooling: "cooling", network: "network", racks: "compute", online: "compute", scale: "compute" }[obj.id] || "compute";
  }

  openBuild(category = null) {
    if (!this.started) return;
    if (this.cableMode) this.exitCableMode(false);
    if (this.ui.isModalOpen()) this.ui.closeModal();
    if (this.ui.isRackOpen()) this.ui.closeRackDrawer();
    if (this.ui.isPausedScreen()) this.ui.hidePause();
    this.paused = false;
    this.sound.setPaused(false);
    if (category && CATEGORIES.some((c) => c.id === category)) this.ui.buildCat = category;
    else if (!this.buildMode && !this.armed && this.sim.objectiveIndex < 5) this.ui.buildCat = this.suggestedCategory();
    if (!this.buildMode) {
      this.buildMode = true;
      this.suppressPause = true;
      document.body.classList.add("building");
      this.world.buildModeGrid(true);
      this.buildCoverageRings();
      this.updateCableBrightness();
      if (document.pointerLockElement) document.exitPointerLock();
      this.ui.setPrompt(null);
      this.ui.setClickToPlay(false);
      this.clearHover();
    }
    this.ui.openBuildDrawer();
    this.ui.setArmed(this.armed?.type || null);
    this.sound.uiOpen();
  }

  closeBuild() {
    if (!this.buildMode && !this.armed) return;
    this.exitBuild(true);
  }

  clearBuildState(requestLock = false) {
    this.armed = null;
    this.ghostOrigin = null;
    this.clearGhost();
    this.buildMode = false;
    document.body.classList.remove("building");
    this.world.buildModeGrid(false);
    for (const group of [this.ringsGroup, this.ghostRingGroup]) {
      if (!group) continue;
      for (const child of [...group.children]) {
        group.remove(child);
        child.traverse?.((o) => {
          if (o.isMesh) {
            o.geometry?.dispose?.();
            o.material?.dispose?.();
          }
        });
      }
    }
    this.ghostRingMesh = null;
    this.ui.closeBuildDrawer();
    this.ui.setArmed(null);
    this.updateCableBrightness();
    this.suppressPause = false;
    if (requestLock) this.lock();
  }

  exitBuild(requestLock = true) {
    this.clearBuildState(false);
    this.ui.hidePause();
    this.paused = false;
    this.sound.setPaused(false);
    this.sound.uiClose();
    if (requestLock) {
      this.suppressPause = false;
      this.lock();
    }
  }

  armItem(id) {
    if (!this.started) return;
    const reason = this.sim.lockedReason(id);
    if (reason) {
      this.ui.toast(reason, "warn");
      this.sound.error();
      return;
    }
    if (!this.buildMode) this.openBuild();
    const prevRot = this.armed?.type === id ? this.armed.rot : 0;
    this.armed = { type: id, rot: prevRot };
    this.ui.setArmed(id);
    this.createGhost();
    this.ui.collapseBuildDrawer();
    document.body.classList.add("building");
    this.suppressPause = true;
    this.updateGhost(true);
    this.sound.click();
  }

  createGhost() {
    this.clearGhost();
    if (!this.armed) return;
    const def = ITEMS[this.armed.type];
    const group = buildModel(this.armed.type);
    const mats = [];
    const lights = [];
    group.traverse((o) => {
      if (o.isLight) lights.push(o);
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        const assign = (m) => {
          const c = m.clone();
          c.transparent = true;
          c.opacity = 0.16;
          c.depthWrite = false;
          c.userData.baseColor = c.color ? c.color.clone() : null;
          c.userData.baseEmissive = c.emissive ? c.emissive.clone() : null;
          c.userData.baseOpacity = 0.16;
          c.__ghost = true;
          mats.push(c);
          return c;
        };
        if (Array.isArray(o.material)) o.material = o.material.map(assign);
        else o.material = assign(o.material);
      }
    });
    for (const l of lights) l.parent?.remove(l);
    this.ghostMats = mats;
    this.ghost = group;

    const [w, d] = def.size;
    const pts = [
      new THREE.Vector3(-w / 2 - 0.03, 0.12, -d / 2 - 0.03),
      new THREE.Vector3(w / 2 + 0.03, 0.12, -d / 2 - 0.03),
      new THREE.Vector3(w / 2 + 0.03, 0.12, d / 2 + 0.03),
      new THREE.Vector3(-w / 2 - 0.03, 0.12, d / 2 + 0.03),
    ];
    const outline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x5ee8a3, transparent: true, opacity: 0.95 }),
    );
    this.ghost.add(outline);
    this.ghostOutline = outline;

    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.15, d * 1.15),
      new THREE.MeshBasicMaterial({ color: 0x5ee8a3, transparent: true, opacity: 0.10, depthWrite: false }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.025;
    this.ghost.add(glow);
    this.ghostGlow = glow;

    this.ghost.rotation.y = (this.armed.rot * Math.PI) / 180;
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.updateGhostTint(true);
  }

  clearGhost() {
    if (!this.ghost) return;
    this.scene.remove(this.ghost);
    this.ghost.traverse((o) => {
      o.geometry?.dispose?.();
    });
    this.ghostOutline?.material?.dispose?.();
    this.ghostGlow?.material?.dispose?.();
    for (const m of this.ghostMats) m.dispose?.();
    this.ghostMats = [];
    this.ghost = null;
    this.ghostOutline = null;
    this.ghostGlow = null;
    this.ghostOrigin = null;
    if (this.ghostRingMesh) this.ghostRingMesh.group.visible = false;
  }

  updateGhostTint(valid) {
    const tint = new THREE.Color(valid ? 0x5ee8a3 : 0xff5a4a);
    for (const m of this.ghostMats) {
      if (m.color && m.userData.baseColor) m.color.copy(m.userData.baseColor).lerp(tint, valid ? 0.18 : 0.38);
      if (m.emissive) {
        m.emissive.copy(m.userData.baseEmissive || tint);
        m.emissive.lerp(tint, valid ? 0.22 : 0.4);
        m.emissiveIntensity = valid ? 0.18 : 0.24;
      }
      m.opacity = valid ? 0.16 : 0.13;
    }
    if (this.ghostOutline) this.ghostOutline.material.color.copy(tint);
    if (this.ghostGlow) this.ghostGlow.material.color.copy(tint);
  }

  updateGhost(force = false) {
    if (!this.buildMode || !this.armed || !this.ghost) {
      if (this.ghost) this.ghost.visible = false;
      if (this.ghostRingMesh) this.ghostRingMesh.group.visible = false;
      return;
    }
    const el = document.elementFromPoint(this.mouseClient.x, this.mouseClient.y);
    if (!el || el !== this.canvas) {
      this.ghost.visible = false;
      if (this.ghostRingMesh) this.ghostRingMesh.group.visible = false;
      this.ghostOrigin = null;
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((this.mouseClient.x - rect.left) / rect.width) * 2 - 1,
      -((this.mouseClient.y - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const ok = this.raycaster.ray.intersectPlane(this.groundPlane, hit);
    if (!ok || hit.distanceTo(this.camera.position) > 26) {
      this.ghost.visible = false;
      if (this.ghostRingMesh) this.ghostRingMesh.group.visible = false;
      this.ghostOrigin = null;
      return;
    }
    const def = ITEMS[this.armed.type];
    const [fw, fd] = footprint(this.armed.type, this.armed.rot);
    const ox = Math.floor(hit.x - (fw - 1) / 2);
    const oz = Math.floor(hit.z - (fd - 1) / 2);
    const cx = ox + fw / 2;
    const cz = oz + fd / 2;
    this.ghost.position.set(cx, 0, cz);
    this.ghost.rotation.y = (this.armed.rot * Math.PI) / 180;
    this.ghost.visible = true;
    this.ghostOrigin = { x: ox, z: oz };
    const check = this.sim.canPlace(this.armed.type, ox, oz, this.armed.rot);
    if (check.ok !== this.ghostValid || force) {
      this.ghostValid = check.ok;
      this.updateGhostTint(check.ok);
    }
    this.ghostReason = check.ok ? null : check.reason;
    if (this.ghostRingMesh) {
      const show = def.range > 0 && ["power", "cooling", "network"].includes(def.cat);
      this.ghostRingMesh.group.visible = show;
      if (show) {
        const ringColor = def.cat === "power" ? 0xf2b544 : def.cat === "network" ? 0x5b8cff : 0x4fd8ef;
        this.ghostRingMesh.fill.material.color.setHex(ringColor);
        this.ghostRingMesh.line.material.color.setHex(ringColor);
        this.ghostRingMesh.group.position.set(cx, 0.022, cz);
        this.ghostRingMesh.fill.scale.setScalar(def.range);
        this.ghostRingMesh.line.scale.setScalar(def.range);
      }
    }
  }

  rotateArmed() {
    if (!this.armed) return;
    this.armed.rot = (this.armed.rot + 90) % 360;
    this.createGhost();
    this.updateGhost(true);
    this.sound.tone(420, 0.04, "triangle", 0.025);
  }

  placeArmed() {
    if (!this.armed) return;
    if (!this.ghost || !this.ghost.visible || !this.ghostOrigin) {
      this.ghostValid = false;
      this.ui.toast("Aim at the floor inside the hall.", "warn");
      this.sound.error();
      return;
    }
    const res = this.sim.place(this.armed.type, this.ghostOrigin.x, this.ghostOrigin.z, this.armed.rot);
    if (!res.ok) {
      this.ui.toast(res.reason || "Cannot place here.", "warn");
      this.sound.error();
      return;
    }
    this.sound.place();
    this.ui.updateHud();
    this.updateGhost(true);
    this.nudgePlayerOut(res.item);
  }

  nudgePlayerOut(item) {
    const c = this.sim.centerOf(item);
    const [fw, fd] = footprint(item.type, item.rot);
    const halfW = fw / 2 + this.player.r + 0.08;
    const halfD = fd / 2 + this.player.r + 0.08;
    if (Math.abs(this.player.x - c.x) < halfW && Math.abs(this.player.z - c.z) < halfD) {
      const dx = halfW - Math.abs(this.player.x - c.x);
      const dz = halfD - Math.abs(this.player.z - c.z);
      if (dx < dz) this.player.x = c.x + Math.sign(this.player.x - c.x || 1) * halfW;
      else this.player.z = c.z + Math.sign(this.player.z - c.z || 1) * halfD;
    }
  }

  /* ── panels / inspector ──────────────────────────────────── */
  openRack(uid) {
    if (!this.started || this.cableMode) return;
    const item = this.sim.items.find((i) => i.uid === uid);
    if (!item) return;
    if (this.buildMode) this.exitBuild(false);
    this.ui.closeModal();
    this.paused = false;
    this.ui.hidePause();
    this.ui.closeBuildDrawer();
    this.suppressPause = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.setClickToPlay(false);
    this.ui.openRack(uid);
    this.ui.setPrompt(null);
    this.clearHover();
    this.sound.uiOpen();
  }

  closeRack() {
    this.ui.closeRackDrawer();
    this.ui.setClickToPlay(false);
    if (!this.ui.isBlocking()) {
      this.suppressPause = false;
      this.lock();
    }
  }

  openPanel(kind) {
    if (!this.started) return;
    if (this.cableMode) this.exitCableMode(false);
    if (this.ui.isModalOpen() && this.ui.modalKind === kind) { this.closeModal(); return; }
    if (this.ui.isPausedScreen()) {
      this.ui.hidePause();
      this.paused = false;
      this.sound.setPaused(false);
    }
    if (this.buildMode) this.clearBuildState(false);
    this.ui.closeBuildDrawer();
    if (this.ui.isRackOpen()) this.ui.closeRackDrawer();
    this.paused = false;
    this.suppressPause = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.openModal(kind);
    this.ui.setClickToPlay(false);
    this.ui.setPrompt(null);
    this.clearHover();
    this.sound.uiOpen();
  }

  closeModal() {
    this.ui.closeModal();
    this.ui.setClickToPlay(false);
    if (!this.ui.isBlocking()) {
      this.suppressPause = false;
      this.lock();
    }
  }

  setMode(uid, mode) {
    const res = this.sim.setMode(uid, mode);
    if (!res.ok) return;
    this.sound.click();
    if (this.ui.isRackOpen()) this.ui.renderRack();
    this.ui.updateHud();
  }

  addBlade(uid) {
    const res = this.sim.addBlade(uid);
    if (!res.ok) { this.ui.toast(res.reason || "Cannot install a blade.", "warn"); this.sound.error(); return; }
    this.sound.place();
    this.ui.renderRack();
    this.ui.updateHud();
  }

  removeBlade(uid) {
    const res = this.sim.removeBlade(uid);
    if (!res.ok) { this.ui.toast(res.reason || "Cannot remove a blade.", "warn"); return; }
    this.sound.click();
    this.ui.renderRack();
    this.ui.updateHud();
  }

  addComponent(uid, compId) {
    const res = this.sim.installComponent(uid, compId);
    if (!res.ok) { this.ui.toast(res.reason || "Cannot install this part.", "warn"); this.sound.error(); return; }
    this.sound.place();
    this.syncModularMesh(res.item);
    this.ui.renderRack();
    this.ui.updateHud();
  }

  removeComponent(uid, compId) {
    const res = this.sim.removeComponent(uid, compId);
    if (!res.ok) { this.ui.toast(res.reason || "Cannot remove this part.", "warn"); this.sound.error(); return; }
    this.sound.click();
    const item = this.sim.items.find((i) => i.uid === uid);
    if (item) this.syncModularMesh(item);
    this.ui.renderRack();
    this.ui.updateHud();
  }

  cutCable(id) {
    const res = this.sim.cutCable(id);
    if (!res.ok) { this.ui.toast(res.reason || "Cannot cut this cable.", "warn"); this.sound.error(); return; }
    this.sound.click();
    this.ui.renderRack();
    this.ui.updateHud();
  }

  /* ── cable-laying mode ──────────────────────────────────── */
  toggleCable() {
    if (!this.started) return;
    if (this.ui.isPausedScreen()) this.resume();
    if (this.ui.isModalOpen()) this.closeModal();
    if (this.ui.isRackOpen()) this.closeRack();
    if (this.buildMode) this.exitBuild(false);
    if (this.cableMode) { this.exitCableMode(true); return; }
    this.cableMode = true;
    this.cableFrom = null;
    this.suppressPause = true;
    document.body.classList.add("cabling");
    this.ui.setCableMode(true, null);
    this.applyCableOverlay();
    this.ui.setClickToPlay(false);
    this.ui.toast("Cable mode · aim at a device, LMB to select, Esc to stop", "info");
    this.lock();
    this.updateCableReadout();
  }

  exitCableMode(relock = true) {
    this.cableMode = false;
    this.cableFrom = null;
    document.body.classList.remove("cabling");
    this.ui?.setCableMode(false, null);
    this.applyCableOverlay();
    if (relock) {
      this.suppressPause = false;
      if (this.started && !this.ui?.isBlocking()) this.lock();
    }
  }

  pickCenterItem(maxDist = 12) {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const hits = this.raycaster.intersectObjects([...this.itemMeshes.values()], true);
    for (const h of hits) {
      if (h.distance > maxDist) continue;
      if (h.object.isSprite) continue;
      let o = h.object;
      while (o && !o.userData.uid) o = o.parent;
      if (o?.userData.uid) return this.sim.items.find((i) => i.uid === o.userData.uid) || null;
    }
    return null;
  }

  handleCablePick() {
    const item = this.pickCenterItem(12);
    if (!item) {
      this.ui.toast("Aim at a device within 12 m.", "warn");
      this.sound.error();
      return;
    }
    if (!this.cableFrom) {
      this.cableFrom = item.uid;
      this.ui.setCableMode(true, item);
      this.ui.toast(`${ITEMS[item.type].name} selected · now aim at the other end`, "info");
      this.sound.tone(820, 0.06, "triangle", 0.03);
      this.updateCableReadout();
      return;
    }
    if (item.uid === this.cableFrom) {
      this.cableFrom = null;
      this.ui.setCableMode(true, null);
      this.ui.toast("Selection cleared", "info");
      return;
    }
    const res = this.sim.connectCables(this.cableFrom, item.uid);
    if (!res.ok) {
      this.ui.toast(res.reason || "These devices cannot be cabled.", "warn");
      this.sound.error();
      return;
    }
    this.sound.place();
    this.cableFrom = null;
    this.ui.setCableMode(true, null);
    this.ui.updateHud();
    this.updateCables(true);
    this.updateCableReadout();
  }

  updateCableReadout() {
    if (!this.cableMode) return;
    const target = this.pickCenterItem(12);
    const from = this.cableFrom ? this.sim.items.find((i) => i.uid === this.cableFrom) : null;
    let text = "Aim at a device within 12 m";
    if (!from && target) text = `${ITEMS[target.type].name} · LMB select`;
    else if (from && !target) text = `${ITEMS[from.type].name} selected · aim at the other end`;
    else if (from && target && target.uid !== from.uid) {
      const check = this.sim.canConnect(from.uid, target.uid);
      text = check.ok
        ? `${ITEMS[target.type].name} · ${CABLE_INFO[check.kind].label} ${check.len.toFixed(1)} m · LMB connect`
        : `${ITEMS[target.type].name} · ${check.reason}`;
    } else if (from && target) {
      text = `${ITEMS[from.type].name} selected · pick another device`;
    }
    this.ui.setCableReadout(text);
  }

  upgradeItem(uid) {
    const res = this.sim.upgrade(uid);
    if (!res.ok) {
      this.ui.toast(res.reason || "Cannot upgrade.", "warn");
      this.sound.error();
      return;
    }
    this.sound.place();
    this.ui.renderRack();
    this.ui.updateHud();
  }

  serviceItem(uid) {
    const res = this.sim.service(uid);
    if (!res.ok) {
      this.ui.toast(res.reason || "Nothing to service.", "warn");
      this.sound.error();
      return;
    }
    this.sound.tone(740, 0.08, "triangle", 0.03);
    this.ui.renderRack();
    this.ui.updateHud();
  }

  sellItem(uid) {
    const item = this.sim.items.find((i) => i.uid === uid);
    const res = this.sim.remove(uid);
    if (!res.ok) {
      this.ui.toast(res.reason || "Cannot sell.", "warn");
      return;
    }
    this.sound.sell();
    this.closeRack();
    this.ui.updateHud();
    if (item?.type === "workbench") this.ui.toast("Workbench removed · T6 mainframes need one", "warn");
  }

  acceptContract(id) {
    const res = this.sim.acceptOffer(id);
    if (!res.ok) {
      this.ui.toast(res.reason || "Cannot accept.", "warn");
      this.sound.error();
      return;
    }
    this.sound.uiOpen();
    this.ui.renderModal();
    this.ui.updateHud();
  }

  abandonContract() {
    const res = this.sim.abandonContract();
    if (!res.ok) return;
    this.sound.uiClose();
    this.ui.renderModal();
    this.ui.updateHud();
  }

  cycleSpeed() {
    if (!this.started) return;
    const speeds = [1, 2, 3];
    const idx = speeds.indexOf(this.sim.speed);
    const next = speeds[(idx + 1) % speeds.length];
    this.sim.speed = next;
    this.ui.setSpeedLabel(next);
    this.sound.click();
    this.ui.toast(`Simulation speed · ${next}×`, "info");
  }

  toggleSound() {
    this.sound.ensure();
    this.sound.setMuted(!this.sound.muted);
    this.ui.setMuted(this.sound.muted);
  }

  /* ── interaction ─────────────────────────────────────────── */
  clearHover() {
    this.hoveredUid = null;
    this.hoverOutline.visible = false;
    this.ui?.setHoverUid(null);
    this.ui?.setPrompt(null);
    this.ui?.setCrosshairHot(false);
  }

  updateInteraction(now) {
    if (!this.started || this.paused || this.buildMode || this.ui.isBlocking()) {
      if (this.hoveredUid) this.clearHover();
      return;
    }
    if (now - this.lastHoverCheck < 70) return;
    this.lastHoverCheck = now;

    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const roots = [...this.itemMeshes.values()];
    const hits = this.raycaster.intersectObjects(roots, true);
    let uid = null;
    let hitPoint = null;
    for (const h of hits) {
      if (h.distance > 3.6) continue;
      if (h.object.isSprite) continue;
      let o = h.object;
      while (o && !o.userData.uid) o = o.parent;
      if (o?.userData.uid) { uid = o.userData.uid; hitPoint = h.point; break; }
    }
    if (!uid) {
      if (this.hoveredUid) this.clearHover();
      return;
    }
    const item = this.sim.items.find((i) => i.uid === uid);
    if (!item) { this.clearHover(); return; }
    const d = ITEMS[item.type];
    if (uid !== this.hoveredUid) {
      this.hoveredUid = uid;
      this.ui.setHoverUid(uid);
      this.buildHoverOutline(item);
      this.ui.setCrosshairHot(true);
      this.ui.setPrompt(`Inspect ${d.name}`, item.fault || (d.cat === "compute" && item.health < 0.35) ? "service" : "inspect");
      this.sound.tone(900, 0.025, "sine", 0.008);
    }
    this.hoverOutline.visible = true;
    if (hitPoint) {
      // keep the outline under the unit
    }
  }

  buildHoverOutline(item) {
    const c = this.sim.centerOf(item);
    const [fw, fd] = footprint(item.type, item.rot);
    const w = fw + 0.06, d = fd + 0.06;
    const pts = [
      new THREE.Vector3(c.x - w / 2, 0.04, c.z - d / 2),
      new THREE.Vector3(c.x + w / 2, 0.04, c.z - d / 2),
      new THREE.Vector3(c.x + w / 2, 0.04, c.z + d / 2),
      new THREE.Vector3(c.x - w / 2, 0.04, c.z + d / 2),
    ];
    this.hoverOutline.geometry.dispose();
    this.hoverOutline.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.hoverOutline.visible = true;
  }

  interact() {
    if (!this.started || this.paused || this.buildMode || this.cableMode || this.ui.isBlocking()) return;
    if (!this.hoveredUid) return;
    this.openRack(this.hoveredUid);
  }

  /* ── player ──────────────────────────────────────────────── */
  updatePlayer(dt) {
    if (!this.started || this.paused) return;
    const blocked = this.ui.isBlocking();
    if (blocked) { this.footstepTimer = 0; return; }
    let f = 0, r = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) f += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) f -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) r += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) r -= 1;
    const moving = f !== 0 || r !== 0;
    if (!moving) {
      this.footstepTimer = 0;
      this.bobPhase += dt * 1.2;
      return;
    }
    const len = Math.hypot(f, r);
    f /= len; r /= len;
    const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const speed = sprint ? 5.1 : 3.0;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const dx = (-sin * f + cos * r) * speed * dt;
    const dz = (-cos * f - sin * r) * speed * dt;
    this.tryMove(dx, dz);
    this.bobPhase += dt * (sprint ? 13 : 9);
    this.footstepTimer -= dt;
    if (this.footstepTimer <= 0) {
      this.footstepTimer = sprint ? 0.33 : 0.47;
      this.sound.footstep(sprint);
    }
  }

  hit(x, z) {
    const b = this.world.bounds;
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return true;
    const r2 = this.player.r * this.player.r;
    for (const c of this.colliders) {
      const nx = clamp(x, c.minX, c.maxX);
      const nz = clamp(z, c.minZ, c.maxZ);
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  }

  tryMove(dx, dz) {
    // If we somehow end up inside a collider (an upgrade or save load), let the player escape.
    if (this.hit(this.player.x, this.player.z)) {
      const b = this.world.bounds;
      this.player.x = clamp(this.player.x + dx, b.x0, b.x1);
      this.player.z = clamp(this.player.z + dz, b.z0, b.z1);
      return;
    }
    if (!this.hit(this.player.x + dx, this.player.z)) this.player.x += dx;
    if (!this.hit(this.player.x, this.player.z + dz)) this.player.z += dz;
  }

  updateCamera(dt) {
    if (this.cinematic) {
      this.updateCinematic(this.time);
      return;
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    const bob = this.started ? Math.sin(this.bobPhase) * 0.018 + Math.sin(this.time * 1.3) * 0.004 : 0;
    this.camera.position.set(this.player.x, 1.67 + bob, this.player.z);
  }

  updateCinematic(t) {
    const c = this.world.cinematic;
    this.camera.position.set(
      c.pos.x + Math.sin(t * 0.055) * 0.55,
      c.pos.y + Math.sin(t * 0.08) * 0.04,
      c.pos.z,
    );
    this.camera.lookAt(c.look.x, c.look.y, c.look.z);
  }

  /* ── input ───────────────────────────────────────────────── */
  bindEvents() {
    addEventListener("resize", () => {
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(innerWidth, innerHeight);
      this.composer.setSize(innerWidth, innerHeight);
      this.bloom?.setSize(innerWidth, innerHeight);
    });

    document.addEventListener("pointerlockchange", () => this.onPointerLockChange());
    document.addEventListener("pointerlockerror", () => this.onLockFail());

    document.addEventListener("mousemove", (e) => {
      this.mouseClient.x = e.clientX;
      this.mouseClient.y = e.clientY;
      if (!this.started) return;
      if (this.paused) return;
      if (this.locked) {
        this.yaw -= (e.movementX || 0) * 0.0021;
        this.pitch -= (e.movementY || 0) * 0.0021;
        this.pitch = clamp(this.pitch, -1.3, 1.3);
      } else if (this.dragLook && !this.buildMode && !this.ui.isBlocking()) {
        this.yaw -= (e.movementX || 0) * 0.0026;
        this.pitch -= (e.movementY || 0) * 0.0026;
        this.pitch = clamp(this.pitch, -1.3, 1.3);
      }
    });

    this.canvas.addEventListener("mousedown", (e) => {
      if (!this.started) return;
      if (e.button === 0) {
        if (this.cableMode) {
          if (!this.locked) { this.lock(); return; }
          this.handleCablePick();
          return;
        }
        if (this.buildMode && this.armed) {
          this.placeArmed();
          return;
        }
        if (!this.locked && !this.paused && !this.ui.isBlocking()) {
          this.dragLook = true;
          this.lock();
        }
      } else if (e.button === 2 && this.buildMode) {
        if (this.armed) this.exitBuild(true);
        else this.exitBuild(true);
      }
    });
    addEventListener("mouseup", () => { this.dragLook = false; });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    addEventListener("keydown", (e) => this.onKeyDown(e));
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => { this.keys.clear(); this.dragLook = false; });

    addEventListener("beforeunload", () => {
      if (this.started) this.sim.save();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.started) this.sim.save();
    });
  }

  onKeyDown(e) {
    const code = e.code;
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"].includes(code)) {
      this.keys.add(code);
      return;
    }
    if (e.repeat) return;
    if (!this.started) return;

    if (code === "Escape") {
      if (this.cableMode) { this.exitCableMode(true); return; }
      if (this.ui.isSandboxSetupOpen?.()) { this.ui.closeSandboxSetup(); return; }
      if (this.ui.isModalOpen()) { this.closeModal(); return; }
      if (this.ui.isRackOpen()) { this.closeRack(); return; }
      if (this.ui.isPausedScreen()) { this.resume(); return; }
      if (this.buildMode) { this.exitBuild(true); return; }
      if (this.locked) return; // browser will release the pointer
      this.openPause();
      return;
    }

    if (this.ui.isPausedScreen()) {
      if (code === "KeyB") { this.openBuild(); }
      return;
    }

    switch (code) {
      case "KeyB":
        if (this.buildMode) {
          if (this.ui.isBuildOpen()) this.exitBuild(true);
          else {
            this.suppressPause = true;
            this.ui.openBuildDrawer();
            this.ui.setArmed(this.armed?.type || null);
          }
        } else this.openBuild();
        break;
      case "KeyP":
        this.openPanel("projects");
        break;
      case "KeyO":
        this.openPanel("company");
        break;
      case "KeyC":
        this.openPanel("codex");
        break;
      case "KeyG":
        this.openPanel("sites");
        break;
      case "KeyL":
        this.toggleCable();
        break;
      case "Digit1":
        this.setOverlay("all");
        break;
      case "Digit2":
        this.setOverlay("power");
        break;
      case "Digit3":
        this.setOverlay("net");
        break;
      case "Digit4":
        this.setOverlay("cool");
        break;
      case "KeyE":
        this.interact();
        break;
      case "KeyR":
        if (this.buildMode && this.armed) this.rotateArmed();
        break;
      case "KeyT":
        this.cycleSpeed();
        break;
      case "KeyM":
        this.toggleSound();
        break;
      default:
        break;
    }
  }

  /* ── frame ───────────────────────────────────────────────── */
  animate() {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;

    if (this.started && !this.paused) this.sim.tick(dt);

    this.updatePlayer(dt);
    this.updateCamera(dt);
    this.world.update(this.time, dt);
    if (this.buildMode) this.updateGhost();

    this.updateItemVisuals();

    const now = performance.now();
    if (now - this.lastHoverCheck > 70) this.updateInteraction(now);
    if (now - this.lastHud > 100) {
      this.lastHud = now;
      if (this.started) this.ui.updateHud();
      if (this.cableMode) this.updateCableReadout();
      this.ui.refreshRack();
      this.ui.setClickToPlay(
        this.started && !this.paused && !this.locked && !this.buildMode && !this.ui.isBlocking(),
      );
    }
    if (now - this.lastWorldUi > 260) {
      this.lastWorldUi = now;
      this.world.updateDisplay(this.sim.stats);
    }

    this.composer.render();
  }

  rackLabelState(item, d) {
    const train = item.mode === "train";
    const healthFactor = clamp(0.55 + item.health * 0.45, 0, 1);
    const factor = item.online ? healthFactor * this.sim.stats.throttle : 0;
    const hasCompute = this.sim.rackHasCompute(item);
    if (d.modular && !hasCompute) return { status: "EMPTY", detail: "BUILD RACK", tone: "warn" };
    if (item.fault) return { status: "FAULT", detail: "PRESS E", tone: "bad" };
    if (item.noPower) return { status: "NO POWER", detail: "ADD GEN", tone: "bad" };
    if (item.netShort) return { status: "NET PORTS FULL", detail: "ADD NIC", tone: "bad" };
    if (item.noCool) return { status: "NO COOLING", detail: "ADD COOLER", tone: "bad" };
    if (item.noNet) return { status: "NO NETWORK", detail: "ADD SWITCH", tone: "bad" };
    if (item.hot) return { status: "THERMAL", detail: "COOL DOWN", tone: "bad" };
    if (!hasCompute) {
      return item.online
        ? { status: "VAULT", detail: `+${Math.round((d.projectBonus || 0) * 100)}% PAYOUT`, tone: "ok" }
        : { status: "VAULT OFFLINE", detail: "CHECK GRID", tone: "warn" };
    }
    const out = this.sim.rackOutput(item);
    if (train) {
      return {
        status: "TRAINING",
        detail: this.sim.contract ? `${fmtNum(out.trainTokens * factor)} tok/s` : "NO PROJECT",
        tone: this.sim.contract ? "train" : "warn",
      };
    }
    if (!item.online) return { status: "THROTTLED", detail: "CHECK GRID", tone: "warn" };
    if (item.powerShort) return { status: "PSU LIMIT", detail: "ADD PSU", tone: "warn" };
    if (item.health < 0.35) return { status: "SERVICE DUE", detail: "PRESS E", tone: "warn" };
    return { status: "CLOUD", detail: `${fmtNum(out.tokens * factor)} tok/s`, tone: "ok" };
  }

  updateItemVisuals() {
    const t = this.time;
    for (const item of this.sim.items) {
      const mesh = this.itemMeshes.get(item.uid);
      if (!mesh) continue;
      const d = ITEMS[item.type];
      let hard = false;
      let warn = false;
      let offline = false;
      if (item.fault) hard = true;
      if (d.cat === "compute" && this.sim.rackHasCompute(item)) {
        offline = !item.online;
        if (item.noPower || item.noCool || item.noNet || item.hot) hard = true;
        else if (!item.online || item.powerShort) warn = true;
        if (item.health < 0.32) warn = true;
      }
      if (this.sim.temp > 45) warn = warn || d.cat === "compute";
      animateModel(mesh, t, { offline: offline || hard, fault: item.fault, warn });
      const sprite = mesh.userData.warnSprite;
      if (sprite) {
        sprite.visible = hard || warn;
        if (sprite.visible) {
          sprite.material = hard ? this.warnMats.red : this.warnMats.amber;
          sprite.position.y = mesh.userData.warnY + Math.sin(t * 2.4) * 0.045;
          const s = 0.29 + Math.sin(t * 3.1) * 0.014;
          sprite.scale.set(s, s, 1);
        }
      }

      const label = mesh.userData.labelSprite;
      if (label) {
        const state = this.rackLabelState(item, d);
        const key = `${item.type}|${item.mode}|${state.status}|${state.detail}|${state.tone}|${item.fault ? 1 : 0}|${item.online ? 1 : 0}|${Math.round(item.health * 10)}|${this.sim.contract ? 1 : 0}`;
        if (key !== mesh.userData.labelKey) {
          mesh.userData.labelKey = key;
          label.material.map?.dispose();
          label.material.map = rackLabelTexture({
            name: d.name,
            tier: d.modular ? "MODULAR" : d.tier ? "T" + d.tier : "STORAGE",
            status: state.status,
            detail: state.detail,
            accent: d.accent,
            tone: state.tone,
          });
          label.material.needsUpdate = true;
        }
        const dist = this.camera.position.distanceTo(mesh.position);
        const op = clamp(1 - (dist - 9) / 9, 0, 1);
        label.material.opacity = op * 0.95;
        label.visible = op > 0.02;
      }
    }
  }
}
