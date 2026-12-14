// SPDX-License-Identifier: GPL-3.0-or-later
import { FPV_SYSTEMS } from '../../data/fpvSystems'
import { useFpvStore } from '../../state/useFpvStore'
import { Button } from '../ui/Button'
import { Section } from '../ui/Section'

export function FpvControl() {
  const on = useFpvStore((s) => s.on)
  const selected = useFpvStore((s) => s.selected)
  const toggle = useFpvStore((s) => s.toggle)
  const setSystem = useFpvStore((s) => s.setSystem)
  return (
    <Section title="FPV bands">
      <Button active={on} onClick={toggle}>
        {on ? 'Bands on' : 'Bands off'}
      </Button>
      {on && (
        <div className="flex flex-col gap-2">
          {FPV_SYSTEMS.map((system) => (
            <label key={system.id} className="flex items-center gap-2.5 text-[13px] text-text">
              <input type="checkbox" checked={selected.includes(system.id)} onChange={(e) => setSystem(system.id, e.target.checked)} />
              <span style={{ color: system.color }}>■</span>
              {system.name}
            </label>
          ))}
        </div>
      )}
    </Section>
  )
}
