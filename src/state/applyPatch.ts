// SPDX-License-Identifier: GPL-3.0-or-later
import { isSweep } from '../lib/isSweep'
import { normalizeBand } from '../lib/normalizeBand'
import { tuneFrequency } from '../lib/tuneFrequency'
import type { Levels, Settings, ViewMode } from './settings'

export interface ControlState {
  settings: Settings
  /** Level window remembered per view mode: the sweep and the fixed views read at different levels. */
  levels: Partial<Record<ViewMode, Levels>>
  /** Bumped when the board has to be retuned. */
  revision: number
  /** Bumped when the plots have to start over (new view). */
  epoch: number
  /** Rows still to wait before auto-levelling a mode seen for the first time; -1 when not waiting. */
  autoRows: number
}

export type Patch = Partial<Omit<Settings, 'holdRevision'>> & { clearHold?: boolean; resetLevels?: boolean }

export function modeOf(settings: Settings): ViewMode {
  return isSweep(settings.span) ? 'sweep' : 'fixed'
}

/** Pure: returns the next control state for a patch. */
export function applyPatch(state: ControlState, patch: Patch): ControlState {
  const { clearHold, resetLevels, ...values } = patch
  const settings: Settings = { ...state.settings, ...values }
  const levels = { ...state.levels }
  let { revision, epoch, autoRows } = state
  const oldMode = modeOf(state.settings)
  const explicitLevels = 'floor' in patch || 'range' in patch || !!resetLevels

  if (settings.video) {
    // The span is kept for the way back to the spectrum; video follows the carrier alone.
    settings.center = tuneFrequency(settings.center)
  } else if ('center' in patch || 'span' in patch || 'video' in patch) {
    const [center, span] = normalizeBand(settings.center, settings.span)
    settings.center = center
    settings.span = span
  }
  if (clearHold) settings.holdRevision++
  if (resetLevels) {
    settings.floor = -100
    settings.range = 70
  }

  const radioChanged =
    settings.center !== state.settings.center || settings.span !== state.settings.span || settings.gain !== state.settings.gain || settings.fft !== state.settings.fft ||
    settings.video !== state.settings.video || settings.videoWidth !== state.settings.videoWidth || settings.videoShift !== state.settings.videoShift ||
    settings.videoColour !== state.settings.videoColour

  const mode = modeOf(settings)
  if (mode !== oldMode && !explicitLevels) {
    levels[oldMode] = { floor: state.settings.floor, range: state.settings.range }
    const saved = levels[mode]
    if (saved) {
      settings.floor = saved.floor
      settings.range = saved.range
      autoRows = -1
    } else {
      autoRows = 0
    }
  }
  if (autoRows < 0 || explicitLevels) {
    levels[mode] = { floor: settings.floor, range: settings.range }
    if (explicitLevels) autoRows = -1
  }
  if (radioChanged) {
    revision++
    epoch++
  }
  return { settings, levels, revision, epoch, autoRows }
}
