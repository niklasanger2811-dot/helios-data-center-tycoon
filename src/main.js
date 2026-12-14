import { Game } from "./game.js";
import { initUpdater } from "./updater.js";

function fatal(message) {
  const start = document.getElementById("start-screen");
  if (!start) return;
  const body = start.querySelector(".start-body");
  if (body) {
    body.innerHTML = `
      <div class="start-hero">
        <div class="eyebrow"><span class="rule"></span>RENDERER OFFLINE</div>
        <h1>NO<br><span>SIGNAL<span class="amber">.</span></span></h1>
        <p class="start-tagline">${String(message).replace(/[<>&]/g, "")}</p>
        <p class="start-tagline">This hall needs WebGL 2 and a current browser. Try reloading, or open the game in Chrome or Edge with hardware acceleration enabled.</p>
        <div class="start-actions"><button class="btn primary xl" onclick="location.reload()"><span>RETRY</span></button></div>
      </div>`;
  }
}

try {
  const game = new Game();
  game.init();
  window.__helios = game;
} catch (e) {
  console.error(e);
  fatal(e && e.message ? e.message : "Could not start the 3D scene.");
}

// Auto-update runs even if the scene failed, so a broken build can be replaced.
initUpdater();
