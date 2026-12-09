// O JARDIM APODRECIDO (07/12/2026) — a casa da MYCOHYDRA, no jeito da imagem que o dono trouxe: um pomar
// podre e enevoado, árvores retorcidas com frutas podres, flores gigantes murchas, folhas largas, um riacho
// de água parada e poças no chão de lama.
//
// ONDE (08/12/2026, T-046): AO SUL DA MASMORRA, descendo da ponta sul da Floresta (a área 15 do mapa
// conceitual, `quadro/mapa-conceito.json`). Nasceu a leste das WindHills; lá agora é a costa (a foz, a
// praia e as colinas: `costa.mjs`). O desenho do jardim é o MESMO de antes, girado 90°: ele é escrito na
// PLANTA DO JARDIM (as coordenadas `ELIPSE`, `HIDRA`, `RIACHO`... são as do lugar antigo, a entrada a
// oeste) e `paraMundo` o leva para o lugar novo (a entrada ao norte, a hidra ao sul).
//
// O que faz (tudo determinístico; refaz a região inteira a cada rodada):
//   - ALONGA o mapa (`mapa.json` → `mapas.floresta`) para o SUL (linhas de rocha no fim, se faltarem: nada
//     do que existia muda de lugar), pinta o jardim (`f`, uma elipse de borda irregular) e abre a PASSAGEM
//     da Floresta (linhas 21–27, colunas 17–19: era rocha);
//   - ESCULPE o chão (`relevo.floresta.pontos`): ondulado, subindo junto à borda (esconde a rocha), plano
//     na clareira da hidra, e o leito do RIACHO e das POÇAS abaixo do nível da água;
//   - grava a ÁGUA turva (`agua.floresta`: as entradas `riacho-*` e `poca-*`, com `turva: true` — o
//     `js/agua.js` a pinta de verde-lodo) e a ZONA do clima (`zonas.floresta`: `jardim` — a névoa, o céu,
//     a lama e a neblina baixa são do jogo: `js/jardim.js`, `corDoChao`);
//   - TIRA DA PASSAGEM, no mesmo índice, as árvores e pedras da borda sul da Floresta que estavam nela;
//   - PÕE as peças no FIM do `decor.json`, marcadas com `"de": "jardim"` (as de uma rodada anterior saem antes).
// A hidra (`CHEFES.mycohydra`, js/inimigos/nascimentos.js) e a fogueira (`jardim`, `FOGUEIRAS_DO_MAPA` no
// js/mapa-logico.js) ficam no código: o lugar delas é o que este script imprime no fim.
//
// Antes, as peças: node ferramentas/cenarios/jardim-pecas.mjs
// Uso (da raiz do jogo): node ferramentas/cenarios/jardim.mjs — e depois o costa.mjs
import fs from 'node:fs';

const CELL = 6, S = 1.5;
// ---- a PLANTA DO JARDIM (m, o desenho de 07/12/2026: a entrada a oeste, a hidra a leste)
const ELIPSE = { x: 720, z: 72, rx: 69, rz: 55 };    // o jardim
const HIDRA = { x: 744, z: 66 };                     // a clareira da hidra
const FOGUEIRA = { x: 664, z: 78 };                  // a fogueira da entrada
const ENTRADA_Z = 84;                                // o meio da passagem, na planta
const NIVEL = -0.3;                                  // a superfície da água (m)
// o RIACHO: nasce num poço atrás da hidra e desce serpenteando até a entrada, onde acaba num brejo
const RIACHO = [[764, 52], [750, 46], [734, 44], [720, 50], [708, 63], [696, 78], [682, 90], [676, 94]];
const POCOS = [{ x: 764, z: 52, r: 6.5 }, { x: 676, z: 94, r: 4.8 }];
const POCAS = [[688, 64, 3.4], [718, 86, 4], [729, 93, 3.2], [706, 104, 3.6], [753, 85, 3]];

// ---- ONDE ele fica no mundo: o centro da elipse (m) e o giro de 90° (o oeste da planta vira o norte)
const CENTRO = { x: 120, z: 214 };
const paraMundo = (xl, zl) => [CENTRO.x - (zl - ELIPSE.z), CENTRO.z + (xl - ELIPSE.x)];
const daPlanta = (x, z) => [ELIPSE.x + (z - CENTRO.z), ELIPSE.z + (CENTRO.x - x)];
const GIRO = Math.PI / 2;                            // o quanto as peças giram junto
const PASSAGEM = { linhas: [21, 27], colunas: [17, 19] };   // da ponta sul da Floresta (linha 21) ao jardim
const REGIAO = { linha: 25, colunas: [0, 34] };      // a região do jardim no mundo: da linha 25 para baixo (a 24 tem celas da masmorra)
const ZONA = { nome: 'jardim', area: [[25, 8], [49, 33]], borda: 2 };   // da linha 25: a masmorra (até a 24) fica de fora

const arqMapa = 'assets/mapa.json', arqDecor = 'assets/decor.json';
const mapa = JSON.parse(fs.readFileSync(arqMapa, 'utf8'));
const linhas = mapa.mapas.floresta, rel = mapa.relevo.floresta, pp = rel.passo;
if (linhas.length < 26 || linhas[0].length < 109) throw new Error('o mapa é menor que o das WindHills: nada feito');

// ---- sorteio e ruído (determinísticos)
let semente = 20261207;
const rnd = () => ((semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296);
const entre = (a, b) => a + rnd() * (b - a);
const um = (l) => l[Math.floor(rnd() * l.length)];
const hash = (i, k) => { let h = (i * 374761393 + k * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sv = (t) => t * t * (3 - 2 * t);
const ruido = (x, z) => { const i = Math.floor(x), k = Math.floor(z), tx = sv(x - i), tz = sv(z - k), a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1); return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz; };
const suave = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

// ---- o tamanho: linhas de rocha no fim até caber o jardim (o costa.mjs pode alongar mais)
const ALTURA = Math.ceil((CENTRO.z + ELIPSE.rx * 1.15) / CELL) + 2;
const LARGURA = linhas[0].length;
while (linhas.length < ALTURA) linhas.push('#'.repeat(LARGURA));

// ---- a FORMA: a elipse de borda irregular, a passagem e o terreiro da fogueira (a forma é da planta)
const q = (x, z) => Math.hypot((x - ELIPSE.x) / ELIPSE.rx, (z - ELIPSE.z) / ELIPSE.rz);
const naPassagem = (r, c) => r >= PASSAGEM.linhas[0] && r <= PASSAGEM.linhas[1] && c >= PASSAGEM.colunas[0] && c <= PASSAGEM.colunas[1];
const naRegiao = (r, c) => (r >= REGIAO.linha && c >= REGIAO.colunas[0] && c <= REGIAO.colunas[1]) || naPassagem(r, c);
const doJardim = (r, c) => {
  if (r < 1 || r > linhas.length - 2 || c < 1) return false;
  const [xl, zl] = daPlanta(c * CELL, r * CELL);
  if (naPassagem(r, c) || Math.hypot(xl - FOGUEIRA.x, zl - FOGUEIRA.z) < 10) return true;
  if (r < REGIAO.linha + 1) return false;
  const d = (xl - ELIPSE.x) ** 2 / ELIPSE.rx ** 2 + (zl - ELIPSE.z) ** 2 / ELIPSE.rz ** 2;
  return d < 0.8 + 0.3 * ruido(c * 0.21 + 40, r * 0.21 + 9);
};
// pinta (fora da região, só a passagem: a Floresta e a masmorra não mudam)
for (let r = 0; r < linhas.length; r++) {
  const l = linhas[r].split('');
  for (let c = REGIAO.colunas[0]; c <= REGIAO.colunas[1]; c++) {
    if (!naRegiao(r, c)) continue;
    if (naPassagem(r, c)) { l[c] = 'f'; continue; }
    l[c] = doJardim(r, c) ? 'f' : '#';
  }
  linhas[r] = l.join('');
}
const ch = (r, c) => linhas[r]?.[c] ?? '#';
const chMundo = (x, z) => ch(Math.round(z / CELL), Math.round(x / CELL));
const chEm = (xl, zl) => chMundo(...paraMundo(xl, zl));
/** O ponto (da planta) está no chão do jardim, com `folga` m de chão em volta? */
const livre = (x, z, folga = 1.5) => [[0, 0], [folga, 0], [-folga, 0], [0, folga], [0, -folga]].every(([dx, dz]) => chEm(x + dx, z + dz) === 'f');

// ---- o RIACHO: a distância até ele e a largura dele ali (na planta)
const trechos = RIACHO.slice(1).map((b, i) => [RIACHO[i], b]);
const compTotal = trechos.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
function riacho(x, z) {
  let melhor = { d: Infinity, s: 0 }, ate = 0;
  for (const [a, b] of trechos) {
    const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2));
    const d = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t);
    if (d < melhor.d) melhor = { d, s: (ate + t * Math.sqrt(l2)) / compTotal };
    ate += Math.sqrt(l2);
  }
  // a largura (meia) varia; nos poços ela abre
  let w = 1.9 + 0.7 * Math.sin(melhor.s * 17) * Math.sin(melhor.s * 5 + 1);
  for (const p of POCOS) w = Math.max(w, p.r - Math.hypot(x - p.x, z - p.z) + melhor.d);
  return { d: melhor.d, w };
}

// ---- o CHÃO (na planta)
const BANCO = 3.5;
function altura(x, z) {
  let h = 0.3 + 0.7 * (ruido(x / 24, z / 24) - 0.5) + 0.3 * (ruido(x / 9 + 3, z / 9 - 2) - 0.5);
  // a borda SOBE (esconde a rocha), menos na passagem, que chega no nível da Floresta
  const naEntrada = suave(14, 4, Math.abs(z - ENTRADA_Z)) * suave(686, 664, x);
  h += suave(0.78, 1.18, q(x, z)) * 3.2 * (1 - naEntrada);
  h = h * (1 - naEntrada) + 0.2 * naEntrada;
  // a CLAREIRA da hidra: plana até 16 m, emendando até 28 m
  const dh = Math.hypot(x - HIDRA.x, z - HIDRA.z);
  h = h + (0.35 - h) * suave(28, 16, dh);
  h = Math.max(h, 0.05);
  // o leito do riacho e o barranco
  const { d, w } = riacho(x, z);
  if (d < w + BANCO) {
    const leito = d < w ? NIVEL - 0.5 * (1 - (d / w) ** 2) - 0.04 : NIVEL + 0.04 + ((d - w) / BANCO) * (h - NIVEL - 0.04);
    h = Math.min(h, leito);
  }
  // as POÇAS: uma bacia rasa
  for (const [px, pz, pr] of POCAS) {
    const dp = Math.hypot(x - px, z - pz);
    if (dp < pr + 2) h = Math.min(h, dp < pr ? NIVEL - 0.18 * (1 - (dp / pr) ** 2) - 0.03 : NIVEL + 0.03 + ((dp - pr) / 2) * (h - NIVEL - 0.03));
  }
  return +h.toFixed(2);
}
let nos = 0;
// na Floresta e na masmorra (acima da linha 25) o chão é plano (0): só a passagem ganha pontos
for (let i = 0; i <= Math.floor(((REGIAO.colunas[1] + 1) * CELL) / pp); i++) for (let k = Math.ceil((PASSAGEM.linhas[0] * CELL - CELL / 2) / pp); k <= Math.floor((linhas.length * CELL - CELL / 2) / pp); k++) {
  const x = i * pp, z = k * pp, r = Math.round(z / CELL), c = Math.round(x / CELL);
  if (!naRegiao(r, c)) continue;
  if (r < REGIAO.linha && !naPassagem(r, c)) continue;
  rel.pontos[`${i},${k}`] = altura(...daPlanta(x, z)); nos++;
}

// ---- a ÁGUA: o riacho em fatias (caixas que não se cobrem: a de cada pedaço só tem chão do jardim) e as poças
const eAgua = (x, z) => { const { d, w } = riacho(x, z); return d < w; };    // (na planta)
const eAguaMundo = (x, z) => eAgua(...daPlanta(x, z));
const agua = [];
{
  // o riacho corre na planta de oeste para leste; no mundo, de norte para sul: as fatias são em z
  const zs = RIACHO.map((p) => paraMundo(...p)[1]), z0 = Math.min(...zs) - 9, z1 = Math.max(...zs) + 9, FATIAS = 7;
  for (let f = 0; f < FATIAS; f++) {
    const a = z0 + ((z1 - z0) * f) / FATIAS, b = z0 + ((z1 - z0) * (f + 1)) / FATIAS;
    let xmin = Infinity, xmax = -Infinity;
    for (let z = a; z <= b; z += 0.5) for (let x = CENTRO.x - 80; x <= CENTRO.x + 80; x += 0.5) if (eAguaMundo(x, z)) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); }
    if (xmin === Infinity) continue;
    agua.push({ nome: `riacho-${agua.length + 1}`, nivel: NIVEL, turva: true, caixa: [Math.floor(xmin - 1.5), Math.round(a), Math.ceil(xmax + 1.5), Math.round(b)] });
  }
  for (const [pxl, pzl, pr] of POCAS) {
    const [px, pz] = paraMundo(pxl, pzl);
    agua.push({ nome: `poca-${agua.length + 1}`, nivel: NIVEL, turva: true, caixa: [Math.floor(px - pr - 0.5), Math.floor(pz - pr - 0.5), Math.ceil(px + pr + 0.5), Math.ceil(pz + pr + 0.5)] });
  }
  // conferir: nenhuma caixa cobre outra e nenhuma pega rocha (a água turva some na rocha, mas o leito apareceria)
  const cruza = (A, B) => A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3];
  for (let i = 0; i < agua.length; i++) for (let j = i + 1; j < agua.length; j++) if (cruza(agua[i].caixa, agua[j].caixa)) throw new Error(`as águas ${agua[i].nome} e ${agua[j].nome} se cobrem`);
  for (const a of agua) for (let x = a.caixa[0]; x <= a.caixa[2]; x += 1.5) for (let z = a.caixa[1]; z <= a.caixa[3]; z += 1.5) if (chMundo(x, z) !== 'f') throw new Error(`a água ${a.nome} pega rocha em ${x}, ${z}`);
}
mapa.agua.floresta = [...mapa.agua.floresta.filter((a) => !/^(riacho|poca)-/.test(a.nome ?? '')), ...agua];
mapa.zonas = {
  _leiame: 'As ZONAS de cada variante (js/jardim.js): o nome e a area [[linha, coluna] de cima a esquerda, [linha, coluna] de baixo a direita]; o efeito vai sumindo nas `borda` celulas de dentro da area. `jardim` = o Jardim Apodrecido (a nevoa amarelo-esverdeada, o ceu, a lama e a neblina baixa). Gravado por ferramentas/cenarios/jardim.mjs.',
  ...(mapa.zonas ?? {}),
  floresta: [...(mapa.zonas?.floresta ?? []).filter((z) => z.nome !== ZONA.nome), ZONA],
};

// ---- o decor.json, linha a linha
const texto = fs.readFileSync(arqDecor, 'utf8'), fimDeLinha = texto.includes('\r\n') ? '\r\n' : '\n';
const todas = texto.split(/\r?\n/);
const eItem = (l) => /^\s*\{"prop"/.test(l);
const a0 = todas.findIndex(eItem), b0 = todas.findLastIndex(eItem);
let itens = todas.slice(a0, b0 + 1).filter(eItem).map((l) => ({ linha: l.replace(/,\s*$/, ''), d: JSON.parse(l.replace(/,\s*$/, '')) }));
itens = itens.filter((x) => x.d.de !== 'jardim');       // as de uma rodada anterior (e as do lugar antigo)

const lugar = (d) => [d.cel[1] * CELL + (d.off?.[0] ?? 0) * S, d.cel[0] * CELL + (d.off?.[1] ?? 0) * S];
const arr = (v) => { const n = Math.round(v * 1000) / 1000; return Object.is(n, -0) ? 0 : n; };
const mudar = (d, x, z) => {
  x = Math.round(x / S * 1000) * S / 1000; z = Math.round(z / S * 1000) * S / 1000;
  const r = Math.round(z / CELL), c = Math.round(x / CELL);
  d.cel = [r, c]; d.off = [arr((x - c * CELL) / S), arr((z - r * CELL) / S)];
};
const ordem = ['prop', 'cel', 'off', 'giro', 'y', 'escala', 'colisao', 'flip', 'ger', 'troca', 'solta', 'de'];
const linhaDe = (d) => '    ' + JSON.stringify(Object.fromEntries(ordem.filter((k) => d[k] !== undefined).map((k) => [k, d[k]])));

// ---- TIRAR DA PASSAGEM as árvores e pedras da borda sul da Floresta (para a beira dela, no mesmo índice)
const xP0 = PASSAGEM.colunas[0] * CELL - CELL / 2, xP1 = PASSAGEM.colunas[1] * CELL + CELL / 2;
const zP0 = PASSAGEM.linhas[0] * CELL - CELL / 2 - 1, zP1 = REGIAO.linha * CELL + CELL / 2;
let movidas = 0;
for (const it of itens) {
  const d = it.d, [x, z] = lugar(d);
  if (x < xP0 - 1 || x > xP1 + 1 || z < zP0 || z > zP1) continue;
  if (!/Tree|Bush|(^|-)Rock_|^rubble_/.test(d.prop)) continue;
  const nx = x < (xP0 + xP1) / 2 ? xP0 - entre(1.6, 3) : xP1 + entre(1.6, 3);
  mudar(d, nx, z); it.linha = linhaDe(d); movidas++;
}

// ---- as peças novas (o sorteio recomeça: o que foi movido acima não muda o que se põe aqui)
semente = 77;
const novas = [];
/** Uma peça no lugar (x, z) do MUNDO. */
const porNoMundo = (prop, x, z, { giro = entre(0, Math.PI * 2), escala = 1, colisao = 0 } = {}) => {
  const d = { prop }; mudar(d, x, z);
  d.giro = +giro.toFixed(3);
  if (escala !== 1) d.escala = +escala.toFixed(3);
  d.colisao = +colisao.toFixed(2); d.de = 'jardim';
  novas.push(d);
  return d;
};
/** Uma peça no lugar (x, z) da PLANTA do jardim (gira junto com ele). */
const por = (prop, x, z, { giro = entre(0, Math.PI * 2), ...resto } = {}) => porNoMundo(prop, ...paraMundo(x, z), { giro: (giro + GIRO) % (Math.PI * 2), ...resto });
const ARVORES = ['jd-Tree_Podre_1', 'jd-Tree_Podre_2', 'jd-Tree_Podre_3'];
// (as pedras são as escuras com musgo do jardim-pecas.mjs: as `lp-Rock` claras saltavam no escuro)
const PEDRAS_BORDA = ['jd-Rock_Musgo_3', 'jd-Rock_Musgo_3', 'jd-Rock_Musgo_2'];
const PEDRAS = ['jd-Rock_Musgo_1', 'jd-Rock_Musgo_1', 'jd-Rock_Musgo_2'];
const distHidra = (x, z) => Math.hypot(x - HIDRA.x, z - HIDRA.z);
// o caminho da entrada até a hidra fica aberto (nada de árvore a menos de 9 m da linha)
const distCaminho = (x, z) => {
  const vx = HIDRA.x - FOGUEIRA.x, vz = HIDRA.z - FOGUEIRA.z, t = Math.max(0, Math.min(1, ((x - FOGUEIRA.x) * vx + (z - FOGUEIRA.z) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(x - FOGUEIRA.x - vx * t, z - FOGUEIRA.z - vz * t);
};
const naPoca = (x, z, folga) => POCAS.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + folga);

// 1. a BORDA: árvores podres e pedras altas EM CIMA da rocha (são elas que mostram o paredão; no mundo)
for (let r = 0; r < linhas.length; r++) for (let c = REGIAO.colunas[0]; c <= REGIAO.colunas[1]; c++) {
  if (ch(r, c) !== 'f' || !naRegiao(r, c)) continue;
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    if (ch(r + dr, c + dc) === 'f') continue;
    const ao = entre(-1.8, 1.8), x = c * CELL + (dc ? dc * 2.6 : ao), z = r * CELL + (dr ? dr * 2.6 : ao);
    if (rnd() < 0.74) porNoMundo(um(ARVORES), x, z, { escala: entre(0.95, 1.35) });
    else porNoMundo(um(PEDRAS_BORDA), x, z, { escala: entre(0.9, 1.3) });
  }
}
// 2. o POMAR: árvores soltas em fileiras tortas, longe da clareira, do riacho, do caminho e da fogueira (na planta)
const troncos = [];
for (let gx = 668; gx < 800; gx += 15) for (let gz = 18; gz < 132; gz += 13) {
  const x = gx + entre(-5, 5) + ((gz / 13) % 2) * 7, z = gz + entre(-4, 4);
  const { d, w } = riacho(x, z);
  if (!livre(x, z, 4) || q(x, z) > 0.86 || distHidra(x, z) < 25 || d < w + 4 || distCaminho(x, z) < 9 || Math.hypot(x - FOGUEIRA.x, z - FOGUEIRA.z) < 11 || naPoca(x, z, 3)) continue;
  const escala = entre(0.9, 1.3);
  por(um(ARVORES), x, z, { escala, colisao: 0.75 * escala });
  troncos.push([x, z, escala]);
}
// 3. as FRUTAS caídas debaixo das árvores do pomar
for (const [tx, tz, e] of troncos) for (let k = Math.floor(entre(1, 3)); k > 0; k--) {
  const g = entre(0, Math.PI * 2), r = entre(1.8, 4.5) * e, x = tx + Math.cos(g) * r, z = tz + Math.sin(g) * r;
  if (livre(x, z, 0.5) && !eAgua(x, z)) por('jd-Plant_Frutas', x, z, { escala: entre(0.75, 1.05) });
}
// 4. as FLORES murchas e as FOLHAS, em touceiras: mais nas margens do riacho e no pé das árvores
let touceiras = 0;
for (let n = 0; n < 400 && touceiras < 46; n++) {
  let x, z;
  if (rnd() < 0.5) {            // na margem do riacho
    const [a, b] = um(trechos), t = rnd(), lado = rnd() < 0.5 ? -1 : 1, vx = b[0] - a[0], vz = b[1] - a[1], l = Math.hypot(vx, vz);
    const { w } = riacho(a[0] + vx * t, a[1] + vz * t), off = w + entre(1.5, 7);
    x = a[0] + vx * t - (vz / l) * off * lado; z = a[1] + vz * t + (vx / l) * off * lado;
  } else if (rnd() < 0.5 && troncos.length) {   // no pé de uma árvore
    const [tx, tz] = um(troncos), g = entre(0, Math.PI * 2), r = entre(3, 6);
    x = tx + Math.cos(g) * r; z = tz + Math.sin(g) * r;
  } else { x = entre(650, 800); z = entre(14, 132); }
  const { d, w } = riacho(x, z);
  if (!livre(x, z, 2) || q(x, z) > 0.95 || d < w + 1 || distHidra(x, z) < 11 || Math.hypot(x - FOGUEIRA.x, z - FOGUEIRA.z) < 5 || naPoca(x, z, 1)) continue;
  touceiras++;
  const tipo = rnd();
  if (tipo < 0.42) por('jd-Flower_Murcha_1', x, z, { escala: entre(0.9, 1.4) });
  else if (tipo < 0.7) por('jd-Flower_Murcha_2', x, z, { escala: entre(0.75, 1.15) });
  for (let k = Math.floor(entre(0, 3)); k > 0; k--) por('jd-Flower_Murcha_3', x + entre(-3, 3), z + entre(-3, 3), { escala: entre(0.9, 1.35) });
  for (let k = Math.floor(entre(1, 4)); k > 0; k--) {
    const fx = x + entre(-3.5, 3.5), fz = z + entre(-3.5, 3.5), r = riacho(fx, fz);
    if (livre(fx, fz, 0.8) && r.d > r.w + 0.6 && !naPoca(fx, fz, 0.5) && distHidra(fx, fz) > 10) por(rnd() < 0.55 ? 'jd-Plant_Folhas_1' : 'jd-Plant_Folhas_2', fx, fz, { escala: entre(0.8, 1.3) });
  }
}
// 5. as PEDRAS do riacho (na beira e dentro)
for (let n = 0; n < 34; n++) {
  const [a, b] = um(trechos), t = rnd(), vx = b[0] - a[0], vz = b[1] - a[1], l = Math.hypot(vx, vz), cx = a[0] + vx * t, cz = a[1] + vz * t;
  const { w } = riacho(cx, cz), off = (rnd() < 0.5 ? -1 : 1) * w * entre(0.4, 1.35);
  const x = cx - (vz / l) * off, z = cz + (vx / l) * off;
  if (!livre(x, z, 0.5)) continue;
  por(um(PEDRAS), x, z, { escala: rnd() < 0.7 ? entre(0.2, 0.45) : entre(0.5, 0.8) });
}

// ---- gravar
const linhasDecor = [...itens.map((x) => x.linha), ...novas.map(linhaDe)];
const novo = [...todas.slice(0, a0), ...linhasDecor.map((l, i) => l + (i < linhasDecor.length - 1 ? ',' : '')), ...todas.slice(b0 + 1)].join(fimDeLinha);
JSON.parse(novo);
fs.writeFileSync(arqDecor, novo);

// o mapa.json na forma em que o editor de cenas o grava (`mapaParaTexto` do js/mapa.js de lá)
const partes = Object.entries(mapa.mapas).map(([nome, ls]) => `    ${JSON.stringify(nome)}: [\n${ls.map((l) => `      ${JSON.stringify(l)}`).join(',\n')}\n    ]`);
const extras = Object.entries(mapa).filter(([k, v]) => !['_leiame', 'ativo', 'mapas'].includes(k) && v && typeof v === 'object')
  .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v, null, 2).replace(/\n/g, '\n  ')},\n`).join('');
const textoMapa = fs.readFileSync(arqMapa, 'utf8');
const saida = '{\n' + `  "_leiame": ${JSON.stringify(mapa._leiame)},\n` + `  "ativo": ${JSON.stringify(mapa.ativo)},\n` + extras + '  "mapas": {\n' + partes.join(',\n') + '\n  }\n}\n';
JSON.parse(saida);
fs.writeFileSync(arqMapa, textoMapa.includes('\r\n') ? saida.replace(/\n/g, '\r\n') : saida);

const conta = {};
for (const d of novas) conta[d.prop] = (conta[d.prop] ?? 0) + 1;
let celulas = 0;
for (let r = REGIAO.linha; r < linhas.length; r++) for (let c = REGIAO.colunas[0]; c <= REGIAO.colunas[1]; c++) if (ch(r, c) === 'f') celulas++;
const rumo = (de, para) => +Math.atan2(para[0] - de[0], para[1] - de[1]).toFixed(3);
const hidra = paraMundo(HIDRA.x, HIDRA.z).map((v) => +v.toFixed(1)), fogo = paraMundo(FOGUEIRA.x, FOGUEIRA.z).map((v) => +v.toFixed(1));
console.log(`mapa: ${linhas.length} linhas × ${linhas[0].length} colunas, ${celulas} células de jardim · ${nos} pontos de relevo · ${agua.length} águas turvas · ${movidas} peças tiradas da passagem`);
console.log(`peças novas (${novas.length}): ${Object.entries(conta).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`hidra (CHEFES.mycohydra): x ${hidra[0]}, z ${hidra[1]}, rumo ${rumo(hidra, fogo)} · chão ${altura(HIDRA.x, HIDRA.z)} m, célula ${chEm(HIDRA.x, HIDRA.z)}`);
console.log(`fogueira (jardim): x ${fogo[0]}, z ${fogo[1]}, rumo ${rumo(fogo, hidra)} · chão ${altura(FOGUEIRA.x, FOGUEIRA.z)} m, célula ${chEm(FOGUEIRA.x, FOGUEIRA.z)}`);
