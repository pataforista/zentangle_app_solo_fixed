/**
 * figureScience.js — biología redibujada (motor 3.1): ADN, neurona, cerebro,
 * bacteria, ojo y escarabajo. Piezas anchas, de contorno claro, que llenan la
 * página en vertical. Mismo formato que FIGURES.
 */
import { ell } from "./figureGeometry.js";
import { S, L, lines, dot, both, symS, limb, U, lumpy, line, det, st } from "./figureShapes.js";

const W = "#fff", PI = Math.PI, TAU = PI * 2;
const any = (c) => ({ cmds: c, tangle: "any" });
const round = (c) => ({ cmds: c, tangle: "round" });
const up = PI / 2;

/* ---------- ADN: dos cintas que se cruzan y pares de bases partidos en dos ---------- */
const DNA_P = 0.84, DNA_A = 0.52, DNA_W = 0.1; // paso entre cruces, amplitud y media anchura de cinta
const helix = (m, y0, y1) => {
  const n = 18, a = [], b = [], x = (y) => m * DNA_A * Math.sin((y / DNA_P) * PI);
  for (let k = 0; k <= n; k++) {
    const y = y0 + ((y1 - y0) * k) / n, dx = (m * DNA_A * PI / DNA_P) * Math.cos((y / DNA_P) * PI), d = Math.hypot(dx, 1), end = k % n === 0 ? 1 : 0;
    a.push([x(y) - DNA_W / d, y + (DNA_W * dx) / d, end]); b.push([x(y) + DNA_W / d, y - (DNA_W * dx) / d, end]);
  }
  return S([...a, ...b.reverse()]);
};
const DNA_CUT = DNA_P / 2, DNA_END = 1.16;
const DNA_OVER = [helix(1, -DNA_CUT, DNA_CUT), helix(-1, -DNA_END, -DNA_CUT), helix(-1, DNA_CUT, DNA_END)];
const DNA_UNDER = [helix(-1, -DNA_CUT, DNA_CUT), helix(1, -DNA_END, -DNA_CUT), helix(1, DNA_CUT, DNA_END)];
const DNA_RUNGS = [-1, 1].flatMap((s) => [0.24, 0.42, 0.6].flatMap((v) => {
  const y = v * s, w = DNA_A * Math.abs(Math.sin((y / DNA_P) * PI)), r = 0.06, j = 0.05 * (v === 0.42 ? -1 : 1);
  return [S([[-w, y - r, 1], [j, y - r, 1], [j + 0.05, y], [j, y + r, 1], [-w, y + r, 1]]), S([[w, y - r, 1], [j, y - r, 1], [j + 0.05, y], [j, y + r, 1], [w, y + r, 1]])];
}));

/* ---------- Neurona: cuerpo estrellado, axón con vainas y botones ---------- */
const branch = (a, b, c, d) => [limb([[0, -0.42], a, b], [0.17, 0.1, 0.05]), limb([a, c], [0.075, 0.042]), ...(d ? [limb([b, d], [0.05, 0.035])] : [])];
const NEU_SOMA = U(S([[-0.34, -0.44], [-0.2, -0.7], [0.12, -0.72], [0.34, -0.48], [0.22, -0.2], [0, -0.06], [-0.22, -0.2]]),
  ...branch([-0.42, -0.72], [-0.84, -0.84], [-0.5, -1.1]), ...branch([0.4, -0.74], [0.82, -0.9], [0.44, -1.12]), ...branch([-0.46, -0.36], [-0.88, -0.36], [-0.74, -0.08]), ...branch([0.46, -0.36], [0.88, -0.44], [0.78, -0.12]),
  limb([[0, -0.3], [0, 0.0], [0.02, 0.14]], [0.16, 0.075, 0.06]));
const NEU_AXON = limb([[0, -0.1], [0.04, 0.2], [-0.04, 0.5], [0.0, 0.82]], [0.055, 0.05, 0.05, 0.05]);
const NEU_SHEATH = [[0.03, 0.18], [0.0, 0.42], [-0.02, 0.66]].map(([x, y]) => ell(x, y, 0.135, 0.105));
const NEU_ENDS = U(...[[-0.62, 0.98], [-0.24, 1.1], [0.2, 1.1], [0.6, 0.98]].map(([x, y]) => limb([[0, 0.76], [x * 0.5, 0.88], [x, y]], [0.06, 0.05, 0.045])));
const NEU_BUTTONS = [[-0.68, 1.0], [-0.26, 1.16], [0.22, 1.16], [0.66, 1.0]].map(([x, y]) => ell(x, y, 0.095));

/* ---------- Cerebro: lóbulos esponjosos, cerebelo a rayas y tronco ---------- */
const BR_FRONT = lumpy(S([[-1.0, 0.06], [-0.98, -0.36], [-0.7, -0.68], [-0.28, -0.8], [-0.04, -0.62], [-0.12, -0.24], [-0.34, 0.06], [-0.68, 0.2]]), 13, 0.06);
const BR_PARIET = lumpy(S([[-0.12, -0.74], [0.24, -0.84], [0.6, -0.7], [0.78, -0.42], [0.5, -0.16], [0.1, -0.08], [-0.16, -0.26]]), 11, 0.06);
const BR_OCCIP = lumpy(S([[0.56, -0.44], [0.84, -0.46], [1.0, -0.16], [0.96, 0.14], [0.7, 0.24], [0.48, 0.06], [0.44, -0.2]]), 9, 0.055);
const BR_TEMP = lumpy(S([[-0.62, 0.22], [-0.44, 0.02], [0.0, -0.08], [0.42, -0.04], [0.6, 0.14], [0.36, 0.34], [-0.06, 0.46], [-0.46, 0.42]]), 12, 0.055);
const BR_CEREB = S([[0.26, 0.4], [0.42, 0.22], [0.72, 0.18], [0.92, 0.32], [0.9, 0.54], [0.66, 0.68], [0.38, 0.62]]);
const BR_STEM = S([[0.02, 0.36, 1], [0.08, 0.64], [0.18, 1.0, 1], [0.42, 0.96, 1], [0.36, 0.64], [0.36, 0.36, 1]]);

/* ---------- Bacteria: cápsula, pelitos con punta redonda y flagelos ---------- */
const BAC = limb([[0, -0.62], [0.03, -0.2], [0.0, 0.3]], [0.42, 0.44, 0.42]), BAC_IN = limb([[0, -0.62], [0.03, -0.2], [0.0, 0.3]], [0.31, 0.33, 0.31]);
const BAC_PILI = [-0.86, -0.62, -0.38, -0.14, 0.1, 0.34, 0.56].flatMap((y, k) => [-1, 1].map((m) => { const x = k === 0 || k === 6 ? 0.33 : 0.4, dy = (k - 3) * 0.035; return U(limb([[x * m, y], [(x + 0.2) * m, y + dy]], [0.034, 0.034]), ell((x + 0.24) * m, y + dy * 1.2, 0.058)); }));
const BAC_FLAG = [-0.2, 0, 0.2].map((x, k) => limb(Array.from({ length: 9 }, (_, i) => [x * (1 + i * 0.16) + 0.07 * Math.sin(i * 1.3 + k), 0.6 + i * 0.075]), Array.from({ length: 9 }, (_, i) => 0.05 - i * 0.002)));
const BAC_DNA = lumpy(S([[-0.14, -0.56], [0.12, -0.6], [0.2, -0.3], [0.1, -0.06], [0.18, 0.16], [0.02, 0.32], [-0.16, 0.18], [-0.1, -0.1], [-0.2, -0.32]]), 11, 0.04);

/* ---------- Ojo de frente: iris en gajos, párpado y pestañas ---------- */
const EY_ALMOND = S([[-1.0, 0.1, 1], [-0.62, -0.3], [0, -0.5], [0.62, -0.3], [1.0, 0.1, 1], [0.6, 0.38], [0, 0.5], [-0.6, 0.38]]);
const EY_LID = S([[-1.06, 0.02, 1], [-0.7, -0.46], [0, -0.74], [0.7, -0.46], [1.06, 0.02, 1], [0.62, -0.3], [0, -0.5], [-0.62, -0.3]]);
const EY_LASH = [-0.86, -0.58, -0.28, 0.02, 0.32, 0.62, 0.9].map((x) => { const y = -0.72 + 0.62 * Math.abs(x) ** 1.8, t = x * 0.36; return S([[x - 0.07, y + 0.08, 1], [x + t * 0.5 - 0.06, y - 0.16], [x + t, y - 0.36 + Math.abs(x) * 0.08, 1], [x + t * 0.5 + 0.08, y - 0.12], [x + 0.08, y + 0.08, 1]]); });
const wedge = (k, n, r0, r1) => { const a = (t, r) => [Math.cos(t) * r, Math.sin(t) * r], t0 = (k / n) * TAU, t1 = ((k + 1) / n) * TAU, tm = (t0 + t1) / 2; return S([[...a(t0, r0), 1], [...a(t0, r1), 1], a(tm, r1 * 1.0), [...a(t1, r1), 1], [...a(t1, r0), 1], a(tm, r0)]); };
const EY_IRIS = Array.from({ length: 10 }, (_, k) => wedge(k, 10, 0.2, 0.45));
const EY_LOW = [-0.5, -0.17, 0.17, 0.5].map((x) => { const y = 0.52 - x * x * 0.36; return S([[x, y + 0.04, 1], [x + 0.08, y + 0.2], [x, y + 0.29], [x - 0.08, y + 0.2]]); });

/* ---------- Escarabajo rinoceronte, visto desde arriba ---------- */
const BE_WING = both(S([[0.015, -0.24, 1], [0.32, -0.28], [0.56, -0.1], [0.62, 0.26], [0.5, 0.68], [0.24, 0.96], [0.015, 1.02, 1]]));
const BE_NECK = symS([[0, -0.6], [0.3, -0.58], [0.52, -0.42], [0.54, -0.24, 1], [0.28, -0.2], [0, -0.2]]);
const BE_HEAD = symS([[0, -0.86], [0.18, -0.84], [0.3, -0.7], [0.26, -0.54], [0, -0.5]]);
const BE_HORN = both(S([[0.06, -0.8, 1], [0.16, -0.98], [0.12, -1.2, 1], [0.34, -1.08], [0.36, -0.88], [0.24, -0.74, 1]]));
const leg = (...p) => both(limb(p, [0.07, 0.065, 0.055, 0.045]));
const BE_LEGS = [...leg([0.44, -0.36], [0.74, -0.54], [0.8, -0.8], [0.94, -0.92]), ...leg([0.54, 0.06], [0.82, 0.0], [0.98, 0.2], [1.1, 0.22]), ...leg([0.5, 0.5], [0.78, 0.56], [0.88, 0.84], [1.02, 0.94])];
const BE_SPOTS = both(ell(0.34, 0.1, 0.1)).concat(both(ell(0.3, 0.52, 0.085)));

export const SCIENCE = {
  dna: { rot: 0.12, parts: DNA_OVER.map((cmds, k) => ({ cmds, strings: st(up, [0, 0], k ? [1, 2] : [3, 4]) })), back: [...DNA_RUNGS.map(line), ...DNA_UNDER.map(any)], silhouette: [...DNA_OVER, ...DNA_UNDER, ...DNA_RUNGS], science: "bio", hide: true },
  neuron: { parts: [{ cmds: NEU_SOMA, strings: st(0.4, [2, 3], [2, 3]) }], back: [line(NEU_AXON), line(NEU_ENDS)], front: [...NEU_SHEATH.map(det), ...NEU_BUTTONS.map(line), round(ell(0, -0.44, 0.19)), line(ell(0, -0.44, 0.075))], silhouette: [NEU_SOMA, NEU_AXON, ...NEU_SHEATH, NEU_ENDS, ...NEU_BUTTONS], science: "bio", hide: true },
  brain: { parts: [{ cmds: BR_FRONT, strings: st(0.7, [1, 2], [1, 2]) }, { cmds: BR_PARIET, strings: st(0.2, [1, 1], [1, 2]) }, { cmds: BR_OCCIP, strings: st(1, [1, 1], [0, 1]) }], back: [line(BR_STEM), line(BR_CEREB)], front: [any(BR_TEMP)],
    deco: () => [lines(L([0.36, 0.34], [0.6, 0.25], [0.84, 0.3]), L([0.32, 0.44], [0.6, 0.35], [0.88, 0.4]), L([0.34, 0.54], [0.62, 0.46], [0.86, 0.51]), L([0.42, 0.62], [0.64, 0.57], [0.8, 0.6]))], silhouette: [BR_FRONT, BR_PARIET, BR_OCCIP, BR_TEMP, BR_CEREB, BR_STEM], science: "bio", hide: true },
  bacterium: { rot: 0.35, parts: [{ cmds: BAC, strings: st(up, [0, 0], [5, 6]) }], back: [...BAC_FLAG, ...BAC_PILI].map(line), front: [line(BAC_IN), any(BAC_DNA)], deco: () => [[-0.2, -0.76], [0.06, -0.8], [0.25, -0.62], [0.27, -0.06], [-0.22, 0.06], [0.2, 0.36], [-0.08, 0.48]].map(([x, y]) => dot(x, y, 0.045)), silhouette: [BAC, ...BAC_FLAG, ...BAC_PILI], science: "bio" },
  eyeball: { parts: [{ cmds: EY_LID, strings: st(0, [0, 0], [6, 7]) }], back: [...EY_LASH.map(line), ...EY_LOW.map(line)], front: [line(EY_ALMOND), ...EY_IRIS.map(det), line(ell(0, 0, 0.2))], deco: () => [{ cmds: ell(0, 0, 0.13), fill: W }, dot(0.12, -0.14, 0.075)], silhouette: [EY_LID, EY_ALMOND, ...EY_LASH, ...EY_LOW], science: "bio" },
  beetle: { parts: [...BE_WING.map((cmds, k) => ({ cmds, strings: st(k ? 0.6 : -0.6, [1, 2], [2, 3]) })), { cmds: BE_NECK, strings: st(0, [0, 0], [2, 3]) }], back: [...BE_LEGS.map(line), ...BE_HORN.map(line)], front: [line(BE_HEAD), ...BE_SPOTS.map(line)], deco: () => [dot(0.12, -0.7, 0.045), dot(-0.12, -0.7, 0.045)], silhouette: [...BE_WING, BE_NECK, BE_HEAD, ...BE_LEGS, ...BE_HORN], science: "bio", hide: true },
};
