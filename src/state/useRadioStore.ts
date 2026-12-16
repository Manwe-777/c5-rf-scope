// SPDX-License-Identifier: GPL-3.0-or-later
import { create } from 'zustand'
import { levelsFromRow } from '../lib/levelsFromRow'
import { normalizeBand } from '../lib/normalizeBand'
import { tuneFrequency } from '../lib/tuneFrequency'
import type { ConnectionState, Row } from '../radio/types'
import { applyPatch, modeOf, type ControlState, type Patch } from './applyPatch'
import { loadSaved, mergeSettings } from './persistence'
import { videoBus } from '../video/videoBus'
import { rowBus } from './rowBus'

interface RadioStore extends ControlState {
  connection: ConnectionState
  message: string
  appliedRevision: number
  sweepUs: number | null
  patch(patch: Patch): void
  autoLevel(): void
  handleRow(row: Row, sweepUs: number | null): void
  setConnection(connection: ConnectionState, message?: string): void
  setLive(revision: number): void
}

function initialControlState(): ControlState {
  const saved = loadSaved()
  const settings = mergeSettings(saved.settings)
  if (settings.video) {
    settings.center = tuneFrequency(settings.center)
  } else {
    const [center, span] = normalizeBand(settings.center, settings.span)
    settings.center = center
    settings.span = span
  }
  return { settings, levels: saved.levels, revision: 1, epoch: 1, autoRows: saved.levels[modeOf(settings)] ? -1 : 0 }
}

const ROWS_BEFORE_AUTO_LEVEL = 3

export const useRadioStore = create<RadioStore>((set, get) => ({
  ...initialControlState(),
  connection: 'disconnected',
  message: '',
  appliedRevision: 0,
  sweepUs: null,

  patch: (patch) => {
    const before = get()
    const next = applyPatch(before, patch)
    if (next.epoch !== before.epoch) {
      rowBus.clear()
      videoBus.clear()
    }
    set({ ...next, ...(next.revision !== before.revision && before.connection === 'live' ? { connection: 'tuning' as const } : {}) })
  },

  autoLevel: () => {
    const row = rowBus.latest
    if (row) get().patch(levelsFromRow(row.data))
  },

  handleRow: (row, sweepUs) => {
    const state = get()
    if (row.revision !== state.revision) return
    rowBus.publish(row)
    const changes: Partial<RadioStore> = {}
    if (sweepUs !== null && sweepUs !== state.sweepUs) changes.sweepUs = sweepUs
    if (state.autoRows >= 0 && state.autoRows + 1 >= ROWS_BEFORE_AUTO_LEVEL) {
      // First time in this view mode: fit the levels to what the board reports.
      const levels = levelsFromRow(row.data)
      changes.settings = { ...state.settings, ...levels }
      changes.levels = { ...state.levels, [modeOf(state.settings)]: levels }
      changes.autoRows = -1
    } else if (state.autoRows >= 0) {
      changes.autoRows = state.autoRows + 1
    }
    if (Object.keys(changes).length) set(changes)
  },

  setConnection: (connection, message = '') => set({ connection, message }),

  setLive: (revision) => {
    const state = get()
    set({ appliedRevision: revision, ...(state.revision === revision ? { connection: 'live' as const, message: '' } : {}) })
  },
}))
