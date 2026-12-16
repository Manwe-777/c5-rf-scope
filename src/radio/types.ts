// SPDX-License-Identifier: GPL-3.0-or-later
export interface Row {
  data: Uint8Array
  seq: number
  gap: boolean
  revision: number
  center: number
  span: number
  fft: number
  at: number
}

export interface RadioConfig {
  center: number
  span: number
  gain: number
  fft: number
  /** Set when the board should stream video instead of spectra. */
  video: VideoConfig | null
  revision: number
}

export type ConnectionState = 'disconnected' | 'connecting' | 'tuning' | 'live' | 'error'

/** What the board needs to demodulate analog FM video. */
export interface VideoConfig {
  /** Luminance samples per line. */
  width: number
  /** Where the receiver tunes relative to the channel frequency, in Hz; 'auto' centres on the measured signal. */
  offset: number | 'auto'
  /** Colour values per line, 0 for a greyscale picture. */
  colour: number
  /** Ask for whole first fields in packed records, which only this project's firmware sends. */
  packed?: boolean
}

/**
 * One checked frame of line records from the board's FM video demodulator: VFL (luminance, a byte a point),
 * VFP (luminance, packed four bits a point) or VFC (colour).
 */
export interface VideoPacket {
  kind: 'luma' | 'packed' | 'colour'
  seq: number
  /** Records in the payload. */
  count: number
  /** Points per line; for colour, the bytes of a record after its 8-byte header. */
  width: number
  /** Bytes per record. */
  record: number
  /** Not for colour: bit 0 line lock, bit 1 vertical lock, bit 2 NTSC, bit 3 sync tip at the highest frequency. */
  state: number
  tipKhz: number
  blankKhz: number
  payload: Uint8Array
}
