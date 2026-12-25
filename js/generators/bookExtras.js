// bookExtras.js
// Páginas y adornos de libro que no son diseños:
//   - guía de tangles paso a paso (cómo se dibuja cada tangle del libro),
//   - pasaporte de tangles (lista para marcar los que ya coloreaste/dibujaste),
//   - pie de página con nivel de dificultad y tiempo estimado.
// Todo devuelve SVG en texto (página completa o fragmento), en mm.
import { KIDS_LEVELS, KIDS_TANGLES, kidsName } from "../core/kidsTexts.js";
import { createRNG, hash } from "../core/prng.js";
import { GUIDE_TANGLES } from "./figure.js";
import { scaleStrokeForProfile } from "../core/thicknessProfiles.js";
import { textWidthMm, wrapText, fits } from "./frontMatter.js";
import { resolveTexts } from "../core/bookTexts.js";

const fmt = (n) => (Math.round(Number(n) * 100) / 100).toString();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FONT = `font-family="Helvetica, Arial, sans-serif"`;

// Nombre y cómo se dibuja, en una o dos frases (lo que leerá quien colorea).
export const TANGLE_INFO = {
  cestas: { name: "Cestas", level: 1, combo: "Junto a Anillos o Tipple: las rectas del tejido frente a círculos.", how: "Divide el espacio en cuadrados iguales. Rellena cada uno con 2 o 3 rayas paralelas, y alterna: horizontales en uno, verticales en el vecino." },
  abanicos: { name: "Abanicos", level: 2, combo: "Con Cestas o Chevrones: curvas suaves frente a rectas.", how: "Dibuja una fila de medios círculos tocándose por las puntas. Repite dentro de cada uno dos o tres arcos más pequeños. La fila siguiente va desplazada medio arco." },
  chevrones: { name: "Chevrones", level: 1, combo: "Al lado de Rombos o Marcos: el zigzag da ritmo a las formas cerradas.", how: "Traza una línea en zigzag y repítela en paralelo, a igual distancia. Entre cada par de líneas, dibuja circulitos." },
  rombos: { name: "Rombos", level: 2, combo: "Con Abanicos: ángulos frente a curvas.", how: "Dibuja una retícula de rombos. Dentro de cada uno, otro rombo a la mitad de tamaño y un punto en el centro." },
  hojas: { name: "Hojas", level: 2, combo: "Con Rosetas: un jardín de hojas y flores.", how: "Dibuja hojas en forma de almendra, con una línea central y dos pares de venas cortas. Colócalas en filas, cada una entre las dos de arriba." },
  rosetas: { name: "Rosetas", level: 3, combo: "Con Hojas o Anillos: flores entre redondeles.", how: "Dibuja un círculo pequeño y seis pétalos a su alrededor. Empaqueta las flores como un panal, sin dejar espacio entre ellas." },
  rayos: { name: "Soles", level: 2, combo: "Con Cestas o Marcos: círculos radiantes entre cuadrados.", how: "Dibuja un círculo con un círculo interior; entre ambos, ocho o diez radios. Pon un punto en el centro y empaqueta los soles como un panal." },
  peldanos: { name: "Peldaños", level: 1, combo: "Con Anillos: escalones rectos frente a círculos.", how: "Dibuja una escalera en diagonal de peldaños iguales. Repítela, paralela, hasta llenar el espacio." },
  escamas: { name: "Escamas en filas", level: 2, combo: "Con Cestas o Rosetas: el ritmo curvo de las escamas frente a las rectas.", how: "Dibuja filas de arcos, cada uno apoyado en el anterior, como escamas de pez, con un circulito dentro. La fila siguiente va desplazada media escama." },
  marcos: { name: "Marcos", level: 2, combo: "Con Chevrones: cuadros quietos junto a zigzags.", how: "Dibuja un cuadrado, dentro un rombo que toque sus lados por el medio, dentro otro cuadrado y un punto en el centro." },
  hollibaugh: { name: "Hollibaugh", level: 3, official: true, combo: "Rellena los huecos entre cintas con Tipple o Anillos: el contraste recto/curvo hace flotar las cintas.", how: "Dibuja cintas de dos líneas paralelas. Cada cinta nueva pasa por detrás: se interrumpe al llegar a las anteriores." },
  printemps: { name: "Printemps", level: 2, official: true, combo: "Ponlo junto a Static o Keeko: sus rectas calman el remolino de espirales.", how: "Traza una espiral pequeña y ciérrala con un círculo. Llena el espacio con rollos de distintos tamaños." },
  tipple: { name: "Tipple", level: 1, official: true, combo: "Es el comodín: llena huecos de Hollibaugh o separa dos tangles muy cargados.", how: "Burbujas de muchos tamaños, apretadas sin tocarse. Empieza por las grandes y rellena con las pequeñas." },
  purk: { name: "Anillos", level: 1, combo: "Al lado de Paradox o Cubos: círculos amplios frente a ángulos.", how: "Círculos con uno o dos anillos dentro (auras). Agrúpalos como piedras de río." },
  nzeppel: { name: "'Nzeppel", level: 2, official: true, combo: "Rompe su retícula con algo curvo, como Printemps o Crescent Moon.", how: "Imagina una cuadrícula en diagonal y dibuja en cada casilla una almohadilla de esquinas redondeadas." },
  bales: { name: "Bales", level: 3, official: true, combo: "Equilíbralo con Static o Keeko, que son lineales y rápidos.", how: "Sobre una cuadrícula, une cada par de puntos vecinos con una hoja (dos arcos). Alterna cuál pasa por encima." },
  cubine: { name: "Cubos", level: 2, combo: "Contrasta con Tipple o Anillos; evita ponerlo junto a Paradox: dos tangles angulosos compiten.", how: "Dibuja hexágonos en panal y une el centro de cada uno con tres vértices alternos: aparecen cubos." },
  paradox: { name: "Paradox", level: 3, official: true, combo: "Rodéalo de algo tranquilo, como Anillos o Escamas: Paradox ya atrae la mirada.", how: "En un cuadrado, traza una recta de un lado al siguiente, siempre en el mismo sentido y un poco más adentro. La espiral aparece sola." },
  beadlines: { name: "Perlas en ondas", level: 2, combo: "Junto a Cubos o Rombos en red: ondas frente a cuadrícula.", how: "Líneas onduladas paralelas; entre cada par, ensarta perlas alternando grandes y pequeñas." },
  keeko: { name: "Keeko", level: 1, official: true, combo: "Va bien al lado de Printemps o Tipple, que aportan curvas.", how: "Grupos de 3 o 4 líneas cortas. Alterna horizontal y vertical, como un tejido de cesta." },
  static: { name: "Static", level: 1, official: true, combo: "Úsalo como pausa entre tangles curvos como Cadent o Bales.", how: "Líneas en zigzag paralelas, todas con el mismo ritmo." },
  cadent: { name: "Cadent", level: 3, official: true, combo: "Contrasta con Static o Hollibaugh.", how: "Una retícula de perlas. Une cada perla con su vecina mediante una curva en S." },
  florz: { name: "Rombos en red", level: 2, combo: "Suaviza su cuadrícula con Perlas en ondas o Anillos al lado.", how: "Una cuadrícula de líneas con un pequeño rombo en cada cruce." },
  crescent: { name: "Crescent Moon", level: 1, official: true, combo: "Ideal en el borde de una sección; el centro, con Keeko o Rombos en red.", how: "Dibuja medias lunas en fila y una perla debajo de cada una. Repite la fila hasta llenar el espacio." },
  scallops: { name: "Escamas", level: 1, combo: "Junto a Paradox o Cubos; repítelo en dos secciones alejadas para dar unidad.", how: "Arcos en fila; cada fila se desplaza media escama, como tejas o escamas de pez." },
  // ---- 15 tangles originales (M11) ----
  ondas: { name: "Ondas", level: 1, combo: "Ideal en colas y zonas fluidas; combina con Escamas o Static para contraste.", how: "Líneas onduladas paralelas, todas con el mismo ritmo y amplitud. Como olas de agua en calma." },
  semillas: { name: "Semillas", level: 1, combo: "En panzas y zonas suaves; va bien junto a Anillos o Tipple.", how: "Formas almendradas (como ojos) en filas. Cada fila se desplaza media semilla." },
  telarana: { name: "Telaraña", level: 2, combo: "En caparazones y zonas geométricas; contrasta con Ondas o Corrientes.", how: "Polígonos concéntricos unidos por líneas radiales. Como una telaraña vista de frente." },
  ladrillos: { name: "Ladrillos", level: 1, combo: "En pieles y zonas texturizadas; combina con Static o Keeko.", how: "Rectángulos en filas, cada fila desplazada media unidad. Como una pared de ladrillos." },
  corrientes: { name: "Corrientes", level: 2, combo: "En colas y zonas de movimiento; va bien junto a Dunas u Ondas.", how: "Curvas en S fluidas paralelas, como ríos vistos desde arriba. Varía la amplitud para dar vida." },
  espinas: { name: "Espinas", level: 1, combo: "En alas y aletas; contrasta con Ladrillos o Static.", how: "Columnas de trazos inclinados, todos paralelos. En la columna de al lado, inclínalos al revés: aparece una espiga." },
  red: { name: "Red", level: 2, combo: "En caparazones y zonas geométricas; combina con Cubos o Paradox.", how: "Diagonales cruzadas formando rombos, con un nudo en cada cruce. Como una red de pesca." },
  gotas: { name: "Gotas", level: 1, combo: "En panzas y zonas suaves; va bien junto a Semillas o Anillos.", how: "Formas de gota en filas alternas, cada una con otra gota más pequeña dentro. Como lluvia." },
  lianas: { name: "Lianas", level: 2, combo: "En alas y zonas orgánicas; contrasta con Keeko o Escamas.", how: "Curvas verticales onduladas con pequeñas hojas. Como lianas colgantes en la selva." },
  nido: { name: "Nido", level: 3, combo: "En cabezas y zonas de detalle; combina con Hollibaugh o Bales.", how: "Bucles concéntricos irregulares, cada uno con pequeñas variaciones. Como un nido de pájaro visto desde arriba." },
  panal: { name: "Panal", level: 1, combo: "En caparazones y zonas geométricas; va bien junto a Cubos o Rombos en red.", how: "Hexágonos en panal de abeja, todos del mismo tamaño. Más simple que Cubos: sin las aristas internas." },
  rizos: { name: "Rizos", level: 2, combo: "En panzas y zonas suaves; contrasta con Static o Keeko.", how: "Círculos en filas, cada uno con una pequeña espiral dentro. Cambia el sentido de giro cuando quieras." },
  flechas: { name: "Flechas", level: 1, combo: "En alas y zonas direccionales; combina con Escamas o Espinas.", how: "Separa columnas con líneas rectas. Llena cada una con formas de V, una bajo otra, todas apuntando igual." },
  musgo: { name: "Musgo", level: 1, combo: "En pieles y zonas texturizadas; va bien junto a Keeko o Static.", how: "Dibuja un círculo pequeño y rodéalo de cinco o seis perlas unidas a él por líneas cortas. Como musgo visto de cerca." },
  dunas: { name: "Dunas", level: 2, combo: "En colas y zonas fluidas; contrasta con Ladrillos o Cubos.", how: "Capas curvas superpuestas con una línea de sombra paralela. Como dunas de arena al viento." },
};

const byId = new Map(GUIDE_TANGLES.map((t) => [t.id, t]));

// Niveles de la guía: 1 básico (una sola forma repetida), 2 intermedio (una
// retícula con una forma encima), 3 avanzado (cruces, tejidos o capas).
export const LEVEL_NAMES = ["", "Básico", "Intermedio", "Avanzado"];
const ORDER = Object.keys(TANGLE_INFO);
// De lo más simple a lo más complejo; dentro de un nivel, el orden de la ficha.
export const byComplexity = (ids) => [...new Set(ids)].filter((id) => TANGLE_INFO[id])
  .sort((a, b) => TANGLE_INFO[a].level - TANGLE_INFO[b].level || ORDER.indexOf(a) - ORDER.indexOf(b));

// Tres puntos de nivel (contorno; los alcanzados llevan un punto dentro).
function levelDots(x, y, level, r = 1.3, profileKey = "standard") {
  const sw = scaleStrokeForProfile(0.3, profileKey);
  let out = "";
  for (let i = 0; i < 3; i++) {
    const cx = x + i * (r * 3);
    out += `<circle cx="${fmt(cx)}" cy="${fmt(y)}" r="${r}" fill="none" stroke="#000" stroke-width="${sw}"/>`;
    if (i < level) out += `<circle cx="${fmt(cx)}" cy="${fmt(y)}" r="${fmt(r * 0.48)}" fill="#000"/>`;
  }
  return out;
}

// Tangles mencionados en una lista de SVG (atributo data-tangle), en orden de
// aparición y solo los que tienen ficha.
export function tanglesInSvgs(svgs) {
  const seen = new Set();
  for (const s of svgs) for (const m of String(s).matchAll(/data-tangle="([^"]+)"/g)) if (TANGLE_INFO[m[1]]) seen.add(m[1]);
  return [...seen];
}

// Capas del tangle en un cuadrado (semilla fija: la guía es estable).
function layersIn(id, box, gap, profileKey = "standard") {
  const t = byId.get(id);
  if (!t) return [];
  const sw = scaleStrokeForProfile(0.3, profileKey);
  try { return (t.fn(createRNG(hash(0x9a1de, id.length * 31 + id.charCodeAt(0))), box, { gap, stroke: sw, sketchy: 0 }) || []).filter((l) => l && l.d); } catch (e) { return []; }
}

// Centro de un trazo: media de sus puntos. En los arcos (A rx ry rot f f x y)
// solo cuenta el punto final; los radios y banderas falseaban el centro.
function pathCenter(p) {
  const toks = p.match(/[MLQCAZ]|-?[\d.]+(?:e-?\d+)?/g) || [];
  const arity = { M: 2, L: 2, Q: 4, C: 6, A: 7 };
  let cmd = null, buf = [], sx = 0, sy = 0, k = 0;
  const flush = () => {
    if (!cmd || !arity[cmd] || buf.length < arity[cmd]) return;
    const pts = cmd === "A" ? [buf[5], buf[6]] : buf;
    for (let i = 0; i + 1 < pts.length; i += 2) { sx += pts[i]; sy += pts[i + 1]; k++; }
    buf = [];
  };
  for (const t of toks) {
    if (/[A-Z]/.test(t)) { flush(); cmd = t; buf = []; continue; }
    buf.push(Number(t));
    if (cmd && arity[cmd] && buf.length === arity[cmd]) flush();
  }
  return k ? { x: sx / k, y: sy / k } : null;
}

// Paso `frac` (0..1) de la construcción: el tangle "crece" desde la esquina
// superior izquierda. En los de cintas (capas por pares) se revelan cintas.
function reveal(layers, box, frac) {
  if (frac >= 1) return layers;
  if (layers.length > 3) return layers.slice(0, Math.max(2, Math.round((layers.length / 2) * frac) * 2));
  // Avance en diagonal por el centro de cada trazo (no por su punto inicial: el
  // círculo de Printemps empieza en su borde y salía antes que su espiral). El
  // corte es por cantidad de trazos visibles, no por posición: con un umbral
  // fijo el «Paso 1» de Flechas o Lianas salía casi vacío.
  const split = layers.map((l) => l.d.split(/(?=M )/).filter((p) => p.trim()).map((p, i) => {
    const c = pathCenter(p) || { x: box.x0, y: box.y0 };
    const seen = c.x >= box.x0 && c.x <= box.x1 && c.y >= box.y0 && c.y <= box.y1;
    return { p, seen, k: c.x - box.x0 + (c.y - box.y0) + i * 1e-6 };
  }));
  const keys = split.flat().filter((q) => q.seen).map((q) => q.k).sort((p, q) => p - q);
  const cut = keys.length ? keys[Math.max(0, Math.min(keys.length - 1, Math.ceil(keys.length * frac) - 1))] : Infinity;
  return layers.map((l, j) => ({ ...l, d: split[j].filter((q) => q.k <= cut).map((q) => q.p).join(" ") })).filter((l) => l.d);
}

// Trazos visibles en el paso 1 y en el tangle terminado (para las pruebas).
export function revealCount(id, box = { x0: 0, y0: 0, x1: 24, y1: 24 }, gap = 1.9) {
  const full = layersIn(id, box, gap);
  const seen = (ls) => ls.reduce((n, l) => n + l.d.split(/(?=M )/).filter((p) => {
    const c = p.trim() && pathCenter(p);
    return c && c.x >= box.x0 && c.x <= box.x1 && c.y >= box.y0 && c.y <= box.y1;
  }).length, 0);
  return [seen(reveal(full, box, 0.3)), seen(full)];
}

const layerEls = (layers, sw) => layers.map((l) => (l.stroke === false
  ? `<path d="${l.d}" fill="${l.fill}" stroke="none"/>`
  : `<path d="${l.d}" fill="${l.fill || "none"}" stroke="#000" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`)).join("");

// Parte el texto midiendo en mm y, si no cabe en `maxLines`, reduce la letra:
// nada se sale de la hoja ni se corta a media frase.
function fitText(text, widthMm, size, maxLines = Infinity) {
  let fs = size, lines = wrapText(text, widthMm, fs);
  while (fs > 2.2 && (lines.length > maxLines || !fits(lines, widthMm, fs))) { fs -= 0.1; lines = wrapText(text, widthMm, fs); }
  return { lines, size: Number(fmt(fs)) };
}

const pageOpen = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/>`;

// Estrella de 4 puntas (contorno) que marca los tangles oficiales verificados.
function officialMark(x, y, r = 1.7, profileKey = "standard") {
  const sw = scaleStrokeForProfile(0.35, profileKey);
  const pts = [];
  for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 4, rr = k % 2 ? r * 0.38 : r; pts.push(`${fmt(x + Math.cos(a) * rr)} ${fmt(y + Math.sin(a) * rr)}`); }
  return `<path d="M ${pts.join(" L ")} Z" fill="none" stroke="#000" stroke-width="${sw}" stroke-linejoin="round"/>`;
}

// «Antes de empezar»: de dónde vienen los nombres, cómo leer los niveles y
// las reglas para combinar tangles.
export function guideIntroPage(ids, geo, opts = {}) {
  // En hojas pequeñas o cuadradas se reduce la letra hasta que todo quepa.
  let k = 1, page = introLayout(ids, geo, opts, k);
  while (page.bottom > geo.h - geo.m && k > 0.62) { k -= 0.02; page = introLayout(ids, geo, opts, k); }
  return page.svg;
}

function introLayout(ids, { w, h, m }, { lineThicknessProfile = "standard", texts = {} }, k) {
  const custom = resolveTexts(texts);
  if (custom.kids) return kidsIntroLayout({ w, h, m }, custom, k, lineThicknessProfile);
  const list = byComplexity(ids).filter((id) => byId.has(id));
  const off = list.filter((id) => TANGLE_INFO[id].official).map((id) => TANGLE_INFO[id].name);
  const out = [pageOpen(w, h)];
  let y = m + 9;
  const textW = w - 2 * m;
  const text = (x, t, size, extra = "") => out.push(`<text x="${fmt(x)}" y="${fmt(y)}" ${FONT} font-size="${fmt(size)}"${extra}>${esc(t)}</text>`);
  // Párrafo desde x = m + indent; deja `y` en la línea siguiente.
  const flow = (t, size, indent, leading) => { for (const ln of wrapText(t, textW - indent, size)) { text(m + indent, ln, size); y += leading; } };
  const title = (t) => { y += 4 * k; text(m, t, 6 * k, ' font-weight="bold"'); y += 8.5 * k; };
  const para = (t, size = 4.2) => { flow(t, size * k, 0, size * k * 1.45); y += 2.5 * k; };
  out.push(`<text x="${fmt(m)}" y="${fmt(y)}" ${FONT} font-size="8" font-weight="bold">Antes de empezar</text>`);
  y += 13 * k;
  title("¿De dónde vienen estos nombres?");
  custom.intro.split(/\n+/).forEach((p) => para(p));
  if (off.length) {
    out.push(officialMark(m + 1.7, y - 1.2, 1.7, lineThicknessProfile));
    flow("La estrella marca los tangles oficiales del método:", 4.2 * k, 5, 6 * k);
    para(off.join(" · "));
  }
  para("Los demás llevan nombres propios de este libro: son patrones de repetición sencillos, dibujados para esta colección.");
  para("Inspirado en el método Zentangle® de dibujo de patrones (zentangle.com). Zentangle® es una marca registrada de Zentangle, Inc.; este libro no es un producto oficial ni está afiliado a la empresa. Todas las ilustraciones son originales.", 3.6);
  title("Los niveles");
  [[1, "Básico: una sola forma repetida (burbujas, zigzag, líneas)."], [2, "Intermedio: una retícula con una forma encima."], [3, "Avanzado: cruces, tejidos o capas que pasan unas por detrás de otras."]].forEach(([lv, t]) => {
    out.push(levelDots(m + 1.3, y - 1.1, lv, 1.3, lineThicknessProfile));
    flow(t, 4.2 * k, 14, 5.6 * k);
    y += 1.9 * k;
  });
  y += 3 * k;
  title("Cómo combinar tangles");
  custom.tips.split(/\n+/).map((t) => t.trim()).filter(Boolean).forEach((t, i) => {
    text(m, `${i + 1}.`, 4.2 * k, ' font-weight="bold"');
    flow(t, 4.2 * k, 6, 6.1 * k);
    y += 2 * k;
  });
  para("Cada ficha de la guía trae una sugerencia de con qué combinarlo, y la última página («Combina») muestra cómo se reparten varios tangles en un mismo cuadro.", 4);
  out.push("</svg>");
  // `y` queda una línea por debajo del último texto.
  return { svg: out.join(""), bottom: y - 6 * k };
}

// La misma página para niños: saludo, consejos cortos y niveles, con letra grande.
function kidsIntroLayout({ w, h, m }, custom, k, profile) {
  const out = [pageOpen(w, h)], textW = w - 2 * m;
  let y = m + 11;
  const flow = (t, size, indent = 0) => { for (const ln of wrapText(t, textW - indent, size)) { out.push(`<text x="${fmt(m + indent)}" y="${fmt(y)}" ${FONT} font-size="${fmt(size)}">${esc(ln)}</text>`); y += size * 1.5; } };
  const title = (t, size) => { out.push(`<text x="${fmt(m)}" y="${fmt(y)}" ${FONT} font-size="${fmt(size)}" font-weight="bold">${esc(t)}</text>`); y += size * 1.7; };
  title("¡Vamos a pintar!", 10 * k);
  custom.intro.split(/\n+/).forEach((p) => { flow(p, 6 * k); y += 2 * k; });
  y += 9 * k;
  title("Consejos", 8 * k);
  custom.tips.split(/\n+/).map((t) => t.trim()).filter(Boolean).forEach((t, i) => {
    out.push(`<text x="${fmt(m)}" y="${fmt(y)}" ${FONT} font-size="${fmt(6 * k)}" font-weight="bold">${i + 1}.</text>`);
    flow(t, 6 * k, 10 * k); y += 3 * k;
  });
  y += 9 * k;
  title("Los niveles", 8 * k);
  KIDS_LEVELS.forEach((t, lv) => { if (!lv) return; out.push(levelDots(m + 2, y - 2 * k, lv, 2, profile)); flow(t, 6 * k, 19); y += 2 * k; });
  out.push("</svg>");
  return { svg: out.join(""), bottom: y - 9 * k };
}

// Páginas de la guía: 3 tangles por página; cada uno con su explicación,
// tres pasos, el tangle terminado y un recuadro vacío para practicar.
export function tangleGuidePages(ids, { w, h, m }, { lineThicknessProfile = "standard", texts = {} } = {}) {
  // Complejidad creciente: primero los básicos, al final los avanzados.
  const kids = !!texts.kids;
  const list = byComplexity(ids).filter((id) => byId.has(id));
  const per = 3, pages = [];
  for (let p = 0; p * per < list.length; p++) {
    const chunk = list.slice(p * per, p * per + per);
    const out = [pageOpen(w, h)];
    out.push(`<text x="${fmt(m)}" y="${fmt(m + 8)}" ${FONT} font-size="8" font-weight="bold">${kids ? "Aprende a dibujar" : "Guía de tangles"}${list.length > per ? ` (${p + 1}/${Math.ceil(list.length / per)})` : ""}</text>`);
    const lvls = [...new Set(chunk.map((id) => TANGLE_INFO[id].level))].map((l) => LEVEL_NAMES[l].toLowerCase());
    const sub = fitText(kids ? "Mira los pasos. Luego dibuja en el cuadro vacío." : `${p === 0 ? "De lo más simple a lo más complejo. " : ""}Nivel ${lvls.join(" y ")}: sigue los pasos y practica en el recuadro punteado.`, w - 2 * m, kids ? 4.2 : 3.6, 2);
    sub.lines.forEach((ln, i) => out.push(`<text x="${fmt(m)}" y="${fmt(m + 15 + i * 4.4)}" ${FONT} font-size="${sub.size}">${esc(ln)}</text>`));
    const head = 24 + (sub.lines.length - 1) * 4.4;
    const rowH = (h - 2 * m - head) / per;
    const gapX = 3.5;
    const sq = Math.min(rowH - 31, (w - 2 * m - 4 * gapX) / 5);
    chunk.forEach((id, k) => {
      const info = kids ? { ...TANGLE_INFO[id], name: kidsName(id, TANGLE_INFO[id].name), how: KIDS_TANGLES[id]?.[1] || TANGLE_INFO[id].how, official: false } : TANGLE_INFO[id];
      const y0 = m + head + k * rowH;
      out.push(`<text x="${fmt(m)}" y="${fmt(y0 + 5)}" ${FONT} font-size="5.2" font-weight="bold">${esc(info.name)}</text>`);
      if (info.official) out.push(officialMark(m + textWidthMm(info.name, 5.2) + 3.2, y0 + 3, 1.7, lineThicknessProfile));
      // Nivel a la derecha del renglón del nombre.
      out.push(levelDots(w - m - 30, y0 + 3.4, info.level, 1.3, lineThicknessProfile));
      out.push(`<text x="${fmt(w - m)}" y="${fmt(y0 + 4.6)}" ${FONT} font-size="3.4" text-anchor="end">${(kids ? KIDS_LEVELS : LEVEL_NAMES)[info.level]}</text>`);
      const how = fitText(info.how, w - 2 * m, kids ? 4.6 : 3.5, 2);
      how.lines.forEach((ln, i) => {
        out.push(`<text x="${fmt(m)}" y="${fmt(y0 + (kids ? 12.5 : 10.5) + i * (kids ? 6 : 4.4))}" ${FONT} font-size="${how.size}">${esc(ln)}</text>`);
      });
      // Con qué combinarlo (contraste recto/curvo, denso/abierto).
      const combo = kids ? { lines: [], size: 3.3 } : fitText(`Combina: ${info.combo}`, w - 2 * m, 3.3, 2);
      combo.lines.forEach((ln, i) => {
        out.push(`<text x="${fmt(m)}" y="${fmt(y0 + 19.6 + i * 3.8)}" ${FONT} font-size="${combo.size}" font-style="italic">${esc(ln)}</text>`);
      });
      const top = y0 + 25.5;
      const gap = Math.max(1.5, sq / 22);
      const box = { x0: 0, y0: 0, x1: sq, y1: sq };
      const full = layersIn(id, box, gap, lineThicknessProfile);
      ["1", "2", "3", "✓", ""].forEach((label, i) => {
        const x = m + i * (sq + gapX);
        const cid = `g_${p}_${k}_${i}`;
        const layers = i < 3 ? reveal(full, box, [0.3, 0.55, 0.8][i]) : i === 3 ? full : [];
        const layerSw = scaleStrokeForProfile(0.3, lineThicknessProfile);
        const boxSw = scaleStrokeForProfile(i === 4 ? 0.4 : 0.5, lineThicknessProfile);
        out.push(`<clipPath id="${cid}"><rect x="0" y="0" width="${fmt(sq)}" height="${fmt(sq)}"/></clipPath>`);
        out.push(`<g transform="translate(${fmt(x)} ${fmt(top)})"><g clip-path="url(#${cid})">${layerEls(layers, layerSw)}</g>`
          + `<rect x="0" y="0" width="${fmt(sq)}" height="${fmt(sq)}" fill="none" stroke="#000" stroke-width="${boxSw}"${i === 4 ? ' stroke-dasharray="1.6 1.2"' : ""}/></g>`);
        const cap = i < 3 ? `Paso ${label}` : i === 3 ? (kids ? "¡Listo!" : "Terminado") : kids ? "¡Ahora tú!" : "Tu práctica";
        out.push(`<text x="${fmt(x + sq / 2)}" y="${fmt(top + sq + 4.2)}" ${FONT} font-size="3.2" text-anchor="middle">${cap}</text>`);
      });
    });
    out.push("</svg>");
    pages.push(out.join(""));
  }
  const combo = combineGuidePage(list, { w, h, m }, { lineThicknessProfile, texts });
  if (combo) pages.push(combo);
  return [guideIntroPage(list, { w, h, m }, { lineThicknessProfile, texts }), ...pages];
}

// Nivel 4 · Combina: un cuadro dividido por strings en 2, 3 y 4 secciones,
// cada sección con un tangle (cada vez de un nivel más alto), y al lado el
// mismo cuadro con los strings y las secciones vacías para practicar.
export function combineGuidePage(ids, { w, h, m }, { lineThicknessProfile = "standard", texts = {} } = {}) {
  const kids = !!texts.kids;
  const list = byComplexity(ids).filter((id) => byId.has(id));
  if (list.length < 4) return null;
  const out = [pageOpen(w, h)];
  const heading = fitText(kids ? "Mezcla dibujitos" : "Guía de tangles · Combina", w - 2 * m - 30, 8, 1);
  out.push(`<text x="${fmt(m)}" y="${fmt(m + 8)}" ${FONT} font-size="${heading.size}" font-weight="bold">${esc(heading.lines[0])}</text>`);
  out.push(levelDots(w - m - 23, m + 6.5, 3, 1.3, lineThicknessProfile));
  out.push(`<text x="${fmt(w - m)}" y="${fmt(m + 7.7)}" ${FONT} font-size="3.4" text-anchor="end">${kids ? "¡Reto!" : "Nivel 4"}</text>`);
  const sub = fitText(kids ? "Cada parte tiene un dibujito distinto. ¡Llena tú el otro cuadro!" : "Un string divide el cuadro; cada sección lleva un tangle distinto. A la derecha, el mismo string para ti.", w - 2 * m, kids ? 4.2 : 3.6, 2);
  sub.lines.forEach((ln, i) => out.push(`<text x="${fmt(m)}" y="${fmt(m + 15 + i * 4.4)}" ${FONT} font-size="${sub.size}">${esc(ln)}</text>`));
  const head = 22 + (sub.lines.length - 1) * 4.4, rows = 3, rowH = (h - 2 * m - head) / rows;
  const sq = Math.min(rowH - 12, (w - 2 * m - 12) / 2);
  // Tangles por fila: del nivel más bajo al más alto disponible.
  const pickRow = (k, n) => {
    const maxLv = k + 1;
    const pool = list.filter((id) => TANGLE_INFO[id].level <= maxLv);
    const hardest = list.filter((id) => TANGLE_INFO[id].level === Math.min(3, maxLv));
    const res = [];
    if (hardest.length) res.push(hardest[k % hardest.length]);
    for (const id of pool) if (res.length < n && !res.includes(id)) res.push(id);
    for (const id of list) if (res.length < n && !res.includes(id)) res.push(id);
    return res.slice(0, n);
  };
  for (let k = 0; k < rows; k++) {
    const n = k + 2, y = m + head + k * rowH + 6;
    const tangles = pickRow(k, n);
    const label = fitText(`${n} ${kids ? "partes" : "secciones"} · ${tangles.map((id) => (kids ? kidsName(id, TANGLE_INFO[id].name) : TANGLE_INFO[id].name)).join(" + ")}`, w - 2 * m, 4, 1);
    out.push(`<text x="${fmt(m)}" y="${fmt(y - 1.5)}" ${FONT} font-size="${label.size}" font-weight="bold">${esc(label.lines[0])}</text>`);
    // Strings: n-1 curvas suaves de arriba abajo; sección j entre la curva j-1 y j.
    const xs = Array.from({ length: n - 1 }, (_, j) => sq * (j + 1) / n);
    const amp = sq / (n * 3.2), ph = k * 1.3;
    const curve = (j, t) => (j < 0 ? -2 : j >= n - 1 ? sq + 2 : xs[j] + amp * Math.sin(Math.PI * 1.6 * t + ph + j));
    const poly = (j) => {
      const L = [], R = [];
      for (let q = 0; q <= 24; q++) { const t = q / 24, yy = -2 + (sq + 4) * t; L.push(`${fmt(curve(j - 1, t))} ${fmt(yy)}`); R.push(`${fmt(curve(j, t))} ${fmt(yy)}`); }
      return `M ${L.join(" L ")} L ${R.reverse().join(" L ")} Z`;
    };
    const strings = xs.map((_, j) => {
      const pts = [];
      for (let q = 0; q <= 24; q++) { const t = q / 24; pts.push(`${fmt(curve(j, t))} ${fmt(sq * t)}`); }
      return `M ${pts.join(" L ")}`;
    }).join(" ");
    [0, 1].forEach((side) => {
      const x = m + side * (sq + 12);
      let inner = "";
      if (!side) tangles.forEach((id, j) => {
        const cid = `cb_${k}_${j}`;
        out.push(`<clipPath id="${cid}"><path d="${poly(j)}"/></clipPath>`);
        const gap = Math.max(1.5, sq / 26);
        inner += `<g clip-path="url(#${cid})">${layerEls(layersIn(id, { x0: 0, y0: 0, x1: sq, y1: sq }, gap, lineThicknessProfile), scaleStrokeForProfile(0.3, lineThicknessProfile))}</g>`;
      });
      const clipSq = `cbs_${k}_${side}`;
      out.push(`<clipPath id="${clipSq}"><rect width="${fmt(sq)}" height="${fmt(sq)}"/></clipPath>`);
      const stringSw = scaleStrokeForProfile(0.6, lineThicknessProfile);
      out.push(`<g transform="translate(${fmt(x)} ${fmt(y)})"><g clip-path="url(#${clipSq})">${inner}<path d="${strings}" fill="none" stroke="#000" stroke-width="${stringSw}" stroke-linecap="round"/></g>`
        + `<rect width="${fmt(sq)}" height="${fmt(sq)}" fill="none" stroke="#000" stroke-width="${stringSw}"${side ? ' stroke-dasharray="1.6 1.2"' : ""}/></g>`);
      out.push(`<text x="${fmt(x + sq / 2)}" y="${fmt(y + sq + 4.2)}" ${FONT} font-size="3.2" text-anchor="middle">${kids ? (side ? "¡Ahora tú!" : "Mira") : side ? "Tu práctica" : "Ejemplo"}</text>`);
    });
  }
  out.push("</svg>");
  return out.join("");
}

// Pasaporte: cada tangle con sus puntos de nivel, una muestra redonda y dos
// casillas. Siempre es una página: las columnas se eligen para que quepan.
export function tanglePassportPage(ids, { w, h, m }, { lineThicknessProfile = "standard", texts = {} } = {}) {
  const list = byComplexity(ids).filter((id) => byId.has(id));
  if (!list.length) return null;
  const kids = !!texts.kids;
  const out = [pageOpen(w, h)];
  const heading = fitText(kids ? "Mis dibujitos" : "Mi pasaporte de tangles", w - 2 * m, 8, 1);
  out.push(`<text x="${fmt(w / 2)}" y="${fmt(m + 9)}" ${FONT} font-size="${heading.size}" font-weight="bold" text-anchor="middle">${esc(heading.lines[0])}</text>`);
  const sub = fitText(resolveTexts(texts).passportNote, w - 2 * m, kids ? 4.2 : 3.6, 2);
  sub.lines.forEach((ln, i) => out.push(`<text x="${fmt(w / 2)}" y="${fmt(m + 16 + i * 4.4)}" ${FONT} font-size="${sub.size}" text-anchor="middle">${esc(ln)}</text>`));
  const top = m + 22 + (sub.lines.length - 1) * 4.4;
  const maxCols = Math.max(1, Math.floor((w - 2 * m) / 42));
  const rowsFor = (c) => Math.ceil(list.length / c);
  let cols = Math.min(maxCols, list.length > 8 ? 2 : 1);
  while (cols < maxCols && (h - top - m) / rowsFor(cols) < 13) cols++;
  const rows = rowsFor(cols), rowH = Math.min(30, (h - top - m) / rows), colW = (w - 2 * m) / cols;
  const r = Math.min(9, rowH * 0.42, colW * 0.09);
  const box = Math.min(4, rowH * 0.28);
  let labelSize = Math.min(3.3, rowH * 0.25);
  const dotR = Math.min(1.1, rowH * 0.08);
  const textX = 3 * dotR + 2 * r + 2.5, textW = colW - textX - 1.5;
  // Etiquetas cortas si las largas no caben en la columna.
  const labelW = (t) => box + 1 + textWidthMm(t, labelSize);
  const long = [kids ? "Lo pinté" : "Lo coloreé", "Lo dibujé"];
  const labels = long.reduce((a, t) => a + labelW(t), 2) <= textW ? long : ["Color", "Dibujo"];
  // La letra se reduce hasta que las dos casillas quepan en su columna.
  while (labelSize > 2.2 && labels.reduce((n, t) => n + labelW(t), 2) > textW) labelSize -= 0.1;
  const nameSize = Math.min(4.6, rowH * 0.32);
  const circleSw = scaleStrokeForProfile(0.5, lineThicknessProfile);
  const sampleSw = scaleStrokeForProfile(0.25, lineThicknessProfile);
  const checkboxSw = scaleStrokeForProfile(0.4, lineThicknessProfile);
  const dotSw = scaleStrokeForProfile(0.3, lineThicknessProfile);
  list.forEach((id, i) => {
    const x = m + Math.floor(i / rows) * colW, cy = top + (i % rows) * rowH + rowH / 2;
    const cid = `pp_${i}`;
    // Puntos de nivel en vertical, a la izquierda de la muestra (de abajo arriba).
    for (let k = 0; k < 3; k++) {
      const dy = cy + (1 - k) * dotR * 2.7;
      out.push(`<circle cx="${fmt(x + dotR)}" cy="${fmt(dy)}" r="${fmt(dotR)}" fill="none" stroke="#000" stroke-width="${dotSw}"/>`);
      if (k < TANGLE_INFO[id].level) out.push(`<circle cx="${fmt(x + dotR)}" cy="${fmt(dy)}" r="${fmt(dotR * 0.5)}" fill="#000"/>`);
    }
    out.push(`<clipPath id="${cid}"><circle cx="0" cy="0" r="${fmt(r)}"/></clipPath>`);
    out.push(`<g transform="translate(${fmt(x + 3 * dotR + r)} ${fmt(cy)})"><g clip-path="url(#${cid})">${layerEls(layersIn(id, { x0: -r, y0: -r, x1: r, y1: r }, Math.max(1.2, r / 9), lineThicknessProfile), sampleSw)}</g><circle r="${fmt(r)}" fill="none" stroke="#000" stroke-width="${circleSw}"/></g>`);
    const tx = x + textX;
    const name = fitText(kids ? kidsName(id, TANGLE_INFO[id].name) : TANGLE_INFO[id].name, textW, nameSize, 1);
    out.push(`<text x="${fmt(tx)}" y="${fmt(cy - rowH * 0.08)}" ${FONT} font-size="${name.size}" font-weight="bold">${esc(name.lines[0])}</text>`);
    let bx = tx;
    labels.forEach((lab) => {
      out.push(`<rect x="${fmt(bx)}" y="${fmt(cy + rowH * 0.08)}" width="${fmt(box)}" height="${fmt(box)}" fill="none" stroke="#000" stroke-width="${checkboxSw}"/>`);
      out.push(`<text x="${fmt(bx + box + 1)}" y="${fmt(cy + rowH * 0.08 + box * 0.85)}" ${FONT} font-size="${fmt(labelSize)}">${lab}</text>`);
      bx += labelW(lab) + 2;
    });
  });
  out.push("</svg>");
  return out.join("");
}

// Nivel 1-5 y minutos aproximados para una dificultad 0..1.
export function levelInfo(difficulty) {
  const d = Math.min(1, Math.max(0, Number(difficulty) || 0));
  const level = 1 + Math.min(4, Math.floor(d * 5));
  return { level, minutes: [25, 40, 55, 75, 95][level - 1] };
}

// Pie de página (dentro del margen inferior, a ≥ 6.35 mm del corte como pide
// KDP). Devuelve "" si el margen no deja sitio.
export function footerSvg({ w, h, m }, { text = "", level = 0, lineThicknessProfile = "standard" } = {}) {
  if (m < 10 || (!text && !level)) return "";
  // 5 mm bajo el área del dibujo, pero nunca a menos de 7.6 mm del borde: KDP
  // pide el contenido a ≥ 6.35 mm del corte y el texto baja ~1 mm de la línea base.
  const y = Math.min(h - m + 5, h - 7.6);
  const parts = [];
  let x = w / 2;
  if (level) {
    // Cinco puntos de nivel (contorno; el nivel alcanzado lleva un punto dentro).
    const dotSw = scaleStrokeForProfile(0.3, lineThicknessProfile);
    const dots = [];
    for (let i = 0; i < 5; i++) {
      const cx = w / 2 - 34 + i * 4;
      dots.push(`<circle cx="${fmt(cx)}" cy="${fmt(y - 1.1)}" r="1.3" fill="none" stroke="#000" stroke-width="${dotSw}"/>`);
      if (i < level) dots.push(`<circle cx="${fmt(cx)}" cy="${fmt(y - 1.1)}" r="0.6" fill="#000"/>`);
    }
    parts.push(...dots);
    x = w / 2 - 14;
  }
  parts.push(`<text x="${fmt(x)}" y="${fmt(y)}" ${FONT} font-size="3.2" text-anchor="${level ? "start" : "middle"}" fill="#000">${esc(text)}</text>`);
  return `<g data-footer="1">${parts.join("")}</g>`;
}

// Inserta un fragmento al final de un SVG de página.
export const appendToSvg = (svg, frag) => (frag ? svg.replace(/<\/svg>\s*$/, `${frag}</svg>`) : svg);

