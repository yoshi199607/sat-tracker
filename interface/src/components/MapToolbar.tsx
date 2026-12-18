import { IconButton, Tooltip } from '@mui/material'
import SettingsIcon from '@mui/icons-material/Settings'
import ViewSidebarOutlinedIcon from '@mui/icons-material/ViewSidebarOutlined'

type Props = {
    panelOpen: boolean
    onTogglePanel: () => void
    onOpenSettings: () => void
}

const buttonSx = {
    width: 44,
    height: 44,
    color: 'rgba(255, 255, 255, 0.85)',
    backgroundColor: 'rgba(17, 20, 27, 0.72)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    backdropFilter: 'blur(8px)',
    '&:hover': { backgroundColor: 'rgba(40, 46, 60, 0.92)', color: '#fff' },
}

/** Buttons in the bottom-left corner of the globe, clear of the satellite inspector. */
const MapToolbar = ({ panelOpen, onTogglePanel, onOpenSettings }: Props) => (
    <div className="absolute bottom-5 left-5 z-20 flex gap-2">
        <Tooltip title={panelOpen ? 'Hide passes panel (P)' : 'Show passes panel (P)'} placement="top">
            <IconButton
                onClick={onTogglePanel}
                aria-label={panelOpen ? 'Hide passes panel' : 'Show passes panel'}
                aria-pressed={panelOpen}
                sx={{ ...buttonSx, color: panelOpen ? '#4dd0ff' : buttonSx.color }}
            >
                {/* The icon draws its sidebar on the right; mirror it, the panel is on the left */}
                <ViewSidebarOutlinedIcon sx={{ transform: 'scaleX(-1)' }} />
            </IconButton>
        </Tooltip>
        <Tooltip title="Settings" placement="top">
            <IconButton onClick={onOpenSettings} aria-label="Settings" sx={buttonSx}>
                <SettingsIcon />
            </IconButton>
        </Tooltip>
    </div>
)

export default MapToolbar
