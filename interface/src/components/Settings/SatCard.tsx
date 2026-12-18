import { useState } from 'react'
import { IconButton, Tooltip } from '@mui/material'
import DeleteIcon from '@mui/icons-material/Delete'
import { noradId, TLEEntry } from '../../../electron/tle'

type Props = {
    tleEntry: TLEEntry
    onDelete: () => void
}

const SatCard = ({ tleEntry, onDelete }: Props) => {
    const [deleting, setDeleting] = useState(false)

    const satID = noradId(tleEntry)
    const y = parseInt(tleEntry.line1.slice(18, 20), 10);
    const d = parseFloat(tleEntry.line1.slice(20, 32));
    const year = y < 57 ? 2000 + y : 1900 + y;
    const date = new Date(Date.UTC(year, 0));
    date.setUTCDate(Math.floor(d));
    const epochDate = date.toISOString().slice(0, 10);

    const handleDelete = async () => {
        setDeleting(true)
        try {
            const result = await window.ipcRenderer.invoke('delete-satellite', satID)
            if (result.success) {
                onDelete()
            }
        } catch (error) {
            console.error('Error deleting satellite:', error)
        } finally {
            setDeleting(false)
        }
    }

    return (
        <tr>
            <td>{satID}</td>
            <td>{tleEntry.name}</td>
            <td>{epochDate}</td>
            <td>
                <Tooltip title="Delete satellite">
                    <IconButton
                        size="small"
                        onClick={handleDelete}
                        disabled={deleting}
                        sx={{
                            color: 'rgba(255, 255, 255, 0.7)',
                            '&:hover': {
                                color: '#f44336'
                            }
                        }}
                    >
                        <DeleteIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            </td>
        </tr>
    )
}

export default SatCard