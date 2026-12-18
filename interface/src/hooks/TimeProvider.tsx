import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DateTime } from 'luxon';
import { TimeContext } from './timeContext';

/**
 * One clock for the whole app. Polls the main process (which owns real or simulated
 * time) once a second, and extrapolates between polls at the configured time speed.
 */
export function TimeProvider({ children }: { children: ReactNode }) {
    const anchor = useRef({ appMs: Date.now(), perfMs: performance.now(), speed: 1 });
    const [now, setNow] = useState<DateTime>(() => DateTime.utc());

    useEffect(() => {
        let cancelled = false;
        window.ipcRenderer.invoke('get-config').then((config) => {
            const t = config?.time;
            anchor.current.speed = t?.useSimulatedTime ? (t.simulatedTimeSpeed || 1) : 1;
        });

        const update = async () => {
            try {
                const iso = await window.ipcRenderer.invoke('get-current-time');
                if (cancelled) return;
                const dt = DateTime.fromISO(iso, { zone: 'UTC' });
                anchor.current = { ...anchor.current, appMs: dt.toMillis(), perfMs: performance.now() };
                setNow(dt);
            } catch (error) {
                console.error('Error fetching current time:', error);
                setNow(DateTime.utc());
            }
        };
        update();
        const interval = setInterval(update, 1000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, []);

    const getNow = useCallback(() => {
        const a = anchor.current;
        return new Date(a.appMs + (performance.now() - a.perfMs) * a.speed);
    }, []);

    const value = useMemo(() => ({ now, getNow }), [now, getNow]);
    return <TimeContext.Provider value={value}>{children}</TimeContext.Provider>;
}
