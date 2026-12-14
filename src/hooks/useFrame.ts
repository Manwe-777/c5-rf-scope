// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef } from 'react'

/** Calls the callback on every animation frame while mounted. */
export function useFrame(callback: (now: number) => void): void {
  const latest = useRef(callback)
  latest.current = callback
  useEffect(() => {
    let id = requestAnimationFrame(function tick(now) {
      latest.current(now)
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [])
}
