// SPDX-License-Identifier: GPL-3.0-or-later
import type { PointerEvent } from 'react'
import { useHoverStore } from '../state/useHoverStore'

/** Pointer handlers that publish the horizontal position so every plot shows the same crosshair. */
export function usePlotHover() {
  const set = useHoverStore((s) => s.set)
  return {
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const box = event.currentTarget.getBoundingClientRect()
      set(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)))
    },
    onPointerLeave: () => set(null),
  }
}
