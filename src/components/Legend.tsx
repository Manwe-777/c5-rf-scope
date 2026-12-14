// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef } from 'react'
import { paletteColor } from '../lib/paletteColor'
import { useRadioStore } from '../state/useRadioStore'

/** Colour bar for the current palette with the level window's end points. */
export function Legend() {
  const ref = useRef<HTMLCanvasElement>(null)
  const palette = useRadioStore((s) => s.settings.palette)
  const floor = useRadioStore((s) => s.settings.floor)
  const range = useRadioStore((s) => s.settings.range)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const image = ctx.createImageData(256, 1)
    const pixels = new Uint32Array(image.data.buffer)
    for (let x = 0; x < 256; x++) pixels[x] = paletteColor(x / 255, palette)
    ctx.putImageData(image, 0, 0)
  }, [palette])
  return (
    <span className="flex items-center gap-1.5">
      <span>{floor}</span>
      <canvas ref={ref} width={256} height={1} className="h-2.5 w-24 rounded-sm" />
      <span>{floor + range} dBFS</span>
    </span>
  )
}
