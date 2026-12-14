import { fmtMoney, fmtKW } from "./util.js";

export const COMPANY = {
  name: "HELIOS",
  ticker: "HELX",
  hall: "HALL 01",
  facility: "NEXUS CAMPUS",
};

export const START_CASH = 45000;

/**
 * Playable sites. Each site has its own buildable floor, rent and operating
 * conditions. The company keeps its cash, XP and level when it moves; the
 * hardware is sold and rebuilt on site.
 */
export const SITES = [
  {
    id: "industrial", name: "Nexus Campus · Hall 01", short: "Nexus Hall 01", hall: "HALL 01",
    facility: "NEXUS CAMPUS", level: 1, price: 0, rent: 18, fuelMul: 1, coolMul: 1, incomeMul: 1,
    grid: { minX: -16, maxX: 15, minZ: -9, maxZ: 9 },
    map: { w: 36, d: 28, h: 6.4, label: "Wide industrial hall", feature: "Night windows · roller door" },
    tag: "INDUSTRIAL HALL", note: "The original hall. Room for a full row of racks and every service.",
  },
  {
    id: "garage", name: "Garage · Unit 7", short: "Garage Unit 7", hall: "BAY 07",
    facility: "GARAGE WORKSHOP", level: 1, price: 12000, rent: 6, fuelMul: 0.8, coolMul: 1.05, incomeMul: 0.92,
    grid: { minX: -8, maxX: 7, minZ: -5, maxZ: 4 },
    map: { w: 22, d: 16, h: 3.9, label: "Low workshop bay", feature: "Workbench · oil drums · street window" },
    tag: "SMALL SITE", note: "Cheap rent, cheap fuel, tight floor. A good place for a focused pod.",
  },
  {
    id: "serverroom", name: "Riverside · Server Room B", short: "Riverside B", hall: "ROOM B",
    facility: "RIVERSIDE WORKS", level: 2, price: 40000, rent: 11, fuelMul: 0.9, coolMul: 1.08, incomeMul: 1,
    grid: { minX: -11, maxX: 10, minZ: -6, maxZ: 6 },
    map: { w: 26, d: 18, h: 3.4, label: "Raised-floor server room", feature: "Drop ceiling · CRAC units · corridor glass" },
    tag: "SMALL SERVER ROOM", note: "A proper room with better power and a little more room to grow.",
  },
  {
    id: "colo", name: "Ironline · Colocation Hall", short: "Ironline Colo", hall: "HALL C",
    facility: "IRONLINE COLO", level: 5, price: 160000, rent: 85, fuelMul: 1.15, coolMul: 1.1, incomeMul: 1.18,
    grid: { minX: -16, maxX: 15, minZ: -9, maxZ: 9 },
    map: { w: 46, d: 32, h: 7.2, label: "Caged colo hall", feature: "Customer cages · busway · loading dock" },
    tag: "COLOCATION", note: "Premium space. Higher rent and fuel, but customers pay more for the address.",
  },
  {
    id: "campus", name: "Helios Campus · West Hall", short: "West Campus", hall: "WEST HALL",
    facility: "HELIOS CAMPUS", level: 7, price: 420000, rent: 210, fuelMul: 1.05, coolMul: 1.18, incomeMul: 1.32,
    grid: { minX: -16, maxX: 15, minZ: -9, maxZ: 9 },
    map: { w: 40, d: 30, h: 7.6, label: "Daylit campus hall", feature: "Skylights · wood wall · lounge" },
    tag: "OWN CAMPUS", note: "Your own campus hall. Strong cooling and top-tier customer contracts.",
  },
  {
    id: "highdensity", name: "Aurora · High-Density Lab", short: "Aurora HPC", hall: "LAB 09",
    facility: "AURORA LABS", level: 9, price: 900000, rent: 360, fuelMul: 0.85, coolMul: 1.3, incomeMul: 1.5,
    grid: { minX: -12, maxX: 11, minZ: -7, maxZ: 6 },
    map: { w: 28, d: 22, h: 4.6, label: "Liquid-cooled lab", feature: "CDUs · coolant pipes · magenta light" },
    tag: "HIGH DENSITY", note: "Own power, strongest cooling and the richest AI contracts. Floor space is scarce.",
  },
];

export const DEFAULT_SITE = "industrial";
export const siteById = (id) => SITES.find((s) => s.id === id) || SITES[0];

export const CATEGORIES = [
  { id: "compute", label: "Compute", short: "Racks", accent: "#f2b544", hint: "Turn power and cool air into compute." },
  { id: "power", label: "Power", short: "Power", accent: "#e2b33c", hint: "Every watt in the hall starts here." },
  { id: "cooling", label: "Cooling", short: "Cooling", accent: "#4fc3f7", hint: "Heat is the tax on compute. Remove it." },
  { id: "network", label: "Network", short: "Network", accent: "#5b8cff", hint: "Ports and uplinks connect the hall to the world." },
  { id: "facility", label: "Facility", short: "Facility", accent: "#a78bfa", hint: "Tools that keep the hall running itself." },
];

/**
 * Every buildable in the hall.
 * power        kW drawn from the grid
 * heat         kW of heat dumped into the room
 * cooling      "air" | "liquid" | null — what the rack needs
 * cap          kW of power OR cooling the unit can supply
 * ports        network ports
 * range        metres of coverage
 */
export const ITEMS = {
  /* ── COMPUTE ─────────────────────────────────────────────── */
  starter: {
    id: "starter", name: "Starter rack", cat: "compute", model: "starter", tier: 1,
    blades: 3,
    price: 2000, level: 1, size: [1, 1], sub: "Rack · T1", accent: "#f2b544",
    power: 0.65, heat: 0.65, cooling: "air", ports: 1,
    tokens: 40, cash: 65, trainTokens: 110, trainCash: 16,
    chip: "GTR 1066 · RXT 4069 · Ryzen 5 · 32 GB",
    desc: "Tier 1 rack. GTR 1066, RXT 4069, Ryzen 5. 650 W, 32 GB. Needs power, air and network.",
    upgrade: "standard",
  },
  modular: {
    id: "modular", name: "Modular rack 42U", cat: "compute", model: "modular", tier: 0,
    modular: true, u: 42, basePowerCap: 1.5, basePorts: 2,
    price: 2600, level: 1, size: [1, 1], sub: "42U · Custom build", accent: "#5fd8ff",
    power: 0.18, heat: 0.1, cooling: "air", ports: 1,
    tokens: 0, cash: 0, trainTokens: 0, trainCash: 0,
    chip: "42U · 5 component types",
    desc: "Empty 42U chassis. Install compute nodes, GPU nodes, PSUs, fabric cards and fan trays. Every part changes output, draw, heat and internal ports.",
  },
  standard: {
    id: "standard", name: "Standard rack", cat: "compute", model: "standard", tier: 2,
    blades: 4,
    price: 4500, level: 2, size: [1, 1], sub: "Rack · T2", accent: "#8bd450",
    power: 1.2, heat: 1.14, cooling: "air", ports: 1,
    tokens: 70, cash: 135, trainTokens: 190, trainCash: 34,
    chip: "RXT 4096 · Ryzen 9 · 64 GB",
    desc: "Tier 2 rack. RXT 4096, Ryzen 9. 1,200 W, 64 GB. 5% less heat, fewer outages.",
    upgrade: "enterprise",
  },
  enterprise: {
    id: "enterprise", name: "Enterprise rack", cat: "compute", model: "enterprise", tier: 3,
    blades: 6,
    price: 12000, level: 3, size: [1, 1], sub: "Rack · T3", accent: "#5b8cff",
    power: 2.0, heat: 1.8, cooling: "air", ports: 1,
    tokens: 115, cash: 270, trainTokens: 300, trainCash: 70,
    chip: "AX101 · Threadcutter · 128 GB",
    desc: "Tier 3 rack. AX101, Threadcutter. 2,000 W, 128 GB. 10% less heat, 20% fewer outages.",
    upgrade: "hpc",
  },
  hpc: {
    id: "hpc", name: "HPC rack", cat: "compute", model: "hpc", tier: 4,
    blades: 8,
    price: 30000, level: 5, size: [1, 1], sub: "Rack · T4 · Liquid", accent: "#39d0e8",
    power: 3.5, heat: 2.98, cooling: "liquid", ports: 1,
    tokens: 185, cash: 560, trainTokens: 480, trainCash: 145,
    chip: "HX101 · ENYX · 128 GB",
    desc: "Tier 4 liquid rack. HX101, ENYX. 3,500 W. Filtered water through a CDU plus a drain line. 15% less heat.",
    upgrade: "aipod",
  },
  aipod: {
    id: "aipod", name: "AI pod", cat: "compute", model: "aipod", tier: 5,
    blades: 10,
    price: 75000, level: 7, size: [1, 1], sub: "Pod · T5 · Liquid", accent: "#c77dff",
    power: 6.0, heat: 4.5, cooling: "liquid", ports: 1,
    tokens: 310, cash: 1150, trainTokens: 800, trainCash: 300,
    chip: "8× BX301 · 256 GB HBM",
    desc: "Tier 5 liquid pod. Up to BX301. 6,000 W, 256 GB. Soft water through a CDU and drain line. 25% less heat.",
    upgrade: "mainframe",
  },
  mainframe: {
    id: "mainframe", name: "Mainframe T6", cat: "compute", model: "mainframe", tier: 6,
    blades: 12,
    price: 250000, level: 10, size: [2, 1], sub: "Mainframe · T6", accent: "#f2b544",
    power: 12, heat: 9.6, cooling: "liquid", ports: 2,
    tokens: 680, cash: 2800, trainTokens: 1650, trainCash: 700,
    chip: "8 blade bays · Workbench built",
    requires: "workbench",
    desc: "Tier 6 mainframe. Eight bays for workbench blades, counts as two racks. Requires a Server workbench. Power, network, CDU water and drain.",
  },
  storage: {
    id: "storage", name: "Storage array", cat: "compute", model: "storage", tier: 0,
    price: 15000, level: 4, size: [1, 1], sub: "Storage · 6 sleds", accent: "#8bd450",
    power: 0.9, heat: 0.2, cooling: null, ports: 1, noCoolingNeed: true,
    tokens: 0, cash: 0, trainTokens: 0, trainCash: 0, projectBonus: 0.2,
    chip: "Controller · PSU · 6 big drive sleds",
    desc: "More token storage: a controller, a PSU and 6 big drive sleds. +20% project payout. Power and network only — no air.",
  },
  allflash: {
    id: "allflash", name: "All-flash array", cat: "compute", model: "allflash", tier: 0,
    blades: 0,
    price: 120000, level: 9, size: [1, 1], sub: "Storage · NVMe", accent: "#a78bfa",
    power: 2.0, heat: 0.4, cooling: null, ports: 1, noCoolingNeed: true,
    tokens: 0, cash: 0, trainTokens: 0, trainCash: 0, projectBonus: 0.5,
    chip: "6 NVMe sleds · 2× capacity",
    desc: "Six NVMe drive sleds with twice the capacity. +50% project payout. Power and network only.",
  },

  /* ── POWER ───────────────────────────────────────────────── */
  diesel: {
    id: "diesel", name: "Diesel generator", cat: "power", model: "diesel", tier: 1,
    price: 2500, level: 1, size: [2, 1], sub: "Generator · Tier 1", accent: "#f2b544",
    cap: 6, fuel: 6, range: 9, power: 0, ports: 0,
    desc: "Tier 1 generator. 6 kW. Cheap to buy, costly to run. Keep the fuel filters and fuses fresh.",
    tags: ["6 kW", "$6 /kW/min"],
  },
  gas: {
    id: "gas", name: "Gas generator", cat: "power", model: "gas", tier: 2,
    price: 9000, level: 2, size: [2, 1], sub: "Generator · Tier 2", accent: "#f2b544",
    cap: 16, fuel: 3.5, range: 10, power: 0, ports: 0,
    desc: "Tier 2 generator. 16 kW. A fuse magazine swaps blown fuses by itself — keep it loaded.",
    tags: ["16 kW", "$3.5 /kW/min"],
  },
  ups: {
    id: "ups", name: "UPS 8 kW", cat: "power", model: "ups", tier: 3,
    price: 3500, level: 4, size: [1, 1], sub: "Backup · 90 s", accent: "#4fc3f7",
    cap: 8, fuel: 1, range: 9, power: 0, ports: 0,
    desc: "Bridges up to 8 kW while the generators spin up. A quiet, efficient part of the grid.",
    tags: ["8 kW", "Battery pack"],
  },
  turbine: {
    id: "turbine", name: "Gas turbine", cat: "power", model: "turbine", tier: 4,
    price: 25000, level: 6, size: [3, 2], sub: "Turbine · 42 kW", accent: "#f2b544",
    cap: 42, fuel: 1.5, range: 12, power: 0, ports: 0,
    desc: "Tier 4 generation. 42 kW on medium voltage. Needs room to breathe and a strong exhaust.",
    tags: ["42 kW", "$1.5 /kW/min"],
  },
  micro: {
    id: "micro", name: "Micro reactor", cat: "power", model: "micro", tier: 5,
    price: 200000, level: 8, size: [3, 2], sub: "Reactor · 160 kW", accent: "#ff7a59",
    cap: 140, fuel: 0.6, range: 14, power: 0, ports: 0,
    desc: "Tier 5 generation. 140 kW of high-voltage baseload. Resin cartridges last for weeks — the future is quiet.",
    tags: ["140 kW", "$0.6 /kW/min"],
  },
  mini: {
    id: "mini", name: "Mini reactor", cat: "power", model: "mini", tier: 6,
    price: 1000000, level: 11, size: [4, 2], sub: "Reactor · 400 kW", accent: "#ff7a59",
    cap: 320, fuel: 0.3, range: 16, power: 0, ports: 0,
    desc: "Tier 6 generation. 320 kW. A sealed core, five substations and a very small team.",
    tags: ["320 kW", "$0.3 /kW/min"],
  },

  /* ── COOLING ─────────────────────────────────────────────── */
  airhandler: {
    id: "airhandler", name: "Air handler", cat: "cooling", model: "airhandler", tier: 1,
    price: 1500, level: 1, size: [2, 1], sub: "Air cooling · T1", accent: "#4fc3f7",
    cap: 4, kind: "air", power: 0.35, range: 8, ports: 0,
    desc: "Tier 1 cooler. Removes 4 kW of heat with air. Refrigerant by canister. Racks without air throttle to 30%.",
    tags: ["4 kW", "Air"],
  },
  chiller: {
    id: "chiller", name: "Chiller", cat: "cooling", model: "chiller", tier: 2,
    price: 7000, level: 3, size: [2, 2], sub: "Air cooling · T2", accent: "#4fc3f7",
    cap: 16, kind: "air", power: 0.9, range: 11, ports: 0,
    desc: "Tier 2 air cooling. Removes 16 kW. Water line from the main, drain line to the sewer. Cheaper per kW than an air handler.",
    tags: ["16 kW", "Air"],
  },
  cdu: {
    id: "cdu", name: "Coolant distribution unit", cat: "cooling", model: "cdu", tier: 3,
    price: 25000, level: 5, size: [2, 1], sub: "Liquid cooling · 40 kW", accent: "#39d0e8",
    cap: 40, kind: "liquid", power: 1.2, range: 10, ports: 0,
    desc: "Liquid cooling for the liquid racks on its water line. 40 kW. Needs water, drain and power.",
    tags: ["40 kW", "Liquid"],
  },
  immersion: {
    id: "immersion", name: "Immersion tank", cat: "cooling", model: "immersion", tier: 4,
    price: 80000, level: 7, size: [2, 2], sub: "Liquid cooling · 100 kW", accent: "#39d0e8",
    cap: 100, kind: "liquid", power: 2.4, range: 12, ports: 0,
    desc: "Liquid cooling: 100 kW for liquid racks. Sealed loop; needs water, drain and power. The racks drink less than you think.",
    tags: ["100 kW", "Liquid"],
  },
  coolingtower: {
    id: "coolingtower", name: "Cooling tower", cat: "cooling", model: "coolingtower", tier: 5,
    price: 150000, level: 9, size: [3, 2], sub: "Hybrid cooling · 180 kW", accent: "#4fc3f7",
    cap: 180, kind: "both", power: 3.5, range: 14, ports: 0,
    desc: "Cools both air and liquid racks. 180 kW on one loop. Fill pack; keep one metre clear.",
    tags: ["180 kW", "Air + Liquid"],
  },

  /* ── NETWORK ─────────────────────────────────────────────── */
  netswitch: {
    id: "netswitch", name: "Network switch", cat: "network", model: "netswitch", tier: 1,
    price: 900, level: 1, size: [1, 1], sub: "8 ports · 10G", accent: "#5b8cff",
    ports: 8, power: 0.1, range: 9,
    desc: "Eight ports of 10G copper. Every rack and array needs a free port and a cable run to a switch.",
    tags: ["8 ports"],
  },
  coreswitch: {
    id: "coreswitch", name: "Core switch", cat: "network", model: "coreswitch", tier: 2,
    price: 8000, level: 3, size: [1, 1], sub: "32 ports · 100G", accent: "#5b8cff",
    ports: 32, power: 0.35, range: 13,
    desc: "Thirty-two ports of 100G. One core switch feeds a whole pod with room for growth.",
    tags: ["32 ports"],
  },
  patchpanel: {
    id: "patchpanel", name: "Patch panel 24", cat: "network", model: "patchpanel", tier: 2,
    price: 3000, level: 2, size: [1, 1], sub: "Patch panel · 24 ports", accent: "#5b8cff",
    ports: 24, node: "net", power: 0.02, range: 0,
    desc: "Passive 24-port patch panel. Cable it to a switch, then cable racks into the panel. Labelled ports keep big rows tidy.",
    tags: ["24 ports", "Passive"],
  },
  pdu: {
    id: "pdu", name: "Rack PDU", cat: "power", model: "pdu", tier: 2,
    price: 1800, level: 3, size: [1, 1], sub: "Power strip · 8 outlets", accent: "#e2b33c",
    ports: 8, node: "power", cap: 0, power: 0.04, range: 0,
    desc: "Eight-outlet PDU. Cable it to a generator or UPS, then run power cables from racks to the PDU. Extends a power run across the hall.",
    tags: ["8 outlets", "Power"],
  },
  manifold: {
    id: "manifold", name: "Coolant manifold", cat: "cooling", model: "manifold", tier: 3,
    price: 6500, level: 5, size: [1, 1], sub: "Manifold · 8 ports", accent: "#39d0e8",
    ports: 8, node: "liquid", kind: "liquid", cap: 0, power: 0.06, range: 0,
    desc: "Liquid-cooling splitter and merger. Cable the manifold to a CDU, then cable up to eight liquid racks into it. It extends the loop, not the cooling capacity.",
    tags: ["8 ports", "Liquid"],
  },
  uplink: {
    id: "uplink", name: "Fibre uplink", cat: "network", model: "uplink", tier: 3,
    price: 15000, level: 4, size: [1, 1], sub: "Uplink · +10% revenue", accent: "#a78bfa",
    ports: 0, power: 0.5, range: 0, incomeBonus: 0.1,
    desc: "A fibre path to the exchange. Adds 10% to every invoice. Needs power and a free floor tile.",
    tags: ["+10% revenue"],
  },

  /* ── FACILITY ────────────────────────────────────────────── */
  workbench: {
    id: "workbench", name: "Server workbench", cat: "facility", model: "workbench", tier: 1,
    price: 6000, level: 4, size: [2, 1], sub: "Repair bay", accent: "#a78bfa",
    power: 0.5, range: 0, ports: 0,
    desc: "Builds, flashes and repairs server blades for mainframes. Cuts service costs by 30%. Unlocks the Mainframe T6.",
    tags: ["−30% service"],
  },
  botstation: {
    id: "botstation", name: "Bot station", cat: "facility", model: "botstation", tier: 2,
    price: 9000, level: 6, size: [1, 1], sub: "Maintenance bot", accent: "#a78bfa",
    power: 0.8, range: 0, ports: 0,
    desc: "A maintenance bot for filters, cable resets, coolant and spares. It services wear and faults without you.",
    tags: ["Auto-service"],
  },
};

/* Modular rack parts. u = rack units, power = draw, powerCap = added PSU
 * headroom, ports = internal switch ports, outputBonus/heatCut = multipliers. */
export const RACK_COMPONENTS = {
  cpu1u: {
    id: "cpu1u", name: "1U compute node", short: "CPU", u: 1, price: 1400, level: 1,
    power: 0.42, heat: 0.4, tokens: 10, cash: 12, trainTokens: 30, trainCash: 4,
    accent: "#5fd8ff",
    desc: "Dense 1U server. Two CPUs, 64 GB. The workhorse of the rack.",
  },
  gpu2u: {
    id: "gpu2u", name: "2U GPU node", short: "GPU", u: 2, price: 5200, level: 7,
    power: 1.3, heat: 1.15, tokens: 45, cash: 65, trainTokens: 120, trainCash: 20,
    accent: "#c78bff",
    desc: "Dual accelerator node. Big token output and big heat. Plan the PSU and the air.",
  },
  psu2u: {
    id: "psu2u", name: "2U 2.4 kW PSU", short: "PSU", u: 2, price: 950, level: 1,
    power: 0.02, heat: 0.02, tokens: 0, cash: 0, trainTokens: 0, trainCash: 0, ports: 0,
    powerCap: 2.4, accent: "#f2b544",
    desc: "Adds 2.4 kW of internal power headroom. Overload the PSU budget and the rack throttles.",
  },
  fabric1u: {
    id: "fabric1u", name: "1U fabric card", short: "NIC", u: 1, price: 1100, level: 1,
    power: 0.06, heat: 0.04, tokens: 0, cash: 0, trainTokens: 0, trainCash: 0, ports: 8,
    outputBonus: 0.06, accent: "#8bd450",
    desc: "Eight internal ports and +6% rack output. Install one before you fill the chassis with nodes. The output bonus caps at +15%.",
  },
  fan1u: {
    id: "fan1u", name: "1U fan tray", short: "AIR", u: 1, price: 420, level: 1,
    power: 0.04, heat: 0, tokens: 0, cash: 0, trainTokens: 0, trainCash: 0, ports: 0,
    heatCut: 0.08, accent: "#4fd8ef",
    desc: "High-static fan tray. Cuts rack heat by 8%. Stack up to 30% total.",
  },
};

export const COMPONENT_LIST = Object.values(RACK_COMPONENTS);

export const ITEM_LIST = Object.values(ITEMS);

export const LEVELS = [
  { n: 1, name: "Garage Startup", xp: 0, reward: 0 },
  { n: 2, name: "Pre-Seed", xp: 12000, reward: 2000 },
  { n: 3, name: "Seed Round", xp: 35000, reward: 4000 },
  { n: 4, name: "Series A", xp: 80000, reward: 8000 },
  { n: 5, name: "Series B", xp: 160000, reward: 16000 },
  { n: 6, name: "Series C", xp: 300000, reward: 30000 },
  { n: 7, name: "Unicorn", xp: 550000, reward: 50000 },
  { n: 8, name: "Pre-IPO", xp: 950000, reward: 90000 },
  { n: 9, name: "IPO", xp: 1600000, reward: 150000 },
  { n: 10, name: "Decacorn", xp: 2600000, reward: 250000 },
  { n: 11, name: "Hyperscaler", xp: 4200000, reward: 450000 },
  { n: 12, name: "AGI Lab", xp: 6500000, reward: 800000 },
];

export function levelForXp(xp) {
  let lvl = LEVELS[0];
  for (const l of LEVELS) if (xp >= l.xp) lvl = l;
  return lvl;
}

export function xpBounds(level) {
  const cur = LEVELS[Math.max(0, level - 1)];
  const next = LEVELS[Math.min(LEVELS.length - 1, level)];
  return { cur: cur.xp, next: next.xp, name: cur.name, nextName: next.name };
}

export const PROJECTS = [
  { name: "GrindMoon", client: "Farshore Interactive", kind: "Fine-tune v3", variant: "Titan · Broad · Bold" },
  { name: "Tidewater Forecasts", client: "Tidewater", kind: "Storm model", variant: "Nimbus · Regional" },
  { name: "Arcadia Pixel Games", client: "Arcadia", kind: "Shader render", variant: "Atlas · Vision" },
  { name: "SynergyGPT", client: "Nexus Labs", kind: "Alignment sweep", variant: "Titan · Sparse" },
  { name: "Atlas Vision", client: "Atlas Motors", kind: "Driving clips", variant: "Atlas · Vision" },
  { name: "NovaSpeech", client: "Nova", kind: "Voice clone set", variant: "Echo · Audio" },
  { name: "Meridian Code", client: "Meridian", kind: "Repo completion", variant: "Forge · Code" },
  { name: "Echo Reasoner", client: "Echo AI", kind: "Reasoning eval", variant: "Titan · Deep" },
  { name: "Orbit Agent", client: "Orbit", kind: "Tool-use agent", variant: "Agent · v4" },
  { name: "Forge Diffusion", client: "Forge", kind: "4K render batch", variant: "Prism · Diffusion" },
  { name: "Halcyon Bio", client: "Halcyon", kind: "Protein fold", variant: "Helix · Bio" },
  { name: "Vector Robotics", client: "Vector", kind: "Grasp policy", variant: "Torque · Policy" },
];

export function contractScale(level) {
  const k = Math.max(0, level - 1);
  return {
    tokens: Math.round((12000 * Math.pow(2.6, k)) / 100) * 100,
    reward: Math.round((5000 * Math.pow(2.2, k)) / 100) * 100,
  };
}

export const OBJECTIVES = [
  {
    id: "power", title: "Bring the hall online", text: "Place a generator. Everything in the hall runs on it.",
    reward: 1000,
    progress: (s) => [s.items.filter((i) => ITEMS[i.type].cat === "power").length, 1],
  },
  {
    id: "cooling", title: "Cool the room", text: "Place an air handler in reach of your compute.",
    reward: 1000,
    progress: (s) => [s.items.filter((i) => ITEMS[i.type].cat === "cooling").length, 1],
  },
  {
    id: "network", title: "Get connected", text: "Place a network switch. Racks need a port and a cable run.",
    reward: 1000,
    progress: (s) => [s.items.filter((i) => ITEMS[i.type].cat === "network").length, 1],
  },
  {
    id: "racks", title: "First compute", text: "Place two compute racks with nodes and give them power, air and network.",
    reward: 2500,
    progress: (s) => [s.items.filter((i) => s.rackHasCompute(i)).length, 2],
  },
  {
    id: "online", title: "Green lights, everywhere", text: "Get every rack online at the same time. Check the amber warnings.",
    reward: 3000,
    progress: (s) => [s.stats.onlineRacks, Math.max(1, s.stats.racks)],
  },
  {
    id: "contract", title: "Take a contract", text: "Open Projects and accept a model contract. Training racks feed it.",
    reward: 3000,
    progress: (s) => [s.contract ? 1 : 0, 1],
  },
  {
    id: "ship", title: "Ship a model", text: "Complete a project. Switch racks to Training and let the tokens flow.",
    reward: 5000,
    progress: (s) => [s.completedContracts, 1],
  },
  {
    id: "scale", title: "Scale the pod", text: "Own six racks. Watch power and cooling headroom before you add more.",
    reward: 6000,
    progress: (s) => [s.stats.racks, 6],
  },
  {
    id: "level3", title: "Raise a round", text: "Reach level 3 — Seed Round — to unlock Enterprise racks and chillers.",
    reward: 8000,
    progress: (s) => [s.level, 3],
  },
  {
    id: "aipod", title: "A pod of your own", text: "Build an AI pod. Liquid cooling is required — plan the CDU first.",
    reward: 20000,
    progress: (s) => [s.items.filter((i) => i.type === "aipod").length, 1],
  },
  {
    id: "mainframe", title: "The mainframe", text: "Build a Server workbench, then a Mainframe T6. Eight blades, one machine.",
    reward: 60000,
    progress: (s) => [s.items.filter((i) => i.type === "mainframe").length, 1],
  },
];

export const FACTS = [
  "A rack's waste heat is almost its entire power draw.",
  "Liquid cooling moves about 3,000× more heat than air per litre.",
  "The cheapest watt is the one you never draw.",
  "Every token is a little bit of warm silicon.",
  "Uptime is a promise. SLA is a number.",
  "Compute is a commodity. Uptime is not.",
  "Cooling is 30–50% of a real data center's bill.",
  "A single cable can take down a lot of promises.",
];

export function statLine(def) {
  if (def.modular) return `42U · ${def.basePowerCap} kW base PSU · air`;
  if (def.node === "power") return `${def.ports} outlets · PDU`;
  if (def.node === "liquid") return `${def.ports} ports · liquid splitter`;
  if (def.node === "net") return `${def.ports} ports · passive panel`;
  if (def.cat === "compute" && def.tokens > 0) {
    return `${fmtKW(def.power)} · ${fmtKW(def.heat)} heat · ${def.cooling === "liquid" ? "Liquid" : "Air"}`;
  }
  if (def.cat === "cooling") return `${fmtKW(def.cap)} · ${def.kind === "both" ? "Air + liquid" : def.kind === "liquid" ? "Liquid" : "Air"} · ${fmtKW(def.power)} draw`;
  if (def.cat === "power") return `${fmtKW(def.cap)} · $${def.fuel} per kW/min`;
  if (def.cat === "network") return `${def.ports} ports` + (def.incomeBonus ? ` · +${Math.round(def.incomeBonus * 100)}% revenue` : "");
  if (def.projectBonus) return `+${Math.round(def.projectBonus * 100)}% project payout`;
  return def.sub;
}
