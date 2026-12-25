#!/bin/sh
# Rebuild app/ocr/net.wasm. Needs clang and wasm-ld.
cd "$(dirname "$0")/.." || exit 1
clang --target=wasm32 -O3 -msimd128 -mbulk-memory -nostdlib -fvisibility=hidden \
  -Wl,--no-entry -Wl,--export-dynamic -Wl,--import-memory -Wl,--strip-all \
  -o app/ocr/net.wasm tools/net.c
