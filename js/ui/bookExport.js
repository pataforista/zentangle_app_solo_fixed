// js/ui/bookExport.js
// Exportación de libros (PDF de interior, cubierta KDP, vista abierta, ficha y lote de venta).
// Módulo extraído de app.js (Fase 0.3).

import { $, ui, appState, lockButtons, exclusive, pagesSettled, pageGeometry, bookPlan, kdpWarning, isRandomKey, int, num, PAPER_LABELS, PAPER_SIZES_MM, GUIDE_PAGES_EST } from "./state.js";
import { buildBookPdf, downloadTextFile } from "../core/export.js";
import { beginCollect, endCollect, collect, savePdf } from "../core/collector.js";
import { SimpleZip } from "../core/zip.js";
import { kdpListingText, hiddenFiguresIn } from "../core/kdpListing.js";
import { downloadCoverPdf } from "../generators/cover.js";
import { downloadOpenBookPdf } from "../generators/openBookView.js";
import { ZENTANGLE_PRESETS } from "../generators/zentangle.presets.js";
import { RANDOM_COLOR_KEY, BESTSELLER_KEY, isColoringSafe } from "../generators/randomStyle.js";
import { STYLE_THEME } from "../core/bookRecipes.js";
import { THEME_LISTING, TEXTLESS_THEMES } from "../core/kdpListing.js";
import { generateFullListingText, trimClass } from "../generators/bookListing.js";
import { generateBookRecipe, batchBookPlan, downloadBatchZip, validateBatchConfig, calculateBatchStats } from "../core/batchGenerator.js";
import { exportPageAsImage, getBestPagesForMockup, downloadImage, getCanvaInstructions, EXPORT_PRESETS, exportAplusPackageZip } from "../core/mockupExport.js";
import { hiddenIn, showBookReview, showKdpNext, buildBookExtras, bookSequence, regenBookPage, reviewIsFresh, updateNextSteps, updateBookButton, updateQualitySummary, downloadBookRecipe, flaggedPages } from "./review.js";

// Con ajustes cambiados tras preparar el libro, la ficha y la portada saldrían
// con otros datos que el PDF.
function staleReview() {
  if (reviewIsFresh()) return false;
  ui.status.textContent = "⚠ Cambiaste ajustes después de preparar el libro: pulsa «▶ Preparar de nuevo» para que PDF, portada y ficha coincidan";
  return true;
}

// Genera y descarga el PDF final del interior del libro. true = descargado.
export async function createBook() {
  await pagesSettled(); // una página a medio cambiar con ↻ entra ya cambiada
  if (appState.bookJob || !appState.bookReview || staleReview()) return false;
  const bookReview = appState.bookReview;
  // Ninguna página marcada llega al libro sin que alguien la mire.
  const flagged = flaggedPages(bookReview);
  if (flagged.length) {
    ui.status.textContent = `⚠ Quedan ${flagged.length} página${flagged.length > 1 ? "s" : ""} marcada${flagged.length > 1 ? "s" : ""} (${flagged.slice(0, 8).map((i) => i + 1).join(", ")}${flagged.length > 8 ? "…" : ""}): pulsa «🛠 Arreglar», cámbialas con ↻ o ábrelas y pulsa «✓ Aceptar» antes de descargar el PDF.`;
    if (!document.querySelector(".book-review")) showBookReview();
    document.querySelector(".book-tile.flagged")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return false;
  }
  const { g, n, baseSeed, pages } = bookReview;
  const job = (appState.bookJob = { cancelled: false });
  const release = lockButtons();
  ui.btnBook.textContent = "✖ Cancelar";
  ui.bookBar.hidden = false;
  ui.bookBar.value = 0;
  try {
    const title = ui.bookTitle?.value?.trim() || `Libro para colorear (${n} diseños)`;
    // Guía con los tangles de las páginas finales (tras los ↻) y orden de páginas.
    const extras = await buildBookExtras(bookReview);
    const sequence = bookSequence(bookReview, extras);
    const total = sequence.length;
    // Páginas sin SVG guardado (libros grandes): se regeneran con su semilla.
    // Se recuerda la última para no generar dos veces las dos mitades de una doble.
    let regen = null;
    const full = async (i) => {
      if (pages[i].svg) return pages[i];
      if (regen?.i !== i) regen = { i, page: await regenBookPage(bookReview, i, pages[i], { thumb: false, quality: false }) };
      return regen.page;
    };
    const svgOf = async (e) => ({
      design: async () => (await full(e.i)).svg,
      spreadL: async () => (await full(e.i)).left,
      spreadR: async () => (await full(e.i)).right,
      guide: async () => extras.guide[e.i],
      passport: async () => extras.passport,
      turn: async () => extras.turn[e.i],
      frontMatter: async () => extras.frontMatter[e.i],
      hiddenSolutions: async () => extras.hiddenSolutions[e.i]
    })[e.type]();
    const doc = await buildBookPdf({
      widthMm: g.paper.w,
      heightMm: g.paper.h,
      sequence,
      getEntrySvg: async (e) => svgOf(e),
      title,
      bleedMm: g.opts.kdpBleedMm || 0,
      isCancelled: () => job.cancelled,
      onProgress: (i, count) => {
        ui.bookBar.value = i / count;
        ui.btnBook.textContent = `✖ Cancelar (${i}/${count})`;
        ui.status.textContent = `Creando PDF… página ${i} de ${count}`;
      },
      getSvg: async (i) => pages[i].svg,
    });
    if (!doc) {
      ui.status.textContent = "PDF cancelado";
      return false;
    }
    const bleedSuffix = g.opts.kdpBleedMm ? "_con_sangrado" : "";
    const name = `libro_${n}disenos_${g.paperKey}_${g.zPresetKey}_seed${baseSeed}${bleedSuffix}.pdf`;
    savePdf(doc, name);
    bookReview.done.pdf = true;
    updateNextSteps();
    const changed = pages.filter((p) => p.tries).length;
    const bleedNotice = g.opts.kdpBleedMm ? " · ⚠ Al subir a KDP, selecciona «Con sangrado»" : "";
    ui.status.textContent = `✓ PDF listo (${total} páginas)${changed ? ` · ${changed} ${changed === 1 ? "diseño cambiado" : "diseños cambiados"}` : ""} · ${name}${bleedNotice}` + kdpWarning(g.marginMm, g.opts.kdpBleedMm, total) +
      (ui.bookTitle?.value?.trim() ? "" : " | ⚠ Sin título: la portadilla dice «Libro para colorear». Escribe el título y vuelve a descargar");
    return true;
  } catch (err) {
    ui.status.textContent = `✗ No se pudo crear el libro: ${err.message}`;
    console.error("Error al crear libro:", err);
    return false;
  } finally {
    appState.bookJob = null;
    ui.bookBar.hidden = true;
    release();
    updateBookButton();
    updateQualitySummary();
  }
}

// Cuántas páginas esconden figuras: con el libro preparado se cuentan de verdad;
// sin él, se deduce del estilo.
function hiddenMode(g) {
  if (reviewIsFresh()) {
    const ps = appState.bookReview.pages, n = ps.filter((p) => (p.hidden || hiddenIn(p.svg)).length).length;
    return n === 0 ? "none" : n === ps.length ? "all" : "some";
  }
  return hiddenFiguresIn(g.zPresetKey, ZENTANGLE_PRESETS[g.zPresetKey]);
}

// Texto de la ficha bilingüe con el libro tal como está configurado (o revisado).
export function bilingualListingText() {
  const plan = bookPlan();
  const g = pageGeometry();
  const fresh = reviewIsFresh();
  return generateFullListingText({
    theme: $("listingTheme")?.value || STYLE_THEME[g.zPresetKey] || "adult",
    designs: plan.n,
    pages: fresh ? appState.bookReview.total : plan.total,
    paperLabel: PAPER_LABELS[g.paperKey] || g.paperKey,
    flags: plan.flags,
    hidden: hiddenMode(g),
    trim: trimClass(g.paper.w, g.paper.h),
    blank: plan.blank,
    printType: $("listingPrintType")?.value || "blackWhite",
    channel: "amazon",
  });
}

// Todo en un clic, en un solo ZIP: PDF del interior, portada, ficha de KDP
// (español y bilingüe) y receta (R21). Los botones sueltos siguen para quien
// quiera una sola pieza.
export const downloadAll = () => exclusive(zipEverything);
async function zipEverything() {
  if (!appState.bookReview) return;
  const review = appState.bookReview;
  beginCollect();
  let files = [], cover = false;
  try {
    if (!(await createBook()) || appState.bookReview !== review) return; // cancelado o con error
    downloadListing();
    downloadBookRecipe();
    collect(`ficha_bilingue_${review.n}disenos.txt`, bilingualListingText());
    cover = await downloadCover();
  } finally {
    files = endCollect();
  }
  if (!files.some((f) => /\.pdf$/.test(f.name))) return;
  const zip = new SimpleZip();
  for (const f of files) zip.addFile(f.name, f.data);
  const name = `libro_${review.n}disenos_${review.g.paperKey}_seed${review.baseSeed}.zip`;
  zip.download(name);
  review.done.all = true;
  if (!document.querySelector(".book-review")) showBookReview();
  else showKdpNext();
  updateNextSteps();
  document.querySelector(".kdp-next")?.scrollIntoView({ behavior: "smooth", block: "center" });
  ui.status.textContent = cover ? `✓ Listo: ${name} con ${files.length} archivos` : `⚠ ${name} descargado sin la portada, que falló: prueba «⬇ Por separado» → «Portada PDF»`;
}

// Ficha de KDP con el libro tal como está configurado (o revisado), según su tema.
export function downloadListing() {
  const plan = bookPlan();
  const g = pageGeometry();
  const fresh = reviewIsFresh();
  const text = kdpListingText({
    designs: plan.n,
    pages: fresh ? appState.bookReview.total : plan.total,
    paperLabel: PAPER_LABELS[g.paperKey] || g.paperKey,
    trimWmm: g.paper.w,
    trimHmm: g.paper.h,
    flags: plan.flags,
    spreads: (fresh ? appState.bookReview.pages : plan.units).filter((u) => u.kind === "spread").length,
    turnPages: plan.turnPages,
    blank: plan.blank,
    theme: STYLE_THEME[g.zPresetKey] || null,
    hidden: hiddenMode(g),
    content: /^zen_figure/.test(g.zPresetKey) ? "figures" : g.zPresetKey === BESTSELLER_KEY || isRandomKey(g.zPresetKey) ? "mixed" : "other",
    noBlack: g.zPresetKey === BESTSELLER_KEY || g.zPresetKey === RANDOM_COLOR_KEY || (!isRandomKey(g.zPresetKey) && isColoringSafe(ZENTANGLE_PRESETS[g.zPresetKey] || {})),
  });
  downloadTextFile(`ficha_kdp_${plan.n}disenos.txt`, text, "text/plain;charset=utf-8");
  if (fresh) {
    appState.bookReview.done.listing = true;
    updateNextSteps();
  }
  ui.status.textContent = "✓ Ficha de KDP descargada: título, descripción, palabras clave y medidas de portada";
}

// Genera y descarga la portada PDF para KDP.
export async function downloadCover() {
  try {
    const plan = bookPlan();
    const g = pageGeometry();
    const fresh = reviewIsFresh();
    const pages = fresh ? appState.bookReview.total : plan.total;
    const title = ui.bookTitle?.value?.trim() || "Libro para colorear";
    const author = ui.bookAuthor?.value?.trim() || "";

    ui.status.textContent = "Generando portada...";
    const { spec, filename } = await downloadCoverPdf({
      pages,
      trimWmm: g.paper.w,
      trimHmm: g.paper.h,
      paper: plan.blank ? "white" : "premium",
      title,
      author,
    });

    if (fresh) {
      appState.bookReview.done.cover = true;
      updateNextSteps();
    }
    ui.status.textContent = `✓ Portada lista: ${spec.widthMm} × ${spec.heightMm} mm · lomo ${spec.spineMm} mm · ${filename}`;
    return true;
  } catch (err) {
    ui.status.textContent = `✗ No se pudo generar la portada: ${err.message}`;
    console.error("Error al generar portada:", err);
    return false;
  }
}

// Descarga un PDF con la vista de libro abierto (pliegos dobles).
export async function downloadOpenBook() {
  if (!appState.bookReview) {
    ui.status.textContent = "⚠ Primero prepara el libro";
    return;
  }
  await pagesSettled();
  if (appState.bookJob) return;
  // Con avance y cancelación, como el PDF del interior (R22).
  const job = (appState.bookJob = { cancelled: false });
  const release = lockButtons();
  ui.btnBook.textContent = "✖ Cancelar";
  ui.bookBar.hidden = false;
  ui.bookBar.value = 0;
  try {
    const bookReview = appState.bookReview;
    const { g, baseSeed, pages, units, blank } = bookReview;
    const geo = { w: g.paper.w, h: g.paper.h, m: g.marginMm };
    const title = ui.bookTitle?.value?.trim() || "Libro para colorear";

    ui.status.textContent = "Generando vista de libro abierto...";
    const extras = await buildBookExtras(bookReview);
    const sequence = bookSequence(bookReview, extras);

    let regen = null;
    const full = async (i) => {
      if (pages[i].svg) return pages[i];
      if (regen?.i !== i) regen = { i, page: await regenBookPage(bookReview, i, pages[i], { thumb: false, quality: false }) };
      return regen.page;
    };
    const svgOf = async (e) => ({
      design: async () => (await full(e.i)).svg,
      spreadL: async () => (await full(e.i)).left,
      spreadR: async () => (await full(e.i)).right,
      guide: async () => extras.guide[e.i],
      passport: async () => extras.passport,
      turn: async () => extras.turn[e.i],
      frontMatter: async () => extras.frontMatter[e.i],
      hiddenSolutions: async () => extras.hiddenSolutions[e.i]
    })[e.type]();

    const filename = await downloadOpenBookPdf(sequence, geo, svgOf, title, {
      isCancelled: () => job.cancelled,
      onProgress: (i, total) => {
        ui.bookBar.value = i / total;
        ui.btnBook.textContent = `✖ Cancelar (${i}/${total})`;
        ui.status.textContent = `Vista de libro abierto… pliego ${i + 1} de ${total}`;
      },
    });
    ui.status.textContent = filename ? `✓ Vista de libro abierta lista: ${filename}` : "Vista de libro abierto cancelada";
  } catch (err) {
    ui.status.textContent = `✗ No se pudo generar la vista de libro abierto: ${err.message}`;
    console.error("Error al generar vista de libro abierto:", err);
  } finally {
    appState.bookJob = null;
    ui.bookBar.hidden = true;
    release();
    updateBookButton();
  }
}

// Vincula los eventos de la Fase 4 (Venta: ficha bilingüe, lotes y mockups).
export function bindSalesListeners() {
  let currentBilingualListing = null;

  $("btnBilingualListing")?.addEventListener("click", () => {
    const theme = $("listingTheme")?.value || "adult";
    const printType = $("listingPrintType")?.value || "blackWhite";
    const plan = bookPlan();
    const g = pageGeometry();
    const fresh = reviewIsFresh();

    const listingOpts = {
      theme,
      designs: plan.n,
      pages: fresh ? appState.bookReview.total : plan.total,
      paperLabel: PAPER_LABELS[g.paperKey] || g.paperKey,
      flags: plan.flags,
      hidden: hiddenMode(g),
      trim: trimClass(g.paper.w, g.paper.h),
      blank: plan.blank,
      printType,
      channel: "amazon",
    };

    try {
      currentBilingualListing = generateFullListingText(listingOpts);
      const preview = $("bilingualListingPreview");
      const textEl = $("bilingualListingText");
      if (preview && textEl) {
        textEl.textContent = currentBilingualListing;
        preview.hidden = false;
      }
      const btnCopy = $("btnCopyListing");
      const btnDownload = $("btnDownloadBilingualListing");
      if (btnCopy) btnCopy.disabled = false;
      if (btnDownload) btnDownload.disabled = false;
      ui.status.textContent = "✓ Ficha bilingüe generada: título, subtítulo, palabras clave, categorías y regalías en español e inglés";
    } catch (err) {
      ui.status.textContent = `✗ Error generando ficha bilingüe: ${err.message}`;
      console.error("Error generando ficha bilingüe:", err);
    }
  });

  $("btnCopyListing")?.addEventListener("click", async () => {
    if (!currentBilingualListing) return;
    try {
      await navigator.clipboard.writeText(currentBilingualListing);
      ui.status.textContent = "✓ Ficha bilingüe copiada al portapapeles";
    } catch (err) {
      const textarea = document.createElement("textarea");
      textarea.value = currentBilingualListing;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        ui.status.textContent = "✓ Ficha bilingüe copiada al portapapeles";
      } catch (e) {
        ui.status.textContent = "✗ No se pudo copiar al portapapeles";
      }
      document.body.removeChild(textarea);
    }
  });

  $("btnDownloadBilingualListing")?.addEventListener("click", () => {
    if (!currentBilingualListing) return;
    const theme = $("listingTheme")?.value || "adult";
    downloadTextFile(`ficha_bilingue_${theme}.txt`, currentBilingualListing, "text/plain;charset=utf-8");
    ui.status.textContent = "✓ Ficha bilingüe descargada como TXT";
  });

  $("btnGenerateBatch")?.addEventListener("click", () => exclusive(async () => {
    const count = int($("batchCount")?.value, 5);
    const baseName = $("batchBaseName")?.value?.trim() || "libro";
    const designs = int($("batchPages")?.value, 30);
    const theme = $("batchTheme")?.value || "adult";
    const blank = ui.bookBlank?.value !== "0";
    const paperKey = String(ui.paper.value || "LETTER");

    let plan;
    try {
      plan = batchBookPlan({ theme, designs, blank, guidePages: GUIDE_PAGES_EST });
    } catch (err) {
      ui.status.textContent = `✗ ${err.message}`;
      return;
    }
    const validation = validateBatchConfig({ count, baseName, designs, totalPages: plan.total });
    if (!validation.valid) {
      ui.status.textContent = `✗ Configuración inválida: ${validation.errors.join(", ")}`;
      return;
    }

    const batchBar = $("batchBar");
    const batchStatus = $("batchStatus");
    if (batchBar) batchBar.hidden = false;

    ui.status.textContent = `Generando lote de ${count} libros...`;

    try {
      const books = [];
      const batchId = `batch_${Date.now()}`;
      const title = THEME_LISTING[theme]?.titles?.[0] || null;
      for (let i = 0; i < count; i++) {
        if (batchBar) batchBar.value = (i + 1) / count;
        if (batchStatus) batchStatus.textContent = `Generando libro ${i + 1} de ${count}...`;

        const seed = Math.floor(Math.random() * 2147483647);
        const bookData = {
          seed,
          name: `${baseName}_${i + 1}`,
          theme,
          title,
          designs,
          pages: plan.total,
          plan,
          paperKey,
          paper: PAPER_SIZES_MM[paperKey],
          marginMm: num(ui.marginMm.value, 12.7),
          printType: $("listingPrintType")?.value || "blackWhite",
          channel: "amazon",
          batchId,
          bookIndex: i,
        };

        bookData.listingText = generateFullListingText({
          theme,
          designs,
          pages: plan.total,
          paperLabel: PAPER_LABELS[paperKey] || paperKey,
          flags: plan.flags,
          trim: trimClass(PAPER_SIZES_MM[paperKey].w, PAPER_SIZES_MM[paperKey].h),
          blank,
          printType: bookData.printType,
          channel: bookData.channel,
        });
        bookData.recipe = generateBookRecipe(bookData);

        books.push(bookData);
        await new Promise((r) => setTimeout(r, 10));
      }

      await downloadBatchZip(books, `${baseName}_${count}libros.zip`);

      const stats = calculateBatchStats(books);
      if (batchBar) batchBar.hidden = true;
      if (batchStatus) batchStatus.textContent = `✓ Lote completado: ${stats.totalBooks} libros de ${plan.total} páginas (en ${baseName}_${count}libros.zip). Abre cada receta con «📂 Abrir receta» para preparar su libro.`;
      ui.status.textContent = `✓ Lote de ${count} libros empaquetado y descargado en ZIP`;
    } catch (err) {
      ui.status.textContent = `✗ Error generando lote: ${err.message}`;
      console.error("Error generando lote:", err);
      if (batchStatus) batchStatus.textContent = "";
      if (batchBar) batchBar.hidden = true;
    }
  }));

  $("btnExportMockups")?.addEventListener("click", () => exclusive(exportMockupsZip));
}

// Exporta el mockup 3D de libro abierto y los 3 módulos A+ en un único ZIP.
export async function exportMockupsZip() {
  await pagesSettled();
  if (!appState.bookReview) {
    ui.status.textContent = "⚠ Primero prepara un libro para exportar sus mockups y A+";
    return;
  }
  try {
    ui.status.textContent = "Empaquetando mockups 3D y módulos A+...";
    const review = appState.bookReview;
    await exportAplusPackageZip(review, "mockups_y_aplus.zip", {
      textless: TEXTLESS_THEMES.has(STYLE_THEME[review.g.zPresetKey]),
      title: ui.bookTitle?.value?.trim() || "Libro para colorear",
      // Libros grandes: el SVG no se guarda, se vuelve a dibujar con su semilla.
      getSvg: async (p, i) => p.svg || (await regenBookPage(review, i, p, { thumb: false, quality: false })).svg,
    });
    ui.status.textContent = "✓ Mockup 3D de libro abierto y 3 módulos A+ en PNG, en mockups_y_aplus.zip";
  } catch (err) {
    ui.status.textContent = `✗ Error exportando mockups: ${err.message}`;
    console.error("Error exportando mockups:", err);
  }
}
