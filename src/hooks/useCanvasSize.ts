// SPDX-License-Identifier: GPL-3.0-or-later
import { useLayoutEffect, useState, type RefObject } from 'react'

/** Keeps a canvas's pixel size equal to its on-screen size and returns that size in device pixels. */
export function useCanvasSize(ref: RefObject<HTMLCanvasElement | null>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const update = () => {
      const ratio = window.devicePixelRatio || 1
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [ref])
  return size
}
