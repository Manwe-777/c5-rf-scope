/* Snapshot RX gain control. Codes are PHY gain indices, not dB.
 * Hardware AGC controls gain unless a manual index is selected.
 * AGCPWR_CTRL7 bits 8..14 hold the maximum calibrated low-table index.
 * The pinned PHY implementation populates this field when tuning. */
extern void force_rx_gain(unsigned,unsigned,unsigned);
#define BURST_GAIN_REG 0x600a702cu
typedef enum { GAIN_MANUAL, GAIN_HARDWARE } burst_gain_mode_t;
static burst_gain_mode_t gain_mode=GAIN_HARDWARE;
static unsigned gain_code=40;
static unsigned gain_max(void) {
    unsigned maximum=(REG_READ(BURST_GAIN_REG)>>8)&127u;
    return maximum<90u ? maximum : 0u; /* Never expose uncalibrated slots. */
}
static void gain_apply(void) {
    bool manual=gain_mode==GAIN_MANUAL;
    if(gain_code>gain_max())gain_code=gain_max();
    force_rx_gain(manual,gain_code,0);
}
