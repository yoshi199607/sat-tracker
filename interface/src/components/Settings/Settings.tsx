import { Modal, Paper, Button } from '@mui/material'
import React, { useEffect, useState } from 'react'
import { noradId, TLEEntry } from '../../../electron/tle'
import SatCard from './SatCard'
import AddSatellite from './AddSatellite'
import { useRefetchTLEs } from './useRefetchTLEs'

type Props = {
    isSettingsOpen: boolean
    setIsSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>
}

const Settings = ({ isSettingsOpen, setIsSettingsOpen }: Props) => {
    const [tleStrings, setTleStrings] = useState<TLEEntry[]>([])

    const loadConfig = () => {
        window.ipcRenderer.invoke('get-config').then((config) => {
            setTleStrings(config.satTLEs)
        })
    }

    const { loading, error, successMessage, handleRefetchTLEs } = useRefetchTLEs(loadConfig)

    useEffect(() => {
        loadConfig()
    }, [])

    return (
        <Modal
            open={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}>
            <Paper style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: 600,
                color: "white",
                backgroundColor: "#242424",
                padding: "30px",
            }}>
                <h2>Settings</h2>
                <AddSatellite onSatelliteAdded={loadConfig} />
                <div className='mt-4 mb-2'>
                    <div className='flex justify-between items-center'>
                        <h3 className='text-lg'>Satellites</h3>
                        <Button
                            variant="contained"
                            size="small"
                            onClick={handleRefetchTLEs}
                            disabled={loading}
                        >
                            {loading ? 'Updating...' : 'Refetch TLE'}
                        </Button>
                    </div>
                    {error && (
                        <div className='text-red-500 text-sm mt-1'>{error}</div>
                    )}
                    {successMessage && (
                        <div className='text-green-500 text-sm mt-1'>{successMessage}</div>
                    )}
                </div>
                <table className='w-full'>
                    <thead>
                        <tr className='p-1.5'>
                            <th className='text-left'>Satellite ID</th>
                            <th className='text-left'>Name</th>
                            <th className='text-left'>Epoch</th>
                            <th className='text-left'>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {tleStrings.length
                            ? tleStrings.map((tle) => <SatCard key={noradId(tle)} tleEntry={tle} onDelete={loadConfig} />)
                            : null
                        }
                    </tbody>
                </table>
            </Paper>
        </Modal>
    )
}

export default Settings