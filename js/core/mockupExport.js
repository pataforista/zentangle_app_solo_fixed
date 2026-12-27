import { saveBlob } from "./saveBlob.js";
import { SimpleZip } from "./zip.js";
import { levelSpan } from "./bookPlan.js";
import { nestSvg } from "./svgNest.js";
import { wrapText } from "../generators/frontMatter.js";

const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// mockupExport.js
// Helper para exportar páginas como imágenes de alta resolución para mockups.
// Útil para crear contenido A+ de Amazon y mockups en Canva.

// ===================== CONFIGURACIÓN =====================

// Resoluciones recomendadas para diferentes usos
export const MOCKUP_RESOLUTIONS = {
  // Para Amazon A+ Content (módulos de imagen)
  aplus: { width: 970, height: 600, dpi: 72, label: "A+ Content (970×600)" },
  // Para mockups de portada (alta resolución)
  cover: { width: 3000, height: 3900, dpi: 300, label: "Portada HD (3000×3900)" },
  // Para redes sociales (Instagram, Facebook)
  social: { width: 1080, height: 1080, dpi: 72, label: "Social Media (1080×1080)" },
  // Para impresión de muestra (calidad fotográfica)
  print: { width: 2550, height: 3300, dpi: 300, label: "Impresión (2550×3300)" },
  // Personalizado
  custom: null,
};

// ===================== EXPORTACIÓN DE PÁGINAS =====================

/**
 * Exporta una página SVG como PNG de alta resolución.
 * @param {string} svg - SVG de la página
 * @param {Object} opts - Opciones de exportación
 * @param {number} opts.width - Ancho en píxeles
 * @param {number} opts.height - Alto en píxeles
 * @param {string} opts.format - Formato: "png" | "jpeg"
 * @param {number} opts.quality - Calidad (0-1) para JPEG
 * @returns {Promise<Blob>} Blob de la imagen
 */
export async function exportPageAsImage(svg, opts = {}) {
  const {
    width = 1200,
    height = 1554,
    format = "png",
    quality = 0.95,
    backgroundColor = "#ffffff",
  } = opts;

  // Crear canvas
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // Fondo blanco
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, width, height);

  // Cargar SVG como imagen
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("No se pudo cargar el SVG"));
      img.src = url;
    });

    // Dibujar la imagen en el canvas manteniendo aspect ratio
    const imgAspect = img.width / img.height;
    const canvasAspect = width / height;

    let drawWidth, drawHeight, offsetX, offsetY;

    if (imgAspect > canvasAspect) {
      // La imagen es más ancha que el canvas
      drawWidth = width;
      drawHeight = width / imgAspect;
      offsetX = 0;
      offsetY = (height - drawHeight) / 2;
    } else {
      // La imagen es más alta que el canvas
      drawHeight = height;
      drawWidth = height * imgAspect;
      offsetX = (width - drawWidth) / 2;
      offsetY = 0;
    }

    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);

    // Convertir a blob
    const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, mimeType, quality);
    });

    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Exporta múltiples páginas como imágenes.
 * @param {Array<string>} svgs - Array de SVGs
 * @param {Object} opts - Opciones de exportación
 * @param {Function} onProgress - Callback de progreso
 * @returns {Promise<Array<Blob>>} Array de blobs
 */
export async function exportMultiplePages(svgs, opts = {}, onProgress = null) {
  const results = [];

  for (let i = 0; i < svgs.length; i++) {
    if (onProgress) {
      onProgress(i, svgs.length);
    }

    const blob = await exportPageAsImage(svgs[i], opts);
    results.push(blob);

    // Permitir que la UI se actualice
    await new Promise((r) => setTimeout(r, 10));
  }

  if (onProgress) {
    onProgress(svgs.length, svgs.length);
  }

  return results;
}

/**
 * Descarga una imagen con el nombre especificado.
 */
export function downloadImage(blob, filename) {
  saveBlob(blob, filename);
}

// ===================== PÁGINAS DESTACADAS =====================

/**
 * Obtiene las mejores páginas del libro para usar en mockups.
 * Selecciona las 4-6 páginas con mejor puntuación de calidad.
 * @param {Object} review - Book review con las páginas
 * @param {number} count - Número de páginas a seleccionar
 * @returns {Array} Array de {pageIndex, page, score}
 */
export function getBestPagesForMockup(review, count = 6) {
  if (!review?.pages?.length) return [];

  // Calcular score para cada página
  const scored = review.pages.map((page, idx) => {
    const q = page.quality || {};
    const coverage = q.coverage ?? 0;
    const contrast = q.contrast ?? 0;
    const ink = q.ink ?? 0;

    // Score compuesto: cobertura y contraste positivos, penalizar tinta excesiva
    const normalizedContrast = Math.max(0, Math.min(1, (contrast + 0.5) / 1.5));
    const inkPenalty = ink > 25 ? (ink - 25) / 100 : 0;
    const score = coverage * 0.5 + normalizedContrast * 0.4 + (1 - inkPenalty) * 0.1;

    return { pageIndex: idx, page, score };
  });

  // Ordenar por score y tomar las mejores
  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, count);
}

/**
 * Exporta las mejores páginas como imágenes para mockups.
 */
export async function exportBestPages(review, opts = {}, onProgress = null) {
  const bestPages = getBestPagesForMockup(review, opts.count || 6);
  const svgs = bestPages.map((bp) => bp.page.svg).filter(Boolean);

  if (svgs.length === 0) {
    throw new Error("No hay SVGs disponibles para exportar");
  }

  return exportMultiplePages(svgs, opts, onProgress);
}

// ===================== INSTRUCCIONES PARA CANVA =====================

/**
 * Genera instrucciones para usar las imágenes en Canva.
 */
export function getCanvaInstructions() {
  return `
═══════════════════════════════════════════════════════════════
CÓMO USAR LAS IMÁGENES EN CANVA PARA MOCKUPS Y CONTENIDO A+
═══════════════════════════════════════════════════════════════

1. SUBIR LAS IMÁGENES A CANVA
   • Ve a canva.com y crea un nuevo diseño
   • Para A+ Content: usa "Dimensiones personalizadas" 970×600 px
   • Para portada mockup: usa 3000×3900 px o el tamaño que necesites
   • Sube las imágenes PNG exportadas desde la app

2. CREAR MOCKUP DE PORTADA
   • Busca "book mockup" en Elementos de Canva
   • Elige una plantilla de mockup de libro
   • Sube tu portada (cover.pdf exportado como imagen)
   • Ajusta la portada al mockup usando las guías

3. CREAR CONTENIDO A+ PARA AMAZON
   • Módulo 1: Portada del libro + título (970×600 px)
   • Módulo 2: 3-4 páginas interiores en grid (970×300 px cada una)
   • Módulo 3: Descripción con beneficios (texto + imagen)
   • Módulo 4: Comparación con otros libros (opcional)
   • Módulo 5: Llamada a la acción (texto grande)

4. DIMENSIONES RECOMENDADAS PARA A+ CONTENT
   • Header: 970×600 px
   • Standard image: 970×300 px
   • Standard single image: 300×400 px
   • Standard comparison chart: 970×600 px

5. CONSEJOS PARA MOCKUPS PROFESIONALES
   • Usa fondos neutros (blanco, gris claro, madera)
   • Añade elementos contextuales (lápices de colores, gafas, café)
   • Muestra varias páginas abiertas para dar idea de contenido
   • Usa sombras sutiles para dar realismo
   • Mantén la coherencia visual en todos los mockups

6. EXPORTAR DESDE CANVA
   • Para web: PNG o JPG a 72 DPI
   • Para impresión: PDF o PNG a 300 DPI
   • Comprueba que los colores se ven bien antes de subir

═══════════════════════════════════════════════════════════════
RECURSOS ADICIONALES
═══════════════════════════════════════════════════════════════

• Plantillas de mockup gratuitas: Canva, Placeit, Smartmockups
• Generador de mockups 3D: Amazon KDP Cover Calculator
• Iconos y elementos: Canva (gratis), Flaticon, Freepik
• Colores para A+: usa los colores de tu portada para coherencia

═══════════════════════════════════════════════════════════════
`.trim();
}

// ===================== PRESETS DE EXPORTACIÓN =====================

/**
 * Presets de exportación para diferentes usos.
 */
export const EXPORT_PRESETS = {
  // Para Amazon A+ Content
  aplus: {
    width: 970,
    height: 600,
    format: "png",
    quality: 0.95,
    count: 6,
    label: "Amazon A+ Content",
  },
  // Para mockups de portada
  coverMockup: {
    width: 3000,
    height: 3900,
    format: "png",
    quality: 0.98,
    count: 1,
    label: "Mockup de portada",
  },
  // Para redes sociales
  socialMedia: {
    width: 1080,
    height: 1080,
    format: "png",
    quality: 0.95,
    count: 4,
    label: "Redes sociales",
  },
  // Para impresión de muestra
  printSample: {
    width: 2550,
    height: 3300,
    format: "png",
    quality: 0.98,
    count: 6,
    label: "Muestra de impresión",
  },
  // Preview rápido (baja resolución)
  quickPreview: {
    width: 800,
    height: 1034,
    format: "jpeg",
    quality: 0.85,
    count: 6,
    label: "Vista previa rápida",
  },
};

// ===================== MOCKUPS 3D Y MÓDULOS A+ (FASE 4.3) =====================

/**
 * Genera mockup en perspectiva 3D de libro abierto.
 */
export function generate3DOpenBookSvg(leftSvg, rightSvg, { width = 1200, height = 800, title = "Libro de Arte Zen" } = {}) {

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <filter id="bookShadow" x="-20%" y="-20%" width="150%" height="150%">
      <feDropShadow dx="0" dy="18" stdDeviation="15" flood-color="#000" flood-opacity="0.25"/>
    </filter>
    <linearGradient id="spineShadow" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#000" stop-opacity="0.3"/>
      <stop offset="50%" stop-color="#000" stop-opacity="0.0"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.3"/>
    </linearGradient>
    <linearGradient id="pageCurl" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#fff"/>
      <stop offset="90%" stop-color="#fdfdfd"/>
      <stop offset="100%" stop-color="#ececec"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="#f8fafc"/>
  <g transform="translate(${width / 2}, ${height / 2})" filter="url(#bookShadow)">
    <path d="M -430 -290 L 430 -290 L 435 295 L -435 295 Z" fill="#1e293b"/>
    <g transform="translate(-10, 0)">
      <path d="M -410 -280 Q -210 -285 0 -275 L 0 275 Q -210 285 -410 280 Z" fill="url(#pageCurl)"/>
      ${nestSvg(leftSvg, { x: -400, y: -262, w: 385, h: 524, prefix: "L" })}
    </g>
    <g transform="translate(10, 0)">
      <path d="M 0 -275 Q 210 -285 410 -280 L 410 280 Q 210 285 0 275 Z" fill="url(#pageCurl)"/>
      ${nestSvg(rightSvg, { x: 15, y: -262, w: 385, h: 524, prefix: "R" })}
    </g>
    <rect x="-25" y="-280" width="50" height="560" fill="url(#spineShadow)" pointer-events="none"/>
  </g>
</svg>`;
}

/**
 * Módulo 1 A+ Content: Cabecera Hero (970 × 600 px).
 */
export function generateAplusHeaderSvg(bookTitle = "Libro de Arte y Relajación", sampleSvg = "", { designs = 0, blank = false } = {}) {
  // Título partido en líneas: no debe pisar la página de muestra (x = 560).
  let size = 44, lines = wrapText(bookTitle, 460, size);
  while (lines.length > 4 && size > 24) { size -= 2; lines = wrapText(bookTitle, 460, size); }
  const lh = size * 1.15, afterTitle = 130 + (lines.length - 1) * lh;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 970 600" width="970" height="600">
  <defs>
    <linearGradient id="heroBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e1b4b"/>
    </linearGradient>
    <filter id="cardShadow">
      <feDropShadow dx="0" dy="12" stdDeviation="10" flood-color="#000" flood-opacity="0.35"/>
    </filter>
  </defs>
  <rect width="970" height="600" fill="url(#heroBg)"/>
  <circle cx="900" cy="100" r="250" fill="#6366f1" opacity="0.15"/>
  <circle cx="100" cy="500" r="180" fill="#a855f7" opacity="0.1"/>
  
  ${lines.map((l, k) => `<text x="70" y="${130 + k * lh}" font-family="'Space Grotesk', sans-serif" font-size="${size}" font-weight="700" fill="#ffffff">${esc(l)}</text>`).join("")}
  <text x="70" y="${afterTitle + 50}" font-family="'Outfit', sans-serif" font-size="22" font-weight="400" fill="#cbd5e1">${blank ? "Una cara por hoja, con el reverso en blanco" : "Diseños originales de línea para colorear"}</text>
  
  ${designs ? `<g transform="translate(70, ${afterTitle + 90})">
    <rect width="210" height="42" rx="21" fill="#6366f1"/>
    <text x="105" y="27" font-family="'Outfit', sans-serif" font-size="16" font-weight="600" fill="#ffffff" text-anchor="middle">${designs} diseños</text>
  </g>` : ""}

  <g transform="translate(560, 80)" filter="url(#cardShadow)">
    <rect width="340" height="440" rx="12" fill="#ffffff"/>
    ${nestSvg(sampleSvg, { x: 12, y: 12, w: 316, h: 416, prefix: "S" })}
  </g>
</svg>`;
}

/**
 * Módulo 2 A+ Content: Muestrario de 3 páginas (970 × 300 px).
 */
export function generateAplusGridSvg(svgList = []) {

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 970 300" width="970" height="300">
  <defs>
    <filter id="tileShadow">
      <feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#000" flood-opacity="0.12"/>
    </filter>
  </defs>
  <rect width="970" height="300" fill="#f8fafc"/>
  
  <g transform="translate(45, 25)" filter="url(#tileShadow)">
    <rect width="260" height="250" rx="8" fill="#ffffff"/>
    ${nestSvg(svgList[0], { x: 8, y: 8, w: 244, h: 234, prefix: "P1" })}
  </g>

  <g transform="translate(355, 25)" filter="url(#tileShadow)">
    <rect width="260" height="250" rx="8" fill="#ffffff"/>
    ${nestSvg(svgList[1], { x: 8, y: 8, w: 244, h: 234, prefix: "P2" })}
  </g>

  <g transform="translate(665, 25)" filter="url(#tileShadow)">
    <rect width="260" height="250" rx="8" fill="#ffffff"/>
    ${nestSvg(svgList[2], { x: 8, y: 8, w: 244, h: 234, prefix: "P3" })}
  </g>
</svg>`;
}

/**
 * Módulo 3 A+ Content: Beneficios clave (970 × 600 px).
 * Solo promete lo que lleva este libro: el reverso en blanco y la dificultad
 * progresiva son opciones, no todos los libros las tienen.
 */
export function generateAplusFeatureSvg(bookTitle = "Libro para colorear", { blank = true, progressive = false, guide = false, textless = false, levels } = {}) {
  const cards = [
    blank ? ["📄 Reverso en blanco", "Cada diseño va en su propia hoja: la tinta", "no estropea el dibujo siguiente."]
      : ["📄 Más diseños por libro", "Dibujos en las dos caras de cada hoja.", "Recomendado: lápices de colores."],
    ["🎯 Zonas fáciles de colorear", "Cada página se revisa para que quepa", "la punta de lápices y rotuladores."],
    ["📐 Márgenes amplios", "Ningún dibujo se pierde en el lomo:", "se colorea con comodidad."],
    progressive && textless ? [`📈 ${levelSpan({ levels }).replace(/^d/, "D")}`, "De los dibujos más sencillos", "a los más detallados."]
      : progressive ? [`📈 ${levelSpan({ levels }).replace(/^d/, "D")}`, "Cada página indica su nivel y un tiempo", "aproximado para completarla."]
      : guide ? ["📘 Guía paso a paso", "Aprende a dibujar los patrones que", "aparecen en el libro."]
      : ["🧘 Para desconectar", "Diseños variados para colorear", "a tu ritmo."],
  ];
  const at = [[80, 160], [520, 160], [80, 370], [520, 370]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 970 600" width="970" height="600">
  <title>${esc(bookTitle)}</title>
  <rect width="970" height="600" fill="#ffffff"/>
  <rect x="0" y="0" width="970" height="100" fill="#f1f5f9"/>
  <text x="485" y="60" font-family="'Space Grotesk', sans-serif" font-size="28" font-weight="700" fill="#0f172a" text-anchor="middle">¿POR QUÉ ELEGIR NUESTROS LIBROS?</text>
${cards.map(([t, a, b], k) => `  <g transform="translate(${at[k].join(", ")})">
    <rect width="370" height="170" rx="10" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="30" y="50" font-family="'Space Grotesk', sans-serif" font-size="20" font-weight="700" fill="#6366f1">${t}</text>
    <text x="30" y="90" font-family="'Outfit', sans-serif" font-size="15" fill="#475569">${a}</text>
    <text x="30" y="115" font-family="'Outfit', sans-serif" font-size="15" fill="#475569">${b}</text>
  </g>`).join("\n")}
</svg>`;
}

/**
 * Empaqueta el mockup 3D, los módulos A+ y las mejores páginas en un ZIP.
 * Amazon solo admite JPG/PNG en el contenido A+: en el navegador todo sale en
 * PNG (el SVG queda solo para pruebas en Node, sin canvas).
 * getSvg(página, i): SVG de una página; en libros grandes hay que regenerarlo.
 */
export async function exportAplusPackageZip(review, zipFilename = "mockups_y_aplus.zip", { title = "Libro para colorear", getSvg = async (p) => p.svg, textless = false } = {}) {
  const picks = [];
  for (const b of getBestPagesForMockup({ pages: review.pages }, 6)) {
    if (b.page.kind === "spread") continue; // una doble página no cabe en el hueco de una
    const svg = await getSvg(b.page, b.pageIndex);
    if (svg) picks.push({ i: b.pageIndex, svg });
  }
  if (!picks.length) throw new Error("este libro no tiene páginas sueltas para el mockup");
  const svgs = picks.map((p) => p.svg);
  const info = { designs: review.n, blank: !!review.blank, progressive: !!review.flags?.progressive, guide: !!review.flags?.guide, textless, levels: review.flags?.levels };

  const zip = new SimpleZip();
  const canPng = typeof document !== "undefined";
  const add = async (name, svg, width, height) => {
    if (!canPng) return zip.addFile(`${name}.svg`, svg);
    const png = await exportPageAsImage(svg, { width, height });
    zip.addFile(`${name}.png`, new Uint8Array(await png.arrayBuffer()));
  };
  await add("mockup_3d_libro_abierto", generate3DOpenBookSvg(svgs[0], svgs[1] || svgs[0], { title }), 2400, 1600);
  await add("aplus_modulo_1_hero", generateAplusHeaderSvg(title, svgs[0], info), 970, 600);
  await add("aplus_modulo_2_grid", generateAplusGridSvg([0, 1, 2].map((k) => svgs[k % svgs.length])), 970, 300);
  await add("aplus_modulo_3_caracteristicas", generateAplusFeatureSvg(title, info), 970, 600);
  const ratio = review.g?.paper ? review.g.paper.h / review.g.paper.w : 11 / 8.5;
  for (const p of picks) await add(`paginas_destacadas/pagina_${p.i + 1}`, p.svg, 1700, Math.round(1700 * ratio));

  zip.addFile("INSTRUCCIONES_A_PLUS_AMAZON.txt", getCanvaInstructions());
  zip.download(zipFilename);
  return zip;
}
