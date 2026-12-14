// SPDX-License-Identifier: GPL-3.0-or-later
import { useRadioStore } from '../../state/useRadioStore'
import { Button } from '../ui/Button'
import { Section } from '../ui/Section'

export function TraceControl() {
  const paused = useRadioStore((s) => s.settings.paused)
  const hold = useRadioStore((s) => s.settings.hold)
  const patch = useRadioStore((s) => s.patch)
  return (
    <Section title="Trace">
      <div className="grid grid-cols-3 gap-2 [&>button]:px-1">
        <Button active={paused} onClick={() => patch({ paused: !paused })}>
          {paused ? 'Resume' : 'Pause'}
        </Button>
        <Button active={hold} onClick={() => patch({ hold: !hold })}>
          Hold
        </Button>
        <Button onClick={() => patch({ clearHold: true })}>Clear</Button>
      </div>
    </Section>
  )
}
