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
  revision: number
}

export type ConnectionState = 'disconnected' | 'connecting' | 'tuning' | 'live' | 'error'
