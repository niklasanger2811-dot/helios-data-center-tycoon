# HELIOS — Data Center Tycoon

**A first-person 3D data-center tycoon for the browser.**

Build the hall. Power it. Cool it. Connect every rack with real cables. Turn compute into tokens, ship model projects, and grow from a garage startup to an AGI lab — or open a sandbox and build without limits.

**[Play the game](https://niklasanger2811-dot.github.io/helios-data-center-tycoon/)** · **[Source](https://github.com/niklasanger2811-dot/helios-data-center-tycoon)**

## Download (Windows)

Get the installer from [GitHub Releases](https://github.com/niklasanger2811-dot/helios-data-center-tycoon/releases/latest). Run the downloaded `HELIOS-Setup-*.exe`. It installs the game for your user and adds a desktop shortcut. No browser is needed after installation, and saves stay on your PC.

The installer is not code-signed, so Windows may show a SmartScreen warning. Choose **More info**, then **Run anyway**.

On start, the desktop app checks GitHub for a newer version. When one is ready, it asks for a restart and installs the update. Your save stays.

## Features

- First-person hall with WASD movement, mouse look, and a 1 m build grid.
- 28 modules: modular 42U rack, racks T1–T6, diesel/gas/turbine/reactor power, air/liquid cooling, network switches, fibre uplink, workbench and bot station.
- **Physical cabling:** every rack needs a power, coolant and network cable. Cables have a route length, a type and a port limit. Lay them by hand with **L**, or use auto-lay in the sandbox.
- **Distribution gear:** 8-outlet PDU, 24-port patch panel and 8-port coolant manifold extend a run and add ports. The device inspector lists every cable and lets you cut it.
- **Own rack builds:** start with an empty 42U chassis. Fill it with 1U CPU nodes, 2U GPU nodes, PSUs, fabric cards and fan trays. U space, internal PSU headroom and internal network ports limit every build; fan trays cut heat and overloaded PSUs throttle output.
- **Rack loadout:** the fixed T1–T6 racks keep their 2U blade bays. Each blade adds 18% compute and 7% draw.
- **Six sites, six maps.** Each site is its own 3D hall with a different shape, light and props: the wide Nexus hall, a low garage bay, a white raised-floor server room, a caged colo hall with a loading dock, a daylit campus hall with lounge and wood wall, and a dark liquid-cooled HPC lab. Every hall has metre-scaled wall textures, bump maps, contact shadows and its own ceiling material.
- **Site economics:** different floor size, rent, fuel cost, cooling and contract pay. Unlock sites with level, buy them and move. Moving sells the hardware; cash, level, XP, projects and owned sites stay.
- **Sandbox mode** with its own save: unlimited or fixed cash, every module unlocked, faults/rent/fuel off, any site, auto- or manual cabling.
- Power, network and coolant cable overlays with **1–4**.
- 11 objectives, 12 company levels, model contracts, cloud/training rack modes, faults and service.
- Save/load in the browser, pause menu, codex, company dashboard and project board.
- Procedural 3D models, canvas textures, bloom, dust and Web Audio ambience. No external asset packs.

## Controls

| Input | Action |
| --- | --- |
| WASD | Walk |
| Shift | Sprint |
| Mouse | Look / place |
| E | Inspect / repair |
| B | Build catalog |
| R | Rotate module |
| P | Projects |
| O | Company |
| C | Codex |
| G | Sites and maps |
| L | Cable mode (aim, LMB select and connect) |
| 1–4 | Cable overlay: all / power / network / coolant |
| T | Cycle speed |
| M | Mute |
| Esc | Free the cursor / pause |

## Run locally

```bash
bun install
bun run dev
```

Open http://127.0.0.1:5173.

## Build

```bash
bun run build
bun run preview
```

The production build is written to `dist/`.

## Deploy

Pushes to `main` build the game and deploy `dist/` to GitHub Pages. The workflow is in `.github/workflows/deploy.yml`.

## Auto-update

Every build gets a stamp (short commit hash and UTC time). The build writes `version.json` next to `index.html`.

- The running game reads `version.json` at start, every 60 s, and when the tab comes back to the front.
- When the version differs, a banner shows **UPDATE NOW** and **LATER** (hide it until the next build).
- The button saves the hall, then reloads the page with a fresh cache. The save stays in the browser.
- The build stamp shows on the start screen (`BUILD <stamp>`).

So a push to `main` reaches open game tabs without a manual reload.

## Releases

A push to `main` that changes the version in `package.json` starts the release workflow. It builds the Windows installer on GitHub and publishes a release with the installer, `latest.yml` and the blockmap. Installed games then find the update on their next start.

To ship a new version, raise the version in `package.json`, commit and push. No manual upload is needed.

## Tech

Three.js, Vite, Web Audio and canvas textures. The 3D models, textures and UI are built from code.

## Notes

- Desktop browser with WebGL2 and pointer lock.
- The game saves to `localStorage`.
