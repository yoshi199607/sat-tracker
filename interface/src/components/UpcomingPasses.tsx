import SatPassRow from './SatPassRow'
import type { PassInfo } from '../../electron/findPasses'

type Props = {
    passes: PassInfo[]
    selectedId: string | null
    onSelect: (satId: string) => void
}

const UpcomingPasses = ({ passes, selectedId, onSelect }: Props) => {
    return (
        <div className="flex-1 min-h-0 overflow-auto">
            <table className='w-full text-lg'>
                <thead className='sticky top-0 bg-[#1e1e1e]'>
                    <tr className='p-1.5'>
                        <th className="text-left pl-2">Satellite</th>
                        <th className="text-center">AOS</th>
                        <th className="text-center">LOS</th>
                    </tr>
                </thead>
                <tbody>
                    {passes.map((satPass, ind) =>
                        <SatPassRow
                            satPass={satPass}
                            showCountdown={ind < 3}
                            selected={satPass.satId === selectedId}
                            onSelect={onSelect}
                            key={`${satPass.satId}-${new Date(satPass.aos).getTime()}`} />
                    )}
                </tbody>
            </table>
        </div>
    )
}

export default UpcomingPasses
