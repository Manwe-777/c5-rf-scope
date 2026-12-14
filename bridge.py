#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Serves the built page from dist/ (npm run build) and relays bytes between the C5's serial port and the page.

GET /rx streams everything the C5 sends. POST /tx writes the request body to the C5.
Needs pyserial: python3 -m pip install pyserial
"""
import argparse
import json
import os
import queue
import select
import socket
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

try:
    import serial
    from serial.tools import list_ports
except ImportError:
    sys.exit("pyserial is missing. Run: python3 -m pip install pyserial")

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")
STATIC_TYPES = {".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".ttf": "font/ttf",
                ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2"}
# Espressif native USB, then the common USB-serial bridges (CH34x, CP210x, FTDI).
KNOWN_VIDS = (0x303A, 0x1A86, 0x10C4, 0x0403)


def pick_port(requested):
    if requested:
        return requested
    ports = [p for p in list_ports.comports() if p.vid in KNOWN_VIDS]
    if len(ports) == 1:
        return ports[0].device
    found = ", ".join(p.device for p in list_ports.comports()) or "none"
    reason = "several candidate ports" if ports else "no ESP32/USB-serial port found"
    sys.exit(f"{reason} (ports seen: {found}). Pass the port: bridge.py PORT")


class Link:
    def __init__(self, port, baud):
        self.port, self.baud = port, baud
        self.ser = serial.Serial(port, baud, timeout=0.2)
        self.ser.dtr = False
        self.ser.rts = False
        self.write_lock = threading.Lock()
        self.client = None  # queue.Queue of the one connected viewer
        self.lock = threading.Lock()
        self.error = None
        self.dropped = 0
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        try:
            while True:
                data = self.ser.read(max(1, self.ser.in_waiting))
                if not data:
                    continue
                with self.lock:
                    q = self.client
                if q is None:
                    continue
                try:
                    q.put_nowait(data)
                except queue.Full:
                    self.dropped += 1
        except Exception as e:  # unplugged or port taken away
            self.error = str(e) or e.__class__.__name__

    def set_baud(self, baud):
        with self.write_lock:
            self.ser.baudrate = baud  # same open port: reopening would reset the board
            self.baud = baud

    def attach(self):
        with self.lock:
            if self.client is not None:
                return None
            self.client = queue.Queue(maxsize=8192)
            self.ser.reset_input_buffer()
            return self.client

    def detach(self, q):
        with self.lock:
            if self.client is q:
                self.client = None

    def write(self, data):
        with self.write_lock:
            self.ser.write(data)
            self.ser.flush()


def make_handler(link):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.0"  # streaming /rx ends by closing the socket

        def log_message(self, *args):
            pass

        def _same_origin(self):
            origin = self.headers.get("Origin")
            if not origin:
                return True
            return origin.split("://", 1)[-1] == self.headers.get("Host")

        def _text(self, code, text, ctype="text/plain; charset=utf-8"):
            body = text if isinstance(text, bytes) else text.encode()
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            path = self.path.split("?", 1)[0]
            if path in ("/", "/index.html"):
                path = "/index.html"
            if path == "/bridge/info":
                info = {"port": link.port, "baud": link.baud, "busy": link.client is not None,
                        "error": link.error, "dropped": link.dropped}
                return self._text(200, json.dumps(info), "application/json")
            if path == "/rx":
                return self._rx()
            full = os.path.normpath(os.path.join(HERE, path.lstrip("/")))
            if full.startswith(HERE + os.sep) and os.path.splitext(full)[1] in STATIC_TYPES and os.path.isfile(full):
                with open(full, "rb") as f:
                    return self._text(200, f.read(), STATIC_TYPES[os.path.splitext(full)[1]])
            self._text(404, "not found")

        def _client_gone(self):
            # An idle stream writes nothing, so a closed browser tab is only visible on the socket.
            try:
                if select.select([self.connection], [], [], 0)[0]:
                    return self.connection.recv(1, socket.MSG_PEEK) == b""
            except OSError:
                return True
            return False

        def _rx(self):
            if not self._same_origin():
                return self._text(403, "cross-origin request refused")
            if link.error:
                return self._text(503, "Serial port lost: " + link.error)
            q = link.attach()
            if q is None:
                return self._text(409, "Another viewer is already connected to the bridge.")
            try:
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                while not link.error:
                    try:
                        chunk = q.get(timeout=0.5)
                    except queue.Empty:
                        if self._client_gone():
                            break
                        continue
                    self.wfile.write(chunk)
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            finally:
                link.detach(q)

        def do_POST(self):
            path, _, query = self.path.partition("?")
            if path == "/baud":
                return self._baud(query)
            if path != "/tx":
                return self._text(404, "not found")
            if not self._same_origin():
                return self._text(403, "cross-origin request refused")
            if link.error:
                return self._text(503, "Serial port lost: " + link.error)
            length = int(self.headers.get("Content-Length") or 0)
            if length > 4096:
                return self._text(413, "too large")
            try:
                link.write(self.rfile.read(length))
            except Exception as e:
                link.error = str(e) or e.__class__.__name__
                return self._text(503, "Serial write failed: " + link.error)
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def _baud(self, query):
            if not self._same_origin():
                return self._text(403, "cross-origin request refused")
            rate = dict(kv.split("=", 1) for kv in query.split("&") if "=" in kv).get("rate", "")
            if rate not in ("1000000", "2000000"):
                return self._text(400, "rate must be 1000000 or 2000000")
            link.set_baud(int(rate))
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.end_headers()

    return Handler


def lan_address():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # no packet is sent
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("port", nargs="?", help="serial port (auto-detected if omitted)")
    ap.add_argument("--baud", type=int, default=2000000, help="UART baud (ignored by native USB)")
    ap.add_argument("--host", default="0.0.0.0", help="use 127.0.0.1 to refuse phones on your network")
    ap.add_argument("--http-port", type=int, default=8765)
    args = ap.parse_args()

    port = pick_port(args.port)
    try:
        link = Link(port, args.baud)
    except serial.SerialException as e:
        sys.exit(f"Cannot open {port}: {e}\nClose other programs using it (serial monitor, esptool).")
    server = ThreadingHTTPServer((args.host, args.http_port), make_handler(link))
    server.daemon_threads = True
    print(f"Serial: {port} @ {args.baud}")
    print(f"This computer: http://localhost:{args.http_port}/")
    lan = lan_address()
    if lan and args.host != "127.0.0.1":
        print(f"Phone on the same Wi-Fi: http://{lan}:{args.http_port}/  (no password; anyone on your network can tune the radio)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
