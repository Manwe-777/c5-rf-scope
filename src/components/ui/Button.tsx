// SPDX-License-Identifier: GPL-3.0-or-later
import type { ButtonHTMLAttributes } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
}

export function Button({ active = false, className = '', ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      className={`rounded-sm border px-2.5 py-1.5 text-xs uppercase tracking-wide transition-colors disabled:opacity-40 ${
        active ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-bg text-text hover:border-accent'
      } ${className}`}
    />
  )
}
