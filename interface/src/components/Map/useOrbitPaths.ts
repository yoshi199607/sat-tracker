import { useMemo } from 'react';
import type { DateTime } from 'luxon';
import { footprint, geoAt, trackPoints, type Station } from '../../lib/astro';
import type { SatEntry } from '../../lib/types';

export interface PathDatum {
    id: string;
    points: [number, number, number][]; // lat, lng, altitude (globe radii)
    color: string | string[];
    stroke: number | null; // px, or null for a 1 px line
    dashed: boolean;
}

const TRAIL_MS = 20 * 60e3;
const TRAIL_COLORS = ['rgba(255, 199, 0, 0.04)', 'rgba(255, 199, 0, 0.8)'];

// Brightest at the satellite (the middle of the path), darker toward both ends. Thick
// lines take an array of colors but ignore alpha, so the fade is done in the colors.
const ORBIT_COLORS = ['#0c2f3d', '#1d6f8f', '#4dd0ff', '#1d6f8f', '#0c2f3d'];

/**
 * Lines drawn on the globe: a 20-minute trail behind every satellite; for the selected
 * one, its whole orbit, its ground track for the next orbit and its coverage footprint
 * (where it is above the station's minimum elevation).
 */
export function useOrbitPaths(satellites: SatEntry[], selectedId: string | null, station: Station | null, now: DateTime): PathDatum[] {
    return useMemo(() => {
        const t = now.toMillis();
        const paths: PathDatum[] = [];
        for (const sat of satellites) {
            if (sat.id === selectedId) continue;
            paths.push({ id: `trail-${sat.id}`, points: trackPoints(sat.satrec, t - TRAIL_MS, t, 30e3), color: TRAIL_COLORS, stroke: null, dashed: false });
        }

        const sel = satellites.find((s) => s.id === selectedId);
        if (sel) {
            const periodMs = ((2 * Math.PI) / sel.satrec.no) * 60e3;
            paths.push({ id: 'orbit', points: trackPoints(sel.satrec, t - periodMs / 2, t + periodMs / 2, 20e3), color: ORBIT_COLORS, stroke: 1.5, dashed: false });
            paths.push({ id: 'ground-track', points: trackPoints(sel.satrec, t, t + periodMs, 30e3, true), color: 'rgba(160, 225, 255, 0.6)', stroke: null, dashed: true });
            const g = geoAt(sel.satrec, new Date(t));
            if (g && station) {
                paths.push({
                    id: 'footprint',
                    points: footprint(g.lat, g.lng, g.altKm, station.minElevation).map(([lat, lng]) => [lat, lng, 0.003] as [number, number, number]),
                    color: 'rgba(125, 255, 176, 0.75)',
                    stroke: null,
                    dashed: false,
                });
            }
        }
        return paths;
    }, [satellites, selectedId, station, now]);
}
