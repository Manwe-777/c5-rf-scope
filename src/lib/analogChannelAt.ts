// SPDX-License-Identifier: GPL-3.0-or-later
import { ANALOG_BANDS } from '../data/fpvSystems'

/** Name of the analog channel centred on this frequency, such as "R5", or '' when there is none. */
export function analogChannelAt(hz: number): string {
  const mhz = hz / 1e6
  for (const band of ANALOG_BANDS) {
    const channel = band.channels.find((c) => c.centre === mhz)
    if (channel) return channel.label
  }
  return ''
}
