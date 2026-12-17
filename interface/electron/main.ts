import { app, BrowserWindow, ipcMain } from 'electron';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { upcomingPasses } from './findPasses';
import { isTracking, scheduleNextPass } from './takePass';
import { currentTime } from './timeUtils';
import { readConfigs, saveConfig } from './config';
import { addSatellite, getSatellites, updateAllTLEs, deleteSatellite } from './satelliteManager';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.APP_ROOT = path.join(__dirname, '..');

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL'];
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron');
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist');

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST;

let win: BrowserWindow | null;

export function getWindow() {
  return win;
}

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'satellite_antenna.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
    },
  });

  win.on('closed', () => {
    win = null;
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'));
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

/**
 * Broadcasts updated satellites to all renderer processes
 */
export function broadcastSatellitesChanged() {
  const satellites = getSatellites();
  win?.webContents.send('satellites-changed', satellites);
  console.log('Broadcast satellites-changed event with', satellites.length, 'satellites');
}

/**
 * Broadcasts updated upcoming passes to all renderer processes
 */
export async function broadcastPassesChanged() {
  const satellites = getSatellites();
  const passes = await upcomingPasses(satellites);
  win?.webContents.send('passes-changed', passes);
  console.log('Broadcast passes-changed event with', passes.length, 'passes');
}

/**
 * Persists, broadcasts and reschedules after the satellite list changes.
 * A pass being tracked is left to finish; the next one is picked at its LOS.
 */
async function onSatellitesChanged() {
  saveConfig();
  broadcastSatellitesChanged();
  await broadcastPassesChanged();
  if (!isTracking()) {
    await scheduleNextPass();
  }
}

app.whenReady().then(() => {
  createWindow();
  ipcMain.handle('get-config', async () => {
    return readConfigs();
  });
  ipcMain.handle('upcoming-passes', async () => {
    const satellites = getSatellites();
    const passes = await upcomingPasses(satellites);
    return passes;
  });
  ipcMain.handle('schedule-next-pass', scheduleNextPass);
  ipcMain.handle('get-current-time', () => {
    return currentTime().toISO();
  });
  ipcMain.handle('add-satellite', async (_event, satelliteId: string) => {
    const result = await addSatellite(satelliteId);
    if (result.success) await onSatellitesChanged();
    return result;
  });
  ipcMain.handle('update-all-tles', async () => {
    const result = await updateAllTLEs();
    if (result.updated > 0) await onSatellitesChanged();
    return result;
  });
  ipcMain.handle('delete-satellite', async (_event, satelliteId: string) => {
    const result = deleteSatellite(satelliteId);
    if (result.success) await onSatellitesChanged();
    return result;
  });
  ipcMain.handle('save-config', async () => {
    saveConfig();
    return { success: true };
  });

  // Start automated satellite tracking on app startup
  scheduleNextPass();
});
