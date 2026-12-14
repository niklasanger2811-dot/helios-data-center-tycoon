/* Auto-update: the game checks version.json and offers a reload when a new build is live. */

/* version.json sits next to index.html, not next to the hashed bundle in assets/. */
const VERSION_URL = new URL("version.json", document.baseURI).href;
const POLL_MS = 60_000;
const FETCH_TIMEOUT_MS = 5_000;

const BUILD = typeof __BUILD__ === "string" ? __BUILD__ : "dev";

let current = BUILD;
let latest = BUILD;
let banner = null;
let checking = false;
let reloading = false;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

function buildBanner() {
  if (banner) return banner;
  banner = el("div", "update-banner hidden");
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");

  const dot = el("span", "update-dot");
  const copy = el("div", "update-copy");
  const title = el("b", "", "NEW BUILD ONLINE");
  const sub = el("span", "", "A newer version of HELIOS is live.");
  copy.append(title, sub);

  const now = el("button", "update-btn primary", "UPDATE NOW");
  now.type = "button";
  now.addEventListener("click", applyUpdate);

  const later = el("button", "update-btn ghost", "LATER");
  later.type = "button";
  later.addEventListener("click", () => {
    banner.classList.add("hidden");
    /* Do not nag again for this build. */
    current = latest;
  });

  banner.append(dot, copy, now, later);
  document.body.appendChild(banner);
  return banner;
}

function showBanner(version) {
  const b = buildBanner();
  b.querySelector(".update-copy span").textContent = `Build ${version} is live. Your save is kept.`;
  b.classList.remove("hidden");
}

function applyUpdate() {
  if (reloading) return;
  reloading = true;
  /* Save the run before the page goes away. */
  try { window.__helios?.saveNow?.(); } catch { /* noop */ }
  const b = banner || buildBanner();
  b.classList.add("updating");
  b.querySelector(".update-copy b").textContent = "UPDATING";
  b.querySelector(".update-copy span").textContent = "Saving the hall and reloading…";
  setTimeout(() => {
    const url = new URL(location.href);
    url.searchParams.set("v", String(Date.now()));
    location.replace(url.toString());
  }, 420);
}

async function fetchVersion() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, {
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data.version === "string" ? data.version : null;
  } finally {
    clearTimeout(timer);
  }
}

async function checkForUpdate() {
  if (reloading || checking) return;
  checking = true;
  try {
    const version = await fetchVersion().catch(() => null);
    if (!version || version === current) return;
    latest = version;
    showBanner(version);
  } finally {
    checking = false;
  }
}

export function initUpdater() {
  document.querySelectorAll("[data-build='auto']").forEach((node) => {
    node.textContent = node.classList.contains("build-no") ? `BUILD ${BUILD}` : `v${BUILD}`;
  });

  /* A tab that comes back to the front checks at once. */
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkForUpdate();
  });
  window.addEventListener("online", checkForUpdate);

  setInterval(checkForUpdate, POLL_MS);
  setTimeout(checkForUpdate, 1500);
}
