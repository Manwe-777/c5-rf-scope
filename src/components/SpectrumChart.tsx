// SPDX-License-Identifier: GPL-3.0-or-later
import { useRef } from 'react'
import { useCanvasSize } from '../hooks/useCanvasSize'
import { useFrame } from '../hooks/useFrame'
import { usePlotHover } from '../hooks/usePlotHover'
import { dbFromByte } from '../lib/dbFromByte'
import { decimateRow } from '../lib/decimateRow'
import { frequencyAt } from '../lib/frequencyAt'
import { isSweep } from '../lib/isSweep'
import { niceTicks } from '../lib/niceTicks'
import { rowBus } from '../state/rowBus'
import { useRadioStore } from '../state/useRadioStore'
import { HoverLine } from './HoverLine'

const TRACE = '#5fd4c4'
const HOLD = '#f2b857'
const GRID = 'rgba(140,135,166,0.14)'
const LABEL = 'rgba(140,135,166,0.9)'

export function SpectrumChart() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(canvas)
  const hover = usePlotHover()
  const hold = useRef<{ data: Uint8Array; key: string } | null>(null)
  const drawn = useRef<{ row: unknown; floor: number; range: number; width: number; height: number; hold: boolean }>({
    row: null,
    floor: 0,
    range: 0,
    width: 0,
    height: 0,
    hold: false,
  })

  useFrame(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx || !size.width) return
    const { settings, epoch } = useRadioStore.getState()
    const row = rowBus.latest
    const last = drawn.current
    if (last.row === row && last.floor === settings.floor && last.range === settings.range && last.width === size.width && last.height === size.height && last.hold === settings.hold) return
    drawn.current = { row, floor: settings.floor, range: settings.range, width: size.width, height: size.height, hold: settings.hold }

    const ratio = window.devicePixelRatio || 1
    const { width, height } = size
    ctx.clearRect(0, 0, width, height)
    ctx.font = `${12 * ratio}px 'Manrope Variable', sans-serif`
    ctx.lineWidth = 1

    const yOf = (db: number) => height - ((db - settings.floor) / settings.range) * height
    ctx.strokeStyle = GRID
    ctx.fillStyle = LABEL
    for (const db of niceTicks(settings.floor, settings.floor + settings.range, 6)) {
      const y = Math.round(yOf(db)) + 0.5
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
      ctx.fillText(`${db}`, 8 * ratio, y - 5 * ratio)
    }
    const span = settings.span
    for (const hz of niceTicks(settings.center - span / 2, settings.center + span / 2, 10)) {
      const x = Math.round(((hz - (settings.center - span / 2)) / span) * width) + 0.5
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    if (!row) return

    const columns = decimateRow(row.data, width)
    const key = `${epoch}:${settings.holdRevision}:${width}`
    if (settings.hold) {
      if (!hold.current || hold.current.key !== key) hold.current = { data: new Uint8Array(width), key }
      for (let x = 0; x < width; x++) if (columns[x] > hold.current.data[x]) hold.current.data[x] = columns[x]
      draw(ctx, hold.current.data, yOf, HOLD, width)
    } else {
      hold.current = null
    }
    draw(ctx, columns, yOf, TRACE, width, true)
  })

  const retune = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const { settings, patch } = useRadioStore.getState()
    const center = frequencyAt((event.clientX - box.left) / box.width, settings.center, settings.span)
    patch({ center, ...(isSweep(settings.span) ? { span: 40_000_000 } : {}) })
  }

  const down = useRef<{ x: number; y: number } | null>(null)
  return (
    <div
      className="relative min-h-0 flex-1 cursor-crosshair touch-none"
      {...hover}
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      onPointerUp={(e) => {
        const start = down.current
        down.current = null
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 8) retune(e)
      }}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <HoverLine showLabel />
    </div>
  )
}

function draw(ctx: CanvasRenderingContext2D, columns: Uint8Array, yOf: (db: number) => number, color: string, width: number, fill = false) {
  ctx.beginPath()
  for (let x = 0; x < width; x++) {
    const y = yOf(dbFromByte(columns[x]))
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = color
  ctx.lineWidth = fill ? 1.25 : 1
  ctx.stroke()
  if (fill) {
    ctx.lineTo(width, ctx.canvas.height)
    ctx.lineTo(0, ctx.canvas.height)
    ctx.closePath()
    ctx.fillStyle = 'rgba(95,212,196,0.09)'
    ctx.fill()
  }
}
