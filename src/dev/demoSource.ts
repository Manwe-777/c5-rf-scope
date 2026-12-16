// SPDX-License-Identifier: GPL-3.0-or-later
import { isSweep } from '../lib/isSweep'
import { useRadioStore } from '../state/useRadioStore'
import { videoBus } from '../video/videoBus'
import { demoVideoPacket } from './demoVideoPacket'

// Dev only (?demo): feeds synthetic rows so the plots can be checked without a board.
export function startDemo(): void {
  const store = useRadioStore.getState()
  store.setConnection('live')
  let seq = 0
  setInterval(() => {
    const { settings, revision, connection } = useRadioStore.getState()
    if (connection === 'tuning') useRadioStore.getState().setLive(revision)
    if (settings.video) return videoBus.publish(demoVideoPacket(settings.videoWidth, performance.now()), performance.now())
    const n = isSweep(settings.span) ? 2048 : 1024
    const data = new Uint8Array(n)
    const t = performance.now() / 1000
    for (let i = 0; i < n; i++) {
      const x = i / n
      const noise = 60 + Math.random() * 8
      const peak = (c: number, w: number, h: number) => h * Math.exp(-(((x - c) / w) ** 2))
      data[i] = Math.min(255, noise + peak(0.3 + 0.02 * Math.sin(t), 0.012, 110) + peak(0.62, 0.02, 70) + peak(0.8, 0.006, 90))
    }
    useRadioStore.getState().handleRow({ data, seq: seq++, gap: false, revision, center: settings.center, span: settings.span, fft: settings.fft, at: performance.now() }, null)
  }, 33)
}
