import { defineConfig } from "vite";
import { execSync } from "node:child_process";

/* Build stamp: short commit hash + UTC time. It changes on every build. */
function buildStamp() {
  let sha = "local";
  try {
    sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim() || "local";
  } catch { /* not a git checkout */ }
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const time = `${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return `${sha}.${time}`;
}

const BUILD = buildStamp();

/* Writes version.json next to index.html so the running game can see new builds. */
function versionFile() {
  return {
    name: "helios-version-file",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify({ version: BUILD, builtAt: new Date().toISOString() }, null, 2),
      });
    },
  };
}

export default defineConfig({
  base: "./",
  define: {
    __BUILD__: JSON.stringify(BUILD),
  },
  plugins: [versionFile()],
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
