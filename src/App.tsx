// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react'
import { BandStrip } from './components/BandStrip'
import { ConnectScreen } from './components/ConnectScreen'
import { ControlsPanel } from './components/ControlsPanel'
import { Footer } from './components/Footer'
import { FrequencyAxis } from './components/FrequencyAxis'
import { SpectrumChart } from './components/SpectrumChart'
import { Waterfall } from './components/Waterfall'
import { useAutoConnect } from './hooks/useAutoConnect'
import { usePersistSettings } from './hooks/usePersistSettings'

export function App() {
  const [open, setOpen] = useState(false)
  useAutoConnect()
  usePersistSettings()
  return (
    <div className="flex h-full">
      <main className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-[2] flex-col">
          <SpectrumChart />
        </div>
        <FrequencyAxis />
        <BandStrip />
        <div className="flex min-h-0 flex-[3] flex-col">
          <Waterfall />
        </div>
        <Footer />
        <ConnectScreen />
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="absolute right-2 top-2 z-30 rounded-sm border border-line bg-panel px-2 py-1 text-xs text-text md:hidden"
        >
          {open ? 'CLOSE' : 'CONTROLS'}
        </button>
      </main>
      <aside
        className={`${open ? 'absolute inset-y-0 right-0 z-20 w-72 max-w-full' : 'hidden'} border-l border-line bg-panel md:static md:block md:w-72 md:shrink-0`}
      >
        <ControlsPanel />
      </aside>
    </div>
  )
}
