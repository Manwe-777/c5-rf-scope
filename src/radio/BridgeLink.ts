// SPDX-License-Identifier: GPL-3.0-or-later
import { BAUD_DEFAULT, type Link } from './Link'

// Talks to bridge.py, which holds the serial port and relays it over HTTP.
export class BridgeLink implements Link {
  baud = BAUD_DEFAULT
  dead = false
  private abort = new AbortController()
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private closing = false

  async open(): Promise<void> {
    try {
      const info = await (await fetch('bridge/info', { cache: 'no-store' })).json()
      this.baud = info.baud || BAUD_DEFAULT
    } catch {
      // keep the default
    }
    const response = await fetch('rx', { signal: this.abort.signal, cache: 'no-store' })
    if (!response.ok) throw new Error((await response.text()) || `Bridge error ${response.status}`)
    this.reader = response.body!.getReader()
  }

  async read(): Promise<Uint8Array | null> {
    try {
      const result = await this.reader!.read()
      return result.done ? null : result.value
    } catch {
      if (this.closing) return null
      throw new Error('Lost the connection to the bridge.')
    }
  }

  async write(data: Uint8Array): Promise<void> {
    let response: Response
    try {
      response = await fetch('tx', { method: 'POST', body: data as BodyInit })
    } catch {
      throw new Error('Lost the connection to the bridge.')
    }
    if (!response.ok) throw new Error((await response.text()) || `Bridge write failed (${response.status})`)
  }

  async setBaud(baud: number): Promise<void> {
    if (baud === this.baud) return
    const response = await fetch(`baud?rate=${baud}`, { method: 'POST' })
    if (!response.ok) throw new Error(`Bridge could not change baud: ${await response.text()}`)
    this.baud = baud
  }

  async close(): Promise<void> {
    this.closing = true
    this.abort.abort()
  }
}

export async function bridgeAvailable(): Promise<boolean> {
  try {
    const response = await fetch('bridge/info', { cache: 'no-store' })
    return response.ok && (await response.json()).port !== undefined
  } catch {
    return false
  }
}
