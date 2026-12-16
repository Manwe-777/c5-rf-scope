// SPDX-License-Identifier: GPL-3.0-or-later

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The largest box of the given aspect ratio (width / height) centred inside an area. */
export function fitBox(areaWidth: number, areaHeight: number, aspect: number): Box {
  const width = Math.min(areaWidth, areaHeight * aspect)
  const height = width / aspect
  return { x: (areaWidth - width) / 2, y: (areaHeight - height) / 2, width, height }
}
