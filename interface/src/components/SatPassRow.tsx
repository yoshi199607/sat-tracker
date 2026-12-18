import type { PassInfo } from '../../electron/findPasses';
import { DateTime, Duration } from 'luxon';
import { useCurrentTime } from '../hooks/useCurrentTime';

type Props = {
    satPass: PassInfo
    showCountdown?: boolean
    selected?: boolean
    onSelect?: (satId: string) => void
}

/** Countdown to a future time ("-hh:mm:ss"), or time elapsed since a past one. */
function formatDuration(duration: Duration, pattern: string): string {
    if (duration.valueOf() < 0) {
        return duration.negate().toFormat(pattern)
    } else {
        return "-" + duration.toFormat(pattern)
    }
}

const SatPassRow = ({ satPass, showCountdown = false, selected = false, onSelect }: Props) => {
    const now = useCurrentTime();
    const aosTime = DateTime.fromJSDate(new Date(satPass.aos), { zone: 'utc' });
    const losTime = DateTime.fromJSDate(new Date(satPass.los), { zone: 'utc' });
    const isActive = now >= aosTime && now <= losTime;

    return (
        <tr
            onClick={() => onSelect?.(satPass.satId)}
            title={`Show ${satPass.satName}`}
            className={`cursor-pointer transition-colors hover:bg-white/[0.06] ${isActive ? 'animate-pulse-slow' : ''} ${selected ? 'bg-sky-400/[0.12]' : ''}`}
        >
            <td className={`pl-1.5 ${selected ? 'border-l-2 border-sky-400 text-sky-200' : 'border-l-2 border-transparent'}`}>{satPass.satName}</td>
            <td className="text-center">
                <div>{aosTime.toFormat('HH:mm:ss')}</div>
                {showCountdown && <div className="text-sm text-gray-400">{formatDuration(aosTime.diff(now), "hh:mm:ss")}</div>}
            </td>
            <td className="text-center">
                <div>{losTime.toFormat('HH:mm:ss')}</div>
                {showCountdown && <div className="text-sm text-gray-400">{formatDuration(losTime.diff(now), "hh:mm:ss")}</div>}
            </td>
        </tr>
    )
}

export default SatPassRow
