// Convolution and pooling for the digit network, as WebAssembly SIMD.
// Tensors are height x width x channels. Weights are packed in groups of 16
// output channels: [group][kernel y][kernel x][input channel][16].
// Build with tools/build.sh.
#include <wasm_simd128.h>

#define EXPORT __attribute__((visibility("default")))
#define GROUP 16

// "in" is in_w wide. The kernel starts at every one of out_h x out_w places.
EXPORT void conv(const float *in, int in_w, int in_c, int out_h, int out_w,
                 int k_h, int k_w, const float *weights, const float *bias,
                 int out_c, float *out, int relu) {
  const int group_size = k_h * k_w * in_c * GROUP;
  const v128_t zero = wasm_f32x4_splat(0);
  for (int y = 0; y < out_h; y++)
    for (int x = 0; x < out_w; x++) {
      const float *here = in + (y * in_w + x) * in_c;
      float *to = out + (y * out_w + x) * out_c;
      for (int g = 0; g < out_c / GROUP; g++) {
        const float *w = weights + g * group_size;
        const float *b = bias + g * GROUP;
        v128_t s0 = wasm_v128_load(b), s1 = wasm_v128_load(b + 4);
        v128_t s2 = wasm_v128_load(b + 8), s3 = wasm_v128_load(b + 12);
        for (int ky = 0; ky < k_h; ky++) {
          const float *row = here + ky * in_w * in_c;
          for (int i = 0; i < k_w * in_c; i++, w += GROUP) {
            if (row[i] == 0) continue; // more than half of them, after ReLU
            v128_t v = wasm_v128_load32_splat(row + i);
            s0 = wasm_f32x4_add(s0, wasm_f32x4_mul(v, wasm_v128_load(w)));
            s1 = wasm_f32x4_add(s1, wasm_f32x4_mul(v, wasm_v128_load(w + 4)));
            s2 = wasm_f32x4_add(s2, wasm_f32x4_mul(v, wasm_v128_load(w + 8)));
            s3 = wasm_f32x4_add(s3, wasm_f32x4_mul(v, wasm_v128_load(w + 12)));
          }
        }
        if (relu) {
          s0 = wasm_f32x4_pmax(s0, zero), s1 = wasm_f32x4_pmax(s1, zero);
          s2 = wasm_f32x4_pmax(s2, zero), s3 = wasm_f32x4_pmax(s3, zero);
        }
        float *t = to + g * GROUP;
        wasm_v128_store(t, s0), wasm_v128_store(t + 4, s1);
        wasm_v128_store(t + 8, s2), wasm_v128_store(t + 12, s3);
      }
    }
}

// Copy with a border of one zero pixel.
EXPORT void pad(const float *in, int h, int w, int c, float *out) {
  const int wide = (w + 2) * c;
  __builtin_memset(out, 0, wide * sizeof(float));
  __builtin_memset(out + (h + 1) * wide, 0, wide * sizeof(float));
  for (int y = 0; y < h; y++) {
    float *row = out + (y + 1) * wide;
    __builtin_memset(row, 0, c * sizeof(float));
    __builtin_memcpy(row + c, in + y * w * c, w * c * sizeof(float));
    __builtin_memset(row + (w + 1) * c, 0, c * sizeof(float));
  }
}

// Keep the largest of every 2x2 values.
EXPORT void pool(const float *in, int h, int w, int c, float *out) {
  for (int y = 0; y + 1 < h; y += 2)
    for (int x = 0; x + 1 < w; x += 2) {
      const float *a = in + (y * w + x) * c, *b = a + w * c;
      for (int i = 0; i < c; i += 4, out += 4) {
        v128_t top = wasm_f32x4_pmax(wasm_v128_load(a + i), wasm_v128_load(a + c + i));
        v128_t low = wasm_f32x4_pmax(wasm_v128_load(b + i), wasm_v128_load(b + c + i));
        wasm_v128_store(out, wasm_f32x4_pmax(top, low));
      }
    }
}
