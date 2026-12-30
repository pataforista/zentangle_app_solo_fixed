// bookListing.js
// Generador de ficha bilingüe (inglés/español) para publicación en KDP.
// Incluye: título, subtítulo, 7 palabras clave, 3 categorías y tabla de regalías.
// Las palabras clave siguen las reglas de KDP: máximo 50 caracteres por casilla,
// sin repetir palabras del título ni usar marcas registradas.

import { BLOCKED_TERMS, ATTRIBUTION_ES, ATTRIBUTION_EN, THEME_LISTING, HIDDEN_TEXT, TEXTLESS_THEMES } from "../core/kdpListing.js";

// ===================== CONFIGURACIÓN DE KDP =====================
// Límites de KDP para palabras clave
export const KDP_KEYWORD_MAX_LENGTH = 50;
export const KDP_KEYWORD_COUNT = 7;
export const KDP_CATEGORY_COUNT = 3;

// Costes y regalías de KDP: viven en js/core/kdpRates.js (con fuentes y fecha).
import { levelSpan } from "../core/bookPlan.js";
import { printCostUsd, royaltyPerSaleUsd, minPriceForPositiveRoyalty, KDP_RATES_AS_OF, KDP_PRINT_COSTS } from "../core/kdpRates.js";

// KDP cobra tarifa de «tamaño grande» si el libro pasa de 6.12" de ancho o 9" de alto.
export const trimClass = (wMm, hMm) => (wMm > 6.12 * 25.4 + 0.05 || hMm > 9 * 25.4 + 0.05 ? "large" : "regular");

// Precios sugeridos para libros para colorear (USD)
export const SUGGESTED_PRICES = {
  small: { min: 6.99, default: 8.99, max: 12.99 }, // 50-80 páginas
  medium: { min: 8.99, default: 10.99, max: 14.99 }, // 80-120 páginas
  large: { min: 10.99, default: 12.99, max: 16.99 }, // 120+ páginas
};

// ===================== TÍTULOS BILINGÜES =====================
// Títulos en español e inglés, optimizados para SEO en KDP.
// Sin marcas registradas (Zentangle®, Zendala, etc.)

export const BILINGUAL_TITLES = {
  adult: {
    es: [
      "Figuras con patrones: libro para colorear para adultos",
      "Arte de patrones: diseños intrincados para relajarse",
      "Figuras y mosaicos: libro antiestrés para adultos",
    ],
    en: [
      "Patterned Figures: Adult Coloring Book",
      "Pattern Art: Intricate Designs for Relaxation",
      "Figures and Mosaics: Stress Relief Coloring Book for Adults",
    ],
  },
  flow: {
    es: ["Patrones para colorear: páginas completas de diseños relajantes", "Flujos de patrones para colorear sin figuras", "Colorea patrones: libro antiestrés de página completa"],
    en: ["Pattern Coloring Book: Full-Page Relaxing Designs for Adults", "Flowing Patterns to Color: No Figures, Just Patterns", "Color the Patterns: Full-Page Stress Relief Designs"],
  },
  glass: {
    es: [
      "Vitrales para colorear: libro relajante para adultos",
      "Mosaicos de vitral: diseños grandes para colorear",
      "Colorea un vitral: patrones sencillos y relajantes",
    ],
    en: [
      "Stained Glass Coloring Book: Relaxing Designs for Adults",
      "Stained Glass Mosaics: Large Piece Designs to Color",
      "Color a Stained Glass: Simple and Relaxing Patterns",
    ],
  },
  dino: {
    es: [
      "Dinosaurios para colorear: patrones prehistóricos",
      "Mundo prehistórico: triceratops, estegosaurio y más",
      "Dinosaurios con patrones: de fácil a difícil",
    ],
    en: [
      "Dinosaur Coloring Book: Prehistoric Patterns",
      "Prehistoric World: Triceratops, Stegosaurus and More",
      "Patterned Dinosaurs: Easy to Difficult Coloring",
    ],
  },
  bio: {
    es: [
      "Biología para colorear: células, ADN y neuronas",
      "La vida al microscopio: ciencia para colorear",
      "Anatomía y células: patrones para colorear",
    ],
    en: [
      "Biology Coloring Book: Cells, DNA and Neurons",
      "Life Under the Microscope: Science Coloring Book",
      "Anatomy and Cells: Patterns to Color",
    ],
  },
  cryptids: {
    es: [
      "Críptidos para colorear: Nessie, Mothman y más",
      "Criaturas misteriosas del mundo: libro para colorear",
      "Monstruos legendarios: patrones para colorear",
    ],
    en: [
      "Cryptids Coloring Book: Nessie, Mothman and More",
      "Mysterious Creatures of the World: Coloring Book",
      "Legendary Monsters: Patterns to Color",
    ],
  },
  kids: {
    es: [
      "Animales y juguetes para colorear: búhos, gatos y más",
      "Animalitos con patrones: libro para colorear",
      "Animales con patrones: de fácil a difícil",
    ],
    en: [
      "Cute Animals and Toys Coloring Book: Owls, Cats and More",
      "Patterned Animals: Coloring Book for Kids",
      "Animals with Patterns: Easy to Difficult",
    ],
  },
  ocean: {
    es: [
      "Océano para colorear: tortugas, medusas y ballenas",
      "Vida marina: patrones oceánicos para colorear",
      "Criaturas del mar: libro de patrones marinos",
    ],
    en: [
      "Ocean Coloring Book: Turtles, Jellyfish and Whales",
      "Marine Life: Ocean Patterns to Color",
      "Sea Creatures: Marine Pattern Coloring Book",
    ],
  },
  cats: {
    es: [
      "Gatos para colorear: patrones felinos relajantes",
      "Mundo gatuno: gatos con patrones para colorear",
      "Gatos y patrones: libro antiestrés para amantes de gatos",
    ],
    en: [
      "Cats Coloring Book: Relaxing Feline Patterns",
      "Cat World: Patterned Cats to Color",
      "Cats and Patterns: Stress Relief for Cat Lovers",
    ],
  },
  birds: {
    es: [
      "Aves para colorear: colibríes, búhos y pavos reales",
      "Mundo de las aves: libro de patrones para colorear",
      "Pájaros con patrones: colibríes, búhos y más",
    ],
    en: [
      "Birds Coloring Book: Hummingbirds, Owls and Peacocks",
      "Bird World: Pattern Coloring Book",
      "Patterned Birds: Hummingbirds, Owls and More",
    ],
  },
  tarot: {
    es: ["Tarot para colorear: cartas geométricas con patrones", "Baraja de tarot para colorear para adultos"],
    en: ["Tarot Coloring Book: Geometric Cards with Patterns", "Patterned Tarot Deck to Color for Adults"],
  },
  tarot_dark: {
    es: ["Tarot oscuro para colorear: símbolos góticos", "Tarot de medianoche: libro para colorear"],
    en: ["Dark Tarot Coloring Book: Gothic Symbols", "Midnight Tarot: Geometric Coloring Book"],
  },
  arts: {
    es: ["Las siete bellas artes para colorear", "Bellas artes: láminas geométricas para colorear"],
    en: ["The Seven Fine Arts Coloring Book", "Fine Arts: Geometric Pages to Color for Adults"],
  },
  wonders: {
    es: ["Maravillas del mundo para colorear", "Monumentos del mundo: libro para colorear"],
    en: ["Wonders of the World Coloring Book", "World Landmarks: Geometric Coloring Book"],
  },
  christmas: {
    es: [
      "Navidad para colorear: patrones navideños relajantes",
      "Mundo navideño: árbol, estrellas y adornos para colorear",
      "Navidad con patrones: libro festivo para colorear",
    ],
    en: [
      "Christmas Coloring Book: Relaxing Holiday Patterns",
      "Christmas World: Trees, Stars and Ornaments to Color",
      "Patterned Christmas: Festive Coloring Book",
    ],
  },
  insects: {
    es: [
      "Insectos geométricos para colorear",
      "Mundo de insectos: escarabajos, abejas y mariposas",
      "Insectos con patrones: libro relajante para colorear",
    ],
    en: [
      "Geometric Insects Coloring Book",
      "Insect World: Beetles, Bees and Butterflies to Color",
      "Patterned Bugs: Relaxing Coloring Book",
    ],
  },
  mosaic: {
    es: [
      "Mosaico escondido: descubre y colorea",
      "Animales en mosaico: libro relajante para colorear",
      "Teselas secretas: busca y colorea para adultos",
    ],
    en: [
      "Hidden Mosaic Coloring Book",
      "Mosaic Mystery: Animals and Insects to Discover",
      "Secret Tiles: Relaxing Coloring Book",
    ],
  },
  silhouettes: {
    es: [
      "Siluetas de la naturaleza para colorear",
      "Fauna ilustrada: libro relajante para colorear",
      "Animales con patrones: colección para adultos",
    ],
    en: [
      "Nature Silhouettes Coloring Book",
      "Wildlife Patterns: Relaxing Coloring Book",
      "Illustrated Animals: Adult Coloring Collection",
    ],
  },
};

// ===================== PALABRAS CLAVE =====================
// 7 palabras clave por libro, máximo 50 caracteres cada una.
// Sin repetir palabras del título ni usar marcas registradas.

export const KEYWORD_SUGGESTIONS = {
  adult: [
    "libro colorear adultos patrones",
    "colorear relajarse antiestrés",
    "figuras intrincadas detalladas",
    "doodle art adultos",
    "mindfulness colorear",
    "aprender dibujar patrones",
    "regalo adultos colorear",
  ],
  flow: [
    "patrones colorear adultos",
    "dibujo patrones antiestrés",
    "páginas completas patrones",
    "diseños abstractos colorear",
    "libro relajante adultos",
    "regalo creativo colorear",
    "arte antiestrés líneas",
  ],
  glass: [
    "vitrales colorear adultos",
    "libro colorear fácil relajante",
    "mosaicos colorear",
    "diseños de piezas grandes",
    "fácil para principiantes",
    "relajarse antiestrés",
    "regalo adultos mayores",
  ],
  dino: [
    "dinosaurios colorear",
    "libro dinosaurios niños adultos",
    "prehistoria colorear",
    "triceratops estegosaurio",
    "regalo amantes dinosaurios",
    "paleontología colorear",
    "dinosaurios patrones zen",
  ],
  bio: [
    "biología colorear",
    "libro ciencia colorear",
    "células ADN colorear",
    "regalo estudiantes medicina",
    "anatomía colorear",
    "neurociencia regalo",
    "estudiar biología colorear",
  ],
  cryptids: [
    "críptidos colorear",
    "nessie mothman colorear",
    "monstruos legendarios",
    "misterio folclore colorear",
    "regalo paranormal",
    "ovnis aliens colorear",
    "criaturas míticas adultos",
  ],
  kids: [
    "libro colorear niños animales",
    "animales tiernos colorear",
    "niños 6 a 10 años",
    "libro fácil animales",
    "regalo niños colorear",
    "animales patrones",
    "actividades niños colorear",
  ],
  ocean: [
    "océano colorear adultos",
    "vida marina colorear",
    "tortugas medusas ballenas",
    "mundo submarino patrones",
    "criaturas marinas colorear",
    "relajación acuática",
    "regalo amantes mar",
  ],
  cats: [
    "gatos colorear adultos",
    "gatos patrones relajante",
    "felinos colorear",
    "gatitos tiernos patrones",
    "regalo amantes gatos",
    "gatos antiestrés",
    "mundo felino colorear",
  ],
  birds: [
    "aves colorear adultos",
    "pájaros con patrones",
    "colibríes búhos aves",
    "mundo aves colorear",
    "ornitología regalo",
    "plumas y alas con patrones",
    "pájaros relajantes",
  ],
  tarot: ["tarot colorear adultos", "arcanos mayores dibujos", "libro esotérico colorear", "regalo amantes tarot", "sol luna estrellas patrones", "cartas místicas", "relajación espiritual"],
  tarot_dark: ["tarot colorear adultos", "cráneos y cuervos", "libro gótico colorear", "regalo amantes tarot", "símbolos esotéricos", "cartas místicas", "colorear medianoche"],
  arts: ["arte colorear adultos", "música y danza dibujos", "regalo para artistas", "instrumentos musicales", "cine clásico", "láminas geométricas", "regalo profesor arte"],
  wonders: ["monumentos colorear", "libro colorear viajes", "regalo para viajeros", "arquitectura famosa", "pirámides y templos", "láminas geométricas", "historia antigua"],
  christmas: [
    "navidad colorear adultos",
    "patrones navideños",
    "árbol estrella esferas",
    "libro festivo colorear",
    "regalo navideño",
    "navidad relajante",
    "copos de nieve y velas",
  ],
  insects: [
    "insectos colorear adultos",
    "escarabajos y mariposas",
    "abejas y libélulas",
    "libro naturaleza colorear",
    "entomología arte geométrico",
    "regalo amantes naturaleza",
    "bichos con patrones",
  ],
  mosaic: [
    "mosaico escondido colorear",
    "busca y colorea adultos",
    "animales camuflados mosaico",
    "teselas para colorear",
    "libro sorpresa pintar",
    "mosaicos relajantes",
    "dibujos ocultos descubrir",
  ],
  silhouettes: [
    "siluetas animales colorear",
    "fauna ilustrada adultos",
    "lobo aguila caballo dibujos",
    "animales salvajes patrones",
    "regalo amantes naturaleza",
    "colorear antiestres coleccion",
    "dinosaurios oceano pintar",
  ],
};

// Versión en inglés de las palabras clave
export const KEYWORD_SUGGESTIONS_EN = {
  adult: [
    "adult coloring book patterns",
    "stress relief coloring",
    "intricate detailed figures",
    "doodle art adults",
    "mindfulness coloring",
    "learn draw patterns",
    "gift adults coloring",
  ],
  flow: [
    "pattern coloring adults",
    "stress relief pattern coloring",
    "full page patterns",
    "abstract designs to color",
    "relaxing adult coloring",
    "creative coloring gift",
    "line art stress relief",
  ],
  glass: [
    "stained glass coloring adults",
    "easy relaxing coloring book",
    "mosaics to color",
    "large piece designs",
    "easy for beginners",
    "relaxation stress relief",
    "gift seniors",
  ],
  dino: [
    "dinosaur coloring book",
    "dinosaur book kids adults",
    "prehistoric coloring",
    "triceratops stegosaurus",
    "gift dinosaur lovers",
    "paleontology coloring",
    "dinosaurs zen patterns",
  ],
  bio: [
    "biology coloring book",
    "science coloring book",
    "cells DNA coloring",
    "gift medical students",
    "anatomy coloring",
    "neuroscience gift",
    "study biology coloring",
  ],
  cryptids: [
    "cryptids coloring book",
    "nessie mothman coloring",
    "legendary monsters",
    "mystery folklore coloring",
    "paranormal gift",
    "UFO aliens coloring",
    "mythical creatures adults",
  ],
  kids: [
    "kids animal coloring book",
    "cute animals coloring",
    "kids 6 to 10 years",
    "easy animal coloring book",
    "gift kids coloring",
    "animals with patterns",
    "activities kids coloring",
  ],
  ocean: [
    "ocean coloring adults",
    "marine life coloring",
    "turtles jellyfish whales",
    "underwater world patterns",
    "sea creatures coloring",
    "aquatic relaxation",
    "gift ocean lovers",
  ],
  cats: [
    "cats coloring adults",
    "cat patterns relaxing",
    "felines coloring",
    "cute kittens patterns",
    "gift cat lovers",
    "cats stress relief",
    "feline world coloring",
  ],
  birds: [
    "birds coloring adults",
    "songbirds patterns",
    "hummingbirds owls birds",
    "bird world coloring",
    "ornithology gift",
    "feathers and wings patterns",
    "birds relaxing",
  ],
  tarot: ["tarot coloring adults", "major arcana drawings", "mystical coloring book", "gift tarot lovers", "sun moon stars patterns", "witchy coloring pages", "spiritual relaxation"],
  tarot_dark: ["tarot coloring adults", "skulls and ravens", "gothic coloring book", "gift tarot lovers", "occult symbols", "witchy coloring pages", "midnight coloring"],
  arts: ["art coloring adults", "music and dance art", "gift for artists", "musical instruments", "classic cinema", "geometric coloring", "art teacher gift"],
  wonders: ["landmarks coloring", "travel coloring book", "gift for travelers", "famous architecture", "pyramids and temples", "geometric coloring", "ancient history art"],
  christmas: [
    "christmas coloring adults",
    "holiday patterns",
    "tree stars ornaments",
    "festive coloring book",
    "christmas gift",
    "holiday relaxation",
    "snowflakes and candles",
  ],
  insects: [
    "insects coloring adults",
    "beetles and butterflies",
    "bees and dragonflies",
    "nature coloring book",
    "entomology geometric art",
    "gift nature lovers",
    "patterned bugs",
  ],
  mosaic: [
    "hidden mosaic coloring",
    "mosaic mystery adults",
    "camouflaged animals art",
    "tiles coloring book",
    "seek and find coloring",
    "relaxing mosaic pages",
    "secret pictures color",
  ],
  silhouettes: [
    "animal silhouettes coloring",
    "wildlife coloring adults",
    "wolf eagle horse art",
    "patterned animals book",
    "gift nature lovers",
    "stress relief collection",
    "dinosaurs ocean coloring",
  ],
};

// ===================== CATEGORÍAS =====================
// 3 categorías BISAC recomendadas para libros para colorear

export const CATEGORY_SUGGESTIONS = {
  adult: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "SEL000000", name: "Self-Help / General" },
    { code: "ART015000", name: "Art / Techniques / Color" },
  ],
  flow: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "ART015000", name: "Art / Techniques / Drawing" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  glass: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "ART028000", name: "Art / Subjects & Themes / Religious" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  dino: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "JNF033000", name: "Juvenile Nonfiction / Science & Nature / Dinosaurs" },
    { code: "JNF003000", name: "Juvenile Nonfiction / Animals / General" },
  ],
  bio: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "SCI002000", name: "Science / Biological Sciences" },
    { code: "EDU008000", name: "Education / Subjects / Science" },
  ],
  cryptids: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "GAM001000", name: "Games & Activities / Fantasy" },
    { code: "OCC006000", name: "Body, Mind & Spirit / Paranormal" },
  ],
  kids: [
    { code: "JNF003000", name: "Juvenile Nonfiction / Animals / General" },
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "JNF005000", name: "Juvenile Nonfiction / Activity Books" },
  ],
  ocean: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "JNF031000", name: "Juvenile Nonfiction / Science & Nature / Marine Life" },
    { code: "NAT015000", name: "Nature / Ocean & Seas" },
  ],
  cats: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "HOM007000", name: "House & Home / Pets" },
    { code: "JNF003000", name: "Juvenile Nonfiction / Animals / Cats" },
  ],
  birds: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "NAT043000", name: "Nature / Birds & Birdwatching" },
    { code: "JNF003000", name: "Juvenile Nonfiction / Animals / Birds" },
  ],
  tarot: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "OCC024000", name: "Body, Mind & Spirit / Divination / Tarot" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  tarot_dark: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "OCC024000", name: "Body, Mind & Spirit / Divination / Tarot" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  arts: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "ART000000", name: "Art / General" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  wonders: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "ARC000000", name: "Architecture / General" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  christmas: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "HOL004000", name: "Holiday / Christmas & Advent" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  insects: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "NAT017000", name: "Nature / Animals / Insects & Spiders" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  mosaic: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "GAM005000", name: "Games & Activities / Puzzles" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
  silhouettes: [
    { code: "CRA001000", name: "Crafts & Hobbies / Coloring Books" },
    { code: "NAT001000", name: "Nature / Animals / General" },
    { code: "SEL030000", name: "Self-Help / Stress Management" },
  ],
};

// ===================== FUNCIONES PRINCIPALES =====================

/**
 * Valida que una palabra clave cumpla las reglas de KDP.
 * - Máximo 50 caracteres
 * - No contiene palabras bloqueadas (marcas registradas)
 * - No está vacía
 */
export function validateKeyword(keyword) {
  const trimmed = keyword.trim();
  if (!trimmed) return { valid: false, reason: "Vacía" };
  if (trimmed.length > KDP_KEYWORD_MAX_LENGTH) {
    return { valid: false, reason: `Excede ${KDP_KEYWORD_MAX_LENGTH} caracteres (${trimmed.length})` };
  }
  const lower = trimmed.toLowerCase();
  const blocked = BLOCKED_TERMS.find((t) => lower.includes(t));
  if (blocked) return { valid: false, reason: `Contiene término bloqueado: "${blocked}"` };
  return { valid: true };
}

/**
 * Filtra palabras clave para evitar repetir palabras del título.
 * Devuelve las 7 palabras clave válidas.
 */
export function filterKeywordsByTitle(keywords, title) {
  const titleWords = new Set(
    title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3)
  );
  return keywords
    .filter((kw) => {
      const kwWords = kw.toLowerCase().split(/\s+/);
      // Permitir si al menos la mitad de las palabras no están en el título
      const newWords = kwWords.filter((w) => !titleWords.has(w));
      return newWords.length >= kwWords.length / 2;
    })
    .slice(0, KDP_KEYWORD_COUNT);
}

// Reserva de palabras clave válidas para cualquier tema: completa las 7 casillas
// cuando el filtro por título deja huecos (R20). Ninguna usa marcas ni la palabra
// suelta «libro»/«book», que KDP desaconseja por ser común a toda la categoría.
export const KEYWORD_RESERVE = {
  es: ["patrones relajantes para pintar", "arte antiestrés líneas", "regalo creativo cumpleaños", "páginas de una sola cara", "rotuladores y lápices de colores",
    "atención plena y calma", "dibujos de líneas detalladas", "actividad creativa en casa", "diseños originales para pintar", "pasatiempo relajante"],
  en: ["relaxing pattern art", "stress relief line designs", "creative birthday gift", "single sided pages", "markers and colored pencils",
    "mindful calm activity", "detailed line drawings", "creative activity at home", "original designs to color in", "relaxing pastime"],
};

// Rellena hasta 7 palabras clave sin repetir, sin palabras del título, de 50
// caracteres como mucho y sin términos bloqueados.
export function completeKeywords(keywords, title, lang = "es", blank = true) {
  const titleWords = new Set(title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3));
  const out = [...new Set(keywords)].filter((kw) => validateKeyword(kw).valid);
  for (const kw of KEYWORD_RESERVE[lang] || []) {
    if (!blank && /una sola cara|single sided/.test(kw)) continue; // libro a doble cara
    if (out.length >= KDP_KEYWORD_COUNT) break;
    if (out.includes(kw) || kw.split(/\s+/).some((w) => titleWords.has(w))) continue;
    if (validateKeyword(kw).valid) out.push(kw);
  }
  return out.slice(0, KDP_KEYWORD_COUNT);
}

/**
 * Genera la ficha bilingüe completa para un libro.
 * @param {Object} opts - Opciones del libro
 * @param {string} opts.theme - Tema del libro (adult, dino, ocean, etc.)
 * @param {number} opts.designs - Número de diseños
 * @param {number} opts.pages - Número total de páginas
 * @param {string} opts.paperLabel - Etiqueta del tamaño de papel
 * @param {Object} opts.flags - Banderas (progressive, guide, spreads, turn)
 * @param {boolean} opts.blank - Si tiene reverso en blanco
 * @returns {Object} Ficha bilingüe completa
 */
export function generateBilingualListing(opts) {
  const { theme = "adult", designs, pages, paperLabel, flags = {}, blank = true } = opts;

  // Obtener títulos bilingües
  const titles = BILINGUAL_TITLES[theme] || BILINGUAL_TITLES.adult;
  // Un solo título por tema: el de la ficha en español (kdpListing.js) manda (R20).
  const selectedTitleEs = THEME_LISTING[theme]?.titles?.[0] || titles.es[0];
  const selectedTitleEn = titles.en[0];

  // Subtítulo
  const subtitleEs = flags.progressive
    ? `${designs} diseños ${levelSpan(flags)}, ${flags.guide ? "con guía paso a paso" : TEXTLESS_THEMES.has(theme) ? "sin texto en las ilustraciones" : "con nivel y tiempo en cada página"}`
    : `${designs} diseños originales para relajarse y concentrarse`;
  const subtitleEn = flags.progressive
    ? `${designs} designs ${levelSpan(flags, "en")}, ${flags.guide ? "with step-by-step guide" : TEXTLESS_THEMES.has(theme) ? "with no text on the art" : "with level and time on every page"}`
    : `${designs} original designs to relax and focus`;

  // Palabras clave (filtradas para no repetir palabras del título)
  const keywordsEs = completeKeywords(filterKeywordsByTitle(KEYWORD_SUGGESTIONS[theme] || KEYWORD_SUGGESTIONS.adult, selectedTitleEs), selectedTitleEs, "es", blank);
  const keywordsEn = completeKeywords(filterKeywordsByTitle(KEYWORD_SUGGESTIONS_EN[theme] || KEYWORD_SUGGESTIONS_EN.adult, selectedTitleEn), selectedTitleEn, "en", blank);

  // Categorías
  const categories = CATEGORY_SUGGESTIONS[theme] || CATEGORY_SUGGESTIONS.adult;

  // Descripción bilingüe
  const descriptionEs = generateDescription(opts, "es");
  const descriptionEn = generateDescription(opts, "en");

  return {
    title: { es: selectedTitleEs, en: selectedTitleEn },
    subtitle: { es: subtitleEs, en: subtitleEn },
    description: { es: descriptionEs, en: descriptionEn },
    keywords: { es: keywordsEs, en: keywordsEn },
    categories,
    attribution: { es: ATTRIBUTION_ES, en: ATTRIBUTION_EN },
  };
}

/**
 * Genera la descripción del libro en el idioma especificado.
 */
function generateDescription(opts, lang = "es") {
  const { theme = "adult", designs, pages, paperLabel, flags = {}, blank = true } = opts;
  const hidden = opts.hidden || (["glass", "flow"].includes(theme) ? "none" : "all");

  const leads = {
    es: {
      adult: `${designs} ilustraciones originales para adultos: koi, colibrí, pluma, nautilus, rosa, mariposa, pavo real y composiciones abstractas, llenas de patrones de líneas, curvas y círculos.`,
      flow: `${designs} páginas completas de patrones: bandas curvas y estallidos asimétricos con decenas de regiones, cada una con un diseño distinto para colorear.`,
      glass: `${designs} diseños estilo vitral: cada figura y su fondo se dividen en piezas grandes y lisas, rápidas y relajantes de colorear.`,
      dino: `${designs} ilustraciones de criaturas prehistóricas: triceratops, estegosaurio, braquiosaurio, pterosaurio, plesiosaurio, arqueópterix, trilobite y más, cada una llena de patrones.`,
      bio: `${designs} ilustraciones de biología: neurona, cerebro, ADN, célula vegetal y animal, pulmones, riñón, microscopio, metamorfosis, corazón, ojo y más, llenas de patrones para colorear.`,
      cryptids: `${designs} ilustraciones de criaturas legendarias del folclore: Pie Grande, Nessie, yeti, chupacabras, Mothman, wendigo, hombre lobo y más, en formas geométricas para adultos.`,
      kids: `${designs} dibujos para colorear: animales tiernos (búho, gato, oso, zorro) y juguetes de figuras básicas (cohete, robot, tren, velero). Dibujos grandes, líneas gruesas y textos cortos, fáciles de leer.`,
      ocean: `${designs} criaturas marinas para colorear: tortuga, ballena, orca, tiburón, delfín, mantarraya, pulpo, langosta, caballito de mar y más, llenas de patrones oceánicos.`,
      cats: `${designs} gatos con patrones para colorear: geométricos, de perfil, en retrato y tiernos, llenos de patrones relajantes.`,
      birds: `${designs} ilustraciones de aves para colorear: colibrí, águila, quetzal, garza, pelícano, pavo real, tucán, búho y más, llenas de patrones detallados.`,
      tarot: `${designs} cartas del tarot con dibujos originales de formas geométricas y personajes sin rostro, en orden desde El Loco, sin texto.`,
      tarot_dark: `${designs} cartas del tarot como símbolos geométricos góticos (cráneos, velas, cuervos y telarañas), en orden desde El Loco, sin texto.`,
      arts: `${designs} láminas geométricas de las siete bellas artes (arquitectura, escultura, pintura, música, literatura, danza y cine), sin texto y llenas de patrones.`,
      wonders: `${designs} láminas geométricas de monumentos: las maravillas antiguas, las modernas y sitios del patrimonio mundial, sin texto y llenas de patrones.`,
      christmas: `${designs} diseños navideños para colorear: pino, reno, Papá Noel, cascanueces, ángel, trineo, casa de jengibre, flor de Nochebuena y más, con patrones relajantes.`,
      insects: `${designs} insectos geométricos para colorear: mariquita, abeja, avispa, escarabajos, mantis, cigarra, saltamontes, oruga, araña, luciérnaga y más, llenos de patrones.`,
      mosaic: `${designs} láminas de mosaico escondido con animales, insectos y dinosaurios camuflados en teselas fluidas: encuéntralos al colorear.`,
      silhouettes: `${designs} siluetas orgánicas únicas (lobo, caballo, águila, pulpo, orca, T. rex, zorro, colibrí, búho, pavo real, mantis y más) llenas de patrones relajantes.`,
    },
    en: {
      adult: `${designs} original illustrations for adults: koi, hummingbird, feather, nautilus, rose, butterfly, peacock and abstract compositions, filled with patterns of lines, curves and circles.`,
      flow: `${designs} full-page pattern designs: flowing bands and off-center bursts with dozens of regions, each filled with a different pattern to color.`,
      glass: `${designs} stained glass style designs: each figure and background divided into large, smooth pieces, quick and relaxing to color.`,
      dino: `${designs} prehistoric creature illustrations: triceratops, stegosaurus, brachiosaurus, pterosaur, plesiosaur, archaeopteryx, trilobite and more, each filled with patterns.`,
      bio: `${designs} biology illustrations: neuron, brain, DNA, plant and animal cells, lungs, kidney, microscope, metamorphosis, heart, eye and more, filled with coloring patterns.`,
      cryptids: `${designs} legendary folklore creature illustrations: Bigfoot, Nessie, yeti, chupacabra, Mothman, wendigo, dogman and more, in geometric shapes for adults.`,
      kids: `${designs} drawings to color: cute animals (owl, cat, bear, fox) and toys built from simple shapes (rocket, robot, train, sailboat). Big drawings, bold lines and short texts in simple Spanish.`,
      ocean: `${designs} sea creatures to color: turtle, whale, orca, shark, dolphin, manta ray, octopus, lobster, seahorse and more, filled with ocean patterns.`,
      cats: `${designs} patterned cats to color: geometric, in profile, in portrait and cute, filled with relaxing patterns.`,
      birds: `${designs} bird illustrations to color: hummingbird, eagle, quetzal, heron, pelican, peacock, toucan, owl and more, filled with detailed patterns.`,
      tarot: `${designs} tarot cards with original geometric art and faceless characters, in order from The Fool, with no text on the art.`,
      tarot_dark: `${designs} tarot cards drawn as gothic geometric symbols (skulls, candles, ravens and cobwebs), in order from The Fool, with no text on the art.`,
      arts: `${designs} geometric pages on the seven fine arts (architecture, sculpture, painting, music, literature, dance and film), with no text on the art and filled with patterns.`,
      wonders: `${designs} geometric pages of world landmarks: the ancient wonders, the modern ones and World Heritage sites, with no text on the art and filled with patterns.`,
      christmas: `${designs} Christmas designs to color: tree, reindeer, Santa Claus, nutcracker, angel, sleigh, gingerbread house, poinsettia and more, with relaxing patterns.`,
      insects: `${designs} geometric insect designs to color: ladybug, bee, wasp, beetles, mantis, cicada, grasshopper, caterpillar, spider, firefly and more, filled with patterns.`,
      mosaic: `${designs} hidden mosaic pages with animals, insects and dinosaurs camouflaged inside flowing tiles: reveal them as you color.`,
      silhouettes: `${designs} unique organic silhouettes (wolf, horse, eagle, octopus, orca, T. rex, fox, hummingbird, owl, peacock, mantis and more) filled with relaxing patterns.`,
    },
  };

  const lead = leads[lang]?.[theme] || leads[lang]?.adult;

  const extras = [];
  if (flags.progressive) {
    extras.push(lang === "es"
      ? (theme === "kids" ? `• ${levelSpan(flags).replace(/^d/, "D")}: cada página dice su nivel.` : TEXTLESS_THEMES.has(theme) ? "• Dificultad progresiva: de los dibujos más sencillos a los más detallados." : "• Dificultad progresiva: cada página indica su nivel (1 a 5) y tiempo aproximado.")
      : (theme === "kids" ? `• ${levelSpan(flags, "en").replace(/^./, (c) => c.toUpperCase())}: each page shows its level.` : TEXTLESS_THEMES.has(theme) ? "• Progressive difficulty: from the simplest drawings to the most detailed." : "• Progressive difficulty: each page shows its level (1 to 5) and estimated time."));
  }
  if (flags.guide) {
    extras.push(lang === "es"
      ? "• Guía paso a paso al inicio, con recuadros para practicar y pasaporte para marcar los completados."
      : "• Step-by-step guide at the beginning, with practice boxes and passport to mark completed ones.");
  }
  if (blank) {
    extras.push(lang === "es"
      ? "• Impreso por una sola cara: reverso en blanco para que los rotuladores no traspasen."
      : "• Single-sided printing: blank back to prevent marker bleed-through.");
  }

  const parts = [
    lead,
    "",
    ...(HIDDEN_TEXT[lang][hidden] ? [HIDDEN_TEXT[lang][hidden]] : []),
    ...extras,
    lang === "es"
      ? `• ${pages} páginas, tamaño ${paperLabel}.`
      : `• ${pages} pages, ${paperLabel} size.`,
  ];

  return parts.join("\n");
}

// ===================== TABLA DE REGALÍAS =====================

/**
 * Calcula la tabla de regalías para diferentes configuraciones de página y precio.
 * @param {number} pages - Número de páginas
 * @param {string} printType - Tipo de impresión: "blackWhite" | "colorPremium" | "colorStandard"
 * @param {string} channel - Canal: "amazon" | "expanded"
 * @returns {Array} Tabla de regalías con diferentes precios
 */
export function calculateRoyaltyTable(pages, printType = "blackWhite", channel = "amazon", trim = "large") {
  const printCost = printCostUsd(pages, printType, trim);
  // Sin tarifa verificada (color, canal expandido): no se inventan cifras.
  if (printCost === null) return [];

  // Precios sugeridos según el número de páginas
  const priceRange = pages < 80 ? SUGGESTED_PRICES.small : pages < 120 ? SUGGESTED_PRICES.medium : SUGGESTED_PRICES.large;

  const prices = [
    priceRange.min,
    (priceRange.min + priceRange.default) / 2,
    priceRange.default,
    (priceRange.default + priceRange.max) / 2,
    priceRange.max,
  ];

  return prices.map((price) => {
    const royalty = royaltyPerSaleUsd(price, printCost, channel);
    const margin = (royalty / price) * 100;
    return {
      price: price.toFixed(2),
      printCost: printCost.toFixed(2),
      royalty: royalty.toFixed(2),
      margin: margin.toFixed(1),
      rate: price < 9.99 ? "50%" : "60%",
    };
  });
}

/**
 * Genera el texto de la tabla de regalías para mostrar o exportar.
 */
export function formatRoyaltyTable(pages, printType = "blackWhite", channel = "amazon", trim = "large") {
  const printTypeLabel = {
    blackWhite: "B/N papel blanco",
    colorPremium: "Color prémium",
    colorStandard: "Color estándar",
  }[printType];
  const head = `TABLA DE REGALÍAS (${pages} páginas, ${printTypeLabel}, ${channel === "amazon" ? "Amazon.com" : "canal expandido"})`;
  if (channel !== "amazon" || printCostUsd(pages, printType, trim) === null) {
    return [head, "=".repeat(60), "", `Sin tarifa verificada para esta combinación (${printTypeLabel}, ${channel}).`,
      "Consulta la calculadora de KDP antes de fijar el precio."].join("\n");
  }
  const table = calculateRoyaltyTable(pages, printType, channel, trim);
  const minPrice = minPriceForPositiveRoyalty(printCostUsd(pages, printType, trim), channel);

  const lines = [head, "=".repeat(64), "", "Precio USD | Impresión | Tarifa | Regalía | Margen %", "-".repeat(64)];
  table.forEach((row) => {
    lines.push(`$${row.price.padStart(7)} | $${row.printCost.padStart(7)} | ${row.rate.padStart(6)} | $${row.royalty.padStart(6)} | ${row.margin.padStart(6)}%`);
  });
  lines.push("");
  lines.push(`Precio mínimo para regalía positiva: $${minPrice.toFixed(2)}`);
  const c = KDP_PRINT_COSTS[printType];
  lines.push(`Impresión (tamaño ${trim === "regular" ? "normal" : "grande"}): $${c.short[trim].toFixed(2)} fijo con menos de 110 páginas; desde 110, $${c.fixedCost.toFixed(2)} + $${c.perPage[trim]}/página`);
  lines.push("Coste de impresión tomado de guías de terceros, sin confirmar en la página oficial de KDP.");
  lines.push("Regalía = tarifa × precio de lista − impresión (fórmula de KDP).");
  lines.push(`Tarifas consultadas el ${KDP_RATES_AS_OF}: comprueba la calculadora de KDP antes de publicar.`);
  return lines.join("\n");
}

// ===================== EXPORTAR FICHA COMPLETA =====================

/**
 * Genera el texto completo de la ficha bilingüe para copiar o exportar.
 */
export function generateFullListingText(opts) {
  const listing = generateBilingualListingListing(opts);
  const royaltyTable = formatRoyaltyTable(opts.pages, opts.printType || "blackWhite", opts.channel || "amazon", opts.trim || "large");

  const lines = [
    "═══════════════════════════════════════════════════════════════",
    "FICHA BILINGÜE PARA KDP (ESPAÑOL / INGLÉS)",
    "═══════════════════════════════════════════════════════════════",
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "TÍTULO / TITLE",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "🇪🇸 ESPAÑOL:",
    `  ${listing.title.es}`,
    "",
    "🇺🇸 ENGLISH:",
    `  ${listing.title.en}`,
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "SUBTÍTULO / SUBTITLE",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "🇪🇸 ESPAÑOL:",
    `  ${listing.subtitle.es}`,
    "",
    "🇺🇸 ENGLISH:",
    `  ${listing.subtitle.en}`,
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "DESCRIPCIÓN / DESCRIPTION",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "🇪🇸 ESPAÑOL:",
    listing.description.es,
    "",
    "🇺🇸 ENGLISH:",
    listing.description.en,
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "PALABRAS CLAVE (7 casillas, máx. 50 caracteres cada una)",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "🇪🇸 ESPAÑOL:",
    ...listing.keywords.es.map((kw, i) => `  ${i + 1}. ${kw} (${kw.length} caracteres)`),
    "",
    "🇺🇸 ENGLISH:",
    ...listing.keywords.en.map((kw, i) => `  ${i + 1}. ${kw} (${kw.length} caracteres)`),
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "CATEGORÍAS (3 categorías BISAC)",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    ...listing.categories.map((cat, i) => `  ${i + 1}. ${cat.code} - ${cat.name}`),
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "TABLA DE REGALÍAS",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    royaltyTable,
    "",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "ATRIBUCIÓN / ATTRIBUTION",
    "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
    "",
    "🇪🇸 ESPAÑOL:",
    `  ${listing.attribution.es}`,
    "",
    "🇺🇸 ENGLISH:",
    `  ${listing.attribution.en}`,
    "",
    "═══════════════════════════════════════════════════════════════",
    "RECUERDA:",
    "  ✓ No uses «Zentangle», «Zendala» en título, subtítulo ni palabras clave",
    "  ✓ «Zentangle®» solo en la descripción como atribución",
    "  ✓ Valida las medidas de portada con la calculadora de KDP",
    "  ✓ Al publicar, KDP pregunta si el libro tiene contenido generado con IA. Este arte lo dibuja",
    "    un programa con reglas fijas (no un modelo de IA); lee la definición vigente de KDP y responde",
    "    según ella: https://kdp.amazon.com/help/topic/G200672390",
    "═══════════════════════════════════════════════════════════════",
  ];

  return lines.join("\n");
}

// Alias para mantener compatibilidad
export function generateBilingualListingListing(opts) {
  return generateBilingualListing(opts);
}
