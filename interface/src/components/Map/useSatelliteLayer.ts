import { useCallback, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { GlobeMethods } from 'react-globe.gl';
import { degreesLat, degreesLong, eciToEcf, eciToGeodetic, gstime } from 'satellite.js';
import { GLOBE_RADIUS_KM, RAD, geoAt, shadowAt, stateAt, sunDirEcef, type Station } from '../../lib/astro';
import { SatelliteVisual, StationOverlay } from '../../lib/satelliteModel';
import type { SatEntry } from '../../lib/types';

/** Objects in the globe's custom layer: one spacecraft per satellite, plus the station overlay. */
export type LayerDatum =
    | { kind: 'sat'; id: string; name: string; entry: SatEntry }
    | { kind: 'overlay'; id: 'overlay' };

const MODEL_PX = 52; // spacecraft width on screen when zoomed out
const MIN_SPAN = 1.6; // spacecraft width in globe units (radius 100) when zoomed in close
const FLY_TO_MS = 1200;

interface Options {
    globeRef: MutableRefObject<GlobeMethods | undefined>;
    satellites: SatEntry[];
    station: Station | null;
    selectedId: string | null;
    hoveredId: string | null;
    follow: boolean;
    getNow: () => Date;
    globeMaterial: THREE.ShaderMaterial | undefined;
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const xyz = (v: [number, number, number]) => ({ x: v[0], y: v[1], z: v[2] });

export function useSatelliteLayer({ globeRef, satellites, station, selectedId, hoveredId, follow, getNow, globeMaterial }: Options) {
    const visuals = useRef(new Map<string, SatelliteVisual>());
    const overlay = useRef<StationOverlay | null>(null);
    // Values the animation loop reads every frame
    const live = useRef({ selectedId, hoveredId, follow, station, globeMaterial, followHoldUntil: 0 });
    useEffect(() => {
        Object.assign(live.current, { selectedId, hoveredId, follow, station, globeMaterial });
    }, [selectedId, hoveredId, follow, station, globeMaterial]);

    const data = useMemo<LayerDatum[]>(
        () => [{ kind: 'overlay', id: 'overlay' }, ...satellites.map((entry) => ({ kind: 'sat' as const, id: entry.id, name: entry.name, entry }))],
        [satellites],
    );

    // These callbacks must keep their identity: the globe rebuilds every object when they change
    const createObject = useCallback((d: object) => {
        const datum = d as LayerDatum;
        if (datum.kind === 'overlay') {
            overlay.current = new StationOverlay();
            return overlay.current.group;
        }
        const visual = new SatelliteVisual(datum.name, datum.entry.satrec);
        visuals.current.set(datum.id, visual);
        return visual.group;
    }, []);

    const updateObject = useCallback(() => {
        // Positions and attitudes are set every frame by the animation loop below
    }, []);

    const tooltip = useCallback((d: object) => {
        const datum = d as LayerDatum;
        if (datum.kind !== 'sat') return '';
        const info = visuals.current.get(datum.id)?.info;
        const light = !info ? '' : info.shadow >= 0.99 ? 'in eclipse' : info.shadow > 0.01 ? 'penumbra' : 'sunlit';
        return `<div style="font:12px Inter,system-ui,sans-serif;line-height:1.45">
            <b>${escapeHtml(datum.name)}</b>${info ? `<br/>${info.altKm.toFixed(0)} km · ${light}` : ''}
            <br/><span style="opacity:.65">Click for ADCS details</span></div>`;
    }, []);

    const pointerFilter = useCallback((_obj: object, d?: object) => (d as LayerDatum | undefined)?.kind !== 'overlay', []);

    // Fly to a satellite when it is selected
    useEffect(() => {
        const globe = globeRef.current;
        const entry = satellites.find((s) => s.id === selectedId);
        if (!globe || !entry) return;
        const g = geoAt(entry.satrec, new Date(getNow().getTime() + FLY_TO_MS));
        if (!g) return;
        globe.pointOfView({ lat: g.lat, lng: g.lng, altitude: Math.min(globe.pointOfView().altitude, 1.6) }, FLY_TO_MS);
        live.current.followHoldUntil = performance.now() + FLY_TO_MS + 100;
        // Only on a new selection, not when the satellite list refreshes
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId]);

    // Animation loop
    useEffect(() => {
        const ambient = new THREE.AmbientLight(0xa9b8da, 1.15);
        const sunLight = new THREE.DirectionalLight(0xfff4e2, 3.2);
        let lightsInstalled = false;

        const basis = new THREE.Matrix4();
        const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
        const r = new THREE.Vector3(), v = new THREE.Vector3();
        const sun = new THREE.Vector3(), local = new THREE.Vector3();
        const inverse = new THREE.Quaternion();
        const stationPos = new THREE.Vector3(), stationUp = new THREE.Vector3();

        let raf = 0;
        const frame = () => {
            raf = requestAnimationFrame(frame);
            const globe = globeRef.current;
            if (!globe) return;
            if (!lightsInstalled) {
                globe.lights([ambient, sunLight]);
                lightsInstalled = true;
            }
            const { selectedId, hoveredId, follow, station, globeMaterial } = live.current;
            const now = getNow();
            const gmst = gstime(now);

            // Sun: light the spacecraft and the day/night shader (globe axes are ECEF (Y, Z, X))
            const s = sunDirEcef(now);
            sun.set(s[1], s[2], s[0]);
            sunLight.position.copy(sun).multiplyScalar(1000);
            globeMaterial?.uniforms.sunDirection.value.copy(sun);

            const camera = globe.camera() as THREE.PerspectiveCamera;
            const viewHeight = globe.renderer().domElement.clientHeight || 1;
            const perPx = (2 * Math.tan((camera.fov * RAD) / 2)) / viewHeight; // world units per px at distance 1
            const globeRadius = globe.getGlobeRadius();

            let selected: SatelliteVisual | null = null;
            for (const [id, vis] of visuals.current) {
                if (!vis.group.parent) {
                    visuals.current.delete(id); // removed from the globe
                    continue;
                }
                const isSelected = id === selectedId;
                if (vis.isSelected !== isSelected) vis.setSelected(isSelected);
                if (vis.isHovered !== (id === hoveredId)) vis.setHovered(id === hoveredId);

                const state = stateAt(vis.satrec, now);
                if (!state) {
                    vis.group.visible = false;
                    continue;
                }
                vis.group.visible = true;

                const geo = eciToGeodetic(xyz(state.r), gmst);
                const lat = degreesLat(geo.latitude);
                const lng = degreesLong(geo.longitude);
                const c = globe.getCoords(lat, lng, geo.height / GLOBE_RADIUS_KM);
                vis.group.position.set(c.x, c.y, c.z);

                // LVLH attitude: X ram, Y −orbit normal, Z nadir (inertial velocity, Earth-fixed axes)
                const rE = eciToEcf(xyz(state.r), gmst);
                const vE = eciToEcf(xyz(state.v), gmst);
                r.set(rE.y, rE.z, rE.x);
                v.set(vE.y, vE.z, vE.x);
                Z.copy(r).normalize().negate();
                Y.crossVectors(r, v).normalize().negate();
                X.crossVectors(Y, Z);
                basis.makeBasis(X, Y, Z);
                vis.group.quaternion.setFromRotationMatrix(basis);

                const span = Math.max(MIN_SPAN, MODEL_PX * perPx * camera.position.distanceTo(vis.group.position));
                vis.group.scale.setScalar(span);
                vis.setScreenScale(perPx / span);

                const shadow = shadowAt(state.r, now);
                vis.setShadow(shadow);
                vis.info = { lat, lng, altKm: geo.height, shadow };

                if (isSelected) {
                    selected = vis;
                    local.copy(sun).applyQuaternion(inverse.copy(vis.group.quaternion).invert());
                    vis.setSunDirection(local);
                    vis.setNadirLength((vis.group.position.length() - globeRadius) / span);
                }
            }

            // Ground station marker, and the line of sight to the selected satellite when it is above the horizon
            const ov = overlay.current;
            if (ov) {
                if (station) {
                    const c = globe.getCoords(station.lat, station.lon, 0.004);
                    stationPos.set(c.x, c.y, c.z);
                    ov.setStation(station.name, stationPos);
                } else {
                    ov.setStation('', null);
                }
                ov.setScreenScale(perPx);
                let inView = false;
                if (station && selected?.group.visible) {
                    stationUp.copy(stationPos).normalize();
                    inView = local.copy(selected.group.position).sub(stationPos).dot(stationUp) > 0;
                }
                ov.setLineOfSight(inView ? stationPos : null, inView && selected ? selected.group.position : null);
            }

            if (follow && selected && performance.now() > live.current.followHoldUntil) {
                globe.pointOfView({ lat: selected.info.lat, lng: selected.info.lng, altitude: globe.pointOfView().altitude });
            }
        };
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
    }, [globeRef, getNow]);

    return { data, createObject, updateObject, tooltip, pointerFilter };
}
