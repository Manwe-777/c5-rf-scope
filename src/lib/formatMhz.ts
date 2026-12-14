// SPDX-License-Identifier: GPL-3.0-or-later
export function formatMhz(hz: number, decimals = 3): string {
  return (hz / 1e6).toFixed(decimals)
}
