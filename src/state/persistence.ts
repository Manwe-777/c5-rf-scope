// SPDX-License-Identifier: GPL-3.0-or-later
import { DEFAULT_SETTINGS, type Levels, type Settings, type ViewMode } from './settings'

const KEY = 'c5-rf-scope'

interface Saved {
  settings: Partial<Settings>
  levels: Partial<Record<ViewMode, Levels>>
}

export function loadSaved(): Saved {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (parsed && typeof parsed === 'object') return { settings: parsed.settings ?? {}, levels: parsed.levels ?? {} }
  } catch {
    // fall through to defaults
  }
  return { settings: {}, levels: {} }
}

export function saveSettings(settings: Settings, levels: Partial<Record<ViewMode, Levels>>): void {
  const { paused: _paused, hold: _hold, holdRevision: _holdRevision, ...kept } = settings
  void _paused
  void _hold
  void _holdRevision
  try {
    localStorage.setItem(KEY, JSON.stringify({ settings: kept, levels }))
  } catch {
    // storage may be full or blocked
  }
}

export function mergeSettings(saved: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...saved }
}
