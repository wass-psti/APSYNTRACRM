#!/bin/bash
set -euo pipefail
cd /work
sha256sum -c sources.sha256
emcc --version
cmake --version | head -1
tar -xzf libheif-1.23.7.tar.gz
tar -xzf libde265-1.1.3.tar.gz
# libde265 1.1.3 no longer distributes the autotools build assumed by
# libheif's upstream script. Use its official CMake build and installed headers.
emcmake cmake -S libde265-1.1.3 -B de265-build \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/work/de265-install \
  -DBUILD_SHARED_LIBS=OFF -DENABLE_SIMD=OFF -DENABLE_SDL=OFF \
  -DENABLE_DECODER=OFF -DENABLE_ENCODER=OFF -DENABLE_SHERLOCK265=OFF
cmake --build de265-build --parallel 3
cmake --install de265-build
test -s /work/de265-install/lib/libde265.a
emcmake cmake -S libheif-1.23.7 -B heif-build \
  -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
  -DENABLE_MULTITHREADING_SUPPORT=OFF -DWITH_GDK_PIXBUF=OFF \
  -DWITH_EXAMPLES=OFF -DENABLE_PLUGIN_LOADING=OFF -DWITH_LIBDE265=ON \
  -DWITH_X265=OFF -DWITH_AOM_DECODER=OFF -DWITH_AOM_ENCODER=OFF \
  -DLIBDE265_INCLUDE_DIR=/work/de265-install/include \
  -DLIBDE265_LIBRARY=/work/de265-install/lib/libde265.a \
  '-DCMAKE_EXE_LINKER_FLAGS=-lembind'
cmake --build heif-build --parallel 3
cd heif-build
lib=libheif/libheif.a
test -s "$lib"
symbols=$("$EMSDK/upstream/bin/llvm-nm" "$lib" --format=just-symbols | grep '^heif_\|^de265_\|^aom_' | grep '[^:]$' | sed 's/^/_/' | paste -sd ',' -)
emcc -Wl,--whole-archive "$lib" -Wl,--no-whole-archive \
  -sEXPORTED_FUNCTIONS="$symbols,_free,_malloc,_memcpy" \
  -sMODULARIZE -sEXPORT_NAME=libheif -sWASM_ASYNC_COMPILATION=0 \
  -sALLOW_MEMORY_GROWTH -std=c++11 \
  /work/de265-install/lib/libde265.a -lembind \
  --post-js /work/libheif-1.23.7/post.js \
  -sWASM=0 -sDYNAMIC_EXECUTION=0 -sEXPORT_ES6 -O3 -o libheif.mjs
test -s libheif.mjs
sha256sum libheif.mjs
