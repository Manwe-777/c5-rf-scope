// SPDX-License-Identifier: GPL-3.0-or-later
import type { SelectHTMLAttributes } from 'react'

const ARROW =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M3 4.5l3 3 3-3' fill='none' stroke='%238c87a6' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")"

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      style={{ backgroundImage: ARROW, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px center' }}
      className="h-9 w-full appearance-none rounded-ui bg-raised py-0 pl-3 pr-8 text-[13px] text-text outline-none transition-colors hover:bg-line focus-visible:ring-2 focus-visible:ring-accent/50"
    />
  )
}
