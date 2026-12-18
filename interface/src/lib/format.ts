const MINUS = '−';
const pad = (n: number) => String(n).padStart(2, '0');

/** Fixed decimals with a true minus sign; '—' when not a finite number. */
export function fmt(x: number | null | undefined, digits = 1): string {
    if (x == null || !Number.isFinite(x)) return '—';
    const s = Math.abs(x).toFixed(digits);
    return (x < 0 && Number(s) !== 0 ? MINUS : '') + s;
}

/** Like fmt, with an explicit + for positive values. */
export function fmtSigned(x: number | null | undefined, digits = 1): string {
    if (x == null || !Number.isFinite(x)) return '—';
    const s = fmt(x, digits);
    return s.startsWith(MINUS) || Number(s) === 0 ? s : `+${s}`;
}

/** Grouped thousands, e.g. 31 275. */
export function fmtInt(x: number | null | undefined): string {
    if (x == null || !Number.isFinite(x)) return '—';
    const s = Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (x < 0 ? MINUS : '') + s;
}

/** Countdown or duration: m:ss, or h:mm:ss from an hour up. */
export function fmtClock(ms: number): string {
    const t = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = t % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** HH:mm:ss UTC */
export const fmtUtc = (d: Date) => d.toISOString().slice(11, 19);

/** yyyy-MM-dd HH:mm:ss UTC */
export const fmtUtcDateTime = (d: Date) => `${d.toISOString().slice(0, 10)} ${fmtUtc(d)}`;

/** Hours of the day as HH:mm. */
export function fmtHm(hours: number): string {
    const total = ((Math.round(hours * 60) % 1440) + 1440) % 1440;
    return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** Age in hours under a day, else days. */
export const fmtAge = (days: number) => (days < 1 ? `${(days * 24).toFixed(1)} h` : `${days.toFixed(1)} d`);

/** Latitude/longitude with hemisphere letters. */
export const fmtLat = (deg: number) => `${Math.abs(deg).toFixed(2)}° ${deg >= 0 ? 'N' : 'S'}`;
export const fmtLon = (deg: number) => `${Math.abs(deg).toFixed(2)}° ${deg >= 0 ? 'E' : 'W'}`;
