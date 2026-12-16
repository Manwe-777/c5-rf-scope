# Progress

## Done

- Spectrum, waterfall, sweeps and FPV band overlay.
- Analog video view: the board's `VFM` line stream is assembled into a greyscale PAL or NTSC picture. Checked on a real NTSC transmitter on R8 over the UART port.

## Known issues

- Over the UART port (CH340, 1 Mbaud) the board sends about 830 lines a second, so the picture refreshes about twice a second. The native USB port is not tried yet.
- The firmware tunes whole MHz for video.

## Next

- Try the native USB port (850 kB/s budget).
- Colour from the firmware's `VFC` frames.
- A firmware build for this project: whole fields at a lower rate on slow links, and without the parts this app does not use.
