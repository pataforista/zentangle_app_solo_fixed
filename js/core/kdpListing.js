// kdpListing.js
// Texto para la ficha de KDP (título, descripción, palabras clave) que respeta
// la propiedad intelectual:
//   - Sin «Zentangle» en título, subtítulo ni palabras clave: es marca
//     registrada de Zentangle, Inc. y no se puede sugerir un producto oficial.
//     Solo aparece en la descripción, con ® y como frase de atribución.
//   - Sin «Zendoodle», «Zendala» ni otros nombres de series o marcas ajenas
//     (Zendala es marca de Zentangle, Inc.; «Zendoodle Coloring» es una serie
//     de otra editorial).
//   - Todo el arte lineal es original de la app; nada se copia de otros libros.

// Palabras que nunca deben ir en título, subtítulo ni palabras clave.
import { levelSpan } from "./bookPlan.js";
export const BLOCKED_TERMS = ["zentangle", "zendala", "zendoodle", "czt", "certified zentangle", "bijou", "zentomology"];

export const containsBlocked = (text) => BLOCKED_TERMS.find((t) => String(text).toLowerCase().includes(t)) || null;

export const ATTRIBUTION_ES = "Inspirado en el método Zentangle® de dibujo de patrones. Zentangle® es una marca registrada de Zentangle, Inc. (zentangle.com); este libro no es un producto oficial ni está afiliado a la empresa.";
export const ATTRIBUTION_EN = "Inspired by the Zentangle® Method of pattern drawing.";

// Ficha por tema (tipo de libro): títulos, primera línea de la descripción y
// palabras clave. Sin tema, la ficha general de patrones.
export const THEME_LISTING = {
  adult: {
    titles: ["Figuras con patrones: libro para colorear para adultos", "Koi, colibríes y nautilus: patrones intrincados para colorear", "Arte de patrones para colorear: figuras elegantes y abstractas"],
    lead: (n) => `${n} ilustraciones originales para adultos: koi, colibrí, pluma, nautilus, rosa, mariposa, pavo real y composiciones abstractas, llenas de patrones de líneas, curvas y círculos.`,
    keywords: ["libro para colorear adultos patrones", "colorear para relajarse antiestrés", "patrones intrincados animales y flores", "doodle art para colorear adultos", "libro colorear mindfulness", "aprender a dibujar patrones paso a paso", "regalo para adultos que colorean"],
  },
  flow: {
    titles: ["Patrones para colorear: páginas completas de diseños relajantes", "Flujos de patrones para colorear: páginas completas sin figuras", "Colorea patrones: libro antiestrés de página completa"],
    lead: (n) => `${n} páginas completas de patrones: bandas curvas y estallidos asimétricos con decenas de regiones, cada una con un diseño distinto para colorear.`,
    keywords: ["patrones para colorear adultos", "dibujo de patrones antiestrés", "páginas completas patrones", "colorear diseños abstractos", "libro colorear relajante adultos", "regalo creativo colorear", "arte antiestrés líneas"],
  },
  glass: {
    titles: ["Vitrales para colorear: libro relajante para adultos", "Mosaicos de vitral para colorear: figuras de piezas grandes", "Colorea un vitral: diseños sencillos y relajantes"],
    lead: (n) => `${n} diseños estilo vitral: cada figura y su fondo se dividen en piezas grandes y lisas, rápidas y relajantes de colorear.`,
    keywords: ["vitrales para colorear adultos", "libro colorear fácil relajante", "mosaicos para colorear", "diseños de piezas grandes para colorear", "libro colorear principiantes adultos", "colorear para relajarse antiestrés", "regalo colorear adultos mayores"],
  },
  dino: {
    titles: ["Dinosaurios para colorear: patrones prehistóricos", "Mundo prehistórico para colorear: triceratops, estegosaurio y más", "Dinosaurios con patrones: libro para colorear de fácil a difícil"],
    lead: (n) => `${n} ilustraciones de criaturas prehistóricas: triceratops, estegosaurio, braquiosaurio, pterosaurio, plesiosaurio, amonite y más, cada una llena de patrones.`,
    keywords: ["dinosaurios para colorear", "libro colorear dinosaurios niños y adultos", "prehistoria para colorear", "triceratops estegosaurio colorear", "regalo amantes de los dinosaurios", "colorear ciencia paleontología", "dinosaurios patrones zen"],
  },
  bio: {
    titles: ["Biología para colorear: células, ADN y neuronas", "La vida al microscopio: libro de ciencia para colorear", "Anatomía y células para colorear con patrones"],
    lead: (n) => `${n} ilustraciones de biología: neurona, cerebro, ADN, célula vegetal y animal, mitocondria, virus, bacteria, corazón, ojo y más, llenas de patrones para colorear.`,
    keywords: ["biología para colorear", "libro colorear ciencia", "células y adn para colorear", "regalo estudiantes de medicina", "anatomía para colorear", "neurociencia regalo", "colorear para estudiar biología"],
  },
  cryptids: {
    titles: ["Críptidos para colorear: Nessie, Mothman y más", "Criaturas misteriosas del mundo: libro para colorear", "Monstruos legendarios para colorear con patrones"],
    lead: (n) => `${n} ilustraciones de criaturas legendarias del folclore: Nessie, Mothman, kraken, wendigo, hombre lobo, chupacabras y más, en formas geométricas para adultos.`,
    keywords: ["críptidos para colorear", "nessie mothman para colorear", "monstruos legendarios colorear", "misterio y folclore para colorear", "regalo fans de lo paranormal", "ovnis y aliens para colorear", "criaturas míticas colorear adultos"],
  },
  kids: {
    titles: ["Animales y juguetes para colorear: búhos, gatos, robots y más", "Mi libro de animales y juguetes con patrones para colorear", "Animales y juguetes para colorear de fácil a difícil"],
    lead: (n) => `${n} dibujos para colorear: animales tiernos (búho, gato, oso, pingüino, zorro, ballena) y juguetes de figuras básicas (cohete, robot, tren, velero). Dibujos grandes, líneas gruesas y textos cortos, fáciles de leer.`,
    keywords: ["libro para colorear niños animales", "animales kawaii para colorear", "colorear niños 6 a 10 años", "libro colorear fácil animales", "regalo niños colorear", "animales con patrones colorear", "actividades para niños colorear"],
  },
  ocean: {
    titles: ["Océano para colorear: tortugas, medusas y ballenas", "Vida marina con patrones: libro para colorear", "Criaturas del mar para colorear con patrones"],
    lead: (n) => `${n} criaturas marinas para colorear: tortuga, medusa, ballena, koi, pulpo, cangrejo, caballito de mar, nautilo y más, llenas de patrones.`,
    keywords: ["océano para colorear adultos", "vida marina para colorear", "animales del mar con patrones", "mundo submarino colorear", "regalo amantes del mar", "colorear para relajarse antiestrés", "criaturas marinas dibujos"],
  },
  birds: {
    titles: ["Aves para colorear: colibríes, búhos y pavos reales", "Pájaros con patrones: libro para colorear", "El mundo de las aves para colorear"],
    lead: (n) => `${n} ilustraciones de aves para colorear: colibrí, pavo real, tucán, flamenco, loro, cisne, búho, pingüino y más, llenas de patrones.`,
    keywords: ["aves para colorear adultos", "pájaros para colorear", "colibrí y búho con patrones", "regalo amantes de las aves", "ornitología regalo", "colorear para relajarse antiestrés", "plumas dibujos para pintar"],
  },
  cats: {
    titles: ["Gatos para colorear: patrones felinos relajantes", "Gatos con patrones: libro para colorear", "Mundo gatuno para colorear"],
    lead: (n) => `${n} ilustraciones de gatos para colorear: dormidos, con ovillo, en su caja, en una taza o en la luna, llenos de patrones de líneas, curvas y círculos.`,
    keywords: ["gatos para colorear adultos", "gatitos tiernos para colorear", "regalo amantes de los gatos", "felinos con patrones", "gatos kawaii colorear", "colorear para relajarse antiestrés", "gatos antiestrés"],
  },
  tarot: {
    titles: ["Tarot para colorear: cartas geométricas con patrones", "Baraja de tarot para colorear para adultos", "Tarot: libro para colorear para adultos"],
    lead: (n) => `${n} cartas del tarot con dibujos originales de formas geométricas y personajes sin rostro, en orden desde El Loco, sin texto y llenas de patrones.`,
    keywords: ["tarot para colorear adultos", "arcanos mayores dibujos", "libro esotérico para colorear", "regalo amantes del tarot", "baraja de tarot dibujos", "colorear para relajarse antiestrés", "cartas místicas con patrones"],
  },
  tarot_dark: {
    titles: ["Tarot oscuro para colorear: símbolos góticos", "Tarot de medianoche: libro para colorear", "Tarot gótico para colorear para adultos"],
    lead: (n) => `${n} cartas del tarot como símbolos geométricos góticos (cráneos, velas, cuervos y telarañas), en orden desde El Loco, sin texto y llenas de patrones.`,
    keywords: ["tarot para colorear adultos", "cráneos y cuervos para colorear", "libro gótico para colorear", "regalo amantes del tarot", "símbolos esotéricos dibujos", "colorear medianoche adultos", "cartas místicas con patrones"],
  },
  arts: {
    titles: ["Las siete bellas artes para colorear", "Bellas artes: láminas geométricas para colorear", "Arte, música y cine para colorear para adultos"],
    lead: (n) => `${n} láminas geométricas de las siete bellas artes: arquitectura, escultura, pintura, música, literatura, danza y cine, sin texto y llenas de patrones.`,
    keywords: ["libro para colorear de arte", "música y danza dibujos", "regalo para artistas", "instrumentos musicales dibujos", "cine clásico dibujos", "colorear geométrico adultos", "regalo profesor de arte"],
  },
  wonders: {
    titles: ["Maravillas del mundo para colorear", "Monumentos del mundo: libro para colorear", "Maravillas antiguas y modernas para colorear"],
    lead: (n) => `${n} láminas geométricas de monumentos: las maravillas antiguas, las modernas y sitios del patrimonio mundial, sin texto y llenas de patrones.`,
    keywords: ["monumentos del mundo dibujos", "libro colorear viajes adultos", "regalo para viajeros", "arquitectura famosa dibujos", "pirámides y templos", "colorear geométrico adultos", "historia antigua dibujos"],
  },
  christmas: {
    titles: ["Navidad para colorear: patrones navideños relajantes", "Navidad con patrones: libro festivo para colorear", "Pinos, copos y velas para colorear"],
    lead: (n) => `${n} diseños navideños para colorear: pino, muñeco de nieve, reno, corona, campana, galleta de jengibre, regalos y más, llenos de patrones.`,
    keywords: ["navidad para colorear adultos", "dibujos navideños para pintar", "árbol de navidad colorear", "copos de nieve y velas", "regalo navideño creativo", "colorear para relajarse antiestrés", "invierno para colorear"],
  },
  insects: {
    titles: ["Insectos geométricos para colorear", "Mundo de insectos: patrones relajantes para colorear", "Escarabajos, mariposas y abejas para colorear"],
    lead: (n) => `${n} insectos geométricos para colorear: mariquita, abeja, avispa, escarabajos, mantis, cigarra, saltamontes, oruga, araña, luciérnaga y más, llenos de patrones.`,
    keywords: ["insectos para colorear adultos", "escarabajos y mariposas dibujos", "entomología libro colorear", "bichos geométricos para pintar", "abejas y libélulas patrones", "regalo amantes naturaleza", "colorear para relajarse antiestrés"],
  },
  mosaic: {
    titles: ["Mosaico escondido: descubre y colorea", "Animales en mosaico: libro relajante para colorear", "Teselas secretas: busca y colorea para adultos"],
    lead: (n) => `${n} láminas de mosaico escondido con animales, insectos y dinosaurios camuflados en teselas fluidas: sin halo ni borde grueso, encuéntralos al colorear.`,
    keywords: ["mosaico escondido colorear", "busca y colorea adultos", "animales camuflados mosaico", "teselas para colorear antiestrés", "libro sorpresa para pintar", "mosaicos relajantes adultos", "dibujos ocultos para descubrir"],
  },
  silhouettes: {
    titles: ["Siluetas de la naturaleza para colorear", "Fauna ilustrada: libro relajante para colorear", "Animales y criaturas con patrones para adultos"],
    lead: (n) => `${n} siluetas orgánicas únicas (lobo, caballo, águila, pulpo, orca, T. rex, zorro, colibrí, búho, pavo real, mantis y más) llenas de patrones relajantes.`,
    keywords: ["siluetas animales colorear", "libro colorear fauna adultos", "lobo caballo aguila dibujos", "animales salvajes con patrones", "regalo amantes naturaleza arte", "colorear antiestres coleccion", "dinosaurios y oceano pintar"],
  },
};

// Figuras escondidas que lleva de verdad un estilo: "all" (en cada figura),
// "some" (libros que alternan estilos) o "none" (vitral, facetado, sin figuras).
export function hiddenFiguresIn(presetKey, preset = {}) {
  if (/^(best_sellers|random)/.test(presetKey || "")) return "some";
  if (!/^zen_figure/.test(presetKey || "") || ["facet", "glass"].includes(preset.figureStyle) || preset.hiddenFigures === false) return "none";
  return preset.origamiMix?.length ? "some" : "all";
}
// Libros sin una sola palabra en las ilustraciones: ni rótulos ni pie con el nivel.
export const TEXTLESS_THEMES = new Set(["tarot", "tarot_dark", "arts", "wonders"]);
export const HIDDEN_TEXT = {
  es: { all: "• Figuras escondidas: en cada ilustración de figura se esconden siluetas para buscar (el pie de página dice cuántas).", some: "• Figuras escondidas: en muchas ilustraciones se esconden siluetas para buscar (el pie de página dice cuántas)." },
  en: { all: "• Hidden figures: every figure page hides small silhouettes to find (the page footer tells you how many).", some: "• Hidden figures: many pages hide small silhouettes to find (the page footer tells you how many)." },
};

// content: "figures" (solo figuras), "mixed" (figuras + composiciones geométricas) u
// "other" (estilos sin figuras). noBlack: ningún diseño tiene rellenos negros.
export function kdpListing({ designs, pages, paperLabel = "8.5×11 in", flags = {}, spreads = 0, turnPages = 0, blank = true, content = "mixed", noBlack = true, theme = null, hidden = content === "other" ? "none" : content === "mixed" ? "some" : "all" }) {
  const T = THEME_LISTING[theme] || null;
  const titles = T ? T.titles : [
    "Figuras con patrones: libro para colorear para adultos",
    "Patrones intrincados para colorear: búhos, gatos, mariposas y más",
    "Doodle Art para colorear: figuras llenas de patrones",
  ];
  const subtitle = flags.progressive
    ? `${designs} diseños ${levelSpan(flags)}, ${flags.guide ? "con guía paso a paso de patrones" : theme === "kids" ? "con su nivel en cada página" : TEXTLESS_THEMES.has(theme) ? "sin texto en las ilustraciones" : "con nivel y tiempo en cada página"}`
    : `${designs} diseños originales para relajarse y concentrarse`;
  const extras = [];
  if (flags.progressive) extras.push(theme === "kids" ? `• ${levelSpan(flags).replace(/^d/, "D")}: cada página dice su nivel.` : TEXTLESS_THEMES.has(theme) ? "• Dificultad progresiva: los primeros dibujos son los más sencillos y los últimos, los más detallados." : "• Dificultad progresiva: cada página indica su nivel (1 a 5) y un tiempo aproximado.");
  if (flags.guide) extras.push("• Guía paso a paso al inicio, de patrones básicos a avanzados, con recuadros para practicar y un pasaporte para marcar los que ya coloreaste.");
  if (spreads) extras.push(spreads === 1 ? "• 1 ilustración a doble página que continúa de una página a la otra." : `• ${spreads} ilustraciones a doble página que continúan de una página a la otra.`);
  if (turnPages) extras.push(`• ${turnPages} página${turnPages > 1 ? "s" : ""} «Tu turno» para dibujar tus propios patrones.`);
  const description = [
    T ? T.lead(designs) : content === "other"
      ? `${designs} ilustraciones originales para colorear, llenas de patrones de líneas, curvas y círculos.`
      : `${designs} ilustraciones originales para colorear: figuras grandes (koi, colibrí, pluma, nautilus, polilla luna, mano hamsa, ánfora, loto) y composiciones abstractas, llenas de patrones de líneas, curvas y círculos${content === "mixed" ? ", más estrellas y composiciones geométricas" : ""}.`,
    "",
    ...(HIDDEN_TEXT.es[hidden] ? [HIDDEN_TEXT.es[hidden]] : []),
    blank
      ? "• Impreso por una sola cara: cada diseño lleva el reverso en blanco para que los rotuladores no traspasen."
      : "• Diseños por ambas caras en papel grueso, sin hojas en blanco: más ilustraciones por libro. Con rotuladores al agua, prueba antes en una esquina.",
    noBlack ? "• Líneas limpias, sin rellenos negros: espacio para lápices, rotuladores o gel." : "• Líneas limpias con algunos detalles en negro.",
    ...extras,
    `• ${pages} páginas, tamaño ${paperLabel}.`,
    "",
    ATTRIBUTION_ES,
  ].join("\n");
  const keywords = T ? T.keywords : [
    "libro para colorear adultos patrones",
    "doodle art para colorear",
    "figuras y mosaicos para colorear",
    "colorear para relajarse antiestrés",
    "patrones intrincados animales",
    "aprender a dibujar patrones paso a paso",
    "libro colorear dificultad progresiva",
  ];
  return { titles, subtitle, description, keywords };
}

// Medidas de la portada completa (contraportada + lomo + portada) para tapa
// blanda en KDP. Grosor por página según el papel: blanco B/N 0.002252",
// color prémium 0.002347". Sangrado de portada: 0.125" por lado. KDP solo
// admite texto en el lomo con más de 79 páginas.
export const SPINE_IN_PER_PAGE = { white: 0.002252, premium: 0.002347 };
export function coverSpec({ pages, trimWmm, trimHmm, paper = "white" }) {
  const IN = 25.4, bleed = 0.125;
  // KDP completa con una página en blanco los interiores impares: el lomo
  // se calcula con ese total par.
  pages += pages % 2;
  const spineIn = pages * (SPINE_IN_PER_PAGE[paper] ?? SPINE_IN_PER_PAGE.white);
  const wIn = bleed + trimWmm / IN + spineIn + trimWmm / IN + bleed;
  const hIn = bleed + trimHmm / IN + bleed;
  const r = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
  return {
    paper, spineIn: r(spineIn), spineMm: r(spineIn * IN, 1),
    widthIn: r(wIn), heightIn: r(hIn), widthMm: r(wIn * IN, 1), heightMm: r(hIn * IN, 1),
    widthPx: Math.ceil(wIn * 300), heightPx: Math.ceil(hIn * 300),
    spineText: pages > 79,
  };
}

export function kdpListingText(opts) {
  const l = kdpListing(opts);
  const cover = opts.trimWmm && opts.trimHmm ? coverSpec({ pages: opts.pages, trimWmm: opts.trimWmm, trimHmm: opts.trimHmm, paper: opts.blank === false ? "premium" : "white" }) : null;
  return [
    "FICHA PARA KDP (revisa antes de publicar)",
    "========================================",
    "",
    "TÍTULO (elige uno):",
    ...l.titles.map((t) => `  - ${t}`),
    "",
    `SUBTÍTULO: ${l.subtitle}`,
    "",
    "DESCRIPCIÓN:",
    l.description,
    "",
    `FRASE OFICIAL EN INGLÉS (si publicas también en Amazon.com en inglés): ${ATTRIBUTION_EN}`,
    "",
    "PALABRAS CLAVE (7 casillas de KDP):",
    ...l.keywords.map((k) => `  - ${k}`),
    "",
    ...(cover ? [
      `PORTADA (tapa blanda, ${opts.pages} páginas, papel ${cover.paper === "premium" ? "color prémium" : "blanco, tinta B/N"}):`,
      `  - Lomo: ${cover.spineIn} in (${cover.spineMm} mm)${cover.spineText ? "" : " · sin texto en el lomo (KDP solo lo admite con más de 79 páginas)"}`,
      `  - Portada completa con sangrado: ${cover.widthIn} × ${cover.heightIn} in (${cover.widthMm} × ${cover.heightMm} mm) · ${cover.widthPx} × ${cover.heightPx} px a 300 ppp`,
      "  - Confirma las medidas con la plantilla oficial de KDP (Cover Calculator) antes de subirla: el lomo cambia si añades o quitas páginas.",
      "",
    ] : []),
    "DECLARACIÓN DE CONTENIDO DE IA",
    "  Al publicar, KDP pregunta si el libro tiene contenido generado con IA. Este arte lo dibuja un",
    "  programa con reglas fijas (no un modelo de IA); lee la definición vigente de KDP y responde",
    "  según ella: https://kdp.amazon.com/help/topic/G200672390",
    "",
    "REGLAS DE PROPIEDAD INTELECTUAL",
    "  ✓ No pongas «Zentangle», «Zendala» ni el logotipo en el título, el subtítulo, la portada ni las palabras clave.",
    "  ✓ «Zentangle®» solo en la descripción y en la página «Antes de empezar», como atribución.",
    "  ✓ Evita «Zendoodle»: es el nombre de una serie de libros de otra editorial.",
    "  ✓ No escanees ni copies páginas o «paso a paso» de otros libros o artistas: todo el arte de este libro lo genera la app.",
    "  ✓ Los patrones con autor individual no verificado llevan nombres propios del libro (Anillos, Cubos, Perlas en ondas, Rombos en red, Escamas).",
    "  ✓ Ante la duda, escribe a Zentangle, Inc. (zentangle.com) o consulta a un abogado de propiedad intelectual.",
  ].join("\n");
}
