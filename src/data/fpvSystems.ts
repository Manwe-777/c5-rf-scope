// SPDX-License-Identifier: GPL-3.0-or-later
// Channel centres follow Oscar Liang's FPV channel chart (Sep 2023) and are approximate; widths are nominal.

export interface Channel {
  label: string
  /** Centre in MHz, or a [low, high] range in MHz for wide bands such as Wi-Fi. */
  centre: number
  low: number
  high: number
}

export interface FpvSystem {
  id: string
  name: string
  color: string
  channels: Channel[]
}

function channel(label: string, centre: number, width: number): Channel {
  return { label, centre, low: centre - width / 2, high: centre + width / 2 }
}

function numbered(prefix: string, centres: number[], width: number): Channel[] {
  return centres.map((centre, i) => channel(prefix + (i + 1), centre, width))
}

function range(label: string, low: number, high: number): Channel {
  return { label, centre: (low + high) / 2, low, high }
}

const RACE = [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917]
const V1_25: [number, string][] = [[5660, 'CH1'], [5695, 'CH2'], [5735, 'CH3'], [5770, 'CH4'], [5805, 'CH5'], [5878, 'CH6'], [5914, 'CH7'], [5839, 'CH8']]
const V1_50: [number, string][] = [[5695, 'CH1'], [5770, 'CH2'], [5878, 'CH3'], [5839, 'CH8']]

export const FPV_SYSTEMS: FpvSystem[] = [
  { id: 'ana-a', name: 'Analog A', color: '#b0bec5', channels: numbered('A', [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725], 20) },
  { id: 'ana-b', name: 'Analog B', color: '#90a4ae', channels: numbered('B', [5733, 5752, 5771, 5790, 5809, 5828, 5847, 5866], 20) },
  { id: 'ana-e', name: 'Analog E', color: '#a1887f', channels: numbered('E', [5705, 5685, 5665, 5645, 5885, 5905, 5925, 5945], 20) },
  { id: 'ana-f', name: 'Analog F (FatShark)', color: '#ce93d8', channels: numbered('F', [5740, 5760, 5780, 5800, 5820, 5840, 5860, 5880], 20) },
  { id: 'ana-r', name: 'Analog Race (R)', color: '#eceff1', channels: numbered('R', RACE, 20) },
  { id: 'v1-25', name: 'DJI V1 / Walksnail 25 Mbps', color: '#64b5f6', channels: V1_25.map(([c, l]) => channel(l, c, 20)) },
  { id: 'v1-50', name: 'DJI V1 / Walksnail 50 Mbps', color: '#1e88e5', channels: V1_50.map(([c, l]) => channel(l, c, 40)) },
  {
    id: 'o3-20',
    name: 'DJI O3 10/20 MHz',
    color: '#aed581',
    channels: [[5669, 'CH1'], [5705, 'CH2'], [5768, 'CH3'], [5804, 'CH4'], [5839, 'CH5'], [5876, 'CH6'], [5912, 'CH7']].map(([c, l]) => channel(l as string, c as number, 20)),
  },
  { id: 'o3-40', name: 'DJI O3 40 MHz', color: '#7cb342', channels: [[5677, 'CH1'], [5794, 'CH2'], [5902, 'CH3']].map(([c, l]) => channel(l as string, c as number, 40)) },
  { id: 'hdzero', name: 'HDZero', color: '#ef9a9a', channels: [...numbered('R', RACE, 20), channel('F2', 5760, 20), channel('F4', 5800, 20)] },
  // The chart prints 5659 for Walksnail R2; 5695 matches the R band, so that is used here.
  { id: 'ws-race', name: 'Walksnail Race', color: '#ce93d8', channels: numbered('R', RACE, 20) },
  { id: 'wifi', name: 'Wi-Fi 5 GHz', color: '#9e9e9e', channels: [range('Wi-Fi', 5170, 5835)] },
  { id: 'fcc', name: 'FCC limit', color: '#4fc3f7', channels: [range('FCC', 5650, 5925)] },
  { id: 'ce', name: 'CE limit', color: '#dce775', channels: [range('CE', 5725, 5875)] },
]

export const DEFAULT_FPV_SYSTEMS = ['ana-r', 'v1-25', 'o3-20', 'o3-40', 'hdzero']

/** The analog video bands, the only systems the board can show a picture for. */
export const ANALOG_BANDS = FPV_SYSTEMS.filter((system) => system.id.startsWith('ana-'))
