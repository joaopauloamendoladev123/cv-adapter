// Gera dist/chrome e dist/firefox a partir do mesmo código-fonte.
// Diferença principal: Chrome usa background.service_worker; Firefox usa background.scripts.
import { build } from "esbuild";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

// Lê o arquivo .env (se existir) para não precisar definir variáveis no terminal. Variáveis já definidas têm prioridade.
if (existsSync(".env")) process.loadEnvFile(".env");
if (process.argv.includes("--cloud")) process.env.EDITION = "cloud";
if (process.argv.includes("--dev")) process.env.EDITION = "dev";
// --store: pacote para enviar à Chrome Web Store (a loja não aceita o campo "key" no manifest).
const STORE = process.argv.includes("--store");
const targets = process.argv[2] && !process.argv[2].startsWith("--") ? [process.argv[2]] : ["chrome", "firefox"];
// Padrão: versão de produção (só conta com créditos), apontando para SUPABASE_URL/SUPABASE_ANON_KEY do .env.
// A versão de desenvolvimento (simulador, chave própria, Ollama) só sai com --dev ou EDITION=dev.
const EDITION = process.env.EDITION === "dev" ? "dev" : "cloud";
const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY ?? "";
if (EDITION === "cloud" && !(SUPABASE_URL && SUPABASE_ANON_KEY)) {
  console.error("✖ Faltam SUPABASE_URL e SUPABASE_ANON_KEY no arquivo .env (copie de .env.example e preencha a chave publishable).\n  Para gerar a versão de teste/desenvolvimento, use: npm run build:dev");
  process.exit(1);
}
const defines = {
  __EDITION__: JSON.stringify(EDITION),
  __SUPABASE_URL__: JSON.stringify(SUPABASE_URL),
  __SUPABASE_ANON_KEY__: JSON.stringify(SUPABASE_ANON_KEY),
};
const base = JSON.parse(readFileSync("manifest.base.json", "utf8"));

const entries = {
  "background/index": "src/background/index.ts",
  "content/linkedin": "src/content/linkedin.ts",
  "content/gupy": "src/content/gupy.ts",
  "content/generic": "src/content/generic.ts",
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
    define: { __BROWSER__: JSON.stringify(target), ...defines },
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
    define: { __BROWSER__: JSON.stringify(target), ...defines },
    logLevel: "warning",
  });

  const manifest = structuredClone(base);
  if (SUPABASE_URL) {
    manifest.permissions.push("identity");
    manifest.host_permissions.push(`${new URL(SUPABASE_URL).origin}/*`);
  }
  // Produção: só os sites de vaga opcionais (o botão na página, se o usuário permitir); nada de APIs de IA nem localhost.
  if (EDITION === "cloud") manifest.optional_host_permissions = manifest.optional_host_permissions.filter((o) => !/anthropic|openai|localhost|127\.0\.0\.1/.test(o));
  if (target === "chrome") {
    manifest.background = { service_worker: "background/index.js" };
    // Chave pública fixa: mantém o mesmo ID da extensão em qualquer pasta/computador (a URL de retorno do login
    // Google depende dele). Depois de publicada, usamos a chave da loja (extension-key.store.pub), assim a versão
    // carregada como pasta tem o mesmo ID da loja. A loja não aceita "key", então o pacote --store vai sem ela.
    const storeKey = new URL("../extension-key.store.pub", import.meta.url);
    const keyFile = existsSync(storeKey) ? storeKey : new URL("../extension-key.pub", import.meta.url);
    if (!STORE) manifest.key = readFileSync(keyFile, "utf8").replace(/-----[^-]+-----|\s/g, "").trim();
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

  for (const page of ["popup/popup.html", "options/options.html", "options/options.css", "popup/popup.css", "preview/preview.html", "ui/theme.css"]) {
    cpSync(`src/${page}`, `${out}/${page}`);
  }
  cpSync("icons", `${out}/icons`, { recursive: true });
  cpSync("_locales", `${out}/_locales`, { recursive: true });
  mkdirSync(`${out}/vendor`, { recursive: true });
  cpSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", `${out}/vendor/pdf.worker.min.mjs`);
  console.log(`✔ ${out}`);
}
