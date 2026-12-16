#pragma once
#define SRAM_OWNER_REG 0x60095004u
#define IQ_WORDS 16380u
#define BURST_ID "C5SDR"
/* C5 ownership bit 1 covers an entire 128 KiB bank. */
SOC_RESERVE_MEMORY_REGION(0x40820000, 0x40840000, c5_rf_dump);

#include "tuning.h"
