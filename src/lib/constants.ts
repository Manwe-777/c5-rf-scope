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
export const VIDEO_WIDTHS = [48, 64, 96, 128, 192, 256] as const
/** Packed records: a point's level is black + step * its four bits, plus the mean of the board's dither. */
export const VIDEO_PACKED_BLACK = 59
export const VIDEO_PACKED_STEP = 11
/** VFM line selection: no blanking lines; and with this project's firmware whole fields, first field only, packed. */
export const VIDEO_SELECT = 1
export const VIDEO_SELECT_PACKED = 1 | 4 | 8 | 16
export const VIDEO_OFFSETS_HZ = [-4_000_000, -3_000_000, -2_000_000, -1_000_000, 0, 1_000_000, 2_000_000, 3_000_000, 4_000_000] as const
/** Automatic centring: locked frames per measurement, the error it leaves alone, and its limits per channel. */
export const VIDEO_CENTRE_FRAMES = 40
export const VIDEO_CENTRE_TOLERANCE_KHZ = 600
export const VIDEO_CENTRE_MAX_HZ = 5_000_000
export const VIDEO_CENTRE_MAX_MOVES = 4
/** Share of the previous picture kept in each new line when smoothing is on. */
export const VIDEO_SMOOTH_KEEP = 0.5
/** Colour values the board measures across one line. */
export const VIDEO_COLOUR_SEGMENTS = 16
/** Colour arrives on every n-th line, so a row keeps its colour this long. */
export const VIDEO_COLOUR_STALE_MS = 5000
/** Rows averaged for one colour value: a single colour line is noisier than the colour it carries. */
export const VIDEO_COLOUR_BLUR_ROWS = 24
/** Burst amplitude of a transmitter at nominal colour level; a stronger burst means the colour is scaled down. */
export const VIDEO_NOMINAL_BURST = 32
/**
 * Between these points per line the leaked colour carrier alternates from point to point and shows as dots.
 * Below, a point is long enough to average it away; above, the pattern is coarser and the filter would only blur.
 */
export const VIDEO_DOT_FILTER_ABOVE = 96
export const VIDEO_DOT_FILTER_UP_TO = 160
/** The demodulator needs a fixed gain; this percentage stands in for Auto. */
export const VIDEO_AUTO_GAIN = 70
export const VIDEO_FILTER_MHZ = 20
/** Bytes per second the video stream may use: native USB, and the share of a UART's byte rate. */
export const VIDEO_USB_BYTES_PER_SECOND = 850_000
export const VIDEO_UART_SHARE = 0.9
/** A picture row keeps showing its neighbour's line until its own field has been silent this long. */
export const VIDEO_FIELD_STALE_MS = 300
