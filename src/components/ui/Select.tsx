// SPDX-License-Identifier: GPL-3.0-or-later
import type { SelectHTMLAttributes } from 'react'

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className="rounded-sm border border-line bg-bg px-2 py-1.5 text-sm normal-case tracking-normal text-text outline-none focus:border-accent"
    />
  )
}
