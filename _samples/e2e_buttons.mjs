// Pulsa TODOS los botones visibles de cada pantalla y comprueba que cada uno
// hace algo (cambia la página, avisa, descarga o abre un selector), que no da
// error y que al acabar nada queda bloqueado. Después, los casos con prisa:
// doble clic, tocar otra página a medio cambiar y pulsar con el libro en marcha.
// Uso: npm run e2e:buttons   (ONLY=setup|photo|review|rush para una parte; MOBILE=1 en tamaño móvil)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
let chromium;
try { ({ chromium } = await import("playwright")); } catch { console.log("⚠ playwright no está instalado: ejecuta «npm install»."); process.exit(0); }
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  try { const body = await readFile(join(ROOT, path === "/" ? "index.html" : path)); res.writeHead(200, { "Content-Type": TYPES[extname(path)] || "application/octet-stream" }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const url = `http://localhost:${server.address().port}/index.html`;
let clicked = 0;
const fail = (m) => { console.error(`❌ ${m}`); process.exitCode = 1; };
const exec = process.env.PW_EXEC || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const browser = await chromium.launch(exec ? { executablePath: exec } : {});

async function open(name) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...(process.env.MOBILE ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true } : { viewport: { width: 1400, height: 950 } }), permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const log = { events: 0, downloads: [], prompts: "Mi libro" };
  page.on("pageerror", (e) => fail(`${name}: error en la página: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) fail(`${name}: ${m.text()}`); });
  page.on("download", (d) => { log.events++; log.downloads.push(d.suggestedFilename()); });
  page.on("filechooser", () => { log.events++; });
  page.on("dialog", (d) => { log.events++; d.accept(d.type() === "prompt" ? log.prompts : undefined).catch(() => {}); });
  await page.route(/jspdf/, async (r) => r.fulfill({ contentType: "text/javascript", body: await readFile(join(ROOT, "node_modules/jspdf/dist/jspdf.umd.min.js")) }));
  await page.route(/d3-delaunay/, async (r) => r.fulfill({ contentType: "text/javascript", body: await readFile(join(ROOT, "node_modules/d3-delaunay/dist/d3-delaunay.min.js")) }));
  await page.goto(url);
  await page.evaluate(async () => { window.__app = (await import("./js/ui/state.js")).appState; });
  const text = () => page.textContent("#status");
  // En reposo: ni trabajo, ni descarga, ni página a medio cambiar, ni botones bloqueados.
  const idle = () => page.waitForFunction(() => !window.__app.bookJob && !window.__app.exporting && !document.getElementById("btnRandomSeed").disabled && !document.querySelector(".book-tile.busy") && !/^(Dibujando|Generando|Preparando|Empaquetando)/.test(document.getElementById("status").textContent), null, { timeout: 180000 });
  // La descarga llega un poco después del aviso de la app.
  const got = async (test) => { for (let t = 0; t < 50 && !test(); t++) await page.waitForTimeout(100); return test(); };
  const snap = () => page.evaluate(() => {
    const s = document.body.innerHTML + [...document.querySelectorAll("input,select")].map((e) => e.value + e.checked).join() + document.activeElement?.id + [...document.querySelectorAll("*")].filter((e) => e.scrollTop).map((e) => e.scrollTop | 0).join() + scrollY + document.body.dataset.mode + location.href;
    let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
  });
  // Pulsa `sel` y exige un efecto visible sin mensaje de error.
  const press = async (sel, label = sel) => {
    await page.evaluate(() => { document.getElementById("status").textContent = "·"; });
    const el = page.locator(sel).first();
    if (await el.isDisabled()) return fail(`${name}: «${label}» está bloqueado en reposo.`);
    await el.scrollIntoViewIfNeeded().catch(() => {});
    const before = await snap(), ev = log.events;
    try { await el.click({ timeout: 5000 }); } catch (e) { return fail(`${name}: «${label}» no se puede pulsar: ${e.message.split("\n").slice(0, 1)}`); }
    clicked++;
    let ok = false;
    for (let t = 0; t < 30 && !ok; t++) { ok = log.events > ev || (await snap()) !== before; if (!ok) await page.waitForTimeout(100); }
    if (!ok) fail(`${name}: «${label}» no hace nada.`);
    await idle().catch(async () => fail(`${name}: «${label}» deja la app bloqueada (${await text()}).`));
    if (/^✗/.test(await text())) fail(`${name}: «${label}» da error: ${await text()}`);
  };
  // Botones visibles ahora mismo, con una marca para volver a encontrarlos.
  const visible = (root, skip = "") => page.evaluate(([root, skip]) => {
    document.querySelectorAll("[data-t]").forEach((e) => e.removeAttribute("data-t"));
    return [...document.querySelectorAll(root)].flatMap((r) => [...r.querySelectorAll("button, summary, [role=button]")]).filter((b) => b.getClientRects().length && !b.disabled && !(skip && b.matches(skip))).map((b, i) => { b.dataset.t = i; return (b.getAttribute("aria-label") || b.textContent).trim().replace(/\s+/g, " ").slice(0, 50); });
  }, [root, skip]);
  const pressAll = async (root, skip) => { const names = await visible(root, skip); for (let i = 0; i < names.length; i++) { if (await page.locator(`[data-t="${i}"]`).isVisible()) await press(`[data-t="${i}"]`, names[i]); } return names; };
  const set = (o) => page.evaluate((o) => { for (const [k, v] of Object.entries(o)) { const e = document.getElementById(k); if (e.type === "checkbox") e.checked = v; else e.value = String(v); for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); } }, o);
  const book = async (id, n, extra = {}) => { await page.click(`.recipe[data-id=${id}]`); await set({ bookPages: n, bookGuide: false, bookTurn: false, bookSpreads: false, bookAutoFix: false, ...extra }); await page.waitForTimeout(300); await idle(); await page.click("#btnBook"); await page.waitForFunction(() => window.__app.bookReview && !window.__app.bookJob, null, { timeout: 180000 }); await idle(); };
  await idle();
  return { page, log, text, idle, press, pressAll, visible, set, book, got, close: () => ctx.close() };
}

const parts = {
  // Ajustes: modo rápido, personalizar (todos los desplegables) y barra de la vista previa.
  async setup() {
    const { page, log, press, pressAll, text, idle, got, close } = await open("ajustes");
    await pressAll(".panel-header", "#btnLoadRecipe, .phases *");
    if (await page.isVisible("#libraryPanel")) await press("#btnCloseLibrary");
    await press("#btnLoadRecipe", "Abrir receta");
    // Cada pestaña enseña lo suyo y solo lo suyo; las flechas también cambian.
    for (const t of ["Book", "Page", "Sell", "Style"]) {
      await press(`#tab${t}`, `pestaña ${t}`);
      const shown = await page.$$eval(".step", (a) => a.filter((e) => e.getClientRects().length).map((e) => e.id));
      if (shown.join() !== `step${t}`) fail(`la pestaña ${t} enseña: ${shown}.`);
    }
    await page.focus("#tabStyle"); await page.keyboard.press("ArrowRight");
    if (!(await page.isVisible("#stepBook"))) fail("las flechas no cambian de pestaña.");
    await page.click("#tabStyle");
    const ids = await page.$$eval(".recipe", (a) => a.map((e) => e.dataset.id));
    if (ids.length < 14) fail(`faltan tipos de libro: ${ids}.`);
    for (const id of ids) { await press(`.recipe[data-id=${id}]`); if (!(await page.isVisible(`.recipe[data-id=${id}][aria-pressed=true]`))) fail(`tipo ${id}: no queda marcado.`); }
    // Los desplegables se abren y se cierran; se quedan abiertos para ver lo de dentro.
    for (const t of ["Book", "Page", "Sell", "Style"]) {
    await page.click(`#tab${t}`);
    const sums = await page.locator(".panel-scroll summary").count();
    for (let i = 0; i < sums; i++) { const s = page.locator(".panel-scroll summary").nth(i); if (!(await s.isVisible())) continue; const was = await s.evaluate((e) => e.parentElement.open); await s.click(); clicked++; if ((await s.evaluate((e) => e.parentElement.open)) === was) fail(`el desplegable «${await s.textContent()}» no responde.`); if (was) await s.click(); }
    }
    await pressAll(".sp-tabs");
    await page.click(".sp-tab >> nth=0");
    await press(".sp-card >> nth=2", "tarjeta de estilo");
    await press(".sp-card.selected", "estilo ya elegido");
    await page.click("#tabPage"); await press("#btnResetPreset"); await page.click("#tabSell"); await press("#btnBilingualListing"); await press("#btnCopyListing"); await press("#btnDownloadBilingualListing");
    await page.click("#tabStyle"); await press("#btnImportSvgFigure", "Importar sin archivo");
    await page.setInputFiles("#svgFigureUpload", join(ROOT, "figures/birds/barn_owl.svg"));
    if (existsSync(join(ROOT, "figures/birds/barn_owl.json"))) await page.setInputFiles("#jsonFigureUpload", join(ROOT, "figures/birds/barn_owl.json"));
    await press("#btnImportSvgFigure", "Importar silueta");
    if (!/^✓/.test((await page.textContent("#svgImportFeedback")).trim())) fail(`importar silueta: ${await page.textContent("#svgImportFeedback")}`);
    await page.click("#tabSell"); await press("#btnCover"); await press("#btnKdpListing"); await press("#btnExportMockups");
    if (!/Primero prepara/.test(await text())) fail("mockups sin libro: falta el aviso.");
    await press("#btnGenerateBatch");
    for (const [re, what] of [[/\.pdf$/, "portada"], [/ficha_kdp/, "ficha KDP"], [/ficha_bilingue/, "ficha bilingüe"], [/\.zip$/, "lote"]]) if (!(await got(() => log.downloads.some((n) => re.test(n))))) fail(`no se descargó: ${what} (${log.downloads.join(", ")}).`);
    await press("#btnRandomSeed"); await press("#btnGallery");
    if ((await page.locator(".gallery-item").count()) !== 8) fail("la galería no enseña 8 variaciones.");
    const code = (await page.locator(".gallery-item .gallery-label").nth(3).textContent()).match(/\d+/)[0];
    await press(".gallery-item >> nth=3", "variación 4");
    if ((await page.inputValue("#seed")) !== code) fail("la variación elegida no se usa.");
    log.downloads.length = 0;
    for (const f of ["PDF", "PNG", "SVG", "JSON"]) { await page.click(".preview-panel details.menu > summary, details.menu:has(#btnDownloadPDF) > summary"); await press(`#btnDownload${f}`); if (!(await got(() => log.downloads.some((n) => n.endsWith(`.${f.toLowerCase()}`))))) fail(`no se descargó el ${f}.`); }
    await idle(); await close();
  },
  async photo() {
    const { page, log, press, text, set, idle, close } = await open("foto");
    await page.evaluate(() => { for (let e = document.getElementById("imageUpload"); e; e = e.parentElement) if (e.tagName === "DETAILS") e.open = true; });
    await page.click("#useImageMode", { force: true });
    await page.waitForTimeout(800);
    if (!log.events || (await page.isChecked("#useImageMode"))) fail("«Usar la imagen» sin foto: debe abrir el selector y no quedar marcada.");
    const png = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 300; c.height = 380; const x = c.getContext("2d"); x.fillStyle = "#4a8a4a"; x.fillRect(0, 0, 300, 380); x.fillStyle = "#c0503c"; x.beginPath(); x.arc(150, 170, 90, 0, 7); x.fill(); x.fillStyle = "#101018"; x.fillRect(0, 300, 300, 80); return c.toDataURL("image/png").split(",")[1]; });
    const load = () => page.setInputFiles("#imageUpload", { name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    const drawn = async () => { await page.waitForFunction(() => /Foto a dibujo/.test(document.getElementById("status").textContent), null, { timeout: 60000 }); await idle(); };
    await load(); await drawn();
    await press("#btnRandomSeed");
    await press("#btnGallery");
    const items = await page.$$eval(".gallery-item", (a) => a.map((e) => e.querySelector("svg").innerHTML.replace(/ph[a-z0-9]+/g, "")));
    if (items.length !== 8 || new Set(items).size < 7) fail(`variaciones de la foto: ${items.length}, distintas ${new Set(items).size}.`);
    const lab = await page.textContent(".gallery-item:nth-child(6) .gallery-label");
    await press(".gallery-item >> nth=5", "variación de la foto");
    if (!lab.includes(`detalle ${await page.inputValue("#imageThreshold")} %`) || !(await page.$("#previewInner > svg [data-photo-lines]"))) fail("la variación de la foto no se usa.");
    await set({ imageBlend: 0 }); await page.waitForTimeout(400); await idle();
    await press("#btnGallery");
    const flat = await page.locator(".gallery-item").count();
    if (flat < 5) fail(`sin patrones solo hay ${flat} variaciones.`);
    await press(".gallery-item >> nth=1");
    await set({ imageBlend: 0.5, imageOffsetX: 20 }); await page.waitForTimeout(400); await idle();
    await press("#btnResetOffset");
    if ((await page.inputValue("#imageOffsetX")) !== "0") fail("«Restablecer» no centra la foto.");
    await page.click("details.menu:has(#btnDownloadPDF) > summary"); await press("#btnDownloadPNG");
    // Elegir otro tipo de libro deja la foto y cambia la vista.
    await press(".recipe[data-id=kids]");
    await page.waitForFunction(() => !document.querySelector("#previewInner [data-photo-lines]"), null, { timeout: 20000 }).catch(() => fail("con una foto activa, elegir un tipo de libro no cambia la vista."));
    await load().then(drawn);
    if (/^✗/.test(await text())) fail(await text());
    await close();
  },
  async review() {
    const { page, log, press, pressAll, text, book, set, idle, got, close } = await open("revisión");
    await page.evaluate(() => { globalThis.ZT_QUALITY_BAD_DM2 = -1; }); // todas marcadas, aunque no tengan ni una zona difícil: salen «Aceptar» y «Arreglar»
    await book("dino", 4);
    if (!(await page.isVisible("#btnFixFlagged"))) fail("el umbral de prueba no marca páginas.");
    await press("#btnBook", "PDF con páginas marcadas");
    if (!/Quedan/.test(await text())) fail("PDF con marcadas: falta el aviso.");
    await press(".tile-accept", "✓ Aceptar");
    await press("#btnOnlyFlagged"); await press("#btnOnlyFlagged");
    // Visor: todos sus botones.
    await press('.book-tile[data-index="1"] img', "abrir visor");
    await pressAll(".viewer", ".viewer-close, [data-edit], [data-zoom=fit]"); await press(".viewer [data-zoom=fit]");
    await press(".viewer .check input", "zonas en rojo");
    await press(".viewer [data-edit] >> text=↻", "visor ↻"); await press(".viewer [data-edit]:visible >> text=Aceptar", "visor ✓");
    await press(".viewer-close");
    await press('.book-tile[data-index="0"] img'); await press(".viewer [data-edit] >> text=Elegir", "visor 🎨");
    await press("#chooserMore"); await press("dialog.chooser >> text=Cerrar");
    await page.evaluate(() => { globalThis.ZT_QUALITY_BAD_DM2 = 1000; });
    await press("#btnFixFlagged");
    // Cada página: cambiar, deshacer, elegir, mover, fijar y quitar.
    const t = (i, c) => `.book-tile[data-index="${i}"] ${c}`;
    for (const c of [".tile-redo", ".tile-undo", ".tile-next", ".tile-prev", ".tile-pin", ".tile-pin", ".tile-pick"]) await press(t(1, c), c);
    await page.waitForFunction(() => !document.querySelector(".chooser-item")?.disabled, null, { timeout: 60000 });
    await press(".chooser-item >> nth=0", "propuesta");
    await press(t(3, ".tile-remove")); await press("#btnUndoEdit");
    await press("#btnAddPage"); await page.keyboard.press("Escape");
    for (let i = 0; i < 4; i++) if (await page.isVisible(t(i, ".tile-accept"))) await press(t(i, ".tile-accept"));
    await press("#btnSaveToLibrary");
    // Menú «Por separado»: cada archivo se descarga (la ficha bilingüe abre su sección).
    const menu = ".book-review-actions details.menu > summary", names = await page.$$eval("#nextSteps button", (b) => b.map((x) => x.firstChild.textContent));
    for (const [i, n] of names.entries()) {
      if (!(await page.isVisible("#nextSteps"))) { if (!(await page.isVisible(menu))) await press("#btnBackToBook", "Volver al libro"); await page.click(menu); }
      const had = log.downloads.length;
      await press(`#nextSteps button >> nth=${i}`, n);
      if (!/bilingüe/i.test(n) && !(await got(() => log.downloads.length > had))) fail(`«${n}» no descarga nada (${await text()}).`);
      if (/^⚠/.test(await text())) fail(`«${n}»: ${await text()}`);
      if (/bilingüe/i.test(n)) await page.waitForSelector("#btnBackToBook", { state: "visible" }).then(() => page.waitForTimeout(700));
    }
    if (!(await page.isVisible(".book-review"))) await press("#btnBackToBook");
    log.downloads.length = 0;
    await press("#btnBook", "Solo el PDF"); await press("#btnDownloadAll");
    if (!(await got(() => log.downloads.some((n) => /\.pdf$/.test(n)) && log.downloads.some((n) => /\.zip$/.test(n))))) fail(`faltan descargas: ${log.downloads}.`);
    // En móvil la revisión ocupa toda la pantalla: la cabecera vuelve con «← Ajustes».
    if (!process.env.MOBILE) for (const f of ["setup", "review", "download"]) await press(`.phases [data-phase=${f}]`, `paso ${f}`);
    await press("#btnToSettings"); await press("#btnBackToBook");
    if (process.env.MOBILE) { await press("#btnToSettings"); for (const f of ["review"]) await press(`.phases [data-phase=${f}]`, `paso ${f}`); await press("#btnToSettings"); }
    // Mis libros: abrir, volumen 2, renombrar y eliminar.
    await press("#btnLibrary"); await press(".lib-dup"); log.prompts = "Otro nombre"; await press(".lib-rename");
    if (!(await page.textContent("#libraryList")).includes("Otro nombre")) fail("no se renombra.");
    const n0 = await page.locator(".lib-del").count(); await press(".lib-del"); await page.waitForTimeout(500);
    if ((await page.locator(".lib-del").count()) !== n0 - 1) fail("no se elimina.");
    await press(".lib-load", "abrir de Mis libros");
    if (!(await page.isVisible("#btnAddPage"))) fail("«Abrir» no muestra el libro.");
    // Cambiar un ajuste ofrece preparar de nuevo.
    await set({ bookPages: 3 }); await page.waitForTimeout(200);
    if (!/Preparar de nuevo/.test(await page.textContent("#btnBook"))) fail("tras cambiar un ajuste no ofrece preparar de nuevo.");
    await press("#btnBook", "Preparar de nuevo");
    await page.click("#btnToSettings"); await press("#btnLibrary"); await press("#btnCloseLibrary");
    await idle(); await close();
  },
  // Con prisa.
  async rush() {
    const { page, log, text, book, idle, close } = await open("con prisa");
    await book("dino", 4);
    const seeds = () => page.evaluate(() => window.__app.bookReview.pages.map((p) => p.seed));
    const t = (i, c) => `.book-tile[data-index="${i}"] ${c}`, s0 = await seeds();
    // ↻ en la 3 y, sin esperar, quitar la 1: cambia la que se pidió.
    await page.evaluate(() => { document.querySelector('.book-tile[data-index="2"] .tile-redo').click(); document.querySelector('.book-tile[data-index="0"] .tile-remove').click(); });
    await idle();
    const s1 = await seeds();
    if (s1.length !== 3 || s1[0] !== s0[1] || s1[1] === s0[2] || s1[2] !== s0[3]) fail(`↻ con una página quitada a la vez cayó en otra: ${s0} → ${s1}.`);
    if ((await page.locator("#bookGrid .book-tile").count()) !== 3) fail("la cuadrícula no coincide con el libro.");
    // ↻ en todas a la vez, y dos veces en la misma.
    await page.evaluate(() => document.querySelectorAll(".tile-redo").forEach((b) => { b.click(); b.click(); }));
    await idle();
    const s2 = await seeds();
    if (s2.some((x, i) => x === s1[i])) fail("↻ en varias a la vez pierde alguna.");
    // ↻ y PDF seguidos: el PDF espera y sale una sola vez aunque se pulse dos.
    log.downloads.length = 0;
    await page.evaluate(() => { document.querySelector(".tile-redo").click(); const b = document.getElementById("btnDownloadAll"); b.click(); b.click(); });
    await page.waitForFunction(() => window.__app.exporting, null, { timeout: 10000 }).catch(() => {});
    // Con la descarga en marcha, los botones de página avisan y no tocan el libro.
    const n = (await seeds()).length;
    const said = await page.evaluate(() => { document.querySelector('.book-tile[data-index="2"] .tile-remove').click(); return document.getElementById("status").textContent; });
    if (!/⏳/.test(said)) fail(`pulsar durante la descarga no avisa: ${said}.`);
    await idle();
    // El ZIP puede tardar con la máquina cargada; luego, 1.5 s más por si saliera un segundo archivo.
    for (let k = 0; k < 40 && !log.downloads.some((x) => /\.zip$/.test(x)); k++) await page.waitForTimeout(500);
    await page.waitForTimeout(1500);
    if ((await seeds()).length !== n) fail("se quitó una página durante la descarga.");
    if (log.downloads.filter((x) => /\.zip$/.test(x)).length !== 1) fail(`doble clic en «Descargar todo»: ${log.downloads}.`);
    // Dos clics seguidos en portada → un archivo.
    log.downloads.length = 0;
    await page.evaluate(() => { const b = document.getElementById("btnCover"); b.click(); b.click(); });
    await idle(); await page.waitForTimeout(1500);
    if (log.downloads.length !== 1) fail(`doble clic en portada: ${log.downloads}.`);
    // «Figuras por página» no aplica al tarot: se oculta y el resumen no lo anuncia.
    const pickStyle = (style, groups) => page.evaluate(([k, g]) => {
      const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); };
      set("zPreset", k); if (g !== undefined) set("zGroups", g);
      return [document.getElementById("zGroupsRow").hidden, /varias figuras/.test(document.getElementById("bookSummary").textContent)];
    }, [style, groups]);
    const before = await page.evaluate(() => document.getElementById("zPreset").value);
    if (String(await pickStyle("zen_figure_cats", "all")) !== "false,true") fail("«Figuras por página» no responde en Gatos.");
    if (String(await pickStyle("zen_figure_tarot")) !== "true,false") fail("el tarot anuncia varias figuras por página.");
    await pickStyle(before, ""); await page.waitForTimeout(500); await idle();
    // Cancelar la preparación deja todo utilizable y conserva el libro anterior.
    await page.evaluate(() => { const e = document.getElementById("bookPages"); e.value = 12; e.dispatchEvent(new Event("change", { bubbles: true })); });
    await page.waitForTimeout(300); await idle();
    await page.click("#btnBook");
    await page.waitForFunction(() => document.querySelectorAll(".prep-tile img").length >= 1, null, { timeout: 60000 });
    const recipe = await page.evaluate(() => { const v = document.getElementById("zPreset").value; document.querySelector(".recipe[data-id=kids]").click(); return [v, document.getElementById("zPreset").value]; });
    if (recipe[0] !== recipe[1]) fail("cambiar de tipo con el libro en marcha altera los ajustes.");
    if (!(await page.isEnabled("#btnBook"))) fail("«Cancelar» está bloqueado.");
    await page.click("#btnBook"); await idle();
    if (!/cancelada/i.test(await text()) && !/✓/.test(await text())) fail(`cancelar: ${await text()}`);
    const stuck = await page.$$eval("button:disabled", (b) => b.filter((x) => x.getClientRects().length && !x.closest(".phases, .tile-tools") && !/Listing/.test(x.id)).map((x) => x.id || x.textContent));
    if (stuck.length) fail(`bloqueados tras cancelar: ${stuck}.`);
    await close();
  },
};

try {
  const todo = Object.entries(parts).filter(([k]) => !process.env.ONLY || process.env.ONLY.split(",").includes(k));
  for (const [k, run] of todo) { const c = clicked; await run().catch((e) => fail(`${k}: ${e.stack}`)); console.log(`· ${k}: ${clicked - c} pulsaciones comprobadas`); }
} finally { await browser.close(); server.close(); }
if (!process.exitCode) console.log("✓ Todos los botones responden, sin errores ni bloqueos.");
