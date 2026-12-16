// SPDX-License-Identifier: GPL-3.0-or-later
import { useRowRate } from '../hooks/useRowRate'
import { usePeak } from '../hooks/usePeak'
import { formatMhz } from '../lib/formatMhz'
import { isSweep } from '../lib/isSweep'
import { rateFor } from '../lib/rateFor'
import { useRadioStore } from '../state/useRadioStore'
import { Legend } from './Legend'
import { VideoFooter } from './VideoFooter'

const STATUS = { disconnected: 'Offline', connecting: 'Connecting', tuning: 'Tuning', live: 'Live', error: 'Retrying' } as const

export function Footer() {
  const connection = useRadioStore((s) => s.connection)
  const message = useRadioStore((s) => s.message)
  const settings = useRadioStore((s) => s.settings)
  const sweepUs = useRadioStore((s) => s.sweepUs)
  const fps = useRowRate()
  const peak = usePeak()
  const sweep = isSweep(settings.span)
  const detail = sweep
    ? `Sweep ${sweepUs ? Math.round(sweepUs / 1000) + ' ms' : '--'} / cell ${Math.round(settings.span / 2048 / 1000)} kHz`
    : `${Math.round(rateFor(settings.span) / settings.fft)} Hz/bin / FFT ${settings.fft}`
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/70 bg-panel px-4 py-2 text-xs text-muted">
      <span className={connection === 'live' ? 'text-accent' : connection === 'error' ? 'text-danger' : 'text-warn'}>
        ● {STATUS[connection]}
        {connection === 'live' && !settings.video && ` ${fps} FPS`}
      </span>
      {settings.video ? (
        <VideoFooter />
      ) : (
        <>
          <span>{detail}</span>
          <span>{settings.speed}s / screen</span>
          <span>{peak ? `Peak ${formatMhz(peak.hz, 2)} MHz ${peak.db.toFixed(1)} dBFS` : 'Peak --'}</span>
        </>
      )}
      {connection === 'error' && message && <span className="text-danger">{message}</span>}
      {!settings.video && (
        <span className="ml-auto">
          <Legend />
        </span>
      )}
    </footer>
  )
}
