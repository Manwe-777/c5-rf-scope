#pragma once
#include "esp_wifi.h"
extern void phy_set_chanfreq(unsigned mhz, unsigned mode);
extern void phy_set_rf_freq_offset(unsigned crystal, unsigned mhz, int offset);
extern unsigned char phy_param[];
extern void phy_change_channel(int mhz, int a, int b, int c);
/* How the PLL is programmed (ESPsoup, measured with a CW generator in 10 MHz steps):
 * above 3000 MHz the Wi-Fi driver path: esp_wifi_set_channel on a 5 GHz channel, then libphy
 * phy_change_channel(MHz), exact 4790-5990 MHz;
 * at 2.4 GHz band calibration on a real channel, then the exact PLL MHz, exact 2130-2730 MHz
 * (phy_param[49] is the crystal selector).
 * Neither path tunes below ~2.1 GHz. */
static void c5_set_chan(unsigned mhz, unsigned mode) {
    if (mhz > 3000) {
        (void)esp_wifi_set_channel(140, WIFI_SECOND_CHAN_NONE);
        phy_change_channel((int)mhz, 1, 0, 0);
        return;
    }
    phy_set_chanfreq(2412, mode);
    phy_set_rf_freq_offset(phy_param[49], mhz, 0);
}
