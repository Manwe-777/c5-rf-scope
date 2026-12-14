// SPDX-License-Identifier: GPL-3.0-or-later
import { HISTORY_SECONDS } from '../../lib/constants'
import { PALETTES } from '../../lib/palettes'
import { useRadioStore } from '../../state/useRadioStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Section } from '../ui/Section'
import { Select } from '../ui/Select'

export function DisplayControl() {
  const { speed, palette, floor, range } = useRadioStore((s) => s.settings)
  const patch = useRadioStore((s) => s.patch)
  const autoLevel = useRadioStore((s) => s.autoLevel)
  return (
    <Section title="Display">
      <Field label="Waterfall history">
        <Select value={speed} onChange={(e) => patch({ speed: Number(e.target.value) })}>
          {HISTORY_SECONDS.map((s) => (
            <option key={s} value={s}>
              {s} s
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Palette">
        <Select value={palette} onChange={(e) => patch({ palette: Number(e.target.value) })}>
          {PALETTES.map((p, i) => (
            <option key={p.name} value={i}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Floor dBFS">
          <input
            type="number"
            min={-115}
            max={-20}
            value={floor}
            onChange={(e) => patch({ floor: Math.min(-20, Math.max(-115, Number(e.target.value))) })}
            className="rounded-sm border border-line bg-bg px-2 py-1.5 text-sm text-text outline-none focus:border-accent"
          />
        </Field>
        <Field label="Range dB">
          <input
            type="number"
            min={20}
            max={100}
            value={range}
            onChange={(e) => patch({ range: Math.min(100, Math.max(20, Number(e.target.value))) })}
            className="rounded-sm border border-line bg-bg px-2 py-1.5 text-sm text-text outline-none focus:border-accent"
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={autoLevel}>Auto level</Button>
        <Button onClick={() => patch({ resetLevels: true })}>Reset levels</Button>
      </div>
    </Section>
  )
}
