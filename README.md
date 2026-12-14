# C5 RF Scope

The [rf-scope-p4-c5](https://github.com/thefatmoop/rf-scope-p4-c5) spectrum and waterfall UI, running against a bare ESP32-C5 over USB serial. No ESP32-P4, touchscreen or RTL-SDR needed. It is a static page that installs as an offline app (PWA).

On the original hardware the ESP32-P4 serves that UI. Here `c5-shim.js` does the P4's job inside the page: it answers the UI's requests locally and talks to the C5 over Web Serial. The UI is the upstream one with the P4-only parts (audio, decoders, Wi-Fi setup, firmware update) removed; `scripts/sync_ui.py` copies and trims it from upstream.

It works with the C5 firmware from that repo (built on [ESPsoup](https://github.com/pit711/espsoup-firmware) and [ESPARGOS ESP-SDR](https://github.com/ESPARGOS/esp-sdr)).

## Use

Open the page in desktop Chrome or Edge, press **Connect C5 (USB)** and choose the board's port. It reconnects to an approved port on later visits. Install it from the address bar to keep it as an offline app.

- Fixed views of 1 to 40 MHz, tuned to any frequency in 2130–2730 or 4790–5990 MHz.
- 2.4 GHz and 5 GHz sweeps (80 to 1200 MHz wide).
- Gain, FFT size, waterfall speed and colour, levels, peak hold, pause.
- **FPV bands**: a toggle in the controls panel marks where analog (A, B, E, F, Race), DJI V1/O3, HDZero and Walksnail channels sit, plus Wi-Fi and the FCC/CE limits. The bands sit in a strip between the spectrum and the waterfall. Hovering any chart marks the same frequency on all of them and lists the systems that use it. Channel centres follow [Oscar Liang's chart](https://oscarliang.com/fpv-channels) and are approximate.
- Settings are kept in the browser.

## Flash the board

Take `firmware/rf-scope-p4-c5-firmware.zip` from the upstream repo, check it against its `SHA256SUMS.txt`, extract it into an empty folder, and with the board on its UART USB-C port run:

```sh
python3 -m venv venv && ./venv/bin/pip install "esptool>=5,<6"
./venv/bin/python -m esptool --chip esp32c5 --port PORT write-flash --flash-mode dio --flash-freq 80m --flash-size 2MB \
  0x2000 c5-bootloader.bin 0x8000 c5-partitions.bin 0x10000 c5-app.bin
```

## Phone, or a browser without Web Serial

`bridge.py` serves the same files from your computer and relays serial over HTTP:

```sh
python3 -m pip install pyserial
python3 bridge.py            # or: python3 bridge.py /dev/cu.usbserial-10
```

Open the address it prints and press **Connect via bridge**. It has no password; add `--host 127.0.0.1` to keep it to the computer.

## License

GPL-3.0-or-later (see `LICENSE`).
