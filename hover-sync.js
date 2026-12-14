// SPDX-License-Identifier: GPL-3.0-or-later
// One shared crosshair: hovering the spectrum, the band strip or the waterfall marks the same frequency on all three.
(() => {
'use strict';
function init() {
  const canvas = document.getElementById('spectrum'), specWrap = document.querySelector('.spectrum-wrap'),
    waterWrap = document.querySelector('.waterfall-wrap'), strip = document.getElementById('fpvStrip');
  if (!canvas || !specWrap || !waterWrap || !strip || typeof window.c5View !== 'function') return;
  const targets = [specWrap, strip, waterWrap].map(box => {
    const line = document.createElement('div'); line.className = 'hs-line'; box.append(line);
    let label = null;
    if (box !== strip) {label = document.createElement('div'); label.className = 'hs-label'; box.append(label);}
    return {box, line, label};
  });
  function show(event) {
    if (event.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect(), x = event.clientX - rect.left;
    if (!rect.width || x < 0 || x > rect.width) return hide();
    const view = window.c5View(), mhz = view.center / 1e6 + (x / rect.width - 0.5) * view.span / 1e6;
    for (const t of targets) {
      const box = t.box.getBoundingClientRect(), left = event.clientX - box.left;
      t.line.style.display = 'block'; t.line.style.left = left + 'px';
      if (t.label) {
        t.label.textContent = mhz.toFixed(3) + ' MHz'; t.label.style.display = 'block';
        t.label.style.left = Math.max(4, Math.min(left + 10, box.width - t.label.offsetWidth - 4)) + 'px';
      }
    }
    document.dispatchEvent(new CustomEvent('c5hover', {detail: {mhz, clientX: event.clientX}}));
  }
  function hide() {
    for (const t of targets) {t.line.style.display = 'none'; if (t.label) t.label.style.display = 'none';}
    document.dispatchEvent(new CustomEvent('c5hoverend'));
  }
  for (const box of [specWrap, strip, waterWrap]) {box.addEventListener('pointermove', show); box.addEventListener('pointerleave', hide);}
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
