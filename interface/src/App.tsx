import { useState } from 'react'
import './App.css'
import Settings from './components/Settings/Settings'
import { IconButton } from '@mui/material'
import SidePanel from './components/SidePanel'
import Map from './components/Map/Map'
import SettingsIcon from '@mui/icons-material/Settings';

function App() {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)

  return (
    <div className="flex h-lvh w-lvw overflow-hidden">
      <IconButton onClick={() => setIsSettingsOpen(true)} style={{ position: "absolute", top: "20px", right: "20px", zIndex: 10, color: "white" }}>
        <SettingsIcon fontSize="large" />
      </IconButton >
      <SidePanel />
      <Map />
      {
        isSettingsOpen ? <Settings
          isSettingsOpen={isSettingsOpen}
          setIsSettingsOpen={setIsSettingsOpen} /> : null
      }
    </div>
  )
}

export default App
