// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wide text-muted">
      {label}
      {children}
    </label>
  )
}
