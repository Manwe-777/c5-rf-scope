#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Copies the P4 project's web UI into this repo and makes it work from a sub-path and offline.

Usage: python3 scripts/sync_ui.py /path/to/rf-scope-p4-c5/ESP32-P4-RTL-SDR-app/web
The only edits are: absolute URLs become relative (GitHub Pages serves from /c5-rf-scope/),
and index.html gains the PWA tags and a <script> for c5-shim.js, which stands in for the P4's web server.
"""
import os
import re
import shutil
import sys

FILES = ["index.html", "style.css", "pixel.ttf", "app.js"]
# Parts of the UI that need the P4 or an RTL-SDR (audio, decoders, Wi-Fi setup, firmware update) are cut out of index.html.
CUTS = [r'<div class="listen-entry"><button id="listenOpen".*?(?=<details class="session">)',
        r'<section id="decodePanel".*?(?=<section class="plots")',
        r'<section id="decodeConsole".*?</section>\n',
        r'<dialog id="wifiDialog">.*?</dialog>\n', r'<dialog id="wifiOffDialog".*?</dialog>\n',
        r'<a class="viewer-link" href="/video">.*?</a>', r'<button id="aiOpen".*?</button>',
        r'<select id="source".*?</select>', r'<div id="sourceNotice"[^>]*></div>\n',
        r'<script defer src="/(?:audio-meter|listen|decode|listen-p4|ota)\.js"></script>']
# Whole runs of app.js lines (first line regex, last line regex) that only serve the cut-out Wi-Fi, firmware update, audio and decoder parts.
APP_CUTS = [  # (first line regex, last line regex, replacement text)
    (r"^let wifiPageMode=null", r"^\$\('confirmWifiOff'\)\.onclick=", ""),
    (r"^function updateNetwork\(\)", r"^}", "function updateNetwork(){if(!state)return;const n=state.network;if(ready)$('connectionText').textContent=n.ip;}"),
    (r"^function setOtaBusy\(", r"^}", "function setOtaBusy(){}"),
    (r"^async function beforeOtaStart\(", r"^}", ""),
    (r"^const decodeMarkers=", r"^for\(const \{wrapper\}of decodeMarkers\)", ""),
    (r"^const selectRealtime=", r"^if\(window\.RfOtaController\)", ""),
    (r"^const openListen=", r"^const openListen=", ""),
]
APP_TEXT = [("if(location.pathname==='/wifi')openWifi();", ""),
            ("if(!previous&&!$('ssid').value)$('ssid').value=next.network.ssid;", ""),
            ("$('source').value=String(state.source);", ""),
            ("$('sourceNotice').hidden=!state.sourceFallback;", ""),
            ("$('sourceNotice').textContent=state.sourceFallback?'USB receiver unavailable. Nooelec settings restored. Connect the selected module and retry.':'';", ""),
            ("#source,#controls button", "#controls button"),
            ("for(const id of ['source','span'", "for(const id of ['span'")]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def edit(name, pattern, repl, count_min=1, flags=0):
    path = os.path.join(ROOT, name)
    with open(path, encoding="utf-8") as f:
        text = f.read()
    text, n = re.subn(pattern, repl, text, flags=flags)
    if n < count_min:
        sys.exit("sync_ui: pattern %r not found in %s; the upstream UI changed" % (pattern, name))
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def cut_lines(name, first, last, replacement=""):
    path = os.path.join(ROOT, name)
    with open(path, encoding="utf-8") as f:
        lines = f.read().split("\n")
    a = next((i for i, l in enumerate(lines) if re.search(first, l)), None)
    b = next((i for i, l in enumerate(lines) if a is not None and i >= a and re.search(last, l)), None)
    if a is None or b is None:
        sys.exit("sync_ui: cannot find %r .. %r in %s; the upstream UI changed" % (first, last, name))
    lines[a:b + 1] = [replacement] if replacement else []
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def restructure_plots():
    """The empty row between the charts becomes the FPV strip; the waterfall's labels move to the footer."""
    path = os.path.join(ROOT, "index.html")
    with open(path, encoding="utf-8") as f:
        html = f.read()
    m = re.search(r'<div class="waterfall-toolbar"><span class="plot-title">WATERFALL</span>(.*?)</div>', html, re.S)
    lcd = re.search(r'<span id="lcdFps">[^<]*</span>', html)
    if not m or not lcd:
        sys.exit("sync_ui: waterfall toolbar or footer not found in index.html; the upstream UI changed")
    html = html.replace(m.group(0), '<div class="waterfall-toolbar" id="fpvStrip"></div>')
    html = html.replace(lcd.group(0), lcd.group(0) + m.group(1))
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)


def main():
    if len(sys.argv) != 2 or not os.path.isfile(os.path.join(sys.argv[1], "index.html")):
        sys.exit(__doc__)
    for name in FILES:
        shutil.copyfile(os.path.join(sys.argv[1], name), os.path.join(ROOT, name))
    edit("style.css", r"url\('/pixel\.ttf'\)", "url('pixel.ttf')")
    for first, last, replacement in APP_CUTS:
        cut_lines("app.js", first, last, replacement)
    for old, new in APP_TEXT:
        with open(os.path.join(ROOT, "app.js"), encoding="utf-8") as f:
            text = f.read()
        if old not in text:
            sys.exit("sync_ui: %r not found in app.js; the upstream UI changed" % old)
        with open(os.path.join(ROOT, "app.js"), "w", encoding="utf-8") as f:
            f.write(text.replace(old, new))
    for cut in CUTS:
        edit("index.html", cut, "", flags=re.S)
    # The top bar is taken out of the layout (app.js still updates its elements); only the phone CONTROLS toggle stays, as a floating button.
    edit("index.html", r'<header class="masthead">(.*?)(<button id="mobileControls".*?</button>)(.*?</header>)', r'\2<header class="masthead" hidden>\1\3')
    restructure_plots()
    edit("index.html", r'(<link rel="stylesheet" href="/style\.css">)', r'\1<link rel="stylesheet" href="c5.css">')
    edit("index.html", r'(<script defer src="/app\.js"></script>)', r'\1<script defer src="hover-sync.js"></script><script defer src="fpv-bands.js"></script>')
    edit("index.html", r'(href|src)="/([a-z][^"]*)"', r'\1="\2"')
    edit("index.html", r'<link rel="icon" href="data:,">',
         '<link rel="icon" href="icons/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icons/icon-192.png">'
         '<link rel="manifest" href="manifest.webmanifest"><meta name="theme-color" content="#050a10">'
         '<script src="c5-shim.js"></script>')
    print("Copied %d files from %s" % (len(FILES), sys.argv[1]))


if __name__ == "__main__":
    main()
