import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const clientDir = path.join(root, "dist/client");
const manifestPath = path.join(root, "dist/server/vinext-client-assets.js");
const clientEntryPath = path.join(clientDir, "vinext-client-entry-manifest.json");

const clientAssetsSource = await readFile(manifestPath, "utf8");
const clientAssetsJson = clientAssetsSource.match(/^export default (.*);\s*$/s)?.[1];
if (!clientAssetsJson) {
  throw new Error("Não foi possível ler o manifesto de assets do vinext.");
}

const clientAssets = JSON.parse(clientAssetsJson);
const clientEntry = JSON.parse(await readFile(clientEntryPath, "utf8"));

function chunkFor(reference) {
  const chunks = clientAssets.dynamicPreloads?.[reference];
  const chunk = chunks?.find((item) => item.startsWith("_next/static/chunks/"));
  if (!chunk) {
    throw new Error(`Chunk não encontrado no manifesto: ${reference}`);
  }
  return `/${chunk}`;
}

const aliases = [
  ["/_next/static/chunks/index-BuUxxiB3.js", `/${clientEntry.appBrowserEntry}`],
  [
    "/_next/static/chunks/contracampo-app-DjrL_esH.js",
    chunkFor("components/contracampo-app.tsx"),
  ],
  [
    "/_next/static/chunks/layout-segment-context-DsyrPZ5f.js",
    chunkFor("node_modules/vinext/dist/shims/layout-segment-context.js"),
  ],
  [
    "/_next/static/chunks/app-route-prefetch-policy-unrrkW0s.js",
    chunkFor("node_modules/vinext/dist/shims/internal/app-route-prefetch-policy.js"),
  ],
];

for (const [, target] of aliases) {
  const targetPath = path.join(clientDir, target.slice(1));
  await readFile(targetPath);
}

const redirects = [
  "# Keep the server-rendered Worker HTML and its matching client chunks in sync.",
  ...aliases.map(([source, target]) => `${source} ${target} 200!`),
  "",
  "/* https://contracampo.syntra-b2b.workers.dev/:splat 200",
  "",
].join("\n");

await writeFile(path.join(clientDir, "_redirects"), redirects);
console.log(`Aliases preparados para ${aliases.length} chunks do Worker.`);
