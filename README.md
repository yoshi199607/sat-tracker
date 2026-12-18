# Satellite Tracker

A desktop app that shows satellites on a 3D globe in real time, predicts when they pass over your ground station, and follows each pass, logging where an antenna would point.

It comes set up with the YAM satellites (YAM-3, YAM-5 to YAM-17) and a ground station in Montreal. You can change both.

![Satellite Tracker: YAM-15 selected on the 3D globe, with its orbit, ground track and coverage footprint, the ADCS inspector, upcoming passes and pass profile](docs/screenshot.png)

## Features

- **3D globe** with day and night shading and a 3D model of each satellite, posed nadir-pointing in its orbit frame, lit by the real sun direction and darkened in eclipse.
- **Satellite inspector**: click a satellite (or one of its passes) for an ADCS quick reference that updates every second:
  - reference attitude: quaternion J2000 → LVLH, LVLH angular rate, sun vector and magnetic field (dipole model) in LVLH, direction and off-nadir angle to the station
  - sun and eclipse: illumination state, β angle, next eclipse entry or exit, eclipse duration, sunlit fraction, LTAN, and a two-orbit timeline of eclipses and station passes
  - orbit: SGP4 mean elements, period, apogee and perigee, node drift against sun-synchronous, ground-track heading
  - J2000 state vector, ground speed, altitude rate, range and range rate from the station, next passes, TLE age
  - copy buttons on every vector and on the TLE
- **On the globe for the selected satellite**: its full orbit, ground track, coverage footprint, body axes, sun vector, and the line of sight to the station when it is in view.
- **Upcoming passes** for the next 24 hours, with countdowns to rise (AOS) and set (LOS). Click a row to select that satellite.
- **Pass profile**: a sky plot of the next pass of the selected satellite (or of any satellite) as seen from your station.
- **Automatic tracking**: from one minute before each pass until it sets, the app logs azimuth and elevation 5 times a second in the terminal.
- **Satellite management**: add or remove satellites by NORAD ID and refresh their orbit data from [CelesTrak](https://celestrak.org/).
- **Simulated time** for testing passes without waiting for them.

## Quick start

You need **git** and **Node.js 22.12 or later**. See [REQUIREMENTS.md](REQUIREMENTS.md) for the full list.

1. **Install Node.js 22** if you don't have it (`node -v` to check). On macOS with [Homebrew](https://brew.sh):

   ```bash
   brew install node@22
   echo 'export PATH="/opt/homebrew/opt/node@22/bin:$PATH"' >> ~/.zshrc
   source ~/.zshrc
   ```

   Or use [nvm](https://github.com/nvm-sh/nvm): run `nvm install` inside `interface/`, which reads [.nvmrc](interface/.nvmrc).

2. **Clone and install**:

   ```bash
   git clone https://github.com/yoshi199607/sat-tracker.git
   cd sat-tracker/interface
   npm ci
   ```

3. **Start the app**:

   ```bash
   npm run dev
   ```

   The app window opens. The terminal shows the next scheduled pass and, during a pass, the pointing angles.

4. **Refresh the orbit data.** Open **Settings** (gear icon, top right) and click **Refetch TLE**. Orbit data (TLEs) is only accurate for a few days, so do this every time you haven't used the app for a while.

To stop the app, close the window or press `Ctrl+C` in the terminal.

### Using the globe

- Drag to rotate, scroll to zoom. Hover a satellite for its altitude and illumination.
- Click a satellite or a pass to open the inspector. **Esc** closes it.
- **F** (or the target icon in the inspector) makes the camera follow the selected satellite.
- **P** (or the panel button in the bottom-left corner) hides or shows the passes panel. While it's hidden, a tab at the top left shows the next pass and reopens the panel. Settings is the gear next to it.

The inspector computes everything from the TLE: the attitude values are the reference for a nadir-pointing spacecraft, not telemetry. Frames: SGP4 output is TEME; J2000 values use IAU-76 precession (nutation, under 0.01°, is neglected). LVLH is X ram, Y −orbit normal, Z nadir, and quaternions are scalar-last.

## Configuration

Settings live in [interface/config.json](interface/config.json). The app reads the file once at startup, so restart it after editing. Adding, removing or refreshing satellites in the app saves straight back to this file.

```json
{
    "time": {
        "useSimulatedTime": false,
        "simulatedStartDate": "2026-01-02T04:30:00.000Z",
        "simulatedTimeSpeed": 2.5
    },
    "station": {
        "name": "Montreal",
        "lat": 45.5017,
        "lon": -73.5673,
        "height": 30,
        "minElevation": 5
    },
    "satTLEs": [
        {
            "name": "YAM-3",
            "line1": "1 48915U ...",
            "line2": "2 48915 ..."
        }
    ]
}
```

**Ground station (`station`)**
- `name`: label shown on the globe
- `lat`, `lon`: latitude and longitude in degrees (west and south are negative)
- `height`: height above sea level in metres
- `minElevation`: passes that never rise above this many degrees are hidden

**Time (`time`)**
- `useSimulatedTime`: `false` for the real clock, `true` for simulated time
- `simulatedStartDate`: where the simulated clock starts (ISO 8601, UTC)
- `simulatedTimeSpeed`: how fast it runs (`2.5` is 2.5× real time)

**Satellites (`satTLEs`)**: each entry is a name plus the two TLE lines. The easiest way to manage them is in the app: **Settings → Add Satellite** takes a NORAD catalog ID (for example `25544` for the ISS) and fetches the TLE from CelesTrak.

### Testing with simulated time

To watch a full pass without waiting:

1. Note a pass's AOS time in the Upcoming Passes list.
2. Close the app. In `config.json`, set `useSimulatedTime` to `true` and `simulatedStartDate` to about two minutes before that AOS.
3. Run `npm run dev` again and watch the terminal and the pass profile.
4. Set `useSimulatedTime` back to `false` when you're done.

Keep `simulatedStartDate` within a few days of the TLE dates, or the predictions won't be accurate.

## Troubleshooting

| Problem | Fix |
|---|---|
| `node: command not found` after `brew install node@22` | Homebrew doesn't put `node@22` on your PATH. Run the `echo … >> ~/.zshrc` and `source ~/.zshrc` lines from step 1. |
| `npm ci` fails while downloading Electron | A proxy or firewall is blocking GitHub downloads. Set `ELECTRON_MIRROR` to an allowed mirror and retry. |
| Pass times look wrong, or satellites are in odd places | The orbit data is stale. Click **Refetch TLE** in Settings. |
| Refetch TLE or Add Satellite fails | `celestrak.org` isn't reachable from your network, or CelesTrak is temporarily limiting requests. Wait a few minutes and try again. CelesTrak updates its data every few hours, so there's no need to refresh more often. |
| "No upcoming passes" | No satellite rises above `minElevation` in the next 24 hours. Lower it or add satellites. |

## Project structure

```
interface/
├── config.json            Station, time and satellite settings
├── electron/              Main process (Node)
│   ├── main.ts            Window and IPC handlers
│   ├── findPasses.tsx     24-hour pass prediction
│   ├── takePass.tsx       Pass scheduling and tracking
│   ├── satelliteManager.ts  CelesTrak fetch, add/remove satellites
│   ├── config.ts          Reads and saves config.json
│   └── timeUtils.ts       Real or simulated clock
└── src/                   User interface (React)
    ├── lib/astro.ts       Orbit, sun, eclipse, frame and magnetic-field maths
    ├── lib/satelliteModel.ts  3D spacecraft and station marker
    ├── components/Map/    Globe, 3D satellite layer, orbit paths, sky plot, clock
    ├── components/Inspector/  Satellite inspector panel
    ├── components/Settings/  Settings panel
    └── components/        Upcoming passes side panel
```

Other scripts, run from `interface/`:
- `npm run build`: compiles the app into `dist/` and `dist-electron/` (no installer)
- `npm run lint`: runs ESLint

## Credits

Based on [Sat-tracker-Pi](https://github.com/alexchang0229/Sat-tracker-Pi) by Alex Chang (alexyuchang229@gmail.com), which also drives a 3D-printed antenna on two stepper motors through an Arduino. This version removes the hardware, serial and installer parts and runs as a desktop app only.

The original project doesn't include a license.

This is a personal project, not affiliated with or endorsed by Loft Orbital.
