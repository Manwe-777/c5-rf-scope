// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react'
import { dbFromByte } from '../lib/dbFromByte'
import { frequencyAt } from '../lib/frequencyAt'
import { rowBus } from '../state/rowBus'
import { useRadioStore } from '../state/useRadioStore'

export interface Peak {
  hz: number
  db: number
}

/** Strongest bin of the latest row, refreshed four times a second. */
export function usePeak(): Peak | null {
  const [peak, setPeak] = useState<Peak | null>(null)
  useEffect(() => {
    const id = setInterval(() => {
      const row = rowBus.latest
      if (!row) return setPeak(null)
      let best = 0
      for (let i = 1; i < row.data.length; i++) if (row.data[i] > row.data[best]) best = i
      const { center, span } = useRadioStore.getState().settings
      setPeak({ hz: frequencyAt((best + 0.5) / row.data.length, center, span), db: dbFromByte(row.data[best]) })
    }, 250)
    return () => clearInterval(id)
  }, [])
  return peak
}
