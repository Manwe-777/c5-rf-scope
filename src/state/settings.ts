// SPDX-License-Identifier: GPL-3.0-or-later

export interface Settings {
  center: number
  span: number
  gain: number
  fft: number
  /** Seconds of history on the waterfall screen. */
  speed: number
  palette: number
  floor: number
  range: number
  /** Index into TUNING_STEPS_HZ. */
  step: number
  paused: boolean
  hold: boolean
  /** Watch analog video on the centre frequency instead of the spectrum. */
  video: boolean
  /** Luminance samples per video line. */
  videoWidth: number
  /** Where the receiver tunes relative to the video carrier, in Hz. */
  videoOffset: number
  /** Bumped by "reset hold" so the plots know to start a fresh peak trace. */
  holdRevision: number
}

export interface Levels {
  floor: number
  range: number
}

export type ViewMode = 'sweep' | 'fixed'

export const DEFAULT_SETTINGS: Settings = {
  center: 5_795_000_000,
  span: 320_000_000,
  gain: -1,
  fft: 1024,
  speed: 20,
  palette: 0,
  floor: -100,
  range: 70,
  step: 1,
  paused: false,
  hold: false,
  video: false,
  videoWidth: 64,
  videoOffset: -2_000_000,
  holdRevision: 0,
}
