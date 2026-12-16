idf_component_register(
    SRCS "families/c5_c6_c61/receiver.c" "common/burst_serial.c" "common/spectrum.c" "common/spectrum_stats.c"
    PRIV_INCLUDE_DIRS "common" "targets/esp32c5" "families/c5_c6_c61"
    REQUIRES esp_phy esp_wifi nvs_flash esp_timer esp_driver_uart esp_driver_usb_serial_jtag
             esp_driver_parlio esp_driver_gpio esp-dsp)

# Keep the linker guard beside the backend whose SRAM aperture it protects.
target_link_options(${COMPONENT_LIB} INTERFACE
    "-T${CMAKE_CURRENT_LIST_DIR}/targets/esp32c5/sram_guard.ld")
