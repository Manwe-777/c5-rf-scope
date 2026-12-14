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
      className={`h-9 whitespace-nowrap rounded-ui px-3 text-[13px] font-medium transition-colors disabled:opacity-40 ${
        active ? 'bg-accent/20 text-accent' : 'bg-raised text-text hover:bg-line'
      } ${className}`}
    />
  )
}
