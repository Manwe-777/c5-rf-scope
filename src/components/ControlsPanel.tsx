// SPDX-License-Identifier: GPL-3.0-or-later
import { disconnect } from '../radio/RadioController'
import { useRadioStore } from '../state/useRadioStore'
import { DisplayControl } from './controls/DisplayControl'
import { FpvControl } from './controls/FpvControl'
import { FrequencyControl } from './controls/FrequencyControl'
import { ReceiverControl } from './controls/ReceiverControl'
import { TraceControl } from './controls/TraceControl'
import { ViewControl } from './controls/ViewControl'
import { Button } from './ui/Button'

export function ControlsPanel() {
  const connected = useRadioStore((s) => s.connection !== 'disconnected')
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b border-line px-3 py-3 text-sm tracking-widest text-text">C5 RF SCOPE</div>
      <FrequencyControl />
      <ViewControl />
      <ReceiverControl />
      <TraceControl />
      <DisplayControl />
      <FpvControl />
      {connected && (
        <div className="px-3 py-3">
          <Button className="w-full" onClick={() => void disconnect()}>
            Disconnect
          </Button>
        </div>
      )}
    </div>
  )
}
