import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import Settings from './components/Settings/Settings'
import { IconButton } from '@mui/material'
import SidePanel from './components/SidePanel'
import Map from './components/Map/Map'
import SatelliteInspector from './components/Inspector/SatelliteInspector'
import SettingsIcon from '@mui/icons-material/Settings';
import { useTrackerData } from './hooks/useTrackerData'
import type { Station } from './lib/astro'

function App() {
  const { config, satellites, passes } = useTrackerData()
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [follow, setFollow] = useState(false)

  const station = useMemo<Station | null>(() => (config ? { ...config.station } : null), [config])
  const selected = satellites.find((s) => s.id === selectedId) ?? null
  const select = useCallback((id: string) => setSelectedId(id), [])

  // Drop the selection if that satellite is deleted
  useEffect(() => {
    if (selectedId && satellites.length > 0 && !satellites.some((s) => s.id === selectedId)) setSelectedId(null)
  }, [satellites, selectedId])

  // Esc closes the inspector, F toggles camera follow
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isSettingsOpen || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === 'Escape') setSelectedId(null)
      if (e.key === 'f' || e.key === 'F') setFollow((f) => !f)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isSettingsOpen])

  return (
    <div className="flex h-lvh w-lvw overflow-hidden">
      <IconButton onClick={() => setIsSettingsOpen(true)} style={{ position: "absolute", top: "20px", right: "20px", zIndex: 10, color: "white" }}>
        <SettingsIcon fontSize="large" />
      </IconButton >
      <SidePanel passes={passes} satellites={satellites} station={station} selectedId={selectedId} onSelect={select} />
      <Map satellites={satellites} station={station} selectedId={selectedId} follow={follow} onSelect={select} />
      {selected && (
        <SatelliteInspector
          key={selected.id}
          sat={selected}
          station={station}
          passes={passes}
          follow={follow}
          onToggleFollow={() => setFollow((f) => !f)}
          onClose={() => setSelectedId(null)}
        />
      )}
      {
        isSettingsOpen ? <Settings
          isSettingsOpen={isSettingsOpen}
          setIsSettingsOpen={setIsSettingsOpen} /> : null
      }
    </div>
  )
}

export default App
