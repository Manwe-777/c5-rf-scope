// SPDX-License-Identifier: GPL-3.0-or-later
import { create } from 'zustand'
import { DEFAULT_FPV_SYSTEMS, FPV_SYSTEMS } from '../data/fpvSystems'

const KEY = 'c5-rf-scope-fpv'

interface FpvStore {
  on: boolean
  selected: string[]
  toggle(): void
  setSystem(id: string, enabled: boolean): void
}

function load(): { on: boolean; selected: string[] } {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved && Array.isArray(saved.selected)) {
      return { on: !!saved.on, selected: saved.selected.filter((id: string) => FPV_SYSTEMS.some((s) => s.id === id)) }
    }
  } catch {
    // use defaults
  }
  return { on: false, selected: DEFAULT_FPV_SYSTEMS }
}

export const useFpvStore = create<FpvStore>((set, get) => ({
  ...load(),
  toggle: () => set({ on: !get().on }),
  setSystem: (id, enabled) => set({ selected: enabled ? [...get().selected.filter((s) => s !== id), id] : get().selected.filter((s) => s !== id) }),
}))

useFpvStore.subscribe(({ on, selected }) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ on, selected }))
  } catch {
    // storage may be blocked
  }
})
