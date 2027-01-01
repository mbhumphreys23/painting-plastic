// Runs the two small networks in partfinder.bin: a U-shaped stack of 3x3-per-channel and 1x1 layers. All numbers are planar floats.
#include <wasm_simd128.h>
#define V v128_t
#define LD wasm_v128_load
#define ST wasm_v128_store
#define ADD wasm_f32x4_add
#define MUL wasm_f32x4_mul
#define MA(s, a, b) ADD(s, MUL(a, b))
extern unsigned char __heap_base; static float *top; static const float *W;
static float *get(int n) { float *p = top; top += (n + 7) & ~3; unsigned need = ((unsigned)top + 65535) >> 16, have = __builtin_wasm_memory_size(0); if (need > have) __builtin_wasm_memory_grow(0, need - have); return p; }
__attribute__((export_name("reset"))) void reset(void) { top = (float *)(((unsigned)&__heap_base + 15) & ~15); }
__attribute__((export_name("room"))) float *room(int n) { return get(n); }
// out = in mixed across channels, in blocks that stay in the cache. mode 0: set, 1: add relu(result), 2: add the result
static void mix(const float *in, float *out, int n, int ci, int co, int mode) {
  const float *k = W, *b = W + ci * co; W += ci * co + co; float t[512] __attribute__((aligned(16))); const V z = wasm_f32x4_splat(0);
  for (int s = 0; s < n; s += 512) { const int m = n - s < 512 ? n - s : 512, e = m & ~3;
    for (int o = 0; o < co; o++) { const float *ko = k + o * ci; float *q = out + (long)o * n + s; const V bo = wasm_f32x4_splat(b[o]); for (int i = 0; i < 512; i += 4) ST(t + i, bo);
      int c = 0; for (; c + 4 <= ci; c += 4) { const float *a0 = in + (long)c * n + s, *a1 = a0 + n, *a2 = a1 + n, *a3 = a2 + n; const V k0 = wasm_f32x4_splat(ko[c]), k1 = wasm_f32x4_splat(ko[c + 1]), k2 = wasm_f32x4_splat(ko[c + 2]), k3 = wasm_f32x4_splat(ko[c + 3]);
        int i = 0; for (; i < e; i += 4) ST(t + i, MA(MA(MA(MA(LD(t + i), LD(a0 + i), k0), LD(a1 + i), k1), LD(a2 + i), k2), LD(a3 + i), k3)); for (; i < m; i++) t[i] += a0[i] * ko[c] + a1[i] * ko[c + 1] + a2[i] * ko[c + 2] + a3[i] * ko[c + 3]; }
      for (; c < ci; c++) { const float *a = in + (long)c * n + s; for (int i = 0; i < m; i++) t[i] += a[i] * ko[c]; }
      int i = 0; if (!mode) for (; i < m; i++) q[i] = t[i]; else if (mode == 1) { for (; i < e; i += 4) ST(q + i, ADD(LD(q + i), wasm_f32x4_pmax(LD(t + i), z))); for (; i < m; i++) q[i] += t[i] > 0 ? t[i] : 0; } else { for (; i < e; i += 4) ST(q + i, ADD(LD(q + i), LD(t + i))); for (; i < m; i++) q[i] += t[i]; } } }
}
static void row3(const float *a, float *q, int w, int d, const float *k) { // one row of a 3-tap filter with zeros past the ends, added to q
  int x = 0; for (; x < d; x++) q[x] += a[x] * k[1] + (x + d < w ? a[x + d] * k[2] : 0); const V k0 = wasm_f32x4_splat(k[0]), k1 = wasm_f32x4_splat(k[1]), k2 = wasm_f32x4_splat(k[2]);
  for (; x + d + 4 <= w; x += 4) ST(q + x, MA(MA(MA(LD(q + x), LD(a + x - d), k0), LD(a + x), k1), LD(a + x + d), k2)); for (; x < w; x++) q[x] += (x >= d ? a[x - d] * k[0] : 0) + a[x] * k[1] + (x + d < w ? a[x + d] * k[2] : 0);
}
static void sep(float *x, float *t, int w, int h, int c, int d) {
  const int n = w * h; for (int o = 0; o < c; o++, W += 9) { const float *a = x + (long)o * n; float *q = t + (long)o * n; for (int i = 0; i < n; i++) q[i] = 0; for (int y = 0; y < h; y++) for (int r = -1; r < 2; r++) { const int v = y + r * d; if (v >= 0 && v < h) row3(a + v * w, q + y * w, w, d, W + (r + 1) * 3); } }
  mix(t, x, n, c, c, 1);
}
static void full(const float *in, float *out, int w, int h, int ci, int co, int relu) {
  const int n = w * h; const float *b = W + ci * co * 9; for (int o = 0; o < co; o++) { float *q = out + (long)o * n; for (int i = 0; i < n; i++) q[i] = b[o]; for (int c = 0; c < ci; c++, W += 9) { const float *a = in + (long)c * n; for (int y = 0; y < h; y++) for (int r = -1; r < 2; r++) { const int v = y + r; if (v >= 0 && v < h) row3(a + v * w, q + y * w, w, 1, W + (r + 1) * 3); } } if (relu) for (int i = 0; i < n; i++) if (q[i] < 0) q[i] = 0; }
  W += co;
}
static void fold(const float *in, float *out, int w, int h, int c) { const int a = w / 2, b = h / 2; for (int o = 0; o < c; o++) for (int y = 0; y < b; y++) for (int x = 0; x < a; x++) for (int k = 0; k < 4; k++) out[((long)(o * 4 + k) * b + y) * a + x] = in[((long)o * h + y * 2 + (k >> 1)) * w + x * 2 + (k & 1)]; }
static float *down(const float *in, int w, int h, int ci, int co) { float *t = get(ci * w * h), *q = get(co * (w / 2) * (h / 2)); fold(in, t, w, h, ci); mix(t, q, w / 2 * (h / 2), ci * 4, co, 0); top = q + ((co * (w / 2) * (h / 2) + 7) & ~3); return q; }
static void up(const float *in, float *out, int w, int h, int ci, int co) { // 1x1 layer, twice the size, added to out
  float *t = get(co * w * h); mix(in, t, w * h, ci, co, 0);
  for (int o = 0; o < co; o++) { const float *a = t + (long)o * w * h; float *q = out + (long)o * w * h * 4; for (int y = 0; y < h * 2; y++) { int y0 = (y - 1) >> 1, y1 = y0 + 1; const float f = y & 1 ? .25f : .75f; if (y0 < 0) y0 = 0; if (y1 >= h) y1 = h - 1; const float *p = a + y0 * w, *r = a + y1 * w; for (int x = 0; x < w * 2; x++, q++) { int x0 = (x - 1) >> 1, x1 = x0 + 1; const float g = x & 1 ? .25f : .75f; if (x0 < 0) x0 = 0; if (x1 >= w) x1 = w - 1; *q += (p[x0] * (1 - g) + p[x1] * g) * (1 - f) + (r[x0] * (1 - g) + r[x1] * g) * f; } } }
  top = t;
}
/** in: ci planes of w x h (a multiple of 16). c: 4 widths, then the dilations of each stage's layers, each list ended by 0. out: co planes. Returns the plane average of the deepest stage through the last weights, if any. */
__attribute__((export_name("run"))) float run(const float *wt, const float *in, float *out, int w, int h, int ci, int co, const int *c, int head) {
  float *keep = top; W = wt; w /= 2; h /= 2; const int *d = c + 4; float *x[4], *t = get(ci * 4 * w * h), *tmp; fold(in, t, w * 2, h * 2, ci); x[0] = get(c[0] * w * h); full(t, x[0], w, h, ci * 4, c[0], 1);
  int k = 0; for (;; k++) { tmp = get(c[k] * w * h); for (; *d; d++) sep(x[k], tmp, w, h, c[k], *d); d++; top = tmp; if (k == 3) break; x[k + 1] = down(x[k], w, h, c[k], c[k + 1]); w /= 2; h /= 2; }
  float q = 0; const float *deep = x[3]; const int dn = w * h; float mean[256]; if (head) for (int o = 0; o < c[3]; o++) { float s = 0; for (int i = 0; i < dn; i++) s += deep[(long)o * dn + i]; mean[o] = s / dn; }
  for (; k--;) { up(x[k + 1], x[k], w, h, c[k + 1], c[k]); w *= 2; h *= 2; tmp = get(c[k] * w * h); for (; *d; d++) sep(x[k], tmp, w, h, c[k], *d); d++; top = tmp; }
  t = get(co * 4 * w * h); full(x[0], t, w, h, c[0], co * 4, 0); for (int o = 0; o < co; o++) for (int y = 0; y < h; y++) for (int i = 0; i < w; i++) for (int j = 0; j < 4; j++) out[((long)o * h * 2 + y * 2 + (j >> 1)) * w * 2 + i * 2 + (j & 1)] = t[((long)(o * 4 + j) * h + y) * w + i];
  if (head) { // how good is the mask just drawn: the widest view, what lies inside and outside the mask, and how crisp it is
    const int n = w * h, a = c[0]; float *s = get(n), f[640], *g = f + c[3], in = 0, soft = 0, rim = 0; for (int o = 0; o < c[3]; o++) f[o] = mean[o];
    for (int i = 0; i < n; i++) { float m = 0; for (int j = 0; j < 4; j++) { float v = t[(long)j * n + i] * .25f + .5f; v = v < 0 ? 0 : v > 1 ? 1 : v; m += v; soft += v * (1 - v); } s[i] = m * .25f; in += s[i]; const int x = i % w, y = i / w; if (!x || !y || x == w - 1 || y == h - 1) rim += s[i]; }
    for (int o = 0; o < a; o++) { const float *p = x[0] + (long)o * n; float u = 0, v = 0; for (int i = 0; i < n; i++) { u += p[i] * s[i]; v += p[i]; } g[o] = u / (in + 1); g[a + o] = (v - u) / (n - in + 1); }
    g[2 * a] = in / n; g[2 * a + 1] = soft / n; g[2 * a + 2] = rim / (2 * w + 2 * h - 4); const int nf = c[3] + 2 * a + 3, hid = c[0]; const float *b = W + hid * nf, *e = b + hid; q = e[hid];
    for (int o = 0; o < hid; o++) { float u = b[o]; for (int i = 0; i < nf; i++) u += W[o * nf + i] * f[i]; if (u > 0) q += u * e[o]; } }
  top = keep; return q;
}
