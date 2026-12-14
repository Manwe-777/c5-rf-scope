// SPDX-License-Identifier: GPL-3.0-or-later
import { SWEEP_SPANS } from '../../lib/constants'
import { isSweep } from '../../lib/isSweep'
import { useRadioStore } from '../../state/useRadioStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Section } from '../ui/Section'
import { Select } from '../ui/Select'

const FIXED = [1_000_000, 5_000_000, 10_000_000, 20_000_000, 40_000_000]

const label = (hz: number) => `${hz / 1e6} MHz${isSweep(hz) ? ' / sweep' : ''}`

export function ViewControl() {
  const span = useRadioStore((s) => s.settings.span)
  const patch = useRadioStore((s) => s.patch)
  return (
    <Section title="View">
      <div className="grid grid-cols-2 gap-2">
        <Button active={span === 600_000_000} onClick={() => patch({ center: 2_430_000_000, span: 600_000_000 })}>
          2.4 GHz sweep
        </Button>
        <Button active={span === 1_200_000_000} onClick={() => patch({ center: 5_390_000_000, span: 1_200_000_000 })}>
          5 GHz sweep
        </Button>
        <Button className="col-span-2" active={span === 40_000_000} onClick={() => patch({ span: 40_000_000 })}>
          40 MHz focused view
        </Button>
      </div>
      <Field label="Span">
        <Select value={span} onChange={(e) => patch({ span: Number(e.target.value) })}>
          {[...FIXED, ...SWEEP_SPANS].map((hz) => (
            <option key={hz} value={hz}>
              {label(hz)}
            </option>
          ))}
        </Select>
      </Field>
    </Section>
  )
}
