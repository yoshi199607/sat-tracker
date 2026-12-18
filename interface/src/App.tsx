import { useCallback, useEffect, useMemo, useState } from 'react'
import './App.css'
import Settings from './components/Settings/Settings'
import SidePanel from './components/SidePanel'
import Map from './components/Map/Map'
import MapToolbar from './components/MapToolbar'
import PassesTab from './components/PassesTab'
import SatelliteInspector from './components/Inspector/SatelliteInspector'
import { useTrackerData } from './hooks/useTrackerData'
import type { Station } from './lib/astro'

const PANEL_KEY = 'sat-tracker.passesPanel'

function App() {
  const { config, satellites, passes } = useTrackerData()
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [follow, setFollow] = useState(false)
  const [panelOpen, setPanelOpen] = useState(() => localStorage.getItem(PANEL_KEY) !== 'closed')

  const station = useMemo<Station | null>(() => (config ? { ...config.station } : null), [config])
  const selected = satellites.find((s) => s.id === selectedId) ?? null
  const select = useCallback((id: string) => setSelectedId(id), [])
  const togglePanel = useCallback(() => setPanelOpen((open) => !open), [])

  useEffect(() => {
    localStorage.setItem(PANEL_KEY, panelOpen ? 'open' : 'closed')
  }, [panelOpen])

  // Drop the selection if that satellite is deleted
  useEffect(() => {
    if (selectedId && satellites.length > 0 && !satellites.some((s) => s.id === selectedId)) setSelectedId(null)
  }, [satellites, selectedId])

  // Esc closes the inspector, F toggles camera follow, P shows or hides the passes panel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isSettingsOpen || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (e.key === 'Escape') setSelectedId(null)
      if (e.key === 'f' || e.key === 'F') setFollow((f) => !f)
      if (e.key === 'p' || e.key === 'P') setPanelOpen((open) => !open)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isSettingsOpen])

  return (
    <div className="flex h-lvh w-lvw overflow-hidden">
      <div
        className={`h-full shrink-0 overflow-hidden transition-[width] duration-300 ease-out ${panelOpen ? 'w-[330px]' : 'w-0'}`}
        aria-hidden={!panelOpen}
      >
        <SidePanel
          passes={passes}
          satellites={satellites}
          station={station}
          selectedId={selectedId}
          onSelect={select}
          onCollapse={() => setPanelOpen(false)}
        />
      </div>
      <Map satellites={satellites} station={station} selectedId={selectedId} follow={follow} onSelect={select}>
        {!panelOpen && <PassesTab passes={passes} onOpen={() => setPanelOpen(true)} />}
        <MapToolbar panelOpen={panelOpen} onTogglePanel={togglePanel} onOpenSettings={() => setIsSettingsOpen(true)} />
      </Map>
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
