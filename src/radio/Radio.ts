// SPDX-License-Identifier: GPL-3.0-or-later
import { VIDEO_AUTO_GAIN, VIDEO_FILTER_MHZ, VIDEO_SELECT, VIDEO_SELECT_PACKED } from '../lib/constants'
import { FIXED_SPANS } from '../lib/fixedSpans'
import { isSweep } from '../lib/isSweep'
import { tuneFrequency } from '../lib/tuneFrequency'
import { BAUD_DEFAULT, BAUD_TARGET, type Link } from './Link'
import { PacketParser } from './PacketParser'
import { decodeSpectrumPacket, decodeSweepPacket } from './decodePackets'
import { VideoCentring } from './VideoCentring'
import { videoBudget } from './videoBudget'
import type { RadioConfig, Row, VideoPacket } from './types'

class ReplyTimeout extends Error {}

export interface RadioHost {
  /** What the display currently wants the board to do. */
  wanted(): RadioConfig
  paused(): boolean
  onRow(row: Row, sweepUs: number | null): void
  onVideo(packet: VideoPacket): void
  onTuning(): void
  onLive(revision: number): void
  onFault(message: string): void
  onLinkLost(message: string): void
}

/** Owns one link to the board: handshake, tuning, and turning packets into display rows. */
export class Radio {
  private readonly parser: PacketParser
  private lines: string[] = []
  private wake: (() => void) | null = null
  private failure: Error | null = null
  private closed = false
  private ready = false
  /** The reply line that ends the running stream, or null when nothing is streaming. */
  private streaming: string | null = null
  private uart = false
  /** The firmware is this project's build, which can send whole fields in packed records. */
  private packed = false
  private readonly centring = new VideoCentring()
  private centredRevision = 0
  private recentre = false
  private accepting = false
  private sweepSupported = false
  private config: RadioConfig | null = null
  private appliedRevision = 0
  private lastPacketAt = 0
  private lastSeq: number | null = null
  private gap = true
  private rowSeq = 0

  constructor(
    private readonly link: Link,
    private readonly host: RadioHost,
  ) {
    this.parser = new PacketParser({
      onSpectrum: (packet) => this.onSpectrum(packet),
      onSweep: (packet) => this.onSweep(packet),
      onVideo: (packet) => this.onVideo(packet),
      onLine: (line) => this.lines.push(line),
      onCorrupt: () => (this.gap = true),
    })
  }

  /** Tells the run loop that the wanted configuration may have changed. */
  nudge(): void {
    this.wake?.()
  }

  async close(): Promise<void> {
    this.closed = true
    this.wake?.()
    await this.link.close()
  }

  async run(): Promise<void> {
    void this.pump()
    while (!this.closed) {
      try {
        if (!this.ready) {
          this.streaming = null
          this.accepting = false
          this.parser.reset()
          this.lines.length = 0
          await this.handshake()
          this.ready = true
          this.appliedRevision = 0
        }
        if (this.appliedRevision !== this.host.wanted().revision || !this.streaming || this.recentre) await this.apply()
        if (this.failure) throw this.failure
        await this.sleepUntilNudged(50)
        const limit = this.config && !this.config.video && isSweep(this.config.span) ? 10_000 : 2_000
        if (this.streaming && performance.now() - this.lastPacketAt > limit) throw new Error('No data from the board.')
      } catch (error) {
        if (this.closed) return
        const message = error instanceof Error ? error.message : String(error)
        this.ready = false
        if (this.link.dead) {
          this.host.onLinkLost(message)
          return
        }
        this.host.onFault(message)
        await new Promise((resolve) => setTimeout(resolve, 1500))
      }
    }
  }

  private async pump(): Promise<void> {
    try {
      for (;;) {
        const chunk = await this.link.read()
        if (!chunk) throw new Error('The serial connection closed.')
        this.parser.feed(chunk)
        this.wake?.()
      }
    } catch (error) {
      this.failure = error instanceof Error ? error : new Error(String(error))
      this.link.dead = true
      this.wake?.()
    }
  }

  private sleepUntilNudged(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        this.wake = null
        resolve()
      }
      this.wake = done
      setTimeout(done, ms)
    })
  }

  private onSpectrum(packet: Uint8Array): void {
    const config = this.config
    if (!this.accepting || !config || config.video || isSweep(config.span)) return
    this.lastPacketAt = performance.now()
    const decoded = decodeSpectrumPacket(packet, config.fft, config.span)
    if (!decoded) return
    if (this.lastSeq !== null && decoded.seq !== ((this.lastSeq + 1) >>> 0)) this.gap = true
    this.lastSeq = decoded.seq
    this.publish(config, decoded.data, null)
  }

  private onSweep(packet: Uint8Array): void {
    const config = this.config
    if (!this.accepting || !config || config.video || !isSweep(config.span)) return
    this.lastPacketAt = performance.now()
    const decoded = decodeSweepPacket(packet, config.center, config.span, config.fft)
    if (decoded) this.publish(config, decoded.data, decoded.sweepUs)
  }

  private onVideo(packet: VideoPacket): void {
    const config = this.config
    if (!this.accepting || !config?.video) return
    this.lastPacketAt = performance.now()
    if (config.video.offset === 'auto' && !this.recentre && this.centring.observe(packet)) {
      this.recentre = true
      this.wake?.()
    }
    if (this.host.paused() || config.revision !== this.host.wanted().revision) return
    this.host.onVideo(packet)
  }

  private publish(config: RadioConfig, data: Uint8Array, sweepUs: number | null): void {
    const now = performance.now()
    this.rowSeq = (this.rowSeq + 1) >>> 0
    const gap = this.gap
    this.gap = false
    if (this.host.paused() || config.revision !== this.host.wanted().revision) return
    this.host.onRow(
      { data, seq: this.rowSeq, gap, revision: config.revision, center: config.center, span: config.span, fft: config.fft, at: now },
      sweepUs,
    )
  }

  private send(text: string): Promise<void> {
    return this.link.write(new TextEncoder().encode(text + '\n'))
  }

  private async waitLine(prefix: string, ms: number, ignoreErrors = false): Promise<string> {
    const end = performance.now() + ms
    for (;;) {
      while (this.lines.length) {
        const line = this.lines.shift()!
        if (line.startsWith(prefix)) return line
        if (line.startsWith('ERR') && !ignoreErrors) throw new Error('The board refused a command: ' + line)
      }
      if (this.failure) throw this.failure
      const left = end - performance.now()
      if (left <= 0) throw new ReplyTimeout('No reply to ' + prefix.trim())
      await this.sleepUntilNudged(Math.min(left, 50))
    }
  }

  private async command(text: string, prefix: string, ms = 2500): Promise<string> {
    this.lines.length = 0
    await this.send(text)
    return this.waitLine(prefix, ms)
  }

  private async trySync(tries: number): Promise<boolean> {
    for (let i = 0; i < tries; i++) {
      const nonce = String(Math.floor(Math.random() * 1e8) + 1e8)
      this.lines.length = 0
      await this.send('\nSYNC ' + nonce)
      try {
        await this.waitLine('SYNC ' + nonce, 450, true)
        return true
      } catch (error) {
        if (!(error instanceof ReplyTimeout)) throw error
      }
    }
    return false
  }

  private async handshake(): Promise<void> {
    const link = this.link
    const other = link.baud !== BAUD_TARGET ? BAUD_TARGET : BAUD_DEFAULT
    let ok = await this.trySync(3)
    if (!ok) {
      await link.setBaud(other)
      ok = await this.trySync(6)
    }
    if (!ok) throw new Error('The board did not answer. Check the firmware and the port.')
    await this.command('RELEASE', 'OK', 3500)
    let transport = ''
    try {
      transport = await this.command('TRANSPORT?', 'TRANSPORT ', 1500)
    } catch {
      if (this.failure) throw this.failure
    }
    this.uart = transport.startsWith('TRANSPORT UART')
    if (this.uart && link.baud !== BAUD_TARGET) {
      try {
        await this.command(`BAUD ${BAUD_TARGET}`, 'OK BAUD', 1500)
        await link.setBaud(BAUD_TARGET)
        if (!(await this.trySync(4))) throw new ReplyTimeout('no answer at 1 Mbaud')
      } catch {
        if (this.failure) throw this.failure
        await link.setBaud(BAUD_DEFAULT)
        if (!(await this.trySync(6))) throw new Error('The board stopped answering while changing the serial speed. Unplug it and retry.')
      }
    }
    this.packed = (await this.command('CAPS', 'CAPS ', 2500)).split(' ').includes('VFMPACK')
    const info = await this.command('INFO', 'C5SDR 6 ', 2500)
    if (!info.includes(' p4=1')) throw new Error('The firmware is not the RF Scope build (INFO lacks p4=1): ' + info)
    try {
      await this.command('P4SWEEP?', 'P4SWEEP 1 2048 80000000 16000', 1500)
      this.sweepSupported = true
    } catch {
      if (this.failure) throw this.failure
      this.sweepSupported = false
    }
  }

  private async stopStream(): Promise<void> {
    const end = this.streaming
    if (!end) return
    this.streaming = null
    await this.send('')
    await this.waitLine(end, 3500)
  }

  private async apply(): Promise<void> {
    const config = { ...this.host.wanted() }
    this.host.onTuning()
    await this.stopStream()
    this.accepting = false
    this.lastSeq = null
    this.gap = true
    this.config = config
    const { center, span, fft, gain, video } = config
    let end = 'SPECEND'
    if (video) {
      // The board tunes whole MHz here; the demodulator wants the carrier beside the centre, and a fixed gain.
      if (this.centredRevision !== config.revision) this.centring.reset()
      this.centredRevision = config.revision
      this.centring.retuned()
      this.recentre = false
      const offset = video.offset === 'auto' ? this.centring.shift : video.offset
      const khz = Math.round(tuneFrequency(center + offset) / 1e6) * 1000
      const tune = `P4CONFIGK ${khz} ${gain < 0 ? VIDEO_AUTO_GAIN : gain} ${VIDEO_FILTER_MHZ}`
      await this.command(tune, tune + ' ', 3000)
      this.accepting = true
      const budget = Math.floor(videoBudget(this.uart, this.link.baud) / 1000)
      await this.command(`VFM 2 0 ${video.width} 0 0 ${this.packed ? VIDEO_SELECT_PACKED : VIDEO_SELECT} ${budget}${video.colour ? ' ' + video.colour : ''}`, 'OK VFM ', 6000)
      end = 'END VFM'
    } else if (isSweep(span)) {
      if (!this.sweepSupported) throw new Error('This firmware does not support sweeps.')
      const text = `P4SWEEP ${center / 1000} ${span / 1000} ${gain} ${fft}`
      this.accepting = true
      await this.command(text, text + ' 2048', 3000)
    } else {
      const [rate, filter, code] = FIXED_SPANS[span]
      const khz = center / 1000
      const mhz = Math.floor((khz + 500) / 1000)
      const text = `P4CONFIGK ${khz} ${gain} ${filter}`
      const reply = (await this.command(text, text + ' ', 3000)).split(' ')
      if (+reply[1] !== khz || +reply[3] !== filter) throw new Error('The board applied different tuning than requested: ' + reply.join(' '))
      this.accepting = true
      await this.command(`${code ? 'NSPEC' : 'SPEC'} 0 1 1 1 ${code} ${fft} 1`, `SPEC ${fft} ${rate} ${fft} ${mhz}`, 3500)
    }
    this.streaming = end
    this.lastPacketAt = performance.now()
    this.appliedRevision = config.revision
    this.host.onLive(config.revision)
  }
}
