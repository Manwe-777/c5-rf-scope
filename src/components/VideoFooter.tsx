// SPDX-License-Identifier: GPL-3.0-or-later
import { useVideoStatus } from '../hooks/useVideoStatus'
import { useRadioStore } from '../state/useRadioStore'

/** Footer readouts while watching video. */
export function VideoFooter() {
  const status = useVideoStatus()
  const width = useRadioStore((s) => s.settings.videoWidth)
  const lock = status.framed ? (status.ntsc ? 'NTSC locked' : 'PAL locked') : status.locked ? 'Line sync only' : 'No sync'
  return (
    <>
      <span>{lock}</span>
      <span>{status.linesPerSecond} lines/s</span>
      <span>{width} points per line</span>
    </>
  )
}
