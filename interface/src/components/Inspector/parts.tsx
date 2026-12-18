import { useState, type ReactNode } from 'react';
import { Tooltip } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { fmtSigned } from '../../lib/format';

export function CopyButton({ text, title = 'Copy' }: { text: string; title?: string }) {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
        });
    };
    return (
        <Tooltip title={copied ? 'Copied' : title} placement="left">
            <button
                onClick={copy}
                className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded text-gray-500 hover:bg-white/10 hover:text-gray-200"
            >
                {copied ? <CheckIcon sx={{ fontSize: 13 }} /> : <ContentCopyIcon sx={{ fontSize: 12 }} />}
            </button>
        </Tooltip>
    );
}

export function Section({ title, note, defaultOpen = true, children }: { title: string; note?: string; defaultOpen?: boolean; children: ReactNode }) {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <section className="border-t border-white/[0.07] pt-2.5 pb-2">
            <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-1.5 text-left">
                <ExpandMoreIcon sx={{ fontSize: 16, transition: 'transform 150ms', transform: open ? 'none' : 'rotate(-90deg)' }} className="text-gray-500" />
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-400">{title}</span>
                {note && <span className="ml-auto truncate pl-2 text-[11px] text-gray-500">{note}</span>}
            </button>
            {open && <div className="mt-1.5">{children}</div>}
        </section>
    );
}

/** A labelled value: label left, value (monospace) and unit right. */
export function Row({ label, value, unit, hint, copy }: { label: ReactNode; value: ReactNode; unit?: string; hint?: string; copy?: string }) {
    const content = (
        <div className="flex items-baseline justify-between gap-3 py-[3px]">
            <span className="shrink-0 text-gray-400">{label}</span>
            <span className="flex items-baseline gap-1 text-right font-mono tabular-nums text-gray-100">
                {value}
                {unit && <span className="font-sans text-[11px] text-gray-500">{unit}</span>}
                {copy && <CopyButton text={copy} />}
            </span>
        </div>
    );
    return hint ? <Tooltip title={hint} placement="left" enterDelay={400}><div>{content}</div></Tooltip> : content;
}

/** A vector or quaternion: label line, then one cell per component. */
export function VecRow({ label, values, names = ['x', 'y', 'z'], digits = 4, unit, hint, extra }: {
    label: ReactNode; values: number[]; names?: string[]; digits?: number; unit?: string; hint?: string; extra?: ReactNode;
}) {
    const text = values.map((x) => x.toFixed(digits + 2)).join(', ');
    const body = (
        <div className="py-1">
            <div className="flex items-center justify-between">
                <span className="text-gray-400">{label}{unit && <span className="ml-1 text-[11px] text-gray-500">[{unit}]</span>}</span>
                <span className="flex items-center text-[11px] text-gray-500">{extra}<CopyButton text={text} title="Copy components" /></span>
            </div>
            <div className="mt-0.5 grid gap-x-2 gap-y-1 font-mono text-[12px] tabular-nums" style={{ gridTemplateColumns: `repeat(${values.length > 3 ? 2 : values.length}, minmax(0, 1fr))` }}>
                {values.map((x, i) => (
                    <span key={names[i]} className="truncate rounded bg-white/[0.04] px-1.5 py-0.5 text-gray-100">
                        <span className="mr-1 text-gray-500">{names[i]}</span>{fmtSigned(x, digits)}
                    </span>
                ))}
            </div>
        </div>
    );
    return hint ? <Tooltip title={hint} placement="left" enterDelay={400}><div>{body}</div></Tooltip> : body;
}

export function Tile({ label, value, unit, tone = 'default', hint }: { label: string; value: ReactNode; unit?: string; tone?: 'default' | 'warn' | 'good' | 'dark'; hint?: string }) {
    const toneClass = { default: 'text-gray-50', warn: 'text-amber-300', good: 'text-emerald-300', dark: 'text-indigo-300' }[tone];
    const tile = (
        <div className="rounded-lg bg-white/[0.04] px-2.5 py-2">
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-500">{label}</div>
            <div className={`mt-0.5 font-mono text-[17px] leading-tight tabular-nums ${toneClass}`}>
                {value}
                {unit && <span className="ml-1 font-sans text-[11px] text-gray-500">{unit}</span>}
            </div>
        </div>
    );
    return hint ? <Tooltip title={hint} enterDelay={400}>{tile}</Tooltip> : tile;
}

export function Chip({ children, tone }: { children: ReactNode; tone: 'sun' | 'eclipse' | 'penumbra' | 'good' | 'muted' | 'warn' | 'bad' }) {
    const toneClass = {
        sun: 'bg-amber-400/15 text-amber-300 ring-amber-400/30',
        eclipse: 'bg-indigo-400/15 text-indigo-200 ring-indigo-400/30',
        penumbra: 'bg-violet-400/15 text-violet-200 ring-violet-400/30',
        good: 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30',
        muted: 'bg-white/5 text-gray-400 ring-white/10',
        warn: 'bg-amber-500/15 text-amber-300 ring-amber-500/30',
        bad: 'bg-red-500/15 text-red-300 ring-red-500/30',
    }[tone];
    return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${toneClass}`}>{children}</span>;
}
