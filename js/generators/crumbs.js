// crumbs.js
// Limpieza de migas: al recortar un patrón contra un borde quedan trocitos de
// línea sueltos (1–3 mm, sin unirse a nada) que se leen como suciedad de
// imprenta. Se rasteriza el área, se buscan esos trazos aislados y se tapan
// con blanco. No se toca nada que encierre una zona (perlas, ojos, bolitas),
// ni los puntos macizos a propósito (pupilas), ni nada unido a otra línea.
const fmt = (n) => (Math.round(Number(n) * 1000) / 1000).toString();

export async function sweepCrumbs(doc, { areaMm: a, rasterize, pxPerMm = 5, maxMm = 3 } = {}) {
  if (typeof rasterize !== "function" || !a || !doc?.body?.length) return { crumbs: 0 };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(a.x)} ${fmt(a.y)} ${fmt(a.w)} ${fmt(a.h)}" width="${fmt(a.w)}mm" height="${fmt(a.h)}mm"><defs>${(doc.defs || []).join("\n")}</defs><rect x="${fmt(a.x - 1)}" y="${fmt(a.y - 1)}" width="${fmt(a.w + 2)}" height="${fmt(a.h + 2)}" fill="#fff"/>${doc.body.join("\n")}</svg>`;
  const r = await rasterize(svg, Math.max(8, Math.round(a.w * pxPerMm)), Math.max(8, Math.round(a.h * pxPerMm)));
  if (!r?.data) return { crumbs: 0 };
  const w = r.width, h = r.height, N = w * h, px = w / a.w, big = maxMm * px;
  // Umbral alto: el borde suavizado también cuenta, así se tapa entero.
  const ink = new Uint8Array(N);
  for (let i = 0; i < N; i++) ink[i] = r.data[i * 4] < 250 ? 1 : 0;
  const seen = new Uint8Array(N), stack = new Int32Array(N), rects = [];
  let crumbs = 0;
  for (let s = 0; s < N; s++) {
    if (!ink[s] || seen[s]) continue;
    let sp = 0, n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    const px0 = [];
    stack[sp++] = s; seen[s] = 1;
    while (sp) {
      const k = stack[--sp], x = k % w, y = (k - x) / w;
      if (n++ < 4000) px0.push(k);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (ink[q] && !seen[q]) { seen[q] = 1; stack[sp++] = q; }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (Math.hypot(bw, bh) > big || n > 4000) continue;
    // Punto macizo: compacto y de más de 0.9 mm. Es un ojo o un adorno.
    if (Math.min(bw, bh) > 0.9 * px && n / (bw * bh) > 0.66) continue;
    // ¿Encierra blanco? Entonces es una pieza para colorear: se queda.
    const W2 = bw + 2, H2 = bh + 2, out = new Uint8Array(W2 * H2);
    for (const k of px0) { const x = k % w; out[((k - x) / w - y0 + 1) * W2 + (x - x0 + 1)] = 2; }
    const q = [0]; out[0] = 1; let reached = 1;
    while (q.length) {
      const k = q.pop(), x = k % W2;
      for (const m of [x > 0 ? k - 1 : -1, x < W2 - 1 ? k + 1 : -1, k - W2, k + W2]) if (m >= 0 && m < out.length && !out[m]) { out[m] = 1; reached++; q.push(m); }
    }
    if (reached + n < out.length) continue;
    crumbs++;
    // Se tapa fila a fila: nunca pisa la línea vecina (hay al menos 1 px entre ambas).
    for (let y = y0; y <= y1; y++) {
      let from = -1;
      for (let x = x0; x <= x1 + 1; x++) {
        const on = x <= x1 && out[(y - y0 + 1) * W2 + (x - x0 + 1)] === 2;
        if (on && from < 0) from = x;
        if (!on && from >= 0) { rects.push(`M${fmt(a.x + (from - 0.3) / px)} ${fmt(a.y + (y - 0.3) / px)}h${fmt((x - from + 0.6) / px)}v${fmt(1.6 / px)}h${fmt(-(x - from + 0.6) / px)}z`); from = -1; }
      }
    }
  }
  if (rects.length) doc.body.push(`<path d="${rects.join("")}" fill="#fff" stroke="none" data-sweep="${crumbs}"/>`);
  return { crumbs };
}
