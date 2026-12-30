// Miniaturas de «¿Qué libro quieres hacer?» (assets/recipes/<id>.webp).
// Se guardan hechas: generarlas al abrir la app retrasaba la vista previa.
//
// Uso:  node _samples/recipeThumbs.mjs          (tras cambiar un estilo o un tipo de libro)
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpRaster } from "./raster.mjs";
import { chromium } from "playwright";
import { generateZentangle } from "../js/generators/zentangle.generator.js";
import { createSvgDoc } from "../js/core/svgDoc.js";
import { renderSvgToString } from "../js/core/svgRender.js";
import { BOOK_RECIPES } from "../js/core/bookRecipes.js";

const OUT = new URL("../assets/recipes/", import.meta.url);
const W = 215.9, H = 279.4, M = 9, PX = 260;
// Estilo, figura y semilla de cada tarjeta: las que mejor enseñan el tipo de libro.
const PICK = {
  adult: { figureName: "koi", seed: 21 }, mix: { style: "zen_star", seed: 5 }, glass: { figureName: "butterfly", seed: 4 },
  dino: { figureName: "trex", seed: 12 }, origami: { figureName: "stegosaurus", seed: 9 }, bio: { figureName: "brain", seed: 6 },
  cryptids: { figureName: "bigfoot", seed: 3 }, flow: { seed: 8 }, kids: { figureName: "cat", seed: 7 },
  tarot: { figureName: "tarot00", seed: 7 }, tarot_dark: { figureName: "tarotx08", seed: 7 }, arts: { figureName: "art13", seed: 7 }, wonders: { figureName: "wonder13", seed: 7 }, cats: { figureName: "cupcat", seed: 5 }, ocean: { figureName: "turtle", seed: 6 }, birds: { figureName: "toucan", seed: 8 }, christmas: { figureName: "snowman", seed: 2 }, insects: { figureName: "ladybug", seed: 5 }, mosaic: { figureName: "wolf", seed: 11 }, silhouettes: { figureName: "wolf_sil", seed: 11 },
};

mkdirSync(OUT, { recursive: true });
console.warn = () => {};
const browser = await chromium.launch(process.env.PW_EXEC ? { executablePath: process.env.PW_EXEC } : {});
const page = await browser.newPage();
for (const r of BOOK_RECIPES) {
  const { style = r.style, seed = 1, figureName } = PICK[r.id] || {};
  const doc = createSvgDoc({ wMm: W, hMm: H, meta: { seed, generator: "patrones" } });
  await generateZentangle(doc, { seed, rasterize: tmpRaster, presetName: style, areaMm: { x: M, y: M, w: W - 2 * M, h: H - 2 * M },
    overrides: { seed, ...(figureName ? { figureName, figureLayout: "center", hiddenFigures: false } : {}) } });
  const b64 = await page.evaluate(async ({ svg, w, h }) => {
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/webp", 0.72).split(",")[1];
  }, { svg: renderSvgToString(doc), w: PX, h: Math.round((PX * H) / W) });
  const buf = Buffer.from(b64, "base64");
  writeFileSync(new URL(`${r.id}.webp`, OUT), buf);
  console.log(`${r.id}.webp  ${(buf.length / 1024).toFixed(1)} KB`);
}
await browser.close();
