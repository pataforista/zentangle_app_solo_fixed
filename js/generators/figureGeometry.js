/**
 * figureGeometry.js — geometría pura de las figuras (sin DOM ni azar): curvas,
 * huesos con grosor, contorno de la unión y utilidades de anillos.
 * La usan figure.js y figureShapes.js.
 */

// Aplana a anillos de puntos (para pertenencia y extensión).
export function flatten(cmds, tf) {
  const rings = [];
  let cur = null, px = 0, py = 0, sx = 0, sy = 0;
  const push = (x, y) => { cur.push({ x, y }); px = x; py = y; };
  for (const c of cmds) {
    const [op, ...a] = c;
    if (op === "M") { cur = []; rings.push(cur); const [x, y] = tf(a[0], a[1]); push(x, y); sx = x; sy = y; }
    else if (op === "L") { const [x, y] = tf(a[0], a[1]); push(x, y); }
    else if (op === "Q") {
      const [qx, qy] = tf(a[0], a[1]), [x, y] = tf(a[2], a[3]), x0 = px, y0 = py;
      for (let s = 1; s <= 12; s++) { const t = s / 12, m = 1 - t; push(m * m * x0 + 2 * m * t * qx + t * t * x, m * m * y0 + 2 * m * t * qy + t * t * y); }
    } else if (op === "C") {
      const [c1x, c1y] = tf(a[0], a[1]), [c2x, c2y] = tf(a[2], a[3]), [x, y] = tf(a[4], a[5]), x0 = px, y0 = py;
      for (let s = 1; s <= 18; s++) {
        const t = s / 18, m = 1 - t;
        push(m * m * m * x0 + 3 * m * m * t * c1x + 3 * m * t * t * c2x + t * t * t * x, m * m * m * y0 + 3 * m * m * t * c1y + 3 * m * t * t * c2y + t * t * t * y);
      }
    } else if (op === "Z" && cur) { push(sx, sy); }
  }
  return rings.filter((r) => r.length > 2);
}

export function inside(rings, x, y) {
  let c = false;
  for (const p of rings) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

export function bboxOf(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of rings) for (const q of p) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return { x0, y0, x1, y1 };
}

// Elipse/círculo como comandos (unidades de figura).
export const ell = (cx, cy, rx, ry = rx) => {
  const k = 0.5523;
  return [["M", cx + rx, cy], ["C", cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry], ["C", cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy],
    ["C", cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry], ["C", cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy], ["Z"]];
};

// Gira y traslada comandos (unidades de figura).
export const xform = (cmds, ox, oy, rot = 0, sx = 1, sy = sx) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (x, y) => [ox + (x * sx) * c - (y * sy) * s, oy + (x * sx) * s + (y * sy) * c];
  return cmds.map(([op, ...a]) => {
    const out = [op];
    for (let i = 0; i < a.length; i += 2) out.push(...P(a[i], a[i + 1]));
    return out;
  });
};

// Arco de circunferencia como cúbicas (tramos de ≤ 90°), sin el "M" inicial.
export function arcCmds(cx, cy, r, a0, a1) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2)));
  const da = (a1 - a0) / n, k = (4 / 3) * Math.tan(da / 4);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = a0 + i * da, t1 = t0 + da;
    const [x0, y0] = [cx + r * Math.cos(t0), cy + r * Math.sin(t0)], [x1, y1] = [cx + r * Math.cos(t1), cy + r * Math.sin(t1)];
    out.push(["C", x0 - k * r * Math.sin(t0), y0 + k * r * Math.cos(t0), x1 + k * r * Math.sin(t1), y1 - k * r * Math.cos(t1), x1, y1]);
  }
  return out;
}

// Polígono suave a partir de puntos (comandos L; el muestreo es fino).
export const polyCmds = (pts) => [["M", ...pts[0]], ...pts.slice(1).map((p) => ["L", ...p]), ["Z"]];

// Rama ahusada a lo largo de una polilínea (ancho w0 → w1), como polígono.
export function taper(pts, w0, w1) {
  const L = [], R = [];
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, w = w0 + (w1 - w0) * (i / (pts.length - 1));
    L.push([x - (dy / d) * w, y + (dx / d) * w]); R.push([x + (dy / d) * w, y - (dx / d) * w]);
  });
  return polyCmds([...L, ...R.reverse()]);
}

// Curva cuadrática muestreada (para ramas suaves).
export const qpts = (p0, c, p1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, m = 1 - t; return [m * m * p0[0] + 2 * m * t * c[0] + t * t * p1[0], m * m * p0[1] + 2 * m * t * c[1] + t * t * p1[1]]; });

// Contorno suave por puntos (Catmull-Rom → cúbicas).
export const smoothPoly = (pts) => {
  const n = pts.length, P = (i) => pts[(i + n) % n], out = [["M", ...pts[0]]];
  for (let i = 0; i < n; i++) {
    const [x0, y0] = P(i - 1), [x1, y1] = P(i), [x2, y2] = P(i + 1), [x3, y3] = P(i + 2);
    out.push(["C", x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6, x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6, x2, y2]);
  }
  return [...out, ["Z"]];
};

// Trazo con grosor variable: puntos y semianchura en cada punto.
export function boneStroke(pts, ws) {
  const L = [], R = [];
  pts.forEach(([x, y], i) => {
    const [ax, ay] = pts[Math.max(0, i - 1)], [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, w = ws[i];
    L.push([x - (dy / d) * w, y + (dx / d) * w]); R.push([x + (dy / d) * w, y - (dx / d) * w]);
  });
  return polyCmds([...L, ...R.reverse()]);
}

// Hueso suave: interpola los puntos (Catmull-Rom) y las anchuras.
export function bone(pts, ws, n = 24) {
  const P = [], W = [];
  for (let k = 0; k <= n; k++) {
    const t = (k / n) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(t)), f = t - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
    P.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
    W.push(ws[i] + (ws[i + 1] - ws[i]) * f);
  }
  return boneStroke(P, W);
}

// Contorno exterior de la unión de varias formas: rejilla → borde (Moore) →
// suavizado → polígono. Se calcula una vez al cargar el módulo.
export function unionOutline(shapes, N = 420, soft = 7) {
  const rings = shapes.flatMap((c) => flatten(c, (u, v) => [u, v]));
  const each = shapes.map((c) => flatten(c, (u, v) => [u, v]));
  const bb = bboxOf(rings), pad = 0.04;
  const x0 = bb.x0 - pad, y0 = bb.y0 - pad, S = Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) + 2 * pad, h = S / N;
  const g = new Uint8Array(N * N);
  // Relleno por filas (par-impar por forma): cruces ordenados en vez de probar punto a punto.
  for (const rs of each) for (let j = 0; j < N; j++) {
    const y = y0 + (j + 0.5) * h, xs = [];
    for (const r of rs) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[i].y > y) !== (r[k].y > y)) xs.push(((r[k].x - r[i].x) * (y - r[i].y)) / (r[k].y - r[i].y) + r[i].x);
    xs.sort((p, q) => p - q);
    for (let c = 0; c + 1 < xs.length; c += 2) for (let i = Math.max(0, Math.ceil((xs[c] - x0) / h - 0.5)); i < N && x0 + (i + 0.5) * h < xs[c + 1]; i++) g[j * N + i] = 1;
  }
  const at = (i, j) => (i >= 0 && j >= 0 && i < N && j < N ? g[j * N + i] : 0);
  let si = -1, sj = -1;
  outer: for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (g[j * N + i]) { si = i; sj = j; break outer; }
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const chain = [];
  let ci = si, cj = sj, d = 6;
  for (let guard = 0; guard < N * N; guard++) {
    chain.push([ci, cj]);
    let found = false;
    for (let k = 0; k < 8; k++) { const nd = (d + 6 + k) % 8, [di, dj] = dirs[nd]; if (at(ci + di, cj + dj)) { ci += di; cj += dj; d = nd; found = true; break; } }
    if (!found || (ci === si && cj === sj && chain.length > 2)) break;
  }
  const n = chain.length, sm = [];
  for (let k = 0; k < n; k++) { let ax = 0, ay = 0; for (let q = -soft; q <= soft; q++) { const [a, b] = chain[(k + q + n) % n]; ax += a; ay += b; } sm.push([x0 + (ax / (2 * soft + 1) + 0.5) * h, y0 + (ay / (2 * soft + 1) + 0.5) * h]); }
  const step = Math.max(1, Math.round(n / 220));
  return polyCmds(sm.filter((_, k) => k % step === 0));
}
