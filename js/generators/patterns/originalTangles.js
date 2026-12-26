// originalTangles.js
// 15 tangles originales para el libro de colorear zentangle.
// Cada uno es visualmente distinto y rellena un rectángulo. Todos son
// «coloreables»: contorno sobre blanco, sin masas negras.
// Firma: fn(rng, box, cfg) → capas [{ d, fill, stroke? }] (como classicTangles.js).
import { REFINED } from "./refinedTangles.js";
import { PathBuilder } from "../../core/pathBuilder.js";
import { rFloat, rInt } from "../../core/prng.js";

const TAU = Math.PI * 2;
const W = "#fff";
const mk = (rng, cfg) => new PathBuilder({ sketchy: cfg.sketchy || 0, rng });
const dims = (r) => ({ w: r.x1 - r.x0, h: r.y1 - r.y0, cx: (r.x0 + r.x1) / 2, cy: (r.y0 + r.y1) / 2 });

// ---------------------------------------------------------------------------
// ONDAS: líneas onduladas paralelas suaves (como olas de agua calma).
// ---------------------------------------------------------------------------
function ondas(rng, r, cfg) {
  const g = cfg.gap;
  const { w, h, cx, cy } = dims(r);
  const s = g * rFloat(rng, 2.2, 3.0);
  const rot = rFloat(rng, -0.4, 0.4);
  const c = Math.cos(rot), sn = Math.sin(rot);
  const D = Math.hypot(w, h) / 2 + s;
  const lam = s * rFloat(rng, 3.5, 5.5);
  const amp = s * rFloat(rng, 0.3, 0.6);
  const ph = rFloat(rng, 0, TAU);
  const P = (u, v) => ({ x: cx + u * c - v * sn, y: cy + u * sn + v * c });
  const b = mk(rng, cfg);
  for (let v = -D; v <= D; v += s) {
    const pts = [];
    for (let u = -D; u <= D; u += lam / 10) {
      const yOff = Math.sin((u / lam) * TAU + ph) * amp;
      pts.push(P(u, v + yOff));
    }
    if (pts.length >= 2) {
      b.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) b.lineTo(pts[i].x, pts[i].y);
    }
  }
  return [{ d: b.d, fill: "none" }];
}

// ---------------------------------------------------------------------------
// NIDO: bucles concéntricos irregulares (como un nido de pájaro visto desde arriba).
// ---------------------------------------------------------------------------
function nido(rng, r, cfg) {
  const g = cfg.gap;
  const { w, h, cx, cy } = dims(r);
  const b = mk(rng, cfg);
  const maxR = Math.min(w, h) * 0.48;
  const nRings = Math.max(3, Math.round(maxR / (g * 1.8)));
  for (let ring = 1; ring <= nRings; ring++) {
    const R = maxR * (ring / nRings);
    const nPts = Math.max(8, Math.round(R * 1.2));
    const pts = [];
    for (let k = 0; k <= nPts; k++) {
      const a = (k / nPts) * TAU;
      const jitter = g * rFloat(rng, -0.6, 0.6);
      const rr = R + jitter;
      pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
    }
    // Curva cerrada por los puntos medios: sin esto el bucle acababa en pico.
    pts.pop();
    const n = pts.length, mid = (i) => ({ x: (pts[i % n].x + pts[(i + 1) % n].x) / 2, y: (pts[i % n].y + pts[(i + 1) % n].y) / 2 });
    b.moveTo(mid(n - 1).x, mid(n - 1).y);
    for (let i = 0; i < n; i++) {
      const { x: mx, y: my } = mid(i);
      b.quadTo(pts[i].x, pts[i].y, mx, my);
    }
    b.close();
  }
  return [{ d: b.d, fill: "none" }];
}

// Exportar los 15 tangles originales en el formato del pool.
export const ORIGINAL_TANGLES = [
  { id: "ondas", fn: ondas },
  { id: "semillas", fn: REFINED.semillas },
  { id: "telarana", fn: REFINED.telarana },
  { id: "ladrillos", fn: REFINED.ladrillos },
  { id: "corrientes", fn: REFINED.corrientes },
  { id: "espinas", fn: REFINED.espinas },
  { id: "red", fn: REFINED.red },
  { id: "gotas", fn: REFINED.gotas },
  { id: "lianas", fn: REFINED.lianas },
  { id: "nido", fn: nido },
  { id: "panal", fn: REFINED.panal },
  { id: "rizos", fn: REFINED.rizos },
  { id: "flechas", fn: REFINED.flechas },
  { id: "musgo", fn: REFINED.musgo },
  { id: "dunas", fn: REFINED.dunas },
];
