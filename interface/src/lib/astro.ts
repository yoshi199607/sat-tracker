// Orbit, sun, frame and magnetic-field calculations for the satellite inspector.
//
// Frames:
// - SGP4 states are in TEME (true equator, mean equinox of date).
// - J2000 values come from TEME through IAU-76 precession only. TEME differs from
//   mean-of-date by nutation and the equation of the equinoxes (< 0.01°), which is
//   neglected; that is below the accuracy of a TLE.
// - LVLH (local vertical, local horizontal): X ≈ velocity (ram), Y = −orbit normal,
//   Z = nadir. This is the reference attitude of a nadir-pointing spacecraft.
// - Quaternions are scalar-last [x, y, z, w]. q(J2000→LVLH) gives the attitude matrix
//   A that maps J2000 components to LVLH components; read as a Hamilton quaternion it
//   rotates LVLH axes into J2000. w is kept ≥ 0.
import {
    degreesLat,
    degreesLong,
    ecfToEci,
    ecfToLookAngles,
    eciToEcf,
    eciToEcfVelocity,
    eciToGeodetic,
    geodeticToEcf,
    gstime,
    jday,
    propagate,
    shadowFraction,
    sunPos,
    type SatRec,
} from 'satellite.js';
import type { TLEEntry } from '../../electron/tle';

export type Vec3 = [number, number, number];
export type Mat3 = [Vec3, Vec3, Vec3]; // rows
export type Quat = [number, number, number, number]; // [x, y, z, w]

export const DEG = 180 / Math.PI;
export const RAD = Math.PI / 180;
const RE_WGS84 = 6378.137; // km
const RE_SGP4 = 6378.135; // km, WGS-72 radius SGP4 expresses mean elements in
const J2 = 1.08262668e-3;
const AU_KM = 149597870.7;
const SSO_NODE_RATE = 360 / 365.2421897; // °/day

/** Radius the globe is drawn with: a point at altitude h km is drawn at h / GLOBE_RADIUS_KM globe radii. */
export const GLOBE_RADIUS_KM = 6371;

// ---------- vectors and matrices ----------

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => scale(a, 1 / norm(a));
export const mulMV = (m: Mat3, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
export const transpose = (m: Mat3): Mat3 => [
    [m[0][0], m[1][0], m[2][0]],
    [m[0][1], m[1][1], m[2][1]],
    [m[0][2], m[1][2], m[2][2]],
];
export const mulMM = (a: Mat3, b: Mat3): Mat3 => {
    const bt = transpose(b);
    return [
        [dot(a[0], bt[0]), dot(a[0], bt[1]), dot(a[0], bt[2])],
        [dot(a[1], bt[0]), dot(a[1], bt[1]), dot(a[1], bt[2])],
        [dot(a[2], bt[0]), dot(a[2], bt[1]), dot(a[2], bt[2])],
    ];
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;
export const wrap180 = (deg: number) => wrap360(deg + 180) - 180;
const angleDeg = (a: Vec3, b: Vec3) => Math.acos(clamp(dot(unit(a), unit(b)), -1, 1)) * DEG;
const vec = (p: { x: number; y: number; z: number }): Vec3 => [p.x, p.y, p.z];
const xyz = (a: Vec3) => ({ x: a[0], y: a[1], z: a[2] });

/** Frame (passive) rotation about axis 2 by `a` radians (Vallado ROT2). */
const rot2 = (a: number): Mat3 => {
    const c = Math.cos(a), s = Math.sin(a);
    return [[c, 0, -s], [0, 1, 0], [s, 0, c]];
};
/** Frame (passive) rotation about axis 3 by `a` radians (Vallado ROT3). */
const rot3 = (a: number): Mat3 => {
    const c = Math.cos(a), s = Math.sin(a);
    return [[c, s, 0], [-s, c, 0], [0, 0, 1]];
};

/**
 * IAU-76 precession: returns P with r_J2000 = P · r_MOD (Vallado eq. 3-88).
 * TT is taken as UTC; the ~69 s difference changes P by ~1e-9 rad.
 */
export function precessionModToJ2000(date: Date): Mat3 {
    const T = (jday(date) - 2451545.0) / 36525;
    const as = RAD / 3600;
    const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as;
    const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as;
    const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as;
    return mulMM(mulMM(rot3(zeta), rot2(-theta)), rot3(z));
}

/** Rows are the LVLH axes (X ram, Y −orbit normal, Z nadir) expressed in the frame of r and v. */
export function lvlhAxes(r: Vec3, v: Vec3): Mat3 {
    const z = unit(scale(r, -1));
    const y = unit(scale(cross(r, v), -1));
    const x = cross(y, z);
    return [x, y, z];
}

/** Scalar-last quaternion of an attitude matrix A (Shepperd's method). */
export function dcmToQuat(A: Mat3): Quat {
    const tr = A[0][0] + A[1][1] + A[2][2];
    let q: Quat;
    if (tr > 0) {
        const w = 0.5 * Math.sqrt(1 + tr);
        const f = 1 / (4 * w);
        q = [(A[1][2] - A[2][1]) * f, (A[2][0] - A[0][2]) * f, (A[0][1] - A[1][0]) * f, w];
    } else if (A[0][0] >= A[1][1] && A[0][0] >= A[2][2]) {
        const x = 0.5 * Math.sqrt(1 + A[0][0] - A[1][1] - A[2][2]);
        const f = 1 / (4 * x);
        q = [x, (A[0][1] + A[1][0]) * f, (A[0][2] + A[2][0]) * f, (A[1][2] - A[2][1]) * f];
    } else if (A[1][1] >= A[2][2]) {
        const y = 0.5 * Math.sqrt(1 - A[0][0] + A[1][1] - A[2][2]);
        const f = 1 / (4 * y);
        q = [(A[0][1] + A[1][0]) * f, y, (A[1][2] + A[2][1]) * f, (A[2][0] - A[0][2]) * f];
    } else {
        const z = 0.5 * Math.sqrt(1 - A[0][0] - A[1][1] + A[2][2]);
        const f = 1 / (4 * z);
        q = [(A[0][2] + A[2][0]) * f, (A[1][2] + A[2][1]) * f, z, (A[0][1] - A[1][0]) * f];
    }
    const n = Math.hypot(...q) * (q[3] < 0 ? -1 : 1);
    return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

/** Attitude matrix of a scalar-last quaternion (inverse of dcmToQuat). */
export function quatToDcm([x, y, z, w]: Quat): Mat3 {
    return [
        [w * w + x * x - y * y - z * z, 2 * (x * y + w * z), 2 * (x * z - w * y)],
        [2 * (x * y - w * z), w * w - x * x + y * y - z * z, 2 * (y * z + w * x)],
        [2 * (x * z + w * y), 2 * (y * z - w * x), w * w - x * x - y * y + z * z],
    ];
}

// ---------- sun, shadow, magnetic field ----------

/** Sun position, km, mean equator of date (Vallado low-precision model, ~0.01°). */
export function sunEci(date: Date): Vec3 {
    return scale(vec(sunPos(jday(date)).rsun), AU_KM);
}

/** Fraction of the sun's disc hidden by the Earth: 0 sunlit, 1 umbra. */
export function shadowAt(r: Vec3, date: Date): number {
    return shadowFraction(sunPos(jday(date)).rsun, xyz(r));
}

// IGRF-13 degree-1 (dipole) Gauss coefficients at 2020.0 and their secular variation.
const IGRF_DIPOLE = { epoch: 2020, g10: -29404.8, g11: -1450.9, h11: 4652.5, dg10: 5.7, dg11: 7.4, dh11: -25.9 };
const IGRF_REF_RADIUS = 6371.2; // km

/**
 * Tilted-dipole approximation of the geomagnetic field, nT, in ECEF axes.
 * Degree-1 IGRF only: expect 10–25 % error, most near the South Atlantic Anomaly.
 */
export function dipoleFieldEcef(rEcf: Vec3, date: Date): Vec3 {
    const years = (date.getTime() - Date.UTC(IGRF_DIPOLE.epoch, 0, 1)) / (365.25 * 86400e3);
    const g: Vec3 = [
        IGRF_DIPOLE.g11 + IGRF_DIPOLE.dg11 * years,
        IGRF_DIPOLE.h11 + IGRF_DIPOLE.dh11 * years,
        IGRF_DIPOLE.g10 + IGRF_DIPOLE.dg10 * years,
    ];
    const r = norm(rEcf);
    const rh = scale(rEcf, 1 / r);
    const k = (IGRF_REF_RADIUS / r) ** 3;
    return scale(sub(scale(rh, 3 * dot(g, rh)), g), k);
}

// ---------- propagation ----------

export interface EciState {
    r: Vec3; // km, TEME
    v: Vec3; // km/s, TEME
    mean: { am: number; em: number; im: number; Om: number; om: number; mm: number; nm: number };
}

export function stateAt(satrec: SatRec, date: Date): EciState | null {
    const pv = propagate(satrec, date);
    if (!pv || !pv.position || !pv.velocity) return null;
    return { r: vec(pv.position), v: vec(pv.velocity), mean: pv.meanElements };
}

/** Geodetic sub-satellite point and altitude, with the altitude in globe radii for drawing. */
export function geoAt(satrec: SatRec, date: Date): { lat: number; lng: number; altKm: number; alt: number } | null {
    const s = stateAt(satrec, date);
    if (!s) return null;
    const g = eciToGeodetic(xyz(s.r), gstime(date));
    return { lat: degreesLat(g.latitude), lng: degreesLong(g.longitude), altKm: g.height, alt: g.height / GLOBE_RADIUS_KM };
}

// ---------- the inspector snapshot ----------

export interface Station {
    name: string;
    lat: number; // °
    lon: number; // °
    height: number; // m
    minElevation: number; // °
}

export interface AdcsSnapshot {
    date: Date;
    // position and motion
    latDeg: number;
    lonDeg: number;
    altKm: number;
    speedKmS: number; // inertial
    groundSpeedKmS: number; // sub-satellite point over the ground
    radialRateKmS: number; // altitude rate
    headingDeg: number; // ground-track heading, from north
    ascending: boolean;
    argLatDeg: number; // argument of latitude u
    rJ2000: Vec3;
    vJ2000: Vec3;
    // orbit
    orbitRateDegS: number; // LVLH angular rate magnitude, |h| / r²
    periodMin: number;
    revPerDay: number;
    aKm: number;
    ecc: number;
    incDeg: number;
    raanDeg: number;
    argpDeg: number;
    meanAnomalyDeg: number;
    apogeeKm: number;
    perigeeKm: number;
    nodeRateDegDay: number; // J2 secular RAAN drift
    ssoDeltaDegDay: number; // node rate minus the sun-synchronous rate
    ltanHours: number; // mean local time of the ascending node
    // sun
    shadow: number; // 0 sunlit … 1 umbra
    betaDeg: number;
    betaCritDeg: number; // |β| above this: no eclipse (circular orbit)
    sunLvlh: Vec3; // unit vector, satellite → sun
    nadirSolarElevDeg: number; // sun elevation at the sub-satellite point
    // reference attitude (nadir pointing)
    qJ2000ToLvlh: Quat;
    omegaLvlhDegS: Vec3; // angular velocity of LVLH w.r.t. inertial, in LVLH
    // magnetic field (dipole)
    bLvlhNt: Vec3;
    bMagNt: number;
    // ground station
    station: {
        azDeg: number;
        elDeg: number;
        rangeKm: number;
        rangeRateKmS: number;
        visible: boolean;
        offNadirDeg: number; // angle at the satellite between nadir and the station
        lvlhDir: Vec3; // unit vector, satellite → station, in LVLH
    } | null;
}

export function adcsSnapshot(satrec: SatRec, date: Date, station: Station | null): AdcsSnapshot | null {
    const s = stateAt(satrec, date);
    if (!s) return null;
    const { r, v, mean } = s;
    const gmst = gstime(date);
    const geo = eciToGeodetic(xyz(r), gmst);
    const rEcf = vec(eciToEcf(xyz(r), gmst));
    const vEcf = vec(eciToEcfVelocity(xyz(r), xyz(v), gmst));

    const rMag = norm(r);
    const rHat = scale(r, 1 / rMag);
    const h = cross(r, v);
    const hHat = unit(h);

    // Ground-relative motion, in the local east/north/up frame of the sub-satellite point
    const up = unit(rEcf);
    const east = unit(cross([0, 0, 1], up));
    const north = cross(up, east);
    const horiz = sub(vEcf, scale(up, dot(vEcf, up)));
    const surfaceRadius = rMag - geo.height;

    // Argument of latitude: angle from the ascending node to the satellite, in the orbit plane
    const node = cross([0, 0, 1], h);
    const nHat: Vec3 = norm(node) > 1e-9 ? unit(node) : [1, 0, 0];
    const argLat = wrap360(Math.atan2(dot(r, cross(hHat, nHat)), dot(r, nHat)) * DEG);

    // Mean elements (SGP4, at this date)
    const aKm = mean.am * RE_SGP4;
    const nRadS = mean.nm / 60;
    const p = aKm * (1 - mean.em * mean.em);
    const nodeRate = -1.5 * nRadS * J2 * (RE_WGS84 / p) ** 2 * Math.cos(mean.im) * DEG * 86400;
    const T = (jday(date) - 2451545.0) / 36525;
    const meanSunRa = wrap360(280.46 + 36000.77 * T);
    const ltan = wrap360((12 + (wrap360(mean.Om * DEG) - meanSunRa) / 15) * 15) / 15;

    // Sun
    const sunKm = sunEci(date);
    const sHat = unit(sunKm);
    const satToSun = unit(sub(sunKm, r));

    // Reference attitude
    const C = lvlhAxes(r, v); // TEME → LVLH
    const P = precessionModToJ2000(date); // TEME (≈ MOD) → J2000
    const q = dcmToQuat(mulMM(C, transpose(P))); // J2000 → LVLH
    const omega0 = norm(h) / (rMag * rMag);

    // Magnetic field
    const bTeme = vec(ecfToEci(xyz(dipoleFieldEcef(rEcf, date)), gmst));
    const bLvlh = mulMV(C, bTeme);

    let stationGeom: AdcsSnapshot['station'] = null;
    if (station) {
        const obs = { latitude: station.lat * RAD, longitude: station.lon * RAD, height: station.height / 1000 };
        const look = ecfToLookAngles(obs, xyz(rEcf));
        const stEcf = vec(geodeticToEcf(obs));
        const rho = sub(rEcf, stEcf);
        const range = norm(rho);
        const toStation = scale(rho, -1 / range);
        stationGeom = {
            azDeg: look.azimuth * DEG,
            elDeg: look.elevation * DEG,
            rangeKm: range,
            rangeRateKmS: dot(rho, vEcf) / range,
            visible: look.elevation > 0,
            offNadirDeg: angleDeg(scale(up, -1), toStation),
            lvlhDir: mulMV(C, vec(ecfToEci(xyz(toStation), gmst))),
        };
    }

    return {
        date,
        latDeg: degreesLat(geo.latitude),
        lonDeg: degreesLong(geo.longitude),
        altKm: geo.height,
        speedKmS: norm(v),
        groundSpeedKmS: norm(horiz) * (surfaceRadius / rMag),
        radialRateKmS: dot(v, rHat),
        headingDeg: wrap360(Math.atan2(dot(horiz, east), dot(horiz, north)) * DEG),
        ascending: v[2] > 0,
        argLatDeg: argLat,
        rJ2000: mulMV(P, r),
        vJ2000: mulMV(P, v),
        orbitRateDegS: omega0 * DEG,
        periodMin: (2 * Math.PI) / mean.nm,
        revPerDay: (mean.nm * 1440) / (2 * Math.PI),
        aKm,
        ecc: mean.em,
        incDeg: mean.im * DEG,
        raanDeg: wrap360(mean.Om * DEG),
        argpDeg: wrap360(mean.om * DEG),
        meanAnomalyDeg: wrap360(mean.mm * DEG),
        apogeeKm: aKm * (1 + mean.em) - RE_WGS84,
        perigeeKm: aKm * (1 - mean.em) - RE_WGS84,
        nodeRateDegDay: nodeRate,
        ssoDeltaDegDay: nodeRate - SSO_NODE_RATE,
        ltanHours: ltan,
        shadow: shadowFraction(sunPos(jday(date)).rsun, xyz(r)),
        betaDeg: Math.asin(clamp(dot(hHat, sHat), -1, 1)) * DEG,
        betaCritDeg: Math.asin(RE_WGS84 / rMag) * DEG,
        sunLvlh: mulMV(C, satToSun),
        nadirSolarElevDeg: 90 - angleDeg(rHat, sHat),
        qJ2000ToLvlh: q,
        omegaLvlhDegS: [0, -omega0 * DEG, 0],
        bLvlhNt: bLvlh,
        bMagNt: norm(bLvlh),
        station: stationGeom,
    };
}

// ---------- eclipses over time ----------

export interface Interval {
    start: Date;
    end: Date;
    /** The interval was already under way at the start of the search window. */
    startsBefore: boolean;
    /** The interval had not ended by the end of the search window. */
    endsAfter: boolean;
}

/**
 * Eclipse intervals in [from, from + spanMs]. A satellite counts as eclipsed once
 * half the sun's disc is hidden (mid-penumbra, which lasts ~10 s in LEO), and the
 * entry and exit times are refined to 1 s.
 */
export function eclipseIntervals(satrec: SatRec, from: Date, spanMs: number, stepMs = 20_000): Interval[] {
    const t0 = from.getTime();
    const inShadow = (t: number) => {
        const s = stateAt(satrec, new Date(t));
        return s ? shadowAt(s.r, new Date(t)) >= 0.5 : false;
    };
    const refine = (lo: number, hi: number, loValue: boolean) => {
        while (hi - lo > 1000) {
            const mid = (lo + hi) / 2;
            if (inShadow(mid) === loValue) lo = mid; else hi = mid;
        }
        return (lo + hi) / 2;
    };

    const result: Interval[] = [];
    let prevT = t0;
    let prev = inShadow(t0);
    let start: number | null = prev ? t0 : null;
    for (let t = t0 + stepMs; t <= t0 + spanMs; t += stepMs) {
        const cur = inShadow(t);
        if (cur !== prev) {
            const edge = refine(prevT, t, prev);
            if (cur) {
                start = edge;
            } else if (start !== null) {
                result.push({ start: new Date(start), end: new Date(edge), startsBefore: start === t0, endsAfter: false });
                start = null;
            }
        }
        prev = cur;
        prevT = t;
    }
    if (start !== null) {
        result.push({ start: new Date(start), end: new Date(t0 + spanMs), startsBefore: start === t0, endsAfter: true });
    }
    return result;
}

// ---------- tracks and footprints for drawing ----------

/** [lat, lng, alt (globe radii)] points between two times. */
export function trackPoints(satrec: SatRec, fromMs: number, toMs: number, stepMs: number, surface = false): [number, number, number][] {
    const points: [number, number, number][] = [];
    for (let t = fromMs; t <= toMs + 1; t += stepMs) {
        const g = geoAt(satrec, new Date(t));
        if (g) points.push([g.lat, g.lng, surface ? 0.003 : g.alt]);
    }
    return points;
}

/**
 * Ground circle from which the satellite is at least `minElevationDeg` above the horizon
 * (spherical Earth), as [lat, lng] points.
 */
export function footprint(latDeg: number, lngDeg: number, altKm: number, minElevationDeg: number, n = 120): [number, number][] {
    const eps = minElevationDeg * RAD;
    const lambda = Math.acos((GLOBE_RADIUS_KM / (GLOBE_RADIUS_KM + altKm)) * Math.cos(eps)) - eps;
    const phi1 = latDeg * RAD;
    const lam1 = lngDeg * RAD;
    const points: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
        const brg = (2 * Math.PI * i) / n;
        const phi2 = Math.asin(Math.sin(phi1) * Math.cos(lambda) + Math.cos(phi1) * Math.sin(lambda) * Math.cos(brg));
        const lam2 = lam1 + Math.atan2(Math.sin(brg) * Math.sin(lambda) * Math.cos(phi1), Math.cos(lambda) - Math.sin(phi1) * Math.sin(phi2));
        points.push([phi2 * DEG, wrap180(lam2 * DEG)]);
    }
    return points;
}

// ---------- TLE metadata ----------

export interface TleInfo {
    noradId: string;
    cospar: string; // international designator, e.g. 2021-059AB
    epoch: Date;
    revAtEpoch: number;
    bstar: number; // 1 / earth radii
}

export function tleInfo(tle: TLEEntry, satrec: SatRec): TleInfo {
    const intl = tle.line1.substring(9, 17).trim();
    const yy = parseInt(intl.slice(0, 2), 10);
    const cospar = intl && !Number.isNaN(yy)
        ? `${yy < 57 ? 2000 + yy : 1900 + yy}-${intl.slice(2, 5)}${intl.slice(5)}`
        : '—';
    return {
        noradId: tle.line1.substring(2, 7).trim(),
        cospar,
        epoch: new Date((satrec.jdsatepoch - 2440587.5) * 86400e3),
        revAtEpoch: parseInt(tle.line2.substring(63, 68), 10),
        bstar: satrec.bstar,
    };
}

// ---------- the sun direction for the globe ----------

/** Unit vector toward the sun in Earth-fixed axes (ECEF), for lighting and the terminator. */
export function sunDirEcef(date: Date): Vec3 {
    return unit(vec(eciToEcf(xyz(sunEci(date)), gstime(date))));
}
