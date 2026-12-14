// SPDX-License-Identifier: GPL-3.0-or-later
import { viewBins } from '../lib/viewBins'

export interface SpectrumPacket {
  seq: number
  data: Uint8Array
  fft: number
}

// RF bin x sits at wire bin (3n/2 - x) mod n because the firmware's I/Q order is mirrored; +71 puts bytes on the display scale.
export function decodeSpectrumPacket(packet: Uint8Array, fft: number, spanHz: number): SpectrumPacket | null {
  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength)
  const n = 1 << packet[26]
  if (n !== fft || packet[27] !== 2) return null
  const [first, count] = viewBins(fft, spanHz)
  const data = new Uint8Array(count)
  for (let i = 0; i < count; i++) data[i] = Math.min(255, packet[28 + ((n / 2 + n - (first + i)) & (n - 1))] + 71)
  return { seq: view.getUint32(4, true), data, fft: n }
}

export interface SweepPacket {
  sweepUs: number
  data: Uint8Array
}

export function decodeSweepPacket(packet: Uint8Array, centerHz: number, spanHz: number, fft: number): SweepPacket | null {
  const view = new DataView(packet.buffer, packet.byteOffset, packet.byteLength)
  if (view.getUint32(8, true) !== centerHz / 1000 || view.getUint32(12, true) !== spanHz / 1000 || view.getUint16(24, true) !== fft) return null
  return { sweepUs: view.getUint32(16, true), data: packet.slice(28, 28 + 2048) }
}
