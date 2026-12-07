#!/usr/bin/env node
// GRAVA uma armadura feita no editor (27/11/2026; a aba Armaduras do Editor de Personagem, "vestir no esqueleto" — o dono: "carregar
// apenas o esqueleto do player … colocarmos a armadura por cima do esqueleto … a armadura recebe aquele esqueleto, como se fosse um
// modelo novo com esqueleto do player"): a aba já fez a malha na pose T, os pesos (a pele do jogador debaixo, com as QUEBRAS) e a cor;
// aqui se confere, se mede a pele que ela esconde e se grava (pele.mjs `gravarArmadura`: o arquivo e a lista).
//   node ferramentas/armadura-de-arquivo/gravar.mjs <entrada.json>
//   entrada: { nome, corpo, lugar, conjunto, nomes, pos (cm), idx, cor (rgb por triângulo, 0–255), ossoDe, peso (4 por ponto), esconde?, bracos? }
//   node ferramentas/armadura-de-arquivo/gravar.mjs --refazer <id> [--bracos 70] [--rigidos <meios.json>]   (a gravada: a pele escondida e a camada de novo;
//   `--rigidos`: os triângulos com o meio (cm, na pose T dela) num desses ficam RÍGIDOS — o "evitar de distorcer" do dono, pele.mjs `rigidaNasMarcas`;
//   `--sem-braco <meios.json | tudo>`: nesses (ou em todos) o braço não move mais a peça — pele.mjs `semBraco`; `--espelhar +x|-x`: fica esse
//   lado e o outro é a cópia dele — pele.mjs `espelharArmadura`; `--atras <lugares.json> [--atras-cm 4]`: esses triângulos da pele (o lugar no
//   arquivo do corpo) vão PARA TRÁS no desenho com ela vestida — a ponta que atravessa a peça some (guerreiro.js, a camada negativa);
//   `--justar gola,ombros [--folga 0.8]`: essas regiões vão até a folga da pele, o resto fica — pele.mjs `justarRegioes`;
//   `--peito-liso [x,y0,y1]`: saem os pedaços pequenos inteiros na frente do peito (cadarços, nó) e a fenda da casca fecha — pele.mjs `peitoLiso`;
//   `--simplificar [fração] [--erro 0.3]`: menos triângulos nos pedaços grandes — pele.mjs `simplificarArmadura`;
//   `--previa <saida.json>`: grava só ali)
// (28/11/2026, o dono: "a malha do peito por cima da malha da armadura (aquele problema das layers)": toda armadura gravada aqui é da
// CAMADA 1 — desenhada na frente da pele onde as duas se encostam — e esconde a pele que fica debaixo dela ou na frente dela com ela logo
// atrás, na pose T e de braços baixados `bracos` graus, a pose da hora de salvar — pele.mjs `escondeDaArmadura`)
// A última linha da saída é um JSON { ok, id, arquivo, triangulos, substituidas } (a rota do editor a lê).
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, LUGARES, idDoNome, ID_VALIDO, gravarArmadura, lerCorpo, escondeDaArmadura, rigidaNoTronco, rigidaNasMarcas, semBraco, espelharArmadura, justarRegioes, peitoLiso, simplificarArmadura } from './pele.mjs';

const falhar = (m) => { console.error(`[armadura] ${m}`); console.log(JSON.stringify({ ok: false, erro: m })); process.exit(1); };
const args = process.argv.slice(2), opcao = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
let e, refazendo = null;
if (opcao('--refazer')) {
  // (REFAZER: a armadura já gravada, como entrada — a malha, os pesos e a cor dela; o nome e o lugar também)
  refazendo = opcao('--refazer');
  try {
    const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets/armaduras-de-arquivo', `${refazendo}.json`), 'utf8'));
    const de64 = (s, T) => { const b = Buffer.from(s, 'base64'); return Array.from(new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };
    e = { nome: j.rotulo ?? j.id, corpo: j.corpo, lugar: j.lugar, conjunto: j.conjunto, nomes: j.nomes, pos: de64(j.pos, Float32Array), idx: de64(j.idx32, Uint32Array), cor: de64(j.cor, Uint8Array), ossoDe: de64(j.ossoDe, Uint8Array), peso: de64(j.peso, Uint8Array), bracos: Number(opcao('--bracos') ?? 70), ...(typeof j.atras32 === 'string' ? { atras: de64(j.atras32, Uint32Array), atrasCm: j.atrasCm } : {}) };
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
let cor = Uint8Array.from(e.cor);
// (RÍGIDA NO TRONCO: só os OSSOS mudam — nenhum triângulo sai da peça; 29/11/2026, o dono, depois de eu tirar o "sovaco colado" da
// armadura dele e abrir um rombo: "ao invés de só impedir de distorcer tu removeu a área". A malha é do dono: aqui nada se apaga)
// (os triângulos com o meio num dos meios de um arquivo — os de um recado do dono)
const marcadosDe = (arq) => {
  let meios = [];
  try { meios = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (err) { falhar(`não li ${arq}: ${err.message}`); }
  const l = [];
  for (let t = 0; t < peca.idx.length / 3; t++) {
    const c = [0, 1, 2].map((k) => (peca.pos[peca.idx[t * 3] * 3 + k] + peca.pos[peca.idx[t * 3 + 1] * 3 + k] + peca.pos[peca.idx[t * 3 + 2] * 3 + k]) / 3);
    if (meios.some((m) => Math.abs(m[0] - c[0]) < 0.02 && Math.abs(m[1] - c[1]) < 0.02 && Math.abs(m[2] - c[2]) < 0.02)) l.push(t);
  }
  console.log(`[armadura] ${l.length} de ${meios.length} marcados achados`);
  return l;
};
if (opcao('--espelhar')) {
  // (ESPELHAR: só a geometria, a cor e os pesos trocam de lado — os ossos de cada ponto ficam como estavam no lado que fica)
  const lado = opcao('--espelhar') === '-x' ? -1 : 1, r = espelharArmadura({ ...peca, cor }, lado);
  peca = { ...peca, pos: r.pos, idx: r.idx, ossoDe: r.ossoDe, peso: r.peso }; cor = r.cor;
  console.log(`[armadura] espelhar: o lado ${lado > 0 ? '+x' : '-x'} ficou (${r.ficou} triângulos) e o outro é a cópia dele (${r.saiu} triângulos do outro lado trocados) — ${peca.idx.length / 3} no total`);
} else if (opcao('--sem-braco')) {
  const r = semBraco(corpo, peca, graus, opcao('--sem-braco') === 'tudo' ? null : marcadosDe(opcao('--sem-braco')));
  peca = { ...peca, pos: r.pos, ossoDe: r.ossoDe, peso: r.peso };
  console.log(`[armadura] sem o braço: ${r.pontos} pontos seguem só o tronco`);
} else if (opcao('--rigidos')) {
  // (EVITAR DE DISTORCER: só os marcados mudam — o resto da peça fica como está)
  let meios = [];
  try { meios = JSON.parse(fs.readFileSync(opcao('--rigidos'), 'utf8')); } catch (err) { falhar(`não li os rígidos: ${err.message}`); }
  const marcados = [];
  for (let t = 0; t < peca.idx.length / 3; t++) {
    const c = [0, 1, 2].map((k) => (peca.pos[peca.idx[t * 3] * 3 + k] + peca.pos[peca.idx[t * 3 + 1] * 3 + k] + peca.pos[peca.idx[t * 3 + 2] * 3 + k]) / 3);
    if (meios.some((m) => Math.abs(m[0] - c[0]) < 0.02 && Math.abs(m[1] - c[1]) < 0.02 && Math.abs(m[2] - c[2]) < 0.02)) marcados.push(t);
  }
  const r = rigidaNasMarcas(corpo, peca, graus, marcados);
  peca = { ...peca, pos: r.pos, ossoDe: r.ossoDe, peso: r.peso };
  console.log(`[armadura] evitar de distorcer: ${marcados.length} de ${meios.length} marcados achados; regiões rígidas: ${r.regioes.map((x) => `${x.triangulos} triângulos em ${x.osso}`).join(', ')}`);
} else if (opcao('--justar')) {
  // (JUSTAR: a gola e os ombros — ou o que vier — até a folga da pele, sumindo em volta; 06/12/2026, T-034, o dono: "pode aproximar a gola e os ombros")
  const regioes = opcao('--justar').split(',').filter((r) => ['gola', 'ombros'].includes(r)), folga = Number(opcao('--folga') ?? 0.8) || 0.8;
  if (!regioes.length) falhar('--justar: gola, ombros ou gola,ombros');
  const r = justarRegioes(corpo, peca, { regioes, folga });
  peca = { ...peca, pos: r.pos };
  console.log(`[armadura] justar ${regioes.join(' e ')} a ${folga} cm da pele — a face de fora (90% dos pontos): antes ${JSON.stringify(r.mediu.antes)} cm, depois ${JSON.stringify(r.mediu.depois)} cm`);
} else if (args.includes('--peito-liso') || args.includes('--simplificar')) {
  // (PEITO LISO e SIMPLIFICAR — 06/12/2026, T-035, o dono: "reduzir a quantidade. No centro do peito tem muitas malhas se sobrepondo")
  const nums = (s) => (s && !s.startsWith('--') ? s.split(',').map(Number) : []);
  if (args.includes('--peito-liso')) {
    const [x = 4.5, y0 = 118, y1 = 158] = nums(opcao('--peito-liso')), r = peitoLiso(peca, cor, { x, y0, y1 });
    peca = { ...peca, pos: r.pos, idx: r.idx, ossoDe: r.ossoDe, peso: r.peso }; cor = r.cor;
    console.log(`[armadura] peito liso: ${r.pedacos} pedaços soltos da frente saíram (${r.tirados} triângulos); a fenda fechou com ${r.costura} triângulos`);
  }
  if (args.includes('--simplificar')) {
    const [fracao = 0.6] = nums(opcao('--simplificar')), r = simplificarArmadura(peca, cor, { fracao, erro: Number(opcao('--erro') ?? 0.3) || 0.3 });
    peca = { ...peca, pos: r.pos, idx: r.idx, ossoDe: r.ossoDe, peso: r.peso }; cor = r.cor;
    console.log(`[armadura] simplificar: os pedaços grandes de ${r.antes} para ${r.depois} triângulos (o maior desvio ${r.erroMax.toFixed(2)} cm)`);
  }
} else if (opcao('--atras')) {
  // (PARA TRÁS: a peça não muda — só a lista da pele que vai para trás no desenho, abaixo)
} else if (graus >= 30 && !refazendo && Number.isFinite(e.bracos) && e.bracos >= 30) { const r = rigidaNoTronco(corpo, peca, graus); peca = { ...peca, pos: r.pos, ossoDe: r.ossoDe, peso: r.peso }; }
const medida = escondeDaArmadura(corpo, peca, { graus });
// (a pele PARA TRÁS: a que ela já tinha mais a do `--atras`)
let atras = Array.isArray(e.atras) ? e.atras : [], atrasCm = Number(opcao('--atras-cm') ?? e.atrasCm ?? 4) || 4;
if (opcao('--atras')) {
  try { atras = [...new Set([...atras, ...JSON.parse(fs.readFileSync(opcao('--atras'), 'utf8')).filter((t) => Number.isInteger(t) && t >= 0 && t < corpo.I.length / 3)])].sort((a, b) => a - b); } catch (err) { falhar(`não li ${opcao('--atras')}: ${err.message}`); }
  console.log(`[armadura] para trás no desenho: ${atras.length} triângulos da pele, ${atrasCm} cm`);
}
const esconde = [...new Set([...(e.esconde ?? []), ...medida])].sort((a, b) => a - b);
let g;
try {
  g = gravarArmadura({
    previa: opcao('--previa'), id, rotulo: nome, corpo: e.corpo, lugar: e.lugar, conjunto: e.conjunto, de: `a aba Armaduras do editor, "Salvar armadura" (ferramentas/armadura-de-arquivo/gravar.mjs${refazendo ? ' --refazer' : ''})`,
    nomes: e.nomes, pos: peca.pos, idx: peca.idx, cor, ossoDe: peca.ossoDe, peso: peca.peso, esconde: esconde.length ? esconde : null, camada: 1, atras, atrasCm,
  });
} catch (err) { falhar(err.message); }
console.log(`[armadura] "${nome}": ${g.arquivo} — ${peca.idx.length / 3} triângulos no corpo ${e.corpo}, veste arm${e.conjunto}_${e.lugar}, camada 1, esconde ${esconde.length} triângulos da pele (braços a ${graus}° e pose T)${g.substituidas.length ? ` (saíram da lista: ${g.substituidas.join(', ')})` : ''}`);
console.log(JSON.stringify({ ok: true, id, arquivo: g.arquivo, triangulos: peca.idx.length / 3, substituidas: g.substituidas }));
