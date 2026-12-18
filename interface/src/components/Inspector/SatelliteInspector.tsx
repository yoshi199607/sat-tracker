import { useMemo } from 'react';
import { IconButton, Tooltip } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import type { PassInfo } from '../../../electron/findPasses';
import { useCurrentTime } from '../../hooks/useCurrentTime';
import { adcsSnapshot, eclipseIntervals, tleInfo, type Station } from '../../lib/astro';
import { fmt, fmtAge, fmtClock, fmtHm, fmtInt, fmtLat, fmtLon, fmtSigned, fmtUtc, fmtUtcDateTime } from '../../lib/format';
import type { SatEntry } from '../../lib/types';
import EclipseTimeline from './EclipseTimeline';
import { Chip, CopyButton, Row, Section, Tile, VecRow } from './parts';

type Props = {
    sat: SatEntry;
    station: Station | null;
    passes: PassInfo[];
    follow: boolean;
    onToggleFollow: () => void;
    onClose: () => void;
};

const AXIS_LEGEND: [string, string][] = [['#ff5a5a', 'X ram'], ['#5cff8a', 'Y −orbit normal'], ['#5aa8ff', 'Z nadir'], ['#ffd54a', 'sun']];

const SatelliteInspector = ({ sat, station, passes, follow, onToggleFollow, onClose }: Props) => {
    const now = useCurrentTime();
    const date = useMemo(() => now.toJSDate(), [now]);
    const t = date.getTime();
    const snap = useMemo(() => adcsSnapshot(sat.satrec, date, station), [sat, date, station]);
    const tle = useMemo(() => tleInfo(sat.tle, sat.satrec), [sat]);

    // Eclipses over the next two orbits, recomputed once a minute
    const periodMs = ((2 * Math.PI) / sat.satrec.no) * 60e3;
    const spanMs = 2 * periodMs;
    const minute = Math.floor(t / 60e3);
    const eclipses = useMemo(() => eclipseIntervals(sat.satrec, new Date(minute * 60e3), spanMs + 2 * 60e3), [sat, minute, spanMs]);
    const current = eclipses.find((e) => e.start.getTime() <= t && e.end.getTime() > t);
    const nextEclipse = eclipses.find((e) => e.start.getTime() > t);
    const fullEclipse = eclipses.find((e) => !e.startsBefore && !e.endsAfter);
    const eclipseMin = fullEclipse ? (fullEclipse.end.getTime() - fullEclipse.start.getTime()) / 60e3 : null;

    const satPasses = useMemo(
        () => passes
            .filter((p) => p.satId === sat.id)
            .map((p) => ({ aos: new Date(p.aos), los: new Date(p.los), maxElevation: p.maxElevation, duration: p.duration }))
            .filter((p) => p.los.getTime() > t),
        [passes, sat.id, t],
    );
    const nextPass = satPasses[0];
    const ageDays = (t - tle.epoch.getTime()) / 86400e3;

    const header = (
        <div className="px-4 pt-3.5 pb-3">
            <div className="flex items-start justify-between">
                <div>
                    <div className="text-[19px] font-semibold leading-tight tracking-tight text-white">{sat.name}</div>
                    <div className="mt-0.5 text-[12px] text-gray-400">NORAD {sat.id} · {tle.cospar}</div>
                </div>
                <div className="-mt-1 -mr-1.5 flex items-center">
                    <Tooltip title={follow ? 'Stop following (F)' : 'Follow with the camera (F)'}>
                        <IconButton size="small" onClick={onToggleFollow} sx={{ color: follow ? '#4dd0ff' : 'rgba(255,255,255,0.55)' }}>
                            <MyLocationIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                    <Tooltip title="Close (Esc)">
                        <IconButton size="small" onClick={onClose} sx={{ color: 'rgba(255,255,255,0.55)' }}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </div>
            </div>
            {snap && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                    {snap.shadow >= 0.99 ? <Chip tone="eclipse">● Eclipse</Chip>
                        : snap.shadow > 0.01 ? <Chip tone="penumbra">◐ Penumbra {Math.round(snap.shadow * 100)}%</Chip>
                            : <Chip tone="sun">☀ Sunlit</Chip>}
                    {snap.station?.visible ? <Chip tone="good">▲ In view · El {fmt(snap.station.elDeg, 1)}°</Chip>
                        : nextPass ? <Chip tone="muted">AOS in {fmtClock(nextPass.aos.getTime() - t)}</Chip>
                            : station && <Chip tone="muted">No pass in 24 h</Chip>}
                    <Chip tone={ageDays < 2 ? 'good' : ageDays < 7 ? 'warn' : 'bad'}>TLE {fmtAge(ageDays)}</Chip>
                </div>
            )}
        </div>
    );

    return (
        <aside className="absolute top-[72px] right-4 bottom-4 z-20 flex w-[384px] flex-col overflow-hidden rounded-xl border border-white/10 bg-[#11141b]/90 text-[13px] text-gray-200 shadow-2xl backdrop-blur-md">
            {header}
            {!snap ? (
                <div className="px-4 pb-4 text-gray-400">SGP4 could not propagate this TLE to the current time (decayed or invalid elements). Try Refetch TLE in Settings.</div>
            ) : (
                <div className="flex-1 overflow-y-auto px-4 pb-3">
                    <div className="mb-2.5 grid grid-cols-3 gap-1.5">
                        <Tile label="Altitude" value={fmt(snap.altKm, 1)} unit="km" />
                        <Tile label="Speed" value={fmt(snap.speedKmS, 3)} unit="km/s" />
                        <Tile label="β angle" value={`${fmtSigned(snap.betaDeg, 1)}°`} hint="Angle between the orbit plane and the sun vector" />
                        <Tile
                            label={current ? 'Eclipse exit' : 'Eclipse in'}
                            value={current ? fmtClock(current.end.getTime() - t) : nextEclipse ? fmtClock(nextEclipse.start.getTime() - t) : 'none'}
                            tone={current ? 'dark' : 'default'}
                        />
                        <Tile label="Orbit rate" value={fmt(snap.orbitRateDegS, 4)} unit="°/s" hint="Angular rate of the LVLH frame: the pitch rate a nadir-pointing spacecraft holds" />
                        <Tile
                            label="Station"
                            value={snap.station?.visible ? `El ${fmt(snap.station.elDeg, 0)}°` : nextPass ? fmtClock(nextPass.aos.getTime() - t) : '—'}
                            tone={snap.station?.visible ? 'good' : 'default'}
                            hint={snap.station?.visible ? 'Elevation seen from the ground station' : 'Time to the next pass over the ground station'}
                        />
                    </div>

                    <Section title="Reference attitude" note="nadir · LVLH">
                        <p className="mb-1 text-[11px] leading-snug text-gray-500">
                            Computed for a nadir-pointing, velocity-aligned spacecraft from the orbit. Not telemetry.
                        </p>
                        <VecRow
                            label="q J2000 → LVLH"
                            values={snap.qJ2000ToLvlh}
                            names={['x', 'y', 'z', 'w']}
                            digits={6}
                            hint="Scalar last, w ≥ 0. Its attitude matrix maps J2000 components to LVLH; read as a Hamilton quaternion it rotates the LVLH axes into J2000."
                        />
                        <VecRow
                            label="ω LVLH/inertial"
                            unit="°/s, LVLH"
                            values={snap.omegaLvlhDegS}
                            digits={4}
                            hint="Angular velocity of the LVLH frame relative to inertial space, in LVLH: a nadir-pointing spacecraft rotates at this rate about −Y."
                        />
                        <VecRow label="Sun vector" unit="LVLH" values={snap.sunLvlh} digits={4} hint="Unit vector from the satellite to the sun, in LVLH." />
                        <VecRow
                            label="Magnetic field"
                            unit="nT, LVLH"
                            values={snap.bLvlhNt}
                            digits={0}
                            extra={<span className="mr-1">|B| {fmtInt(snap.bMagNt)} nT</span>}
                            hint="Tilted-dipole model (IGRF-13, degree 1). Expect 10–25 % error, most near the South Atlantic Anomaly."
                        />
                        {station && snap.station && (
                            <VecRow
                                label={`To ${station.name}`}
                                unit="LVLH"
                                values={snap.station.lvlhDir}
                                digits={4}
                                extra={<span className="mr-1">off-nadir {fmt(snap.station.offNadirDeg, 1)}°</span>}
                                hint="Unit vector from the satellite to the ground station in LVLH, and its angle from nadir."
                            />
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                            {AXIS_LEGEND.map(([color, text]) => (
                                <span key={text} className="inline-flex items-center gap-1">
                                    <span className="inline-block h-[3px] w-3 rounded" style={{ background: color }} />{text}
                                </span>
                            ))}
                        </div>
                    </Section>

                    <Section title="Sun & eclipse" note={`β ${fmtSigned(snap.betaDeg, 1)}°`}>
                        <EclipseTimeline now={date} spanMs={spanMs} eclipses={eclipses} passes={satPasses} />
                        <Row
                            label="Illumination"
                            value={snap.shadow >= 0.99 ? 'Umbra' : snap.shadow > 0.01 ? `Penumbra, ${Math.round(snap.shadow * 100)}% hidden` : 'Sunlit'}
                        />
                        <Row
                            label={current ? 'Eclipse exit' : 'Next eclipse'}
                            value={current ? `${fmtUtc(current.end)} · in ${fmtClock(current.end.getTime() - t)}`
                                : nextEclipse ? `${fmtUtc(nextEclipse.start)} · in ${fmtClock(nextEclipse.start.getTime() - t)}` : 'none in 2 orbits'}
                            unit={current || nextEclipse ? 'UTC' : undefined}
                        />
                        <Row label="Eclipse duration" value={eclipseMin != null ? fmt(eclipseMin, 1) : '—'} unit="min" />
                        <Row
                            label="Sunlit fraction"
                            value={eclipseMin != null ? fmt(100 * (1 - (eclipseMin * 60e3) / periodMs), 1) : eclipses.length === 0 ? '100' : '—'}
                            unit="% of orbit"
                        />
                        <Row label="β angle" value={fmtSigned(snap.betaDeg, 2)} unit="°" hint="Angle between the orbit plane and the sun vector." />
                        <Row
                            label="Eclipse-free when"
                            value={`|β| > ${fmt(snap.betaCritDeg, 1)}`}
                            unit="°"
                            hint="Above this β the orbit never enters the Earth's shadow (circular-orbit approximation)."
                        />
                        <Row
                            label="Sun elevation at nadir"
                            value={fmtSigned(snap.nadirSolarElevDeg, 1)}
                            unit="°"
                            hint="Sun elevation seen from the sub-satellite point. Below 0, the ground beneath is dark."
                        />
                        <Row
                            label="LTAN"
                            value={fmtHm(snap.ltanHours)}
                            unit={`LTDN ${fmtHm(snap.ltanHours + 12)}`}
                            hint="Mean local solar time at the ascending and descending nodes."
                        />
                    </Section>

                    <Section title="Orbit" note="SGP4 mean elements, now">
                        <Row label="Semi-major axis" value={fmt(snap.aKm, 1)} unit="km" />
                        <Row label="Eccentricity" value={snap.ecc.toFixed(5)} />
                        <Row label="Inclination" value={fmt(snap.incDeg, 3)} unit="°" />
                        <Row label="RAAN" value={fmt(snap.raanDeg, 3)} unit="°" />
                        <Row label="Arg. of perigee" value={fmt(snap.argpDeg, 2)} unit="°" />
                        <Row label="Arg. of latitude" value={fmt(snap.argLatDeg, 2)} unit="°" hint="Angle in the orbit plane from the ascending node to the satellite (u = ω + ν)." />
                        <Row label="Period" value={fmt(snap.periodMin, 2)} unit={`min · ${fmt(snap.revPerDay, 3)} rev/day`} />
                        <Row label="Apogee / perigee" value={`${fmt(snap.apogeeKm, 1)} / ${fmt(snap.perigeeKm, 1)}`} unit="km" />
                        <Row
                            label="Node drift"
                            value={fmtSigned(snap.nodeRateDegDay, 4)}
                            unit={`°/day · SSO Δ ${fmtSigned(snap.ssoDeltaDegDay, 4)}`}
                            hint="J2 secular drift of the ascending node. Sun-synchronous is +0.9856 °/day."
                        />
                        <Row
                            label="Ground-track heading"
                            value={fmt(snap.headingDeg, 1)}
                            unit={`° · ${snap.ascending ? 'ascending' : 'descending'}`}
                            hint="Direction the sub-satellite point moves over the ground, clockwise from north."
                        />
                    </Section>

                    <Section title="State vector" note="J2000">
                        <VecRow label="Position r" unit="km" values={snap.rJ2000} digits={3} />
                        <VecRow label="Velocity v" unit="km/s" values={snap.vJ2000} digits={5} />
                        <Row label="Sub-satellite point" value={`${fmtLat(snap.latDeg)}, ${fmtLon(snap.lonDeg)}`} />
                        <Row
                            label="Altitude"
                            value={fmt(snap.altKm, 2)}
                            unit={`km · ${fmtSigned(snap.radialRateKmS * 1000, 1)} m/s`}
                            hint="Geodetic altitude above WGS-84, and the radial velocity."
                        />
                        <Row label="Inertial speed" value={fmt(snap.speedKmS, 4)} unit="km/s" />
                        <Row label="Ground speed" value={fmt(snap.groundSpeedKmS, 3)} unit="km/s" hint="Speed of the sub-satellite point over the rotating Earth." />
                    </Section>

                    <Section title="Ground station" note={station?.name}>
                        {station && snap.station ? (
                            <>
                                <Row label="Azimuth / elevation" value={`${fmt(snap.station.azDeg, 1)}° / ${fmtSigned(snap.station.elDeg, 1)}°`} />
                                <Row label="Range" value={fmtInt(snap.station.rangeKm)} unit="km" />
                                <Row label="Range rate" value={fmtSigned(snap.station.rangeRateKmS, 3)} unit="km/s" hint="Positive when the satellite moves away from the station." />
                                <Row
                                    label="Off-nadir to station"
                                    value={fmt(snap.station.offNadirDeg, 1)}
                                    unit="°"
                                    hint="Angle at the satellite between nadir and the station: how far a nadir-pointing payload must slew to point at it."
                                />
                                <div className="mt-2 mb-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-500">Next passes (AOS–LOS UTC)</div>
                                {satPasses.length === 0 && (
                                    <div className="text-gray-500">None above {station.minElevation}° in the next 24 h.</div>
                                )}
                                {satPasses.slice(0, 3).map((p) => (
                                    <div key={p.aos.getTime()} className="flex justify-between py-[2px] font-mono text-[12px] tabular-nums">
                                        <span className={p.aos.getTime() <= t ? 'text-emerald-300' : 'text-gray-100'}>
                                            {fmtUtc(p.aos)}–{fmtUtc(p.los)}
                                        </span>
                                        <span className="text-gray-400">max {fmt(p.maxElevation, 0)}° · {fmtClock(p.duration * 1000)}</span>
                                    </div>
                                ))}
                            </>
                        ) : (
                            <div className="text-gray-500">No ground station configured.</div>
                        )}
                    </Section>

                    <Section title="TLE" note={`age ${fmtAge(ageDays)}`} defaultOpen={false}>
                        <Row label="Epoch" value={fmtUtcDateTime(tle.epoch)} unit="UTC" />
                        <Row label="Revolution at epoch" value={Number.isFinite(tle.revAtEpoch) ? String(tle.revAtEpoch) : '—'} />
                        <Row label="B*" value={tle.bstar.toExponential(4)} unit="1/ER" />
                        <div className="relative mt-1.5 rounded bg-black/30 py-1.5 pr-7 pl-2">
                            <pre className="overflow-x-auto font-mono text-[10px] leading-snug text-gray-300">{sat.tle.line1}{'\n'}{sat.tle.line2}</pre>
                            <span className="absolute top-1 right-1"><CopyButton text={`${sat.name}\n${sat.tle.line1}\n${sat.tle.line2}`} title="Copy TLE" /></span>
                        </div>
                    </Section>

                    <p className="mt-2 border-t border-white/[0.07] pt-2 text-[10.5px] leading-snug text-gray-500">
                        SGP4 on the CelesTrak TLE (TEME). J2000 via IAU-76 precession; nutation (&lt; 0.01°) neglected.
                        LVLH: X ram, Y −orbit normal, Z nadir. Values refresh every second.
                    </p>
                </div>
            )}
        </aside>
    );
};

export default SatelliteInspector;
