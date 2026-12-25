// figure.js
// «Figura zentangle»: la composición típica de los libros de zentangle más
// vendidos. Una figura grande y reconocible (búho, gato, pez, mariposa,
// corazón, tortuga, flor, hoja, elefante, caracol, pájaro, ballena,
// libélula, hongo, árbol, luna) ocupa la página; su interior se divide con
// strings curvos en secciones y cada sección lleva un tangle clásico denso.
// La rodean auras (contornos de eco) y un fondo de secciones más ligeras.
//
// Todo es contorno sobre blanco (apto para colorear). Las secciones se
// recortan con clipPath anidados: figura ∩ franja A ∩ franja B, así cada
// tangle termina exactamente en su string sin cálculo de polígonos.
//
// Las figuras redibujadas (adultas elegantes, infantiles kawaii) están en
// figureShapes.js; la geometría común, en figureGeometry.js.
import { createRNG, hash, rFloat, rInt } from "../core/prng.js";
import { PathBuilder } from "../core/pathBuilder.js";
import { CLASSIC_TANGLES, smoothPath } from "./patterns/classicTangles.js";
import { fillCadent, fillFlorz } from "./patterns/tangles.js";
import { ORIGINAL_TANGLES } from "./patterns/originalTangles.js";
import { BOLD_TANGLES } from "./patterns/boldTangles.js";
import { REFINED } from "./patterns/refinedTangles.js";

import { textWidthMm } from "./frontMatter.js";
import { THEMED } from "./figureThemes.js";
import { TAROT } from "./figureTarot.js";
import { flatten, inside, bboxOf, ell, xform, arcCmds, polyCmds, taper, qpts, smoothPoly, bone, unionOutline } from "./figureGeometry.js";
import { REDRAWN } from "./figureShapes.js";

const TAU = Math.PI * 2;
const W = "#fff";
const fmt = (n) => (Math.round(Number(n) * 1000) / 1000).toString();
const clampN = (v, lo, hi, fb) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb);

/* ============================ Tangles ============================ */

// Rellenos del motor de celdas (devuelven un único `d`) adaptados al formato
// de capas.
// cellMul fija el tamaño de la repetición (en huecos): sin él, cadent o florz
// escalan con la caja y en una sección grande quedaban gigantes y vacíos.
const legacy = (id, f, gapMul = 1, cellMul = 0) => ({
  id,
  fn: (rng, r, cfg) => {
    const d = f(rng, r, { minGapMm: cfg.gap * gapMul, patternStrokeMm: cfg.stroke, sketchy: cfg.sketchy, cellMm: cellMul ? cfg.gap * cellMul : 0 });
    return d ? [{ d, fill: "none" }] : [];
  },
});

const POOL = [
  ...CLASSIC_TANGLES,
  ...ORIGINAL_TANGLES,
  legacy("cadent", fillCadent, 0.95, 4.2),
  legacy("florz", fillFlorz, 0.95, 4.6),
  { id: "crescent", fn: REFINED.crescent },
  { id: "scallops", fn: REFINED.scallops },
  ...BOLD_TANGLES,
];
// Fondo: tangles amplios y tranquilos, para que la figura destaque.
const BG_POOL = ["tipple", "purk", "printemps", "beadlines", "static", "nzeppel", "scallops", "cubine", "keeko",
  "ondas", "dunas", "corrientes", "panal", "semillas", "chevrones"];
// Rellenos de detalle (alas, cola, aletas): de grano fino y direccional.
const DETAIL_POOL = ["static", "keeko", "scallops", "beadlines", "nzeppel", "cubine", "tipple",
  "flechas", "espinas", "lianas", "dunas", "escamas", "semillas", "gotas"];
export const TANGLE_IDS = POOL.map((t) => t.id);
const byId = new Map(POOL.map((t) => [t.id, t]));
// Páginas de flujo: patrones densos y de contraste fuerte; fuera los débiles a escala grande
// (ondas, corrientes, lianas, panal, musgo…) y los muy cargados de tinta.
// Disco central de los estallidos: patrones compactos y densos, que llenan un círculo sin dejar huecos.
// Centro de la variante mandala: rosetas, soles y abanicos en círculo pequeño.
export const MANDALA_CENTER_POOL = ["rosetas", "rayos", "abanicos", "marcos", "hojas"];
// Patrones que se orientan con la banda en las páginas de flujo.
const FLOW_FOLLOW = new Set(["escamas", "abanicos"]);
export const FLOW_CENTER_POOL = ["rosetas", "rayos", "rombos", "marcos", "cestas", "hojas", "abanicos", "tipple", "purk"];
export const FLOW_POOL = ["tipple", "purk", "nzeppel", "beadlines", "keeko", "static", "cubine", "ladrillos", "espinas", "red", "rizos",
  "flechas", "cadent", "escamas", "escamas", "florz", "scallops", "cestas", "abanicos", "chevrones", "rombos", "hojas", "rosetas", "rayos", "peldanos", "marcos"];
// Para la guía de tangles del libro (bookExtras.js).
export const FIGURE_TANGLES = POOL;
export const GUIDE_TANGLES = POOL; // la guía explica también los patrones de flujo
// Tangles de trazo exigente (muchas líneas cortas o cruces): van al final de
// un libro con dificultad progresiva.
const HARD = new Set(["paradox", "hollibaugh", "bales", "cubine", "cadent", "florz", "printemps", "keeko",
  "telarana", "nido", "lianas", "rizos", "hojas", "peldanos", "marcos", "rombos"]);

/* ---- M5: Mapa de zonas anatómicas a familias de tangles ---- */
// Cada zona anatómica tiene una familia de tangles apropiados. Al asignar un
// tangle a una parte de la figura, se filtra por zona para que las alas reciban
// patrones tipo pluma, la panza patrones suaves, etc.
const ZONE_TANGLE_MAP = {
  wing: ["scallops", "beadlines", "flechas", "espinas", "lianas", "static", "keeko"],
  belly: ["tipple", "purk", "printemps", "semillas", "gotas", "rizos", "ondas"],
  skin: ["keeko", "static", "scallops", "ladrillos", "musgo", "espinas", "panal"],
  shell: ["cubine", "florz", "paradox", "telarana", "red", "panal", "ladrillos"],
  head: ["hollibaugh", "bales", "nido", "telarana", "rizos", "musgo"],
  leg: ["static", "cadent", "ladrillos", "espinas", "flechas", "dunas"],
  tail: ["printemps", "crescent", "ondas", "corrientes", "dunas", "lianas"],
};
// Resolver pool de tangles para una zona. Si la zona no tiene mapeo, devolver
// el pool completo (fallback).
function zonePool(zone, fallbackPool) {
  if (zone && ZONE_TANGLE_MAP[zone]) {
    const ids = ZONE_TANGLE_MAP[zone];
    const mapped = ids.map((id) => byId.get(id)).filter(Boolean);
    return mapped.length >= 3 ? mapped : fallbackPool;
  }
  return fallbackPool;
}
// El fondo usa una escala más abierta que la figura: así la figura destaca.
const BG_GAP = 1.7;

/* ======================= Fondos temáticos ======================= */
// Generadores de fondo específicos para cada tema. Cada uno recibe
// (rng, frame, opts) y devuelve un string de elementos SVG dentro del frame.
// Son formas simples para no interferir con la figura principal.

// Motivos temáticos «recortados» sobre un fondo de tangles: cada motivo lleva
// debajo un halo blanco (aparta el tangle) y, si es cerrado, relleno blanco.
// Así la estrella o la burbuja se lee como una pieza propia para colorear.
function knockoutThemed(svg, pad) {
  const els = svg.match(/<(path|circle|line)\b[^>]*\/>/g) || [];
  const closed = (e) => e.startsWith("<circle") || /\bd="[^"]*Z"/.test(e);
  const halo = els.map((e) => e
    .replace(/ stroke-line(cap|join)="[^"]*"/g, "")
    .replace(/stroke="#000"/, 'stroke="#fff"')
    .replace(/stroke-width="([\d.]+)"/, (m, w) => `stroke-width="${fmt(Number(w) + pad)}" stroke-linecap="round" stroke-linejoin="round"`)
    .replace(/fill="none"/, closed(e) ? 'fill="#fff"' : 'fill="none"'));
  const ink = els.map((e) => (closed(e) ? e.replace(/fill="none"/, 'fill="#fff"') : e));
  return halo.join("") + ink.join("");
}

// Formas cerradas de los motivos: [medio ancho, medio alto, dibujo(x, y, r, giro)].
const P = (pts) => `M${pts.map((p) => `${fmt(p[0])} ${fmt(p[1])}`).join("L")}Z`;
const ring = (x, y, r) => `M${fmt(x - r)} ${fmt(y)}a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(2 * r)} 0a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-2 * r)} 0Z`;
const MOTIF_SHAPES = {
  cloud: [1.5, 0.8, (x, y, r) => {
    const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r);
    return `M${X(-1.1)} ${Y(0.6)}C${X(-1.7)} ${Y(0.6)} ${X(-1.65)} ${Y(-0.2)} ${X(-1)} ${Y(-0.15)}C${X(-0.95)} ${Y(-0.85)} ${X(-0.1)} ${Y(-1)} ${X(0.15)} ${Y(-0.45)}C${X(0.6)} ${Y(-0.8)} ${X(1.15)} ${Y(-0.5)} ${X(1)} ${Y(-0.05)}C${X(1.6)} ${Y(-0.05)} ${X(1.6)} ${Y(0.6)} ${X(1.1)} ${Y(0.6)}Z`;
  }],
  heart: [1, 1, (x, y, r) => {
    const H = (q) => { const X = (t) => fmt(x + t * r * q), Y = (t) => fmt(y + t * r * q); return `M${X(0)} ${Y(0.9)}C${X(-1.3)} ${Y(-0.05)} ${X(-0.85)} ${Y(-1.05)} ${X(0)} ${Y(-0.4)}C${X(0.85)} ${Y(-1.05)} ${X(1.3)} ${Y(-0.05)} ${X(0)} ${Y(0.9)}Z`; };
    return H(1) + H(0.5);
  }],
  star: [1, 1, (x, y, r, t0) => P(Array.from({ length: 10 }, (_, k) => { const a = t0 + (k * Math.PI) / 5, q = k & 1 ? r * 0.48 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }))],
  flower: [1, 1, (x, y, r, t0) => {
    let d = "";
    for (let k = 0; k < 5; k++) {
      const a = t0 + (k * TAU) / 5, b = TAU / 10, p = (ang, q) => `${fmt(x + Math.cos(ang) * r * q)} ${fmt(y + Math.sin(ang) * r * q)}`;
      d += `${k ? "" : `M${p(a - b, 0.5)}`}A${fmt(r * 0.34)} ${fmt(r * 0.34)} 0 1 1 ${p(a + b, 0.5)}`;
    }
    return d + "Z" + ring(x, y, r * 0.24);
  }],
  bubble: [1, 1, (x, y, r) => ring(x, y, r * 0.7) + ring(x, y, r * 0.32)],
  moon: [1, 1, (x, y, r) => `M${fmt(x + r * 0.5)} ${fmt(y - r * 0.86)}A${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(x + r * 0.5)} ${fmt(y + r * 0.86)}A${fmt(r * 0.95)} ${fmt(r * 0.95)} 0 0 1 ${fmt(x + r * 0.5)} ${fmt(y - r * 0.86)}Z`],
  drop: [0.7, 1, (x, y, r) => { const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r); return `M${X(0)} ${Y(-1)}C${X(0.15)} ${Y(-0.5)} ${X(0.65)} ${Y(-0.1)} ${X(0.65)} ${Y(0.35)}C${X(0.65)} ${Y(1.2)} ${X(-0.65)} ${Y(1.2)} ${X(-0.65)} ${Y(0.35)}C${X(-0.65)} ${Y(-0.1)} ${X(-0.15)} ${Y(-0.5)} ${X(0)} ${Y(-1)}Z`; }],
  butterfly: [1.1, 0.9, (x, y, r) => {
    const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r);
    const wing = (s) => `M${X(0.1 * s)} ${Y(-0.1)}C${X(0.3 * s)} ${Y(-1.1)} ${X(1.25 * s)} ${Y(-1.05)} ${X(1.05 * s)} ${Y(-0.25)}C${X(1 * s)} ${Y(0)} ${X(0.75 * s)} ${Y(0.1)} ${X(0.6 * s)} ${Y(0.1)}C${X(1.1 * s)} ${Y(0.25)} ${X(0.85 * s)} ${Y(1)} ${X(0.45 * s)} ${Y(0.8)}C${X(0.25 * s)} ${Y(0.7)} ${X(0.12 * s)} ${Y(0.4)} ${X(0.1 * s)} ${Y(0.25)}Z`;
    return wing(1) + wing(-1) + `M${X(0)} ${Y(-0.45)}C${X(0.16)} ${Y(-0.45)} ${X(0.12)} ${Y(0.6)} ${X(0)} ${Y(0.65)}C${X(-0.12)} ${Y(0.6)} ${X(-0.16)} ${Y(-0.45)} ${X(0)} ${Y(-0.45)}Z`;
  }],
  // Motivos de los demás temas (mismo criterio: cerrados y enteros).
  egg: [0.8, 1, (x, y, r) => { const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r); return `M${X(0)} ${Y(-1)}C${X(0.5)} ${Y(-1)} ${X(0.78)} ${Y(-0.2)} ${X(0.78)} ${Y(0.25)}C${X(0.78)} ${Y(1.25)} ${X(-0.78)} ${Y(1.25)} ${X(-0.78)} ${Y(0.25)}C${X(-0.78)} ${Y(-0.2)} ${X(-0.5)} ${Y(-1)} ${X(0)} ${Y(-1)}Z` + ring(x - r * 0.2, y - r * 0.2, r * 0.2) + ring(x + r * 0.3, y + r * 0.3, r * 0.2); }],
  paw: [1, 1, (x, y, r) => { const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r); return `M${X(-0.3)} ${Y(0.95)}L${X(-0.4)} ${Y(0.3)}L${X(-0.98)} ${Y(-0.35)}L${X(-0.7)} ${Y(-0.55)}L${X(-0.24)} ${Y(-0.1)}L${X(-0.18)} ${Y(-0.95)}L${X(0.18)} ${Y(-0.95)}L${X(0.24)} ${Y(-0.1)}L${X(0.7)} ${Y(-0.55)}L${X(0.98)} ${Y(-0.35)}L${X(0.4)} ${Y(0.3)}L${X(0.3)} ${Y(0.95)}Z`; }],
  fern: [0.85, 1, (x, y, r) => {
    const leaf = (x0, y0, a, q) => { const c = Math.cos(a), s = Math.sin(a), p = (u, v) => `${fmt(x + (x0 + (u * c - v * s) * q) * r)} ${fmt(y + (y0 + (u * s + v * c) * q) * r)}`; return `M${p(0, 0)}Q${p(0.5, -0.42)} ${p(1, 0)}Q${p(0.5, 0.42)} ${p(0, 0)}Z`; };
    return leaf(0, -0.35, -Math.PI / 2, 0.65) + [[-0.2, 0.6], [0.25, 0.68], [0.7, 0.6]].map(([v, q]) => leaf(0.04, v, -0.6, q) + leaf(-0.04, v, Math.PI + 0.6, q)).join("");
  }],
  shell: [1, 0.9, (x, y, r) => { const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r); const top = [-0.95, -0.6, -0.2, 0.2, 0.6, 0.95]; const yy = (u) => -0.05 - 0.6 * Math.sqrt(1 - u * u * 0.95); let d = `M${X(0)} ${Y(0.8)}L${X(-0.95)} ${Y(yy(-0.95))}`; for (let k = 1; k < 6; k++) { const u = (top[k] + top[k - 1]) / 2; d += `Q${X(u * 1.04)} ${Y(yy(u) - 0.32)} ${X(top[k])} ${Y(yy(top[k]))}`; } return d + "Z" + [-0.4, 0, 0.4].map((u) => `M${X(u * 0.16)} ${Y(0.5)}L${X(u * 1.1 - 0.07)} ${Y(-0.35)}L${X(u * 1.1 + 0.07)} ${Y(-0.35)}Z`).join(""); }],
  molecule: [1.05, 1, (x, y, r, t0) => { const a = t0, q = r * 0.42; return ring(x, y, q) + [0, 1.9, 4.1].map((d, k) => ring(x + Math.cos(a + d) * r * 0.7, y + Math.sin(a + d) * r * 0.7, r * [0.26, 0.24, 0.28][k])).join(""); }],
  hexa: [1, 1, (x, y, r, t0) => P(Array.from({ length: 6 }, (_, k) => [x + Math.cos(t0 + (k * Math.PI) / 3) * r * 0.95, y + Math.sin(t0 + (k * Math.PI) / 3) * r * 0.95])) + ring(x, y, r * 0.45)],
  // Remates pequeños: una sola pieza lisa cada uno.
  pearl: [0.8, 0.8, (x, y, r) => ring(x, y, r * 0.75)],
  spark: [1, 1, (x, y, r) => `M${fmt(x)} ${fmt(y - r)}Q${fmt(x + r * 0.2)} ${fmt(y - r * 0.2)} ${fmt(x + r)} ${fmt(y)}Q${fmt(x + r * 0.2)} ${fmt(y + r * 0.2)} ${fmt(x)} ${fmt(y + r)}Q${fmt(x - r * 0.2)} ${fmt(y + r * 0.2)} ${fmt(x - r)} ${fmt(y)}Q${fmt(x - r * 0.2)} ${fmt(y - r * 0.2)} ${fmt(x)} ${fmt(y - r)}Z`],
  gem: [1, 1, (x, y, r, t0) => P([0, 1, 2, 3].map((k) => [x + Math.cos(t0 + (k * Math.PI) / 2) * r, y + Math.sin(t0 + (k * Math.PI) / 2) * r]))],
  love: [1, 0.95, (x, y, r) => { const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r); return `M${X(0)} ${Y(0.9)}C${X(-1.3)} ${Y(-0.05)} ${X(-0.85)} ${Y(-1.05)} ${X(0)} ${Y(-0.4)}C${X(0.85)} ${Y(-1.05)} ${X(1.3)} ${Y(-0.05)} ${X(0)} ${Y(0.9)}Z`; }],
  fish: [1, 0.68, (x, y, r, t0) => {
    const f = t0 > Math.PI ? -1 : 1, X = (t) => fmt(x + t * r * f), Y = (t) => fmt(y + t * r);
    return `M${X(0.45)} ${Y(0)}C${X(0.1)} ${Y(-0.8)} ${X(-0.75)} ${Y(-0.8)} ${X(-1)} ${Y(0)}C${X(-0.75)} ${Y(0.8)} ${X(0.1)} ${Y(0.8)} ${X(0.45)} ${Y(0)}L${X(1)} ${Y(-0.5)}Q${X(0.8)} ${Y(0)} ${X(1)} ${Y(0.5)}Z` + ring(x - r * 0.55 * f, y - r * 0.12, r * 0.12);
  }],
  fan: [1, 0.85, (x, y, r) => {
    const X = (t) => fmt(x + t * r), Y = (t) => fmt(y + t * r), a = fmt(r * 0.36);
    return `M${X(0)} ${Y(0.8)}L${X(-0.95)} ${Y(-0.1)}A${a} ${a} 0 0 1 ${X(-0.4)} ${Y(-0.55)}A${a} ${a} 0 0 1 ${X(0.4)} ${Y(-0.55)}A${a} ${a} 0 0 1 ${X(0.95)} ${Y(-0.1)}ZL${X(-0.4)} ${Y(-0.55)}M${X(0)} ${Y(0.8)}L${X(0.4)} ${Y(-0.55)}`;
  }],
  sun: [1, 1, (x, y, r, t0) => P(Array.from({ length: 24 }, (_, k) => { const a = t0 + (k * Math.PI) / 12, q = k & 1 ? r * 0.7 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; })) + ring(x, y, r * 0.5)],
};

// Tangles en tamaño infantil. La red (`net`) llega de borde a borde y la cierra el
// contorno de la zona; los detalles (`bits`) van enteros o no van. Así no quedan rayitas
// sueltas. c = celda en mm, L = medio lado a cubrir, (u, v) = ejes propios del patrón.
// Los identificadores son los de TANGLE_INFO: la guía del libro explica los mismos patrones.
const kidRows = (L, s, f) => { const n = Math.ceil(L / s) + 1; for (let i = -n; i <= n; i++) f(i, i * s); };
const kidScales = (T, L, c, inner) => {
  let net = "";
  const cap = (x, v, q) => { const g = (0.5 - Math.sqrt(Math.max(0, 0.25 - (0.5 - q) ** 2))) * c, R = fmt(q * c); return `M${T(x - q * c, v - g)}L${T(x - q * c, v)}A${R} ${R} 0 0 0 ${T(x + q * c, v)}L${T(x + q * c, v - g)}`; };
  kidRows(L, c / 2, (i, v) => kidRows(L, c, (j, u) => { if (T.near(u + (i & 1 ? c / 2 : 0), v)) for (const q of [0.5, ...inner]) net += cap(u + (i & 1 ? c / 2 : 0), v, q); }));
  return net;
};
const kidLattice = (T, L, w, h) => { let net = ""; const n = Math.ceil((L * (1 / w + 1 / h))) + 2; for (let k = -n; k <= n; k++) net += T.line([(2 * k - n) * w, -n * h], [(2 * k + n) * w, n * h]) + T.line([(2 * k + n) * w, -n * h], [(2 * k - n) * w, n * h]); return net; };
const kidWave = (T, L, v, f, step = 1.5) => { const p = []; for (let u = -L; u <= L; u += step) p.push([u, v + f(u)]); return T.line(...p); };
const kidZig = (T, L, v, w, h) => { const p = [], n = Math.ceil(L / w) + 1; for (let k = -n; k <= n; k++) p.push([k * w, v + (k & 1 ? h : 0)]); return T.line(...p); };
const KID_TANGLES = {
  escamas: (T, L, c) => { const bits = []; kidRows(L, c / 2, (i, v) => kidRows(L, c, (j, u) => bits.push([u + (i & 1 ? c / 2 : 0), v + c * 0.12, c * 0.15, "pearl"]))); return { net: kidScales(T, L, c, []), bits }; },
  abanicos: (T, L, c0) => { const c = c0 * 1.25; return { net: kidScales(T, L, c, [0.3]), bits: [] }; },
  marcos: (T, L, c) => {
    let net = ""; const bits = [];
    kidRows(L, c, (i, v) => { net += T.line([-L - c, v], [L + c, v]) + T.line([v, -L - c], [v, L + c]); kidRows(L, c, (j, u) => bits.push([u + c / 2, v + c / 2, c * 0.27, (i + j) & 1 ? "pearl" : "gem"])); });
    return { net, bits };
  },
  cestas: (T, L, c) => {
    let net = "";
    kidRows(L, c, (i, v) => { net += T.line([-L - c, v], [L + c, v]) + T.line([v, -L - c], [v, L + c]); kidRows(L, c, (j, u) => { for (const q of [1 / 3, 2 / 3]) net += (i + j) & 1 ? T.line([u, v + c * q], [u + c, v + c * q]) : T.line([u + c * q, v], [u + c * q, v + c]); }); });
    return { net, bits: [] };
  },
  rombos: (T, L, c) => { const w = c * 0.62, h = c * 0.8, bits = []; kidRows(L, h, (i, v) => kidRows(L, 2 * w, (j, u) => bits.push([u + (i & 1 ? w : 0), v, c * 0.3, "gem"]))); return { net: kidLattice(T, L, w, h), bits: bits.map(([u, v, q, k]) => [u + w, v, q, k]) }; },
  rosetas: (T, L, c) => { const w = c * 0.85, h = c * 0.85, bits = []; kidRows(L, h, (i, v) => kidRows(L, 2 * w, (j, u) => bits.push([u + (i & 1 ? w : 0) + w, v, c * 0.36, "flower"]))); return { net: kidLattice(T, L, w, h), bits }; },
  chevrones: (T, L, c) => {
    let net = ""; const bits = [], w = c * 0.7, h = c * 0.55;
    kidRows(L, c * 1.3, (i, v) => { net += kidZig(T, L, v, w, h) + kidZig(T, L, v + c * 0.75, w, h); kidRows(L, w, (j, u) => bits.push([u, v + (j & 1 ? h : 0) + c * 0.375, c * 0.17, "pearl"])); });
    return { net, bits };
  },
  static: (T, L, c) => { let net = ""; kidRows(L, c * 0.55, (i, v) => { net += kidZig(T, L, v, c * 0.6, c * 0.5); }); return { net, bits: [] }; },
  beadlines: (T, L, c) => {
    let net = ""; const bits = [], f = (u) => Math.sin(u / (c * 0.75)) * c * 0.22;
    kidRows(L, c * 1.35, (i, v) => { net += kidWave(T, L, v, f) + kidWave(T, L, v + c * 0.75, f); kidRows(L, c * 0.66, (j, u) => bits.push([u, v + c * 0.375 + f(u), c * 0.22, "pearl"])); });
    return { net, bits };
  },
  ondas: (T, L, c) => { let net = ""; kidRows(L, c * 0.58, (i, v) => { net += kidWave(T, L, v, (u) => Math.sin(u / (c * 0.6)) * c * 0.2); }); return { net, bits: [] }; },
  ladrillos: (T, L, c) => { let net = ""; const h = c * 0.6, w = c * 1.2; kidRows(L, h, (i, v) => { net += T.line([-L - w, v], [L + w, v]); kidRows(L, w, (j, u) => { const x = u + (i & 1 ? w / 2 : 0); net += T.line([x, v], [x, v + h]); }); }); return { net, bits: [] }; },
  panal: (T, L, c) => {
    let net = ""; const bits = [], R = c * 0.56, w = Math.sqrt(3) * R;
    kidRows(L, 1.5 * R, (i, v) => kidRows(L, w, (j, u) => { const x = u + (i & 1 ? w / 2 : 0); net += T.line([x - w / 2, v + R / 2], [x - w / 2, v - R / 2], [x, v - R], [x + w / 2, v - R / 2]); bits.push([x, v, R * 0.42, "pearl"]); }));
    return { net, bits };
  },
  flechas: (T, L, c) => { let net = ""; kidRows(L, c * 1.1, (j, u) => { net += T.line([u, -L - c], [u, L + c]); kidRows(L, c * 0.55, (i, v) => { net += T.line([u, v], [u + c * 0.55, v + c * 0.45], [u + c * 1.1, v]); }); }); return { net, bits: [] }; },
};
const KID_LAND = ["escamas", "marcos", "chevrones", "beadlines", "rombos", "panal"]; // con detalle cerrado: colinas y dunas

// Relleno infantil del fondo: siempre en el hueco más grande que quede, con el
// tamaño que quepa, hasta que no sobra sitio para el más pequeño. dist(x, y) es la
// distancia al obstáculo más cercano (≤ 0 dentro de uno); setAt(x, y, chico) da los motivos.
function fillVoids(rng, frame, { stroke, dist, setAt, pad = 2.7, rMin = 3, rMax = 15 }) {
  const step = 2.5, cells = [], out = [];
  for (let y = frame.y0 + step; y < frame.y1; y += step) for (let x = frame.x0 + step; x < frame.x1; x += step) { const d = dist(x, y); if (d > rMin + pad) cells.push({ x, y, d }); }
  let last = "";
  for (let n = 0; n < 160; n++) {
    let b = null;
    for (const q of cells) if (!b || q.d > b.d) b = q;
    if (!b || b.d < rMin + pad) break;
    const R = Math.min(rMax, b.d - pad) * (b.d > 9 ? rFloat(rng, 0.8, 1) : 1), set = setAt(b.x, b.y, R < 5.5).filter((k) => k !== last);
    const kind = set[Math.floor(rng() * set.length)], [kx, ky, draw] = MOTIF_SHAPES[kind];
    last = kind;
    out.push(`<path d="${draw(b.x, b.y, R / Math.max(1, kx, ky), rFloat(rng, 0, TAU))}" fill="none" stroke="#000" stroke-width="${fmt(stroke)}" stroke-linejoin="round"/>`);
    // Los apaisados (nube) ocupan menos alto que ancho: el hueco de encima y debajo se aprovecha.
    const ex = (R * kx) / Math.max(1, kx, ky), ey = (R * ky) / Math.max(1, kx, ky);
    for (const q of cells) { const dx = Math.abs(q.x - b.x) / ex, dy = Math.abs(q.y - b.y) / ey, h = Math.hypot(dx, dy); q.d = Math.min(q.d, h < 1e-6 ? -1 : Math.hypot(q.x - b.x, q.y - b.y) * (1 - 1 / h)); }
  }
  return out.join("");
}

// Fondo infantil: nubes, corazones, estrellas, flores y soles
// cerrados y grandes, uno por hueco. free(caja) dice si el sitio está libre
// (sin figura, suelo, marco ni otro motivo); así ninguno queda cortado.
function themeMotifs(rng, frame, { stroke, free, theme }) {
  const w = frame.x1 - frame.x0, h = frame.y1 - frame.y0, U = Math.min(w, h), out = [];
  // De grandes a pequeños: los grandes toman los huecos amplios y los chicos rematan.
  const own = MOTIFS[theme], plan = own[2] || [[0.064, 3], [0.046, 3], [0.026, 4]];
  for (const [q, n] of plan) for (let i = 0; i < n; i++) {
    const r = U * q * rFloat(rng, 0.9, 1.1), t0 = rFloat(rng, 0, TAU);
    for (let t = 0; t < 40; t++) {
      const x = rFloat(rng, frame.x0, frame.x1), y = rFloat(rng, frame.y0, frame.y1);
      const set = own[q < 0.03 ? 1 : 0], [kx, ky, draw] = MOTIF_SHAPES[set[(i + t) % set.length]];
      if (!free({ x0: x - r * kx, x1: x + r * kx, y0: y - r * ky, y1: y + r * ky })) continue;
      out.push(`<path d="${draw(x, y, r, t0)}" fill="none" stroke="#000" stroke-width="${fmt(stroke)}" stroke-linejoin="round"/>`);
      break;
    }
  }
  return out.join("");
}

// Motivos de los libros con fondo de tangles: tema → [medianos, remates, reparto
// (tamaño, cuántos) si no es el común]. Biología lleva menos: sus figuras son finas
// y perdían contraste con el fondo.
const MOTIFS = {
  dino: [["egg", "fern", "paw", "fern"], ["pearl", "drop"]],
  ocean: [["shell", "bubble", "star", "bubble"], ["pearl", "drop", "pearl"]],
  bio: [["molecule", "bubble", "hexa"], ["pearl", "drop"], [[0.064, 1], [0.05, 3], [0.028, 2]]],
  cryptids: [["moon", "star", "spark"], ["spark", "pearl", "spark"]],
  tarot: [["star", "moon", "spark"], ["spark", "pearl", "spark"]],
  cats: [["heart", "flower", "bubble"], ["pearl", "spark", "drop"]],
  birds: [["flower", "butterfly", "fern"], ["drop", "pearl"]],
  christmas: [["star", "spark", "heart"], ["pearl", "spark"]],
  nature: [["flower", "butterfly", "heart"], ["pearl", "drop", "spark"]],
};

// Mapa: tema → generador de fondo temático.
// Marco entero, para páginas sin figura; con figura, el dibujo espera a saber dónde
// está (themeMotifs con su propio `free`). Infantil no dibuja nada aquí.
const freeInFrame = (frame, gap = 3) => {
  const taken = [];
  return (q) => {
    if (q.x0 < frame.x0 + gap || q.x1 > frame.x1 - gap || q.y0 < frame.y0 + gap || q.y1 > frame.y1 - gap) return false;
    if (taken.some((b) => q.x0 < b.x1 + gap && q.x1 > b.x0 - gap && q.y0 < b.y1 + gap && q.y1 > b.y0 - gap)) return false;
    return !!taken.push(q);
  };
};
const THEME_BG_GENERATORS = {
  ...Object.fromEntries(Object.keys(MOTIFS).map((theme) => [theme, (rng, frame, o) => themeMotifs(rng, frame, { stroke: o._stroke, free: freeInFrame(frame), theme })])),
  kids: () => "",
};

// Fracción del marco que cubre la silueta encajada (centrada): por debajo, la
// figura es delgada o apaisada (neurona, diplodoco, Nessie, mosasaurio) y en
// «offset» apenas se encoge (antes quedaba diminuta en un mar de fondo).
const SMALL_FIGURE_COVER = 0.15;

/* ======================= Geometría de formas ======================= */

// Formas como comandos [["M",x,y],["C",...],["Q",...],["L",...],["Z"]] en
// unidades de la figura (y hacia abajo). tf(u,v) → [x,y] de página.
function emitPath(b, cmds, tf) {
  for (const c of cmds) {
    const [op, ...a] = c;
    if (op === "M") b.moveTo(...tf(a[0], a[1]));
    else if (op === "L") b.lineTo(...tf(a[0], a[1]));
    else if (op === "Q") b.quadTo(...tf(a[0], a[1]), ...tf(a[2], a[3]));
    else if (op === "C") b.cubicTo(...tf(a[0], a[1]), ...tf(a[2], a[3]), ...tf(a[4], a[5]));
    else if (op === "Z") b.close();
  }
  return b;
}

// Área de la unión de varias siluetas (cada grupo = piezas de una silueta, paridad par-impar
// dentro de cada grupo y unión entre grupos), medida con una rejilla sobre su caja.
function unionAreaUnit(groups, box, N = 260) {
  const dx = (box.x1 - box.x0) / N, dy = (box.y1 - box.y0) / N;
  const inside = (x, y) => {
    for (const rings of groups) {
      let par = 0;
      for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const a = r[i], b = r[j];
        if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) par ^= 1;
      }
      if (par) return true;
    }
    return false;
  };
  let hits = 0;
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) if (inside(box.x0 + (i + 0.5) * dx, box.y0 + (k + 0.5) * dy)) hits++;
  return hits * dx * dy;
}

// Puntos de los contornos a no más de `step` entre sí: en un lado recto largo
// (maceta, caja) solo había vértices en las esquinas y la distancia fallaba.
function denseRings(rings, step) {
  const out = [];
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / step));
    for (let k = 0; k < n; k++) out.push({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n });
  }
  return out;
}

// Recorta un polígono (cóncavo o no) a un rectángulo (Sutherland–Hodgman).
// El fondo se recorta así, en geometría: resvg pierde contenido cuando un
// clipPath de marco envuelve otros recortes con contenido girado.
function clipToRect(poly, r) {
  const edges = [
    [(p) => p.x >= r.x0, (a, b) => ({ x: r.x0, y: a.y + ((b.y - a.y) * (r.x0 - a.x)) / (b.x - a.x) })],
    [(p) => p.x <= r.x1, (a, b) => ({ x: r.x1, y: a.y + ((b.y - a.y) * (r.x1 - a.x)) / (b.x - a.x) })],
    [(p) => p.y >= r.y0, (a, b) => ({ x: a.x + ((b.x - a.x) * (r.y0 - a.y)) / (b.y - a.y), y: r.y0 })],
    [(p) => p.y <= r.y1, (a, b) => ({ x: a.x + ((b.x - a.x) * (r.y1 - a.y)) / (b.y - a.y), y: r.y1 })],
  ];
  let out = poly;
  for (const [ins, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[(i + src.length - 1) % src.length], b = src[i];
      if (ins(b)) { if (!ins(a)) out.push(cut(a, b)); out.push(b); } else if (ins(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}

// Un sector que cae fuera del marco no tiene puntos: sin trazo («M Z» no es válido).
const polyD = (pts) => !pts.length ? "" : `M ${pts.map((p) => `${fmt(p.x)} ${fmt(p.y)}`).join(" L ")} Z`;

/* ============================ Figuras ============================ */
// parts: regiones grandes que se subdividen con strings (spec: ángulo de los
//   strings, nº de cortes en cada familia, forma de la familia B).
// back / front: piezas con un tangle propio (sin subdividir) por detrás o por
//   delante de las partes. deco: detalles de línea (ojos, pico, bigotes...).
// silhouette: piezas que forman el contorno exterior (para las auras).

const BF_UP = [["M", 0.05, -0.08], ["C", 0.25, -0.88, 0.98, -0.98, 0.98, -0.46], ["C", 0.98, -0.14, 0.62, 0.02, 0.05, 0.02], ["Z"]];
const BF_LOW = [["M", 0.05, 0.06], ["C", 0.46, 0.04, 0.82, 0.26, 0.72, 0.62], ["C", 0.62, 0.94, 0.26, 0.82, 0.05, 0.22], ["Z"]];
const BF_BODY = ell(0, 0.08, 0.065, 0.5);

const HEART = [["M", 0, 0.92], ["C", -0.15, 0.78, -1, 0.22, -1, -0.35], ["C", -1, -0.8, -0.66, -1, -0.4, -1],
  ["C", -0.2, -1, -0.05, -0.88, 0, -0.68], ["C", 0.05, -0.88, 0.2, -1, 0.4, -1], ["C", 0.66, -1, 1, -0.8, 1, -0.35],
  ["C", 1, 0.22, 0.15, 0.78, 0, 0.92], ["Z"]];

const PETAL = [["M", 0, -0.16], ["C", 0.24, -0.38, 0.27, -0.8, 0, -1], ["C", -0.27, -0.8, -0.24, -0.38, 0, -0.16], ["Z"]];

// Hoja con punta aguda arriba y base redondeada (el tallo sale de la base).
const LEAF = [["M", 0, 0.82], ["C", 0.25, 0.86, 0.64, 0.62, 0.64, 0.15], ["C", 0.64, -0.35, 0.3, -0.7, 0, -1],
  ["C", -0.3, -0.7, -0.64, -0.35, -0.64, 0.15], ["C", -0.64, 0.62, -0.25, 0.86, 0, 0.82], ["Z"]];

// Ojo zentangle: anillos + corona de pétalos + brillo (todo contorno).
function eyeDeco(u, v, r, petals = 12) {
  const out = [{ cmds: ell(u, v, r), fill: W }];
  const pet = [];
  for (let k = 0; k < petals; k++) {
    const a = (k / petals) * TAU, a1 = a + TAU / petals;
    const p0 = [u + Math.cos(a) * r * 0.7, v + Math.sin(a) * r * 0.7], p1 = [u + Math.cos(a1) * r * 0.7, v + Math.sin(a1) * r * 0.7];
    const am = (a + a1) / 2;
    pet.push(["M", ...p0], ["Q", u + Math.cos(am) * r * 1.02, v + Math.sin(am) * r * 1.02, ...p1]);
  }
  out.push({ cmds: pet, fill: "none" }, { cmds: ell(u, v, r * 0.7), fill: "none" }, { cmds: ell(u, v, r * 0.4), fill: W },
    { cmds: ell(u + r * 0.13, v - r * 0.13, r * 0.12), fill: W });
  return out;
}

/* ---- Figuras añadidas: elefante, caracol, pájaro, ballena, libélula,
   hongo, árbol y luna ---- */

// Estrella de cinco puntas (contorno).
const starCmds = (cx, cy, ro, ri = ro * 0.45, rot = 0) => {
  const out = [];
  for (let k = 0; k < 10; k++) {
    const a = rot - Math.PI / 2 + (k * Math.PI) / 5, rad = k % 2 ? ri : ro;
    out.push([k ? "L" : "M", cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return [...out, ["Z"]];
};

// Caracol: concha de círculos tangentes que giran (se lee como espiral) y pie.
const SNAIL_SHELL = [[-0.22, -0.12, 0.62]];
{
  let [x, y, r] = SNAIL_SHELL[0], a = 0.6;
  for (const k of [0.68, 0.64, 0.56]) { const r2 = r * k; x += Math.cos(a) * (r - r2); y += Math.sin(a) * (r - r2); r = r2; SNAIL_SHELL.push([x, y, r]); a += Math.PI / 2; }
}

// Libélula (simétrica): dos alas largas por lado.
// Alas estrechadas (×0.78 en x): así la figura llena la página en alto.
const DF_UP = xform([["M", 0.06, -0.42], ["C", 0.3, -0.7, 0.9, -0.8, 1.02, -0.56], ["C", 1.08, -0.38, 0.62, -0.28, 0.06, -0.32], ["Z"]], 0, 0, 0, 0.78, 1);
const DF_LOW = xform([["M", 0.06, -0.26], ["C", 0.42, -0.22, 0.98, -0.18, 0.98, 0.04], ["C", 0.94, 0.2, 0.46, 0.06, 0.06, -0.17], ["Z"]], 0, 0, 0, 0.78, 1);
const DF_TAIL = [["M", 0, -0.22], ["C", 0.07, -0.1, 0.06, 0.6, 0, 0.98], ["C", -0.06, 0.6, -0.07, -0.1, 0, -0.22], ["Z"]];


// Luna creciente y estrellas.
const MOON = (() => {
  const R = 0.9, cx2 = 0.4, cy2 = -0.2, r2 = 0.74;
  // Intersecciones de las dos circunferencias.
  const d = Math.hypot(cx2, cy2), a = (R * R - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(R * R - a * a);
  const ux = cx2 / d, uy = cy2 / d, mx = ux * a, my = uy * a;
  const p1 = [mx - uy * h, my + ux * h], p2 = [mx + uy * h, my - ux * h];
  let o0 = Math.atan2(p1[1], p1[0]), o1 = Math.atan2(p2[1], p2[0]);
  while (o1 <= o0) o1 += Math.PI * 2; // arco exterior largo, por la izquierda
  let i0 = Math.atan2(p2[1] - cy2, p2[0] - cx2), i1 = Math.atan2(p1[1] - cy2, p1[0] - cx2);
  while (i1 >= i0) i1 -= Math.PI * 2; // arco interior, de vuelta
  return [["M", ...p1], ...arcCmds(0, 0, R, o0, o1), ...arcCmds(cx2, cy2, r2, i0, i1), ["Z"]];
})();
const MOON_STARS = [starCmds(0.62, 0.22, 0.2, 0.09, 0.1), starCmds(0.66, -0.6, 0.12, 0.055, -0.2), starCmds(1.02, -0.12, 0.1, 0.045, 0.3)];

/* ---- Figuras para adultos (sin caritas) y composiciones abstractas ---- */

// Nautilus: espiral logarítmica (crece ×3 por vuelta) dividida en cámaras
// con tabiques curvos. Vuelta exterior: 9 cámaras; interior: 7.
const NAUT = (() => {
  const b = Math.log(3) / (2 * Math.PI), r = (t) => Math.exp(b * t);
  const P = (t, rad) => [Math.cos(t) * rad, Math.sin(t) * rad];
  const sept = (t0, steps = 8) => Array.from({ length: steps + 1 }, (_, i) => { const f = i / steps, t = t0 + 0.3 * f; return P(t, r(t - 2 * Math.PI) + f * (r(t) - r(t - 2 * Math.PI))); });
  const chamber = (ta, tb) => {
    const outer = [], inner = [];
    for (let i = 0; i <= 10; i++) { const t = ta + 0.3 + ((tb - ta) * i) / 10; outer.push(P(t, r(t))); }
    for (let i = 0; i <= 10; i++) { const t = tb - ((tb - ta) * i) / 10; inner.push(P(t, r(t - 2 * Math.PI))); }
    return polyCmds([...outer, ...sept(tb).reverse().slice(1), ...inner.slice(1), ...sept(ta).slice(1)]);
  };
  const cut = (t0, t1, n) => Array.from({ length: n }, (_, k) => chamber(t0 + ((t1 - t0) * k) / n, t0 + ((t1 - t0) * (k + 1)) / n));
  const outerCh = cut(-2 * Math.PI - 0.3, -0.3, 9), innerCh = cut(-4 * Math.PI - 0.3, -2 * Math.PI - 0.3, 7);
  const shell = [];
  for (let i = 0; i <= 120; i++) { const t = -2 * Math.PI + (2 * Math.PI * i) / 120; shell.push(P(t, r(t))); }
  return { outerCh, innerCh, shell: polyCmds(shell), core: ell(0, 0, r(-4 * Math.PI) * 1.1) };
})();

// Mano hamsa (simétrica; mitad derecha con medio dedo central).
const HAMSA = [["M", 0, -0.96], ["C", 0.08, -0.98, 0.13, -0.93, 0.13, -0.8], ["L", 0.13, -0.3], ["L", 0.18, -0.3], ["L", 0.18, -0.74],
  ["C", 0.18, -0.88, 0.37, -0.88, 0.37, -0.74], ["L", 0.37, -0.28], ["L", 0.41, -0.28], ["C", 0.48, -0.4, 0.55, -0.5, 0.62, -0.56],
  ["C", 0.73, -0.62, 0.8, -0.5, 0.73, -0.4], ["C", 0.63, -0.25, 0.56, -0.05, 0.56, 0.15], ["C", 0.56, 0.55, 0.3, 0.86, 0, 0.9], ["Z"]];

// Ánfora (simétrica) con asas.
const VASE = [["M", 0, -0.95], ["L", 0.24, -0.95], ["C", 0.21, -0.86, 0.15, -0.8, 0.15, -0.68], ["C", 0.15, -0.5, 0.6, -0.4, 0.62, 0.05],
  ["C", 0.64, 0.45, 0.36, 0.7, 0.2, 0.78], ["L", 0.25, 0.94], ["L", 0, 0.94], ["Z"]];
const VASE_HANDLE = [["M", 0.15, -0.62], ["C", 0.46, -0.78, 0.66, -0.56, 0.52, -0.3], ["L", 0.43, -0.35], ["C", 0.53, -0.53, 0.42, -0.64, 0.17, -0.52], ["Z"]];


// Gotas y orbes (abstracto, piezas que se solapan).
const DROP = [["M", 0, -1], ["C", 0.15, -0.55, 0.78, -0.05, 0.78, 0.42], ["C", 0.78, 0.8, 0.42, 1, 0, 1], ["C", -0.42, 1, -0.78, 0.8, -0.78, 0.42], ["C", -0.78, -0.05, -0.15, -0.55, 0, -1], ["Z"]];
const DROPS = [xform(DROP, -0.2, 0.15, -0.35, 0.62), xform(DROP, 0.5, -0.45, 0.5, 0.34), xform(DROP, 0.45, 0.62, 0.15, 0.26)];
const ORBS = [ell(-0.3, -0.35, 0.55), ell(0.45, 0.15, 0.42), ell(-0.15, 0.55, 0.36), ell(0.52, -0.62, 0.22), ell(-0.72, 0.28, 0.18)];

// Cristales: tres gemas alargadas de distinta altura.
const GEM = [["M", 0, -1], ["L", 0.42, -0.6], ["L", 0.48, 0.45], ["L", 0, 1], ["L", -0.48, 0.45], ["L", -0.42, -0.6], ["Z"]];
const GEM_TABLE = [["M", 0, -0.6], ["L", 0.2, -0.25], ["L", 0, 0.55], ["L", -0.2, -0.25], ["Z"]];
const GEMS = [[0, 0, 0, 0.6], [-0.55, 0.3, -0.35, 0.42], [0.58, 0.35, 0.3, 0.38]];

/* ---- Ciencia: biología ---- */

// Neurona: soma con núcleo, dendritas ramificadas, axón con vainas de
// mielina y terminales con botones sinápticos.
const NEURON = (() => {
  const soma = [["M", -0.38, 0], ["C", -0.38, -0.2, -0.52, -0.3, -0.62, -0.26], ["C", -0.78, -0.24, -0.86, -0.1, -0.82, 0.04],
    ["C", -0.8, 0.2, -0.66, 0.3, -0.52, 0.26], ["C", -0.42, 0.22, -0.38, 0.12, -0.38, 0], ["Z"]];
  const dends = [
    taper(qpts([-0.7, -0.2], [-0.8, -0.5], [-0.98, -0.72]), 0.05, 0.012), taper(qpts([-0.86, -0.62], [-0.82, -0.8], [-0.72, -0.95]), 0.022, 0.01),
    taper(qpts([-0.55, -0.25], [-0.45, -0.55], [-0.5, -0.88]), 0.045, 0.012), taper(qpts([-0.47, -0.6], [-0.3, -0.7], [-0.24, -0.86]), 0.022, 0.01),
    taper(qpts([-0.8, 0.02], [-0.95, 0.02], [-1.06, -0.2]), 0.045, 0.012),
    taper(qpts([-0.75, 0.2], [-0.9, 0.5], [-1.0, 0.7]), 0.05, 0.012), taper(qpts([-0.9, 0.48], [-0.78, 0.66], [-0.8, 0.86]), 0.022, 0.01),
    taper(qpts([-0.55, 0.25], [-0.5, 0.55], [-0.6, 0.9]), 0.045, 0.012),
  ];
  const axonPts = qpts([-0.4, 0.02], [0.15, -0.2], [0.72, 0.1], 24);
  const axon = taper(axonPts, 0.035, 0.03);
  const sheaths = [5, 9, 13, 17].map((i) => {
    const [x, y] = axonPts[i], [x2, y2] = axonPts[i + 2], ang = Math.atan2(y2 - y, x2 - x);
    return xform(ell(0, 0, 0.12, 0.065), (x + x2) / 2, (y + y2) / 2, ang);
  });
  const terms = [taper(qpts([0.7, 0.1], [0.85, -0.05], [0.95, -0.3]), 0.025, 0.012), taper(qpts([0.7, 0.1], [0.9, 0.12], [1.02, 0.02]), 0.025, 0.012),
    taper(qpts([0.7, 0.1], [0.82, 0.3], [0.9, 0.45]), 0.025, 0.012)];
  const buttons = [ell(0.95, -0.33, 0.05), ell(1.04, 0.0, 0.05), ell(0.9, 0.49, 0.05)];
  return { soma, dends, axon, sheaths, terms, buttons };
})();

// Doble hélice de ADN: dos hebras que se cruzan y peldaños (pares de bases).
const DNA = (() => {
  const strand = (ph) => {
    const pts = Array.from({ length: 61 }, (_, i) => { const y = -1 + (2 * i) / 60; return [0.38 * Math.sin(Math.PI * 1.25 * y + ph), y]; });
    return taper(pts, 0.075, 0.075);
  };
  const rungs = [];
  for (let k = 0; k < 14; k++) {
    const y = -0.93 + k * 0.143, xa = 0.38 * Math.sin(Math.PI * 1.25 * y), xb = -xa;
    if (Math.abs(xa - xb) < 0.24) continue;
    const x0 = Math.min(xa, xb) + 0.05, x1 = Math.max(xa, xb) - 0.05;
    rungs.push([["M", x0, y - 0.03], ["L", x1, y - 0.03], ["L", x1, y + 0.03], ["L", x0, y + 0.03], ["Z"]]);
  }
  return { a: strand(0), b: strand(Math.PI), rungs };
})();

// Célula vegetal: pared poligonal, citoplasma, vacuola, núcleo, cloroplastos.
const PCELL_WALL = [["M", -0.5, -0.95], ["L", 0.52, -0.92], ["L", 0.95, -0.2], ["L", 0.9, 0.62], ["L", 0.42, 0.98], ["L", -0.55, 0.95], ["L", -0.95, 0.3], ["L", -0.9, -0.5], ["Z"]];
const PCELL_IN = xform(PCELL_WALL, 0, 0, 0, 0.88);
const PCELL_VAC = [["M", -0.1, -0.35], ["C", 0.3, -0.5, 0.65, -0.3, 0.62, 0.1], ["C", 0.6, 0.5, 0.25, 0.7, -0.05, 0.55], ["C", -0.35, 0.4, -0.4, -0.2, -0.1, -0.35], ["Z"]];
const PCELL_NUC = ell(-0.48, -0.42, 0.2);
const PCELL_CHL = [[-0.62, 0.18, 0.4], [-0.45, 0.6, -0.3], [0.1, 0.78, 0.1], [0.66, 0.5, 1.1], [0.7, -0.45, 0.8], [0.15, -0.68, 0.0]].map(([x, y, r]) => xform(ell(0, 0, 0.14, 0.075), x, y, r));

// Célula animal: membrana, núcleo con nucléolo, mitocondrias, Golgi, vesículas.
const ACELL = [["M", 0, -0.92], ["C", 0.55, -0.95, 0.95, -0.55, 0.92, -0.02], ["C", 0.9, 0.5, 0.52, 0.92, 0, 0.9], ["C", -0.55, 0.88, -0.95, 0.5, -0.92, 0], ["C", -0.9, -0.55, -0.5, -0.9, 0, -0.92], ["Z"]];
const ACELL_IN = xform(ACELL, 0, 0, 0, 0.9);
const ACELL_NUC = ell(-0.08, -0.05, 0.32, 0.28);
const ACELL_MITO = [[0.5, -0.45, 0.6], [-0.55, 0.4, -0.4], [0.45, 0.5, 2.4]].map(([x, y, r]) => xform(ell(0, 0, 0.17, 0.08), x, y, r));
const ACELL_GOLGI = [0.0, 0.07, 0.14].map((d) => taper(qpts([-0.62, -0.42 + d], [-0.45, -0.62 + d], [-0.22, -0.6 + d]), 0.025, 0.025));
const ACELL_VES = [ell(-0.2, 0.62, 0.05), ell(0.12, 0.68, 0.045), ell(0.62, 0.05, 0.05)];

// Virus: cápside icosaédrica (hexágono con caras), espículas y cola.
const VIRUS_HEAD = [["M", 0, -0.72], ["L", 0.5, -0.45], ["L", 0.5, 0.1], ["L", 0, 0.37], ["L", -0.5, 0.1], ["L", -0.5, -0.45], ["Z"]];
const VIRUS_TAIL = [["M", -0.08, 0.37], ["L", 0.08, 0.37], ["L", 0.08, 0.72], ["L", -0.08, 0.72], ["Z"]];
const VIRUS_LEGS = [-1, 1].flatMap((m) => [taper([[0.06 * m, 0.72], [0.4 * m, 0.82], [0.55 * m, 1.0]], 0.025, 0.02), taper([[0.04 * m, 0.72], [0.2 * m, 0.86], [0.25 * m, 1.02]], 0.025, 0.02)]);
const VIRUS_FACES = [[["M", 0, -0.72], ["L", 0, -0.18], ["L", 0.5, -0.45], ["Z"]], [["M", 0, -0.18], ["L", 0.5, 0.1], ["L", 0, 0.37], ["Z"]], [["M", 0, -0.18], ["L", -0.5, -0.45], ["L", -0.5, 0.1], ["Z"]]];

/* ---- Ciencia: dinosaurios (de perfil, miran a la derecha) ---- */

/* ---- Más prehistoria ---- */

const MOSA = [["M", 1.0, 0.0], ["C", 0.9, -0.14, 0.6, -0.2, 0.3, -0.18], ["C", -0.1, -0.16, -0.5, -0.06, -0.8, 0.0], ["L", -1.0, -0.22], ["L", -0.92, 0.04], ["L", -1.0, 0.16],
  ["L", -0.8, 0.06], ["C", -0.5, 0.12, -0.1, 0.16, 0.3, 0.14], ["C", 0.6, 0.12, 0.88, 0.08, 1.0, 0.0], ["Z"]];
// Cuerpo más grueso (×1.7 en alto): delgado se leía como un pez espada.
MOSA.splice(0, MOSA.length, ...xform(MOSA.slice(), 0, 0, 0, 1, 1.7));

// Amonite: espiral con costillas (como el nautilus, más vueltas y más cámaras).
const AMMO = (() => {
  const b = Math.log(2.2) / (2 * Math.PI), r = (t) => Math.exp(b * t);
  const P = (t, rad) => [Math.cos(t) * rad, Math.sin(t) * rad];
  const ch = [];
  const n = 12;
  for (let turn = 0; turn < 3; turn++) for (let k = 0; k < n; k++) {
    const ta = -2 * Math.PI * (turn + 1) + (2 * Math.PI * k) / n, tb = ta + (2 * Math.PI) / n;
    const outer = [], inner = [];
    for (let i = 0; i <= 6; i++) { const t = ta + ((tb - ta) * i) / 6; outer.push(P(t, r(t))); inner.unshift(P(t, r(t - 2 * Math.PI))); }
    ch.push(polyCmds([...outer, ...inner]));
  }
  const shell = [];
  for (let i = 0; i <= 120; i++) { const t = -2 * Math.PI + (2 * Math.PI * i) / 120; shell.push(P(t, r(t))); }
  return { ch, shell: polyCmds(shell), core: ell(0, 0, r(-6 * Math.PI) * 1.05) };
})();

/* ---- Más biología ---- */

/* ---- Más figuras para adultos (temas del nicho: flores, mar, animales
   elegantes, hogar acogedor, celeste) ---- */

// Rosa vista desde arriba: anillos de pétalos que se solapan.
const ROSE = (() => {
  const petals = [];
  const ring = (n, R, w, h, a0) => { for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU; petals.push(xform(ell(0, 0, w, h), Math.cos(a) * R, Math.sin(a) * R, a + Math.PI / 2)); } };
  ring(7, 0.62, 0.38, 0.3, 0.2); ring(6, 0.38, 0.3, 0.24, 0.6); ring(5, 0.17, 0.2, 0.16, 1.1);
  return petals;
})();
const ROSE_LEAVES = [xform(LEAF, 0.72, 0.72, -0.8, 0.28, 0.38), xform(LEAF, -0.75, 0.68, 0.8, 0.26, 0.36)];

// Suculenta (roseta) en maceta.
// Hojas carnosas redondeadas en abanico (echeveria vista de lado).
const SUCC = (() => {
  const out = [];
  for (const [n, L, w, spread] of [[7, 0.78, 0.21, 1.45], [5, 0.56, 0.17, 1.0], [3, 0.36, 0.13, 0.55]])
    for (let k = 0; k < n; k++) { const r = -spread + (2 * spread * k) / (n - 1); out.push(xform(ell(0, -L / 2, w, L / 2), 0, 0.22, r)); }
  return out;
})();
const SUCC_POT = [["M", -0.5, 0.35], ["L", 0.5, 0.35], ["L", 0.4, 0.98], ["L", -0.4, 0.98], ["Z"]];
const SUCC_RIM = [["M", -0.56, 0.24], ["L", 0.56, 0.24], ["L", 0.56, 0.4], ["L", -0.56, 0.4], ["Z"]];

// Pulpo: cabeza y ocho tentáculos ondulados.
const OCTO_HEAD = [["M", -0.42, -0.1], ["C", -0.5, -0.6, -0.24, -0.92, 0, -0.92], ["C", 0.24, -0.92, 0.5, -0.6, 0.42, -0.1], ["C", 0.3, 0.06, -0.3, 0.06, -0.42, -0.1], ["Z"]];
const OCTO_ARMS = [-0.36, -0.26, -0.15, -0.05, 0.05, 0.15, 0.26, 0.36].map((x0, k) => {
  const dir = x0 < 0 ? -1 : 1, spread = Math.abs(x0) * 2.2;
  const pts = Array.from({ length: 18 }, (_, i) => { const t = i / 17; return [x0 + dir * spread * t * 0.9 + 0.07 * Math.sin(t * 7 + k), -0.04 + t * (0.95 - Math.abs(x0) * 0.6) - 0.15 * Math.sin(t * 3.2) * t]; });
  return taper(pts, 0.07, 0.015);
});

// Lobo aullando (silueta sentada, mira arriba a la derecha).
const WOLF = [["M", -0.5, 0.95], ["C", -0.56, 0.6, -0.5, 0.25, -0.3, 0.0], ["C", -0.18, -0.18, -0.05, -0.35, 0.05, -0.55], ["L", 0.04, -0.74], ["L", 0.14, -0.62],
  ["C", 0.2, -0.66, 0.24, -0.7, 0.28, -0.72], ["L", 0.3, -0.9], ["L", 0.38, -0.7], ["C", 0.5, -0.72, 0.62, -0.82, 0.72, -0.92], ["L", 0.76, -0.86],
  ["C", 0.68, -0.72, 0.6, -0.6, 0.5, -0.52], ["C", 0.4, -0.42, 0.3, -0.3, 0.26, -0.1], ["C", 0.24, 0.1, 0.3, 0.35, 0.32, 0.6], ["L", 0.36, 0.95],
  ["L", 0.2, 0.95], ["L", 0.14, 0.62], ["L", 0.06, 0.95], ["Z"]];
const WOLF_TAIL = [["M", -0.42, 0.75], ["C", -0.7, 0.8, -0.95, 0.9, -1.0, 0.98], ["C", -0.8, 1.0, -0.6, 0.98, -0.42, 0.93], ["Z"]];

// Cabeza de caballo con crin.
const HORSE = [["M", -0.3, 0.95], ["C", -0.32, 0.5, -0.25, 0.1, -0.1, -0.25], ["C", 0.0, -0.5, 0.1, -0.65, 0.2, -0.72], ["L", 0.2, -0.9], ["L", 0.3, -0.74],
  ["C", 0.45, -0.7, 0.58, -0.5, 0.7, -0.25], ["C", 0.8, -0.05, 0.86, 0.1, 0.82, 0.18], ["C", 0.76, 0.26, 0.64, 0.24, 0.55, 0.16], ["C", 0.45, 0.06, 0.35, 0.0, 0.28, 0.06],
  ["C", 0.25, 0.35, 0.35, 0.65, 0.45, 0.95], ["Z"]];
const HORSE_MANE = [["M", 0.15, -0.7], ["C", -0.15, -0.55, -0.35, -0.2, -0.42, 0.2], ["C", -0.48, 0.5, -0.45, 0.75, -0.42, 0.95], ["L", -0.3, 0.95],
  ["C", -0.32, 0.5, -0.25, 0.1, -0.1, -0.25], ["C", 0.0, -0.5, 0.08, -0.62, 0.15, -0.7], ["Z"]];

// Sol radiante (rayos ondulados alternos).
const SUN_RAYS = Array.from({ length: 12 }, (_, k) => {
  const a = (k / 12) * TAU, L = k % 2 ? 0.88 : 1.0;
  return xform([["M", -0.09, 0], ["C", -0.12, -0.3, 0.05, -0.5, 0, -1], ["C", 0.12, -0.5, 0.12, -0.3, 0.09, 0], ["Z"]], Math.cos(a - Math.PI / 2) * 0.48, Math.sin(a - Math.PI / 2) * 0.48, a, 1, L * 0.55);
});

/* ---- Críptidos del mundo (criaturas del folclore, dibujo original) ---- */


// Chupacabras (México / Puerto Rico): espalda con púas, patas finas.
const CHUPA = [["M", -0.8, 0.1], ["C", -0.55, -0.1, -0.3, -0.25, 0.0, -0.28], ["C", 0.3, -0.3, 0.5, -0.4, 0.62, -0.52], ["L", 0.6, -0.7], ["L", 0.72, -0.58], ["C", 0.85, -0.55, 0.95, -0.45, 0.98, -0.36],
  ["L", 0.82, -0.32], ["C", 0.7, -0.3, 0.6, -0.2, 0.52, -0.08], ["L", 0.55, 0.3], ["L", 0.62, 0.62], ["L", 0.5, 0.62], ["L", 0.42, 0.32], ["L", 0.38, 0.05],
  ["C", 0.1, 0.1, -0.15, 0.1, -0.35, 0.05], ["L", -0.4, 0.35], ["L", -0.3, 0.62], ["L", -0.42, 0.62], ["L", -0.55, 0.32], ["L", -0.6, 0.12], ["Z"]];
const CHUPA_SPIKES = Array.from({ length: 7 }, (_, k) => { const x = -0.5 + k * 0.16, y = -0.2 - 0.12 * Math.sin((k / 6) * Math.PI); return [["M", x - 0.06, y + 0.06], ["L", x, y - 0.18], ["L", x + 0.06, y + 0.06], ["Z"]]; });

// Kraken (Escandinavia): tentáculos que salen del mar y rodean un barco.
// Cada tentáculo sube ondulando y termina en un rizo (espiral hacia dentro).
const KRAKEN_ARMS = [[-0.78, 0.0, 1.25], [-0.36, 0.8, 1.45], [0.32, 1.6, 1.4], [0.78, 2.4, 1.2]].map(([x0, ph, len]) => {
  const dir = x0 < 0 ? 1 : -1;
  const pts = Array.from({ length: 26 }, (_, i) => { const t = i / 25; return [x0 + dir * 0.18 * Math.sin(t * 5 + ph), 0.62 - t * len]; });
  const [tx, ty] = pts[pts.length - 1];
  for (let i = 1; i <= 14; i++) { const a = Math.PI + dir * (i / 14) * Math.PI * 1.6, r = 0.16 * (1 - i / 18); pts.push([tx + dir * 0.16 + Math.cos(a) * r * dir, ty + Math.sin(a) * r]); }
  return taper(pts, 0.085, 0.012);
});
// Ventosas a lo largo del lado interior de cada tentáculo.
const KRAKEN_SUCKERS = [[-0.78, 0.0, 1.25], [-0.36, 0.8, 1.45], [0.32, 1.6, 1.4], [0.78, 2.4, 1.2]].flatMap(([x0, ph, len]) => {
  const dir = x0 < 0 ? 1 : -1;
  return [0.18, 0.34, 0.5, 0.66].map((t) => { const x = x0 + dir * 0.18 * Math.sin(t * 5 + ph), y = 0.62 - t * len; return ell(x + dir * 0.035, y, 0.028 * (1 - t * 0.5)); });
});
const KRAKEN_SEA = [["M", -1.0, 0.55], ["Q", -0.75, 0.45, -0.5, 0.55], ["Q", -0.25, 0.65, 0, 0.55], ["Q", 0.25, 0.45, 0.5, 0.55], ["Q", 0.75, 0.65, 1.0, 0.55], ["L", 1.0, 0.95], ["L", -1.0, 0.95], ["Z"]];
const KRAKEN_SHIP = [["M", -0.28, 0.42], ["L", 0.28, 0.42], ["L", 0.2, 0.55], ["L", -0.2, 0.55], ["Z"]];
const KRAKEN_SAIL = [["M", 0.0, 0.0], ["C", 0.16, 0.1, 0.18, 0.28, 0.0, 0.4], ["Z"]];

// Yeti (Himalaya): de frente, hombros macizos, brazos largos hasta las rodillas.
const YETI_PTS = [[0, -0.97], [0.16, -0.93], [0.24, -0.8], [0.3, -0.68], [0.52, -0.62], [0.68, -0.46], [0.78, -0.16], [0.84, 0.2], [0.84, 0.5], [0.76, 0.62],
  [0.64, 0.56], [0.6, 0.3], [0.56, 0.38], [0.54, 0.86], [0.6, 0.97], [0.18, 0.97], [0.14, 0.62], [0.05, 0.5]];
const YETI2 = smoothPoly([...YETI_PTS, ...YETI_PTS.slice(1).reverse().map(([x, y]) => [-x, y])]);
const YETI2_FACE = [["M", 0, -0.86], ["C", 0.13, -0.86, 0.17, -0.76, 0.15, -0.66], ["C", 0.13, -0.56, 0.07, -0.52, 0, -0.52], ["C", -0.07, -0.52, -0.13, -0.56, -0.15, -0.66],
  ["C", -0.17, -0.76, -0.13, -0.86, 0, -0.86], ["Z"]];
const YETI2_CHEST = ell(0, -0.18, 0.3, 0.26);
// Ovni: platillo con cúpula, luces y rayo de abducción.
const UFO_DISC = [["M", -0.95, -0.12], ["C", -0.9, -0.3, -0.5, -0.38, 0, -0.38], ["C", 0.5, -0.38, 0.9, -0.3, 0.95, -0.12], ["C", 0.9, 0.05, 0.5, 0.12, 0, 0.12],
  ["C", -0.5, 0.12, -0.9, 0.05, -0.95, -0.12], ["Z"]];
const UFO_DOME = [["M", -0.42, -0.34], ["C", -0.42, -0.72, -0.2, -0.85, 0, -0.85], ["C", 0.2, -0.85, 0.42, -0.72, 0.42, -0.34], ["Z"]];
const UFO_BEAM = [["M", -0.22, 0.1], ["L", 0.22, 0.1], ["L", 0.62, 0.95], ["L", -0.62, 0.95], ["Z"]];
const UFO_LIGHTS = [-0.7, -0.42, -0.14, 0.14, 0.42, 0.7].map((x) => ell(x, -0.1 + Math.abs(x) * 0.04, 0.06, 0.045));
// Yeti (Himalaya): figura maciza de frente, brazos largos (simétrico).
// Diablo de Jersey: cuerpo de caballo alado, cola en punta.
const JDEVIL = [["M", -0.5, 0.1], ["C", -0.3, -0.05, 0.1, -0.08, 0.35, -0.1], ["C", 0.45, -0.35, 0.55, -0.55, 0.68, -0.62], ["L", 0.62, -0.82], ["L", 0.76, -0.66],
  ["C", 0.9, -0.62, 0.98, -0.5, 0.96, -0.4], ["L", 0.78, -0.38], ["C", 0.68, -0.3, 0.6, -0.15, 0.55, 0.05], ["L", 0.55, 0.62], ["L", 0.44, 0.62], ["L", 0.38, 0.22],
  ["C", 0.1, 0.25, -0.15, 0.25, -0.3, 0.22], ["L", -0.35, 0.62], ["L", -0.46, 0.62], ["L", -0.48, 0.25], ["Z"]];
const JDEVIL_WING = [["M", -0.05, -0.08], ["C", -0.2, -0.6, 0.2, -0.95, 0.55, -0.98], ["C", 0.45, -0.8, 0.42, -0.65, 0.48, -0.5], ["C", 0.32, -0.55, 0.22, -0.48, 0.2, -0.3],
  ["C", 0.1, -0.35, 0.02, -0.25, 0.05, -0.08], ["Z"]];
const JDEVIL_TAIL = [["M", -0.48, 0.08], ["C", -0.75, 0.0, -0.85, 0.3, -0.92, 0.5], ["L", -1.0, 0.48], ["L", -0.94, 0.62], ["L", -0.82, 0.55], ["L", -0.88, 0.5],
  ["C", -0.82, 0.32, -0.72, 0.12, -0.48, 0.18], ["Z"]];

// Thunderbird (pueblos originarios de Norteamérica): ave de alas abiertas, geométrica (simétrica).
const TBIRD_WING = [["M", 0.12, -0.3], ["L", 0.5, -0.55], ["L", 1.0, -0.5], ["L", 0.88, -0.32], ["L", 0.95, -0.2], ["L", 0.78, -0.08], ["L", 0.82, 0.05], ["L", 0.55, 0.0], ["L", 0.12, 0.08], ["Z"]];
const TBIRD_BODY = [["M", 0, -0.75], ["L", 0.14, -0.6], ["L", 0.18, -0.25], ["L", 0.14, 0.35], ["L", 0.32, 0.7], ["L", 0, 0.58], ["L", -0.32, 0.7], ["L", -0.14, 0.35],
  ["L", -0.18, -0.25], ["L", -0.14, -0.6], ["Z"]];
const TBIRD_BEAK = [["M", -0.05, -0.68], ["L", 0, -0.92], ["L", 0.05, -0.68], ["Z"]];

// Jackalope (Wyoming): liebre sentada de perfil con astas de ciervo ramificadas.
const JACK2 = [["M", -0.78, 0.6], ["C", -0.85, 0.3, -0.72, 0.0, -0.45, -0.15], ["C", -0.2, -0.28, 0.05, -0.3, 0.2, -0.32], ["C", 0.28, -0.46, 0.42, -0.52, 0.56, -0.5],
  ["C", 0.68, -0.48, 0.78, -0.4, 0.82, -0.3], ["C", 0.78, -0.24, 0.7, -0.2, 0.6, -0.2], ["C", 0.48, -0.18, 0.4, -0.1, 0.38, 0.05], ["C", 0.36, 0.3, 0.42, 0.6, 0.44, 0.86],
  ["L", 0.6, 0.95], ["L", 0.28, 0.95], ["C", 0.2, 0.8, 0.12, 0.7, 0.05, 0.66], ["C", -0.05, 0.85, -0.2, 0.95, -0.35, 0.95], ["L", -0.66, 0.95], ["C", -0.72, 0.85, -0.78, 0.72, -0.78, 0.6], ["Z"]];
const JACK2_HAUNCH = ell(-0.42, 0.42, 0.32, 0.4);
const JACK2_EAR = [["M", 0.32, -0.42], ["C", 0.14, -0.62, 0.0, -0.82, -0.04, -0.92], ["C", 0.08, -0.9, 0.3, -0.72, 0.44, -0.48], ["Z"]];
const JACK2_ANTLERS = [
  taper([[0.48, -0.5], [0.5, -0.68], [0.44, -0.84], [0.36, -0.98]], 0.026, 0.012),
  taper([[0.49, -0.66], [0.6, -0.78], [0.62, -0.94]], 0.02, 0.01),
  taper([[0.45, -0.8], [0.3, -0.86], [0.24, -0.96]], 0.018, 0.01),
  taper([[0.56, -0.48], [0.68, -0.62], [0.78, -0.72], [0.9, -0.86]], 0.024, 0.012),
  taper([[0.72, -0.66], [0.84, -0.64], [0.96, -0.7]], 0.018, 0.01),
];
// Pie Grande de pie (tres cuartos, mira a la izquierda): cabeza en cono
// sobre hombros altos, brazos colgando largos, piernas cortas y gruesas.
const BF3 = smoothPoly([[-0.12, -0.98], [0.06, -0.96], [0.16, -0.86], [0.22, -0.74], [0.42, -0.66], [0.52, -0.5], [0.56, -0.2], [0.52, 0.1], [0.5, 0.36], [0.46, 0.62],
  [0.5, 0.86], [0.56, 0.97], [0.16, 0.97], [0.16, 0.7], [0.06, 0.56], [-0.06, 0.7], [-0.04, 0.97], [-0.44, 0.97], [-0.38, 0.84], [-0.4, 0.6], [-0.44, 0.34],
  [-0.48, 0.0], [-0.48, -0.36], [-0.42, -0.6], [-0.3, -0.7], [-0.26, -0.8], [-0.22, -0.92]]);
const BF3_ARM_FRONT = smoothPoly([[-0.38, -0.56], [-0.56, -0.36], [-0.66, -0.04], [-0.7, 0.3], [-0.68, 0.46], [-0.58, 0.5], [-0.52, 0.36], [-0.5, 0.04], [-0.4, -0.26]]);
const BF3_ARM_BACK = smoothPoly([[0.42, -0.58], [0.6, -0.34], [0.66, 0.0], [0.68, 0.3], [0.62, 0.42], [0.54, 0.36], [0.54, 0.06], [0.46, -0.24]]);
const BF3_FACE = smoothPoly([[-0.2, -0.86], [-0.06, -0.86], [-0.02, -0.76], [-0.06, -0.64], [-0.16, -0.6], [-0.24, -0.68], [-0.25, -0.78]]);

// Serpiente marina enroscada en S, con cresta dorsal.
const SERPENT = (() => {
  const pts = [];
  for (let i = 0; i <= 70; i++) { const t = i / 70, a = t * Math.PI * 3.2; pts.push([0.55 * Math.sin(a) * (0.6 + 0.4 * t), -0.85 + t * 1.7]); }
  return { body: taper(pts.reverse(), 0.035, 0.15), spine: pts };
})();
const SERPENT_HEAD = [["M", -0.06, 0.82], ["C", 0.1, 0.72, 0.38, 0.74, 0.52, 0.84], ["L", 0.62, 0.9], ["L", 0.5, 0.94], ["C", 0.34, 1.0, 0.08, 0.98, -0.06, 0.94], ["Z"]];
const SERPENT_FINS = [0.15, 0.3, 0.45, 0.6].map((t) => { const i = Math.round(t * 70), [x, y] = SERPENT.spine[i], [x2, y2] = SERPENT.spine[i + 2], a = Math.atan2(y2 - y, x2 - x);
  return xform([["M", -0.08, 0], ["L", 0, -0.14], ["L", 0.08, 0], ["Z"]], x, y, a + Math.PI); });

// Monstruo de Flatwoods: capucha en pica, cara redonda, falda plisada (simétrico).
const FLATWOODS_HOOD = [["M", 0, -0.98], ["C", 0.12, -0.8, 0.4, -0.66, 0.42, -0.36], ["C", 0.42, -0.2, 0.3, -0.12, 0.2, -0.14], ["L", -0.2, -0.14], ["C", -0.3, -0.12, -0.42, -0.2, -0.42, -0.36],
  ["C", -0.4, -0.66, -0.12, -0.8, 0, -0.98], ["Z"]];
const FLATWOODS_SKIRT = [["M", -0.24, -0.16], ["L", 0.24, -0.16], ["C", 0.42, 0.2, 0.55, 0.6, 0.62, 0.95], ["L", -0.62, 0.95], ["C", -0.55, 0.6, -0.42, 0.2, -0.24, -0.16], ["Z"]];
const FLATWOODS_FACE = ell(0, -0.4, 0.15, 0.13);

/* ---- Dinosaurios v3: un solo contorno continuo con las patas incluidas ----
   Como en las ilustraciones de línea: cuerpo inclinado, cola larga que acaba
   en punta, dos patas dentro del contorno (rodilla adelante, tobillo atrás,
   pie con dedos) y una línea interior que marca el muslo. */

/* ---- Esqueleto → contorno: figuras armadas con «huesos» con grosor y un
   solo contorno exterior calculado (unión). Se usa para los dinosaurios. ---- */

// Pata de terópodo: muslo grande, espinilla, metatarso y pie con dedos.
// stride: cuánto avanza el pie respecto a la cadera (+ adelante, − atrás).
const theroLeg = (dx, stride = 0) => {
  const T = ([x, y], f) => [dx + x + stride * f, y];
  return [
    xform(ell(0, 0, 0.16, 0.25), dx + 0.02, 0.1, 0.35 - stride * 1.2),
    bone([T([0.06, 0.22], 0.25), T([0.07, 0.3], 0.3), T([0.03, 0.52], 0.6), T([-0.03, 0.7], 0.85)], [0.1, 0.08, 0.062, 0.05]),
    bone([T([-0.03, 0.7], 0.85), T([0.02, 0.83], 0.95), T([0.07, 0.91], 1)], [0.05, 0.043, 0.04]),
    smoothPoly([[-0.03, 0.88], [0.12, 0.88], [0.22, 0.91], [0.27, 0.97], [-0.07, 0.97]].map((q) => T(q, 1))),
  ];
};
// Terópodo: cuerpo, cola, cuello, cabeza y dos patas.
const theroSkel = (head, { neck = 0.13 } = {}) => unionOutline([
  xform(ell(0, 0, 0.4, 0.23), 0.1, -0.08, -0.22),
  bone([[-0.18, -0.06], [-0.5, 0.02], [-0.78, 0.12], [-1.0, 0.24]], [0.2, 0.13, 0.06, 0.012]),
  bone([[0.36, -0.22], [0.46, -0.38], [0.52, -0.5]], [neck, neck * 0.95, neck * 0.9]),
  smoothPoly(head),
  ...theroLeg(0.0, 0.1), ...theroLeg(-0.2, -0.22),
]);
const HEADS4 = {
  allo: [[0.42, -0.5], [0.48, -0.64], [0.58, -0.7], [0.62, -0.76], [0.67, -0.69], [0.88, -0.66], [0.98, -0.58], [0.9, -0.53], [0.96, -0.47], [0.76, -0.4], [0.52, -0.38]],
  raptor: [[0.44, -0.5], [0.52, -0.62], [0.68, -0.66], [0.92, -0.6], [1.0, -0.54], [0.94, -0.5], [0.72, -0.44], [0.54, -0.4]],
  spino: [[0.44, -0.5], [0.52, -0.64], [0.68, -0.66], [0.92, -0.6], [1.04, -0.56], [1.02, -0.52], [0.76, -0.48], [0.54, -0.4]],
  para: [[0.44, -0.5], [0.52, -0.66], [0.68, -0.7], [0.88, -0.64], [0.99, -0.58], [0.96, -0.52], [0.76, -0.48], [0.54, -0.4]],
  pachy: [[0.44, -0.5], [0.48, -0.7], [0.62, -0.82], [0.78, -0.78], [0.88, -0.68], [0.97, -0.58], [0.92, -0.51], [0.72, -0.46], [0.54, -0.4]],
  iguano: [[0.44, -0.5], [0.52, -0.66], [0.68, -0.7], [0.88, -0.66], [0.99, -0.58], [0.96, -0.5], [0.76, -0.47], [0.54, -0.4]],
};
const ALLO4 = theroSkel(HEADS4.allo), RAPTOR4 = theroSkel(HEADS4.raptor, { neck: 0.1 }),
  SPINO4 = theroSkel(HEADS4.spino, { neck: 0.11 }), PARA4 = theroSkel(HEADS4.para, { neck: 0.11 }), PACHY4 = theroSkel(HEADS4.pachy), IGUANO4 = theroSkel(HEADS4.iguano);
// Línea del muslo (frente del muslo cercano) y brazo.
const THIGH_LINE4 = (() => { const pts = []; for (let k = 0; k <= 16; k++) { const a = -1.9 + (k / 16) * 2.4; pts.push([Math.cos(a) * 0.15, Math.sin(a) * 0.24]); } return xform([["M", ...pts[0]], ...pts.slice(1).map((q) => ["L", ...q])], 0.02, 0.1, 0.23); })();
const ARM4 = bone([[0.46, -0.1], [0.56, 0.0], [0.64, 0.06], [0.7, 0.04]], [0.035, 0.028, 0.02, 0.014], 12);
const SPINO4_SAIL = smoothPoly([[-0.3, -0.2], [-0.26, -0.42], [-0.12, -0.6], [0.06, -0.68], [0.2, -0.62], [0.3, -0.46], [0.34, -0.32], [0.1, -0.26], [-0.1, -0.22]]);
const PARA4_CREST = bone([[0.58, -0.66], [0.44, -0.78], [0.26, -0.84], [0.1, -0.84]], [0.05, 0.045, 0.04, 0.032], 12);
const RAPTOR4_FEATHERS = [[-0.86, 0.18], [-0.68, 0.06], [-0.5, -0.04]].map(([x, y]) => smoothPoly([[x - 0.05, y + 0.04], [x - 0.02, y - 0.09], [x + 0.04, y - 0.13], [x + 0.07, y - 0.04], [x + 0.06, y + 0.04]]));

/* ---- Figuras nuevas de biología y críptidos (dibujadas por puntos) ---- */
// Escarabajo (simétrico; mitad derecha): élitros, pronoto, patas y antenas.
const BEETLE_ELYTRON = [["M", 0.02, -0.3], ["C", 0.3, -0.34, 0.5, -0.2, 0.52, 0.12], ["C", 0.54, 0.5, 0.32, 0.84, 0.02, 0.92], ["Z"]];
const BEETLE_PRONOTUM = [["M", 0, -0.62], ["C", 0.2, -0.62, 0.36, -0.52, 0.38, -0.38], ["C", 0.36, -0.31, 0.2, -0.3, 0, -0.31], ["Z"]];
const BEETLE_HEAD = ell(0, -0.72, 0.15, 0.12);
const BEETLE_LEGS = [
  [[0.3, -0.45], [0.58, -0.58], [0.66, -0.86]], [[0.46, -0.02], [0.8, 0.08], [0.92, 0.32]], [[0.42, 0.42], [0.66, 0.62], [0.7, 0.94]],
].map((pts) => taper(pts, 0.05, 0.025));
const BEETLE_ANT = taper(qpts([0.07, -0.82], [0.14, -0.98], [0.36, -0.97], 8), 0.025, 0.014);
// Matraz de laboratorio con burbujas.
const FLASK = [["M", -0.15, -0.82], ["L", 0.15, -0.82], ["L", 0.15, -0.38], ["L", 0.72, 0.66], ["C", 0.8, 0.84, 0.74, 0.94, 0.58, 0.94], ["L", -0.58, 0.94],
  ["C", -0.74, 0.94, -0.8, 0.84, -0.72, 0.66], ["L", -0.15, -0.38], ["Z"]];
const FLASK_RIM = smoothPoly([[-0.24, -0.96], [0.24, -0.96], [0.25, -0.84], [-0.25, -0.84]]);
const FLASK_BUBBLES = [ell(-0.24, 0.52, 0.13), ell(0.18, 0.28, 0.09), ell(0.34, 0.66, 0.1), ell(-0.02, -0.02, 0.06)];
// Brote: dos hojas sobre un montículo de tierra.
const SPROUT_SOIL = [["M", -0.95, 0.96], ["C", -0.85, 0.62, -0.42, 0.5, 0, 0.5], ["C", 0.42, 0.5, 0.85, 0.62, 0.95, 0.96], ["Z"]];
const SPROUT_STEM = taper(qpts([0, 0.62], [-0.08, 0.2], [0.02, -0.22], 10), 0.06, 0.045);
const SPROUT_LEAF_L = smoothPoly([[0.0, -0.16], [-0.22, -0.42], [-0.55, -0.58], [-0.88, -0.56], [-0.74, -0.3], [-0.42, -0.12]]);
const SPROUT_LEAF_R = smoothPoly([[0.03, -0.22], [0.22, -0.6], [0.52, -0.9], [0.9, -0.94], [0.84, -0.58], [0.5, -0.28]]);
// Ameba: cuerpo con seudópodos, núcleo y vacuolas.
const AMOEBA = smoothPoly([[0, -0.72], [0.25, -0.6], [0.5, -0.86], [0.72, -0.74], [0.6, -0.4], [0.9, -0.1], [0.82, 0.26], [0.52, 0.32], [0.56, 0.72],
  [0.26, 0.84], [0.0, 0.56], [-0.34, 0.86], [-0.62, 0.62], [-0.5, 0.3], [-0.92, 0.14], [-0.86, -0.22], [-0.5, -0.3], [-0.56, -0.66], [-0.26, -0.62]]);
const AMOEBA_NUC = ell(-0.08, -0.06, 0.24, 0.19);
// Gusano de la muerte mongol: cuerpo grueso que sale de una duna, boca abierta.
const DWORM_PATH = [[-0.3, 0.8], [-0.4, 0.4], [-0.12, 0.04], [0.26, -0.18], [0.36, -0.48], [0.18, -0.7]];
const DWORM = bone(DWORM_PATH, [0.27, 0.27, 0.25, 0.23, 0.22, 0.21], 40);
const DWORM_MOUTH = xform(ell(0, 0, 0.23, 0.13), 0.14, -0.76, -0.55);
const DWORM_DUNE = [["M", -1, 0.96], ["L", -1, 0.56], ["C", -0.8, 0.44, -0.4, 0.4, -0.1, 0.5], ["C", 0.2, 0.6, 0.5, 0.62, 0.7, 0.52], ["C", 0.82, 0.46, 0.94, 0.5, 1, 0.54], ["L", 1, 0.96], ["Z"]];
// Hombre rana de Loveland: anfibio erguido (contorno por esqueleto).
const FROGMAN = unionOutline([
  ell(0, -0.6, 0.34, 0.22), ell(0.2, -0.78, 0.11), ell(-0.2, -0.78, 0.11), ell(0, -0.04, 0.3, 0.42),
  ...[1, -1].flatMap((m) => [bone([[0.24 * m, -0.3], [0.5 * m, 0.02], [0.44 * m, 0.32]], [0.08, 0.07, 0.06]),
    bone([[0.14 * m, 0.3], [0.38 * m, 0.6], [0.22 * m, 0.9]], [0.13, 0.1, 0.08]), ell(0.32 * m, 0.94, 0.17, 0.05), ell(0.5 * m, 0.36, 0.09, 0.06)]),
]);
const FROGMAN_BELLY = ell(0, 0.02, 0.18, 0.3);

export const FIGURES = {
  owl: REDRAWN.owl,
  cat: REDRAWN.cat,
  fish: REDRAWN.fish,
  butterfly: {
    mirror: true,
    parts: [{ cmds: BF_UP, strings: { angle: -0.5, a: [2, 3], b: [1, 1] }, zone: "wing" }, { cmds: BF_LOW, strings: { angle: 0.6, a: [2, 2], b: [1, 1] }, zone: "wing" }],
    deco: () => [...eyeDeco(0.66, -0.5, 0.13, 10), ...eyeDeco(0.46, 0.52, 0.09, 8)],
    center: () => [
      { cmds: BF_BODY, fill: W }, { cmds: ell(0, -0.48, 0.09), fill: W },
      ...[-0.25, -0.05, 0.15, 0.35].map((v) => ({ cmds: [["M", -0.06, v], ["Q", 0, v + 0.05, 0.06, v]], fill: "none" })),
      ...[1, -1].map((m) => ({ cmds: [["M", 0.03 * m, -0.56], ["Q", 0.12 * m, -0.85, 0.3 * m, -0.92]], fill: "none" })),
      ...[1, -1].map((m) => ({ cmds: ell(0.32 * m, -0.93, 0.035), fill: W })),
    ],
    silhouette: [BF_UP, BF_LOW, xform(BF_UP, 0, 0, 0, -1, 1), xform(BF_LOW, 0, 0, 0, -1, 1), BF_BODY],
  },
  heart: {
    parts: [{ cmds: HEART, strings: { angle: 0.5, a: [3, 4], b: [2, 2] } }],
    front: [{ cmds: xform(HEART, 0, -0.08, 0, 0.3), tangle: "any" }],
    silhouette: [HEART],
  },
  turtle: REDRAWN.turtle,
  flower: {
    build: (rng) => {
      const n = rInt(rng, 7, 9), a0 = rFloat(rng, 0, TAU);
      const big = [], small = [];
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / n) * TAU;
        big.push({ cmds: xform(PETAL, 0, 0, a, 0.62 + 0.38 * (n / 9) * 0.6 + 0.15, 1.0), strings: { angle: a + Math.PI / 2, a: [1, 2], b: [0, 1], bShape: "chevron" } });
        small.push({ cmds: xform(PETAL, 0, 0, a + Math.PI / n, 0.5, 0.78), tangle: "detail" });
      }
      return { parts: big, back: small };
    },
    front: [{ cmds: ell(0, 0, 0.22), tangle: "round" }],
    deco: () => [{ cmds: ell(0, 0, 0.09), fill: W }],
    silhouetteFromParts: true,
  },
  leaf: REDRAWN.leaf,
  elephant: REDRAWN.elephant,
  snail: REDRAWN.snail,
  bird: REDRAWN.bird,
  whale: REDRAWN.whale,
  dragonfly: {
    mirror: true,
    parts: [{ cmds: DF_UP, strings: { angle: -0.15, a: [1, 2], b: [2, 3] } }, { cmds: DF_LOW, strings: { angle: 0.15, a: [1, 2], b: [2, 3] } }],
    center: () => [
      { cmds: DF_TAIL, fill: W }, { cmds: ell(0, -0.3, 0.075, 0.13), fill: W }, { cmds: ell(0, -0.53, 0.11, 0.09), fill: W },
      ...[-0.05, 0.12, 0.29, 0.46, 0.63, 0.8].map((v) => ({ cmds: [["M", -0.045, v], ["Q", 0, v + 0.03, 0.045, v]], fill: "none" })),
      ...[1, -1].map((m) => ({ cmds: ell(0.06 * m, -0.56, 0.04), fill: W })),
    ],
    silhouette: [DF_UP, DF_LOW, xform(DF_UP, 0, 0, 0, -1, 1), xform(DF_LOW, 0, 0, 0, -1, 1), DF_TAIL, ell(0, -0.53, 0.11, 0.09)],
  },
  mushroom: REDRAWN.mushroom,
  tree: REDRAWN.tree,
  moon: {
    parts: [{ cmds: MOON, strings: { angle: 0.9, a: [3, 4], b: [1, 2] } }],
    front: [{ cmds: MOON_STARS[0], tangle: "detail" }, { cmds: MOON_STARS[1], tangle: null }, { cmds: MOON_STARS[2], tangle: null }],
    silhouette: [MOON, ...MOON_STARS],
  },
  bear: REDRAWN.bear,
  rabbit: REDRAWN.rabbit,
  penguin: REDRAWN.penguin,
  fox: REDRAWN.fox,
  koi: REDRAWN.koi,
  hummingbird: REDRAWN.hummingbird,
  feather: REDRAWN.feather,
  nautilus: {
    rot: 0.4,
    parts: [...NAUT.outerCh, ...NAUT.innerCh].map((cmds, k) => ({ cmds, strings: { angle: k * 0.7, a: [1, 1], b: [0, 1] } })),
    front: [{ cmds: NAUT.core, tangle: null }],
    silhouette: [NAUT.shell],
    adult: true,
  },
  lunamoth: REDRAWN.lunamoth,
  hamsa: {
    mirror: true,
    parts: [{ cmds: HAMSA, strings: { angle: 0.2, a: [3, 4], b: [1, 2] } }],
    center: () => [...eyeDeco(0, 0.22, 0.2, 14)],
    silhouette: [HAMSA, xform(HAMSA, 0, 0, 0, -1, 1)],
    adult: true,
  },
  vase: {
    mirror: true,
    parts: [{ cmds: VASE, strings: { angle: 0, a: [4, 5], b: [0, 1] } }],
    back: [{ cmds: VASE_HANDLE, mirror: false, tangle: null }],
    silhouette: [VASE, xform(VASE, 0, 0, 0, -1, 1), VASE_HANDLE, xform(VASE_HANDLE, 0, 0, 0, -1, 1)],
    branch: 0.94,
    adult: true, hide: true,
  },
  lotus: {
    build: () => {
      const big = [-1.05, -0.52, 0, 0.52, 1.05].map((a) => ({ cmds: xform(PETAL, 0, 0.62, a, 0.78 - Math.abs(a) * 0.08, 1.42 - Math.abs(a) * 0.22), strings: { angle: a + Math.PI / 2, a: [1, 2], b: [1, 2], bShape: "chevron" } }));
      const small = [-0.78, -0.26, 0.26, 0.78].map((a) => ({ cmds: xform(PETAL, 0, 0.62, a, 0.6, 1.12), tangle: "detail" }));
      return { parts: [big[0], big[4], big[1], big[3], big[2]], back: small };
    },
    silhouetteFromParts: true,
    adult: true,
  },
  ribbons: REDRAWN.ribbons,
  drops: {
    parts: DROPS.map((cmds, k) => ({ cmds, strings: { angle: [0.3, 1.2, -0.4][k], a: [2, 3], b: [1, 2] } })),
    front: [{ cmds: xform(DROP, -0.2, 0.32, -0.35, 0.22), tangle: "round" }],
    silhouette: DROPS,
    abstract: true, hide: true,
  },
  orbs: {
    parts: ORBS.map((cmds, k) => ({ cmds, strings: { angle: k * 0.9, a: [1, 3], b: [1, 2] } })),
    silhouette: ORBS,
    abstract: true,
  },
  crystals: {
    parts: GEMS.map(([u, v, r, k]) => ({ cmds: xform(GEM, u, v, r, k * 1.2, k * 1.55), strings: { angle: Math.PI / 2 + r, a: [1, 2], b: [2, 3], bShape: "chevron" } })),
    front: GEMS.map(([u, v, r, k]) => ({ cmds: xform(GEM_TABLE, u, v, r, k * 1.2, k * 1.55), tangle: "any" })),
    silhouette: GEMS.map(([u, v, r, k]) => xform(GEM, u, v, r, k * 1.2, k * 1.55)),
    abstract: true, hide: true,
  },
  neuron: {
    parts: [{ cmds: NEURON.soma, strings: { angle: 0.4, a: [1, 2], b: [1, 1] } }],
    back: [...NEURON.dends.map((cmds) => ({ cmds, tangle: null })), { cmds: NEURON.axon, tangle: null }, ...NEURON.terms.map((cmds) => ({ cmds, tangle: null }))],
    front: [...NEURON.sheaths.map((cmds) => ({ cmds, tangle: "detail" })), ...NEURON.buttons.map((cmds) => ({ cmds, tangle: null })), { cmds: ell(-0.6, 0, 0.12), tangle: "round" }],
    deco: () => [{ cmds: ell(-0.6, 0, 0.04), fill: W }],
    silhouette: [NEURON.soma, ...NEURON.dends, NEURON.axon, ...NEURON.sheaths, ...NEURON.terms, ...NEURON.buttons],
    science: "bio", hide: true,
  },
  brain: REDRAWN.brain,
  dna: {
    parts: [{ cmds: DNA.a, strings: { angle: Math.PI / 2, a: [1, 1], b: [9, 11] } }, { cmds: DNA.b, strings: { angle: Math.PI / 2, a: [1, 1], b: [9, 11] } }],
    back: DNA.rungs.map((cmds) => ({ cmds, tangle: null })),
    silhouette: [DNA.a, DNA.b, ...DNA.rungs],
    science: "bio", hide: true,
  },
  plantcell: {
    parts: [{ cmds: PCELL_WALL, strings: { angle: 0.5, a: [2, 3], b: [2, 3] } }],
    front: [{ cmds: PCELL_IN, tangle: "round" }, { cmds: PCELL_VAC, tangle: "any" }, { cmds: PCELL_NUC, tangle: "any" }, { cmds: ell(-0.48, -0.42, 0.07), tangle: null },
      ...PCELL_CHL.map((cmds) => ({ cmds, tangle: "detail" }))],
    silhouette: [PCELL_WALL],
    science: "bio",
  },
  animalcell: {
    parts: [{ cmds: ACELL, strings: { angle: 0.3, a: [2, 3], b: [2, 3] } }],
    front: [{ cmds: ACELL_IN, tangle: "round" }, { cmds: ACELL_NUC, tangle: "any" }, { cmds: ell(-0.02, -0.08, 0.09), tangle: null },
      ...ACELL_MITO.map((cmds) => ({ cmds, tangle: "detail" })), ...ACELL_GOLGI.map((cmds) => ({ cmds, tangle: null })), ...ACELL_VES.map((cmds) => ({ cmds, tangle: null }))],
    silhouette: [ACELL],
    science: "bio", hide: true,
  },
  mitochondrion: REDRAWN.mitochondrion,
  virus: {
    parts: [...VIRUS_FACES.map((cmds, k) => ({ cmds, strings: { angle: k * 1.1, a: [1, 2], b: [1, 1] } })), ...VIRUS_FACES.map((cmds, k) => ({ cmds: xform(cmds, 0, 0, 0, -1, 1), strings: { angle: -k * 1.1, a: [1, 2], b: [1, 1] } }))],
    back: [{ cmds: VIRUS_TAIL, tangle: "detail" }, ...VIRUS_LEGS.map((cmds) => ({ cmds, tangle: null }))],
    silhouette: [VIRUS_HEAD, VIRUS_TAIL, ...VIRUS_LEGS],
    science: "bio", hide: true,
  },
  chromosome: REDRAWN.chromosome,
  trex: REDRAWN.trex,
  spinosaurus: THEMED.spinosaurus,
  parasaurolophus: THEMED.parasaurolophus,
  stegosaurus: REDRAWN.stegosaurus,
  triceratops: REDRAWN.triceratops,
  brachiosaurus: REDRAWN.brachiosaurus,
  ankylosaurus: REDRAWN.ankylosaurus,
  pterosaur: REDRAWN.pterosaur,
  allosaurus: THEMED.allosaurus,
  velociraptor: THEMED.velociraptor,
  pachycephalosaurus: THEMED.pachycephalosaurus,
  iguanodon: THEMED.iguanodon,
  diplodocus: REDRAWN.diplodocus,
  dimetrodon: REDRAWN.dimetrodon,
  plesiosaur: REDRAWN.plesiosaur,
  mosasaurus: REDRAWN.mosasaurus,
  ammonite: {
    rot: 0.3,
    parts: AMMO.ch.map((cmds, k) => ({ cmds, strings: { angle: k * 0.52, a: [1, 1], b: [0, 1] } })),
    front: [{ cmds: AMMO.core, tangle: null }],
    silhouette: [AMMO.shell],
    science: "dino",
  },
  bacterium: REDRAWN.bacterium,
  jellyfish: REDRAWN.jellyfish,
  heartorgan: REDRAWN.heartorgan,
  eyeball: REDRAWN.eyeball,
  diatom: REDRAWN.diatom,
  rose: {
    parts: ROSE.slice(0, 7).map((cmds, k) => ({ cmds, strings: { angle: k * 0.9, a: [1, 2], b: [1, 1] } })),
    back: ROSE_LEAVES.map((cmds) => ({ cmds, tangle: "detail" })),
    front: [...ROSE.slice(7, 13).map((cmds) => ({ cmds, tangle: "any" })), ...ROSE.slice(13).map((cmds) => ({ cmds, tangle: "round" }))],
    silhouette: [...ROSE, ...ROSE_LEAVES],
    adult: true,
  },
  succulent: {
    parts: [{ cmds: SUCC_POT, strings: { angle: 0, a: [1, 2], b: [2, 3] } }, ...SUCC.slice(0, 8).map((cmds, k) => ({ cmds, strings: { angle: k * 0.8, a: [1, 1], b: [1, 2], bShape: "chevron" } }))],
    front: [{ cmds: SUCC_RIM, tangle: "detail" }, ...SUCC.slice(8).map((cmds) => ({ cmds, tangle: "detail" }))],
    silhouette: [SUCC_POT, SUCC_RIM, ...SUCC],
    adult: true, hide: true,
  },
  seahorse: REDRAWN.seahorse,
  octopus: {
    parts: [{ cmds: OCTO_HEAD, strings: { angle: 0.3, a: [2, 3], b: [2, 3] } }],
    back: OCTO_ARMS.map((cmds) => ({ cmds, tangle: "detail" })),
    deco: () => [{ cmds: ell(-0.15, -0.3, 0.06), fill: W }, { cmds: ell(0.15, -0.3, 0.06), fill: W }],
    silhouette: [OCTO_HEAD, ...OCTO_ARMS],
    adult: true,
  },
  wolf: {
    parts: [{ cmds: WOLF, strings: { angle: 0.6, a: [3, 4], b: [2, 3] } }],
    back: [{ cmds: WOLF_TAIL, tangle: "detail" }],
    silhouette: [WOLF, WOLF_TAIL], branch: 0.96,
    adult: true, hide: true,
  },
  horse: {
    parts: [{ cmds: HORSE, strings: { angle: 0.9, a: [3, 4], b: [2, 3] } }],
    back: [{ cmds: HORSE_MANE, tangle: "detail" }],
    deco: () => [{ cmds: ell(0.42, -0.4, 0.04, 0.03), fill: W }, { cmds: ell(0.72, 0.1, 0.03), fill: W }],
    silhouette: [HORSE, HORSE_MANE],
    adult: true, hide: true,
  },
  peacock: REDRAWN.peacock,
  sittingcat: REDRAWN.sittingcat,
  teapot: REDRAWN.teapot,
  sun: {
    parts: [{ cmds: ell(0, 0, 0.5), strings: { angle: 0.4, a: [2, 3], b: [2, 3] } }],
    back: SUN_RAYS.map((cmds) => ({ cmds, tangle: "detail" })),
    front: [{ cmds: ell(0, 0, 0.18), tangle: "round" }],
    silhouette: [ell(0, 0, 0.5), ...SUN_RAYS],
    adult: true,
  },
  bigfoot: {
    parts: [{ cmds: BF3, strings: { angle: 1.3, a: [3, 4], b: [3, 4] } }],
    back: [{ cmds: BF3_ARM_BACK, tangle: "detail" }],
    front: [{ cmds: BF3_ARM_FRONT, tangle: "detail" }, { cmds: BF3_FACE, tangle: null }],
    deco: () => [{ cmds: [["M", -0.22, -0.8], ["L", -0.06, -0.8]], fill: "none" }, { cmds: ell(-0.17, -0.75, 0.018), fill: W }, { cmds: ell(-0.08, -0.75, 0.018), fill: W },
      { cmds: [["M", -0.18, -0.66], ["L", -0.08, -0.66]], fill: "none" }],
    silhouette: [BF3, BF3_ARM_FRONT, BF3_ARM_BACK], branch: 0.98,
    cryptid: true, hide: true,
  },
  greyalien: REDRAWN.greyalien,
  seaserpent: {
    parts: [{ cmds: SERPENT.body, strings: { angle: Math.PI / 2, a: [1, 1], b: [9, 11] } }],
    back: SERPENT_FINS.map((cmds) => ({ cmds, tangle: null })),
    front: [{ cmds: SERPENT_HEAD, tangle: "detail" }],
    deco: () => [{ cmds: ell(0.36, 0.82, 0.025), fill: W }],
    silhouette: [SERPENT.body, SERPENT_HEAD, ...SERPENT_FINS],
    cryptid: true,
  },
  wendigo: REDRAWN.wendigo,
  flatwoods: {
    parts: [{ cmds: FLATWOODS_HOOD, strings: { angle: Math.PI / 2, a: [2, 2], b: [3, 4], bShape: "chevron" } }, { cmds: FLATWOODS_SKIRT, strings: { angle: Math.PI / 2, a: [1, 1], b: [5, 6] } }],
    front: [{ cmds: FLATWOODS_FACE, tangle: null }],
    deco: () => [{ cmds: ell(-0.06, -0.42, 0.03), fill: W }, { cmds: ell(0.06, -0.42, 0.03), fill: W }],
    silhouette: [FLATWOODS_HOOD, FLATWOODS_SKIRT],
    cryptid: true,
  },
  nessie: REDRAWN.nessie,
  mothman: REDRAWN.mothman,
  chupacabra: {
    parts: [{ cmds: CHUPA, strings: { angle: 0.3, a: [2, 3], b: [3, 4] } }],
    back: CHUPA_SPIKES.map((cmds) => ({ cmds, tangle: null })),
    deco: () => [{ cmds: ell(0.8, -0.48, 0.035, 0.025), fill: W }],
    silhouette: [CHUPA, ...CHUPA_SPIKES], branch: 0.58,
    cryptid: true, hide: true,
  },
  kraken: {
    parts: KRAKEN_ARMS.map((cmds, k) => ({ cmds, strings: { angle: Math.PI / 2, a: [1, 1], b: [5, 7] } })),
    front: [...KRAKEN_SUCKERS.map((cmds) => ({ cmds, tangle: null })), { cmds: KRAKEN_SEA, tangle: "detail" }, { cmds: KRAKEN_SHIP, tangle: null }, { cmds: KRAKEN_SAIL, tangle: null }],
    deco: () => [{ cmds: [["M", 0, 0.0], ["L", 0, 0.42]], fill: "none" }],
    silhouette: [...KRAKEN_ARMS, KRAKEN_SEA],
    cryptid: true,
  },
  yeti: {
    parts: [{ cmds: YETI2, strings: { angle: 1.2, a: [3, 4], b: [3, 4] } }],
    front: [{ cmds: YETI2_FACE, tangle: null }, { cmds: YETI2_CHEST, tangle: "any" }],
    deco: () => [{ cmds: [["M", -0.12, -0.74], ["L", -0.03, -0.71], ["M", 0.12, -0.74], ["L", 0.03, -0.71], ["M", -0.06, -0.6], ["L", 0.06, -0.6]], fill: "none" },
      { cmds: ell(-0.065, -0.68, 0.02), fill: W }, { cmds: ell(0.065, -0.68, 0.02), fill: W }],
    silhouette: [YETI2], branch: 0.98,
    cryptid: true, hide: true,
  },
  ufo: {
    parts: [{ cmds: UFO_DISC, strings: { angle: 0, a: [1, 2], b: [4, 6] } }, { cmds: UFO_BEAM, strings: { angle: Math.PI / 2, a: [1, 1], b: [3, 4] } }],
    back: [{ cmds: UFO_DOME, tangle: "round" }],
    front: UFO_LIGHTS.map((cmds) => ({ cmds, tangle: null })),
    silhouette: [UFO_DISC, UFO_DOME, UFO_BEAM],
    cryptid: true, hide: true,
  },
  jerseydevil: {
    parts: [{ cmds: JDEVIL, strings: { angle: 0.3, a: [2, 3], b: [3, 4] } }],
    back: [{ cmds: JDEVIL_TAIL, tangle: null }],
    front: [{ cmds: JDEVIL_WING, tangle: "detail" }],
    deco: () => [{ cmds: ell(0.84, -0.52, 0.025), fill: W }],
    silhouette: [JDEVIL, JDEVIL_WING, JDEVIL_TAIL], branch: 0.62,
    cryptid: true,
  },
  thunderbird: {
    mirror: true,
    // El cuerpo va en dos mitades con tangle (antes quedaba un hueco liso).
    parts: [{ cmds: TBIRD_WING, strings: { angle: Math.PI / 2, a: [1, 2], b: [4, 5], bShape: "chevron" } },
      { cmds: polyCmds([[0, -0.75], [0.14, -0.6], [0.18, -0.25], [0.14, 0.35], [0.32, 0.7], [0, 0.58]]), strings: { angle: 0, a: [1, 1], b: [4, 5], bShape: "chevron" } }],
    center: () => [{ cmds: TBIRD_BEAK, fill: W }, ...[1, -1].map((m) => ({ cmds: ell(0.06 * m, -0.58, 0.025), fill: W }))],
    silhouette: [TBIRD_WING, xform(TBIRD_WING, 0, 0, 0, -1, 1), TBIRD_BODY, TBIRD_BEAK],
    cryptid: true, hide: true,
  },
  jackalope: {
    parts: [{ cmds: JACK2, strings: { angle: 0.6, a: [2, 3], b: [2, 3] } }],
    back: [{ cmds: JACK2_EAR, tangle: "detail" }, ...JACK2_ANTLERS.map((cmds) => ({ cmds, tangle: null }))],
    front: [{ cmds: JACK2_HAUNCH, tangle: "any" }],
    deco: () => [{ cmds: ell(0.62, -0.36, 0.03), fill: W }],
    silhouette: [JACK2, JACK2_EAR, ...JACK2_ANTLERS], branch: 0.96,
    cryptid: true, hide: true,
  },
  beetle: {
    mirror: true,
    parts: [{ cmds: BEETLE_ELYTRON, strings: { angle: 1.2, a: [2, 3], b: [2, 3] } }, { cmds: BEETLE_PRONOTUM, strings: { angle: 0.3, a: [1, 1], b: [1, 2] } }],
    back: [...BEETLE_LEGS, BEETLE_ANT].map((cmds) => ({ cmds, tangle: null, mirror: true })),
    center: () => [{ cmds: BEETLE_HEAD, fill: W }, { cmds: [["M", 0, -0.3], ["L", 0, 0.9]], fill: "none" },
      ...[1, -1].map((m) => ({ cmds: [["M", 0.06 * m, -0.83], ["Q", 0.1 * m, -0.92, 0.02 * m, -0.96]], fill: "none" }))],
    silhouette: [BEETLE_ELYTRON, BEETLE_PRONOTUM, BEETLE_HEAD, ...BEETLE_LEGS, BEETLE_ANT, ...[BEETLE_ELYTRON, BEETLE_PRONOTUM, ...BEETLE_LEGS, BEETLE_ANT].map((c) => xform(c, 0, 0, 0, -1, 1))],
    science: "bio", hide: true,
  },
  flask: {
    parts: [{ cmds: FLASK, strings: { angle: 0.1, a: [3, 4], b: [1, 2] } }],
    front: [{ cmds: FLASK_RIM, tangle: null }, ...FLASK_BUBBLES.map((cmds, k) => ({ cmds, tangle: k % 2 ? null : "round" }))],
    deco: () => [ell(0.06, -0.62, 0.035), ell(-0.04, -0.5, 0.025)].map((cmds) => ({ cmds, fill: W })),
    silhouette: [FLASK, FLASK_RIM],
    science: "bio", hide: true,
  },
  sprout: {
    parts: [{ cmds: SPROUT_LEAF_R, strings: { angle: -0.6, a: [2, 3], b: [1, 2] } }, { cmds: SPROUT_LEAF_L, strings: { angle: 0.4, a: [2, 2], b: [1, 1] } },
      { cmds: SPROUT_SOIL, strings: { angle: 0, a: [2, 3], b: [2, 3] } }],
    back: [{ cmds: SPROUT_STEM, tangle: null }],
    silhouette: [SPROUT_LEAF_R, SPROUT_LEAF_L, SPROUT_SOIL, SPROUT_STEM],
    science: "bio", hide: true,
  },
  amoeba: {
    parts: [{ cmds: AMOEBA, strings: { angle: 0.5, a: [3, 4], b: [2, 3] } }],
    front: [{ cmds: AMOEBA_NUC, tangle: "any" }, { cmds: ell(-0.12, -0.08, 0.07), tangle: null }, { cmds: ell(0.42, -0.5, 0.1), tangle: "round" },
      { cmds: ell(-0.46, 0.38, 0.12), tangle: null }, { cmds: ell(0.3, 0.5, 0.07), tangle: null }],
    silhouette: [AMOEBA],
    science: "bio", hide: true,
  },
  tardigrade: REDRAWN.tardigrade,
  deathworm: {
    parts: [{ cmds: DWORM, strings: { angle: 0.2, a: [1, 1], b: [7, 9], bShape: "chevron" } }, { cmds: DWORM_DUNE, strings: { angle: 0.15, a: [2, 3], b: [2, 2] } }],
    front: [{ cmds: DWORM_MOUTH, tangle: null }],
    deco: () => [{ cmds: xform(ell(0, 0, 0.12, 0.06), 0.14, -0.76, -0.55), fill: W },
      ...[-0.15, -0.075, 0, 0.075, 0.15].map((d) => ({ cmds: xform([["M", d - 0.03, -0.11 + Math.abs(d) * 0.3], ["L", d, -0.05], ["L", d + 0.03, -0.11 + Math.abs(d) * 0.3]], 0.14, -0.76, -0.55), fill: "none" }))],
    silhouette: [DWORM, DWORM_DUNE, DWORM_MOUTH],
    nested: false, // la copia escondida cae en la duna y se lee como una mancha
    cryptid: true,
  },
  frogman: {
    parts: [{ cmds: FROGMAN, strings: { angle: 1.1, a: [3, 4], b: [3, 4] } }],
    front: [{ cmds: FROGMAN_BELLY, tangle: "any" }, ...[1, -1].map((m) => ({ cmds: ell(0.2 * m, -0.79, 0.075), tangle: null }))],
    deco: () => [...[1, -1].map((m) => ({ cmds: ell(0.2 * m, -0.79, 0.03), fill: W })), { cmds: [["M", -0.2, -0.52], ["Q", 0, -0.44, 0.2, -0.52]], fill: "none" }],
    silhouette: [FROGMAN], branch: 0.98,
    cryptid: true, hide: true,
  },
  goblin: REDRAWN.goblin,
  owlman: REDRAWN.owlman,
  snowflake: REDRAWN.snowflake,
  bell: {
    parts: [{
      cmds: [[-0.05, -0.75], [0.05, -0.75], [0.15, -0.65], [0.18, -0.3], [0.32, 0.25], [0.45, 0.4], [0.35, 0.55], [-0.35, 0.55], [-0.45, 0.4], [-0.32, 0.25], [-0.18, -0.3], [-0.15, -0.65]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]]),
      strings: { angle: 0.3, a: [2, 3], b: [2, 3] }
    }],
    silhouette: [[[-0.05, -0.75], [0.05, -0.75], [0.15, -0.65], [0.18, -0.3], [0.32, 0.25], [0.45, 0.4], [0.35, 0.55], [-0.35, 0.55], [-0.45, 0.4], [-0.32, 0.25], [-0.18, -0.3], [-0.15, -0.65]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]])],
    adult: true,
  },
  candle: REDRAWN.candle,
  pine: REDRAWN.pine,
  reindeer: {
    parts: [{
      cmds: [[0, -0.15], [0.14, -0.35], [0.22, -0.18], [0.18, 0.15], [0.08, 0.45], [-0.08, 0.45], [-0.18, 0.15], [-0.22, -0.18], [-0.14, -0.35]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]]),
      strings: { angle: 0.4, a: [2, 3], b: [2, 3] }
    }],
    silhouette: [[[0, -0.15], [0.14, -0.35], [0.22, -0.18], [0.18, 0.15], [0.08, 0.45], [-0.08, 0.45], [-0.18, 0.15], [-0.22, -0.18], [-0.14, -0.35]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]])],
    adult: true,
  },
  sleepycat: {
    parts: [{
      cmds: [[-0.45, 0], [-0.35, -0.35], [0, -0.45], [0.35, -0.35], [0.45, 0], [0.35, 0.35], [0, 0.45], [-0.35, 0.35]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]]),
      strings: { angle: 0.6, a: [2, 3], b: [2, 3] }
    }],
    silhouette: [[[-0.45, 0], [-0.35, -0.35], [0, -0.45], [0.35, -0.35], [0.45, 0], [0.35, 0.35], [0, 0.45], [-0.35, 0.35]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]])],
    adult: true,
  },
  playfulcat: {
    parts: [{
      cmds: [[-0.45, 0.35], [-0.35, -0.05], [-0.1, 0.1], [0.25, 0.25], [0.45, 0.45], [0.35, 0.52], [0.15, 0.38], [-0.1, 0.3], [-0.35, 0.45]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]]),
      strings: { angle: 0.3, a: [2, 3], b: [2, 3] }
    }],
    silhouette: [[[-0.45, 0.35], [-0.35, -0.05], [-0.1, 0.1], [0.25, 0.25], [0.45, 0.45], [0.35, 0.52], [0.15, 0.38], [-0.1, 0.3], [-0.35, 0.45]].map(([x, y], k) => [k === 0 ? "M" : "L", x, y]).concat([["Z"]])],
    adult: true,
  },
};
Object.assign(FIGURES, THEMED, TAROT);
export const FIGURE_IDS = Object.keys(FIGURES);
// Con texto (carta) no hay versión en espejo.
export const isMirrorSafe = (id) => !FIGURES[id]?.card;
// Grupos: figuras para adultos (elegantes, sin caritas), composiciones
// abstractas y animales tiernos (libro infantil).
// Figuras fuera de los libros (siguen definidas para que las recetas antiguas abran).
// Las 11 retiradas en noviembre de 2026 volvieron redibujadas en el motor 3.1.
export const RETIRED_FIGURES = ["thunderbird", "seaserpent"];
export const FIGURE_SETS = {
  adult: ["koi", "hummingbird", "feather", "nautilus", "lunamoth", "hamsa", "vase", "lotus", "butterfly", "dragonfly", "leaf", "flower", "moon", "heart",
    "rose", "succulent", "seahorse", "peacock", "sittingcat", "teapot", "sun", "wolf", "horse"],
  abstract: ["ribbons", "drops", "orbs", "crystals"],
  kids: ["owl", "cat", "fish", "turtle", "elephant", "snail", "bird", "whale", "mushroom", "tree", "bear", "rabbit", "penguin", "fox"],
};
// Temas de ciencia: se leen de la etiqueta `science` de cada figura.
// Bípedos por esqueleto: en origami no se leen (5–6 vértices). En contorno suave sí,
// y desde el motor 3.1 cada uno tiene su cabeza y su rasgo propio: van todos al libro.
const BIPEDS = ["trex", "allosaurus", "velociraptor", "spinosaurus", "parasaurolophus", "pachycephalosaurus", "iguanodon"];
// Libro de dinosaurios: todos ilustrados. El estegosaurio y el triceratops, ya
// redibujados, dejan el origami (cabeza sin ojo y patas en bloque).
FIGURE_SETS.dino = ["trex", "stegosaurus", "triceratops", "brachiosaurus", "diplodocus", "ankylosaurus", "dimetrodon", "pterosaur", "plesiosaur", "mosasaurus", "ammonite",
  "spinosaurus", "parasaurolophus", "allosaurus", "velociraptor", "pachycephalosaurus", "iguanodon"];
FIGURE_SETS.ocean = ["whale", "turtle", "seahorse", "jellyfish", "koi", "fish", "nautilus", "ammonite", "octopus", "crab"];
FIGURE_SETS.birds = ["hummingbird", "owl", "peacock", "bird", "penguin", "feather", "swan", "toucan", "flamingo", "parrot"];
FIGURE_SETS.cats = ["sittingcat", "cat", "sleepycat", "playfulcat", "loafcat", "boxcat", "cupcat", "mooncat", "catface"];
FIGURE_SETS.christmas = ["pine", "snowflake", "candle", "bell", "reindeer", "bauble", "snowman", "gingerbread", "gift", "stocking", "wreath"];
FIGURE_SETS.tarot = Object.keys(TAROT); // arcanos 0–XXI, en orden
// Sin páginas origami en el libro de dinosaurios desde el motor 3.1.
FIGURE_SETS.dinoOrigamiMix = [];
// Origami: todos los que se leen bien simplificados (paquicefalosaurio e
// iguanodonte quedaban idénticos al T. rex).
FIGURE_SETS.dinoOrigami = [...FIGURE_SETS.dino.filter((f) => !BIPEDS.includes(f))]; // sin bípedos
FIGURE_SETS.bio = FIGURE_IDS.filter((f) => FIGURES[f].science === "bio");
// Críptidos kawaii (motor 3.1): cada uno con una silueta y un rasgo propios.
FIGURE_SETS.cryptids = ["bigfoot", "nessie", "mothman", "yeti", "chupacabra", "kraken", "greyalien", "ufo", "wendigo", "frogman", "goblin", "owlman", "jackalope", "jerseydevil",
  "deathworm", "flatwoods", "nightcrawler", "ningen", "kappa", "troll"];
FIGURE_SETS.cryptidsOrigami = []; // sin origami en críptidos (R5): no se reconocen doblados
export const ADULT_FIGURES = [...FIGURE_SETS.adult, ...FIGURE_SETS.abstract];
// Figuritas con sentido (R9): cada figura adulta esconde siluetas de su mismo
// ambiente, no magdalenas junto a un lobo. Los símbolos (luna, corazón, gota,
// hoja) valen para cualquiera y completan los ambientes cortos.
const HIDE_GROUPS = {
  naturaleza: ["koi", "hummingbird", "feather", "leaf", "succulent", "seahorse"],
  casa: ["vase", "teapot", "sittingcat", "succulent"],
  simbolo: ["moon", "heart", "drops", "crystals", "leaf"],
};
const HIDE_GROUP_OF = {
  koi: "naturaleza", hummingbird: "naturaleza", feather: "naturaleza", nautilus: "naturaleza", lunamoth: "naturaleza", lotus: "naturaleza",
  butterfly: "naturaleza", dragonfly: "naturaleza", leaf: "naturaleza", flower: "naturaleza", rose: "naturaleza", succulent: "naturaleza",
  seahorse: "naturaleza", octopus: "naturaleza", wolf: "naturaleza", horse: "naturaleza", peacock: "naturaleza",
  vase: "casa", teapot: "casa", sittingcat: "casa",
};
// Reserva de figuritas de una figura adulta: su ambiente más los símbolos.
export function hiddenPoolFor(figName) {
  const g = HIDE_GROUPS[HIDE_GROUP_OF[figName]] || [];
  return [...new Set([...g, ...HIDE_GROUPS.simbolo])];
}
const HIDEABLE = ["cat", "fish", "heart", "bird", "whale", "rabbit", "bear", "penguin", "moon", "leaf", "turtle", "mushroom", "tree", "fox", "elephant"];

// Figura de la n-ésima página de figura de un libro: recorre todas las
// figuras (barajadas con la semilla del libro) antes de repetir ninguna.
// Entre vueltas, cada figura espera al menos media vuelta antes de volver: sin
// esa regla, la última de una vuelta podía reaparecer 2 páginas después, al
// empezar la siguiente (conejo en las páginas 13 y 15 de un libro infantil).
const figureOrderCache = new Map(); // `${semilla}|${ids}` -> [vuelta 0, vuelta 1, …]
function figureCycleOrder(bookSeed, ids, cycle) {
  const key = `${bookSeed >>> 0}|${ids.join(",")}`;
  let cycles = figureOrderCache.get(key);
  if (!cycles) {
    cycles = [];
    figureOrderCache.set(key, cycles);
    if (figureOrderCache.size > 32) figureOrderCache.delete(figureOrderCache.keys().next().value);
  }
  const len = ids.length, half = Math.floor(len / 2);
  while (cycles.length <= cycle) {
    const c = cycles.length;
    const rng = createRNG(hash(bookSeed >>> 0, 0xf00 + c));
    const a = [...ids];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (c > 0) {
      // Puesto p de esta vuelta: solo figuras que en la anterior iban en un
      // puesto q ≤ p + media vuelta (distancia entre las dos ≥ media vuelta).
      // Siempre hay alguna disponible: el orden anterior cumple la regla.
      const prevPos = new Map(cycles[c - 1].map((f, q) => [f, q]));
      const left = [...a], out = [];
      for (let p = 0; p < len; p++) {
        const k = left.findIndex((f) => prevPos.get(f) <= p + half);
        out.push(left.splice(k, 1)[0]);
      }
      cycles.push(out);
    } else cycles.push(a);
  }
  return cycles[cycle];
}
export function figureForPage(bookSeed, n, ids = FIGURE_IDS) {
  const len = ids.length;
  if (ids === FIGURE_SETS.tarot) return ids[n % len]; // los arcanos van en su orden
  return figureCycleOrder(bookSeed, ids, Math.floor(n / len))[n % len];
}

// Paleta de tangles de la n-ésima página de figura de un libro. Sin paleta,
// cada figura usaba casi los 15 tangles y todas las páginas se parecían; con
// 8 por página cada una tiene carácter propio. La ventana avanza 5 puestos
// por página: dos figuras seguidas comparten 3 tangles y en 3 páginas salen todos.
// Cada 3 páginas (una vuelta de la ventana) se baraja de nuevo: con un solo
// orden había solo 3 paletas en todo el libro y las páginas 1, 4, 7… repetían
// exactamente los mismos 8 tangles.
export const FIGURE_PALETTE_SIZE = 8;
const PALETTE_STEP = 5;
// exclude: tangles que el libro no usa (p. ej. los avanzados en el infantil).
export function figurePalette(bookSeed, n, exclude = null) {
  const ids = POOL.map((t) => t.id).filter((id) => !exclude || !exclude.includes(id));
  const perLap = Math.ceil(ids.length / PALETTE_STEP), lap = Math.floor(n / perLap);
  const rng = createRNG(hash(bookSeed >>> 0, lap ? 0x9a1e + lap * 0x101 : 0x9a1e));
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const start = ((n % perLap) * PALETTE_STEP) % ids.length;
  return Array.from({ length: FIGURE_PALETTE_SIZE }, (_, k) => ids[(start + k) % ids.length]);
}

/* ====================== Secciones con strings ====================== */

// Nº de cortes de una familia: con `level` (0 fácil … 1 difícil) se recorre
// el rango del string de menos a más cortes; sin él, al azar dentro del rango.
function cutCount(rng, [lo, hi], level) {
  if (!Number.isFinite(level)) return rInt(rng, lo, hi);
  rng(); // consume igual que rInt: no descuadra el resto de la página
  const min = lo > 0 ? Math.max(1, lo - 1) : 0;
  return Math.round(min + (hi + 1 - min) * Math.min(1, Math.max(0, level)));
}

// Construye un sistema de coordenadas curvilíneas a partir de una polilínea esquelética (eje anatómico).
// Mapea (x, y) a distancia a lo largo del esqueleto (a) y distancia perpendicular con signo (u).
function buildSkeletonCoords(pts) {
  const segs = [];
  let totalL = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i], p1 = pts[i + 1];
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const tx = dx / len, ty = dy / len;
    const nx = -ty, ny = tx;
    segs.push({ p0, p1, len, startL: totalL, tx, ty, nx, ny });
    totalL += len;
  }
  if (!segs.length) return null;

  function toL(x, y) {
    let minD2 = Infinity;
    let bestA = 0, bestU = 0;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const vx = x - s.p0.x, vy = y - s.p0.y;
      const proj = vx * s.tx + vy * s.ty;
      const t = Math.max(0, Math.min(s.len, proj));
      const qx = s.p0.x + t * s.tx;
      const qy = s.p0.y + t * s.ty;
      const d2 = (x - qx) ** 2 + (y - qy) ** 2;
      if (d2 < minD2) {
        minD2 = d2;
        bestA = s.startL + t;
        bestU = (x - qx) * s.nx + (y - qy) * s.ny;
      }
    }
    return { a: bestA, u: bestU };
  }

  function toP(a, u) {
    let seg = segs[0];
    if (a <= 0) {
      const sx = seg.p0.x + a * seg.tx;
      const sy = seg.p0.y + a * seg.ty;
      return { x: sx + u * seg.nx, y: sy + u * seg.ny };
    }
    if (a >= totalL) {
      seg = segs[segs.length - 1];
      const extra = a - totalL;
      const sx = seg.p1.x + extra * seg.tx;
      const sy = seg.p1.y + extra * seg.ty;
      return { x: sx + u * seg.nx, y: sy + u * seg.ny };
    }
    for (let i = 0; i < segs.length; i++) {
      if (a <= segs[i].startL + segs[i].len || i === segs.length - 1) {
        seg = segs[i];
        const t = a - seg.startL;
        const sx = seg.p0.x + t * seg.tx;
        const sy = seg.p0.y + t * seg.ty;
        return { x: sx + u * seg.nx, y: sy + u * seg.ny };
      }
    }
    return { x: 0, y: 0 };
  }

  return { toL, toP, totalL };
}

function makeSections(rng, rings, spec, gap, level) {
  const bb = bboxOf(rings);
  const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
  const th = spec.angle + rFloat(rng, -0.25, 0.25);
  const dx = Math.cos(th), dy = Math.sin(th), nx = -dy, ny = dx;
  const skCoords = spec.skeleton && spec.skeleton.length >= 2 ? buildSkeletonCoords(spec.skeleton) : null;
  const toL = skCoords ? skCoords.toL : (x, y) => ({ a: (x - cx) * dx + (y - cy) * dy, u: (x - cx) * nx + (y - cy) * ny });
  const toP = skCoords ? skCoords.toP : (a, u) => ({ x: cx + a * dx + u * nx, y: cy + a * dy + u * ny });
  let amin = Infinity, amax = -Infinity, umin = Infinity, umax = -Infinity;
  for (const p of rings) for (const q of p) { const l = toL(q.x, q.y); amin = Math.min(amin, l.a); amax = Math.max(amax, l.a); umin = Math.min(umin, l.u); umax = Math.max(umax, l.u); }
  const A = Math.max(1, amax - amin), U = Math.max(1, umax - umin);

  // Familia A: cortes a lo largo de u (curvas u = c + amp·w(a)).
  const nA = cutCount(rng, spec.a, level), nB = cutCount(rng, spec.b, level);
  const spA = U / (nA + 1), spB = A / (nB + 1);
  const wave = (L) => {
    const l1 = L * rFloat(rng, 0.8, 1.4), l2 = L * rFloat(rng, 0.4, 0.6), p1 = rFloat(rng, 0, TAU), p2 = rFloat(rng, 0, TAU);
    return (t) => 0.7 * Math.sin((t / l1) * TAU + p1) + 0.3 * Math.sin((t / l2) * TAU + p2);
  };
  const wA = wave(A);
  const ampA0 = spA * (spec.aAmp ?? rFloat(rng, 0.25, 0.4));
  const cutsA = Array.from({ length: nA }, (_, k) => ({ c: umin + (k + 1) * spA + rFloat(rng, -0.12, 0.12) * spA, amp: ampA0 + rFloat(rng, -0.08, 0.08) * spA }));
  // Familia B: a = e + amp·v(u); "chevron" = venas (forma de V suave).
  const chevron = spec.bShape === "chevron";
  const wB = wave(U);
  const vB = chevron ? (u) => Math.sqrt(u * u + (U * 0.05) ** 2) / (U / 2) : wB;
  const ampB0 = chevron ? spB * rFloat(rng, 0.7, 1.0) * (spec.bSign || (rng() < 0.5 ? 1 : -1)) : spB * rFloat(rng, 0.25, 0.4);
  const cutsB = Array.from({ length: nB }, (_, k) => ({ e: amin + (k + 1) * spB + rFloat(rng, -0.1, 0.1) * spB - (chevron ? ampB0 * 0.5 : 0), amp: ampB0 + rFloat(rng, -0.06, 0.06) * spB }));
  const curA = (k, a) => cutsA[k].c + cutsA[k].amp * wA(a);
  const curB = (m, u) => cutsB[m].e + cutsB[m].amp * vB(u);

  // Etiqueta de cada punto de muestra → área y bbox de cada sección.
  const step = Math.max(0.9, Math.min(2, Math.sqrt((bb.x1 - bb.x0) * (bb.y1 - bb.y0) / 9000)));
  const secs = new Map();
  for (let y = bb.y0 + step / 2; y < bb.y1; y += step) for (let x = bb.x0 + step / 2; x < bb.x1; x += step) {
    if (!inside(rings, x, y)) continue;
    const { a, u } = toL(x, y);
    let i = 0, j = 0;
    for (let k = 0; k < nA; k++) if (u > curA(k, a)) i++;
    for (let m = 0; m < nB; m++) if (a > curB(m, u)) j++;
    const key = i * 100 + j;
    let s = secs.get(key);
    if (!s) { s = { i, j, n: 0, x0: x, y0: y, x1: x, y1: y }; secs.set(key, s); }
    s.n++; s.x0 = Math.min(s.x0, x); s.y0 = Math.min(s.y0, y); s.x1 = Math.max(s.x1, x); s.y1 = Math.max(s.y1, y);
  }
  const pad = A + U;
  const stripA = (i) => {
    const lo = [], hi = [];
    for (let a = amin - 10; a <= amax + 10; a += 1.5) {
      lo.push(toP(a, i === 0 ? umin - pad : curA(i - 1, a)));
      hi.push(toP(a, i === nA ? umax + pad : curA(i, a)));
    }
    return [...lo, ...hi.reverse()];
  };
  const stripB = (j) => {
    const lo = [], hi = [];
    for (let u = umin - 10; u <= umax + 10; u += 1.5) {
      lo.push(toP(j === 0 ? amin - pad : curB(j - 1, u), u));
      hi.push(toP(j === nB ? amax + pad : curB(j, u), u));
    }
    return [...lo, ...hi.reverse()];
  };
  const lines = [];
  for (let k = 0; k < nA; k++) { const pts = []; for (let a = amin - 4; a <= amax + 4; a += 2) pts.push(toP(a, curA(k, a))); lines.push(pts); }
  for (let m = 0; m < nB; m++) { const pts = []; for (let u = umin - 4; u <= umax + 4; u += 2) pts.push(toP(curB(m, u), u)); lines.push(pts); }
  const list = [...secs.values()].map((s) => ({ ...s, area: s.n * step * step, x1: s.x1 + step / 2, y1: s.y1 + step / 2, x0: s.x0 - step / 2, y0: s.y0 - step / 2 }));
  // Sección (clave i*100+j) de un punto, o -1 si cae fuera de la región.
  const labelAt = (x, y) => {
    if (!inside(rings, x, y)) return -1;
    const { a, u } = toL(x, y);
    let i = 0, j = 0;
    for (let k = 0; k < nA; k++) if (u > curA(k, a)) i++;
    for (let m = 0; m < nB; m++) if (a > curB(m, u)) j++;
    return i * 100 + j;
  };
  return { sections: list, stripA, stripB, lines, nA, nB, labelAt };
}

/* ====================== Facetas (cubista / vitral) ====================== */

// Corta un polígono convexo por la recta que pasa por p con normal n.
function splitConvex(pts, p, n) {
  const side = (q) => (q.x - p.x) * n.x + (q.y - p.y) * n.y;
  const a = [], b = [];
  for (let i = 0; i < pts.length; i++) {
    const P = pts[i], Q = pts[(i + 1) % pts.length], dp = side(P), dq = side(Q);
    (dp >= 0 ? a : b).push(P);
    if ((dp >= 0) !== (dq >= 0)) {
      const t = dp / (dp - dq), X = { x: P.x + (Q.x - P.x) * t, y: P.y + (Q.y - P.y) * t };
      a.push(X); b.push(X);
    }
  }
  return [a, b];
}

// Parte la región (anillos `rings`) en facetas convexas con cortes rectos de
// ángulo libre, como un vitral o un retrato cubista. Cada corte pasa cerca del
// centro de la faceta más grande y solo se acepta si ninguna mitad queda por
// debajo de ~1/3 del área objetivo: así no salen astillas dentro de la figura.
function facetSections(rng, rings, targetArea) {
  const bb = bboxOf(rings);
  const step = Math.max(0.9, Math.min(2.2, Math.sqrt((bb.x1 - bb.x0) * (bb.y1 - bb.y0) / 9000)));
  const samples = [];
  for (let y = bb.y0 + step / 2; y < bb.y1; y += step) for (let x = bb.x0 + step / 2; x < bb.x1; x += step) if (inside(rings, x, y)) samples.push({ x, y });
  const pad = 4;
  const root = { pts: [{ x: bb.x0 - pad, y: bb.y0 - pad }, { x: bb.x1 + pad, y: bb.y0 - pad }, { x: bb.x1 + pad, y: bb.y1 + pad }, { x: bb.x0 - pad, y: bb.y1 + pad }], samples, done: false };
  const polys = [root], area = (q) => q.samples.length * step * step;
  for (let guard = 0; guard < 400; guard++) {
    let big = null;
    for (const q of polys) if (!q.done && (!big || area(q) > area(big))) big = q;
    if (!big || area(big) < targetArea * 1.6) break;
    let ok = false;
    for (let tries = 0; tries < 8 && !ok; tries++) {
      const c = big.samples[Math.floor(rng() * big.samples.length)];
      const mx = big.samples.reduce((acc, q) => acc + q.x, 0) / big.samples.length, my = big.samples.reduce((acc, q) => acc + q.y, 0) / big.samples.length;
      // Eje largo de la faceta (componente principal): el corte va casi
      // perpendicular a él, así las piezas salen compactas y no en agujas.
      let sxx = 0, syy = 0, sxy = 0;
      for (const q of big.samples) { const dx = q.x - mx, dy = q.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
      const axis = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const p = { x: (mx * 2 + c.x) / 3, y: (my * 2 + c.y) / 3 }, th = axis + rFloat(rng, -0.55, 0.55), n = { x: Math.cos(th), y: Math.sin(th) };
      const sa = [], sb = [];
      for (const q of big.samples) ((q.x - p.x) * n.x + (q.y - p.y) * n.y >= 0 ? sa : sb).push(q);
      if (Math.min(sa.length, sb.length) * step * step < targetArea * 0.35) continue;
      // Grosor mínimo de cada mitad, medido a lo largo de la normal del corte.
      const depth = (list) => list.reduce((m, q) => Math.max(m, Math.abs((q.x - p.x) * n.x + (q.y - p.y) * n.y)), 0);
      if (Math.min(depth(sa), depth(sb)) < Math.sqrt(targetArea) * 0.45) continue;
      const [A, B] = splitConvex(big.pts, p, n);
      polys.splice(polys.indexOf(big), 1, { pts: A, samples: sa, done: false }, { pts: B, samples: sb, done: false });
      ok = true;
    }
    if (!ok) big.done = true;
  }
  return polys.filter((q) => q.samples.length).map((q) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of q.samples) { x0 = Math.min(x0, v.x); y0 = Math.min(y0, v.y); x1 = Math.max(x1, v.x); y1 = Math.max(y1, v.y); }
    return { pts: q.pts, area: area(q), x0: x0 - step / 2, y0: y0 - step / 2, x1: x1 + step / 2, y1: y1 + step / 2 };
  });
}

/* ====================== Origami (contorno anguloso) ====================== */
// Simplifica un contorno a pocos vértices (Douglas-Peucker): rectas largas y
// esquinas marcadas, como un papel doblado. eps en unidades de figura.
function angularize(cmds, eps = 0.035) {
  const rings = flatten(cmds, (u, v) => [u, v]);
  const dp = (pts) => {
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9;
    let iMax = 0, dMax = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((b.x - a.x) * (a.y - pts[i].y) - (a.x - pts[i].x) * (b.y - a.y)) / L; if (d > dMax) { dMax = d; iMax = i; } }
    return dMax > eps ? [...dp(pts.slice(0, iMax + 1)).slice(0, -1), ...dp(pts.slice(iMax))] : [a, b];
  };
  return rings.flatMap((r) => {
    // Se parte el anillo en dos mitades para que DP tenga extremos distintos.
    const h = Math.floor(r.length / 2), A = dp(r.slice(0, h + 1)), B = dp(r.slice(h));
    const pts = [...A.slice(0, -1), ...B.slice(0, -1)];
    return pts.length >= 3 ? polyCmds(pts.map((q) => [q.x, q.y])) : [];
  });
}

/* ============================ Página ============================ */

// Cartelas de una carta: marco, filete interior, rombos y texto centrado.
function cardPlates({ roman, name, full, h }, sw, thin) {
  const cx = full.x + full.w / 2;
  const plate = (y, text) => {
    const size = Math.min(h * 0.46, (full.w * 0.62) / Math.max(1, textWidthMm(text, 1) * 1.12)), my = y + h / 2, half = (textWidthMm(text, size) * 1.12) / 2 + h * 0.5, k = h * 0.13;
    const gem = (x) => `<path d="M ${fmt(x - k * 1.6)} ${fmt(my)} L ${fmt(x)} ${fmt(my - k)} L ${fmt(x + k * 1.6)} ${fmt(my)} L ${fmt(x)} ${fmt(my + k)} Z" fill="#fff" stroke="#000" stroke-width="${thin}"/>`;
    return `<rect x="${fmt(full.x)}" y="${fmt(y)}" width="${fmt(full.w)}" height="${fmt(h)}" fill="#fff" stroke="#000" stroke-width="${fmt(sw)}"/>` +
      `<rect x="${fmt(full.x + 2.2)}" y="${fmt(y + 2.2)}" width="${fmt(full.w - 4.4)}" height="${fmt(h - 4.4)}" fill="none" stroke="#000" stroke-width="${thin}"/>${gem(cx - half)}${gem(cx + half)}` +
      `<text x="${fmt(cx)}" y="${fmt(my + size * 0.36)}" font-family="Helvetica, Arial, sans-serif" font-size="${fmt(size)}" font-weight="bold" text-anchor="middle">${text}</text>`;
  };
  return `<g data-card="${roman}">${plate(full.y, roman)}${plate(full.y + full.h - h, name)}</g>`;
}

export async function generateZenFigure(doc, opts) {
  const seed = opts.seed >>> 0;
  const rng = createRNG(hash(seed, 0xf16e));
  for (let w = 0; w < 10; w++) rng();
  let a = opts.areaMm;
  // Dificultad (0 fácil … 1 difícil): huecos más amplios y menos secciones al
  // principio del libro; más finos y numerosos al final.
  const level = Number.isFinite(opts.difficulty) ? Math.min(1, Math.max(0, opts.difficulty)) : null;
  // Páginas de flujo: la dificultad mueve poco la separación (1.12→0.95); con 1.3 los patrones
  // salían enormes en regiones de 10–20 mm y dejaban huecos.
  const gap = Math.max(1.4, clampN(opts.minGapMm, 1, 5, 1.9) * (level === null ? 1 : opts.flowPage ? 1.12 - 0.17 * level : 1.3 - 0.45 * level));
  // «Tu turno»: la figura queda con sus secciones vacías para dibujar los
  // tangles propios (el fondo, ligero).
  const empty = opts.emptySections === true;
  // figureStyle: "strings" (secciones curvas, por defecto), "facet" (cortes
  // rectos, cubista: facetas grandes, muchas lisas) o "glass" (vitral: piezas
  // pequeñas, todas lisas, con plomo grueso).
  const fStyle = ["facet", "glass"].includes(opts.figureStyle) ? opts.figureStyle : "strings";
  const facetPlain = fStyle === "glass" ? 1 : 0.3;
  // Relleno rico (bandas de eco, orbes) y figuras escondidas; richFill: false los apaga.
  const rich = !empty && opts.richFill !== false;
  const stroke = clampN(opts.patternStrokeMm, 0.15, 1.5, 0.35);
  const strStroke = clampN(opts.stringStrokeMm, 0.2, 2, 0.55);
  const outMul = opts.figureAngular ? 1.4 : 1; // origami: contorno más grueso (R4)
  const outStroke = clampN(opts.cellBorderWidthMm, 0.3, 3, 1.0) * outMul;
  const sketchy = clampN(opts.sketchy, 0, 2, 0.3);
  const prefix = `f_${(seed % 1000000).toString(16)}_`;
  const defs = [], body = [];
  let nid = 0;
  const id = (t) => `${prefix}${t}${nid++}`;

  // Figura: la pedida (figureName) o una por semilla.
  const ids = Array.isArray(opts.figures) && opts.figures.length ? opts.figures.filter((f) => FIGURES[f]) : FIGURE_IDS;
  const figName = FIGURES[opts.figureName] ? opts.figureName : ids[Math.floor(rng() * ids.length)];
  const def0 = { ...FIGURES[figName], ...(FIGURES[figName].build ? FIGURES[figName].build(rng) : {}) };
  // Carta (tarot): dos cartelas fuera de la escena, número arriba y nombre abajo.
  const card = def0.card && !opts.noCard ? { ...def0.card, full: a, h: Math.min(18, a.h * 0.075) } : null;
  if (card) a = { x: a.x, y: a.y + card.h, w: a.w, h: a.h - 2 * card.h };
  // Origami: todos los contornos pasan a polígonos de pocos vértices.
  const ang = opts.figureAngular ? (list) => (list || []).map((q) => ({ ...q, cmds: angularize(q.cmds, 0.026) })) : (l) => l;
  const def = opts.figureAngular ? { ...def0, parts: ang(def0.parts), back: ang(def0.back), front: ang(def0.front),
    silhouette: def0.silhouette && def0.silhouette.map((c) => angularize(c, 0.026)) } : def0;
  const parts = def.parts, back = def.back || [], front = def.front || [];

  // Encaje: escala y centro a partir de la silueta girada.
  // Las figuras simétricas no se giran: el espejo se hace respecto a la vertical.
  let rot = def.mirror ? 0 : (def.rot || 0) * (rng() < 0.5 ? 1 : -1) + rFloat(rng, -0.06, 0.06);
  if (Number.isFinite(opts.figureRot) && !def.mirror) rot = opts.figureRot;
  const silCmds = def.silhouetteFromParts ? [...parts, ...back].map((p) => p.cmds) : def.silhouette;
  const unitRings = silCmds.flatMap((c) => flatten(c, (u, v) => [u * Math.cos(rot) - v * Math.sin(rot), u * Math.sin(rot) + v * Math.cos(rot)]));
  const ub = bboxOf(unitRings);
  // Auras: pocas (1–2) para que la figura se funda con el fondo y haya que
  // buscarla; figureAuras [mín, máx] lo cambia (el fondo ligero usa 2–4).
  const [auraLo, auraHi] = Array.isArray(opts.figureAuras) ? opts.figureAuras : [1, 2];
  const aura = fStyle === "glass" ? 1 : rInt(rng, auraLo, auraHi);
  // fitGapMm (infantil): el margen de encaje no crece con la separación de los
  // patrones; si no, un trazo más abierto encogía la figura.
  const roomGap = Number.isFinite(opts.fitGapMm) ? Math.min(gap, opts.fitGapMm) : gap;
  const room = aura * roomGap * 1.6 + roomGap * 3; // margen para auras y respiro
  const bottomRoom = def.branch || def.stem ? 0.06 : 0;
  const sFit = Math.min((a.w - 2 * room) / (ub.x1 - ub.x0), (a.h - 2 * room) / ((ub.y1 - ub.y0) * (1 + bottomRoom)));
  // Encuadre: «center» (a página completa), «offset» (más pequeña y movida a
  // un lado o esquina: más fondo para colorear) o «zoom» (más grande que la
  // página y recortada por el marco, como un primer plano).
  const layouts = { center: 0.4, offset: 0.35, zoom: 0.25 };
  let layout = layouts[opts.figureLayout] !== undefined ? opts.figureLayout : null;
  const lr = rng();
  // Variante por aparición (libro): cuando la figura vuelve a salir cambia de
  // encuadre y de fondo. El espejo solo no basta: en las figuras simétricas
  // (oso, búho, mariposa) no se nota. figureVariantKey fija, por figura y
  // libro, el orden de encuadres; figureCycle es la vuelta (0 = primera vez).
  const variant = Number.isInteger(opts.figureCycle) && opts.figureCycle >= 0 && !empty
    ? { cycle: opts.figureCycle, rng: createRNG(hash(opts.figureVariantKey >>> 0, 0x7a11)) } : null;
  if (!layout && variant) {
    const left = Object.entries(layouts).filter(([k]) => !(opts.figureAngular && k === "zoom"));
    const order = [];
    while (left.length) {
      let r = variant.rng() * left.reduce((acc, [, w]) => acc + w, 0), k = left.length - 1;
      for (let i = 0; i < left.length; i++) { if ((r -= left[i][1]) < 0) { k = i; break; } }
      order.push(left.splice(k, 1)[0][0]);
    }
    // Con 2 encuadres (origami) y el espejo alternando, la vuelta 2 repetiría
    // la combinación de la 0: se desplaza una posición por cada vuelta completa.
    const k = variant.cycle, len = order.length;
    layout = order[(len % 2 === 0 ? k + Math.floor(k / len) : k) % len];
  }
  if (card) layout = "center";
  if (!layout) layout = empty ? "center" : lr < 0.4 ? "center" : lr < 0.75 ? "offset" : "zoom";
  // Origami recortado por el marco deja de leerse: se queda entero.
  if (opts.figureAngular && layout === "zoom") layout = "center";
  // Figuras delgadas o apaisadas (neurona, mosasaurio, diplodoco): en «offset»
  // quedaban diminutas en un mar de fondo. Se mueven igual, pero se encogen poco.
  // Área de la UNIÓN de las piezas (no la suma: las piezas solapadas contaban dos veces
  // y sobrestimaban la cobertura, p. ej. owl 61 % frente a 49 % medido en raster).
  const silArea = unionAreaUnit(silCmds.map((c) => flatten(c, (u, v) => [u * Math.cos(rot) - v * Math.sin(rot), u * Math.sin(rot) + v * Math.cos(rot)])), ub);
  const thin = (silArea * sFit * sFit) / (a.w * a.h) < SMALL_FIGURE_COVER;
  const s0 = sFit * (layout === "offset" ? (thin ? rFloat(rng, 0.86, 0.94) : rFloat(rng, 0.66, 0.8)) : layout === "zoom" ? rFloat(rng, 1.1, 1.22) : 1);
  // Encaje por área (R6): una figura delgada encajada por su caja deja la página
  // casi vacía (diplodoco, neurona: 6-12 % del marco). Se amplía hasta cubrir
  // ~18 % y lo que no cabe se recorta por el lado contrario a la cabeza. La
  // cabeza se deduce de los detalles (ojos, pico: deco); sin ellos, la
  // ampliación es menor y el recorte se reparte.
  const FIT_COVER = 0.18;
  const cov0 = (silArea * s0 * s0) / (a.w * a.h);
  let headU = null, headV = null;
  const headDeco = def.deco; // sirve para saber dónde está la cabeza
  if (typeof headDeco === "function" && !empty) {
    const dp = (headDeco() || []).filter((q) => q && q.cmds).flatMap((q) => flatten(q.cmds, (u, v) => [u * Math.cos(rot) - v * Math.sin(rot), u * Math.sin(rot) + v * Math.cos(rot)])).flat();
    if (dp.length) { const db = bboxOf([dp]); headU = (db.x0 + db.x1) / 2; headV = (db.y0 + db.y1) / 2; }
  }
  const maxBoost = opts.figureFit === "box" || empty || layout === "zoom" ? 1 : headU === null ? 1.15 : opts.figureAngular ? 1.25 : 1.4;
  const boost = cov0 < FIT_COVER ? Math.min(maxBoost, Math.sqrt(FIT_COVER / Math.max(cov0, 1e-6))) : 1;
  const s = s0 * boost;
  // Cobertura real de la silueta sobre el marco (para auditoría M2).
  const coverage = Math.min(1, (silArea * s * s) / (a.w * a.h));
  const figW = (ub.x1 - ub.x0) * s, figH = (ub.y1 - ub.y0) * s;
  const overX = boost > 1 ? Math.max(0, figW - (a.w - 2 * room)) : 0;
  const overY = boost > 1 ? Math.max(0, figH * (1 + bottomRoom) - (a.h - 2 * room)) : 0;
  const cropped = overX > 0 || overY > 0;
  // Holgura para mover la figura: dentro del marco (offset) o hasta un ~25 %
  // fuera de él (zoom).
  // Primer plano suave: sale del marco como mucho un ~6 % (antes ~12 %: se
  // perdían cabezas y la figura dejaba de leerse).
  const slackX = layout === "zoom" ? Math.max(0, (figW - a.w) / 2) + figW * 0.06 : Math.max(0, (a.w - 2 * room - figW) / 2);
  const slackY = layout === "zoom" ? Math.max(0, (figH - a.h) / 2) + figH * 0.06 : Math.max(0, (a.h - 2 * room - figH * (1 + bottomRoom)) / 2);
  let ox = layout === "center" ? 0 : rFloat(rng, -1, 1) * Math.max(0, slackX);
  let oy = layout === "center" ? 0 : rFloat(rng, -1, 1) * Math.max(0, slackY);
  // Recorte dirigido: el lado de la cabeza queda dentro; con suelo, se conserva la base.
  const midU = (ub.x0 + ub.x1) / 2, midV = (ub.y0 + ub.y1) / 2;
  if (overX > 0) ox = headU === null ? 0 : (headU > midU ? -1 : 1) * overX / 2;
  if (overY > 0) oy = def.branch || def.stem ? -overY / 2 : headV === null ? 0 : (headV > midV ? -1 : 1) * overY / 2;
  // Con suelo (rama, tallo) la figura va de la mitad hacia abajo: no flota.
  if ((def.branch || def.stem) && layout === "offset") oy = Math.abs(oy);
  const fcx = a.x + a.w / 2 - ((ub.x0 + ub.x1) / 2) * s + ox;
  const fcy = a.y + a.h / 2 - ((ub.y0 + ub.y1) / 2) * s - (bottomRoom ? a.h * 0.02 : 0) + oy;
  const c = Math.cos(rot), sn = Math.sin(rot);
  const tf = (u, v) => [fcx + (u * c - v * sn) * s, fcy + (u * sn + v * c) * s];

  const pb = (sk = sketchy) => new PathBuilder({ sketchy: sk, rng });
  const shapeD = (cmds, sk = sketchy) => emitPath(pb(sk), cmds, tf).d;
  const clipOf = (d) => { const cid = id("c"); defs.push(`<clipPath id="${cid}"><path d="${d}"/></clipPath>`); return cid; };
  // Silueta de varias piezas con un solo contorno exterior: trazo grueso de
  // todas y, encima, su relleno blanco (tapa los contornos internos, que
  // dejaban astillas). El tangle va después, recortado a la unión.
  // Antes, un halo blanco sin línea: los cortes del tangle de debajo se unen
  // al halo en vez de quedar como astillas pegadas al contorno.
  const unionShape = (ds, w, inner, halo = gap * 2.4) => `${ds.map((d) => `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="${fmt(halo)}" stroke-linejoin="round"/>`).join("")}` +
    `${ds.map((d) => `<path d="${d}" fill="#fff" stroke="#000" stroke-width="${fmt(w * 2)}" stroke-linejoin="round"/>`).join("")}` +
    `${ds.map((d) => `<path d="${d}" fill="#fff" stroke="none"/>`).join("")}${inner}`;
  const el = (d, fill = "none", w = stroke) => `<path d="${d}" fill="${fill}" stroke="#000" stroke-width="${fmt(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;

  // Elegir tangle evitando repetir: cada uso divide el peso.
  const used = new Map();
  let last = [];
  // tanglePalette: tangles permitidos en esta página (libro). Si deja un
  // grupo con menos de 3, ese grupo usa su lista completa.
  // Las páginas de flujo usan todo el repertorio: la paleta de 8 es para figuras.
  const palette = Array.isArray(opts.tanglePalette) && opts.tanglePalette.length && !opts.flowPage ? new Set(opts.tanglePalette) : null;
  // excludeTangles: nunca en este estilo (infantil: sin tangles avanzados ni
  // los de muchas manchitas). Si un grupo se queda vacío, se ignora.
  const banned = Array.isArray(opts.excludeTangles) ? new Set(opts.excludeTangles) : null;
  const pickTangle = (pool) => {
    const all = pool.map((t) => (typeof t === "string" ? byId.get(t) : t)).filter(Boolean);
    const allowed = banned ? all.filter((t) => !banned.has(t.id)) : all;
    const full = allowed.length ? allowed : all;
    // Si hay paleta definida, usar solo tangles de la paleta (sin fallback al pool completo).
    // Esto garantiza que las figuras respeten la paleta del libro.
    const inPal = palette ? full.filter((t) => palette.has(t.id)) : full;
    const list = inPal.length > 0 ? inPal : full;
    let tot = 0;
    const ws = list.map((t) => {
      let w = last.includes(t.id) ? 0.05 : 1 / (1 + 3 * (used.get(t.id) || 0));
      // Con dificultad: los tangles sencillos dominan al principio y los
      // complejos al final (nunca desaparece ninguno del todo).
      if (level !== null) w *= HARD.has(t.id) ? 0.15 + level : 1.15 - level;
      tot += w; return w;
    });
    let r = rng() * tot, pick = list[list.length - 1];
    for (let i = 0; i < list.length; i++) { if ((r -= ws[i]) < 0) { pick = list[i]; break; } }
    used.set(pick.id, (used.get(pick.id) || 0) + 1);
    last = [...last.slice(-2), pick.id];
    return pick;
  };

  // Tangle recortado a la caja `box` (girado al azar).
  const tangleIn = (t, box, gapMul = 1, ang = rFloat(rng, 0, Math.PI)) => {
    const w = box.x1 - box.x0, h = box.y1 - box.y0, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
    const ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang));
    const hw = (ca * w + sa * h) / 2 + 2, hh = (sa * w + ca * h) / 2 + 2;
    let layers = [];
    try { layers = t.fn(createRNG(hash(seed, 7000 + nid)), { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh }, { gap: gap * gapMul, stroke, sketchy: sketchy * 0.8 }) || []; } catch (e) { layers = []; }
    const inner = layers.filter((l) => l && l.d).map((l) => (l.stroke === false ? `<path d="${l.d}" fill="${l.fill}" stroke="none"/>` : el(l.d, l.fill))).join("");
    return inner ? `<g transform="rotate(${fmt((ang * 180) / Math.PI)} ${fmt(cx)} ${fmt(cy)})" data-tangle="${t.id}">${inner}</g>` : "";
  };

  // Región de una página de flujo: si el patrón sorteado sale vacío en esa forma, se prueba
  // otro (hasta 6): una región en blanco es un defecto, no un respiro.
  // ang: ángulo fijo, o una función t => ángulo|undefined (undefined = giro libre).
  // Separación de las páginas de flujo: con ×0.95 la página media quedaba un 20 % por encima
  // del límite de zonas diminutas (27 de 60 marcadas); con ×1.25, 0 de 60 y 13 % de tinta.
  const flowGapMul = Number.isFinite(opts.flowGapMul) ? opts.flowGapMul : 1.25;
  const flowFill = (pool, box, gapMul, ang) => {
    for (let k = 0; k < 6; k++) { const t = pickTangle(pool); const out = tangleIn(t, box, gapMul, typeof ang === "function" ? ang(t) : ang); if (out) return out; }
    return "";
  };

  /* ---- 1) Fondo ---- */
  const frame = { x0: a.x, y0: a.y, x1: a.x + a.w, y1: a.y + a.h };
  const frameD = polyD([{ x: frame.x0, y: frame.y0 }, { x: frame.x1, y: frame.y0 }, { x: frame.x1, y: frame.y1 }, { x: frame.x0, y: frame.y1 }]);
  // Fondo denso (rayos o strings) para que la figura se funda con él; el
  // fondo ligero («airy») queda para «Tu turno» y el preset de fondo ligero.
  // Con variante, el fondo alterna rayos / strings entre apariciones de la figura.
  // Fondos temáticos: si el preset define themedBackground, usar el generador
  // específico del tema (dino → helechos, ocean → burbujas, etc.).
  const bgPick = (dflt) => (variant ? (Math.floor(variant.rng() * 2) + variant.cycle) % 2 === 0 ? "rays" : "strings" : dflt);
  const themedBgFn = opts.themedBackground && THEME_BG_GENERATORS[opts.themedBackground] ? THEME_BG_GENERATORS[opts.themedBackground] : null;
  // El tema va como capa sobre el fondo de tangles (por defecto): solo, el
  // fondo quedaba casi en blanco (un puñado de estrellas). «only» lo deja solo
  // (infantil, «Tu turno»).
  const themedOnly = !!themedBgFn && (empty || opts.themedBackgroundMode === "only");
  const themedOverlay = !!themedBgFn && !themedOnly && opts.figureBackground !== "none";
  // Página de flujo: «mixed» alterna por semilla entre bandas curvas (55 %) y estallido radial (45 %).
  const flowKind = opts.flowPage ? (opts.figureBackground === "rays" || opts.figureBackground === "strings" ? opts.figureBackground : hash(seed, 0xf10) % 100 < 45 ? "rays" : "strings") : null;
  const bgKind = flowKind || (themedOnly ? "themed" : fStyle !== "strings" ? "facets" : opts.figureBackground || (empty ? "airy" : bgPick(rng() < 0.5 ? "rays" : "strings")));
  const kidsBg = bgKind === "themed" && opts.themedBackground === "kids" && !empty;
  const frameRings = [[{ x: frame.x0, y: frame.y0 }, { x: frame.x1, y: frame.y0 }, { x: frame.x1, y: frame.y1 }, { x: frame.x0, y: frame.y1 }]];
  const frameClip = clipOf(frameD);
  const bg = [], bgLines = [], landscape = []; // paisaje infantil (colinas o dunas)
  if (opts.figureBackground === "none") {
    // Escena: el fondo lo pone la página una sola vez (generateZenScene).
  } else if (bgKind === "themed") {
    // Fondo temático: el generador específico del tema produce formas simples
    // que se recortan al marco. No usa tangles del BG_POOL, sino geometría
    // propia del tema (helechos, burbujas, estrellas, moléculas, nubes…).
    // Infantil: el fondo se coloca después, cuando ya se sabe dónde
    // están la figura y las siluetas escondidas (themeMotifs).
    const themedSvg = kidsBg ? "" : themedBgFn(rng, frame, { _stroke: stroke });
    if (kidsBg) {
      // Paisaje: dos colinas detrás del suelo, o dos dunas si la figura nada.
      const lrng = createRNG(hash(seed, 0x1a4d)), W0 = frame.x1 - frame.x0, H0 = frame.y1 - frame.y0;
      const base = def.branch && opts.groundBand !== false ? Math.min(tf(0, def.branch + 0.06)[1], frame.y1) : null;
      const rows = base === null ? [[frame.y1 - H0 * 0.2, H0 * 0.022, 2.2], [frame.y1 - H0 * 0.1, H0 * 0.018, 2.8]] : [[base - H0 * 0.3, H0 * 0.05, 1.3], [base - H0 * 0.16, H0 * 0.04, 1.7]];
      for (const [y0, amp, waves] of rows) {
        const ph = rFloat(lrng, 0, TAU), pts = [];
        for (let k = 0; k <= 60; k++) pts.push({ x: frame.x0 + (W0 * k) / 60, y: y0 + amp * Math.sin((k / 60) * waves * TAU + ph) });
        landscape.push(pts);
        const b = pb(); smoothPath(b, pts);
        bg.push(`<g clip-path="url(#${frameClip})">${el(b.d, "none", stroke * 1.1)}</g>`);
      }
    }
    if (themedSvg) bg.push(`<g clip-path="url(#${frameClip})">${themedSvg}</g>`);
  } else if (bgKind === "rays" && opts.flowPage) {
    // Estallido radial de página completa: disco central y tres anillos, cada uno
    // partido en 10–14 cuñas con su propio patrón (como los mandalas «sunburst»).
    const cx0 = a.x + a.w / 2, cy0 = a.y + a.h / 2, half = Math.hypot(a.w, a.h) / 2;
    // Mandala (variante): disco central mayor, más anillos y más cuñas, con roseta en el centro.
    const mandala = !!opts.mandala;
    const nW = mandala ? rInt(rng, 16, 20) : rInt(rng, 10, 14), t0 = rng() * TAU;
    const radii = (mandala ? [0.12, 0.26, 0.42, 0.6, 0.8] : [0.15, 0.3, 0.5]).map((f) => f * half);
    const edges = [0, ...radii, half * 2];
    const circ = (r) => `M ${fmt(cx0 - r)} ${fmt(cy0)} a ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(2 * r)} 0 a ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-2 * r)} 0 Z`;
    const ringClip = (r0, r1) => { const cid = id("c"); defs.push(`<clipPath id="${cid}"><path clip-rule="evenodd" d="${circ(r1)}${r0 > 0 ? " " + circ(r0) : ""}"/></clipPath>`); return cid; };
    const rayAng = Array.from({ length: nW }, (_, k) => t0 + (k / nW) * TAU);
    for (let z = 0; z < edges.length - 1; z++) {
      const zc = ringClip(edges[z], edges[z + 1]);
      if (z === 0) { bg.push(`<g clip-path="url(#${zc})">${flowFill(opts.flowPool || (mandala ? MANDALA_CENTER_POOL : FLOW_CENTER_POOL), { x0: cx0 - edges[1], y0: cy0 - edges[1], x1: cx0 + edges[1], y1: cy0 + edges[1] }, flowGapMul * 0.95)}</g>`); continue; }
      for (let k = 0; k < nW; k++) {
        const ta = rayAng[k], tb = ta + TAU / nW, Rr = half * 2.2;
        const pts = [{ x: cx0, y: cy0 }];
        for (let q = 0; q <= 8; q++) { const t = ta + ((tb - ta) * q) / 8; pts.push({ x: cx0 + Math.cos(t) * Rr, y: cy0 + Math.sin(t) * Rr }); }
        const wedge = clipToRect(pts, frame);
        if (wedge.length < 3) continue;
        const wc = clipOf(polyD(wedge));
        bg.push(`<g clip-path="url(#${zc})"><g clip-path="url(#${wc})">${flowFill(opts.flowPool || FLOW_POOL, bboxOf([wedge]), flowGapMul)}</g></g>`);
      }
    }
    const lines = pb(sketchy * 0.5);
    for (const t of rayAng) lines.moveTo(cx0 + Math.cos(t) * radii[0], cy0 + Math.sin(t) * radii[0]).lineTo(cx0 + Math.cos(t) * half * 2.2, cy0 + Math.sin(t) * half * 2.2);
    const ringsD = radii.map(circ).join(" ");
    if (rich) bg.push(`<g clip-path="url(#${frameClip})"><path d="${lines.d}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.6)}"/><path d="${ringsD}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.6)}"/></g>`);
    bgLines.push(el(lines.d, "none", strStroke), el(ringsD, "none", strStroke * 1.25));
  } else if (bgKind === "rays") {
    // Cuñas desde el centro de la figura hasta el marco, cada una con un tangle amplio.
    const n = rInt(rng, 5, 8), t0 = rng() * TAU, Rr = Math.hypot(a.w, a.h);
    const fx = fcx, fy = fcy;
    const rays = [];
    for (let k = 0; k < n; k++) {
      const t = t0 + (k / n) * TAU + rFloat(rng, -0.15, 0.15) * (TAU / n);
      rays.push(t);
    }
    rays.sort((p, q) => p - q);
    for (let k = 0; k < n; k++) {
      const ta = rays[k], tb = k + 1 < n ? rays[k + 1] : rays[0] + TAU;
      const pts = [{ x: fx, y: fy }];
      for (let q = 0; q <= 8; q++) { const t = ta + ((tb - ta) * q) / 8; pts.push({ x: fx + Math.cos(t) * Rr, y: fy + Math.sin(t) * Rr }); }
      const wedge = clipToRect(pts, frame);
      if (wedge.length < 3) continue;
      const cid = clipOf(polyD(wedge));
      // Una de cada ~5 cuñas queda lisa (zonas amplias para colorear con
      // calma), salvo las enormes: más del 12 % del marco se lee como error.
      const wArea = Math.abs(wedge.reduce((acc, q, i) => { const r = wedge[(i + 1) % wedge.length]; return acc + q.x * r.y - r.x * q.y; }, 0)) / 2;
      // Pocas cuñas lisas (1 de cada 10) y solo pequeñas: el fondo no queda vacío.
      if (rng() < 0.1 && wArea < a.w * a.h * 0.02) continue;
      const t = pickTangle(BG_POOL);
      // El patrón cubre solo la caja de su cuña: generarlo sobre toda la
      // página era lento y resvg descarta contenido mucho mayor que el lienzo.
      bg.push(`<g clip-path="url(#${cid})">${tangleIn(t, bboxOf([wedge]), BG_GAP)}</g>`);
    }
    const lines = pb(sketchy * 0.6);
    for (const t of rays) lines.moveTo(fx, fy).lineTo(fx + Math.cos(t) * Rr, fy + Math.sin(t) * Rr);
    // Margen blanco junto a las líneas del fondo (sin astillas en los cortes).
    if (rich) bg.push(`<path d="${lines.d}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.6)}"/>`);
    bgLines.push(el(lines.d, "none", strStroke));
  } else if (bgKind === "strings") {
    // Página de flujo (sin figura): bandas curvas que cruzan toda la página, cada
    // región con un patrón distinto del repertorio completo, como los zentangles
    // «de página entera» hechos a mano.
    const flow = !!opts.flowPage;
    const flowGap = flowGapMul; // multiplicador de la separación (tangleIn lo multiplica por gap)
    const flowAng = flow ? rFloat(rng, 0, Math.PI) : 0;
    const sec = makeSections(rng, frameRings, flow
      ? { angle: flowAng, a: [4, 6], b: [3, 5], aAmp: rFloat(rng, 0.35, 0.5) }
      : { angle: rFloat(rng, 0, Math.PI), a: [2, 3], b: [1, 2] }, gap);
    for (const sct of sec.sections) {
      if (sct.area < 150) continue;
      if (flow) {
        const ca = clipOf(polyD(clipToRect(sec.stripA(sct.i), frame))), cb = clipOf(polyD(sec.stripB(sct.j)));
        // Patrones orientados a la banda: las escamas y líneas siguen la dirección de la curva.
        // Tangente local: la curva de banda más cercana al centro de la región.
        const cxr = (sct.x0 + sct.x1) / 2, cyr = (sct.y0 + sct.y1) / 2;
        const kLine = Math.min(sct.i, sec.nA - 1), line = sec.lines[kLine] || [];
        let bestK = 0, bestD = Infinity;
        for (let q = 0; q < line.length; q++) { const dd = (line[q].x - cxr) ** 2 + (line[q].y - cyr) ** 2; if (dd < bestD) { bestD = dd; bestK = q; } }
        const pa = line[Math.max(0, bestK - 1)] || line[bestK], pb = line[Math.min(line.length - 1, bestK + 1)] || line[bestK];
        const tangent = pa && pb ? Math.atan2(pb.y - pa.y, pb.x - pa.x) : flowAng;
        // Solo los patrones «de flujo» siguen la curva: alinear rejillas y ladrillos con el
        // borde de la banda dejaba tiras finas (19 de 30 páginas marcadas frente a 10).
        const ang = opts.flowOrient === false ? undefined : (t) => (FLOW_FOLLOW.has(t.id) ? tangent : undefined);
        bg.push(`<g clip-path="url(#${ca})"><g clip-path="url(#${cb})">${flowFill(opts.flowPool || FLOW_POOL, sct, flowGap, ang)}</g></g>`);
        continue;
      }
      // Una sección lisa es respiro; una lisa enorme (más del 12 % del marco)
      // se lee como un error. El sorteo se mantiene para no mover la semilla.
      if (rng() < 0.1 && sct.area < a.w * a.h * 0.02) continue;
      const ca = clipOf(polyD(clipToRect(sec.stripA(sct.i), frame))), cb = clipOf(polyD(sec.stripB(sct.j)));
      bg.push(`<g clip-path="url(#${ca})"><g clip-path="url(#${cb})">${tangleIn(pickTangle(BG_POOL), sct, BG_GAP)}</g></g>`);
    }
    const lines = pb(sketchy * 0.6);
    for (const p of sec.lines) smoothPath(lines, p);
    // Margen blanco junto a las líneas del fondo (sin astillas en los cortes).
    if (rich) bg.push(`<path d="${lines.d}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.6)}"/>`);
    bgLines.push(el(lines.d, "none", strStroke));
  } else if (bgKind === "facets") {
    // Facetas rectas en todo el marco (la figura las tapa). Vitral: piezas
    // pequeñas y lisas; cubista: grandes, la mitad con un tangle amplio.
    // En vitral el fondo va en piezas más grandes que la figura: así destaca.
    // Origami (R4): piezas de fondo mayores que las de la figura y la mitad lisas,
    // para que la figura no se pierda entre facetas iguales a las suyas.
    const lightBg = !!opts.figureAngular;
    const target = fStyle === "glass" ? 900 : lightBg ? 1900 : 1100;
    const facets = facetSections(rng, frameRings, target);
    const lines = pb(sketchy * 0.4);
    for (const f of facets) {
      const poly = clipToRect(f.pts, frame);
      if (poly.length < 3) continue;
      lines.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) lines.lineTo(poly[i].x, poly[i].y);
      lines.close();
      // Cubista: lisas solo algunas piezas pequeñas (las grandes, vacías, se
      // leían como huecos sin nada que colorear).
      if (fStyle === "glass" || f.area < 200 || (rng() < 0.3 && f.area < a.w * a.h * 0.02)) continue;
      if (lightBg && rng() < 0.5 && f.area < 1500) continue;
      bg.push(`<g clip-path="url(#${clipOf(polyD(poly))})">${tangleIn(pickTangle(BG_POOL), f, BG_GAP)}</g>`);
    }
    if (fStyle !== "glass") bg.push(`<path d="${lines.d}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.6)}"/>`);
    bgLines.push(el(lines.d, "none", fStyle === "glass" ? strStroke * 1.3 : strStroke));
  } else {
    // Aire: anillos sueltos grandes y pocos (respiro para colorear con calma).
    bg.push(`<g clip-path="url(#${frameClip})">${tangleIn(byId.get("purk"), frame, 2.1)}</g>`);
  }
  // Sin un recorte de marco que envuelva a los demás: cada región ya viene
  // recortada al marco (resvg pierde contenido con recortes anidados grandes).
  body.push(bg.join(""));
  if (bgLines.length) body.push(`<g clip-path="url(#${frameClip})">${bgLines.join("")}</g>`);
  if (themedOverlay && (opts.backgroundOnly || opts.flowPage)) { // con figura, los motivos van después, en sitios libres
    // Semilla propia: la capa temática no mueve el sorteo de la figura.
    const trng = createRNG(hash(seed, 0x7e3d));
    const motifs = themedBgFn(trng, frame, { _stroke: strStroke });
    if (motifs) body.push(`<g clip-path="url(#${frameClip})" data-themed="${opts.themedBackground}">${knockoutThemed(motifs, gap * 2.2)}</g>`);
  }
  let miniBoxes = [];
  const minisAt = body.length; // las figuritas escondidas van aquí (ver más abajo)
  // Solo el fondo (escenas): la página pide el fondo a marco completo y coloca
  // encima las figuras, cada una sin fondo propio.
  if (opts.backgroundOnly || opts.flowPage) {
    if (opts.drawFrame !== false) body.push(el(polyD(frameRings[0]), "none", (outStroke / outMul) * 1.1));
    if (Array.isArray(doc.defs)) doc.defs.push(...defs);
    else doc.body.unshift("<defs>" + defs.join("") + "</defs>");
    doc.body.push(...body);
    return { figure: null, background: bgKind };
  }

  // Un tangle infantil para la caja `box`; ok(x, y, r) dice si un detalle cabe entero ahí.
  let kidLast = [];
  const kidTangle = (box, ok, ids = Object.keys(KID_TANGLES), mul = 1, tilt = 0.9) => {
    const free = ids.filter((k) => !kidLast.includes(k)), id = free[Math.floor(rng() * free.length)];
    kidLast = [...kidLast.slice(-4), id];
    const w = box.x1 - box.x0, h = box.y1 - box.y0, an = rFloat(rng, -tilt, tilt), ca = Math.cos(an), sa = Math.sin(an);
    // Celda grande al empezar el libro y menor al final; en zonas estrechas baja para que se lea el patrón.
    const c = Math.max(7.5, Math.min(13 - 3.5 * (level ?? 0.5), Math.min(w, h) * 0.55)) * mul;
    const cx = (box.x0 + box.x1) / 2 + rFloat(rng, -0.5, 0.5) * c, cy = (box.y0 + box.y1) / 2 + rFloat(rng, -0.5, 0.5) * c;
    const at = (u, v) => [cx + u * ca - v * sa, cy + u * sa + v * ca], T = (u, v) => at(u, v).map(fmt).join(" ");
    // Solo se emite lo que cae en la zona visible (con 2 mm de sobra): SVG ligero y sin coordenadas lejanas.
    const X0 = Math.max(box.x0, frame.x0) - 2, X1 = Math.min(box.x1, frame.x1) + 2, Y0 = Math.max(box.y0, frame.y0) - 2, Y1 = Math.min(box.y1, frame.y1) + 2;
    T.near = (u, v) => { const [x, y] = at(u, v); return x > X0 - c && x < X1 + c && y > Y0 - c && y < Y1 + c; };
    T.line = (...uv) => {
      let d = "", end = "";
      for (let k = 1; k < uv.length; k++) {
        const [x, y] = at(...uv[k - 1]), [x2, y2] = at(...uv[k]), dx = x2 - x, dy = y2 - y;
        let t0 = 0, t1 = 1;
        for (const [p, q] of [[-dx, x - X0], [dx, X1 - x], [-dy, y - Y0], [dy, Y1 - y]]) { if (Math.abs(p) < 1e-9) { if (q < 0) t0 = 2; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); }
        if (t0 >= t1) continue;
        const from = `${fmt(x + dx * t0)} ${fmt(y + dy * t0)}`, to = `${fmt(x + dx * t1)} ${fmt(y + dy * t1)}`;
        d += `${from === end ? "" : `M${from}`}L${to}`; end = to;
      }
      return d;
    };
    const { net, bits } = KID_TANGLES[id](T, Math.hypot(w, h) / 2 + c, c);
    const whole = bits.map(([u, v, q, kind]) => [...at(u, v), q, kind]).filter(([x, y, q]) => ok(x, y, q));
    if (!net) return "";
    return `<g data-tangle="${id}">${el(net, "none", stroke)}${whole.map(([x, y, q, kind]) => el(MOTIF_SHAPES[kind][2](x, y, kind === "pearl" ? q / 0.75 : q, an), "none", stroke)).join("")}</g>`;
  };

  const hillsAt = body.length; // los tangles de colinas y dunas van aquí, detrás del aura

  /* ---- 2) Auras (eco del contorno) mediante trazos anchos negro/blanco ---- */
  const silD = silCmds.map((cm) => shapeD(cm, 0)).join(" ");
  const ringGap = gap * rFloat(rng, 1.5, 2.0);
  const auraEls = [];
  // Halo blanco por fuera del aura exterior y margen junto al marco: los
  // tangles del fondo que cortan quedan unidos a ellos, no como astillas.
  // (Solo con strings: en facetado y vitral las líneas deben llegar al marco.)
  if (rich && fStyle === "strings") auraEls.push(`<path d="${silD}" fill="none" stroke="#fff" stroke-width="${fmt(2 * aura * ringGap + stroke + gap * (kidsBg ? 0 : 3))}" stroke-linejoin="round"/>`,
    ...(opts.figureBackground === "none" || kidsBg ? [] : [`<path d="${frameD}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 3)}"/>`]));
  for (let k = aura; k >= 1; k--) {
    const wOut = 2 * k * ringGap;
    // Origami: esquinas rectas también en las auras.
    const lj = opts.figureAngular ? 'stroke-linejoin="miter" stroke-miterlimit="3"' : 'stroke-linejoin="round"';
    auraEls.push(`<path d="${silD}" fill="none" stroke="#000" stroke-width="${fmt(wOut + stroke)}" ${lj}/>`);
    auraEls.push(`<path d="${silD}" fill="none" stroke="#fff" stroke-width="${fmt(wOut - stroke)}" ${lj}/>`);
  }
  // Infantil: el aura no asoma por debajo del suelo.
  const auraEnd = kidsBg && def.branch && opts.groundBand !== false ? Math.min(frame.y1, tf(0, def.branch + 0.06)[1]) : frame.y1;
  const auraClip = auraEnd < frame.y1 ? clipOf(polyD([{ x: frame.x0, y: frame.y0 }, { x: frame.x1, y: frame.y0 }, { x: frame.x1, y: auraEnd }, { x: frame.x0, y: auraEnd }])) : frameClip;
  body.push(`<g clip-path="url(#${auraClip})">${auraEls.join("")}</g>`);

  // Todas las piezas, no solo la silueta: varita, hoja, agua o «zzz» quedan fuera de ella.
  const allRings = () => {
    const loose = [...(def.back || []), ...(def.front || [])].flatMap((q) => (q.mirror ? [q.cmds, xform(q.cmds, 0, 0, 0, -1, 1)] : [q.cmds]));
    if (def.deco) loose.push(...def.deco().map((q) => q.cmds));
    return [...silCmds, ...loose].flatMap((cm) => flatten(cm, tf)).filter((r) => r.length);
  };

  /* ---- 2b) Figuritas escondidas en el fondo («busca y encuentra») ---- */
  // 2–3 siluetas pequeñas de otras figuras, camufladas entre los tangles del
  // fondo con un tangle propio. Nunca tocan la figura, sus auras ni el marco.
  const nHidden = rich && fStyle === "strings" && opts.hiddenFigures !== false ? rInt(rng, 2, 3) : 0;
  if (nHidden) {
    const mainSil = allRings(), mainPts = denseRings(mainSil, gap);
    const keep = aura * ringGap + gap * 3; // aura y su halo blanco, más aire
    const near = (x, y) => mainPts.some((pt) => (pt.x - x) ** 2 + (pt.y - y) ** 2 < keep * keep);
    let band = null;
    if (def.branch) { const [, by] = tf(0, def.branch + 0.06), bh = Math.max(gap * 5, s * 0.1); band = [by - bh, by + bh]; }
    // Solo siluetas que se reconocen pequeñas y sin detalles interiores.
    // Figuritas del mismo tema (ciencia), o adultas, o tiernas.
    // Sin figuras retiradas: tampoco deben esconderse (Pie Grande, yeti…).
    const theme = def.science ? FIGURE_IDS.filter((f) => FIGURES[f].science === def.science && FIGURES[f].hide && !RETIRED_FIGURES.includes(f))
      : def.cryptid ? FIGURE_IDS.filter((f) => FIGURES[f].cryptid && FIGURES[f].hide && !RETIRED_FIGURES.includes(f)) : null;
    const adultMode = !FIGURE_SETS.kids.includes(figName);
    // hidePool (preset): repertorio propio del libro (océano, Navidad).
    const pool = (Array.isArray(opts.hidePool) ? opts.hidePool : theme && theme.length > 1 ? theme : adultMode ? hiddenPoolFor(figName) : kidsBg && !def.branch ? ["fish", "whale", "turtle", "penguin", "snail", "heart"] : HIDEABLE).filter((f) => f !== figName && FIGURES[f]);
    const placed = [], out = [];
    for (let n = 0; n < nHidden; n++) {
      const other = FIGURES[pool[Math.floor(rng() * pool.length)]];
      const unit = other.silhouette.flatMap((cm) => flatten(cm, (u, v) => [u, v]));
      const ubm = bboxOf(unit), size = Math.min(a.w, a.h) * rFloat(rng, 0.14, 0.19);
      const k0 = size / Math.max(ubm.x1 - ubm.x0, ubm.y1 - ubm.y0);
      for (let tries = 0; tries < 160; tries++) {
        const k = k0 * (tries < 80 ? 1 : 0.85); // sin sitio: algo más pequeña
        const px = rFloat(rng, frame.x0, frame.x1), py = rFloat(rng, frame.y0, frame.y1), ang = rFloat(rng, -0.4, 0.4);
        const cs = Math.cos(ang), ss = Math.sin(ang), cx0 = (ubm.x0 + ubm.x1) / 2, cy0 = (ubm.y0 + ubm.y1) / 2;
        const T = (u, v) => [px + ((u - cx0) * cs - (v - cy0) * ss) * k, py + ((u - cx0) * ss + (v - cy0) * cs) * k];
        const rings = other.silhouette.flatMap((cm) => flatten(cm, T));
        const bm = bboxOf(rings), m = gap * 2.5;
        if (bm.x0 < frame.x0 + m || bm.x1 > frame.x1 - m || bm.y0 < frame.y0 + m || bm.y1 > frame.y1 - m) continue;
        if (band && bm.y1 > band[0] - m && bm.y0 < band[1] + m) continue;
        if (placed.some((b) => bm.x0 < b.x1 + m && bm.x1 > b.x0 - m && bm.y0 < b.y1 + m && bm.y1 > b.y0 - m)) continue;
        if (rings.some((rg) => rg.some((pt) => inside(mainSil, pt.x, pt.y) || near(pt.x, pt.y)))) continue;
        if (def.stem && bm.x1 > a.x + a.w / 2 - 10 && bm.x0 < a.x + a.w / 2 + 10 && bm.y1 > fcy) continue;
        placed.push(bm);
        const ds = other.silhouette.map((cm) => emitPath(pb(0), cm, T).d);
        const cid = clipOf(ds.join(" "));
        // Interior liso con un eco del contorno: se camufla entre los tangles
        // y, a este tamaño, un tangle recortado dejaba muchas astillas.
        // Eco solo de la pieza mayor: en las uniones (cuerpo y cola) dibujaba
        // líneas de más dentro de la silueta.
        const areaOf = (cm) => { const b = bboxOf(flatten(cm, T)); return (b.x1 - b.x0) * (b.y1 - b.y0); };
        const big = other.silhouette.reduce((m, cm, i) => (areaOf(cm) > areaOf(other.silhouette[m]) ? i : m), 0);
        const eb = gap * 1.3, all = ds[big];
        const echo = `<g clip-path="url(#${cid})"><path d="${all}" fill="none" stroke="#000" stroke-width="${fmt(2 * eb + stroke)}" stroke-linejoin="round"/>` +
          `<path d="${all}" fill="none" stroke="#fff" stroke-width="${fmt(2 * eb - stroke)}" stroke-linejoin="round"/></g>`;
        out.push(`<g data-hidden="${FIGURE_IDS.find((f) => FIGURES[f] === other)}">${unionShape(ds, strStroke, echo, kidsBg ? 0 : undefined)}</g>`);
        break;
      }
    }
    body.splice(minisAt, 0, ...out);
    miniBoxes = placed;
  }
  if (kidsBg || themedOverlay) {
    const sil = allRings(), pts = denseRings(sil, gap);
    const keep = aura * 2 * ringGap + gap * 2.4, m = gap * 1.8;
    let floor = null;
    if (def.branch && opts.groundBand !== false) { const [, by] = tf(0, def.branch + 0.06), bh = Math.max(gap * 5, s * 0.1); floor = [by - bh * 0.7, kidsBg && frame.y1 - (by + bh * 0.6) < 13 ? frame.y1 : by + bh * 0.7]; }
    const taken = [...miniBoxes];
    const free = (q) => {
      const e = gap * 2; // el margen blanco junto al marco taparía el motivo
      if (q.x0 < frame.x0 + e || q.x1 > frame.x1 - e || q.y0 < frame.y0 + e || q.y1 > frame.y1 - e) return false;
      if (floor && q.y1 > floor[0] - m && q.y0 < floor[1] + m) return false;
      if (def.stem && q.x1 > a.x + a.w / 2 - 10 && q.x0 < a.x + a.w / 2 + 10 && q.y1 > fcy) return false;
      if (taken.some((b) => q.x0 < b.x1 + m && q.x1 > b.x0 - m && q.y0 < b.y1 + m && q.y1 > b.y0 - m)) return false;
      if (inside(sil, (q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2)) return false;
      if (pts.some((p) => { const dx = Math.max(q.x0 - p.x, 0, p.x - q.x1), dy = Math.max(q.y0 - p.y, 0, p.y - q.y1); return dx * dx + dy * dy < keep * keep; })) return false;
      taken.push(q);
      return true;
    };
    const mrng = createRNG(hash(seed, 0x7e3d));
    let motifs;
    if (kidsBg) {
      const near2 = [...pts, ...denseRings(miniBoxes.map((b) => [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]), gap)];
      const halo = aura * ringGap + stroke + gap * 0.2;
      const horizon = (x, l = landscape[0]) => (l ? l[Math.max(0, Math.min(60, Math.round(((x - frame.x0) / (frame.x1 - frame.x0)) * 60)))].y : frame.y1);
      const dist = (x, y) => {
        if (inside(sil, x, y) || miniBoxes.some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1)) return -1;
        let d = Math.min(x - frame.x0, frame.x1 - x, y - frame.y0, frame.y1 - y);
        if (floor) d = Math.min(d, y < (floor[0] + floor[1]) / 2 ? floor[0] - y : y - floor[1]);
        if (y > horizon(x) && (!floor || y < floor[1])) return -1; // colinas y dunas ya llevan tangle
        for (const p of landscape[0] || []) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
        near2.forEach((p, k) => { d = Math.min(d, Math.hypot(p.x - x, p.y - y) - (k < pts.length ? halo : 0)); });
        return d;
      };
      const sea = !floor;
      const setAt = (x, y, small) => {
        const up = y < horizon(x);
        if (small) return sea ? ["pearl", "drop", "pearl", "love"] : up ? ["spark", "pearl", "love", "star"] : ["pearl", "love", "drop", "star"];
        return sea ? ["bubble", "fish", "heart", "bubble", "fish", "fan", "star"] : up ? ["cloud", "star", "moon", "butterfly", "heart", "sun"] : ["flower", "butterfly", "flower", "heart"];
      };
      motifs = fillVoids(mrng, frame, { stroke: stroke * 1.1, dist, setAt });
    } else motifs = knockoutThemed(themeMotifs(mrng, frame, { stroke: strStroke * 0.8, free, theme: opts.themedBackground }), gap * 1.6);
    body.splice(minisAt, 0, `<g data-themed="${opts.themedBackground}">${motifs}</g>`);
    if (landscape.length) {
      const end = floor ? Math.min(frame.y1, (floor[0] + floor[1]) / 2) : frame.y1, halo2 = aura * ringGap + 1.2;
      const hills = landscape.map((l, k) => {
        const under = landscape[k + 1] || [{ x: frame.x0, y: end }, { x: frame.x1, y: end }], poly = [...l, ...[...under].reverse()], rings = [poly], edge = denseRings(rings, 1.5);
        const ok = (x, y, q) => inside(rings, x, y) && !inside(sil, x, y) && !edge.some((p) => Math.hypot(p.x - x, p.y - y) < q + 1.2) && !pts.some((p) => Math.hypot(p.x - x, p.y - y) < q + halo2) && (!floor || y + q < floor[0] - 1)
          && !miniBoxes.some((b) => x + q > b.x0 && x - q < b.x1 && y + q > b.y0 && y - q < b.y1);
        return `<g clip-path="url(#${clipOf(polyD(clipToRect(poly, frame)))})">${kidTangle(bboxOf(rings), ok, KID_LAND, 1.1, 0.2)}</g>`;
      });
      body.splice(hillsAt, 0, ...hills);
    }
  }

  // Suelo infantil: banderines (un zigzag de borde a borde) con una bolita en cada triángulo.
  const bunting = (y, h) => {
    const W0 = frame.x1 - frame.x0, n = Math.max(4, Math.round(W0 / Math.max(15, h * 0.95))), w = W0 / n, r = Math.min(w, h) * 0.13, b = pb(0), dots = [];
    const top = (x) => y - h / 2 - h * 0.15 * ((x - frame.x0) / W0), bot = (x) => y + h * 0.6 - h * 0.1 * ((x - frame.x0) / W0);
    b.moveTo(frame.x0, top(frame.x0));
    for (let k = 0; k < n; k++) {
      const x = frame.x0 + k * w, m = x + w / 2;
      b.lineTo(m, bot(m)).lineTo(x + w, top(x + w));
      dots.push([m, top(m) + (bot(m) - top(m)) * 0.33]);
      if (k) dots.push([x, top(x) + (bot(x) - top(x)) * 0.67]);
    }
    return el(b.d, "none", stroke * 1.1) + dots.map(([x, yy]) => el(ring(x, yy, r), W, stroke)).join("");
  };

  /* ---- 3) Rama / tallo (por delante del fondo, detrás de la figura) ---- */
  if (def.branch && opts.groundBand !== false) {
    const [, by0] = tf(0, def.branch + 0.06);
    let h = Math.max(gap * 5, s * 0.1), by = by0;
    // Infantil: si debajo del suelo solo quedaría una franja lisa, el suelo llega hasta el marco.
    if (kidsBg && frame.y1 - (by + h * 0.6) < 13) { const top = by - h / 2; h = Math.max(6, frame.y1 - top + 1); by = top + h / 2; }
    const poly = clipToRect([{ x: frame.x0 - 2, y: by - h / 2 }, { x: frame.x1 + 2, y: by - h / 2 - h * 0.15 }, { x: frame.x1 + 2, y: by + h / 2 }, { x: frame.x0 - 2, y: by + h / 2 + h * 0.1 }], frame);
    const d = polyD(poly);
    const cid = clipOf(d);
    body.push(`<path d="${d}" fill="#fff" stroke="none"/><g clip-path="url(#${cid})">${kidsBg ? bunting(by, h) : tangleIn(byId.get(rng() < 0.5 ? "static" : "keeko"), bboxOf([poly]), 1.1, 0.04)}</g>${el(d, "none", outStroke)}`);
  }
  if (def.stem) {
    const [sx, sy] = tf(0, 0.8);
    const b = pb();
    b.moveTo(sx - 1.2, sy).quadTo(sx + (a.x + a.w / 2 - sx) * 0.3 - 4, (sy + frame.y1) / 2, a.x + a.w / 2 - 3, frame.y1 + 1)
      .lineTo(a.x + a.w / 2 + 3, frame.y1 + 1).quadTo(sx + (a.x + a.w / 2 - sx) * 0.3 + 4, (sy + frame.y1) / 2, sx + 1.2, sy);
    body.push(`<g clip-path="url(#${frameClip})">${el(b.d, W, outStroke)}</g>`);
  }

  /* ---- 3b) Relleno infantil: un tangle grande por zona (KID_TANGLES) ---- */
  // Capas en orden de dibujo: donde tape una pieza posterior no van detalles.
  const mirrored = (q) => ({ src: q, mir: true, rings: flatten(xform(q.cmds, 0, 0, 0, -1, 1), tf) });
  const layered = (list) => list.flatMap((q) => [{ src: q, mir: false, rings: flatten(q.cmds, tf) }, ...(q.mirror ? [mirrored(q)] : [])]);
  // Fuera del infantil, las piezas lisas grandes (caras, brazos, lazos) se adornan igual: `plain`.
  const plain = rich && fStyle === "strings" && !kidsBg;
  const kidLayers = kidsBg || plain ? [...layered(back), ...layered(parts), ...layered(front), ...(def.deco ? layered(def.deco()).map((l) => ({ ...l, deco: true })) : [])].map((l) => ({ ...l, pts: denseRings(l.rings.filter((q) => q.length), 1.5) })) : [];
  let kidHole = null;
  const kidsFill = (src, mir, box, within) => {
    const at = kidLayers.findIndex((l) => l.src === src && l.mir === mir);
    const over = kidLayers.slice(at + 1).concat(kidHole ? [kidHole] : []);
    const ok = (x, y, rr) => {
      if (x - rr < frame.x0 + 1.5 || x + rr > frame.x1 - 1.5 || y - rr < frame.y0 + 1.5 || y + rr > frame.y1 - 1.5 || !within(x, y)) return false;
      for (let k = 0; k < 12; k++) { const an = (k / 12) * TAU; if (!within(x + Math.cos(an) * (rr + 1.4), y + Math.sin(an) * (rr + 1.4))) return false; }
      return !over.some((l) => (l.rings.length && inside(l.rings, x, y)) || l.pts.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < (rr + 2) ** 2));
    };
    return kidTangle(box, ok);
  };

  /* ---- 3c) Caras infantiles: cenefa zentangle en el borde y centro limpio ---- */
  // La cenefa se estrecha sola hasta desaparecer a FACE_AIR mm de ojos, mejillas o boca.
  const FACE_AIR = 3;
  const faceTrim = ["perlas", "gajos", "zigzag", "ondas", "petalos", "hojas"][hash(seed, 0xface) % 6];
  const faceSpot = ["flower", "love", "star", "gem"][hash(seed, 0xf10e) % 4];
  // Adornos de la cara: uno centrado en la frente (o en la mejilla, si `brow` es falso) y, solo si aún
  // queda un hueco de BIG mm de radio, otro ahí con su gemelo al otro lado.
  const BIG = 12.5;
  const faceSpots = (free, walls, look, bb, brow) => {
    const busy = [...walls], gapAt = (x, y) => busy.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.y - y)), 99), xs = look.map((q) => q.x);
    const mid = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : (bb.x0 + bb.x1) / 2, yMax = brow && look.length ? Math.min(...look.map((q) => q.y)) + s * 0.14 : bb.y1;
    let out = "";
    const put = (x, y, d) => {
      const q = Math.min(6.5, d - 2);
      out += el(MOTIF_SHAPES[faceSpot][2](x, y, q, -Math.PI / 2), "none", stroke);
      for (let k = 0; k < 20; k++) busy.push({ x: x + Math.cos((k / 20) * TAU) * q, y: y + Math.sin((k / 20) * TAU) * q });
    };
    const widest = () => { let b = null; for (let y = Math.max(bb.y0, frame.y0) + 2; y < Math.min(bb.y1, frame.y1); y += 1.5) for (let x = Math.max(bb.x0, frame.x0) + 2; x < Math.min(bb.x1, frame.x1); x += 1.5) if (free(x, y)) { const d = Math.min(gapAt(x, y), x - frame.x0, frame.x1 - x); if (!b || d > b.d) b = { x, y, d }; } return b; };
    let first = null;
    if (brow) { for (let y = bb.y0 + 2; y < Math.min(bb.y1, yMax); y += 1) if (free(mid, y)) { const d = gapAt(mid, y); if (!first || d > first.d) first = { x: mid, y, d }; } } else first = widest();
    if (first && first.d >= 4.6) put(first.x, first.y, first.d);
    for (let n = 0; n < 2; n++) {
      const b = widest();
      if (!b || b.d < BIG) break;
      const twin = 2 * mid - b.x;
      put(b.x, b.y, b.d);
      if (brow && Math.abs(twin - b.x) > 8 && free(twin, b.y)) { const d = gapAt(twin, b.y); if (d >= 7) put(twin, b.y, d); }
    }
    return out;
  };
  // Radio (mm) del mayor hueco de una pieza, contando lo que se dibuja encima.
  const plainGap = (p, mir, rings, bb) => {
    const x0 = Math.max(bb.x0, frame.x0), x1 = Math.min(bb.x1, frame.x1), y0 = Math.max(bb.y0, frame.y0), y1 = Math.min(bb.y1, frame.y1);
    if (Math.min(x1 - x0, y1 - y0) < 2 * PLAIN_MM) return 0;
    const later = kidLayers.slice(kidLayers.findIndex((l) => l.src === p && l.mir === mir) + 1), walls = [...denseRings(rings, 1.5), ...later.flatMap((l) => l.pts)];
    let best = 0;
    for (let y = y0 + PLAIN_MM; y <= y1 - PLAIN_MM; y += 2) for (let x = x0 + PLAIN_MM; x <= x1 - PLAIN_MM; x += 2) {
      if (!inside(rings, x, y) || later.some((l) => l.rings.length && inside(l.rings, x, y))) continue;
      best = Math.max(best, walls.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.y - y)), 99));
    }
    return best;
  };
  const PLAIN_MM = 9;
  const kidsFace = (p, mir, rings, bb) => {
    const later = kidLayers.slice(kidLayers.findIndex((l) => l.src === p && l.mir === mir) + 1).concat(kidHole ? [kidHole] : []);
    const mode = p.kids || "band";
    if (kidsBg && Array.isArray(p.kids)) {
      // Cuerpo con la cara arriba: el tangle empieza por debajo, tras una línea de cuello.
      const [v0, v1] = p.kids, cut = (v, sag) => Array.from({ length: 25 }, (_, k) => { const u = -1.3 + (k * 2.6) / 24, [x, y] = tf(u, v + sag * Math.cos(u * 1.4)); return { x, y }; });
      const top = cut(v0, 0.03), low = cut(v1, 0), zone = [[...top, ...[...low].reverse()]], b = pb(), within = (x, y) => inside(rings, x, y) && inside(zone, x, y);
      smoothPath(b, top); if (v1 < 1) smoothPath(b, low);
      const zb = bboxOf(zone), box = { x0: Math.max(bb.x0, zb.x0), x1: Math.min(bb.x1, zb.x1), y0: Math.max(bb.y0, zb.y0), y1: Math.min(bb.y1, zb.y1) };
      const above = (x, y) => inside(rings, x, y) && !later.some((l) => l.rings.length && inside(l.rings, x, y)) && y < tf(0, v0)[1];
      const wall = [...denseRings(rings, 1), ...top, ...later.flatMap((l) => l.pts)], look = later.filter((l) => l.deco).flatMap((l) => l.pts).filter((q) => q.y < tf(0, v0)[1]);
      return `<g clip-path="url(#${clipOf(polyD(zone[0]))})">${kidsFill(p, mir, box, within)}</g>${el(b.d, "none", stroke * 1.1)}${faceSpots(above, wall, look, bb, true)}`;
    }
    const edge = denseRings([rings.reduce((a, q) => (q.length > a.length ? q : a))], 1), N = edge.length;
    const feats = later.flatMap((l) => l.pts).filter((q) => inside(rings, q.x, q.y));
    const gapTo = (x, y, list) => list.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.y - y)), 99);
    const half = Math.min(bb.x1 - bb.x0, bb.y1 - bb.y0) / 2, B = mode === "spots" || mode === "cheek" ? 0 : kidsBg ? Math.max(5, Math.min(7.5, half * 0.26)) : Math.max(4, Math.min(6, half * 0.24));
    let out = "", inner = [];
    if (B && N > 30) {
      const nor = edge.map((q, k) => {
        const a = edge[(k + N - 3) % N], c = edge[(k + 3) % N], L = Math.hypot(c.x - a.x, c.y - a.y) || 1, n = { x: -(c.y - a.y) / L, y: (c.x - a.x) / L };
        return inside(rings, q.x + n.x, q.y + n.y) ? n : { x: -n.x, y: -n.y };
      });
      // En puntas y esquinas (estrella, lazo) la cenefa se cruzaría consigo misma: ahí se estrecha.
      const tight = (q, k) => { for (let w = B; w > 1; w -= 0.75) if (gapTo(q.x + nor[k].x * w, q.y + nor[k].y * w, edge) > w * 0.9) return w; return 0; };
      const lim = edge.map((q, k) => Math.min(kidsBg ? B : tight(q, k), gapTo(q.x, q.y, feats) - FACE_AIR)), J = 6, win = Array.from({ length: 2 * J + 1 }, (_, i) => i - J);
      const low = lim.map((_, k) => Math.min(...win.map((i) => lim[(k + i + N) % N]))), wid = low.map((_, k) => Math.max(0, win.reduce((s, i) => s + low[(k + i + N) % N], 0) / win.length));
      const pt = (k, f) => { const i = ((Math.round(k) % N) + N) % N, q = edge[i], n = nor[i]; return { x: q.x + n.x * wid[i] * f, y: q.y + n.y * wid[i] * f, w: wid[i] }; };
      inner = edge.map((_, k) => pt(k, 1)).filter((q) => q.w > 0);
      // Tramos con cenefa (uno solo y cerrado si nada la interrumpe).
      const start = wid.findIndex((v) => v <= 0), runs = [];
      if (start < 0) runs.push([0, N]);
      else for (let k = start, a = -1; k <= start + N; k++) { const on = wid[k % N] > 0; if (on && a < 0) a = k; if (!on && a >= 0) { if (k - a > 14 && Math.max(...Array.from({ length: k - a }, (_, i) => wid[(a + i) % N])) > 3) runs.push([a, k]); a = -1; } }
      const P2 = (q) => `${fmt(q.x)} ${fmt(q.y)}`;
      let thin = "";
      const placed = []; // en curvas cerradas las piezas se amontonarían: se salta la que toque a otra
      const line2 = (a, b, f) => { let d = ""; for (let k = a; k <= b; k++) d += `${k > a ? "L" : "M"}${P2(pt(k, f(k)))}`; return d; };
      for (const [a, b] of runs) {
        out += el(line2(a, b, () => 1), "none", stroke * 1.1);
        const n = Math.max(3, Math.round((b - a) / (B * (faceTrim === "perlas" ? 1.2 : 1.6)))), sp = (b - a) / n;
        if (faceTrim === "ondas") { thin += line2(a, b, (k) => 0.5 + 0.34 * Math.sin((((k - a) / (b - a)) * n * TAU) / 2)); continue; }
        for (let j = 0; j < n; j++) {
          const k = a + (j + 0.5) * sp, m = pt(k, 0.5), i0 = pt(k - sp / 2, 0), i1 = pt(k + sp / 2, 0);
          if (m.w < 2.6) continue;
          if (!kidsBg) { if (placed.some((q) => Math.hypot(q.x - m.x, q.y - m.y) < Math.max(2.4, (q.w + m.w) * (faceTrim === "perlas" ? 0.36 : 0.3)))) continue; placed.push(m); }
          if (faceTrim === "perlas") thin += ring(m.x, m.y, m.w * 0.3);
          else if (faceTrim === "gajos") thin += `M${P2(i0)}L${P2(pt(k - sp / 2, 1))}` + (j & 1 && m.w > 4 ? ring(m.x, m.y, m.w * 0.18) : "");
          else if (faceTrim === "zigzag") thin += `M${P2(i0)}L${P2(pt(k, 1))}L${P2(i1)}`;
          else if (faceTrim === "petalos") { const q = pt(k, 1.55); thin += `M${P2(i0)}Q${P2(q)} ${P2(i1)}`; }
          else { const h0 = pt(k - sp * 0.42, 0.5), h1 = pt(k + sp * 0.42, 0.5); thin += `M${P2(h0)}Q${P2(pt(k, -0.15))} ${P2(h1)}Q${P2(pt(k, 1.15))} ${P2(h0)}Z`; }
        }
      }
      if (thin) out += el(thin, "none", stroke);
    }
    if (mode === "ring") return `<g data-face="ring">${out}</g>`;
    out += faceSpots((x, y) => inside(rings, x, y) && !later.some((l) => l.rings.length && inside(l.rings, x, y)), [...feats, ...edge, ...inner],
      later.filter((l) => l.deco).flatMap((l) => l.pts).filter((q) => inside(rings, q.x, q.y)), bb, mode !== "cheek");
    return `<g data-face="${Array.isArray(mode) ? "neck" : mode}">${out}</g>`;
  };

  /* ---- 4) Piezas con tangle propio (detrás / delante) ---- */
  const piece = (p, mirrorX = false, front = false) => {
    const cmds = mirrorX ? xform(p.cmds, 0, 0, 0, -1, 1) : p.cmds;
    const d = shapeD(cmds), dc = shapeD(cmds, 0);
    const rings = flatten(cmds, tf), bb = bboxOf(rings);
    // En facetado y vitral las piezas grandes (cola, aletas, alas) también se
    // parten en facetas: antes quedaban como un bloque liso enorme.
    if (fStyle !== "strings" && !empty && p.tangle !== null && (bb.x1 - bb.x0) * (bb.y1 - bb.y0) > gap * gap * 220) {
      return facetPartSvg({ cmds }, rings, dc, clipOf(dc));
    }
    let inner = "";
    if (kidsBg && p.tangle) inner = `<g clip-path="url(#${clipOf(dc)})">${kidsFill(p, mirrorX, bb, (x, y) => inside(rings, x, y))}</g>`;
    else if (kidsBg && p.kids) inner = `<g clip-path="url(#${clipOf(dc)})">${kidsFace(p, mirrorX, rings, bb)}</g>`;
    else if (plain && !p.tangle && plainGap(p, mirrorX, rings, bb) >= PLAIN_MM) inner = `<g clip-path="url(#${clipOf(dc)})">${kidsFace(p, mirrorX, rings, bb)}</g>`;
    else if (p.tangle && !empty && fStyle !== "glass") {
      // M5: usar zona anatómica para filtrar tangles apropiados.
      // Si hay paleta definida (libro), priorizar la paleta sobre la zona.
      const basePool = p.tangle === "detail" ? DETAIL_POOL : p.tangle === "round" ? ["printemps", "purk", "tipple"] : POOL.map((t) => t.id);
      const pool = p.zone && !palette ? zonePool(p.zone, basePool.map((id) => byId.get(id)).filter(Boolean)).map((t) => t.id) : basePool;
      inner = `<g clip-path="url(#${clipOf(dc)})">${tangleIn(pickTangle(pool), bb, p.tangle === "detail" ? 0.9 : 1)}</g>`;
    }
    // Piezas de delante (orgánulos, caras): halo blanco fino para que el
    // tangle de debajo no deje astillas pegadas a su borde.
    const halo = front && rich && !kidsBg && p.halo !== false ? `<path d="${dc}" fill="#fff" stroke="#fff" stroke-width="${fmt(gap * 2.2)}" stroke-linejoin="round"/>` : "";
    // Margen blanco interior: las celdas del tangle cortadas en el contorno se
    // unen al borde en vez de quedar como astillas (como en las secciones).
    const margin = rich && inner && p.tangle && !kidsBg ? `<path d="${dc}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.5)}" stroke-linejoin="round"/>` : "";
    return `${halo}<path d="${dc}" fill="#fff" stroke="none"/>${inner}${margin}${el(d, "none", strStroke * 1.1)}`;
  };
  const pieces = (list, front = false) => list.flatMap((p) => (p.mirror ? [piece(p, false, front), piece(p, true, front)] : [piece(p, false, front)]));

  /* ---- 5) Partes subdivididas ---- */
  // Relleno rico (zentangle clásico): dentro de algunas secciones, una banda
  // de eco que sigue sus bordes (aura interior) y, en las grandes, un orbe
  // con su propio tangle. Ambos dejan zonas de ≥ 2 mm para colorear.
  // Zonas que no se tapan (cara, ojos, piezas de delante, también en espejo).
  const blockers = [...front, ...front.filter((q) => q.mirror).map((q) => ({ cmds: xform(q.cmds, 0, 0, 0, -1, 1) })), ...(def.deco ? def.deco() : [])]
    .map((q) => bboxOf(flatten(q.cmds, tf))).filter((b) => Number.isFinite(b.x0));
  const blocked = (b, pad) => blockers.some((k) => b.x0 < k.x1 + pad && b.x1 > k.x0 - pad && b.y0 < k.y1 + pad && b.y1 > k.y0 - pad);
  const sectionExtras = (q, sec, edgeD, t) => {
    let extra = "";
    const w = q.x1 - q.x0, h = q.y1 - q.y0;
    if (q.area > gap * gap * 80 && rng() < 0.4) {
      const band = gap * rFloat(rng, 1.15, 1.5);
      extra += `<path d="${edgeD}" fill="none" stroke="#000" stroke-width="${fmt(2 * band + stroke)}" stroke-linejoin="round"/>` +
        `<path d="${edgeD}" fill="none" stroke="#fff" stroke-width="${fmt(2 * band - stroke)}" stroke-linejoin="round"/>`;
    } else {
      // Margen blanco sin línea junto a cuerdas y contorno: los trozos del
      // tangle cortados en el borde se unen a él y no quedan como astillas.
      extra += `<path d="${edgeD}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.5)}" stroke-linejoin="round"/>`;
    }
    if (q.area > gap * gap * 200 && rng() < 0.45) {
      const key = q.i * 100 + q.j, cx = (q.x0 + q.x1) / 2 + rFloat(rng, -0.12, 0.12) * w, cy = (q.y0 + q.y1) / 2 + rFloat(rng, -0.12, 0.12) * h;
      const r = Math.min(w, h) * rFloat(rng, 0.2, 0.28);
      let fits = r > gap * 3 && sec.labelAt(cx, cy) === key && !blocked({ x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r }, gap * 2);
      for (let k = 0; k < 16 && fits; k++) { const an = (k / 16) * TAU; fits = sec.labelAt(cx + Math.cos(an) * (r + gap * 2), cy + Math.sin(an) * (r + gap * 2)) === key; }
      if (fits) {
        const od = `M ${fmt(cx + r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)} A ${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)} Z`;
        const ot = pickTangle(POOL.filter((x) => x.id !== t.id));
        const ring = rng() < 0.5 ? `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r + gap * 1.1)}" fill="#fff" stroke="#000" stroke-width="${fmt(stroke)}"/>` : "";
        extra += `${ring}<path d="${od}" fill="#fff" stroke="none"/><g clip-path="url(#${clipOf(od)})">${tangleIn(ot, { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r }, 0.85)}</g>` +
          `<path d="${od}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.2)}" stroke-linejoin="round"/>${el(od, "none", strStroke)}`;
      }
    }
    return extra;
  };

  // Figura escondida: copia pequeña de la silueta dentro de la propia figura
  // (como el corazón dentro del corazón), con otro tangle. Solo donde cabe
  // entera, lejos del contorno y sin tapar la cara ni las piezas de delante.
  const nestedSvg = () => {
    // La copia dentro de la figura («busca a la cría») solo en las figuras tiernas (R9):
    // en adultos se leía como un error de dibujo. nestedFigure: true la fuerza.
    const tender = FIGURE_SETS.kids.includes(figName);
    if (!rich || def.mirror || def.abstract || def.science || def.nested === false || figName === "heart" || opts.nestedFigure === false || (!tender && opts.nestedFigure !== true)) return "";
    // Contenedor: cualquiera de las partes (cabeza o cuerpo del oso, etc.).
    const partRings = parts.map((p) => flatten(p.cmds, tf));
    const inFig = (x, y) => partRings.some((r) => inside(r, x, y));
    const mb = bboxOf(partRings.flat());
    // Silueta de la copia sin adornos sueltos pequeños (burbujas, gotas).
    const areaU = (cm) => { const b = bboxOf(flatten(cm, (u, v) => [u, v])); return (b.x1 - b.x0) * (b.y1 - b.y0); };
    const maxA = Math.max(...silCmds.map(areaU));
    const miniCmds = silCmds.filter((cm) => areaU(cm) >= maxA * 0.06);
    const su = bboxOf(miniCmds.flatMap((cm) => flatten(cm, (u, v) => [u, v])));
    const scx = (su.x0 + su.x1) / 2, scy = (su.y0 + su.y1) / 2;
    // Piezas de delante (también en espejo): la copia va entera dentro de una
    // (un pingüinito en la panza) o entera fuera, nunca a caballo.
    const frontRings = [...front, ...front.filter((q) => q.mirror).map((q) => ({ cmds: xform(q.cmds, 0, 0, 0, -1, 1) }))].map((q) => flatten(q.cmds, tf));
    const decoBoxes = (def.deco ? def.deco() : []).map((q) => bboxOf(flatten(q.cmds, tf))).filter((b) => Number.isFinite(b.x0));
    const pad = gap * 2;
    // Centros candidatos: puntos de una rejilla dentro de la figura (en
    // unidades de figura, deshaciendo el encaje tf).
    const cands = [];
    for (let y = mb.y0; y < mb.y1; y += gap * 3) for (let x = mb.x0; x < mb.x1; x += gap * 3) {
      if (!inFig(x, y)) continue;
      const dx = x - fcx, dy = y - fcy;
      cands.push([(dx * c + dy * sn) / s, (-dx * sn + dy * c) / s]);
    }
    if (!cands.length) return "";
    for (let tries = 0; tries < 160; tries++) {
      const k = (kidsBg ? [0.22, 0.2, 0.18, 0.16] : [0.3, 0.25, 0.2, 0.16])[Math.floor(tries / 40)] * rFloat(rng, 0.92, 1.05);
      const [cu, cv] = cands[Math.floor(rng() * cands.length)];
      const u0 = cu - k * scx, v0 = cv - k * scy;
      const cmdsList = miniCmds.map((cm) => xform(cm, u0, v0, 0, k));
      const ringsM = cmdsList.flatMap((cm) => flatten(cm, tf));
      const bm = bboxOf(ringsM);
      if (bm.x0 < mb.x0 || bm.x1 > mb.x1 || bm.y0 < mb.y0 || bm.y1 > mb.y1) continue;
      const pts = ringsM.flat();
      if (!pts.every((pt) => inFig(pt.x, pt.y) && inFig(pt.x + pad, pt.y) && inFig(pt.x - pad, pt.y) && inFig(pt.x, pt.y + pad) && inFig(pt.x, pt.y - pad))) continue;
      if (decoBoxes.some((b) => bm.x0 < b.x1 + pad && bm.x1 > b.x0 - pad && bm.y0 < b.y1 + pad && bm.y1 > b.y0 - pad)) continue;
      if (frontRings.some((fr) => { const n = pts.filter((pt) => inside(fr, pt.x, pt.y)).length; return n > 0 && n < pts.length; })) continue;
      const ds = cmdsList.map((cm) => shapeD(cm, 0));
      const cid = clipOf(ds.join(" "));
      if (kidsBg) {
        kidHole = { rings: ringsM, pts: denseRings(ringsM, 1.5) };
        // La cría lleva el mismo adorno que la cara: lisa, en primer plano dejaba el mayor hueco del libro.
        const wall = denseRings(ringsM, 1), within = (x, y) => ringsM.some((q) => inside([q], x, y));
        return `<g data-hidden="${figName}">${unionShape(ds, strStroke * 1.1, "", 0)}${faceSpots(within, wall.filter((q) => !ringsM.some((g) => inside([g], q.x, q.y) && !g.some((v) => Math.hypot(v.x - q.x, v.y - q.y) < 1.2))), [], bm, false)}</g>`;
      }
      const t = pickTangle(POOL);
      return `<g data-hidden="${figName}">${unionShape(ds, strStroke * 1.1, `<g clip-path="url(#${cid})">${tangleIn(t, bm, 1.05)}</g>`)}</g>`;
    }
    return "";
  };

  /* ---- 5b) Partes subdivididas ---- */
  const partSvg = (p) => {
    const rings = flatten(p.cmds, tf);
    const dc = shapeD(p.cmds, 0);
    const pc = clipOf(dc);
    if (fStyle !== "strings") return facetPartSvg(p, rings, dc, pc);
    // El ángulo de los strings es relativo a la figura: se suma su giro.
    const skelRaw = p.skeleton || p.strings?.skeleton;
    const skelPts = skelRaw && Array.isArray(skelRaw) && skelRaw.length >= 2
      ? skelRaw.map((pt) => {
          const [u, v] = Array.isArray(pt) ? pt : [pt.x, pt.y];
          const [x, y] = tf(u, v);
          return { x, y };
        })
      : null;
    // maxStrings (infantil): como mucho N cortes por familia, para dejar zonas grandes.
    const capS = (r) => (Number.isFinite(opts.maxStrings) && Array.isArray(r) ? [Math.min(r[0], opts.maxStrings), Math.min(r[1], opts.maxStrings)] : r);
    const sec = makeSections(rng, rings, { ...p.strings, a: capS(p.strings.a), b: capS(p.strings.b), angle: p.strings.angle + rot, skeleton: skelPts }, gap, level);
    let plainUsed = false;
    const totalArea = sec.sections.reduce((acc, q) => acc + q.area, 0);
    const out = [`<path d="${dc}" fill="#fff" stroke="none"/>`];
    const inner = [];
    const lines = pb();
    for (const l of sec.lines) smoothPath(lines, l);
    const edgeD = `${lines.d} ${dc}`;
    for (const q of kidsBg ? sec.sections : []) {
      let g = kidsFill(p, false, q, (x, y) => sec.labelAt(x, y) === q.i * 100 + q.j);
      if (sec.nB) g = `<g clip-path="url(#${clipOf(polyD(sec.stripB(q.j)))})">${g}</g>`;
      if (sec.nA) g = `<g clip-path="url(#${clipOf(polyD(sec.stripA(q.i)))})">${g}</g>`;
      inner.push(g);
    }
    for (const q of kidsBg ? [] : sec.sections) {
      if (empty || q.area < gap * gap * 14) continue; // «Tu turno» o astilla: queda lisa
      // Muy alargada (p. ej. 60 × 5 mm en cola o pata): con el margen blanco el
      // tangle quedaría en astillas; se deja lisa (un canal fácil de colorear).
      { const w = q.x1 - q.x0, h = q.y1 - q.y0; if (Math.max(w / h, h / w) > 4.5 && Math.min(w, h) < gap * 5) continue; }
      // Respiro: como mucho una sección lisa por parte, y nunca una grande
      // (una banda vacía de media figura se lee como un error).
      if (!plainUsed && q.area < Math.min(900, totalArea * 0.12) && rng() < 0.25) { plainUsed = true; continue; }
      // M5: usar zona anatómica para filtrar tangles apropiados.
      // Si hay paleta definida (libro), priorizar la paleta sobre la zona.
      const basePool = p.zone && !palette ? zonePool(p.zone, POOL) : POOL;
      const t = pickTangle(basePool);
      let g = tangleIn(t, q, rFloat(rng, 0.95, 1.15));
      if (rich) g += sectionExtras(q, sec, edgeD, t);
      if (sec.nB) g = `<g clip-path="url(#${clipOf(polyD(sec.stripB(q.j)))})">${g}</g>`;
      if (sec.nA) g = `<g clip-path="url(#${clipOf(polyD(sec.stripA(q.i)))})">${g}</g>`;
      inner.push(g);
    }
    inner.push(el(lines.d, "none", strStroke));
    // Borde interior (caparazón): banda lisa siguiendo el contorno.
    if (def.rim) {
      const rw = gap * 2.4;
      inner.push(`<path d="${dc}" fill="none" stroke="#000" stroke-width="${fmt(2 * rw + stroke)}"/>`, `<path d="${dc}" fill="none" stroke="#fff" stroke-width="${fmt(2 * rw - stroke)}"/>`);
    }
    out.push(`<g clip-path="url(#${pc})">${inner.join("")}</g>`);
    out.push(el(shapeD(p.cmds), "none", outStroke));
    return out.join("");
  };

  // Parte facetada: piezas convexas; en cubista algunas llevan tangle y en
  // vitral todas quedan lisas para colorear.
  const facetPartSvg = (p, rings, dc, pc) => {
    const bb = bboxOf(rings), A = (bb.x1 - bb.x0) * (bb.y1 - bb.y0);
    const target = fStyle === "glass" ? Math.max(260, gap * gap * 70) : Math.max(450, A / (level === null ? 14 : 8 + 10 * level));
    const facets = facetSections(rng, rings, target);
    const inner = [];
    const lines = pb(sketchy * 0.5);
    for (const f of facets) {
      lines.moveTo(f.pts[0].x, f.pts[0].y);
      for (let i = 1; i < f.pts.length; i++) lines.lineTo(f.pts[i].x, f.pts[i].y);
      lines.close();
      if (empty || f.area < gap * gap * 30 || (rng() < facetPlain && (fStyle === "glass" || f.area < a.w * a.h * 0.02))) continue;
      inner.push(`<g clip-path="url(#${clipOf(polyD(f.pts))})">${tangleIn(pickTangle(POOL), f, rFloat(rng, 1.1, 1.4))}</g>`);
    }
    // Margen blanco junto a las aristas (y el contorno): sin astillas de tangle.
    if (fStyle !== "glass") inner.push(`<path d="${lines.d} ${dc}" fill="none" stroke="#fff" stroke-width="${fmt(gap * 1.5)}" stroke-linejoin="round"/>`);
    inner.push(el(lines.d, "none", fStyle === "glass" ? strStroke * 1.3 : strStroke));
    return `<path d="${dc}" fill="#fff" stroke="none"/><g clip-path="url(#${pc})">${inner.join("")}</g>${el(shapeD(p.cmds), "none", outStroke)}`;
  };

  // Un detalle pequeño y cerrado (oreja, botón) tapa el tangle de
  // debajo; transparente, sus líneas se cruzaban con las del patrón.
  const decoFill = (q) => {
    if (q.fill !== "none" || q.cmds.at(-1)?.[0] !== "Z" && !/^\s*M[^M]*Z\s*$/.test(shapeD(q.cmds, 0))) return q.fill;
    const b = bboxOf(flatten(q.cmds, tf));
    return Math.max(b.x1 - b.x0, b.y1 - b.y0) < 22 ? W : q.fill;
  };
  const decoSvg = (list) => list.map((q) => el(shapeD(q.cmds), decoFill(q), q.w || strStroke)).join("");

  const figure = [];
  figure.push(...pieces(back));
  if (def.mirror) {
    // Mitad derecha + su espejo exacto (simetría bilateral, como la mariposa real).
    const half = [...parts.map(partSvg), ...pieces(front, true), def.deco ? decoSvg(def.deco()) : ""].join("");
    figure.push(`<g>${half}</g>`, `<g transform="translate(${fmt(2 * fcx)} 0) scale(-1 1)">${half}</g>`);
    if (def.center) figure.push(decoSvg(def.center()));
  } else {
    const nest = kidsBg ? nestedSvg() : null; // infantil: antes que las partes, para que sus detalles la esquiven
    figure.push(...parts.map(partSvg), ...pieces(front, true), nest ?? nestedSvg());
    if (def.deco) figure.push(decoSvg(def.deco()));
  }
  // Path de la silueta (sin sketchy) para auditoría de cobertura y contraste (M2, M10).
  // Se genera aquí, cuando todo el dibujo ya está hecho y el estado del rng no importa.
  const silAuditD = silCmds.map((cm) => shapeD(cm, 0)).join(" ");
  const covPct = Math.round(coverage * 1000) / 10; // 1 decimal
  // El encaje mide la silueta; bigotes, antenas o aletas pueden pasar del marco
  // (el bigote del koi cruzaba la línea e invadía el margen de impresión).
  const extras = [...back, ...front, ...(def.deco ? def.deco() : []), ...(def.center ? def.center() : [])];
  const spills = extras.some((q) => {
    const b = bboxOf(flatten(q.cmds, tf)), pad = (q.w || strStroke * 1.1) / 2;
    if (!Number.isFinite(b.x0)) return false;
    const x0 = def.mirror || q.mirror ? Math.min(b.x0, 2 * fcx - b.x1) : b.x0, x1 = def.mirror || q.mirror ? Math.max(b.x1, 2 * fcx - b.x0) : b.x1;
    return x0 - pad < frame.x0 || x1 + pad > frame.x1 || b.y0 - pad < frame.y0 || b.y1 + pad > frame.y1;
  });
  // En «zoom» la figura sale del marco: se recorta a él.
  body.push(layout === "zoom" || cropped || spills
    ? `<g data-figure="${figName}" data-layout="${layout}"${cropped ? ' data-cropped="1"' : ""} data-bg="${themedOverlay ? `${bgKind}+themed` : bgKind}" data-coverage="${covPct}" data-sil-d="${silAuditD}"><g clip-path="url(#${frameClip})">${figure.join("")}</g></g>`
    : `<g data-figure="${figName}" data-layout="${layout}" data-bg="${themedOverlay ? `${bgKind}+themed` : bgKind}" data-coverage="${covPct}" data-sil-d="${silAuditD}">${figure.join("")}</g>`);

  // Marco.
  if (opts.drawFrame !== false) {
    body.push(el(polyD(frameRings[0]), "none", (outStroke / outMul) * 1.1));
  }

  if (card) body.push(cardPlates(card, (outStroke / outMul) * 1.1, strStroke));

  if (Array.isArray(doc.defs)) doc.defs.push(...defs);
  else doc.body.unshift(`<defs>${defs.join("")}</defs>`);
  doc.body.push(...body);
  return { figure: figName, background: bgKind };
}

/* ====================== Escenas con múltiples figuras (Fase 5) ====================== */

export async function generateZenScene(doc, opts) {
  const seed = opts.seed >>> 0;
  const rng = createRNG(hash(seed, 0x5c3e));
  for (let w = 0; w < 10; w++) rng();
  const a = opts.areaMm;
  const outStroke = clampN(opts.cellBorderWidthMm, 0.3, 3, 1.0);
  const strStroke = clampN(opts.stringStrokeMm, 0.2, 2, 0.55);
  const theme = opts.sceneTheme || (opts.presetName && opts.presetName.includes("dino") ? "dino" : opts.presetName && opts.presetName.includes("ocean") ? "ocean" : "nature");

  // Repertorio por tema. Océano: solo animales marinos actuales (los reptiles
  // prehistóricos y el amonites son del tema «dino»).
  const pool = theme === "dino" ? SCENE_POOLS.dino() : SCENE_POOLS[theme] || SCENE_POOLS.nature;
  const validPool = pool.filter((f) => FIGURES[f]);
  // Con suelo (naturaleza, prehistoria) van 2 figuras apoyadas en la misma
  // línea; en el océano, 2 o 3 a distintas alturas.
  const grounded = theme !== "ocean";
  const count = opts.figuresCount || (grounded ? 2 : rng() < 0.6 ? 2 : 3);

  const shuffled = [...validPool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const picked = shuffled.slice(0, count);

  const frame = { x0: a.x, y0: a.y, x1: a.x + a.w, y1: a.y + a.h };
  const frameD = polyD([{ x: frame.x0, y: frame.y0 }, { x: frame.x1, y: frame.y0 }, { x: frame.x1, y: frame.y1 }, { x: frame.x0, y: frame.y1 }]);
  const fmt = (n) => (Math.round(Number(n) * 1000) / 1000).toString();

  // 1) Un solo fondo para toda la página (antes cada figura traía el suyo,
  //    recortado a su rectángulo: parches con cortes rectos).
  const bgDoc = { wMm: doc.wMm, hMm: doc.hMm, defs: [], body: [], meta: {} };
  await generateZenFigure(bgDoc, {
    ...opts,
    seed: hash(seed, 0xb6),
    figureName: picked[0],
    backgroundOnly: true,
    drawFrame: false,
    figureBackground: rng() < 0.5 ? "rays" : "strings",
    themedBackground: null, // los motivos van después, donde no haya figuras
    areaMm: a,
  });

  // 2) Suelo único: una banda a todo lo ancho, con las figuras apoyadas en ella.
  const baseY = a.y + a.h * 0.9;
  let ground = "";
  if (grounded) {
    const h = Math.max(7, a.h * 0.035), y0 = baseY - h * 0.3;
    const d = `M ${fmt(frame.x0)} ${fmt(y0)} L ${fmt(frame.x1)} ${fmt(y0 - h * 0.12)} L ${fmt(frame.x1)} ${fmt(y0 + h)} L ${fmt(frame.x0)} ${fmt(y0 + h * 1.1)} Z`;
    const hatch = [];
    for (let x = frame.x0 + 4; x < frame.x1 - 2; x += 6) hatch.push(`M ${fmt(x)} ${fmt(y0 + h * 0.2)} L ${fmt(x + 2.5)} ${fmt(y0 + h * 0.85)}`);
    ground = `<g data-scene-ground="1"><path d="${d}" fill="#fff" stroke="#000" stroke-width="${fmt(outStroke)}" stroke-linejoin="round"/><path d="${hatch.join(" ")}" fill="none" stroke="#000" stroke-width="${fmt(strStroke)}" stroke-linecap="round"/></g>`;
  }

  // 3) Reparto: con suelo, las dos figuras comparten la base; en el océano van
  //    en diagonal (2) o en triángulo (3). Las zonas apenas se pisan.
  const R = (x, y, w, h) => ({ x: a.x + a.w * x, y: a.y + a.h * y, w: a.w * w, h: a.h * h });
  const flip = rng() < 0.5;
  const subAreas = grounded
    ? (flip ? [R(0, 0.1, 0.62, 0.8), R(0.5, 0.36, 0.5, 0.54)] : [R(0.38, 0.1, 0.62, 0.8), R(0, 0.36, 0.5, 0.54)])
    : count === 2
    ? (flip ? [R(0, 0.02, 0.7, 0.5), R(0.3, 0.48, 0.7, 0.5)] : [R(0.3, 0.02, 0.7, 0.5), R(0, 0.48, 0.7, 0.5)])
    : [R(0.18, 0, 0.66, 0.36), R(0, 0.33, 0.6, 0.34), R(0.38, 0.64, 0.62, 0.36)];

  const subDefs = [...bgDoc.defs];
  const subBodies = [];
  // Base de una figura ya dibujada: la mayor y de su silueta (data-sil-d).
  const bottomOf = (svg) => {
    const d = (svg.match(/data-sil-d="([^"]+)"/) || [])[1] || "";
    const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    let y = -Infinity;
    for (let q = 1; q < nums.length; q += 2) y = Math.max(y, nums[q]);
    return y;
  };
  const drawFigure = async (k, area) => {
    const subDoc = { wMm: doc.wMm, hMm: doc.hMm, defs: [], body: [], meta: {} };
    await generateZenFigure(subDoc, {
      ...opts,
      seed: hash(seed, 1000 + k * 37),
      figureName: picked[k],
      figureBackground: "none", // sin fondo propio
      themedBackground: null,
      hiddenFigures: false,
      groundBand: false, // el suelo es el de la página
      figureFit: "box", // sin recorte: el recorte sería contra su zona, no contra el marco
      drawFrame: false,
      figureLayout: "center",
      figureAuras: [1, 1],
      areaMm: area,
    });
    return subDoc;
  };
  for (let k = 0; k < count; k++) {
    let subDoc = await drawFigure(k, subAreas[k]);
    if (grounded) {
      // Segunda pasada: se baja (o sube) la zona para que la base toque el suelo.
      const dy = baseY - bottomOf(subDoc.body.join(""));
      if (Number.isFinite(dy) && Math.abs(dy) > 0.2) subDoc = await drawFigure(k, { ...subAreas[k], y: subAreas[k].y + dy });
    }
    subDefs.push(...subDoc.defs);
    subBodies.push(subDoc.body.join(""));
  }

  // 4) Motivos del tema en los sitios libres del fondo.
  const rings = subBodies.flatMap((b) => ((b.match(/data-sil-d="([^"]+)"/) || [])[1] || "").split("M").filter(Boolean).map((s) => {
    const v = (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number), r = [];
    for (let q = 0; q + 1 < v.length; q += 2) r.push({ x: v[q], y: v[q + 1] });
    return r;
  }));
  const ringPts = denseRings(rings, 2), taken = [], KEEP = 6, GAP = 3;
  const freeSpot = (q) => {
    if (q.x0 < frame.x0 + 4 || q.x1 > frame.x1 - 4 || q.y0 < frame.y0 + 4 || q.y1 > (grounded ? baseY - 8 : frame.y1 - 4)) return false;
    if (taken.some((b) => q.x0 < b.x1 + GAP && q.x1 > b.x0 - GAP && q.y0 < b.y1 + GAP && q.y1 > b.y0 - GAP)) return false;
    if (rings.length && inside(rings, (q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2)) return false;
    if (ringPts.some((p) => { const dx = Math.max(q.x0 - p.x, 0, p.x - q.x1), dy = Math.max(q.y0 - p.y, 0, p.y - q.y1); return dx * dx + dy * dy < KEEP * KEEP; })) return false;
    taken.push(q);
    return true;
  };
  const motifs = MOTIFS[theme] ? knockoutThemed(themeMotifs(createRNG(hash(seed, 0x7e3d)), frame, { stroke: strStroke, free: freeSpot, theme }), 2.4) : "";

  if (Array.isArray(doc.defs)) doc.defs.push(...subDefs);
  else doc.body.unshift(`<defs>${subDefs.join("")}</defs>`);

  doc.body.push(`<g data-scene="${theme}" data-figures="${picked.join(",")}">`);
  doc.body.push(`<g data-scene-bg="1">${bgDoc.body.join("")}</g>`);
  if (motifs) doc.body.push(`<g data-themed="${theme}">${motifs}</g>`);
  if (ground) doc.body.push(ground);
  for (const b of subBodies) doc.body.push(b);
  doc.body.push(`<path d="${frameD}" fill="none" stroke="#000" stroke-width="${fmt(outStroke * 1.1)}" stroke-linejoin="round"/>`);
  doc.body.push(`</g>`);

  return { scene: theme, figures: picked, count, presetName: "zen_scene" };
}

// Repertorio de las escenas por tema.
export const SCENE_POOLS = {
  dino: () => [...FIGURE_SETS.dino.filter((f) => !["plesiosaur", "mosasaurus", "ammonite", "pterosaur"].includes(f)), ...FIGURE_SETS.dinoOrigamiMix],
  ocean: ["whale", "fish", "turtle", "koi", "seahorse", "jellyfish"],
  nature: ["owl", "bird", "fox", "bear", "rabbit", "cat", "tree", "mushroom"],
};
