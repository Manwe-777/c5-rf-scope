// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-line/70 p-4">
      <h2 className="text-xs font-semibold text-accent">{title}</h2>
      {children}
    </section>
  )
}
