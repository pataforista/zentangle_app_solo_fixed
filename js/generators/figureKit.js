/**
 * figureKit.js — piezas para figuras de planos geométricos (motor 3.6): discos,
 * medias lunas, bandas y tiras. Una figura es una lista de grupos, de atrás a
 * delante; cada grupo lleva un contorno común y tapa a los anteriores.
 * Todas las caras son convexas y están en unidades de figura (alto ≈ 2.2).
 */
import { ell, polyCmds } from "./figureGeometry.js";
import { mesh } from "./figureDinos.js";
import { strip, both, flip } from "./figureCryptids.js";
import { at, box, range, star, rays, hoop, sea, leaf, D } from "./tarotKit.js";

export { mesh, strip, both, flip, at, box, range, star, rays, hoop, sea, leaf, D, ell };
export const T = (...p) => [p];
export const plain = (faces) => faces.map((f) => Object.assign([...f], { plain: true })); // cara lisa
export const polar = (x, y, r, a) => [x + Math.sin(a * D) * r, y - Math.cos(a * D) * r];
export const xs = (n, w) => range(n, (i) => -w + (2 * w * i) / (n - 1));
// Ángulos en grados, desde arriba y en el sentido del reloj.
export const dot = (x, y, r, n = 26) => [range(n, (i) => polar(x, y, r, (360 * (i + 0.5)) / n))];
export const sector = (x, y, r, a0, a1, m = 6) => [[[x, y], ...range(m + 1, (i) => polar(x, y, r, a0 + ((a1 - a0) * i) / m))]];
export const half = (x, y, r, a) => [range(13, (i) => polar(x, y, r, a + i * 15))];
export const halves = (x, y, r, a = 0) => [...half(x, y, r, a), ...half(x, y, r, a + 180)];
export const fan = (x, y, r, a0, a1, n) => range(n, (i) => sector(x, y, r, a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n)[0]);
export const cake = (x, y, r, n = 6, a = 0) => fan(x, y, r, a, a + 360, n);
export const arc = (x, y, r0, r1, a0, a1, n = 4) => range(n, (i) => { const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n; return [polar(x, y, r0, a), polar(x, y, r1, a), polar(x, y, r1, b), polar(x, y, r0, b)]; });
// Cuerpo torneado: filas [y, medio ancho], partido por el eje.
export const lathe = (x, rows) => rows.slice(1).flatMap(([y1, w1], i) => { const [y0, w0] = rows[i]; return [[[x - w0, y0], [x, y0], [x, y1], [x - w1, y1]], [[x, y0], [x + w0, y0], [x + w1, y1], [x, y1]]].map(dedupe); });
export const rows = (list) => list.slice(1).map(([y1, a1, b1], i) => { const [y0, a0, b0] = list[i]; return dedupe([[a0, y0], [b0, y0], [b1, y1], [a1, y1]]); });
// Cuerpo tumbado: columnas [x, arriba, abajo]; con `s`, partido a esa altura (0–1).
export const cols = (list, s) => list.slice(1).flatMap(([x1, t1, b1], i) => {
  const [x0, t0, b0] = list[i], m0 = t0 + (b0 - t0) * (s || 0), m1 = t1 + (b1 - t1) * (s || 0);
  return (s ? [[[x0, t0], [x1, t1], [x1, m1], [x0, m0]], [[x0, m0], [x1, m1], [x1, b1], [x0, b0]]] : [[[x0, t0], [x1, t1], [x1, b1], [x0, b0]]]).map(dedupe);
});
// Tira con lomo y vientre: como `strip`, con dos caras por tramo.
export const rib = (pts) => strip(pts).flatMap((f, i) => {
  const a = pts[i], b = pts[i + 1], A = [a[0], a[1]], B = [b[0], b[1]];
  if (f.length < 4) return [f];
  return [[f[0], A, B, f[3]], [A, f[1], f[2], B]];
});
const dedupe = (f) => f.filter(([x, y], i) => { const [u, v] = f[(i + 1) % f.length]; return Math.hypot(u - x, v - y) > 1e-6; });
export const slant = (groups, r, k = 1) => groups.map((g) => at(g, 0, 0, k, r));

/* ---------- Detalles sueltos ---------- */
export const eye = (x, y, r = 0.05) => ({ cmds: ell(x, y, r), fill: "#fff" });
export const ring = (x, y, r = 0.09, q = 0.45) => [eye(x, y, r), eye(x, y, r * q)]; // ojo con pupila
export const shape = (...p) => ({ cmds: polyCmds(p), fill: "#fff" });
export const path = (...p) => ({ cmds: p.map(([x, y], i) => [i ? "L" : "M", x, y]), fill: "none" });
export const curve = (x0, y0, cx, cy, x1, y1) => ({ cmds: [["M", x0, y0], ["C", x0 + (cx - x0) * 0.67, y0 + (cy - y0) * 0.67, x1 + (cx - x1) * 0.67, y1 + (cy - y1) * 0.67, x1, y1]], fill: "none" });
export const smile = (x, y, w = 0.1, h = 0.1) => curve(x - w, y, x, y + h * 2, x + w, y);
export const shut = (x, y, w = 0.08, h = 0.06) => curve(x - w, y, x, y - h * 2, x + w, y); // ojo cerrado, contento
export const pairOf = (f) => [...[f(1)].flat(), ...[f(-1)].flat()];

export const geo = (groups, deco = [], rest = {}) => {
  const parts = groups.flatMap((g, i) => g.map((f) => ({ cmds: polyCmds(f), facets: [f], group: i, plain: f.plain, strings: { angle: 0, a: [0, 0], b: [0, 0] } })));
  return { parts, folded: true, geo: true, fit: "box", nested: false, deco: () => deco, silhouette: parts.map((q) => q.cmds), ...rest };
};
