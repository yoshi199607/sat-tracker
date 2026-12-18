import { useContext } from 'react';
import { TimeContext } from './timeContext';

function useTimeContext() {
    const ctx = useContext(TimeContext);
    if (!ctx) throw new Error('useCurrentTime must be used inside <TimeProvider>');
    return ctx;
}

/** App time (real or simulated), updated once a second. */
export const useCurrentTime = () => useTimeContext().now;

/** Function returning the app time at this instant, for animation loops. */
export const useNowGetter = () => useTimeContext().getNow;
