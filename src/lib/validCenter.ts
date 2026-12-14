// SPDX-License-Identifier: GPL-3.0-or-later
import { BAND_GAP_HIGH, BAND_GAP_LOW, HIGH_HZ, LOW_HZ } from './constants'

export function validCenter(hz: number): boolean {
  return hz >= LOW_HZ && hz <= HIGH_HZ && (hz <= BAND_GAP_LOW || hz >= BAND_GAP_HIGH)
}
