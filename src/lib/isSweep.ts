// SPDX-License-Identifier: GPL-3.0-or-later
import { FIXED_VIEW_MAX_SPAN } from './constants'

export function isSweep(spanHz: number): boolean {
  return spanHz > FIXED_VIEW_MAX_SPAN
}
