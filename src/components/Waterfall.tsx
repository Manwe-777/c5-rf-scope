// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef } from 'react'
import { useCanvasSize } from '../hooks/useCanvasSize'
import { useFrame } from '../hooks/useFrame'
import { usePlotHover } from '../hooks/usePlotHover'
import { buildLut } from '../lib/buildLut'
import { decimateRow } from '../lib/decimateRow'
import { rowBus } from '../state/rowBus'
import { useRadioStore } from '../state/useRadioStore'
import { HoverLine } from './HoverLine'

export function Waterfall() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(canvas)
  const hover = usePlotHover()
  // The history lives in a backing canvas because resizing the visible one (for example when the band strip
  // changes height) clears it.
  const state = useRef({
    back: null as HTMLCanvasElement | null,
    epoch: -1,
    carry: 0,
    last: 0,
    lut: new Uint32Array(256) as Uint32Array<ArrayBuffer>,
    lutKey: '',
  })

  useFrame((now) => {
    const el = canvas.current
    const visible = el?.getContext('2d')
    if (!el || !visible || !size.width) return
    const s = state.current
    const { settings, epoch } = useRadioStore.getState()

    if (!s.back) s.back = document.createElement('canvas')
    if (s.back.width !== size.width || s.back.height !== size.height) {
      const old = s.back
      const next = document.createElement('canvas')
      next.width = size.width
      next.height = size.height
      if (old.width && old.height) next.getContext('2d')!.drawImage(old, 0, 0, old.width, old.height, 0, 0, size.width, old.height)
      s.back = next
    }
    const ctx = s.back.getContext('2d')!

    const elapsed = s.last ? Math.min(0.25, (now - s.last) / 1000) : 0
    s.last = now
    if (s.epoch !== epoch) {
      ctx.clearRect(0, 0, size.width, size.height)
      s.epoch = epoch
      s.carry = 0
    }

    const row = rowBus.latest
    if (row && !settings.paused) {
      // The history length sets how many pixel lines scroll per second.
      s.carry += (elapsed * size.height) / settings.speed
      const lines = Math.floor(s.carry)
      if (lines >= 1) {
        s.carry -= lines
        const count = Math.min(lines, size.height)
        const lutKey = `${settings.floor}:${settings.range}:${settings.palette}`
        if (s.lutKey !== lutKey) {
          s.lut = buildLut(settings.floor, settings.range, settings.palette)
          s.lutKey = lutKey
        }
        const columns = decimateRow(row.data, size.width)
        const image = ctx.createImageData(size.width, 1)
        const pixels = new Uint32Array(image.data.buffer)
        for (let x = 0; x < size.width; x++) pixels[x] = s.lut[columns[x]]
        ctx.drawImage(s.back, 0, count)
        for (let y = 0; y < count; y++) ctx.putImageData(image, 0, y)
      }
    }

    visible.clearRect(0, 0, size.width, size.height)
    visible.drawImage(s.back, 0, 0)
  })

  return (
    <div className="relative min-h-0 flex-1 cursor-crosshair bg-[#0d0b13]" {...hover}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <HoverLine />
    </div>
  )
}
