/* ESP32-C5 receiver for c5-rf-scope: spectrum snapshots, panorama sweeps and FM video.
 * Reduced from the shared ESP32-C5/C6/C61 burst receiver of ESP-SDR / ESPsoup. */
#include <inttypes.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include "driver/usb_serial_jtag.h"
#include "esp_cpu.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_phy_cert_test.h"
#include "esp_rom_crc.h"
#include "esp_timer.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "heap_memory_layout.h"
#include "nvs_flash.h"
#include "soc/soc.h"
#include "riscv/rv_utils.h"
#include "hal/usb_serial_jtag_ll.h"

#include "chip.h"
#include "burst_serial.h"
#include "spectrum.h"
extern void phy_stop_tx_tone(unsigned);
extern void phy_pbus_workmode(void);
extern void phy_pbus_xpd_rx_on(unsigned);
extern void phy_pbus_xpd_tx_off(void);
extern void phy_set_rxclk_en(unsigned);
static unsigned frequency_mhz=2412;
static bool rx_ready;
static unsigned rx_channel_mode;
static int rx_analog_filter=-1;
#define RX_FILTER_REG 6u
extern unsigned phy_chip_i2c_readReg(unsigned,unsigned,unsigned);
extern void phy_i2c_writeReg(unsigned,unsigned,unsigned,unsigned);
/* RX-only analog capacitance. Preserve PHY calibration between snapshots,
 * across retunes; zero is the widest tested code, not bypass. */
static void rx_analog_apply(unsigned saved[2]) {
    for(unsigned j=0;j<2;j++) {
        saved[j]=phy_chip_i2c_readReg(0x67,1,RX_FILTER_REG+j);
        if(rx_analog_filter>=0)phy_i2c_writeReg(0x67,1,RX_FILTER_REG+j,(saved[j]&~63u)|(unsigned)rx_analog_filter);
    }
}
static void rx_analog_restore(const unsigned saved[2]) {
    if(rx_analog_filter>=0)for(unsigned j=0;j<2;j++)phy_i2c_writeReg(0x67,1,RX_FILTER_REG+j,saved[j]);
}

/* Required by the stock RF test archive; no shell is exposed. */
int cmd_parse(char *cmd,char *name,int *argc,char **argv) {
    (void)cmd;(void)name;(void)argc;(void)argv;return -1;
}
#define send_bytes burst_serial_send
static void reply(const char *s) { (void)send_bytes(s,strlen(s)); }
#include "burst_gain.h"
#include "rx_bandwidth.h"

static void prepare_rx(void) {
    if(rx_ready)return;
    c5_set_chan(frequency_mhz,rx_channel_mode);
    phy_stop_tx_tone(1);
    phy_pbus_workmode();
    phy_pbus_xpd_tx_off();
    phy_pbus_xpd_rx_on(1);
    phy_set_rxclk_en(1);
    gain_apply();
    rx_ready=true;
}

#include "c5_opt.h"        /* capture engine, video demodulator */
#include "c5_narrow_filter.h"
extern uint8_t _c5_spectrum_start[],_c5_spectrum_end[];
static uint8_t *narrow_workspace_backup;
int c5_spectrum_shift_khz;
static int16_t p4_sine[800];
static bool p4_sine_ready;
static size_t narrow_workspace_size(void) {
    return (uintptr_t)_c5_spectrum_end-(uintptr_t)_c5_spectrum_start;
}
static bool narrow_acquire(unsigned n,unsigned rate,const uint32_t **data,unsigned *elapsed) {
    const c5_filter_profile profile=c5_profile(rate);
    const unsigned need=(n-1)*profile.decimation+profile.count;
    // The big-capture engine temporarily writes the entire reserved dump bank.
    // Preserve the FFT workspace, then restore it above the valid IQ samples.
    if(!narrow_workspace_backup || n>2048 ||
       (uintptr_t)(DUMP_BUF+need)>(uintptr_t)_c5_spectrum_start)return false;
    prepare_rx();
    memcpy(narrow_workspace_backup,_c5_spectrum_start,narrow_workspace_size());
    uint32_t capture_us=0;
    const char *err=fast_capture(need,profile.divider,&capture_us);
    *elapsed=capture_us;
    memcpy(_c5_spectrum_start,narrow_workspace_backup,narrow_workspace_size());
    if(err){reply(err);return false;}
    c5_mix_iq(DUMP_BUF,need,(c5_spectrum_shift_khz/100)*(profile.divider==2?4:1),p4_sine);
    c5_filter_iq(DUMP_BUF,n,profile.decimation,profile.taps,profile.count);
    *data=DUMP_BUF;
    return true;
}

static bool spectrum_acquire(unsigned n, unsigned rate, const uint32_t **data, unsigned *elapsed) {
    if(rate>=6&&rate<=9)return narrow_acquire(n,rate,data,elapsed);
    if(!opt_acquire(n,rate,data,elapsed))return false;
    if(c5_spectrum_shift_khz)c5_mix_iq(DUMP_BUF,n,(c5_spectrum_shift_khz/100)*(rate==4?10:rate==5?20:(1<<rate)),p4_sine);
    return true;
}

static bool p4_sweep_primed;
static void p4_sweep_tune(unsigned mhz,int gain) {
    c5_spectrum_shift_khz=0;
    frequency_mhz=mhz;rx_channel_mode=rx_bandwidth_phy_mode(40);rx_analog_filter=rx_bandwidth_dcap(40);
    gain_mode=GAIN_HARDWARE;
    if(!p4_sweep_primed){rx_ready=false;prepare_rx();p4_sweep_primed=true;}
    // Stay in one band throughout a sweep. Preserve the calibrated tuning
    // path but avoid asking the Wi-Fi driver to reselect its same reference
    // channel on every hop. A new command always performs the full setup.
    else if(mhz>3000)phy_change_channel((int)mhz,1,0,0);
    else phy_set_rf_freq_offset(phy_param[49],mhz,0);
    // Full calibrated tune on each hop; do not carry an index across gain tables.
    unsigned maximum=gain_max();gain_mode=gain<0?GAIN_HARDWARE:GAIN_MANUAL;
    gain_code=gain<0?0:((unsigned)gain*maximum+50)/100;gain_apply();
    int64_t settled=esp_timer_get_time()+100;while(esp_timer_get_time()<settled){}
}

static void handle_command(char *line);

void app_main(void) {

    esp_log_level_set("*",ESP_LOG_NONE);
    esp_err_t e=nvs_flash_init();
    if(e==ESP_ERR_NVS_NO_FREE_PAGES||e==ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_ERROR_CHECK(nvs_flash_erase());e=nvs_flash_init();
    }
    ESP_ERROR_CHECK(e);
    usb_serial_jtag_driver_config_t usb={.tx_buffer_size=512,.rx_buffer_size=512};
    ESP_ERROR_CHECK(usb_serial_jtag_driver_install(&usb));
    ESP_ERROR_CHECK(esp_event_loop_create_default());
    wifi_init_config_t cfg=WIFI_INIT_CONFIG_DEFAULT();
    cfg.static_rx_buf_num=4;
    ESP_ERROR_CHECK(esp_wifi_init(&cfg));
    ESP_ERROR_CHECK(esp_wifi_set_storage(WIFI_STORAGE_RAM));
    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_NULL));
    ESP_ERROR_CHECK(esp_wifi_start());
    ESP_ERROR_CHECK(esp_wifi_set_ps(WIFI_PS_NONE));
    ESP_ERROR_CHECK(esp_wifi_set_promiscuous(true));
    ESP_ERROR_CHECK(esp_wifi_set_channel(1,WIFI_SECOND_CHAN_NONE));
    prepare_rx();
    esp_log_level_set("*",ESP_LOG_NONE);
    (void)usb_serial_jtag_wait_tx_done(pdMS_TO_TICKS(100));
    ESP_ERROR_CHECK(usb_serial_jtag_driver_uninstall());
    burst_serial_init();
    char line[128];int owner=-1;int64_t lease_deadline=0;
    for(;;) {
        if(esp_timer_get_time()>=lease_deadline)owner=-1;
        int status=burst_serial_poll_line(line,sizeof(line));
        if(!status){vTaskDelay(1);continue;}
        int port=burst_serial_port();
        if(owner>=0 && owner!=port){reply("ERR busy\n");continue;}
        if(status<0){reply("ERR command_length\n");continue;}
        owner=port;
        handle_command(line);
        if(!strcmp(line,"RELEASE"))owner=-1;
        lease_deadline=esp_timer_get_time()+5000000;
    }
}

/* P4CONFIGK <khz> <gain %|-1> <filter 11|20|40>: one atomic, receive-only configuration. The PLL tunes whole
 * MHz on its calibrated path; the kHz rest is mixed digitally in the spectrum. Gain is a normalized selector
 * across this band's calibrated table; no uncalibrated index is exposed. */
static bool config_command(const char *line) {
    unsigned p4mhz,p4filter,p4khz; int p4gain; char p4extra;
    if(sscanf(line,"P4CONFIGK %u %d %u %c",&p4khz,&p4gain,&p4filter,&p4extra)!=3)return false;
    p4mhz=(p4khz+500)/1000;
    if(!((p4khz>=2130000&&p4khz<=2730000)||(p4khz>=4790000&&p4khz<=5990000)) || p4khz%100 ||
       p4gain < -1 || p4gain > 100 || !(p4filter==11||p4filter==20||p4filter==40)) {
        reply("ERR p4_config\n");return true;
    }
    c5_spectrum_shift_khz=(int)p4khz-(int)p4mhz*1000;
    if(!p4_sine_ready){for(unsigned j=0;j<800;j++)p4_sine[j]=(int16_t)lrintf(32767*sinf(2*M_PI*j/800));p4_sine_ready=true;}
    frequency_mhz=p4mhz;
    rx_channel_mode=rx_bandwidth_phy_mode(p4filter);
    rx_analog_filter=rx_bandwidth_dcap(p4filter);
    gain_mode=GAIN_HARDWARE;rx_ready=false;prepare_rx();
    unsigned maximum=gain_max();
    gain_mode=p4gain<0?GAIN_HARDWARE:GAIN_MANUAL;
    gain_code=p4gain<0?0:((unsigned)p4gain*maximum+50)/100;gain_apply();
    char h[128];
    snprintf(h,sizeof(h),"P4CONFIGK %u %d %u %u %u %u %d\n",p4khz,p4gain,p4filter,gain_code,maximum,p4mhz,c5_spectrum_shift_khz);
    reply(h);return true;
}

static void handle_command(char *line) {
    p4_sweep_primed=false;
    if(spectrum_sweep_command(line,spectrum_acquire,p4_sweep_tune))return;
    if(!strncmp(line,"NSPEC ",6)) {
        const size_t bytes=narrow_workspace_size();
        narrow_workspace_backup=heap_caps_malloc(bytes,MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT);
        if(!narrow_workspace_backup){reply("ERR narrow_memory\n");return;}
        spectrum_command(line,frequency_mhz,spectrum_acquire);
        heap_caps_free(narrow_workspace_backup);narrow_workspace_backup=NULL;
        return;
    }
    if(config_command(line))return;
    if(opt_command(line))return;
    if(spectrum_command(line,frequency_mhz,spectrum_acquire))return;
    char extra;uint64_t nonce;
    if(!strcmp(line,"RELEASE"))reply("OK\n");
    else if(!strcmp(line,"TRANSPORT?")) {
        char h[64];snprintf(h,sizeof(h),"TRANSPORT %s %u\n",
            burst_serial_port()==BURST_SERIAL_UART?"UART":"USB",burst_serial_baud());
        reply(h);
    }
    else if(sscanf(line,"SYNC %" SCNu64 " %c",&nonce,&extra)==1) {
        char answer[48];snprintf(answer,sizeof(answer),"SYNC %" PRIu64 "\n",nonce);reply(answer);
    }
    else if(!strcmp(line,"CAPS"))reply("CAPS SPEC SPECN SPECSTAT UARTBAUD SERIALLEASE DEMODFM PARLIO VFMCOLOR VFMPACK DUALSERIAL\n");
    else if(!strcmp(line,"INFO")) {
        char h[64];snprintf(h,sizeof(h),BURST_ID " 6 burst %u p4=1\n",IQ_WORDS);reply(h);
    }
    else reply("ERR command\n");
}
