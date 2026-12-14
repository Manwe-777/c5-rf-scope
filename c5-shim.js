// SPDX-License-Identifier: GPL-3.0-or-later
// Stands in for the ESP32-P4's web server so the P4 project's own UI (app.js) runs against a bare ESP32-C5.
// It answers the UI's /api/* fetches and its /stream WebSocket inside the page, and talks to the board
// over Web Serial, or over bridge.py's HTTP relay when the browser has no Web Serial.
// The protocol notes (packet layout, commands, bin mapping) mirror the C5 firmware's serial host protocol.
(() => {
'use strict';
const BAUD_DEFAULT = 2000000, BAUD_TARGET = 1000000; // the board boots at 2 Mbaud; CH340 links corrupt data at that rate
const SOURCE_C5 = 3, LOW_HZ = 2130000000, HIGH_HZ = 5990000000, STREAM_WINDOW = 8, PALETTE_COUNT = 8;
const FIXED_SPANS = {1000000: [2000000, 11, 6], 5000000: [8000000, 11, 7], 10000000: [16000000, 11, 8],
  20000000: [26666667, 20, 9], 40000000: [80000000, 40, 0]}; // span: [ADC rate, filter, rate code]
const SWEEP_SPANS = [80000000, 160000000, 320000000, 600000000, 1200000000];
const SAVED_KEYS = ['center', 'span', 'gain', 'fft', 'speed', 'palette', 'floor', 'range', 'threshold', 'step'];
const SETTINGS_KEY = 'c5-rf-settings', LEVELS_KEY = 'c5-rf-levels';
const T0 = performance.now();
const millis = () => (performance.now() - T0) >>> 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));

try {if (!localStorage.getItem('rf-data-link')) localStorage.setItem('rf-data-link', 'compatible');} catch (e) {}

/* ---------- band and view rules (same as the firmware's Sources) ---------- */
const validCenter = hz => hz >= LOW_HZ && hz <= HIGH_HZ && (hz <= 2730000000 || hz >= 4790000000);
const isSweep = span => span > 40000000;
const rateFor = span => FIXED_SPANS[span] ? FIXED_SPANS[span][0] : 80000000;
function tune(hz) {
  hz = Math.min(Math.max(hz, LOW_HZ), HIGH_HZ);
  if (hz > 2730000000 && hz < 4790000000) hz = hz < 3760000000 ? 2730000000 : 4790000000;
  return Math.floor((hz + 50000) / 100000) * 100000;
}
function normalize(center, span) {
  if (isSweep(span)) {
    const low = center < 3000000000;
    if (low && span > 600000000) span = 600000000;
    const [lo, hi] = low ? [2130000000, 2730000000] : [4790000000, 5990000000];
    center = Math.min(Math.max(Math.floor((center + 500000) / 1000000) * 1000000, lo + span / 2), hi - span / 2);
  } else center = tune(center);
  return [center, span];
}
function viewBins(fft, span) {
  if (isSweep(span)) return [0, 2048];
  const rate = rateFor(span);
  const b = x => Math.min(Math.max(Math.trunc(fft * 0.5 + (x / 1024 - 0.5) * fft * span / rate), 0), fft - 1);
  const first = b(0);
  return [first, Math.max(b(1023) + 1, b(1024)) - first];
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0;}
  return t;
})();
function crc32(b, from, to) {
  let c = 0xFFFFFFFF;
  for (let i = from; i < to; i++) c = CRC_TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/* ---------- state the UI sees ---------- */
class Hub {
  constructor() {
    this.token = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
    this.clients = 0; this.command = 0; this.revision = 1; this.epoch = 1; this.applied = 0; this.version = 1;
    this.row = null; this.rows = this.ffts = this.bytes = this.recoveries = 0;
    this.sweepUs = 0; this.lastRowMs = 0; this.subscribers = new Set();
    this.levels = {}; this.autoRows = -1; // floor/range per view mode; autoRows counts rows until a new mode is auto-levelled
    this.s = {center: 2442000000, span: 5000000, gain: -1, fft: 1024, speed: 20, palette: 0, floor: -100, range: 70,
      threshold: -55, step: 2, paused: false, hold: false, receiver: 0, holdRevision: 0, message: 'Choose the C5 to start'};
    this.load();
  }
  mode() {return isSweep(this.s.span) ? 'sweep' : 'fixed';}
  load() {
    try {this.levels = JSON.parse(localStorage.getItem(LEVELS_KEY) || '{}') || {};} catch (e) {this.levels = {};}
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        const pick = {}; for (const k of SAVED_KEYS) if (k in saved) pick[k] = saved[k];
        if (Object.keys(pick).length) this.applyControl(pick);
      }
    } catch (e) {}
    this.command = 0; this.revision = 1; this.epoch = 1; this.s.receiver = 0; // a fresh start, not a user command
    this.autoRows = this.levels[this.mode()] ? -1 : 0;
  }
  save() {
    try {const o = {}; for (const k of SAVED_KEYS) o[k] = this.s[k]; localStorage.setItem(SETTINGS_KEY, JSON.stringify(o)); localStorage.setItem(LEVELS_KEY, JSON.stringify(this.levels));} catch (e) {}
  }
  bump() {this.version++; this.notify();}
  notify() {for (const f of this.subscribers) f();}
  state() {
    const s = this.s, sweep = isSweep(s.span);
    return {
      version: this.version, command: this.command, receiverRevision: this.revision, epoch: this.epoch, holdRevision: s.holdRevision,
      appliedRevision: this.applied, recoveries: this.recoveries, fftCount: this.ffts, usbBytes: this.bytes, audioIdle: true,
      decoderIdle: true, sweep, sweepMs: sweep ? this.sweepUs / 1000 : 0, source: SOURCE_C5, coverage: -1, minFrequency: LOW_HZ,
      maxFrequency: HIGH_HZ, sourceName: 'ESP32-C5', tuningOffset: 0, hardwareCenter: s.center, center: s.center, span: s.span,
      gain: s.gain, ifGain: 0, rtlAgc: 0, effectiveIfGain: -1, effectiveRtlAgc: -1, rate: rateFor(s.span), fft: s.fft,
      speed: s.speed, palette: s.palette, floor: s.floor, range: s.range, threshold: s.threshold, step: s.step,
      capturePaused: false, capturePauseApplied: false, settingsMenuOpen: false, updating: false, lcdFrames: 0,
      lcdIntervalP95Us: 0, lcdIntervalP99Us: 0, lcdIntervalMaxUs: 0, lcdRenderP99Us: 0, lcdLateFrames: 0, lcdMissedSlots: 0,
      receiver: s.receiver, lcdFps: 0, peak: this.row ? this.row.peak : 0, duty: -1,
      rowAge: this.lastRowMs ? (millis() - this.lastRowMs) >>> 0 : 0, lcdRemote: false, lcdStandby: false, dropped: 0,
      queueDrops: 0, remoteDrops: 0, uptime: millis(), unix: Math.floor(Date.now() / 1000), paused: s.paused, hold: s.hold,
      gaps: false, sourceFallback: false, token: this.token, decode: {},
      network: {enabled: true, connected: true, ap: false, trying: false, scanning: false, hasPassword: false, mode: 'client',
        savedSsid: '', ssid: '', ip: location.hostname || 'local', apSsid: '', apIp: '', message: s.message, rssi: 0,
        clients: this.clients, networks: []},
    };
  }
  // Validates like the firmware's parseControl, then applies. Returns [command id, error text].
  applyControl(body) {
    const bad = [null, 'Invalid control values; nothing changed.'];
    const integer = (v, lo, hi) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) return bad;
    const n = {};
    for (const [k, v] of Object.entries(body)) {
      if (k === 'source') {if (v !== SOURCE_C5) return [null, 'Only the ESP32-C5 is available here.'];}
      else if (k === 'center') {if (!integer(v, 0, 6e9) || !validCenter(v)) return bad; n[k] = v;}
      else if (k === 'span') {if (!integer(v, 0, 2 ** 32 - 1) || !(v in FIXED_SPANS) && !SWEEP_SPANS.includes(v)) return bad; n[k] = v;}
      else if (k === 'gain') {if (!integer(v, -1, 100) || v >= 0 && v % 10) return bad; n[k] = v;}
      else if (k === 'fft') {if (!integer(v, 256, 2048) || (v & (v - 1))) return bad; n[k] = v;}
      else if (k === 'speed') {if (![5, 10, 20, 40].includes(v)) return bad; n[k] = v;}
      else if (k in {palette: 1, floor: 1, range: 1, threshold: 1, step: 1}) {
        const [lo, hi] = {palette: [0, PALETTE_COUNT - 1], floor: [-115, -20], range: [20, 100], threshold: [-110, -5], step: [2, 4]}[k];
        if (!integer(v, lo, hi)) return bad; n[k] = v;
      } else if (k === 'paused' || k === 'hold') {if (typeof v !== 'boolean') return bad; n[k] = v;}
      else if (k === 'autoLevel' || k === 'resetLevels' || k === 'clearHold') {if (v !== true) return bad; n[k] = true;}
      else return bad;
    }
    const has = (...ks) => ks.some(k => k in n);
    if (('autoLevel' in n && has('resetLevels', 'floor', 'range')) || ('resetLevels' in n && has('floor', 'range'))) return bad;
    const s = this.s; let radio = false;
    const oldMode = this.mode(), explicitLevels = has('floor', 'range', 'autoLevel', 'resetLevels');
    if ('center' in n || 'span' in n) {
      const [c, sp] = normalize(n.center ?? s.center, n.span ?? s.span);
      if (c !== s.center || sp !== s.span) {s.center = c; s.span = sp; radio = true;}
    }
    if (this.mode() !== oldMode && !explicitLevels) {
      this.levels[oldMode] = {floor: s.floor, range: s.range};
      const saved = this.levels[this.mode()];
      if (saved) {s.floor = saved.floor; s.range = saved.range; this.autoRows = -1;} else this.autoRows = 0;
    }
    for (const k of ['gain', 'fft']) if (k in n && n[k] !== s[k]) {s[k] = n[k]; radio = true;}
    for (const k of ['speed', 'palette', 'floor', 'range', 'threshold', 'step', 'paused', 'hold']) if (k in n) s[k] = n[k];
    if ('clearHold' in n) s.holdRevision++;
    if ('resetLevels' in n) {s.floor = -100; s.range = 70;}
    if ('autoLevel' in n && this.row) {
      s.floor = Math.trunc(Math.min(Math.max(this.row.lo - 6, -115), -20));
      s.range = Math.trunc(Math.min(Math.max(this.row.hi + 4 - s.floor, 20), 100));
    }
    if (this.autoRows < 0 || explicitLevels) {this.levels[this.mode()] = {floor: s.floor, range: s.range}; if (explicitLevels) this.autoRows = -1;}
    if (radio) {this.revision++; this.epoch++; s.receiver = 1; this.row = null;}
    this.command++; this.bump(); this.save();
    return [this.command, null];
  }
  publishRow(data, gap, seq, intervalUs) {
    const hist = new Uint32Array(256); let max = 0;
    for (let i = 0; i < data.length; i++) {hist[data[i]]++; if (data[i] > max) max = data[i];}
    let acc = 0, p10 = 0; const target = Math.floor(data.length / 10);
    for (let v = 0; v < 256; v++) {acc += hist[v]; if (acc > target) {p10 = v; break;}}
    const lo = p10 / 2 - 120, hi = max / 2 - 120;
    this.row = {data, gap, seq, at: millis(), interval: intervalUs, rev: this.revision, epoch: this.epoch, center: this.s.center,
      span: this.s.span, fft: this.s.fft, bins: data.length, lo, hi, peak: Math.trunc(hi)};
    this.lastRowMs = this.row.at; this.rows++;
    if (this.autoRows >= 0 && ++this.autoRows >= 3) { // first time in this view mode: fit the levels to what the board reports
      const s = this.s;
      s.floor = Math.trunc(Math.min(Math.max(lo - 6, -115), -20));
      s.range = Math.trunc(Math.min(Math.max(hi + 4 - s.floor, 20), 100));
      this.levels[this.mode()] = {floor: s.floor, range: s.range}; this.autoRows = -1; this.version++; this.save();
    }
    this.notify();
  }
}

/* ---------- links to the board ---------- */
class SerialLink {
  constructor(port) {this.port = port;}
  async open() {
    this.baud = BAUD_DEFAULT;
    await this.port.open({baudRate: this.baud, bufferSize: 1 << 18});
    try {await this.port.setSignals({dataTerminalReady: false, requestToSend: false});} catch (e) {}
    this.reader = this.port.readable.getReader();
  }
  async read() {
    for (;;) {
      if (this.swapping) {await this.swapping; continue;}
      let r;
      try {r = await this.reader.read();} catch (e) {if (this.swapping) continue; throw e;}
      if (r.done) {if (this.swapping) continue; return null;}
      return r.value;
    }
  }
  async write(u8) {const w = this.port.writable.getWriter(); try {await w.write(u8);} finally {w.releaseLock();}}
  async setBaud(b) {
    if (b === this.baud) return;
    let done; this.swapping = new Promise(r => done = r);
    try {
      try {await this.reader.cancel();} catch (e) {}
      try {this.reader.releaseLock();} catch (e) {}
      await this.port.close();
      await this.port.open({baudRate: b, bufferSize: 1 << 18});
      try {await this.port.setSignals({dataTerminalReady: false, requestToSend: false});} catch (e) {}
      this.reader = this.port.readable.getReader(); this.baud = b;
    } finally {this.swapping = null; done();}
  }
  async close() {
    try {await this.reader.cancel();} catch (e) {}
    try {this.reader.releaseLock();} catch (e) {}
    try {await this.port.close();} catch (e) {}
  }
}
class BridgeLink {
  async open() {
    this.ac = new AbortController(); this.baud = BAUD_DEFAULT;
    try {this.baud = (await (await fetch('bridge/info', {cache: 'no-store'})).json()).baud || BAUD_DEFAULT;} catch (e) {}
    const r = await fetch('rx', {signal: this.ac.signal, cache: 'no-store'});
    if (!r.ok) throw new Error((await r.text()) || 'Bridge error ' + r.status);
    this.reader = r.body.getReader();
  }
  async read() {
    try {const r = await this.reader.read(); return r.done ? null : r.value;}
    catch (e) {if (this.closing) return null; throw new Error('Lost the connection to the bridge.');}
  }
  async write(u8) {
    let r;
    try {r = await fetch('tx', {method: 'POST', body: u8});} catch (e) {throw new Error('Lost the connection to the bridge.');}
    if (!r.ok) throw new Error((await r.text()) || 'Bridge write failed (' + r.status + ')');
  }
  async setBaud(b) {
    if (b === this.baud) return;
    const r = await fetch('baud?rate=' + b, {method: 'POST'});
    if (!r.ok) throw new Error('Bridge could not change baud: ' + await r.text());
    this.baud = b;
  }
  async close() {this.closing = true; this.ac.abort();}
}

/* ---------- the radio: handshake, tuning, packets to display rows ---------- */
class Timeout extends Error {}
class Radio {
  constructor(link, hub) {
    this.link = link; this.hub = hub;
    this.buf = new Uint8Array(1 << 16); this.n = 0;
    this.lines = []; this.wake = null; this.err = null; this.closed = false;
    this.ready = false; this.streaming = false; this.accept = false; this.sweepOk = false;
    this.cfg = null; this.rev = 0; this.lastPacket = 0; this.lastSeq = null; this.gap = true; this.seq = 0;
    this.lastRowT = performance.now(); this.crcFailures = 0;
  }
  async pump() {
    try {for (;;) {const v = await this.link.read(); if (!v) throw new Error('The serial connection closed.'); this.feed(v);}}
    catch (e) {this.err = e; this.link.dead = true;}
    if (this.wake) this.wake();
  }
  feed(v) {
    if (this.n + v.length > this.buf.length) {
      const nb = new Uint8Array(Math.max(this.buf.length * 2, this.n + v.length)); nb.set(this.buf.subarray(0, this.n)); this.buf = nb;
    }
    this.buf.set(v, this.n); this.n += v.length; this.hub.bytes += v.length;
    this.parse();
    if (this.wake) this.wake();
  }
  // 1 = SPC1 (fixed view), 2 = SWP1 (sweep), 3 = SPS1 (statistics frame, ignored); 0 = none
  magicAt(i) {
    const b = this.buf;
    if (b[i] !== 0x53 || b[i + 3] !== 0x31) return 0;
    if (b[i + 1] === 0x50 && b[i + 2] === 0x43) return 1;
    if (b[i + 1] === 0x57 && b[i + 2] === 0x50) return 2;
    return b[i + 1] === 0x50 && b[i + 2] === 0x53 ? 3 : 0;
  }
  findMagic(from, to) {
    for (let i = from; i + 3 < to; i++) if (this.magicAt(i)) return i;
    return -1;
  }
  parse() {
    const b = this.buf, n = this.n, dv = new DataView(b.buffer);
    let o = 0;
    while (o < n) {
      const left = n - o;
      if (b[o] === 0x53) {
        const kind = left < 4 ? 0 : this.magicAt(o);
        if (left < 4 && this.magicPrefix(o, left)) break;
        if (kind) {
          if (left < 28) break;
          const len = kind === 3 ? 40 : kind === 2 ? (dv.getUint16(o + 26, true) === 2048 ? 2080 : 0) :
            (b[o + 26] >= 8 && b[o + 26] <= 11 ? 32 + (1 << b[o + 26]) : 0);
          if (!len) {o++; continue;}
          if (left < len) break;
          if (crc32(b, o, o + len - 4) !== dv.getUint32(o + len - 4, true)) {o++; this.gap = true; this.crcFailures++; continue;}
          if (kind !== 3) this.packet(b.slice(o, o + len), kind === 2);
          o += len; continue;
        }
      }
      if (b[o] >= 32 && b[o] < 127) {
        const nl = b.subarray(o, n).indexOf(10), end = nl < 0 ? n : o + nl;
        // A text line never contains a packet marker; if one is inside, this was payload debris.
        const mark = this.findMagic(o, end);
        if (mark >= 0) {o = mark; continue;}
        if (nl < 0) {if (left < 512) break; o++; continue;}
        if (nl < 512) this.lines.push(String.fromCharCode(...b.subarray(o, end)).replace(/\r/g, ''));
        o += nl + 1; continue;
      }
      o++;
    }
    if (o) {b.copyWithin(0, o, n); this.n = n - o;}
  }
  magicPrefix(o, left) {
    const b = this.buf;
    for (const m of ['SPC1', 'SWP1', 'SPS1']) {let ok = true; for (let i = 0; i < left; i++) if (b[o + i] !== m.charCodeAt(i)) ok = false; if (ok) return true;}
    return false;
  }
  packet(p, sweep) {
    const cfg = this.cfg; if (!this.accept || !cfg) return;
    this.lastPacket = performance.now();
    const hub = this.hub, dv = new DataView(p.buffer, p.byteOffset, p.byteLength);
    const {center, span, fft} = cfg; let data;
    if (sweep) {
      if (!isSweep(span) || dv.getUint32(8, true) !== center / 1000 || dv.getUint32(12, true) !== span / 1000 || dv.getUint16(24, true) !== fft) return;
      hub.sweepUs = dv.getUint32(16, true);
      data = p.slice(28, 28 + 2048);
    } else {
      const n = 1 << p[26];
      if (isSweep(span) || n !== fft || p[27] !== 2) return;
      const seq = dv.getUint32(4, true);
      if (this.lastSeq !== null && seq !== ((this.lastSeq + 1) >>> 0)) this.gap = true;
      this.lastSeq = seq;
      const [first, count] = viewBins(fft, span);
      data = new Uint8Array(count);
      // The firmware's I/Q order is mirrored against RF, so RF bin x is wire bin (3n/2 - x) mod n.
      for (let i = 0; i < count; i++) data[i] = Math.min(255, p[28 + ((n / 2 + n - (first + i)) & (n - 1))] + 71);
    }
    hub.ffts++;
    const now = performance.now(), interval = Math.trunc((now - this.lastRowT) * 1000);
    this.lastRowT = now; this.seq = (this.seq + 1) >>> 0;
    const gap = this.gap; this.gap = false;
    if (!hub.s.paused && cfg.rev === hub.revision) hub.publishRow(data, gap, this.seq, interval);
  }

  send(text) {return this.link.write(new TextEncoder().encode(text + '\n'));}
  async waitLine(prefix, ms, ignoreErr = false) {
    const end = performance.now() + ms;
    for (;;) {
      while (this.lines.length) {
        const l = this.lines.shift();
        if (l.startsWith(prefix)) return l;
        if (l.startsWith('ERR') && !ignoreErr) throw new Error('The board refused a command: ' + l);
      }
      if (this.err) throw this.err;
      const left = end - performance.now();
      if (left <= 0) throw new Timeout('No reply to ' + prefix.trim());
      await new Promise(r => {this.wake = r; setTimeout(r, Math.min(left, 50));});
      this.wake = null;
    }
  }
  async cmd(text, prefix, ms = 2500) {this.lines.length = 0; await this.send(text); return this.waitLine(prefix, ms);}
  async trySync(tries) {
    for (let i = 0; i < tries; i++) {
      const nonce = String(Math.floor(Math.random() * 1e8) + 1e8);
      this.lines.length = 0;
      await this.send('\nSYNC ' + nonce);
      try {await this.waitLine('SYNC ' + nonce, 450, true); return true;} catch (e) {if (!(e instanceof Timeout)) throw e;}
    }
    return false;
  }
  async handshake() {
    const link = this.link, other = link.baud !== BAUD_TARGET ? BAUD_TARGET : BAUD_DEFAULT;
    let ok = await this.trySync(3);
    if (!ok) {await link.setBaud(other); ok = await this.trySync(6);}
    if (!ok) throw new Error('The board did not answer. Check the firmware and the port.');
    await this.cmd('RELEASE', 'OK', 3500);
    let transport = '';
    try {transport = await this.cmd('TRANSPORT?', 'TRANSPORT ', 1500);} catch (e) {if (this.err) throw this.err;}
    if (transport.startsWith('TRANSPORT UART') && link.baud !== BAUD_TARGET) {
      try {
        await this.cmd('BAUD ' + BAUD_TARGET, 'OK BAUD', 1500);
        await link.setBaud(BAUD_TARGET);
        if (!await this.trySync(4)) throw new Timeout('no answer at 1 Mbaud');
      } catch (e) {
        if (this.err) throw this.err;
        await link.setBaud(BAUD_DEFAULT);
        if (!await this.trySync(6)) throw new Error('The board stopped answering while changing the serial speed. Unplug it and retry.');
      }
    }
    const info = await this.cmd('INFO', 'C5SDR 6 ', 2500);
    if (!info.includes(' p4=1')) throw new Error('The firmware is not the RF Scope build (INFO lacks p4=1): ' + info);
    try {await this.cmd('P4SWEEP?', 'P4SWEEP 1 2048 80000000 16000', 1500); this.sweepOk = true;} catch (e) {if (this.err) throw this.err; this.sweepOk = false;}
  }
  async stop() {
    if (!this.streaming) return;
    this.streaming = false;
    await this.send('');
    await this.waitLine('SPECEND', 3500);
  }
  async apply() {
    const hub = this.hub, s = hub.s;
    const cfg = {center: s.center, span: s.span, gain: s.gain, fft: s.fft, rev: hub.revision};
    await this.stop();
    this.accept = false; this.lastSeq = null; this.gap = true; this.cfg = cfg;
    const {center, span, fft, gain} = cfg;
    if (isSweep(span)) {
      if (!this.sweepOk) throw new Error('This firmware does not support sweeps.');
      const c = `P4SWEEP ${center / 1000} ${span / 1000} ${gain} ${fft}`;
      this.accept = true;
      await this.cmd(c, c + ' 2048', 3000);
    } else {
      const [rate, filt, code] = FIXED_SPANS[span];
      const khz = center / 1000, mhz = Math.floor((khz + 500) / 1000);
      const c = `P4CONFIGK ${khz} ${gain} ${filt}`;
      const reply = (await this.cmd(c, c + ' ', 3000)).split(' ');
      if (+reply[1] !== khz || +reply[3] !== filt) throw new Error('The board applied different tuning than requested: ' + reply.join(' '));
      this.accept = true;
      await this.cmd(`${code ? 'NSPEC' : 'SPEC'} 0 1 1 1 ${code} ${fft} 1`, `SPEC ${fft} ${rate} ${fft} ${mhz}`, 3500);
    }
    this.streaming = true; this.lastPacket = performance.now(); this.rev = cfg.rev;
    hub.applied = cfg.rev;
    if (hub.revision === cfg.rev) {hub.s.receiver = 2; hub.s.message = '';}
    hub.bump();
  }
  async run() {
    const hub = this.hub;
    this.pump();
    while (!this.closed) {
      try {
        if (!this.ready) {
          hub.s.receiver = 0; hub.s.message = 'Connecting to the C5'; hub.bump();
          this.streaming = this.accept = false; this.n = 0; this.lines.length = 0;
          await this.handshake();
          this.ready = true; this.rev = 0;
        }
        const want = hub.clients > 0;
        if (want && (this.rev !== hub.revision || !this.streaming)) await this.apply();
        else if (!want && this.streaming) await this.stop();
        if (this.err) throw this.err;
        await new Promise(r => {this.wake = r; setTimeout(r, 50);}); this.wake = null;
        const limit = this.cfg && isSweep(this.cfg.span) ? 10000 : 2000;
        if (this.streaming && performance.now() - this.lastPacket > limit) throw new Error('No data from the board.');
      } catch (e) {
        if (this.closed) return;
        hub.recoveries++; hub.s.receiver = -1; hub.s.message = e.message || e.name; hub.bump();
        this.ready = false;
        if (this.link.dead) {onLinkLost(e.message); return;}
        await sleep(1500);
      }
    }
  }
}

/* ---------- what the UI talks to ---------- */
const hub = new Hub();
let radio = null, link = null;
window.c5View = () => ({center: hub.s.center, span: hub.s.span});

const jsonResponse = (status, body) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
const realFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
  let url;
  try {url = new URL(typeof input === 'string' ? input : input.url, location.href);} catch (e) {return realFetch(input, init);}
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
  const method = (init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
  const token = new Headers(init.headers || {}).get('X-RF-Token');
  const path = url.pathname;
  const status = async () => {
    if (path === '/api/state' && method === 'GET') return jsonResponse(200, hub.state());
    if (path === '/api/remote' && method === 'GET') {
      return jsonResponse(200, {localTakeover: false, rawClients: hub.clients, viewers: hub.clients, owner: hub.clients ? 'raw' : 'none', lcdRemote: false, lcdStandby: false, token: hub.token});
    }
    if (method === 'POST' && (path === '/api/control' || path === '/api/remote') && token !== hub.token) return jsonResponse(403, {message: 'Reload this page to authorize controls.'});
    if (path === '/api/remote' && method === 'POST') return jsonResponse(202, {message: 'Remote viewing is available.'});
    if (path === '/api/control' && method === 'POST') {
      let body = null; try {body = JSON.parse(init.body || 'null');} catch (e) {}
      const [command, err] = hub.applyControl(body);
      return err ? jsonResponse(400, {message: err}) : jsonResponse(202, {accepted: true, command});
    }
    if (path === '/api/raw-rtc') return jsonResponse(404, {message: 'Realtime link unavailable; using the compatible link.'});
    return jsonResponse(501, {message: 'Not available with only a C5 attached.'});
  };
  return status();
};

class FakeSocket extends EventTarget {
  constructor() {
    super();
    this.readyState = 0; this.binaryType = 'blob'; this.url = 'c5://stream';
    this.onopen = this.onmessage = this.onclose = this.onerror = null;
    this.credit = STREAM_WINDOW; this.lastSeq = null; this.lastRowAt = 0; this.lastStateV = -1; this.lastStateAt = 0;
    this.tick = this.tick.bind(this);
    setTimeout(() => {
      if (this.readyState !== 0) return;
      this.readyState = 1; hub.clients++; hub.bump();
      hub.subscribers.add(this.tick); this.timer = setInterval(this.tick, 8);
      this.fire('open', new Event('open'));
    }, 0);
  }
  fire(type, ev) {this['on' + type]?.(ev); this.dispatchEvent(ev);}
  deliver(data) {this.fire('message', new MessageEvent('message', {data}));}
  send(data) {
    if (this.readyState !== 1 || typeof data !== 'string') return;
    if (data === 'next') this.credit = Math.min(STREAM_WINDOW, this.credit + 1);
    else if (/^next [1-8]$/.test(data)) this.credit = Math.min(STREAM_WINDOW, this.credit + +data[5]);
    this.tick();
  }
  tick() {
    if (this.readyState !== 1) return;
    const now = performance.now();
    if (hub.version !== this.lastStateV || now - this.lastStateAt >= 500) {
      this.lastStateV = hub.version; this.lastStateAt = now; this.deliver(JSON.stringify(hub.state()));
    }
    const row = hub.row;
    if (row && this.credit > 0 && row.seq !== this.lastSeq && now - this.lastRowAt >= 16) {
      this.credit--; this.lastSeq = row.seq; this.lastRowAt = now; this.deliver(rowPacket(row));
    }
  }
  close() {
    if (this.readyState >= 2) return;
    const wasOpen = this.readyState === 1;
    this.readyState = 3; clearInterval(this.timer); hub.subscribers.delete(this.tick);
    if (wasOpen) {hub.clients--; hub.bump();}
    setTimeout(() => this.fire('close', new CloseEvent('close', {code: 1000, wasClean: true})), 0);
  }
}
FakeSocket.CONNECTING = 0; FakeSocket.OPEN = 1; FakeSocket.CLOSING = 2; FakeSocket.CLOSED = 3;
const RealWebSocket = window.WebSocket;
window.WebSocket = function (url, protocols) {
  try {if (new URL(url, location.href).pathname === '/stream') return new FakeSocket();} catch (e) {}
  return new RealWebSocket(url, protocols);
};
Object.assign(window.WebSocket, {CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3, prototype: RealWebSocket.prototype});

function rowPacket(row) {
  const buf = new ArrayBuffer(64 + row.bins), dv = new DataView(buf);
  dv.setUint32(0, 0x31534652, true); dv.setUint16(4, 3, true); dv.setUint16(6, 48, true); dv.setUint32(8, row.epoch, true);
  dv.setUint32(12, row.rev, true); dv.setUint32(16, row.center % 4294967296, true); dv.setUint32(20, row.span, true);
  dv.setUint32(24, rateFor(row.span), true); dv.setUint16(28, row.fft, true); dv.setUint16(30, row.bins, true);
  dv.setUint16(32, 1, true); dv.setUint16(34, 0, true); dv.setUint32(36, millis(), true); dv.setUint32(40, 0, true);
  dv.setUint32(44, Math.floor(row.center / 4294967296), true);
  dv.setUint32(48, row.seq, true); dv.setUint32(52, row.at, true); dv.setUint32(56, row.interval, true);
  dv.setUint16(60, 6 | (row.gap ? 1 : 0), true); dv.setUint16(62, 0, true);
  new Uint8Array(buf, 64).set(row.data);
  return buf;
}

/* ---------- connecting ---------- */
let box = null, button = null, note = null, bridgeMode = false;
function showConnect(message) {
  hub.s.receiver = hub.s.receiver === 2 ? 2 : 0;
  hub.s.message = message; hub.bump();
  if (!box) return;
  box.style.display = ''; note.textContent = message;
  button.textContent = bridgeMode ? 'CONNECT VIA BRIDGE' : 'CONNECT C5 (USB)';
}
function onLinkLost(message) {
  radio = null; link = null; hub.s.receiver = -1;
  showConnect((message ? message + ' ' : '') + 'Plug the C5 in and connect again.');
}
async function start(newLink) {
  if (radio) radio.closed = true;
  link = newLink;
  try {await link.open();}
  catch (e) {link = null; showConnect(e.name === 'NotFoundError' ? 'No port was chosen.' : 'Could not open the port: ' + (e.message || e)); return;}
  box.style.display = 'none'; note.textContent = '';
  radio = new Radio(link, hub); radio.run();
}
async function connectClick() {
  if (bridgeMode) return start(new BridgeLink());
  try {start(new SerialLink(await navigator.serial.requestPort()));}
  catch (e) {showConnect(e.name === 'NotFoundError' ? 'No port was chosen.' : String(e.message || e));}
}
function buildOverlay() {
  const css = document.createElement('style');
  css.textContent = '#c5Connect{position:fixed;right:18px;bottom:18px;z-index:50;display:flex;gap:12px;align-items:center;padding:10px 14px;' +
    'background:#07111b;border:1px solid #38c6e8;border-radius:4px;font-family:RFMono,monospace;color:#9fdcf0;max-width:min(560px,90vw)}' +
    '#c5Connect button{font:inherit;padding:8px 14px;color:#06121c;background:#38c6e8;border:0;border-radius:3px;cursor:pointer;white-space:nowrap}' +
    '#c5Connect span{font-size:13px;line-height:1.35}' +
    '.masthead{display:none!important}.workspace{height:100dvh!important}' +
    '@media(max-width:850px){#mobileControls{position:fixed;top:8px;right:8px;z-index:40;display:block;padding:6px 10px;font:inherit;font-size:12px}}';
  document.head.append(css);
  box = document.createElement('div'); box.id = 'c5Connect';
  button = document.createElement('button'); note = document.createElement('span');
  button.onclick = connectClick; box.append(button, note); document.body.append(box);
}
async function boot() {
  buildOverlay();
  try {
    const r = await realFetch('bridge/info', {cache: 'no-store'});
    bridgeMode = r.ok && (await r.json()).port !== undefined;
  } catch (e) {}
  if (bridgeMode) return showConnect('Bridge found. Connect to start.');
  if (!('serial' in navigator)) {
    unsupported(); return;
  }
  const ports = await navigator.serial.getPorts().catch(() => []);
  if (ports.length) return start(new SerialLink(ports[0])); // a port the user already approved
  showConnect('Plug in the C5 (UART port) and choose it.');
}
function unsupported() {
  note.textContent = 'This browser has no Web Serial. Use desktop Chrome or Edge, or run bridge.py and open its address.';
  button.style.display = 'none'; hub.s.message = note.textContent; hub.bump();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
window.addEventListener('load', () => {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
});
})();
