// Lanza test_verify.mjs por partes, varias a la vez (mismas pruebas, menos espera).
// Uso: npm test   (node _samples/testParallel.mjs 2 14 corre solo esas partes; JOBS=2 si la memoria va justa; FAST=1 para la muestra rápida)
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism, freemem } from "node:os";
import { fileURLToPath } from "node:url";

const FILE = fileURLToPath(new URL("../test_verify.mjs", import.meta.url));
const parts = Number(readFileSync(FILE, "utf8").match(/PARTS = (\d+)/)[1]);
// Cada parte puede pedir hasta ~2 GB al rasterizar: el reparto respeta la memoria libre.
const jobs = Number(process.env.JOBS) || Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2), Math.floor(freemem() / 2 ** 31)));
// Las pruebas 11 y 20 (partes 2 y 12) recorren todas las figuras: van en tramos y por delante.
// En la muestra rápida no: con siete figuras por tramo, las medias saltan el límite por azar.
const SLICED = process.env.FAST === "1" ? {} : { 12: 4, 2: 8 }, only = process.argv.slice(2).map(Number);
const queue = [...Object.entries(SLICED).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => ({ k: Number(k), slice: `${i}/${n}` }))), ...Array.from({ length: parts }, (_, k) => ({ k })).filter((x) => !SLICED[x.k])]
  .filter((x) => !only.length || only.includes(x.k));
const t0 = Date.now(), all = queue.length;
let failed = 0;
// Prueba 20: figuras escondidas de los tramos de la parte 12, sumadas (el mínimo es del repertorio completo).
const sum = { n: 0, figs: 0, hidden: 0, nested: 0 };

const run = ({ k, slice }) => new Promise((done) => {
  const t = Date.now(), c = spawn(process.execPath, [FILE], { env: { ...process.env, PART: String(k), ...(slice ? { SLICE: slice } : {}) } });
  let out = "";
  c.stdout.on("data", (d) => (out += d));
  c.stderr.on("data", (d) => (out += d));
  c.on("close", (code) => {
    const secs = ((Date.now() - t) / 1000).toFixed(0);
    if (code) { failed++; console.log(`❌ Parte ${k}${slice ? ` [${slice}]` : ""} (${secs} s)\n${out}`); } else console.log(`✓ Parte ${k}${slice ? ` [${slice}]` : ""} (${secs} s)`);
    const m = out.match(/TOTALES figuras=(\d+) escondidas=(\d+) dentro=(\d+)/);
    if (m) { sum.n++; sum.figs += +m[1]; sum.hidden += +m[2]; sum.nested += +m[3]; }
    done();
  });
});
await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
if ((!only.length || only.includes(12)) && process.env.FAST !== "1") {
  const ok = sum.n === SLICED[12] && sum.hidden >= sum.figs * 2 && sum.nested >= 4;
  console.log(`${ok ? "✓" : "❌"} Figuras escondidas: ${sum.hidden} en ${sum.figs} figuras (mínimo ${sum.figs * 2}), ${sum.nested} dentro de su figura (mínimo 4), ${sum.n}/${SLICED[12]} tramos.`);
  if (!ok) failed++;
}
console.log(failed ? `\n❌ ${failed} de ${all} partes fallan` : `\n🎉 Las ${all} partes pasan (${((Date.now() - t0) / 1000).toFixed(0)} s, ${jobs} a la vez)`);
process.exit(failed ? 1 : 0);
