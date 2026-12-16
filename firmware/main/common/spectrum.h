/* On-device spectrum protocol. Acquisition callbacks return normalized
 * IQ10 words (I in bits 0..9, Q in 10..19) in stable CPU-owned memory. */
#pragma once
#include <stdbool.h>
#include <stdint.h>
typedef bool (*spectrum_acquire_fn)(unsigned n, unsigned rate,
                                   const uint32_t **words, unsigned *elapsed_us);
bool spectrum_command(const char *line, unsigned frequency_mhz, spectrum_acquire_fn acquire);
typedef void (*spectrum_tune_fn)(unsigned mhz,int gain);
bool spectrum_sweep_command(const char *line,spectrum_acquire_fn acquire,spectrum_tune_fn tune);
