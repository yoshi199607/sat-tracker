import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TLEEntry } from './tle';

export interface TimeConfig {
  useSimulatedTime: boolean;
  simulatedStartDate: string;
  simulatedTimeSpeed: number;
}

export interface StationConfig {
  name: string;
  lat: number;
  lon: number;
  height: number;
  minElevation: number;
}

export interface ConfigData {
  time: TimeConfig;
  station: StationConfig;
  satTLEs: TLEEntry[];
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let cachedConfig: ConfigData | null = null;

/** interface/config.json (the app only runs from source, via `npm run dev`). */
export function getConfigPath(): string {
  return path.join(__dirname, '../config.json');
}

/**
 * Returns the config, read from disk once and kept in memory.
 * Edits to config.json take effect on the next app start.
 */
export function readConfigs(): ConfigData {
  if (!cachedConfig) {
    cachedConfig = JSON.parse(readFileSync(getConfigPath(), 'utf-8')) as ConfigData;
    cachedConfig.satTLEs ??= [];
  }
  return cachedConfig;
}

/** Writes the in-memory config to disk (atomically, via a temp file). */
export function saveConfig() {
  const file = getConfigPath();
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(readConfigs(), null, 4), 'utf-8');
  renameSync(tmp, file);
}
