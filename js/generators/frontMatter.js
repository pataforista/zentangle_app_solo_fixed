// frontMatter.js
// Páginas preliminares del libro: portada, copyright, "este libro pertenece a"
// y página de prueba de color. Todas devuelven SVG en texto, en mm.
import { scaleStrokeForProfile } from "../core/thicknessProfiles.js";
import { resolveTexts } from "../core/bookTexts.js";

const fmt = (n) => (Math.round(Number(n) * 100) / 100).toString();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FONT = `font-family="Helvetica, Arial, sans-serif"`;

const pageOpen = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#fff"/>`;

// Página de título: título del libro centrado, autor opcional debajo.
// Diseño limpio y profesional, con buen uso del espacio vertical.
export function titlePage({ w, h, m }, { title = "Libro para colorear", author = "", lineThicknessProfile = "standard" } = {}) {
  const out = [pageOpen(w, h)];
  const sw = scaleStrokeForProfile(0.5, lineThicknessProfile);
  
  // Marco decorativo sutil (doble línea)
  const margin = Math.max(m, 15);
  out.push(`<rect x="${fmt(margin)}" y="${fmt(margin)}" width="${fmt(w - 2 * margin)}" height="${fmt(h - 2 * margin)}" fill="none" stroke="#000" stroke-width="${sw}"/>`);
  out.push(`<rect x="${fmt(margin + 2)}" y="${fmt(margin + 2)}" width="${fmt(w - 2 * margin - 4)}" height="${fmt(h - 2 * margin - 4)}" fill="none" stroke="#000" stroke-width="${scaleStrokeForProfile(0.25, lineThicknessProfile)}"/>`);
  
  // Título: la parte antes de «:» grande y el resto como subtítulo. Las líneas
  // se parten midiendo el ancho en mm (textWidthMm), no contando caracteres:
  // así ningún título se sale de la hoja.
  const availW = w - 2 * margin - 12;
  const [main, ...rest] = String(title).split(/:\s+/);
  const subtitle = rest.join(": ");
  let size = 10, mainLines = wrapText(main, availW, size);
  while ((mainLines.length > 3 || !fits(mainLines, availW, size)) && size > 5) { size -= 0.5; mainLines = wrapText(main, availW, size); }
  let subSize = Math.min(6, size * 0.6);
  let subLines = subtitle ? wrapText(subtitle, availW, subSize) : [];
  while (!fits(subLines, availW, subSize) && subSize > 3) { subSize -= 0.25; subLines = wrapText(subtitle, availW, subSize); }
  const lh = size * 1.25, slh = subSize * 1.35;
  const blockH = mainLines.length * lh + (subLines.length ? 4 + subLines.length * slh : 0) + (author ? 12 : 0);
  let y = h / 2 - blockH / 2 + size;
  mainLines.forEach((line) => {
    out.push(`<text x="${fmt(w / 2)}" y="${fmt(y)}" ${FONT} font-size="${size}" font-weight="bold" text-anchor="middle">${esc(line)}</text>`);
    y += lh;
  });
  if (subLines.length) {
    y += 4 - lh + slh;
    subLines.forEach((line) => {
      out.push(`<text x="${fmt(w / 2)}" y="${fmt(y)}" ${FONT} font-size="${fmt(subSize)}" text-anchor="middle">${esc(line)}</text>`);
      y += slh;
    });
  }
  if (author) {
    out.push(`<text x="${fmt(w / 2)}" y="${fmt(y + 8)}" ${FONT} font-size="5" text-anchor="middle">${esc(author)}</text>`);
  }
  
  out.push("</svg>");
  return out.join("");
}

// Página de derechos (créditos): título, titular, derechos, contacto y la
// atribución de la marca. Se apoya en el margen inferior, así que los textos
// largos crecen hacia arriba sin salirse de la hoja.
export function copyrightPage({ w, h, m }, { title = "Libro para colorear", author = "", texts = {}, lineThicknessProfile = "standard" } = {}) {
  const t = resolveTexts(texts);
  const year = t.year || new Date().getFullYear();
  const maxW = w - 2 * m - 6;
  // [texto, tamaño, hueco antes, cursiva]
  const blocks = [
    [title, 4, 0],
    [`© ${year} ${t.publisher || author}`.trim(), 3.5, 1],
    ...(author && t.publisher && t.publisher !== author ? [[`Autoría: ${author}`, 3.2, 0]] : []),
    ...t.rights.split(/\n+/).map((p, i) => [p, 3, i ? 0.5 : 3]),
    ...[t.email && `Contacto: ${t.email}`, t.web].filter(Boolean).map((p, i) => [p, 3.2, i ? 0 : 3]),
    ["Inspirado en el método Zentangle® de dibujo de patrones.", 2.8, 4, true],
    ["Zentangle® es una marca registrada de Zentangle, Inc.", 2.8, 0, true],
    ["Este libro no es un producto oficial ni está afiliado a la empresa.", 2.8, 0, true],
  ];
  const lines = [];
  for (const [text, size, gap, italic] of blocks) {
    let fs = size, parts = wrapText(text, maxW, fs);
    while (!fits(parts, maxW, fs) && fs > 2) { fs -= 0.2; parts = wrapText(text, maxW, fs); }
    parts.forEach((line, i) => lines.push({ line, size: fs, italic, step: size * 1.4 + (i ? 0 : gap) }));
  }
  const total = lines.reduce((n, l) => n + l.step, 0);
  // Con textos enormes se aprieta el interlineado antes que salirse por arriba.
  const k = Math.min(1, (h - 2 * m) / total);
  let y = h - m - total * k;
  const out = [pageOpen(w, h)];
  for (const l of lines) {
    y += l.step * k;
    out.push(`<text x="${fmt(w / 2)}" y="${fmt(y)}" ${FONT} font-size="${fmt(l.size * k)}" text-anchor="middle"${l.italic ? ' font-style="italic"' : ""}>${esc(l.line)}</text>`);
  }
  out.push("</svg>");
  return out.join("");
}

// Página "Este libro pertenece a": línea para el nombre y, si la hay, una
// dedicatoria o mensaje debajo.
export function belongsToPage({ w, h, m }, { texts = {}, lineThicknessProfile = "standard" } = {}) {
  const t = resolveTexts(texts);
  const out = [pageOpen(w, h)];
  const sw = scaleStrokeForProfile(0.6, lineThicknessProfile);
  const maxW = w - 2 * m - 10;

  // Título centrado en el tercio superior (crece hacia arriba si ocupa más).
  const head = wrapText(t.belongs, maxW, 7);
  const titleY = h / 3;
  head.forEach((line, i) => out.push(`<text x="${fmt(w / 2)}" y="${fmt(titleY - (head.length - 1 - i) * 9)}" ${FONT} font-size="7" font-weight="bold" text-anchor="middle">${esc(line)}</text>`));

  // Línea para escribir el nombre (con círculos en los extremos).
  const lineY = titleY + 20;
  const lineX1 = m + 20;
  const lineX2 = w - m - 20;
  const dotR = 1.5;
  out.push(`<circle cx="${fmt(lineX1)}" cy="${fmt(lineY)}" r="${dotR}" fill="#000"/>`);
  out.push(`<line x1="${fmt(lineX1)}" y1="${fmt(lineY)}" x2="${fmt(lineX2)}" y2="${fmt(lineY)}" stroke="#000" stroke-width="${sw}" stroke-linecap="round"/>`);
  out.push(`<circle cx="${fmt(lineX2)}" cy="${fmt(lineY)}" r="${dotR}" fill="#000"/>`);

  if (t.dedication) {
    let y = lineY + 24;
    for (const par of t.dedication.split(/\n+/)) {
      for (const line of wrapText(par, maxW, 4.5)) {
        if (y <= h - m) out.push(`<text x="${fmt(w / 2)}" y="${fmt(y)}" ${FONT} font-size="4.5" font-style="italic" text-anchor="middle">${esc(line)}</text>`);
        y += 6.5;
      }
      y += 2;
    }
  }

  out.push("</svg>");
  return out.join("");
}

// Página de prueba de color: pequeño diseño para verificar calidad de impresión
// antes de empezar el libro. Incluye líneas de diferentes grosores y formas simples.
export function colorTestPage({ w, h, m }, { lineThicknessProfile = "standard" } = {}) {
  const out = [pageOpen(w, h)];
  
  // Título
  out.push(`<text x="${fmt(w / 2)}" y="${fmt(m + 10)}" ${FONT} font-size="6" font-weight="bold" text-anchor="middle">Página de prueba</text>`);
  out.push(`<text x="${fmt(w / 2)}" y="${fmt(m + 17)}" ${FONT} font-size="3.5" text-anchor="middle">Verifica la calidad de impresión antes de continuar</text>`);
  
  const testAreaTop = m + 25;
  const testAreaHeight = h - testAreaTop - m;
  const testAreaWidth = w - 2 * m;
  
  // Sección 1: Líneas de diferentes grosores
  const section1Y = testAreaTop;
  out.push(`<text x="${fmt(m)}" y="${fmt(section1Y + 5)}" ${FONT} font-size="3.5" font-weight="bold">Líneas de grosor variable:</text>`);
  
  const lineStartX = m + 5;
  // Hueco de 18 mm para la etiqueta («0.8 mm») antes de la columna de formas.
  const lineEndX = m + testAreaWidth / 2 - 18;
  const lineSpacing = 8;
  let y = section1Y + 12;
  
  // Líneas de fino a grueso
  [0.2, 0.4, 0.6, 0.8, 1.0].forEach((thickness, i) => {
    const sw = scaleStrokeForProfile(thickness, lineThicknessProfile);
    out.push(`<line x1="${fmt(lineStartX)}" y1="${fmt(y)}" x2="${fmt(lineEndX)}" y2="${fmt(y)}" stroke="#000" stroke-width="${sw}" stroke-linecap="round"/>`);
    out.push(`<text x="${fmt(lineEndX + 3)}" y="${fmt(y + 1)}" ${FONT} font-size="2.5">${thickness} mm</text>`);
    y += lineSpacing;
  });
  
  // Sección 2: Formas simples para probar curvas y esquinas
  const section2X = m + testAreaWidth / 2 + 5;
  const section2Y = testAreaTop;
  out.push(`<text x="${fmt(section2X)}" y="${fmt(section2Y + 5)}" ${FONT} font-size="3.5" font-weight="bold">Formas de prueba:</text>`);
  
  const shapeSw = scaleStrokeForProfile(0.5, lineThicknessProfile);
  // Círculo + cuadrado ocupan 4,5 veces el radio: en 6×9 se encogen.
  const shapeRoom = w - m - section2X;
  const shapeSize = Math.min(15, shapeRoom / 4.5);
  const shapeY = section2Y + 12;
  
  // Círculo
  out.push(`<circle cx="${fmt(section2X + shapeSize)}" cy="${fmt(shapeY + shapeSize)}" r="${fmt(shapeSize)}" fill="none" stroke="#000" stroke-width="${shapeSw}"/>`);
  
  // Cuadrado
  out.push(`<rect x="${fmt(section2X + shapeSize * 2.5)}" y="${fmt(shapeY)}" width="${fmt(shapeSize * 2)}" height="${fmt(shapeSize * 2)}" fill="none" stroke="#000" stroke-width="${shapeSw}"/>`);
  
  // Curva suave
  const curveX = section2X;
  const curveY = shapeY + shapeSize * 2.5;
  const curveW = Math.min(80, shapeRoom);
  out.push(`<path d="M ${fmt(curveX)} ${fmt(curveY)} Q ${fmt(curveX + curveW / 4)} ${fmt(curveY - 10)}, ${fmt(curveX + curveW / 2)} ${fmt(curveY)} T ${fmt(curveX + curveW)} ${fmt(curveY)}" fill="none" stroke="#000" stroke-width="${shapeSw}" stroke-linecap="round"/>`);
  
  // Sección 3: Patrón repetido simple (para probar consistencia)
  const section3Y = Math.max(y, curveY + 15);
  out.push(`<text x="${fmt(m)}" y="${fmt(section3Y + 5)}" ${FONT} font-size="3.5" font-weight="bold">Patrón repetido:</text>`);
  
  const patternY = section3Y + 12;
  const patternSw = scaleStrokeForProfile(0.4, lineThicknessProfile);
  const patternSpacing = 12;
  
  for (let i = 0; i < 5; i++) {
    const px = m + 5 + i * patternSpacing;
    // Pequeño motivo repetido (onda simple)
    out.push(`<path d="M ${px} ${patternY} Q ${px + 3} ${patternY - 4}, ${px + 6} ${patternY} T ${px + 12} ${patternY}" fill="none" stroke="#000" stroke-width="${patternSw}" stroke-linecap="round"/>`);
  }
  
  // Nota al pie
  out.push(`<text x="${fmt(w / 2)}" y="${fmt(h - m - 5)}" ${FONT} font-size="3" text-anchor="middle" font-style="italic">Si las líneas y formas se ven claras, tu impresión es correcta.</text>`);
  
  out.push("</svg>");
  return out.join("");
}

// Genera todas las páginas de front matter en orden:
// [portada, copyright, pertenece a, prueba de color]
// Todas son páginas simples (no dobles) y ocupan una cara cada una.
export function generateFrontMatter(geo, opts = {}) {
  return [
    titlePage(geo, opts),
    copyrightPage(geo, opts),
    belongsToPage(geo, opts),
    colorTestPage(geo, opts),
  ];
}

// Ancho aproximado de un texto en mm con letra de `size` mm (negrita, prudente:
// mayúsculas y «m/w» anchas, «i/l/.» estrechas). Sirve para partir líneas sin
// que ningún título se salga de la hoja.
export function textWidthMm(text, size) {
  let em = 0;
  for (const ch of String(text)) {
    if (/[mwMW@]/.test(ch)) em += 0.95;
    else if (/[A-ZÁÉÍÓÚÑÜ0-9]/.test(ch)) em += 0.78;
    else if (/[ijlI.,:;'!|]/.test(ch)) em += 0.34;
    else if (ch === " ") em += 0.32;
    else em += 0.64;
  }
  return em * size;
}

// Parte `text` en líneas de como mucho `maxWidthMm` (una palabra más larga que
// la línea queda sola; quien llama reduce la letra si hace falta).
export function wrapText(text, maxWidthMm, size) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidthMm(next, size) > maxWidthMm) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}
export const fits = (lines, maxWidthMm, size) => lines.every((l) => textWidthMm(l, size) <= maxWidthMm);
