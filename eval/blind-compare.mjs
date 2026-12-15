// Gera uma comparação às cegas (Sonnet × Haiku) para leitura humana.
// Uso: node eval/blind-compare.mjs eval/flow 5   -> eval/flow/blind/compare.md e eval/flow/blind/key.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [flow = 'eval/flow', n = '5'] = process.argv.slice(2);
const rows = (v) => Object.fromEntries(readFileSync(join(flow, v, 'results.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.prompt_id, r]));
const ref = (v, id) => { try { return JSON.parse(readFileSync(join(flow, v, 'traces', `${id}_rep0.json`), 'utf8')).at(-1).content; } catch { return null; } };
const a = rows('baseline'), b = rows('v1');
const ids = Object.keys(a).filter((id) => b[id] && a[id].tags?.[0] === 'alinhado').sort(() => Math.random() - 0.5).slice(0, +n);
const key = {};
let md = '# Comparação às cegas\n\nPara cada caso, leia as duas versões e anote qual é melhor (A, B ou empate) e por quê. Não abra `key.json` antes de terminar.\n';
for (const id of ids) {
  const flip = Math.random() < 0.5;
  key[id] = flip ? { A: 'v1 (haiku)', B: 'baseline (sonnet)' } : { A: 'baseline (sonnet)', B: 'v1 (haiku)' };
  const [A, B] = flip ? [ref('v1', id), ref('baseline', id)] : [ref('baseline', id), ref('v1', id)];
  md += `\n---\n\n## ${a[id].prompt}\n\n### Versão A\n\n\`\`\`\`json\n${A}\n\`\`\`\`\n\n### Versão B\n\n\`\`\`\`json\n${B}\n\`\`\`\`\n\n**Melhor:** ____  **Por quê:** ____\n`;
}
mkdirSync(join(flow, 'blind'), { recursive: true });
writeFileSync(join(flow, 'blind', 'compare.md'), md);
writeFileSync(join(flow, 'blind', 'key.json'), JSON.stringify(key, null, 2));
console.log(`gerado ${join(flow, 'blind', 'compare.md')} com ${ids.length} casos`);
