// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef } from 'react'
import { useCanvasSize } from '../hooks/useCanvasSize'
import { useFrame } from '../hooks/useFrame'
import { useVideoStatus } from '../hooks/useVideoStatus'
import { analogChannelAt } from '../lib/analogChannelAt'
import { fitBox } from '../lib/fitBox'
import { formatMhz } from '../lib/formatMhz'
import { useRadioStore } from '../state/useRadioStore'
import { videoBus } from '../video/videoBus'

const ASPECT = 4 / 3

export function VideoView() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(canvas)
  const center = useRadioStore((s) => s.settings.center)
  const live = useRadioStore((s) => s.connection === 'live')
  const status = useVideoStatus()
  const drawn = useRef({ source: null as HTMLCanvasElement | null, changes: -1, width: 0, height: 0 })

  useFrame(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    const { picture } = videoBus
    const d = drawn.current
    if (!el || !ctx || !size.width) return
    if (d.changes === picture.changes && d.width === size.width && d.height === size.height) return
    d.changes = picture.changes
    d.width = size.width
    d.height = size.height
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, size.width, size.height)
    if (picture.empty) return
    // The picture is drawn at its own size first and scaled by the browser, which also smooths the wide pixels.
    d.source ??= document.createElement('canvas')
    if (d.source.width !== picture.width || d.source.height !== picture.rows) {
      d.source.width = picture.width
      d.source.height = picture.rows
    }
    d.source.getContext('2d')!.putImageData(new ImageData(picture.render() as Uint8ClampedArray<ArrayBuffer>, picture.width, picture.rows), 0, 0)
    const box = fitBox(size.width, size.height, ASPECT)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(d.source, box.x, box.y, box.width, box.height)
  })

  const channel = analogChannelAt(center)
  const notice = !live ? '' : !status.locked ? `No video on ${formatMhz(center, 1)} MHz` : !status.framed ? 'Signal found, waiting for the frame sync' : ''
  return (
    <div className="relative min-h-0 flex-1 bg-black">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div className="absolute left-3 top-3 rounded-ui bg-panel/80 px-2.5 py-1 text-xs text-text">
        {channel && <span className="mr-2 font-semibold text-accent">{channel}</span>}
        {formatMhz(center, 1)} MHz
        {status.framed && <span className="ml-2 text-muted">{status.ntsc ? 'NTSC' : 'PAL'}</span>}
      </div>
      {notice && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="rounded-ui bg-panel/80 px-4 py-2 text-sm text-muted">{notice}</span>
        </div>
      )}
    </div>
  )
}
