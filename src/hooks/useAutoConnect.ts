// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect } from 'react'
import { bridgeAvailable } from '../radio/BridgeLink'
import { connectBridge, reconnectKnownPort } from '../radio/RadioController'

/** On load, use the bridge if this page came from one, otherwise a serial port approved before. */
export function useAutoConnect(): void {
  useEffect(() => {
    void (async () => {
      if (await bridgeAvailable()) await connectBridge()
      else await reconnectKnownPort()
    })()
  }, [])
}
