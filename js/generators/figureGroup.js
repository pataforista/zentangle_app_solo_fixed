/**
 * figureGroup.js — composiciones de página con varias figuras (motor 3.7).
 *
 * Solo datos y sorteo: qué figuras van, en qué orden, dónde y de qué tamaño.
 * El dibujo lo hace generateZenScene (figure.js). Cada zona es [x, y, ancho,
 * alto] en fracción del marco; van de atrás adelante y la primera es siempre
 * la protagonista (la figura que le toca a la página).
 */
export const COMPOSITIONS = {
  // Una manda y tres acompañan, de mayor a menor.
  protagonista: [[0, 0, 0.88, 0.68], [0.54, 0.58, 0.46, 0.42], [0, 0.62, 0.42, 0.38], [0.32, 0.73, 0.32, 0.27]],
  // Dos con peso parecido, en diagonal.
  duo: [[0, 0, 0.82, 0.57], [0.2, 0.45, 0.8, 0.55]],
  // Tres en zigzag.
  trio: [[0, 0, 0.72, 0.46], [0.32, 0.29, 0.68, 0.44], [0, 0.57, 0.68, 0.43]],
  // Tamaño decreciente, como si se alejaran.
  escalera: [[0, 0, 0.8, 0.56], [0.36, 0.42, 0.64, 0.41], [0, 0.62, 0.5, 0.38], [0.58, 0.75, 0.38, 0.25]],
  // Una al centro y cuatro alrededor.
  constelacion: [[0.13, 0.19, 0.74, 0.6], [0, 0, 0.42, 0.29], [0.58, 0, 0.42, 0.29], [0, 0.71, 0.42, 0.29], [0.58, 0.71, 0.42, 0.29]],
  // Las pequeñas tapan un poco a la grande.
  superpuesta: [[0, 0, 1, 0.8], [0.5, 0.59, 0.5, 0.41], [0, 0.66, 0.46, 0.34]],
  // Tres muy juntas, en tamaños escalonados.
  reunion: [[0, 0, 0.84, 0.62], [0.36, 0.5, 0.64, 0.46], [0, 0.61, 0.48, 0.39]],
};
export const COMPOSITION_IDS = Object.keys(COMPOSITIONS);

const mix = (a, b) => { let h = Math.imul((a ^ (b + 0x9e3779b9)) >>> 0, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
const shuffle = (list, seed) => list.map((v, i) => [mix(seed, i + 1), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** ¿La página de figura n lleva varias? «some»: una de cada tres; «all»: todas. */
export const isGroupPage = (mode, n) => mode === "all" || (mode === "some" && Number.isInteger(n) && n % 3 === 2);

/**
 * Composición de una página. n: turno dentro del libro (las composiciones se
 * recorren todas antes de repetir); sin libro, decide la semilla.
 * Ninguna figura se repite en la página: con pocas disponibles solo se sortean
 * composiciones que alcancen a llenarse.
 */
export function planGroup({ seed, bookSeed = 0, n = null, main, pool, composition = null }) {
  const others = shuffle([...new Set(pool)].filter((f) => f !== main), mix(seed, 0x6705));
  const ids = COMPOSITION_IDS.filter((c) => COMPOSITIONS[c].length <= others.length + 1);
  const k = Number.isInteger(n) ? n : null, len = ids.length;
  if (!len) return null;
  const id = COMPOSITIONS[composition] ? composition
    : k === null ? ids[mix(seed, 0x6701) % len]
    : shuffle(ids, mix(bookSeed, 0x6702))[k % len];
  const flipX = mix(seed, 0x6703) % 2 === 1, flipY = mix(seed, 0x6704) % 2 === 1;
  const zones = COMPOSITIONS[id].slice(0, others.length + 1).map(([x, y, w, h]) => [flipX ? 1 - x - w : x, flipY ? 1 - y - h : y, w, h]);
  const figures = [main, ...others].slice(0, zones.length);
  return { id, zones, figures };
}
