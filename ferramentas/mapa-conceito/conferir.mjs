// O MUNDO × O MAPA CONCEITUAL: mudou o mundo (assets/mapa.json: chão aberto, área nova, uma
// passagem), rode isto e acerte o quadro/mapa-conceito.json NO MESMO COMMIT (regra do CLAUDE.md,
// o dono em 08/12/2026: "sempre quando atualizar o mundo, o mapa tem que atualizar junto").
// O desenho de baixo da página (o relevo, as árvores, as fogueiras) muda sozinho; as ÁREAS e as
// LIGAÇÕES não: são do dono, e quem mexe no mundo as acompanha.
//   node ferramentas/mapa-conceito/conferir.mjs        → as frases; sai com 1 se algo não bate
//   node ferramentas/mapa-conceito/conferir.mjs --json → o relatório inteiro (as células de cada lugar)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { conferirMundo, frasesDaConferencia, normalizar } from '../../quadro/mapa-geo.js';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ler = (f) => JSON.parse(fs.readFileSync(path.join(raiz, f), 'utf8'));
const mapa = ler('assets/mapa.json');
const grade = mapa.mapas?.[mapa.ativo];
if (!Array.isArray(grade)) { console.error(`a variante "${mapa.ativo}" não está no assets/mapa.json`); process.exit(2); }
const dados = normalizar(ler('quadro/mapa-conceito.json'));
const r = conferirMundo(grade, dados);

if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1));
const frases = frasesDaConferencia(r, dados.areas);
console.log(`O mundo (assets/mapa.json, "${mapa.ativo}", ${grade.length} × ${Math.max(...grade.map((l) => l.length))}) × o mapa conceitual (${dados.areas.length} áreas, ${dados.ligacoes.length} ligações)`);
if (!frases.length) console.log('✔ batem: todo chão do jogo está numa área ou num caminho, e as áreas "existe" têm chão.');
for (const f of frases) console.log(`⚠ ${f.texto}`);
process.exit(frases.length ? 1 : 0);
