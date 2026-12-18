import { useEffect, useMemo, useState } from 'react';
import { twoline2satrec } from 'satellite.js';
import type { ConfigData } from '../../electron/config';
import type { PassInfo } from '../../electron/findPasses';
import { noradId, type TLEEntry } from '../../electron/tle';
import type { SatEntry } from '../lib/types';

/** Config, satellites and upcoming passes from the main process, kept up to date. */
export function useTrackerData() {
    const [config, setConfig] = useState<ConfigData | null>(null);
    const [satTLEs, setSatTLEs] = useState<TLEEntry[]>([]);
    const [passes, setPasses] = useState<PassInfo[]>([]);

    useEffect(() => {
        window.ipcRenderer.invoke('get-config').then((cfg: ConfigData) => {
            setConfig(cfg);
            setSatTLEs(cfg.satTLEs);
        });
        window.ipcRenderer.invoke('upcoming-passes').then(setPasses);
        const offSatellites = window.ipcRenderer.on('satellites-changed', (_event, satellites: TLEEntry[]) => setSatTLEs(satellites));
        const offPasses = window.ipcRenderer.on('passes-changed', (_event, p: PassInfo[]) => setPasses(p));
        return () => {
            offSatellites();
            offPasses();
        };
    }, []);

    const satellites = useMemo<SatEntry[]>(
        () => satTLEs.map((tle) => ({ id: noradId(tle), name: tle.name, tle, satrec: twoline2satrec(tle.line1, tle.line2) })),
        [satTLEs],
    );

    return { config, satellites, passes };
}
