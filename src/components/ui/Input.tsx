// SPDX-License-Identifier: GPL-3.0-or-later
import type { InputHTMLAttributes } from 'react'

export function Input({ className = '', ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...rest}
      className={`h-9 w-full min-w-0 rounded-ui bg-raised px-3 text-[13px] text-text outline-none transition-colors hover:bg-line focus-visible:ring-2 focus-visible:ring-accent/50 ${className}`}
    />
  )
}
