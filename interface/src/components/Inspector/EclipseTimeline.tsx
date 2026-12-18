import type { Interval } from '../../lib/astro';
import { fmtUtc } from '../../lib/format';

type Pass = { aos: Date; los: Date; maxElevation: number };

type Props = {
    now: Date;
    spanMs: number;
    eclipses: Interval[];
    passes: Pass[];
};

const W = 340;
const H = 56;
const BAR_Y = 18, BAR_H = 14;
const PASS_Y = 5, PASS_H = 8;

/** Sunlit and eclipse spans, and station passes, from now to now + spanMs. */
const EclipseTimeline = ({ now, spanMs, eclipses, passes }: Props) => {
    const t0 = now.getTime();
    const t1 = t0 + spanMs;
    const x = (t: number) => (Math.min(Math.max(t, t0), t1) - t0) / spanMs * W;

    const hours: number[] = [];
    for (let t = Math.ceil(t0 / 3600e3) * 3600e3; t < t1; t += 3600e3) hours.push(t);

    return (
        <div className="mt-1 mb-2">
            <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Eclipse and pass timeline">
                <rect x={0} y={BAR_Y} width={W} height={BAR_H} rx={3} fill="#f5b942" opacity={0.85}>
                    <title>Sunlit</title>
                </rect>
                {eclipses.filter((e) => e.end.getTime() > t0 && e.start.getTime() < t1).map((e) => (
                    <rect key={e.start.getTime()} x={x(e.start.getTime())} y={BAR_Y} width={Math.max(1, x(e.end.getTime()) - x(e.start.getTime()))} height={BAR_H} fill="#26306b">
                        <title>{`Eclipse ${fmtUtc(e.start)}–${fmtUtc(e.end)} UTC (${((e.end.getTime() - e.start.getTime()) / 60e3).toFixed(1)} min)`}</title>
                    </rect>
                ))}
                {passes.filter((p) => p.los.getTime() > t0 && p.aos.getTime() < t1).map((p) => (
                    <rect key={p.aos.getTime()} x={x(p.aos.getTime())} y={PASS_Y} width={Math.max(2.5, x(p.los.getTime()) - x(p.aos.getTime()))} height={PASS_H} rx={1.5} fill="#5ef0a0">
                        <title>{`Station pass ${fmtUtc(p.aos)}–${fmtUtc(p.los)} UTC, max elevation ${p.maxElevation.toFixed(0)}°`}</title>
                    </rect>
                ))}
                {hours.map((t) => (
                    <g key={t}>
                        <line x1={x(t)} x2={x(t)} y1={BAR_Y - 2} y2={BAR_Y + BAR_H + 3} stroke="rgba(255,255,255,0.35)" strokeWidth={0.75} />
                        <text x={x(t)} y={H - 4} fill="#8b93a7" fontSize={9} textAnchor="middle" fontFamily="ui-monospace, monospace">
                            {new Date(t).toISOString().slice(11, 16)}
                        </text>
                    </g>
                ))}
                <path d={`M0 ${BAR_Y - 5} L4 ${BAR_Y - 1} L0 ${BAR_Y - 1} Z`} fill="#4dd0ff" />
                <line x1={0.5} x2={0.5} y1={BAR_Y - 4} y2={BAR_Y + BAR_H + 3} stroke="#4dd0ff" strokeWidth={1.5} />
            </svg>
            <div className="mt-0.5 flex gap-3 text-[10px] text-gray-500">
                <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#f5b942]" />Sunlit</span>
                <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#26306b] ring-1 ring-indigo-300/40" />Eclipse</span>
                <span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-[#5ef0a0]" />Station pass</span>
                <span className="ml-auto">now → +{(spanMs / 3600e3).toFixed(1)} h (UTC)</span>
            </div>
        </div>
    );
};

export default EclipseTimeline;
