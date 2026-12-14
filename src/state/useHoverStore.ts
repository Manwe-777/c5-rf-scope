// SPDX-License-Identifier: GPL-3.0-or-later
import { create } from 'zustand'

interface HoverStore {
  /** Pointer position across the plots as a fraction of their width, or null when not hovering. */
  fraction: number | null
  set(fraction: number | null): void
}

export const useHoverStore = create<HoverStore>((set) => ({
  fraction: null,
  set: (fraction) => set({ fraction }),
}))
