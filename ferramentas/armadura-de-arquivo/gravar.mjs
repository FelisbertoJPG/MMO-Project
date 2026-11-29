#!/usr/bin/env node
// GRAVA uma armadura feita no editor (27/11/2026; a aba Armaduras do Editor de Personagem, "vestir no esqueleto" — o dono: "carregar
// apenas o esqueleto do player … colocarmos a armadura por cima do esqueleto … a armadura recebe aquele esqueleto, como se fosse um
// modelo novo com esqueleto do player"): a aba já fez a malha na pose T, os pesos (a pele do jogador debaixo, com as QUEBRAS) e a cor;
// aqui se confere, se mede a pele que ela esconde e se grava (pele.mjs `gravarArmadura`: o arquivo e a lista).
//   node ferramentas/armadura-de-arquivo/gravar.mjs <entrada.json>
//   entrada: { nome, corpo, lugar, conjunto, nomes, pos (cm), idx, cor (rgb por triângulo, 0–255), ossoDe, peso (4 por ponto), esconde?, bracos? }
//   node ferramentas/armadura-de-arquivo/gravar.mjs --refazer <id> [--bracos 70]   (a gravada: a pele escondida e a camada de novo)
// (28/11/2026, o dono: "a malha do peito por cima da malha da armadura (aquele problema das layers)": toda armadura gravada aqui é da
// CAMADA 1 — desenhada na frente da pele onde as duas se encostam — e esconde a pele que fica debaixo dela ou na frente dela com ela logo
// atrás, na pose T e de braços baixados `bracos` graus, a pose da hora de salvar — pele.mjs `escondeDaArmadura`)
// A última linha da saída é um JSON { ok, id, arquivo, triangulos, substituidas } (a rota do editor a lê).
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, LUGARES, idDoNome, ID_VALIDO, gravarArmadura, lerCorpo, escondeDaArmadura, rigidaNoTronco } from './pele.mjs';

const falhar = (m) => { console.error(`[armadura] ${m}`); console.log(JSON.stringify({ ok: false, erro: m })); process.exit(1); };
const args = process.argv.slice(2), opcao = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
let e, refazendo = null;
if (opcao('--refazer')) {
  // (REFAZER: a armadura já gravada, como entrada — a malha, os pesos e a cor dela; o nome e o lugar também)
  refazendo = opcao('--refazer');
  try {
    const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets/armaduras-de-arquivo', `${refazendo}.json`), 'utf8'));
    const de64 = (s, T) => { const b = Buffer.from(s, 'base64'); return Array.from(new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };
    e = { nome: j.rotulo ?? j.id, corpo: j.corpo, lugar: j.lugar, conjunto: j.conjunto, nomes: j.nomes, pos: de64(j.pos, Float32Array), idx: de64(j.idx32, Uint32Array), cor: de64(j.cor, Uint8Array), ossoDe: de64(j.ossoDe, Uint8Array), peso: de64(j.peso, Uint8Array), bracos: Number(opcao('--bracos') ?? 70) };
  } catch (err) { falhar(`não li a armadura ${refazendo}: ${err.message}`); }
} else {
  try { e = JSON.parse(fs.readFileSync(args[0], 'utf8')); } catch (err) { falhar(`não li a entrada: ${err.message}`); }
}
const inteiros = (l, max) => Array.isArray(l) && l.every((x) => Number.isInteger(x) && x >= 0 && x <= max);
const nome = typeof e?.nome === 'string' ? e.nome.trim() : '', id = refazendo ?? idDoNome(nome);
if (!nome || nome.length > 40 || !ID_VALIDO.test(id)) falhar('o nome da armadura (letras ou números, até 40)');
if (!/^[a-z0-9-]{1,30}$/.test(e.corpo ?? '') || !fs.existsSync(path.join(RAIZ, 'assets/corpos', `${e.corpo}.json`))) falhar(`não há o corpo de arquivo ${e.corpo}`);
if (!LUGARES.includes(e.lugar) || !Number.isInteger(e.conjunto) || e.conjunto < 1 || e.conjunto > 9) falhar('lugar ou conjunto torto');
if (!Array.isArray(e.nomes) || !e.nomes.length || e.nomes.length > 255 || !e.nomes.every((n) => typeof n === 'string' && /^[A-Za-z0-9_.]{1,40}$/.test(n))) falhar('os nomes dos ossos');
const nv = (e.pos?.length ?? 0) / 3;
if (!Array.isArray(e.pos) || !nv || !Number.isInteger(nv) || !e.pos.every((x) => Number.isFinite(x) && Math.abs(x) < 5000)) falhar('os pontos');
if (!inteiros(e.idx, nv - 1) || !e.idx.length || e.idx.length % 3) falhar('os triângulos');
if (!inteiros(e.cor, 255) || e.cor.length !== e.idx.length) falhar('as cores (rgb por triângulo)');
if (!inteiros(e.ossoDe, e.nomes.length - 1) || e.ossoDe.length !== nv * 4 || !inteiros(e.peso, 255) || e.peso.length !== nv * 4) falhar('os pesos (4 por ponto)');
if (e.esconde != null && !inteiros(e.esconde, 1e7)) falhar('o esconde');
// (a pele que ela esconde: a que veio — o ESCONDER NO CORPO da aba — mais a medida aqui, na pose T e na da hora de salvar)
const graus = Number.isFinite(e.bracos) && e.bracos >= 30 && e.bracos <= 90 ? e.bracos : 70;   // (salva na pose T ou quase: os braços baixados medidos a 70°, a pose do jogo parado)
const corpo = lerCorpo(e.corpo);
let peca = { pos: Float32Array.from(e.pos), idx: Uint32Array.from(e.idx), ossoDe: Uint8Array.from(e.ossoDe), peso: Uint8Array.from(e.peso), nomes: e.nomes };
// (RÍGIDA NO TRONCO — pele.mjs `rigidaNoTronco`: cada ponto do braço ou do tronco, a pose T de novo — o couro não estica quando o braço abre;
// só se ela foi salva de braços baixados: na pose T já está como o dono a pôs)
let cor = Uint8Array.from(e.cor), sovaco = 0;
if (graus >= 30 && (refazendo || (Number.isFinite(e.bracos) && e.bracos >= 30))) {
  const r = rigidaNoTronco(corpo, peca, graus);
  // (O SOVACO COLADO — a malha da Meshy é fechada: a ombreira presa à lateral do tronco por baixo; subindo a ombreira, os triângulos dessa
  // ligação viravam abas esticadas. Os que ficam mais de 2,5× maiores na pose T que nos braços baixados saem, como no vestir.mjs)
  const area = (P, i) => { const v = [0, 1, 2].map((k) => [P[peca.idx[i + k] * 3], P[peca.idx[i + k] * 3 + 1], P[peca.idx[i + k] * 3 + 2]]), a = v[1].map((x, k) => x - v[0][k]), b = v[2].map((x, k) => x - v[0][k]); return Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2; };
  // (… e os que esticam no COMPRIMENTO — a maior aresta mais de 1,8× —: as lascas finas debaixo da ombreira, que crescem pouco em área)
  const aresta = (P, i) => Math.max(...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(...[0, 1, 2].map((k) => P[peca.idx[i + a] * 3 + k] - P[peca.idx[i + b] * 3 + k]))));
  const fica = []; for (let i = 0; i < peca.idx.length; i += 3) if (area(r.pos, i) <= 2.5 * area(r.baixo, i) + 0.5 && aresta(r.pos, i) <= 1.8 * aresta(r.baixo, i) + 0.5) fica.push(i / 3);
  sovaco = peca.idx.length / 3 - fica.length;
  peca = { ...peca, pos: r.pos, ossoDe: r.ossoDe, peso: r.peso, idx: Uint32Array.from(fica.flatMap((t) => [peca.idx[t * 3], peca.idx[t * 3 + 1], peca.idx[t * 3 + 2]])) };
  cor = Uint8Array.from(fica.flatMap((t) => [cor[t * 3], cor[t * 3 + 1], cor[t * 3 + 2]]));
}
const medida = escondeDaArmadura(corpo, peca, { graus });
const esconde = [...new Set([...(e.esconde ?? []), ...medida])].sort((a, b) => a - b);
let g;
try {
  g = gravarArmadura({
    id, rotulo: nome, corpo: e.corpo, lugar: e.lugar, conjunto: e.conjunto, de: `a aba Armaduras do editor, "Salvar armadura" (ferramentas/armadura-de-arquivo/gravar.mjs${refazendo ? ' --refazer' : ''})`,
    nomes: e.nomes, pos: peca.pos, idx: peca.idx, cor, ossoDe: peca.ossoDe, peso: peca.peso, esconde: esconde.length ? esconde : null, camada: 1,
  });
} catch (err) { falhar(err.message); }
console.log(`[armadura] "${nome}": ${g.arquivo} — ${peca.idx.length / 3} triângulos no corpo ${e.corpo}, veste arm${e.conjunto}_${e.lugar}, camada 1, esconde ${esconde.length} triângulos da pele (braços a ${graus}° e pose T)${sovaco ? `, ${sovaco} triângulos esticados do sovaco colado fora (área > 2,5× ou aresta > 1,8×)` : ''}${g.substituidas.length ? ` (saíram da lista: ${g.substituidas.join(', ')})` : ''}`);
console.log(JSON.stringify({ ok: true, id, arquivo: g.arquivo, triangulos: peca.idx.length / 3, substituidas: g.substituidas }));
