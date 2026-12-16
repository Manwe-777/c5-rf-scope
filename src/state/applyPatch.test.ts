// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { applyPatch, type ControlState } from './applyPatch'
import { DEFAULT_SETTINGS } from './settings'

const start = (over: Partial<ControlState['settings']> = {}): ControlState => ({
  settings: { ...DEFAULT_SETTINGS, ...over },
  levels: {},
  revision: 1,
  epoch: 1,
  autoRows: -1,
})

describe('applyPatch', () => {
  it('retunes the board when the centre changes but not when only the palette does', () => {
    expect(applyPatch(start(), { center: 5_800_000_000 }).revision).toBe(2)
    expect(applyPatch(start(), { palette: 2 }).revision).toBe(1)
  })

  it('snaps a fixed-view centre to 100 kHz and out of the gap between bands', () => {
    const fixed = applyPatch(start({ span: 20_000_000 }), { center: 5_800_049_999 })
    expect(fixed.settings.center).toBe(5_800_000_000)
    const gap = applyPatch(start({ span: 20_000_000 }), { center: 3_000_000_000 })
    expect(gap.settings.center).toBe(2_730_000_000)
  })

  it('keeps a sweep inside its band', () => {
    const next = applyPatch(start(), { center: 5_990_000_000, span: 1_200_000_000 })
    expect(next.settings.center).toBe(5_390_000_000)
    const low = applyPatch(start(), { center: 2_430_000_000, span: 1_200_000_000 })
    expect(low.settings.span).toBe(600_000_000)
  })

  it('remembers levels per view mode and auto-levels a mode seen for the first time', () => {
    const sweepState = start({ floor: -53, range: 46 })
    const toFixed = applyPatch(sweepState, { span: 40_000_000 })
    expect(toFixed.levels.sweep).toEqual({ floor: -53, range: 46 })
    expect(toFixed.autoRows).toBe(0)
    const fixedTuned = { ...toFixed, autoRows: -1, settings: { ...toFixed.settings, floor: -78, range: 45 } }
    const back = applyPatch(fixedTuned, { span: 600_000_000 })
    expect(back.settings).toMatchObject({ floor: -53, range: 46 })
    expect(back.autoRows).toBe(-1)
    expect(back.levels.fixed).toEqual({ floor: -78, range: 45 })
  })

  it('resets levels and the peak trace on request', () => {
    const next = applyPatch(start({ floor: -60, range: 30 }), { resetLevels: true, clearHold: true })
    expect(next.settings).toMatchObject({ floor: -100, range: 70, holdRevision: 1 })
  })

  it('switching to video retunes the board and starts the picture over', () => {
    const next = applyPatch(start(), { video: true })
    expect(next.revision).toBe(2)
    expect(next.epoch).toBe(2)
  })

  it('video follows the carrier anywhere in the band, even with a wide sweep remembered', () => {
    const video = applyPatch(start({ span: 1_200_000_000, center: 5_390_000_000 }), { video: true, center: 5_945_000_000 })
    expect(video.settings.center).toBe(5_945_000_000)
    expect(video.settings.span).toBe(1_200_000_000)
    const back = applyPatch(video, { video: false })
    expect(back.settings.center).toBe(5_390_000_000)
  })

  it('a change of video detail or offset restarts the stream', () => {
    const video = start({ video: true })
    expect(applyPatch(video, { videoWidth: 128 }).revision).toBe(2)
    expect(applyPatch(video, { videoShift: 2_000_000 }).revision).toBe(2)
    expect(applyPatch(video, { videoSmooth: false }).revision).toBe(1)
  })

  it('opening video on a channel from a sweep lands exactly on that channel', () => {
    const next = applyPatch(start({ span: 320_000_000, center: 5_795_000_000 }), { video: true, center: 5_917_000_000 })
    expect(next.settings).toMatchObject({ video: true, center: 5_917_000_000 })
  })
})
