// photoPage.js
// Página de colorear a partir de una foto: líneas vectoriales negras encima y
// un tangle en cada zona de sombra. Con simetría, la mitad de una porción se
// repite girada y en espejo (caleidoscopio), así las uniones casan siempre.
import { photoToLineArt } from "../core/lineArt.js";
import { createRNG, hash } from "../core/prng.js";
import { GUIDE_TANGLES } from "./figure.js";
import { sweepCrumbs } from "./crumbs.js";
import { scaleStrokeForProfile } from "../core/thicknessProfiles.js";

const f = (v) => (Math.round(v * 1000) / 1000).toString();
// Patrones que se leen bien recortados por cualquier forma: tupidos para lo
// oscuro, abiertos para la media sombra.
const DENSE = ["espinas", "telarana", "cestas", "scallops", "escamas", "rombos", "cubine", "ladrillos", "rizos", "abanicos", "marcos", "gotas", "red"];
const AIRY = ["corrientes", "panal", "tipple", "bales", "purk", "dunas", "printemps", "nzeppel", "chevrones", "beadlines"];

export async function drawPhotoPage(doc, image, { area, seed = 1, detail = 0.55, shade = 0.5, slices = 1, zoom = 1, keepSkin = true, offset = { x: 0, y: 0 }, gap = 1.7, profile = "standard", rasterize = null } = {}) {
  const rng = createRNG(hash(seed, 0xf070)), { width: w, height: h } = image, sym = slices >= 2;
  // Sin simetría la imagen entra entera; con ella, llena la página.
  const k = (sym ? Math.max(area.w / w, area.h / h) : Math.min(area.w / w, area.h / h)) * zoom;
  // Línea de ~0.5 mm en el papel con cualquier zoom.
  const art = photoToLineArt(image, { detail, shade, keepSkin, rng, lineSigma: Math.min(2.2, Math.max(0.8, 0.3 / k)) });
  const cx = area.x + area.w / 2, cy = area.y + area.h / 2, X = cx + offset.x - (w * k) / 2, Y = cy + offset.y - (h * k) / 2;
  const id = `ph${hash(seed, 0x1d).toString(36)}`, thin = scaleStrokeForProfile(0.3, profile), edge = scaleStrokeForProfile(0.45, profile);
  const byId = new Map(GUIDE_TANGLES.map((t) => [t.id, t]));
  const deck = [DENSE, AIRY].map((ids) => { const a = ids.filter((t) => byId.has(t)); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; });
  const dealt = [0, 0], src = [], used = new Set();
  const tf = `translate(${f(X)} ${f(Y)}) scale(${f(k)})`;
  doc.defs.push(`<clipPath id="${id}a"><rect x="${f(area.x)}" y="${f(area.y)}" width="${f(area.w)}" height="${f(area.h)}"/></clipPath>`);
  art.zones.forEach((z, i) => {
    // Tono 1: sombra densa. Tono 0: media sombra, patrón abierto.
    const dark = z.tone === 1, ids = deck[dark ? 0 : 1], t = byId.get(ids[dealt[dark ? 0 : 1]++ % ids.length]);
    const box = { x0: X + z.box.x0 * k - 2, y0: Y + z.box.y0 * k - 2, x1: X + z.box.x1 * k + 2, y1: Y + z.box.y1 * k + 2 };
    // Fuera de la página no se dibuja.
    box.x0 = Math.max(box.x0, area.x - 2); box.y0 = Math.max(box.y0, area.y - 2); box.x1 = Math.min(box.x1, area.x + area.w + 2); box.y1 = Math.min(box.y1, area.y + area.h + 2);
    if (box.x1 - box.x0 < 4 || box.y1 - box.y0 < 4) return;
    const layers = t.fn(createRNG(hash(seed, 900 + i)), box, { gap: gap * (dark ? 1 : 1.55), stroke: thin, sketchy: 0.03 }) || [];
    used.add(t.id);
    doc.defs.push(`<clipPath id="${id}z${i}"><path transform="${tf}" d="${z.d}" clip-rule="evenodd"/></clipPath>`);
    src.push(`<g data-tangle="${t.id}" clip-path="url(#${id}z${i})">${layers.filter((l) => l?.d).map((l) => `<path d="${l.d}" fill="${l.fill || "none"}" stroke="#000" stroke-width="${f(l.sw || thin)}" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</g>`);
    src.push(`<path transform="${tf}" d="${z.d}" fill="none" stroke="#000" stroke-width="${f(edge / k)}" stroke-linejoin="round"/>`);
  });
  // Halo blanco y línea negra: el contorno siempre se separa del patrón.
  const pen = scaleStrokeForProfile(0.62, profile);
  if (art.strokes) {
    src.push(`<path transform="${tf}" d="${art.strokes}" fill="none" stroke="#fff" stroke-width="${f((pen + gap * 0.9) / k)}" stroke-linejoin="round" stroke-linecap="round"/>`);
    src.push(`<path data-photo-lines="1" transform="${tf}" d="${art.strokes}" fill="none" stroke="#000" stroke-width="${f(pen / k)}" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  if (art.lines) {
    src.push(`<path transform="${tf}" d="${art.lines}" fill="#fff" fill-rule="nonzero" stroke="#fff" stroke-width="${f((2 * gap * 0.45) / k)}" stroke-linejoin="round"/>`);
    src.push(`<path data-photo-lines="1" transform="${tf}" d="${art.lines}" fill="#000" fill-rule="evenodd" stroke="none"/>`);
  }
  // Borde de la imagen: cierra las zonas que llegan hasta él.
  if (!sym) src.push(`<rect x="${f(Math.max(X, area.x) + 0.2)}" y="${f(Math.max(Y, area.y) + 0.2)}" width="${f(Math.min(X + w * k, area.x + area.w) - Math.max(X, area.x) - 0.4)}" height="${f(Math.min(Y + h * k, area.y + area.h) - Math.max(Y, area.y) - 0.4)}" fill="none" stroke="#000" stroke-width="${f(scaleStrokeForProfile(0.6, profile))}"/>`);
  if (!sym) doc.body.push(`<g clip-path="url(#${id}a)">${src.join("")}</g>`);
  else {
    const n = Math.max(4, Math.round(slices / 2) * 2), a = (Math.PI * 2) / n, R = Math.hypot(area.w, area.h);
    // Cuña apuntando arriba, un pelo más ancha para que no asome una junta.
    const p = (t) => `${f(cx + Math.sin(t) * R)} ${f(cy - Math.cos(t) * R)}`;
    doc.defs.push(`<clipPath id="${id}w"><path d="M${f(cx)} ${f(cy)}L${p(-a / 2 - 0.002)}L${p(0)}L${p(a / 2 + 0.002)}Z"/></clipPath>`);
    doc.defs.push(`<g id="${id}s"><g clip-path="url(#${id}w)">${src.join("")}</g></g>`);
    const uses = Array.from({ length: n }, (_, i) => `<use href="#${id}s" transform="rotate(${f((i * 360) / n)} ${f(cx)} ${f(cy)})${i & 1 ? ` translate(${f(2 * cx)} 0) scale(-1 1)` : ""}"/>`);
    doc.body.push(`<g clip-path="url(#${id}a)">${uses.join("")}</g>`);
  }
  if (rasterize) await sweepCrumbs(doc, { areaMm: area, rasterize, maxMm: 3 });
  return { empty: !art.lines && !art.strokes, zones: art.zones.length, tangles: [...used], lines: art.lines.length + art.strokes.length };
}
