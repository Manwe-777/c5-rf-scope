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
