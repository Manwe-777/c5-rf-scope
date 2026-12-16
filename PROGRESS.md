# Progress

## Done

- Spectrum, waterfall, sweeps and FPV band overlay.
- Analog video view: the board's `VFM` line stream is assembled into a greyscale PAL or NTSC picture. Checked on a real NTSC transmitter on R8 over the UART port.

- Video: automatic centring of the signal in the demodulator's window (checked live: the OSD text and peak white no longer come out black), and line smoothing.
- Video colour from the board's `VFC` frames, averaged over 24 rows and over repeats, scaled by the burst level. Checked live on an NTSC transmitter.
- Dot pattern from the colour carrier filtered out above 96 points per line.

## Known issues

- Over the UART port (CH340, 1 Mbaud) the board sends about 880 lines a second, so the picture takes about a second to refresh and smears on movement. The native USB port is not tried yet.
- One colour line from the board is noisier than the colour it carries (10 steps against 7 measured), so colour is only usable averaged: it is coarse and lags.
- The dot filter softens the OSD text at 128 points per line.
- The firmware tunes whole MHz for video.

## Next

- Try the native USB port (850 kB/s budget).
- A firmware build for this project: whole fields at a lower rate on slow links, and without the parts this app does not use.
