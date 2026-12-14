// SPDX-License-Identifier: GPL-3.0-or-later

type Stop = [number, number, number]

export const PALETTES: { name: string; stops: Stop[] }[] = [
  { name: 'Solar / Yellow', stops: [[0, 0, 0], [0, 7, 32], [4, 38, 112], [0, 132, 209], [139, 207, 112], [255, 232, 63]] },
  { name: 'Ice / White', stops: [[0, 0, 0], [0, 7, 32], [4, 38, 112], [17, 89, 190], [104, 179, 245], [248, 252, 255]] },
  { name: 'Ember / Orange', stops: [[0, 0, 0], [0, 7, 32], [4, 38, 112], [36, 77, 165], [224, 91, 24], [255, 191, 78]] },
  { name: 'Flare / Red', stops: [[0, 0, 0], [0, 7, 32], [4, 38, 112], [56, 57, 155], [186, 39, 64], [255, 57, 32]] },
]
