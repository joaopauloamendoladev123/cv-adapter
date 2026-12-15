// Gera dist/chrome e dist/firefox a partir do mesmo código-fonte.
// Diferença principal: Chrome usa background.service_worker; Firefox usa background.scripts.
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const targets = process.argv[2] ? [process.argv[2]] : ["chrome", "firefox"];
const base = JSON.parse(readFileSync("manifest.base.json", "utf8"));

const entries = {
  "background/index": "src/background/index.ts",
  "content/linkedin": "src/content/linkedin.ts",
  "content/gupy": "src/content/gupy.ts",
  "popup/popup": "src/popup/popup.ts",
  "options/options": "src/options/options.ts",
  "preview/preview": "src/preview/preview.ts",
};

for (const target of targets) {
  const out = `dist/${target}`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  const common = {
    bundle: true,
    target: target === "chrome" ? "chrome120" : "firefox142",
    define: { __BROWSER__: JSON.stringify(target) },
    logLevel: "warning",
  };
  // Opções em ESM: o pdf.js usa recursos de módulo.
  const { ["options/options"]: optionsEntry, ...scriptEntries } = entries;
  await build({ ...common, entryPoints: { "options/options": optionsEntry }, outdir: out, format: "esm" });
  await build({
    entryPoints: scriptEntries,
    outdir: out,
    bundle: true,
    format: "iife",
    target: target === "chrome" ? "chrome120" : "firefox142",
    define: { __BROWSER__: JSON.stringify(target) },
    logLevel: "warning",
  });

  const manifest = structuredClone(base);
  if (target === "chrome") {
    manifest.background = { service_worker: "background/index.js" };
  } else {
    manifest.background = { scripts: ["background/index.js"] };
    manifest.browser_specific_settings = {
      gecko: {
        id: "cv-adapter@example.com",
        strict_min_version: "142.0",
        // O CV (dados pessoais) e o texto da vaga são enviados ao provedor de LLM escolhido.
        data_collection_permissions: { required: ["personallyIdentifyingInfo", "websiteContent"] },
      },
    };
  }
  writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));

  for (const page of ["popup/popup.html", "options/options.html", "popup/popup.css", "preview/preview.html"]) {
    cpSync(`src/${page}`, `${out}/${page}`);
  }
  mkdirSync(`${out}/vendor`, { recursive: true });
  cpSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", `${out}/vendor/pdf.worker.min.mjs`);
  console.log(`✔ ${out}`);
}
