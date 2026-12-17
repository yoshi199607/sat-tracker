# Requirements

Everything needed to run Satellite Tracker locally. The exact dependency versions are pinned in [interface/package-lock.json](interface/package-lock.json) and installed with `npm ci`. You don't install any packages by hand.

## System

| Requirement | Version | Notes |
|---|---|---|
| Operating system | A recent macOS that Electron 45 supports | Tested on macOS 26 (Apple Silicon). Windows and Linux should work but are untested. |
| Node.js | 22.12 or later | Pinned in [interface/.nvmrc](interface/.nvmrc). npm ships with Node. |
| git | any recent | To clone the repository. |
| Disk space | about 800 MB | Mostly `node_modules`, including the Electron runtime. |
| Graphics | WebGL | Needed for the 3D globe. Any Mac from the last decade is fine. |

No hardware, accounts or API keys are needed.

## Network access

| Host | When | Why |
|---|---|---|
| `registry.npmjs.org` | `npm ci` | JavaScript packages |
| `github.com` (release downloads) | `npm ci` or the first run | Electron runtime binary (~100 MB) |
| `celestrak.org` | Settings → Add Satellite / Refetch TLE | Current orbit data (TLEs) |

If you are behind a proxy that blocks the Electron download, set `ELECTRON_MIRROR` to an allowed mirror before running `npm ci`.

## JavaScript dependencies

Installed automatically by `npm ci` from [interface/package.json](interface/package.json).

### Runtime

| Package | Purpose |
|---|---|
| `electron` | Desktop app shell (bundled Chromium and Node) |
| `react`, `react-dom` | User interface |
| `@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled` | UI components and styling |
| `tailwindcss`, `@tailwindcss/vite` | Utility CSS |
| `react-globe.gl` (with `three`) | 3D globe |
| `satellite.js` | SGP4 orbit propagation and look angles |
| `luxon` | Date and time handling |

### Development

| Package | Purpose |
|---|---|
| `vite`, `@vitejs/plugin-react`, `vite-plugin-electron`, `vite-plugin-electron-renderer` | Dev server and build |
| `typescript`, `@types/*` | Type checking |
| `eslint` and plugins | Linting (`npm run lint`) |
| `postcss`, `autoprefixer`, `baseline-browser-mapping` | CSS tooling |
