// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react'
import { rowBus } from '../state/rowBus'

/** Rows received per second, refreshed twice a second. */
export function useRowRate(): number {
  const [rate, setRate] = useState(0)
  useEffect(() => {
    let last = rowBus.count
    let at = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      setRate(Math.round(((rowBus.count - last) * 1000) / (now - at)))
      last = rowBus.count
      at = now
    }, 500)
    return () => clearInterval(id)
  }, [])
  return rate
}
