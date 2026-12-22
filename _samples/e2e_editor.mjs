// Prueba en navegador del editor del libro (elegir, añadir, quitar, mover y
// deshacer; recarga y receta) y del modo «foto a dibujo».
// Uso: npm run e2e:editor   (SHOTS=carpeta guarda capturas)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { mkdtempSync, existsSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
let chromium;
try { ({ chromium } = await import("playwright")); } catch { console.log("⚠ playwright no está instalado: ejecuta «npm install»."); process.exit(0); }
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  try { const body = await readFile(join(ROOT, path === "/" ? "index.html" : path)); res.writeHead(200, { "Content-Type": TYPES[extname(path)] || "application/octet-stream" }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, r));
const fail = (m) => { console.error(`❌ ${m}`); process.exitCode = 1; };
const exec = process.env.PW_EXEC || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const browser = await chromium.launch(exec ? { executablePath: exec } : {});
try {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 950 } });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/jspdf|d3-delaunay/, (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  const url = `http://localhost:${server.address().port}/index.html`;
  const expose = () => page.evaluate(async () => { window.__app = (await import("./js/ui/state.js")).appState; });
  await page.goto(url);
  await expose();
  const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${n}.png`) }); };
  const st = () => page.evaluate(async () => {
    const { appState, ui } = await import("./js/ui/state.js"), { reviewIsFresh } = await import("./js/ui/review.js");
    const r = appState.bookReview;
    return { n: r.n, seeds: r.pages.map((p) => p.seed), figs: r.pages.map((p) => p.figure), slots: r.pages.map((p) => p.slot), fresh: reviewIsFresh(), field: Number(ui.bookPages.value), total: r.total, btn: document.getElementById("btnBook").textContent, tiles: document.querySelectorAll("#bookGrid .book-tile").length };
  });
  const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${what}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
  const sane = (s, n, what) => { if (s.n !== n || s.tiles !== n || s.field !== n || !s.fresh || !/PDF/.test(s.btn)) fail(`${what}: el libro no quedó listo con ${n} diseños (${JSON.stringify(s)}).`); };

  for (const [id, n] of [["adult", 6], ["mix", 4]].filter(([k]) => !process.env.ONLY || process.env.ONLY === k)) {
    await page.click(".mode-switch [data-mode=custom]");
    await page.click(`.recipe[data-id=${id}]`);
    await page.evaluate((v) => { for (const [k, x] of [["bookPages", String(v)], ["bookGuide", true], ["bookTurn", false], ["bookAutoFix", false]]) { const e = document.getElementById(k); if (e.type === "checkbox") e.checked = x; else e.value = x; e.dispatchEvent(new Event("change", { bubbles: true })); } }, n);
    await page.click("#btnBook");
    await page.waitForFunction(() => document.querySelector("#btnAddPage") && document.getElementById("btnBook").dataset.mode === "download", null, { timeout: 240000 });
    const s0 = await st();
    const tile = (i, c) => `.book-tile[data-index="${i}"] ${c}`;
    // Quitar y devolver.
    await page.click(tile(1, ".tile-remove"));
    const s1 = await st(); sane(s1, n - 1, "quitar"); same(s1.seeds, s0.seeds.filter((_, i) => i !== 1), "quitar cambia otras páginas");
    if (s1.total >= s0.total) fail("quitar un diseño no baja el número de páginas.");
    await page.click("#btnUndoEdit");
    const s2 = await st(); sane(s2, n, "deshacer quitar"); same(s2.seeds, s0.seeds, "deshacer quitar no devuelve el orden");
    // Mover con el botón y arrastrando.
    await page.click(tile(0, ".tile-next"));
    same((await st()).seeds.slice(0, 2), [s0.seeds[1], s0.seeds[0]], "mover");
    await page.click("#btnUndoEdit");
    await page.dragAndDrop(tile(0, "img"), tile(2, "img"));
    same((await st()).seeds.slice(0, 3), [s0.seeds[1], s0.seeds[2], s0.seeds[0]], "arrastrar");
    await page.click("#btnUndoEdit");
    same((await st()).seeds, s0.seeds, "deshacer mover");
    if (await page.isVisible("#btnUndoEdit")) fail("«Deshacer» sigue visible sin nada que deshacer.");
    // Elegir figura para el diseño 1.
    await page.click(tile(0, ".tile-pick"));
    await page.waitForFunction(() => document.querySelectorAll(".chooser-item img").length === 6, null, { timeout: 120000 });
    await shot(`elegir_${id}`);
    const want = await page.$eval("#chooserWhat", (s) => [...s.options].find((o) => o.value.startsWith("f:") && !/ya hay/.test(o.textContent)).value);
    await page.selectOption("#chooserWhat", want);
    await page.waitForFunction(() => document.querySelectorAll(".chooser-item img").length === 6, null, { timeout: 120000 });
    await page.click(".chooser-item >> nth=1");
    const s3 = await st(); sane(s3, n, "elegir");
    if (s3.figs[0] !== want.slice(2)) fail(`elegir figura: salió ${s3.figs[0]} y se pidió ${want}.`);
    // Añadir al principio.
    await page.click("#btnAddPage");
    await page.selectOption("#chooserWhere", "0");
    await page.waitForFunction(() => document.querySelectorAll(".chooser-item img").length >= 1 && !document.querySelector(".chooser-item").disabled, null, { timeout: 120000 });
    await page.click(".chooser-item >> nth=0");
    const s4 = await st(); sane(s4, n + 1, "añadir"); same(s4.seeds.slice(1), s3.seeds, "añadir cambia otras páginas");
    if (new Set(s4.slots).size !== n + 1) fail("la página añadida repite puesto.");
    // ↻ conserva la figura elegida; ← la recupera.
    await page.click(tile(1, ".tile-redo"));
    await page.waitForFunction((old) => window.__app.bookReview.pages[1].seed !== old, s4.seeds[1], { timeout: 60000 });
    if ((await st()).figs[1] !== want.slice(2)) fail("↻ olvida la figura elegida.");
    await page.waitForSelector(tile(1, ".tile-undo") + ":not([disabled])");
    await page.click(tile(1, ".tile-undo"));
    await page.waitForFunction((old) => window.__app.bookReview.pages[1].seed === old, s4.seeds[1], { timeout: 60000 });
    await page.waitForTimeout(1500); // extras y autoguardado
    await shot(`editor_${id}`);
    const svgs = () => page.evaluate(async () => { const { appState } = await import("./js/ui/state.js"), { regenBookPage } = await import("./js/ui/review.js"); const r = appState.bookReview, o = []; for (let i = 0; i < r.pages.length; i++) { const p = r.pages[i]; o.push(p.svg || (await regenBookPage(r, i, p, { thumb: false, quality: false })).svg); } return o; });
    const strip = (a) => a.map((s) => s.length), before = strip(await svgs());
    // Receta de ida y vuelta.
    const dl = page.waitForEvent("download");
    await page.click(".book-review-actions details.menu > summary");
    await page.click("#nextSteps button:has-text('Receta')");
    const rec = join(mkdtempSync(join(tmpdir(), "e2e-ed-")), "receta.json");
    await (await dl).saveAs(rec);
    // Recargar: el libro editado vuelve igual.
    await page.reload();
    await expose();
    // Con los ajustes de otro libro en pantalla no se abre solo: lo ofrece un botón.
    await page.waitForFunction(() => window.__app.bookJob || window.__app.bookReview || document.getElementById("btnContinueBook").hidden === false, null, { timeout: 30000 });
    if (await page.isVisible("#btnContinueBook")) await page.click("#btnContinueBook");
    await page.waitForFunction(() => !!document.querySelector("#btnAddPage") && !!window.__app?.bookReview && !window.__app?.bookJob, null, { timeout: 120000 }).catch(async () => fail(`no restaura el libro: ${await page.textContent("#status")}`));
    const s5 = await st(); sane(s5, n + 1, "recargar"); same(s5.seeds, s4.seeds, "recargar"); same(strip(await svgs()), before, "los dibujos cambian al recargar");
    await page.setInputFiles("#inputRecipe", rec);
    await page.waitForFunction(() => /Receta cargada/.test(document.getElementById("status").textContent), null, { timeout: 120000 });
    const s6 = await st(); sane(s6, n + 1, "receta"); same(s6.seeds, s4.seeds, "receta"); same(strip(await svgs()), before, "los dibujos cambian al abrir la receta");
    console.log(`✓ ${id}: quitar, mover, elegir, añadir, deshacer, recargar y receta.`);
  }

  // Foto a dibujo (imagen sintética: un disco rojo sobre verde de igual brillo).
  await page.click("#btnToSettings").catch(() => {});
  const png = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 500; const x = c.getContext("2d"); x.fillStyle = "#4a8a4a"; x.fillRect(0, 0, 400, 500); x.fillStyle = "#c0503c"; x.beginPath(); x.arc(200, 230, 120, 0, 7); x.fill(); x.fillStyle = "#101018"; x.fillRect(0, 400, 400, 100); return c.toDataURL("image/png").split(",")[1]; });
  await page.setInputFiles("#imageUpload", { name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.waitForFunction(() => /Foto a dibujo/.test(document.getElementById("status").textContent), null, { timeout: 60000 });
  const photo = () => page.evaluate(() => { const s = document.querySelector("#previewInner svg"); return { lines: s.querySelectorAll("[data-photo-lines]").length, tangles: s.querySelectorAll("[data-tangle]").length, uses: s.querySelectorAll("use").length, images: s.querySelectorAll("image").length }; });
  const p1 = await photo();
  if (!p1.lines || !p1.tangles || p1.images || p1.uses) fail(`la foto no se dibuja como líneas y patrones vectoriales (${JSON.stringify(p1)}).`);
  const disc = await page.evaluate(() => [...document.querySelectorAll("[data-photo-lines]")].some((p) => p.getAttribute("d").split("M").some((d) => { const y = [...d.matchAll(/ (-?[\d.]+)/g)].map((m) => +m[1]); return y.length > 20 && Math.min(...y) > 100 && Math.max(...y) < 600; })));
  if (!disc) fail("falta el contorno del disco rojo sobre verde.");
  await shot("foto");
  await page.evaluate(() => { const e = document.getElementById("imageSlices"); e.value = 12; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => /12 simetrías/.test(document.getElementById("status").textContent), null, { timeout: 60000 });
  if ((await photo()).uses !== 12) fail("la simetría no repite la porción 12 veces.");
  await shot("foto_simetria");
  console.log("✓ Foto a dibujo: líneas y patrones vectoriales, con y sin simetría.");
  if (errors.length) fail(`errores en la página: ${errors.join(" | ")}`);
} catch (e) { fail(e.stack); } finally { await browser.close(); server.close(); }
if (!process.exitCode) console.log("✓ Editor y fotos verificados en el navegador.");
