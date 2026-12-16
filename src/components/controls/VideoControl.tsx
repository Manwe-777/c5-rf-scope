// SPDX-License-Identifier: GPL-3.0-or-later
import { ANALOG_BANDS } from '../../data/fpvSystems'
import { VIDEO_OFFSETS_HZ, VIDEO_WIDTHS } from '../../lib/constants'
import { useRadioStore } from '../../state/useRadioStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Section } from '../ui/Section'
import { Select } from '../ui/Select'
import { ChannelGrid } from './ChannelGrid'

export function VideoControl() {
  const video = useRadioStore((s) => s.settings.video)
  const width = useRadioStore((s) => s.settings.videoWidth)
  const offset = useRadioStore((s) => s.settings.videoShift)
  const smooth = useRadioStore((s) => s.settings.videoSmooth)
  const colour = useRadioStore((s) => s.settings.videoColour)
  const patch = useRadioStore((s) => s.patch)
  return (
    <Section title="Analog video">
      <div className="grid grid-cols-2 gap-2">
        <Button active={!video} onClick={() => patch({ video: false })}>
          Spectrum
        </Button>
        <Button active={video} onClick={() => patch({ video: true })}>
          Video
        </Button>
      </div>
      {video && (
        <>
          <ChannelGrid bands={ANALOG_BANDS} />
          <Field label="Detail">
            <Select value={width} onChange={(e) => patch({ videoWidth: Number(e.target.value) })}>
              {VIDEO_WIDTHS.map((px) => (
                <option key={px} value={px}>
                  {px} points per line
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Receiver offset from the channel">
            <Select value={offset} onChange={(e) => patch({ videoShift: e.target.value === 'auto' ? 'auto' : Number(e.target.value) })}>
              <option value="auto">Auto</option>
              {VIDEO_OFFSETS_HZ.map((hz) => (
                <option key={hz} value={hz}>
                  {hz > 0 ? '+' : hz < 0 ? '−' : ''}
                  {Math.abs(hz) / 1e6} MHz
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Button active={colour} onClick={() => patch({ videoColour: !colour })}>
              {colour ? 'Colour on' : 'Colour off'}
            </Button>
            <Button active={smooth} onClick={() => patch({ videoSmooth: !smooth })}>
              {smooth ? 'Smooth on' : 'Smooth off'}
            </Button>
          </div>
        </>
      )}
    </Section>
  )
}
