// SPDX-License-Identifier: GPL-3.0-or-later
import { useRowRate } from '../hooks/useRowRate'
import { usePeak } from '../hooks/usePeak'
import { formatMhz } from '../lib/formatMhz'
import { isSweep } from '../lib/isSweep'
import { rateFor } from '../lib/rateFor'
import { useRadioStore } from '../state/useRadioStore'
import { Legend } from './Legend'

const STATUS = { disconnected: 'OFFLINE', connecting: 'CONNECTING', tuning: 'TUNING', live: 'LIVE', error: 'RETRYING' } as const

export function Footer() {
  const connection = useRadioStore((s) => s.connection)
  const message = useRadioStore((s) => s.message)
  const settings = useRadioStore((s) => s.settings)
  const sweepUs = useRadioStore((s) => s.sweepUs)
  const fps = useRowRate()
  const peak = usePeak()
  const sweep = isSweep(settings.span)
  const detail = sweep
    ? `SWEEP ${sweepUs ? Math.round(sweepUs / 1000) + ' ms' : '--'} / cell ${Math.round(settings.span / 2048 / 1000)} kHz`
    : `${Math.round(rateFor(settings.span) / settings.fft)} Hz/bin / FFT ${settings.fft}`
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-panel px-3 py-1.5 text-[11px] text-muted">
      <span className={connection === 'live' ? 'text-accent' : connection === 'error' ? 'text-danger' : 'text-warn'}>
        ● {STATUS[connection]}
        {connection === 'live' && ` ${fps} FPS`}
      </span>
      <span>{detail}</span>
      <span>{settings.speed}s / screen</span>
      <span>{peak ? `PEAK ${formatMhz(peak.hz, 2)} MHz ${peak.db.toFixed(1)} dBFS` : 'PEAK --'}</span>
      {connection === 'error' && message && <span className="text-danger">{message}</span>}
      <span className="ml-auto">
        <Legend />
      </span>
    </footer>
  )
}
