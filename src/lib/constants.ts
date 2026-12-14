// SPDX-License-Identifier: GPL-3.0-or-later
export const LOW_HZ = 2_130_000_000
export const HIGH_HZ = 5_990_000_000
export const BAND_GAP_LOW = 2_730_000_000
export const BAND_GAP_HIGH = 4_790_000_000
export const FIXED_VIEW_MAX_SPAN = 40_000_000
export const SWEEP_SPANS = [80_000_000, 160_000_000, 320_000_000, 600_000_000, 1_200_000_000] as const
export const TUNING_STEPS_HZ = [100_000, 1_000_000, 25_000_000] as const
export const GAIN_VALUES = [-1, 0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const
export const FFT_SIZES = [256, 512, 1024, 2048] as const
export const HISTORY_SECONDS = [5, 10, 20, 40] as const
export const SWEEP_BINS = 2048
