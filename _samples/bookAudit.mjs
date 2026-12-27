// Auditoría de libros completos: genera cada tipo de libro (BOOK_RECIPES) como
// la app (semilla por página, dificultad, dobles páginas, arreglo automático) y
// mide calidad y variedad.
//   calidad:  páginas marcadas antes y después del arreglo (6 intentos), zonas
//             difíciles, tinta y mayor hueco vacío
//   variedad: figuras distintas, repeticiones seguidas, encuadres, fondos,
//             tangles por página y parecido visual entre páginas (huella 24×24)
// Uso: npm run audit:books [-- adult,dino]   (BOOKS=2 audita 2 libros por tipo;
//      SEED=… fija la semilla base; JSON=1 imprime el resumen en JSON)
import { Resvg } from "@resvg/resvg-js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const ROOT = new URL("..", import.meta.url).href.replace(/\/$/, "");
const { generateZentangle, singleFigureOf } = await import(ROOT + "/js/generators/zentangle.generator.js");
const { generateSpread, SPREAD_FIGURES } = await import(ROOT + "/js/generators/spread.js");
const { ZENTANGLE_PRESETS } = await import(ROOT + "/js/generators/zentangle.presets.js");
const { BOOK_RECIPES } = await import(ROOT + "/js/core/bookRecipes.js");
const { designUnits, difficultyAt } = await import(ROOT + "/js/core/bookPlan.js");
const { analyzeColorability, qualityVerdict, qualityScore } = await import(ROOT + "/js/core/pageQuality.js");
const { pageSeed, spreadFigureFor, singlesBefore } = await import(ROOT + "/js/core/bookSeeds.js");
const { isRandomKey } = await import(ROOT + "/js/generators/randomStyle.js");
const { contrastStats, extractFigureMetrics, isDarkPage, DARK_INK_PCT, QUALITY_LIMITS } = await import(ROOT + "/js/core/pageQuality.js");
// Contraste figura/fondo (R0): máscara de la silueta rasterizada con resvg a la
// misma resolución que la página. Vale para figuras y escenas; sin silueta, null.
const RATIO_LOW = 1.25, COVER_LOW = 0.15;
function figureContrast(p) {
  const m = extractFigureMetrics(p.svg);
  if (!m || !m.silD) return null;
  const mask = raster(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.wMm} ${PAPER.h}"><rect width="${p.wMm}" height="${PAPER.h}" fill="#000"/><path d="${m.silD}" fill="#fff"/></svg>`, p.r.width);
  const mk = new Uint8Array(p.r.width * p.r.height);
  for (let i = 0; i < mk.length; i++) mk[i] = mask.data[i * 4] > 128 ? 1 : 0;
  const s = contrastStats(p.r.data, p.r.width, p.r.height, mk);
  return { ratio: isDarkPage(p.svg) ? 1 / s.ratio : s.ratio, // fondo negro: cuántas veces más clara es la figura
    coverage: s.coverage, layout: m.layout };
}
console.warn = () => {};

const PAPER = { w: 215.9, h: 279.4 }, M = 12.7, QPX = 6;
const inner = { x: M, y: M, w: PAPER.w - 2 * M, h: PAPER.h - 2 * M };
const raster = (svg, w) => { const r = new Resvg(svg, { fitTo: { mode: "width", value: w } }).render(); return { data: r.pixels, width: r.width, height: r.height }; };
const rasterize = async (svg, w) => raster(svg, w);
const svgOf = (doc, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"><defs>${doc.defs.join("")}</defs><rect width="${w}" height="${h}" fill="#fff"/>${doc.body.join("")}</svg>`;

// Huella visual: densidad de tinta en una rejilla 24×24 del área de dibujo.
function fingerprint(r, wMm) {
  const G = 24, px = r.width / wMm, out = new Float32Array(G * G);
  const x0 = Math.round(M * px), y0 = Math.round(M * px), w = r.width - 2 * x0, h = r.height - 2 * y0;
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    let ink = 0, n = 0;
    for (let y = y0 + Math.floor((gy * h) / G); y < y0 + Math.floor(((gy + 1) * h) / G); y += 2)
      for (let x = x0 + Math.floor((gx * w) / G); x < x0 + Math.floor(((gx + 1) * w) / G); x += 2) { n++; if (r.data[(y * r.width + x) * 4] < 128) ink++; }
    out[gy * G + gx] = n ? ink / n : 0;
  }
  return out;
}
function corr(a, b) {
  let ma = 0, mb = 0; for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; } ma /= a.length; mb /= b.length;
  let s = 0, sa = 0, sb = 0; for (let i = 0; i < a.length; i++) { const da = a[i] - ma, db = b[i] - mb; s += da * db; sa += da * da; sb += db * db; }
  return s / Math.sqrt(sa * sb || 1);
}

async function makePage(recipe, baseSeed, i, units, tries) {
  const seed = pageSeed(baseSeed, i, tries);
  const difficulty = recipe.progressive ? difficultyAt(i, recipe.designs) : null;
  if (units[i].kind === "spread") {
    const nth = units.slice(0, i).filter((u) => u.kind === "spread").length;
    const figs = ZENTANGLE_PRESETS[recipe.style]?.figures;
    const figureName = spreadFigureFor(figs, SPREAD_FIGURES, baseSeed, nth, units, singleFigureOf(baseSeed, recipe.style, figs));
    const sp = await generateSpread({ paper: PAPER, marginMm: M, seed, difficulty, figureName, rasterize });
    const r = raster(sp.wide, Math.round(PAPER.w * 2 * QPX));
    return { svg: sp.wide, r, wMm: PAPER.w * 2, area: inner.w * inner.h * 2, preset: "spread", figure: sp.figure };
  }
  const doc = { body: [], defs: [] };
  const overrides = { seed, ...(difficulty === null ? {} : { difficulty }) };
  if (!isRandomKey(recipe.style)) overrides.figurePage = singlesBefore(units, i);
  const used = await generateZentangle(doc, { seed, presetName: recipe.style, overrides, areaMm: inner, pageIndex: i, bookSeed: baseSeed, rasterize });
  const svg = svgOf(doc, PAPER.w, PAPER.h);
  return { svg, r: raster(svg, Math.round(PAPER.w * QPX)), wMm: PAPER.w, area: inner.w * inner.h, preset: used.presetName };
}

function measure(p) {
  const pxInner = { x0: Math.round(M * QPX), y0: Math.round(M * QPX), x1: p.r.width - Math.round(M * QPX), y1: p.r.height - Math.round(M * QPX) };
  const q = analyzeColorability(p.r, QPX, { inner: pxInner });
  const dark = isDarkPage(p.svg), v = qualityVerdict(q, p.area, dark ? { ...QUALITY_LIMITS, inkPct: DARK_INK_PCT } : QUALITY_LIMITS);
  const tangles = new Set([...p.svg.matchAll(/data-tangle="([^"]+)"/g)].map((m) => m[1]));
  return {
    preset: p.preset, figure: p.figure || (p.svg.match(/data-figure="([^"]+)"/) || [])[1] || null,
    layout: (p.svg.match(/data-layout="([^"]+)"/) || [])[1] || null, bg: (p.svg.match(/data-bg="([^"]+)"/) || [])[1] || null,
    hidden: (p.svg.match(/data-hidden="/g) || []).length, tangles: [...tangles],
    bad: q.bad, maxBad: v.maxBad, ink: q.ink, blankMm: q.blankMm, ok: v.ok, score: qualityScore({ ...q, dark }, v.maxBad), fp: fingerprint(p.r, p.wMm),
    contrast: figureContrast(p),
  };
}

// Resumen de contraste y cobertura de un libro (solo páginas con figura).
function contrastSummary(pages) {
  const c = pages.map((p) => p.contrast).filter(Boolean);
  if (!c.length) return { contrastPages: 0 };
  const finite = c.map((x) => Math.min(x.ratio, 10));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  return {
    contrastPages: c.length,
    ratioMean: +mean(finite).toFixed(2), ratioMin: +Math.min(...finite).toFixed(2),
    lowRatioPages: c.filter((x) => x.ratio < RATIO_LOW).length,
    coverMean: +mean(c.map((x) => x.coverage)).toFixed(3), coverMin: +Math.min(...c.map((x) => x.coverage)).toFixed(3),
    lowCoverPages: c.filter((x) => x.coverage < COVER_LOW).length,
  };
}

async function auditBook(recipe, baseSeed) {
  const units = designUnits(recipe.designs, { spreads: recipe.spreads });
  const pages = [];
  let flagged0 = 0;
  const NEAR = 0.8, simMax = (fp) => Math.max(0, ...pages.filter((p) => p.single).map((p) => corr(fp, p.fp)));
  for (let i = 0; i < recipe.designs; i++) {
    // Como la app (distinctBookPage): si se parece ≥ 0.8 a otra página, hasta
    // 3 semillas más y se queda con la menos parecida.
    let t = 0, best = measure(await makePage(recipe, baseSeed, i, units, 0));
    best.single = units[i].kind !== "spread";
    let bs = best.single && pages.length ? simMax(best.fp) : 0;
    for (let k = 1; k <= 3 && bs >= NEAR; k++) {
      const c = measure(await makePage(recipe, baseSeed, i, units, ++t)); c.single = true;
      const s = simMax(c.fp);
      if (s < NEAR ? bs >= NEAR || (c.ok && !best.ok) : s < bs) { best = c; bs = s; }
    }
    if (!best.ok) flagged0++;
    // Arreglo automático de la app: hasta 6 intentos, se queda con el mejor.
    for (let k = 1; k <= 6 && !best.ok; k++) {
      const c = measure(await makePage(recipe, baseSeed, i, units, ++t)); c.single = best.single;
      if (c.score < best.score) best = c;
    }
    pages.push(best);
  }
  const figs = pages.map((p) => p.figure).filter(Boolean);
  const count = (arr) => arr.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {});
  let seqRepeat = 0, nearDup = 0, maxSim = 0, simPairs = [];
  for (let i = 1; i < pages.length; i++) if (pages[i].figure && pages[i].figure === pages[i - 1].figure) seqRepeat++;
  for (let i = 0; i < pages.length; i++) for (let j = i + 1; j < pages.length; j++) {
    const s = corr(pages[i].fp, pages[j].fp); if (s > maxSim) maxSim = s; if (s > 0.8) nearDup++;
    if (s > 0.7) simPairs.push(`${i + 1}/${j + 1} ${pages[i].figure || pages[i].preset} ${s.toFixed(2)}`);
  }
  const avg = (f) => pages.reduce((a, p) => a + f(p), 0) / pages.length;
  const allT = new Set(pages.flatMap((p) => p.tangles));
  return {
    recipe: recipe.id, seed: baseSeed, designs: pages.length,
    flaggedBefore: flagged0, flaggedAfter: pages.filter((p) => !p.ok).length,
    badRatio: +avg((p) => p.bad / Math.max(1, p.maxBad)).toFixed(2), ink: +avg((p) => p.ink).toFixed(1),
    blankMm: +avg((p) => p.blankMm).toFixed(1), maxBlankMm: +Math.max(...pages.map((p) => p.blankMm)).toFixed(1),
    figures: figs.length, distinctFigures: new Set(figs).size, maxFigureRepeat: Math.max(0, ...Object.values(count(figs))), seqRepeat,
    layouts: count(pages.map((p) => p.layout).filter(Boolean)), bgs: count(pages.map((p) => p.bg).filter(Boolean)),
    presets: count(pages.map((p) => p.preset)), hiddenAvg: +avg((p) => p.hidden).toFixed(1),
    tanglesPerPage: +avg((p) => p.tangles.length).toFixed(1), distinctTangles: allT.size,
    ...contrastSummary(pages),
    maxSim: +maxSim.toFixed(2), nearDupPairs: nearDup, simPairs: simPairs.slice(0, 6), figureOrder: figs.slice(0, 8),
  };
}

const only = process.argv[2] ? process.argv[2].split(",") : null;
const nBooks = Number(process.env.BOOKS || 1);
const base = Number(process.env.SEED || 20261031) >>> 0;
const out = [];
for (const recipe of BOOK_RECIPES.filter((r) => !only || only.includes(r.id))) {
  for (let b = 0; b < nBooks; b++) {
    const t0 = Date.now();
    const res = await auditBook(recipe, (base + b * 7919) >>> 0);
    res.seconds = Math.round((Date.now() - t0) / 1000);
    out.push(res);
    if (!process.env.JSON) {
      console.log(`\n■ ${res.recipe} (semilla ${res.seed}, ${res.designs} diseños, ${res.seconds} s)`);
      console.log(`  calidad: marcadas ${res.flaggedBefore} → ${res.flaggedAfter} tras arreglo · zonas/máx ${res.badRatio} · tinta ${res.ink} % · hueco vacío medio ${res.blankMm} mm (máx ${res.maxBlankMm})`);
      console.log(`  figuras: ${res.distinctFigures} distintas en ${res.figures} páginas · repetición máx ${res.maxFigureRepeat} · seguidas ${res.seqRepeat} · escondidas/pág ${res.hiddenAvg}`);
      console.log(`  encuadres ${JSON.stringify(res.layouts)} · fondos ${JSON.stringify(res.bgs)}`);
      if (res.contrastPages) console.log(`  contraste ${res.contrastPages} págs con figura · razón media ${res.ratioMean} (mín ${res.ratioMin}) · < ${RATIO_LOW}: ${res.lowRatioPages} · cobertura media ${(100 * res.coverMean).toFixed(0)} % (mín ${(100 * res.coverMin).toFixed(0)} %) · < ${COVER_LOW * 100} %: ${res.lowCoverPages}`);
      console.log(`  tangles/pág ${res.tanglesPerPage} · distintos en el libro ${res.distinctTangles} · parecido máx ${res.maxSim} · pares casi iguales ${res.nearDupPairs}`);
      if (res.simPairs.length) console.log(`  pares parecidos (> 0.7): ${res.simPairs.join(" · ")}`);
      if (Object.keys(res.presets).length > 1) console.log(`  estilos ${JSON.stringify(res.presets)}`);
      console.log(`  primeras figuras: ${res.figureOrder.join(", ")}`);
    }
  }
}
if (process.env.JSON) console.log(JSON.stringify(out, null, 1));

// Promesas de la guía que la auditoría hace cumplir (código de salida 1):
//  - ningún par de páginas casi iguales (parecido ≥ 0.8);
//  - hueco vacío = RADIO del mayor círculo blanco dentro del dibujo: media
//    < 15 mm y máximo < 20 mm. Infantil y vitral quedan fuera a propósito:
//    el infantil tiene fondo ligero (nubes, corazones) y el vitral piezas
//    grandes y lisas; son sus zonas para colorear, no huecos sin dibujo.
// R0: contraste y cobertura no pueden empeorar frente a la línea base medida
// (contrastBaseline.json). Las cifras malas ya existentes se reparan en R4–R7;
// esta comprobación solo impide que una reparación las empeore.
// Actualizar la línea base: BASELINE_WRITE=1 npm run audit:books (tras revisar).
const BASELINE_PATH = new URL("./contrastBaseline.json", import.meta.url);
const fails = [];
const baseline = existsSync(BASELINE_PATH) ? JSON.parse(readFileSync(BASELINE_PATH, "utf8")) : {};
if (process.env.BASELINE_WRITE) {
  // Se fusiona con lo que haya: auditar solo algunos libros no borra los demás.
  const snap = { ...baseline, ...Object.fromEntries(out.filter((r) => r.contrastPages).map((r) => [r.recipe, { ratioMean: r.ratioMean, coverMean: r.coverMean }])) };
  writeFileSync(BASELINE_PATH, JSON.stringify(snap, null, 2) + "\n");
  console.log(`✓ Línea base de contraste escrita (${Object.keys(snap).length} libros).`);
} else for (const r of out) {
  const b = baseline[r.recipe];
  if (b && r.contrastPages) {
    if (r.ratioMean < b.ratioMean - 0.1) fails.push(`${r.recipe}: razón media de contraste ${r.ratioMean} (línea base ${b.ratioMean})`);
    if (r.coverMean < b.coverMean - 0.02) fails.push(`${r.recipe}: cobertura media ${r.coverMean} (línea base ${b.coverMean})`);
  }
}
for (const r of out) {
  if (r.seqRepeat) fails.push(`${r.recipe}: ${r.seqRepeat} páginas seguidas con la misma figura`);
  if (r.nearDupPairs) fails.push(`${r.recipe}: ${r.nearDupPairs} pares casi iguales`);
  const wide = r.recipe === "kids" || r.recipe === "glass";
  if (r.recipe === "kids" && r.maxBlankMm >= 15) fails.push(`kids: una página con hueco de ${r.maxBlankMm} mm (≥ 15)`);
  if (!wide && r.blankMm >= 15) fails.push(`${r.recipe}: hueco vacío medio ${r.blankMm} mm (≥ 15)`);
  if (!wide && r.maxBlankMm >= 20) fails.push(`${r.recipe}: hueco vacío máx ${r.maxBlankMm} mm (≥ 20)`);
}
if (fails.length) { console.error(`\n❌ Promesas incumplidas:\n  ${fails.join("\n  ")}`); process.exitCode = 1; }
else if (!process.env.JSON) console.log("\n✓ Sin pares casi iguales y huecos vacíos dentro de lo prometido.");
