// lineArt.js
// De una foto o un dibujo a página de colorear: líneas negras vectoriales y
// zonas de sombra cerradas donde van los patrones. Trabaja con píxeles RGBA
// ({ data, width, height }), sin DOM, y devuelve trazados SVG en píxeles.

const n2 = (v) => (Math.round(v * 100) / 100).toString();

// Luminancia 0–1 sobre papel blanco, con niveles estirados al 1–99 %.
function luminance({ data, width: w, height: h }) {
  const g = new Float32Array(w * h), hist = new Uint32Array(256);
  for (let i = 0; i < g.length; i++) {
    const a = data[i * 4 + 3] / 255, y = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) * a + 255 * (1 - a);
    g[i] = y; hist[Math.round(y)]++;
  }
  const at = (q) => { let s = 0; for (let k = 0; k < 256; k++) { s += hist[k]; if (s >= q * g.length) return k; } return 255; };
  const lo = at(0.01), hi = Math.max(lo + 24, at(0.99)); // +24: una imagen lisa no se convierte en ruido
  for (let i = 0; i < g.length; i++) g[i] = Math.min(1, Math.max(0, (g[i] - lo) / (hi - lo)));
  return g;
}

// Dos canales de color (rojo–verde y azul–amarillo): separan formas de igual
// brillo, como una camisa granate sobre hierba.
function chroma({ data, width: w, height: h }) {
  const a = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) { const q = data[i * 4 + 3] / 255 / 255, R = data[i * 4] * q, G = data[i * 4 + 1] * q, B = data[i * 4 + 2] * q; a[i] = (R - G) * 0.8; b[i] = (B - (R + G) / 2) * 0.8; }
  return [a, b];
}

// Piel (YCbCr, vale para tonos claros y oscuros): sus sombras no llevan patrón,
// que en una cara se lee como barba o manchas.
function skinMask({ data, width: w, height: h }, S) {
  const m = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) {
    const R = data[i * 4], G = data[i * 4 + 1], B = data[i * 4 + 2], Y = 0.299 * R + 0.587 * G + 0.114 * B;
    const cb = 128 - 0.169 * R - 0.331 * G + 0.5 * B, cr = 128 + 0.5 * R - 0.419 * G - 0.081 * B;
    m[i] = Y > 45 && cb > 80 && cb < 126 && cr > 135 && cr < 176 && R > G ? 1 : 0;
  }
  const o = gauss(Float32Array.from(m), w, h, 4 * S);
  for (let i = 0; i < m.length; i++) m[i] = o[i] > 0.5 ? 1 : 0;
  dropSmall(m, w, h, 1, 2500 * S * S, 0);
  dropSmall(m, w, h, 0, 9000 * S * S, 1); // ojos, boca y cejas son parte de la cara
  return m;
}

// Suavizado que respeta los bordes: quita piel, grano y textura, no contornos.
function bilateral(src, w, h, range, passes) {
  let a = src;
  const inv = 1 / range, off = [1, 2, w, 2 * w, w + 1, w - 1], k = [0.9, 0.6, 0.9, 0.6, 0.8, 0.8];
  for (let p = 0; p < passes; p++) {
    const b = Float32Array.from(a);
    for (let y = 2; y < h - 2; y++) for (let i = y * w + 2, e = y * w + w - 2; i < e; i++) {
      const c = a[i];
      let s = c, t = 1;
      for (let n = 0; n < 6; n++) {
        const o = off[n], v = a[i + o], u = a[i - o];
        let d = (v - c) * inv; d *= d; let q = k[n] / (1 + d * d); s += v * q; t += q;
        d = (u - c) * inv; d *= d; q = k[n] / (1 + d * d); s += u * q; t += q;
      }
      b[i] = s / t;
    }
    a = b;
  }
  return a;
}

function gauss(src, w, h, sigma) {
  const r = Math.ceil(sigma * 2.6), k = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp((-i * i) / (2 * sigma * sigma)); k.push(v); sum += v; }
  const t = new Float32Array(src.length), o = new Float32Array(src.length);
  const K = Float32Array.from(k, (v) => v / sum), n = K.length, line = new Float32Array(Math.max(w, h) + 2 * r);
  for (let y = 0; y < h; y++) {
    for (let x = -r; x < w + r; x++) line[x + r] = src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { let s = 0; for (let i = 0; i < n; i++) s += line[x + i] * K[i]; t[y * w + x] = s; }
  }
  for (let x = 0; x < w; x++) {
    for (let y = -r; y < h + r; y++) line[y + r] = t[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { let s = 0; for (let i = 0; i < n; i++) s += line[y + i] * K[i]; o[y * w + x] = s; }
  }
  return o;
}

// Manchas de `val` en la máscara: etiqueta por píxel y tamaño de cada una.
function blobs(mask, w, h, val, eight) {
  const lab = new Int32Array(mask.length).fill(-1), size = [], stack = new Int32Array(mask.length);
  for (let s = 0; s < mask.length; s++) {
    if (mask[s] !== val || lab[s] >= 0) continue;
    const id = size.length; let sp = 0, n = 0;
    stack[sp++] = s; lab[s] = id;
    while (sp) {
      const k = stack[--sp], x = k % w, y = (k - x) / w; n++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dy) || (!eight && dx && dy)) continue;
        const nx = x + dx, ny = y + dy, q = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || mask[q] !== val || lab[q] >= 0) continue;
        lab[q] = id; stack[sp++] = q;
      }
    }
    size.push(n);
  }
  return { lab, size };
}
// Umbral con memoria: un contorno que empieza claro se sigue aunque se debilite,
// así los círculos se cierran y las líneas no salen a trozos.
function hysteresis(f, w, h, cut) {
  const m = new Uint8Array(f.length);
  for (let i = 0; i < f.length; i++) m[i] = f[i] > cut * 0.35 ? 1 : 0;
  const { lab, size } = blobs(m, w, h, 1, true), strong = new Uint32Array(size.length);
  for (let i = 0; i < f.length; i++) if (lab[i] >= 0 && f[i] > cut) strong[lab[i]]++;
  for (let i = 0; i < f.length; i++) if (lab[i] >= 0 && strong[lab[i]] < 6) m[i] = 0;
  return m;
}
// Contornos de una foto como líneas de un píxel (Canny con brillo y color a la
// vez): un borde se ve aunque los dos lados sean igual de claros.
function edgeChains(chans, w, h, { sigma, hi, lo, minLen, gap, weight }) {
  const N = w * h, xx = new Float32Array(N), yy = new Float32Array(N), xy = new Float32Array(N), mag = new Float32Array(N), nx = new Float32Array(N), ny = new Float32Array(N);
  for (const c of chans) {
    const g = gauss(c, w, h, sigma);
    for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, e = y * w + w - 1; i < e; i++) { const a = g[i + 1] - g[i - 1], b = g[i + w] - g[i - w]; xx[i] += a * a; yy[i] += b * b; xy[i] += a * b; }
  }
  for (let i = 0; i < N; i++) {
    const d = xx[i] - yy[i], t = 0.5 * Math.atan2(2 * xy[i], d);
    mag[i] = Math.sqrt(Math.max(0, (xx[i] + yy[i] + Math.sqrt(d * d + 4 * xy[i] * xy[i])) / 2)) * sigma * (weight ? weight[i] : 1); nx[i] = Math.cos(t); ny[i] = Math.sin(t);
  }
  // Solo la cresta del borde.
  const at = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, i = b * w + a; return (mag[i] * (1 - u) + mag[i + 1] * u) * (1 - v) + (mag[i + w] * (1 - u) + mag[i + w + 1] * u) * v; };
  const ridge = new Float32Array(N);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, m = mag[i]; if (m > lo && m >= at(x + nx[i], y + ny[i]) && m > at(x - nx[i], y - ny[i])) ridge[i] = m; }
  const mask = new Uint8Array(N); for (let i = 0; i < N; i++) mask[i] = ridge[i] > 0 ? 1 : 0;
  // Recorrido: de cada píxel fuerte hacia los dos lados, siguiendo la dirección.
  const order = []; for (let i = 0; i < N; i++) if (ridge[i] > hi) order.push(i);
  order.sort((a, b) => ridge[b] - ridge[a]);
  const chains = [];
  for (const s of order) {
    if (!mask[s]) continue;
    mask[s] = 0;
    const walk = (dx, dy) => {
      const out = []; let x = s % w, y = (s - x) / w;
      for (;;) {
        let best = -1, bs = -0.2, bx = 0, by = 0;
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
          const X = x + u, Y = y + v; if ((!u && !v) || X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const q = Y * w + X; if (!mask[q]) continue;
          const l = Math.hypot(u, v), sc = (u * dx + v * dy) / l - l * 0.35; if (sc > bs) { bs = sc; best = q; bx = u / l; by = v / l; }
        }
        if (best < 0) return out;
        // Se borran los vecinos pegados: sin ramitas ni líneas dobles.
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const q = (y + v) * w + x + u; if (q >= 0 && q < N) mask[q] = 0; }
        mask[best] = 0; x = best % w; y = (best - x) / w; out.push([x, y]);
        dx = dx * 0.6 + bx * 0.4; dy = dy * 0.6 + by * 0.4;
      }
    };
    const tx = -ny[s], ty = nx[s], a = walk(tx, ty), b = walk(-tx, -ty), c = [...b.reverse(), [s % w, Math.floor(s / w)], ...a];
    if (c.length > 4) chains.push(c);
  }
  // Une cabos que se miran a corta distancia; cierra los que casi cierran.
  const dir = (c, end) => { const p = end ? c[c.length - 1] : c[0], q = end ? c[Math.max(0, c.length - 7)] : c[Math.min(c.length - 1, 6)], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p, (p[0] - q[0]) / l, (p[1] - q[1]) / l]; };
  for (let joined = true; joined;) {
    joined = false;
    outer: for (let i = 0; i < chains.length; i++) for (const ei of [1, 0]) {
      const [p, dx, dy] = dir(chains[i], ei); let best = null, bd = gap;
      for (let j = 0; j < chains.length; j++) if (j !== i) for (const ej of [0, 1]) {
        const q = ej ? chains[j][chains[j].length - 1] : chains[j][0], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d >= bd) continue;
        const [, ox, oy] = dir(chains[j], ej), al = d < 2.5 ? 1 : ((q[0] - p[0]) * dx + (q[1] - p[1]) * dy) / d, op = -(dx * ox + dy * oy);
        if (al > 0.6 && op > 0.2) { bd = d; best = [j, ej]; }
      }
      if (!best) continue;
      const a = ei ? chains[i] : chains[i].reverse(), b = best[1] ? chains[best[0]].reverse() : chains[best[0]];
      chains[i] = a.concat(b); chains.splice(best[0], 1); joined = true; break outer;
    }
  }
  return chains.filter((c) => c.length >= minLen).map((c) => {
    const n = c.length, closed = n > 12 && Math.hypot(c[0][0] - c[n - 1][0], c[0][1] - c[n - 1][1]) < gap;
    let q = c;
    for (let k = 0; k < 9; k++) q = q.map((p, i) => { const a = q[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = q[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; return !closed && (i === 0 || i === n - 1) ? p : [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
    return { pts: q, closed };
  });
}
// Cadena → curva suave con pocos puntos.
function chainPath({ pts, closed }, step) {
  const p = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  if (closed) return ringsPath([p]);
  let d = `M${n2(p[0][0])} ${n2(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${n2(p[i][0])} ${n2(p[i][1])} ${n2((p[i][0] + p[i + 1][0]) / 2)} ${n2((p[i][1] + p[i + 1][1]) / 2)}`;
  return d + `L${n2(p[p.length - 1][0])} ${n2(p[p.length - 1][1])}`;
}
// Borra manchas menores que `min` (motas) o tapa agujeros menores que `min`.
function dropSmall(mask, w, h, val, min, to) {
  const { lab, size } = blobs(mask, w, h, val, val === 1);
  for (let i = 0; i < mask.length; i++) if (lab[i] >= 0 && size[lab[i]] < min) mask[i] = to;
}

// Curvas de nivel del campo f (dentro: f > iso), cerradas y suaves.
export function contours(f, w, h, iso = 0.5, { tol = 0.35, minLen = 6 } = {}) {
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : f[y * w + x]);
  const next = new Map(), W = w + 3;
  // Vértices en las aristas de la cuadrícula: clave = arista; valor = punto.
  const pt = new Map();
  const H = (x, y) => { const k = ((y + 1) * W + x + 1) * 2; if (!pt.has(k)) { const a = at(x, y), b = at(x + 1, y); pt.set(k, [x + (iso - a) / (b - a), y]); } return k; };
  const V = (x, y) => { const k = ((y + 1) * W + x + 1) * 2 + 1; if (!pt.has(k)) { const a = at(x, y), b = at(x, y + 1); pt.set(k, [x, y + (iso - a) / (b - a)]); } return k; };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const c = (at(x, y) > iso ? 8 : 0) | (at(x + 1, y) > iso ? 4 : 0) | (at(x + 1, y + 1) > iso ? 2 : 0) | (at(x, y + 1) > iso ? 1 : 0);
    if (!c || c === 15) continue;
    // Tramos orientados con el interior siempre al mismo lado: cada vértice tiene una salida.
    const T = () => H(x, y), B = () => H(x, y + 1), L = () => V(x, y), R = () => V(x + 1, y);
    const seg = (a, b) => next.set(a, b);
    if (c === 1) seg(B(), L()); else if (c === 2) seg(R(), B()); else if (c === 3) seg(R(), L()); else if (c === 4) seg(T(), R());
    else if (c === 5) { seg(T(), L()); seg(B(), R()); } else if (c === 6) seg(T(), B()); else if (c === 7) seg(T(), L()); else if (c === 8) seg(L(), T());
    else if (c === 9) seg(B(), T()); else if (c === 10) { seg(L(), B()); seg(R(), T()); } else if (c === 11) seg(R(), T()); else if (c === 12) seg(L(), R());
    else if (c === 13) seg(B(), R()); else seg(L(), B());
  }
  const rings = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const ring = [];
    let k = start;
    while (next.has(k)) { ring.push(pt.get(k)); const q = next.get(k); next.delete(k); k = q; }
    if (ring.length >= minLen) rings.push(simplify(ring, tol));
  }
  return rings.filter((r) => r.length > 2);
}

// Douglas–Peucker sobre un anillo cerrado (partido en dos mitades).
function simplify(p, tol) {
  const keep = new Uint8Array(p.length), mid = p.length >> 1;
  keep[0] = keep[mid] = 1;
  const pts = [...p, p[0]], st = [[0, mid], [mid, p.length]];
  while (st.length) {
    const [a, b] = st.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
    let best = -1, d = tol;
    for (let i = a + 1; i < b; i++) { const e = l ? Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / l : Math.hypot(pts[i][0] - ax, pts[i][1] - ay); if (e > d) { d = e; best = i; } }
    if (best > 0) { keep[best] = 1; st.push([a, best], [best, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
// Anillo → curva: los puntos medios se unen con cuadráticas.
export function ringsPath(rings) {
  return rings.map((ring) => {
    // Los tramos largos se parten: si no, la curva se comía las esquinas.
    const r = ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length], n = Math.min(3, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5)); return n < 1 ? [a] : n === 1 ? [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]] : (() => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = 2.5 / l; return [a, [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], [b[0] - (b[0] - a[0]) * q, b[1] - (b[1] - a[1]) * q]]; })(); });
    const m = (i) => { const a = r[i % r.length], b = r[(i + 1) % r.length]; return `${n2((a[0] + b[0]) / 2)} ${n2((a[1] + b[1]) / 2)}`; };
    let d = `M${m(r.length - 1)}`;
    for (let i = 0; i < r.length; i++) d += `Q${n2(r[i][0])} ${n2(r[i][1])} ${m(i)}`;
    return d + "Z";
  }).join("");
}

// Apertura: quita tiras y flecos más finos que ~2r px.
function open(mask, w, h, r) {
  const er = gauss(Float32Array.from(mask), w, h, r).map((v) => (v > 0.86 ? 1 : 0)), op = gauss(er, w, h, r);
  return mask.map((_, i) => (op[i] > 0.14 ? 1 : 0));
}
// Umbral en el valle del histograma más cercano a `want`: un corte en mitad de
// una superficie lisa dibujaba manchas al azar.
function valley(tone, want, span = 0.13) {
  const B = 100, hist = new Float32Array(B + 1);
  for (const v of tone) hist[Math.round(v * B)]++;
  let best = want, low = Infinity;
  for (let k = Math.max(3, Math.round((want - span) * B)); k <= Math.min(B - 3, (want + span) * B); k++) {
    let s = 0; for (let j = -3; j <= 3; j++) s += hist[k + j] * (4 - Math.abs(j));
    s *= 1 + Math.abs(k / B - want) * 1.5;
    if (s < low) { low = s; best = k / B; }
  }
  return best;
}

// lineSigma: finura de la línea en píxeles (el que llama la ajusta al papel).
// detail 0–1: cuántas líneas. shade 0–1: cuánta superficie lleva patrón.
// rng: reparte las zonas grandes en celdas. Devuelve
//   { width, height, lines: d (relleno), strokes: d (trazo), zones: [{ d, tone: 0|1, box, area }] }
export function photoToLineArt(img, { detail = 0.55, shade = 0.5, lineSigma = null, keepSkin = true, rng = Math.random } = {}) {
  const { width: w, height: h } = img, N = w * h, S = Math.max(w, h) / 800;
  const lum = luminance(img), soft = bilateral(lum, w, h, 0.11, Math.round(5 + (1 - detail) * 7));

  // 1) Líneas: diferencia de gaussianas. El negro cae en el lado oscuro de
  // cada borde y sobre los trazos finos de un dibujo.
  const s = lineSigma || 1.1 * S, g1 = gauss(soft, w, h, s), g2 = gauss(soft, w, h, s * 1.9);
  const cut = 0.062 - 0.05 * detail, ink = hysteresis(g2.map((v, i) => v - g1[i]), w, h, cut);
  // Un dibujo ya entintado se calca entero así. En una foto, este método deja
  // manchas en ropa y fondo: solo se usa en ojos, cejas y boca, y el resto se
  // traza como contorno de grosor uniforme.
  const tint = chroma(img);
  let white = 0, mid = 0;
  for (let i = 0; i < N; i++) { if (lum[i] > 0.88 && Math.abs(tint[0][i]) < 0.1 && Math.abs(tint[1][i]) < 0.12) white++; else if (lum[i] > 0.3) mid++; }
  const drawing = white > N * 0.6 && mid < N * 0.2, skin = drawing ? null : skinMask(img, S);
  let strokes = "", trail = null;
  if (!drawing) {
    // La cara, encogida: su contorno lo dibuja la línea uniforme.
    const face = gauss(Float32Array.from(skin), w, h, 4 * S);
    for (let i = 0; i < N; i++) if (face[i] < 0.93) ink[i] = 0;
    dropSmall(ink, w, h, 1, (110 - 70 * detail) * S * S, 0); // antes de decidir qué contornos sobran
    const flat = (c) => bilateral(c, w, h, 0.13, Math.round(14 - detail * 8));
    const hi = 0.115 - 0.095 * detail, chains = edgeChains([soft, ...tint.map(flat)], w, h, { sigma: 1.7 * S, hi, lo: hi * 0.38, minLen: (62 - 42 * detail) * S, gap: 9 * S, weight: face.map((v) => 1 - 0.5 * Math.max(0, v * 2 - 1)) }); // en la cara, una sombra no es un contorno
    trail = new Uint8Array(N);
    const near = gauss(Float32Array.from(ink), w, h, 2.5 * S);
    for (const c of chains) {
      let over = 0; for (const [x, y] of c.pts) if (near[Math.round(y) * w + Math.round(x)] > 0.12) over++;
      if (over > c.pts.length * 0.4) continue; // ya está dibujado como rasgo
      for (const [x, y] of c.pts) trail[Math.round(y) * w + Math.round(x)] = 1;
      strokes += chainPath(c, Math.max(2, Math.round(3 * S)));
    }
  }
  dropSmall(ink, w, h, 1, (drawing ? 60 : 110 - 70 * detail) * S * S, 0);
  dropSmall(ink, w, h, 0, 14 * S * S, 1);
  const inkF = gauss(Float32Array.from(ink), w, h, 1.1 * S);
  const lines = ringsPath(contours(inkF, w, h, 0.42, { tol: 0.3 * S, minLen: 8 }));

  // 2) Sombras: dos tonos según el histograma de la imagen suavizada.
  const zones = [];
  if (shade > 0.01) {
    const tone = gauss(soft, w, h, 1.6 * S), sorted = Float32Array.from(tone).sort();
    // Nunca se rellena papel claro, por mucho que se pida.
    const t1 = Math.min(0.8, valley(tone, sorted[Math.min(N - 1, Math.floor(N * shade * 0.9))])), t0 = Math.min(t1 - 0.04, valley(tone, Math.min(t1 * 0.75, sorted[Math.floor(N * shade * 0.45)])));
    const lv = new Uint8Array(N), min = 1500 * S * S;
    for (let i = 0; i < N; i++) lv[i] = tone[i] < t0 ? 2 : tone[i] < t1 ? 1 : 0;
    if (keepSkin && skin) { for (let i = 0; i < N; i++) if (skin[i]) lv[i] = 0; }
    // Las migajas de un tono pasan al vecino: primero lo oscuro, luego los claros.
    const m2 = open(lv.map((v) => (v === 2 ? 1 : 0)), w, h, 5 * S), m1 = open(lv.map((v) => (v ? 1 : 0)), w, h, 5 * S);
    for (const m of [m2, m1]) { dropSmall(m, w, h, 1, min, 0); dropSmall(m, w, h, 0, min, 1); }
    const part = new Uint8Array(N);
    const rest = open(m1.map((v, i) => (v && !m2[i] ? 1 : 0)), w, h, 5 * S); // sin ribetes entre los dos tonos
    for (let i = 0; i < N; i++) if (!m2[i]) m1[i] = rest[i];
    // La línea del dibujo separa zonas: la camisa y el fondo no comparten patrón.
    const wall = gauss(Float32Array.from(ink, (v, i) => v || trail?.[i] || 0), w, h, 2.4 * S); // ancha: cierra los cortes de la línea
    for (let i = 0; i < N; i++) part[i] = m1[i] ? (wall[i] > 0.1 ? 3 : m2[i] ? 2 : 1) : 0;
    let label = new Int32Array(N).fill(-1);
    const meta = [];
    for (const v of [2, 1]) {
      const { lab, size } = blobs(part, w, h, v, false);
      const cellArea = N / (v === 2 ? 14 : 10);
      // Zona grande → varias celdas (Voronoi con bordes ondulados): como los
      // «strings» de un zentangle; un solo patrón en media página cansa.
      const seeds = size.map((n) => ({ k: n < min * 0.6 ? 0 : Math.max(1, Math.min(9, Math.round(n / cellArea))), pts: [] }));
      const seen = size.map(() => 0);
      for (let i = 0; i < N; i++) { const l = lab[i]; if (l < 0 || !seeds[l].k) continue; const q = seeds[l]; seen[l]++; if (rng() < q.k * 6 / size[l] || seen[l] === 1) q.pts.push([i % w, Math.floor(i / w)]); }
      seeds.forEach((q) => {
        // Puntos bien repartidos: el siguiente es el más alejado de los elegidos.
        if (!q.k) return;
        const pick = [q.pts[Math.floor(rng() * q.pts.length)]];
        while (pick.length < q.k && pick.length < q.pts.length) pick.push(q.pts.reduce((b, p) => { const d = Math.min(...pick.map((c) => Math.hypot(c[0] - p[0], c[1] - p[1]))); return d > b[1] ? [p, d] : b; }, [null, -1])[0]);
        q.pts = pick.map((p) => { meta.push({ tone: v - 1 }); return [...p, meta.length - 1]; });
      });
      const f = (Math.PI * 2) / (170 * S), amp = 16 * S;
      for (let i = 0; i < N; i++) {
        const l = lab[i]; if (l < 0 || !seeds[l].k) continue;
        const x = i % w, y = (i - x) / w, X = x + amp * Math.sin(y * f), Y = y + amp * Math.sin(x * f * 0.9 + 1);
        let b = -1, d = Infinity;
        for (const p of seeds[l].pts) { const e = (X - p[0]) ** 2 + (Y - p[1]) ** 2; if (e < d) { d = e; b = p[2]; } }
        label[i] = b;
      }
    }
    // El grosor de las líneas se reparte entre las zonas vecinas.
    for (let pass = 0; pass < Math.ceil(12 * S); pass++) {
      const next = Int32Array.from(label);
      for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, e = y * w + w - 1; i < e; i++) if (part[i] === 3 && label[i] < 0) next[i] = Math.max(label[i - 1], label[i + 1], label[i - w], label[i + w]);
      label = next;
    }
    meta.forEach((m, id) => {
      let x0 = w, x1 = 0, y0 = h, y1 = 0, area = 0;
      for (let i = 0; i < N; i++) if (label[i] === id) { const x = i % w, y = (i - x) / w; area++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (area < min * 0.35) return;
      // Solo su caja (con aire, salvo en el borde de la imagen).
      const p = Math.ceil(8 * S), bx = Math.max(0, x0 - p), by = Math.max(0, y0 - p), bw = Math.min(w, x1 + p + 1) - bx, bh = Math.min(h, y1 + p + 1) - by;
      const F = new Float32Array(bw * bh);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) F[y * bw + x] = label[(y + by) * w + x + bx] === id ? 1 : 0;
      const rings = contours(gauss(F, bw, bh, 2.4 * S), bw, bh, 0.5, { tol: 0.5 * S, minLen: 20 });
      zones.push({ d: ringsPath(rings.map((r) => r.map(([x, y]) => [x + bx, y + by]))), tone: m.tone, box: { x0, y0, x1, y1 }, area });
    });
  }
  return { width: w, height: h, lines, strokes, zones };
}
