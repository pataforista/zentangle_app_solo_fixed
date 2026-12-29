// Abre la app en el navegador: sirve esta carpeta solo en este equipo.
// Windows: doble clic en «Abrir app.bat». Otros sistemas: node iniciar.mjs
// El puerto es fijo a propósito: «Mis libros» se guarda por dirección, y con
// otro puerto el navegador no los encontraría.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const PORT = Number(process.env.PORT) || 8000, URL_APP = `http://localhost:${PORT}/`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };

function openBrowser() {
  if (process.env.NO_OPEN) return;
  const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", URL_APP]] : process.platform === "darwin" ? ["open", [URL_APP]] : ["xdg-open", [URL_APP]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, URL_APP).pathname), file = resolve(join(ROOT, path === "/" ? "index.html" : path));
    // Nada fuera de la carpeta ni archivos ocultos (.git, .beads…).
    if (!file.startsWith(ROOT + sep) || path.split(/[/\\]/).some((p) => p.startsWith("."))) throw new Error("no");
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(body);
  } catch { res.writeHead(404); res.end("No encontrado"); }
});

server.on("error", async (err) => {
  if (err.code !== "EADDRINUSE") { console.error(err.message); process.exit(1); }
  // ¿Ya estaba abierta? Entonces basta con enseñarla.
  const html = await fetch(URL_APP).then((r) => r.text()).catch(() => "");
  if (html.includes("<title>Zentangle Creator</title>")) { console.log("La app ya estaba abierta."); openBrowser(); return; }
  console.error(`Otro programa usa el puerto ${PORT}. Ciérralo y vuelve a intentarlo.`);
  process.exitCode = 1;
});
server.listen(PORT, "localhost", () => {
  console.log(`\n  Zentangle Creator: ${URL_APP}\n\n  Deja esta ventana abierta mientras uses la app; ciérrala para terminar.\n`);
  openBrowser();
});
