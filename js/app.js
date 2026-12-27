// js/app.js
// Punto de entrada de la aplicación Zentangle & Libros de Colorear KDP.
// Coordina los submódulos: ui/state.js, ui/viewer.js, ui/review.js, ui/bookExport.js.

import { createSvgDoc } from "./core/svgDoc.js";
import { renderSvgToString } from "./core/svgRender.js";
import { downloadTextFile, downloadPng, downloadPdf } from "./core/export.js";
import { getStateFromURL, setStateToURL, randomSeed32 } from "./core/urlState.js";
import { loadImageFromFile, imagePixels } from "./core/imageProcessor.js";
import { drawPhotoPage } from "./generators/photoPage.js";

import { ZENTANGLE_PRESETS } from "./generators/zentangle.presets.js";
import { generateZentangle } from "./generators/zentangle.generator.js";
import { DEFAULT_TEXTS, TEXT_FIELDS } from "./core/bookTexts.js";
import { createStylePicker } from "./ui/stylePicker.js";
import { printSafeOpts } from "./core/bookPlan.js";
import { BOOK_RECIPES, STYLE_THEME } from "./core/bookRecipes.js";
import { THEME_LISTING } from "./core/kdpListing.js";
import { compileFigureDefinition, registerImportedFigure } from "./core/svgImporter.js";
import { FIGURES, FIGURE_IDS, FIGURE_SETS } from "./generators/figure.js";
import { getThicknessProfile } from "./core/thicknessProfiles.js";
import { loadCurrentBook } from "./core/bookStorage.js";

// Submódulos UI modularizados (Fase 0.3)
import {
  $,
  ui,
  appState,
  DEFAULT_STATE,
  num,
  int,
  marginFromUI,
  PERSIST_IDS,
  rasterizeSvg,
  debounce,
  buildOptsFromUI,
  applyPresetToUI,
  needsWideMargin,
  styleLabel,
  kdpWarning,
  renderThumb,
  showCurrentStyle,
  loadSettings,
  saveSettings,
  withBusy,
  exclusive,
  PAPER_SIZES_MM,
  PAPER_LABELS,
  isRandomKey,
  syncListingTheme,
} from "./ui/state.js";

import { initPhases } from "./ui/phases.js";
import { openViewer, closeViewer } from "./ui/viewer.js";

import {
  updateBookButton,
  updateBookSummary,
  showBookReview,
  onBookButton,
  renderFigureSelector,
  loadBookRecipe,
  handleRecipeFile,
  showLibrary,
  closeLibrary,
  refreshBookTitle,
  tryRestoreAutosavedBook,
  restoreAutosavedBook,
  restoreLevelsToUI,
  syncLevelUI,
} from "./ui/review.js";

import {
  downloadListing,
  downloadCover,
  downloadAll,
  bindSalesListeners
} from "./ui/bookExport.js";

const photoOn = () => ui.useImageMode.checked && !!appState.photo;

// Hasta 8 variaciones como galería clicable: mismo ajuste con otros códigos; en
// las fotos cambia también el detalle, que es lo que más altera el dibujo.
async function renderGallery(count = 8) {
  const token = ++appState.renderToken;
  ui.status.textContent = "Generando variaciones...";
  try {
    const { opts, zPresetKey } = buildOptsFromUI();
    const pf = appState.previewFigure;
    if (pf && opts.figures?.includes(pf)) opts.figureName = pf;
    const seeds = [opts.seed >>> 0];
    while (seeds.length < count) {
      const s = randomSeed32();
      if (!seeds.includes(s)) seeds.push(s);
    }
    let variants = seeds.map((seed) => ({ seed }));
    if (photoOn()) {
      const now = int(ui.imageThreshold.value, 55), lo = Number(ui.imageThreshold.min), hi = Number(ui.imageThreshold.max);
      // Sin patrones, el código no cambia nada: solo cuenta el detalle.
      const levels = Number(ui.imageBlend.value) > 0 ? [now, now - 25, now - 10, now + 20] : [now, now - 45, now - 30, now - 15, now + 10, now + 20, now + 30, now + 40];
      const fits = [...new Set(levels.map((d) => Math.min(hi, Math.max(lo, d))))], each = Number(ui.imageBlend.value) > 0 ? Math.ceil(count / fits.length) : 1;
      variants = fits.flatMap((detail, a) => seeds.slice(a * each, (a + 1) * each).map((seed) => ({ seed, detail })));
    }

    ui.previewPanel?.classList.add("gallery-active");
    const grid = document.createElement("div");
    grid.className = "gallery-grid";
    ui.previewInner.replaceChildren(grid);
    for (const [i, v] of variants.entries()) {
      let svg, tag = "";
      if (v.detail != null) {
        ({ svg } = await photoSvg({ ...opts, seed: v.seed }, zPresetKey, v.detail));
        tag = ` · detalle ${v.detail} %`;
      } else {
        const { paper, inner } = pageBox(zPresetKey);
        const doc = createSvgDoc({ wMm: paper.w, hMm: paper.h, meta: { seed: v.seed, generator: "patrones" } });
        const used = await generateZentangle(doc, { seed: v.seed, presetName: zPresetKey, overrides: { ...opts, seed: v.seed }, areaMm: inner, rasterize: rasterizeSvg });
        svg = renderSvgToString(doc);
        if (isRandomKey(zPresetKey)) tag = ` · ${styleLabel(used.presetName)}`;
      }
      if (token !== appState.renderToken) return; // se pidió otra cosa mientras tanto
      const item = document.createElement("button");
      item.type = "button";
      item.className = "gallery-item";
      item.title = `Usar el código ${v.seed}`;
      item.innerHTML = `<div class="gallery-thumb"><div style="background:#fff">${svg}</div></div><span class="gallery-label">código ${v.seed}${tag}</span>`;
      item.addEventListener("click", () => {
        ui.seed.value = String(v.seed);
        if (v.detail != null) {
          ui.imageThreshold.value = String(v.detail);
          ui.imageThresholdVal.textContent = `${v.detail}%`;
        }
        withBusy(render);
      });
      grid.appendChild(item);
      ui.status.textContent = `Generando variaciones… ${i + 1}/${variants.length}`;
      await new Promise((r) => setTimeout(r, 0));
      if (token !== appState.renderToken) return;
    }
    ui.status.textContent = `✓ ${variants.length} variaciones · haz clic en una para usarla`;
  } catch (err) {
    if (token !== appState.renderToken) return;
    ui.status.textContent = `✗ No se pudieron dibujar las variaciones: ${err.message}. Prueba con «🎲 Otro dibujo».`;
    console.error("Error en las variaciones:", err);
  }
}

// Papel, margen y zona de dibujo de la página suelta.
function pageBox(zPresetKey) {
  const paperKey = String(ui.paper.value || "A4"), paper = PAPER_SIZES_MM[paperKey] ?? PAPER_SIZES_MM.A4;
  const marginMm = Math.max(marginFromUI(), needsWideMargin(zPresetKey) ? 12.5 : 0);
  return { paperKey, paper, marginMm, inner: { x: marginMm, y: marginMm, w: paper.w - marginMm * 2, h: paper.h - marginMm * 2 } };
}

// forPrint: genera la página para descargar (sin guías de zona segura, textura
// ni sombreado) y no toca la vista previa.
async function render(opts = {}) {
  try {
    return await drawPage(opts);
  } catch (err) {
    if (opts.forPrint) throw err; // la descarga da su propio aviso
    ui.status.textContent = `✗ No se pudo dibujar la página: ${err.message}. Prueba con «🎲 Otro dibujo».`;
    console.error("Error al dibujar:", err);
  }
}

async function drawPage({ forPrint = false } = {}) {
  // Un ajuste recién tocado no tapa las páginas que se están preparando.
  if (!forPrint && appState.bookJob && ui.previewInner.querySelector(".book-prep")) return;
  // Solo pinta la última llamada: con dos en marcha, la más lenta (y vieja)
  // terminaba después y dejaba en pantalla un dibujo que no era el elegido.
  const token = forPrint ? appState.renderToken : ++appState.renderToken;
  updateBookButton();
  ui.status.textContent = forPrint ? "Preparando descarga…" : "Dibujando…";
  const built = buildOptsFromUI();
  const zPresetKey = built.zPresetKey;
  const opts = forPrint ? printSafeOpts(built.opts) : built.opts;
  // Silueta recién importada: la vista previa la enseña mientras siga este estilo y código.
  const pf = appState.previewFigure;
  if (pf && opts.figures?.includes(pf)) opts.figureName = pf;

  const { paperKey, paper: presetPaper, marginMm, inner } = pageBox(zPresetKey);
  if (photoOn()) return await renderImageMode(paperKey, forPrint, token);

  const doc = createSvgDoc({
    wMm: presetPaper.w,
    hMm: presetPaper.h,
    meta: {
      title: "Diseño para colorear",
      generator: "patrones",
      seed: opts.seed,
      preset: paperKey,
      zPreset: zPresetKey,
    },
  });

  const used = await generateZentangle(doc, {
    seed: opts.seed,
    presetName: zPresetKey,
    overrides: opts,
    areaMm: inner,
    rasterize: rasterizeSvg,
  });
  const shownKey = isRandomKey(zPresetKey) ? used.presetName : zPresetKey;

  const svg = renderSvgToString(doc);
  if (forPrint || token !== appState.renderToken) return { svg, opts, paperKey, zPresetKey: shownKey };
  ui.previewPanel?.classList.remove("gallery-active");
  ui.previewInner.innerHTML = svg;

  setStateToURL({
    preset: paperKey,
    mode: "zentangle",
    petals: 12,
    complexity: 110,
    seed: opts.seed,
    zPreset: zPresetKey,
    paperTextureEnabled: ui.paperTextureEnabled.value,
    cellShadowEnabled: ui.cellShadowEnabled.value,
  });

  const presetLabel = {
    kdp_balanced: "KDP Balanceado",
    kdp_intricate: "KDP Intrincado",
    kdp_relaxed: "KDP Relajado",
    kdp_organic_flow: "KDP Orgánico",
    kdp_geometric_art: "KDP Geométrico",
    kdp_dense_meditative: "KDP Meditativo",
    kdp_masterpiece: "KDP Masterpiece",
  }[shownKey] || styleLabel(shownKey);

  const kdpWarn = kdpWarning(marginMm, opts.kdpBleedMm);
  const dice = isRandomKey(zPresetKey) ? "🎲 " : "";
  ui.status.textContent = `✓ ${dice}${presetLabel} · código ${opts.seed} · ${PAPER_LABELS[paperKey] || paperKey} · listo a 300 ppp${kdpWarn}`;
  return { svg, opts, paperKey, zPresetKey: shownKey };
}

// La foto convertida en página, con el detalle pedido.
async function photoSvg(opts, zPresetKey, detail) {
  const { paperKey, paper, inner } = pageBox(zPresetKey), slices = parseInt(ui.imageSlices.value, 10);
  const doc = createSvgDoc({
    wMm: paper.w,
    hMm: paper.h,
    meta: { title: "Image-based Zentangle", generator: "image-zentangle", seed: opts.seed, preset: paperKey, zPreset: zPresetKey, mode: "image" },
  });
  doc.body.push(`  <rect width="${paper.w}" height="${paper.h}" fill="white"/>`);
  const made = await drawPhotoPage(doc, appState.photo, {
    area: inner,
    seed: opts.seed,
    detail: detail / 100,
    shade: num(ui.imageBlend.value, 0.5),
    slices: slices < 4 ? 1 : slices,
    zoom: num(ui.imageZoom.value, 1),
    keepSkin: ui.imageKeepSkin.checked,
    offset: { x: num(ui.imageOffsetX.value, 0), y: num(ui.imageOffsetY.value, 0) },
    gap: Math.min(3.2, Math.max(1.5, num(opts.minGapMm, 1.7))),
    profile: opts.lineThicknessProfile,
    rasterize: rasterizeSvg,
  });

  return { svg: renderSvgToString(doc), made, slices };
}

async function renderImageMode(paperKey, forPrint, token) {
  const { opts: uiOpts, zPresetKey } = buildOptsFromUI();
  const opts = forPrint ? printSafeOpts(uiOpts) : uiOpts;
  const { svg, made, slices } = await photoSvg(opts, zPresetKey, num(ui.imageThreshold.value, 55));
  if (forPrint || token !== appState.renderToken) return { svg, opts, paperKey, zPresetKey };
  ui.previewPanel?.classList.remove("gallery-active");
  ui.previewInner.innerHTML = svg;

  setStateToURL({
    preset: paperKey,
    mode: "image",
    seed: opts.seed,
    zPreset: zPresetKey,
    paperTextureEnabled: ui.paperTextureEnabled.value,
    cellShadowEnabled: ui.cellShadowEnabled.value,
  });

  ui.status.textContent = made.empty
    ? "⚠ No se ven contornos en la foto: sube «Detalle» o prueba una con más contraste"
    : `✓ Foto a dibujo · código ${opts.seed}${slices >= 4 ? ` · ${slices} simetrías` : ""} · ${PAPER_LABELS[paperKey] || paperKey} · ${Number(ui.imageBlend.value) > 0 ? "«🎲 Otro dibujo» cambia los patrones" : "sin patrones: mueve «Detalle» o sube «Patrones» para cambiarla"}`;
  return { svg, opts, paperKey, zPresetKey };
}

const debouncedRender = debounce(async () => {
  await render();
  saveSettings();
}, 100);


function attachRangeReadouts() {
  document.querySelectorAll('.controls-panel input[type="range"]').forEach((input) => {
    if (document.getElementById(input.id + "Val")) return;
    const label = document.querySelector(`label[for="${input.id}"]`);
    if (!label) return;
    const out = document.createElement("output");
    out.className = "range-val";
    out.htmlFor = input.id;
    const show = () => { out.textContent = input.value; };
    show();
    input.addEventListener("input", show);
    label.appendChild(out);
  });
}

function bind() {
  const st = getStateFromURL(DEFAULT_STATE);
  attachRangeReadouts();

  const saved = loadSettings();
  const urlHas = (k) => new URL(location.href).searchParams.has(k);
  // Los textos del libro vienen escritos; lo guardado por el usuario manda.
  for (const [key, id] of Object.entries(TEXT_FIELDS)) if ($(id)) $(id).value = DEFAULT_TEXTS[key] || "";
  PERSIST_IDS.forEach((id) => {
    const el = $(id);
    if (!el || saved[id] === undefined) return;
    if ((id === "paper" && urlHas("preset")) || (id === "zPreset" && urlHas("zPreset"))) return;
    if (el.type === "checkbox") el.checked = !!saved[id];
    else el.value = String(saved[id]);
  });

  if (!urlHas("preset") && saved.paper && ui.paper.selectedIndex >= 0) st.preset = ui.paper.value;
  if (!urlHas("zPreset") && saved.zPreset && ui.zPreset.selectedIndex >= 0) st.zPreset = ui.zPreset.value;

  ui.paper.value = st.preset;
  if (ui.paper.selectedIndex < 0) ui.paper.value = DEFAULT_STATE.preset;
  ui.seed.value = String(urlHas("seed") ? st.seed >>> 0 : randomSeed32());
  ui.zPreset.value = st.zPreset;
  if (ui.zPreset.selectedIndex < 0) ui.zPreset.value = DEFAULT_STATE.zPreset;

  // Ajustes guardados por versiones anteriores: el perfil de grosor elegido a
  // mano no llevaba marca y el estilo lo pisaría.
  if (!saved.touched && saved.lineThicknessProfile && saved.lineThicknessProfile !== "standard" && ui.zPreset.value !== "bold_easy") appState.touched.add("lineThicknessProfile");
  applyPresetToUI(ui.zPreset.value);

  Object.entries(saved.touched || {}).forEach(([id, v]) => {
    const el = $(id);
    if (el) {
      el.value = v;
      appState.touched.add(id);
    }
  });

  ui.paperTextureEnabled.value = st.paperTextureEnabled || "0";
  ui.cellShadowEnabled.value = st.cellShadowEnabled || "0";

  const updateOffsetReadout = () => {
    if (ui.imageOffsetXVal) ui.imageOffsetXVal.textContent = String(Math.round(ui.imageOffsetX.value || 0));
    if (ui.imageOffsetYVal) ui.imageOffsetYVal.textContent = String(Math.round(ui.imageOffsetY.value || 0));
  };
  updateOffsetReadout();

  if (ui.btnResetOffset) {
    ui.btnResetOffset.addEventListener("click", (e) => {
      e.preventDefault();
      ui.imageOffsetX.value = 0;
      ui.imageOffsetY.value = 0;
      updateOffsetReadout();
      if (photoOn()) withBusy(render);
    });
  }

  // Volver a elegir la misma foto también cuenta como cambio.
  ui.imageUpload.addEventListener("click", () => { ui.imageUpload.value = ""; });
  ui.imageUpload.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      appState.photo = imagePixels(await loadImageFromFile(file));
      ui.imageFileName.textContent = `✓ ${file.name}`;
      const sec = document.getElementById("imageSection");
      if (sec) sec.open = true;

      ui.useImageMode.checked = true;
      withBusy(render);
    } catch (err) {
      ui.imageFileName.textContent = `✗ Error: ${err.message}`;
      ui.status.textContent = `✗ No se pudo abrir la imagen: ${err.message}`;
      console.error("Image load error:", err);
    }
  });

  // Rehacer la foto tarda 1–3 s: se espera a que el control se quede quieto.
  const redrawPhoto = debounce(() => { if (photoOn()) withBusy(render); }, 250);
  const slicesText = () => (Number(ui.imageSlices.value) < 4 ? "Sin simetría" : ui.imageSlices.value);
  for (const [input, out, text] of [
    [ui.imageThreshold, ui.imageThresholdVal, () => ui.imageThreshold.value + "%"],
    [ui.imageBlend, ui.imageBlendVal, () => Math.round(ui.imageBlend.value * 100) + "%"],
    [ui.imageSlices, ui.imageSlicesVal, slicesText],
    [ui.imageZoom, ui.imageZoomVal, () => ui.imageZoom.value + "x"],
  ]) {
    input.addEventListener("input", () => { out.textContent = text(); redrawPhoto(); });
    out.textContent = text();
  }
  ui.imageKeepSkin.addEventListener("change", redrawPhoto);
  ui.useImageMode.addEventListener("change", () => {
    // Sin foto cargada no hay nada que activar: se abre el selector y, al elegirla, se marca sola.
    if (ui.useImageMode.checked && !appState.photo) {
      ui.useImageMode.checked = false;
      ui.status.textContent = "Elige primero una imagen";
      ui.imageUpload.click();
      return;
    }
    withBusy(render);
  });
  for (const o of [ui.imageOffsetX, ui.imageOffsetY]) o.addEventListener("input", () => { updateOffsetReadout(); redrawPhoto(); });

  const preview = document.querySelector("#preview");
  if (preview) {
    const getClientPos = (e) =>
      e.touches ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY };

    const startDrag = (e) => {
      if (!photoOn()) return;
      appState.isDragging = true;
      const pos = getClientPos(e);
      appState.dragStartX = pos.x;
      appState.dragStartY = pos.y;
    };

    const onDrag = (e) => {
      if (!appState.isDragging) return;
      e.preventDefault();
      const pos = getClientPos(e);
      // Milímetros de página por píxel de pantalla: la foto sigue al cursor.
      const page = preview.querySelector("#previewInner svg"), sensitivity = page ? page.viewBox.baseVal.width / page.getBoundingClientRect().width : 0.3;
      ui.imageOffsetX.value = Math.max(
        -1000,
        Math.min(1000, parseFloat(ui.imageOffsetX.value || 0) + (pos.x - appState.dragStartX) * sensitivity)
      );
      ui.imageOffsetY.value = Math.max(
        -1000,
        Math.min(1000, parseFloat(ui.imageOffsetY.value || 0) + (pos.y - appState.dragStartY) * sensitivity)
      );
      appState.dragStartX = pos.x;
      appState.dragStartY = pos.y;
      updateOffsetReadout();
      redrawPhoto();
    };

    const endDrag = () => {
      appState.isDragging = false;
    };

    preview.addEventListener("mousedown", startDrag);
    window.addEventListener("mousemove", onDrag);
    window.addEventListener("mouseup", endDrag);
    preview.addEventListener("touchstart", startDrag, { passive: false });
    window.addEventListener("touchmove", onDrag, { passive: false });
    window.addEventListener("touchend", endDrag);
  }

  ui.btnRandomSeed.addEventListener("click", () => {
    ui.seed.value = String(randomSeed32());
    appState.previewFigure = null;
    withBusy(render);
  });

  ui.btnRender?.addEventListener("click", () => withBusy(render));
  ui.btnBook.addEventListener("click", onBookButton);
  $("btnKdpListing")?.addEventListener("click", downloadListing);
  $("btnCover")?.addEventListener("click", () => exclusive(downloadCover));
  $("btnDownloadAll")?.addEventListener("click", downloadAll);

  $("btnLoadRecipe")?.addEventListener("click", loadBookRecipe);
  $("inputRecipe")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) handleRecipeFile(file);
  });

  // Fase 4: Venta (ficha bilingüe, lotes, mockups)
  bindSalesListeners();

  const recipeBox = $("bookRecipes");
  const markRecipe = () =>
    recipeBox?.querySelectorAll(".recipe").forEach((b) => {
      const r = BOOK_RECIPES.find((x) => x.id === b.dataset.id);
      // Cuenta el estilo, no el nº de diseños: cambiar 22 por 30 no cambia el tipo.
      const on = r.style === ui.zPreset.value;
      b.setAttribute("aria-pressed", String(on));
      if (on && $("recipeHint")) $("recipeHint").textContent = r.hint;
    });

  BOOK_RECIPES.forEach((r) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "recipe";
    b.dataset.id = r.id;
    const img = Object.assign(document.createElement("img"), { src: `./assets/recipes/${r.id}.webp`, alt: "", width: 260, height: 336, decoding: "async" });
    const name = document.createElement("b");
    name.textContent = r.label.replace(/^\S+\s/, "");
    const meta = document.createElement("small");
    meta.textContent = `${r.designs} diseños${r.progressive ? " · de fácil a difícil" : ""}`;
    b.append(img, name, meta);
    b.title = r.hint;
    b.addEventListener("click", () => {
      ui.seed.value = String(randomSeed32());
      ui.zPreset.value = r.style;
      // Libro nuevo = valores del estilo. Los ajustes finos del libro anterior
      // (o de una receta abierta) no deben colarse aquí.
      appState.touched.clear();
      applyPresetToUI(r.style, { force: true });
      ui.bookPages.value = String(r.designs);
      restoreLevelsToUI({ progressive: r.progressive });
      ui.bookGuide.checked = r.guide;
      ui.bookSpreads.checked = r.spreads;
      ui.bookTurn.checked = r.turn;
      // Título del tema si el campo está vacío o lo puso la app: sin título el
      // libro se imprimiría con «Libro para colorear».
      // Un título propuesto por otro tipo de libro también se cambia (antes
      // «Mezcla» conservaba el de Dinosaurios si se pasaba por ahí primero).
      const t = ui.bookTitle;
      const suggested = (THEME_LISTING[STYLE_THEME[r.style]] || THEME_LISTING.adult).titles[0];
      const isSuggested = Object.values(THEME_LISTING).some((x) => x.titles[0] === t.value.trim());
      if (!t.value.trim() || isSuggested) t.value = suggested;
      ui.zPreset.dispatchEvent(new Event("change"));
      appState.stylePicker?.sync();
      updateBookSummary();
      saveSettings();
      markRecipe();
      ui.status.textContent = `✓ Libro «${r.label.replace(/^\S+\s/, "")}» configurado: ${r.designs} diseños · código ${ui.seed.value} · pulsa «▶ Preparar mi libro»`;
    });
    recipeBox?.append(b);
  });

  [ui.zPreset, ui.bookPages].forEach((el) => el?.addEventListener("change", markRecipe));
  markRecipe();

  // Un número fuera de rango se corrige a la vista, no en silencio.
  [ui.bookPages, ui.marginMm, $("batchCount"), $("batchPages")].forEach((el) => el?.addEventListener("change", () => {
    const v = Number(el.value), fixed = Math.min(Number(el.max), Math.max(Number(el.min), v));
    if (el.value === "") el.value = el.defaultValue;
    else if (v !== fixed) {
      el.value = String(fixed);
      ui.status.textContent = `⚠ «${document.querySelector(`label[for="${el.id}"]`)?.textContent.trim()}» va de ${el.min} a ${el.max}: ajustado a ${fixed}`;
    }
  }, { capture: true }));

  const bookOptEls = [ui.bookProgressive, ui.bookLevelMin, ui.bookLevelMax, ui.bookGuide, ui.bookSpreads, ui.bookTurn];
  [ui.bookPages, ui.bookBlank, ui.paper, ui.marginMm, ui.kdpBleedMm, ui.zPreset, ...bookOptEls].forEach((el) => {
    if (el) {
      el.addEventListener("input", updateBookSummary);
      el.addEventListener("change", updateBookSummary);
    }
  });
  [ui.bookPages, ui.bookBlank, ui.bookTitle, ui.bookAuthor, ui.bookAutoFix, $("showcaseMode"), ...bookOptEls].forEach((el) => el && el.addEventListener("change", saveSettings));
  [ui.bookTitle, ui.bookAuthor].forEach((el) => el?.addEventListener("change", refreshBookTitle));
  setupTextsDialog();
  updateBookSummary();

  if (ui.btnGallery) ui.btnGallery.addEventListener("click", () => withBusy(() => renderGallery(8)));

  ui.zPreset.addEventListener("change", () => {
    ui.useImageMode.checked = false; // elegir un estilo es dejar la foto: si no, la vista no cambiaba
    applyPresetToUI(ui.zPreset.value);
    showCurrentStyle();
    debouncedRender();
  });

  // Pedidos de la revisión y del selector de figuras: volver al dibujo suelto.
  document.addEventListener("zt:preview", debouncedRender);
  $("btnBackToBook")?.addEventListener("click", showBookReview);

  const pickerRoot = $("stylePicker");
  if (pickerRoot) {
    appState.stylePicker = createStylePicker({
      select: ui.zPreset,
      root: pickerRoot,
      renderThumb,
      onPick: () => ui.zPreset.dispatchEvent(new Event("change")),
    });
  }
  showCurrentStyle();

  if (ui.btnResetPreset) {
    ui.btnResetPreset.addEventListener("click", () => {
      appState.touched.clear();
      if (ui.zLevel) ui.zLevel.value = "";
      if (ui.zGroups) ui.zGroups.value = "";
      applyPresetToUI(ui.zPreset.value, { force: true });
      updateBookSummary();
      debouncedRender();
    });
  }

  if (ui.zLevel) ui.zLevel.addEventListener("change", () => { updateBookSummary(); saveSettings(); debouncedRender(); });
  if (ui.zGroups) ui.zGroups.addEventListener("change", () => { updateBookSummary(); saveSettings(); debouncedRender(); });
  if (ui.bookProgressive) ui.bookProgressive.addEventListener("change", syncLevelUI);
  syncLevelUI();

  const styleControls = [
    ui.cellCount, ui.minCellSizeMm,
    ui.cellBorderWidthMm, ui.patternStrokeMm, ui.minGapMm, ui.whiteSpaceMm, ui.sketchy,
    ui.maxPatternPassesPerCell, ui.patternSkipProb,
    ui.rotatePatterns, ui.rotationSet,
    ui.innerOrganicBorderEnabled, ui.innerOrganicBorderInsetMm, ui.innerOrganicJitterMm, ui.innerOrganicRoundMm,
    ui.patternFamily, ui.focalStrength, ui.rotationJitterDeg,
  ];
  styleControls.forEach((el) => {
    if (!el) return;
    const evt = el.type === "checkbox" ? "change" : "input";
    el.addEventListener(evt, () => {
      appState.touched.add(el.id);
      debouncedRender();
    });
  });

  if (ui.lineThicknessProfile) {
    ui.lineThicknessProfile.addEventListener("change", () => {
      const p = getThicknessProfile(ui.lineThicknessProfile.value);
      if (p && ui.cellBorderWidthMm) ui.cellBorderWidthMm.value = p.cellBorderWidthMm;
      if (p && ui.patternStrokeMm) ui.patternStrokeMm.value = p.patternStrokeMm;
      appState.touched.add("lineThicknessProfile");
      appState.touched.add("cellBorderWidthMm");
      appState.touched.add("patternStrokeMm");
      debouncedRender();
    });
  }

  [
    ui.paper, ui.marginMm, ui.seed, ui.kdpBleedMm, ui.showSafeZone, ui.fillDeadSpace,
    ui.paperTextureEnabled, ui.cellShadowEnabled,
    ui.samplerLayout, ui.samplerEdge, ui.samplerIconMode,
  ].forEach((el) => {
    if (!el) return;
    const evt = el.type === "checkbox" ? "change" : "input";
    el.addEventListener(evt, debouncedRender);
  });

  ui.btnDownloadSVG.addEventListener("click", () =>
    withBusy(async () => {
      try {
        ui.status.innerText = "Preparando SVG...";
        const { svg, paperKey, zPresetKey } = await render({ forPrint: true });
        downloadTextFile(`diseno_${paperKey}_${zPresetKey}.svg`, svg);
        ui.status.innerText = "✓ Descargado SVG";
      } catch (err) {
        ui.status.innerText = `✗ Error al descargar SVG: ${err.message}`;
        console.error("Error al descargar SVG:", err);
      }
    })
  );

  ui.btnDownloadPNG.addEventListener("click", () =>
    withBusy(async () => {
      try {
        const { svg, paperKey, zPresetKey } = await render({ forPrint: true });
        const presetPaper = PAPER_SIZES_MM[paperKey] ?? PAPER_SIZES_MM.A4;
        ui.status.innerText = "Preparando PNG...";
        await downloadPng(`diseno_${paperKey}_${zPresetKey}_300dpi.png`, svg, presetPaper.w, presetPaper.h);
        ui.status.innerText = "✓ Descargado PNG";
      } catch (err) {
        ui.status.innerText = `✗ Error al descargar PNG: ${err.message}`;
        console.error("Error al descargar PNG:", err);
      }
    })
  );

  ui.btnDownloadPDF.addEventListener("click", () =>
    withBusy(async () => {
      try {
        const { svg, paperKey, zPresetKey } = await render({ forPrint: true });
        const presetPaper = PAPER_SIZES_MM[paperKey] ?? PAPER_SIZES_MM.A4;
        ui.status.innerText = "Generando PDF (KDP)...";
        await downloadPdf(`diseno_${paperKey}_${zPresetKey}_kdp.pdf`, svg, presetPaper.w, presetPaper.h);
        ui.status.innerText = "✓ Descargado PDF";
      } catch (err) {
        ui.status.innerText = `✗ Error al descargar PDF: ${err.message}`;
        console.error("Error al descargar PDF:", err);
      }
    })
  );

  ui.btnDownloadJSON.addEventListener("click", () =>
    withBusy(async () => {
      try {
        ui.status.innerText = "Preparando JSON...";
        const { opts, paperKey, zPresetKey } = await render({ forPrint: true });
        downloadTextFile(`diseno_${paperKey}_${zPresetKey}_opts.json`, JSON.stringify(opts, null, 2));
        ui.status.innerText = "✓ Descargado JSON";
      } catch (err) {
        ui.status.innerText = `✗ Error al descargar JSON: ${err.message}`;
        console.error("Error al descargar JSON:", err);
      }
    })
  );

  $("btnLibrary")?.addEventListener("click", () => {
    if ($("libraryPanel")?.hidden === false) return closeLibrary();
    showLibrary();
    $("libraryPanel")?.scrollIntoView({ block: "nearest" });
  });
  $("btnCloseLibrary")?.addEventListener("click", () => {
    closeLibrary();
    $("btnLibrary")?.focus();
  });

  $("btnContinueBook")?.addEventListener("click", async () => {
    const savedBook = await loadCurrentBook();
    if (savedBook?.pages?.length) return restoreAutosavedBook(savedBook);
    $("btnContinueBook").hidden = true;
    ui.status.textContent = "⚠ El último libro ya no está guardado en este navegador";
  });

  const btnImportSvg = $("btnImportSvgFigure");
  if (btnImportSvg) {
    btnImportSvg.addEventListener("click", async () => {
      const svgFileInput = $("svgFigureUpload");
      const jsonFileInput = $("jsonFigureUpload");
      const feedback = $("svgImportFeedback");
      if (!svgFileInput || !svgFileInput.files || !svgFileInput.files[0]) {
        if (feedback) {
          feedback.style.display = "block";
          feedback.style.background = "#fee2e2";
          feedback.style.color = "#991b1b";
          feedback.textContent = "Por favor selecciona un archivo SVG de silueta.";
        }
        return;
      }

      try {
        const svgFile = svgFileInput.files[0];
        const svgText = await svgFile.text();

        let meta = {};
        if (jsonFileInput && jsonFileInput.files && jsonFileInput.files[0]) {
          const jsonText = await jsonFileInput.files[0].text();
          try {
            meta = JSON.parse(jsonText);
          } catch (e) {
            if (feedback) {
              feedback.style.display = "block";
              feedback.style.background = "#fee2e2";
              feedback.style.color = "#991b1b";
              feedback.textContent = "Error al parsear archivo JSON: " + e.message;
            }
            return;
          }
        }

        const defaultId = svgFile.name.replace(/\.svg$/i, "").toLowerCase().replace(/[^a-z0-9_]/g, "_");
        meta.id = meta.id || $("svgFigId")?.value?.trim() || defaultId;
        meta.theme = meta.theme || $("svgFigTheme")?.value || "adult";
        meta.license = meta.license || $("svgFigLicense")?.value?.trim() || "Cesión comercial exclusiva / CC0";
        meta.origin = meta.origin || $("svgFigOrigin")?.value?.trim() || "Dibujo original vectorial";
        meta.author = meta.author || "Ilustrador";
        meta.audience = meta.theme === "kids" ? "kids" : "adult";

        const compiled = compileFigureDefinition(svgText, meta);
        if (!compiled.success) {
          if (feedback) {
            feedback.style.display = "block";
            feedback.style.background = "#fee2e2";
            feedback.style.color = "#991b1b";
            feedback.textContent = "Error al validar silueta: " + compiled.errors.join("; ");
          }
          return;
        }

        registerImportedFigure(compiled, FIGURES, FIGURE_IDS, FIGURE_SETS);

        // Estilo del tema elegido, con la silueta en su repertorio (el de adultos
        // es una copia de la lista y no se enteraba del registro).
        const style = { kids: "zen_figure_kids", dino: "zen_figure_dino", bio: "zen_figure_bio", cryptids: "zen_figure_cryptids", ocean: "zen_figure_ocean", birds: "zen_figure_birds", cats: "zen_figure_cats", tarot: "zen_figure_tarot", christmas: "zen_figure_christmas" }[meta.theme] || "zen_figure";
        const list = ZENTANGLE_PRESETS[style].figures;
        if (!list.includes(meta.id)) list.push(meta.id);
        appState.excludedFigures.delete(meta.id);
        ui.zPreset.value = style;
        appState.previewFigure = meta.id;
        ui.zPreset.dispatchEvent(new Event("change"));
        appState.stylePicker?.sync();

        if (feedback) {
          feedback.style.display = "block";
          feedback.style.background = "#dcfce7";
          feedback.style.color = "#166534";
          feedback.textContent = `✓ Silueta '${meta.id}' importada y validada (${compiled.figureDef.parts.length} partes). La ves en la vista previa y entrará en los libros de este estilo hasta que recargues la página.`;
        }
      } catch (err) {
        if (feedback) {
          feedback.style.display = "block";
          feedback.style.background = "#fee2e2";
          feedback.style.color = "#991b1b";
          feedback.textContent = "Error inesperado al importar: " + err.message;
        }
      }
    });
  }

  ui.zPreset.addEventListener("change", () => {
    renderFigureSelector();
    syncListingTheme();
  });
  syncListingTheme();

  const savedFigs = saved.excludedFigures;
  if (Array.isArray(savedFigs)) appState.excludedFigures = new Set(savedFigs);
  renderFigureSelector();

  initPhases();
  tryRestoreAutosavedBook();

  render();
}

bind();

// Editor de textos del libro. Título y autor son los mismos campos del panel.
function setupTextsDialog() {
  const dlg = $("textsDialog");
  if (!dlg) return;
  const mirrors = [[$("txTitle"), ui.bookTitle], [$("txAuthor"), ui.bookAuthor]];
  for (const id of Object.values(TEXT_FIELDS)) {
    const el = $(id);
    el.addEventListener("change", () => { saveSettings(); refreshBookTitle(); });
  }
  mirrors.forEach(([copy, source]) => copy.addEventListener("change", () => {
    source.value = copy.value;
    source.dispatchEvent(new Event("change"));
  }));
  const open = () => {
    mirrors.forEach(([copy, source]) => { copy.value = source.value; });
    dlg.showModal();
  };
  $("btnEditTexts")?.addEventListener("click", open);
  document.addEventListener("zt:texts", open);
}
