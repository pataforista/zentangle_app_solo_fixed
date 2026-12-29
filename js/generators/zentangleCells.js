// zentangleCells.js
import { createRNG, rFloat, rInt, pick, hash } from "../core/prng.js";
import { PathBuilder } from "../core/pathBuilder.js";
import { LAYOUT_TEMPLATES, getTemplateCells } from "./layoutTemplates.js";
import { starCells } from "./ornaments.js";

import {
  fillConcentricSquares, fillAuraSquares, fillCrosses, fillTriangles, fillAura, fillCircuit
} from "./patterns/geometric.js";
import { fillStripesSmooth, fillCircles, fillCurvesSmooth, fillScallops, fillSpiralBands, fillFlow, fillWaves } from "./patterns/organic.js";
import { fillParadox, fillHollibaugh, fillFlux } from "./patterns/complex.js";
import { fillStippling, fillPokerChips } from "./patterns/dense.js";
import { fillCadent, fillTipple, fillPrintemps, fillCrescentMoon, fillFlorz } from "./patterns/tangles.js";

// ¿Cabe entero en la celda un círculo (x, y, radio) dado en el espacio del patrón,
// que después se gira `rot` grados alrededor de (cx, cy)? Un motivo cortado por un
// borde oblicuo deja gajos donde no entra la punta de un lápiz.
export function inCellTest(poly, rot, cx, cy) {
  const a = (rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), n = poly.length;
  return (x, y, r) => {
    const px = cx + (x - cx) * c - (y - cy) * s, py = cy + (x - cx) * s + (y - cy) * c;
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const p = poly[i], q = poly[j], dx = q.x - p.x, dy = q.y - p.y;
      if ((p.y > py) !== (q.y > py) && px < (dx * (py - p.y)) / dy + p.x) inside = !inside;
      const t = Math.max(0, Math.min(1, ((px - p.x) * dx + (py - p.y) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(px - p.x - t * dx, py - p.y - t * dy) < r) return false;
    }
    return inside;
  };
}

function safeClamp(val, min, max, fallback = min) {
  const num = Number(val);
  if (isNaN(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

const yieldToBrowser = () => {
  if (typeof requestAnimationFrame !== "undefined") {
    return new Promise(r => requestAnimationFrame(r));
  } else if (typeof setImmediate !== "undefined") {
    return new Promise(r => setImmediate(r));
  } else {
    return new Promise(r => setTimeout(r, 0));
  }
};

// Patrones del motor de celdas por "Familias" para reducir caos. A nivel de módulo
// para que el auditor de colorabilidad (_samples/patternAudit.mjs) mida exactamente
// los rellenos que el motor puede dibujar.
export const CELL_PATTERN_FAMILIES = {
  geometric: [fillConcentricSquares, fillAuraSquares, fillCrosses, fillTriangles, fillAura, fillCircuit, fillFlorz, fillCadent],
  organic: [fillStripesSmooth, fillCircles, fillCurvesSmooth, fillScallops, fillSpiralBands, fillFlow, fillAura, fillWaves, fillCrescentMoon, fillTipple, fillPrintemps],
  // Sin fillStippling: los puntos no delimitan nada que colorear y en
  // imprenta se leen como suciedad.
  dense: [fillTipple, fillAuraSquares, fillConcentricSquares, fillParadox, fillHollibaugh, fillFlux, fillTriangles, fillCadent, fillFlorz],
  // Familia dedicada a tangles auténticos reconocibles (look Zentangle clásico)
  tangles: [fillCadent, fillFlorz, fillTipple, fillPrintemps, fillCrescentMoon, fillCircles, fillScallops, fillAura]
};

// Rellenos de rejilla (triángulos, perlas de Cadent, rollos de Printemps, escamas): solo a 0° o 90° y sin temblor (ver el bucle de celdas).
// fillCrosses queda fuera: a 0° sus X dejan más manchitas que a 45°.
export const AXIS_ALIGNED = new Set([fillTriangles, fillCadent, fillPrintemps, fillScallops]);
// Rejillas que solo cierran bien contra bordes rectos: en una celda poligonal (hex, triángulo, voronoi,
// strings) el borde oblicuo las corta con fase arbitraria (56 astillas en un hexágono de 12 mm con Cadent).
export const RECT_ONLY = new Set([fillTriangles, fillCadent]);

/**
 * Zentangle Cells — v5 (integrated)
 * - Soporta: rect_bsp (antes), hex, tri
 * - ClipPath geométrico por celda (sin micro-huecos)
 * - Borde orgánico interno opcional (look "mano" sin romper el clip)
 * - Anti-saturación (whiteSpaceMm, patternSkipProb, maxPatternPassesPerCell)
 *
 * Requisito: doc = { body: [], defs?: [] }
 */
export async function generateZentangleCells(doc, opts) {
  const seed = opts.seed;
  const areaMm = opts.areaMm;

  // d3-delaunay is loaded globally from js/vendor/d3-delaunay.min.js

  // Layout params with safeClamp
  const cellLayout = opts.cellLayout || "rect_bsp";
  const cellCount = safeClamp(opts.cellCount, 4, 100, 30);
  const minCellSizeMm = safeClamp(opts.minCellSizeMm, 4, 100, 14);
  const hexRadiusMm = safeClamp(opts.hexRadiusMm, 4, 100, 12);
  const triSideMm = safeClamp(opts.triSideMm, 5, 200, 22);

  // Line weight params with safeClamp
  const cellBorderWidthMm = safeClamp(opts.cellBorderWidthMm, 0.1, 5.0, 0.75);
  const patternStrokeMm = safeClamp(opts.patternStrokeMm, 0.1, 3.0, 0.35);
  const minStrokeMm = safeClamp(opts.minStrokeMm, 0.1, 2.0, 0.28);
  const minGapMm = safeClamp(opts.minGapMm, 0.5, 10.0, 1.4);

  // Composition and rotation params
  const drawOuterBorder = opts.drawOuterBorder !== false;
  const layersPerCell = opts.layersPerCell || "auto";
  const rotatePatterns = opts.rotatePatterns !== false;
  const rotationSet = opts.rotationSet || "ergonomic";
  const innerMarginMm = safeClamp(opts.innerMarginMm, 0, 10.0, 0.7);
  const extraMarginWhenRotatedMm = safeClamp(opts.extraMarginWhenRotatedMm, 0, 10.0, 0.35);

  // Anti-saturation params
  const whiteSpaceMm = safeClamp(opts.whiteSpaceMm, 0, 20.0, 1.0);
  const maxPatternPassesPerCell = safeClamp(opts.maxPatternPassesPerCell, 1, 5, 2);
  const patternSkipProb = safeClamp(opts.patternSkipProb, 0, 1.0, 0.18);

  // Draw-behind params
  const enableDrawBehind = opts.enableDrawBehind !== false;
  const drawBehindProbability = safeClamp(opts.drawBehindProbability, 0, 1.0, 0.55);
  const allowDrawBehindOnLayer2 = !!opts.allowDrawBehindOnLayer2;

  // Organic borders params
  const innerOrganicBorderEnabled = opts.innerOrganicBorderEnabled !== false;
  const innerOrganicBorderInsetMm = safeClamp(opts.innerOrganicBorderInsetMm, 0.1, 5.0, 0.8);
  const innerOrganicJitterMm = safeClamp(opts.innerOrganicJitterMm, 0, 5.0, 0.55);
  const innerOrganicRoundMm = safeClamp(opts.innerOrganicRoundMm, 0, 5.0, 1.0);

  const organicBorder = !!opts.organicBorder;
  const sketchy = safeClamp(opts.sketchy, 0, 2.0, 0);

  // KDP Standards
  const kdpBleedMm = safeClamp(opts.kdpBleedMm, 0, 20.0, 0);
  const showSafeZone = !!opts.showSafeZone;

  const rng = createRNG(seed >>> 0);
  const renderPrefix = `z_${Math.floor(rng() * 1000000).toString(16)}_`;

  // --- Variabilidad por página ---
  // Derivada del seed con hash() (NO consume el rng principal, así el layout
  // no cambia): cada página recibe su propia densidad para que un libro no se
  // sienta monótono entre semillas. densityMul: 0.85 (aireado) .. 1.20 (denso).
  const pageVar = (hash(seed >>> 0, 7) % 1000) / 1000;        // 0..1 estable
  const densityMul = 0.85 + pageVar * 0.35;
  const airBias = 2 - densityMul;                              // 0.80 (denso) .. 1.15 (aireado)

  // --- Control fino opcional ---
  // focalStrength: 0 => uniforme (comportamiento anterior); >0 => punto focal
  // (centro con más patrón, bordes con más aire).
  const focalStrength = Number.isFinite(opts.focalStrength) ? opts.focalStrength : 0.3;
  // patternWeights: { fillCadent: 3, fillTipple: 1, ... } favorece tangles concretos.
  const patternWeights = opts.patternWeights || null;
  // Jitter de rotación perceptible (look "hecho a mano"), solo si se rota.
  const rotationJitterDeg = Number.isFinite(opts.rotationJitterDeg) ? opts.rotationJitterDeg : 2.5;

  // Pisos técnicos
  const cellStroke = Math.max(minStrokeMm, cellBorderWidthMm);
  const patStroke = Math.max(minStrokeMm, patternStrokeMm);

  const cfg = {
    minStrokeMm,
    minGapMm: Math.max(0.9, minGapMm),
    patternStrokeMm: patStroke,
    sketchy
  };

  const baseRect = {
    x0: areaMm.x - kdpBleedMm, y0: areaMm.y - kdpBleedMm,
    x1: areaMm.x + areaMm.w + kdpBleedMm, y1: areaMm.y + areaMm.h + kdpBleedMm,
  };

  // Defs bucket (seguro). Debe declararse ANTES de cualquier pushDef (la zona
  // muerta temporal de const haría fallar usos previos, p.ej. la Safe Zone).
  const useDocDefs = Array.isArray(doc.defs);
  const localDefs = [];
  const pushDef = (s) => { if (useDocDefs) doc.defs.push(s); else localDefs.push(s); };

  // Safe Zone Guide Overlay (9.5mm from trim)
  if (showSafeZone) {
    const safeRect = {
      x0: areaMm.x + 9.5, y0: areaMm.y + 9.5,
      x1: areaMm.x + areaMm.w - 9.5, y1: areaMm.y + areaMm.h - 9.5
    };
    pushDef(`<rect id="${renderPrefix}safeZone" x="${safeRect.x0}" y="${safeRect.y0}" width="${safeRect.x1 - safeRect.x0}" height="${safeRect.y1 - safeRect.y0}" fill="none" stroke="rgba(255,0,0,0.3)" stroke-width="0.2" stroke-dasharray="2,2" pointer-events="none" />`);
  }

  // 1) Generar celdas (rect o polígonos)
  let cells = _makeCells(rng, baseRect, {
    cellLayout,
    cellCount,
    minCellSizeMm,
    hexRadiusMm,
    triSideMm,
    // Antes no se pasaba: «Cuerda en Z» sorteaba cualquier plantilla.
    templateName: opts.templateName,
    templateCellCount: opts.templateCellCount,
    cutJitter: opts.cutJitter,
  });

  // KDP Quality Rule: Area mínima 4mm² (evita manchas negras ilegibles)
  cells = cells.filter(cell => {
    if (cell.kind === "rect") {
      const area = (cell.bbox.x1 - cell.bbox.x0) * (cell.bbox.y1 - cell.bbox.y0);
      return area >= 4;
    } else if (cell.poly) {
      // Shoelace area check (indirectly or via bbox check if complex)
      const w = cell.bbox.x1 - cell.bbox.x0;
      const h = cell.bbox.y1 - cell.bbox.y0;
      return (w * h) >= 6; // slightly higher for irregular poly
    }
    return true;
  });

  // 2) Outer border
  if (drawOuterBorder) {
    const outer = new PathBuilder({ sketchy, rng });
    _addRectToBuilder(outer, baseRect);
    doc.body.push(outer.toPath({
      stroke: "#000",
      strokeWidthMm: cellStroke,
      fill: "none",
      linecap: "round",
      linejoin: "round",
    }));
  }

  // 3) Fondo con textura de papel (look "premium"). Desactivado por defecto:
  // tiñe de gris toda la página y ensucia el coloreado / la impresión KDP.
  // Útil solo para imágenes de marketing, no para el interior coloreable.
  if (opts.paperTextureEnabled === true) {
    // El filtro de textura es idéntico para toda la página; se define UNA vez
    // (antes estaba dentro del bucle de celdas, generando N <filter> con el
    // mismo id => SVG inválido e inflado).
    const displacement = (sketchy > 0.5) ? `
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="${Math.min(1.2, sketchy * 0.8)}" xChannelSelector="R" yChannelSelector="G" />
    ` : "";
    pushDef(`
      <filter id="${renderPrefix}paperTexture" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.03 0.04" numOctaves="5" result="noise" />
        <feDiffuseLighting in="noise" lighting-color="#fff" surfaceScale="1.5" result="light">
          <feDistantLight azimuth="45" elevation="65" />
        </feDiffuseLighting>
        ${displacement}

        <!-- Subtle tooth for the paper -->
        <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="1" result="tooth" />
        <feComponentTransfer in="tooth" result="toothAlpha">
          <feFuncA type="linear" slope="0.1" />
        </feComponentTransfer>
        <feComposite in="light" in2="toothAlpha" operator="arithmetic" k1="0" k2="1" k3="0.1" k4="0" result="finalPaper" />

        <feComposite in="SourceGraphic" in2="finalPaper" operator="arithmetic" k1="0" k2="1" k3="0.15" k4="0" />
      </filter>
    `);
    doc.body.push(`<rect x="${baseRect.x0}" y="${baseRect.y0}" width="${areaMm.w}" height="${areaMm.h}"
      fill="white" filter="url(#${renderPrefix}paperTexture)" pointer-events="none" />`);
  }

  // 4) Patrones disponibles por "Familias" para reducir caos (ver CELL_PATTERN_FAMILIES)
  const families = CELL_PATTERN_FAMILIES;

  const familyKey = opts.patternFamily || pick(rng, ["geometric", "organic", "tangles"]);

  // --- Paleta de patrones por página ---
  // Un libro entero con la misma familia se vuelve monótono: cada página
  // deriva de su seed una paleta propia. Con familia fija se añaden algunos
  // patrones "invitados" de las otras familias; con patternFamily: "mixed"
  // la paleta completa se sortea de toda la biblioteca. Se usa un RNG
  // separado (hash del seed) para no alterar el layout ya generado.
  const allPatterns = [...new Set(Object.values(families).flat())];
  const paletteRng = createRNG(hash(seed >>> 0, 13));
  let patterns;
  if (familyKey === "mixed") {
    const size = safeClamp(opts.paletteSize, 4, allPatterns.length, 10);
    patterns = _sampleUnique(paletteRng, allPatterns, size);
  } else {
    const base = families[familyKey] || [...families.geometric, ...families.organic];
    const guestCount = safeClamp(opts.guestPatternCount, 0, 8, 2);
    const guests = _sampleUnique(paletteRng, allPatterns.filter(p => !base.includes(p)), guestCount);
    patterns = [...base, ...guests];
  }

  // Penalización por reutilización dentro de la página: cada uso divide el
  // peso del patrón, forzando a recorrer toda la paleta antes de repetir.
  const repetitionPenalty = safeClamp(opts.repetitionPenalty, 0, 10, 2.2);
  const patternUseCount = new Map();

  // Celda "escaparate": la celda más grande de la página recibe siempre un
  // patrón vistoso (nunca se salta) => punto focal que ancla la composición.
  const showcaseEnabled = opts.showcaseEnabled !== false;
  const showcasePool = [fillPrintemps, fillParadox, fillSpiralBands, fillConcentricSquares, fillFlux];

  // Jerarquía de línea: Bordes/Strings claramente más gruesos
  const borderMultiplier = opts.borderStrokeMultiplier || 1.45;
  const borderStroke = cellStroke * borderMultiplier;

  // --- Strings de celdas poligonales ---
  // Un único campo de deformación suave y continuo para toda la página: dos
  // celdas vecinas deforman su arista común exactamente igual (sin huecos ni
  // líneas dobles). En "strings"/"template" curva los cortes como un string
  // trazado a mano; en hex/tri/voronoi solo añade un temblor leve.
  const isStringLayout = cellLayout === "strings" || cellLayout === "template";
  const pageMin = Math.min(baseRect.x1 - baseRect.x0, baseRect.y1 - baseRect.y0);
  const warpAmpMm = isStringLayout
    ? safeClamp(opts.stringWarpMm, 0, 20, pageMin * 0.04)
    : (innerOrganicBorderEnabled ? innerOrganicJitterMm : 0);
  const warpWavelengthMm = isStringLayout ? pageMin * 0.55 : 8 + innerOrganicRoundMm * 6;
  const warp = _makeWarpField(hash(seed >>> 0, 29), baseRect, warpAmpMm, warpWavelengthMm);
  const warpSegMm = isStringLayout ? 2 : 3;
  // Halo blanco opcional entre patrón y string (look Zentangle "a mano").
  // Desactivado por defecto: en un libro para colorear el canal blanco une
  // todas las bandas de la celda en una sola región abierta; sin halo cada
  // banda termina en el string y queda cerrada, lista para rellenar.
  const stringGapMm = safeClamp(opts.stringHaloMm, 0, 3, 0);
  const stringDs = [];

  // 2) Dibujar cada celda
  // Anti-repetición GLOBAL: se conserva entre celdas (no solo entre capas) para
  // que celdas vecinas no caigan en el mismo tangle => páginas más variadas.
  let lastFn = null;
  let processedCells = 0;

  // Índice de la celda más grande (candidata a escaparate)
  let showcaseIdx = -1;
  if (showcaseEnabled && cells.length >= 6) {
    let bestArea = 0;
    for (let i = 0; i < cells.length; i++) {
      const bb = cells[i].bbox;
      const a = (bb.x1 - bb.x0) * (bb.y1 - bb.y0);
      if (a > bestArea) { bestArea = a; showcaseIdx = i; }
    }
  }
  for (let i = 0; i < cells.length; i++) {
    // Yield every 3 cells to keep UI responsive
    if (i > 0 && ++processedCells % 3 === 0) {
      await yieldToBrowser();
    }
    const cell = cells[i];
    // Esquema 2: cada celda tiene su propio flujo (hash del seed y del índice), así
    // que un patrón que gaste más o menos llamadas no reordena las celdas siguientes.
    // Esquema 1: un flujo compartido por toda la página (libros anteriores).
    const crng = createRNG(hash(seed >>> 0, 0xce11 + i));

    const rot = _pickRotation(crng, rotatePatterns, rotationSet);
    const margin = innerMarginMm + (rot !== 0 ? extraMarginWhenRotatedMm : 0);

    // Celdas poligonales: el contorno real (recortado a la página, densificado
    // y deformado por el campo global) es a la vez el string visible y el clip,
    // así el patrón nunca cruza la línea que lo encierra.
    let cellPoly = null;
    let cellBBox = cell.bbox;
    if (cell.kind !== "rect") {
      const clippedPoly = _clipPolyToRect(cell.poly, baseRect);
      if (!clippedPoly || clippedPoly.length < 3 || Math.abs(_polyArea(clippedPoly)) < 4) continue;
      cellPoly = warp ? _densifyPoly(clippedPoly, warpSegMm).map(warp) : clippedPoly;
      cellBBox = _bboxOfPoly(cellPoly);
    }

    // Aire editorial: en rects el whiteSpace es el canal entre cajas; en
    // polígonos el aire lo pone el halo blanco del string (ver más abajo).
    const box = _shrinkRect(cellBBox, margin + (cellPoly ? 0 : Math.max(0, whiteSpaceMm)));
    if (!_isValidRect(box)) continue;

    const w = box.x1 - box.x0;
    const h = box.y1 - box.y0;
    const minDim = Math.min(w, h);

    // --- Grafitado (Graphite Shading) ---
    // Desactivado por defecto: la sombra texturada añade gris bajo cada borde
    // y al imprimir en KDP deja halos grises. Opcional para look "premium".
    const shadowId = `${renderPrefix}shadow_${i}`;
    const clipId = `${renderPrefix}clip_${i}`;
    let clipD = "";
    const shadowOn = opts.cellShadowEnabled === true && !cellPoly;
    const shadowAttr = shadowOn ? ` filter="url(#${shadowId})"` : "";
    if (shadowOn) {
      pushDef(`
        <filter id="${shadowId}" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.2" result="blur" />
          <feOffset in="blur" dx="0.6" dy="0.6" result="offsetBlur" />
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" result="grain" />
          <feComposite in="offsetBlur" in2="grain" operator="arithmetic" k1="0.4" k2="0.6" k3="0" k4="0" result="texturedShadow" />
          <feComponentTransfer in="texturedShadow" result="finalShadow">
            <feFuncA type="linear" slope="0.35" />
          </feComponentTransfer>
          <feComposite in="SourceGraphic" in2="finalShadow" operator="over" />
        </filter>
      `);
    }

    if (cell.kind === "rect") {
      if (organicBorder) {
        // Clip orgánico real (rect): opcional
        const cornerR = Math.min(3.2, Math.max(1.4, minDim * 0.10));
        const bulge = Math.min(2.4, Math.max(0.7, minDim * 0.06));
        const lumps = (minDim < 22) ? 1 : (crng() < 0.55 ? 2 : 1);
        clipD = _organicRectD(crng, box, { cornerR, bulge, lumps });
      } else {
        clipD = _rectPathD(box);
      }

      // Borde visible + Sombra
      const borderD = clipD;
      doc.body.push(`<path d="${borderD}" fill="none" stroke="#000" stroke-width="${_fmt(borderStroke)}" stroke-linecap="round" stroke-linejoin="round"${shadowAttr}/>`);
    } else {
      // Polígono: las aristas compartidas son idénticas en ambas celdas, de
      // modo que el string se dibuja una sola vez al final (con halo), sin
      // líneas dobles ni cuñas negras en las uniones.
      clipD = _polyPathD(cellPoly, true);
      stringDs.push(clipD);
    }

    // Clip defs
    pushDef(`<clipPath id="${clipId}"><path d="${clipD}"/></clipPath>`);

    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;

    // Foco de la celda (centro del mayor círculo inscrito): los motivos
    // radiales se anclan aquí y no al centro del bbox, que en triángulos o
    // celdas irregulares cae junto a un borde.
    const focusPage = cellPoly
      ? _polyFocus(cellPoly, cellBBox)
      : { x: cx, y: cy, r: minDim / 2 };

    // --- Capas / densidad ---
    const distToCenter = Math.sqrt(Math.pow(cx - (baseRect.x0 + baseRect.x1) / 2, 2) + Math.pow(cy - (baseRect.y0 + baseRect.y1) / 2, 2));
    const maxDist = Math.sqrt(Math.pow(baseRect.x1 - baseRect.x0, 2) + Math.pow(baseRect.y1 - baseRect.y0, 2)) / 2;
    const centerFactor = 1 - Math.min(1, distToCenter / maxDist); // 1 en el centro, 0 lejos
    // Punto focal: el centro respira menos (más patrón) y los bordes más aire.
    // focalBias < 1 en el centro, > 1 en el borde. focalStrength=0 => 1 (uniforme).
    const focalBias = 1 + focalStrength * (0.5 - centerFactor);

    const simpleCellProb = (opts.focusMode ? 0.15 : 0.05); // Much lower prob of being 'simple'
    const isSimpleCell = crng() < simpleCellProb;

    let layers;
    if (isSimpleCell) {
      // Even simple cells get at least one layer to avoid blanks
      layers = 1; 
    } else if (layersPerCell === "auto") {
      // Capping layers to 2 mostly. Too many layers creates a scribble effect.
      // Zentangle auténtico: un solo tangle por celda. Apilar dos rellenos de
      // líneas crea una trama cruzada (crosshatch) que entinta la celda y la
      // vuelve inviable para colorear, así que en modo auto usamos 1 capa.
      layers = 1;
    } else {
      layers = Math.max(1, Math.min(3, Number(layersPerCell)));
    }
    // Only cap if not explicitly requested by preset
    if (opts.layersPerCell === undefined || opts.layersPerCell === "auto") {
      layers = Math.min(layers, Math.max(1, Number(maxPatternPassesPerCell)));
    }

    const patternsGroup = [];
    // Track last 3 patterns for better anti-repetition
    const last3Fns = lastFn ? (Array.isArray(lastFn) ? lastFn : [lastFn]) : [];

    const isShowcaseCell = (i === showcaseIdx) && minDim >= 22;

    for (let L = 0; L < layers; L++) {
      // Skip probabilístico modulado por densidad de página y punto focal.
      // La celda escaparate nunca se salta: es el ancla visual de la página.
      const effSkip = Math.min(0.65, Math.max(0, patternSkipProb * airBias * focalBias));
      if (crng() < effSkip && minDim < 35 && !(isShowcaseCell && L === 0)) continue;

      // Smart Selection Strategy + Anti-Repetition
      let available = patterns.filter(p => !last3Fns.includes(p));
      if (available.length === 0) available = [...patterns];

      if (isShowcaseCell && L === 0) {
        // Patrón vistoso para la celda dominante de la página. En celdas muy
        // alargadas se evitan los motivos radiales (flor/espirales): quedarían
        // como un medallón pequeño perdido en el centro de la banda. Paradox
        // tampoco: en una banda estrecha se deshace en un abanico de líneas
        // sueltas que se lee como un garabato.
        const aspect = Math.max(w, h) / Math.max(1e-6, minDim);
        const pool = (aspect > 1.7)
          ? showcasePool.filter(p => p !== fillFlux && p !== fillPrintemps && p !== fillParadox)
          : showcasePool;
        const fresh = pool.filter(p => !(patternUseCount.get(p) > 0));
        available = fresh.length ? fresh : pool;
      } else if (cellPoly && Math.PI * focusPage.r * focusPage.r < 0.33 * Math.abs(_polyArea(cellPoly))) {
        // Celda alargada o irregular: una roseta única (flux) cubriría menos de
        // un tercio y quedaría flotando en un mar blanco.
        const spread = available.filter((p) => p !== fillFlux);
        if (spread.length) available = spread;
      }
      // En celdas poligonales se evitan las rejillas que solo cierran contra bordes rectos.
      if (cellPoly) {
        const polyOk = available.filter((p) => !RECT_ONLY.has(p));
        if (polyOk.length) available = polyOk;
      }
      if (minDim < 13 && !(isShowcaseCell && L === 0)) {
        const smallSafe = [fillStripesSmooth, fillCrosses, fillConcentricSquares, fillParadox, fillTipple, fillWaves];
        const smallAvail = smallSafe.filter(p => !last3Fns.includes(p));
        available = smallAvail.length ? smallAvail : smallSafe;
      }

      // Peso base (patternWeights del preset) dividido por los usos previos en
      // esta página: recorre toda la paleta antes de volver a repetir un tangle.
      const fn = _weightedPick(crng, available, (p) => {
        const w = patternWeights ? (patternWeights[p.name] ?? 1) : 1;
        return w / (1 + (patternUseCount.get(p) || 0) * repetitionPenalty);
      });
      patternUseCount.set(fn, (patternUseCount.get(fn) || 0) + 1);

      last3Fns.push(fn);
      if (last3Fns.length > 3) last3Fns.shift();
      lastFn = last3Fns; // Store back in outer scope for next cell

      // Escalado dinámico: las celdas grandes ensanchan el espaciado para no
      // acumular cientos de repeticiones (que leen como un campo oscuro).
      // Celdas pequeñas ~1.0; celdas grandes hasta ~1.8x de aire.
      let stepScale = Math.max(0.95, Math.min(2.2, minDim / 28));
      // Densidad por página (airBias) + punto focal (centro más denso, borde más aire)
      stepScale = Math.max(0.7, Math.min(2.0, stepScale * airBias * focalBias));
      
      // Solo la familia densa adelgaza el trazo. focusMode también lo hacía y
      // las plantillas quedaban en 0.25 mm: líneas que en imprenta se leen
      // grises y que un marcador tapa.
      const strokeScale = familyKey === "dense" ? 0.8 : 1.0;

      // El trazo crece más suave que el espaciado para no engrosar de más
      const strokeStep = Math.min(stepScale, 1.25);
      const cellCfg = {
        ...cfg,
        minGapMm: Math.max(1.1, cfg.minGapMm * stepScale),
        patternStrokeMm: Math.max(0.25, cfg.patternStrokeMm * strokeStep * strokeScale)
      };

      // Jitter de rotación perceptible para un look "hecho a mano" (solo al rotar).
      // Consumimos el rng siempre para no descuadrar la secuencia determinista.
      const jr = (crng() - 0.5) * 2 * rotationJitterDeg;
      // Las rejillas (triángulos, Cadent, Printemps) no se giran 45° ni se tiemblan: cortan el borde de la
      // celda con una fase cualquiera y dejan astillas de menos de 3 mm² (hasta 28
      // por celda en el auditor, 0 sin giro). Quedan a 0° o 90°.
      const aligned = AXIS_ALIGNED.has(fn);
      const jitter = rotatePatterns && !aligned ? jr : 0;
      const totalRot = aligned ? Math.floor(rot / 90) * 90 : rot + jitter;

      // El patrón se genera sobre el bbox que, tras aplicar la rotación, cubre
      // la celda completa (el clip recorta el sobrante). Sin esta expansión,
      // las celdas alargadas rotadas quedaban con las esquinas en blanco.
      let genBox = box;
      if (totalRot !== 0) {
        const rad = (totalRot * Math.PI) / 180;
        const cA = Math.abs(Math.cos(rad));
        const sA = Math.abs(Math.sin(rad));
        const hw = (cA * w + sA * h) / 2;
        const hh = (sA * w + cA * h) / 2;
        genBox = { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh };
      }

      // El patrón se rota alrededor de (cx, cy): el foco se lleva al espacio
      // del patrón con la rotación inversa para que caiga en su sitio.
      const fr = (-totalRot * Math.PI) / 180;
      const fdx = focusPage.x - cx, fdy = focusPage.y - cy;
      cellCfg.focus = {
        x: cx + fdx * Math.cos(fr) - fdy * Math.sin(fr),
        y: cy + fdx * Math.sin(fr) + fdy * Math.cos(fr),
        r: focusPage.r,
      };

      // Celda poligonal: los motivos sueltos (rollos, lunas) van enteros o no van.
      if (cellPoly) cellCfg.inCell = inCellTest(cellPoly, totalRot, cx, cy);

      let d = fn(crng, genBox, cellCfg);
      // Un patrón puede no caber con su espaciado (devuelve vacío): la celda
      // quedaba en blanco. Se prueban otros de la paleta con un rng aparte
      // para no alterar la secuencia del resto de la página.
      if (!d) {
        const frng = createRNG(hash(seed >>> 0, 101 + i * 7 + L));
        const rest = patterns.filter((p) => p !== fn);
        for (let t = 0; t < rest.length && !d; t++) {
          const alt = rest.splice(Math.floor(frng() * rest.length), 1)[0];
          try { d = alt(frng, genBox, cellCfg); } catch (e) { d = null; }
        }
      }

      // Meta-Patterns: Círculos invocan stippling en los huecos. Solo si se pide
      // (stipplingEnabled): en un libro para colorear los puntos estorban.
      // El rng se consume igual para no alterar la secuencia determinista.
      const wantStipple = crng() < 0.30;
      if (opts.stipplingEnabled === true && fn === fillCircles && wantStipple && minDim > 20) {
        const stipD = fillStippling(crng, genBox, cellCfg, true);
        if (stipD) d += " " + stipD;
      }

      if (!d) continue;

      const canCover = enableDrawBehind && (L > 0) && (allowDrawBehindOnLayer2 || L === 1);
      const coverP1 = Math.min(drawBehindProbability, (minDim >= 26 ? 0.30 : 0.22));
      const coverP2 = Math.min(drawBehindProbability, (minDim >= 30 ? 0.46 : 0.34));
      const doCover = canCover && (crng() < (L === 1 ? coverP1 : coverP2));
      const fill = doCover ? "#fff" : "none";

      patternsGroup.push(
        `<path d="${d}"
          fill="${fill}"
          stroke="#000" stroke-width="${_fmt(cellCfg.patternStrokeMm)}"
          stroke-linecap="round" stroke-linejoin="round"
          transform="rotate(${_fmt(totalRot)} ${_fmt(cx)} ${_fmt(cy)})"
        />`
      );
    }
    
    if (patternsGroup.length) {
      doc.body.push(`<g clip-path="url(#${clipId})">${patternsGroup.join("")}</g>`);
    }
  }

  // 6) Flow Lines (continuidad global). Desactivadas por defecto: en un libro
  // para colorear estas líneas grises punteadas parecen manchas de impresión
  // sobre el espacio blanco. Solo se dibujan si se piden explícitamente.
  if (opts.flowLinesEnabled === true) {
    const flowCount = rInt(rng, 1, 3);
    for (let i = 0; i < flowCount; i++) {
      // Uses sketchy too? maybe not for flow lines, or yes?
      // Let's use clean for flow lines grid.
      const b = new PathBuilder({ sketchy: 0, rng });
      const xStart = baseRect.x0 + rng() * (baseRect.x1 - baseRect.x0);
      const yStart = baseRect.y0 + rng() * (baseRect.y1 - baseRect.y0);
      b.moveTo(xStart, yStart);

      const cp1x = baseRect.x0 + rng() * (baseRect.x1 - baseRect.x0);
      const cp1y = baseRect.y0 + rng() * (baseRect.y1 - baseRect.y0);
      const cp2x = baseRect.x0 + rng() * (baseRect.x1 - baseRect.x0);
      const cp2y = baseRect.y0 + rng() * (baseRect.y1 - baseRect.y0);
      const xEnd = baseRect.x0 + rng() * (baseRect.x1 - baseRect.x0);
      const yEnd = baseRect.y0 + rng() * (baseRect.y1 - baseRect.y0);

      b.cubicTo(cp1x, cp1y, cp2x, cp2y, xEnd, yEnd);
      doc.body.push(`<path d="${b.d}" fill="none" stroke="#000" stroke-width="${_fmt(borderStroke * 0.45)}" stroke-opacity="0.30" stroke-dasharray="3,3" pointer-events="none" />`);
    }
  }

  // 7) Strings de las celdas poligonales, una sola vez y encima de los
  // patrones (con halo blanco debajo solo si se pidió stringHaloMm).
  if (stringDs.length) {
    const all = stringDs.join(" ");
    if (stringGapMm > 0) {
      doc.body.push(`<path d="${all}" fill="none" stroke="#fff" stroke-width="${_fmt(borderStroke + 2 * stringGapMm)}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    doc.body.push(`<path d="${all}" fill="none" stroke="#000" stroke-width="${_fmt(borderStroke)}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }

  // Fallback defs injection
  if (!useDocDefs && localDefs.length) {
    doc.body.unshift(`<defs>${localDefs.join("")}</defs>`);
  }

  // Draw Safe Zone Guide Overlay last (on top)
  if (showSafeZone) {
    doc.body.push(`<use href="#${renderPrefix}safeZone" />`);
  }
}

/* =========================
   Layout generators
   ========================= */

function _makeCells(rng, baseRect, cfg) {
  const { cellLayout, cellCount, minCellSizeMm, hexRadiusMm, triSideMm } = cfg;

  if (cellLayout === "hex") return _makeHexCells(baseRect, Math.max(6, hexRadiusMm));
  if (cellLayout === "tri") return _makeTriCells(baseRect, Math.max(10, triSideMm));
  if (cellLayout === "voronoi") return _makeVoronoiCells(rng, baseRect, Math.max(10, cellCount));
  // cellCount/8 dejaba los presets de strings (cellCount ~18) en 2 celdas.
  if (cellLayout === "strings") return _makeStringCells(rng, baseRect, Math.max(3, Math.round(cellCount / 2.5)));

  // Estrella subdividida como string (ornaments.js).
  if (cellLayout === "star") {
    return starCells(rng, baseRect, Math.max(6, cellCount), _clipPolyToRect).map((poly) => ({ kind: "poly", bbox: _bboxOfPoly(poly), poly }));
  }

  if (cellLayout === "template") {
    const names = Object.keys(LAYOUT_TEMPLATES);
    const tName = LAYOUT_TEMPLATES[cfg.templateName] ? cfg.templateName : names[rInt(rng, 0, names.length - 1)];
    const polys = getTemplateCells(tName, baseRect, rng).map((c) => c.poly);
    // La plantilla da el string principal (2-9 regiones enormes); cada región
    // grande se parte con cortes secundarios, como en un zentangle real. Una
    // región de media página con un solo tangle quedaba como un mar de rayas.
    const target = Math.max(polys.length, Math.round(safeClamp(cfg.templateCellCount, 2, 40, 10)));
    // cutJitter: abanico (rad) del ángulo de los cortes secundarios; 0 = siempre
    // transversales al eje largo (horizontales o verticales): líneas rectas y
    // un solo criterio de dirección.
    return _subdivideLargest(rng, polys, target, baseRect, safeClamp(cfg.cutJitter, 0, 1.2, 1.2)).map((poly) => ({ kind: "poly", bbox: _bboxOfPoly(poly), poly }));
  }

  // default
  const rects = _splitRectangles(rng, baseRect, Math.max(1, cellCount), Math.max(6, minCellSizeMm));
  return rects.map((r) => ({ kind: "rect", bbox: r, poly: null }));
}

// Parte la región de mayor área con una recta que pasa cerca de su centro,
// transversal a su eje largo, hasta llegar a `target` regiones. Solo acepta
// cortes que crucen el contorno exactamente dos veces (en una región cóncava,
// un corte con más cruces dejaría un puente de grosor cero) y que no dejen
// astillas: cada mitad debe admitir un círculo de radio >= minR.
function _subdivideLargest(rng, polys, target, rect, jitter = 1.2) {
  const out = polys.filter((p) => p.length >= 3 && Math.abs(_polyArea(p)) > 4);
  const pageMin = Math.min(rect.x1 - rect.x0, rect.y1 - rect.y0);
  const minR = Math.max(9, pageMin * 0.07);
  const crossings = (poly, c, nx, ny) => {
    let n = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const sa = (a.x - c.x) * nx + (a.y - c.y) * ny, sb = (b.x - c.x) * nx + (b.y - c.y) * ny;
      if ((sa < 0) !== (sb < 0)) n++;
    }
    return n;
  };
  const tooBig = new Set();
  let guard = 0;
  while (out.length < target && guard++ < target * 4) {
    let idx = -1, best = 0;
    out.forEach((p, k) => { const a = Math.abs(_polyArea(p)); if (!tooBig.has(p) && a > best) { best = a; idx = k; } });
    if (idx < 0) break;
    const poly = out[idx];
    const bb = _bboxOfPoly(poly);
    const f = _polyFocus(poly, bb);
    if (f.r < minR * 2) { tooBig.add(poly); continue; }
    // Eje largo de la región: el corte va transversal a él (±35°).
    const across = (bb.x1 - bb.x0) > (bb.y1 - bb.y0) ? Math.PI / 2 : 0;
    let done = false;
    for (let t = 0; t < 10 && !done; t++) {
      const ang = across + (rng() - 0.5) * jitter;
      const c = { x: f.x + (rng() - 0.5) * f.r * 0.6, y: f.y + (rng() - 0.5) * f.r * 0.6 };
      const nx = Math.cos(ang), ny = Math.sin(ang); // normal de la recta de corte
      if (crossings(poly, c, nx, ny) !== 2) continue;
      const p = { x: c.x - nx, y: c.y - ny }, q = { x: c.x + nx, y: c.y + ny };
      const A = _clipPolyHalfPlane(poly, p, q), B = _clipPolyHalfPlane(poly, q, p);
      if (A.length < 3 || B.length < 3) continue;
      if (_polyFocus(A, _bboxOfPoly(A)).r < minR || _polyFocus(B, _bboxOfPoly(B)).r < minR) continue;
      out.splice(idx, 1, A, B);
      done = true;
    }
    if (!done) tooBig.add(poly);
  }
  return out;
}

function _makeVoronoiCells(rng, rect, count) {
  // Use a slightly tight radius for better distribution
  const radius = Math.sqrt(((rect.x1 - rect.x0) * (rect.y1 - rect.y0)) / count) * 0.95;
  const points = _poissonDiscSampling(rng, rect, radius);

  // Check if d3.Delaunay is available (usually globally in index.html)
  if (typeof d3 !== "undefined" && d3.Delaunay) {
    try {
      const delaunay = d3.Delaunay.from(points.map(p => [p.x, p.y]));
      const voronoi = delaunay.voronoi([rect.x0, rect.y0, rect.x1, rect.y1]);
      const cells = [];
      for (let i = 0; i < points.length; i++) {
        const polyCoords = voronoi.cellPolygon(i);
        if (polyCoords) {
          const poly = polyCoords.map(p => ({ x: p[0], y: p[1] }));
          cells.push({ kind: "poly", bbox: _bboxOfPoly(poly), poly });
        }
      }
      return cells;
    } catch (e) {
      console.warn("Voronoi error, falling back to native simple Voronoi:", e);
    }
  }

  // Fallback: Native simple Voronoi (deterministic half-plane clipping)
  return _simpleVoronoi(points, rect);
}

function _clipPolyHalfPlane(poly, p, q) {
  const mx = (p.x + q.x) / 2;
  const my = (p.y + q.y) / 2;
  const dx = q.x - p.x;
  const dy = q.y - p.y;

  const isInside = (pt) => (pt.x - mx) * dx + (pt.y - my) * dy < 0;

  const intersect = (a, b) => {
    const num = (mx - a.x) * dx + (my - a.y) * dy;
    const den = (b.x - a.x) * dx + (b.y - a.y) * dy;
    if (Math.abs(den) < 1e-9) return a;
    const t = num / den;
    return {
      x: a.x + t * (b.x - a.x),
      y: a.y + t * (b.y - a.y)
    };
  };

  const outputList = [];
  if (poly.length === 0) return outputList;

  let s = poly[poly.length - 1];
  for (let i = 0; i < poly.length; i++) {
    const e = poly[i];
    if (isInside(e)) {
      if (!isInside(s)) {
        outputList.push(intersect(s, e));
      }
      outputList.push(e);
    } else if (isInside(s)) {
      outputList.push(intersect(s, e));
    }
    s = e;
  }
  return outputList;
}

function _simpleVoronoi(points, rect) {
  const cells = [];
  const basePoly = [
    { x: rect.x0, y: rect.y0 },
    { x: rect.x1, y: rect.y0 },
    { x: rect.x1, y: rect.y1 },
    { x: rect.x0, y: rect.y1 }
  ];

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    let poly = [...basePoly];
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue;
      const q = points[j];
      poly = _clipPolyHalfPlane(poly, p, q);
      if (poly.length < 3) break;
    }
    if (poly.length >= 3) {
      cells.push({ kind: "poly", bbox: _bboxOfPoly(poly), poly });
    }
  }
  return cells;
}

function _makeStringCells(rng, rect, count) {
  // Mezclamos lógica recursiva con radial para evitar bandas horizontales
  const useRadial = rng() < 0.45;
  let polygons;

  if (useRadial) {
    // Escalar radial directamente con count para cumplir la solicitud
    polygons = _radialSplit(rng, rect, Math.max(3, count));
  } else {
    // Dynamic depth based on count
    const depth = Math.max(1, Math.ceil(Math.log2(count)));
    polygons = _recursiveBezierSplit(rng, rect, depth);
  }

  // La curvatura del string la aplica después el campo de deformación global
  // (compartido por todas las celdas): deformar cada celda por separado abría
  // huecos entre vecinas.
  return polygons.map(poly => ({ kind: "poly", bbox: _bboxOfPoly(poly), poly }));
}

function _radialSplit(rng, rect, rays) {
  const cx = (rect.x0 + rect.x1) / 2 + (rng() - 0.5) * (rect.x1 - rect.x0) * 0.2;
  const cy = (rect.y0 + rect.y1) / 2 + (rng() - 0.5) * (rect.y1 - rect.y0) * 0.2;
  const res = [];
  const angles = [];
  for (let i = 0; i < rays; i++) {
    angles.push((i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.4);
  }
  angles.sort((a, b) => a - b);

  const rMax = Math.max(rect.x1 - rect.x0, rect.y1 - rect.y0) * 1.5;

  for (let i = 0; i < rays; i++) {
    const a1 = angles[i];
    const a2 = angles[(i + 1) % rays];

    const p1 = { x: cx + Math.cos(a1) * rMax, y: cy + Math.sin(a1) * rMax };
    const p2 = { x: cx + Math.cos(a2) * rMax, y: cy + Math.sin(a2) * rMax };

    const triangle = [{ x: cx, y: cy }, p1, p2];
    // Clip el triángulo gigante al rect de la página
    const clipped = _clipPolyToRect(triangle, rect);
    if (clipped && clipped.length >= 3) {
      res.push(_subdividePoly(clipped));
    }
  }
  return res;
}

function _recursiveBezierSplit(rng, rect, depth) {
  const w = rect.x1 - rect.x0;
  const h = rect.y1 - rect.y0;
  const minSplitSize = 10.0;

  if (depth <= 0 || (w < minSplitSize * 2.2 && h < minSplitSize * 2.2)) {
    const p = [
      { x: rect.x0, y: rect.y0 },
      { x: rect.x1, y: rect.y0 },
      { x: rect.x1, y: rect.y1 },
      { x: rect.x0, y: rect.y1 }
    ];
    return [_subdividePoly(p)];
  }

  // Composición Dinámica: Romper las bandas puramente horizontales
  const aspect = w / h;
  let splitHoriz;
  if (aspect > 2.0) splitHoriz = false; // Forzar vertical si es muy ancho
  else if (aspect < 0.5) splitHoriz = true; // Forzar horizontal si es muy alto
  else splitHoriz = rng() < 0.45; // Ligero sesgo hacia vertical para romper la inercia

  // El punto de corte 't' ahora es más variable
  const t = rFloat(rng, 0.35, 0.65);

  if (splitHoriz) {
    const y = rect.y0 + h * t;
    return [..._recursiveBezierSplit(rng, { ...rect, y1: y }, depth - 1),
    ..._recursiveBezierSplit(rng, { ...rect, y0: y }, depth - 1)];
  } else {
    const x = rect.x0 + w * t;
    return [..._recursiveBezierSplit(rng, { ...rect, x1: x }, depth - 1),
    ..._recursiveBezierSplit(rng, { ...rect, x0: x }, depth - 1)];
  }
}

function _subdividePoly(poly) {
  const res = [];
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    res.push(p1);
    res.push({ x: (p1.x + p2.x) * 0.5, y: (p1.y + p2.y) * 0.5 });
  }
  return res;
}

function _poissonDiscSampling(rng, rect, radius) {
  const points = [];
  const active = [];
  const k = 30; // intentos
  const w = rect.x1 - rect.x0;
  const h = rect.y1 - rect.y0;

  // Primer punto
  const p0 = { x: rect.x0 + rng() * w, y: rect.y0 + rng() * h };
  points.push(p0);
  active.push(p0);

  while (active.length > 0) {
    const idx = Math.floor(rng() * active.length);
    const p = active[idx];
    let found = false;

    for (let i = 0; i < k; i++) {
      const a = rng() * Math.PI * 2;
      const r = radius * (1 + rng());
      const next = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };

      if (next.x >= rect.x0 && next.x <= rect.x1 && next.y >= rect.y0 && next.y <= rect.y1) {
        let tooClose = false;
        for (const op of points) {
          if (Math.hypot(next.x - op.x, next.y - op.y) < radius) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          points.push(next);
          active.push(next);
          found = true;
          break;
        }
      }
    }
    if (!found) active.splice(idx, 1);
  }
  return points;
}

function _makeHexCells(baseRect, R) {
  // Flat-top hexagons
  const w = baseRect.x1 - baseRect.x0;
  const h = baseRect.y1 - baseRect.y0;

  const dx = R * 3 / 2;
  const dy = Math.sqrt(3) * R;

  const cells = [];
  const cols = Math.ceil(w / dx) + 2;
  const rows = Math.ceil(h / dy) + 2;

  for (let row = -1; row < rows; row++) {
    for (let col = -1; col < cols; col++) {
      const cx = baseRect.x0 + col * dx;
      const cy = baseRect.y0 + row * dy + (col % 2 ? dy / 2 : 0);

      const poly = _hexPoints(cx, cy, R);
      const bbox = _bboxOfPoly(poly);
      // quick reject if far outside
      if (bbox.x1 < baseRect.x0 - R || bbox.x0 > baseRect.x1 + R || bbox.y1 < baseRect.y0 - R || bbox.y0 > baseRect.y1 + R) continue;
      cells.push({ kind: "poly", bbox, poly });
    }
  }
  return cells;
}

function _hexPoints(cx, cy, R) {
  // flat-top: angles 0,60,... but rotated 30 gives pointy-top. We want flat-top.
  const pts = [];
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k;
    pts.push({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
  }
  return pts;
}

function _makeTriCells(baseRect, side) {
  // Equilateral triangle grid (two orientations)
  const w = baseRect.x1 - baseRect.x0;
  const h = baseRect.y1 - baseRect.y0;
  const triH = Math.sqrt(3) * side / 2;

  const cols = Math.ceil(w / side) + 2;
  const rows = Math.ceil(h / triH) + 2;

  const cells = [];
  for (let r = -1; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      const x = baseRect.x0 + c * side;
      const y = baseRect.y0 + r * triH;

      // Up triangle
      const up = [
        { x: x, y: y + triH },
        { x: x + side / 2, y: y },
        { x: x + side, y: y + triH },
      ];
      let bbox = _bboxOfPoly(up);
      if (!(bbox.x1 < baseRect.x0 - side || bbox.x0 > baseRect.x1 + side || bbox.y1 < baseRect.y0 - triH || bbox.y0 > baseRect.y1 + triH)) {
        cells.push({ kind: "poly", bbox, poly: up });
      }

      // Down triangle: ocupa el hueco entre este "up" y el siguiente. Antes
      // compartía base con el "up" y se solapaban (rombos en vez de teselado).
      const dn = [
        { x: x + side / 2, y: y },
        { x: x + side * 1.5, y: y },
        { x: x + side, y: y + triH },
      ];
      bbox = _bboxOfPoly(dn);
      if (!(bbox.x1 < baseRect.x0 - side || bbox.x0 > baseRect.x1 + side || bbox.y1 < baseRect.y0 - triH || bbox.y0 > baseRect.y1 + triH)) {
        cells.push({ kind: "poly", bbox, poly: dn });
      }
    }
  }
  return cells;
}

/* =========================
   Helpers: geometry & organic
   ========================= */

// Selección ponderada: respeta pesos por nombre de función (patternWeights).
// Si los pesos suman 0, cae a una selección uniforme.
// Muestreo sin reemplazo (Fisher-Yates parcial): n elementos únicos de arr.
function _sampleUnique(rng, arr, n) {
  const pool = [...arr];
  const count = Math.min(Math.max(0, n), pool.length);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function _weightedPick(rng, arr, weightFn) {
  if (!arr || arr.length === 0) return null;
  let total = 0;
  for (const a of arr) total += Math.max(0, weightFn(a) || 0);
  if (total <= 0) return pick(rng, arr);
  let v = rng() * total;
  for (const a of arr) {
    v -= Math.max(0, weightFn(a) || 0);
    if (v <= 0) return a;
  }
  return arr[arr.length - 1];
}

function _pickRotation(rng, rotatePatterns, rotationSet) {
  if (!rotatePatterns) return 0;
  if (rotationSet === "classic") return (rng() < 0.5) ? 0 : 90;
  if (rotationSet === "free15") return rInt(rng, 0, 3) * 15;
  const set = [0, 45, 90, 135];
  return set[rInt(rng, 0, set.length - 1)];
}

function _addRectToBuilder(b, r) {
  b.moveTo(r.x0, r.y0).lineTo(r.x1, r.y0).lineTo(r.x1, r.y1).lineTo(r.x0, r.y1).close();
}
function _shrinkRect(r, m) {
  return { x0: r.x0 + m, y0: r.y0 + m, x1: r.x1 - m, y1: r.y1 - m };
}
function _isValidRect(r) {
  return (r.x1 > r.x0 + 0.25) && (r.y1 > r.y0 + 0.25);
}
function _fmt(n) { return (Math.round(Number(n) * 1000) / 1000).toString(); }

function _rectPathD(r) {
  return `M ${_fmt(r.x0)} ${_fmt(r.y0)} L ${_fmt(r.x1)} ${_fmt(r.y0)} L ${_fmt(r.x1)} ${_fmt(r.y1)} L ${_fmt(r.x0)} ${_fmt(r.y1)} Z`;
}

function _bboxOfPoly(poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of poly) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
}

function _polyPathD(poly, closed) {
  if (!poly || poly.length === 0) return "";
  let d = `M ${_fmt(poly[0].x)} ${_fmt(poly[0].y)}`;
  for (let i = 1; i < poly.length; i++) d += ` L ${_fmt(poly[i].x)} ${_fmt(poly[i].y)}`;
  if (closed) d += " Z";
  return d;
}

// Sutherland–Hodgman: clip polygon to axis-aligned rect
function _clipPolyToRect(poly, rect) {
  let out = poly;
  out = _clipPoly(out, (p) => p.x >= rect.x0, (a, b) => _intersectX(a, b, rect.x0));
  out = _clipPoly(out, (p) => p.x <= rect.x1, (a, b) => _intersectX(a, b, rect.x1));
  out = _clipPoly(out, (p) => p.y >= rect.y0, (a, b) => _intersectY(a, b, rect.y0));
  out = _clipPoly(out, (p) => p.y <= rect.y1, (a, b) => _intersectY(a, b, rect.y1));
  return out;
}

function _clipPoly(subject, insideFn, intersectFn) {
  if (!subject || subject.length === 0) return [];
  const output = [];
  for (let i = 0; i < subject.length; i++) {
    const curr = subject[i];
    const prev = subject[(i - 1 + subject.length) % subject.length];
    const currIn = insideFn(curr);
    const prevIn = insideFn(prev);

    if (currIn) {
      if (!prevIn) output.push(intersectFn(prev, curr));
      output.push(curr);
    } else if (prevIn) {
      output.push(intersectFn(prev, curr));
    }
  }
  return output;
}

function _intersectX(a, b, x) {
  const dx = b.x - a.x;
  if (Math.abs(dx) < 1e-9) return { x, y: a.y };
  const t = (x - a.x) / dx;
  return { x, y: a.y + (b.y - a.y) * t };
}
function _intersectY(a, b, y) {
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1e-9) return { x: a.x, y };
  const t = (y - a.y) / dy;
  return { x: a.x + (b.x - a.x) * t, y };
}

// Campo de deformación global, suave y continuo (suma de 3 ondas planas).
// Se atenúa a cero junto al marco de la página para que los strings que
// llegan al borde no se separen de él. Devuelve null si la amplitud es 0.
function _makeWarpField(seed, rect, ampMm, wavelengthMm) {
  if (!(ampMm > 0) || !(wavelengthMm > 0)) return null;
  const r = createRNG(seed >>> 0);
  const waves = [];
  let wSum = 0;
  for (let i = 0; i < 3; i++) {
    const a = r() * Math.PI * 2;
    const k = (Math.PI * 2) / (wavelengthMm * (0.75 + r() * 0.6));
    const w = 0.5 + r() * 0.5;
    wSum += w;
    waves.push({ kx: Math.cos(a) * k, ky: Math.sin(a) * k, px: r() * Math.PI * 2, py: r() * Math.PI * 2, w });
  }
  for (const wv of waves) wv.w /= wSum;
  const ramp = Math.max(3, ampMm * 3);
  return (p) => {
    const d = Math.min(p.x - rect.x0, rect.x1 - p.x, p.y - rect.y0, rect.y1 - p.y);
    let t = Math.max(0, Math.min(1, d / ramp));
    t = t * t * (3 - 2 * t);
    if (t <= 0) return { x: p.x, y: p.y };
    let dx = 0, dy = 0;
    for (const wv of waves) {
      dx += wv.w * Math.sin(wv.kx * p.x + wv.ky * p.y + wv.px);
      dy += wv.w * Math.sin(wv.kx * p.y - wv.ky * p.x + wv.py);
    }
    return { x: p.x + dx * ampMm * t, y: p.y + dy * ampMm * t };
  };
}

// Subdivide cada arista en tramos <= segMm. La subdivisión es simétrica, así
// que la arista compartida A→B / B→A produce los mismos puntos en ambas celdas.
function _densifyPoly(poly, segMm) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / segMm));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

function _pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function _distToPolyEdges(p, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const vx = b.x - a.x, vy = b.y - a.y;
    const l2 = vx * vx + vy * vy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0;
    const d = Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
    if (d < best) best = d;
  }
  return best;
}

// Aproxima el centro del mayor círculo inscrito (polo de inaccesibilidad)
// con dos pasadas de rejilla. Determinista: no consume rng.
function _polyFocus(poly, bbox) {
  let best = { x: (bbox.x0 + bbox.x1) / 2, y: (bbox.y0 + bbox.y1) / 2, r: 0 };
  let span = { x0: bbox.x0, y0: bbox.y0, x1: bbox.x1, y1: bbox.y1 };
  for (let pass = 0; pass < 2; pass++) {
    const N = 12;
    const sx = (span.x1 - span.x0) / N, sy = (span.y1 - span.y0) / N;
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= N; j++) {
        const p = { x: span.x0 + sx * i, y: span.y0 + sy * j };
        if (!_pointInPoly(p, poly)) continue;
        const d = _distToPolyEdges(p, poly);
        if (d > best.r) best = { x: p.x, y: p.y, r: d };
      }
    }
    span = { x0: best.x - sx, y0: best.y - sy, x1: best.x + sx, y1: best.y + sy };
  }
  if (best.r <= 0) {
    const w = bbox.x1 - bbox.x0, h = bbox.y1 - bbox.y0;
    best.r = Math.min(w, h) / 2;
  }
  return best;
}

// Organic rect (clip orgánico real)
function _organicRectD(rng, r, params) {
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const minDim = Math.min(w, h);
  const cornerR = Math.max(0.8, Math.min(params.cornerR ?? 2.2, minDim * 0.22));
  const bulge = Math.max(0.25, Math.min(params.bulge ?? 1.2, minDim * 0.18));
  const lumps = Math.max(1, Math.min(2, params.lumps ?? 1));

  const topPts = _bulgeEdge(rng, { x0: r.x0 + cornerR, x1: r.x1 - cornerR, y: r.y0 }, "x", bulge, lumps, -1);
  const rightPts = _bulgeEdge(rng, { y0: r.y0 + cornerR, y1: r.y1 - cornerR, x: r.x1 }, "y", bulge, lumps, +1);
  const botPts = _bulgeEdge(rng, { x0: r.x0 + cornerR, x1: r.x1 - cornerR, y: r.y1 }, "x", bulge, lumps, +1);
  const leftPts = _bulgeEdge(rng, { y0: r.y0 + cornerR, y1: r.y1 - cornerR, x: r.x0 }, "y", bulge, lumps, -1);

  const b = new PathBuilder({ sketchy: 0, rng });
  b.moveTo(r.x0 + cornerR, r.y0);

  _curveThroughPoints(b, topPts);
  b.quadTo(r.x1, r.y0, r.x1, r.y0 + cornerR);

  _curveThroughPoints(b, rightPts);
  b.quadTo(r.x1, r.y1, r.x1 - cornerR, r.y1);

  _curveThroughPoints(b, botPts);
  b.quadTo(r.x0, r.y1, r.x0, r.y1 - cornerR);

  _curveThroughPoints(b, leftPts);
  b.quadTo(r.x0, r.y0, r.x0 + cornerR, r.y0);

  b.close();
  return b.d;
}

function _bulgeEdge(rng, edge, axis, bulge, lumps, normalSign) {
  const pts = [];
  if (axis === "x") {
    const len = edge.x1 - edge.x0;
    const t1 = lumps === 2 ? 0.28 : 0.35;
    const t2 = lumps === 2 ? 0.72 : 0.65;
    const n1 = normalSign * rFloat(rng, bulge * 0.55, bulge);
    const n2 = normalSign * rFloat(rng, bulge * 0.45, bulge * 0.95);
    pts.push({ x: edge.x0, y: edge.y });
    pts.push({ x: edge.x0 + len * t1, y: edge.y + n1 });
    if (lumps === 2) pts.push({ x: edge.x0 + len * 0.50, y: edge.y + normalSign * rFloat(rng, bulge * 0.20, bulge * 0.55) });
    pts.push({ x: edge.x0 + len * t2, y: edge.y + n2 });
    pts.push({ x: edge.x1, y: edge.y });
  } else {
    const len = edge.y1 - edge.y0;
    const t1 = lumps === 2 ? 0.28 : 0.35;
    const t2 = lumps === 2 ? 0.72 : 0.65;
    const n1 = normalSign * rFloat(rng, bulge * 0.55, bulge);
    const n2 = normalSign * rFloat(rng, bulge * 0.45, bulge * 0.95);
    pts.push({ x: edge.x, y: edge.y0 });
    pts.push({ x: edge.x + n1, y: edge.y0 + len * t1 });
    if (lumps === 2) pts.push({ x: edge.x + normalSign * rFloat(rng, bulge * 0.20, bulge * 0.55), y: edge.y0 + len * 0.50 });
    pts.push({ x: edge.x + n2, y: edge.y0 + len * t2 });
    pts.push({ x: edge.x, y: edge.y1 });
  }
  return pts;
}

// Midpoint smoothing with safe last segment (lineTo)
function _curveThroughPoints(b, pts) {
  if (!pts || pts.length < 2) return;

  // ensure we touch the first point
  b.lineTo(pts[0].x, pts[0].y);

  for (let i = 1; i < pts.length - 1; i++) {
    const pControl = pts[i];
    const pNext = pts[i + 1];
    const midX = (pControl.x + pNext.x) / 2;
    const midY = (pControl.y + pNext.y) / 2;
    b.quadTo(pControl.x, pControl.y, midX, midY);
  }

  // final straight segment avoids end-loop/kink
  const pLast = pts[pts.length - 1];
  b.lineTo(pLast.x, pLast.y);
}

function _splitRectangles(rng, base, targetCount, minSizeMm) {
  let rects = [base];
  const area = (r) => Math.max(0, (r.x1 - r.x0) * (r.y1 - r.y0));

  for (let i = 0; i < targetCount * 2.5 && rects.length < targetCount; i++) {
    const total = rects.reduce((s, r) => s + area(r), 0);
    if (total <= 0.001) break;

    let val = rng() * total;
    let idx = 0;
    for (; idx < rects.length; idx++) {
      const a = area(rects[idx]);
      if (val <= a) break;
      val -= a;
    }
    idx = Math.min(idx, rects.length - 1);

    const r = rects[idx];
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;

    if (w < minSizeMm * 2.1 && h < minSizeMm * 2.1) continue;

    const cutVert = (w >= h) ? (rng() < 0.60) : (rng() < 0.40);

    if (cutVert && w >= minSizeMm * 2.1) {
      const cutPos = 0.5 + rFloat(rng, -0.15, 0.15);
      const x = r.x0 + w * cutPos;
      rects.splice(idx, 1, { ...r, x1: x }, { ...r, x0: x });
    } else if (!cutVert && h >= minSizeMm * 2.1) {
      const cutPos = 0.5 + rFloat(rng, -0.15, 0.15);
      const y = r.y0 + h * cutPos;
      rects.splice(idx, 1, { ...r, y1: y }, { ...r, y0: y });
    }
  }
  return rects;
}

function _polyArea(poly) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    area += (p1.x * p2.y - p2.x * p1.y);
  }
  return area / 2;
}
