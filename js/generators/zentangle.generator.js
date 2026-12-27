// zentangle.generator.js
import { ZENTANGLE_PRESETS } from "./zentangle.presets.js";
import { generateZentangleCells } from "./zentangleCells.js";
import { generateSampler } from "./sampler.js";
import { generateIconMandala, generateFacetSpiral } from "./ornaments.js";
import { fillDeadSpace } from "./deadSpace.js";
import { sweepCrumbs } from "./crumbs.js";
import { planGroup, isGroupPage } from "./figureGroup.js";
import { FIGURES, generateZenFigure, generateZenScene, figureForPage, figurePalette, isMirrorSafe, FIGURE_IDS, RETIRED_FIGURES } from "./figure.js";
import { isRandomKey, resolveBookStyle } from "./randomStyle.js";
import { hash } from "../core/prng.js";
import { getThicknessProfile, scaleStrokeForProfile } from "../core/thicknessProfiles.js";

// Sal por tipo de libro: con la misma semilla, «Adultos» y «Mezcla» (que
// comparten repertorio) no salen con las mismas figuras en el mismo orden.
const saltOf = (key) => { let h = 0x811c9dc5; for (const ch of String(key)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193); return h >>> 0; };
// Semilla con que un libro de tipo `mode` ordena sus figuras y paletas
// (figureForPage / figurePalette).
export const figureBookSeed = (bookSeed, mode) => hash(bookSeed >>> 0, saltOf(mode));
// Figura de la n-ésima página simple de un libro (sin origami intercalado).
export const singleFigureOf = (bookSeed, mode, ids) => (ids?.length ? (n) => figureForPage(figureBookSeed(bookSeed, mode), n, ids) : null);

function normalizeAreaMm(areaMm, fallback = { x: 0, y: 0 }) {
  if (!areaMm || typeof areaMm !== "object") {
    throw new Error("buildZentangleOpts: areaMm debe ser un objeto");
  }
  const x = Number.isFinite(areaMm.x) ? areaMm.x : fallback.x;
  const y = Number.isFinite(areaMm.y) ? areaMm.y : fallback.y;
  const w = Number.isFinite(areaMm.w) ? areaMm.w : (Number.isFinite(areaMm.wMm) ? areaMm.wMm : NaN);
  const h = Number.isFinite(areaMm.h) ? areaMm.h : (Number.isFinite(areaMm.hMm) ? areaMm.hMm : NaN);
  if (!Number.isFinite(w) || !Number.isFinite(h)) {
    throw new Error("buildZentangleOpts: areaMm requiere w/h (o wMm/hMm)");
  }
  return { x, y, w, h };
}

// presetName "random_all" / "random_color": cada semilla sortea su propio estilo
// de la biblioteca (todos / solo sin rellenos negros; ver randomStyle.js). Devuelve el estilo realmente usado.
export async function generateZentangle(doc, {
  seed = 123456789,
  areaMm,
  presetName = "editorial_airy",
  overrides = {},
  cellsOnly = false,
  // Solo para "Más vendidos" dentro de un libro: posición de la página y
  // semilla del libro, para repartir los estilos en proporciones fijas.
  pageIndex = null,
  bookSeed = null,
  // rasterize(svg, wPx, hPx) => RGBA: activa el relleno de huecos muertos
  // (deadSpace.js) salvo que el estilo u overrides pongan fillDeadSpace: false.
  rasterize = null,
} = {}) {
  const area = normalizeAreaMm(areaMm);
  const bookMode = presetName;
  let randomOverrides = {};
  if (isRandomKey(presetName)) {
    const r = resolveBookStyle(presetName, seed, { pageIndex, bookSeed, cellsOnly });
    presetName = r.presetName;
    randomOverrides = r.overrides;
  }
  const preset = ZENTANGLE_PRESETS[presetName] ?? ZENTANGLE_PRESETS.editorial_airy;

  // Canonical generator: supports all current layouts/presets (rect_bsp, hex, tri, voronoi, strings).
  // Los overrides del llamador ganan sobre el sorteo aleatorio.
  const finalOpts = {
    ...preset,
    ...randomOverrides,
    ...overrides,
    seed,
    areaMm: area,
  };
  // Perfil de grosor de línea: inyecta los valores de stroke que no tienen
  // control en la UI (stringStrokeMm, minStrokeMm) a partir del perfil elegido.
  // Los valores con slider (cellBorderWidthMm, patternStrokeMm) ya vienen en
  // overrides desde la UI; el perfil solo completa los que faltan.
  const profile = getThicknessProfile(finalOpts.lineThicknessProfile);
  if (finalOpts.stringStrokeMm === undefined) finalOpts.stringStrokeMm = profile.stringStrokeMm;
  if (finalOpts.minStrokeMm === undefined) finalOpts.minStrokeMm = profile.minStrokeMm;
  // Dificultad progresiva (0 fácil … 1 difícil) en estilos que no son figura:
  // cambian el hueco entre líneas y cuántas piezas lleva la página, y de qué
  // tamaño. El nivel más alto se queda en lo que
  // aún cabe colorear; el ajuste propio del estilo cae cerca del nivel 4.
  if (Number.isFinite(finalOpts.difficulty) && finalOpts.cellLayout !== "zen_figure") {
    const dl = Math.min(1, Math.max(0, finalOpts.difficulty));
    const ramp = (lo, hi) => lo + (hi - lo) * dl;
    const pieces = ramp(0.55, finalOpts.cellLayout === "sampler" ? 1.05 : 1.15), size = 1 / Math.sqrt(pieces);
    finalOpts.minGapMm = (Number(finalOpts.minGapMm) || 1.4) * ramp(1.6, 0.97);
    if (finalOpts.cellCount > 1) finalOpts.cellCount = Math.max(4, Math.round(finalOpts.cellCount * pieces));
    for (const k of ["minCellSizeMm", "hexRadiusMm", "triSideMm"]) if (Number(finalOpts[k])) finalOpts[k] *= size;
  }
  // Figura zentangle dentro de un libro: cada página de figura toma la
  // siguiente figura del libro (no se repite hasta agotar todas).
  // Además, cada página de figura lleva su propia paleta de tangles y, cuando
  // una figura vuelve a salir (segunda vuelta, cuarta…), va en espejo: el
  // mismo gato no se repite igual dentro de un libro.
  let mirror = false;
  if (finalOpts.cellLayout === "zen_figure" && !finalOpts.emptySections && Number.isInteger(pageIndex) && pageIndex >= 0) {
    // figurePage: nº de páginas de figura anteriores (lo fija el modo «Más
    // vendidos» o el libro cuando lleva dobles páginas, que no cuentan).
    let n = Number.isInteger(finalOpts.figurePage) ? finalOpts.figurePage : pageIndex;
    // El estilo decide el repertorio (adultas + abstractas, o infantiles).
    // Sin repertorio propio: todas las figuras salvo las retiradas.
    let ids = Array.isArray(finalOpts.figures) && finalOpts.figures.length ? finalOpts.figures : FIGURE_IDS.filter((f) => !RETIRED_FIGURES.includes(f));
    const nPal = n;
    // origamiMix: una página de figura de cada dos va en origami, con su propio repertorio.
    if (Array.isArray(finalOpts.origamiMix) && finalOpts.origamiMix.length) {
      // origamiEvery: cada cuántas páginas de figura va una en origami (2 = alternas).
      const every = Math.max(2, finalOpts.origamiEvery || 2);
      if (n % every === every - 1) { ids = finalOpts.origamiMix; finalOpts.figureStyle = "facet"; finalOpts.figureAngular = true; n = Math.floor(n / every); }
      else n -= Math.floor((n + 1) / every);
    }
    const salted = figureBookSeed(bookSeed ?? seed, bookMode);
    const ownFigure = !finalOpts.figureName;
    if (ownFigure) finalOpts.figureName = figureForPage(salted, n, ids);
    if (finalOpts.tanglePalette === undefined) finalOpts.tanglePalette = figurePalette(salted, nPal, finalOpts.excludeTangles);
    const cycle = Math.floor(n / ids.length);
    mirror = cycle % 2 === 1 && isMirrorSafe(finalOpts.figureName);
    // Cada vuelta del repertorio cambia también encuadre y fondo (figure.js).
    if (ownFigure && finalOpts.figureCycle === undefined) {
      finalOpts.figureCycle = cycle;
      finalOpts.figureVariantKey = hash(salted, saltOf(finalOpts.figureName));
    }
  }

  // Varias figuras por página: la que toca es la protagonista y otras del mismo
  // libro la acompañan. En «some» solo dentro de un libro; elegida a mano, va sola.
  if (finalOpts.cellLayout === "zen_figure" && !finalOpts.emptySections && !finalOpts.flowPage) {
    const inBook = Number.isInteger(pageIndex) && pageIndex >= 0;
    const n = !inBook ? null : Number.isInteger(finalOpts.figurePage) ? finalOpts.figurePage : pageIndex;
    const all = (Array.isArray(finalOpts.figures) && finalOpts.figures.length ? finalOpts.figures : FIGURE_IDS).filter((f) => FIGURES[f] && !FIGURES[f].card && !FIGURES[f].abstract && !RETIRED_FIGURES.includes(f));
    const byHand = !!(overrides && overrides.figureName) && finalOpts.figureGroups !== "all";
    if (all.length > 1 && !FIGURES[finalOpts.figureName]?.abstract && !FIGURES[finalOpts.figureName]?.card && (finalOpts.composition || (!byHand && isGroupPage(finalOpts.figureGroups, n)))) {
      const main = all.includes(finalOpts.figureName) ? finalOpts.figureName : all[hash(seed, 0x6700) % all.length];
      // Geométricas con geométricas y tiernas con tiernas. Infantil: acompañan los
      // juguetes de formas básicas; un animalito encogido junta detalles muy chicos.
      const kids = finalOpts.themedBackground === "kids";
      const mates = all.filter((f) => (kids ? FIGURES[f].geo : !FIGURES[f].geo === !FIGURES[main].geo));
      finalOpts.figureGroup = planGroup({ seed, bookSeed: (bookSeed ?? seed) >>> 0, n: n === null ? null : finalOpts.figureGroups === "all" ? n : Math.floor(n / 3), main, pool: mates.length > 4 ? mates : all, composition: finalOpts.composition });
      if (finalOpts.figureGroup) { finalOpts.cellLayout = "zen_scene"; mirror = false; }
    }
  }

  const start = doc.body.length;
  await drawStyle(doc, finalOpts);
  if (mirror) {
    const cx = area.x + area.w / 2;
    const drawn = doc.body.splice(start);
    doc.body.push(`<g transform="translate(${Math.round(2 * cx * 1000) / 1000} 0) scale(-1 1)">`, ...drawn, "</g>");
  }
  // La figura deja secciones lisas a propósito (respiro para colorear): el
  // relleno de huecos con burbujas no aplica.
  if (rasterize && finalOpts.fillDeadSpace !== false && finalOpts.cellLayout !== "zen_figure" && finalOpts.cellLayout !== "zen_scene") {
    await fillDeadSpace(doc, {
      areaMm: area, seed, rasterize,
      gapMm: Math.max(1.8, Number(finalOpts.minGapMm) || 0),
      strokeMm: Math.max(0.35, Math.min(0.6, Number(finalOpts.patternStrokeMm) || 0.45)),
    });
  }
  if (rasterize) await sweepCrumbs(doc, { areaMm: area, rasterize, maxMm: Math.min(6, Math.max(3, 1.7 * (Number(finalOpts.minGapMm) || 1.7))) });
  return { presetName };
}

async function drawStyle(doc, finalOpts) {
  // Composiciones de página completa (mandala de iconos, pétalos facetados).
  const ORNAMENTS = { icon_mandala: generateIconMandala, facet_spiral: generateFacetSpiral, zen_figure: generateZenFigure, zen_scene: generateZenScene };
  if (ORNAMENTS[finalOpts.cellLayout]) return ORNAMENTS[finalOpts.cellLayout](doc, finalOpts);
  // Muestrario: retícula de círculos/cuadros con un motivo por unidad.
  if (finalOpts.cellLayout === "sampler") return generateSampler(doc, finalOpts);
  return generateZentangleCells(doc, finalOpts);
}
