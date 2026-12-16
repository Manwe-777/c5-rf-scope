// SPDX-License-Identifier: GPL-3.0-or-later
import { ANALOG_BANDS, FPV_SYSTEMS } from '../data/fpvSystems'
import { usePlotHover } from '../hooks/usePlotHover'
import { fractionOf } from '../lib/fractionOf'
import { frequencyAt } from '../lib/frequencyAt'
import { systemsAt } from '../lib/systemsAt'
import { useFpvStore } from '../state/useFpvStore'
import { useHoverStore } from '../state/useHoverStore'
import { useRadioStore } from '../state/useRadioStore'
import { HoverLine } from './HoverLine'

const LANE = 14
const GAP = 2
const PAD = 6

/** One lane per enabled FPV system between the two plots; hovering lists what uses the frequency, and an analog channel opens its video. */
export function BandStrip() {
  const on = useFpvStore((s) => s.on)
  const selected = useFpvStore((s) => s.selected)
  const center = useRadioStore((s) => s.settings.center)
  const span = useRadioStore((s) => s.settings.span)
  const fraction = useHoverStore((s) => s.fraction)
  const patch = useRadioStore((s) => s.patch)
  const hover = usePlotHover()
  const systems = FPV_SYSTEMS.filter((s) => selected.includes(s.id))
  if (!on || systems.length === 0) return null

  const mhz = fraction === null ? null : frequencyAt(fraction, center, span) / 1e6
  const active = mhz === null ? [] : systemsAt(systems, mhz)
  const low = (center - span / 2) / 1e6
  const high = (center + span / 2) / 1e6

  return (
    <div className="relative shrink-0 overflow-hidden bg-panel" style={{ height: systems.length * (LANE + GAP) + PAD * 2 }} {...hover}>
      {systems.map((system, lane) =>
        system.channels
          .filter((c) => c.high >= low && c.low <= high)
          .map((c) => {
            const left = fractionOf(c.low * 1e6, center, span)
            const right = fractionOf(c.high * 1e6, center, span)
            const hot = active.some((m) => m.system === system && m.label === c.label)
            // Only analog channels carry a picture the board can show.
            const watchable = ANALOG_BANDS.includes(system)
            return (
              <div
                key={`${system.id}-${c.label}-${c.centre}`}
                title={watchable ? `Watch ${c.label} (${c.centre} MHz)` : undefined}
                onClick={watchable ? () => patch({ video: true, center: c.centre * 1e6 }) : undefined}
                className={`absolute flex items-center justify-center overflow-hidden whitespace-nowrap rounded text-[10px] font-medium leading-none text-bg ${watchable ? 'cursor-pointer' : ''}`}
                style={{
                  left: `${left * 100}%`,
                  width: `${(right - left) * 100}%`,
                  top: PAD + lane * (LANE + GAP),
                  height: LANE,
                  background: system.color,
                  opacity: hot ? 1 : 0.7,
                  outline: hot ? '1.5px solid #dcd9e8' : undefined,
                }}
              >
                {c.label}
              </div>
            )
          }),
      )}
      <HoverLine />
      {active.length > 0 && fraction !== null && (
        <div
          className="pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-lg bg-raised/95 px-2.5 py-1.5 text-xs text-text shadow-lg shadow-black/30"
          style={fraction > 0.7 ? { right: `calc(${(1 - fraction) * 100}% + 8px)` } : { left: `calc(${fraction * 100}% + 8px)` }}
        >
          {active.map((m, i) => (
            <div key={i}>
              <span style={{ color: m.system.color }}>■</span> {m.system.name} {m.label}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
