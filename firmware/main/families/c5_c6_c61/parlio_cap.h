/* SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 ESPsoup contributors / Peter Holzhauser
 *
 * ESP32-C5 gap-free I/Q path (ESPsoup extension, receive only):
 * modem diagnostic bus -> GPIO matrix -> PARLIO RX -> GDMA ring in SRAM bank 1.
 *
 * Attribution: the idea of routing the modem diagnostic (MODEM_DIAG) signals to
 * pads through the GPIO matrix and reading them back with PARLIO RX, and of
 * muting the Wi-Fi promiscuous filter during a run, comes from the C5VRX project
 * by konradit (GPL-3.0-only).  This file is an independent implementation; no
 * C5VRX code was copied.  Signal indices come from soc/gpio_sig_map.h
 * (MODEM_DIAG0_IDX), the dump registers from c5_engine.h; bit assignment, clock
 * and levels were determined by our own measurements.  See NOTICE.
 *
 * Measured on ESP32-C5 rev 1.0 boards:
 *  - MODEM_DIAG[0:19] carries the dump word: I = DIAG[0:9], Q = DIAG[10:19] (10-bit two's complement, device
 *    orientation like the dump; the host negates Q).  DIAG[20:31] are nearly static status bits.
 *  - With the pad output AND input enabled, PARLIO RX samples the pad level internally: no wires.
 *  - PARLIO RX delivers at most 40 MB/s (80/60 MHz requested -> 40.000 MB/s measured): 40 MS/s of 8 bits.
 *    PARLIO RX is at most 8 bits wide -> a 4-bit window of I and Q: byte = I[lsb+3:lsb] | Q[lsb+3:lsb] << 4
 *    (wraps when the signal exceeds the window, hence the level check / PLSB AUTO).
 *  - Infinite transaction with a soft delimiter (EOF every ring length) into a ring in SRAM bank 1 (the dump
 *    window, free while the CPU owns it): 62 s, 2.48e9 bytes, ~50000 ring wraps, bytes vs. esp_timer +0.006 ppm,
 *    i.e. no stall at the wraps; 0 overruns.
 *
 * CAUTION - side effect: during a PARLIO run (VFM, PLEVEL?) the 8 data pads (GPIO 0 1 3 4 5 7 10 23, see pc_pins)
 * are driven as outputs and toggle at up to 40 MHz (lowest drive strength).  Do not use video on a board that has
 * anything connected to those pins.
 */
#pragma once
#include "driver/parlio_rx.h"
#include "driver/gpio.h"
#include "esp_private/gpio.h"
#include "soc/io_mux_reg.h"
#include "esp_rom_gpio.h"
#include "soc/gpio_sig_map.h"
#include "soc/gpio_reg.h"

/* ------------------------------------------------------------ routing */
/* Default pads: header pads on the ESP32-C5-DevKitC-1 and the XIAO ESP32-C5 (not USB 13/14, flash/PSRAM 15-22,
 * UART0 11/12, RGB LED 27, BOOT 28).  Measured loopback consistency (same DIAG signal on all lines):
 * GPIO 0-10, 23, 24 agree 100 %, GPIO 25 only 98.2 %, GPIO 26 94.8 % -> not used. */
static const int8_t pc_pins[8] = {0, 1, 3, 4, 5, 7, 10, 23};

static void pc_map_window(uint8_t *m, unsigned lsb) {
    for (unsigned k = 0; k < 4; k++) { m[k] = (uint8_t)(lsb + k); m[4 + k] = (uint8_t)(10 + lsb + k); }
}
static void pc_route(const uint8_t *map) {
    for (unsigned k = 0; k < 8; k++) {
        int p = pc_pins[k];
        if (p < 0) continue;
        gpio_func_sel(p, PIN_FUNC_GPIO);
        gpio_set_pull_mode(p, GPIO_FLOATING);
        gpio_set_drive_capability(p, GPIO_DRIVE_CAP_0);
        gpio_input_enable(p);
        esp_rom_gpio_connect_out_signal(p, MODEM_DIAG0_IDX + map[k], false, false);   /* also sets the output enable */
    }
}
static void pc_unroute(void) {
    for (unsigned k = 0; k < 8; k++) if (pc_pins[k] >= 0) gpio_reset_pin(pc_pins[k]);
}

/* ------------------------------------------------- modem bus kept running */
/* The dump engine free-runs (a count > 65535 never completes, as in fast_capture's long counts) while the CPU
 * keeps bank 1, so the ring may live there. */
static bool pc_modem_on; static uint32_t pc_owner_saved; static unsigned pc_analog[2];
static void pc_modem_start(unsigned div) {
    if (pc_modem_on) return;
    prepare_rx(); rx_analog_apply(pc_analog);
    pc_owner_saved = REG_READ(SRAM_OWNER_REG);
    uint32_t owner;
    dump_arm(div, 0x1ffffu, false, &owner);                 /* div, clocks, packing, owner = modem */
    REG_WRITE(SRAM_OWNER_REG, pc_owner_saved);              /* give bank 1 back to the CPU */
    __asm__ volatile("fence rw,rw" ::: "memory"); (void)REG_READ(SRAM_OWNER_REG);
    dump_go();
    pc_modem_on = true;
}
static void pc_modem_stop(void) {
    if (!pc_modem_on) return;
    dump_halt(pc_owner_saved);
    rx_analog_restore(pc_analog);
    pc_modem_on = false;
}

/* --------------------------------------------------- PARLIO RX unit */
typedef struct {
    parlio_rx_unit_handle_t unit; parlio_rx_delimiter_handle_t delim;
    volatile uint32_t prod;                /* bytes written by the GDMA (free-running, 32-bit: atomic reads) */
    volatile uint32_t nodes, eofs;         /* ISR counters */
    volatile int64_t t_first, t_last;      /* esp_timer at the first / last node completion */
    volatile uint32_t prod_first, prod_last;
    uint32_t clk;
} pc_rx_t;
static pc_rx_t pc_rx;

static bool IRAM_ATTR pc_on_partial(parlio_rx_unit_handle_t u, const parlio_rx_event_data_t *e, void *arg) {
    pc_rx_t *r = (pc_rx_t *)arg; (void)u;
    int64_t t = esp_timer_get_time();
    uint32_t p = r->prod + e->recv_bytes;
    r->prod = p; r->nodes++;
    if (!r->t_first) { r->t_first = t; r->prod_first = p; }
    r->t_last = t; r->prod_last = p;
    return false;
}
static bool IRAM_ATTR pc_on_done(parlio_rx_unit_handle_t u, const parlio_rx_event_data_t *e, void *arg) {
    (void)u; (void)e; ((pc_rx_t *)arg)->eofs++; return false;
}

/* Create + enable the unit; ring = DMA target of size bytes (<= 65535: the soft delimiter's EOF length). */
static esp_err_t pc_open(uint32_t clk, unsigned size) {
    pc_rx_t *r = &pc_rx;
    memset(r, 0, sizeof(*r));
    r->clk = clk;
    parlio_rx_unit_config_t cfg = {
        .trans_queue_depth = 2, .max_recv_size = size, .dma_burst_size = 32, .data_width = 8,
        .clk_src = PARLIO_CLK_SRC_PLL_F240M, .exp_clk_freq_hz = clk,
        .clk_in_gpio_num = -1, .clk_out_gpio_num = -1, .valid_gpio_num = -1,
    };
    for (unsigned k = 0; k < 8; k++) cfg.data_gpio_nums[k] = pc_pins[k];
    esp_err_t e = parlio_new_rx_unit(&cfg, &r->unit);
    if (e) return e;
    parlio_rx_soft_delimiter_config_t dc = {
        .sample_edge = PARLIO_SAMPLE_EDGE_POS,
        .bit_pack_order = PARLIO_BIT_PACK_ORDER_LSB, .eof_data_len = size, .timeout_ticks = 0,
    };
    if ((e = parlio_new_rx_soft_delimiter(&dc, &r->delim))) { parlio_del_rx_unit(r->unit); r->unit = NULL; return e; }
    parlio_rx_event_callbacks_t cbs = { .on_partial_receive = pc_on_partial, .on_receive_done = pc_on_done };
    parlio_rx_unit_register_event_callbacks(r->unit, &cbs, r);
    if ((e = parlio_rx_unit_enable(r->unit, true))) { parlio_del_rx_delimiter(r->delim); parlio_del_rx_unit(r->unit); r->unit = NULL; return e; }
    return ESP_OK;
}
static esp_err_t pc_receive(uint8_t *buf, unsigned size, bool endless) {
    parlio_receive_config_t rc = { .delimiter = pc_rx.delim, .flags.partial_rx_en = endless };
    parlio_rx_soft_delimiter_start_stop(pc_rx.unit, pc_rx.delim, true);
    return parlio_rx_unit_receive(pc_rx.unit, buf, size, &rc);
}
static void pc_close(void) {
    pc_rx_t *r = &pc_rx;
    if (!r->unit) return;
    parlio_rx_soft_delimiter_start_stop(r->unit, r->delim, false);
    parlio_rx_unit_disable(r->unit);
    parlio_del_rx_delimiter(r->delim);
    parlio_del_rx_unit(r->unit);
    r->unit = NULL;
}

/* Bank 1 (the dump window) is free while the dump does not own it: ring / snapshot buffer there (no heap). */
#define PC_BANK1 ((uint8_t *)0x40820000u)

/* One finite snapshot of n bytes with the given line map into buf. */
static esp_err_t pc_snap(uint8_t *buf, unsigned n, const uint8_t *map, unsigned div, int64_t *t0) {
    memset(buf, 0xee, n);
    pc_modem_start(div);
    pc_route(map);
    esp_err_t e = pc_open(40000000, n);
    if (!e) {
        e = pc_receive(buf, n, false);
        if (!e) e = parlio_rx_unit_wait_all_done(pc_rx.unit, 200);
    }
    if (t0) *t0 = pc_rx.t_first;
    pc_close();
    pc_unroute();
    pc_modem_stop();
    return e;
}

/* ------------------------------------------- level check */
/* Two 16 KB snapshots of I[9:2] and Q[9:2] (8 lines each); peak = 99.9 % point of |x| (incl. DC, LSB);
 * window = the lowest lsb (2..6) with 7.5 * 2^lsb >= 1.15 * peak, so the 4-bit codes neither wrap nor waste range. */
static bool pc_level_robust;      /* set by the VFM run: window from the median amplitude (see below) */
static unsigned pc_level(unsigned *peak_lsb) {
    uint8_t *buf = PC_BANK1;
    uint32_t h[129]; memset(h, 0, sizeof(h));
    for (unsigned c = 0; c < 2; c++) {
        uint8_t m[8]; for (unsigned k = 0; k < 8; k++) m[k] = (uint8_t)(c * 10 + 2 + k);
        if (pc_snap(buf, 16384, m, 0, NULL)) continue;
        for (unsigned j = 0; j < 16384; j++) { int v = (int8_t)buf[j]; h[v < 0 ? -v : v]++; }
    }
    uint32_t tot = 0, acc = 0; for (unsigned k = 0; k <= 128; k++) tot += h[k];
    unsigned pk = 128, med = 0; bool have_med = false;
    for (unsigned k = 0; k <= 128; k++) {
        acc += h[k];
        if (!have_med && acc * 2ull >= tot) { med = k; have_med = true; }
        if (acc * 1000ull >= tot * 999ull) { pk = k; break; }
    }
    unsigned peak = pk * 4 + 2;                                  /* LSB of the 10-bit word */
    /* VFM (pc_level_robust): the FM carrier is always there, bursts (Wi-Fi at 2.4 GHz) are not - a burst in the
     * snapshot made the 99.9 % point pick lsb 6 for a 14-90 LSB carrier (137 relocks in 60 s).  Constant envelope:
     * median |x| of one component ~ 0.7 A  ->  peak estimate 2.2 x median (incl. noise margin). */
    if (pc_level_robust) { unsigned pm = (med * 4 + 2) * 22 / 10; if (pm < peak) peak = pm; }
    unsigned lsb = 2;
    while (lsb < 6 && (15u << lsb) < peak * 23u / 10u) lsb++;    /* 7.5 * 2^lsb >= 1.15 * peak */
    *peak_lsb = peak;
    return lsb;
}

/* --------------------------------------------- continuous ring engine */
/* The ring (PE_RING bytes, 6 blocks of PE_BLK) is written by the GDMA without pause.  pe_next() hands out the
 * next complete block in place (no copy); if the consumer fell more than the ring minus one block behind, it
 * jumps to the newest complete block and reports the skipped bytes as gap (exact, counted in bytes = samples).
 * pe_done() checks afterwards that the producer did not overwrite the block while it was being processed. */
#define PE_RING 57344u
#define PE_BLK 8192u
typedef struct {
    uint8_t *ring; unsigned lsb, peak;
    uint32_t cons;                  /* bytes consumed or skipped (32-bit, same wrap as pc_rx.prod) */
    uint64_t cons64; unsigned ri;   /* 64-bit total, ring offset of the next block */
    uint32_t blocks, overruns, late; uint64_t lost; uint32_t maxlag;
    uint64_t work_cyc; int64_t t_start, t_end;
} pe_t;
static pe_t pe_last; static bool pe_have;

/* During a run the Wi-Fi MAC must not hand received frames to the driver task (it preempts the main task for
 * long enough to overrun the ring on a busy 2.4 GHz channel): promiscuous filter 0 (idea: C5VRX), restored after. */
static wifi_promiscuous_filter_t pe_filter_saved; static bool pe_filter_have;
static void pe_quiet_wifi(bool on) {
    if (on) {
        pe_filter_have = esp_wifi_get_promiscuous_filter(&pe_filter_saved) == ESP_OK;
        wifi_promiscuous_filter_t f = { .filter_mask = 0 };
        (void)esp_wifi_set_promiscuous_filter(&f);
    } else if (pe_filter_have) { (void)esp_wifi_set_promiscuous_filter(&pe_filter_saved); pe_filter_have = false; }
}
static esp_err_t pe_start(pe_t *e) {
    memset(e, 0, sizeof(*e));
    pe_quiet_wifi(true);
    dc_calibrate();                 /* DC eats the 4-bit window: measured 30-43 ADC8 counts at 5 GHz / gain 60 -> < 0.5 (MANUAL gain only) */
    e->lsb = pc_level(&e->peak);
    e->ring = PC_BANK1;
    uint8_t m[8]; pc_map_window(m, e->lsb);
    pc_modem_start(0);
    pc_route(m);
    esp_err_t r = pc_open(40000000, PE_RING);
    if (!r) r = pc_receive(e->ring, PE_RING, true);
    if (r) { pc_close(); pc_unroute(); pc_modem_stop(); pe_quiet_wifi(false); e->ring = NULL; }
    e->t_start = esp_timer_get_time();
    return r;
}
/* Next block or NULL (timeout).  *gap = bytes skipped before it, *t16 = time of its first byte in 1/16 us. */
static const uint8_t *pe_next(pe_t *e, uint32_t *gap, int64_t *t16) {
    int64_t lim = esp_timer_get_time() + 100000;
    while ((uint32_t)(pc_rx.prod - e->cons) < PE_BLK) { ring_pump(); if (esp_timer_get_time() > lim) return NULL; }
    uint32_t lag = pc_rx.prod - e->cons; *gap = 0;
    if (lag > e->maxlag) e->maxlag = lag;
    if (lag > PE_RING - PE_BLK) {                       /* lapped: skip to the newest complete block */
        uint32_t skip = (lag / PE_BLK - 1) * PE_BLK;
        e->cons += skip; e->cons64 += skip; e->ri = (e->ri + skip) % PE_RING;
        *gap = skip; e->lost += skip; e->overruns++;
    }
    const uint8_t *x = e->ring + e->ri;
    *t16 = pc_rx.t_first * 16 + ((int64_t)e->cons64 - (int64_t)pc_rx.prod_first) * 2 / 5;   /* 40 bytes per us */
    e->cons += PE_BLK; e->cons64 += PE_BLK; e->ri = (e->ri + PE_BLK) % PE_RING; e->blocks++;
    return x;
}
/* After processing the block from pe_next: was it overwritten meanwhile? */
static void pe_done(pe_t *e) { if ((uint32_t)(pc_rx.prod - (e->cons - PE_BLK)) > PE_RING) e->late++; }
static void pe_stop(pe_t *e) {
    e->t_end = esp_timer_get_time();
    pc_close(); pc_unroute(); pc_modem_stop();
    pe_quiet_wifi(false);
    e->ring = NULL;
    pe_last = *e; pe_have = true;
}

/* ------------------------------------------------------------ commands */
static unsigned vfm_store_lines, vfm_heap_free, vfm_heap_block;   /* heap before the run's own buffers */
static unsigned vfm_ring_bytes, vfm_overruns;   /* PSTAT?: output ring size and frames it refused in the last run */
static void pc_stat(void) {
    char h[320];
    if (!pe_have) { reply("PSTAT none\n"); return; }
    const pe_t *e = &pe_last; double sec = (e->t_end - e->t_start) * 1e-6, tot = (double)e->cons64;
    snprintf(h, sizeof(h), "PSTAT blocks %" PRIu32 " bytes %" PRIu64 " lost %" PRIu64 " overruns %" PRIu32 " late %" PRIu32 " duty %.4f maxlag %" PRIu32
             " lsb %u peak %u sec %.2f rate %.0f cpb %.2f ring %u refused %u store %u heap %u %u\n", e->blocks, e->cons64, e->lost, e->overruns, e->late, tot > 0 ? 1.0 - (double)e->lost / tot : 0.0, e->maxlag,
             e->lsb, e->peak, sec, sec > 0 ? tot / sec : 0.0, e->blocks ? (double)e->work_cyc / ((double)e->blocks * PE_BLK) : 0.0, vfm_ring_bytes, vfm_overruns, vfm_store_lines, vfm_heap_free, vfm_heap_block);
    reply(h);
}
/* VFM on the gap-free PARLIO path.  "OK VFM" reports fin 20000000 (the bins have the 20 MS/s scale) and
 * words = PE_BLK (bytes per block at 40 MS/s); gap_in / lost_in are bytes (= 40 MS/s samples, 0 unless the ring
 * overran); one VFL or VFP frame per PFR blocks (0.82 ms) to keep the header overhead low; a full USB ring drops
 * the frame (counted as overrun) instead of pausing the receiver. */
#define PFR 4u
#define VFM_RING_RESERVE 8192u
/* VFMCOLOR: automatic colour line rate.  Colour every n-th line, n not a multiple of 3, 5 or 7, so that n and the
 * frame length (625 = 5^4, 525 = 3 * 5^2 * 7) are coprime and the coloured lines move by one line per frame (every
 * line gets colour within n frames).  The governor (below) follows the PARLIO ring backlog (CPU) and the dropped colour
 * records (USB budget). */
static unsigned vc_next_every(unsigned n, int dir) {
    do { n = dir > 0 ? n + 1 : n - 1; } while (n > 1 && (n % 3 == 0 || n % 5 == 0 || n % 7 == 0));
    return n;
}
#define VC_EVERY_MIN 2u
#define VC_EVERY_MAX 64u
static bool vfm_run_p8(vf_t *s) {
    if (!vf_init(s)) { reply("ERR vfm_args\n"); return false; }
    vc_t *vc = vc_cfg.nseg ? &vc_cfg : NULL; const bool cauto = vc && !vc->every;
    if (vc) {
        if (cauto) vc->every = 16;                      /* automatic: start moderate, the governor adapts within ~0.1 s */
        if (!vc_init(vc)) { reply("ERR vfm_args\n"); return false; }
    }
    const unsigned rec = s->rec, maxl = PFR * 6, crec = vc ? VC_REC + 2 * vc->nseg : 0;
    uint8_t *tab = dm_fast_alloc(256), *out = dm_fast_alloc(maxl * rec), *cout = vc ? dm_fast_alloc(maxl * crec) : NULL;
    int16_t *bins = dm_fast_alloc((VFP_KEEP + PE_BLK / 8 + 4) * sizeof(int16_t));
    vf_run_t *runs = heap_caps_malloc(384 * sizeof(vf_run_t), MALLOC_CAP_8BIT);
    /* packed whole fields: a store for the lines of one field (PAL 288, NTSC 242), sliced between blocks */
    const bool defer = (s->sel & (VF_SEL_PACKED | VF_SEL_FIELDS)) == (VF_SEL_PACKED | VF_SEL_FIELDS);
    vfm_heap_free = (unsigned)heap_caps_get_free_size(MALLOC_CAP_8BIT); vfm_heap_block = (unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT);
    /* without the store the ring takes a whole field of packed lines (37 kB) beside the frame headers and colour frames */
    bool ring = tab && out && bins && runs && (!vc || cout) && (defer ? ring_open_sz(16384) : ring_open_sz(65536) || ring_open_sz(32768) || ring_open_sz(16384));
    /* the line store: first the part of SRAM bank 1 the capture ring leaves free (the spectrum workspace sits above
     * it), then the heap */
    uint8_t *dq[VF_DQ_CHUNKS] = {0}; unsigned dql = 0, dqb = 0;
    if (ring && defer) {
        extern uint8_t _c5_spectrum_start[];
        const unsigned chunk = VF_DQ_PER * VF_DQ_STRIDE;
        for (uint8_t *p = PC_BANK1 + PE_RING; dqb < VF_DQ_CHUNKS && p + chunk <= _c5_spectrum_start; p += chunk) dq[dqb++] = p;
        dql = dqb * VF_DQ_PER;
        for (unsigned i = dqb; i < VF_DQ_CHUNKS && (dq[i] = heap_caps_malloc(chunk, MALLOC_CAP_8BIT)); i++) dql += VF_DQ_PER;
    }
    if (!ring) {
        free(tab); free(out); free(bins); free(runs); free(cout);
        char e[64]; snprintf(e, sizeof(e), "ERR vfm_memory %u\n", (unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_8BIT)); reply(e); return false;
    }
    memcpy(tab, vf_ptab, 256);
    s->tab = tab; s->bins = bins; s->runs = runs; s->maxruns = 384;
    memcpy(s->dq, dq, sizeof(dq)); s->dq_cap = dql; vfm_store_lines = dql;
    if (vc) { vc->out = cout; vc->max = maxl; vc->n = 0; s->vc = vc; }
    uint32_t c_drop_seen = 0; unsigned quiet = 0; int32_t w_ema = 0;
    static pe_t e;
    char h[160];
    pc_level_robust = true;
    esp_err_t pe_err = pe_start(&e);
    pc_level_robust = false;
    if (pe_err) { ring_close(); free(tab); free(out); free(bins); free(runs); free(cout); for (unsigned i = dqb; i < VF_DQ_CHUNKS; i++) free(dq[i]); s->dq_cap = 0; reply("ERR vfm_parlio\n"); return false; }
    if (vc) {   /* colour: 4 more fields in the OK line (nseg, every or 0 = automatic, step, colour budget); own 1/8 of the USB budget */
        vc->rate = s->rate_Bps / 8;
        snprintf(h, sizeof(h), "OK VFM %u %u %u %u %u %u %u %u %u %u %u %" PRIu32 "\n", s->fin, s->D, s->px, s->std_force, s->pol_force, s->sel, s->rate_Bps, PE_BLK,
                 vc->nseg, cauto ? 0 : vc->every, vc->step, vc->rate);
        s->rate_Bps -= vc->rate;
    } else snprintf(h, sizeof(h), "OK VFM %u %u %u %u %u %u %u %u\n", s->fin, s->D, s->px, s->std_force, s->pol_force, s->sel, s->rate_Bps, PE_BLK);
    reply(h);
    vfm_ring_bytes = st_ring_size;
    uint32_t seq = 0, overruns = 0, pend_gap = 0, idle = 0; unsigned fnl = 0, fb = 0; int64_t ft_us = 0;
    const char *why = "stop";
    int64_t last_progress = esp_timer_get_time(); unsigned last_tail = 0;
    for (;;) {
        uint32_t gap; int64_t t16;
        const uint8_t *x = pe_next(&e, &gap, &t16);
        if (!x) { why = "capture_error"; break; }
        uint32_t c1 = esp_cpu_get_cycle_count();
        if (!fb) ft_us = t16 / 16;
        pend_gap += gap;
        /* what the output ring can still take, less a reserve for headers and colour; an empty ring takes any field */
        const unsigned used = ring_used(), spare = st_ring_size - used;
        s->out_free = !used ? UINT32_MAX : spare > VFM_RING_RESERVE ? spare - VFM_RING_RESERVE : 0;
        fnl += vf_block_p8(s, x, PE_BLK, gap, t16, out + fnl * rec, maxl - fnl);
        pe_done(&e);
        fb++;
        for (;;) {
            /* deferred lines: slice while the receiver has no block waiting and the output has room for them */
            while (s->dq_r < s->dq_n && fnl < maxl && (uint32_t)(pc_rx.prod - e.cons) < PE_BLK &&
                   ring_used() + (fnl + 1) * rec + VFM_RING_RESERVE <= st_ring_size) fnl += vf_deferred(s, out + fnl * rec);
            if (fb < PFR && fnl + 6 <= maxl) break;
            if (fnl || ++idle >= 12) {        /* idle frames (nlines 0) keep the host informed while unlocked */
                unsigned bytes = fnl * rec;
                uint32_t crc = esp_rom_crc32_le(0, out, bytes);
                /* packed records travel as "VFP seq t_us nlines rec_bytes gap crc tip_khz blank_khz st px" */
                int hl = (s->sel & VF_SEL_PACKED)
                    ? snprintf(h, sizeof(h), "VFP %" PRIu32 " %" PRId64 " %u %u %" PRIu32 " %08" PRIx32 " %" PRId32 " %" PRId32 " %u %u\n", seq, ft_us, fnl, rec,
                               pend_gap, crc, vf_khz(s, s->tip16), vf_khz(s, s->blank16), vf_state(s), s->px)
                    : snprintf(h, sizeof(h), "VFL %" PRIu32 " %" PRId64 " %u %u %" PRIu32 " %08" PRIx32 " %" PRId32 " %" PRId32 " %u\n", seq, ft_us, fnl, s->px,
                               pend_gap, crc, vf_khz(s, s->tip16), vf_khz(s, s->blank16), vf_state(s));
                if (!ring_frame(h, hl, out, bytes)) overruns++;
                seq++; pend_gap = 0; idle = 0;
            }
            if (vc && vc->n) {                /* colour records of the same blocks (VFMCOLOR) */
                unsigned cb = vc->n * crec;
                uint32_t crc = esp_rom_crc32_le(0, cout, cb);
                /* same layout as VFL where it matters: payload = n * (8 + f[4]) bytes, CRC in field 6, one seq for both */
                int hl = snprintf(h, sizeof(h), "VFC %" PRIu32 " %" PRId64 " %u %u %u %08" PRIx32 " %u\n", seq, ft_us, vc->n, crec - 8, vc->every, crc, vc->step);
                if (!ring_frame(h, hl, cout, cb)) overruns++;
                seq++; vc->n = 0;
            }
            fnl = 0; fb = 0;
        }
        uint32_t wc = esp_cpu_get_cycle_count() - c1;
        if (cauto) {   /* colour line governor on the ring backlog after this block (the CPU keeps up <=> backlog ~0-1 block;
                        * interrupts add spikes; measured after the block, so ~1 block is normal): EMA (1/16) above 3 blocks, a backlog above 5 blocks or dropped colour records ->
                        * fewer colour lines; EMA below 1.5 blocks over 16 blocks -> more */
            uint32_t lag = pc_rx.prod - e.cons, dr = vc->drop_rate + vc->drop_full;
            w_ema += ((int32_t)lag - w_ema) / 16;
            if (lag > 5 * PE_BLK || dr != c_drop_seen || (++quiet >= 16 && w_ema > (int32_t)(PE_BLK * 3))) {
                if (vc->every < VC_EVERY_MAX) vc->every = vc_next_every(vc->every, 1);
                quiet = 0;
            } else if (quiet >= 16) {
                if (w_ema < (int32_t)(PE_BLK * 3 / 2) && vc->every > VC_EVERY_MIN) vc->every = vc_next_every(vc->every, -1);
                quiet = 0;
            }
            c_drop_seen = dr;
        }
        e.work_cyc += wc;
        char l[48]; if (burst_serial_poll_run_line(l, sizeof(l))) break;
        if (st_tail != last_tail || !ring_used()) { last_tail = st_tail; last_progress = esp_timer_get_time(); }
        if (esp_timer_get_time() - last_progress > 2000000) { why = "stalled"; break; }
    }
    pe_stop(&e);
    ring_close();
    vfm_overruns = overruns;
    memset(s->dq, 0, sizeof(s->dq)); s->dq_cap = s->dq_n = s->dq_r = 0;
    vf_last = *s; vf_have = true;
    if (vc) { vc_last = *vc; vc_last.out = NULL; vc_have = true; vf_last.vc = &vc_last; s->vc = NULL; }
    snprintf(h, sizeof(h), "END VFM %" PRIu32 " %" PRIu32 " %" PRIu64 " %" PRIu32 " %" PRIu32 " %" PRIu32 " %" PRIu32 " %s\n", seq, e.blocks, e.lost, overruns,
             s->lines, s->l_out, s->l_drop_rate, why);
    burst_serial_drain_stop();
    reply(h);
    free(tab); free(bins); free(runs); free(out); free(cout); for (unsigned i = dqb; i < VF_DQ_CHUNKS; i++) free(dq[i]);
    return true;
}

/* ------------------------------------------------------------ commands */
static bool parlio_command(char *line) {
    if (!strcmp(line, "PLEVEL?")) {
        unsigned pk, l = pc_level(&pk); char h[48]; snprintf(h, sizeof(h), "PLEVEL %u %u\n", l, pk); reply(h); return true;
    }
    if (!strcmp(line, "PSTAT?")) { pc_stat(); return true; }
    if (!strncmp(line, "VFM ", 4)) {
        unsigned div; int nn = 0; static vf_t vs;
        if (sscanf(line + 4, "%u%n", &div, &nn) != 1 || (div != 2 && div != 3) || !vf_parse(line + 4 + nn, &vs)) { reply("ERR vfm_args\n"); return true; }
        vfm_run_p8(&vs);
        return true;
    }
    return false;
}
