import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publishDir = path.join(root, "dist/spa");

const redirects = [
  "# Keep the API on the Cloudflare Worker that is bound to D1.",
  "/api/* https://contracampo.syntra-b2b.workers.dev/api/:splat 200!",
  "",
  "# Let the client application handle its own internal navigation.",
  "/* /index.html 200",
  "",
].join("\n");

const headers = [
  "/*",
  "  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'",
  "  X-Content-Type-Options: nosniff",
  "  X-Frame-Options: DENY",
  "  Referrer-Policy: strict-origin-when-cross-origin",
  "  Permissions-Policy: camera=(), microphone=(), geolocation=()",
  "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
  "",
].join("\n");

await writeFile(path.join(publishDir, "_redirects"), redirects);
await writeFile(path.join(publishDir, "_headers"), headers);

console.log("SPA, proxy da API e cabeçalhos de segurança preparados.");
