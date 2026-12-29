// Tangles "auténticos": patrones reconocibles del vocabulario Zentangle,
// construidos a partir de primitivas repetidas (rejillas, perlas, espirales,
// medias lunas). Diseñados para ser COLOREABLES: contornos sobre blanco,
// sin masas negras. Todos devuelven un string de path `d`.
import { PathBuilder } from "../../core/pathBuilder.js";
import { rFloat, rInt } from "../../core/prng.js";

// ---------------------------------------------------------------------------
// CADENT: rejilla de "perlas" conectadas por curvas en S => aspecto tejido.
// ---------------------------------------------------------------------------
export function fillCadent(rng, r, cfg) {
  const b = new PathBuilder({ sketchy: cfg.sketchy, rng });
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const minDim = Math.min(w, h);
  // cfg.cellMm fija el paso (figuras grandes); si no, escala con la celda.
  const g = cfg.cellMm || Math.max(cfg.minGapMm * 2.6, minDim / rInt(rng, 4, 6));
  const cols = Math.max(2, Math.round(w / g));
  const rows = Math.max(2, Math.round(h / g));
  const dx = w / cols, dy = h / rows;
  // Perla con área real para colorear (>= ~1 hueco de radio)
  const rp = Math.max(cfg.minGapMm * 0.95, Math.min(dx, dy) * 0.22);
  const bow = Math.min(dx, dy) * 0.28; // curvatura de la S

  const X = (i) => r.x0 + i * dx;
  const Y = (j) => r.y0 + j * dy;

  // Perlas solo en los nodos interiores: una perla centrada sobre el borde de la
  // celda quedaba partida por el recorte y dejaba medias lunas de menos de 1 mm
  // entre ella y el borde (imposibles de colorear). Los conectores que llegan al
  // borde parten de él, así las celdas del perímetro quedan cerradas como las demás.
  for (let i = 1; i < cols; i++)
    for (let j = 1; j < rows; j++) b.circle(X(i), Y(j), rp);

  // Conectores horizontales (curva en S entre perlas vecinas)
  for (let j = 1; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x1 = i === 0 ? X(0) : X(i) + rp;
      const x2 = i === cols - 1 ? X(cols) : X(i + 1) - rp;
      const y = Y(j);
      const dir = ((i + j) % 2 === 0) ? 1 : -1;
      b.moveTo(x1, y)
       .cubicTo(x1 + (x2 - x1) * 0.35, y - bow * dir,
                x2 - (x2 - x1) * 0.35, y + bow * dir, x2, y);
    }
  }
  // Conectores verticales
  for (let i = 1; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const y1 = j === 0 ? Y(0) : Y(j) + rp;
      const y2 = j === rows - 1 ? Y(rows) : Y(j + 1) - rp;
      const x = X(i);
      const dir = ((i + j) % 2 === 0) ? -1 : 1;
      b.moveTo(x, y1)
       .cubicTo(x - bow * dir, y1 + (y2 - y1) * 0.35,
                x + bow * dir, y2 - (y2 - y1) * 0.35, x, y2);
    }
  }
  return b.d;
}

// ---------------------------------------------------------------------------
// TIPPLE: burbujas de tamaños variados empaquetadas (sin solaparse).
// ---------------------------------------------------------------------------
export function fillTipple(rng, r, cfg) {
  const b = new PathBuilder({ sketchy: cfg.sketchy, rng });
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const minDim = Math.min(w, h);
  const rMax = Math.max(cfg.minGapMm * 1.6, 2.4, minDim * 0.16);
  // Burbuja mínima coloreable (antes 0.7 mm: un punto de tinta)
  const rMin = Math.max(1.6, cfg.minGapMm * 0.8, rMax * 0.22);
  const gap = cfg.minGapMm * 0.55;
  const placed = [];
  const attempts = 380;

  for (let a = 0; a < attempts; a++) {
    // sesgo hacia círculos pequeños para rellenar huecos
    const rad = rMin + Math.pow(rng(), 1.7) * (rMax - rMin);
    const cx = r.x0 + rad + rng() * (w - 2 * rad);
    const cy = r.y0 + rad + rng() * (h - 2 * rad);
    let ok = true;
    for (const p of placed) {
      if (Math.hypot(cx - p.x, cy - p.y) < rad + p.r + gap) { ok = false; break; }
    }
    if (ok) { placed.push({ x: cx, y: cy, r: rad }); b.circle(cx, cy, rad); }
  }
  return b.d;
}

// ---------------------------------------------------------------------------
// PRINTEMPS: rejilla de espirales (rollos) compactos.
// ---------------------------------------------------------------------------
export function fillPrintemps(rng, r, cfg) {
  const b = new PathBuilder({ sketchy: cfg.sketchy, rng });
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const minDim = Math.min(w, h);
  const gap = cfg.minGapMm;
  const cell = Math.max(gap * 5.6, minDim / rInt(rng, 3, 5));
  const cols = Math.max(1, Math.round(w / cell));
  const rows = Math.max(1, Math.round(h / cell));
  const dx = w / cols, dy = h / rows;
  const maxR = Math.min(dx, dy) * 0.43;
  // Cada vuelta deja al menos ~1.2 huecos para no formar manchitas en celdas chicas
  const turns = Math.min(2.4, Math.max(1.15, (maxR * 0.68 - gap * 0.45) / gap));

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const cx = r.x0 + dx * (i + 0.5);
      const cy = r.y0 + dy * (j + 0.5);
      if (cfg.inCell && !cfg.inCell(cx, cy, maxR * 0.97)) continue;
      // Rollo cerrado: un círculo cerrado con la espiral suelta dentro, sin tocarlo.
      b.moveTo(cx - maxR, cy).arcTo(maxR, maxR, 0, 1, 1, cx + maxR, cy).arcTo(maxR, maxR, 0, 1, 1, cx - maxR, cy);
      _spiral(b, cx, cy, maxR * 0.68, rFloat(rng, 0, Math.PI * 2), rng() < 0.5 ? 1 : -1, turns, Math.min(maxR * 0.25, gap * 0.45));
    }
  }
  return b.d;
}

function _spiral(b, cx, cy, maxR, a0, dir, turns = 2.4, r0 = 0) {
  const total = turns * Math.PI * 2;
  // Muestreo fino: con ~20 tramos las espirales chicas salían poligonales.
  const steps = Math.max(40, Math.round(maxR * 16));
  b.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0);
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const a = a0 + dir * total * t;
    const rad = r0 + (maxR - r0) * t;
    b.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
}

// ---------------------------------------------------------------------------
// CRESCENT MOON: filas de "lunas" (bultos) con auras concéntricas dentro.
// ---------------------------------------------------------------------------
export function fillCrescentMoon(rng, r, cfg) {
  const b = new PathBuilder({ sketchy: cfg.sketchy, rng });
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const minDim = Math.min(w, h);
  // Filas y bultos enteros: la rejilla acaba justo en los bordes de la caja.
  const rows = Math.max(1, Math.round(h / (cfg.cellMm || Math.max(cfg.minGapMm * 5.2, minDim / rInt(rng, 3, 5)))));
  const rowH = h / rows;
  const n = Math.max(1, Math.round(w / (rowH * 1.24)));
  const bump = Math.min(w / (2 * n), rowH * 0.72), step = w / n;
  // Cada aura deja una franja >= 1 hueco y el núcleo un semicírculo coloreable
  const auraGap = Math.max(cfg.minGapMm * 1.45, bump * 0.34);
  const auras = Math.max(0, Math.min(2, Math.floor((bump - cfg.minGapMm * 1.7) / auraGap)));

  for (let q = 1; q <= rows; q++) {
    const y = r.y0 + q * rowH;
    // Línea de base: sin ella los arcos quedaban abiertos y se leían como restos.
    b.moveTo(r.x0, y).lineTo(r.x1, y);
    for (let i = 0; i < n; i++) {
      const cx = r.x0 + (i + 0.5) * step;
      if (cfg.inCell && !cfg.inCell(cx, y - bump * 0.45, bump * 0.4)) continue;
      for (let k = 0; k <= auras; k++) {
        const rr = bump - k * auraGap;
        if (k && rr < cfg.minGapMm * 1.6) break;
        b.moveTo(cx - rr, y).arcTo(rr, rr, 0, 0, 1, cx + rr, y);
      }
    }
  }
  return b.d;
}

// ---------------------------------------------------------------------------
// FLORZ: rejilla diagonal de rombos con un pequeño motivo en cada nodo.
// ---------------------------------------------------------------------------
export function fillFlorz(rng, r, cfg) {
  const b = new PathBuilder({ sketchy: cfg.sketchy, rng });
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const minDim = Math.min(w, h);
  const g = cfg.cellMm || Math.max(cfg.minGapMm * 3.2, 7, minDim / rInt(rng, 4, 6));
  const cols = Math.max(2, Math.round(w / g));
  const rows = Math.max(2, Math.round(h / g));
  const dx = w / cols, dy = h / rows;
  // Rombo grande y entero: es un área para colorear, no un nudo de tinta.
  // Antes la rejilla lo atravesaba y lo partía en 4 triangulitos de <1 mm².
  const node = Math.max(1.8, cfg.minGapMm * 1.1, Math.min(dx, dy) * 0.22);
  const X = (i) => r.x0 + i * dx;
  const Y = (j) => r.y0 + j * dy;
  const isNode = (i, j) => i > 0 && i < cols && j > 0 && j < rows;

  // Rejilla en tramos que se detienen en la punta de cada rombo
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < cols; i++) {
      const xa = X(i) + (isNode(i, j) ? node : 0);
      const xb = X(i + 1) - (isNode(i + 1, j) ? node : 0);
      b.moveTo(xa, Y(j)).lineTo(xb, Y(j));
    }
  }
  for (let i = 0; i <= cols; i++) {
    for (let j = 0; j < rows; j++) {
      const ya = Y(j) + (isNode(i, j) ? node : 0);
      const yb = Y(j + 1) - (isNode(i, j + 1) ? node : 0);
      b.moveTo(X(i), ya).lineTo(X(i), yb);
    }
  }
  // Rombo solo en nodos INTERIORES: los del borde se recortarían a la mitad.
  for (let i = 1; i < cols; i++) {
    for (let j = 1; j < rows; j++) {
      const x = X(i), y = Y(j);
      b.moveTo(x, y - node).lineTo(x + node, y)
       .lineTo(x, y + node).lineTo(x - node, y).close();
    }
  }
  return b.d;
}
