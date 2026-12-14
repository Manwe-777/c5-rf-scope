// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-b border-line px-3 py-3">
      <h2 className="text-[11px] uppercase tracking-widest text-accent">{title}</h2>
      {children}
    </section>
  )
}
