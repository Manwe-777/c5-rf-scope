// SPDX-License-Identifier: GPL-3.0-or-later
import type { Row } from '../radio/types'

type Listener = (row: Row) => void

/** Rows arrive up to ~100 times a second, so they bypass React state and go straight to the canvases. */
class RowBus {
  latest: Row | null = null
  count = 0
  private listeners = new Set<Listener>()

  publish(row: Row): void {
    this.latest = row
    this.count++
    for (const listener of this.listeners) listener(row)
  }

  clear(): void {
    this.latest = null
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}

export const rowBus = new RowBus()
