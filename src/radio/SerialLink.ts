// SPDX-License-Identifier: GPL-3.0-or-later
import { BAUD_DEFAULT, type Link } from './Link'

const PORT_OPTIONS = { bufferSize: 1 << 18 }

export class SerialLink implements Link {
  baud = BAUD_DEFAULT
  dead = false
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private swapping: Promise<void> | null = null

  constructor(private readonly port: SerialPort) {}

  private async openPort(baud: number): Promise<void> {
    await this.port.open({ baudRate: baud, ...PORT_OPTIONS })
    try {
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false })
    } catch {
      // some adapters do not support signal control
    }
    this.reader = this.port.readable!.getReader()
    this.baud = baud
  }

  open(): Promise<void> {
    return this.openPort(BAUD_DEFAULT)
  }

  async read(): Promise<Uint8Array | null> {
    for (;;) {
      if (this.swapping) {
        await this.swapping
        continue
      }
      try {
        const result = await this.reader!.read()
        if (result.done) {
          if (this.swapping) continue
          return null
        }
        return result.value
      } catch (error) {
        if (this.swapping) continue
        throw error
      }
    }
  }

  async write(data: Uint8Array): Promise<void> {
    const writer = this.port.writable!.getWriter()
    try {
      await writer.write(data)
    } finally {
      writer.releaseLock()
    }
  }

  // Web Serial cannot change the speed of an open port, so the port is closed and reopened.
  async setBaud(baud: number): Promise<void> {
    if (baud === this.baud) return
    let done!: () => void
    this.swapping = new Promise<void>((resolve) => (done = resolve))
    try {
      await this.reader?.cancel().catch(() => undefined)
      this.reader?.releaseLock()
      await this.port.close()
      await this.openPort(baud)
    } finally {
      this.swapping = null
      done()
    }
  }

  async close(): Promise<void> {
    await this.reader?.cancel().catch(() => undefined)
    try {
      this.reader?.releaseLock()
    } catch {
      // already released
    }
    await this.port.close().catch(() => undefined)
  }
}
