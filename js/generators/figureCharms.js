/**
 * figureCharms.js — objetos pequeños que rellenan los huecos alrededor de las
 * cartas y láminas (motor 3.5), propios de cada tema: notas en Música, palmeras
 * en Guiza, copas en el palo de copas…
 * El nivel manda: en los fáciles, pocos, grandes y de una sola pieza; en los
 * difíciles, más, menores, con facetas, doble contorno y bolitas sueltas.
 */
import * as K from "./tarotKit.js";

const { at, box, range, both, strip, D } = K;
const T = (...p) => [p];
const polar = (x, y, r, a) => [x + Math.sin(a * D) * r, y - Math.cos(a * D) * r];
const dot = (x, y, r, n = 10) => [range(n, (i) => polar(x, y, r, (360 * (i + 0.5)) / n))];
const petals = (n, w = 0.26, a0 = -90, a1 = 90) => range(n, (i) => at(T([0, 0], [w, -0.55], [0, -1], [-w, -0.55]), 0, 0, 1, (a0 + ((a1 - a0) * i) / (n - 1)) * D)[0]);
const note = [...dot(-0.24, 0.66, 0.3), ...box(-0.06, -0.86, 0.08, 0.64), ...T([0.08, -0.86], [0.56, -0.5], [0.5, -0.12], [0.08, -0.5])];
const CHARMS = {
  // Música
  note, notes: [...dot(-0.6, 0.6, 0.27), ...dot(0.5, 0.42, 0.27), ...box(-0.45, -0.6, -0.31, 0.58), ...box(0.65, -0.78, 0.79, 0.4), ...T([-0.45, -0.7], [0.79, -0.9], [0.79, -0.6], [-0.45, -0.4])],
  pick: both(T([0, -0.7], [0.5, -0.66], [0.72, -0.4], [0.3, 0.6], [0, 0.86])),
  drum: [...range(4, (i) => [[-0.8 + i * 0.4, -0.34], [-0.4 + i * 0.4, -0.34], [-0.6 + i * 0.4, 0.5]]), ...range(3, (i) => [[-0.6 + i * 0.4, 0.5], [-0.4 + i * 0.4, -0.34], [-0.2 + i * 0.4, 0.5]]), ...T([-0.8, -0.34], [-0.6, 0.5], [-0.8, 0.5]), ...T([0.8, -0.34], [0.8, 0.5], [0.6, 0.5]), ...T([-0.9, 0.5], [0.9, 0.5], [0.9, 0.72], [-0.9, 0.72]), ...T([-0.9, -0.56], [0.9, -0.56], [0.9, -0.34], [-0.9, -0.34])],
  bell: [...both(T([0, -0.8], [0.26, -0.66], [0.5, 0.4], [0, 0.4])), ...box(-0.7, 0.4, 0.7, 0.6), ...T([-0.16, 0.6], [0.16, 0.6], [0, 0.84])],
  // Arquitectura
  column: [...box(-0.7, -1, 0.7, -0.74), ...box(-0.4, -0.74, 0, 0.74), ...box(0, -0.74, 0.4, 0.74), ...box(-0.7, 0.74, 0.7, 1)],
  arch: K.archway(0.62, -0.8, 0.8, 0.2),
  square: [...T([-0.8, -0.9], [-0.44, -0.54], [-0.44, 0.44], [-0.8, 0.8]), ...T([-0.8, 0.8], [-0.44, 0.44], [0.54, 0.44], [0.9, 0.8]), ...T([-0.8, -0.9], [0.9, 0.8], [0.54, 0.44], [-0.44, -0.54])],
  compass: [...both(T([0, -0.6], [0.16, -0.66], [0.62, 0.9], [0.44, 0.7])), ...dot(0, -0.74, 0.2, 8)],
  house: [...T([-0.9, -0.1], [0, -0.86], [0.9, -0.1]), ...box(-0.66, -0.1, 0, 0.8), ...box(0, -0.1, 0.66, 0.8)],
  // Escultura
  chisel: [...box(-0.2, -1, 0.2, -0.3), ...box(-0.12, -0.3, 0.12, 0.6), ...T([-0.12, 0.6], [0.12, 0.6], [0.24, 1], [-0.24, 1])],
  hammer: K.HAMMER, vase: [...both(T([0, -0.9], [0.34, -0.9], [0.2, -0.56], [0, -0.56])), ...both(T([0, -0.56], [0.2, -0.56], [0.6, 0.0], [0, 0.0])), ...both(T([0, 0], [0.6, 0], [0.26, 0.9], [0, 0.9]))],
  cube: [...T([0, -0.9], [0.8, -0.46], [0, 0], [-0.8, -0.46]), ...T([-0.8, -0.46], [0, 0], [0, 0.9], [-0.8, 0.46]), ...T([0, 0], [0.8, -0.46], [0.8, 0.46], [0, 0.9])],
  // Pintura
  brush: [...box(-0.1, -0.16, 0.1, 1), ...box(-0.16, -0.44, 0.16, -0.16), ...T([-0.18, -0.44], [0, -1], [0.18, -0.44])],
  drop: both(T([0, -0.9], [0.52, 0.1], [0.4, 0.6], [0, 0.8])),
  frame: [...T([-0.8, -0.9], [0.8, -0.9], [0.5, -0.6], [-0.5, -0.6]), ...T([0.8, -0.9], [0.8, 0.9], [0.5, 0.6], [0.5, -0.6]), ...T([0.8, 0.9], [-0.8, 0.9], [-0.5, 0.6], [0.5, 0.6]), ...T([-0.8, 0.9], [-0.8, -0.9], [-0.5, -0.6], [-0.5, 0.6])],
  tube: [...T([-0.46, -0.9], [0.46, -0.9], [0.4, 0.44], [-0.4, 0.44]), ...T([-0.4, 0.44], [0.4, 0.44], [0.16, 0.66], [-0.16, 0.66]), ...box(-0.2, 0.66, 0.2, 0.96)],
  // Literatura
  book: [...both(T([0, -0.3], [0.96, -0.56], [0.96, 0.34], [0, 0.6]))],
  quill: [...T([0, 0.96], [0.2, 0.0], [0.1, -0.96]), ...T([0, 0.96], [0.1, -0.96], [-0.2, -0.1])],
  ink: [...box(-0.26, -0.8, 0.26, -0.4), ...both(T([0, -0.4], [0.2, -0.4], [0.7, 0.1], [0.7, 0.7], [0, 0.7]))],
  scroll: [...box(-0.56, -0.7, 0.56, 0.7), ...box(-0.8, -0.94, 0.8, -0.66), ...box(-0.8, 0.66, 0.8, 0.94)],
  letter: [...T([-0.9, -0.6], [0.9, -0.6], [0, 0.14]), ...T([-0.9, -0.6], [0, 0.14], [-0.9, 0.6]), ...T([0.9, -0.6], [0.9, 0.6], [0, 0.14]), ...T([-0.9, 0.6], [0, 0.14], [0.9, 0.6])],
  // Danza
  fan: [...range(6, (i) => [[0, 0.1], polar(0, 0.1, 1, -81 + i * 27), polar(0, 0.1, 1, -54 + i * 27)]), ...T([-0.08, 0.1], [0.08, 0.1], [0, 0.42])], bow: [...both(T([0.1, -0.12], [0.9, -0.56], [0.9, 0.4], [0.1, 0.12])), ...box(-0.14, -0.2, 0.14, 0.2), ...both(T([0.02, 0.2], [0.16, 0.2], [0.5, 0.9], [0.2, 0.9]))],
  slipper: [...T([-0.4, -0.9], [0.4, -0.9], [0.44, 0.3], [-0.44, 0.3]), ...T([-0.44, 0.3], [0.44, 0.3], [0.2, 0.96], [-0.2, 0.96])],
  // Cine
  film: range(3, (i) => box(-0.96 + i * 0.64, -0.44, -0.32 + i * 0.64, 0.44)[0]),
  ticket: [...T([-0.95, -0.4], [0.3, -0.4], [0.3, 0.4], [-0.95, 0.4]), ...T([0.3, -0.4], [0.95, -0.4], [0.95, 0.4], [0.3, 0.4])],
  clap: [...box(-0.84, -0.1, 0.84, 0.8), ...at(range(3, (i) => [[i * 0.56, 0], [i * 0.56 + 0.12, -0.3], [i * 0.56 + 0.68, -0.3], [i * 0.56 + 0.56, 0]]), -0.84, -0.18, 1, -14 * D)],
  megaphone: [...T([-0.7, -0.2], [0.6, -0.66], [0.6, 0.66], [-0.7, 0.2]), ...box(0.6, -0.76, 0.8, 0.76), ...box(-0.96, -0.16, -0.7, 0.16)],
  // Cielo, plantas y animales
  sun: K.SUN, moon: K.MOON, cloud: K.CLOUD, star4: K.star(4, 0.36), star5: K.star(5, 0.46), star8: K.star(8, 0.5), snow: K.star(6, 0.4), bolt: K.BOLT, flame: at(K.FLAME, 0, 0.1), heart: K.HEART,
  leaf: both(T([0, 0.9], [0.44, 0.1], [0, -0.9])), branch: [...box(-0.05, -0.5, 0.05, 1), ...T([0, -0.4], [0.2, -0.74], [0, -1.1], [-0.2, -0.74]), ...range(4, (i) => at(T([0, 0], [0.22, -0.3], [0, -0.66], [-0.22, -0.3]), 0, i < 2 ? 0.5 : 0, 1, (i % 2 ? 1 : -1) * 58 * D)[0])], flower: K.FLOWER, rose: K.ROSE, lotus: [...petals(5, 0.24, -80, 80)],
  tulip: [...both(T([0, -0.3], [0.5, -0.9], [0.4, -0.1], [0, 0.16])), ...box(-0.06, 0.16, 0.06, 0.96)],
  palm: [...strip([[0, 1, 0.09], [0, -0.1, 0.08]]), ...range(5, (i) => at(T([0, 0], [0.2, -0.34], [0, -0.84], [-0.2, -0.34]), 0, -0.1, 1, [-104, -52, 0, 52, 104][i] * D)[0])],
  pine: [...T([-0.6, 0.7], [0, -0.2], [0.6, 0.7]), ...T([-0.5, 0.2], [0, -0.96], [0.5, 0.2]), ...box(-0.1, 0.7, 0.1, 1)],
  cactus: [...box(-0.18, -0.9, 0.18, 0.96), ...box(0.18, 0.0, 0.62, 0.26), ...box(0.38, -0.5, 0.62, 0.0), ...box(-0.62, -0.1, -0.18, 0.16), ...box(-0.62, -0.6, -0.38, -0.1)],
  bird: K.DOVE, fish: K.FISH, moth: K.MOTH, cat: K.CAT, shell: at(K.SHELL, 0, 0), lizard: K.LIZARD,
  llama: [...T([-0.8, -0.1], [0.4, -0.1], [0.4, 0.4], [-0.7, 0.4]), ...box(-0.7, 0.4, -0.46, 1), ...box(0.14, 0.4, 0.38, 1), ...T([0.1, -0.1], [0.2, -0.9], [0.5, -0.9], [0.4, 0.1]), ...T([0.2, -0.96], [0.5, -1], [0.9, -0.8], [0.84, -0.6], [0.3, -0.6]), ...T([0.24, -0.94], [0.26, -1.24], [0.42, -0.98])],
  // Objetos del mundo
  boat: [...T([-1, 0.3], [1, 0.3], [0.6, 0.8], [-0.6, 0.8]), ...T([-0.06, -0.96], [-0.06, 0.2], [-0.8, 0.2]), ...T([0.08, -0.7], [0.7, 0.2], [0.08, 0.2])],
  wave: K.sea(-1, 1, -0.3, 0.7, 3), shield: both(T([0, -0.9], [0.7, -0.7], [0.6, 0.3], [0, 0.96])), helmet: [...K.pie(8, 0.7).slice(2, 6).map((f) => f.map(([a, b]) => [a, -b])), ...T([-0.7, 0], [0.7, 0], [0.7, 0.3], [-0.7, 0.3]), ...T([-0.2, -0.66], [0.2, -0.66], [0.1, -1], [-0.1, -1])],
  lantern: [...box(-0.3, -0.9, 0.3, -0.7), ...both(T([0, -0.7], [0.36, -0.7], [0.72, 0], [0.36, 0.7], [0, 0.7])), ...box(-0.3, 0.7, 0.3, 0.9)],
  pyramid: [...T([-0.96, 0.7], [0, -0.8], [0.3, 0.7]), ...T([0.3, 0.7], [0, -0.8], [0.96, 0.7])], corn: [...both(T([0, -0.96], [0.3, -0.5], [0.26, 0.4], [0, 0.5])), ...both(T([0, 0.96], [0.1, 0.3], [0.66, -0.16], [0.4, 0.6]))],
  umbrella: [...range(4, (i) => [[0, -0.2], polar(0, -0.1, 0.9, -90 + i * 45), polar(0, -0.1, 0.9, -45 + i * 45)]), ...box(-0.06, -0.2, 0.06, 0.96)],
  torch: [...T([-0.4, -0.2], [0.4, -0.2], [0.14, 1], [-0.14, 1]), ...T([-0.3, -0.26], [0, -1], [0.3, -0.26])], crown: K.CROWN, stone: [...box(-0.7, -0.4, -0.3, 0.8), ...box(0.3, -0.4, 0.7, 0.8), ...box(-0.9, -0.76, 0.9, -0.4)],
  // Coliseo y arcanos
  sword: K.SWORD, key: K.KEY,
  // Tarot oscuro
  skull: K.SKULL, bat: K.BAT, raven: K.FALCON, candle: K.CANDLE, coffin: K.COFFIN,
  tomb: [...both(T([0, -0.9], [0.4, -0.74], [0.6, -0.4], [0.6, 0.7], [0, 0.7])), ...box(-0.84, 0.7, 0.84, 0.94)],
  spider: [...at(both(T([0, -0.5], [0.34, -0.3], [0.4, 0.2], [0, 0.56])), 0, 0), ...[-1, 1].flatMap((m) => [[0.24, -0.26, 0.96, -0.86], [0.3, 0.06, 1.06, 0.0], [0.24, 0.3, 0.96, 0.9]].map(([a, b, c, d]) => [[a * m, b - 0.08], [c * m, d - 0.05], [c * m, d + 0.05], [a * m, b + 0.08]]))],
  eye: [...both(T([0, -0.5], [0.5, -0.36], [1, 0], [0, 0])), ...both(T([0, 0.5], [0.5, 0.36], [1, 0], [0, 0]))],
  potion: [...box(-0.2, -1, 0.2, -0.8), ...box(-0.13, -0.8, 0.13, -0.3), ...both(T([0, -0.3], [0.13, -0.3], [0.62, 0.3], [0, 0.3])), ...both(T([0, 0.3], [0.62, 0.3], [0.5, 0.86], [0, 0.86]))],
  thorn: [...strip([[-0.1, 1, 0.07], [0.12, 0.3, 0.07], [-0.1, -0.4, 0.06], [0.06, -1, 0]]), ...T([0.1, 0.6], [0.56, 0.44], [0.16, 0.36]), ...T([0.04, 0.2], [-0.46, 0.06], [0, -0.04]), ...T([-0.06, -0.3], [0.4, -0.5], [-0.06, -0.56])],
  hourglass: [...box(-0.6, -1, 0.6, -0.8), ...box(-0.6, 0.8, 0.6, 1), ...T([-0.5, -0.8], [0.5, -0.8], [0.06, 0], [-0.06, 0]), ...T([-0.06, 0], [0.06, 0], [0.5, 0.8], [-0.5, 0.8])],
};
// Trazos que se dibujan siempre, también en el nivel liso: sin ellos no se reconoce.
const TOP = { skull: K.SKULL_EYES, eye: dot(0, 0, 0.34), coffin: K.COFFIN_CROSS, tomb: at(K.COFFIN_CROSS, 0, 0.1, 1.1), raven: dot(0.28, -0.72, 0.07, 6) };
// Centrado y con radio 1.
const UNIT = Object.fromEntries(Object.entries(CHARMS).map(([k, faces]) => {
  const p = faces.flat(), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const r = Math.max(...p.map(([a, b]) => Math.hypot(a - cx, b - cy)));
  const unit = (list) => list.map((f) => f.map(([a, b]) => [(a - cx) / r, (b - cy) / r]));
  return [k, { faces: unit(faces), top: unit(TOP[k] || []) }];
}));

const ART_SETS = ["column arch square compass house", "chisel hammer vase cube", "brush drop frame tube", "note notes pick drum bell", "book quill ink scroll letter", "fan bow slipper rose", "film ticket clap megaphone star5"];
const WONDER_SETS = [
  "palm pyramid cat sun", "flower leaf palm vase", "column vase branch moon", "bolt cloud branch crown", "column vase shield branch", "boat fish wave sun", "boat fish star4 shell", // antiguas
  "cloud lantern pine bird", "cactus vase sun lizard", "shield helmet branch sword", "corn bird sun lizard", "llama cloud sun corn", "lotus leaf moon star8", "palm bird cloud wave", // modernas
  "branch vase column bird", "star8 leaf moon arch", "lotus leaf drop bird", "umbrella heart cloud flower", "tulip moon star8 bird", "flower fan lantern leaf", "fish shell wave palm", "pine snow crown bird", "star5 boat torch bird", "moon sun leaf stone", // patrimonio
];
// Sin texto, la cuenta del palo identifica la carta: su símbolo no se repite aquí.
const SUIT_SETS = { b: "torch leaf flame sun", c: "fish drop shell wave", e: "cloud bird moth shield", o: "flower leaf tulip corn" };
const DARK_SETS = { b: "skull candle thorn bat", c: "spider potion skull thorn", e: "raven bat coffin eye", o: "tomb skull moth spider", m: "skull bat candle moon eye coffin raven hourglass" };
export function charmsFor(id) {
  if (id.startsWith("tarotx")) return DARK_SETS[/\D/.test(id[6]) ? id[6] : "m"].split(" ");
  const n = Number(id.slice(-2)), suit = (id.match(/^tarot([bceo])\d/) || [])[1];
  return (id.startsWith("art") ? ART_SETS[Math.floor((n - 1) / 4)] : id.startsWith("wonder") ? WONDER_SETS[n - 1] : suit ? SUIT_SETS[suit] : "star8 moon sun crown key rose star4").split(" ");
}
export const CHARM_NAMES = Object.keys(UNIT);

const mix = (a, b, t) => a + (b - a) * t;
// ¿Cabe la punta de un lápiz en la cara? Si no, el objeto se deja de una pieza.
const roomy = (f, stroke) => {
  let A = 0, P = 0;
  f.forEach(([a, b], i) => { const [c, d] = f[(i + 1) % f.length]; A += a * d - c * b; P += Math.hypot(c - a, d - b); });
  A = Math.abs(A) / 2;
  return A > 5 && (2 * A) / P > 0.7 + stroke * 0.7;
};
// dist(x, y): distancia libre alrededor del punto (≤ 0 dentro de algo).
// Devuelve el SVG; cada pieza es una forma cerrada con fondo blanco.
export function placeCharms(rng, frame, { names, dist, level, stroke }) {
  const L = level === null ? 0.5 : level, pad = 2.6, rMax = mix(17, 13, L), rMin = mix(7.5, 5, L), max = Math.round(mix(6, 16, L));
  const ink = "#000", out = [], cells = [], step = 3;
  for (let y = frame.y0 + step; y < frame.y1; y += step) for (let x = frame.x0 + step; x < frame.x1; x += step) { const d = dist(x, y); if (d > 2) cells.push({ x, y, d }); }
  const best = () => cells.reduce((b, q) => (!b || q.d > b.d ? q : b), null);
  const take = (c, r) => { for (const q of cells) q.d = Math.min(q.d, Math.hypot(q.x - c.x, q.y - c.y) - r); };
  const path = (p, fill, st, sw) => `<path d="M ${p.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(" L ")} Z" fill="${fill}" stroke="${st}" stroke-width="${sw.toFixed(2)}" stroke-linejoin="round"/>`;
  const used = names.map(() => []), start = Math.floor(rng() * names.length);
  for (let i = 0; i < max; i++) {
    const c = best();
    if (!c || c.d < rMin + pad) break;
    const R = Math.min(rMax * (0.86 + rng() * 0.14), c.d - pad), double = L > 0.66 && R > 9.5, r = double ? R - 2.2 : R;
    // El objeto menos repetido y, a igualdad, el que tiene más lejos a su gemelo.
    const far = (j) => -1000 * used[j].length + Math.min(999, ...used[j].map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
    const j = range(names.length, (n) => (start + n) % names.length).reduce((b, n) => (far(n) > far(b) ? n : b)), k = names[j];
    used[j].push({ x: c.x, y: c.y });
    const tilt = (rng() - 0.5) * 0.5, faces = at(UNIT[k].faces, c.x, c.y, r, tilt), facets = L >= 0.34 && R > 6.5 && faces.filter((f) => !roomy(f, stroke)).length <= faces.length * 0.12;
    // Contorno común por debajo; las facetas, finas y encima.
    if (double) out.push(...faces.map((f) => path(f, "#fff", ink, stroke * 2 + 4.1)), ...faces.map((f) => path(f, "#fff", "#fff", stroke * 2 + 3.4)));
    out.push(`<g data-charm="${k}">`, ...faces.map((f) => path(f, "#fff", ink, stroke * (facets ? 2 : 2.4))), ...faces.map((f) => (facets ? path(f, "#fff", "#000", stroke * 0.55) : path(f, "#fff", "#fff", 0.5))), ...at(UNIT[k].top, c.x, c.y, r, tilt).map((f) => path(f, "#fff", ink, stroke * 0.7)), "</g>");
    take(c, R);
  }
  // Bolitas de remate, solo en los niveles altos.
  for (let i = 0; i < Math.round(mix(-6, 10, L)); i++) {
    const c = best();
    if (!c || c.d < 3.6) break;
    const r = Math.min(3, c.d - 1.6);
    out.push(path(range(14, (j) => polar(c.x, c.y, r, (360 * j) / 14)), "#fff", ink, stroke * 0.8));
    take(c, r + 3);
  }
  return out.join("");
}
