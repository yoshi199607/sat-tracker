import { createContext } from 'react';
import type { DateTime } from 'luxon';

export interface TimeContextValue {
    /** App time (real or simulated), refreshed from the main process once a second. */
    now: DateTime;
    /** App time extrapolated to this instant, for per-frame animation. */
    getNow: () => Date;
}

export const TimeContext = createContext<TimeContextValue | null>(null);
