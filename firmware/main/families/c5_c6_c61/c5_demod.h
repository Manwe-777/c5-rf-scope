/* SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 ESPsoup contributors / Peter Holzhauser
 *
 * ESP32-C5 on-device FM video demodulator (ESPsoup extension, receive only), included by c5_opt.h: argument
 * parsing and statistics.  The DSP lives in demod_dsp.h (integer only, compiles unchanged on a host); the run
 * itself is in parlio_cap.h. */
#define DM_ATTR
#define DM_CYC() esp_cpu_get_cycle_count()
#define VFP_ATTR IRAM_ATTR
#include "demod_dsp.h"
static vf_t vf_last; static bool vf_have;            /* DSTAT? */
/* VFM colour (VFMCOLOR): the request of the last VFM line (nseg 0 = off) and the statistics of the last run */
static vc_t vc_cfg; static vc_t vc_last; static bool vc_have;
/* hot DSP buffers: main SRAM first (MALLOC_CAP_DMA excludes the slow LP SRAM heap), else anywhere */
static void *dm_fast_alloc(size_t n) {
    void *p = heap_caps_malloc(n, MALLOC_CAP_DMA | MALLOC_CAP_8BIT);
    return p ? p : heap_caps_malloc(n, MALLOC_CAP_8BIT);
}

static int32_t vf_khz(const vf_t *s, int32_t z16) {   /* z level (Q4) -> host-orientation kHz */
    return (int32_t)(-(int64_t)s->pol * z16 * (int64_t)s->fin / (16 * 1024 * 1000LL));
}
static unsigned vf_state(const vf_t *s) { return (s->locked ? 1u : 0) | (s->vlocked ? 2u : 0) | (s->std == 2 ? 4u : 0) | (s->pol > 0 ? 8u : 0); }
/* VFM argument parser: <D> <px> <std> <pol(host: 1 tip lowest, 2 tip highest)> <sel> <kBps> [<cseg> [<every> [<step>]]]
 * cseg > 0 requests colour (VFMCOLOR, vc_cfg): cseg U/V pairs per line, every n-th line (0 = automatic), phase of
 * every step-th byte (1, 2, 4; default 2).  Without cseg the run is exactly the old one. */
static bool vf_parse(const char *args, vf_t *s) {
    unsigned D = 0, px = 128, st = 0, pol = 0, sel = 1, kb = 850, cs = 0, ce = 0, cst = 2; char x;
    int m = sscanf(args, "%u %u %u %u %u %u %u %u %u %c", &D, &px, &st, &pol, &sel, &kb, &cs, &ce, &cst, &x);
    if (m > 9 || st > 2 || pol > 2 || sel > 31) return false;
    if (cs && (cs < 4 || cs > 64 || ce > 625 || (cst != 1 && cst != 2 && cst != 4))) return false;
    memset(s, 0, sizeof(*s));
    s->D = D; s->px = px; s->std_force = st; s->pol_force = pol == 1 ? 2 : pol == 2 ? 1 : 0; s->sel = sel; s->rate_Bps = kb * 1000;
    memset(&vc_cfg, 0, sizeof(vc_cfg)); vc_cfg.nseg = cs; vc_cfg.every = ce; vc_cfg.step = cst;
    return true;
}
static void dm_stat(void) {
    char h[600]; int o = snprintf(h, sizeof(h), "DSTAT");
    if (vf_have) {
        const vf_t *s = &vf_last; double ns = s->samples ? (double)s->samples : 1;
        o += snprintf(h + o, sizeof(h) - o, " vfm blocks %" PRIu32 " lines %" PRIu32 " sync %" PRIu32 " fly %" PRIu32 " out %" PRIu32 " drop_rate %" PRIu32 " drop_cut %" PRIu32
                      " vbi %" PRIu32 " vsyncs %" PRIu32 " relocks %" PRIu32 " acq %" PRIu32 " pol %d std %d tip_khz %" PRId32 " blank_khz %" PRId32 " T_ns %" PRId32
                      " cps_disc %.2f cps_sync %.2f cps_slice %.2f",
                      s->blocks, s->lines, s->l_sync, s->l_fly, s->l_out, s->l_drop_rate, s->l_drop_cut, s->l_vbi, s->vsyncs, s->relocks, s->acq, -s->pol, s->std,
                      vf_khz(s, s->tip16), vf_khz(s, s->blank16), (int32_t)((int64_t)s->T16 * 200 / 65536), s->cyc_disc / ns, s->cyc_sync / ns, s->cyc_slice / ns);
        if (vc_have && s->vc) {
            const vc_t *c = &vc_last;
            o += snprintf(h + o, sizeof(h) - o, " color lines %" PRIu32 " ref2 %" PRIu32 " weak %" PRIu32 " drop_rate %" PRIu32 " drop_full %" PRIu32 " drop_cut %" PRIu32
                          " pre %" PRIu32 " nseg %u every %u step %u cps_color %.2f cyc_line %.0f",
                          c->lines, c->ref2, c->weak, c->drop_rate, c->drop_full, c->drop_cut, c->pre, c->nseg, c->every, c->step, s->cyc_color / ns,
                          (c->lines + c->pre) ? (double)s->cyc_color / (c->lines + c->pre) : 0.0);
        }
    }
    snprintf(h + o, sizeof(h) - o, "\n"); reply(h);
}

static bool demod_command(const char *line) {
    if (!strcmp(line, "DSTAT?")) { dm_stat(); return true; }
    return false;
}
