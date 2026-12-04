import { SimpleZip } from "./zip.js";
// batchGenerator.js
// Generador de lotes de libros para producción en serie.
// Genera N libros con diferentes semillas y los empaqueta en un ZIP.
// Cada libro incluye su ficha KDP (TXT) y su receta de partida (JSON): el
// interior y la portada se preparan después, abriendo la receta en la app.

import { generateBilingualListing, generateFullListingText, calculateRoyaltyTable } from "../generators/bookListing.js";

// ===================== CONFIGURACIÓN =====================

// Configuración por defecto para generación en lote
import { ENGINE_VERSION } from "./engineVersion.js";
import { planBook, kdpInsideMarginMm } from "./bookPlan.js";
import { recipeForTheme } from "./bookRecipes.js";

export const BATCH_DEFAULTS = {
  count: 5, // Número de libros a generar
  baseName: "libro", // Nombre base para los archivos
  theme: "adult", // Tema por defecto
  pages: 50, // Páginas por libro
  paperKey: "LETTER", // Tamaño de papel
  printType: "blackWhite", // Tipo de impresión
  channel: "amazon", // Canal de venta
};

// ===================== GENERADOR DE LOTES =====================

/**
 * Genera un lote de libros con diferentes semillas.
 * @param {Object} opts - Opciones del lote
 * @param {Function} generateBook - Función para generar un libro individual
 * @param {Function} onProgress - Callback de progreso (current, total, bookName)
 * @returns {Array} Array de libros generados
 */
export async function generateBatch(opts, generateBook, onProgress = null) {
  const config = { ...BATCH_DEFAULTS, ...opts };
  const { count, baseName, theme, pages, paperKey } = config;

  const books = [];

  for (let i = 0; i < count; i++) {
    const seed = Math.floor(Math.random() * 2147483647); // Semilla aleatoria
    const bookName = `${baseName}_${i + 1}`;

    if (onProgress) {
      onProgress(i, count, bookName);
    }

    try {
      // Generar el libro usando la función proporcionada
      const book = await generateBook({
        seed,
        name: bookName,
        theme,
        pages,
        paperKey,
        ...config,
      });

      books.push(book);

      // Permitir que la UI se actualice
      await new Promise((r) => setTimeout(r, 10));
    } catch (err) {
      console.error(`Error generando libro ${bookName}:`, err);
      // Continuar con el siguiente libro
    }
  }

  if (onProgress) {
    onProgress(count, count, "Completado");
  }

  return books;
}

/**
 * Genera la ficha de KDP para un libro del lote.
 */
export function generateBookListing(bookData) {
  const { theme, pages, paperKey, designs, flags, blank } = bookData;

  const listing = generateBilingualListing({
    theme,
    designs: designs || pages,
    pages,
    paperLabel: paperKey,
    flags: flags || {},
    blank: blank !== false,
  });

  const royaltyTable = calculateRoyaltyTable(pages, bookData.printType || "blackWhite", bookData.channel || "amazon");

  return {
    ...listing,
    royaltyTable,
    fullText: generateFullListingText({
      theme,
      designs: designs || pages,
      pages,
      paperLabel: paperKey,
      flags: flags || {},
      blank: blank !== false,
      printType: bookData.printType || "blackWhite",
      channel: bookData.channel || "amazon",
    }),
  };
}

/**
 * Plan de un libro del lote: el tipo de libro del tema fija estilo y opciones
 * (guía, dobles páginas, «Tu turno», dificultad), igual que su botón en la
 * interfaz, y el nº de páginas se cuenta como al preparar el libro.
 * guidePages: estimación de páginas de la guía (la pone la interfaz).
 */
export function batchBookPlan({ theme, designs, blank = true, guidePages = 0 }) {
  const r = recipeForTheme(theme);
  if (!r) throw new Error(`El tema «${theme}» no tiene tipo de libro`);
  const flags = { progressive: r.progressive, guide: r.guide, spreads: r.spreads, turn: r.turn };
  const { total } = planBook(designs, { blank, flags, guidePages });
  return { style: r.style, flags, total, blank };
}

/**
 * Receta de partida de un libro del lote (kind: "plan"). No lleva páginas: al
 * abrirla con «📂 Abrir receta», la app fija estilo, papel y semilla y prepara
 * el libro. La misma semilla con la misma versión del motor da el mismo libro.
 */
export function generateBookRecipe(bookData) {
  const designs = bookData.designs ?? bookData.pages;
  const plan = bookData.plan || batchBookPlan({ theme: bookData.theme, designs, blank: bookData.blank !== false, guidePages: bookData.guidePages || 0 });
  const paper = bookData.paper || {};
  return {
    app: "generador-libros-colorear",
    recipeVersion: 1,
    kind: "plan",
    engineVersion: ENGINE_VERSION,
    seedScheme: 2,
    createdAt: new Date().toISOString(),
    paper: { key: bookData.paperKey, wMm: paper.w ?? null, hMm: paper.h ?? null },
    marginMm: Math.max(bookData.marginMm ?? 12.7, kdpInsideMarginMm(plan.total)),
    style: plan.style,
    theme: bookData.theme,
    title: bookData.title || null,
    designs,
    blankBacks: plan.blank,
    flags: plan.flags,
    baseSeed: bookData.seed >>> 0,
    totalPages: plan.total,
    metadata: {
      generator: "zentangle-app-batch",
      batchId: bookData.batchId || null,
      bookIndex: bookData.bookIndex || 0,
    },
  };
}

// ===================== EXPORTACIÓN =====================

/**
 * Descarga un archivo de texto.
 */
export function downloadTextFile(filename, content, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Descarga un archivo JSON.
 */
export function downloadJsonFile(filename, data) {
  downloadTextFile(filename, JSON.stringify(data, null, 2), "application/json;charset=utf-8");
}

/**
 * Genera y descarga todos los archivos de un lote (sin ZIP).
 * Útil cuando JSZip no está disponible.
 */
/**
 * Empaqueta todos los libros del lote en un único archivo ZIP descargable.
 */
export async function downloadBatchZip(books, zipFilename = "lote_libros.zip") {
  const zip = new SimpleZip();
  for (let i = 0; i < books.length; i++) {
    const book = books[i];
    const prefix = book.name || `libro_${i + 1}`;
    if (book.listingText) zip.addFile(`${prefix}/ficha_kdp.txt`, book.listingText);
    if (book.recipe) zip.addFile(`${prefix}/receta.json`, book.recipe);
    if (book.interiorPdf) zip.addFile(`${prefix}/interior.pdf`, book.interiorPdf);
    if (book.coverPdf) zip.addFile(`${prefix}/portada.pdf`, book.coverPdf);
  }
  zip.download(zipFilename);
  return zip;
}

export async function downloadBatchFiles(books, baseName = "lote") {
  for (let i = 0; i < books.length; i++) {
    const book = books[i];
    const bookName = `${baseName}_${i + 1}`;

    // Descargar listing
    if (book.listingText) {
      downloadTextFile(`${bookName}_listing.txt`, book.listingText);
      await new Promise((r) => setTimeout(r, 500)); // Esperar entre descargas
    }

    // Descargar recipe
    if (book.recipe) {
      downloadJsonFile(`${bookName}_recipe.json`, book.recipe);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

// ===================== VALIDACIÓN =====================

/**
 * Valida la configuración del lote.
 */
export function validateBatchConfig(config) {
  const errors = [];

  if (!config.count || config.count < 1) {
    errors.push("El número de libros debe ser al menos 1");
  }
  if (config.count > 20) {
    errors.push("El máximo recomendado es 20 libros por lote");
  }
  if (!config.baseName || config.baseName.trim() === "") {
    errors.push("El nombre base no puede estar vacío");
  }
  if (!Number.isInteger(config.designs) || config.designs < 1 || config.designs > 300) {
    errors.push("Los diseños por libro van de 1 a 300");
  }
  if (config.totalPages != null && config.totalPages < 24) {
    errors.push(`Con ${config.designs} diseños el libro tiene ${config.totalPages} páginas: KDP pide al menos 24`);
  }
  if (config.totalPages != null && config.totalPages > 828) {
    errors.push(`El libro tendría ${config.totalPages} páginas: KDP admite hasta 828`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Calcula estadísticas del lote.
 */
export function calculateBatchStats(books) {
  const totalPages = books.reduce((sum, b) => sum + (b.pages || 0), 0);
  const avgPages = books.length > 0 ? totalPages / books.length : 0;

  return {
    totalBooks: books.length,
    totalPages,
    avgPages: Math.round(avgPages),
    themes: [...new Set(books.map((b) => b.theme))],
    seeds: books.map((b) => b.seed),
  };
}
