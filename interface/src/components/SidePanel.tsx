import { useMemo } from 'react'
import { IconButton, Tooltip } from '@mui/material'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import UpcomingPasses from './UpcomingPasses'
import PolarPlot from './Map/PolarPlot'
import type { PassInfo } from '../../electron/findPasses'
import type { Station } from '../lib/astro'
import type { SatEntry } from '../lib/types'
import { useCurrentTime } from '../hooks/useCurrentTime'

const POLAR_PLOT_SIZE = 260

type Props = {
    passes: PassInfo[]
    satellites: SatEntry[]
    station: Station | null
    selectedId: string | null
    onSelect: (satId: string) => void
    onCollapse: () => void
}

const SidePanel = ({ passes, satellites, station, selectedId, onSelect, onCollapse }: Props) => {
    const currentTime = useCurrentTime()
    const nowMs = currentTime.toMillis()

    // Passes that haven't ended yet
    const upcoming = useMemo(() => passes.filter((p) => new Date(p.los).getTime() > nowMs), [passes, nowMs])
    const tles = useMemo(() => satellites.map((s) => s.tle), [satellites])
    const selectedName = satellites.find((s) => s.id === selectedId)?.name

    // The profile follows the selected satellite, otherwise the next pass of any satellite
    const profilePass = selectedId
        ? upcoming.find((p) => p.satId === selectedId) ?? null
        : upcoming[0] ?? null

    return (
        <aside className='flex flex-col h-full w-[330px] shrink-0 text-white bg-[#1e1e1e] border-r border-white/10 z-10'>
            <section className='flex flex-col flex-1 min-h-0 p-4 pb-2'>
                <div className='flex items-center justify-between mb-2'>
                    <h2 className='text-xl font-medium'>Upcoming Passes</h2>
                    <Tooltip title="Hide panel (P)" placement="right">
                        <IconButton size="small" onClick={onCollapse} aria-label="Hide passes panel" sx={{ color: 'rgba(255,255,255,0.55)', mr: -0.5 }}>
                            <ChevronLeftIcon />
                        </IconButton>
                    </Tooltip>
                </div>
                <UpcomingPasses passes={upcoming} selectedId={selectedId} onSelect={onSelect} />
            </section>
            <section className='p-4 pt-2 border-t border-white/10'>
                <h2 className='text-xl font-medium mb-2'>
                    Pass Profile
                    {(profilePass || selectedName) && (
                        <span className='text-base text-gray-400 font-normal ml-2'>{profilePass?.satName ?? selectedName}</span>
                    )}
                </h2>
                {station && profilePass ? (
                    <PolarPlot
                        nextPass={profilePass}
                        satelliteTLEs={tles}
                        stationLat={station.lat}
                        stationLon={station.lon}
                        stationHeight={station.height}
                        currentTime={currentTime}
                        size={POLAR_PLOT_SIZE}
                    />
                ) : (
                    <div
                        className='flex items-center justify-center text-center text-base text-gray-500 bg-[#1a1a1a] mx-auto px-6'
                        style={{ width: POLAR_PLOT_SIZE, height: POLAR_PLOT_SIZE }}
                    >
                        {selectedName ? `No pass of ${selectedName} in the next 24 h` : 'No upcoming passes'}
                    </div>
                )}
            </section>
        </aside>
    )
}

export default SidePanel
