// How paint behaves when light goes through it. Colors are worked out in 12 bands of light, not just red, green and blue,
// so a blue glaze over yellow comes out green, the way it does on the model. Kubelka-Munk theory gives each film's reflection and transmission.
const N = 12;
// Three smooth spectra that add up to white, and the weights that turn 12 bands back into linear sRGB (daylight, 1931 observer).
const UP = [
  [0.04957, 0.02506, 0, 0, 0, 0, 0, 0.26589, 0.98238, 1, 1, 1],
  [0, 0, 0.06361, 0.52869, 0.95337, 1, 1, 0.67595, 0.01762, 0, 0, 0],
  [0.95043, 0.97494, 0.93639, 0.47131, 0.04663, 0, 0, 0.05815, 0, 0, 0, 0]];
const DOWN = [
  [0.02945, 0.0469, -0.0318, -0.12104, -0.19088, -0.13316, 0.11714, 0.37847, 0.464, 0.31435, 0.10426, 0.0223],
  [-0.02683, -0.04941, 0.00333, 0.10955, 0.25242, 0.33901, 0.27905, 0.12289, 0.0047, -0.02516, -0.00919, -0.00037],
  [0.19776, 0.43416, 0.3597, 0.11278, 0.00259, -0.03312, -0.03618, -0.02293, -0.01006, -0.0033, -0.00099, -0.00041]];

export const toLinear = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const linearOf = (h) => [1, 3, 5].map((i) => toLinear(parseInt(h.slice(i, i + 2), 16)));
const bands = (c) => Array.from({ length: N }, (_, k) => Math.min(0.97, Math.max(0.0015, c[0] * UP[0][k] + c[1] * UP[1][k] + c[2] * UP[2][k])));

export const THICKEST = 4;
const STEPS = 96;
/**
 * A see-through paint as a table: for each thickness, what each band reflects by itself and what it lets through and back.
 * The bottle's color is what one normal coat (thickness 1) looks like over white. `body` is how much the film hides by scattering light.
 */
export function film(h, body = 0.035) {
  const over = 0.86, look = bands(linearOf(h)), own = new Float32Array((STEPS + 1) * N), thru = new Float32Array((STEPS + 1) * N);
  const layer = (K, S, d) => {
    if (d <= 0) return [0, 1];
    const a = 1 + K / S, b = Math.sqrt(a * a - 1), x = Math.min(300, b * S * d), sh = Math.sinh(x), ch = Math.cosh(x), q = a * sh + b * ch;
    return [sh / q, b / q];
  };
  for (let k = 0; k < N; k++) {
    const want = Math.min(look[k], over * 0.985);
    let lo = 1e-6, hi = 60;
    for (let i = 0; i < 50; i++) { const K = Math.sqrt(lo * hi), [r, t] = layer(K, body, 1); if (r + t * t * over / (1 - r * over) > want) lo = K; else hi = K; }
    const K = Math.sqrt(lo * hi);
    for (let i = 0; i <= STEPS; i++) { const [r, t] = layer(K, body, i / STEPS * THICKEST); own[i * N + k] = r; thru[i * N + k] = t * t; }
  }
  return { own, thru };
}
/** Lays a film `d` thick over the color at A[i..i+2] (linear light), in place. */
export function glaze(A, i, f, d) {
  const r = A[i], g = A[i + 1], b = A[i + 2], at = Math.min(STEPS - 0.001, Math.max(0, d / THICKEST * STEPS)), j = at | 0, t = at - j, p = j * N, q = p + N;
  const { own, thru } = f;
  let R = 0, G = 0, B = 0;
  for (let k = 0; k < N; k++) {
    const under = r * UP[0][k] + g * UP[1][k] + b * UP[2][k], o = own[p + k] + (own[q + k] - own[p + k]) * t, th = thru[p + k] + (thru[q + k] - thru[p + k]) * t;
    const v = o + th * under / (1 - o * under);
    R += v * DOWN[0][k]; G += v * DOWN[1][k]; B += v * DOWN[2][k];
  }
  A[i] = R > 0 ? R : 0; A[i + 1] = G > 0 ? G : 0; A[i + 2] = B > 0 ? B : 0;
}
