// figureNames.js
// Nombre en español de cada figura, para el texto que se imprime en el libro
// (página de soluciones). Los ids internos (trex, barn_owl…) no deben llegar
// al lector. Una figura sin nombre aquí (p. ej. importada) se muestra con su
// id legible: «barn_owl» → «barn owl».
import { SILHOUETTE_NAMES_ES } from "../generators/figureSilhouettes.js";
export const FIGURE_NAMES_ES = {
  owl: "búho", cat: "gato", fish: "pez", butterfly: "mariposa", heart: "corazón",
  turtle: "tortuga", flower: "flor", leaf: "hoja", elephant: "elefante", snail: "caracol",
  bird: "pájaro", whale: "ballena", dragonfly: "libélula", mushroom: "hongo", tree: "árbol",
  moon: "luna", bear: "oso", rabbit: "conejo", penguin: "pingüino", fox: "zorro",
  koi: "pez koi", hummingbird: "colibrí", feather: "pluma", nautilus: "nautilo",
  lunamoth: "polilla luna", hamsa: "hamsa", vase: "jarrón", lotus: "loto", ribbons: "cintas",
  drops: "gotas", orbs: "esferas", crystals: "cristales", neuron: "neurona", brain: "cerebro",
  dna: "ADN", plantcell: "célula vegetal", animalcell: "célula animal",
  mitochondrion: "mitocondria", virus: "virus", chromosome: "cromosoma",
  trex: "tiranosaurio", spinosaurus: "espinosaurio", parasaurolophus: "parasaurolofo",
  stegosaurus: "estegosaurio", triceratops: "tricerátops", brachiosaurus: "braquiosaurio",
  ankylosaurus: "anquilosaurio", pterosaur: "pterosaurio", allosaurus: "alosaurio",
  velociraptor: "velocirraptor", pachycephalosaurus: "paquicefalosaurio", iguanodon: "iguanodonte",
  diplodocus: "diplodocus", dimetrodon: "dimetrodón", plesiosaur: "plesiosaurio",
  mosasaurus: "mosasaurio", ammonite: "amonite", bacterium: "bacteria", jellyfish: "medusa",
  heartorgan: "corazón humano", eyeball: "ojo", diatom: "diatomea", rose: "rosa",
  succulent: "suculenta", seahorse: "caballito de mar", octopus: "pulpo", wolf: "lobo",
  horse: "caballo", peacock: "pavo real", sittingcat: "gato sentado", teapot: "tetera",
  sun: "sol", bigfoot: "Pie Grande", greyalien: "extraterrestre", seaserpent: "serpiente marina",
  wendigo: "wendigo", flatwoods: "monstruo de Flatwoods", nessie: "Nessie", mothman: "Mothman",
  chupacabra: "chupacabras", kraken: "kraken", yeti: "yeti", ufo: "ovni",
  jerseydevil: "diablo de Jersey", thunderbird: "pájaro del trueno", jackalope: "jackalope",
  beetle: "escarabajo", flask: "matraz", sprout: "brote", amoeba: "ameba",
  tardigrade: "tardígrado", deathworm: "gusano de la muerte", frogman: "hombre rana",
  goblin: "duende", owlman: "hombre búho", snowflake: "copo de nieve", bell: "campana",
  candle: "vela", pine: "pino de Navidad", reindeer: "reno", sleepycat: "gato dormido", playfulcat: "gato juguetón",
  loafcat: "gato hogaza", boxcat: "gato en su caja", cupcat: "gato en la taza", mooncat: "gato en la luna", catface: "cara de gato",
  bauble: "esfera de Navidad", snowman: "muñeco de nieve", gingerbread: "galleta de jengibre", gift: "regalo", stocking: "bota de Navidad", wreath: "corona de Navidad",
  swan: "cisne", toucan: "tucán", flamingo: "flamenco", parrot: "loro", crab: "cangrejo",
  nightcrawler: "caminante nocturno", ningen: "ningen", kappa: "kappa", troll: "trol",
  dogman: "hombre lobo", bunyip: "bunyip", mapinguari: "mapinguarí", thylacine: "tilacino", ahool: "murciélago Ahool",
  // Figuras geométricas del motor 3.6 (figurePlay.js y figureNature.js).
  catsit: "gato sentado de perfil", catlow: "gato de planos", catdiamond: "retrato de gato en rombo", catscarf: "gato con bufanda", catbow: "gato con pajarita",
  cathalf: "gato de círculos", catblock: "gato de bloques", catpear: "gato de cola redonda", catstretch: "gato estirándose", catwalk: "gato caminando", catarch: "gato arqueado",
  catyarn: "gato con ovillo", catwindow: "gato en la ventana", catbowl: "gato con pecera", catpair: "pareja de gatos",
  kidrocket: "cohete", kidbus: "autobús", kidhouse: "casita", kidkite: "cometa", kidboat: "velero", kidduck: "patito", kidbunny: "conejo de bloques", kidmonster: "monstruo de tres ojos", kidrobot: "robot", kidtrain: "tren",
  ginghouse: "casa de jengibre", sleigh: "trineo", candycane: "bastones de caramelo", xstar: "estrella de Belén", xlantern: "farol", cocoa: "taza de chocolate", xtrees: "bosque de pinos", xdove: "paloma de la paz",
  poinsettia: "flor de Nochebuena", santa: "Papá Noel", elf: "elfo", angel: "ángel", nutcracker: "cascanueces",
  dolphin: "delfín", shark: "tiburón", orca: "orca", manta: "mantarraya", pufferfish: "pez globo", angelfish: "pez ángel", anglerfish: "pez linterna", swordfish: "pez espada", moray: "morena",
  lobster: "langosta", starfish: "estrella de mar", urchin: "erizo de mar", scallop: "concha", coralreef: "arrecife de coral",
  eagle: "águila", raven: "cuervo", heron: "garza", crane: "grulla", pelican: "pelícano", swallow: "golondrina", rooster: "gallo", duckpond: "pato en el estanque", ostrich: "avestruz", kiwibird: "kiwi",
  quetzal: "quetzal", cardinal: "cardenal", woodpecker: "pájaro carpintero", cockatoo: "cacatúa",
  lungs: "pulmones", kidney: "riñón", leafvein: "hoja y nervaduras", fungi: "hongos", metamorph: "metamorfosis", microscope: "microscopio", phage: "bacteriófago",
  carnotaurus: "carnotauro", therizino: "terizinosaurio", compy: "compsognathus", archaeopteryx: "arqueópterix", ichthyosaur: "ictiosaurio", hatchling: "cría en su huevo", trilobite: "trilobite", fossilskull: "cráneo fósil",
  // Insectos geométricos (figureInsects.js).
  ladybug: "mariquita", bee: "abeja", wasp: "avispa", stagbeetle: "ciervo volante", rhinobeetle: "escarabajo rinoceronte", hercules: "escarabajo hércules", scarab: "escarabajo sagrado", weevil: "gorgojo", longhorn: "escarabajo longicornio", ant: "hormiga",
  spider: "araña", cicada: "cigarra", fly: "mosca", mantis: "mantis religiosa", grasshopper: "saltamontes", caterpillar: "oruga", damselfly: "caballito del diablo", mothgeo: "polilla geométrica", leafbug: "insecto hoja", firefly: "luciérnaga",
  tarot00: "el Loco",
  tarot01: "el Mago",
  tarot02: "la Sacerdotisa",
  tarot03: "la Emperatriz",
  tarot04: "el Emperador",
  tarot05: "el Hierofante",
  tarot06: "los Enamorados",
  tarot07: "el Carro",
  tarot08: "la Fuerza",
  tarot09: "el Ermitaño",
  tarot10: "la Rueda de la Fortuna",
  tarot11: "la Justicia",
  tarot12: "el Colgado",
  tarot13: "la Muerte",
  tarot14: "la Templanza",
  tarot15: "el Diablo",
  tarot16: "la Torre",
  tarot17: "la Estrella",
  tarot18: "la Luna",
  tarot19: "el Sol",
  tarot20: "el Juicio",
  tarot21: "el Mundo",
};

// Baraja: «as de bastos»… y las mismas cartas en el estilo oscuro (tarotx…).
["bastos", "copas", "espadas", "oros"].forEach((suit) => ["as", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "sota", "caballero", "reina", "rey"]
  .forEach((rank, i) => { FIGURE_NAMES_ES[`tarot${suit[0]}${String(i + 1).padStart(2, "0")}`] = `${rank} de ${suit}`; }));
for (const id of Object.keys(FIGURE_NAMES_ES).filter((k) => k.startsWith("tarot"))) FIGURE_NAMES_ES[id.replace("tarot", "tarotx")] = FIGURE_NAMES_ES[id];
// Láminas con cartela (figureSeries.js), en el mismo orden.
["templo clásico", "catedral", "puente", "rascacielos", "figura", "busto", "el pensador", "martillo y cincel", "caballete", "paleta", "retrato", "bodegón", "guitarra", "piano", "trompeta", "disco",
  "libro y pluma", "máquina de escribir", "torre de libros", "la lectora", "bailarina", "tango", "zapatillas de ballet", "flamenco", "cámara de cine", "claqueta", "rollo de película", "palomitas"]
  .forEach((n, i) => { FIGURE_NAMES_ES[`art${String(i + 1).padStart(2, "0")}`] = n; });
["pirámide de Guiza", "jardines de Babilonia", "templo de Artemisa", "estatua de Zeus", "mausoleo de Halicarnaso", "coloso de Rodas", "faro de Alejandría", "Gran Muralla China", "Petra", "Coliseo", "Chichén Itzá", "Machu Picchu", "Taj Mahal", "Cristo Redentor",
  "Acrópolis de Atenas", "Alhambra", "Angkor Wat", "torre Eiffel", "Santa Sofía", "pagoda de Kiyomizu", "moáis de Rapa Nui", "Neuschwanstein", "estatua de la Libertad", "Stonehenge"]
  .forEach((n, i) => { FIGURE_NAMES_ES[`wonder${String(i + 1).padStart(2, "0")}`] = n; });

Object.assign(FIGURE_NAMES_ES, SILHOUETTE_NAMES_ES);
export const figureNameEs = (id) => FIGURE_NAMES_ES[id] || String(id || "").replace(/[_-]+/g, " ").trim();
