# C5 firmware

The ESP32-C5 receiver firmware of [rf-scope-p4-c5](https://github.com/thefatmoop/rf-scope-p4-c5) (`esp32_c5_sdr/upstream` and `shared/rf_sweep.h` at commit `0df0d0e2f03ca9e7a59a5537ccce168020034737`), with changes for this app. It is built on [ESPsoup](https://github.com/pit711/espsoup-firmware) and [ESPARGOS ESP-SDR](https://github.com/ESPARGOS/esp-sdr); see `NOTICE` and `THIRD_PARTY.md`.

## Build

Needs ESP-IDF at commit `25fe69f946311abdaf9ad56591f25fedbc20ac98` and ESP-DSP at `a53a0756833c045311ea1d79a2badf495cdfde4c`.

```sh
. ~/esp-idf-c5scope/export.sh
git clone https://github.com/espressif/esp-dsp.git components/esp-dsp
git -C components/esp-dsp checkout a53a0756833c045311ea1d79a2badf495cdfde4c
idf.py -DIDF_TARGET=esp32c5 build
```

## Flash

With the board on its UART USB-C port:

```sh
idf.py -p /dev/ttyUSB0 flash
```

## Commands

The firmware keeps only what the app uses; everything else of the upstream firmware is removed (other chips, raw IQ capture and streaming, the continuous spectrogram, the GFSK packet receiver, the video path on the dump engine, manual tuning and gain commands, diagnostics).

| Command | Purpose |
| --- | --- |
| `SYNC <nonce>`, `RELEASE`, `TRANSPORT?`, `BAUD <rate>`, `INFO`, `CAPS` | Session and transport |
| `P4CONFIGK <khz> <gain %\|-1> <filter 11\|20\|40>` | Tune, set gain and filter |
| `SPEC`, `NSPEC` | Spectrum frames at the tuned frequency |
| `P4SWEEP?`, `P4SWEEP <khz> <span khz> <gain> <fft>` | Panorama sweep |
| `VFM <2> <0> <px> <std> <pol> <sel> <kBps> [<cseg> [<every> [<step>]]]` | FM video line stream |
| `PLEVEL?`, `PSTAT?`, `DSTAT?` | Signal level and statistics of the last video run |

Any line from the host stops a running `SPEC`, `P4SWEEP` or `VFM`.

## Video additions

`CAPS` lists `VFMPACK`. The `sel` argument of `VFM` takes three more bits than upstream:

| Bit | Meaning |
| --- | --- |
| 4 | The byte budget is spent per field: a field is sent whole or not at all |
| 8 | First field only |
| 16 | Packed records, sent only with vertical lock |

Packed records travel in `VFP seq t_us nlines record_bytes gap crc tip_khz blank_khz st px` frames. A record is a `u16` (bits 0-9 line number, bit 10 sync edge measured) followed by `px` points of four bits, low half of each byte first. A point is `(level + dither - 56) / 11` clamped to 0-15, where `level` is the 8-bit level of the unpacked records and `dither` is 0 or 5 on a checkerboard that flips every frame.

## Check the filters

`check_dsp.py` (needs numpy and scipy) checks the spectrum filter profiles in `main/common/c5_narrow_filter.h`.
