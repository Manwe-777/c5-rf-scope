// SPDX-License-Identifier: GPL-3.0-or-later

/** Horizontal position 0..1 of a frequency inside the view. */
export function fractionOf(hz: number, center: number, span: number): number {
  return (hz - center) / span + 0.5
}
