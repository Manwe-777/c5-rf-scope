/* SPDX-License-Identifier: GPL-3.0-or-later
 * Copyright (C) 2026 ESPsoup contributors / Peter Holzhauser
 *
 * ESPsoup receive-only extensions for the ESP32-C5 burst receiver, reduced to what c5-rf-scope uses.
 * Receive only: nothing here enables the transmitter.
 *
 *   c5_engine.h  register-level capture engine (spectrum snapshots)
 *   c5_ring.h    output ring of the video stream
 *   c5_demod.h   on-device FM video demodulator
 *   dc_cal.h     hardware DC-offset calibration (port of the S31 dc.c)
 *   parlio_cap.h gap-free 40 MS/s 4+4-bit path via MODEM_DIAG -> PARLIO RX, and the video run
 */
#pragma once
#include "c5_engine.h"
#include "c5_ring.h"
#include "c5_demod.h"
#include "dc_cal.h"
#include "parlio_cap.h"

static bool opt_command(char *line) {
    return parlio_command(line) || demod_command(line);
}
