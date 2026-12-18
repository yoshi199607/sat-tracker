import type { SatRec } from 'satellite.js';
import type { TLEEntry } from '../../electron/tle';

/** A tracked satellite with its parsed orbit. */
export interface SatEntry {
    id: string; // NORAD catalog number
    name: string;
    tle: TLEEntry;
    satrec: SatRec;
}
