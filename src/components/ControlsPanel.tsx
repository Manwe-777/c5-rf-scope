// SPDX-License-Identifier: GPL-3.0-or-later
import { disconnect } from '../radio/RadioController'
import { useRadioStore } from '../state/useRadioStore'
import { DisplayControl } from './controls/DisplayControl'
import { FpvControl } from './controls/FpvControl'
import { FrequencyControl } from './controls/FrequencyControl'
import { ReceiverControl } from './controls/ReceiverControl'
import { TraceControl } from './controls/TraceControl'
import { VideoControl } from './controls/VideoControl'
import { ViewControl } from './controls/ViewControl'
import { Button } from './ui/Button'

export function ControlsPanel() {
  const connected = useRadioStore((s) => s.connection !== 'disconnected')
  const video = useRadioStore((s) => s.settings.video)
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b border-line/70 p-4 text-[15px] font-semibold text-text">C5 RF Scope</div>
      <VideoControl />
      <FrequencyControl />
      {!video && <ViewControl />}
      <ReceiverControl />
      {!video && <TraceControl />}
      {!video && <DisplayControl />}
      {!video && <FpvControl />}
      {connected && (
        <div className="p-4">
          <Button className="w-full" onClick={() => void disconnect()}>
            Disconnect
          </Button>
        </div>
      )}
    </div>
  )
}
