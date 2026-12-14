// SPDX-License-Identifier: GPL-3.0-or-later
import { fractionOf } from '../lib/fractionOf'
import { niceTicks } from '../lib/niceTicks'
import { useRadioStore } from '../state/useRadioStore'

export function FrequencyAxis() {
  const center = useRadioStore((s) => s.settings.center)
  const span = useRadioStore((s) => s.settings.span)
  const ticks = niceTicks(center - span / 2, center + span / 2, 8)
  const decimals = span < 5_000_000 ? 2 : span < 50_000_000 ? 1 : 0
  return (
    <div className="relative h-5 shrink-0 border-y border-line bg-panel text-[11px] text-muted">
      {ticks.map((hz) => {
        const f = fractionOf(hz, center, span)
        if (f < 0.02 || f > 0.98) return null
        return (
          <span key={hz} className="absolute top-1 -translate-x-1/2" style={{ left: `${f * 100}%` }}>
            {(hz / 1e6).toFixed(decimals)}
          </span>
        )
      })}
      <span className="absolute right-1 top-1 text-accent">MHz</span>
    </div>
  )
}
