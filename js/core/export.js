// js/core/export.js
import { collecting, collect } from "./collector.js";
import { saveBlob } from "./saveBlob.js";

export function downloadTextFile(filename, text, type = "image/svg+xml;charset=utf-8") {
  if (collecting()) { collect(filename, text); return; } // «Descargar todo»: va al ZIP
  saveBlob(new Blob([text], { type }), filename);
}

/**
 * Genera un DataURL de un PNG a partir de un SVG.
 */
export async function generatePngDataUrl(svgString, widthMm, heightMm) {
  const pixelRatio = 300 / 25.4; 
  const width = widthMm * pixelRatio;
  const height = heightMm * pixelRatio;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();

  return new Promise((resolve, reject) => {
    img.onload = () => {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      const out = canvas.toDataURL("image/png");
      canvas.width = 0; canvas.height = 0; // libera memoria (importante en libros de muchas páginas)
      resolve(out);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

// ---- PNG en escala de grises para el PDF ----
// Las páginas son línea negra sobre blanco: un PNG de 1 canal pesa ~1/3 del
// RGB que da canvas.toDataURL. Un libro de 828 páginas en RGB rondaba los
// 540 MB (límite de KDP: 650 MB). Filtro «Up» por fila (va bien con líneas)
// y compresión zlib nativa (CompressionStream). Sin ella, null.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (bytes) => { let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
// rgba: { data, width, height } (blanco de fondo, sin transparencia).
export async function encodeGrayPng({ data, width: w, height: h }) {
  if (typeof CompressionStream === "undefined") return null;
  const raw = new Uint8Array((w + 1) * h);
  let prev = new Uint8Array(w), cur = new Uint8Array(w);
  for (let y = 0; y < h; y++) {
    for (let x = 0, k = y * w * 4; x < w; x++, k += 4) cur[x] = (data[k] * 77 + data[k + 1] * 150 + data[k + 2] * 29) >> 8;
    const o = y * (w + 1);
    raw[o] = 2; // filtro Up
    for (let x = 0; x < w; x++) raw[o + 1 + x] = (cur[x] - prev[x]) & 0xff;
    [prev, cur] = [cur, prev];
  }
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 0; // 8 bits, gris
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk("IHDR", ihdr), pngChunk("IDAT", z), pngChunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let off = 0; for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

// Página para el PDF: PNG gris si el navegador puede; si no, el PNG RGB.
export async function pageImageForPdf(svgString, widthMm, heightMm) {
  const pixelRatio = 300 / 25.4;
  const width = Math.round(widthMm * pixelRatio), height = Math.round(heightMm * pixelRatio);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const url = URL.createObjectURL(new Blob([svgString], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const gray = await encodeGrayPng(ctx.getImageData(0, 0, width, height)).catch(() => null);
    return gray || canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0; canvas.height = 0;
  }
}

/**
 * Descarga el contenido SVG como PNG de alta resolución.
 */
export async function downloadPng(filename, svgString, widthMm, heightMm) {
  const dataUrl = await generatePngDataUrl(svgString, widthMm, heightMm);
  saveBlob(await (await fetch(dataUrl)).blob(), filename);
}

/**
 * Descarga el contenido SVG como PDF de alta resolución (KDP ready).
 */
export async function downloadPdf(filename, svgString, widthMm, heightMm) {
  if (typeof window === "undefined" || !window.jspdf || !window.jspdf.jsPDF) {
    throw new Error("La librería jsPDF no está cargada. Verifica que js/vendor/jspdf.umd.min.js existe.");
  }
  const { jsPDF } = window.jspdf;
  const orientation = widthMm > heightMm ? "l" : "p";
  const doc = new jsPDF({ orientation, unit: "mm", format: [widthMm, heightMm], putOnlyUsedFonts: true });

  const dataUrl = await pageImageForPdf(svgString, widthMm, heightMm);
  
  // Añadimos la imagen al PDF ocupando toda la página (con compresión rápida para reducir peso sin perder calidad)
  doc.addImage(dataUrl, "PNG", 0, 0, widthMm, heightMm, undefined, "FAST");
  doc.save(filename);
}

/**
 * Arma un PDF multipágina (un diseño por página, con hoja en blanco opcional
 * entre diseños, como piden los libros de colorear de una cara en KDP).
 * - getSvg(i): devuelve el SVG (string) del diseño i. Puede ser async.
 * - onProgress(i, count): se llama tras cada diseño.
 * - isCancelled(): si devuelve true se aborta y se retorna null.
 * El caller guarda el resultado con doc.save(nombre).
 */
// Con `sequence` (ver core/bookPlan.js) cada entrada es una página: null = en
// blanco; si no, getEntrySvg(entrada) da su SVG. Sin ella, el modo clásico.
// Con `bleedMm` > 0 el PDF lleva el tamaño que pide KDP con sangrado: 0.125" más
// de ancho (solo en el corte exterior: en el lomo no hay sangrado) y 0.125"
// arriba y abajo. 8.5×11 in → 8.625×11.25 in.
export async function buildBookPdf({ widthMm, heightMm, count, blankBetween = true, title = "Libro para colorear", getSvg, onProgress, isCancelled, sequence = null, getEntrySvg = null, bleedMm = 0 }) {
  if (typeof window === "undefined" || !window.jspdf || !window.jspdf.jsPDF) {
    throw new Error("La librería jsPDF no está cargada. Verifica que js/vendor/jspdf.umd.min.js existe y recarga.");
  }
  const { jsPDF } = window.jspdf;
  
  // Página derecha (índice par): el lomo está a la izquierda, sin sangrado.
  // Página izquierda: el corte exterior está a la izquierda.
  const xOf = (pageIndex) => (pageIndex % 2 === 0 ? 0 : bleedMm);
  const pdfWidth = widthMm + bleedMm;
  const pdfHeight = heightMm + 2 * bleedMm;
  
  // putOnlyUsedFonts: sin él jsPDF declara 14 fuentes sin incrustar, y el
  // control de KDP puede rechazar el interior por «fuentes no incrustadas».
  const doc = new jsPDF({ orientation: pdfWidth > pdfHeight ? "l" : "p", unit: "mm", format: [pdfWidth, pdfHeight], putOnlyUsedFonts: true });
  doc.setProperties({ title });

  const orient = pdfWidth > pdfHeight ? "l" : "p";
  if (sequence) {
    for (let i = 0; i < sequence.length; i++) {
      if (isCancelled && isCancelled()) return null;
      if (i > 0) doc.addPage([pdfWidth, pdfHeight], orient);
      const e = sequence[i];
      if (e) {
        const png = await pageImageForPdf(await getEntrySvg(e), widthMm, heightMm);
        doc.addImage(png, "PNG", xOf(i), bleedMm, widthMm, heightMm, undefined, "FAST");
      }
      if (onProgress) onProgress(i + 1, sequence.length);
      await new Promise((r) => setTimeout(r, 0));
    }
    return doc;
  }
  let first = true;
  for (let i = 0; i < count; i++) {
    if (isCancelled && isCancelled()) return null;
    const svg = await getSvg(i);
    const png = await pageImageForPdf(svg, widthMm, heightMm);
    if (!first) doc.addPage([pdfWidth, pdfHeight], pdfWidth > pdfHeight ? "l" : "p");
    first = false;
    doc.addImage(png, "PNG", xOf(blankBetween ? 0 : i), bleedMm, widthMm, heightMm, undefined, "FAST");
    // Diseño a la derecha (impar), blanco a la izquierda (par): evita que la tinta traspase al siguiente diseño.
    if (blankBetween) doc.addPage([pdfWidth, pdfHeight], pdfWidth > pdfHeight ? "l" : "p");
    if (onProgress) onProgress(i + 1, count);
    await new Promise((r) => setTimeout(r, 0)); // deja respirar a la UI
  }
  return doc;
}
