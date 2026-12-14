// SPDX-License-Identifier: GPL-3.0-or-later
import { formatMhz } from '../lib/formatMhz'
import { frequencyAt } from '../lib/frequencyAt'
import { useHoverStore } from '../state/useHoverStore'
import { useRadioStore } from '../state/useRadioStore'

/** The shared crosshair: every plot draws one at the same fraction of its width. */
export function HoverLine({ showLabel = false }: { showLabel?: boolean }) {
  const fraction = useHoverStore((s) => s.fraction)
  const center = useRadioStore((s) => s.settings.center)
  const span = useRadioStore((s) => s.settings.span)
  if (fraction === null) return null
  const flip = fraction > 0.85
  return (
    <>
      <div className="pointer-events-none absolute inset-y-0 w-px bg-text/50" style={{ left: `${fraction * 100}%` }} />
      {showLabel && (
        <div
          className="pointer-events-none absolute top-1 rounded-md bg-raised/95 px-1.5 py-0.5 text-xs text-text"
          style={{ left: `${fraction * 100}%`, transform: flip ? 'translateX(calc(-100% - 4px))' : 'translateX(4px)' }}
        >
          {formatMhz(frequencyAt(fraction, center, span), 2)} MHz
        </div>
      )}
    </>
  )
}
