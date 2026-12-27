// randomStyle.js
// Modo aleatorio de estilos: dada una semilla elige, de forma determinista, un
// estilo de TODA la biblioteca y, en los muestrarios, también su distribución,
// bordes, forma, conjunto de motivos y modo de iconos. Misma semilla => mismo
// estilo, así "Otro diseño", la galería y cada página de un libro mezclan estilos
// y se pueden reproducir.
//
// No hay una lista fija: los presets se agrupan por tipo leyendo
// ZENTANGLE_PRESETS, de modo que cualquier preset nuevo entra solo en el sorteo.
import { ZENTANGLE_PRESETS, RETIRED_STYLES } from "./zentangle.presets.js";
import { TILING_NAMES } from "./samplerTilings.js";
import { LAYOUT_TEMPLATES } from "./layoutTemplates.js";
import { POOLS } from "./sampler.js";
import { createRNG, hash, rInt } from "../core/prng.js";

export const RANDOM_STYLE_KEY = "random_all";
// Variante para libros de colorear: excluye los estilos con rellenos negros.
export const RANDOM_COLOR_KEY = "random_color";
// "Más vendidos": mezcla curada de los estilos con más salida en libros para
// colorear de KDP (animales e iconos tiernos, mosaicos geométricos
// para adultos, zentangle con figura), todos sin rellenos negros.
export const BESTSELLER_KEY = "best_sellers";
export const isRandomKey = (key) => key === RANDOM_STYLE_KEY || key === RANDOM_COLOR_KEY || key === BESTSELLER_KEY;

// Peso = páginas de cada estilo por cada 20 del libro. La lista combina la
// demanda del nicho con la métrica de colorabilidad (_samples/colorability.mjs)
// y una revisión visual. Se excluyen bold_easy (cajas con patrones diminutos,
// no el "bold & easy" de figuras grandes que se vende con ese nombre),
// botanical_zen (sin plantas reales), kdp_relaxed (denso) y facet_spiral
// (la peor colorabilidad de la biblioteca).
// La figura zentangle (zen_figure) lleva casi la mitad del libro: es el
// formato de los títulos líderes del nicho (figura grande llena de tangles).
// Los muestrarios bajan: se leen más como libro infantil que como zentangle.
// Dos de las 8 figuras van facetadas (cubista) y en vitral: misma figura,
// otra manera de colorear (piezas lisas grandes).
// spiral_modern: espiral áurea con arcos dibujados (rectángulos rectos, sin
// deformar ni partir al azar). Fuera: sampler_icon_fractal (repetía iconos y
// era de los peores en colorabilidad).
export const BESTSELLERS = [
  ["zen_figure", 7], ["zen_figure_facet", 1], ["zen_figure_glass", 1], ["zen_star", 2], ["classic_z_string", 3],
  ["sampler_icons", 2], ["eye_focus", 1], ["sampler_hex", 1], ["spiral_modern", 1], ["sampler_cairo", 1],
];

// Mazo del libro: las 20 cartas de BESTSELLERS barajadas con la semilla del
// libro y ordenadas para que dos páginas seguidas nunca repitan estilo (la
// carta siguiente es la de más copias restantes distinta de la anterior).
function bestSellerDeck(bookSeed) {
  const rng = createRNG(hash(bookSeed >>> 0, 0xb357));
  for (let w = 0; w < 12; w++) rng();
  // Copias restantes por estilo; el desempate aleatorio va aparte para no
  // alterar cuántas cartas tiene cada uno.
  const left = new Map(BESTSELLERS.filter(([k]) => ZENTANGLE_PRESETS[k]).map(([k, w]) => [k, { c: w, tie: rng() }]));
  const score = (k) => left.get(k).c + left.get(k).tie * 0.5;
  const deck = [];
  while (left.size) {
    const prev = deck[deck.length - 1];
    let best = null;
    for (const k of left.keys()) if (k !== prev && (!best || score(k) > score(best))) best = k;
    if (!best) best = prev;
    deck.push(best);
    if (--left.get(best).c === 0) left.delete(best);
  }
  return deck;
}

// Estilos de un libro página a página: cada vuelta de 20 páginas usa su propio
// mazo barajado. Si una vuelta empezaría con el estilo con que acabó la
// anterior, se adelanta la primera carta que no rompa la regla de no repetir.
function bookStyles(bookSeed) {
  const decks = [];
  const deckAt = (c) => {
    while (decks.length <= c) {
      const k = decks.length;
      const d = bestSellerDeck(k === 0 ? bookSeed : hash(bookSeed >>> 0, 0x5eed + k));
      const prevLast = k > 0 ? decks[k - 1][decks[k - 1].length - 1] : null;
      if (prevLast && d[0] === prevLast) {
        for (let j = 1; j < d.length; j++) {
          if (d[j] === prevLast || (j + 1 < d.length && d[j - 1] === d[j + 1])) continue;
          d.unshift(d.splice(j, 1)[0]);
          break;
        }
      }
      decks.push(d);
    }
    return decks[c];
  };
  return (i) => { const len = deckAt(0).length; return deckAt(Math.floor(i / len))[i % len]; };
}

// Estilo de la página: con pageIndex sigue el mazo del libro (proporciones
// exactas y sin repeticiones seguidas); sin él, sorteo ponderado por semilla.
export function resolveBestSeller(seed, { pageIndex = null, bookSeed = null } = {}) {
  let presetName;
  if (Number.isInteger(pageIndex) && pageIndex >= 0) {
    const styleAt = bookStyles(bookSeed ?? seed);
    presetName = styleAt(pageIndex);
    // Páginas de figura anteriores a esta: fija qué figura le toca (recorre
    // todas antes de repetir; ver figureForPage).
    if (ZENTANGLE_PRESETS[presetName]?.cellLayout === "zen_figure") {
      let n = 0;
      for (let i = 0; i < pageIndex; i++) if (ZENTANGLE_PRESETS[styleAt(i)]?.cellLayout === "zen_figure") n++;
      return { presetName, overrides: { figurePage: n }, group: "bestseller" };
    }
  } else {
    const rng = createRNG(hash(seed >>> 0, 0xb358));
    for (let w = 0; w < 12; w++) rng();
    const list = BESTSELLERS.filter(([k]) => ZENTANGLE_PRESETS[k]);
    let r = rng() * list.reduce((a, [, w]) => a + w, 0);
    presetName = list[list.length - 1][0];
    for (const [k, w] of list) { if ((r -= w) < 0) { presetName = k; break; } }
  }
  const p = ZENTANGLE_PRESETS[presetName];
  const overrides = p.cellLayout === "sampler" ? { samplerSolids: false } : {};
  // Muestrario en retícula (iconos): cada aparición en el libro cambia la forma
  // de las unidades. Con la misma retícula de 12 círculos, las 5 páginas de un
  // libro de 50 se leían como la misma página. Las 4 formas pasan el control
  // de calidad igual que el círculo (_samples/bookAudit.mjs).
  if (p.cellLayout === "sampler" && !p.samplerLayout && Number.isInteger(pageIndex) && pageIndex >= 0) {
    const styleAt = bookStyles(bookSeed ?? seed);
    let k = 0;
    for (let i = 0; i < pageIndex; i++) if (styleAt(i) === presetName) k++;
    overrides.samplerShape = SAMPLER_SHAPES[(k + ((bookSeed ?? seed) >>> 0)) % SAMPLER_SHAPES.length];
  }
  return { presetName, overrides, group: "bestseller" };
}
const SAMPLER_SHAPES = ["circle", "rounded", "mixed", "square"];

// Presets que no dibujan en celdas del motor (página completa o muestrario).
const NON_CELL = new Set(["sampler", "icon_mandala", "facet_spiral", "zen_figure"]);

const groupOf = (name, p) => {
  if (p.cellLayout === "sampler") return "sampler";
  if (NON_CELL.has(p.cellLayout) || p.cellLayout === "star") return "figure";
  if (p.cellLayout === "template") return "template";
  return name.startsWith("kdp_") ? "kdp" : "classic";
};

// Peso de cada familia: la de muestrarios es la más grande en cantidad de
// presets y no debe acaparar el sorteo.
const WEIGHTS = { kdp: 0.22, classic: 0.2, template: 0.08, sampler: 0.28, figure: 0.22 };

// Teselas principales por página según el teselado (las chicas se suman).
const TILING_COUNT = { hex: [12, 18], octagons: [10, 14], dodecagons: [6, 10], cairo: [12, 16], rhombille: [12, 16] };
const SHAPES = ["circle", "rounded", "square", "mixed"];
const SETS = Object.keys(POOLS);

// Apto para colorear = sin rellenos negros. Solo los muestrarios los producen
// (con samplerSolids); en ellos "sin definir" cuenta como tinta, porque
// sampler.js usa solids salvo que samplerSolids sea false.
export const isColoringSafe = (p) => !p.darkPage && (p.cellLayout !== "sampler" || p.samplerSolids === false);

export function randomStyleGroups({ cellsOnly = false, coloringOnly = false } = {}) {
  const groups = {};
  for (const [name, p] of Object.entries(ZENTANGLE_PRESETS)) {
    if (RETIRED_STYLES.has(name) || ZENTANGLE_PRESETS[name].ownBook) continue;
    if (cellsOnly && NON_CELL.has(p.cellLayout)) continue;
    if (coloringOnly && !isColoringSafe(p)) continue;
    (groups[groupOf(name, p)] ||= []).push(name);
  }
  return groups;
}

const chance = (rng, p) => rng() < p;
const pickOf = (rng, arr) => arr[Math.floor(rng() * arr.length)];

function randomizeSampler(rng, p) {
  const o = {};
  // Distribución: los presets de teselado conservan la suya; los genéricos
  // eligen retícula (30 %) o uno de los teselados.
  const layout = p.samplerLayout || (chance(rng, 0.3) ? "grid" : pickOf(rng, TILING_NAMES));
  o.samplerLayout = layout;
  if (layout === "grid") o.samplerShape = pickOf(rng, SHAPES);
  else o.samplerEdge = chance(rng, 0.6) ? "fill" : "whole";

  // Conjunto de motivos: los presets de iconos como patrón/fractal lo necesitan.
  const needsIcons = p.samplerIconMode === "pattern" || p.samplerIconMode === "fractal";
  o.samplerSet = needsIcons ? p.samplerSet : pickOf(rng, SETS);
  const hasIcons = ["all", "iconic", "icons"].includes(o.samplerSet);

  // Modo de iconos.
  let mode = p.samplerIconMode || "single";
  if (!p.samplerIconMode && hasIcons) {
    const r = rng();
    mode = r < 0.4 ? "single" : r < 0.6 ? "pattern" : r < 0.75 ? "fractal" : "mixed";
  }
  o.samplerIconMode = mode;

  // Cantidad de unidades: las copias repetidas o fractales necesitan unidades
  // grandes; los teselados tienen su rango propio.
  if (mode !== "single" && o.samplerSet !== "all") {
    const [lo, hi] = mode === "fractal" ? [4, 7] : mode === "pattern" ? [6, 10] : [6, 12];
    o.cellCount = rInt(rng, lo, hi);
  } else if (layout !== "grid" && !p.samplerLayout) {
    const [lo, hi] = TILING_COUNT[layout];
    o.cellCount = rInt(rng, lo, hi);
  }
  return o;
}

export function resolveRandomStyle(seed, { cellsOnly = false, coloringOnly = false } = {}) {
  const rng = createRNG(hash(seed >>> 0, 0x2a4d));
  for (let w = 0; w < 12; w++) rng();
  const groups = randomStyleGroups({ cellsOnly, coloringOnly });
  const keys = Object.keys(groups);
  const total = keys.reduce((s, k) => s + WEIGHTS[k], 0);
  let r = rng() * total, group = keys[keys.length - 1];
  for (const k of keys) { if ((r -= WEIGHTS[k]) < 0) { group = k; break; } }
  const presetName = pickOf(rng, groups[group]);
  const p = ZENTANGLE_PRESETS[presetName];

  let overrides = {};
  if (group === "sampler") overrides = randomizeSampler(rng, p);
  // Garantía explícita, por si el sorteo de un muestrario cambiara su tinta.
  if (coloringOnly && group === "sampler") overrides.samplerSolids = false;
  // Plantillas: la mitad de las veces usa una de las seis (burst y la S
  // clásica no tienen preset propio).
  if (group === "template" && chance(rng, 0.5)) overrides.templateName = pickOf(rng, Object.keys(LAYOUT_TEMPLATES));
  return { presetName, overrides, group };
}

// Libros en modo aleatorio: secuencia determinista desde la semilla del libro.
// Cada página sortea su estilo con semillas propias (hash del libro, página e
// intento) y se queda con el primero que no choca con sus vecinas; así no hay
// dos estilos iguales seguidos ni dos muestrarios pegados, y la secuencia
// depende solo de la semilla del libro: ↻ y la regeneración de una página sin
// SVG guardado (que solo conocen semilla e índice) obtienen el mismo estilo.
const BOOK_RETRIES = 16;
const layoutKeyOf = (name) => ZENTANGLE_PRESETS[name].cellLayout; // todos los muestrarios cuentan como "sampler"
const isHexish = (c) => { const p = ZENTANGLE_PRESETS[c.presetName]; return p.cellLayout === "hex" || (c.overrides.samplerLayout || p.samplerLayout) === "hex"; };

// Coste de poner `c` tras `hist`: 0 = sin choques con las vecinas.
function neighborPenalty(c, hist) {
  const prev = hist[hist.length - 1], prev2 = hist[hist.length - 2];
  const layout = layoutKeyOf(c.presetName);
  let s = 0;
  if (prev) {
    if (c.presetName === prev.presetName) s += 100;
    if (layout === layoutKeyOf(prev.presetName)) s += 40;
  }
  if (prev2 && layout === layoutKeyOf(prev2.presetName)) s += 3;
  for (const h of hist.slice(-6, -1)) if (h.presetName === c.presetName) s += 10;
  if (isHexish(c)) for (const h of hist.slice(-2)) if (isHexish(h)) s += 6;
  return s;
}

const bookSeqCache = new Map(); // `${modo}|${libro}|${cellsOnly}` -> { seq, figures }
export function randomBookSequence(mode, bookSeed, n, { cellsOnly = false } = {}) {
  const key = `${mode}|${bookSeed >>> 0}|${cellsOnly ? 1 : 0}`;
  let st = bookSeqCache.get(key);
  if (!st) {
    st = { seq: [], figures: 0 };
    bookSeqCache.set(key, st);
    if (bookSeqCache.size > 8) bookSeqCache.delete(bookSeqCache.keys().next().value);
  }
  const coloringOnly = mode !== RANDOM_STYLE_KEY;
  while (st.seq.length < n) {
    const i = st.seq.length;
    let best = null;
    for (let a = 0; a < BOOK_RETRIES; a++) {
      const cand = resolveRandomStyle(hash(bookSeed >>> 0, 0xd3c0 + i * 64 + a), { cellsOnly, coloringOnly });
      const score = neighborPenalty(cand, st.seq);
      if (!best || score < best.score) best = { cand, score };
      if (score === 0) break;
    }
    const entry = { ...best.cand, overrides: { ...best.cand.overrides } };
    // Las figuras recorren su lista sin repetir (ver figureForPage): cuenta las de este libro.
    if (ZENTANGLE_PRESETS[entry.presetName].cellLayout === "zen_figure") entry.overrides.figurePage = st.figures++;
    st.seq.push(entry);
  }
  return st.seq.slice(0, n);
}

// Punto único de entrada para "qué estilo toca en esta página": generateZentangle,
// la app y las pruebas lo usan, así el sorteo vive en un solo sitio.
//   mode: BESTSELLER_KEY | RANDOM_STYLE_KEY | RANDOM_COLOR_KEY
//   Con pageIndex, los modos aleatorios siguen la secuencia del libro; sin él
//   (galería, «Otro diseño», un ↻) sortean con la semilla de la página.
//   En modo imagen (cellsOnly) "Más vendidos" cae al aleatorio para colorear:
//   la mitad de sus estilos no son de celdas.
export function resolveBookStyle(mode, seed, { pageIndex = null, bookSeed = null, cellsOnly = false } = {}) {
  if (mode === BESTSELLER_KEY && !cellsOnly) return resolveBestSeller(seed, { pageIndex, bookSeed });
  if ((mode === RANDOM_STYLE_KEY || mode === RANDOM_COLOR_KEY) && Number.isInteger(pageIndex) && pageIndex >= 0) {
    const e = randomBookSequence(mode, bookSeed ?? seed, pageIndex + 1, { cellsOnly })[pageIndex];
    return { ...e, overrides: { ...e.overrides } };
  }
  return resolveRandomStyle(seed, { cellsOnly, coloringOnly: mode !== RANDOM_STYLE_KEY });
}
