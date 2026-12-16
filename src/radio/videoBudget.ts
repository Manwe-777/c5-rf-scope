// SPDX-License-Identifier: GPL-3.0-or-later
import { VIDEO_UART_SHARE, VIDEO_USB_BYTES_PER_SECOND } from '../lib/constants'

/** Bytes per second the board may spend on video lines: a UART carries a tenth of its baud rate. */
export function videoBudget(uart: boolean, baud: number): number {
  return uart ? Math.floor((baud / 10) * VIDEO_UART_SHARE) : VIDEO_USB_BYTES_PER_SECOND
}
