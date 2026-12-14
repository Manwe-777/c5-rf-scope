// SPDX-License-Identifier: GPL-3.0-or-later
// Optional overlay that marks where common 5 GHz FPV video systems sit on the spectrum and waterfall.
// Channel centres follow Oscar Liang's FPV channel chart (Sep 2023) and are approximate; widths are nominal.
(() => {
'use strict';
const num = (p, list) => list.map((f, i) => [f, p + (i + 1)]);
const V1_25 = [[5660, 'CH1'], [5695, 'CH2'], [5735, 'CH3'], [5770, 'CH4'], [5805, 'CH5'], [5878, 'CH6'], [5914, 'CH7'], [5839, 'CH8']];
const V1_50 = [[5695, 'CH1'], [5770, 'CH2'], [5878, 'CH3'], [5839, 'CH8']];
const RACE = [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917];
const SYSTEMS = [
  {id: 'ana-a', name: 'Analog A', color: '#b0bec5', width: 20, ch: num('A', [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725])},
  {id: 'ana-b', name: 'Analog B', color: '#90a4ae', width: 20, ch: num('B', [5733, 5752, 5771, 5790, 5809, 5828, 5847, 5866])},
  {id: 'ana-e', name: 'Analog E', color: '#a1887f', width: 20, ch: num('E', [5705, 5685, 5665, 5645, 5885, 5905, 5925, 5945])},
  {id: 'ana-f', name: 'Analog F (FatShark)', color: '#ce93d8', width: 20, ch: num('F', [5740, 5760, 5780, 5800, 5820, 5840, 5860, 5880])},
  {id: 'ana-r', name: 'Analog Race (R)', color: '#eceff1', width: 20, ch: num('R', RACE)},
  {id: 'v1-25', name: 'DJI V1 / Walksnail 25 Mbps', color: '#64b5f6', width: 20, ch: V1_25},
  {id: 'v1-50', name: 'DJI V1 / Walksnail 50 Mbps', color: '#1e88e5', width: 40, ch: V1_50},
  {id: 'o3-20', name: 'DJI O3 10/20 MHz', color: '#aed581', width: 20,
    ch: [[5669, 'CH1'], [5705, 'CH2'], [5768, 'CH3'], [5804, 'CH4'], [5839, 'CH5'], [5876, 'CH6'], [5912, 'CH7']]},
  {id: 'o3-40', name: 'DJI O3 40 MHz', color: '#7cb342', width: 40, ch: [[5677, 'CH1'], [5794, 'CH2'], [5902, 'CH3']]},
  {id: 'hdzero', name: 'HDZero', color: '#ef9a9a', width: 20, ch: [...num('R', RACE), [5760, 'F2'], [5800, 'F4']]},
  // The chart prints 5659 for Walksnail R2; 5695 matches the R band, so that is used here.
  {id: 'ws-race', name: 'Walksnail Race', color: '#ce93d8', width: 20, ch: num('R', RACE)},
  {id: 'wifi', name: 'Wi-Fi 5 GHz', color: '#9e9e9e', width: 0, ch: [[5170, 'Wi-Fi', 5170, 5835]]},
  {id: 'fcc', name: 'FCC limit', color: '#4fc3f7', width: 0, ch: [[5650, 'FCC', 5650, 5925]]},
  {id: 'ce', name: 'CE limit', color: '#dce775', width: 0, ch: [[5725, 'CE', 5725, 5875]]},
];
const DEFAULTS = ['ana-r', 'v1-25', 'o3-20', 'o3-40', 'hdzero'];
const KEY = 'c5-fpv-bands', LANE = 14, GAP = 2, PAD = 3;
let on = false, selected = new Set(DEFAULTS);
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (saved) {on = !!saved.on; if (Array.isArray(saved.sys)) selected = new Set(saved.sys.filter(id => SYSTEMS.some(s => s.id === id)));}
} catch (e) {}
const save = () => {try {localStorage.setItem(KEY, JSON.stringify({on, sys: [...selected]}));} catch (e) {}};
const range = (s, c) => c.length === 4 ? [c[2], c[3]] : [c[0] - s.width / 2, c[0] + s.width / 2];
const active = () => SYSTEMS.filter(s => selected.has(s.id));

function init() {
  const controls = document.getElementById('controls'), strip = document.getElementById('fpvStrip'),
    waterWrap = document.querySelector('.waterfall-wrap'), canvas = document.getElementById('spectrum');
  if (!controls || !strip || !waterWrap || !canvas || typeof window.c5View !== 'function') return;
  const css = document.createElement('style');
  css.textContent = '.fpv-panel{margin:10px 0}.fpv-panel button{width:100%}.fpv-list{margin-top:6px;display:grid;gap:3px}.fpv-list[hidden]{display:none}' +
    '.fpv-list label{display:flex;align-items:center;gap:6px;margin:0;font-size:11px;text-transform:none;letter-spacing:0;cursor:pointer}' +
    '.fpv-list input{margin:0;width:auto}.fpv-list i{width:10px;height:10px;border-radius:2px;flex:none}' +
    '.fpv-layer{position:absolute;left:0;right:0;top:0;bottom:0;pointer-events:none;overflow:hidden}' +
    '.fpv-layer div{position:absolute;box-sizing:border-box;border:1px solid;font:10px/12px RFMono,monospace;color:#061018;text-align:center;overflow:hidden;white-space:nowrap}' +
    '.fpv-layer div.hl{filter:brightness(1.5);z-index:2}' +
    '.fpv-tip{position:absolute;z-index:6;pointer-events:none;padding:4px 7px;background:#07111b;border:1px solid #38c6e8;color:#cfeaf5;font:11px/1.4 RFMono,monospace;white-space:pre}';
  document.head.append(css);

  const panel = document.createElement('div'); panel.className = 'fpv-panel';
  const toggle = document.createElement('button'); toggle.type = 'button'; toggle.id = 'fpvToggle';
  const list = document.createElement('div'); list.className = 'fpv-list';
  for (const s of SYSTEMS) {
    const row = document.createElement('label'), box = document.createElement('input'), sw = document.createElement('i');
    box.type = 'checkbox'; box.checked = selected.has(s.id); sw.style.background = s.color;
    box.onchange = () => {box.checked ? selected.add(s.id) : selected.delete(s.id); save(); render(true);};
    row.append(box, sw, document.createTextNode(s.name)); list.append(row);
  }
  panel.append(toggle, list);
  (controls.querySelector('details.session') || controls.lastElementChild).before(panel);
  const layer = document.createElement('div'), tip = document.createElement('div');
  layer.className = 'fpv-layer'; tip.className = 'fpv-tip'; tip.hidden = true;
  strip.append(layer); waterWrap.append(tip);
  toggle.onclick = () => {on = !on; save(); render(true);};

  const boxes = [];
  function band(s, c, top, height, view, width, left) {
    const [lo, hi] = range(s, c), x1 = (lo - (view.center / 1e6 - view.span / 2e6)) / (view.span / 1e6) * width,
      x2 = (hi - (view.center / 1e6 - view.span / 2e6)) / (view.span / 1e6) * width;
    if (x2 < 0 || x1 > width) return;
    const d = document.createElement('div');
    d.style.cssText = `left:${left + Math.max(x1, 0)}px;width:${Math.max(Math.min(x2, width) - Math.max(x1, 0), 1)}px;top:${top}px;height:${height}px;` +
      `background:${s.color}99;border-color:${s.color}`;
    if (x2 - x1 >= 26) d.textContent = c[1];
    layer.append(d); boxes.push({d, lo, hi});
  }
  let lastKey = '';
  function render(force) {
    const view = window.c5View(), rect = canvas.getBoundingClientRect(), wrap = strip.getBoundingClientRect();
    const key = [on, view.center, view.span, Math.round(rect.width), [...selected].join()].join('|');
    toggle.textContent = on ? 'FPV BANDS ON' : 'FPV BANDS OFF'; toggle.setAttribute('aria-pressed', String(on)); list.hidden = !on;
    if (!force && key === lastKey) return;
    lastKey = key; layer.replaceChildren(); boxes.length = 0;
    const lanes = on ? active().length : 0;
    strip.style.height = lanes ? lanes * (LANE + GAP) + PAD * 2 + 'px' : '0px';
    if (!on || !rect.width) return;
    const left = rect.left - wrap.left;
    active().forEach((s, i) => {
      for (const c of s.ch) band(s, c, PAD + i * (LANE + GAP), LANE, view, rect.width, left);
    });
  }
  const loop = () => {render(false); requestAnimationFrame(loop);};
  loop();

  function hover(event) {
    const {mhz, clientX} = event.detail;
    for (const b of boxes) b.d.classList.toggle('hl', on && mhz >= b.lo && mhz <= b.hi);
    const lines = [];
    if (on) for (const s of active()) for (const c of s.ch) {
      const [lo, hi] = range(s, c);
      if (mhz >= lo && mhz <= hi) lines.push(`${s.name}  ${c[1]}  ${Math.round(lo)}-${Math.round(hi)}`);
    }
    if (!lines.length) {tip.hidden = true; return;}
    tip.textContent = lines.join('\n'); tip.hidden = false;
    const box = waterWrap.getBoundingClientRect();
    tip.style.left = Math.max(4, Math.min(clientX - box.left + 12, box.width - tip.offsetWidth - 4)) + 'px';
    tip.style.top = '30px';
  }
  document.addEventListener('c5hover', hover);
  document.addEventListener('c5hoverend', () => {tip.hidden = true; for (const b of boxes) b.d.classList.remove('hl');});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
