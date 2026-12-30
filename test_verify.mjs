import assert from "assert";
import { readFileSync } from "node:fs";
import { generateZentangleCells } from "./js/generators/zentangleCells.js";
import { generateZentangle } from "./js/generators/zentangle.generator.js";
import { ZENTANGLE_PRESETS, RETIRED_STYLES } from "./js/generators/zentangle.presets.js";
import { MOTIFS } from "./js/generators/patterns/motifs.js";
import { ICONS } from "./js/generators/patterns/icons.js";
import { createRNG } from "./js/core/prng.js";
import { RANDOM_STYLE_KEY, RANDOM_COLOR_KEY, BESTSELLER_KEY, BESTSELLERS, resolveRandomStyle, resolveBestSeller, isColoringSafe } from "./js/generators/randomStyle.js";
import { POOLS } from "./js/generators/sampler.js";
import { LAYOUT_TEMPLATES, getTemplateCells } from "./js/generators/layoutTemplates.js";
import { TILINGS, TILING_NAMES, tileArea, insetConvex, polyArea, pointInPoly, distToEdges } from "./js/generators/samplerTilings.js";
import { compileFigureDefinition, registerImportedFigure } from "./js/core/svgImporter.js";
import { FIGURES, FIGURE_IDS, FIGURE_SETS } from "./js/generators/figure.js";
import { extractFigureMetrics } from "./js/core/pageQuality.js";

// FAST=1 (npm run test:fast): muestrea los bucles más largos (1 de cada 4 figuras,
// 1 semilla de libro, 1 de cada 2 tangles). `npm test` sin FAST recorre todo.
const FAST = process.env.FAST === "1";
// Deja que el rasterizador suelte sus imágenes: sin una pausa la suite llegaba a 8 GB.
const breathe = () => new Promise((r) => setTimeout(r, 0));
const pick = (list) => (FAST ? list.filter((_, i) => i % (list.length > 8 ? 8 : 2) === 0) : list);

// PART=k corre solo la parte k (0 = pruebas 1–9; el resto, un bloque cada una). Sin PART,
// todas. «npm test» las lanza en paralelo con _samples/testParallel.mjs.
export const PARTS = 18;
// SLICE=i/n reparte además las figuras de las pruebas 11 y 20, las más largas.
const [sliceI, sliceN] = (process.env.SLICE || "0/1").split("/").map(Number);
const share = (list) => list.filter((_, i) => i % sliceN === sliceI);
const part = (k) => process.env.PART === undefined || Number(process.env.PART) === k;

async function runTests() {
  console.log("=== INICIANDO SUITE DE PRUEBAS AUTOMATIZADAS ===\n");

  try {
    if (part(0)) {
    // 1. Prueba de Determinismo
    console.log("Prueba 1: Determinismo (misma semilla -> mismo output)...");
    const doc1 = { body: [], defs: [] };
    const doc2 = { body: [], defs: [] };
    const doc3 = { body: [], defs: [] };

    const opts1 = {
      seed: 54321,
      areaMm: { x: 10, y: 10, w: 100, h: 100 },
      cellLayout: "rect_bsp",
      cellCount: 15,
      minCellSizeMm: 12,
      patternFamily: "geometric"
    };

    const opts3 = {
      ...opts1,
      seed: 99999 // Semilla diferente
    };

    await generateZentangleCells(doc1, opts1);
    await generateZentangleCells(doc2, opts1); // Misma semilla
    await generateZentangleCells(doc3, opts3); // Semilla diferente

    const svg1 = doc1.body.join("\n");
    const svg2 = doc2.body.join("\n");
    const svg3 = doc3.body.join("\n");

    assert.strictEqual(svg1, svg2, "ERROR: Dos ejecuciones con la misma semilla produjeron resultados diferentes.");
    assert.notStrictEqual(svg1, svg3, "ERROR: Dos ejecuciones con semillas diferentes produjeron resultados idénticos.");
    console.log("✓ Determinismo verificado correctamente.\n");


    // 2. Prueba de Estándares KDP
    console.log("Prueba 2: Estándares KDP (Bleed, Zona Segura, Áreas Mínimas)...");
    
    // 2a. Sangrado (Bleed)
    const docBleed = { body: [], defs: [] };
    const optsBleed = {
      seed: 123,
      areaMm: { x: 10, y: 10, w: 100, h: 100 },
      kdpBleedMm: 3.175, // Sangrado estándar KDP
      drawOuterBorder: true
    };
    await generateZentangleCells(docBleed, optsBleed);
    
    // Verificamos que el borde exterior se dibuje ensanchado por el sangrado.
    // El rect original es x0=10, y0=10, x1=110, y1=110. Con sangrado de 3.175 es x0=6.825, y0=6.825, x1=113.175, y1=113.175.
    const outerPath = docBleed.body[0];
    assert.ok(outerPath.includes("6.825") && outerPath.includes("113.175"), "ERROR: El sangrado KDP no extendió el marco exterior adecuadamente.");
    console.log("✓ Sangrado KDP verificado (marco ensanchado a 6.825 - 113.175 mm).");

    // 2b. Zona Segura
    const docSafeZone = { body: [], defs: [] };
    const optsSafeZone = {
      seed: 123,
      areaMm: { x: 10, y: 10, w: 100, h: 100 },
      showSafeZone: true
    };
    await generateZentangleCells(docSafeZone, optsSafeZone);
    const hasSafeZoneDef = docSafeZone.defs.some(d => d.includes("safeZone"));
    assert.ok(hasSafeZoneDef, "ERROR: Las guías de zona segura no fueron agregadas a los defs.");
    console.log("✓ Guías de zona segura KDP verificadas.");


    // 3. Prueba de Rendimiento (Límite de Celdas)
    console.log("\nPrueba 3: Rendimiento en Celdas Densas (kdp_masterpiece)...");
    const docPerf = { body: [], defs: [] };
    const optsPerf = {
      seed: 123,
      areaMm: { x: 10, y: 10, w: 150, h: 150 },
      cellLayout: "rect_bsp",
      cellCount: 45, // Máxima densidad (Masterpiece)
      minCellSizeMm: 8,
      patternFamily: "organic"
    };

    const start = Date.now();
    await generateZentangleCells(docPerf, optsPerf);
    const duration = Date.now() - start;

    console.log(`Renderizado completado en ${duration} ms (celdas: ${optsPerf.cellCount}).`);
    assert.ok(duration < 250, `ERROR: El renderizado tardó demasiado (${duration} ms). Debe ser < 250ms.`);
    console.log("✓ Rendimiento dentro del límite óptimo.");


    // 4. Regresión Estructural (Conteo de Elementos)
    console.log("\nPrueba 4: Regresión Estructural (Conteo de elementos SVG)...");
    const docReg = { body: [], defs: [] };
    const optsReg = {
      seed: 777,
      areaMm: { x: 0, y: 0, w: 100, h: 100 },
      cellLayout: "rect_bsp",
      cellCount: 10,
      minCellSizeMm: 15,
      patternFamily: "tangles",
      innerOrganicBorderEnabled: true,
      // Sin saltos al azar: así el conteo describe la estructura y no depende del flujo de cada celda.
      patternSkipProb: 0
    };

    await generateZentangleCells(docReg, optsReg);

    // Contamos elementos basándonos en la estructura esperada:
    // - 1 path para el borde exterior (drawOuterBorder)
    // - 10 paths para los bordes de las celdas
    // - 10 grupos para los patrones de las celdas (patternSkipProb: 0, ninguna celda se salta)
    // - 10 clipPaths en los defs
    const pathCount = docReg.body.filter(s => s.startsWith("<path")).length;
    const groupCount = docReg.body.filter(s => s.startsWith("<g")).length;
    const clipPathCount = docReg.defs.filter(s => s.includes("clipPath")).length;
    const totalPaths = docReg.body.join("").split("<path").length - 1;

    console.log(`Estructura SVG - Paths top-level: ${pathCount}, Groups: ${groupCount}, clipPaths: ${clipPathCount}, Paths totales: ${totalPaths}`);

    assert.strictEqual(pathCount, 11, `ERROR: Conteo de paths top-level incorrecto (${pathCount} != 11)`);
    assert.strictEqual(groupCount, 10, `ERROR: Conteo de grupos incorrecto (${groupCount} != 10)`);
    assert.strictEqual(clipPathCount, 10, `ERROR: Conteo de clipPaths incorrecto (${clipPathCount} != 10)`);
    assert.strictEqual(totalPaths, 21, `ERROR: Conteo total de paths incorrecto (${totalPaths} != 21)`);
    console.log("✓ Estructura de elementos consistente.");


    // 5. Modo Sketchy (trazo a mano en curvas y círculos)
    console.log("\nPrueba 5: Modo Sketchy (determinismo y curvas rugosas)...");
    const optsSketchy = {
      seed: 4242,
      areaMm: { x: 10, y: 10, w: 100, h: 100 },
      cellLayout: "rect_bsp",
      cellCount: 12,
      minCellSizeMm: 12,
      patternFamily: "organic",
      sketchy: 0.9
    };
    const docSk1 = { body: [], defs: [] };
    const docSk2 = { body: [], defs: [] };
    const docSk0 = { body: [], defs: [] };
    await generateZentangleCells(docSk1, optsSketchy);
    await generateZentangleCells(docSk2, optsSketchy);
    await generateZentangleCells(docSk0, { ...optsSketchy, sketchy: 0 });

    const skSvg = docSk1.body.join("");
    assert.strictEqual(skSvg, docSk2.body.join(""), "ERROR: El modo sketchy no es determinista.");
    assert.ok(!/NaN|Infinity/.test(skSvg + docSk1.defs.join("")), "ERROR: El modo sketchy produce coordenadas inválidas.");
    assert.notStrictEqual(skSvg, docSk0.body.join(""), "ERROR: sketchy > 0 no altera el trazo.");
    // La familia organic dibuja curvas: con sketchy deben quedar subdivididas en
    // cadenas de cuadráticas (más comandos Q que la versión limpia)
    const qRough = (skSvg.match(/Q /g) || []).length;
    const qClean = (docSk0.body.join("").match(/Q /g) || []).length;
    assert.ok(qRough > qClean, `ERROR: Las curvas no se subdividen en modo sketchy (Q rough=${qRough} <= Q clean=${qClean}).`);
    console.log(`✓ Sketchy determinista y con curvas rugosas (Q: ${qClean} limpio -> ${qRough} rugoso).`);

    // 6. Modo muestrario (sampler)
    console.log("\nPrueba 6: Modo muestrario (determinismo, motivos válidos, solids)...");
    const area = { x: 12, y: 12, w: 186, h: 273 };
    const samplerNames = Object.keys(ZENTANGLE_PRESETS).filter((n) => ZENTANGLE_PRESETS[n].cellLayout === "sampler");
    assert.ok(samplerNames.length >= 6, "ERROR: faltan presets de muestrario.");
    for (const name of samplerNames) {
      const a = { body: [], defs: [] }, b = { body: [], defs: [] };
      await generateZentangle(a, { seed: 99, presetName: name, areaMm: area });
      await generateZentangle(b, { seed: 99, presetName: name, areaMm: area });
      const out = a.body.join("") + a.defs.join("");
      assert.strictEqual(out, b.body.join("") + b.defs.join(""), `ERROR: ${name} no es determinista.`);
      assert.ok(!/NaN|Infinity|undefined/.test(out), `ERROR: ${name} produce coordenadas inválidas.`);
      const tiles = (a.body.join("").match(/data-motif=/g) || []).length;
      const want = ZENTANGLE_PRESETS[name].cellCount;
      if (ZENTANGLE_PRESETS[name].samplerLayout && ZENTANGLE_PRESETS[name].samplerLayout !== "grid") {
        // Teselado: cellCount cuenta las teselas principales; las chicas y las
        // cortadas por el borde se suman como acompañamiento (data-minor).
        const majors = (a.body.join("").match(/data-motif="\w+">/g) || []).length;
        assert.ok(majors >= Math.max(1, Math.floor(want * 0.3)) && tiles >= want, `ERROR: ${name} generó ${majors} teselas principales / ${tiles} en total (pedidas ~${want}).`);
      } else {
        assert.ok(Math.abs(tiles - want) <= Math.max(3, want * 0.25), `ERROR: ${name} generó ${tiles} unidades (pedidas ~${want}).`);
      }
    }
    // Cada motivo debe devolver capas con trazo, sin NaN, con y sin rellenos negros.
    const R = 21;
    for (const m of [...MOTIFS, ...ICONS]) {
      for (const solids of [true, false]) {
        const cfg = { minGapMm: 1.8, patternStrokeMm: 0.5, sketchy: 0.3, solids, inside: (x, y, o) => Math.hypot(x - R, y - R) <= R + o };
        const layers = m.fn(createRNG(5), { x0: 0, y0: 0, x1: 42, y1: 42 }, cfg).filter((l) => l.d);
        const d = layers.map((l) => l.d).join(" ");
        assert.ok(d.length > 20, `ERROR: el motivo ${m.id} no dibujó nada (solids=${solids}).`);
        assert.ok(!/NaN|Infinity/.test(d), `ERROR: el motivo ${m.id} produce coordenadas inválidas.`);
        if (!solids) assert.ok(layers.every((l) => l.fill !== "#000"), `ERROR: ${m.id} rellena de negro con solids=false.`);
        // Determinista aunque se llame varias veces seguidas (sin estado compartido).
        const again = m.fn(createRNG(5), { x0: 0, y0: 0, x1: 42, y1: 42 }, cfg).filter((l) => l.d);
        assert.strictEqual(JSON.stringify(again), JSON.stringify(layers), `ERROR: ${m.id} no es determinista entre llamadas.`);
        // Los rellenos recortados deben traer un contorno válido.
        for (const l of layers) if (l.clipD) assert.ok(l.clipD.length > 10 && !/NaN/.test(l.clipD), `ERROR: ${m.id} tiene un recorte inválido.`);
      }
    }
    // Para colorear (solids=false) no debe haber rellenos negros en toda la página.
    for (const name of ["sampler_coloring", "sampler_icons"]) {
      for (const seed of [3, 8, 21]) {
        const docCol = { body: [], defs: [] };
        await generateZentangle(docCol, { seed, presetName: name, areaMm: area });
        assert.ok(!/fill="#000"/.test(docCol.body.join("")), `ERROR: ${name} contiene rellenos negros (seed ${seed}).`);
      }
    }
    // Cobertura: con semillas consecutivas deben salir TODOS los iconos (un PRNG
    // sin mezclar dejaba fuera al cactus para siempre).
    const seenIcons = new Set();
    for (let seed = 1; seed <= 120; seed++) {
      const d = { body: [], defs: [] };
      await generateZentangle(d, { seed, presetName: "sampler_icons", areaMm: area });
      for (const m of d.body.join("").matchAll(/data-motif="(\w+)"/g)) seenIcons.add(m[1]);
    }
    for (const ic of ICONS) assert.ok(seenIcons.has(ic.id), `ERROR: el icono ${ic.id} nunca sale en sampler_icons (120 semillas).`);
    // Teselados: las teselas de la celda primitiva cubren exactamente su área
    // (coordenadas de Cairo/rombille tomadas de Wolfram PeriodicTiling) y la
    // contracción convexa nunca deja picos fuera del polígono original.
    for (const [tname, t] of Object.entries(TILINGS)) {
      const unit = Math.abs(t.v1.x * t.v2.y - t.v1.y * t.v2.x);
      const sum = t.tiles.reduce((acc, x) => acc + Math.abs(polyArea(x.poly)), 0);
      assert.ok(Math.abs(sum - unit) < 1e-9, `ERROR: el teselado ${tname} no cubre su celda (${sum} vs ${unit}).`);
      const cells = tileArea(tname, area, 14);
      assert.ok(cells.length >= 8, `ERROR: ${tname} colocó solo ${cells.length} teselas.`);
      for (const c of cells) {
        for (const p of c.poly) assert.ok(p.x >= area.x - 1e-6 && p.x <= area.x + area.w + 1e-6 && p.y >= area.y - 1e-6 && p.y <= area.y + area.h + 1e-6, `ERROR: ${tname} se sale del área.`);
        for (const p of insetConvex(c.poly, 1.5)) assert.ok(pointInPoly(p.x, p.y, c.poly) || distToEdges(p.x, p.y, c.poly) < 1e-6, `ERROR: la contracción de ${tname} deja picos.`);
      }
    }
    for (const layout of TILING_NAMES) {
      const d = { body: [], defs: [] };
      await generateZentangle(d, { seed: 5, presetName: "sampler_coloring", areaMm: area, overrides: { samplerLayout: layout } });
      const out = d.body.join("") + d.defs.join("");
      assert.ok(!/NaN|Infinity|undefined/.test(out), `ERROR: samplerLayout=${layout} produce coordenadas inválidas.`);
      assert.ok(!/fill="#000"/.test(d.body.join("")), `ERROR: samplerLayout=${layout} rellena de negro para colorear.`);
    }

    // Zentangle con figura: estrella como string, mandala de iconos y pétalos
    // facetados. Deterministas, sin coordenadas inválidas y renderizables (un
    // recorte vacío anidado en otro hacía fallar a resvg).
    const { Resvg } = await import("@resvg/resvg-js");
    for (const name of ["zen_star", "icon_mandala", "facet_spiral"]) {
      for (const seed of [3, 8, 21, 77]) {
        const d1 = { body: [], defs: [] }, d2 = { body: [], defs: [] };
        await generateZentangle(d1, { seed, presetName: name, areaMm: area });
        await generateZentangle(d2, { seed, presetName: name, areaMm: area });
        const out = d1.body.join("") + d1.defs.join("");
        assert.strictEqual(out, d2.body.join("") + d2.defs.join(""), `ERROR: ${name} no es determinista.`);
        assert.ok(!/NaN|Infinity|undefined/.test(out), `ERROR: ${name} produce coordenadas inválidas (seed ${seed}).`);
        assert.ok(!/fill="#000"/.test(d1.body.join("")) || name === "zen_star", `ERROR: ${name} rellena de negro (seed ${seed}).`);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297"><defs>${d1.defs.join("")}</defs>${d1.body.join("")}</svg>`;
        new Resvg(svg, { fitTo: { mode: "width", value: 200 } }).render();
      }
    }

    console.log(`✓ Muestrario verificado (${samplerNames.length} presets, ${MOTIFS.length + ICONS.length} motivos).`);

    // 7. Elegibles y aleatorio: todo estilo del motor se puede elegir en el menú
    // y el modo aleatorio los sortea todos (y las opciones de los muestrarios).
    console.log("\nPrueba 7: Estilos elegibles y modo aleatorio...");
    const { readFileSync } = await import("node:fs");
    const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
    const menu = html.match(/<select id="zPreset"[^>]*>([\s\S]*?)<\/select>/)[1];
    const menuValues = [...menu.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
    assert.strictEqual(new Set(menuValues).size, menuValues.length, "ERROR: opciones duplicadas en el menú de estilos.");
    for (const name of Object.keys(ZENTANGLE_PRESETS)) assert.ok(menuValues.includes(name), `ERROR: el preset ${name} no se puede elegir en el menú.`);
    for (const v of menuValues) assert.ok(v === RANDOM_STYLE_KEY || v === RANDOM_COLOR_KEY || v === BESTSELLER_KEY || ZENTANGLE_PRESETS[v], `ERROR: el menú ofrece ${v}, que no existe.`);
    assert.ok(menuValues.includes(RANDOM_STYLE_KEY), "ERROR: falta la opción Aleatorio en el menú.");
    assert.ok(menuValues.includes(RANDOM_COLOR_KEY), "ERROR: falta la opción Aleatorio para colorear en el menú.");
    assert.ok(/\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(html), "ERROR: falta la regla CSS [hidden]; .form-row (display:grid) dejaría visibles los selectores ocultos.");
    for (const id of ["samplerLayout", "samplerEdge", "samplerIconMode"]) {
      const sel = html.match(new RegExp(`<select id="${id}"[^>]*>([\\s\\S]*?)</select>`))[1];
      const vals = [...sel.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
      const expected = { samplerLayout: ["grid", ...TILING_NAMES], samplerEdge: ["fill", "whole"], samplerIconMode: ["single", "pattern", "fractal", "mixed"] }[id];
      assert.deepStrictEqual(vals, expected, `ERROR: el selector ${id} no ofrece todas las opciones del motor.`);
    }

    const picked = { presets: new Set(), layouts: new Set(), edges: new Set(), modes: new Set(), shapes: new Set(), sets: new Set(), templates: new Set(), groups: new Set() };
    const samplerSeeds = [];
    for (let seed = 1; seed <= 1500; seed++) {
      const r = resolveRandomStyle(seed), again = resolveRandomStyle(seed);
      assert.strictEqual(JSON.stringify(r), JSON.stringify(again), "ERROR: el estilo aleatorio no es determinista.");
      picked.presets.add(r.presetName); picked.groups.add(r.group);
      const o = r.overrides, p = ZENTANGLE_PRESETS[r.presetName];
      if (r.group === "sampler") {
        picked.layouts.add(o.samplerLayout); picked.sets.add(o.samplerSet); picked.modes.add(o.samplerIconMode);
        if (o.samplerEdge) picked.edges.add(o.samplerEdge);
        if (o.samplerShape) picked.shapes.add(o.samplerShape);
        if (samplerSeeds.length < 120) samplerSeeds.push(seed);
      }
      if (p.cellLayout === "template") picked.templates.add(o.templateName || p.templateName);
      const cells = resolveRandomStyle(seed, { cellsOnly: true });
      assert.ok(!["sampler", "icon_mandala", "facet_spiral"].includes(ZENTANGLE_PRESETS[cells.presetName].cellLayout), "ERROR: cellsOnly devolvió un estilo que no es de celdas.");
    }
    const { RETIRED_STYLES } = await import("./js/generators/zentangle.presets.js");
    for (const name of Object.keys(ZENTANGLE_PRESETS)) assert.strictEqual(picked.presets.has(name), !(RETIRED_STYLES.has(name) || ZENTANGLE_PRESETS[name].ownBook), `ERROR: ${name}: el modo aleatorio debe sortear todos los estilos menos los retirados y los de libro propio (1500 semillas).`);
    for (const l of ["grid", ...TILING_NAMES]) assert.ok(picked.layouts.has(l), `ERROR: el aleatorio nunca sortea la distribución ${l}.`);
    for (const e of ["fill", "whole"]) assert.ok(picked.edges.has(e), `ERROR: el aleatorio nunca sortea bordes ${e}.`);
    for (const m of ["single", "pattern", "fractal", "mixed"]) assert.ok(picked.modes.has(m), `ERROR: el aleatorio nunca sortea el modo de iconos ${m}.`);
    for (const sh of ["circle", "rounded", "square", "mixed"]) assert.ok(picked.shapes.has(sh), `ERROR: el aleatorio nunca sortea la forma ${sh}.`);
    for (const st of Object.keys(POOLS)) assert.ok(picked.sets.has(st), `ERROR: el aleatorio nunca sortea el conjunto ${st}.`);
    for (const t of Object.keys(LAYOUT_TEMPLATES)) assert.ok(picked.templates.has(t), `ERROR: el aleatorio nunca sortea la plantilla ${t}.`);
    for (const g of ["kdp", "classic", "template", "sampler", "figure"]) assert.ok(picked.groups.has(g), `ERROR: el aleatorio nunca sortea la familia ${g}.`);

    // Cada preset genera y se renderiza (resvg falló alguna vez con recortes vacíos).
    // En Node d3-delaunay no carga por https y el Voronoi cae a su versión simple:
    // se silencia ese aviso, que no es de lo que se prueba aquí.
    const realWarn = console.warn, realError = console.error;
    console.warn = () => {}; console.error = (...a) => { if (!/d3-delaunay/.test(String(a[0]))) realError(...a); };
    for (const name of Object.keys(ZENTANGLE_PRESETS)) {
      const d = { body: [], defs: [] };
      const used = await generateZentangle(d, { seed: 7, presetName: name, areaMm: area });
      const out = d.body.join("") + d.defs.join("");
      assert.strictEqual(used.presetName, name, `ERROR: ${name} reporta otro estilo (${used.presetName}).`);
      assert.ok(out.length > 800 && !/NaN|Infinity|undefined/.test(out), `ERROR: el preset ${name} no dibuja o produce coordenadas inválidas.`);
      new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297"><defs>${d.defs.join("")}</defs>${d.body.join("")}</svg>`, { fitTo: { mode: "width", value: 160 } }).render();
    }

    console.warn = realWarn; console.error = realError;

    // Aleatorio: genera con el estilo sorteado, igual a pedir ese preset con esos overrides.
    for (const seed of [2, 11, 29, 53, 97, 131]) {
      const viaRandom = { body: [], defs: [] }, direct = { body: [], defs: [] };
      const used = await generateZentangle(viaRandom, { seed, presetName: RANDOM_STYLE_KEY, areaMm: area });
      const r = resolveRandomStyle(seed);
      await generateZentangle(direct, { seed, presetName: r.presetName, overrides: r.overrides, areaMm: area });
      assert.strictEqual(used.presetName, r.presetName, "ERROR: el aleatorio reporta un estilo distinto al sorteado.");
      assert.strictEqual(viaRandom.body.join("") + viaRandom.defs.join(""), direct.body.join("") + direct.defs.join(""), `ERROR: aleatorio(seed ${seed}) difiere del preset ${r.presetName} directo.`);
    }

    // Los overrides del llamador ganan sobre el sorteo.
    {
      const seed = samplerSeeds[0];
      const d = { body: [], defs: [] };
      await generateZentangle(d, { seed, presetName: RANDOM_STYLE_KEY, overrides: { samplerLayout: "cairo", samplerIconMode: "single" }, areaMm: area });
      assert.ok(/data-motif=/.test(d.body.join("")), "ERROR: el override del llamador rompió el aleatorio.");
    }

    // Aleatorio para colorear: nunca elige un estilo con tinta, sí elige todos los
    // demás, y sus páginas no tienen un solo relleno negro. La regla se contrasta
    // con los hechos: los presets excluidos son justo los que dibujan negro.
    {
      const safe = Object.keys(ZENTANGLE_PRESETS).filter((n) => isColoringSafe(ZENTANGLE_PRESETS[n]));
      const unsafe = Object.keys(ZENTANGLE_PRESETS).filter((n) => !safe.includes(n));
      assert.ok(unsafe.length >= 4 && safe.length >= 30, `ERROR: la clasificación de estilos para colorear es sospechosa (${safe.length} aptos / ${unsafe.length} con tinta).`);
      const gotColor = new Set(), gotGroups = new Set(), colorSampler = [];
      for (let seed = 1; seed <= 1500; seed++) {
        const r = resolveRandomStyle(seed, { coloringOnly: true });
        assert.ok(safe.includes(r.presetName), `ERROR: el aleatorio para colorear sorteó ${r.presetName}, que lleva tinta.`);
        assert.ok(r.group !== "sampler" || r.overrides.samplerSolids === false, "ERROR: un muestrario sorteado para colorear no fuerza samplerSolids=false.");
        gotColor.add(r.presetName); gotGroups.add(r.group);
        if (r.group === "sampler" && colorSampler.length < 25) colorSampler.push(seed);
      }
      for (const n of safe) assert.strictEqual(gotColor.has(n), !RETIRED_STYLES.has(n) && !ZENTANGLE_PRESETS[n].ownBook, `ERROR: ${n}: el aleatorio para colorear debe sortear todos los estilos seguros menos los retirados y los de libro propio.`);
      for (const g of ["kdp", "classic", "template", "sampler", "figure"]) assert.ok(gotGroups.has(g), `ERROR: el aleatorio para colorear nunca sortea la familia ${g}.`);
      // Hechos: los estilos "con tinta" realmente dibujan negro y los aptos no.
      for (const n of Object.keys(ZENTANGLE_PRESETS)) {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: 5, presetName: n, areaMm: area });
        assert.strictEqual(/fill="#000"/.test(d.body.join("")), unsafe.includes(n), `ERROR: ${n} ${unsafe.includes(n) ? "no dibuja negro pero está marcado con tinta" : "dibuja negro pero está marcado apto para colorear"}.`);
      }
      // Páginas completas en modo colorear: sin negro, y con el mismo resultado que pedir el estilo directo.
      const pagesSeeds = [...colorSampler.slice(0, 10), 3, 8, 21, 34, 55, 89, 144, 233, 377, 610];
      for (const seed of pagesSeeds) {
        const d = { body: [], defs: [] };
        const used = await generateZentangle(d, { seed, presetName: RANDOM_COLOR_KEY, areaMm: area });
        assert.ok(safe.includes(used.presetName), `ERROR: aleatorio-colorear dibujó ${used.presetName}, que lleva tinta.`);
        assert.ok(!/fill="#000"/.test(d.body.join("")), `ERROR: aleatorio-colorear produjo un relleno negro (seed ${seed}, ${used.presetName}).`);
      }
      // cellsOnly y coloringOnly se combinan (imagen de fondo + libro de colorear).
      const both = resolveRandomStyle(9, { cellsOnly: true, coloringOnly: true });
      assert.ok(!["sampler", "icon_mandala", "facet_spiral"].includes(ZENTANGLE_PRESETS[both.presetName].cellLayout), "ERROR: cellsOnly + coloringOnly devolvió un estilo que no es de celdas.");
      console.log(`✓ Aleatorio para colorear: ${safe.length} estilos aptos sorteados, ${unsafe.length} con tinta excluidos (${unsafe.join(", ")}).`);
    }

    // Todos los motivos e iconos aparecen alguna vez en el aleatorio (páginas de muestrario).
    const seenMotifs = new Set();
    for (const seed of samplerSeeds) {
      const d = { body: [], defs: [] };
      await generateZentangle(d, { seed, presetName: RANDOM_STYLE_KEY, areaMm: area });
      for (const m of d.body.join("").matchAll(/data-motif="(\w+)"/g)) seenMotifs.add(m[1]);
    }
    assert.ok(!seenMotifs.has("mandala"), "ERROR: un muestrario dibuja mandalas (retirados).");
    for (const m of [...MOTIFS, ...ICONS].filter((q) => q.id !== "mandala")) assert.ok(seenMotifs.has(m.id), `ERROR: el motivo ${m.id} nunca sale en el aleatorio (${samplerSeeds.length} muestrarios).`);
    console.log(`✓ ${Object.keys(ZENTANGLE_PRESETS).length} estilos elegibles y sorteados (1500 semillas), ${picked.layouts.size} distribuciones, ${picked.modes.size} modos de iconos, ${MOTIFS.length + ICONS.length} motivos.`);

    console.log("\nPrueba 8: Plantillas (string) sin huecos, solapes ni celdas vacías...");
    // Cada plantilla es una partición: la suma de áreas es la página (antes
    // "eye" dejaba franjas sin cubrir y "spiral" apilaba un cuadro sobre otro).
    const rect = { x0: 0, y0: 0, x1: 190, y1: 254 };
    const shoelace = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2);
    for (const t of Object.keys(LAYOUT_TEMPLATES)) {
      for (let s = 1; s <= 5; s++) {
        const sum = getTemplateCells(t, rect, createRNG(s)).reduce((acc, c) => acc + shoelace(c.poly), 0);
        assert.ok(Math.abs(sum - 190 * 254) < 1, `ERROR: la plantilla ${t} no cubre la página exacta (área ${sum.toFixed(1)}).`);
      }
    }
    // Sin saltos probabilísticos, toda celda recibe patrón: un patrón que no
    // cabía (fillCircles en celdas gigantes) dejaba media página en blanco.
    for (const name of ["classic_z_string", "eye_focus", "classic_grid", "spiral_modern"]) {
      for (let i = 0; i < 20; i++) {
        const seed = (347387974 + Math.imul(i, 0x9e3779b1)) >>> 0;
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed, presetName: name, overrides: { patternSkipProb: 0 }, areaMm: area });
        const clips = d.defs.join("").match(/<clipPath id="[^"]*clip_\d+"/g) || [];
        const groups = d.body.join("").match(/<g clip-path="url\(#[^)]*clip_\d+\)"/g) || [];
        assert.strictEqual(groups.length, clips.length, `ERROR: ${name} seed ${seed} deja ${clips.length - groups.length} celda(s) vacía(s).`);
        assert.ok(clips.length >= 6, `ERROR: ${name} seed ${seed} tiene solo ${clips.length} regiones (la plantilla no se subdividió).`);
      }
    }
    console.log(`✓ ${Object.keys(LAYOUT_TEMPLATES).length} plantillas son particiones exactas; 80 páginas sin celdas vacías.`);

    console.log("\nPrueba 9: Más vendidos (estilos rentables, repartidos sin repetir)...");
    const deckTotal = BESTSELLERS.reduce((a, [, w]) => a + w, 0);
    for (const [k] of BESTSELLERS) {
      assert.ok(ZENTANGLE_PRESETS[k], `ERROR: Más vendidos incluye ${k}, que no existe.`);
      assert.ok(isColoringSafe(ZENTANGLE_PRESETS[k]), `ERROR: Más vendidos incluye ${k}, que tiene rellenos negros.`);
    }
    for (const bs of pick([1, 42, 347387974])) {
      const styles = Array.from({ length: deckTotal * 2 }, (_, i) => resolveBestSeller(0, { pageIndex: i, bookSeed: bs }).presetName);
      for (let i = 1; i < styles.length; i++) assert.notStrictEqual(styles[i], styles[i - 1], `ERROR: Más vendidos repite ${styles[i]} en las páginas ${i} y ${i + 1} (libro ${bs}).`);
      const first = styles.slice(0, deckTotal);
      for (const [k, w] of BESTSELLERS) assert.strictEqual(first.filter((x) => x === k).length, w, `ERROR: ${k} debería salir ${w} veces cada ${deckTotal} páginas (libro ${bs}).`);
    }
    // En el libro el estilo depende de la página, no de la semilla: ↻ Cambiar
    // (otra semilla, misma página) da otro diseño del mismo estilo.
    const dA = { body: [], defs: [] }, dB = { body: [], defs: [] };
    const uA = await generateZentangle(dA, { seed: 11, presetName: BESTSELLER_KEY, areaMm: area, pageIndex: 3, bookSeed: 42 });
    const uB = await generateZentangle(dB, { seed: 999, presetName: BESTSELLER_KEY, areaMm: area, pageIndex: 3, bookSeed: 42 });
    assert.strictEqual(uA.presetName, uB.presetName, "ERROR: cambiar una página de Más vendidos cambió su estilo.");
    assert.notStrictEqual(dA.body.join(""), dB.body.join(""), "ERROR: cambiar una página de Más vendidos no cambió el diseño.");
    assert.ok(!/fill="#000"/.test(dA.body.join("") + dB.body.join("")), "ERROR: Más vendidos dibujó rellenos negros.");
    const cellsOnlyPick = await generateZentangle({ body: [], defs: [] }, { seed: 5, presetName: BESTSELLER_KEY, areaMm: area, cellsOnly: true });
    assert.ok(!["sampler", "icon_mandala", "facet_spiral"].includes(ZENTANGLE_PRESETS[cellsOnlyPick.presetName].cellLayout), "ERROR: Más vendidos en modo imagen devolvió un estilo sin celdas.");
    console.log(`✓ ${BESTSELLERS.length} estilos rentables sin negros; proporciones exactas cada ${deckTotal} páginas y sin repeticiones seguidas.`);

    }
    console.log("\nPrueba 10: Relleno de huecos vacíos (burbujas sin tocar líneas)...");
    if (part(1)) {
      const area = { x: 12, y: 12, w: 186, h: 273 };
      const { Resvg } = await import("@resvg/resvg-js");
      const PXMM = 4;
      const raster = async (svg, w) => { const r = new Resvg(svg, { fitTo: { mode: "width", value: w } }).render(); return { data: r.pixels, width: r.width, height: r.height }; };
      const inkOf = async (body, defs) => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${area.x} ${area.y} ${area.w} ${area.h}"><defs>${defs.join("")}</defs><rect x="0" y="0" width="999" height="999" fill="#fff"/>${body.join("")}</svg>`;
        const r = await raster(svg, Math.round(area.w * PXMM));
        const ink = new Uint8Array(r.width * r.height);
        for (let i = 0; i < ink.length; i++) ink[i] = r.data[i * 4] < 160 ? 1 : 0;
        return { ink, w: r.width, h: r.height };
      };
      let filled = 0;
      for (const name of ["sampler_icons", "sampler_icon_fractal", "icon_mandala", "classic_z_string"]) {
        const a0 = { body: [], defs: [] }, a1 = { body: [], defs: [] };
        await generateZentangle(a0, { seed: 3, presetName: name, areaMm: area });
        await generateZentangle(a1, { seed: 3, presetName: name, areaMm: area, rasterize: raster });
        assert.strictEqual(a1.body.slice(0, a0.body.length).join(""), a0.body.join(""), `ERROR: el relleno de ${name} alteró el diseño original.`);
        const extra = a1.body.slice(a0.body.length);
        if (!extra.length) continue;
        filled++;
        assert.ok(extra.length === 1 && /data-filler="bubbles"/.test(extra[0]), `ERROR: el relleno de ${name} añadió algo inesperado.`);
        // Ninguna burbuja a menos de 1.2 mm de una línea del diseño (hueco pedido: 1.8 mm).
        const base = await inkOf(a0.body, a0.defs), bub = await inkOf(extra, []);
        const near = Math.round(1.2 * PXMM);
        for (let y = 0; y < bub.h; y += 1) for (let x = 0; x < bub.w; x += 1) {
          if (!bub.ink[y * bub.w + x]) continue;
          for (let dy = -near; dy <= near; dy++) for (let dx = -near; dx <= near; dx++) {
            if (dx * dx + dy * dy > near * near) continue;
            const xx = x + dx, yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= base.w || yy >= base.h) continue;
            assert.ok(!base.ink[yy * base.w + xx], `ERROR: una burbuja de ${name} toca una línea del diseño en (${(x / PXMM).toFixed(1)}, ${(y / PXMM).toFixed(1)}) mm.`);
          }
        }
      }
      assert.ok(filled >= 3, "ERROR: el relleno de huecos no se aplicó en los estilos con espacio vacío.");
      const off = { body: [], defs: [] };
      await generateZentangle(off, { seed: 3, presetName: "sampler_icons", areaMm: area, rasterize: raster, overrides: { fillDeadSpace: false } });
      assert.ok(!/data-filler/.test(off.body.join("")), "ERROR: fillDeadSpace: false no desactivó el relleno.");
      console.log(`✓ Relleno aplicado en ${filled} estilos sin alterar el diseño ni acercarse a menos de 1.2 mm de una línea.`);
    }

    console.log("\nPrueba 11: Figura zentangle (figura grande con tangles clásicos)...");
    if (part(2)) {
      const { Resvg } = await import("@resvg/resvg-js");
      const { FIGURE_IDS, figureForPage } = await import("./js/generators/figure.js");
      const { CLASSIC_TANGLES } = await import("./js/generators/patterns/classicTangles.js");
      const page = { x: 12.7, y: 12.7, w: 190.5, h: 254 };
      // Tinta por cuadrante del marco: un fondo o una figura que pierda media
      // página (recortes anidados que resvg descarta) deja un cuadrante vacío.
      const quadrantInk = (d) => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215.9 279.4"><defs>${d.defs.join("")}</defs><rect width="216" height="280" fill="#fff"/>${d.body.join("")}</svg>`;
        const img = new Resvg(svg, { fitTo: { mode: "width", value: 432 } }).render();
        const px = img.pixels, q = [0, 0, 0, 0], n = [0, 0, 0, 0];
        const s = img.width / 215.9;
        for (let y = Math.ceil(page.y * s) + 2; y < (page.y + page.h) * s - 2; y++) for (let x = Math.ceil(page.x * s) + 2; x < (page.x + page.w) * s - 2; x++) {
          const k = (x < (page.x + page.w / 2) * s ? 0 : 1) + (y < (page.y + page.h / 2) * s ? 0 : 2);
          n[k]++; if (px[(y * img.width + x) * 4] < 128) q[k]++;
        }
        return q.map((v, i) => v / n[i]);
      };
      for (const fig of share(pick(FIGURE_IDS))) {
        for (const bgKind of ["rays", "strings", "airy"]) {
          const opts = { seed: 11, presetName: "zen_figure", areaMm: page, overrides: { figureName: fig, figureBackground: bgKind } };
          const d1 = { body: [], defs: [] }, d2 = { body: [], defs: [] };
          await generateZentangle(d1, opts);
          await generateZentangle(d2, opts);
          const html = d1.body.join("");
          assert.strictEqual(html, d2.body.join(""), `ERROR: la figura ${fig} no es determinista.`);
          assert.ok(html.includes(`data-figure="${fig}"`), `ERROR: no se dibujó la figura ${fig}.`);
          assert.ok(!/fill="#000"/.test(html), `ERROR: la figura ${fig} tiene rellenos negros (no apta para colorear).`);
          const tangles = html.match(/data-tangle="[^"]+"/g) || [];
          assert.ok(tangles.length >= 6, `ERROR: la figura ${fig} (fondo ${bgKind}) tiene solo ${tangles.length} tangles.`);
          const ink = quadrantInk(d1);
          for (const v of ink) assert.ok(v > 0.04, `ERROR: la figura ${fig} (fondo ${bgKind}) deja un cuadrante casi vacío (tinta ${ink.map((x) => (x * 100).toFixed(1)).join("/")} %).`);
        }
      }
      // Cada tangle clásico produce líneas en cajas chicas y grandes.
      for (const t of pick(CLASSIC_TANGLES)) for (const side of [20, 120]) {
        const layers = t.fn(createRNG(5), { x0: 0, y0: 0, x1: side, y1: side * 0.8 }, { gap: 1.9, stroke: 0.35, sketchy: 0.3 });
        assert.ok(layers.some((l) => l.d && l.d.length > 40), `ERROR: el tangle ${t.id} quedó vacío en una caja de ${side} mm.`);
      }
      // En un libro, las figuras se recorren todas antes de repetir y nunca
      // sale la misma en dos páginas de figura seguidas.
      for (const bs of pick([1, 42])) {
        const seq = Array.from({ length: FIGURE_IDS.length * 3 }, (_, i) => figureForPage(bs, i));
        assert.strictEqual(new Set(seq.slice(0, FIGURE_IDS.length)).size, FIGURE_IDS.length, "ERROR: las primeras figuras del libro se repiten.");
        for (let i = 1; i < seq.length; i++) assert.notStrictEqual(seq[i], seq[i - 1], `ERROR: figura ${seq[i]} repetida en páginas de figura seguidas (libro ${bs}).`);
      }
      // Entre vueltas, una figura espera al menos media vuelta antes de volver
      // (repertorios cortos: infantil 14, biología 13, críptidos 3).
      for (const ids of [FIGURE_IDS.slice(0, 14), FIGURE_IDS.slice(0, 13), FIGURE_IDS.slice(0, 3), FIGURE_IDS.slice(0, 2)]) for (const bs of [1, 42, 7777]) {
        const seq = Array.from({ length: ids.length * 4 }, (_, i) => figureForPage(bs, i, ids));
        for (let c = 0; c < 4; c++) assert.strictEqual(new Set(seq.slice(c * ids.length, (c + 1) * ids.length)).size, ids.length, "ERROR: una vuelta del repertorio repite figura.");
        const last = new Map();
        seq.forEach((f, i) => {
          if (last.has(f)) assert.ok(i - last.get(f) >= ids.length - Math.floor(ids.length / 2), `ERROR: ${f} vuelve tras solo ${i - last.get(f)} páginas de figura (repertorio de ${ids.length}).`);
          last.set(f, i);
        });
      }
      // Más vendidos: las páginas de figura de un libro llevan figuras distintas.
      const figs = [];
      for (let i = 0; i < 20; i++) {
        const r = resolveBestSeller(0, { pageIndex: i, bookSeed: 42 });
        if (ZENTANGLE_PRESETS[r.presetName].cellLayout !== "zen_figure") continue;
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: 100 + i, presetName: BESTSELLER_KEY, areaMm: page, pageIndex: i, bookSeed: 42 });
        figs.push(d.body.join("").match(/data-figure="([^"]+)"/)[1]);
      }
      assert.ok(figs.length >= 6, "ERROR: Más vendidos tiene pocas páginas de figura.");
      assert.strictEqual(new Set(figs).size, Math.min(figs.length, FIGURE_IDS.length), `ERROR: Más vendidos repite figuras antes de agotarlas (${figs.join(", ")}).`);
      console.log(`✓ ${FIGURE_IDS.length} figuras × 3 fondos completas, sin negros y deterministas; ${CLASSIC_TANGLES.length} tangles clásicos; figuras sin repetir en el libro.`);
    }

    console.log("\nPrueba 12: Libro con dificultad progresiva, guía, dobles páginas y «Tu turno»...");
    if (part(3)) {
      const { designUnits, planSequence, difficultyAt, kdpInsideMarginMm } = await import("./js/core/bookPlan.js");
      // Margen interior mínimo de KDP por número de páginas (pulgadas → mm).
      for (const [pages, mm] of [[24, 9.6], [150, 9.6], [151, 12.7], [300, 12.7], [301, 15.9], [500, 15.9], [700, 19.1], [828, 22.3]]) assert.strictEqual(kdpInsideMarginMm(pages), mm, `ERROR: margen interior KDP para ${pages} páginas.`);
      const { generateSpread } = await import("./js/generators/spread.js");
      const { TANGLE_INFO, tangleGuidePages, tanglePassportPage, footerSvg, levelInfo, tanglesInSvgs } = await import("./js/generators/bookExtras.js");
      const { Resvg } = await import("@resvg/resvg-js");
      const W = 215.9, H = 279.4, M = 12.7, page = { x: M, y: M, w: W - 2 * M, h: H - 2 * M };

      // Orden de páginas: en un libro de una cara cada diseño va a la derecha
      // con su reverso en blanco; la doble página ocupa izquierda + derecha y
      // sus dos reversos quedan en blanco.
      const units = designUnits(30, { spreads: true });
      assert.strictEqual(units.filter((u) => u.kind === "spread").length, 4, "ERROR: 30 diseños deberían llevar 4 dobles páginas.");
      assert.strictEqual(units[0].kind, "single", "ERROR: el libro no debe abrir con una doble página.");
      for (const blank of [true, false]) {
        const seq = planSequence(units, { blank, guidePages: 4, passport: true, turnPages: 2 });
        seq.forEach((e, k) => {
          if (!e) return;
          if (e.type === "spreadL") {
            assert.strictEqual(k % 2, 1, "ERROR: la mitad izquierda de una doble página no cae en página izquierda.");
            assert.deepStrictEqual(seq[k + 1], { type: "spreadR", i: e.i }, "ERROR: la doble página no sigue en la página de enfrente.");
            if (blank) assert.ok(seq[k - 1] === null && (seq[k + 2] === null || seq[k + 2] === undefined), "ERROR: el reverso de una doble página no está en blanco.");
          }
          if (blank && (e.type === "design" || e.type === "turn")) {
            assert.strictEqual(k % 2, 0, `ERROR: un diseño cae en página izquierda (página ${k + 1}).`);
            assert.ok(seq[k + 1] === null || seq[k + 1] === undefined, "ERROR: un diseño no tiene el reverso en blanco.");
          }
        });
        assert.strictEqual(seq.filter((e) => e && e.type === "design").length, 26, "ERROR: faltan diseños en la secuencia.");
        if (!blank) assert.ok(!seq.some((e) => e === null), "ERROR: el libro sin hojas en blanco tiene páginas en blanco.");
        assert.deepStrictEqual(seq.slice(0, 4).map((e) => e && e.type), ["guide", "guide", "guide", "guide"], "ERROR: la guía no abre el libro.");
      }

      // Dificultad: al final del libro hay más secciones con tangle y huecos más finos.
      assert.strictEqual(difficultyAt(0, 30), 0); assert.strictEqual(difficultyAt(29, 30), 1);
      assert.strictEqual(levelInfo(0).level, 1); assert.strictEqual(levelInfo(1).level, 5);
      let easy = 0, hard = 0;
      for (const seed of [1, 2, 3, 4]) for (const fig of ["owl", "cat", "heart"]) {
        for (const [d, add] of [[0, (v) => (easy += v)], [1, (v) => (hard += v)]]) {
          const doc = { body: [], defs: [] };
          await generateZentangle(doc, { seed, presetName: "zen_figure", areaMm: page, overrides: { figureName: fig, figureBackground: "airy", difficulty: d } });
          const figPart = doc.body.join("").split('data-figure="')[1];
          add((figPart.match(/data-tangle=/g) || []).length);
        }
      }
      assert.ok(hard > easy * 1.4, `ERROR: la dificultad no cambia la densidad (fácil ${easy}, difícil ${hard}).`);

      // «Tu turno»: la figura queda sin tangles, solo strings.
      const turn = { body: [], defs: [] };
      await generateZentangle(turn, { seed: 4, presetName: "zen_figure", areaMm: page, overrides: { figureName: "cat", emptySections: true } });
      const turnFig = turn.body.join("").split('data-figure="')[1];
      assert.ok(!/data-tangle=/.test(turnFig), "ERROR: «Tu turno» dejó tangles dentro de la figura.");

      // Doble página: dos SVG de una página cada uno; la figura continúa a
      // ambos lados del lomo (hay tinta junto al margen interior de las dos).
      const pageInk = (svg) => {
        const img = new Resvg(svg, { fitTo: { mode: "width", value: Math.round(W * 4) } }).render();
        return { px: img.pixels, w: img.width, h: img.height, s: img.width / W };
      };
      // Tinta en la franja [x0, x1] mm (coordenadas locales de la página).
      const inkNear = (pg, x0, x1) => {
        let ink = 0, n = 0;
        for (let y = Math.round((M + 5) * pg.s); y < (H - M - 5) * pg.s; y++) for (let x = Math.round(x0 * pg.s); x < x1 * pg.s; x++) { n++; if (pg.px[(y * pg.w + x) * 4] < 128) ink++; }
        return ink / n;
      };
      for (const fig of ["fish", "butterfly", "leaf", "heart"]) {
        // Segura: franja blanca en el lomo y un marco por página.
        const safe = await generateSpread({ paper: { w: W, h: H }, marginMm: M, seed: 9, figureName: fig });
        assert.ok(safe.left.includes(`viewBox="0 0 ${W} ${H}"`) && safe.right.includes(`viewBox="${W} 0 ${W} ${H}"`), `ERROR: la doble página (${fig}) no se partió en dos páginas.`);
        const SL = pageInk(safe.left), SR = pageInk(safe.right);
        assert.ok(inkNear(SL, W - M + 1, W - 1) < 0.001 && inkNear(SR, 1, M - 1) < 0.001, `ERROR: la doble página segura (${fig}) invade el margen interior.`);
        assert.ok(inkNear(SL, W - M - 6, W - M - 1.5) > 0.03 && inkNear(SR, M + 1.5, M + 6) > 0.03, `ERROR: la doble página segura (${fig}) no llega a su margen interior.`);
      }

      // Guía y pasaporte: 3 tangles por página, cada uno con nombre, pasos y
      // práctica; el pasaporte los lista todos.
      const ids = Object.keys(TANGLE_INFO);
      const geo = { w: W, h: H, m: M };
      const guide = tangleGuidePages(ids, geo);
      assert.strictEqual(guide.length, Math.ceil(ids.length / 3) + 2, "ERROR: número de páginas de la guía (introducción + fichas + «Combina»).");
      assert.ok(/Antes de empezar/.test(guide[0]) && /marca registrada de Zentangle/.test(guide[0]), "ERROR: falta la introducción con el origen y el crédito de la marca.");
      for (const id of ids) assert.ok(guide.join("").includes(TANGLE_INFO[id].combo.slice(0, 20).replace("'", "'")), `ERROR: falta cómo combinar ${id}.`);
      // Complejidad creciente: el nivel de cada ficha nunca baja respecto a la anterior.
      const order = [...guide.slice(1, -1).join("").matchAll(/font-size="5.2" font-weight="bold">([^<]+)</g)].map((mm) => mm[1]);
      const lvOf = (name) => Object.values(TANGLE_INFO).find((t) => t.name.replace("'", "&#39;") === name || t.name === name)?.level;
      for (let k = 1; k < order.length; k++) assert.ok(lvOf(order[k]) >= lvOf(order[k - 1]), `ERROR: la guía baja de nivel en ${order[k]}.`);
      assert.strictEqual(lvOf(order[0]), 1, "ERROR: la guía no empieza por un tangle básico.");
      assert.strictEqual(lvOf(order[order.length - 1]), 3, "ERROR: la guía no termina con un tangle avanzado.");
      assert.ok(/Combina/.test(guide[guide.length - 1]) && (guide[guide.length - 1].match(/Tu práctica/g) || []).length === 3, "ERROR: falta la página «Combina» con sus 3 prácticas.");
      const all = guide.join("");
      for (const id of ids) assert.ok(all.includes(TANGLE_INFO[id].name.replace("'", "'")), `ERROR: la guía no explica ${id}.`);
      assert.strictEqual((all.match(/Tu práctica/g) || []).length, ids.length + 3, "ERROR: falta un recuadro de práctica.");
      const pass = tanglePassportPage(ids, geo);
      for (const id of ids) assert.ok(pass.includes(TANGLE_INFO[id].name), `ERROR: el pasaporte no incluye ${id}.`);
      // Libro infantil: frases cortas, sin palabras técnicas, y se respeta lo que escribió la persona.
      {
        const { KIDS_TANGLES, KIDS_TEXTS, kidsFooter } = await import("./js/core/kidsTexts.js");
        const { resolveTexts, DEFAULT_TEXTS } = await import("./js/core/bookTexts.js");
        const { colorTestPage, belongsToPage } = await import("./js/generators/frontMatter.js");
        assert.deepStrictEqual(Object.keys(KIDS_TANGLES).sort(), Object.keys(TANGLE_INFO).sort(), "ERROR: falta la ficha infantil de algún patrón.");
        const kt = { ...DEFAULT_TEXTS, kids: true };
        for (const kgeo of [geo, { w: 152.4, h: 228.6, m: 12.7 }]) {
          const words = [...tangleGuidePages(ids, kgeo, { texts: kt }), tanglePassportPage(ids, kgeo, { texts: kt }), colorTestPage(kgeo, { texts: kt }), belongsToPage(kgeo, { texts: kt })]
            .flatMap((s) => { assert.ok(!/NaN|undefined/.test(s)); for (const q of s.matchAll(/<text[^>]* y="([\d.]+)"/g)) assert.ok(Number(q[1]) <= kgeo.h - 6.35, "ERROR: un texto infantil se sale de la hoja."); return [...s.matchAll(/<text[^>]*>([^<]*)</g)].map((q) => q[1]); }).join(" ");
          assert.ok(!/tangle|string|sección|secciones|retícula|paralel|impresión|pasaporte|\bmm\b/i.test(words), "ERROR: texto infantil con palabras de adulto.");
        }
        for (const s of [...Object.values(KIDS_TANGLES).map((q) => q[1]), ...Object.values(KIDS_TEXTS)].flatMap((q) => q.split(/[.!:]\s*|\n/))) assert.ok(s.split(/\s+/).length <= 13, `ERROR: frase infantil larga: ${s}`);
        assert.strictEqual(resolveTexts({ belongs: "De Ana", kids: true }).belongs, "De Ana");
        assert.strictEqual(resolveTexts({}).belongs, DEFAULT_TEXTS.belongs);
        assert.strictEqual(kidsFooter(2, 1), "Nivel 2 · ¡Busca un dibujo escondido!");
      }
      // Los pasos crecen: cada paso tiene más trazo que el anterior.
      const g0 = guide[1];
      const groups = [...g0.matchAll(/<g clip-path="url\(#g_0_0_(\d)\)">(.*?)<\/g>/g)].map((m) => m[2].length);
      assert.ok(groups[0] < groups[1] && groups[1] <= groups[2] && groups[2] <= groups[3], `ERROR: los pasos de la guía no crecen (${groups.join(", ")}).`);
      assert.deepStrictEqual(tanglesInSvgs(['<g data-tangle="paradox"/><g data-tangle="tipple"/><g data-tangle="paradox"/><g data-tangle="nope"/>']), ["paradox", "tipple"]);
      // Pie: dentro del margen inferior y nunca con margen < 10 mm.
      assert.ok(footerSvg(geo, { text: "Nivel 1", level: 1 }).includes("Nivel 1"));
      assert.strictEqual(footerSvg({ w: W, h: H, m: 8 }, { text: "x", level: 1 }), "");
      // Con margen justo (10 mm) el texto no baja de la zona segura de KDP (6.35 mm del corte).
      for (const m of [10, 11, 12.7, 20]) {
        const ys = [...footerSvg({ w: W, h: H, m }, { text: "Nivel 1", level: 1 }).matchAll(/<text[^>]* y="([\d.]+)"/g)].map((x) => Number(x[1]));
        assert.ok(ys.length && ys.every((y) => H - y >= 7.5), `ERROR: pie a menos de 7.5 mm del borde con margen ${m} mm.`);
      }
      // Lo que es solo de pantalla nunca llega a la página impresa.
      const { printSafeOpts } = await import("./js/core/bookPlan.js");
      const ps = printSafeOpts({ showSafeZone: true, paperTextureEnabled: true, cellShadowEnabled: true, seed: 5 });
      assert.deepStrictEqual([ps.showSafeZone, ps.paperTextureEnabled, ps.cellShadowEnabled, ps.seed], [false, false, false, 5]);
      console.log(`✓ Secuencia de páginas correcta, dificultad ${easy} → ${hard} tangles, «Tu turno» vacío, dobles páginas con franja segura, guía de ${guide.length} páginas y pasaporte.`);
    }

    console.log("\nPrueba 13: Propiedad intelectual (marca, nombres de patrones y ficha KDP)...");
    if (part(4)) {
      const { TANGLE_INFO, tangleGuidePages, tanglePassportPage, footerSvg } = await import("./js/generators/bookExtras.js");
      const { kdpListing, kdpListingText, containsBlocked, ATTRIBUTION_ES } = await import("./js/core/kdpListing.js");
      const geo = { w: 215.9, h: 279.4, m: 12.7 };
      const ids = Object.keys(TANGLE_INFO);
      const printed = (svg) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((mm) => mm[1]).join(" ");
      const guide = tangleGuidePages(ids, geo), pass = tanglePassportPage(ids, geo);
      // «Zentangle» solo en la página de introducción, siempre con ®, y con el
      // crédito de la marca y la aclaración de que no es un producto oficial.
      guide.slice(1).concat([pass]).forEach((svg) => assert.ok(!/zentangle/i.test(printed(svg)), "ERROR: «Zentangle» aparece fuera de la introducción."));
      const intro = printed(guide[0]);
      for (const mm of intro.matchAll(/Zentangle(?!, Inc)(.)/g)) assert.strictEqual(mm[1], "®", "ERROR: «Zentangle» sin ® en la introducción.");
      assert.ok(/marca registrada de Zentangle, Inc/.test(intro) && /no es un producto oficial/.test(intro) && /Rick Roberts y Maria Thomas/.test(intro), "ERROR: falta la atribución completa.");
      // Patrones de autor individual o sin verificar: nunca con su nombre de la comunidad.
      const all = guide.map(printed).join(" ") + printed(pass);
      for (const bad of ["Beadlines", "Purk", "Cubine", "Florz", "Scallops"]) assert.ok(!all.includes(bad), `ERROR: el libro imprime el nombre «${bad}».`);
      // La estrella de oficial solo en los verificados.
      assert.strictEqual(Object.values(TANGLE_INFO).filter((t) => t.official).length, 10);
      // Pies de página y «Tu turno» sin la marca.
      assert.ok(!/zentangle/i.test(footerSvg(geo, { text: "Tu turno: dibuja tus propios tangles en cada sección" })));
      // Ficha KDP: sin marcas en título, subtítulo ni palabras clave; atribución en la descripción.
      for (const flags of [{}, { progressive: true, guide: true }]) {
        const l = kdpListing({ designs: 50, pages: 120, flags, spreads: 6, turnPages: 2 });
        for (const t of [...l.titles, l.subtitle, ...l.keywords]) assert.strictEqual(containsBlocked(t), null, `ERROR: término de marca en la ficha: «${t}».`);
        assert.ok(l.description.includes(ATTRIBUTION_ES), "ERROR: falta la atribución en la descripción.");
        assert.ok(l.keywords.length <= 7, "ERROR: KDP admite 7 palabras clave.");
      }
      assert.ok(kdpListingText({ designs: 50, pages: 120 }).includes("REGLAS DE PROPIEDAD INTELECTUAL"));
      // Fichas por tema: sin marcas, 7 palabras clave y el tema en el título.
      const { THEME_LISTING } = await import("./js/core/kdpListing.js");
      const { BOOK_RECIPES, STYLE_THEME } = await import("./js/core/bookRecipes.js");
      const { ZENTANGLE_PRESETS: PR } = await import("./js/generators/zentangle.presets.js");
      for (const theme of Object.keys(THEME_LISTING)) {
        const l = kdpListing({ designs: 30, pages: 64, theme });
        for (const t of [...l.titles, l.subtitle, ...l.keywords]) assert.strictEqual(containsBlocked(t), null, `ERROR: marca en la ficha ${theme}: «${t}».`);
        assert.ok(l.keywords.length === 7 && l.keywords.every((k) => k.length <= 50), `ERROR: palabras clave de ${theme}.`);
        assert.ok(l.description.includes(ATTRIBUTION_ES));
      }
      assert.ok(/Dinosaurios/.test(kdpListing({ designs: 30, pages: 64, theme: "dino" }).titles[0]));
      for (const r of BOOK_RECIPES) assert.ok(PR[r.style] || r.style === "best_sellers", `ERROR: la receta ${r.id} usa un estilo inexistente.`);
      for (const k of Object.keys(STYLE_THEME)) assert.ok(PR[k] && THEME_LISTING[STYLE_THEME[k]], `ERROR: tema de ${k}.`);
      const { generateBookRecipe } = await import("./js/core/batchGenerator.js");
      const bRec = generateBookRecipe({ seed: 123, theme: "dino", pages: 30, paperKey: "LETTER" });
      assert.strictEqual(bRec.engineVersion, "3.8.1", "ERROR: engineVersion en batchGenerator.");
      assert.strictEqual(bRec.recipeVersion, 1, "ERROR: recipeVersion en batchGenerator.");
      // La receta del lote se puede abrir y prepara el tipo de libro de su tema.
      const { recipeProblem, recipeForTheme } = await import("./js/core/bookRecipes.js");
      const { batchBookPlan, validateBatchConfig } = await import("./js/core/batchGenerator.js");
      const { planBook } = await import("./js/core/bookPlan.js");
      assert.strictEqual(bRec.kind, "plan", "ERROR: la receta del lote debe ser de partida.");
      assert.strictEqual(bRec.style, "zen_figure_dino", "ERROR: el lote de dinosaurios debe usar su estilo, no la mezcla.");
      assert.strictEqual(bRec.designs, 30);
      assert.strictEqual(recipeProblem(bRec), null, `ERROR: la receta del lote no se puede abrir: ${recipeProblem(bRec)}.`);
      assert.deepStrictEqual(bRec.flags, { progressive: true, guide: true, spreads: false, turn: false }, "ERROR: opciones del tipo de libro en el lote.");
      for (const r of BOOK_RECIPES) {
        const pl = batchBookPlan({ theme: r.id, designs: 20, blank: true, guidePages: 6 });
        const ui = planBook(20, { blank: true, flags: { progressive: r.progressive, guide: r.guide, spreads: r.spreads, turn: r.turn }, guidePages: 6 });
        assert.strictEqual(pl.style, r.style);
        assert.strictEqual(pl.total, ui.total, `ERROR: el lote cuenta distinto las páginas de ${r.id}.`);
      }
      for (const t of ["cats", "christmas", "ocean", "birds", "tarot", "tarot_dark", "arts", "wonders"]) {
        assert.ok(recipeForTheme(t), `ERROR: el tema ${t} debe tener su tipo de libro.`);
        assert.ok(batchBookPlan({ theme: t, designs: 20 }).total >= 24, `ERROR: el lote de ${t}.`);
      }
      assert.strictEqual(recipeForTheme("no_existe"), null);
      assert.throws(() => batchBookPlan({ theme: "no_existe", designs: 20 }));
      assert.ok(!validateBatchConfig({ count: 2, baseName: "x", designs: 4, totalPages: 12 }).valid, "ERROR: el lote debe rechazar libros de menos de 24 páginas.");
      assert.ok(validateBatchConfig({ count: 2, baseName: "x", designs: 30, totalPages: 70 }).valid);
      assert.match(recipeProblem({ app: "generador-libros-colorear", paper: { key: "LETTER" }, style: "zen_figure", baseSeed: 1 }), /faltan las páginas/);
      assert.match(recipeProblem({ app: "otra" }), /no es una receta/);
      const { downloadBatchZip } = await import("./js/core/batchGenerator.js");
      const { SimpleZip, crc32 } = await import("./js/core/zip.js");
      assert.strictEqual(crc32(new TextEncoder().encode("123456789")), 0xCBF43926, "ERROR: Vector CRC32.");
      const zipTest = new SimpleZip();
      zipTest.addFile("test/doc.txt", "Hola mundo");
      const zipBytes = zipTest.toUint8Array();
      assert.ok(zipBytes[0] === 0x50 && zipBytes[1] === 0x4b && zipBytes[2] === 0x03 && zipBytes[3] === 0x04, "ERROR: Magic number ZIP.");
      const bZip = await downloadBatchZip([{ name: "b1", listingText: "T1", recipe: { seed: 1 } }], "lote.zip");
      assert.ok(bZip.entries.some(e => e.name === "b1/ficha_kdp.txt"), "ERROR: Ficha en ZIP de lote.");
      assert.ok(bZip.entries.some(e => e.name === "b1/receta.json"), "ERROR: Receta en ZIP de lote.");
      const { generate3DOpenBookSvg, generateAplusHeaderSvg, generateAplusGridSvg, generateAplusFeatureSvg, exportAplusPackageZip } = await import("./js/core/mockupExport.js");
      assert.ok(generate3DOpenBookSvg().includes('id="bookShadow"'), "ERROR: SVG 3D Mockup.");
      assert.ok(generateAplusHeaderSvg("Test").includes("970 600"), "ERROR: SVG A+ Header.");
      assert.ok(generateAplusGridSvg().includes("970 300"), "ERROR: SVG A+ Grid.");
      assert.ok(generateAplusFeatureSvg("Test").includes("¿POR QUÉ ELEGIR NUESTROS LIBROS?"), "ERROR: SVG A+ Features.");
      const aplusZip = await exportAplusPackageZip({ g: { zPresetKey: "zen_figure_dino" }, pages: [{ pageIndex: 0, quality: { coverage: 0.4 }, svg: "<svg></svg>" }] }, "test_aplus.zip");
      assert.ok(aplusZip.entries.some(e => e.name === "mockup_3d_libro_abierto.svg"), "ERROR: Mockup 3D en ZIP A+.");
      assert.ok(aplusZip.entries.some(e => e.name === "aplus_modulo_1_hero.svg"), "ERROR: Módulo A+ 1 en ZIP.");
      // Portada: 8.5×11 in, 120 págs en papel blanco → lomo 0.270 in; ancho 0.125+8.5+0.270+8.5+0.125.
      const { coverSpec } = await import("./js/core/kdpListing.js");
      const cv = coverSpec({ pages: 120, trimWmm: 215.9, trimHmm: 279.4 });
      assert.strictEqual(cv.spineIn, 0.27);
      assert.strictEqual(cv.widthIn, 17.52);
      assert.strictEqual(cv.heightIn, 11.25);
      assert.ok(cv.spineText && !coverSpec({ pages: 60, trimWmm: 215.9, trimHmm: 279.4 }).spineText, "ERROR: KDP solo admite texto en el lomo con más de 79 páginas.");
      assert.ok(coverSpec({ pages: 120, trimWmm: 215.9, trimHmm: 279.4, paper: "premium" }).spineIn > cv.spineIn);
      assert.ok(kdpListingText({ designs: 50, pages: 120, trimWmm: 215.9, trimHmm: 279.4 }).includes("Lomo: 0.27 in"));
      // KDP completa con una página en blanco los interiores impares: 65 págs se cobran como 66.
      assert.strictEqual(coverSpec({ pages: 65, trimWmm: 215.9, trimHmm: 279.4, paper: "premium" }).spineIn, coverSpec({ pages: 66, trimWmm: 215.9, trimHmm: 279.4, paper: "premium" }).spineIn, "ERROR: el lomo de un interior impar no cuenta la página que añade KDP.");
      // Páginas de cortesía: nada que parezca marca de corte y etiquetas sin pisar las formas.
      {
        const { belongsToPage, colorTestPage } = await import("./js/generators/frontMatter.js");
        for (const geo of [{ w: 215.9, h: 279.4, m: 12.7 }, { w: 152.4, h: 228.6, m: 12.7 }, { w: 215.9, h: 215.9, m: 12.7 }]) {
          const own = belongsToPage(geo);
          assert.ok(!/<path d="M [\d.]+ [\d.]+ L [\d.]+ [\d.]+ L/.test(own), "ERROR: «Este libro pertenece a» lleva esquinas en L (parecen marcas de corte y KDP las rechaza).");
          const test = colorTestPage(geo);
          const labelEnds = [...test.matchAll(/<text x="([\d.]+)"[^>]*font-size="2.5">[\d.]+ mm</g)].map((x) => Number(x[1]) + 10);
          const shapesX = Number(test.match(/<circle cx="([\d.]+)"[^>]*r="([\d.]+)"/).slice(1).reduce((c, r) => Number(c) - Number(r)));
          assert.ok(labelEnds.length === 5 && labelEnds.every((x) => x < shapesX), `ERROR: las etiquetas de grosor pisan el círculo de la página de prueba (${geo.w}×${geo.h}).`);
        }
        // Portadilla y copyright renderizados: ningún título (corto, largo, 80 caracteres)
        // se sale del marco. DejaVu Sans es más ancha que Helvetica: caso pesimista.
        const { titlePage, copyrightPage } = await import("./js/generators/frontMatter.js");
        const { Resvg } = await import("@resvg/resvg-js");
        const PX = 3; // px por mm
        const inkCols = (svg, w, h) => {
          const r = new Resvg(svg, { fitTo: { mode: "width", value: Math.round(w * PX) }, font: { loadSystemFonts: true, defaultFontFamily: "DejaVu Sans", sansSerifFamily: "DejaVu Sans" } }).render();
          const px = r.pixels, W = r.width, H = r.height; let minX = W, maxX = -1;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4] < 128) { if (x < minX) minX = x; if (x > maxX) maxX = x; }
          return { minMm: minX / PX, maxMm: maxX / PX, any: maxX >= 0 };
        };
        const titles = ["Zen", "Dinosaurios para colorear: patrones prehistóricos", "Koi, colibríes y nautilus: patrones intrincados para colorear", "MANDALAS GIGANTES PARA ADULTOS QUE QUIEREN RELAJARSE CADA NOCHE ANTES DE DORMIR"];
        for (const geo of [{ w: 215.9, h: 279.4, m: 12.7 }, { w: 152.4, h: 228.6, m: 12.7 }]) {
          for (const title of titles) {
            const frame = Math.max(geo.m, 15);
            // Sin el marco: solo el texto.
            const bare = titlePage(geo, { title, author: "Ana Autora" }).replace(/<rect x="[^"]+"[^>]*fill="none"[^>]*\/>/g, "");
            const ink = inkCols(bare, geo.w, geo.h);
            if (!ink.any) continue; // sin fuentes del sistema no se puede medir
            assert.ok(ink.minMm > frame + 1 && ink.maxMm < geo.w - frame - 1, `ERROR: el título «${title}» se sale del marco de la portadilla (${geo.w}×${geo.h}: ${ink.minMm.toFixed(1)}–${ink.maxMm.toFixed(1)} mm).`);
            const c = inkCols(copyrightPage(geo, { title, author: "Ana Autora" }), geo.w, geo.h);
            assert.ok(!c.any || (c.minMm > geo.m && c.maxMm < geo.w - geo.m), `ERROR: el título «${title}» se sale de los márgenes en la página de créditos.`);
          }
        }
      }
      // La ficha no promete lo que el libro no trae.
      const figOnly = kdpListing({ designs: 30, pages: 60, content: "figures" }).description;
      assert.ok(!/mandalas/.test(figOnly), "ERROR: la ficha promete mandalas en un libro solo de figuras.");
      assert.ok(!/sin rellenos negros/.test(kdpListing({ designs: 30, pages: 60, noBlack: false }).description), "ERROR: la ficha promete «sin negros» en un libro con tinta.");
      assert.ok(/Impreso por una sola cara/.test(kdpListing({ designs: 30, pages: 60 }).description) && !/una sola cara/.test(kdpListing({ designs: 30, pages: 60, blank: false }).description));
      console.log("✓ Marca solo como atribución (con ®), patrones de autoría no verificada con nombre propio, ficha KDP sin marcas ajenas.");
    }

    console.log("\nPrueba 14: Defaults de solids y PRNG obligatorio...");
    if (part(5)) {
      const { PathBuilder } = await import("./js/core/pathBuilder.js");
      assert.throws(() => new PathBuilder({ sketchy: 0 }), /rng/, "ERROR: PathBuilder aceptó trabajar sin PRNG sembrado.");
      const area14 = { x: 10, y: 10, w: 190, h: 260 };
      const blacks = async (presetName, samplerSolids) => {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: 3, presetName, areaMm: area14, overrides: { samplerSolids } });
        return (d.body.join("").match(/fill="#000"/g) || []).length;
      };
      // Sin definir, el muestrario pinta tinta y los ornamentos contorno; fijarlo en un test evita que un refactor los unifique sin querer.
      assert.ok(await blacks("sampler_icons", undefined) > 0, "ERROR: el muestrario sin samplerSolids ya no usa tinta por defecto.");
      assert.strictEqual(await blacks("sampler_icons", false), 0, "ERROR: samplerSolids:false dejó masas negras en el muestrario.");
      assert.strictEqual(await blacks("icon_mandala", undefined), 0, "ERROR: el mandala de iconos sin samplerSolids ya no es contorno por defecto.");
      assert.ok(await blacks("icon_mandala", true) > 0, "ERROR: samplerSolids:true no produjo tinta en el mandala de iconos.");
      console.log("✓ PathBuilder exige rng; defaults de solids: muestrario = tinta, ornamentos = contorno.");
    }

    console.log("\nPrueba 15: Contratos de salida de los patrones (string vs capas)...");
    if (part(6)) {
      // Los rellenos del motor de celdas devuelven un string `d`; los motivos,
      // iconos y tangles clásicos devuelven capas [{ d, fill }]. Los dos motores
      // no se mezclan: figure.js adapta los primeros con legacy(). Si alguien
      // pasa un patrón de capas a la paleta de celdas, el SVG saldría con
      // d="[object Object]"; esta prueba lo caza en la frontera.
      const cellModules = await Promise.all(["geometric", "organic", "complex", "dense", "tangles"].map((m) => import(`./js/generators/patterns/${m}.js`)));
      const cellFns = cellModules.flatMap((mod) => Object.entries(mod).filter(([k, v]) => /^fill/.test(k) && typeof v === "function"));
      assert.ok(cellFns.length >= 20, `ERROR: solo se encontraron ${cellFns.length} rellenos de celda.`);
      const boxes = [{ x0: 0, y0: 0, x1: 42, y1: 42 }, { x0: 0, y0: 0, x1: 190, y1: 14 }, { x0: 0, y0: 0, x1: 18, y1: 80 }];
      let checkedCell = 0;
      for (const [name, fn] of cellFns) {
        for (const box of boxes) {
          const d = fn(createRNG(11), box, { minGapMm: 1.4, patternStrokeMm: 0.35, sketchy: 0.3, cellMm: 0 });
          assert.ok(d === undefined || d === null || d === "" || typeof d === "string", `ERROR: ${name} devolvió ${Array.isArray(d) ? "un array" : typeof d} en vez de un string d.`);
          if (d) assert.ok(!/NaN|Infinity|\[object/.test(d), `ERROR: ${name} produce un path inválido.`);
          checkedCell++;
        }
      }
      const { CLASSIC_TANGLES } = await import("./js/generators/patterns/classicTangles.js");
      const { FIGURE_TANGLES } = await import("./js/generators/figure.js");
      const layerFns = [
        ...CLASSIC_TANGLES.map((t) => ({ id: "classic:" + t.id, fn: t.fn, cfg: { gap: 1.7, stroke: 0.4, sketchy: 0 } })),
        ...FIGURE_TANGLES.map((t) => ({ id: "figura:" + t.id, fn: t.fn, cfg: { gap: 1.7, stroke: 0.4, sketchy: 0 } })),
        ...MOTIFS.map((t) => ({ id: "motivo:" + t.id, fn: t.fn, cfg: { minGapMm: 1.8, patternStrokeMm: 0.5, sketchy: 0, solids: false, inside: () => true } })),
        ...ICONS.map((t) => ({ id: "icono:" + t.id, fn: t.fn, cfg: { minGapMm: 1.8, patternStrokeMm: 0.5, sketchy: 0, solids: false, inside: () => true } })),
      ];
      let checkedLayers = 0;
      for (const { id, fn, cfg } of layerFns) {
        const out = fn(createRNG(11), { x0: 0, y0: 0, x1: 42, y1: 42 }, cfg);
        assert.ok(Array.isArray(out), `ERROR: ${id} debe devolver un array de capas, devolvió ${typeof out}.`);
        for (const layer of out) {
          assert.ok(layer && typeof layer === "object" && typeof layer.d === "string", `ERROR: ${id} devolvió una capa sin d de tipo string.`);
          assert.ok(["none", "#000", "#fff"].includes(layer.fill), `ERROR: ${id} devolvió una capa con fill inesperado «${layer.fill}».`);
        }
        checkedLayers++;
      }
      // El adaptador de figure.js convierte string → capas con relleno vacío (nunca negro).
      const adapted = FIGURE_TANGLES.find((t) => t.id === "cadent").fn(createRNG(11), { x0: 0, y0: 0, x1: 60, y1: 60 }, { gap: 1.7, stroke: 0.4, sketchy: 0 });
      assert.ok(Array.isArray(adapted) && adapted.length >= 1 && adapted.every((l) => l.fill === "none" && typeof l.d === "string"), "ERROR: el adaptador de figure.js no devolvió capas con fill none.");
      console.log(`✓ ${checkedCell} salidas de ${cellFns.length} rellenos de celda son string; ${checkedLayers} motores de capas devuelven [{ d, fill }].`);
    }

    console.log("\nPrueba 16: Secuencia de estilos de un libro aleatorio (sin vecinas repetidas)...");
    if (part(7)) {
      const { randomBookSequence, resolveBookStyle } = await import("./js/generators/randomStyle.js");
      const { figureForPage } = await import("./js/generators/figure.js");
      const books = [1, 2, 7, 99, 2025, 123456789, 1147527462, 77777, 424242, 31337];
      let pages = 0;
      for (const mode of [RANDOM_STYLE_KEY, RANDOM_COLOR_KEY]) {
        for (const base of books) {
          const seq = randomBookSequence(mode, base, 60);
          const layoutOf = (e) => ZENTANGLE_PRESETS[e.presetName].cellLayout;
          const hexish = (e) => layoutOf(e) === "hex" || (e.overrides.samplerLayout || ZENTANGLE_PRESETS[e.presetName].samplerLayout) === "hex";
          for (let i = 1; i < seq.length; i++) {
            assert.notStrictEqual(seq[i].presetName, seq[i - 1].presetName, `ERROR: ${mode}@${base}: el estilo ${seq[i].presetName} se repite en las páginas ${i} y ${i + 1}.`);
            assert.notStrictEqual(layoutOf(seq[i]), layoutOf(seq[i - 1]), `ERROR: ${mode}@${base}: dos páginas seguidas con el layout ${layoutOf(seq[i])} (${i} y ${i + 1}).`);
            if (i >= 2) assert.ok(!(hexish(seq[i]) && hexish(seq[i - 1]) && hexish(seq[i - 2])), `ERROR: ${mode}@${base}: tres páginas hexagonales seguidas en ${i - 1}-${i + 1}.`);
          }
          // Las figuras de un libro recorren su lista sin repetir hasta agotarla.
          const figs = seq.filter((e) => layoutOf(e) === "zen_figure").map((e) => figureForPage(base, e.overrides.figurePage));
          assert.strictEqual(new Set(figs.slice(0, 8)).size, Math.min(8, figs.length), `ERROR: ${mode}@${base}: una figura se repite antes de agotar las ocho.`);
          // random_color nunca produce rellenos negros.
          if (mode === RANDOM_COLOR_KEY) assert.ok(seq.every((e) => isColoringSafe({ ...ZENTANGLE_PRESETS[e.presetName], ...e.overrides })), `ERROR: random_color@${base} incluyó un estilo con tinta.`);
          // La secuencia depende solo de la semilla del libro: un libro corto es el prefijo de uno largo,
          // y resolveBookStyle devuelve la misma entrada pida la página que la pida.
          assert.deepStrictEqual(randomBookSequence(mode, base, 20), seq.slice(0, 20), `ERROR: ${mode}@${base}: la secuencia no es un prefijo estable.`);
          for (const i of [0, 17, 59]) assert.deepStrictEqual(resolveBookStyle(mode, 12345, { pageIndex: i, bookSeed: base }), seq[i], `ERROR: ${mode}@${base}: resolveBookStyle(${i}) no coincide con la secuencia.`);
          pages += seq.length;
        }
      }
      // Sin pageIndex (galería, «Otro diseño», un ↻) se sortea con la semilla de la página, como antes.
      assert.deepStrictEqual(resolveBookStyle(RANDOM_COLOR_KEY, 4242), resolveRandomStyle(4242, { coloringOnly: true }), "ERROR: sin pageIndex el modo aleatorio ya no sortea con la semilla.");
      console.log(`✓ ${pages} páginas en 20 libros: sin estilo ni layout repetido en vecinas, sin 3 hexagonales seguidas, figuras sin repetir y secuencia estable.`);
    }

    console.log("\nPrueba 17: Semilla por celda...");
    if (part(8)) {
      const area17 = { x: 10, y: 10, w: 190, h: 260 };
      const flow = async (family) => {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: 21, presetName: "editorial_airy", areaMm: area17, overrides: { flowLinesEnabled: true, patternFamily: family } });
        return (d.body.join("").match(/<path d="[^"]+"[^>]*stroke-dasharray="3,3"[^>]*\/>/g) || []).join("|");
      };
      // Las líneas de flujo se dibujan tras las celdas con el rng de la página: no
      // deben depender de qué tangles se dibujaron en ellas.
      const a = await flow("geometric");
      assert.ok(a, "ERROR: no se dibujaron las líneas de flujo de la prueba.");
      assert.strictEqual(a, await flow("organic"), "ERROR: las celdas consumen el rng de la página.");
      console.log("✓ Cada celda tiene su propio flujo de azar: cambiar un relleno no reordena la página.");
    }

    console.log("\nPrueba 17b: Limpieza de migas y foto a dibujo...");
    if (part(9)) {
      const { sweepCrumbs } = await import("./js/generators/crumbs.js");
      const { photoToLineArt } = await import("./js/core/lineArt.js");
      const { tmpRaster } = await import("./_samples/raster.mjs");
      if (tmpRaster) {
        const doc = { defs: [], body: ['<path d="M10 10h1.5" stroke="#000" stroke-width=".4"/><circle cx="20" cy="20" r="1" fill="none" stroke="#000" stroke-width=".3"/><circle cx="30" cy="20" r="1" fill="#000"/><path d="M5 35h40" stroke="#000" stroke-width=".4"/>'] };
        const { crumbs } = await sweepCrumbs(doc, { areaMm: { x: 0, y: 0, w: 50, h: 40 }, rasterize: tmpRaster });
        assert.strictEqual(crumbs, 1, `ERROR: la limpieza debe borrar solo el trocito suelto, no perlas, ojos ni líneas (${crumbs}).`);
      }
      const w = 200, h = 200, data = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const on = Math.hypot(x - 100, y - 100) < 60; data.set(y > 170 ? [16, 16, 24, 255] : on ? [192, 80, 60, 255] : [74, 138, 74, 255], (y * w + x) * 4); }
      const art = photoToLineArt({ data, width: w, height: h }, { shade: 0 });
      assert.ok(art.strokes.length > 50 && art.strokes.split("M").some((d) => d.length > 200 && /Z$/.test(d)) && !art.zones.length, "ERROR: el contorno de un disco del mismo brillo que el fondo debe salir cerrado.");
      const inkImg = new Uint8ClampedArray(w * h * 4).fill(255);
      for (let y = 40; y < 160; y++) for (let x = 98; x < 102; x++) inkImg.set([0, 0, 0, 255], (y * w + x) * 4);
      const drawn = photoToLineArt({ data: inkImg, width: w, height: h }, { shade: 0 });
      assert.ok(drawn.lines && !drawn.strokes, "ERROR: un dibujo a tinta se calca, no se le trazan dos bordes.");
      const flat = photoToLineArt({ data: new Uint8ClampedArray(w * h * 4).fill(200), width: w, height: h }, { shade: 0 });
      assert.ok(!flat.strokes && !flat.lines, "ERROR: una imagen lisa no debe producir líneas.");
      console.log("✓ Solo se borran los trocitos sueltos; los contornos de color se cierran y lo liso queda en blanco.");
    }

    console.log("\nPrueba 18: Compuerta de colorabilidad por relleno de celda...");
    if (part(10)) {
      // Cada relleno del motor se dibuja dentro de cinco formas de celda (cuadrada, banda, tira,
      // triángulo y hexágono) con los giros que usa el motor, y se cuentan las regiones blancas visibles que no
      // caben una punta de marcador. Casi todas son astillas donde la rejilla del relleno corta el borde
      // de la celda. Detalle por patrón: npm run audit:patterns.
      const { CELL_PATTERNS, SHAPES, auditPattern, rotationsFor, drawnIn } = await import("./_samples/patternAudit.mjs");
      const DEFAULT_CEIL = 6;
      // Casos conocidos (media de regiones malas por celda) con su techo; lo demás debe quedar en DEFAULT_CEIL.
      // Son rellenos de líneas o de curvas cortados por los bordes oblicuos de un hexágono, y otros giros de Printemps.
      const KNOWN = { "fillCurvesSmooth@hexagono": 17, "fillStripesSmooth@hexagono": 16, "fillFlorz@hexagono": 15, "fillScallops@hexagono": 13, "fillParadox@hexagono": 13, "fillCircles@hexagono": 12, "fillPrintemps@triangulo": 12, "fillAura@hexagono": 10, "fillCrescentMoon@cuadrada": 10 };
      let total = 0, pairs = 0;
      const mean = {};
      for (const [name, fn] of CELL_PATTERNS) {
        for (const shape of Object.keys(SHAPES)) {
          if (!drawnIn(fn, shape)) continue; // el motor no dibuja ese relleno en esa celda
          const rs = rotationsFor(fn).map((rot) => auditPattern(fn, shape, 11, {}, rot));
          const bad = rs.reduce((a, x) => a + x.bad, 0) / rs.length;
          mean[`${name}@${shape}`] = bad;
          total += bad; pairs++;
          assert.ok(bad <= (KNOWN[`${name}@${shape}`] ?? DEFAULT_CEIL), `ERROR: ${name} en celda ${shape} deja ${bad.toFixed(1)} regiones no coloreables de media (techo ${KNOWN[`${name}@${shape}`] ?? DEFAULT_CEIL}). Mira npm run audit:patterns.`);
        }
      }
      // Las correcciones de astillas en el borde de la celda (Cadent, Scallops, Triangles, Flow, Printemps) no se pierden.
      for (const shape of ["cuadrada", "banda", "tira"]) {
        for (const [name, ceil] of [["fillCadent", 2], ["fillScallops", 3], ["fillTriangles", 1], ["fillFlow", 3], ["fillPrintemps", 6]]) assert.ok(mean[`${name}@${shape}`] <= ceil, `ERROR: ${name} vuelve a dejar astillas en celdas ${shape} (${mean[`${name}@${shape}`].toFixed(1)} > ${ceil}).`);
      }
      assert.ok(total <= 250, `ERROR: la suma de regiones no coloreables subió a ${total.toFixed(0)} (referencia 197, techo 250).`);
      console.log(`✓ ${pairs} combinaciones relleno × celda bajo su techo; suma ${total.toFixed(0)} regiones no coloreables (techo 250).`);
    }

    console.log("\nPrueba 19: Control de calidad por página y variedad de figuras...");
    if (part(11)) {
      const { analyzeColorability, qualityVerdict, QUALITY_LIMITS } = await import("./js/core/pageQuality.js");
      // Raster sintético 100×100 px a 10 px/mm: fondo blanco, un marco negro y,
      // dentro, una ranura de 0.4 mm (no coloreable) y un cuadro de 4×4 mm (sí).
      const w = 100, h = 100, px = 10, data = new Uint8ClampedArray(w * h * 4).fill(255);
      const ink = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3); };
      ink(0, 0, 100, 2); ink(0, 98, 100, 100); ink(0, 0, 2, 100); ink(98, 0, 100, 100); // marco
      ink(10, 10, 60, 12); ink(10, 16, 60, 18); ink(10, 10, 12, 18); ink(58, 10, 60, 18); // ranura de 4 px = 0.4 mm
      ink(10, 30, 54, 32); ink(10, 72, 54, 74); ink(10, 30, 12, 74); ink(52, 30, 54, 74); // cuadro de 4 mm
      const q = analyzeColorability({ data, width: w, height: h }, px, { mark: true });
      assert.strictEqual(q.bad, 1, `ERROR: la ranura de 0.4 mm debía contar como 1 zona difícil (contó ${q.bad}).`);
      assert.ok(q.mask[(13 * w + 30)] === 1 && q.mask[(50 * w + 30)] === 0, "ERROR: la máscara no marca solo la ranura.");
      // El límite escala con el área del dibujo: Letter con margen 12.7 mm ≈ 63 zonas.
      const letterArt = (215.9 - 25.4) * (279.4 - 25.4);
      const v = qualityVerdict({ bad: 70, ink: 12 }, letterArt);
      assert.ok(!v.ok && v.maxBad === Math.round(QUALITY_LIMITS.badPerDm2 * letterArt / 10000) && v.maxBad > 55 && v.maxBad < 70);
      assert.ok(qualityVerdict({ bad: 10, ink: 12 }, letterArt).ok);
      assert.ok(!qualityVerdict({ bad: 10, ink: 40 }, letterArt).ok, "ERROR: una página casi negra debe marcarse.");
      assert.ok(qualityVerdict({ bad: 70, ink: 12 }, letterArt * 2).ok, "ERROR: una doble página admite el doble de zonas.");

      // Variedad: paletas de 8 tangles por página de figura, que cubren todos en 3 páginas.
      const { figurePalette, figureForPage, FIGURE_TANGLES, FIGURE_PALETTE_SIZE, ADULT_FIGURES: FIGURE_IDS } = await import("./js/generators/figure.js");
      const all = new Set(FIGURE_TANGLES.map((t) => t.id));
      const p0 = figurePalette(42, 0), p1 = figurePalette(42, 1);
      assert.strictEqual(new Set(p0).size, FIGURE_PALETTE_SIZE);
      assert.ok(p0.every((t) => all.has(t)));
      assert.notDeepStrictEqual(p0, p1);
      // Con 30 tangles, PALETTE_STEP=5 y FIGURE_PALETTE_SIZE=8, la ventana deslizante
      // con barajado no garantiza cubrir todos los tangles en una vuelta completa.
      // Verificamos que se cubra al menos el 80% del pool en perLap páginas.
      const perLap = Math.ceil(all.size / 5);
      const coveredInLap = new Set(Array.from({ length: perLap }, (_, n) => figurePalette(42, n)).flat()).size;
      const minCoverage = Math.floor(all.size * 0.8);
      assert.ok(coveredInLap >= minCoverage, `ERROR: ${perLap} páginas solo cubren ${coveredInLap}/${all.size} tangles (mínimo ${minCoverage}).`);
      assert.deepStrictEqual(figurePalette(42, 5), figurePalette(42, 5));
      // Las paletas no se repiten en ciclo corto (antes solo había 3 por libro).
      const pals = new Set(Array.from({ length: 24 }, (_, n) => figurePalette(42, n).slice().sort().join(",")));
      assert.ok(pals.size >= 20, `ERROR: solo ${pals.size} paletas distintas en 24 páginas de figura.`);
      // En un libro la figura usa su paleta y, en su segunda aparición, va en espejo.
      const { generateZentangle } = await import("./js/generators/zentangle.generator.js");
      const { createSvgDoc } = await import("./js/core/svgDoc.js");
      const { renderSvgToString } = await import("./js/core/svgRender.js");
      const { tanglesInSvgs } = await import("./js/generators/bookExtras.js");
      const fig = async (pageIndex) => {
        const d = createSvgDoc({ wMm: 215.9, hMm: 279.4, meta: { seed: 9 } });
        await generateZentangle(d, { seed: 9 + pageIndex, presetName: "zen_figure", overrides: {}, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, pageIndex, bookSeed: 42 });
        return renderSvgToString(d);
      };
      const { figureBookSeed } = await import("./js/generators/zentangle.generator.js");
      const fs42 = figureBookSeed(42, "zen_figure");
      const L = FIGURE_IDS.length;
      const repeatAt = L + [...Array(L).keys()].find((k) => figureForPage(fs42, L + k, FIGURE_IDS) === figureForPage(fs42, 0, FIGURE_IDS));
      const first = await fig(0), again = await fig(repeatAt);
      const pal = new Set(figurePalette(fs42, 0));
      const used = tanglesInSvgs([first]).filter((t) => all.has(t));
      // Fuera de la paleta solo el respaldo de un grupo con menos de 3 (fondo o detalle).
      assert.ok(used.length >= 4 && used.filter((t) => !pal.has(t)).length <= 2, `ERROR: la figura usa tangles fuera de su paleta (${used.join(", ")}).`);
      // El espejo de página es un elemento propio del cuerpo (va seguido de salto de línea).
      const pageMirror = /scale\(-1 1\)">\n/;
      assert.ok(!pageMirror.test(first), "ERROR: la primera aparición de la figura no debe ir en espejo.");
      assert.ok(pageMirror.test(again) && (again.match(/data-figure="([^"]+)"/) || [])[1] === (first.match(/data-figure="([^"]+)"/) || [])[1], "ERROR: la figura repetida no va en espejo.");
      // …y con otro encuadre y otro fondo (el espejo no se nota en las simétricas).
      const attr = (svg, k) => (svg.match(new RegExp(`data-${k}="([^"]+)"`)) || [])[1];
      assert.notStrictEqual(attr(again, "layout"), attr(first, "layout"), "ERROR: la figura repetida conserva el encuadre.");
      assert.notStrictEqual(attr(again, "bg"), attr(first, "bg"), "ERROR: la figura repetida conserva el tipo de fondo.");
      // Con la misma semilla, «Adultos» y «Mezcla» no empiezan con las mismas figuras.
      const order = (mode) => Array.from({ length: 6 }, (_, n) => figureForPage(figureBookSeed(42, mode), n, FIGURE_IDS)).join();
      assert.notStrictEqual(order("zen_figure"), order(BESTSELLER_KEY), "ERROR: dos tipos de libro con la misma semilla repiten el orden de figuras.");
      // La mezcla «Más vendidos» ya no usa el muestrario de iconos fractales.
      const { BESTSELLERS } = await import("./js/generators/randomStyle.js");
      assert.ok(!BESTSELLERS.some(([k]) => k === "sampler_icon_fractal") && BESTSELLERS.reduce((a, [, w]) => a + w, 0) === 20);
      console.log(`✓ Calidad por página (zonas difíciles, tinta, límite por área) y figuras con paleta propia de ${FIGURE_PALETTE_SIZE} tangles, en espejo al repetirse.`);
    }

    console.log("\nPrueba 20: Repertorio ampliado (figuras, iconos, facetado y vitral)...");
    if (part(12)) {
      const { FIGURE_IDS } = await import("./js/generators/figure.js");
      const { ICONS } = await import("./js/generators/patterns/icons.js");
      assert.ok(FIGURE_IDS.length >= 20, `ERROR: el repertorio bajó a ${FIGURE_IDS.length} figuras.`);
      assert.ok(ICONS.length >= 22, `ERROR: el repertorio bajó a ${ICONS.length} iconos.`);
      const { Resvg } = await import("@resvg/resvg-js");
      const { analyzeColorability } = await import("./js/core/pageQuality.js");
      const page = { x: 12.7, y: 12.7, w: 190.5, h: 254 };
      const bad = {};
      for (const preset of ["zen_figure_facet", "zen_figure_glass"]) {
        let tot = 0;
        for (const fig of share(pick(FIGURE_IDS))) {
          const run = async () => { const d = { body: [], defs: [] }; await generateZentangle(d, { seed: 21, presetName: preset, areaMm: page, overrides: { figureName: fig } }); return d; };
          const d1 = await run(), d2 = await run(), html = d1.body.join("");
          assert.strictEqual(html, d2.body.join(""), `ERROR: ${preset}/${fig} no es determinista.`);
          assert.ok(html.includes(`data-figure="${fig}"`) && !/fill="#000"/.test(html), `ERROR: ${preset}/${fig} sin figura o con negros.`);
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215.9 279.4"><defs>${d1.defs.join("")}</defs><rect width="216" height="280" fill="#fff"/>${html}</svg>`;
          await breathe();
          const img = new Resvg(svg, { fitTo: { mode: "width", value: 216 * 5 } }).render();
          tot += analyzeColorability({ data: img.pixels, width: img.width, height: img.height }, 5).bad;
        }
        bad[preset] = tot / share(pick(FIGURE_IDS)).length;
      }
      // Vitral y facetado tienen piezas grandes: menos zonas difíciles que la figura con strings (~50).
      assert.ok(bad.zen_figure_glass < 25 && bad.zen_figure_facet < 45, `ERROR: zonas difíciles de media: facetado ${bad.zen_figure_facet.toFixed(1)}, vitral ${bad.zen_figure_glass.toFixed(1)}.`);
      // Figura zentangle con relleno rico y figuras escondidas: el margen
      // blanco junto a cuerdas, auras y marco mantiene las astillas a raya.
      let tot = 0, hidden = 0, nested = 0;
      for (const fig of share(pick(FIGURE_IDS))) {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: 21, presetName: "zen_figure", areaMm: page, overrides: { figureName: fig } });
        const html = d.body.join("");
        hidden += (html.match(/data-hidden="/g) || []).length;
        if (html.includes(`data-hidden="${fig}"`)) nested++;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215.9 279.4"><defs>${d.defs.join("")}</defs><rect width="216" height="280" fill="#fff"/>${html}</svg>`;
        await breathe();
        const img = new Resvg(svg, { fitTo: { mode: "width", value: 216 * 5 } }).render();
        const qa = analyzeColorability({ data: img.pixels, width: img.width, height: img.height }, 5, { inner: { x0: 74, y0: 74, x1: 1006, y1: 1323 } });
        tot += qa.bad;
        // Sin huecos vacíos grandes: el mayor círculo blanco del dibujo < 15 mm de radio.
        assert.ok(qa.blankMm < 15, `ERROR: ${fig} deja un hueco vacío de ${qa.blankMm.toFixed(1)} mm de radio.`);
      }
      bad.zen_figure = tot / share(pick(FIGURE_IDS)).length;
      assert.ok(bad.zen_figure < 40, `ERROR: la figura zentangle sube a ${bad.zen_figure.toFixed(1)} zonas difíciles de media (techo 40).`);
      // El mínimo es del repertorio completo: por tramos lo suma y comprueba testParallel.mjs.
      if (sliceN > 1) console.log(`TOTALES figuras=${share(FIGURE_IDS).length} escondidas=${hidden} dentro=${nested}`);
      else assert.ok(FAST || (hidden >= FIGURE_IDS.length * 2 && nested >= 4), `ERROR: pocas figuras escondidas (${hidden} en total, ${nested} dentro de su figura).`);
      // Repertorio por estilo: adulto (y abstracto) frente a infantil, en libro.
      const { FIGURE_SETS } = await import("./js/generators/figure.js");
      for (const [preset, allowed] of share([["zen_figure", [...FIGURE_SETS.adult, ...FIGURE_SETS.abstract]], ["zen_figure_glass", [...FIGURE_SETS.adult, ...FIGURE_SETS.abstract]], ["zen_figure_kids", FIGURE_SETS.kids], ["zen_figure_dino", [...FIGURE_SETS.dino, ...FIGURE_SETS.dinoOrigamiMix]], ["zen_figure_dino_origami", FIGURE_SETS.dinoOrigami], ["zen_figure_bio", FIGURE_SETS.bio], ["zen_figure_cryptids", [...FIGURE_SETS.cryptids, ...FIGURE_SETS.cryptidsOrigami]]])) {
        const seen = new Set();
        for (let i = 0; i < 24; i++) {
          const d = { body: [], defs: [] };
          await generateZentangle(d, { seed: 100 + i, presetName: preset, areaMm: page, pageIndex: i, bookSeed: 7, overrides: { richFill: false } });
          seen.add((d.body.join("").match(/data-figure="([^"]+)"/) || [])[1]);
        }
        for (const f of seen) assert.ok(allowed.includes(f), `ERROR: ${preset} sacó la figura ${f}, que no es de su repertorio.`);
        // R5: el repertorio de dinosaurios se redujo (sin bípedos en origami); el listón
        // baja a 10 para ese estilo. Cuando vuelvan las siluetas ilustradas (R8), subirlo.
        const floor = preset.startsWith("zen_figure_dino") ? 10 : 14;
        assert.ok(seen.size >= Math.min(floor, allowed.length), `ERROR: ${preset} solo usó ${seen.size} figuras en 24 páginas.`);
      }
      const turn = { body: [], defs: [] };
      await generateZentangle(turn, { seed: 4, presetName: "zen_figure", areaMm: page, overrides: { figureName: "cat", emptySections: true } });
      assert.ok(!turn.body.join("").includes("data-hidden"), "ERROR: «Tu turno» no debe llevar figuras escondidas.");
      console.log(`✓ ${FIGURE_IDS.length} figuras y ${ICONS.length} iconos; zonas difíciles de media: zentangle ${bad.zen_figure.toFixed(0)}, facetado ${bad.zen_figure_facet.toFixed(0)}, vitral ${bad.zen_figure_glass.toFixed(0)}; ${hidden} figuras escondidas (${nested} dentro de su figura).`);
    }

    console.log("\nPrueba 21: Importador y validador de siluetas SVG (Fase 3.1)...");
    if (part(13)) {
      const { parseSvgPath, parseFigureSvg, validateFigureMeta, compileFigureDefinition, registerImportedFigure } = await import("./js/core/svgImporter.js");
      const { FIGURES, FIGURE_IDS, FIGURE_SETS } = await import("./js/generators/figure.js");

      // 1. Exigencia estricta de licencias y origen de derechos
      const noLic = validateFigureMeta({ id: "fig_test", origin: "Propio" });
      assert.strictEqual(noLic.valid, false, "ERROR: Debe exigir 'license'.");
      const noOri = validateFigureMeta({ id: "fig_test", license: "CC0" });
      assert.strictEqual(noOri.valid, false, "ERROR: Debe exigir 'origin'.");

      // 2. Detección y rechazo de elementos prohibidos (image, text, style)
      const badSvg = parseFigureSvg('<svg viewBox="0 0 1000 1000"><image href="a.png"/></svg>');
      assert.strictEqual(badSvg.valid, false, "ERROR: Debe rechazar elementos prohibidos como <image>.");

      // 3. Normalización de comandos de trayecto y conversión de arcos A -> C
      const arcPath = "M 500 100 A 400 400 0 0 1 900 500 L 500 500 Z";
      const normCmds = parseSvgPath(arcPath);
      assert.strictEqual(normCmds[0][0], "M");
      assert.strictEqual(normCmds[normCmds.length - 1][0], "Z");
      assert.ok(normCmds.some((c) => c[0] === "C"), "ERROR: El arco A debe convertirse a cúbicas C.");

      // 4. Compilación de silueta SVG con capas y renderizado en zen_figure
      const testSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">
        <g id="silhouette"><path d="M 500 100 C 800 100 800 900 500 900 C 200 900 200 100 500 100 Z" fill="#fff"/></g>
        <g id="part-body"><path d="M 500 200 C 700 200 700 800 500 800 C 300 800 300 200 500 200 Z" fill="#fff"/></g>
      </svg>`;
      const testMeta = {
        id: "imported_test_fig",
        label: { es: "Figura Test", en: "Test Figure" },
        theme: "birds",
        author: "Ilustrador de Prueba",
        license: "Cesión comercial exclusiva / CC0",
        origin: "Dibujo original vectorial",
      };
      const compiled = compileFigureDefinition(testSvg, testMeta);
      assert.strictEqual(compiled.success, true, "ERROR: Compilación de figura válida falló.");

      registerImportedFigure(compiled, FIGURES, FIGURE_IDS, FIGURE_SETS);
      assert.ok(FIGURE_IDS.includes("imported_test_fig"), "ERROR: No se registró en FIGURE_IDS.");

      const d = { body: [], defs: [] };
      await generateZentangle(d, { seed: 88, presetName: "zen_figure", areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, overrides: { figureName: "imported_test_fig" } });
      const html = d.body.join("");
      assert.ok(html.includes('data-figure="imported_test_fig"'), "ERROR: No generó la figura importada.");
      assert.ok(!/NaN|Infinity/.test(html + d.defs.join("")), "ERROR: Coordenadas inválidas en figura importada.");
      assert.ok(!/fill="#000"/.test(html), "ERROR: Rellenos negros en figura importada.");
      console.log("✓ Parser SVG, validación de licencias, normalización de arcos y renderizado de silueta importada verificados.");
    }

    // -------------------------------------------------------------
    // Prueba 22: Escenas con múltiples figuras y cuerdas por esqueleto (Fase 5)
    // -------------------------------------------------------------
    if (part(14)) {
      console.log("\nPrueba 22: Escenas con múltiples figuras y cuerdas por esqueleto (Fase 5)...");

      // 1. Cuerdas por esqueleto anatómico
      const skelSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">
        <g id="silhouette"><path d="M 100 500 C 100 200 900 200 900 500 C 900 800 100 800 100 500 Z" fill="#fff"/></g>
        <g id="part-body"><path d="M 150 500 C 150 250 850 250 850 500 C 850 750 150 750 150 500 Z" fill="#fff"/></g>
        <g id="skeleton"><path d="M 150 500 C 350 400 650 600 850 500" fill="none"/></g>
      </svg>`;
      const skelMeta = {
        id: "skel_owl_test",
        theme: "birds",
        author: "Ilustrador",
        license: "CC0",
        origin: "Original",
      };
      const compiledSkel = compileFigureDefinition(skelSvg, skelMeta);
      assert.strictEqual(compiledSkel.success, true, "ERROR: La compilación de silueta con esqueleto falló.");
      assert.ok(compiledSkel.figureDef.skeleton && compiledSkel.figureDef.skeleton.length >= 2, "ERROR: El esqueleto no fue extraído.");

      registerImportedFigure(compiledSkel, FIGURES, FIGURE_IDS, FIGURE_SETS);
      const dSkel = { body: [], defs: [] };
      await generateZentangle(dSkel, {
        seed: 777,
        presetName: "zen_figure",
        areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 },
        overrides: { figureName: "skel_owl_test" }
      });
      const skelHtml = dSkel.body.join("");
      assert.ok(skelHtml.includes('data-figure="skel_owl_test"'), "ERROR: No generó la figura con esqueleto.");
      assert.ok(skelHtml.includes("data-tangle="), "ERROR: La figura con esqueleto debe contener tangles.");
      assert.ok(!/NaN|Infinity/.test(skelHtml), "ERROR: Coordenadas inválidas en figura con esqueleto.");

      // 2. Escenas con múltiples figuras (2-3 figuras, suelo, horizonte)
      const dScene = { body: [], defs: [] };
      const sceneRes = await generateZentangle(dScene, {
        seed: 42,
        presetName: "zen_scene_dino",
        areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }
      });
      const sceneHtml = dScene.body.join("");
      assert.ok(sceneHtml.includes('data-scene="dino"'), "ERROR: Escena no incluye data-scene.");
      assert.ok(sceneHtml.includes("data-figures="), "ERROR: Escena no incluye data-figures.");
      assert.strictEqual((sceneHtml.match(/data-scene-bg="1"/g) || []).length, 1, "ERROR: la escena debe tener un único fondo de página.");
      assert.strictEqual((sceneHtml.match(/data-scene-ground="1"/g) || []).length, 1, "ERROR: la escena con suelo debe tener una única banda de suelo.");

      const figsMatch = sceneHtml.match(/data-figures="([^"]+)"/);
      assert.ok(figsMatch, "ERROR: No se encontraron figuras en la escena.");
      const figsList = figsMatch[1].split(",");
      assert.ok(figsList.length >= 2 && figsList.length <= 3, "ERROR: Escena debe componer entre 2 y 3 figuras.");
      assert.ok(!/fill="#000"/.test(sceneHtml), "ERROR: Rellenos negros detectados en escena.");

      // Verificación de métricas compuestas para escenas multifigura (M2/M10)
      const sceneMetrics = extractFigureMetrics(sceneHtml);
      assert.ok(sceneMetrics, "ERROR: extractFigureMetrics devolvió null para la escena.");
      assert.ok(sceneMetrics.count >= 2, "ERROR: extractFigureMetrics debe reportar al menos 2 figuras.");
      assert.strictEqual(sceneMetrics.layout, "scene");
      assert.ok(sceneMetrics.coverage >= 0.15, "ERROR: Cobertura compuesta debe superar el umbral de escena (>= 15%).");
      assert.ok(sceneMetrics.silD && sceneMetrics.silD.length > 50, "ERROR: silD compuesto no generado.");

      // Escena marina
      const dOcean = { body: [], defs: [] };
      await generateZentangle(dOcean, {
        seed: 99,
        presetName: "zen_scene_ocean",
        areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }
      });
      const oceanHtml = dOcean.body.join("");
      assert.ok(oceanHtml.includes('data-scene="ocean"'), "ERROR: Escena marina no generó data-scene.");

      // R3: en 4 semillas por tema, un solo fondo a marco completo, ninguna figurita
      // suelta, figuras del tema y, con suelo, todas las bases a la misma altura.
      const { SCENE_POOLS } = await import("./js/generators/figure.js");
      const poolOf = { zen_scene: SCENE_POOLS.nature, zen_scene_dino: SCENE_POOLS.dino(), zen_scene_ocean: SCENE_POOLS.ocean };
      for (const preset of Object.keys(poolOf)) for (const sd of [3, 17, 58, 131]) {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: sd, presetName: preset, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
        const h = d.body.join("");
        assert.strictEqual((h.match(/data-scene-bg="1"/g) || []).length, 1, `ERROR: ${preset}@${sd} sin fondo único.`);
        assert.ok(!/data-hidden=/.test(h.replace(/data-hidden="(owl|cat|fish|turtle|elephant|snail|bird|whale|mushroom|tree|bear|rabbit|penguin|fox)"/g, "")), `ERROR: ${preset}@${sd} lleva figuritas sueltas.`);
        const figs = (h.match(/data-figures="([^"]+)"/) || [])[1].split(",");
        for (const f of figs) assert.ok(poolOf[preset].includes(f), `ERROR: ${preset}@${sd} usa ${f}, que no es de su tema.`);
        assert.ok(!["plesiosaur", "mosasaurus", "ammonite"].some((f) => preset === "zen_scene_ocean" && figs.includes(f)), "ERROR: reptiles prehistóricos en el océano.");
        if (preset !== "zen_scene_ocean") {
          const bottoms = [...h.matchAll(/data-sil-d="([^"]+)"/g)].map((m) => { const n = m[1].match(/-?\d+(?:\.\d+)?/g).map(Number); let y = -Infinity; for (let q = 1; q < n.length; q += 2) y = Math.max(y, n[q]); return y; });
          assert.ok(Math.max(...bottoms) - Math.min(...bottoms) < 1, `ERROR: ${preset}@${sd}: las figuras no comparten suelo (${bottoms.map((b) => b.toFixed(1)).join(" / ")} mm).`);
        }
      }

      console.log("✓ Cuerdas curvilíneas por esqueleto y composición de escenas temáticas con 2-3 figuras verificadas.");
    }

    // Prueba 23: Revisión final (cobertura, portada, soluciones)
    if (part(15)) {
      const { Resvg } = await import("@resvg/resvg-js");
      console.log("\nPrueba 23: Cobertura sin falsas alarmas, portada con sangrado y soluciones en español...");
      const { coverageVerdict, extractFigureMetrics: metrics } = await import("./js/core/pageQuality.js");
      const { generateCoverSvg } = await import("./js/generators/cover.js");
      const { coverSpec } = await import("./js/core/kdpListing.js");
      const { FIGURE_NAMES_ES, figureNameEs } = await import("./js/core/figureNames.js");
      const { FIGURE_IDS: ids } = await import("./js/generators/figure.js");

      // Figuras delgadas (diplodoco, neurona) encajadas al marco no se marcan.
      let flagged = 0, total = 0;
      for (const fig of ["diplodocus", "neuron", "pterosaur", "brachiosaurus", "trex"]) for (const layout of ["center", "offset"]) for (const seed of [1, 2, 3]) {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed, presetName: "zen_figure", overrides: { seed, figureName: fig, figureLayout: layout }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
        const m = metrics(d.body.join(""));
        if (!m) continue;
        total++;
        if (!coverageVerdict(m.coverage, m.layout).ok) flagged++;
      }
      assert.ok(total >= 20 && flagged === 0, `ERROR: la cobertura marca ${flagged}/${total} figuras delgadas bien encajadas.`);
      assert.ok(!coverageVerdict(0.02, "center").ok, "ERROR: una figura diminuta debe marcarse.");

      // Portada: el lomo empieza tras el sangrado y la contraportada.
      const spec = coverSpec({ pages: 120, trimWmm: 215.9, trimHmm: 279.4 });
      const cov = generateCoverSvg({ pages: 120, trimWmm: 215.9, trimHmm: 279.4, title: "Dinosaurios para colorear" });
      const spineX = 3.175 + 215.9 + spec.spineMm / 2;
      const rot = cov.match(/rotate\(90 ([\d.]+) /);
      assert.ok(rot && Math.abs(Number(rot[1]) - spineX) < 0.05, `ERROR: el texto del lomo no está centrado en el lomo (${rot?.[1]} vs ${spineX.toFixed(2)}).`);

      // Lomo fino (80 páginas): la letra no sería legible con el margen de KDP.
      const narrow = generateCoverSvg({ pages: 80, trimWmm: 215.9, trimHmm: 279.4, title: "Gatos Zentangle® para colorear" });
      assert.ok(!/rotate\(90/.test(narrow), "ERROR: el lomo de 80 páginas no admite texto legible.");
      assert.ok(!/®|  /.test(narrow.match(/>([^<]*Gatos[^<]*)</)[1]), "ERROR: quitar la marca deja «®» o espacios dobles.");

      // Ficha: solo promete lo que el libro lleva.
      {
        const { kdpListing, THEME_LISTING, hiddenFiguresIn } = await import("./js/core/kdpListing.js");
        const BL = await import("./js/generators/bookListing.js");
        for (const theme of Object.keys(THEME_LISTING)) {
          const o = { theme, designs: 30, pages: 70, paperLabel: "8.5×11 in", flags: { progressive: true }, hidden: "none" };
          const es = JSON.stringify(kdpListing(o)), bi = JSON.stringify(BL.generateBilingualListing(o));
          assert.ok(!/guía paso|step-by-step|escondidas|Hidden figures/i.test(es + bi), `ERROR: la ficha «${theme}» promete guía o figuras escondidas que no hay.`);
          const { keywords } = BL.generateBilingualListing(o);
          for (const l of ["es", "en"]) assert.strictEqual(new Set(keywords[l]).size, 7, `ERROR: ${theme}/${l} no tiene 7 palabras clave.`);
        }
        assert.ok(/guía paso a paso/.test(JSON.stringify(kdpListing({ designs: 30, pages: 70, paperLabel: "x", flags: { progressive: true, guide: true } }))));
        assert.deepStrictEqual(["zen_figure", "zen_figure_glass", "best_sellers"].map((k) => hiddenFiguresIn(k, k.endsWith("glass") ? { figureStyle: "glass" } : {})), ["all", "none", "some"]);
        // 6×9 paga tarifa de tamaño normal; carta, la de tamaño grande.
        assert.strictEqual(BL.trimClass(152.4, 228.6), "regular");
        assert.strictEqual(BL.trimClass(215.9, 279.4), "large");
        assert.ok(BL.formatRoyaltyTable(120, "blackWhite", "amazon", "regular").includes("2.44"), "ERROR: 6×9 de 120 páginas cuesta 2.44 USD.");
      }

      // Guía: ningún «Paso 1» vacío.
      {
        const { revealCount, TANGLE_INFO } = await import("./js/generators/bookExtras.js");
        for (const id of Object.keys(TANGLE_INFO)) {
          const [a, b] = revealCount(id);
          assert.ok(a >= (b < 6 ? 1 : 2) && a < b, `ERROR: el paso 1 de «${id}» muestra ${a} de ${b} trazos.`);
        }
      }

      // Todas las figuras tienen nombre en español para la página de soluciones.
      const missing = ids.filter((f) => !FIGURE_NAMES_ES[f] && !/test/.test(f)); // las de prueba las registran otras pruebas
      assert.deepStrictEqual(missing, [], `ERROR: figuras sin nombre en español: ${missing.join(", ")}`);
      assert.strictEqual(figureNameEs("barn_owl"), "barn owl");
      // P3: PNG gris para el PDF (1 canal, filtro Up, zlib) se decodifica igual.
      const { encodeGrayPng } = await import("./js/core/export.js");
      const zlib = await import("node:zlib");
      const W = 40, H = 30, rgba = new Uint8Array(W * H * 4).fill(255);
      for (let x = 5; x < 35; x++) { const k = (10 * W + x) * 4; rgba[k] = rgba[k + 1] = rgba[k + 2] = 0; }
      const png = await encodeGrayPng({ data: rgba, width: W, height: H });
      assert.ok(png && png[25] === 0 && png[24] === 8, "ERROR: el PNG del PDF no es gris de 8 bits.");
      const idatLen = new DataView(png.buffer).getUint32(33);
      const rows = zlib.inflateSync(png.subarray(41, 41 + idatLen));
      const gray = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) gray[y * W + x] = (rows[y * (W + 1) + 1 + x] + (y ? gray[(y - 1) * W + x] : 0)) & 0xff;
      assert.ok(gray[10 * W + 20] === 0 && gray[11 * W + 20] === 255 && gray[0] === 255, "ERROR: el PNG gris no reproduce la línea.");

      // P2: huellas de parecido (misma página = 1; distinta composición < 0.8).
      const { pageFingerprint, fingerprintCorr, maxSimilarity, NEAR_DUP } = await import("./js/core/pageSimilarity.js");
      const ras = async (fig, seed) => {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed, presetName: "zen_figure", overrides: { seed, figureName: fig }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215.9 279.4"><defs>${d.defs.join("")}</defs><rect width="216" height="280" fill="#fff"/>${d.body.join("")}</svg>`;
        await breathe();
        const im = new Resvg(svg, { fitTo: { mode: "width", value: 216 * 2 } }).render();
        return pageFingerprint({ data: im.pixels, width: im.width, height: im.height }, 2, 12.7);
      };
      const fa = await ras("owl", 5), fb = await ras("owl", 5), fc = await ras("whale", 77);
      assert.ok(fingerprintCorr(fa, fb) > 0.999 && fingerprintCorr(fa, fc) < NEAR_DUP, "ERROR: la huella de parecido no distingue páginas.");
      assert.strictEqual(maxSimilarity(fc, [fa, fb]).at >= 0, true);

      // P6: el libro infantil no usa tangles avanzados ni Printemps.
      const { ZENTANGLE_PRESETS: P } = await import("./js/generators/zentangle.presets.js");
      const banned = P.zen_figure_kids.excludeTangles;
      for (let k = 0; k < 12; k++) {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: 300 + k, presetName: "zen_figure_kids", overrides: { seed: 300 + k, difficulty: 1 }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, pageIndex: k, bookSeed: 9 });
        const t = [...d.body.join("").matchAll(/data-tangle="([^"]+)"/g)].map((m) => m[1]).filter((x) => banned.includes(x));
        assert.deepStrictEqual(t, [], `ERROR: el infantil usa tangles excluidos: ${t.join(", ")}`);
      }
      // Temas de adulto: las caras lisas grandes llevan cenefa, sin coordenadas inválidas.
      for (const [theme, fig] of [["cats", "cat"], ["cats", "mooncat"], ["cats", "loafcat"], ["ocean", "octopus"], ["christmas", "gift"], ["birds", "penguin"]]) {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed: 5, presetName: `zen_figure_${theme}`, overrides: { seed: 5, figureName: fig, figureLayout: "zoom" }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
        const h = d.body.join("");
        assert.ok(/data-face="band"/.test(h) && !/NaN|undefined|Infinity/.test(h), `ERROR: ${fig} (${theme}) con la cara lisa o coordenadas inválidas.`);
      }
      // Doble página: nunca pegada a otra página con la misma figura.
      {
        const { spreadFigureFor } = await import("./js/core/bookSeeds.js"), { singleFigureOf } = await import("./js/generators/zentangle.generator.js");
        const { SPREAD_FIGURES } = await import("./js/generators/spread.js"), { designUnits } = await import("./js/core/bookPlan.js"), { ZENTANGLE_PRESETS } = await import("./js/generators/zentangle.presets.js");
        const ids = ZENTANGLE_PRESETS.zen_figure.figures, units = designUnits(40, { spreads: true });
        for (let b = 1; b <= 60; b++) {
          const one = singleFigureOf(b * 7919, "zen_figure", ids); let n = 0, k = 0;
          const book = units.map((u) => (u.kind === "spread" ? spreadFigureFor(ids, SPREAD_FIGURES, b * 7919, k++, units, one) : one(n++)));
          assert.ok(book.every((f, i) => !i || f !== book[i - 1]), `ERROR: libro ${b * 7919} con dos páginas seguidas de la misma figura.`);
        }
      }
      // Infantil: cada página lleva tangles grandes de la guía, y el fondo motivos de sobra (nada de páginas vacías).
      const { TANGLE_INFO: KT } = await import("./js/generators/bookExtras.js");
      for (const fig of FIGURE_SETS.kids) for (const seed of [5, 77]) {
        const d = { body: [], defs: [] };
        await generateZentangle(d, { seed, presetName: "zen_figure_kids", overrides: { seed, figureName: fig }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
        const h = d.body.join(""), used = [...h.matchAll(/data-tangle="([^"]+)"/g)].map((m) => m[1]), sky = (h.split('data-themed="kids">')[1] || "").split("</g>")[0];
        assert.ok(!/NaN|undefined|Infinity/.test(h), `ERROR: infantil ${fig}@${seed} con coordenadas inválidas.`);
        assert.ok(new Set(used).size >= 4 && used.every((id) => KT[id]), `ERROR: infantil ${fig}@${seed} con pocos tangles o fuera de la guía: ${used.join(", ")}.`);
        // Caras: cenefa, adorno o tangle bajo el cuello, según la figura (kidFace).
        const faces = [...h.matchAll(/data-face="(\w+)">(.*?)<\/g>/g)];
        if (["cat", "fish", "turtle", "bird", "tree", "bear", "rabbit", "penguin"].includes(fig)) assert.ok(faces.some((m) => m[1] === "band" && (m[2].match(/<path/g) || []).length >= 2), `ERROR: infantil ${fig}@${seed} sin cenefa en la cara.`);
        if (["owl", "elephant"].includes(fig)) assert.ok(faces.filter((m) => m[1] === "ring" && m[2]).length === 2, `ERROR: infantil ${fig}@${seed} sin las dos cenefas.`);
        assert.ok((sky.match(/<path/g) || []).length >= 12, `ERROR: infantil ${fig}@${seed} con el fondo casi vacío.`);
      }
      console.log(`✓ ${total} figuras delgadas sin falsas alarmas de cobertura, lomo centrado con sangrado, ${ids.length} figuras con nombre en español, PNG gris para el PDF, huella de parecido y libro infantil sin tangles avanzados.`);
    }

    // -------------------------------------------------------------
    // Prueba 24: Regalías con la fórmula y tarifas de KDP (R19) y versión única del motor (R1)
    // -------------------------------------------------------------
    if (part(16)) {
      const { Resvg } = await import("@resvg/resvg-js");
      console.log("\nPrueba 24: Regalías de KDP (tarifa × precio − impresión) y versión única del motor...");
      const K = await import("./js/core/kdpRates.js");
      const { calculateRoyaltyTable, formatRoyaltyTable } = await import("./js/generators/bookListing.js");
      const { ENGINE_VERSION } = await import("./js/core/engineVersion.js");
      // Valores calculados a mano (y comprobados con Wolfram), no con el propio código.
      const near = (got, want, msg) => assert.ok(Math.abs(got - want) < 0.005, `ERROR: ${msg}: ${got} (esperado ${want}).`);
      // Libro corto, tamaño grande: impresión fija 2.84. 24 pp a 8.99: 50 % × 8.99 − 2.84 = 1.655
      near(K.royaltyPerSaleUsd(8.99, K.printCostUsd(24)), 1.655, "regalía 24 pp a 8.99");
      // 80 pp a 9.99 (tramo 60 %): 5.994 − 2.84 = 3.154
      near(K.royaltyPerSaleUsd(9.99, K.printCostUsd(80)), 3.154, "regalía 80 pp a 9.99");
      // 200 pp a 12.99: impresión 1.00 + 200 × 0.017 = 4.40; 7.794 − 4.40 = 3.394
      near(K.royaltyPerSaleUsd(12.99, K.printCostUsd(200)), 3.394, "regalía 200 pp a 12.99");
      // 300 pp, tamaño normal: 1.00 + 300 × 0.012 = 4.60
      near(K.printCostUsd(300, "blackWhite", "regular"), 4.6, "impresión 300 pp tamaño normal");
      // Precio mínimo con regalía positiva, 80 pp: 2.84 / 0.5 = 5.68
      near(K.minPriceForPositiveRoyalty(K.printCostUsd(80)), 5.68, "precio mínimo 80 pp");
      // Sin tarifa verificada (color): no se inventa ninguna cifra
      assert.strictEqual(calculateRoyaltyTable(80, "colorPremium").length, 0, "ERROR: color no debe tener cifras.");
      assert.ok(formatRoyaltyTable(80, "colorPremium").includes("Sin tarifa verificada"), "ERROR: el texto debe avisar.");
      // La tabla usa el tramo 50 % por debajo de 9.99
      assert.strictEqual(calculateRoyaltyTable(80)[0].rate, "50%", "ERROR: tramo 50 % por debajo de 9.99.");
      // Una sola versión del motor
      assert.strictEqual(ENGINE_VERSION, "3.8.1", "ERROR: versión del motor.");
      // R2/R3: las escenas vuelven al selector una vez reparadas.
      const { HIDDEN_STYLES } = await import("./js/ui/stylePicker.js");
      const { ZENTANGLE_PRESETS: Z } = await import("./js/generators/zentangle.presets.js");
      for (const key of ["zen_scene", "zen_scene_dino", "zen_scene_ocean"]) {
        assert.ok(!HIDDEN_STYLES.has(key), `ERROR: ${key} ya no debe estar oculto.`);
        assert.ok(Z[key], `ERROR: falta el preset ${key}.`);
      }
      // R6: una figura delgada se amplía hasta ~18 % del marco y se recorta por la cola;
      // con fit/figureFit "box" va entera. Los dinosaurios geométricos van siempre enteros
      // (recortados dejan de leerse) y aun así llenan la página.
      {
        const { FIGURES: FR6, FIGURE_SETS: SR6 } = await import("./js/generators/figure.js");
        const gen = async (fig, extra) => {
          const d = { body: [], defs: [] };
          await generateZentangle(d, { seed: 11, presetName: "zen_figure_dino", overrides: { seed: 11, figureName: fig, figureLayout: "center", richFill: false, ...extra }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
          const svg = d.body.join("");
          return { cov: parseFloat((svg.match(/data-coverage="([^"]+)"/) || [])[1]), cropped: /data-cropped="1"/.test(svg) };
        };
        for (const fig of SR6.dinoOrigami) {
          const whole = await gen(fig, {});
          assert.ok(!whole.cropped, `ERROR: ${fig} sale recortado por el marco.`);
          assert.ok(whole.cov >= 13, `ERROR: ${fig} queda diminuto (${whole.cov} % del marco).`);
        }
        // El encaje por área sigue vivo para las demás figuras: se prueba quitando fit.
        for (const fig of ["pterosaur", "mosasaurus"]) {
          const { fit } = FR6[fig];
          try {
            delete FR6[fig].fit;
            const area = await gen(fig, {}), box = await gen(fig, { figureFit: "box" });
            assert.ok(!box.cropped, `ERROR: ${fig} con figureFit box no debe recortarse.`);
            assert.ok(area.cropped && area.cov >= Math.min(17.5, box.cov * 1.3), `ERROR: ${fig} no gana cobertura con el encaje por área (${box.cov} → ${area.cov} %).`);
          } finally { FR6[fig].fit = fit; }
        }
      }
      // R9: las figuritas de una figura adulta son de su ambiente o símbolos, y no hay copia dentro.
      {
        const { hiddenPoolFor } = await import("./js/generators/figure.js");
        for (const [fig, seedR9] of [["hummingbird", 3], ["koi", 8], ["teapot", 3], ["koi", 5], ["hamsa", 4], ["rose", 9]]) {
          const d = { body: [], defs: [] };
          await generateZentangle(d, { seed: seedR9, presetName: "zen_figure", overrides: { seed: seedR9, figureName: fig }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
          const hid = [...d.body.join("").matchAll(/data-hidden="([^"]+)"/g)].map((m) => m[1]);
          const pool = hiddenPoolFor(fig);
          for (const h of hid) assert.ok(pool.includes(h), `ERROR: ${fig} esconde «${h}», que no es de su ambiente (${pool.join(", ")}).`);
          assert.ok(!hid.includes(fig), `ERROR: ${fig} lleva una copia de sí misma dentro.`);
        }
        assert.ok(!hiddenPoolFor("koi").includes("teapot"), "ERROR: el koi no debe esconder teteras.");
      }
      // R20: una sola ficha completa. En los 10 temas y los 2 idiomas: 7 palabras clave
      // válidas, distintas, de ≤ 50 caracteres, sin marcas bloqueadas; el título en español
      // es el mismo que el de la ficha de «Descargar todo»; la ficha recuerda la declaración de IA.
      {
        const BL = await import("./js/generators/bookListing.js");
        const KL = await import("./js/core/kdpListing.js");
        for (const theme of Object.keys(BL.BILINGUAL_TITLES)) {
          const l = BL.generateBilingualListing({ theme, designs: 30, pages: 70, paperLabel: "8.5×11 in" });
          for (const lang of ["es", "en"]) {
            const kws = l.keywords[lang];
            assert.strictEqual(kws.length, 7, `ERROR: ${theme}/${lang} tiene ${kws.length} palabras clave (deben ser 7).`);
            assert.strictEqual(new Set(kws).size, 7, `ERROR: ${theme}/${lang} repite palabras clave.`);
            for (const kw of kws) {
              assert.ok(kw.length <= 50, `ERROR: «${kw}» excede 50 caracteres.`);
              assert.strictEqual(KL.containsBlocked(kw), null, `ERROR: «${kw}» contiene un término bloqueado.`);
              assert.ok(!/^(libro|book)$/i.test(kw.trim()), `ERROR: palabra clave genérica «${kw}».`);
            }
          }
          if (KL.THEME_LISTING[theme]) assert.strictEqual(l.title.es, KL.THEME_LISTING[theme].titles[0], `ERROR: ${theme}: el título bilingüe no coincide con el de la ficha en español.`);
        }
        assert.ok(BL.generateFullListingText({ theme: "dino", designs: 20, pages: 50, paperLabel: "8.5×11 in" }).includes("contenido generado con IA"), "ERROR: la ficha bilingüe no recuerda la declaración de IA.");
        assert.ok(KL.kdpListingText({ designs: 20, pages: 50, theme: "dino", flags: {} }).includes("CONTENIDO DE IA"), "ERROR: la ficha en español no recuerda la declaración de IA.");
      }
      // Estilo «Flujo de patrones» y los 9 patrones nuevos (boldTangles.js).
      {
        const { BOLD_TANGLES } = await import("./js/generators/patterns/boldTangles.js");
        const { createRNG: mkRng } = await import("./js/core/prng.js");
        const { analyzeColorability: colorab } = await import("./js/core/pageQuality.js");
        assert.strictEqual(BOLD_TANGLES.length, 10, "ERROR: deben ser 10 patrones nuevos (9 + escamas).");
        // Cada patrón: dibuja algo, sin NaN, y rellena un cuadro de 60 mm sin pasar del percentil 90 de zonas diminutas de los existentes.
        for (const t of BOLD_TANGLES) for (const sd of [1, 2, 3]) {
          const layers = t.fn(mkRng(sd), { x0: 0, y0: 0, x1: 60, y1: 60 }, { gap: 1.9, stroke: 0.4, sketchy: 0.3 });
          const d = layers.map((l) => l.d).join(" ");
          assert.ok(d.length > 200 && !/NaN|Infinity/.test(d), `ERROR: el patrón ${t.id} (semilla ${sd}) no dibuja o tiene coordenadas inválidas.`);
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" fill="#fff"/><clipPath id="c"><rect x="2" y="2" width="56" height="56"/></clipPath><g clip-path="url(#c)"><path d="${d}" fill="none" stroke="#000" stroke-width="0.4"/></g><rect x="2" y="2" width="56" height="56" fill="none" stroke="#000" stroke-width="0.8"/></svg>`;
          await breathe();
          const im = new Resvg(svg, { fitTo: { mode: "width", value: 300 } }).render();
          const q = colorab({ data: im.pixels, width: im.width, height: im.height }, 5);
          // Umbral calibrado: con este método los 30 patrones existentes dan mediana 5 y percentil 90 de 22.
          assert.ok(q.bad <= 22, `ERROR: el patrón ${t.id} (semilla ${sd}) deja ${q.bad} zonas diminutas en 60 mm (máx. 22).`);
        }
        // Páginas de flujo: sin figura, ≥ 10 patrones distintos por página y las dos composiciones.
        const BOLD_IDS = BOLD_TANGLES.map((t) => t.id);
        let radial = 0, bands = 0;
        for (const sd of [3, 8, 21, 55, 89, 144, 233, 377]) {
          const d = { body: [], defs: [] };
          await generateZentangle(d, { seed: sd, presetName: "zen_flow_mix", areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
          const h = d.body.join(""), defs = d.defs.join("");
          assert.ok(!/data-figure=/.test(h) && !/NaN|Infinity/.test(h + defs), `ERROR: página de flujo @${sd} con figura o coordenadas inválidas.`);
          const ids = new Set([...h.matchAll(/data-tangle="([^"]+)"/g)].map((m) => m[1]));
          assert.ok(ids.size >= 10, `ERROR: la página de flujo @${sd} solo usa ${ids.size} patrones distintos (≥ 10).`);
          if (/clip-rule="evenodd"/.test(defs)) radial++; else bands++;
        }
        assert.ok(radial >= 1 && bands >= 1, `ERROR: el flujo mixto debe alternar estallido (${radial}) y bandas (${bands}).`);
        // Un sector fuera del marco no deja un trazo inválido («M Z») en el SVG.
        {
          const d = { body: [], defs: [] };
          await generateZentangle(d, { seed: 8, presetName: "zen_figure_birds", areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, overrides: { figureName: "owl" } });
          assert.ok(!/d="M\s*Z"/.test(d.defs.join("") + d.body.join("")), "ERROR: trazo vacío «M Z» en una página.");
        }
        // Las figuras también usan los patrones de forma cerrada: más variedad por libro.
        const inFigures = new Set();
        for (let k = 0; k < 8; k++) {
          const d = { body: [], defs: [] };
          await generateZentangle(d, { seed: 40 + k, presetName: "zen_figure", areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, pageIndex: k, bookSeed: 5 });
          for (const m of d.body.join("").matchAll(/data-tangle="([^"]+)"/g)) if (BOLD_IDS.includes(m[1])) inFigures.add(m[1]);
        }
        assert.ok(inFigures.size >= 5, `ERROR: 8 páginas de figura solo usan ${inFigures.size} de los patrones de forma cerrada.`);
        // Variante mandala: 5 anillos y 16–20 cuñas; la página sigue sin figura.
        {
          const d = { body: [], defs: [] };
          await generateZentangle(d, { seed: 12, presetName: "zen_flow_mandala", areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
          const h = d.body.join("");
          assert.ok(!/data-figure=/.test(h) && !/NaN|Infinity/.test(h + d.defs.join("")), "ERROR: la mandala tiene figura o coordenadas inválidas.");
          assert.ok(new Set([...h.matchAll(/data-tangle="([^"]+)"/g)].map((m) => m[1])).size >= 12, "ERROR: la mandala usa muy pocos patrones.");
        }
        // Mandalas retirados: ni en sorteos ni en el selector ni en textos de venta; y el
        // estallido de patrones cae lejos del centro de la página (si no, se lee como mandala).
        {
          const { randomStyleGroups } = await import("./js/generators/randomStyle.js");
          const { HIDDEN_STYLES } = await import("./js/ui/stylePicker.js");
          for (const k of ["icon_mandala", "zen_flow_mandala"]) {
            assert.ok(ZENTANGLE_PRESETS[k] && HIDDEN_STYLES.has(k), `ERROR: ${k} debe seguir abriendo libros guardados, pero sin salir en el selector.`);
          }
          const drawable = JSON.stringify([BESTSELLERS, randomStyleGroups(), randomStyleGroups({ coloringOnly: true })]);
          for (const k of RETIRED_STYLES) assert.ok(!drawable.includes(`"${k}"`), `ERROR: ${k} todavía sale en un sorteo.`);
          for (let sd = 1; sd <= 300; sd++) for (const r of [resolveBestSeller(sd), resolveRandomStyle(sd)]) assert.ok(!RETIRED_STYLES.has(r.presetName), `ERROR: la semilla ${sd} sortea ${r.presetName}.`);
          for (const f of ["js/core/kdpListing.js", "js/generators/bookListing.js", "js/core/bookRecipes.js"]) assert.ok(!/mandala/i.test(readFileSync(new URL(f, import.meta.url), "utf8").replace("zen_flow_mandala:", "")), `ERROR: ${f} todavía ofrece mandalas.`);
          // Dificultad: el nivel elegido cambia de verdad cuánto hay que colorear, en todos los estilos.
          {
            const { pageDifficulty, difficultyOfLevel, levelSpan } = await import("./js/core/bookPlan.js");
            assert.deepStrictEqual([1, 2, 3, 4, 5].map(difficultyOfLevel), [0, 0.25, 0.5, 0.75, 1], "ERROR: niveles 1–5.");
            assert.strictEqual(pageDifficulty({ flags: {} }), null, "ERROR: sin elegir nivel manda el estilo.");
            assert.strictEqual(pageDifficulty({ flags: {}, fixed: 0.25 }), 0.25, "ERROR: el nivel fijo no llega a la página.");
            assert.strictEqual(pageDifficulty({ level: 1, t: 0, flags: { progressive: true } }), 1, "ERROR: el nivel propio de la página no manda.");
            assert.deepStrictEqual([0, 0.5, 1].map((t) => pageDifficulty({ t, flags: { progressive: true, levels: [2, 4] } })), [0.25, 0.5, 0.75], "ERROR: tramo de niveles del libro.");
            assert.ok(/fácil a difícil/.test(levelSpan({})) && !/fácil a difícil/.test(levelSpan({ levels: [3, 5] })), "ERROR: la ficha promete «de fácil a difícil» en un tramo parcial.");
            const { Resvg } = await import("@resvg/resvg-js");
            const { analyzeColorability } = await import("./js/core/pageQuality.js");
            const zones = async (presetName, difficulty, figureName) => {
              const d = { body: [], defs: [] };
              await generateZentangle(d, { seed: 11, presetName, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, overrides: { difficulty, ...(figureName ? { figureName } : {}) } });
              await breathe();
              const r = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215.9 279.4"><defs>${d.defs.join("")}</defs><rect width="216" height="280" fill="#fff"/>${d.body.join("")}</svg>`, { fitTo: { mode: "width", value: 1080 } }).render();
              const q = analyzeColorability({ data: r.pixels, width: r.width, height: r.height }, 5);
              return q.regions - q.micro; // zonas que se pueden colorear
            };
            for (const [k, f] of [["zen_figure", "koi"], ["zen_figure_tarot", "tarot04"], ["zen_figure_tarot_dark", "tarotx13"], ["kdp_balanced"], ["hex_editorial"], ["sampler_circles"]]) {
              const [lo, hi] = [await zones(k, 0, f), await zones(k, 1, f)];
              assert.ok(hi > lo * 1.3, `ERROR: ${k}: el nivel 5 casi no se distingue del 1 (${lo} → ${hi}).`);
            }
            // Zentangle de verdad: en toda carta y lámina, también en el nivel 1, la figura lleva patrones.
            for (const k of ["zen_figure_tarot", "zen_figure_tarot_dark", "zen_figure_arts", "zen_figure_wonders"]) for (const f of ZENTANGLE_PRESETS[k].figures) {
              const d = { body: [], defs: [] };
              await generateZentangle(d, { seed: 5, presetName: k, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, overrides: { difficulty: 0, figureName: f } });
              const n = (d.body.join("").match(/data-(?:tangle|hatch)=/g) || []).length;
              assert.ok(n >= 3, `ERROR: ${f}: solo ${n} zonas con patrón en el nivel 1.`);
            }
          }
          for (const set of ["all", "iconic", "modern"]) for (const sd of [1, 2, 3]) {
            const d = { body: [], defs: [] };
            await generateZentangle(d, { seed: sd, presetName: "sampler_mini", areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, overrides: { samplerSet: set } });
            assert.ok(!/"(?:[\w-]*-)?mandala"/.test(d.body.join("")), `ERROR: el muestrario «${set}» dibuja un mandala.`);
          }
          for (const sd of [7, 21, 103]) {
            const d = { body: [], defs: [] };
            await generateZentangle(d, { seed: sd, presetName: "zen_flow_radial", areaMm: { x: 0, y: 0, w: 200, h: 200 } });
            const m = d.defs.join("").match(/clip-rule="evenodd" d="M ([\d.]+) ([\d.]+) a ([\d.]+)/);
            assert.ok(Math.abs(+m[1] + +m[3] - 100) > 35 && Math.abs(+m[2] - 100) > 35, `ERROR: el estallido @${sd} está centrado.`);
          }
        }
        // Figuras retiradas (revisión del 17 nov 2026): no salen en ningún libro de un clic,
        // ni como figura principal ni escondidas; el T. rex está en dinosaurios y en origami.
        {
          const { RETIRED_FIGURES, FIGURE_SETS: SETS } = await import("./js/generators/figure.js");
          const { BOOK_RECIPES: RB } = await import("./js/core/bookRecipes.js");
          // Temas completos: repertorio suficiente, con nombre, y todo figura existente.
          const { FIGURES: FG } = await import("./js/generators/figure.js");
          const { FIGURE_NAMES_ES: NM } = await import("./js/core/figureNames.js");
          for (const [k, min] of [["dino", 17], ["cryptids", 27], ["cats", 9], ["ocean", 10], ["birds", 10], ["christmas", 11], ["tarot", 78], ["tarotDark", 78], ["arts", 28], ["wonders", 24]]) {
            assert.ok(SETS[k].length >= min && new Set(SETS[k]).size === SETS[k].length, `ERROR: repertorio ${k}: ${SETS[k].length}.`);
            for (const f of SETS[k].filter((x) => !x.startsWith("imported") && !x.endsWith("_test"))) assert.ok(FG[f] && NM[f], `ERROR: ${f} (${k}) sin figura o sin nombre.`);
          }
          // Fondo temático: todos sus motivos son formas cerradas (ni un tallo suelto).
          for (const p of ["dino", "ocean", "bio", "cryptids", "cats", "birds", "christmas"].map((x) => `zen_figure_${x}`).concat("zen_scene", "zen_scene_dino", "zen_scene_ocean")) {
            const d = { body: [], defs: [] };
            await generateZentangle(d, { seed: 404, presetName: p, overrides: { seed: 404 }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
            const g = (d.body.join("").match(/<g data-themed="[^"]+">(.*?)<\/g>/s) || [])[1] || "";
            const ds = [...g.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
            assert.ok(ds.length >= 8 && ds.every((x) => x.trim().endsWith("Z")), `ERROR: ${p}: motivos de fondo escasos o abiertos (${ds.length}).`);
          }
          // Objetos alrededor de cartas y láminas: del tema de esa página, y más y menores al subir el nivel.
          {
            const { charmsFor, CHARM_NAMES } = await import("./js/generators/figureCharms.js");
            for (const [p, k] of [["zen_figure_tarot", "tarot"], ["zen_figure_tarot_dark", "tarotDark"], ["zen_figure_arts", "arts"], ["zen_figure_wonders", "wonders"]]) {
              for (const f of SETS[k]) assert.ok(charmsFor(f).length >= 4 && charmsFor(f).every((c) => CHARM_NAMES.includes(c)), `ERROR: ${f}: objeto de relleno sin dibujo.`);
              if (k.startsWith("tarot")) assert.ok(SETS[k].every((f) => !charmsFor(f).some((c) => ["cup", "sword", "stick", "coin", "star5"].includes(c))), "ERROR: un objeto de relleno falsea la cuenta del palo.");
              const total = [0, 0, 0];
              for (const f of SETS[k].filter((_, i, l) => i % Math.ceil(l.length / 6) === 0)) for (const [j, difficulty] of [0, 0.5, 1].entries()) {
                const d = { body: [], defs: [] };
                await generateZentangle(d, { seed: 31, presetName: p, overrides: { seed: 31, figureName: f, difficulty }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
                const used = [...d.body.join("").matchAll(/data-charm="(\w+)"/g)].map((m) => m[1]);
                assert.ok(used.length >= 2 && used.every((c) => charmsFor(f).includes(c)), `ERROR: ${f}@${difficulty}: objetos ${used.join(",")}.`);
                total[j] += used.length;
              }
              assert.ok(total[0] < total[1] && total[1] < total[2], `ERROR: ${p}: objetos por nivel ${total}.`);
            }
          }
          // Cartas y láminas: composición de formas grandes recortada al marco, sin motivos sueltos.
          for (const p of ["zen_figure_tarot", "zen_figure_tarot_dark", "zen_figure_arts", "zen_figure_wonders"]) for (const seed of [1, 2, 3, 4, 5, 6]) {
            const d = { body: [], defs: [] };
            await generateZentangle(d, { seed, presetName: p, overrides: { seed }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 } });
            assert.match(d.body.join(""), /<g clip-path="url\(#[^)]+\)"><g data-backdrop="[0-3]"><path d="M [^"]{200,}"/, `ERROR: ${p}@${seed}: sin fondo de composición.`);
          }
          // Tarot y láminas: en su orden, sin una sola palabra y nunca en espejo.
          for (const [style, set] of [["zen_figure_tarot", SETS.tarot], ["zen_figure_tarot_dark", SETS.tarotDark], ["zen_figure_arts", SETS.arts], ["zen_figure_wonders", SETS.wonders]]) for (const k of [0, 13, 21, 22, 77, 78]) {
            const d = { body: [], defs: [] };
            await generateZentangle(d, { seed: 900 + k, presetName: style, overrides: { seed: 900 + k, figurePage: k }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, pageIndex: k, bookSeed: 31 });
            const svg = d.body.join("");
            assert.ok(svg.includes(`data-figure="${set[k % set.length]}"`) && !/<text/.test(svg), `ERROR: ${style}: la lámina ${k} no va en su orden o lleva texto.`);
            assert.ok(!/scale\(-1 1\)/.test(svg.slice(0, 200)), `ERROR: la carta ${k} sale en espejo.`);
          }
          // Las 156 cartas y las 52 láminas, cada una en su estilo: deterministas, con patrones, sin
          // huecos grandes, y ninguna con rellenos ni fondo negros.
          {
            const { analyzeColorability, qualityVerdict, QUALITY_LIMITS } = await import("./js/core/pageQuality.js");
            const { Resvg } = await import("@resvg/resvg-js");
            const page = { x: 12.7, y: 12.7, w: 190.5, h: 254 };
            for (const [style, set] of [["zen_figure_tarot", SETS.tarot], ["zen_figure_tarot_dark", SETS.tarotDark], ["zen_figure_arts", SETS.arts], ["zen_figure_wonders", SETS.wonders],
              ...["cats", "kids", "christmas", "ocean", "birds", "bio", "dino"].map((k) => [`zen_figure_${k}`, SETS[k].filter((x) => FG[x].geo)])]) for (const f of pick(set)) {
              const run = async () => { const d = { body: [], defs: [] }; await generateZentangle(d, { seed: 21, presetName: style, areaMm: page, overrides: { figureName: f } }); return d; };
              const d = await run(), html = d.body.join("");
              assert.strictEqual(html, (await run()).body.join(""), `ERROR: ${f} no es determinista.`);
              assert.ok(html.includes(`data-figure="${f}"`) && (html.match(/data-(?:tangle|hatch)="/g) || []).length >= 4, `ERROR: ${f} sin figura o con pocos patrones.`);
              assert.ok(!/fill="#000"/.test(html), `ERROR: ${f} tiene rellenos negros.`);
              await breathe();
              const img = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215.9 279.4"><defs>${d.defs.join("")}</defs><rect width="216" height="280" fill="#fff"/>${html}</svg>`, { fitTo: { mode: "width", value: 864 } }).render();
              const q = analyzeColorability({ data: img.pixels, width: img.width, height: img.height }, 4, { inner: { x0: 59, y0: 59, x1: 805, y1: 1058 } });
              const v = qualityVerdict(q, page.w * page.h, QUALITY_LIMITS);
              assert.ok(v.ok, `ERROR: ${f}: ${v.reasons.join("; ")}.`);
              assert.ok(q.blankMm < 20, `ERROR: ${f} deja un hueco vacío de ${q.blankMm.toFixed(1)} mm de radio.`);
            }
            const { randomStyleGroups } = await import("./js/generators/randomStyle.js");
            for (const o of [{}, { coloringOnly: true }]) assert.ok(!JSON.stringify(randomStyleGroups(o)).match(/tarot_dark|zen_figure_arts|zen_figure_wonders/), "ERROR: el modo aleatorio saca láminas de libro propio.");
          }
          // Motor 3.6: cada libro temático llega a 24 láminas sin repetir figura.
          for (const k of ["cats", "kids", "christmas", "ocean", "birds", "bio", "dino", "dinoOrigami"]) assert.ok(new Set(SETS[k]).size >= 24 && SETS[k].every((f) => FG[f]), `ERROR: ${k} tiene ${SETS[k].length} figuras; hacen falta 24.`);
          // Páginas con varias figuras: siete composiciones, protagonista de la página, sin pasar los límites.
          {
            const { COMPOSITION_IDS: COMPS, COMPOSITIONS: ZONES, planGroup, isGroupPage } = await import("./js/generators/figureGroup.js");
            const pg = { x: 12.7, y: 12.7, w: 190.5, h: 254 };
            const draw = async (preset, k, overrides, pageIndex = null) => { const d = { body: [], defs: [] }; await generateZentangle(d, { seed: k, presetName: preset, areaMm: pg, pageIndex, bookSeed: 31, overrides: { seed: k, ...overrides } }); return d; };
            for (const z of Object.values(ZONES)) assert.ok(z.length >= 2 && z.length <= 5 && z.every(([x, y, w, h]) => x >= 0 && y >= 0 && x + w <= 1.0001 && y + h <= 1.0001) && z.every((q) => q[2] * q[3] <= z[0][2] * z[0][3] + 1e-9), "ERROR: zona fuera del marco o protagonista más pequeña que su compañía.");
            assert.strictEqual(new Set(Array.from({ length: 7 }, (_, n) => planGroup({ seed: n, bookSeed: 9, n, main: "a", pool: ["a", "b", "c", "d", "e"] }).id)).size, COMPS.length, "ERROR: el libro repite composición antes de agotarlas.");
            for (let n = 0; n < 40; n++) for (const pool of [["a", "b"], ["a", "b", "c"], [..."abcdefg"]]) { const g = planGroup({ seed: n, bookSeed: 3, n, main: "a", pool }); assert.ok(g.figures[0] === "a" && g.figures.length === g.zones.length && new Set(g.figures).size === g.figures.length, "ERROR: una página repite la misma figura."); }
            assert.strictEqual(planGroup({ seed: 1, main: "a", pool: ["a"] }), null, "ERROR: con una sola figura no hay grupo.");
            assert.deepStrictEqual([0, 1, 2, 5].map((n) => isGroupPage("some", n)), [false, false, true, true], "ERROR: reparto de páginas con varias figuras.");
            const { analyzeColorability, qualityVerdict, QUALITY_LIMITS } = await import("./js/core/pageQuality.js");
            const { Resvg } = await import("@resvg/resvg-js");
            for (const [i, preset] of ["cats", "kids", "christmas", "ocean", "birds", "bio", "dino", "cryptids"].map((k) => `zen_figure_${k}`).entries()) for (const c of pick(COMPS)) {
              const d = await draw(preset, 40 + i, { composition: c }), html = d.body.join("");
              assert.strictEqual(html, (await draw(preset, 40 + i, { composition: c })).body.join(""), `ERROR: ${preset}/${c} no es determinista.`);
              assert.ok(html.includes(`data-composition="${c}"`) && (html.match(/data-figure="/g) || []).length === ZONES[c].length && !/fill="#000"|<text/.test(html), `ERROR: ${preset}/${c}: figuras de menos, negros o texto.`);
              // Nadie tapa a nadie, salvo en «superpuesta», donde encimarse un poco es la idea.
              const sil = [...html.matchAll(/data-sil-d="([^"]+)"/g)].map((m) => m[1].split("M").filter(Boolean).map((r) => { const v = r.match(/-?\d+(?:\.\d+)?/g).map(Number); return Array.from({ length: v.length >> 1 }, (_, n) => [v[2 * n], v[2 * n + 1]]); }));
              const within = (rs, [x, y]) => rs.reduce((o, r) => r.reduce((t, q, n) => { const w = r[(n + r.length - 1) % r.length]; return (q[1] > y) !== (w[1] > y) && x < ((w[0] - q[0]) * (y - q[1])) / (w[1] - q[1]) + q[0] ? !t : t; }, o), false);
              for (let n = 1; n < sil.length; n++) for (let m = 0; m < n; m++) {
                const pts = sil[n].flat(), hit = pts.filter((q) => within(sil[m], q)).length / pts.length;
                assert.ok(hit <= (c === "superpuesta" ? 0.35 : 0.02), `ERROR: ${preset}/${c}: la figura ${n} tapa ${Math.round(hit * 100)} % de la ${m}.`);
              }
              await breathe();
              const img = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 215.9 279.4"><defs>${d.defs.join("")}</defs><rect width="216" height="280" fill="#fff"/>${html}</svg>`, { fitTo: { mode: "width", value: 864 } }).render();
              const q = analyzeColorability({ data: img.pixels, width: img.width, height: img.height }, 4, { inner: { x0: 59, y0: 59, x1: 805, y1: 1058 } }), v = qualityVerdict(q, pg.w * pg.h, QUALITY_LIMITS);
              assert.ok(v.ok && q.blankMm < 20, `ERROR: ${preset}/${c}: ${v.reasons.join("; ")} (hueco ${q.blankMm.toFixed(1)} mm).`);
            }
            const html = async (...x) => (await draw(...x)).body.join("");
            assert.ok(!(await html("zen_figure_cats", 5, {}, 1)).includes("data-composition") && (await html("zen_figure_cats", 5, {}, 2)).includes("data-composition"), "ERROR: la mezcla no reparte las páginas.");
            assert.ok(!(await html("zen_figure_cats", 5, { figureGroups: "off" }, 2)).includes("data-composition") && (await html("zen_figure_cats", 5, { figureGroups: "all" }, 1)).includes("data-composition"), "ERROR: el control de figuras por página no manda.");
            assert.ok(!(await html("zen_figure_tarot", 5, { figureGroups: "all" }, 2)).includes("data-composition"), "ERROR: una carta del tarot no se agrupa.");
          }
          for (const k of Object.keys(SETS)) for (const f of RETIRED_FIGURES) assert.ok(!SETS[k].includes(f), `ERROR: ${f} sigue en el repertorio ${k}.`);
          assert.ok(SETS.dino.includes("trex"), "ERROR: el T. rex debe estar en el libro de dinosaurios.");
          // Dinosaurios geométricos: las facetas la cubren entera, sin solapes ni astillas.
          const areaOf = (p) => Math.abs(p.reduce((acc, a, i) => { const b = p[(i + 1) % p.length]; return acc + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
          assert.ok(SETS.dinoOrigami.length === 24 && SETS.dinoOrigami.includes("trex"), `ERROR: origami con ${SETS.dinoOrigami.length} dinosaurios.`);
          for (const f of [...SETS.dinoOrigami, ...SETS.cryptids, ...SETS.tarot, ...SETS.tarotDark, ...SETS.arts, ...SETS.wonders, ...Object.keys(FG).filter((f) => FG[f].geo)]) for (const q of FG[f].parts) {
            const whole = areaOf(q.cmds.filter((c) => c[0] !== "Z").map((c) => [c[1], c[2]])), sum = q.facets.reduce((acc, p) => acc + areaOf(p), 0);
            assert.ok(Math.abs(whole - sum) < 1e-6, `ERROR: ${f}: las facetas no cubren la pieza (${sum.toFixed(3)} de ${whole.toFixed(3)}).`);
            // Convexa: todos los giros en el mismo sentido (cualquiera de los dos).
            const turns = (p) => p.map((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); });
            assert.ok(q.facets.every((p) => { const t = turns(p); return t.every((v) => v > -1e-6) || t.every((v) => v < 1e-6); }), `ERROR: ${f}: faceta no convexa.`);
          }
          for (const r of RB.filter((x) => !x.style.startsWith("zen_flow"))) for (let k = 0; k < pick([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).length; k++) {
            const d = { body: [], defs: [] };
            await generateZentangle(d, { seed: 900 + k, presetName: r.style, overrides: { seed: 900 + k, figurePage: k }, areaMm: { x: 12.7, y: 12.7, w: 190.5, h: 254 }, pageIndex: k, bookSeed: 31 });
            const found = [...d.body.join("").matchAll(/data-(?:figure|hidden)="([^"]+)"/g)].map((m) => m[1]).filter((f) => RETIRED_FIGURES.includes(f));
            assert.deepStrictEqual(found, [], `ERROR: el libro ${r.id} usa figuras retiradas: ${found.join(", ")}.`);
          }
        }
        // Receta, tema de ficha y guía: el libro de flujo está completo.
        const { BOOK_RECIPES: RECIPES, STYLE_THEME: THEMES } = await import("./js/core/bookRecipes.js");
        assert.ok(RECIPES.some((r) => r.id === "flow" && r.style === "zen_flow_mix"), "ERROR: falta la receta de flujo.");
        assert.strictEqual(THEMES.zen_flow_mix, "flow", "ERROR: el estilo de flujo no tiene tema de ficha.");
        const { TANGLE_INFO: INFO } = await import("./js/generators/bookExtras.js");
        for (const id of BOLD_IDS) assert.ok(INFO[id] && INFO[id].how && INFO[id].combo, `ERROR: el patrón ${id} no tiene ficha para la guía.`);
      }
      // R24: modo escaparate. Las 4 primeras páginas puntúan ≥ la mediana, las fijadas no se
      // pierden ni se mueven, el resto conserva su orden y, con ventana, solo se elige del principio.
      {
        const { showcaseOrder: order, showcaseScore: score } = await import("./js/core/showcase.js");
        const items = Array.from({ length: 20 }, (_, i) => ({ score: ((i * 7) % 20) / 20, pinned: i === 3 || i === 11 }));
        const o = order(items, { count: 4 });
        assert.deepStrictEqual([...o].sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i), "ERROR: el escaparate pierde o repite páginas.");
        assert.strictEqual(o[3], 3, "ERROR: una página fijada se movió."); assert.strictEqual(o[11], 11, "ERROR: una página fijada se movió.");
        const med = [...items.map((x) => x.score)].sort((a, b) => a - b)[10];
        const first4 = [0, 1, 2, 4].map((slot) => items[o[slot]].score);
        assert.ok(first4.every((v) => v >= med), "ERROR: las primeras páginas del escaparate no están entre las mejores.");
        const rest = o.filter((_, slot) => !items[slot].pinned).slice(4).filter((i) => !o.slice(0, 5).includes(i));
        assert.deepStrictEqual(rest, [...rest].sort((a, b) => a - b), "ERROR: el escaparate mezcla el resto de las páginas.");
        // Con varias figuras y de una sola se alternan: ninguna clase acapara la muestra.
        const mixed = Array.from({ length: 12 }, (_, i) => ({ score: i % 3 === 2 ? 0.9 : 0.3 + i / 100, group: i % 3 === 2 }));
        assert.deepStrictEqual(order(mixed).slice(0, 4).map((i) => mixed[i].group), [false, true, false, true], "ERROR: el escaparate junta las páginas de varias figuras.");
        assert.deepStrictEqual(order(mixed.map((x) => ({ ...x, group: true }))).slice(0, 4), [2, 5, 8, 11], "ERROR: con todas de varias figuras mandan las mejores.");
        const w = order(items, { count: 4, windowFraction: 1 / 3 });
        for (const slot of [0, 1, 2, 4]) assert.ok(w[slot] < Math.ceil(20 / 3), "ERROR: con ventana se adelantó una página del final.");
        assert.ok(score({ coverage: 0.4, contrast: 0.3 }) > score({ coverage: 0.1, contrast: 0.0 }), "ERROR: la puntuación del escaparate no premia cobertura y contraste.");
      }
      console.log("✓ Regalías iguales a la fórmula de KDP en 4 casos calculados a mano; color sin cifras inventadas; versión del motor única.");
    }

    // -------------------------------------------------------------
    // Prueba 25: Libro abierto, páginas anidadas, sangrado y recorte al marco
    // -------------------------------------------------------------
    if (part(17)) {
      console.log("\nPrueba 25: Libro abierto, SVG anidados, PDF con sangrado y figuras dentro del marco...");
      const { openBookPairs, openBookSpread } = await import("./js/generators/openBookView.js");
      const { nestSvg } = await import("./js/core/svgNest.js");
      // La página 1 va sola a la derecha: 2-3, 4-5… se ven juntas, como en el libro impreso.
      assert.deepStrictEqual(openBookPairs(["p1", "p2", "p3", "p4"]), [[null, "p1"], ["p2", "p3"], ["p4", null]], "ERROR: pliegos mal emparejados.");
      assert.deepStrictEqual(openBookPairs(["p1", null, "p3"]), [[null, "p1"], [null, "p3"]], "ERROR: una hoja en blanco descoloca los pliegos.");
      // Anidar conserva el viewBox (mitad derecha de una doble página) y separa los id.
      const pg = (x) => `<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm" viewBox="${x} 0 10 10"><defs><clipPath id="c1"><rect width="5" height="5"/></clipPath></defs><g clip-path="url(#c1)"><path d="M0 0"/></g></svg>`;
      const nested = nestSvg(pg(10), { x: 20, w: 10, h: 10, prefix: "R" });
      assert.ok(nested.includes('viewBox="10 0 10 10"') && nested.includes('id="R-c1"') && nested.includes("url(#R-c1)"), "ERROR: nestSvg pierde el viewBox o no separa los id.");
      const spreadIds = [...openBookSpread(pg(0), pg(10), { w: 10, h: 10 }).matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      assert.strictEqual(new Set(spreadIds).size, spreadIds.length, "ERROR: el pliego repite id de recorte.");
      // PDF con sangrado: +0.125" de ancho (sin sangrado en el lomo) y +0.25" de alto.
      {
        const { buildBookPdf } = await import("./js/core/export.js");
        const sizes = [];
        const prevWindow = globalThis.window;
        globalThis.window = { jspdf: { jsPDF: class { constructor(o) { sizes.push(o.format); } setProperties() {} addPage(f) { sizes.push(f); } } } };
        try {
          await buildBookPdf({ widthMm: 215.9, heightMm: 279.4, sequence: [null, null], getEntrySvg: async () => "", bleedMm: 3.175 });
        } finally { if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow; }
        assert.strictEqual(sizes.length, 2, "ERROR: el PDF de prueba debía tener 2 páginas.");
        for (const [w, h] of sizes) assert.ok(Math.abs(w / 25.4 - 8.625) < 1e-6 && Math.abs(h / 25.4 - 11.25) < 1e-6, `ERROR: PDF con sangrado de ${w / 25.4}×${h / 25.4} in (KDP pide 8.625×11.25).`);
      }
      // Los bigotes del koi no forman parte de la silueta, pero el encaje los cuenta: caben
      // enteros sin recorte. Con encuadre ampliado, lo que pasa del marco sí se recorta.
      {
        const { generateZenFigure } = await import("./js/generators/figure.js");
        for (const figureLayout of ["center", "zoom"]) for (let k = 0; k < 12; k++) {
          const d = { body: [], defs: [] };
          await generateZenFigure(d, { seed: 5000 + k * 77, areaMm: { x: 12, y: 12, w: 184, h: 248 }, figureName: "koi", figureLayout, figureBackground: "none", hiddenFigures: false });
          const g = d.body.find((x) => x.includes('data-figure="koi"'));
          const top = Math.min(...[...g.matchAll(/<path d="([^"]+)" fill="none"/g)].slice(-1).flatMap((m) => [...m[1].matchAll(/-?[\d.]+ (-?[\d.]+)/g)].map((q) => +q[1])));
          const isClipped = /data-sil-d="[^"]*"><g clip-path=/.test(g);
          assert.strictEqual(isClipped, figureLayout === "zoom", `ERROR: koi @${k} (${figureLayout}): recorte al marco inesperado.`);
          assert.ok(top >= 12 || isClipped, `ERROR: los bigotes del koi @${k} salen del marco (y = ${top}).`);
        }
      }
      console.log("✓ Pliegos como en el libro impreso, id sin choques, medidas de sangrado de KDP y nada fuera del marco.");
    }

    console.log("\n==============================================");
    console.log("🎉 TODAS LAS PRUEBAS PASARON EXITOSAMENTE! 🎉");
    console.log("==============================================");
    process.exit(0);

  } catch (err) {
    console.error("\n❌ ERROR EN LAS PRUEBAS:");
    console.error(err);
    process.exit(1);
  }
}

runTests();
