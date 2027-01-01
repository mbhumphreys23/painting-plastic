// The sums behind js/segment.js: matrix products, attention, norms. Numbers sit in rows, one row per spot in the picture.
#include <wasm_simd128.h>
#define V v128_t
#define LD wasm_v128_load
#define ST wasm_v128_store
#define ADD wasm_f32x4_add
#define SUB wasm_f32x4_sub
#define MUL wasm_f32x4_mul
#define ALL wasm_f32x4_splat
#ifdef __wasm_relaxed_simd__
#define MA(s, a, b) wasm_f32x4_relaxed_madd(a, b, s)
#else
#define MA(s, a, b) ADD(s, MUL(a, b))
#endif
#define API(n) __attribute__((export_name(#n))) n
typedef signed char i8;
extern unsigned char __heap_base; static unsigned char *top;
unsigned char *API(room)(int bytes) { unsigned char *p = top; top += (bytes + 31) & ~15; unsigned need = ((unsigned)top + 65535) >> 16, have = __builtin_wasm_memory_size(0); if (need > have && __builtin_wasm_memory_grow(0, need - have) == -1) return 0; return p; }
void API(reset)(unsigned char *to) { top = to ? to : (unsigned char *)(((unsigned)&__heap_base + 15) & ~15); }
unsigned char *API(mark)(void) { return top; }

// c[r][0..8] (+)= a[r][0..k] * p[0..k][0..8], four rows at a time
static inline void four(const float *a, int as, const float *p, int k, float *c, int cs, int more) {
  const float *a1 = a + as, *a2 = a1 + as, *a3 = a2 + as; float *c1 = c + cs, *c2 = c1 + cs, *c3 = c2 + cs; V r0, r1, r2, r3, s0, s1, s2, s3;
  if (more) { r0 = LD(c); s0 = LD(c + 4); r1 = LD(c1); s1 = LD(c1 + 4); r2 = LD(c2); s2 = LD(c2 + 4); r3 = LD(c3); s3 = LD(c3 + 4); } else r0 = r1 = r2 = r3 = s0 = s1 = s2 = s3 = ALL(0);
  for (int i = 0; i < k; i++, p += 8) { const V x = LD(p), y = LD(p + 4), b0 = wasm_v128_load32_splat(a + i), b1 = wasm_v128_load32_splat(a1 + i), b2 = wasm_v128_load32_splat(a2 + i), b3 = wasm_v128_load32_splat(a3 + i);
    r0 = MA(r0, x, b0); s0 = MA(s0, y, b0); r1 = MA(r1, x, b1); s1 = MA(s1, y, b1); r2 = MA(r2, x, b2); s2 = MA(s2, y, b2); r3 = MA(r3, x, b3); s3 = MA(s3, y, b3); }
  ST(c, r0); ST(c + 4, s0); ST(c1, r1); ST(c1 + 4, s1); ST(c2, r2); ST(c2 + 4, s2); ST(c3, r3); ST(c3 + 4, s3);
}
static inline void one(const float *a, const float *p, int k, float *c, int more) { V r = more ? LD(c) : ALL(0), s = more ? LD(c + 4) : ALL(0); for (int i = 0; i < k; i++, p += 8) { const V b = wasm_v128_load32_splat(a + i); r = MA(r, LD(p), b); s = MA(s, LD(p + 4), b); } ST(c, r); ST(c + 4, s); }
static void block(const float *a, int as, int n, const float *p, int k, float *c, int cs, int more) { int r = 0; for (; r + 4 <= n; r += 4) four(a + r * as, as, p, k, c + r * cs, cs, more); for (; r < n; r++) one(a + r * as, p, k, c + r * cs, more); }

/** out = x * w + b. w holds, for every eight outputs, eight scales, eight offsets and ci rows of eight one-byte weights. co is a multiple of eight, or is padded to one. */
void API(linear)(const unsigned char *w, const float *x, float *out, int n, int ci, int co, int xs, int os) {
  unsigned char *keep = top; const int cw = (co + 7) & ~7; float *p = (float *)room(ci * 32), *t = cw != os ? (float *)room(n * 32) : 0;
  for (int o = 0; o < cw; o += 8) {
    const V s0 = LD(w), s1 = LD(w + 16), b0 = LD(w + 32), b1 = LD(w + 48); const i8 *q = (const i8 *)w + 64; w += 64 + ci * 8;
    for (int i = 0; i < ci; i++, q += 8) { const V h = wasm_i16x8_load8x8(q); ST(p + i * 8, MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(h)), s0)); ST(p + i * 8 + 4, MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(h)), s1)); }
    const int last = t && o + 8 > os; float *c = last ? t : out + o; const int cs = last ? 8 : os;
    for (int f = 0; f < ci; f += 384) { const int k = ci - f < 384 ? ci - f : 384; block(x + f, xs, n, p + f * 8, k, c, cs, f); }
    for (int r = 0; r < n; r++) { float *q = c + r * cs; ST(q, ADD(LD(q), b0)); ST(q + 4, ADD(LD(q + 4), b1)); if (last) for (int i = o; i < co; i++) out[r * os + i] = q[i - o]; }
  }
  top = keep;
}
static inline V ex(V x) { // e^x, good to about seven digits
  x = wasm_f32x4_pmax(ALL(-87.f), wasm_f32x4_pmin(ALL(88.f), x)); const V n = wasm_f32x4_nearest(MUL(x, ALL(1.44269504f))); V r = SUB(x, MUL(n, ALL(.693359375f))); r = ADD(r, MUL(n, ALL(2.12194440e-4f)));
  V p = ALL(1.9875691500e-4f); p = MA(ALL(1.3981999507e-3f), p, r); p = MA(ALL(8.3334519073e-3f), p, r); p = MA(ALL(4.1665795894e-2f), p, r); p = MA(ALL(1.6666665459e-1f), p, r); p = MA(ALL(5.0000001201e-1f), p, r); p = MA(ALL(1.f), p, r); p = MA(ALL(1.f), p, r);
  return wasm_i32x4_add(p, wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(n), 23));
}
static inline float sum(V v) { return wasm_f32x4_extract_lane(v, 0) + wasm_f32x4_extract_lane(v, 1) + wasm_f32x4_extract_lane(v, 2) + wasm_f32x4_extract_lane(v, 3); }
static void soft(float *a, int n) { // n is a multiple of eight here; spots past the end hold a huge negative number
  V m = LD(a); for (int i = 4; i < n; i += 4) m = wasm_f32x4_pmax(m, LD(a + i)); float k = wasm_f32x4_extract_lane(m, 0); for (int i = 1; i < 4; i++) { float t[4]; ST(t, m); if (t[i] > k) k = t[i]; }
  const V h = ALL(k); V s = ALL(0); for (int i = 0; i < n; i += 4) { const V e = ex(SUB(LD(a + i), h)); ST(a + i, e); s = ADD(s, e); } const V f = ALL(1 / sum(s)); for (int i = 0; i < n; i += 4) ST(a + i, MUL(LD(a + i), f));
}
/** Every query row gathers from all value rows, by how well it matches their keys. Rows hold all heads side by side, d numbers each (a multiple of eight). */
void API(attend)(const float *q, const float *k, const float *v, float *out, int nq, int nk, int heads, int d) {
  unsigned char *keep = top; const int c = heads * d, nw = (nk + 7) & ~7, B = 32, L = 256; float *pk = (float *)room(nw * d * 4), *pv = (float *)room(nw * d * 4), *a = (float *)room(B * nw * 4), *t = (float *)room(B * d * 4); const float z = 1 / __builtin_sqrtf(d);
  for (int h = 0; h < heads; h++) {
    for (int j = 0; j < nw; j += 8) { float *p = pk + j * d; for (int i = 0; i < 8; i++) { const float *s = k + (j + i) * c + h * d; for (int e = 0; e < d; e++) p[e * 8 + i] = j + i < nk ? s[e] * z : 0; } }
    for (int f = 0; f < nw; f += L) { const int m = nw - f < L ? nw - f : L; for (int e = 0; e < d; e += 8) { float *p = pv + f * d + e * m; for (int j = 0; j < m; j++, p += 8) { if (f + j < nk) { const float *s = v + (f + j) * c + h * d + e; ST(p, LD(s)); ST(p + 4, LD(s + 4)); } else { ST(p, ALL(0)); ST(p + 4, ALL(0)); } } } }
    for (int r = 0; r < nq; r += B) { const int n = nq - r < B ? nq - r : B; const float *s = q + r * c + h * d;
      for (int j = 0; j < nw; j += 8) block(s, c, n, pk + j * d, d, a + j, nw, 0);
      for (int i = 0; i < n; i++) { for (int j = nk; j < nw; j++) a[i * nw + j] = -1e30f; soft(a + i * nw, nw); }
      for (int f = 0; f < nw; f += L) { const int m = nw - f < L ? nw - f : L; for (int e = 0; e < d; e += 8) block(a + f, nw, n, pv + f * d + e * m, m, t + e, d, f); }
      for (int i = 0; i < n; i++) __builtin_memcpy(out + (r + i) * c + h * d, t + i * d, d * 4); }
  }
  top = keep;
}
/** Evens out each row to mean 0 and spread 1, then scales and shifts it. `w` holds c scales, then c shifts. */
void API(norm)(const float *w, const float *x, float *out, int n, int c, float eps) {
  for (int r = 0; r < n; r++, x += c, out += c) { V s = ALL(0), t = s; for (int i = 0; i < c; i += 4) s = ADD(s, LD(x + i)); const V m = ALL(sum(s) / c); for (int i = 0; i < c; i += 4) { const V d = SUB(LD(x + i), m); t = MA(t, d, d); }
    const V f = ALL(1 / __builtin_sqrtf(sum(t) / c + eps)); for (int i = 0; i < c; i += 4) ST(out + i, MA(LD(w + c + i), MUL(SUB(LD(x + i), m), f), LD(w + i))); }
}
/** The same, over all rows at once. */
void API(even)(const float *w, float *x, int n, int c, float eps) {
  double s = 0, t = 0; for (int r = 0; r < n; r++) { V a = ALL(0); for (int i = 0; i < c; i += 4) a = ADD(a, LD(x + r * c + i)); s += sum(a); } const double m = s / n / c; const V mm = ALL(m); for (int r = 0; r < n; r++) { V a = ALL(0); for (int i = 0; i < c; i += 4) { const V d = SUB(LD(x + r * c + i), mm); a = MA(a, d, d); } t += sum(a); }
  const V f = ALL(1 / __builtin_sqrtf(t / n / c + eps)); for (int r = 0; r < n; r++) for (int i = 0; i < c; i += 4) ST(x + r * c + i, MA(LD(w + c + i), MUL(SUB(LD(x + r * c + i), mm), f), LD(w + i)));
}
/** x * Phi(x), the smooth on-off switch between layers. Phi comes from a fraction that is good to 1e-7. */
void API(gelu)(float *x, int n) {
  for (int i = 0; i < n; i += 4) { const V v = LD(x + i), y = MUL(wasm_f32x4_abs(v), ALL(.70710678f)), t = wasm_f32x4_div(ALL(1), MA(ALL(1), y, ALL(.3275911f))); V p = ALL(1.061405429f); p = MA(ALL(-1.453152027f), p, t); p = MA(ALL(1.421413741f), p, t); p = MA(ALL(-.284496736f), p, t); p = MA(ALL(.254829592f), p, t);
    const V c = MUL(MUL(MUL(p, t), ex(wasm_f32x4_neg(MUL(y, y)))), ALL(.5f)), lo = wasm_f32x4_lt(v, ALL(0)); ST(x + i, MUL(v, wasm_v128_bitselect(c, SUB(ALL(1), c), lo))); }
}
void API(add)(float *a, const float *b, int n) { for (int i = 0; i < n; i += 4) ST(a + i, ADD(LD(a + i), LD(b + i))); }
void API(sum2)(float *out, const float *a, const float *b, int n) { for (int i = 0; i < n; i += 4) ST(out + i, ADD(LD(a + i), LD(b + i))); }
/** Rows from `from` on of a w x h picture with c numbers a spot, each with its eight neighbors, zeros past the edge: what a 3x3 layer looks at. */
void API(around)(const float *x, float *out, int w, int h, int c, int from, int n) {
  for (int i = from; i < from + n; i++) { const int a = i % w, b = i / w; for (int v = -1; v < 2; v++) for (int u = -1; u < 2; u++, out += c) { if (a + u < 0 || a + u >= w || b + v < 0 || b + v >= h) __builtin_memset(out, 0, c * 4); else __builtin_memcpy(out, x + ((b + v) * w + a + u) * c, c * 4); } }
}
/** Each spot's 4c numbers become a square of four spots. */
void API(spread)(const float *x, float *out, int w, int h, int c) { for (int y = 0; y < h; y++) for (int a = 0; a < w; a++) for (int k = 0; k < 4; k++, x += c) __builtin_memcpy(out + ((y * 2 + (k >> 1)) * w * 2 + a * 2 + (k & 1)) * c, x, c * 4); }
/** out[m][i] = x[i] . y[m] : one picture for every row of y. */
void API(draw)(const float *x, const float *y, float *out, int n, int c, int m) { for (int k = 0; k < m; k++, y += c, out += n) for (int i = 0; i < n; i++) { V s = ALL(0); for (int j = 0; j < c; j += 4) s = MA(s, LD(x + i * c + j), LD(y + j)); out[i] = sum(s); } }
