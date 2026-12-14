// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest'
import { crc32 } from './crc32'
import { decimateRow } from './decimateRow'
import { levelsFromRow } from './levelsFromRow'
import { niceTicks } from './niceTicks'
import { validCenter } from './validCenter'
import { viewBins } from './viewBins'

describe('lib', () => {
  it('matches the zlib CRC32 of "123456789"', () => {
    const bytes = new TextEncoder().encode('123456789')
    expect(crc32(bytes, 0, bytes.length)).toBe(0xcbf43926)
  })

  it('decimates by keeping the strongest bin under each pixel', () => {
    expect([...decimateRow(Uint8Array.from([1, 9, 2, 3, 8, 4]), 3)]).toEqual([9, 3, 8])
  })

  it('shows every sweep cell and a centred slice of a fixed view', () => {
    expect(viewBins(1024, 600_000_000)).toEqual([0, 2048])
    const [first, count] = viewBins(2048, 1_000_000)
    expect(first).toBeGreaterThan(0)
    expect(first + count).toBeLessThanOrEqual(2048)
  })

  it('accepts centres only inside the two supported bands', () => {
    expect(validCenter(2_442_000_000)).toBe(true)
    expect(validCenter(3_500_000_000)).toBe(false)
    expect(validCenter(5_800_000_000)).toBe(true)
  })

  it('puts the level window around the data', () => {
    const row = new Uint8Array(100).fill(80) // -80 dBFS noise
    row[50] = 200 // -20 dBFS peak
    const { floor, range } = levelsFromRow(row)
    expect(floor).toBe(-86)
    expect(floor + range).toBeGreaterThanOrEqual(-20)
  })

  it('picks round ticks', () => {
    expect(niceTicks(-100, -20, 4)).toEqual([-100, -80, -60, -40, -20])
  })
})
