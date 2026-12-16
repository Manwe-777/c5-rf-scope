// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react'
import { videoBus } from '../video/videoBus'

export interface VideoStatus {
  /** The demodulator follows the line sync. */
  locked: boolean
  /** It also knows which line is which, so there is a picture. */
  framed: boolean
  ntsc: boolean
  linesPerSecond: number
}

const NONE: VideoStatus = { locked: false, framed: false, ntsc: false, linesPerSecond: 0 }

/** Lock state and line rate of the video stream, refreshed twice a second. */
export function useVideoStatus(): VideoStatus {
  const [status, setStatus] = useState(NONE)
  useEffect(() => {
    let last = videoBus.picture.lines
    let at = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const { state, picture } = videoBus
      const lines = Math.max(0, picture.lines - last)
      setStatus({ locked: !!(state & 1), framed: !!(state & 2), ntsc: !!(state & 4), linesPerSecond: Math.round((lines * 1000) / (now - at)) })
      last = picture.lines
      at = now
    }, 500)
    return () => clearInterval(id)
  }, [])
  return status
}
