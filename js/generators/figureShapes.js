/**
 * figureShapes.js — figuras redibujadas (motor 3.1). Mismo formato que FIGURES
 * en figure.js: parts (zonas con cuerdas), back / front (piezas detrás y
 * delante), deco (líneas) y silhouette (contorno para auras y encaje).
 * Reglas del dibujo: contorno curvo con peso (vientre, muslo, cuello), cabeza
 * con cara legible, patas lejanas detrás, y ningún hueco menor de ~2 mm.
 */
import { ell, xform, polyCmds, smoothPoly, bone, unionOutline, flatten } from "./figureGeometry.js";

const W = "#fff", PI = Math.PI, TAU = PI * 2;

/* ---------- Utilidades ---------- */
// Curva suave por puntos. Un tercer valor 1 marca esquina ([x, y, 1]).
function spline(pts, closed) {
  const n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const tan = (i) => { const p = at(i); if (p[2]) return [0, 0]; const a = at(i - 1), b = at(i + 1); return [(b[0] - a[0]) / 6, (b[1] - a[1]) / 6]; };
  const out = [["M", pts[0][0], pts[0][1]]];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p = at(i), q = at(i + 1), t0 = tan(i), t1 = tan(i + 1);
    out.push(["C", p[0] + t0[0], p[1] + t0[1], q[0] - t1[0], q[1] - t1[1], q[0], q[1]]);
  }
  return closed ? [...out, ["Z"]] : out;
}
export const S = (pts) => spline(pts, true); // forma cerrada
export const L = (...pts) => spline(pts, false); // línea abierta
export const lines = (...ls) => ({ cmds: ls.flat(), fill: "none" });
export const dot = (x, y, r, ry) => ({ cmds: ell(x, y, r, ry), fill: W });
export const flipX = (cmds) => xform(cmds, 0, 0, 0, -1, 1);
export const both = (cmds) => [cmds, flipX(cmds)];
// Contorno simétrico a partir de la mitad derecha (de arriba abajo, x ≥ 0).
export const symS = (half) => S([...half, ...half.slice().reverse().filter(([x]) => Math.abs(x) > 1e-6).map(([x, y, k]) => [-x, y, k])]);
// Miembro con grosor variable y puntas redondas.
export function limb(pts, ws) {
  const n = pts.length - 1, P = [], N = Math.max(14, n * 4);
  for (let k = 0; k <= N; k++) {
    const t = (k / N) * n, i = Math.min(n - 1, Math.floor(t)), f = t - i;
    const g = (j) => pts[Math.max(0, Math.min(n, j))], cr = (c) => { const [a, b, d, e] = [g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c]]; return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f * f * f); };
    P.push([cr(0), cr(1), ws[i] + (ws[i + 1] - ws[i]) * f]);
  }
  const A = [], B = [];
  P.forEach(([x, y, w], k) => {
    const a = P[Math.max(0, k - 1)], b = P[Math.min(N, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d;
    if (k === 0) { B.push([x + (uy - ux) * w * 0.71, y - (ux + uy) * w * 0.71]); A.push([x - ux * w, y - uy * w], [x - (uy + ux) * w * 0.71, y + (ux - uy) * w * 0.71]); }
    A.push([x - uy * w, y + ux * w]); B.push([x + uy * w, y - ux * w]);
    if (k === N) { A.push([x + (ux - uy) * w * 0.71, y + (uy + ux) * w * 0.71], [x + ux * w, y + uy * w]); B.push([x + (ux + uy) * w * 0.71, y + (uy - ux) * w * 0.71]); }
  });
  return smoothPoly([...A, ...B.reverse()]);
}
export const U = (...shapes) => unionOutline(shapes, 420, 3);
// Contorno con lóbulos (copa, circunvoluciones): n lóbulos de altura amp.
export function lumpy(cmds, n, amp, phase = 0) {
  const r = flatten(cmds, (u, v) => [u, v])[0], len = [0];
  for (let i = 1; i < r.length; i++) len.push(len[i - 1] + Math.hypot(r[i].x - r[i - 1].x, r[i].y - r[i - 1].y));
  const T = len.at(-1), out = [], M = n * 6;
  const pt = (s) => { s = ((s % T) + T) % T; let i = 1; while (len[i] < s) i++; const f = (s - len[i - 1]) / (len[i] - len[i - 1] || 1); return [r[i - 1].x + (r[i].x - r[i - 1].x) * f, r[i - 1].y + (r[i].y - r[i - 1].y) * f]; };
  let area = 0; for (let i = 1; i < r.length; i++) area += r[i - 1].x * r[i].y - r[i].x * r[i - 1].y;
  const sg = area > 0 ? 1 : -1;
  for (let k = 0; k < M; k++) {
    const s = ((k + phase * 6) / M) * T, [x, y] = pt(s), a = pt(s - T / 400), b = pt(s + T / 400), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const h = amp * Math.sqrt(Math.abs(Math.sin((k / 6) * PI)));
    out.push([x + (sg * (b[1] - a[1]) / d) * h, y - (sg * (b[0] - a[0]) / d) * h, k % 6 === 0 ? 1 : 0]);
  }
  return S(out);
}
// Ojo sencillo con brillo.
export const eye = (x, y, r) => [dot(x, y, r), dot(x + r * 0.05, y, r * 0.55), dot(x + r * 0.25, y - r * 0.25, r * 0.2)];
// Pata de cuadrúpedo pesado: muslo, rodilla, tobillo y pie con base plana.
export const quadLeg = (x, y0, y1, w, lean = 0) => S([[x - w, y0], [x - w * 0.92 + lean * 0.4, y0 + (y1 - y0) * 0.45], [x - w * 0.66 + lean, y0 + (y1 - y0) * 0.78], [x - w * 0.8 + lean, y1 - 0.02], [x - w * 0.6 + lean, y1, 1],
  [x + w * 1.0 + lean, y1, 1], [x + w * 1.12 + lean, y1 - 0.05], [x + w * 0.72 + lean, y0 + (y1 - y0) * 0.76], [x + w * 0.98 + lean * 0.4, y0 + (y1 - y0) * 0.42], [x + w, y0]]);
export const toes = (x, y1, w, lean = 0) => lines(...[0.15, 0.6].map((k) => L([x + w * k + lean, y1 - 0.01], [x + w * (k + 0.06) + lean, y1 - 0.05], [x + w * (k + 0.24) + lean, y1 - 0.055])));
export const line = (c) => ({ cmds: c, tangle: null });
// Cara infantil: `kids` dice cómo se rellena (figure.js, kidsFace). "band" = cenefa por el
// borde y un adorno en la frente; "ring" = solo cenefa; "spots" = solo adorno en la frente; "cheek" = adorno en la mejilla; [arriba, abajo] = tangle entre esas alturas.
export const kidFace = (c, kids = "band") => ({ cmds: c, tangle: null, kids });
export const det = (c) => ({ cmds: c, tangle: "detail" });

/* ---------- Mar ---------- */
const KOI = limb([[0.42, -0.72], [0.36, -0.42], [0.12, -0.1], [-0.04, 0.22], [0.02, 0.5], [0.16, 0.7]], [0.2, 0.27, 0.29, 0.23, 0.14, 0.07]);
const KOI_TAIL = S([[0.1, 0.62, 1], [-0.02, 0.8], [-0.24, 0.94], [-0.42, 1.06, 1], [-0.12, 1.08], [0.14, 0.98], [0.24, 0.93, 1], [0.36, 1.02], [0.6, 1.06], [0.78, 0.96, 1], [0.52, 0.84], [0.34, 0.72], [0.22, 0.6, 1]]);
const KOI_FINS = [S([[0.58, -0.5, 1], [0.78, -0.48], [0.96, -0.3], [0.98, -0.08, 1], [0.78, -0.12], [0.58, -0.2], [0.46, -0.3, 1]]),
  S([[0.12, -0.52, 1], [-0.08, -0.62], [-0.32, -0.54], [-0.46, -0.36, 1], [-0.26, -0.32], [-0.08, -0.24], [-0.04, -0.18, 1]]),
  S([[0.2, 0.2, 1], [0.38, 0.28], [0.46, 0.48, 1], [0.3, 0.44], [0.16, 0.4, 1]]), S([[-0.24, 0.12, 1], [-0.42, 0.24], [-0.46, 0.46, 1], [-0.3, 0.4], [-0.17, 0.36, 1]])];
const KOI_DORSAL = S([[0.24, -0.34, 1], [0.26, -0.14], [0.14, 0.08], [0.04, 0.24, 1], [0.0, 0.06], [0.08, -0.14]]);

const SEAHORSE = U(limb([[0.02, -0.62], [-0.1, -0.44], [0.04, -0.14], [0.1, 0.14], [-0.02, 0.42], [-0.08, 0.66], [0.04, 0.86], [0.24, 0.84], [0.3, 0.68], [0.18, 0.62]], [0.17, 0.17, 0.27, 0.25, 0.16, 0.1, 0.075, 0.06, 0.048, 0.035]),
  ell(0.12, -0.68, 0.22, 0.18), limb([[0.2, -0.64], [0.4, -0.56], [0.56, -0.5]], [0.1, 0.06, 0.055]), ell(0.57, -0.495, 0.055, 0.085));
const SEAHORSE_CROWN = S([[-0.06, -0.8, 1], [-0.12, -1.0, 1], [0.01, -0.92, 1], [0.1, -1.08, 1], [0.16, -0.92, 1], [0.3, -0.97, 1], [0.24, -0.78, 1]]);
const SEAHORSE_FIN = S([[-0.12, -0.06, 1], [-0.36, -0.18], [-0.5, 0.02], [-0.46, 0.26], [-0.3, 0.36], [-0.1, 0.28, 1]]);



const JELLY_BELL = S([[-0.6, -0.1], [-0.6, -0.42], [-0.4, -0.76], [0, -0.92], [0.4, -0.76], [0.6, -0.42], [0.6, -0.1], [0.52, 0.0, 1], [0.4, 0.05], [0.31, -0.04, 1], [0.21, 0.06], [0.1, -0.02, 1], [0, 0.08], [-0.1, -0.02, 1], [-0.21, 0.06], [-0.31, -0.04, 1], [-0.4, 0.05], [-0.52, 0.0, 1]]);
const wave = (x, y0, y1, amp, ph, n = 9, cyc = 1.6) => Array.from({ length: n }, (_, k) => [x + amp * Math.sin(ph + (k / (n - 1)) * TAU * cyc) * (0.3 + (0.7 * k) / (n - 1)), y0 + ((y1 - y0) * k) / (n - 1)]);
const ramp = (n, a, b) => Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));
const JELLY_THIN = [[-0.46, 0.0], [-0.3, 2.2], [0.3, 0.9], [0.46, 3.1]].map(([x, ph], k) => limb(wave(x * 1.08, -0.02, [0.78, 0.98, 0.94, 0.72][k], 0.07, ph), ramp(9, 0.032, 0.018)));
const frill = (x, y0, y1, w, dir) => { const n = 6, a = [], b = []; for (let k = 0; k <= n; k++) { const t = k / n, y = y0 + (y1 - y0) * t, c = x + dir * 0.09 * Math.sin(t * 5.2), q = w * (1 - t * 0.65) * (k % 2 ? 1.25 : 0.75); a.push([c + q, y]); b.push([c - q, y + 0.03]); } return S([...a, [x + dir * 0.09 * Math.sin(5.4), y1 + 0.07], ...b.reverse()]); };
const JELLY_ARMS = [frill(-0.16, -0.04, 0.78, 0.1, 1), frill(0.14, -0.04, 0.88, 0.1, -1)];


/* ---------- Aves y mariposas ---------- */
const HUM_BODY = S([[-0.5, -0.56], [-0.42, -0.7], [-0.26, -0.72], [-0.12, -0.6], [-0.02, -0.4], [0.16, -0.18], [0.32, 0.1], [0.4, 0.36], [0.4, 0.5, 1], [0.24, 0.46], [0.0, 0.32], [-0.2, 0.1], [-0.32, -0.16], [-0.38, -0.38]]);
const HUM_BEAK = S([[-0.48, -0.65, 1], [-0.72, -0.66], [-1.02, -0.58, 1], [-0.74, -0.57], [-0.48, -0.52, 1]]);
const HUM_WINGS = [S([[-0.04, -0.4, 1], [0.06, -0.72], [0.36, -0.98], [0.78, -1.06, 1], [0.76, -0.9, 1], [0.72, -0.78, 1], [0.62, -0.66, 1], [0.54, -0.52, 1], [0.44, -0.4, 1], [0.34, -0.26, 1], [0.2, -0.12, 1]]),
  S([[0.2, -0.36, 1], [0.5, -0.56], [0.84, -0.6], [1.06, -0.5, 1], [0.94, -0.4, 1], [0.82, -0.28, 1], [0.66, -0.18, 1], [0.5, -0.08, 1], [0.26, -0.04, 1]])];
const HUM_TAIL = [S([[0.3, 0.38, 1], [0.38, 0.62], [0.34, 0.86], [0.44, 0.98], [0.52, 0.82], [0.5, 0.56], [0.42, 0.36, 1]]), S([[0.36, 0.34, 1], [0.54, 0.56], [0.68, 0.76], [0.82, 0.8], [0.78, 0.62], [0.6, 0.42], [0.44, 0.28, 1]])];

const FEATHER_SPINE = (t) => [-0.34 + 0.62 * t + 0.16 * Math.sin(t * PI), 0.7 - 1.66 * t];
const FEATHER = (() => {
  const side = (sg, notches) => { const out = []; for (let k = 0; k <= 16; k++) {
    const t = k / 16, p = FEATHER_SPINE(t), q = FEATHER_SPINE(Math.min(1, t + 0.01)), o = FEATHER_SPINE(Math.max(0, t - 0.01)), d = Math.hypot(q[0] - o[0], q[1] - o[1]);
    const w = 0.33 * Math.pow(Math.sin(PI * Math.pow(Math.min(1, t * 0.96 + 0.04), 0.8)), 0.75), nx = -(q[1] - o[1]) / d * sg, ny = (q[0] - o[0]) / d * sg;
    if (notches.includes(k)) { out.push([p[0] + nx * w + 0.02, p[1] + ny * w + 0.05, 1], [p[0] + nx * w * 0.42, p[1] + ny * w * 0.42 + 0.1, 1], [p[0] + nx * w * 1.0, p[1] + ny * w - 0.03, 1]); } else out.push([p[0] + nx * w, p[1] + ny * w]);
  } return out; };
  const a = side(1, [4, 9]), b = side(-1, [6]);
  return S([...a, ...b.reverse()]);
})();
const FEATHER_QUILL = limb([FEATHER_SPINE(0.12), FEATHER_SPINE(0), [-0.42, 0.92], [-0.46, 1.04]], [0.03, 0.032, 0.026, 0.016]);

// Pavo real: siete plumas anchas y una cabeza que se deja colorear (con once salían astillas).
const PEA_N = 7;
const PEA = Array.from({ length: PEA_N }, (_, k) => { const a = -PI / 2 + (k - (PEA_N - 1) / 2) * 0.4, len = 1.26, c = [0, 0.34];
  const f = S([[0.12, -0.05], [0.6, -0.17], [0.94, -0.25], [1.16, -0.18], [len, 0], [1.16, 0.18], [0.94, 0.25], [0.6, 0.17], [0.12, 0.05]]);
  const at = (r) => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
  return { f: xform(f, c[0], c[1], a), e1: xform(ell(0, 0, 0.17, 0.15), ...at(0.99), a), e2: xform(ell(0, 0, 0.085, 0.075), ...at(1.02), a) }; });
const PEA_ORDER = PEA.map((_, k) => k).sort((p, q) => Math.abs(q - 3) - Math.abs(p - 3));
const PEA_BODY = symS([[0, -0.4], [0.17, -0.35], [0.22, -0.2], [0.15, -0.03], [0.17, 0.12], [0.28, 0.3], [0.33, 0.52], [0.23, 0.76], [0, 0.84]]), PEA_FACE = ell(0, -0.2, 0.17, 0.15);
const PEA_CREST = [-0.42, 0, 0.42].map((a) => xform(S([[0, 0, 1], [0.02, -0.08], [0.07, -0.16], [0, -0.25], [-0.07, -0.16], [-0.02, -0.08]]), 0, -0.36, a));
const PEA_LEGS = both(S([[0.06, 0.78, 1], [0.06, 0.92], [0.04, 1.02], [0.22, 1.02], [0.16, 0.9], [0.16, 0.74, 1]]));

const LUNA_UP = S([[0.04, -0.34, 1], [0.18, -0.6], [0.48, -0.8], [0.84, -0.86], [1.02, -0.8], [0.94, -0.66], [0.9, -0.44], [0.82, -0.24], [0.56, -0.12], [0.28, -0.08], [0.05, -0.08, 1]]);
const LUNA_LOW = S([[0.05, -0.1, 1], [0.3, -0.08], [0.56, 0.0], [0.64, 0.18], [0.54, 0.36], [0.42, 0.52], [0.42, 0.72], [0.54, 0.9], [0.5, 1.04], [0.36, 1.02], [0.24, 0.82], [0.2, 0.56], [0.14, 0.34], [0.05, 0.2, 1]]);
const LUNA_ANT = S([[0.02, -0.46, 1], [0.08, -0.66], [0.22, -0.8], [0.36, -0.84, 1], [0.32, -0.66], [0.18, -0.52], [0.06, -0.44, 1]]);

/* ---------- Animales ---------- */
const SITCAT = symS([[0, -0.72], [0.12, -0.74, 1], [0.27, -0.99, 1], [0.345, -0.66], [0.36, -0.46], [0.28, -0.28], [0.2, -0.18], [0.24, 0.0], [0.34, 0.2], [0.46, 0.44], [0.5, 0.72], [0.44, 0.92], [0.3, 0.96], [0, 0.96]]);
const SITCAT_TAIL = limb([[0.36, 0.84], [0.66, 0.86], [0.84, 0.66], [0.82, 0.38], [0.92, 0.18]], [0.08, 0.095, 0.095, 0.09, 0.075]);
const SITCAT_LEGS = S([[-0.17, 0.1, 1], [-0.19, 0.44], [-0.18, 0.78], [-0.23, 0.9], [-0.14, 0.97], [-0.01, 0.95, 1], [0.01, 0.95, 1], [0.14, 0.97], [0.23, 0.9], [0.18, 0.78], [0.19, 0.44], [0.17, 0.1, 1], [0, 0.2]]);
const CAT_EYE = S([[0.07, -0.47, 1], [0.13, -0.545], [0.23, -0.55, 1], [0.21, -0.47], [0.13, -0.44]]);
const CAT_EAR_IN = S([[0.17, -0.74, 1], [0.255, -0.89, 1], [0.295, -0.68, 1]]);





/* ---------- Plantas y objetos ---------- */
const LEAF = symS([[0, -1.04, 1], [0.2, -0.86], [0.32, -0.66], [0.27, -0.56, 1], [0.48, -0.44], [0.57, -0.18], [0.49, -0.09, 1], [0.66, 0.05], [0.68, 0.3], [0.56, 0.38, 1], [0.54, 0.58], [0.3, 0.74], [0, 0.7, 1]]);
const LEAF_STEM = limb([[0, -0.74], [0, -0.2], [0.0, 0.6], [0.03, 0.86], [0.12, 1.06]], [0.006, 0.018, 0.028, 0.032, 0.045]);

const FLAKE = (() => { const arms = []; for (let k = 0; k < 6; k++) { const a = -PI / 2 + (k * PI) / 3, R = (r, off = 0) => [Math.cos(a) * r - Math.sin(a) * off, Math.sin(a) * r + Math.cos(a) * off];
  arms.push(bone([R(0), R(0.5), R(0.98)], [0.085, 0.08, 0.07], 6)); for (const [r, l] of [[0.44, 0.24], [0.68, 0.19]]) for (const m of [1, -1]) arms.push(bone([R(r, 0), R(r + l * 0.35, m * l * 0.55), R(r + l * 0.72, m * l * 1.1)], [0.062, 0.06, 0.055], 6)); }
  return U(...arms, polyCmds(Array.from({ length: 6 }, (_, k) => [Math.cos((k * PI) / 3) * 0.33, Math.sin((k * PI) / 3) * 0.33]))); })();
const FLAKE_CORE = S(Array.from({ length: 12 }, (_, k) => { const a = -PI / 2 + (k * PI) / 6, r = k % 2 ? 0.11 : 0.25; return [Math.cos(a) * r, Math.sin(a) * r, 1]; }));
const FLAKE_GEMS = Array.from({ length: 6 }, (_, k) => xform(S([[0, -0.07, 1], [0.035, 0, 1], [0, 0.07, 1], [-0.035, 0, 1]]), Math.sin((k * PI) / 3) * 0.86, -Math.cos((k * PI) / 3) * 0.86, (k * PI) / 3));

const CANDLE = S([[-0.3, -0.26, 1], [0.3, -0.26, 1], [0.3, 0.2], [0.3, 0.66, 1], [-0.3, 0.66, 1], [-0.3, 0.2]]);
const CANDLE_DRIP = S([[-0.32, -0.28], [-0.16, -0.35], [0.16, -0.35], [0.32, -0.28], [0.35, -0.02], [0.27, 0.05], [0.2, -0.06], [0.14, -0.12], [0.08, 0.1], [0.01, 0.2], [-0.06, 0.1], [-0.11, -0.1], [-0.17, -0.12], [-0.22, 0.0], [-0.3, 0.02], [-0.35, -0.08]]);
const CANDLE_FLAME = S([[0.03, -1.02, 1], [0.13, -0.84], [0.2, -0.66], [0.14, -0.5], [0, -0.44], [-0.14, -0.5], [-0.19, -0.66], [-0.08, -0.82]]);
const CANDLE_FLAME_IN = S([[0.0, -0.76, 1], [0.08, -0.64], [0.06, -0.53], [0, -0.5], [-0.07, -0.54], [-0.08, -0.64]]);
const holly = (x, y, rot, k) => { const o = []; const half = [[0, 0], [0.1, -0.06], [0.2, -0.16], [0.28, -0.09], [0.38, -0.17], [0.46, -0.08], [0.56, -0.12], [0.72, 0]]; half.forEach(([u, v], i) => o.push([u, v, i % 2 === 0 ? 1 : 0])); half.slice(1, -1).reverse().forEach(([u, v]) => o.push([u, -v, [0.2, 0.38, 0.56].includes(u) ? 1 : 0])); return xform(S(o), x, y, rot, k); };
const CANDLE_HOLLY = [holly(-0.1, 0.72, PI + 0.42, 1.0), holly(0.1, 0.72, -0.42, 1.0), holly(-0.06, 0.8, PI - 0.18, 1.12), holly(0.06, 0.8, 0.18, 1.12)];
const CANDLE_BERRIES = [ell(-0.12, 0.7, 0.1), ell(0.12, 0.7, 0.1), ell(0, 0.86, 0.1)];

const RIBBON = (y, ph, amp, w) => { const n = 11, p = Array.from({ length: n }, (_, k) => { const t = k / (n - 1); return [-1 + 2 * t, y + amp * Math.sin(ph + t * TAU * 1.1)]; }); return limb(p, p.map((_, k) => 0.02 + w * Math.pow(Math.sin((PI * k) / (n - 1)), 0.7))); };
const RIBBONS = [0, 1, 2, 3, 4].map((k) => xform(RIBBON(-0.72 + k * 0.36, 0.5 + k * 0.28, 0.2, 0.135), 0, 0, -0.5, [0.8, 1, 1.12, 1, 0.8][k], 1));


const POT = symS([[0, -0.44], [0.3, -0.44], [0.56, -0.3], [0.7, 0.0], [0.64, 0.34], [0.4, 0.58], [0, 0.62]]);
const POT_SPOUT = S([[0.6, 0.2, 1], [0.8, 0.1], [0.88, -0.14], [0.96, -0.4], [1.12, -0.54, 1], [0.92, -0.58, 1], [0.76, -0.44], [0.68, -0.2], [0.58, -0.14, 1]]);
const POT_HANDLE = S([[-0.58, -0.26, 1], [-0.8, -0.42], [-1.04, -0.3], [-1.08, 0.02], [-0.92, 0.28], [-0.62, 0.36, 1], [-0.64, 0.24, 1], [-0.82, 0.16], [-0.94, 0.0], [-0.92, -0.2], [-0.8, -0.28], [-0.64, -0.14, 1]]);
const POT_LID = symS([[0, -0.72], [0.22, -0.66], [0.36, -0.48], [0.4, -0.41, 1], [0, -0.4]]);
const POT_FOOT = symS([[0, 0.56], [0.34, 0.56, 1], [0.4, 0.68], [0.48, 0.74, 1], [0, 0.75]]);

/* ---------- Dinosaurios ---------- */
// Cada cuadrúpedo: tronco, cuello y cola en un contorno; patas cercanas unidas
// al cuerpo y patas lejanas detrás.







/* ---------- Biología ---------- */

const MITO = S([[-0.95, 0], [-0.86, -0.34], [-0.56, -0.52], [0, -0.56], [0.56, -0.52], [0.86, -0.34], [0.95, 0], [0.86, 0.34], [0.56, 0.52], [0, 0.56], [-0.56, 0.52], [-0.86, 0.34]]);
const MITO_IN = (() => { // matriz: contorno interior con crestas alternas
  const top = [], bot = [], f = (x, y, m, d) => [[x - 0.095, y], [x - 0.058, y + m * 0.07], [x - 0.055, y + m * d * 0.5], [x - 0.05, y + m * d * 0.88], [x, y + m * d], [x + 0.05, y + m * d * 0.88], [x + 0.055, y + m * d * 0.5], [x + 0.058, y + m * 0.07], [x + 0.095, y]];
  for (const x of [-0.42, -0.06, 0.3]) top.push(...f(x, -0.42, 1, 0.54)); top.push([0.58, -0.4]);
  for (const x of [0.48, 0.12, -0.24, -0.58]) bot.push(...f(x, 0.42, -1, x === -0.58 ? 0.42 : 0.54));
  return S([[-0.62, -0.38], ...top, [0.76, -0.24], [0.83, 0], [0.76, 0.24], [0.64, 0.38], ...bot, [-0.74, 0.28], [-0.83, 0], [-0.76, -0.24]]); })();


const HEART_ORG = S([[-0.52, -0.22], [-0.38, -0.42], [-0.1, -0.44], [0.16, -0.4], [0.44, -0.36], [0.62, -0.14], [0.64, 0.18], [0.52, 0.5], [0.36, 0.78], [0.18, 0.9], [-0.04, 0.8], [-0.3, 0.54], [-0.52, 0.2]]);
const HEART_AORTA = S([[-0.12, -0.38, 1], [-0.18, -0.62], [-0.04, -0.86], [0.2, -0.92], [0.42, -0.8], [0.5, -0.56], [0.48, -0.32, 1], [0.32, -0.32, 1], [0.32, -0.54], [0.24, -0.68], [0.12, -0.68], [0.06, -0.56], [0.1, -0.36, 1]]);
const HEART_BR = [[0.0, -0.8, -0.28], [0.17, -0.86, 0.02], [0.33, -0.82, 0.3]].map(([x, y, r]) => xform(S([[-0.05, 0.06, 1], [-0.05, -0.18, 1], [0.05, -0.18, 1], [0.05, 0.06, 1]]), x, y, r));
const HEART_CAVA = S([[-0.46, -0.24, 1], [-0.44, -0.6], [-0.46, -0.9, 1], [-0.28, -0.9, 1], [-0.27, -0.6], [-0.22, -0.3, 1]]);
const HEART_PULM = S([[0.02, -0.3, 1], [0.1, -0.52], [0.34, -0.56], [0.6, -0.62], [0.82, -0.68, 1], [0.86, -0.52, 1], [0.62, -0.44], [0.4, -0.38], [0.28, -0.26], [0.26, -0.14, 1]]);
const HEART_ATRIUM = S([[0.4, -0.34], [0.6, -0.38], [0.72, -0.24], [0.68, -0.08], [0.5, -0.12]]);


const CHROM = [limb([[-0.44, -0.86], [-0.32, -0.44], [-0.07, -0.06], [-0.34, 0.4], [-0.46, 0.84]], [0.15, 0.16, 0.12, 0.16, 0.15]), limb([[0.44, -0.86], [0.32, -0.44], [0.07, -0.06], [0.34, 0.4], [0.46, 0.84]], [0.15, 0.16, 0.12, 0.16, 0.15])];

const TARDI = S([[-0.94, -0.12], [-0.84, -0.32], [-0.62, -0.4], [-0.5, -0.36, 1], [-0.34, -0.52], [-0.12, -0.46, 1], [0.08, -0.56], [0.3, -0.44, 1], [0.5, -0.48], [0.66, -0.34, 1], [0.86, -0.24], [0.94, 0.04], [0.82, 0.28], [0.4, 0.36], [-0.2, 0.36], [-0.62, 0.28], [-0.88, 0.1]]);
const tleg = (x, y, r) => xform(S([[-0.13, -0.12, 1], [-0.14, 0.1], [-0.1, 0.26], [0, 0.3], [0.1, 0.26], [0.14, 0.1], [0.13, -0.12, 1]]), x, y, r);
const TARDI_LEGS = [[-0.56, 0.32, 0.18], [-0.14, 0.38, 0.06], [0.28, 0.38, -0.06], [0.74, 0.26, -0.42]];

const DIATOM_CELLS = (n, r, rx, ry) => Array.from({ length: n }, (_, k) => { const a = (k * TAU) / n; return xform(ell(0, 0, rx, ry), Math.cos(a) * r, Math.sin(a) * r, a); });

/* ---------- Críptidos ---------- */
const antlerHalf = (m) => U(limb([[0.1 * m, -0.8], [0.26 * m, -0.92], [0.46 * m, -1.0], [0.6 * m, -1.2], [0.62 * m, -1.4]], [0.05, 0.048, 0.044, 0.036, 0.014]), limb([[0.26 * m, -0.92], [0.26 * m, -1.1], [0.2 * m, -1.26]], [0.042, 0.034, 0.014]), limb([[0.46 * m, -1.0], [0.42 * m, -1.18], [0.4 * m, -1.36]], [0.042, 0.034, 0.014]), limb([[0.5 * m, -1.02], [0.7 * m, -1.02], [0.84 * m, -1.12]], [0.042, 0.032, 0.014]));
/* ---------- Kawaii (infantil) ----------
   Pocas formas y redondas: cabeza grande, cuerpo pequeño, ojos bajos y
   separados, mofletes y sonrisa mínima. Zonas amplias para manos pequeñas. */
export const face = (x, y, k = 1, { gap = 0.27, mouth = "smile" } = {}) => {
  const e = [-1, 1].flatMap((m) => [dot(x + m * gap * k, y, 0.062 * k, 0.08 * k), dot(x + m * gap * k + 0.014 * k, y - 0.028 * k, 0.03 * k), dot(x + m * (gap + 0.13) * k, y + 0.12 * k, 0.07 * k, 0.042 * k)]);
  const my = y + 0.07 * k, w = 0.065 * k;
  const mo = mouth === "cat" ? lines(L([x - w * 1.5, my], [x - w * 0.75, my + w * 0.8], [x, my, 1], [x + w * 0.75, my + w * 0.8], [x + w * 1.5, my])) : mouth ? lines(L([x - w, my], [x, my + w * 0.85], [x + w, my])) : null;
  return mo ? [...e, mo] : e;
};
export const kHead = (y = -0.3, rx = 0.72, ry = 0.56) => S([[0, -1], [0.52, -0.88], [0.89, -0.5], [1, 0.02], [0.88, 0.52], [0.52, 0.88], [0, 1], [-0.52, 0.88], [-0.88, 0.52], [-1, 0.02], [-0.89, -0.5], [-0.52, -0.88]].map(([u, v]) => [u * rx, y + v * ry]));
export const kBody = symS([[0, 0.1], [0.28, 0.16], [0.42, 0.44], [0.44, 0.72], [0.34, 0.92], [0, 0.96]]);
export const kFeet = both(ell(0.22, 0.88, 0.17, 0.11));
export const kEar = (pts) => both(S(pts));
const KCAT_EARS = kEar([[0.18, -0.74, 1], [0.38, -0.98], [0.54, -1.02], [0.63, -0.9], [0.66, -0.5, 1]]), KCAT_EARS_IN = kEar([[0.36, -0.75, 1], [0.5, -0.89], [0.57, -0.62, 1]]);
const KCAT_TAIL = limb([[0.36, 0.8], [0.66, 0.78], [0.76, 0.52], [0.68, 0.32]], [0.1, 0.1, 0.1, 0.09]);
const KBEAR_EARS = both(ell(0.52, -0.74, 0.21)), KBEAR_EARS_IN = both(ell(0.53, -0.75, 0.1));
const KBUN_EARS = kEar([[0.08, -0.66, 1], [0.06, -0.98], [0.18, -1.28], [0.34, -1.32], [0.44, -1.14], [0.42, -0.84], [0.4, -0.58, 1]]), KBUN_EARS_IN = kEar([[0.17, -0.82], [0.17, -1.02], [0.26, -1.18], [0.34, -1.1], [0.32, -0.88], [0.26, -0.78]]);
const KFOX_HEAD = symS([[0, -0.82], [0.4, -0.78], [0.7, -0.5], [0.86, -0.1], [0.6, 0.1], [0.3, 0.22], [0, 0.28]]);
const KFOX_EARS = kEar([[0.16, -0.76, 1], [0.44, -1.1], [0.62, -1.18], [0.7, -1.04], [0.72, -0.46, 1]]), KFOX_EARS_IN = kEar([[0.4, -0.84, 1], [0.58, -1.02], [0.6, -0.68, 1]]);
const KFOX_CHEEK = both(S([[0.0, 0.28, 1], [0.0, -0.02, 1], [0.12, -0.2], [0.36, -0.28], [0.64, -0.24], [0.86, -0.1], [0.6, 0.1], [0.3, 0.22]]));
const KFOX_TAIL = S([[0.34, 0.86, 1], [0.62, 0.92], [0.92, 0.76], [1.02, 0.44], [0.86, 0.14, 1], [0.66, 0.3], [0.56, 0.52], [0.38, 0.62, 1]]), KFOX_TIP = S([[1.02, 0.46, 1], [0.98, 0.28], [0.86, 0.14, 1], [0.7, 0.26], [0.61, 0.42, 1], [0.74, 0.38], [0.8, 0.5, 1], [0.9, 0.4]]);
const KPENG = symS([[0, -0.92], [0.42, -0.84], [0.68, -0.5], [0.74, 0.0], [0.72, 0.46], [0.5, 0.82], [0, 0.9]]);
const KPENG_FRONT = symS([[0, -0.52, 1], [0.16, -0.66], [0.42, -0.62], [0.56, -0.36], [0.54, -0.06], [0.58, 0.3], [0.46, 0.64], [0, 0.78]]);
const KPENG_WING = both(S([[0.68, -0.14, 1], [0.86, 0.04], [0.98, 0.3], [0.92, 0.44], [0.78, 0.38], [0.7, 0.24, 1]])), KPENG_FEET = both(ell(0.27, 0.89, 0.2, 0.1));
const KOWL = symS([[0, -0.78], [0.3, -0.84], [0.62, -1.0, 1], [0.7, -0.62], [0.78, -0.2], [0.8, 0.3], [0.58, 0.76], [0, 0.88]]);
const KOWL_FACE = both(ell(0.28, -0.32, 0.31, 0.31)), KOWL_WING = both(S([[0.72, -0.08, 1], [0.92, 0.2], [0.88, 0.54], [0.66, 0.66, 1], [0.54, 0.36], [0.6, 0.06]]));
const KOWL_FEET = both(S([[0.08, 0.84], [0.06, 0.94], [0.13, 0.99], [0.2, 0.93, 1], [0.27, 0.99], [0.34, 0.94], [0.32, 0.84]])), KOWL_BELLY = symS([[0, 0.06], [0.3, 0.16], [0.44, 0.44], [0.32, 0.7], [0, 0.78]]);
const KELE_HEAD = kHead(-0.26, 0.56, 0.5), KELE_EARS = kEar([[0.38, -0.62, 1], [0.66, -0.84], [0.98, -0.72], [1.1, -0.36], [0.98, 0.02], [0.72, 0.14], [0.46, 0.02, 1]]), KELE_EARS_IN = kEar([[0.6, -0.54], [0.78, -0.64], [0.94, -0.52], [0.98, -0.28], [0.88, -0.06], [0.7, -0.04], [0.6, -0.24]]);
const KELE_TRUNK = limb([[0, -0.1], [0.0, 0.16], [0.06, 0.38], [0.24, 0.46], [0.36, 0.34]], [0.14, 0.13, 0.115, 0.1, 0.09]);
const KWHALE = S([[-0.94, 0.06], [-0.84, -0.36], [-0.46, -0.64], [0.02, -0.62], [0.38, -0.36], [0.62, -0.08], [0.78, -0.18], [0.84, -0.4, 1], [1.0, -0.36, 1], [1.0, 0.02], [0.8, 0.34], [0.4, 0.54], [-0.3, 0.58], [-0.76, 0.44]]);
const KWHALE_FLUKE = S([[0.9, -0.32, 1], [0.7, -0.4], [0.56, -0.62], [0.62, -0.78], [0.78, -0.76], [0.92, -0.62, 1], [1.06, -0.76], [1.22, -0.76], [1.26, -0.6], [1.12, -0.4], [0.96, -0.32, 1]]);
const KWHALE_BELLY = S([[-0.91, 0.2, 1], [-0.6, 0.3], [-0.2, 0.3], [0.2, 0.36], [0.6, 0.45, 1], [0.3, 0.56], [-0.3, 0.58], [-0.74, 0.45]]), KWHALE_FIN = S([[0.02, 0.18, 1], [0.24, 0.26], [0.4, 0.46], [0.36, 0.66], [0.18, 0.62], [0.02, 0.46], [-0.1, 0.26, 1]]);
const KWHALE_DROPS = [S([[-0.46, -0.76, 1], [-0.5, -0.96], [-0.64, -1.06], [-0.76, -0.94], [-0.66, -0.82]]), S([[-0.38, -0.76, 1], [-0.34, -0.96], [-0.2, -1.06], [-0.08, -0.94], [-0.18, -0.82]])];
const KFISH = S([[-0.9, 0.04], [-0.78, -0.34], [-0.42, -0.58], [0.04, -0.56], [0.38, -0.3], [0.56, -0.08], [0.56, 0.14], [0.38, 0.36], [0.04, 0.6], [-0.42, 0.62], [-0.78, 0.4]]);
const KFISH_TAIL = S([[0.5, -0.06, 1], [0.66, -0.36], [0.92, -0.46], [1.06, -0.28], [0.96, 0.03, 1], [1.06, 0.34], [0.92, 0.52], [0.66, 0.42], [0.5, 0.12, 1]]), KFISH_TOP = S([[-0.46, -0.52, 1], [-0.38, -0.78], [-0.12, -0.86], [0.12, -0.7], [0.16, -0.46, 1]]);
const KFISH_BOT = S([[-0.2, 0.58, 1], [-0.14, 0.78], [0.04, 0.82], [0.18, 0.66], [0.14, 0.5, 1]]), KFISH_FIN = S([[0.0, -0.02, 1], [0.2, -0.08], [0.32, 0.06], [0.22, 0.22], [0.02, 0.18, 1]]), KFISH_BUB = [ell(-1.0, -0.44, 0.08), ell(-1.1, -0.68, 0.055)];
const KTUR_SHELL = S([[-0.34, 0.42, 1], [-0.36, 0.02], [-0.14, -0.4], [0.3, -0.56], [0.74, -0.38], [0.96, 0.02], [0.96, 0.42, 1], [0.3, 0.5]]), KTUR_RIM = S([[-0.42, 0.38], [-0.3, 0.32], [0.3, 0.4], [0.92, 0.32], [1.04, 0.38], [0.98, 0.52], [0.3, 0.6], [-0.36, 0.52]]);
const KTUR_HEAD = ell(-0.62, -0.02, 0.42, 0.4), KTUR_LEGS = [[-0.12, 0.16], [0.7, 0.16]].map(([x]) => S([[x - 0.16, 0.46, 1], [x - 0.18, 0.74], [x - 0.12, 0.84], [x + 0.12, 0.84], [x + 0.18, 0.74], [x + 0.16, 0.46, 1]])), KTUR_TAIL = S([[0.96, 0.4, 1], [1.12, 0.42], [1.22, 0.54, 1], [1.02, 0.54, 1]]), KTUR_NECK = S([[-0.6, 0.24], [-0.36, 0.12], [-0.2, 0.3], [-0.24, 0.5], [-0.46, 0.48]]);
const KSNAIL = S([[-0.98, -0.12], [-0.9, -0.4], [-0.62, -0.5], [-0.34, -0.36], [-0.28, -0.04], [-0.2, 0.3], [0.2, 0.46], [0.72, 0.5], [1.0, 0.64], [1.02, 0.76], [0.6, 0.8], [-0.4, 0.8], [-0.76, 0.7], [-0.88, 0.4], [-0.92, 0.12]]), KSNAIL_SHELL = ell(0.3, -0.02, 0.6, 0.58);
const KSNAIL_SPIRAL = (() => { const p = Array.from({ length: 20 }, (_, k) => { const t = k / 19, a = 1.9 + t * TAU * 1.75, q = 0.44 - 0.4 * t; return [0.3 + Math.cos(a) * q, -0.02 + Math.sin(a) * q]; }); return limb(p, p.map((_, k) => 0.055 - k * 0.0012)); })();
const KSNAIL_HORNS = [[-0.8, -0.42, -0.92], [-0.5, -0.44, -0.4]].map(([x, y, tx]) => ({ stem: limb([[x, y], [(x + tx) / 2, y - 0.2], [tx, y - 0.36]], [0.035, 0.03, 0.03]), tip: ell(tx, y - 0.42, 0.085) }));
const KBIRD = S([[-0.72, -0.14], [-0.6, -0.54], [-0.2, -0.76], [0.24, -0.66], [0.5, -0.32], [0.72, 0.0], [0.72, 0.3], [0.44, 0.62], [0, 0.74], [-0.44, 0.62], [-0.7, 0.26]]), KBIRD_TAIL = S([[0.58, 0.06, 1], [0.82, -0.12], [1.04, -0.14], [1.06, 0.02], [0.98, 0.1, 1], [1.08, 0.18], [1.02, 0.32], [0.8, 0.36], [0.6, 0.38, 1]]);
const KBIRD_WING = S([[0.04, -0.04, 1], [0.34, -0.02], [0.56, 0.2], [0.44, 0.42], [0.14, 0.4], [0.0, 0.2]]), KBIRD_TUFT = S([[-0.22, -0.74, 1], [-0.34, -0.92], [-0.24, -1.0], [-0.14, -0.86], [-0.04, -1.02], [0.06, -0.9], [-0.04, -0.74, 1]]), KBIRD_FEET = [-0.18, 0.14].map((x) => S([[x - 0.04, 0.68, 1], [x - 0.13, 0.86], [x, 0.89], [x + 0.13, 0.86], [x + 0.04, 0.68, 1]]));
const KMUSH_CAP = symS([[0, -0.94], [0.52, -0.84], [0.9, -0.44], [0.98, -0.1], [0.84, 0.06], [0.4, 0.1], [0, 0.1]]), KMUSH_STEM = symS([[0, 0.0], [0.42, 0.04, 1], [0.44, 0.34], [0.54, 0.68], [0.4, 0.9], [0, 0.94]]);
const KMUSH_DOTS = [[-0.56, -0.34, 0.15], [0.02, -0.6, 0.17], [0.58, -0.32, 0.14], [0.02, -0.14, 0.11]];
const KTREE_TOP = lumpy(ell(0, -0.3, 0.72, 0.56), 9, 0.1), KTREE_TRUNK = symS([[0, 0.02], [0.24, 0.06, 1], [0.24, 0.5], [0.3, 0.76], [0.44, 0.94, 1], [0, 0.95]]);
const KTREE_FRUIT = [[-0.44, -0.58], [0.1, -0.68], [0.54, -0.5], [-0.62, -0.12], [0.62, -0.1]];
// Pino de Navidad: tres pisos, estrella, esferas y maceta.
const PINE = U(...[[-0.72, -0.14, 0.42], [-0.42, 0.24, 0.6], [-0.06, 0.62, 0.78]].map(([y0, y1, w]) => symS([[0, y0 - 0.12, 1], [w * 0.4, y0 + (y1 - y0) * 0.5], [w * 1.02, y1 - 0.03], [w * 0.92, y1 + 0.05], [w * 0.5, y1 + 0.03], [0, y1 + 0.09]])));
const PINE_POT = [S([[-0.1, 0.62, 1], [0.1, 0.62, 1], [0.11, 0.76, 1], [-0.11, 0.76, 1]]), S([[-0.3, 0.76, 1], [0.3, 0.76, 1], [0.22, 1.02, 1], [-0.22, 1.02, 1]])];
const PINE_STAR = S(Array.from({ length: 10 }, (_, k) => { const a = -PI / 2 + (k * PI) / 5, r = k % 2 ? 0.095 : 0.2; return [Math.cos(a) * r, -0.9 + Math.sin(a) * r, 1]; }));
const PINE_BALLS = [[-0.12, -0.36], [0.2, -0.2], [-0.32, 0.06], [0.08, 0.1], [0.38, 0.16], [-0.5, 0.48], [-0.14, 0.42], [0.24, 0.5], [0.58, 0.56]].map(([x, y]) => ell(x, y, 0.075));

export const st = (angle, a, b, extra) => ({ angle, a, b, ...extra });
export const starEye = (x, y, r) => [dot(x, y, r), dot(x, y, r * 0.6), dot(x + r * 0.2, y - r * 0.2, r * 0.18)];

// Detalles sencillos para las partes lisas de los animalitos (un par de formas
// grandes, fáciles de colorear): almohadillas de las patas, placas y lunares.
const pads = () => [1, -1].flatMap((m) => { const c = kFeet[m > 0 ? 0 : 1].filter((q) => q[0] !== "Z").map((q) => [q[q.length - 2], q[q.length - 1]]); const xs = c.map((q) => q[0]), ys = c.map((q) => q[1]); const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2; return [dot(x, y + 0.035, 0.07, 0.042), dot(x - 0.085, y - 0.035, 0.03), dot(x, y - 0.06, 0.03), dot(x + 0.085, y - 0.035, 0.03)]; });

export const REDRAWN = {
  owl: { parts: [{ cmds: KOWL, strings: st(0, [3, 4], [1, 2]), zone: "skin" }], back: KOWL_FEET.map(line), front: [{ cmds: KOWL_BELLY, tangle: "round", zone: "belly" }, ...KOWL_WING.map((c) => ({ ...det(c), zone: "wing" })), ...KOWL_FACE.map((c) => kidFace(c, "ring"))],
    deco: () => [...[-0.25, 0.25].flatMap((x) => [dot(x, -0.31, 0.17), dot(x, -0.31, 0.1), dot(x + 0.03, -0.35, 0.04)]), { cmds: S([[-0.08, -0.17], [0, -0.21], [0.08, -0.17], [0, -0.03, 1]]), fill: W }], silhouette: [KOWL, ...KOWL_WING, ...KOWL_FEET], branch: 0.98 },
  cat: { parts: [{ cmds: kBody, strings: st(0.2, [2, 3], [1, 1]) }, { cmds: kHead(), strings: st(0, [1, 2], [1, 2]) }], back: [det(KCAT_TAIL), ...KCAT_EARS.map(det), ...KCAT_EARS_IN.map(line)], front: [kidFace(ell(0, -0.1, 0.52, 0.27)), ...kFeet.map(line)],
    deco: () => [...pads(), ...face(0, -0.14, 1, { mouth: "cat" }), lines(...[1, -1].flatMap((m) => [L([0.56 * m, -0.16], [0.88 * m, -0.2]), L([0.55 * m, -0.06], [0.86 * m, -0.03])]))], silhouette: [kBody, kHead(), KCAT_TAIL, ...KCAT_EARS, ...kFeet], branch: 0.97 },
  fish: { nested: false, parts: [{ cmds: KFISH, strings: st(PI / 2, [2, 3], [1, 2], { bShape: "chevron" }), zone: "skin" }], back: [{ ...det(KFISH_TAIL), zone: "tail" }, { ...det(KFISH_TOP), zone: "wing" }, { ...det(KFISH_BOT), zone: "leg" }], front: [kidFace(ell(-0.52, 0.02, 0.33, 0.3)), line(KFISH_FIN)],
    deco: () => [...face(-0.52, -0.02, 0.85, { gap: 0.22 }), ...KFISH_BUB.map((c) => ({ cmds: c, fill: W }))], silhouette: [KFISH, KFISH_TAIL, KFISH_TOP, KFISH_BOT, ...KFISH_BUB] },
  turtle: { parts: [{ cmds: KTUR_SHELL, strings: st(0, [2, 3], [2, 3], { bShape: "chevron" }), zone: "shell" }], back: [...KTUR_LEGS.map((c) => ({ ...det(c), zone: "leg" })), line(KTUR_TAIL), line(KTUR_NECK)], front: [line(KTUR_RIM), { ...kidFace(KTUR_HEAD), zone: "head" }],
    deco: () => [...face(-0.66, -0.02, 0.8, { gap: 0.2 }), lines(...[-0.24, -0.04, 0.16, 0.36, 0.56, 0.76].map((x) => L([x, 0.365], [x + 0.03, 0.47], [x, 0.575])))], silhouette: [KTUR_SHELL, KTUR_RIM, KTUR_HEAD, KTUR_TAIL, KTUR_NECK, ...KTUR_LEGS] },
  elephant: { parts: [{ cmds: kBody, strings: st(0.2, [2, 3], [1, 1]), zone: "skin" }, { cmds: KELE_HEAD, strings: st(0, [1, 2], [1, 1]), zone: "skin" }], back: [...KELE_EARS.map((c) => ({ cmds: c, tangle: "any", zone: "head" })), ...KELE_EARS_IN.map((c) => kidFace(c, "ring"))], front: [...kFeet.map(line), kidFace(ell(0, -0.16, 0.5, 0.2), "spots"), line(KELE_TRUNK)],
    deco: () => [...pads(), ...face(0, -0.22, 1, { gap: 0.28, mouth: null }), lines(L([-0.12, 0.02], [0, 0.05], [0.13, 0.02]), L([-0.12, 0.16], [0.01, 0.18], [0.12, 0.14]))], silhouette: [kBody, KELE_HEAD, KELE_TRUNK, ...KELE_EARS, ...kFeet], branch: 0.97 },
  snail: { parts: [{ cmds: KSNAIL_SHELL, strings: st(0.8, [2, 3], [1, 2]), zone: "shell" }], back: [...KSNAIL_HORNS.flatMap((h) => [line(h.stem), line(h.tip)]), kidFace(KSNAIL, [0.1, 0.64])], front: [line(KSNAIL_SPIRAL)], deco: () => [...face(-0.62, -0.16, 0.8, { gap: 0.19 }), dot(-0.62, 0.3, 0.09), dot(-0.42, 0.48, 0.065), dot(-0.68, 0.54, 0.055), lines(...[-0.2, 0.04, 0.28, 0.52, 0.76].map((x) => L([x - 0.1, 0.8], [x, 0.68], [x + 0.1, 0.8])))], nested: false, silhouette: [KSNAIL, KSNAIL_SHELL, ...KSNAIL_HORNS.flatMap((h) => [h.stem, h.tip])], branch: 0.8 },
  bird: { parts: [{ cmds: KBIRD, strings: st(0.35, [2, 3], [1, 2]), zone: "skin" }], back: [{ ...det(KBIRD_TAIL), zone: "tail" }, line(KBIRD_TUFT), ...KBIRD_FEET.map(line)], front: [{ cmds: KBIRD_WING, tangle: "any", zone: "wing" }, kidFace(ell(-0.33, -0.17, 0.36, 0.28))],
    deco: () => [...face(-0.34, -0.2, 0.8, { gap: 0.22, mouth: null }), { cmds: S([[-0.43, -0.16], [-0.34, -0.21], [-0.25, -0.16], [-0.34, -0.05, 1]]), fill: W }], silhouette: [KBIRD, KBIRD_TAIL, KBIRD_TUFT, ...KBIRD_FEET], branch: 0.87 },
  whale: { parts: [{ cmds: KWHALE, strings: st(0, [3, 4], [2, 3]), zone: "skin" }], back: [{ ...det(KWHALE_FLUKE), zone: "tail" }], front: [line(KWHALE_BELLY), { ...lines(L([-0.72, 0.36], [-0.4, 0.41], [-0.12, 0.4]), L([-0.6, 0.47], [-0.3, 0.5], [0, 0.49])), halo: false }, kidFace(ell(-0.5, -0.02, 0.38, 0.24), "spots"), { ...det(KWHALE_FIN), zone: "leg" }], deco: () => [...face(-0.5, -0.05, 0.85, { gap: 0.23 }), ...KWHALE_DROPS.map((c) => ({ cmds: c, fill: W }))], silhouette: [KWHALE, KWHALE_FLUKE, KWHALE_FIN, ...KWHALE_DROPS] },
  mushroom: { parts: [{ cmds: KMUSH_CAP, strings: st(0, [3, 4], [1, 2]) }], back: [kidFace(KMUSH_STEM, [0.56, 1.2])], front: KMUSH_DOTS.map((c) => kidFace(ell(...c), "cheek")), deco: () => [...face(0, 0.36, 0.95, { gap: 0.23 }), dot(-0.24, 0.74, 0.07), dot(0.02, 0.8, 0.055), dot(0.27, 0.72, 0.075)], silhouette: [KMUSH_CAP, KMUSH_STEM], branch: 0.94 },
  tree: { parts: [{ cmds: KTREE_TOP, strings: st(0.3, [2, 3], [2, 2]) }], back: [det(KTREE_TRUNK)], front: [...KTREE_FRUIT.map(([x, y]) => line(ell(x, y, 0.085))), kidFace(ell(0, -0.2, 0.46, 0.25))], deco: () => face(0, -0.23, 0.95, { gap: 0.23 }), silhouette: [KTREE_TOP, KTREE_TRUNK], branch: 0.95 },
  bear: { parts: [{ cmds: kBody, strings: st(0.3, [2, 3], [1, 2]), zone: "skin" }, { cmds: kHead(), strings: st(-0.2, [1, 2], [1, 1]), zone: "head" }], back: [...KBEAR_EARS.map((c) => ({ ...det(c), zone: "head" })), ...KBEAR_EARS_IN.map(line)], front: [kidFace(ell(0, -0.12, 0.58, 0.29)), { cmds: ell(0, 0.54, 0.2, 0.2), tangle: "round", zone: "belly" }, ...kFeet.map(line)],
    deco: () => [...pads(), ...face(0, -0.18, 1, { gap: 0.32, mouth: null }), dot(0, -0.05, 0.17, 0.13), dot(0, -0.11, 0.065, 0.045), lines(L([-0.07, 0.01], [0, 0.045], [0.07, 0.01]), L([0, -0.065], [0, 0.03]))], silhouette: [kBody, kHead(), ...KBEAR_EARS, ...kFeet], branch: 0.97 },
  rabbit: { parts: [{ cmds: kBody, strings: st(0.2, [2, 3], [1, 2]) }, { cmds: kHead(), strings: st(-0.2, [1, 2], [1, 1]) }], back: [...KBUN_EARS.map(det), ...KBUN_EARS_IN.map(line)], front: [kidFace(ell(0, -0.1, 0.52, 0.26)), { cmds: ell(0, 0.54, 0.2, 0.2), tangle: "round" }, ...kFeet.map(line)],
    deco: () => [...pads(), ...face(0, -0.14, 1, { mouth: "cat" }), dot(0, -0.1, 0.04, 0.028)], silhouette: [kBody, kHead(), ...KBUN_EARS, ...kFeet], branch: 0.97 },
  penguin: { parts: [{ cmds: KPENG, strings: st(0, [3, 4], [1, 2]) }], back: [...KPENG_WING.map(det), ...KPENG_FEET.map(line)], front: [kidFace(KPENG_FRONT), { cmds: ell(0, 0.4, 0.3, 0.36), tangle: "round" }], deco: () => [...face(0, -0.28, 1, { gap: 0.28, mouth: null }), { cmds: S([[-0.09, -0.2], [0, -0.25], [0.09, -0.2], [0, -0.11, 1]]), fill: W }, { cmds: S([[0, 0.46, 1], [-0.17, 0.28], [-0.09, 0.17], [0, 0.25, 1], [0.09, 0.17], [0.17, 0.28]]), fill: W }], silhouette: [KPENG, ...KPENG_WING, ...KPENG_FEET], branch: 0.97 },
  fox: { parts: [{ cmds: kBody, strings: st(0.3, [2, 3], [1, 2]) }, { cmds: KFOX_HEAD, strings: st(-0.2, [1, 2], [1, 2]) }], back: [det(KFOX_TAIL), ...KFOX_EARS.map(det), ...KFOX_EARS_IN.map(line)], front: [...KFOX_CHEEK.map((c) => kidFace(c, "cheek")), ...kFeet.map(line)],
    deco: () => [...pads(), ...face(0, -0.1, 1, { gap: 0.34, mouth: null }), dot(0, 0.02, 0.07, 0.05), { cmds: KFOX_TIP, fill: W }, lines(L([-0.07, 0.13], [0, 0.165], [0.07, 0.13]))], silhouette: [kBody, KFOX_HEAD, KFOX_TAIL, ...KFOX_EARS, ...kFeet], branch: 0.97 },

  pine: { parts: [{ cmds: PINE, strings: st(0.15, [4, 5], [1, 2]) }], back: [line(PINE_POT[0]), det(PINE_POT[1])], front: [line(PINE_STAR), ...PINE_BALLS.map(line)], silhouette: [PINE, PINE_STAR, ...PINE_POT], branch: 0.98, adult: true },
  koi: { rot: 0.1, parts: [{ cmds: KOI, strings: st(0.7, [2, 3], [3, 4], { bShape: "chevron" }) }], back: [det(KOI_TAIL), ...KOI_FINS.map(det)], front: [line(KOI_DORSAL)],
    deco: () => [...[[0.28, -0.76], [0.55, -0.72]].map(([x, y]) => dot(x, y, 0.045)), lines(L([0.14, -0.6], [0.36, -0.5], [0.62, -0.56]), L([0.34, -0.9], [0.26, -1.0], [0.14, -1.0]), L([0.52, -0.9], [0.62, -0.98], [0.74, -0.94]))],
    silhouette: [KOI, KOI_TAIL, ...KOI_FINS], adult: true, hide: true },
  seahorse: { parts: [{ cmds: SEAHORSE, strings: st(0, [1, 2], [6, 8], { bShape: "chevron" }) }], back: [det(SEAHORSE_FIN), line(SEAHORSE_CROWN)],
    deco: () => [...eye(0.16, -0.7, 0.065), lines(L([0.04, -0.52], [0.16, -0.46], [0.28, -0.52]), ...[0, 1, 2].map((k) => L([-0.16 - k * 0.0, 0.02 + k * 0.1], [-0.34, 0.0 + k * 0.1], [-0.44, 0.02 + k * 0.1])))],
    silhouette: [SEAHORSE, SEAHORSE_FIN, SEAHORSE_CROWN], adult: true, hide: true },
  jellyfish: { parts: [{ cmds: JELLY_BELL, strings: st(0, [2, 3], [3, 4]) }], back: [...JELLY_THIN.map(line), ...JELLY_ARMS.map(det)], silhouette: [JELLY_BELL, ...JELLY_THIN, ...JELLY_ARMS] },

  hummingbird: { rot: 0.05, parts: [{ cmds: HUM_BODY, strings: st(0.9, [1, 2], [2, 3]) }, { cmds: HUM_WINGS[0], strings: st(-0.6, [1, 1], [4, 5], { bShape: "chevron" }) }], back: [det(HUM_WINGS[1]), ...HUM_TAIL.map(det), line(HUM_BEAK)],
    deco: () => [...eye(-0.34, -0.58, 0.045), lines(L([-0.4, -0.44], [-0.24, -0.4], [-0.08, -0.46]))], silhouette: [HUM_BODY, ...HUM_WINGS, ...HUM_TAIL, HUM_BEAK], adult: true, hide: true },
  feather: { parts: [{ cmds: FEATHER, strings: st(PI / 2 - 0.32, [1, 1], [5, 6], { bShape: "chevron", bSign: -1, aAmp: 0.04 }) }], back: [line(FEATHER_QUILL)], silhouette: [FEATHER, FEATHER_QUILL], adult: true, hide: true },
  peacock: { parts: PEA_ORDER.map((k) => ({ cmds: PEA[k].f, strings: st(PI / 2 + (k - 3) * 0.4, [1, 1], [2, 3], { bShape: "chevron", bSign: -1 }) })),
    front: [...PEA.flatMap((p) => [line(p.e1), { ...line(p.e2), halo: false }]), ...PEA_CREST.map(line), ...PEA_LEGS.map(line), det(PEA_BODY), line(PEA_FACE)],
    deco: () => [...eye(0.08, -0.23, 0.045), ...eye(-0.08, -0.23, 0.045), { cmds: S([[-0.05, -0.17, 1], [0.05, -0.17, 1], [0, -0.07, 1]]), fill: W }], silhouette: [...PEA.map((p) => p.f), PEA_BODY, ...PEA_LEGS], adult: true },
  lunamoth: { mirror: true, parts: [{ cmds: LUNA_LOW, strings: st(1.2, [1, 2], [2, 3]) }, { cmds: LUNA_UP, strings: st(-0.4, [2, 3], [1, 2]) }], back: [{ ...line(LUNA_ANT), mirror: true }],
    deco: () => [...starEye(0.6, -0.52, 0.09), ...starEye(0.38, 0.18, 0.08)],
    center: () => [{ cmds: symS([[0, -0.42], [0.09, -0.36], [0.11, -0.2], [0.09, 0.0], [0.08, 0.2], [0, 0.36]]), fill: W }, dot(0, -0.46, 0.085), lines(...[-0.08, 0.04, 0.16].map((y) => L([-0.09, y], [0, y + 0.03], [0.09, y])))],
    silhouette: [...both(LUNA_UP), ...both(LUNA_LOW), ...both(LUNA_ANT)], adult: true },

  sittingcat: { parts: [{ cmds: SITCAT, strings: st(0.5, [3, 4], [2, 3]) }], back: [det(SITCAT_TAIL)], front: [{ cmds: SITCAT_LEGS, tangle: "any" }, ...both(CAT_EAR_IN).map(line), line(symS([[0, -0.54], [0.14, -0.6], [0.29, -0.56], [0.29, -0.42], [0.18, -0.28], [0, -0.24]]))],
    deco: () => [...both(CAT_EYE).map((cmds) => ({ cmds, fill: W })), dot(0.155, -0.495, 0.02, 0.04), dot(-0.155, -0.495, 0.02, 0.04), { cmds: S([[-0.04, -0.385, 1], [0.04, -0.385, 1], [0, -0.345, 1]]), fill: W },
      lines(L([-0.07, -0.305], [-0.03, -0.3], [0, -0.345, 1], [0.03, -0.3], [0.07, -0.305]), ...[1, -1].flatMap((m) => [L([0.14 * m, -0.36], [0.3 * m, -0.38], [0.5 * m, -0.43]), L([0.14 * m, -0.32], [0.3 * m, -0.31], [0.5 * m, -0.31])]))],
    silhouette: [SITCAT, SITCAT_TAIL], branch: 0.96, adult: true, hide: true },

  leaf: { rot: 0.45, parts: [{ cmds: LEAF, strings: st(PI / 2, [1, 1], [4, 5], { bShape: "chevron", bSign: -1, aAmp: 0.05 }) }], front: [line(LEAF_STEM)], silhouette: [LEAF, LEAF_STEM], adult: true, hide: true },
  snowflake: { parts: [{ cmds: FLAKE, strings: st(0.5, [2, 3], [2, 3]) }], front: [line(FLAKE_CORE), ...FLAKE_GEMS.map(line)], silhouette: [FLAKE], adult: true },
  candle: { parts: [{ cmds: CANDLE, strings: st(PI / 2, [1, 1], [3, 4]) }], back: [line(CANDLE_FLAME), ...CANDLE_HOLLY.slice(0, 2).map(det)], front: [line(CANDLE_DRIP), ...CANDLE_HOLLY.slice(2).map(det), ...CANDLE_BERRIES.map(line)],
    deco: () => [{ cmds: CANDLE_FLAME_IN, fill: W }, lines(L([0, -0.33], [0.015, -0.42], [0, -0.52]))], silhouette: [CANDLE, CANDLE_DRIP, CANDLE_FLAME, ...CANDLE_HOLLY, CANDLE_BERRIES[2]], adult: true },
  ribbons: { parts: RIBBONS.map((cmds, k) => ({ cmds, strings: st(PI / 2 - 0.5, [3, 5], [k % 2, 1]) })), silhouette: RIBBONS, abstract: true, adult: true },
  teapot: { parts: [{ cmds: POT, strings: st(0.2, [2, 3], [2, 3]) }], back: [det(POT_SPOUT), line(POT_HANDLE), line(POT_FOOT)], front: [det(POT_LID), line(ell(0, -0.8, 0.09))], silhouette: [POT, POT_SPOUT, POT_HANDLE, POT_FOOT, POT_LID, ell(0, -0.8, 0.09)], branch: 0.75, adult: true, hide: true },


  mitochondrion: { rot: -0.35, parts: [{ cmds: MITO, strings: st(0.2, [1, 1], [3, 4]) }], front: [line(MITO_IN)], deco: () => [[-0.68, 0.02], [-0.22, -0.3], [0.14, -0.26], [0.66, 0.06], [0.3, 0.32], [-0.42, 0.3]].map(([x, y]) => dot(x, y, 0.03)), silhouette: [MITO], science: "bio", hide: true },
  heartorgan: { parts: [{ cmds: HEART_ORG, strings: st(0.9, [2, 3], [2, 3]) }], back: [line(HEART_CAVA), ...HEART_BR.map(line), det(HEART_AORTA)], front: [line(HEART_PULM), line(HEART_ATRIUM)],
    deco: () => [lines(L([0.36, -0.14], [0.3, 0.16], [0.34, 0.44], [0.24, 0.72]), L([0.31, 0.14], [0.44, 0.26], [0.52, 0.42]), L([0.32, 0.3], [0.16, 0.42], [0.08, 0.6]), L([-0.46, -0.16], [-0.26, 0.0], [-0.14, 0.24], [-0.16, 0.46]), L([-0.2, 0.08], [-0.02, 0.12], [0.08, 0.26]))], silhouette: [HEART_ORG, HEART_AORTA, ...HEART_BR, HEART_CAVA, HEART_PULM, HEART_ATRIUM], science: "bio", hide: true },
  chromosome: { rot: 0.15, parts: CHROM.map((cmds, k) => ({ cmds, strings: st(0, [0, 0], [5, 6]), k })), front: [line(ell(0, -0.06, 0.13, 0.1))], silhouette: CHROM, science: "bio", hide: true },
  tardigrade: { rot: 0.05, parts: [{ cmds: TARDI, strings: st(PI / 2, [4, 5], [1, 1]) }], back: [...TARDI_LEGS.map(([x, y, r]) => det(tleg(x, y, r)))], front: [line(ell(-0.93, -0.08, 0.075, 0.1))],
    deco: () => [...eye(-0.72, -0.2, 0.045), lines(L([-0.5, -0.36], [-0.42, -0.04], [-0.48, 0.3]), L([-0.12, -0.46], [-0.04, -0.06], [-0.1, 0.36]), L([0.3, -0.44], [0.38, -0.06], [0.3, 0.36]), L([0.66, -0.34], [0.72, -0.02], [0.62, 0.32]))], silhouette: [TARDI, ...TARDI_LEGS.map(([x, y, r]) => tleg(x, y, r)), ell(-0.93, -0.08, 0.075, 0.1)], science: "bio", hide: true },
  diatom: { parts: [{ cmds: ell(0, 0, 0.95), strings: st(0.4, [3, 4], [3, 4]) }], front: [line(ell(0, 0, 0.74)), ...DIATOM_CELLS(16, 0.61, 0.09, 0.075).map((c) => ({ ...line(c), halo: false })), { cmds: ell(0, 0, 0.47), tangle: "any" }, ...DIATOM_CELLS(8, 0.27, 0.11, 0.07).map(line), line(ell(0, 0, 0.11))], silhouette: [ell(0, 0, 0.95)], science: "bio" },

};
