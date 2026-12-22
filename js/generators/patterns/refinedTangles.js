// refinedTangles.js
// Tangles de formas cerradas: sin líneas encimadas ni huecos vacíos. Las listas
// de classic-, original- y boldTangles.js los toman de aquí por su id.
//
// Reglas de todos: cada arista se dibuja una sola vez, ninguna forma se cruza
// con otra y toda zona cerrada mide al menos ~1.3 × la separación (cabe la
// punta de un rotulador).
import { PathBuilder } from "../../core/pathBuilder.js";
import { rFloat } from "../../core/prng.js";

const TAU = Math.PI * 2;
const mk = (rng, cfg) => new PathBuilder({ sketchy: cfg.sketchy || 0, rng });
const out = (b) => [{ d: b.d, fill: "none" }];

// Marco girado: P(u, v) pasa a la página; D cubre la caja en cualquier giro.
function turned(r, rot, pad) {
  const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, c = Math.cos(rot), sn = Math.sin(rot);
  return {
    D: Math.hypot(r.x1 - r.x0, r.y1 - r.y0) / 2 + pad,
    P: (u, v) => ({ x: cx + u * c - v * sn, y: cy + u * sn + v * c }),
    near: (p) => p.x > r.x0 - pad && p.x < r.x1 + pad && p.y > r.y0 - pad && p.y < r.y1 + pad,
  };
}
// Retícula (filas alternas a media unidad): fn(L, i, j), con L en coordenadas de la celda.
function cells(r, rot, su, sv, stagger, fn) {
  const { D, P, near } = turned(r, rot, Math.max(su, sv));
  const nu = Math.ceil(D / su), nv = Math.ceil(D / sv);
  for (let j = -nv; j <= nv; j++) for (let i = -nu; i <= nu; i++) {
    const u = (i + (stagger && (j & 1) ? 0.5 : 0)) * su, v = j * sv;
    if (near(P(u, v))) fn((du, dv) => P(u + du, v + dv), i, j);
  }
}
// Polilínea o curva suave por tramos visibles: lo que queda fuera de la caja no se emite.
function trace(b, pts, near, smooth) {
  let run = [];
  const flush = () => {
    if (run.length > 1) {
      b.moveTo(run[0].x, run[0].y);
      if (smooth) {
        for (let i = 1; i < run.length - 1; i++) b.quadTo(run[i].x, run[i].y, (run[i].x + run[i + 1].x) / 2, (run[i].y + run[i + 1].y) / 2);
        b.lineTo(run[run.length - 1].x, run[run.length - 1].y);
      } else for (let i = 1; i < run.length; i++) b.lineTo(run[i].x, run[i].y);
    }
    run = [];
  };
  for (const p of pts) { if (near(p)) run.push(p); else flush(); }
  flush();
}
const leaf = (b, a, z, w) => {
  const mx = (a.x + z.x) / 2, my = (a.y + z.y) / 2, dx = z.x - a.x, dy = z.y - a.y, l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * w, ny = (dx / l) * w;
  b.moveTo(a.x, a.y).quadTo(mx + nx, my + ny, z.x, z.y).quadTo(mx - nx, my - ny, a.x, a.y).close();
};
const poly = (b, p) => { b.moveTo(p[0].x, p[0].y); for (let i = 1; i < p.length; i++) b.lineTo(p[i].x, p[i].y); b.close(); };

// Líneas de un mismo caudal: la fase avanza despacio de una línea a la
// siguiente, así ondulan juntas y nunca se cruzan.
function flow(rng, r, cfg, { gaps, amp, lam, drift, shape = Math.sin }) {
  const g = cfg.gap, L = g * lam, A = g * amp, ph = rFloat(rng, 0, TAU);
  const { D, P, near } = turned(r, rFloat(rng, -0.3, 0.3), g * 4);
  const b = mk(rng, cfg);
  let k = 0;
  for (let v = -D - A; v <= D + A; v += g * gaps[k++ % gaps.length]) {
    const pts = [];
    for (let u = -D; u <= D; u += L / 14) pts.push(P(u, v + A * shape((u / L) * TAU + ph + (v / L) * drift)));
    trace(b, pts, near, true);
  }
  return out(b);
}
const corrientes = (rng, r, cfg) => flow(rng, r, cfg, { gaps: [3.4, 1.9], amp: rFloat(rng, 1.5, 2.1), lam: rFloat(rng, 13, 17), drift: 1.6, shape: (t) => Math.sin(t) + 0.3 * Math.sin(t * 0.5 + 1) });
const dunas = (rng, r, cfg) => flow(rng, r, cfg, { gaps: [3.6, 1.7, 1.7], amp: rFloat(rng, 1.3, 1.8), lam: rFloat(rng, 9, 12), drift: 2.2, shape: (t) => Math.sin(t + 0.55 * Math.sin(t)) });

// SEMILLAS: almendras tocándose por las puntas, cada fila a media semilla.
function semillas(rng, r, cfg) {
  const s = cfg.gap * rFloat(rng, 4.2, 5), b = mk(rng, cfg);
  cells(r, rFloat(rng, -0.2, 0.2), s, s * 0.64, true, (L) => leaf(b, L(-s * 0.46, 0), L(s * 0.46, 0), s * 0.42));
  return out(b);
}

// TELARAÑA: panal de telas completas; los radios unen cada centro con sus esquinas.
function telarana(rng, r, cfg) {
  const R = cfg.gap * rFloat(rng, 5.4, 6.4), b = mk(rng, cfg), hx = R * Math.sqrt(3);
  cells(r, rFloat(rng, -0.3, 0.3), hx, R * 1.5, true, (L) => {
    const V = (k, q) => L(Math.sin((k * Math.PI) / 3) * R * q, -Math.cos((k * Math.PI) / 3) * R * q);
    // Tres lados por celda: los otros tres los ponen las vecinas.
    const e = [0, 1, 2, 3].map((k) => V(k, 1));
    b.moveTo(e[0].x, e[0].y); for (const p of e.slice(1)) b.lineTo(p.x, p.y);
    for (let k = 0; k < 3; k++) { const a = V(k, 1), z = V(k + 3, 1); b.moveTo(a.x, a.y).lineTo(z.x, z.y); }
    for (const q of [0.42, 0.72]) {
      const p0 = V(0, q); b.moveTo(p0.x, p0.y);
      // Hilos combados hacia el centro, como en una tela real.
      for (let k = 0; k < 6; k++) { const m = V(k + 0.5, q * 0.72), z = V(k + 1, q); b.quadTo(m.x, m.y, z.x, z.y); }
      b.close();
    }
  });
  return out(b);
}

// ESPINAS (espiga: rayas en todos los picos) y FLECHAS (solo en los valles).
function zigzag(rng, r, cfg, { a, rise, dv, every }) {
  const g = cfg.gap, A = g * a, H = g * rise, V = g * dv, b = mk(rng, cfg);
  const { D, P, near } = turned(r, rFloat(rng, -0.25, 0.25), A * 2 + V);
  const n = Math.ceil(D / A), z = (k) => (k & 1 ? H : 0);
  for (let v = -D - H; v <= D; v += V) { const pts = []; for (let k = -n; k <= n; k++) pts.push(P(k * A, v + z(k))); trace(b, pts, near, false); }
  for (let k = -n; k <= n; k++) if (every || k & 1) {
    const pts = []; for (let v = -D; v <= D; v += V) pts.push(P(k * A, v)); trace(b, pts, near, false);
  }
  return out(b);
}
const espinas = (rng, r, cfg) => zigzag(rng, r, cfg, { a: rFloat(rng, 2.7, 3.2), rise: 2, dv: 2.2, every: true });
const flechas = (rng, r, cfg) => zigzag(rng, r, cfg, { a: rFloat(rng, 2.2, 2.6), rise: 2.4, dv: 3.2, every: false });

// GOTAS: gotas cerradas con otra dentro; filas alternas arriba y abajo, encajadas.
function gotas(rng, r, cfg) {
  const s = cfg.gap * rFloat(rng, 4.6, 5.4), b = mk(rng, cfg);
  const drop = (L, dir, q, dy) => {
    const R = s * 0.36 * q, tip = L(0, dir * (-s * 0.66 * q + dy)), c = dir * (s * 0.2 * q + dy);
    const at = (x, y) => L(x, c + dir * y), k = 0.5523 * R;
    const pts = [at(R, 0), at(R, k), at(k, R), at(0, R), at(-k, R), at(-R, k), at(-R, 0)];
    const s1 = at(R, -R * 0.75), s2 = at(R * 0.18, -R * 1.2), s3 = at(-R * 0.18, -R * 1.2), s4 = at(-R, -R * 0.75);
    b.moveTo(tip.x, tip.y).cubicTo(s2.x, s2.y, s1.x, s1.y, pts[0].x, pts[0].y)
      .cubicTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y)
      .cubicTo(pts[4].x, pts[4].y, pts[5].x, pts[5].y, pts[6].x, pts[6].y)
      .cubicTo(s4.x, s4.y, s3.x, s3.y, tip.x, tip.y).close();
  };
  // Columnas alternas invertidas: la punta de una entra entre las panzas de las vecinas.
  cells(r, rFloat(rng, -0.2, 0.2), s * 0.8, s * 1.36, false, (L, i) => {
    const dir = i & 1 ? -1 : 1;
    drop(L, dir, 1, 0); drop(L, dir, 0.46, s * 0.11);
  });
  return out(b);
}

// LIANAS: tallos ondulados paralelos con hojas cerradas a ambos lados.
function lianas(rng, r, cfg) {
  const g = cfg.gap, s = g * rFloat(rng, 6, 7), L = s * 2.2, A = s * 0.22, b = mk(rng, cfg), ph = rFloat(rng, 0, TAU);
  const { D, P, near } = turned(r, rFloat(rng, -0.25, 0.25), s);
  const n = Math.ceil(D / s), X = (v) => A * Math.sin((v / L) * TAU + ph);
  for (let i = -n; i <= n; i++) {
    const pts = []; for (let v = -D; v <= D; v += L / 14) pts.push(P(i * s + X(v), v));
    trace(b, pts, near, true);
    let k = 0;
    for (let v = -D + (i & 1 ? s * 0.27 : 0); v <= D; v += s * 0.54, k++) {
      const side = k & 1 ? 1 : -1, a = P(i * s + X(v), v), z = P(i * s + X(v) + side * s * 0.46, v - s * 0.36);
      if (near(a)) leaf(b, a, z, s * 0.24);
    }
  }
  return out(b);
}

// RIZOS: caracoles cerrados (espiral que remata en su círculo), en panal apretado.
function rizos(rng, r, cfg) {
  const s = cfg.gap * rFloat(rng, 4.8, 5.6), R = s * 0.46, b = mk(rng, cfg);
  cells(r, rFloat(rng, -0.2, 0.2), s, s * 0.87, true, (L) => {
    const dir = rng() < 0.5 ? 1 : -1, a0 = rFloat(rng, 0, TAU), turns = 1.5, N = 20, pts = [];
    for (let k = 0; k <= N; k++) { const t = k / N, a = a0 + dir * turns * TAU * t, q = R * (0.1 + 0.52 * t); pts.push(L(Math.cos(a) * q, Math.sin(a) * q)); }
    trace(b, pts, () => true, true);
    const c = L(0, 0); b.circle(c.x, c.y, R);
  });
  return out(b);
}

// MUSGO: matas de una bolita central con cinco alrededor, unidas por tallos cortos.
function musgo(rng, r, cfg) {
  const g = cfg.gap, s = g * rFloat(rng, 7, 8), b = mk(rng, cfg), R0 = g * 1.15, R1 = g * 0.95, d = s * 0.36;
  cells(r, rFloat(rng, -0.2, 0.2), s, s * 0.87, true, (L) => {
    const a0 = rFloat(rng, 0, TAU), c = L(0, 0); b.circle(c.x, c.y, R0);
    for (let k = 0; k < 5; k++) {
      const a = a0 + (k / 5) * TAU, ca = Math.cos(a), sa = Math.sin(a), p = L(ca * d, sa * d), q0 = L(ca * R0, sa * R0), q1 = L(ca * (d - R1), sa * (d - R1));
      b.circle(p.x, p.y, R1);
      if (d - R1 > R0 + 0.1) b.moveTo(q0.x, q0.y).lineTo(q1.x, q1.y);
    }
  });
  return out(b);
}

// CRESCENT: lunas cerradas en filas alternas, cada una con su perla.
function crescent(rng, r, cfg) {
  const R = cfg.gap * rFloat(rng, 2.7, 3.1), b = mk(rng, cfg);
  cells(r, rFloat(rng, -0.15, 0.15), R * 2.35, R * 1.75, true, (L) => {
    const arc = (q, h, back) => {
      const p = [L(-R * q, 0), L(-R * q, -h * 1.33), L(R * q, -h * 1.33), L(R * q, 0)]; if (back) p.reverse();
      return p;
    };
    const o = arc(1, R, false), i = arc(1, R * 0.38, true);
    b.moveTo(o[0].x, o[0].y).cubicTo(o[1].x, o[1].y, o[2].x, o[2].y, o[3].x, o[3].y).cubicTo(i[1].x, i[1].y, i[2].x, i[2].y, i[3].x, i[3].y).close();
    const c = L(0, R * 0.2); b.circle(c.x, c.y, R * 0.3);
  });
  return out(b);
}

// ESCAMAS: cada arco se apoya en las crestas de la fila siguiente (piezas cerradas).
function scales(rng, r, cfg, { size, inner, tilt = 0.12 }) {
  const R = cfg.gap * size, h = R * 0.95, b = mk(rng, cfg);
  cells(r, rFloat(rng, -tilt, tilt), R * 2, h, true, (L) => {
    const arc = (q, k) => { const a = L(-R * q, 0), c1 = L(-R * q * 0.92, -k * 1.33), c2 = L(R * q * 0.92, -k * 1.33), z = L(R * q, 0); b.moveTo(a.x, a.y).cubicTo(c1.x, c1.y, c2.x, c2.y, z.x, z.y); };
    arc(1, h);
    if (inner) { const c = L(0, -h * 0.42); b.circle(c.x, c.y, R * 0.3); }
  });
  return out(b);
}
const scallops = (rng, r, cfg) => scales(rng, r, cfg, { size: rFloat(rng, 1.9, 2.3), inner: false });
const escamas = (rng, r, cfg) => scales(rng, r, cfg, { size: rFloat(rng, 2.5, 3), inner: true, tilt: 0.08 });

// CESTAS: damero de casillas cerradas, cada una con tres bandas y giro alterno.
function cestas(rng, r, cfg) {
  const s = cfg.gap * rFloat(rng, 5.2, 6.2), b = mk(rng, cfg), h = s / 2;
  cells(r, rFloat(rng, -0.35, 0.35), s, s, false, (L, i, j) => {
    const e = [L(-h, h), L(-h, -h), L(h, -h)]; // dos lados: los otros son de las vecinas
    b.moveTo(e[0].x, e[0].y).lineTo(e[1].x, e[1].y).lineTo(e[2].x, e[2].y);
    for (const q of [-s / 6, s / 6]) { const [a, z] = (i + j) & 1 ? [L(-h, q), L(h, q)] : [L(q, -h), L(q, h)]; b.moveTo(a.x, a.y).lineTo(z.x, z.y); }
  });
  return out(b);
}

// CHEVRONES: zigzags continuos; banda ancha con perlas y dos bandas estrechas.
function chevrones(rng, r, cfg) {
  const g = cfg.gap, A = g * rFloat(rng, 3.8, 4.6), H = A * 0.8, b = mk(rng, cfg);
  const { D, P, near } = turned(r, rFloat(rng, -0.4, 0.4), A * 2);
  const n = Math.ceil(D / A), steps = [4, 2.1, 2.1];
  let k = 0;
  for (let v = -D - H; v <= D; k++) {
    const pts = []; for (let i = -n; i <= n; i++) pts.push(P(i * A, v + (i & 1 ? H : 0))); trace(b, pts, near, false);
    const st = g * steps[k % 3];
    if (k % 3 === 0) for (let i = -n; i <= n; i++) { const c = P(i * A, v + (i & 1 ? H : 0) + st / 2); if (near(c)) b.circle(c.x, c.y, g * 0.75); }
    v += st;
  }
  return out(b);
}

// MARCOS: retícula con rombo inscrito, cuadro interior y punto; sin líneas dobles.
function marcos(rng, r, cfg) {
  const g = cfg.gap, s = g * rFloat(rng, 7.6, 9), a = s / 2, b = mk(rng, cfg);
  cells(r, rFloat(rng, -0.15, 0.15), s, s, false, (L) => {
    const e = [L(-a, a), L(-a, -a), L(a, -a)];
    b.moveTo(e[0].x, e[0].y).lineTo(e[1].x, e[1].y).lineTo(e[2].x, e[2].y);
    poly(b, [L(0, -a), L(a, 0), L(0, a), L(-a, 0)]);
    const q = a * 0.5; poly(b, [L(-q, -q), L(q, -q), L(q, q), L(-q, q)]);
    const c = L(0, 0); b.circle(c.x, c.y, g * 0.8);
  });
  return out(b);
}

// RED: rombos con un nudo claro en cada cruce (la línea se corta en el nudo).
function red(rng, r, cfg) {
  const g = cfg.gap, s = g * rFloat(rng, 3.8, 4.8), k = g * 0.75, b = mk(rng, cfg);
  cells(r, Math.PI / 4 + rFloat(rng, -0.15, 0.15), s, s, false, (L) => {
    const c = L(0, 0); b.circle(c.x, c.y, k);
    for (const [x, y] of [[1, 0], [0, 1]]) { const a = L(x * k, y * k), z = L(x * (s - k), y * (s - k)); b.moveTo(a.x, a.y).lineTo(z.x, z.y); }
  });
  return out(b);
}

// LADRILLOS, PANAL y CUBOS: el mismo dibujo de siempre con cada arista una sola vez
// (dibujada dos veces, el temblor del trazo dejaba líneas dobles).
function ladrillos(rng, r, cfg) {
  const w = cfg.gap * rFloat(rng, 4.8, 6.4), h = w * rFloat(rng, 0.42, 0.52), b = mk(rng, cfg);
  cells(r, rFloat(rng, -0.15, 0.15), w, h, true, (L) => {
    const p = [L(-w / 2, h / 2), L(-w / 2, -h / 2), L(0, -h / 2), L(w / 2, -h / 2)];
    b.moveTo(p[0].x, p[0].y); for (const q of p.slice(1)) b.lineTo(q.x, q.y);
  });
  return out(b);
}
function hexes(rng, r, cfg, size, spokes) {
  const R = cfg.gap * size, b = mk(rng, cfg);
  cells(r, rFloat(rng, -0.2, 0.2), R * Math.sqrt(3), R * 1.5, true, (L) => {
    const V = (k) => L(Math.sin((k * Math.PI) / 3) * R, -Math.cos((k * Math.PI) / 3) * R);
    const e = [0, 1, 2, 3].map(V);
    b.moveTo(e[0].x, e[0].y); for (const p of e.slice(1)) b.lineTo(p.x, p.y);
    if (spokes) for (const k of [1, 3, 5]) { const c = L(0, 0), z = V(k); b.moveTo(c.x, c.y).lineTo(z.x, z.y); }
  });
  return out(b);
}
const panal = (rng, r, cfg) => hexes(rng, r, cfg, rFloat(rng, 3, 4), false);
const cubine = (rng, r, cfg) => hexes(rng, r, cfg, rFloat(rng, 3.4, 4), true);

// ROSETAS: flor de seis pétalos cerrados alrededor de un botón, con nervio.
function rosetas(rng, r, cfg) {
  const g = cfg.gap, R = g * rFloat(rng, 4.2, 5), c = R * 0.24, b = mk(rng, cfg);
  cells(r, rFloat(rng, -0.3, 0.3), R * 2, R * 1.74, true, (L) => {
    const o = L(0, 0); b.circle(o.x, o.y, c);
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6, ca = Math.cos(a), sa = Math.sin(a), at = (d, w) => L(ca * d - sa * w, sa * d + ca * w);
      leaf(b, at(c, 0), at(R * 0.95, 0), R * 0.4);
    }
  });
  return out(b);
}

export const REFINED = { rosetas, ladrillos, panal, cubine, corrientes, dunas, semillas, telarana, espinas, flechas, gotas, lianas, rizos, musgo, crescent, scallops, escamas, cestas, chevrones, marcos, red };
