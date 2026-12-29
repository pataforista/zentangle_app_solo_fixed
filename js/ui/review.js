// js/ui/review.js
// Revisión de libro completo: generación de páginas, cuadrícula interactiva,
// reemplazos (↻), undo, fijado (📌), modo escaparate, control de calidad,
// recetas (JSON) y biblioteca local.
// Módulo extraído de app.js (Fase 0.3).

import {
  $,
  ui,
  appState,
  lockButtons,
  sayBusy,
  exclusive,
  pageWork,
  pagesSettled,
  rasterizeSvg,
  pageGeometry,
  bookPlan,
  bookKey,
  styleLabel,
  isRandomKey,
  applyPresetToUI,
  showCurrentStyle,
  saveSettings,
  kdpWarning,
  KDP_MIN_PAGES,
  KDP_MAX_PAGES,
  SVG_BUDGET,
  THUMB_PX,
  QPX,
  PAPER_SIZES_MM,
  PAPER_LABELS,
  num,
  int,
  bool01,
  BESTSELLER_KEY,
  syncListingTheme,
  readBookTexts,
  groupsApply,
} from "./state.js";
import { openViewer, closeViewer } from "./viewer.js";
import { openTab } from "./stepNav.js";
import { tileTools, makeDraggable, addTile, openChooser, undoEdit } from "./pageEditor.js";
import { createBook, downloadListing, downloadCover, downloadOpenBook, exportMockupsZip } from "./bookExport.js";
import { showcaseScore, showcaseOrder } from "../core/showcase.js";

import { createSvgDoc } from "../core/svgDoc.js";
import { renderSvgToString } from "../core/svgRender.js";
import { downloadTextFile } from "../core/export.js";
import { ZENTANGLE_PRESETS } from "../generators/zentangle.presets.js";
import { generateZentangle, singleFigureOf } from "../generators/zentangle.generator.js";
import { planSequence, designUnits, difficultyAt, pageDifficulty, kdpInsideMarginMm, printSafeOpts } from "../core/bookPlan.js";
import { pageSeed, spreadFigureFor, singlesBefore } from "../core/bookSeeds.js";
import { generateSpread, SPREAD_FIGURES } from "../generators/spread.js";
import { figureForPage } from "../generators/figure.js";
import {
  analyzeColorability,
  qualityVerdict,
  qualityScore,
  extractFigureMetrics,
  analyzeContrast,
  coverageVerdict
} from "../core/pageQuality.js";
import {
  TANGLE_INFO,
  tanglesInSvgs,
  tangleGuidePages,
  tanglePassportPage,
  footerSvg,
  levelInfo,
  appendToSvg
} from "../generators/bookExtras.js";
import { getQualityLimitsForProfile } from "../core/thicknessProfiles.js";
import { figureNameEs } from "../core/figureNames.js";
import { pageFingerprint, maxSimilarity, NEAR_DUP } from "../core/pageSimilarity.js";
import { generateFrontMatter, wrapText } from "../generators/frontMatter.js";
import { TEXT_FIELDS } from "../core/bookTexts.js";
import { kidsFooter } from "../core/kidsTexts.js";
import { STYLE_THEME } from "../core/bookRecipes.js";
import { TEXTLESS_THEMES } from "../core/kdpListing.js";
import {
  saveCurrentBook,
  loadCurrentBook,
  saveBookToLibrary,
  listLibraryBooks,
  getLibraryBook,
  renameLibraryBook,
  updateLibraryBookState,
  duplicateLibraryBook,
  deleteLibraryBook
} from "../core/bookStorage.js";

export function updateBookSummary() {
  if (!ui.bookSummary) return;
  const { n, blank, total, flags, units, turnPages } = bookPlan();
  const g = pageGeometry();
  const spreads = units.filter((u) => u.kind === "spread").length;
  const extras = [
    spreads ? `${spreads} doble${spreads > 1 ? "s" : ""} página${spreads > 1 ? "s" : ""}` : "",
    flags.guide ? "guía y pasaporte" : "",
    turnPages ? `${turnPages} «Tu turno»` : "",
    flags.progressive ? `dificultad progresiva${flags.levels ? ` (nivel ${flags.levels.join(" a ")})` : ""}` : ui.zLevel?.value ? `nivel ${ui.zLevel.value} de 5` : "",
    { some: "varias figuras en una de cada tres", all: "varias figuras por página" }[g.opts?.figureGroups] || ""
  ].filter(Boolean);
  const mix = g.zPresetKey === BESTSELLER_KEY ? "estilos más vendidos, repartidos" : isRandomKey(g.zPresetKey) ? "un estilo distinto en cada página" : "";
  const parts = [
    `<strong>${flags.guide ? "≈ " : ""}${total} páginas</strong> · ${PAPER_LABELS[g.paperKey] || g.paperKey} · margen ${g.marginMm} mm`,
    [`${n} diseños${blank ? " con reverso en blanco" : ""}`, ...extras, mix].filter(Boolean).join(" · "),
  ];
  let cls = "hint ok";
  if (total < KDP_MIN_PAGES) {
    parts.push(`⚠ KDP pide mínimo ${KDP_MIN_PAGES} páginas: añade diseños.`);
    cls = "hint warn";
  }
  const needIn = kdpInsideMarginMm(total);
  if (g.marginMm < needIn) {
    parts.push(`⚠ Con ${total} páginas KDP pide un margen interior de al menos ${needIn} mm: sube el margen a ${Math.ceil(needIn)} mm.`);
    cls = "hint warn";
  }
  if (!blank) {
    parts.push("📄 Sin hojas en blanco: en KDP elige «Tinta y papel: color prémium», el papel más grueso de KDP (60–71 lb frente a 50–61 lb del blanco y negro). Cuesta más por página y aun así prueba tus rotuladores: el papel grueso reduce el traspaso, no lo elimina.");
  }
  if (total > KDP_MAX_PAGES) {
    parts.push(`⚠ KDP admite hasta ${KDP_MAX_PAGES} páginas en blanco y negro: quita diseños o usa «Otro diseño» como reverso.`);
    cls = "hint warn";
  }
  if (n >= 120) {
    parts.push(`⏱ Libro grande: preparar ${n} diseños lleva varios minutos (≈ 1–2 s por diseño).`);
  }
  const w = kdpWarning(g.marginMm, g.opts.kdpBleedMm).replace(/^ \| /, "");
  if (w) {
    parts.push(w);
    cls = "hint warn";
  } else if (cls !== "hint warn" && total >= KDP_MIN_PAGES && total <= KDP_MAX_PAGES) {
    parts.push("✓ Cumple los límites de KDP");
  }
  // Color solo donde informa: aviso en ámbar, visto bueno en verde.
  const tone = (t, k) => (k === 0 ? "main" : /^✓/.test(t) ? "ok" : t === w || /^⚠/.test(t) ? "warn" : "");
  ui.bookSummary.className = "hint summary-box";
  ui.bookSummary.innerHTML = parts.map((t, k) => `<span class="${tone(t, k)}">${t}</span>`).join("");
  const line = $("bookLine"), style = (ui.zPreset.selectedOptions[0]?.textContent || "").replace(/\s*(\(| — ).*$/, "").trim();
  if (line) line.innerHTML = `<b>${escapeHtml(style)}</b> · ${n} ${n === 1 ? "diseño" : "diseños"} · ${flags.guide ? "≈ " : ""}<span id="bookLineTotal">${total}</span> páginas`;
  updateBookButton();
}

export async function thumbUrl(svg, wMm, hMm) {
  const w = Math.round(THUMB_PX * (wMm / Math.min(wMm, hMm * 0.78)));
  const h = Math.round(w * (hMm / wMm));
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = () => rej(new Error("No se pudo dibujar la miniatura"));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => c.toBlob(res, "image/png"));
    c.width = 0;
    c.height = 0;
    return URL.createObjectURL(blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const svgSize = (p) => (p.svg?.length || 0) + (p.left?.length || 0) + (p.right?.length || 0);

export function keepOrDropSvg(review, page, freed = 0) {
  review.svgBytes = Math.max(0, (review.svgBytes || 0) - freed);
  const size = svgSize(page);
  if (review.svgBytes + size <= SVG_BUDGET) {
    review.svgBytes += size;
    return;
  }
  page.svg = page.left = page.right = null;
}

export const stripFooter = (svg) => svg.replace(/<g data-footer="1">[\s\S]*?<\/g>/, "");

export async function measurePage(svg, wMm, hMm, artAreaMm2, thicknessProfile = "standard", marginMm = null) {
  const r = await rasterizeSvg(svg, Math.round(wMm * QPX), Math.round(hMm * QPX));
  const q = analyzeColorability(r, QPX);
  // Huella para el control de parecido entre páginas (solo páginas sueltas).
  const fp = marginMm == null ? null : pageFingerprint(r, QPX, marginMm);
  const profileLimits = getQualityLimitsForProfile(thicknessProfile);
  const v = qualityVerdict(q, artAreaMm2, { ...profileLimits, badPerDm2: Number(globalThis.ZT_QUALITY_BAD_DM2) || profileLimits.badPerDm2 });
  const result = { bad: q.bad, ink: Math.round(q.ink * 10) / 10, ok: v.ok, reasons: [...v.reasons], maxBad: v.maxBad, ...(fp ? { fp } : {}) };
  const figMetrics = extractFigureMetrics(svg);
  if (figMetrics) {
    result.coverage = figMetrics.coverage;
    result.layout = figMetrics.layout;
    const covV = coverageVerdict(figMetrics.coverage, figMetrics.layout);
    if (!covV.ok) result.reasons.push(covV.reason);
    const contrast = analyzeContrast(r, figMetrics.silD, wMm, hMm);
    if (contrast) {
      result.contrast = contrast.contrast;
      result.densityInside = contrast.densityInside;
      result.densityOutside = contrast.densityOutside;
      if (!contrast.ok) result.reasons.push(contrast.reason);
    }
    if (!covV.ok || (contrast && !contrast.ok)) result.ok = false;
  }
  return result;
}

export const artArea = (g, spread = false) => g.inner.w * g.inner.h * (spread ? 2 : 1);

// Posición con la que se generó la página. El modo escaparate mueve páginas
// después de generarlas, y la figura, el nivel impreso en el pie y la doble
// página dependen de esa posición: regenerar con la semilla pero en la posición
// nueva daba otra página (PDF de libros grandes, visor, receta, deshacer).
export const slotOf = (page, i) => (Number.isInteger(page?.slot) ? page.slot : i);

// Vuelve a dibujar una página ya revisada, idéntica a la que se vio.
export const regenBookPage = (review, i, page = review.pages[i], opts) =>
  makeBookPage(review.g, page.seed, slotOf(page, i), review.baseSeed, review, { pick: page.pick, level: page.level, ...opts });

// Dificultad (0–1) de una página: la suya si se añadió a mano; si no, la de su puesto.
const difficultyOf = (review, page, i) => pageDifficulty({ level: page.level, t: difficultyAt(slotOf(page, i), review.planN ?? review.n), flags: review.flags, fixed: review.g.opts.difficulty });

// El plan con que se dibujan las páginas (planN y units) no cambia al quitar o
// añadir; el orden del PDF sale de las páginas que hay de verdad.
// Libro infantil: sus páginas de texto y sus pies usan frases más sencillas.
const isKidsBook = (g) => STYLE_THEME[g.zPresetKey] === "kids";
const textsFor = (g) => ({ ...readBookTexts(), kids: isKidsBook(g) });
// Tarot, artes y maravillas: ilustraciones sin texto, tampoco el pie con el nivel.
const isTextless = (g) => TEXTLESS_THEMES.has(STYLE_THEME[g.zPresetKey]);
const pageUnits = (review) => review.pages.map((p) => ({ kind: p.kind }));

export async function makeBookPage(g, seed, pageIndex, bookSeed, plan, { thumb = true, quality = true, pick, level } = {}) {
  // pick: figura o estilo elegidos a mano para esta página; level: su dificultad.
  const mark = (p) => { if (pick) p.pick = pick; if (level != null) p.level = level; return p; };
  const geo = { w: g.paper.w, h: g.paper.h, m: g.marginMm };
  const kind = plan?.units?.[pageIndex]?.kind || "single";
  const difficulty = pageDifficulty({ level, t: plan ? difficultyAt(pageIndex, plan.planN ?? plan.n) : 0.5, flags: plan?.flags, fixed: g.opts.difficulty });
  // El pie dice el nivel solo en los libros progresivos: con un nivel fijo sería igual en todas.
  const lv = plan?.flags?.progressive ? levelInfo(difficulty) : null;
  const footer = lv ? footerSvg(geo, { text: isKidsBook(g) ? kidsFooter(lv.level, 0) : `Nivel ${lv.level} de 5 · ≈ ${lv.minutes} min`, level: lv.level, lineThicknessProfile: g.opts.lineThicknessProfile }) : "";
  if (kind === "spread") {
    const nth = plan.units.slice(0, pageIndex).filter((u) => u.kind === "spread").length;
    const figs = g.opts.figures || ZENTANGLE_PRESETS[g.zPresetKey]?.figures;
    const figureName = pick?.figure || spreadFigureFor(figs, SPREAD_FIGURES, bookSeed, nth, plan.units, singleFigureOf(bookSeed, g.zPresetKey, figs));
    const sp = await generateSpread({ paper: g.paper, marginMm: g.marginMm, seed, difficulty, figureName, rasterize: rasterizeSvg });
    const right = appendToSvg(sp.right, footer);
    const url = thumb ? await thumbUrl(sp.wide, g.paper.w * 2, g.paper.h) : null;
    const q = quality ? await measurePage(sp.wide, g.paper.w * 2, g.paper.h, artArea(g, true), g.opts.lineThicknessProfile) : null;
    return mark({ kind, seed, slot: pageIndex, svg: sp.wide, left: sp.left, right, url, quality: q, presetName: "zen_figure", tangles: tanglesInSvgs([sp.wide]), figure: sp.figure, hidden: hiddenIn(sp.wide) });
  }
  const d = createSvgDoc({ wMm: g.paper.w, hMm: g.paper.h, meta: { seed, generator: "patrones" } });
  const styleKey = pick?.style || g.zPresetKey;
  const overrides = { ...printSafeOpts(g.opts), seed, ...(difficulty === null ? {} : { difficulty }) };
  if (pick?.figure) overrides.figureName = pick.figure;
  if (!isRandomKey(styleKey) && plan?.units) overrides.figurePage = singlesBefore(plan.units, pageIndex);
  const rerolled = isRandomKey(styleKey) && styleKey !== BESTSELLER_KEY && seed !== pageSeed(bookSeed, pageIndex, 0);
  const used = await generateZentangle(d, { seed, presetName: styleKey, overrides, areaMm: g.inner, pageIndex: rerolled ? null : pageIndex, bookSeed, rasterize: rasterizeSvg });
  const bare = renderSvgToString(d);
  const nHidden = (bare.match(/data-hidden="/g) || []).length;
  const seek = nHidden ? `busca ${nHidden} figura${nHidden > 1 ? "s" : ""} escondida${nHidden > 1 ? "s" : ""}` : "";
  const pageFooter = isKidsBook(g)
    ? (lv || nHidden ? footerSvg(geo, { text: kidsFooter(lv?.level, nHidden), level: lv?.level || 0, lineThicknessProfile: g.opts.lineThicknessProfile }) : "")
    : lv
    ? footerSvg(geo, { text: `Nivel ${lv.level} de 5 · ≈ ${lv.minutes} min${seek ? ` · ${seek}` : ""}`, level: lv.level, lineThicknessProfile: g.opts.lineThicknessProfile })
    : seek ? footerSvg(geo, { text: `${seek[0].toUpperCase()}${seek.slice(1)}`, lineThicknessProfile: g.opts.lineThicknessProfile }) : "";
  const svg = appendToSvg(bare, isTextless(g) ? "" : pageFooter);
  const url = thumb ? await thumbUrl(svg, g.paper.w, g.paper.h) : null;
  const q = quality ? await measurePage(bare, g.paper.w, g.paper.h, artArea(g), g.opts.lineThicknessProfile, g.marginMm) : null;
  return mark({ kind, seed, slot: pageIndex, svg, url, quality: q, presetName: used.presetName, tangles: tanglesInSvgs([svg]), figure: (svg.match(/data-figure="([^"]+)"/) || [])[1] || null, hidden: hiddenIn(bare) });
}

function guideAndPassport(review, geo, texts) {
  const found = [...new Set(review.pages.flatMap((p) => p.tangles || []))];
  // El libro infantil se rellena con formas enteras, no con tangles: su guía enseña los más fáciles.
  const ids = found.length >= 3 ? found : texts.kids ? Object.keys(TANGLE_INFO).filter((id) => TANGLE_INFO[id].level === 1).slice(0, 12) : Object.keys(TANGLE_INFO);
  const opts = { lineThicknessProfile: review.g.opts.lineThicknessProfile, texts };
  return { guide: tangleGuidePages(ids, geo, opts), passport: tanglePassportPage(ids, geo, opts) };
}

export async function buildBookExtras(review) {
  const { g, flags, turnPages, baseSeed } = review;
  const geo = { w: g.paper.w, h: g.paper.h, m: g.marginMm };
  const out = { guide: [], passport: null, turn: [], frontMatter: [] };

  const title = ui.bookTitle?.value?.trim() || "Libro para colorear";
  const author = ui.bookAuthor?.value?.trim() || "";
  const texts = textsFor(g);
  out.frontMatter = generateFrontMatter(geo, { title, author, texts, lineThicknessProfile: g.opts.lineThicknessProfile });

  if (flags.guide) {
    Object.assign(out, guideAndPassport(review, geo, texts));
  }

  // Número de página real de cada diseño (portadilla y guía van antes; la
  // página de soluciones va después de los diseños y no los mueve).
  const seq = planSequence(pageUnits(review), { blank: review.blank, guidePages: out.guide.length, frontMatterPages: out.frontMatter.length });
  const pageNo = (i) => seq.findIndex((e) => e && (e.type === "design" || e.type === "spreadL") && e.i === i) + 1;
  out.hiddenSolutions = collectHiddenSolutions(review, geo, pageNo);

  const usedFigs = new Set(review.pages.map((p) => p.figure).filter(Boolean));
  const turnSet = g.opts.figures || ZENTANGLE_PRESETS[g.zPresetKey]?.figures || ZENTANGLE_PRESETS.zen_figure.figures;
  const freshFigs = turnSet.filter((f) => !usedFigs.has(f));
  for (let k = 0; k < turnPages; k++) {
    const seed = pageSeed(baseSeed, 1000 + k, 0);
    const d = createSvgDoc({ wMm: g.paper.w, hMm: g.paper.h, meta: { seed, generator: "patrones" } });
    await generateZentangle(d, { seed, presetName: "zen_figure", overrides: { ...ZENTANGLE_PRESETS.zen_figure, seed, emptySections: true, figureName: freshFigs.length ? freshFigs[k % freshFigs.length] : figureForPage(baseSeed ^ 0x7777, k, turnSet) }, areaMm: g.inner });
    const text = isKidsBook(g) ? "¡Tu turno! Dibuja lo que quieras en cada parte." : flags.guide ? "Tu turno: dibuja en cada sección un tangle de la guía" : "Tu turno: dibuja tus propios tangles en cada sección";
    out.turn.push(appendToSvg(renderSvgToString(d), footerSvg(geo, { text, lineThicknessProfile: g.opts.lineThicknessProfile })));
  }
  return out;
}

// Figuras escondidas de una página (ids internos), leídas de su SVG.
export const hiddenIn = (svg) => [...String(svg || "").matchAll(/data-hidden="([^"]+)"/g)].map((m) => m[1]);

// pageNo(i): número de página impreso del diseño i (por defecto, i + 1).
// Se usa la lista guardada en la página: en libros grandes el SVG se libera.
export function collectHiddenSolutions(review, geo, pageNo = (i) => i + 1) {
  const rows = [];
  review.pages.forEach((page, i) => {
    const hidden = page.hidden || hiddenIn(page.svg);
    if (hidden.length) rows.push({ pageNumber: pageNo(i) || i + 1, mainFigure: page.figure ? figureNameEs(page.figure) : null, names: hidden.map(figureNameEs) });
  });
  return solutionPages(rows, geo, { kids: !!review.g && isKidsBook(review.g) });
}

// Páginas de soluciones: una entrada por página del libro («Página 31 (pez koi):
// hoja, luna ×2»), en dos columnas y en tantas hojas como hagan falta. Antes se
// cortaba en ~37 líneas aunque el texto prometía «todas las figuras».
export function solutionPages(rows, geo, { kids = false } = {}) {
  if (!rows.length) return [];
  const { w, h, m } = geo;
  const FONT = `font-family="Helvetica, Arial, sans-serif"`;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const size = kids ? 4.2 : 3.4, lh = kids ? 5.6 : 4.6, gutter = 7, colW = (w - 2 * m - gutter) / 2, top = m + 28, bottom = h - m - 2;
  const entries = rows.map((r) => {
    const count = new Map();
    r.names.forEach((n) => count.set(n, (count.get(n) || 0) + 1));
    const head = `Página ${r.pageNumber}${r.mainFigure ? ` (${r.mainFigure})` : ""}`;
    return { head, lines: wrapText([...count].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(", "), colW - 3, size) };
  });
  const sheets = [[]];
  let col = 0, y = top;
  for (const e of entries) {
    const need = (1 + e.lines.length) * lh + 1.6;
    if (y + need > bottom) { y = top; if (++col > 1) { col = 0; sheets.push([]); } }
    const x = m + col * (colW + gutter), out = sheets.at(-1);
    out.push(`<text x="${fmt(x)}" y="${fmt(y)}" ${FONT} font-size="${size}">${esc(e.head)}:</text>`);
    e.lines.forEach((l, k) => out.push(`<text x="${fmt(x + 3)}" y="${fmt(y + (k + 1) * lh)}" ${FONT} font-size="${size}" font-weight="bold">${esc(l)}</text>`));
    y += need;
  }
  return sheets.map((body, k) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/>` +
    `<text x="${fmt(w / 2)}" y="${fmt(m + 10)}" ${FONT} font-size="${w < 170 ? 6.5 : 8}" font-weight="bold" text-anchor="middle">${kids ? "¡Aquí se escondían!" : "Soluciones: figuras escondidas"}${sheets.length > 1 ? ` (${k + 1}/${sheets.length})` : ""}</text>` +
    `<text x="${fmt(w / 2)}" y="${fmt(m + 18)}" ${FONT} font-size="3.5" text-anchor="middle">${kids ? "¿Los encontraste todos?" : "Aquí están todas las figuras que se esconden en el libro"}</text>${body.join("")}</svg>`);
}

export const fmt = (n) => (Math.round(Number(n) * 100) / 100).toString();

export const extrasList = (ex) => [
  ...(ex.frontMatter || []).map((svg, i) => ({ svg, label: ["Portada", "Derechos", "Pertenece a", "Prueba de color"][i] || `Front matter ${i + 1}` })),
  ...ex.guide.map((svg, i) => ({ svg, label: `Guía ${i + 1}` })),
  ...(ex.passport ? [{ svg: ex.passport, label: "Pasaporte" }] : []),
  ...(ex.hiddenSolutions || []).map((svg, i) => ({ svg, label: i ? `Soluciones ${i + 1}` : "Soluciones" })),
  ...ex.turn.map((svg, i) => ({ svg, label: `Tu turno ${i + 1}` })),
];

export const bookSequence = (review, ex) =>
  planSequence(pageUnits(review), {
    blank: review.blank,
    guidePages: ex.guide.length,
    passport: !!ex.passport,
    turnPages: ex.turn.length,
    frontMatterPages: (ex.frontMatter || []).length,
    hiddenSolutions: (ex.hiddenSolutions || []).length,
  });

export function freeBookReview() {
  closeViewer();
  appState.bookReview?.pages.forEach((p) => p && URL.revokeObjectURL(p.url));
  appState.bookReview?.edits?.forEach((o) => o.type === "remove" && URL.revokeObjectURL(o.page.url));
  appState.bookReview?.extraUrls?.forEach((u) => URL.revokeObjectURL(u));
  appState.bookReview = null;
}

export const reviewIsFresh = () => {
  if (!appState.bookReview) return false;
  return appState.bookReview.key === bookKey(pageGeometry(), bookPlan());
};

export function updateBookButton() {
  if (appState.bookJob) return;
  const fresh = reviewIsFresh();
  const all = $("btnDownloadAll");
  if (all) all.hidden = !fresh;
  ui.btnBook.textContent = fresh
    ? `⬇ Solo el PDF (${appState.bookReview.total} págs)`
    : (appState.bookReview ? "▶ Preparar de nuevo con los cambios" : "▶ Preparar mi libro");
  // Con el libro hecho se conoce el total real (guía y páginas de soluciones incluidas).
  const lineTotal = $("bookLineTotal");
  if (lineTotal && fresh) lineTotal.textContent = String(appState.bookReview.total);
  ui.btnBook.dataset.mode = fresh ? "download" : "prepare";
  // Volver al libro desde la vista previa (también en modo rápido).
  const back = $("btnBackToBook");
  if (back) back.hidden = !fresh;
  document.dispatchEvent(new CustomEvent("zt:book")); // las fases se ponen al día
}

// Mientras se prepara el libro, cada página aparece en cuanto está dibujada y
// se ve cuánto falta. Devuelve { add(página), end(ok), fail(mensaje) }.
function startPrep(n, heading) {
  appState.renderToken++; // un render() a medias ya no pinta encima
  ui.previewPanel?.classList.add("gallery-active");
  const wrap = document.createElement("div");
  wrap.className = "book-review book-prep";
  const head = document.createElement("div");
  head.className = "book-review-head";
  const info = document.createElement("div");
  info.className = "review-info";
  const h = document.createElement("h2");
  h.textContent = heading;
  const eta = document.createElement("p");
  eta.textContent = `0 de ${n} diseños`;
  info.append(h, eta);
  head.append(info);
  const grid = document.createElement("div");
  grid.className = "gallery-grid book-grid";
  const slots = Array.from({ length: n }, (_, i) => {
    const d = document.createElement("div");
    d.className = `prep-tile${i ? "" : " next"}`;
    d.textContent = String(i + 1);
    grid.append(d);
    return d;
  });
  wrap.append(head, grid);
  ui.previewInner.replaceChildren(wrap);
  const t0 = performance.now();
  let k = 0;
  return {
    add(page) {
      const d = slots[k++];
      if (d) {
        const img = document.createElement("img");
        img.src = page.url;
        img.alt = "";
        d.classList.remove("next");
        d.replaceChildren(img);
      }
      slots[k]?.classList.add("next");
      // Las primeras páginas no bastan para estimar.
      const left = Math.round(((performance.now() - t0) / k) * (n - k) / 1000);
      const time = k < 3 || k >= n ? "" : left < 10 ? " · casi listo" : left < 60 ? ` · quedan unos ${Math.ceil(left / 10) * 10} s` : ` · quedan unos ${Math.ceil(left / 60)} min`;
      eta.textContent = k >= n ? "Montando el libro…" : `${k} de ${n} diseños${time}`;
    },
    // Cancelado: se vuelve al libro que había, si sigue al día, o al dibujo suelto.
    cancel() {
      if (reviewIsFresh()) showBookReview();
      else {
        wrap.remove();
        document.dispatchEvent(new CustomEvent("zt:preview"));
      }
    },
    fail(msg) {
      wrap.classList.remove("book-prep");
      h.textContent = "No se pudo preparar el libro";
      eta.textContent = `${msg}. Cambia algún ajuste y vuelve a intentarlo.`;
    },
  };
}

export function showBookReview() {
  const bookReview = appState.bookReview;
  if (!bookReview) return;
  appState.renderToken++; // un render() a medias ya no pinta encima de la revisión
  ui.previewPanel?.classList.add("gallery-active");
  const wrap = document.createElement("div");
  wrap.className = "book-review";
  const head = document.createElement("div");
  head.className = "book-review-head";
  const el = (tag, props = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
  };
  const button = (textContent, titleAttr, onClick, id = "") => {
    const b = el("button", { type: "button", className: "btn btn-secondary", textContent, title: titleAttr });
    if (id) b.id = id;
    b.addEventListener("click", onClick);
    return b;
  };
  const info = el("div", { className: "review-info" },
    el("h2", { id: "reviewTitle", textContent: bookTitleText() }),
    el("p", { id: "reviewCount" }),
    el("p", { id: "qSummary", className: "q-summary" }));

  const only = button("Ver solo las marcadas", "Oculta las páginas que ya están bien", () => {
    const on = wrap.classList.toggle("only-flagged");
    only.setAttribute("aria-pressed", String(on));
  }, "btnOnlyFlagged");
  only.setAttribute("aria-pressed", "false");

  const menu = el("details", { className: "menu" },
    el("summary", { className: "btn btn-secondary", textContent: "⬇ Por separado ▾", title: "Cada archivo suelto, en lugar del ZIP" }),
    el("div", { id: "nextSteps", className: "menu-list" }));
  const actions = el("div", { className: "book-review-actions" },
    button("", "Rehace solas las páginas marcadas", fixFlaggedPages, "btnFixFlagged"),
    only,
    button("↩ Deshacer", "Deshace el último diseño quitado, añadido o movido", undoEdit, "btnUndoEdit"),
    button("✍️ Textos", "Cambia título, derechos, contacto, dedicatoria y textos de la guía", () => document.dispatchEvent(new CustomEvent("zt:texts")), "btnReviewTexts"),
    button("← Ajustes", "Vuelve al dibujo suelto y a los ajustes; el libro sigue listo en «2 Revisa»", () => document.dispatchEvent(new CustomEvent("zt:preview")), "btnToSettings"),
    button("💾 Guardar", "Guarda este libro en «📚 Mis libros», en este navegador", saveCurrentBookToLibrary, "btnSaveToLibrary"),
    menu);
  head.append(info, actions);

  const grid = el("div", { id: "bookGrid", className: "gallery-grid book-grid" });
  const extrasBlock = el("section", { id: "extrasBlock", className: "extras-block" });
  wrap.append(head, grid, extrasBlock);
  ui.previewInner.replaceChildren(wrap);
  renderBookGrid();
  renderExtras();
  updateQualitySummary();
  updateNextSteps();
  if (bookReview.done.all) showKdpNext();
}

// Las páginas del libro y, al final, «Añadir un diseño».
export function renderBookGrid() {
  const grid = $("bookGrid"), review = appState.bookReview;
  if (!grid || !review) return;
  grid.replaceChildren(...review.pages.map((_, i) => bookTile(i)), addTile());
  const info = $("reviewCount");
  if (info) info.textContent = `${review.n} diseños · ${review.total} páginas en total. Toca una página para verla a tamaño real; arrástrala o usa ◀ ▶ para moverla.`;
  const undo = $("btnUndoEdit");
  if (undo) undo.hidden = !review.edits?.length;
}

// Al cambiar las páginas cambian la guía, las soluciones y el nº de páginas.
let extrasTimer = 0;
export function refreshExtras(review) {
  review.total = bookSequence(review, review.extras).length;
  renderBookGridInfo(review);
  clearTimeout(extrasTimer);
  const mine = (extrasTimer = setTimeout(async () => {
    try {
      const extras = await buildBookExtras(review);
      if (appState.bookReview !== review || extrasTimer !== mine) return;
      review.extraUrls.forEach((u) => URL.revokeObjectURL(u));
      review.extras = extras;
      review.extraUrls = extrasList(extras).map((x) => URL.createObjectURL(new Blob([x.svg], { type: "image/svg+xml" })));
      review.total = bookSequence(review, extras).length;
      renderExtras();
      renderBookGridInfo(review);
      updateNextSteps();
      updateBookButton();
    } catch (err) {
      console.error("No se pudieron rehacer las páginas extra:", err);
    }
  }, 500));
}

function renderBookGridInfo(review) {
  const info = $("reviewCount");
  if (info) info.textContent = info.textContent.replace(/^\d+ diseños · \d+ páginas/, `${review.n} diseños · ${review.total} páginas`);
}

function renderExtras() {
  const block = $("extrasBlock"), bookReview = appState.bookReview;
  if (!block || !bookReview) return;
  const extras = extrasList(bookReview.extras);
  const extraGrid = document.createElement("div");
  extraGrid.className = "gallery-grid book-grid";
  extras.forEach((x, k) => {
    const tile = document.createElement("figure");
    tile.className = "gallery-item book-tile extra";
    const img = document.createElement("img");
    img.src = bookReview.extraUrls[k];
    img.alt = x.label;
    img.dataset.extra = String(k);
    asButton(img, () => tile.classList.toggle("zoomed"));
    const cap = document.createElement("figcaption");
    const label = document.createElement("span");
    label.className = "gallery-label";
    label.textContent = x.label;
    cap.append(label);
    tile.append(img, cap);
    extraGrid.append(tile);
  });
  const title = document.createElement("h3");
  title.className = "grid-title";
  title.textContent = `Páginas que se añaden solas (${extras.length})`;
  block.replaceChildren(...(extras.length ? [title, extraGrid] : []));
}

const bookTitleText = () => ui.bookTitle?.value?.trim() || "Libro para colorear";

// Cambia un texto (título, autor, derechos, guía…) con el libro ya preparado:
// se rehacen las páginas de texto de la revisión (el PDF ya usaba los nuevos).
export function refreshBookTitle() {
  const review = appState.bookReview;
  if (!review || appState.bookJob) return;
  const geo = { w: review.g.paper.w, h: review.g.paper.h, m: review.g.marginMm };
  const texts = textsFor(review.g);
  review.extras.frontMatter = generateFrontMatter(geo, { title: bookTitleText(), author: ui.bookAuthor?.value?.trim() || "", texts, lineThicknessProfile: review.g.opts.lineThicknessProfile });
  if (review.extras.guide.length) Object.assign(review.extras, guideAndPassport(review, geo, texts));
  extrasList(review.extras).forEach(({ svg }, k) => {
    URL.revokeObjectURL(review.extraUrls[k]);
    review.extraUrls[k] = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const img = document.querySelector(`.book-tile.extra img[data-extra="${k}"]`);
    if (img) img.src = review.extraUrls[k];
  });
  if ($("reviewTitle")) $("reviewTitle").textContent = bookTitleText();
}

// Tras «Descargar todo»: qué hacer con cada archivo en KDP.
export function showKdpNext() {
  const review = appState.bookReview, head = document.querySelector(".book-review-head");
  if (!review || !head) return;
  document.querySelector(".kdp-next")?.remove();
  const g = review.g, card = document.createElement("section");
  card.className = "kdp-next";
  card.innerHTML = `<h3>✓ Libro descargado. Ahora, en KDP:</h3><ol>
    <li>Crea un libro de <strong>tapa blanda</strong> y pega título, descripción y palabras clave de la <strong>ficha</strong>.</li>
    <li>Tamaño <strong>${escapeHtml(PAPER_LABELS[g.paperKey] || g.paperKey)}</strong>, ${g.opts.kdpBleedMm ? "<strong>con sangrado</strong>" : "<strong>sin sangrado</strong>"}, tinta <strong>${review.blank ? "en blanco y negro" : "de color prémium (papel más grueso)"}</strong>.</li>
    <li>Sube el PDF <strong>libro_…</strong> como interior y <strong>portada_…</strong> como cubierta.</li>
    <li>Revisa la vista previa de KDP y guarda la <strong>receta</strong>: con ella la app rehace este mismo libro.</li></ol>`;
  head.after(card);
}

// Una imagen que se pulsa también debe funcionar con el teclado.
function asButton(img, onActivate) {
  img.tabIndex = 0;
  img.setAttribute("role", "button");
  img.addEventListener("click", onActivate);
  img.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onActivate();
  });
}

export function updateNextSteps() {
  const el = $("nextSteps");
  const bookReview = appState.bookReview;
  if (!el || !bookReview) return;
  const d = bookReview.done, flagged = flaggedPages(bookReview).length;
  const items = [
    ["PDF del interior", flagged ? `faltan ${flagged} por revisar` : `${bookReview.total} páginas`, d.pdf, () => createBook()],
    ["Portada PDF", "con el lomo calculado", d.cover, () => exclusive(downloadCover)],
    ["Ficha KDP", "título, descripción y palabras clave", d.listing, downloadListing],
    ["Ficha bilingüe", "español e inglés, con regalías", false, openBilingualListing],
    ["Receta", "para rehacer este mismo libro", d.recipe, downloadBookRecipe],
    ["Libro abierto", "PDF con páginas enfrentadas", false, downloadOpenBook],
    ["Mockups y A+", "imágenes para Amazon", false, () => exclusive(exportMockupsZip)],
  ];
  el.replaceChildren(...items.map(([label, sub, done, fn]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `${done ? "✓ " : ""}${label}`;
    b.append(Object.assign(document.createElement("small"), { textContent: sub }));
    b.addEventListener("click", fn);
    return b;
  }));
  document.dispatchEvent(new CustomEvent("zt:book"));
}

function openBilingualListing() {
  // La ficha vive en «Vender», y en móvil la tapa la revisión.
  openTab("stepListing");
  document.dispatchEvent(new CustomEvent("zt:preview"));
  const step = $("stepListing");
  if (step) {
    step.open = true;
    setTimeout(() => step.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
  }
  $("btnBilingualListing")?.click();
}

// Marcada = no pasa el control y nadie la aceptó a mano en el visor.
export const isFlagged = (p) => !!(p && p.quality && !p.quality.ok && !p.accepted);
export const flaggedPages = (review) => review.pages.map((p, i) => (isFlagged(p) ? i : -1)).filter((i) => i >= 0);

// Acepta una página marcada tal como está (queda anotado en la receta).
export function acceptBookPage(i) {
  const review = appState.bookReview;
  const page = review?.pages[i];
  if (!page || appState.bookJob) return;
  page.accepted = true;
  document.querySelector(`.book-tile[data-index="${i}"]`)?.replaceWith(bookTile(i));
  updateQualitySummary();
  saveCurrentBook(review);
  const left = flaggedPages(review).length;
  ui.status.textContent = `✓ Diseño ${i + 1} aceptado tal como está` + (left ? ` · quedan ${left} marcada${left > 1 ? "s" : ""}` : " · ya puedes descargar el PDF");
}

export function updateQualitySummary() {
  const el = $("qSummary"), fix = $("btnFixFlagged");
  const bookReview = appState.bookReview;
  if (!bookReview || !el) return;
  const flagged = flaggedPages(bookReview);
  const measured = bookReview.pages.filter((p) => p.quality).length;
  el.className = `q-summary${flagged.length ? " warn" : ""}`;
  el.textContent = !measured ? "" : flagged.length
    ? `Control de calidad: ${measured - flagged.length} páginas bien · ${flagged.length} marcada${flagged.length > 1 ? "s" : ""} (zonas donde no cabe la punta del rotulador).`
    : `Control de calidad: las ${measured} páginas pasan.`;
  if (fix) {
    fix.hidden = !flagged.length;
    fix.textContent = `🛠 Arreglar ${flagged.length === 1 ? "la marcada" : `las ${flagged.length} marcadas`}`;
    fix.disabled = !!appState.bookJob;
  }
  const only = $("btnOnlyFlagged");
  if (only) {
    only.hidden = !flagged.length || flagged.length === bookReview.pages.length;
    if (!flagged.length) document.querySelector(".book-review")?.classList.remove("only-flagged");
  }
  updateNextSteps();
}

export async function fixFlaggedPages() {
  await pagesSettled();
  if (!appState.bookReview || appState.bookJob) return;
  const review = appState.bookReview;
  // Las fijadas no se tocan: el usuario las eligió. Se cambian o aceptan a mano.
  const flagged = flaggedPages(review).filter((i) => !review.pages[i].pinned);
  if (!flagged.length) {
    if (flaggedPages(review).length) ui.status.textContent = "Las páginas marcadas están fijadas (📌): cámbialas con ↻ o pulsa «✓ Aceptar»";
    return;
  }
  const job = (appState.bookJob = { cancelled: false });
  const release = lockButtons();
  ui.btnBook.textContent = "✖ Detener";
  let fixed = 0, done = 0;
  try {
    for (const i of flagged) {
      if (job.cancelled || appState.bookReview !== review) break;
      const tile = document.querySelector(`.book-tile[data-index="${i}"]`);
      tile?.classList.add("busy");
      ui.status.textContent = `Arreglando la página ${i + 1} (${done + 1} de ${flagged.length})…`;
      const old = review.pages[i], slot = slotOf(old, i);
      let best = old, tries = old.tries || 0;
      const score = (p) => qualityScore(p.quality, p.quality.maxBad);
      // Hasta 6 semillas nuevas: con 3 quedaban páginas marcadas que una
      // cuarta o quinta semilla resolvía. Solo cambia la semilla, así la
      // receta reproduce el libro exacto.
      for (let a = 0; a < 6 && !best.quality.ok && !job.cancelled; a++) {
        tries++;
        const cand = await makeBookPage(review.g, pageSeed(review.baseSeed, slot, tries), slot, review.baseSeed, review, { pick: old.pick, level: old.level });
        cand.tries = tries;
        if (score(cand) < score(best)) {
          if (best !== old) URL.revokeObjectURL(best.url);
          best = cand;
        } else {
          URL.revokeObjectURL(cand.url);
        }
        await new Promise((r) => setTimeout(r, 0));
      }
      if (appState.bookReview !== review) {
        if (best !== old) URL.revokeObjectURL(best.url);
        break;
      }
      if (best !== old) {
        best.history = historyWith(old, i);
        keepOrDropSvg(review, best, svgSize(old));
        review.pages[i] = best;
        URL.revokeObjectURL(old.url);
      }
      if (best.quality.ok) fixed++;
      done++;
      refreshTile(i);
    }
    await saveCurrentBook(review); // sin esto, al recargar volvían las páginas sin arreglar
    const left = flaggedPages(review).length;
    ui.status.textContent = (flagged.length === 1 && fixed ? "✓ La página marcada quedó arreglada" : `✓ ${fixed} de ${flagged.length} páginas arregladas`) + (left ? (left === 1 ? " · 1 sigue marcada: ábrela para ver las zonas en rojo y cámbiala con ↻ o pulsa «✓ Aceptar»" : ` · ${left} siguen marcadas: ábrelas para ver las zonas en rojo y cámbialas con ↻ o pulsa «✓ Aceptar»`) : "");
  } catch (err) {
    ui.status.textContent = `✗ No se pudieron arreglar las páginas: ${err.message}`;
    console.error("Error al arreglar páginas:", err);
  } finally {
    appState.bookJob = null;
    release();
    updateBookButton();
    updateQualitySummary();
  }
}

import { ENGINE_VERSION } from "../core/engineVersion.js";
import { recipeProblem } from "../core/bookRecipes.js";
export { ENGINE_VERSION };

export function bookRecipe(review) {
  const { g, n, blank, flags, baseSeed, pages, total } = review;
  return {
    app: "generador-libros-colorear",
    recipeVersion: 1,
    engineVersion: ENGINE_VERSION,
    createdAt: new Date().toISOString(),
    paper: { key: g.paperKey, wMm: g.paper.w, hMm: g.paper.h },
    marginMm: g.marginMm,
    style: g.zPresetKey,
    opts: printSafeOpts(g.opts),
    designs: n,
    ...(review.planN && review.planN !== n ? { planDesigns: review.planN } : {}),
    blankBacks: blank,
    flags,
    baseSeed,
    title: ui.bookTitle?.value?.trim() || null,
    author: ui.bookAuthor?.value?.trim() || null,
    texts: readBookTexts(),
    totalPages: total,
    pages: pages.map((p, i) => ({
      design: i + 1,
      kind: p.kind,
      seed: p.seed,
      slot: slotOf(p, i),
      tries: p.tries || 0,
      ...(p.accepted && p.quality && !p.quality.ok ? { accepted: true } : {}),
      ...(p.pick ? { pick: p.pick } : {}),
      ...(p.level != null ? { level: p.level } : {}),
      style: p.presetName,
      figure: p.figure || null,
      tangles: p.tangles || [],
      quality: p.quality
        ? {
            bad: p.quality.bad,
            ink: p.quality.ink,
            ok: p.quality.ok,
            ...(p.quality.coverage != null ? { coverage: p.quality.coverage, layout: p.quality.layout } : {}),
            ...(p.quality.contrast != null ? { contrast: p.quality.contrast, densityInside: p.quality.densityInside, densityOutside: p.quality.densityOutside } : {})
          }
        : null
    })),
  };
}

export function downloadBookRecipe() {
  const bookReview = appState.bookReview;
  if (!bookReview) return;
  const r = bookReview;
  downloadTextFile(`receta_libro_${r.n}disenos_${r.g.paperKey}_seed${r.baseSeed}.json`, JSON.stringify(bookRecipe(r), null, 2), "application/json;charset=utf-8");
  r.done.recipe = true;
  updateNextSteps();
  ui.status.textContent = "✓ Receta descargada: guárdala junto al PDF";
}

// Dificultad de un libro guardado o de una receta.
export function restoreLevelsToUI(flags, opts) {
  if (ui.bookProgressive) ui.bookProgressive.checked = !!flags?.progressive;
  const [a, b] = flags?.levels || [1, 5];
  if (ui.bookLevelMin) ui.bookLevelMin.value = String(a);
  if (ui.bookLevelMax) ui.bookLevelMax.value = String(b);
  if (ui.zLevel) ui.zLevel.value = Number.isFinite(opts?.difficulty) ? String(levelInfo(opts.difficulty).level) : "";
  // Solo se marca si la receta se aparta del estilo.
  const own = ZENTANGLE_PRESETS[ui.zPreset?.value]?.figureGroups;
  if (ui.zGroups) ui.zGroups.value = opts?.figureGroups && opts.figureGroups !== own ? opts.figureGroups : "";
  syncLevelUI();
}

// El tramo de niveles solo se ve si el libro es progresivo, y entonces manda él.
export function syncLevelUI() {
  const on = !!ui.bookProgressive?.checked, range = document.getElementById("bookLevelRange"), hint = document.getElementById("zLevelHint");
  if (range) range.hidden = !on;
  if (hint) hint.textContent = on
    ? "En la vista previa se usa este nivel; en el libro manda «Dificultad progresiva», en el paso Libro."
    : "Más nivel: patrones más finos, más piezas y más tiempo por página.";
}

export function restoreOptsToUI(opts) {
  if (!opts) return;
  // Figuras desmarcadas: la lista del libro manda sobre la del navegador.
  const all = ZENTANGLE_PRESETS[ui.zPreset.value]?.figures;
  if (all && Array.isArray(opts.figures)) {
    all.forEach((f) => (opts.figures.includes(f) ? appState.excludedFigures.delete(f) : appState.excludedFigures.add(f)));
    renderFigureSelector();
  }
  const set = (el, v) => { if (el && v !== undefined && v !== null) el.value = String(v); };
  const setBool = (el, v) => { if (el && v !== undefined) el.value = v ? "1" : "0"; };
  set(ui.cellCount, opts.cellCount);
  set(ui.minCellSizeMm, opts.minCellSizeMm);
  set(ui.cellBorderWidthMm, opts.cellBorderWidthMm);
  set(ui.patternStrokeMm, opts.patternStrokeMm);
  set(ui.lineThicknessProfile, opts.lineThicknessProfile);
  set(ui.minGapMm, opts.minGapMm);
  set(ui.whiteSpaceMm, opts.whiteSpaceMm);
  set(ui.sketchy, opts.sketchy);
  set(ui.maxPatternPassesPerCell, opts.maxPatternPassesPerCell);
  set(ui.patternSkipProb, opts.patternSkipProb);
  setBool(ui.rotatePatterns, opts.rotatePatterns);
  set(ui.rotationSet, opts.rotationSet);
  setBool(ui.innerOrganicBorderEnabled, opts.innerOrganicBorderEnabled);
  set(ui.innerOrganicBorderInsetMm, opts.innerOrganicBorderInsetMm);
  set(ui.innerOrganicJitterMm, opts.innerOrganicJitterMm);
  set(ui.innerOrganicRoundMm, opts.innerOrganicRoundMm);
  set(ui.patternFamily, opts.patternFamily || "");
  set(ui.focalStrength, opts.focalStrength);
  set(ui.rotationJitterDeg, opts.rotationJitterDeg);
  set(ui.kdpBleedMm, opts.kdpBleedMm);
  if (ui.showSafeZone && opts.showSafeZone !== undefined) ui.showSafeZone.checked = !!opts.showSafeZone;
  setBool(ui.paperTextureEnabled, opts.paperTextureEnabled);
  setBool(ui.cellShadowEnabled, opts.cellShadowEnabled);
  if (ui.fillDeadSpace && opts.fillDeadSpace !== undefined) ui.fillDeadSpace.checked = !!opts.fillDeadSpace;
  if (ui.samplerLayout) set(ui.samplerLayout, opts.samplerLayout);
  if (ui.samplerEdge) set(ui.samplerEdge, opts.samplerEdge);
  if (ui.samplerIconMode) set(ui.samplerIconMode, opts.samplerIconMode);
}

export function loadBookRecipe() {
  const input = $("inputRecipe");
  if (!input) return;
  input.value = "";
  input.click();
}

export async function handleRecipeFile(file) {
  if (!file || jobRunning()) return;
  try {
    const text = await file.text();
    let recipe;
    try { recipe = JSON.parse(text); } catch { throw new Error("el archivo no es un JSON válido"); }
    await openRecipe(recipe);
  } catch (err) {
    ui.status.textContent = `✗ No se pudo cargar la receta: ${err.message}`;
    console.error("Error al cargar receta:", err);
  }
}

// Con un trabajo en marcha no se abre otro libro: los dos se mezclaban.
function jobRunning() {
  if (!appState.bookJob && !appState.exporting) return false;
  sayBusy();
  return true;
}

// Abre una receta de libro o de partida, venga de un archivo o de «Mis libros».
export async function openRecipe(recipe) {
  if (jobRunning()) return;
  const problem = recipeProblem(recipe);
  if (problem) {
    ui.status.textContent = `✗ ${problem}`;
    return;
  }
  if (recipe.kind === "plan") {
    // Receta de partida (lote o volumen 2): fija los ajustes y prepara el libro.
    if (!applyRecipeSettings(recipe)) return;
    ui.status.textContent = `Receta de partida: preparando ${recipe.designs} diseños con el código ${recipe.baseSeed}…`;
    if (await prepareBook()) await autoFixIfNeeded();
    return;
  }
  await restoreBookFromRecipe(recipe);
}

// Pasa a la interfaz los ajustes de una receta (papel, estilo, opciones del
// libro y semilla). Devuelve false si el estilo ya no existe.
export function applyRecipeSettings(recipe) {
  if (recipe.paper.key && PAPER_SIZES_MM[recipe.paper.key]) {
    ui.paper.value = recipe.paper.key;
  }
  ui.marginMm.value = String(recipe.marginMm ?? 12.7);
  if (ui.zPreset.querySelector(`option[value="${recipe.style}"]`) || isRandomKey(recipe.style)) {
    ui.zPreset.value = recipe.style;
  } else {
    ui.status.textContent = `✗ El estilo «${recipe.style}» ya no está disponible en esta versión`;
    return false;
  }
  ui.bookPages.value = String(recipe.designs);
  ui.bookBlank.value = recipe.blankBacks ? "1" : "0";
  restoreLevelsToUI(recipe.flags, recipe.opts);
  if (ui.bookGuide) ui.bookGuide.checked = !!recipe.flags?.guide;
  if (ui.bookSpreads) ui.bookSpreads.checked = !!recipe.flags?.spreads;
  if (ui.bookTurn) ui.bookTurn.checked = !!recipe.flags?.turn;
  ui.seed.value = String(recipe.baseSeed);
  syncListingTheme();

  applyPresetToUI(recipe.style, { force: true });
  restoreOptsToUI(recipe.opts);

  // Los ajustes de la receta son de este libro, no gustos del usuario: si se
  // marcaran como «tocados», el siguiente tipo de libro los heredaría. En las
  // mezclas el trazo a mano solo cuenta si está marcado.
  appState.touched.clear();
  if (isRandomKey(recipe.style) && recipe.opts?.sketchy !== undefined) appState.touched.add("sketchy");
  if (recipe.title && ui.bookTitle) {
    ui.bookTitle.value = recipe.title;
  }
  if (recipe.author && ui.bookAuthor) ui.bookAuthor.value = recipe.author;
  // Los libros guardados antes de poder editar textos no traen ninguno: se
  // conservan los actuales.
  if (recipe.texts) Object.entries(TEXT_FIELDS).forEach(([key, id]) => { if ($(id)) $(id).value = recipe.texts[key] ?? ""; });

  appState.stylePicker?.sync();
  showCurrentStyle();
  updateBookSummary();
  saveSettings();
  return true;
}

export async function restoreBookFromRecipe(recipe) {
  if (!applyRecipeSettings(recipe)) return;

  const plan = bookPlan();
  const g = pageGeometry();
  const key = bookKey(g, plan);
  const planN = recipe.planDesigns || recipe.designs;
  let engineNote = "";
  if (recipe.engineVersion && recipe.engineVersion !== ENGINE_VERSION) {
    engineNote = ` · ⚠ Receta de otra versión del motor de dibujo (${recipe.engineVersion}; ahora ${ENGINE_VERSION}): las páginas pueden verse distintas del libro original`;
  }
  const baseSeed = recipe.baseSeed >>> 0;

  const job = (appState.bookJob = { cancelled: false });
  const release = lockButtons();
  const review = {
    key,
    g,
    n: recipe.pages.length,
    planN,
    blank: recipe.blankBacks,
    flags: { ...recipe.flags },
    units: designUnits(planN, { spreads: !!recipe.flags?.spreads }),
    turnPages: plan.turnPages,
    baseSeed,
    pages: [],
    extras: { guide: [], passport: null, turn: [], frontMatter: [] },
    extraUrls: [],
    total: 0,
    done: {},
  };

  ui.btnBook.textContent = "✖ Cancelar";
  ui.bookBar.hidden = false;
  ui.bookBar.value = 0;
  const prep = startPrep(recipe.pages.length, "Abriendo tu receta");

  try {
    for (let i = 0; i < recipe.pages.length; i++) {
      if (job.cancelled) {
        review.pages.forEach((p) => URL.revokeObjectURL(p.url));
        prep.cancel();
        ui.status.textContent = "Carga de receta cancelada";
        return;
      }
      const rp = recipe.pages[i];
      const page = await makeBookPage(g, rp.seed, slotOf(rp, i), baseSeed, review, { pick: rp.pick, level: rp.level });
      page.tries = rp.tries || 0;
      page.accepted = !!rp.accepted;
      keepOrDropSvg(review, page);
      review.pages.push(page);
      prep.add(review.pages[i]);
      ui.bookBar.value = (i + 1) / recipe.pages.length;
      ui.btnBook.textContent = `✖ Cancelar (${i + 1}/${recipe.pages.length})`;
      ui.status.textContent = `Cargando receta… diseño ${i + 1} de ${recipe.pages.length}`;
      await new Promise((r) => setTimeout(r, 0));
    }
    review.extras = await buildBookExtras(review);
    review.extraUrls = extrasList(review.extras).map((x) => URL.createObjectURL(new Blob([x.svg], { type: "image/svg+xml" })));
    review.total = bookSequence(review, review.extras).length;
    freeBookReview(); // el libro anterior se conserva hasta que el nuevo está listo
    appState.bookReview = review;
    showBookReview();
    await saveCurrentBook(review);
    const nFlag = flaggedPages(review).length;
    ui.status.textContent = `✓ Receta cargada: ${review.n} diseños (${review.total} páginas) restaurados` + (nFlag ? ` · ${nFlag} marcada${nFlag > 1 ? "s" : ""} por calidad: arréglalas, cámbialas o acéptalas antes del PDF` : " · puedes descargar el PDF directamente") + engineNote;
  } catch (err) {
    review.pages.forEach((p) => URL.revokeObjectURL(p.url));
    prep.fail(err.message);
    ui.status.textContent = `✗ Error al restaurar la receta: ${err.message}`;
    console.error("Error al restaurar receta:", err);
  } finally {
    appState.bookJob = null;
    ui.bookBar.hidden = true;
    release();
    updateBookButton();
    updateQualitySummary();
  }
}

export function bookTile(i) {
  const bookReview = appState.bookReview;
  const page = bookReview.pages[i];
  const tile = document.createElement("figure");
  const flagged = isFlagged(page);
  tile.className = `gallery-item book-tile${page.kind === "spread" ? " spread" : ""}${flagged ? " flagged" : ""}${page.pinned ? " pinned" : ""}`;
  tile.dataset.index = String(i);
  const img = document.createElement("img");
  img.src = page.url;
  img.alt = `Diseño ${i + 1}`;
  img.title = "Ver a tamaño real";
  img.setAttribute("aria-label", `Ver el diseño ${i + 1} a tamaño real`);
  asButton(img, () => openViewer(i));
  const cap = document.createElement("figcaption");
  const label = document.createElement("span");
  label.className = "gallery-label";
  const style = isRandomKey(bookReview.g.zPresetKey) ? ` · ${styleLabel(page.presetName)}` : "";
  // Nivel impreso en el pie: el de la posición con la que se generó.
  const own = difficultyOf(bookReview, page, i), lv = own === null ? "" : ` · nivel ${levelInfo(own).level}`;
  label.textContent = `${i + 1}${page.kind === "spread" ? " · doble página" : ""}${page.tries ? ` · cambio ${page.tries}` : ""}${style}${lv}`;
  const btns = document.createElement("div");
  btns.className = "tile-btns";
  const redo = document.createElement("button");
  redo.type = "button";
  redo.className = "btn btn-secondary tile-redo";
  redo.textContent = "↻ Cambiar";
  redo.title = "Otra versión del mismo dibujo, al instante";
  redo.setAttribute("aria-label", `Cambiar el diseño ${i + 1} por otro`);
  redo.addEventListener("click", () => replaceBookPage(i));
  const choose = document.createElement("button");
  choose.type = "button";
  choose.className = "btn btn-secondary tile-pick";
  choose.textContent = "🎨 Elegir";
  choose.title = "Ver 6 propuestas y elegir figura o estilo";
  choose.setAttribute("aria-label", `Elegir otro dibujo para el diseño ${i + 1}`);
  choose.addEventListener("click", () => openChooser(i));
  btns.append(redo, choose);

  if (page.history && page.history.length) {
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "btn btn-secondary tile-undo";
    undo.textContent = "← Deshacer";
    undo.setAttribute("aria-label", `Deshacer el cambio del diseño ${i + 1}`);
    undo.title = `Deshacer cambio (quedan ${page.history.length} versión${page.history.length > 1 ? "es" : ""})`;
    undo.addEventListener("click", () => undoBookPage(i));
    btns.append(undo);
  }

  if (flagged) {
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "btn btn-secondary tile-accept";
    ok.textContent = "✓ Aceptar";
    ok.title = "Mirada a tamaño real y está bien: incluirla así en el libro";
    ok.addEventListener("click", () => acceptBookPage(i));
    btns.append(ok);
  }

  btns.append(tileTools(i, bookReview, () => togglePinPage(i)));
  makeDraggable(tile, i);

  if (page.quality) {
    const badge = document.createElement("span");
    badge.className = `q-badge${flagged ? " bad" : ""}`;
    badge.textContent = flagged ? "⚠ revisar" : page.accepted && !page.quality.ok ? "✓ aceptada" : "✓";
    const covInfo = page.quality.coverage != null ? ` · cobertura ${Math.round(page.quality.coverage * 100)}%` : "";
    const contInfo = page.quality.contrast != null ? ` · contraste ${page.quality.contrast >= 0 ? "+" : ""}${page.quality.contrast}` : "";
    badge.title = flagged || page.accepted ? page.quality.reasons.join(" · ") : `Calidad correcta (${page.quality.bad} zonas diminutas${covInfo}${contInfo})`;
    cap.append(label, badge, btns);
  } else {
    cap.append(label, btns);
  }
  tile.append(img, cap);
  if (pageWork.has(page)) tileBusy(tile, pageWork.get(page).text);
  return tile;
}

// Versiones anteriores de una página (hasta 5) más la actual, para «← Deshacer».
export const historyWith = (old, i) => [
  ...(old.history || []),
  { seed: old.seed, slot: slotOf(old, i), tries: old.tries || 0, presetName: old.presetName, figure: old.figure, quality: old.quality, accepted: !!old.accepted, ...(old.pick ? { pick: old.pick } : {}), ...(old.level != null ? { level: old.level } : {}) },
].slice(-5);

// El reemplazo conserva el puesto con que se generó la página (slot): estilo,
// figura y nivel dependen de él. Con la posición visible, en cuanto el modo
// escaparate movía páginas, ↻ cambiaba también el estilo y repetía figuras vecinas.
// Con la página a medio generar se bloquean todos sus botones: «Deshacer» y
// «Fijar» seguían activos y una segunda pulsación rápida se perdía.
const tileBusy = (tile, text) => {
  tile.classList.add("busy");
  tile.querySelectorAll(".tile-btns button").forEach((b) => (b.disabled = true));
  tile.querySelector(".tile-redo").textContent = text;
};
const tileAt = (i) => document.querySelector(`#bookGrid .book-tile[data-index="${i}"]`);
const refreshTile = (i) => { if (i >= 0) tileAt(i)?.replaceWith(bookTile(i)); };

// Redibuja la página i. Mientras tanto se pueden quitar o mover otras: al acabar
// se busca la página por lo que es, no por el puesto que tenía (el dibujo nuevo
// caía sobre su vecina). done(nueva, vieja) la completa.
async function redrawPage(i, text, draw, done) {
  const review = appState.bookReview, old = review?.pages[i];
  if (!old || appState.bookJob || pageWork.has(old)) return;
  const work = (async () => {
    const page = await draw(review, old);
    const at = appState.bookReview === review ? review.pages.indexOf(old) : -1;
    if (at < 0) { URL.revokeObjectURL(page.url); return; } // la quitaron o hay otro libro
    done(page, old, at);
    keepOrDropSvg(review, page, svgSize(old));
    review.pages[at] = page;
    URL.revokeObjectURL(old.url);
    return { page, at };
  })();
  pageWork.set(old, work);
  work.text = text;
  if (tileAt(i)) tileBusy(tileAt(i), text);
  let made = null, error = null;
  try { made = await work; } catch (err) { error = err; console.error("Error al redibujar la página:", err); }
  pageWork.delete(old);
  if (appState.bookReview !== review) return;
  if (error) {
    refreshTile(review.pages.indexOf(old));
    ui.status.textContent = `✗ No se pudo redibujar el diseño ${review.pages.indexOf(old) + 1}: ${error.message}`;
    return;
  }
  if (!made) return;
  review.done = {};
  refreshTile(made.at);
  refreshExtras(review);
  updateQualitySummary();
  saveCurrentBook(review);
  return made;
}

export async function replaceBookPage(i) {
  const made = await redrawPage(i, "Generando…", (review, old) => {
    const slot = slotOf(old, i);
    return makeBookPage(review.g, pageSeed(review.baseSeed, slot, (old.tries || 0) + 1), slot, review.baseSeed, review, { pick: old.pick, level: old.level });
  }, (page, old, at) => {
    page.tries = (old.tries || 0) + 1;
    page.history = historyWith(old, at);
    page.pinned = !!old.pinned;
  });
  const q = made?.page.quality;
  if (made) ui.status.textContent = `✓ Diseño ${made.at + 1} reemplazado` + (q && !q.ok ? ` · sigue marcado: ${q.reasons.join(" · ")}` : "");
}

export async function undoBookPage(i) {
  const prev = appState.bookReview?.pages[i]?.history?.at(-1);
  if (!prev) return;
  const made = await redrawPage(i, "Deshaciendo…", (review) => regenBookPage(review, i, prev), (page, old) => {
    page.tries = prev.tries;
    page.history = old.history.slice(0, -1);
    page.accepted = !!prev.accepted;
    page.pinned = old.pinned;
  });
  if (made) ui.status.textContent = `✓ Diseño ${made.at + 1} restaurado a la versión anterior`;
}

export function togglePinPage(i) {
  if (!appState.bookReview) return;
  const page = appState.bookReview.pages[i];
  page.pinned = !page.pinned;
  const tile = document.querySelector(`.book-tile[data-index="${i}"]`);
  if (tile) tile.replaceWith(bookTile(i));
  saveCurrentBook(appState.bookReview);
  ui.status.textContent = page.pinned
    ? `📌 Diseño ${i + 1} fijado: sobrevivirá a «Preparar de nuevo»`
    : `Diseño ${i + 1} desfijado`;
}

export function pageShowcaseScore(page) {
  return showcaseScore(page.quality || {});
}

export function applyShowcaseOrder(review) {
  if (!review?.pages?.length) return;
  if (!$("showcaseMode")?.checked) return;
  const progressive = !!review.flags?.progressive;
  // Las dobles páginas no se mueven: la secuencia del PDF las espera en su sitio.
  const order = showcaseOrder(review.pages.map((page) => ({ score: pageShowcaseScore(page), pinned: !!page.pinned || page.kind === "spread", group: page.quality?.layout === "scene" })), { count: progressive ? Math.min(4, Math.ceil(review.pages.length / 3)) : 4, windowFraction: progressive ? 1 / 3 : 1 });
  review.pages = order.map((i) => review.pages[i]);
}

// Diseño i del libro, distinto de los anteriores: si se parece demasiado
// (≥ NEAR_DUP) a otra página ya hecha, prueba hasta 3 semillas más y se queda
// con la menos parecida (si empata en parecido, con la de mejor calidad).
// Solo cambia la semilla (queda en «tries»), así la receta lo reproduce.
export async function distinctBookPage(g, i, baseSeed, review) {
  const prev = review.pages.map((p) => p.quality?.fp).filter(Boolean);
  let best = await makeBookPage(g, pageSeed(baseSeed, i, 0), i, baseSeed, review);
  best.tries = 0;
  if (!best.quality?.fp || !prev.length) return best;
  let bestSim = maxSimilarity(best.quality.fp, prev).sim;
  for (let t = 1; t <= 3 && bestSim >= NEAR_DUP; t++) {
    const cand = await makeBookPage(g, pageSeed(baseSeed, i, t), i, baseSeed, review);
    cand.tries = t;
    const sim = maxSimilarity(cand.quality.fp, prev).sim;
    const better = sim < NEAR_DUP ? bestSim >= NEAR_DUP || (cand.quality.ok && !best.quality.ok) : sim < bestSim;
    if (better) { URL.revokeObjectURL(best.url); best = cand; bestSim = sim; } else URL.revokeObjectURL(cand.url);
  }
  return best;
}

// Prepara el libro con los ajustes actuales. true = quedó listo para revisar;
// false = cancelado o con error (y el libro anterior, si había, sigue ahí).
export async function prepareBook() {
  const plan = bookPlan();
  const { n, blank } = plan;
  const g = pageGeometry();
  const baseSeed = g.opts.seed >>> 0;
  const job = (appState.bookJob = { cancelled: false });
  const release = lockButtons();

  const oldPinned = appState.bookReview
    ? appState.bookReview.pages.map((p, idx) => ({ ...p, _origIndex: idx })).filter((p) => p.pinned)
    : [];

  // Puestos de las páginas nuevas: los que no ocupa una fijada. Si una fijada se
  // movió, el diseño de su puesto original salía dos veces.
  const kept = oldPinned.filter((p) => p._origIndex < n), usedSlots = new Set(kept.map((p) => slotOf(p, p._origIndex)));
  const freeSlots = Array.from({ length: n + kept.length }, (_, s) => s).filter((s) => !usedSlots.has(s));

  const review = {
    key: bookKey(g, plan),
    g,
    n,
    blank,
    flags: plan.flags,
    planN: n,
    units: plan.units,
    turnPages: plan.turnPages,
    baseSeed,
    pages: [],
    extras: { guide: [], passport: null, turn: [], frontMatter: [] },
    extraUrls: [],
    total: 0,
    done: {},
  };
  ui.btnBook.textContent = "✖ Cancelar";
  ui.bookBar.hidden = false;
  ui.bookBar.value = 0;
  const prep = startPrep(n, "Preparando tu libro");
  try {
    for (let i = 0; i < n; i++) {
      if (job.cancelled) {
        review.pages.forEach((p) => URL.revokeObjectURL(p.url));
        prep.cancel();
        ui.status.textContent = "Preparación cancelada";
        return false;
      }
      const pinned = oldPinned.find((p) => p._origIndex === i);
      if (pinned) {
        const restored = await makeBookPage(g, pinned.seed, slotOf(pinned, i), baseSeed, review, { pick: pinned.pick, level: pinned.level });
        restored.tries = pinned.tries;
        restored.history = pinned.history;
        restored.pinned = true;
        restored.accepted = !!pinned.accepted;
        keepOrDropSvg(review, restored);
        review.pages.push(restored);
      } else {
        const page = await distinctBookPage(g, freeSlots.shift(), baseSeed, review);
        keepOrDropSvg(review, page);
        review.pages.push(page);
      }
      prep.add(review.pages[i]);
      ui.bookBar.value = (i + 1) / n;
      ui.btnBook.textContent = `✖ Cancelar (${i + 1}/${n})`;
      ui.status.textContent = `Preparando libro… diseño ${i + 1} de ${n}`;
      await new Promise((r) => setTimeout(r, 0));
    }

    applyShowcaseOrder(review);

    review.extras = await buildBookExtras(review);
    review.extraUrls = extrasList(review.extras).map((x) => URL.createObjectURL(new Blob([x.svg], { type: "image/svg+xml" })));
    review.total = bookSequence(review, review.extras).length;
    freeBookReview(); // el libro anterior se conserva hasta que el nuevo está listo
    appState.bookReview = review;
    showBookReview();
    await saveCurrentBook(review);
    const cont = $("btnContinueBook");
    if (cont) cont.hidden = true; // «último libro» ya es este
    const nFlag = flaggedPages(review).length;
    const nPinned = oldPinned.length;
    const figCheck = verifyNoExcludedFigures(review);
    const figWarn = !figCheck.ok ? ` · ⚠ ${figCheck.violations.length} figura${figCheck.violations.length > 1 ? "s" : ""} excluida${figCheck.violations.length > 1 ? "s" : ""} encontrada${figCheck.violations.length > 1 ? "s" : ""}` : "";
    ui.status.textContent = `✓ ${n} diseños listos (${review.total} páginas)` + (nPinned ? ` · ${nPinned} fijad${nPinned === 1 ? "a" : "as"}` : "") + (nFlag ? ` · ${nFlag} marcada${nFlag > 1 ? "s" : ""} por calidad: pulsa «🛠 Arreglar»` : " · todas pasan el control de calidad") + figWarn;
    return true;
  } catch (err) {
    review.pages.forEach((p) => URL.revokeObjectURL(p.url));
    prep.fail(err.message);
    ui.status.textContent = `✗ No se pudo preparar el libro: ${err.message}`;
    console.error("Error al preparar libro:", err);
    return false;
  } finally {
    appState.bookJob = null;
    ui.bookBar.hidden = true;
    release();
    updateBookButton();
    updateQualitySummary();
  }
}

export async function onBookButton() {
  if (appState.bookJob) {
    appState.bookJob.cancelled = true;
    ui.status.textContent = "Cancelando…";
    return;
  }
  if (reviewIsFresh()) return createBook();
  if (await prepareBook()) await autoFixIfNeeded();
}

async function autoFixIfNeeded() {
  if (ui.bookAutoFix?.checked && appState.bookReview && flaggedPages(appState.bookReview).length) {
    await fixFlaggedPages();
  }
}

export function renderFigureSelector() {
  const container = $("figureSelector"), box = $("figureBox");
  if (!container) return;
  const preset = ZENTANGLE_PRESETS[ui.zPreset.value];
  const allFigs = preset?.figures;
  const groups = $("zGroupsRow");
  if (groups) groups.hidden = !groupsApply(ui.zPreset.value);
  // Páginas de patrones (flujo, mandala): no dibujan figuras.
  if (!preset?.figures?.length || preset.flowPage) {
    if (box) box.hidden = true;
    updateFigureSummary();
    return;
  }
  if (box) box.hidden = false;
  container.innerHTML = "";
  container.setAttribute("role", "group");
  container.setAttribute("aria-labelledby", "figureSelectorTitle");
  const title = document.createElement("p");
  title.id = "figureSelectorTitle";
  title.className = "hint";
  title.style.margin = "0 0 8px";
  title.textContent = "Desmarca las que no quieras en el libro.";
  container.append(title);
  const grid = document.createElement("div");
  grid.className = "figure-grid";
  allFigs.forEach((figId) => {
    const label = document.createElement("label");
    label.className = "figure-check";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !appState.excludedFigures.has(figId);
    cb.dataset.figure = figId;
    cb.addEventListener("change", () => {
      if (cb.checked) appState.excludedFigures.delete(figId);
      else appState.excludedFigures.add(figId);
      if (allFigs.every((f) => appState.excludedFigures.has(f))) {
        appState.excludedFigures.delete(figId);
        cb.checked = true;
        ui.status.textContent = "⚠ Deja al menos una figura marcada";
        return;
      }
      saveSettings();
      updateFigureSummary();
      updateBookSummary(); // un libro ya preparado con otras figuras deja de estar al día
      document.dispatchEvent(new CustomEvent("zt:preview"));
    });
    const span = document.createElement("span");
    const name = figureNameEs(figId);
    span.textContent = name.charAt(0).toUpperCase() + name.slice(1);
    label.append(cb, span);
    grid.append(label);
  });
  container.append(grid);
  updateFigureSummary();
}

export function updateFigureSummary() {
  const el = $("figureSummary");
  if (!el) return;
  const preset = ZENTANGLE_PRESETS[ui.zPreset.value];
  const allFigs = preset?.flowPage ? [] : preset?.figures || [];
  if (!allFigs.length) {
    el.textContent = "";
    return;
  }
  const included = allFigs.filter((f) => !appState.excludedFigures.has(f)).length;
  const excluded = allFigs.length - included;
  el.textContent = excluded ? `${included} de ${allFigs.length}` : `todas (${included})`;
}

export function verifyNoExcludedFigures(review) {
  const allowed = review.g?.opts?.figures;
  if (!allowed || !appState.excludedFigures.size) return { ok: true, violations: [] };
  const violations = [];
  review.pages.forEach((page, i) => {
    if (page.figure && appState.excludedFigures.has(page.figure)) {
      violations.push({ pageIndex: i, figure: page.figure });
    }
  });
  return { ok: violations.length === 0, violations };
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function closeLibrary() {
  if ($("libraryPanel")) $("libraryPanel").hidden = true;
  $("btnLibrary")?.setAttribute("aria-expanded", "false");
}

export async function showLibrary() {
  const panel = $("libraryPanel");
  if (!panel) return;
  panel.hidden = false;
  $("btnLibrary")?.setAttribute("aria-expanded", "true");
  const list = $("libraryList");
  if (!list) return;
  list.innerHTML = "<p class=\"hint\">Cargando biblioteca…</p>";
  try {
    const books = await listLibraryBooks();
    if (!books.length) {
      list.innerHTML = "<p class=\"hint\">Aún no hay libros guardados. Prepara uno y pulsa «💾 Guardar» en la revisión.</p>";
      return;
    }
    list.innerHTML = "";
    // Fichas, no tabla: con seis columnas en un panel de 380 px los botones de
    // abrir, renombrar y borrar quedaban fuera de la vista.
    const ul = document.createElement("ul");
    ul.className = "library-list";
    books.forEach((book) => {
      const li = document.createElement("li");
      const name = escapeHtml(book.name), id = escapeHtml(book.id);
      li.innerHTML = `
        <strong class="lib-name">${name}</strong>
        <span class="lib-meta">${escapeHtml(styleLabel(book.type))} · ${book.recipe?.designs || "?"} diseños · ${new Date(book.date).toLocaleDateString("es")}</span>
        <div class="lib-fields">
          <label>Estado <select class="lib-state" data-id="${id}">
            ${[["draft", "Borrador"], ["reviewed", "Revisado"], ["published", "Publicado"]].map(([v, t]) => `<option value="${v}"${book.state === v ? " selected" : ""}>${t}</option>`).join("")}
          </select></label>
          <label title="Código del libro en Amazon, cuando esté publicado">ASIN <input class="lib-asin" data-id="${id}" value="${escapeHtml(book.asin || "")}" placeholder="B0…" maxlength="10" /></label>
        </div>
        <div class="lib-actions">
          ${[["load", "📂 Abrir", "Abrir"], ["dup", "📋 Volumen 2", "Copiar con dibujos nuevos"], ["rename", "✏️", "Renombrar"], ["del", "🗑", "Eliminar"]].map(([c, t, l]) => `<button type="button" class="btn btn-secondary lib-${c}" data-id="${id}" title="${l}" aria-label="${l}: ${name}">${t}</button>`).join("")}
        </div>`;
      ul.append(li);
    });
    list.append(ul);
    const on = (sel, event, fn) => list.querySelectorAll(sel).forEach((x) => x.addEventListener(event, async () => {
      try { await fn(x.dataset.id, x.value); } catch (err) {
        ui.status.textContent = `✗ No se pudo completar en «Mis libros»: ${err.message}`;
        console.error("Error en la biblioteca:", err);
      }
    }));
    on(".lib-state", "change", async (id, state) => { await updateLibraryBookState(id, { state }); ui.status.textContent = "✓ Estado guardado"; });
    on(".lib-asin", "change", async (id, asin) => { await updateLibraryBookState(id, { asin: asin.trim() }); ui.status.textContent = "✓ ASIN guardado"; });
    on(".lib-load", "click", async (id) => {
      const book = await getLibraryBook(id);
      if (!book?.recipe) throw new Error("este libro no tiene receta guardada");
      closeLibrary();
      await openRecipe(book.recipe);
    });
    on(".lib-dup", "click", async (id) => {
      await duplicateLibraryBook(id);
      await showLibrary();
      ui.status.textContent = "✓ Libro duplicado con código nuevo: pulsa «📂 Abrir» y se preparan dibujos distintos";
    });
    on(".lib-rename", "click", async (id) => {
      const newName = prompt("Nuevo nombre:", (await getLibraryBook(id))?.name || "")?.trim();
      if (!newName) return;
      await renameLibraryBook(id, newName);
      await showLibrary();
      ui.status.textContent = `✓ Ahora se llama «${newName}»`;
    });
    on(".lib-del", "click", async (id) => {
      if (!confirm("¿Eliminar este libro de la biblioteca?")) return;
      await deleteLibraryBook(id);
      await showLibrary();
      ui.status.textContent = "✓ Libro eliminado de «Mis libros»";
    });
  } catch (err) {
    list.innerHTML = `<p class="hint warn">Error al cargar la biblioteca: ${escapeHtml(err.message)}</p>`;
  }
}

export async function saveCurrentBookToLibrary() {
  if (!appState.bookReview) {
    ui.status.textContent = "✗ No hay un libro preparado para guardar";
    return;
  }
  const name = prompt("Nombre del libro:", ui.bookTitle?.value?.trim() || `Libro ${appState.bookReview.n} diseños`);
  if (!name) return;
  try {
    await saveBookToLibrary({ name, state: "reviewed", recipe: bookRecipe(appState.bookReview) });
    ui.status.textContent = `✓ Libro «${name}» guardado en «📚 Mis libros»`;
    if ($("libraryPanel")?.hidden === false) showLibrary();
  } catch (err) {
    ui.status.textContent = `✗ No se pudo guardar el libro en este navegador: ${err.message}`;
  }
}

export async function tryRestoreAutosavedBook() {
  const saved = await loadCurrentBook();
  if (!saved) return false;
  const currentKey = bookKey(pageGeometry(), bookPlan());
  if (saved.key !== currentKey) {
    const btn = $("btnContinueBook");
    if (btn) {
      btn.hidden = false;
      btn.textContent = `📖 Continuar último libro (${saved.n} diseños, ${saved.savedAt ? new Date(saved.savedAt).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" }) : ""})`;
    }
    return false;
  }
  await restoreAutosavedBook(saved);
  return true;
}

export async function restoreAutosavedBook(saved) {
  if (!saved || !saved.pages?.length || jobRunning()) return;
  if (saved.g.paperKey) ui.paper.value = saved.g.paperKey;
  ui.marginMm.value = String(saved.g.marginMm);
  if (ui.zPreset.querySelector(`option[value="${saved.g.zPresetKey}"]`) || isRandomKey(saved.g.zPresetKey)) {
    ui.zPreset.value = saved.g.zPresetKey;
  }
  ui.bookPages.value = String(saved.n);
  ui.bookBlank.value = saved.blank ? "1" : "0";
  restoreLevelsToUI(saved.flags, saved.g.opts);
  if (ui.bookGuide) ui.bookGuide.checked = !!saved.flags?.guide;
  if (ui.bookSpreads) ui.bookSpreads.checked = !!saved.flags?.spreads;
  if (ui.bookTurn) ui.bookTurn.checked = !!saved.flags?.turn;
  ui.seed.value = String(saved.baseSeed);
  syncListingTheme();
  appState.touched.clear();
  if (isRandomKey(saved.g.zPresetKey) && saved.g.opts?.sketchy !== undefined) appState.touched.add("sketchy");
  applyPresetToUI(saved.g.zPresetKey, { force: true });
  restoreOptsToUI(saved.g.opts);
  appState.stylePicker?.sync();
  showCurrentStyle();
  updateBookSummary();

  const plan = bookPlan();
  const g = pageGeometry();
  const job = (appState.bookJob = { cancelled: false });
  const release = lockButtons();
  const review = {
    key: bookKey(g, plan),
    g,
    n: saved.pages.length,
    planN: saved.planN || saved.n,
    blank: saved.blank,
    flags: { ...saved.flags },
    units: designUnits(saved.planN || saved.n, { spreads: !!saved.flags?.spreads }),
    turnPages: plan.turnPages,
    baseSeed: saved.baseSeed,
    pages: [],
    extras: { guide: [], passport: null, turn: [], frontMatter: [] },
    extraUrls: [],
    total: 0,
    done: {},
  };
  ui.btnBook.textContent = "✖ Cancelar";
  ui.bookBar.hidden = false;
  ui.bookBar.value = 0;
  const prep = startPrep(saved.pages.length, "Recuperando tu último libro");
  try {
    for (let i = 0; i < saved.pages.length; i++) {
      if (job.cancelled) {
        review.pages.forEach((p) => URL.revokeObjectURL(p.url));
        prep.cancel();
        ui.status.textContent = "Restauración cancelada";
        const again = $("btnContinueBook");
        if (again) again.hidden = false;
        return;
      }
      const sp = saved.pages[i];
      const page = await makeBookPage(g, sp.seed, slotOf(sp, i), saved.baseSeed, review, { pick: sp.pick, level: sp.level });
      page.tries = sp.tries || 0;
      page.history = sp.history || [];
      page.pinned = !!sp.pinned;
      page.accepted = !!sp.accepted;
      keepOrDropSvg(review, page);
      review.pages.push(page);
      prep.add(review.pages[i]);
      ui.bookBar.value = (i + 1) / saved.pages.length;
      ui.btnBook.textContent = `✖ Cancelar (${i + 1}/${saved.pages.length})`;
      ui.status.textContent = `Restaurando libro… página ${i + 1} de ${saved.pages.length}`;
      await new Promise((r) => setTimeout(r, 0));
    }
    review.extras = await buildBookExtras(review);
    review.extraUrls = extrasList(review.extras).map((x) => URL.createObjectURL(new Blob([x.svg], { type: "image/svg+xml" })));
    review.total = bookSequence(review, review.extras).length;
    freeBookReview(); // el libro anterior se conserva hasta que el nuevo está listo
    appState.bookReview = review;
    showBookReview();
    const nFlag = flaggedPages(review).length;
    const nPinned = review.pages.filter((p) => p.pinned).length;
    ui.status.textContent = `✓ Libro restaurado: ${review.n} diseños (${review.total} páginas)` + (nPinned ? ` · ${nPinned} fijad${nPinned === 1 ? "a" : "s"}` : "") + (nFlag ? ` · ${nFlag} marcada${nFlag > 1 ? "s" : ""} por calidad` : "");
    const btn = $("btnContinueBook");
    if (btn) btn.hidden = true;
  } catch (err) {
    review.pages.forEach((p) => URL.revokeObjectURL(p.url));
    prep.fail(err.message);
    ui.status.textContent = `✗ Error al restaurar: ${err.message}`;
    console.error("Error al restaurar autosave:", err);
  } finally {
    appState.bookJob = null;
    ui.bookBar.hidden = true;
    release();
    updateBookButton();
    updateQualitySummary();
  }
}
