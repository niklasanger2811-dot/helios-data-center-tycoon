/* HELIOS desktop shell: serves the built game from a stable app:// origin. */

const { app, BrowserWindow, Menu, dialog, protocol } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("node:fs");
const path = require("node:path");

const DIST = path.join(__dirname, "..", "dist");
/* The smoke harness runs in development, or in a packaged app only when asked. */
const SMOKE =
  process.argv.includes("--smoke-test") &&
  (process.env.HELIOS_SMOKE === "1" || !app.isPackaged);
const UPDATE_TEST = process.argv.includes("--update-test");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

/* A standard, secure scheme gives the game a fixed origin, so saves survive restarts. */
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

function serveFile(request) {
  let pathname = "/";
  try {
    pathname = decodeURIComponent(new URL(request.url).pathname);
  } catch { /* bad URL */ }
  if (pathname === "/") pathname = "/index.html";

  const rel = path.normalize(pathname).replace(/^([/\\])+/, "");
  const file = path.join(DIST, rel);
  const inside = path.relative(DIST, file);
  if (inside.startsWith("..") || path.isAbsolute(inside)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const data = fs.readFileSync(file);
    return new Response(data, {
      headers: {
        "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}

let win = null;

function smokeTest(target) {
  let errors = 0;
  target.webContents.on("console-message", (event) => {
    const level = typeof event.level === "number" ? event.level : 1;
    if (level >= 2) errors += 1;
    console.log(`[console ${event.level}] ${event.message || ""}`);
  });
  target.webContents.once("did-fail-load", (_event, code, desc) => {
    console.log(`SMOKE_FAIL load ${code} ${desc}`);
    app.exit(1);
  });
  target.webContents.once("did-finish-load", () => {
    setTimeout(async () => {
      try {
        const state = await target.webContents.executeJavaScript(`(() => {
          let stored = null;
          try {
            stored = localStorage.getItem("helios_smoke");
            if (!stored) localStorage.setItem("helios_smoke", "kept");
          } catch (e) { stored = "error:" + e.message; }
          return {
            build: document.querySelector(".build-no")?.textContent || null,
            game: !!window.__helios,
            stored,
          };
        })()`);
        state.version = app.getVersion();
        console.log(`SMOKE_STATE ${JSON.stringify(state)} errors=${errors}`);
        const ok = state.game && state.build && !String(state.stored).startsWith("error:");
        console.log(ok ? "SMOKE_OK" : "SMOKE_FAIL state");
        app.exit(ok ? 0 : 1);
      } catch (e) {
        console.log(`SMOKE_FAIL ${e.message}`);
        app.exit(1);
      }
    }, 3000);
  });
}

function setupAutoUpdate() {
  if (!app.isPackaged || SMOKE) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("error", (e) => console.log("UPDATE error", (e && e.message) || e));

  if (UPDATE_TEST) {
    autoUpdater.on("checking-for-update", () => console.log("UPDATE checking"));
    autoUpdater.on("update-available", (i) => console.log("UPDATE available", i.version));
    autoUpdater.on("update-not-available", (i) => console.log("UPDATE none", i.version));
    autoUpdater.on("download-progress", (p) =>
      console.log(`UPDATE progress ${Math.round(p.percent)}%`),
    );
    autoUpdater.on("update-downloaded", (i) => {
      console.log("UPDATE downloaded", i.version);
      autoUpdater.quitAndInstall(true, false);
    });
    autoUpdater.checkForUpdates().catch((e) => console.log("UPDATE check failed", (e && e.message) || e));
    return;
  }

  autoUpdater.on("update-downloaded", (info) => {
    if (!win) return;
    dialog
      .showMessageBox(win, {
        type: "info",
        buttons: ["Restart now", "Later"],
        defaultId: 0,
        cancelId: 1,
        title: "Update ready",
        message: `HELIOS ${info.version} is ready.`,
        detail: "The game restarts and installs the update. Your save stays.",
      })
      .then(({ response }) => {
        if (response === 0) autoUpdater.quitAndInstall(false, true);
      })
      .catch(() => {});
  });

  /* Check shortly after the hall is up, so the start stays fast. */
  setTimeout(() => {
    autoUpdater.checkForUpdates().catch(() => {});
  }, 3000);
}

async function createWindow() {
  protocol.handle("app", serveFile);

  win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    backgroundColor: "#05090f",
    autoHideMenuBar: true,
    show: false,
    title: "HELIOS Data Center Tycoon",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);
  win.webContents.on("before-input-event", (_event, input) => {
    if (input.type === "keyDown" && input.key === "F11") {
      win.setFullScreen(!win.isFullScreen());
    }
  });

  if (SMOKE) smokeTest(win);
  else if (!UPDATE_TEST) win.once("ready-to-show", () => win.show());

  await win.loadURL("app://helios/index.html");
  setupAutoUpdate();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(createWindow).catch((e) => {
    dialog.showErrorBox("HELIOS could not start", String((e && e.message) || e));
    app.exit(1);
  });

  app.on("window-all-closed", () => app.quit());
}
