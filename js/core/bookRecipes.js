// bookRecipes.js
// Tipos de libro de un clic: cada receta fija el estilo y las opciones del
// libro que mejor le van, y el tema de la ficha de KDP. Después todo se
// puede ajustar a mano.
//
// designs: los temas con pocas figuras se quedan en ~2 vueltas (la segunda
// vuelta va en espejo y con otra paleta), así no se notan repeticiones.

export const BOOK_RECIPES = [
  { id: "adult", label: "🪶 Zentangle para adultos", hint: "Koi, colibrí, nautilus, rosa, pavo real y abstractas. Guía de tangles y dobles páginas.",
    style: "zen_figure", designs: 40, progressive: false, guide: true, spreads: true, turn: true },
  { id: "mix", label: "💰 Mezcla más vendida", hint: "Figuras, estrellas, muestrarios y mosaicos repartidos. Lo más variado.",
    style: "best_sellers", designs: 50, progressive: false, guide: true, spreads: false, turn: false },
  { id: "glass", label: "🪟 Vitral relajante", hint: "Piezas grandes y lisas: el más fácil y rápido de colorear.",
    style: "zen_figure_glass", designs: 30, progressive: false, guide: false, spreads: false, turn: false },
  { id: "dino", label: "🦖 Dinosaurios", hint: "T. rex, triceratops, carnotauro, arqueópterix, trilobite, cráneo fósil… 25 láminas sin repetir, de fácil a difícil.",
    style: "zen_figure_dino", designs: 25, progressive: true, guide: true, spreads: false, turn: false },
  { id: "origami", label: "🦕 Solo origami", hint: "Dinosaurios como papel doblado: líneas rectas y caras grandes, fáciles de colorear. 24 figuras distintas.",
    style: "zen_figure_dino_origami", designs: 24, progressive: false, guide: false, spreads: false, turn: false },
  { id: "bio", label: "🧬 Biología", hint: "Neurona, ADN, pulmones, riñón, microscopio, metamorfosis, hongos, células… 24 figuras distintas de ciencia para colorear.",
    style: "zen_figure_bio", designs: 24, progressive: true, guide: false, spreads: false, turn: false },
  { id: "cryptids", label: "👣 Críptidos", hint: "Pie Grande, Nessie, yeti, chupacabras, Mothman, wendigo, hombre lobo… 27 criaturas geométricas para adultos, sin caritas.",
    style: "zen_figure_cryptids", designs: 30, progressive: false, guide: false, spreads: false, turn: true },
  { id: "flow", label: "🌀 Flujo de patrones", hint: "Página completa sin figura: bandas curvas o estallido asimétrico, cada región con un patrón distinto. De fácil a difícil.",
    style: "zen_flow_mix", designs: 30, progressive: true, guide: true, spreads: false, turn: false },
  { id: "kids", label: "🧸 Infantil", hint: "Animales tiernos y juguetes de figuras básicas (cohete, robot, tren, velero), con huecos amplios. De fácil a difícil.",
    style: "zen_figure_kids", designs: 28, progressive: true, guide: false, spreads: false, turn: false },
  { id: "tarot", label: "🔮 Tarot animado", hint: "La baraja de 78 cartas con personajes geométricos sin cara, en orden y sin texto. Con 22 diseños salen solo los arcanos mayores.",
    style: "zen_figure_tarot", designs: 78, progressive: false, guide: true, spreads: false, turn: false },
  { id: "tarot_dark", label: "🌑 Tarot oscuro", hint: "Las 78 cartas como símbolos góticos: cráneos, velas, cuervos y telarañas. Con 22 diseños salen solo los arcanos mayores.",
    style: "zen_figure_tarot_dark", designs: 78, progressive: false, guide: true, spreads: false, turn: false },
  { id: "arts", label: "🎭 Siete bellas artes", hint: "28 láminas sin texto, cuatro por arte: arquitectura, escultura, pintura, música, literatura, danza y cine.",
    style: "zen_figure_arts", designs: 28, progressive: true, guide: true, spreads: false, turn: false },
  { id: "wonders", label: "🏛️ Maravillas del mundo", hint: "24 láminas sin texto: las siete maravillas antiguas, las siete modernas y diez sitios del patrimonio mundial.",
    style: "zen_figure_wonders", designs: 24, progressive: true, guide: true, spreads: false, turn: false },
  { id: "cats", label: "🐱 Gatos", hint: "24 gatos distintos: geométricos, de perfil, en retrato, con bufanda, con pecera, en la ventana y en la luna.",
    style: "zen_figure_cats", designs: 24, progressive: false, guide: true, spreads: false, turn: false },
  { id: "ocean", label: "🐢 Océano", hint: "24 criaturas distintas: ballena, orca, tiburón, delfín, mantarraya, pez linterna, langosta, pulpo, tortuga, coral…",
    style: "zen_figure_ocean", designs: 24, progressive: false, guide: true, spreads: false, turn: false },
  { id: "birds", label: "🦜 Aves", hint: "24 aves distintas: colibrí, águila, quetzal, garza, pelícano, gallo, cacatúa, tucán, pavo real…",
    style: "zen_figure_birds", designs: 24, progressive: false, guide: true, spreads: false, turn: false },
  { id: "christmas", label: "🎄 Navidad", hint: "24 láminas sin repetir: pino, reno, Papá Noel, cascanueces, ángel, elfo, trineo, casa de jengibre, flor de Nochebuena…",
    style: "zen_figure_christmas", designs: 24, progressive: false, guide: false, spreads: false, turn: false },
  { id: "insects", label: "🐞 Insectos", hint: "24 insectos geométricos sin repetir: mariquita, abeja, avispa, escarabajos, mantis, cigarra, saltamontes, oruga, araña, luciérnaga…",
    style: "zen_figure_insects", designs: 24, progressive: false, guide: true, spreads: false, turn: false },
  { id: "mosaic", label: "🧩 Zentangle camuflado", hint: "Figuras ocultas entre tangles reales de todo el catálogo (sin marcos de carta): misma escala, sin aura ni halo y todos los huecos llenos.",
    style: "zen_figure_mosaic", designs: 24, progressive: false, guide: true, spreads: false, turn: false },
  { id: "silhouettes", label: "✨ Siluetas ilustradas", hint: "36 siluetas orgánicas sin repetir (lobo, caballo, águila, pulpo, orca, T. rex, zorro, colibrí, búho…), llenas de tangles reales.",
    style: "zen_figure_silhouettes", designs: 36, progressive: false, guide: true, spreads: false, turn: false },
];

// Tema de la ficha de KDP según el estilo elegido.
export const STYLE_THEME = {
  zen_figure: "adult", zen_figure_light: "adult", zen_figure_facet: "adult", zen_figure_glass: "glass",
  zen_figure_dino: "dino", zen_figure_dino_origami: "dino", zen_figure_bio: "bio", zen_figure_cryptids: "cryptids", zen_figure_kids: "kids", zen_figure_ocean: "ocean", zen_figure_birds: "birds", zen_figure_cats: "cats", zen_figure_christmas: "christmas", zen_figure_insects: "insects", zen_figure_mosaic: "mosaic", zen_figure_silhouettes: "silhouettes", zen_figure_tarot: "tarot", zen_figure_tarot_dark: "tarot_dark", zen_figure_arts: "arts", zen_figure_wonders: "wonders", zen_flow_mandala: "flow", zen_flow_mix: "flow", zen_flow_bands: "flow", zen_flow_radial: "flow",
};

// Tipo de libro de cada tema del lote.
export const recipeForTheme = (theme) => BOOK_RECIPES.find((r) => r.id === theme) || null;

// Comprueba una receta (.json) antes de abrirla. Hay dos clases:
//  - receta de libro (la de «Descargar todo»): lleva cada página con su semilla;
//  - receta de partida (kind: "plan", la del lote): solo estilo, opciones y
//    semilla base; al abrirla la app prepara el libro como «Preparar libro».
// Devuelve null si se puede abrir, o el motivo en español.
export function recipeProblem(recipe) {
  if (!recipe || recipe.app !== "generador-libros-colorear") return "El archivo no es una receta de este generador";
  if (!recipe.paper || !recipe.style || recipe.baseSeed === undefined) return "Receta incompleta: faltan datos esenciales (papel, estilo o semilla)";
  if (recipe.kind === "plan") {
    if (!Number.isInteger(recipe.designs) || recipe.designs < 1) return "Receta de partida inválida: falta el número de diseños";
    return null;
  }
  if (!Array.isArray(recipe.pages) || !recipe.pages.length) return "Receta inválida: faltan las páginas";
  return null;
}
