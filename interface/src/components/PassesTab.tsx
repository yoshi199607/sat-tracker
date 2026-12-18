import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import type { PassInfo } from '../../electron/findPasses'
import { useCurrentTime } from '../hooks/useCurrentTime'
import { fmtClock } from '../lib/format'

type Props = {
    passes: PassInfo[]
    onOpen: () => void
}

/** Shown while the passes panel is hidden: the next pass at a glance, and a way back. */
const PassesTab = ({ passes, onOpen }: Props) => {
    const t = useCurrentTime().toMillis()
    const next = passes.find((p) => new Date(p.los).getTime() > t)
    const aos = next ? new Date(next.aos).getTime() : 0
    const los = next ? new Date(next.los).getTime() : 0

    return (
        <button
            onClick={onOpen}
            title="Show passes panel (P)"
            className="absolute top-5 left-5 z-20 flex items-center gap-1.5 rounded-full border border-white/10 bg-[#11141b]/75 py-1.5 pr-4 pl-2.5 text-sm text-gray-200 shadow-lg backdrop-blur-md transition-colors hover:bg-[#1c2130]/90"
        >
            <ChevronRightIcon sx={{ fontSize: 20 }} />
            <span className="font-medium">Passes</span>
            {next && (
                <span className="text-gray-400">
                    · {next.satName}{' '}
                    {aos <= t
                        ? <span className="text-emerald-300">in pass, LOS in {fmtClock(los - t)}</span>
                        : <>AOS in <span className="font-mono tabular-nums">{fmtClock(aos - t)}</span></>}
                </span>
            )}
        </button>
    )
}

export default PassesTab
