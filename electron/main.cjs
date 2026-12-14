/* HELIOS desktop shell: serves the built game on 127.0.0.1 and opens a window. */

const { app, BrowserWindow, Menu } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "dist");
const SMOKE = process.argv.includes("--smoke-test");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let urlPath = "/";
      try {
        urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      } catch { /* bad URL */ }
      if (urlPath === "/") urlPath = "/index.html";

      const rel = path.normalize(urlPath).replace(/^([/\\])+/, "");
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT)) {
        res.writeHead(403).end("Forbidden");
        return;
      }

      fs.readFile(file, (err, data) => {
        if (err) {
          res.writeHead(404).end("Not found");
          return;
        }
        res.writeHead(200, {
          "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
          "Cache-Control": "no-store",
        });
        res.end(data);
      });
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function smokeTest(win, port) {
  let errors = 0;
  win.webContents.on("console-message", (event) => {
    const level = typeof event.level === "number" ? event.level : 1;
    if (level >= 2) errors += 1;
    console.log(`[console ${event.level}] ${event.message || ""}`);
  });
  win.webContents.once("did-fail-load", (_event, code, desc) => {
    console.log(`SMOKE_FAIL load ${code} ${desc}`);
    app.exit(1);
  });
  win.webContents.once("did-finish-load", () => {
    setTimeout(async () => {
      try {
        const state = await win.webContents.executeJavaScript(
          `({ build: document.querySelector('.build-no')?.textContent || null, game: !!window.__helios })`,
        );
        console.log(`SMOKE_STATE ${JSON.stringify(state)} errors=${errors} port=${port}`);
        console.log(state.game && state.build ? "SMOKE_OK" : "SMOKE_FAIL state");
        app.exit(state.game && state.build ? 0 : 1);
      } catch (e) {
        console.log(`SMOKE_FAIL ${e.message}`);
        app.exit(1);
      }
    }, 3000);
  });
}

async function createWindow() {
  const server = await startServer();
  const port = server.address().port;

  const win = new BrowserWindow({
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

  win.on("closed", () => server.close());
  if (SMOKE) smokeTest(win, port);
  else win.once("ready-to-show", () => win.show());

  await win.loadURL(`http://127.0.0.1:${port}/`);
}

app.whenReady().then(createWindow).catch((e) => {
  console.error(e);
  app.exit(1);
});

app.on("window-all-closed", () => app.quit());
