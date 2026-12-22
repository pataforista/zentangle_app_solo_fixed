// Prueba de punta a punta en el navegador (Chromium): prepara un libro con
// todas las opciones, descarga el PDF y la ficha de KDP y los verifica.
// Uso: npm run e2e   (DESIGNS=40 BLANK=0 npm run e2e para otras variantes;
// SVG_MB=0.001 fuerza el camino de libros grandes, sin SVG en memoria)
// Requiere las dependencias de desarrollo playwright y jspdf (npm install).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync, mkdtempSync, existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
let chromium;
try { ({ chromium } = await import("playwright")); } catch {
  console.log("⚠ playwright no está instalado: ejecuta «npm install» para la prueba en navegador.");
  process.exit(0);
}
const JSPDF = join(ROOT, "node_modules/jspdf/dist/jspdf.umd.min.js");

const N = Number(process.env.DESIGNS || 12);
const BLANK = process.env.BLANK === "0" ? "0" : "1";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2" };

// Servidor estático mínimo (los módulos ES no cargan desde file://).
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  try {
    const body = await readFile(join(ROOT, path === "/" ? "index.html" : path));
    res.writeHead(200, { "Content-Type": TYPES[extname(path)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

const fail = (msg) => { console.error(`❌ ${msg}`); process.exitCode = 1; };
// Si el Chromium de esta versión de playwright no está descargado, usa el del
// sistema (PW_EXEC o /opt/pw-browsers/chromium) en vez de fallar.
const launchBrowser = async () => {
  const exec = process.env.PW_EXEC || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : null);
  try { return await chromium.launch(process.env.PW_EXEC ? { executablePath: exec } : {}); } catch (e) {
    if (!exec) throw e;
    return chromium.launch({ executablePath: exec });
  }
};
const browser = await launchBrowser();
try {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // jsPDF desde node_modules (el sandbox o una red lenta no deben tumbar la prueba).
  await page.route("**/jspdf.umd.min.js", (r) => r.fulfill({ contentType: "text/javascript", body: readFileSync(JSPDF) }));
  await page.route("**/d3-delaunay*", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  // Umbral de calidad bajo: fuerza páginas marcadas para probar «Arreglar».
  await page.addInitScript(() => { window.ZT_QUALITY_BAD_DM2 = 2; });
  // SVG_MB=0.001 npm run e2e: camino de libros grandes (el PDF regenera cada página).
  if (process.env.SVG_MB) await page.addInitScript((mb) => { window.ZT_SVG_BUDGET_MB = mb; }, Number(process.env.SVG_MB));
  await page.goto(`${base}/index.html`);
  await page.waitForFunction(() => window.jspdf, null, { timeout: 30000 });
  // Tipo de libro de un clic: Dinosaurios (estilo, nº de diseños y opciones).
  // Cada clic es un libro nuevo con semilla nueva (antes todos salían con la 42).
  const seedNow = () => page.evaluate(() => document.getElementById("seed").value);
  // Modo «Personalizar»: la prueba usa herramientas que el modo rápido oculta.
  await page.click(".mode-switch [data-mode=custom]");
  await page.click(".recipe[data-id=dino]");
  const s1 = await seedNow();
  await page.click(".recipe[data-id=dino]");
  if ((await seedNow()) === s1 || s1 === "42") fail(`elegir un tipo de libro no cambia la semilla (${s1}).`);
  const quick = await page.evaluate(() => ({ style: document.getElementById("zPreset").value, n: document.getElementById("bookPages").value, prog: document.getElementById("bookProgressive").checked }));
  const autoTitle = await page.inputValue("#bookTitle");
  if (!/Dinosaurios/.test(autoTitle)) fail(`el tipo de libro no propone título y el libro saldría como «Libro para colorear» (${autoTitle}).`);
  if (quick.style !== "zen_figure_dino" || quick.n !== "22" || !quick.prog) fail(`el atajo «Dinosaurios» no configuró el libro (${JSON.stringify(quick)}).`);
  await page.evaluate(({ n, blank }) => {
    const set = (id, v) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); };
    set("bookPages", String(n)); set("bookBlank", blank);
    ["bookProgressive", "bookGuide", "bookSpreads", "bookTurn"].forEach((id) => set(id, true));
    set("showSafeZone", true); // guía de pantalla: no debe llegar al libro
    set("bookAutoFix", false); // «Arreglar» se prueba a mano más abajo
  }, { n: N, blank: BLANK });

  await page.click("#btnBook");
  // Las páginas aparecen según se dibujan, sin esperar al libro entero.
  await page.waitForFunction(() => document.querySelectorAll(".prep-tile img").length >= 2 && document.body.dataset.phase === "preparing", null, { timeout: 120000 });
  await page.waitForFunction(() => document.getElementById("btnBook").dataset.mode === "download" && !document.getElementById("btnBook").textContent.includes("✖"), null, { timeout: 600000 });
  const expected = Number((await page.textContent("#btnBook")).match(/(\d+) págs/)[1]);
  const tiles = await page.$$eval(".book-tile .gallery-label", (els) => els.map((e) => e.textContent));
  if (tiles.filter((t) => /^Guía/.test(t)).length < 3) fail("la revisión no muestra la guía.");
  if (!tiles.some((t) => /Pasaporte/.test(t)) || !tiles.some((t) => /Tu turno/.test(t))) fail("faltan pasaporte o «Tu turno» en la revisión.");
  if (!tiles.some((t) => /doble página/.test(t))) fail("falta la doble página en la revisión.");

  // Control de calidad: cada diseño lleva su veredicto.
  const badges = await page.$$eval(".book-tile:not(.extra) .q-badge", (els) => els.map((e) => e.textContent));
  if (badges.length !== tiles.filter((t) => /^\d/.test(t)).length) fail(`faltan veredictos de calidad (${badges.length}).`);
  const flagged0 = badges.filter((b) => /revisar/.test(b)).length;
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "review.png") });

  // Regenerar una página revisada (PDF de libros grandes, visor, receta) debe
  // dar la misma página aunque el modo escaparate la haya movido: misma figura
  // y mismo nivel impreso, y la etiqueta dice el nivel que lleva impreso.
  const regen = await page.evaluate(async () => {
    const { appState } = await import("./js/ui/state.js");
    const { regenBookPage, slotOf } = await import("./js/ui/review.js");
    const r = appState.bookReview, out = { bad: [], moved: 0 };
    const lvl = (p) => ((p.right || p.svg || "").match(/Nivel (\d) de 5/) || [])[1];
    for (let i = 0; i < r.pages.length; i++) {
      const p = r.pages[i];
      if (slotOf(p, i) !== i) out.moved++;
      const q = await regenBookPage(r, i, p, { thumb: false, quality: false });
      const label = document.querySelector(`.book-tile[data-index="${i}"] .gallery-label`)?.textContent || "";
      // Sin SVG en memoria (libros grandes) el nivel impreso es el del pie regenerado.
      const printed = p.svg || p.right ? lvl(p) : lvl(q);
      if (q.figure !== p.figure || lvl(q) !== printed || (printed && !label.includes(`nivel ${printed}`))) out.bad.push(`${i + 1}: ${p.figure}/${printed} → ${q.figure}/${lvl(q)} «${label}»`);
    }
    return out;
  });
  if (regen.bad.length) fail(`regenerar páginas revisadas da otras páginas (${regen.bad.join(" · ")}).`);
  if (!regen.moved) console.log("  (aviso: el modo escaparate no movió ninguna página en este libro)");

  // Visor a tamaño real con las zonas difíciles en rojo.
  await page.click(".book-tile:not(.extra) img");
  await page.waitForFunction(() => document.querySelector(".viewer canvas")?.width > 0 && document.querySelector(".viewer img")?.complete, null, { timeout: 60000 });
  if (!/Diseño 1 de/.test(await page.textContent(".viewer-bar"))) fail("el visor no muestra la página.");
  await page.click(".viewer-bar [data-zoom=real]");
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "viewer.png") });
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => /Diseño 2 de/.test(document.querySelector(".viewer-bar").textContent));
  await page.keyboard.press("Escape");
  if (await page.$(".viewer")) fail("el visor no se cierra con Esc.");

  // «Arreglar»: cambia las marcadas y se queda con el mejor intento.
  if (flagged0) {
    await page.click("#btnFixFlagged");
    await page.waitForFunction(() => /arreglada/.test(document.getElementById("status").textContent), null, { timeout: 600000 });
    const flagged1 = (await page.$$eval(".book-tile .q-badge.bad", (els) => els.length));
    if (flagged1 > flagged0) fail(`«Arreglar» empeoró el libro (${flagged0} → ${flagged1}).`);
    console.log(`  calidad: ${flagged0} marcadas → ${flagged1} tras «Arreglar» (umbral de prueba)`);
  } else fail("con el umbral de prueba debía haber páginas marcadas.");
  await page.waitForFunction(() => document.getElementById("btnBook").dataset.mode === "download" && !document.getElementById("btnBook").textContent.includes("✖"));

  // ↻ Cambiar conserva posición original, estilo, figura y nivel; ↶ deshace más de un cambio.
  const pageState = () => page.evaluate(async () => { const { appState } = await import("./js/ui/state.js"); const p = appState.bookReview.pages[1]; return { seed: p.seed, slot: p.slot, figure: p.figure, preset: p.presetName }; });
  const tileBtn = (cls) => `.book-tile[data-index="1"] .${cls}`;
  // (waitForFunction no espera predicados asíncronos: se consulta a mano.)
  const settled = async (old) => {
    for (let k = 0; k < 600; k++) {
      if ((await pageState()).seed !== old && await page.$(`${tileBtn("tile-redo")}:not([disabled])`)) return;
      await page.waitForTimeout(200);
    }
    fail("la página no termina de cambiar.");
  };
  const v0 = await pageState();
  await page.click(tileBtn("tile-redo")); await settled(v0.seed);
  const v1 = await pageState();
  await page.click(tileBtn("tile-redo")); await settled(v1.seed);
  const v2 = await pageState();
  for (const v of [v1, v2]) if (v.slot !== v0.slot || v.figure !== v0.figure || v.preset !== v0.preset) fail(`↻ cambia algo más que el dibujo (${JSON.stringify(v0)} → ${JSON.stringify(v)}).`);
  await page.click(tileBtn("tile-undo")); await settled(v2.seed);
  await page.click(tileBtn("tile-undo")); await settled(v1.seed);
  if ((await pageState()).seed !== v0.seed) fail("deshacer dos veces no recupera la página original.");

  // Las figuras desmarcadas entran en los ajustes del libro y no tocan a los estilos de mezcla.
  const figs = await page.evaluate(async () => {
    const { appState, allowedFigures, buildOptsFromUI } = await import("./js/ui/state.js");
    const before = [...appState.excludedFigures];
    appState.excludedFigures.add("trex");
    const out = { dino: buildOptsFromUI().opts.figures, mix: allowedFigures("random") };
    appState.excludedFigures.clear(); before.forEach((f) => appState.excludedFigures.add(f));
    return out;
  });
  if (!figs.dino?.length || figs.dino.includes("trex") || figs.mix !== null) fail(`las figuras desmarcadas no se respetan (${JSON.stringify(figs).slice(0, 200)}).`);

  const dir = mkdtempSync(join(tmpdir(), "e2e-book-"));
  const recDl = page.waitForEvent("download");
  const menuItem = async (text) => { await page.click(".book-review-actions details.menu > summary"); await page.click(`#nextSteps button:has-text('${text}')`); };
  await menuItem("Receta");
  const recPath = join(dir, "receta.json");
  await (await recDl).saveAs(recPath);
  const rec = JSON.parse(readFileSync(recPath, "utf8"));
  if (rec.pages?.length !== N || rec.totalPages !== expected) fail("la receta no recoge todas las páginas del libro.");
  if (rec.opts?.showSafeZone !== false) fail("la receta (y el libro) llevan las guías de zona segura.");
  if (rec.engineVersion !== "2.3.0" || rec.seedScheme !== 2) fail("la receta no incluye engineVersion o seedScheme.");
  // Con páginas marcadas el PDF no se descarga: hay que arreglarlas o aceptarlas.
  const stillFlagged = await page.$$eval(".book-tile .q-badge.bad", (els) => els.length);
  if (stillFlagged) {
    await page.click("#btnBook");
    await page.waitForTimeout(500);
    if (!/Quedan \d+ página/.test(await page.textContent("#status"))) fail("el PDF no se bloquea con páginas marcadas.");
    while (await page.$(".tile-accept")) { await page.click(".tile-accept >> nth=0"); await page.waitForTimeout(100); }
    if (await page.$$eval(".book-tile .q-badge.bad", (els) => els.length)) fail("«✓ Aceptar» no quita la marca.");
  }
  const pdfDl = page.waitForEvent("download", { timeout: 1800000 });
  await page.click("#btnBook");
  const pdfPath = join(dir, "libro.pdf");
  await (await pdfDl).saveAs(pdfPath);
  const pdf = readFileSync(pdfPath, "latin1");
  const pages = (pdf.match(/\/Type \/Page\b(?!s)/g) || []).length;
  if (pages !== expected) fail(`el PDF tiene ${pages} páginas y el botón anunciaba ${expected}.`);
  // Las páginas son imágenes: el PDF no debe declarar fuentes (KDP exige incrustarlas).
  if (/\/Type \/Font\b/.test(pdf)) fail("el PDF declara fuentes sin incrustar (KDP puede rechazarlo).");
  const boxes = new Set(pdf.match(/\/MediaBox \[[^\]]+\]/g) || []);
  if (boxes.size !== 1) fail(`el PDF mezcla tamaños de página (${[...boxes].join(" · ")}).`);

  const txtDl = page.waitForEvent("download");
  await page.click("#btnKdpListing");
  const txtPath = join(dir, "ficha.txt");
  await (await txtDl).saveAs(txtPath);
  const txt = readFileSync(txtPath, "utf8");
  const title = txt.split("DESCRIPCIÓN:")[0];
  if (/zentangle|zendoodle|zendala/i.test(title)) fail("la ficha de KDP usa una marca en título o subtítulo.");
  if (!/Zentangle® es una marca registrada/.test(txt)) fail("la ficha de KDP no lleva la atribución.");
  if (!/Lomo: [\d.]+ in/.test(txt)) fail("la ficha de KDP no trae las medidas de la portada.");
  if (!/Dinosaurios/.test(title)) fail("la ficha de KDP no usa el tema del libro (dinosaurios).");
  const next = await page.textContent("#nextSteps");
  if (!/✓ PDF del interior/.test(next) || !/✓ Ficha KDP/.test(next) || !/✓ Receta/.test(next)) fail(`las descargas hechas no se marcan (${next}).`);

  // Libro abierto con avance por pliego y la página sigue respondiendo (R22).
  await page.evaluate(() => { window.__seen = new Set(); new MutationObserver(() => window.__seen.add(document.getElementById("status").textContent)).observe(document.getElementById("status"), { childList: true, characterData: true, subtree: true }); });
  await menuItem("Libro abierto");
  await page.waitForFunction(() => /Vista de libro abierta lista/.test(document.getElementById("status").textContent), null, { timeout: 600000 });
  const seen = await page.evaluate(() => [...window.__seen]);
  const steps = seen.filter((t) => /pliego \d+ de \d+/.test(t));
  if (steps.length < 3) fail(`el libro abierto no muestra el avance por pliego (${steps.length} avisos).`);

  // «Descargar todo»: un solo ZIP con interior, portada, ficha, ficha bilingüe y receta (R21).
  const got = [];
  let zipPath = null;
  page.on("download", async (d) => { got.push(d.suggestedFilename()); if (/\.zip$/.test(d.suggestedFilename())) { const to = join(mkdtempSync(join(tmpdir(), "zt-")), d.suggestedFilename()); await d.saveAs(to); zipPath = to; } });
  await page.click("#btnDownloadAll");
  await page.waitForFunction(() => /✓ Listo: .*\.zip con \d+ archivos/.test(document.getElementById("status").textContent), null, { timeout: 1800000 });
  for (let k = 0; k < 80 && !zipPath; k++) await new Promise((r) => setTimeout(r, 250));
  const zips = got.filter((n) => /\.zip$/.test(n));
  // Sin PDF ni textos sueltos de «Descargar todo»: solo el ZIP (el libro abierto de arriba es otra descarga).
  const loose = got.filter((n) => !/\.zip$/.test(n) && !/^libro_abierto_/.test(n));
  if (!(await page.$(".kdp-next"))) fail("tras «Descargar todo» no se explican los pasos en KDP.");
  // Móvil: la revisión ocupa la pantalla, sin desbordar, y la barra de descarga queda encima.
  await page.setViewportSize({ width: 390, height: 844 });
  const mob = await page.evaluate(() => {
    const b = document.getElementById("btnDownloadAll").getBoundingClientRect();
    return { top: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id, over: document.documentElement.scrollWidth - innerWidth, panel: document.querySelector(".panel-scroll").getClientRects().length };
  });
  if (mob.top !== "btnDownloadAll" || mob.over > 0 || mob.panel) fail(`la revisión en móvil no se puede usar bien (${JSON.stringify(mob)}).`);
  await page.setViewportSize({ width: 1280, height: 900 });
  if (zips.length !== 1 || !zipPath || loose.length) fail(`«Descargar todo» debía bajar un solo ZIP, sin archivos sueltos (${got.join(", ")}).`);
  else {
    // ZIP sin compresión (método «store»): se leen las cabeceras locales.
    const buf = readFileSync(zipPath), entries = {};
    for (let o = 0; o + 30 < buf.length && buf.readUInt32LE(o) === 0x04034b50;) {
      const size = buf.readUInt32LE(o + 18), nl = buf.readUInt16LE(o + 26), xl = buf.readUInt16LE(o + 28);
      const name = buf.subarray(o + 30, o + 30 + nl).toString("utf8");
      entries[name] = buf.subarray(o + 30 + nl + xl, o + 30 + nl + xl + size);
      o += 30 + nl + xl + size;
    }
    const names = Object.keys(entries);
    const pdfs = names.filter((n) => /\.pdf$/.test(n));
    if (pdfs.length !== 2) fail(`el ZIP debe traer 2 PDF (interior y portada): ${names.join(", ")}.`);
    for (const n of pdfs) if (entries[n].subarray(0, 4).toString() !== "%PDF" || entries[n].length < 5000) fail(`el PDF ${n} del ZIP no es válido.`);
    if (!pdfs.some((n) => /^libro_/.test(n)) || !pdfs.some((n) => /^portada_/.test(n))) fail(`faltan interior o portada en el ZIP: ${pdfs.join(", ")}.`);
    if (!names.some((n) => /^ficha_kdp/.test(n)) || !names.some((n) => /^ficha_bilingue/.test(n)) || !names.some((n) => /^receta_libro/.test(n))) fail(`faltan fichas o receta en el ZIP: ${names.join(", ")}.`);
    const bil = entries[names.find((n) => /^ficha_bilingue/.test(n))].toString("utf8");
    if (!/TABLA DE REGAL/.test(bil) || !/contenido generado con IA/.test(bil)) fail("la ficha bilingüe del ZIP está incompleta.");
    // El tema sigue al tipo de libro: antes el <select> se quedaba en «adult».
    if (!/Dinosaur Coloring Book/.test(bil)) fail("la ficha bilingüe del ZIP no usa el tema del libro (dinosaurios).");
  }

  if (errors.length) fail(`errores en la página: ${errors.join(" | ")}`);
  if (!process.exitCode) console.log(`✓ Libro de ${N} diseños (${BLANK === "1" ? "con" : "sin"} hojas en blanco): ${pages} páginas en el PDF, revisión completa y ficha KDP correcta.`);
} finally {
  await browser.close();
  server.close();
}
