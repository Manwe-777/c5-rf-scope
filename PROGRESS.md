# Progress

## Done

- Spectrum, waterfall, sweeps and FPV band overlay.
- Analog video view: the board's `VFM` line stream is assembled into a greyscale PAL or NTSC picture. Checked on a real NTSC transmitter on R8 over the UART port.

- Video: automatic centring of the signal in the demodulator's window (checked live: the OSD text and peak white no longer come out black), and line smoothing.
- Video colour from the board's `VFC` frames, averaged over 24 rows and over repeats, scaled by the burst level. Checked live on an NTSC transmitter.
- Dot pattern from the colour carrier filtered out above 96 points per line.
- Firmware source in `firmware/`, built with the pinned ESP-IDF and flashed to the board. A backup of the board's previous image is in `firmware/backup/` (not in git).
- Firmware video additions (`VFMPACK` in `CAPS`): packed records (2-byte header, four bits a point) in `VFP` frames, whole fields instead of scattered lines, first field only. Checked on the PC with the upstream demodulator tests and simulated PAL and NTSC signals; on the board only without a signal.
- The app uses the packed mode when the board offers it, and offers 192 and 256 points per line.
- Clicking an analog channel in the band strip opens the video view on that channel.
- Firmware reduced to what the app uses (commands listed in `firmware/README.md`): about 8500 lines of source down to 3100, image 951 kB down to 858 kB, 15 kB of main RAM free. The trimmed video demodulator gives byte-identical output to the version before on simulated PAL and NTSC signals; spectrum, narrow spectrum, both sweeps and the video modes checked on the board and in the app.
- Over USB the picture is sharp enough to read the OSD at 256 points per line (seen live on R8).
- Packed whole fields no longer overload the board: the lines of a field are stored as they are received (294 lines, in the spare part of SRAM bank 1 and the heap) and turned into pixels between radio blocks. The app shows a packed field once it is complete. Checked on simulated signals (same lines, 3 % of points one step off); not yet seen live.

## Known issues

- Measured live over USB before the line store: slicing a 256-point field in real time cost twice the CPU the board has, so the capture ring overran in fixed places (22 % of the samples lost, lines 49-56 of every field missing, torn bands below). The line store is meant to end this; confirm with `PSTAT?` after a run (`lost 0`).

- Over the UART port at 1 Mbaud a 256-point picture refreshes about 3 times a second (a field is about 31 kB against 90 kB/s).
- One colour line from the board is noisier than the colour it carries (10 steps against 7 measured), so colour is only usable averaged: it is coarse and lags.
- The firmware tunes whole MHz for video.

## Next

- Check the packed mode on a transmitter, over UART and over the native USB port; read `DSTAT?` for the board's CPU load at 256 points.
