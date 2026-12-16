// SPDX-License-Identifier: GPL-3.0-or-later
import type { FpvSystem } from '../../data/fpvSystems'
import { useRadioStore } from '../../state/useRadioStore'

/** One row of channel buttons per band; pressing one tunes to it. */
export function ChannelGrid({ bands }: { bands: FpvSystem[] }) {
  const center = useRadioStore((s) => s.settings.center)
  const patch = useRadioStore((s) => s.patch)
  return (
    <div className="flex flex-col gap-1">
      {bands.map((band) => (
        <div key={band.id} className="grid grid-cols-8 gap-1">
          {band.channels.map((channel) => {
            const active = channel.centre * 1e6 === center
            return (
              <button
                key={channel.label}
                type="button"
                title={`${channel.centre} MHz`}
                onClick={() => patch({ center: channel.centre * 1e6 })}
                className={`h-7 rounded-ui text-[11px] font-medium transition-colors ${active ? 'bg-accent/20 text-accent' : 'bg-raised text-text hover:bg-line'}`}
              >
                {channel.label}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
