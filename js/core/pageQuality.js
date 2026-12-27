// pageQuality.js
// Control de calidad de una página para colorear, sobre su raster RGBA:
//   - bad:   regiones blancas visibles (≥ 0.5 mm²) donde no cabe la punta de
//            un rotulador (~1.2 mm): área < 3 mm² o grosor máximo < 1.2 mm
//   - micro: regiones < 0.5 mm² (se leen como manchitas de tinta)
//   - ink:   % de la página en negro
// Es la misma métrica que _samples/colorability.mjs y la compuerta de
// `npm test`; aquí se usa en la app para revisar cada página del libro.

// Umbrales del veredicto. `bad` se mide por dm² de área de dibujo para que
// valga igual en 8.5×11 que en 6×9 o en una doble página: 13/dm² son ~63
// zonas en una página Letter con margen de 12.7 mm. En un libro típico marca
// 1 o 2 de cada 10 páginas (las de más astillas).
export const QUALITY_LIMITS = { badPerDm2: 13, inkPct: 25 };
// Páginas de fondo negro a propósito (tarot oscuro): la tinta no es un defecto
// hasta DARK_INK_PCT y la figura contrasta por ser más clara que el fondo.
export const DARK_INK_PCT = 80;
export const isDarkPage = (svg) => /data-dark="1"/.test(svg || "");

// rgba: { data, width, height } (como ImageData). pxPerMm: resolución.
// Con mark = true devuelve además una máscara (1 = región problemática).
export function analyzeColorability({ data, width: w, height: h }, pxPerMm, { mark = false, inner = null } = {}) {
  const N = w * h;
  const white = new Uint8Array(N);
  let ink = 0;
  for (let i = 0; i < N; i++) { if (data[i * 4] > 128) white[i] = 1; else ink++; }
  // Distancia a la tinta (chamfer 3-4); el grosor de una región es su máximo.
  const dist = new Float32Array(N);
  for (let i = 0; i < N; i++) dist[i] = white[i] ? 1e9 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; if (!dist[k]) continue;
    if (x > 0) dist[k] = Math.min(dist[k], dist[k - 1] + 3);
    if (y > 0) dist[k] = Math.min(dist[k], dist[k - w] + 3);
    if (x > 0 && y > 0) dist[k] = Math.min(dist[k], dist[k - w - 1] + 4);
    if (x < w - 1 && y > 0) dist[k] = Math.min(dist[k], dist[k - w + 1] + 4);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const k = y * w + x; if (!dist[k]) continue;
    if (x < w - 1) dist[k] = Math.min(dist[k], dist[k + 1] + 3);
    if (y < h - 1) dist[k] = Math.min(dist[k], dist[k + w] + 3);
    if (x < w - 1 && y < h - 1) dist[k] = Math.min(dist[k], dist[k + w + 1] + 4);
    if (x > 0 && y < h - 1) dist[k] = Math.min(dist[k], dist[k + w - 1] + 4);
  }
  const seen = new Uint8Array(N), st = new Int32Array(N);
  const members = mark ? new Int32Array(N) : null;
  const mask = mark ? new Uint8Array(N) : null;
  let bad = 0, micro = 0, regions = 0;
  // Mayor hueco vacío: radio (mm) del mayor círculo blanco dentro de `inner`
  // (caja del dibujo en px). Un hueco grande sin nada que colorear lo delata.
  let blank = 0;
  if (inner) for (let y = Math.max(0, inner.y0); y < Math.min(h, inner.y1); y++) for (let x = Math.max(0, inner.x0); x < Math.min(w, inner.x1); x++) {
    const v = dist[y * w + x]; if (v > blank && v < 1e9) blank = v;
  }
  for (let i = 0; i < N; i++) {
    if (!white[i] || seen[i]) continue;
    let sp = 0, a = 0, md = 0, mc = 0;
    st[sp++] = i; seen[i] = 1;
    while (sp) {
      const k = st[--sp]; a++; if (dist[k] > md) md = dist[k];
      if (members) members[mc++] = k;
      const x = k % w;
      if (x > 0 && white[k - 1] && !seen[k - 1]) { seen[k - 1] = 1; st[sp++] = k - 1; }
      if (x < w - 1 && white[k + 1] && !seen[k + 1]) { seen[k + 1] = 1; st[sp++] = k + 1; }
      if (k >= w && white[k - w] && !seen[k - w]) { seen[k - w] = 1; st[sp++] = k - w; }
      if (k < N - w && white[k + w] && !seen[k + w]) { seen[k + w] = 1; st[sp++] = k + w; }
    }
    const mm2 = a / (pxPerMm * pxPerMm), thick = md / 3 / pxPerMm;
    regions++;
    if (mm2 < 0.5) micro++;
    else if (mm2 < 3 || thick < 0.6) { bad++; if (mask) for (let q = 0; q < mc; q++) mask[members[q]] = 1; }
  }
  return { ink: (100 * ink) / N, bad, micro, regions, blankMm: blank / 3 / pxPerMm, ...(mask ? { mask } : {}) };
}

// Veredicto de una página. artAreaMm2: área del dibujo (sin márgenes).
export function qualityVerdict(q, artAreaMm2, limits = QUALITY_LIMITS) {
  const maxBad = Math.round((limits.badPerDm2 * artAreaMm2) / 10000);
  const reasons = [];
  if (q.bad > maxBad) reasons.push(`${q.bad} zonas diminutas (máx. ${maxBad})`);
  if (q.ink > limits.inkPct) reasons.push(`${Math.round(q.ink)} % de tinta (máx. ${limits.inkPct} %)`);
  return { ok: reasons.length === 0, reasons, maxBad };
}

// Peor es mayor: sirve para quedarse con el mejor de varios intentos.
export const qualityScore = (q, maxBad) => q.bad / Math.max(1, maxBad) + Math.max(0, q.ink - (q.dark ? DARK_INK_PCT : QUALITY_LIMITS.inkPct)) / 5;

// ===================== Cobertura y contraste (M2, M10) =====================
// Auditoría de composición: la figura debe ocupar un mínimo del marco y tener
// más tinta que el fondo para que se lea bien.

// Umbrales de cobertura mínima por encuadre. La cobertura es el área de la
// silueta sobre el marco, y el motor ya encaja cada figura al marco: lo que
// queda depende de la forma (un diplodoco o una neurona a página completa
// cubren ~9 %, un oso ~40 %). Con 35/30 % se marcaban 88 de 90 páginas de
// dinosaurios y más de la mitad del resto, y «Arreglar» no podía corregirlas.
// Medido en 650 páginas de los 8 tipos de libro: mínimo 6.4 % (offset),
// 8.1 % (center), 9.5 % (zoom). Los umbrales solo atrapan figuras diminutas
// por un fallo, no formas delgadas. «scene» es la cobertura combinada.
export const COVERAGE_LIMITS = { center: 0.06, offset: 0.05, zoom: 0.06, scene: 0.08 };

// Extrae la cobertura y el path de la silueta del SVG (atributos data-coverage
// y data-sil-d del grupo data-figure). Admite figuras individuales y escenas
// multifigura con siluetas compuestas. Devuelve null si no hay figura.
export function extractFigureMetrics(svg) {
  if (!svg || !svg.includes('data-figure="')) return null;

  // Extraer todos los grupos con data-figure
  const regex = /<g\b[^>]*\bdata-figure="([^"]+)"[^>]*>/g;
  const matches = [...svg.matchAll(regex)];
  if (!matches.length) return null;

  const figures = [];
  for (const m of matches) {
    const tag = m[0];
    const figName = (tag.match(/data-figure="([^"]+)"/) || [])[1];
    const layout = (tag.match(/data-layout="([^"]+)"/) || [])[1] || "center";
    const covRaw = (tag.match(/data-coverage="([^"]+)"/) || [])[1];
    const silD = (tag.match(/data-sil-d="([^"]+)"/) || [])[1] || null;
    const coverage = covRaw ? parseFloat(covRaw) / 100 : null;
    figures.push({ figName, layout, coverage, silD });
  }

  const isScene = svg.includes('data-scene="') || figures.length > 1;
  if (!isScene && figures.length === 1) {
    return {
      layout: figures[0].layout,
      coverage: figures[0].coverage,
      silD: figures[0].silD,
      count: 1,
      figures: [figures[0].figName],
    };
  }

  // Múltiples figuras (escena compuesta):
  const validSil = figures.map((f) => f.silD).filter(Boolean);
  const silD = validSil.length ? validSil.join(" ") : null;
  const totalCov = figures.reduce((acc, f) => acc + (f.coverage != null ? f.coverage : 0.15), 0);
  return {
    layout: isScene ? "scene" : figures[0].layout,
    coverage: Math.min(0.95, Math.round(totalCov * 100) / 100),
    silD,
    count: figures.length,
    figures: figures.map((f) => f.figName),
  };
}

// Contraste figura/fondo: densidad de tinta dentro vs fuera de la silueta.
// raster: { data, width, height } (RGBA de la página rasterizada).
// silD: path SVG de la silueta en coordenadas mm (data-sil-d).
// wMm, hMm: dimensiones de la página en mm.
// Devuelve { densityInside, densityOutside, contrast, ok, reason }.
export function analyzeContrast(raster, silD, wMm, hMm, dark = false) {
  if (!silD) return null;
  const { data, width: w, height: h } = raster;
  // Crear máscara de la silueta: 1 = dentro, 0 = fuera.
  // Se rasteriza el path de la silueta en un canvas auxiliar con la misma
  // transformación que la página (mm → px).
  const mask = _rasterizeSilhouetteMask(silD, w, h, wMm, hMm);
  if (!mask) return null;
  const { densityInside, densityOutside, contrast: raw } = contrastStats(data, w, h, mask), contrast = dark ? -raw : raw;
  return {
    densityInside: Math.round(densityInside * 1000) / 1000,
    densityOutside: Math.round(densityOutside * 1000) / 1000,
    contrast: Math.round(contrast * 1000) / 1000,
    ok: contrast >= 0,
    reason: contrast < 0 ? dark ? "La figura no destaca sobre el fondo negro" : `Contraste negativo: fondo más denso (${Math.round(densityOutside * 100)}%) que figura (${Math.round(densityInside * 100)}%)` : null,
  };
}

// Función pura (sin navegador): densidad de tinta dentro y fuera de una máscara.
// data: RGBA de la página; mask: Uint8Array 1 = dentro de la silueta, 0 = fuera.
// Razón = densidad dentro / densidad fuera (∞ si fuera no tiene tinta).
export function contrastStats(data, w, h, mask) {
  const N = w * h;
  let inkIn = 0, areaIn = 0, inkOut = 0, areaOut = 0;
  for (let i = 0; i < N; i++) {
    const isInk = data[i * 4] <= 128; // R <= 128 → tinta
    if (mask[i]) { areaIn++; if (isInk) inkIn++; }
    else { areaOut++; if (isInk) inkOut++; }
  }
  const densityInside = areaIn > 0 ? inkIn / areaIn : 0;
  const densityOutside = areaOut > 0 ? inkOut / areaOut : 0;
  return {
    densityInside,
    densityOutside,
    contrast: densityInside - densityOutside,
    ratio: densityOutside > 0 ? densityInside / densityOutside : Infinity,
    coverage: (areaIn + areaOut) > 0 ? areaIn / (areaIn + areaOut) : 0,
  };
}

// Rasteriza el path de la silueta a una máscara binaria (Uint8Array).
// Usa Path2D (disponible en navegadores modernos) para convertir el path SVG
// a píxeles. Devuelve null si no se puede crear el canvas.
function _rasterizeSilhouetteMask(silD, wPx, hPx, wMm, hMm) {
  // Esta función se ejecuta en el navegador (measurePage usa canvas).
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = wPx;
  canvas.height = hPx;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  // Fondo negro (fuera de la silueta = 0).
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, wPx, hPx);
  // Escalar de mm a px y dibujar la silueta en blanco (dentro = 1).
  const sx = wPx / wMm;
  const sy = hPx / hMm;
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  ctx.fillStyle = "#fff";
  try {
    const path = new Path2D(silD);
    ctx.fill(path);
  } catch {
    canvas.width = 0; canvas.height = 0;
    return null;
  }
  const imgData = ctx.getImageData(0, 0, wPx, hPx);
  canvas.width = 0; canvas.height = 0;
  // Canal rojo > 128 → dentro de la silueta.
  const mask = new Uint8Array(wPx * hPx);
  for (let i = 0; i < mask.length; i++) {
    mask[i] = imgData.data[i * 4] > 128 ? 1 : 0;
  }
  return mask;
}

// Veredicto de cobertura: la figura debe cubrir al menos el umbral del marco.
// coverage: fracción (0–1), layout: "center"|"offset"|"zoom"|"scene".
export function coverageVerdict(coverage, layout) {
  if (coverage == null || isNaN(coverage)) return { ok: true, reason: null };
  const threshold = COVERAGE_LIMITS[layout] ?? COVERAGE_LIMITS.offset;
  if (coverage >= threshold) return { ok: true, reason: null };
  const pct = Math.round(coverage * 100);
  const thrPct = Math.round(threshold * 100);
  return { ok: false, reason: `Cobertura baja: ${pct}% del marco (mínimo ${thrPct}% para «${layout}»)` };
}
