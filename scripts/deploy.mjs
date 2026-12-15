// Publica tudo no Supabase com um comando: banco (migrações), função "api" e extensão na versão cloud.
// Uso: npm run deploy   (precisa ter feito "npx supabase login" e "npx supabase link" uma vez)
import { spawnSync } from "node:child_process";

function run(cmd, cwd = ".") {
  console.log(`\n▶ ${cmd}`);
  const r = spawnSync(cmd, { cwd, stdio: "inherit", shell: true });
  if (r.status !== 0) { console.error(`\n✖ Falhou: ${cmd}`); process.exit(r.status ?? 1); }
}

run("npm run server:build");
run("npx supabase db push --remote", "server");
run("npx supabase functions deploy api --use-api --no-verify-jwt", "server");
run("node scripts/build.mjs --cloud");
console.log("\n✔ Pronto. Recarregue a extensão em brave://extensions (botão ↻).");
