// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react'
import { bridgeAvailable } from '../radio/BridgeLink'
import { connectBridge, connectSerial } from '../radio/RadioController'
import { useRadioStore } from '../state/useRadioStore'
import { Button } from './ui/Button'

/** Covers the plots until a board is connected. */
export function ConnectScreen() {
  const connection = useRadioStore((s) => s.connection)
  const message = useRadioStore((s) => s.message)
  const [bridge, setBridge] = useState(false)
  useEffect(() => {
    void bridgeAvailable().then(setBridge)
  }, [])
  if (connection !== 'disconnected' && connection !== 'connecting') return null

  const serial = 'serial' in navigator
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/80 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl bg-panel p-6 shadow-2xl shadow-black/40">
        <h1 className="text-base font-semibold text-text">C5 RF Scope</h1>
        <p className="text-xs text-muted">Spectrum and waterfall for an ESP32-C5 running the RF Scope firmware.</p>
        {connection === 'connecting' ? (
          <p className="text-xs text-warn">{message || 'Connecting…'}</p>
        ) : (
          <>
            {serial && <Button active onClick={() => void connectSerial()}>Connect over USB</Button>}
            {bridge && <Button onClick={() => void connectBridge()}>Connect through bridge</Button>}
            {!serial && !bridge && (
              <p className="text-xs text-warn">This browser has no Web Serial. Use desktop Chrome or Edge, or run bridge.py and open the page it serves.</p>
            )}
            {message && <p className="text-xs text-danger">{message}</p>}
          </>
        )}
      </div>
    </div>
  )
}
