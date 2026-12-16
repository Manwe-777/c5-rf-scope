# C5 RF Scope

A spectrum and waterfall viewer for a bare ESP32-C5 over USB serial, in the style of the [rf-scope-p4-c5](https://github.com/thefatmoop/rf-scope-p4-c5) UI. No ESP32-P4, touchscreen or RTL-SDR needed. It is a static React and TypeScript page that installs as an offline app (PWA) and talks to the board over Web Serial.

It works with the C5 firmware from that repo (built on [ESPsoup](https://github.com/pit711/espsoup-firmware) and [ESPARGOS ESP-SDR](https://github.com/ESPARGOS/esp-sdr)).

The video receive path of that firmware follows ideas of [C5VRX](https://github.com/Twotoz/C5VRX) by Twotoz and the C5VRX contributors ([website and Discord invite](https://twotoz.github.io/C5VRX/)).

## Use

Open [manwe-777.github.io/c5-rf-scope](https://manwe-777.github.io/c5-rf-scope/) in desktop Chrome or Edge, press **Connect over USB** and choose the board's port. It reconnects to an approved port on later visits. Install it from the address bar to keep it as an offline app.

- Fixed views of 1 to 40 MHz, tuned to any frequency in 2130–2730 or 4790–5990 MHz.
- 2.4 GHz and 5 GHz sweeps (80 to 1200 MHz wide).
- Gain, FFT size, waterfall speed and colour, levels, peak hold, pause.
- **FPV bands**: a toggle in the controls panel marks where analog (A, B, E, F, Race), DJI V1/O3, HDZero and Walksnail channels sit, plus Wi-Fi and the FCC/CE limits. The bands sit in a strip between the spectrum and the waterfall. Hovering any chart marks the same frequency on all of them and lists the systems that use it. Channel centres follow [Oscar Liang's chart](https://oscarliang.com/fpv-channels) and are approximate.
- **Analog video**: the Video button shows the picture of an analog FPV transmitter on the tuned channel, with a grid of the A, B, E, F and Race channels. The board demodulates the FM video itself and sends picture lines; PAL and NTSC are detected, and the picture is in colour. Use the board's native USB port for a smooth picture: the UART port carries about a tenth of the lines.
- Settings are kept in the browser.

## Develop

```sh
npm install
npm run dev        # http://localhost:5173, add ?demo for a synthetic signal
npm test
npm run build      # writes dist/
```

Colours and the font are set in one place, `src/index.css`. The code is split one component, hook or helper per file under `src/`.

## Flash the board

The firmware in [`firmware/`](firmware/README.md) adds a sharper video mode (whole fields, up to 256 points per line); build and flash it from there. The app also works with the upstream firmware: take `firmware/rf-scope-p4-c5-firmware.zip` from the upstream repo, check it against its `SHA256SUMS.txt`, extract it into an empty folder, and with the board on its UART USB-C port run:

```sh
python3 -m venv venv && ./venv/bin/pip install "esptool>=5,<6"
./venv/bin/python -m esptool --chip esp32c5 --port PORT write-flash --flash-mode dio --flash-freq 80m --flash-size 2MB \
  0x2000 c5-bootloader.bin 0x8000 c5-partitions.bin 0x10000 c5-app.bin
```

## Phone, or a browser without Web Serial

After `npm run build`, `bridge.py` serves `dist/` from your computer and relays serial over HTTP:

```sh
python3 -m pip install pyserial
python3 bridge.py            # or: python3 bridge.py /dev/cu.usbserial-10
```

Open the address it prints and press **Connect through bridge**. It has no password; add `--host 127.0.0.1` to keep it to the computer.

## License

GPL-3.0-or-later (see `LICENSE`).
