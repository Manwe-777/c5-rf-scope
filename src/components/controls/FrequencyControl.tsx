// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState, type FormEvent } from 'react'
import { TUNING_STEPS_HZ } from '../../lib/constants'
import { formatMhz } from '../../lib/formatMhz'
import { tuneFrequency } from '../../lib/tuneFrequency'
import { useRadioStore } from '../../state/useRadioStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Input } from '../ui/Input'
import { Section } from '../ui/Section'
import { Select } from '../ui/Select'

export function FrequencyControl() {
  const center = useRadioStore((s) => s.settings.center)
  const step = useRadioStore((s) => s.settings.step)
  const patch = useRadioStore((s) => s.patch)
  const [text, setText] = useState(formatMhz(center, 1))
  const [error, setError] = useState('')

  useEffect(() => setText(formatMhz(center, 1)), [center])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d+(\.\d{1,6})?$/.test(text.trim())) return setError('Enter MHz with up to 6 decimals.')
    setError('')
    patch({ center: tuneFrequency(Math.round(Number(text) * 1e6)) })
  }
  const nudge = (direction: number) => patch({ center: tuneFrequency(center + direction * TUNING_STEPS_HZ[step]) })

  return (
    <Section title="Frequency">
      <form onSubmit={submit} className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" aria-label="Centre frequency in MHz" />
        <Button type="submit" active>
          Tune
        </Button>
      </form>
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex items-end gap-2">
        <Button className="w-9 px-0" onClick={() => nudge(-1)} aria-label="Tune down">
          −
        </Button>
        <div className="flex-1">
          <Field label="Step">
            <Select value={step} onChange={(e) => patch({ step: Number(e.target.value) })}>
              {TUNING_STEPS_HZ.map((hz, i) => (
                <option key={hz} value={i}>
                  {hz >= 1e6 ? `${hz / 1e6} MHz` : `${hz / 1e3} kHz`}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button className="w-9 px-0" onClick={() => nudge(1)} aria-label="Tune up">
          +
        </Button>
      </div>
    </Section>
  )
}
