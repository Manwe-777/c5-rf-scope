// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect } from 'react'
import { saveSettings } from '../state/persistence'
import { useRadioStore } from '../state/useRadioStore'

/** Saves settings and per-mode levels to localStorage whenever they change. */
export function usePersistSettings(): void {
  useEffect(
    () =>
      useRadioStore.subscribe((state, previous) => {
        if (state.settings !== previous.settings || state.levels !== previous.levels) saveSettings(state.settings, state.levels)
      }),
    [],
  )
}
