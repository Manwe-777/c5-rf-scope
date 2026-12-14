// SPDX-License-Identifier: GPL-3.0-or-later
import type { FpvSystem } from '../data/fpvSystems'

export interface Match {
  system: FpvSystem
  label: string
}

/** Every channel of the given systems whose band contains this frequency. */
export function systemsAt(systems: FpvSystem[], mhz: number): Match[] {
  const matches: Match[] = []
  for (const system of systems) {
    for (const channel of system.channels) {
      if (mhz >= channel.low && mhz <= channel.high) matches.push({ system, label: channel.label })
    }
  }
  return matches
}
