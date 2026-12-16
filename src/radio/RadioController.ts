// SPDX-License-Identifier: GPL-3.0-or-later
import { VIDEO_COLOUR_SEGMENTS } from '../lib/constants'
import { useRadioStore } from '../state/useRadioStore'
import { videoBus } from '../video/videoBus'
import { BridgeLink } from './BridgeLink'
import type { Link } from './Link'
import { Radio, type RadioHost } from './Radio'
import { SerialLink } from './SerialLink'

const host: RadioHost = {
  wanted: () => {
    const { settings, revision } = useRadioStore.getState()
    const video = settings.video ? { width: settings.videoWidth, offset: settings.videoShift, colour: settings.videoColour ? VIDEO_COLOUR_SEGMENTS : 0 } : null
    return { center: settings.center, span: settings.span, gain: settings.gain, fft: settings.fft, video, revision }
  },
  paused: () => useRadioStore.getState().settings.paused,
  onRow: (row, sweepUs) => useRadioStore.getState().handleRow(row, sweepUs),
  onVideo: (packet) => {
    videoBus.picture.smooth = useRadioStore.getState().settings.videoSmooth
    videoBus.publish(packet, performance.now())
  },
  onTuning: () => useRadioStore.getState().setConnection('tuning'),
  onLive: (revision) => useRadioStore.getState().setLive(revision),
  onFault: (message) => useRadioStore.getState().setConnection('error', message),
  onLinkLost: (message) => {
    radio = null
    useRadioStore.getState().setConnection('disconnected', (message ? message + ' ' : '') + 'Plug the C5 in and connect again.')
  },
}

let radio: Radio | null = null

async function start(link: Link): Promise<void> {
  await stop()
  const store = useRadioStore.getState()
  store.setConnection('connecting', 'Connecting to the C5')
  try {
    await link.open()
  } catch (error) {
    const named = error instanceof DOMException && error.name === 'NotFoundError'
    store.setConnection('disconnected', named ? 'No port was chosen.' : `Could not open the port: ${error instanceof Error ? error.message : error}`)
    return
  }
  radio = new Radio(link, host)
  void radio.run()
}

export async function stop(): Promise<void> {
  const current = radio
  radio = null
  if (current) await current.close()
}

export async function disconnect(): Promise<void> {
  await stop()
  useRadioStore.getState().setConnection('disconnected', '')
}

/** Must run from a click: the browser asks which port to use. */
export async function connectSerial(): Promise<void> {
  try {
    const port = await navigator.serial.requestPort()
    await start(new SerialLink(port))
  } catch (error) {
    const named = error instanceof DOMException && error.name === 'NotFoundError'
    useRadioStore.getState().setConnection('disconnected', named ? 'No port was chosen.' : String(error instanceof Error ? error.message : error))
  }
}

export function connectBridge(): Promise<void> {
  return start(new BridgeLink())
}

/** Reconnects to a port the user approved earlier. Returns false if there is none. */
export async function reconnectKnownPort(): Promise<boolean> {
  if (!('serial' in navigator)) return false
  const ports = await navigator.serial.getPorts().catch(() => [])
  if (!ports.length) return false
  await start(new SerialLink(ports[0]))
  return true
}

// A settings change that needs the board retuned wakes the radio's loop.
useRadioStore.subscribe((state, previous) => {
  if (state.revision !== previous.revision) radio?.nudge()
})
