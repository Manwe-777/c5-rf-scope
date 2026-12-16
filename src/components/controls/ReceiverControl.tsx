// SPDX-License-Identifier: GPL-3.0-or-later
import { FFT_SIZES, GAIN_VALUES, VIDEO_AUTO_GAIN } from '../../lib/constants'
import { useRadioStore } from '../../state/useRadioStore'
import { Field } from '../ui/Field'
import { Section } from '../ui/Section'
import { Select } from '../ui/Select'

const FFT_NAMES: Record<number, string> = { 256: 'Fast timing', 512: 'Fast', 1024: 'Balanced', 2048: 'Detailed' }

export function ReceiverControl() {
  const gain = useRadioStore((s) => s.settings.gain)
  const fft = useRadioStore((s) => s.settings.fft)
  const video = useRadioStore((s) => s.settings.video)
  const patch = useRadioStore((s) => s.patch)
  return (
    <Section title="Receiver">
      <Field label="Gain">
        <Select value={gain} onChange={(e) => patch({ gain: Number(e.target.value) })}>
          {GAIN_VALUES.map((value) => (
            <option key={value} value={value}>
              {value < 0 ? (video ? `Auto (${VIDEO_AUTO_GAIN}%)` : 'Auto') : `${value}%`}
            </option>
          ))}
        </Select>
      </Field>
{!video && (
        <Field label="FFT size">
          <Select value={fft} onChange={(e) => patch({ fft: Number(e.target.value) })}>
            {FFT_SIZES.map((size) => (
              <option key={size} value={size}>
                {size} / {FFT_NAMES[size]}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </Section>
  )
}
