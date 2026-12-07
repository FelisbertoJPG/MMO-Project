// O JARDIM APODRECIDO (07/12/2026) — a casa da MYCOHYDRA, uma região nova a LESTE das WindHills, no jeito
// da imagem que o dono trouxe: um pomar podre e enevoado, árvores retorcidas com frutas podres, flores
// gigantes murchas, folhas largas, um riacho de água parada e poças no chão de lama.
//
// O que faz (tudo determinístico; refaz a região inteira a cada rodada):
//   - ALARGA o mapa (`mapa.json` → `mapas.floresta`): colunas de rocha no fim de cada linha até `LARGURA`
//     (só a leste: nada do que existia muda de lugar), pinta o jardim (`f`, uma elipse de borda irregular)
//     e abre a PASSAGEM das WindHills (linhas 13–15, colunas 105–108: era rocha);
//   - ESCULPE o chão (`relevo.floresta.pontos`): ondulado, subindo junto à borda (esconde a rocha), plano
//     na clareira da hidra, e o leito do RIACHO e das POÇAS abaixo do nível da água;
//   - grava a ÁGUA turva (`agua.floresta`: as entradas `riacho-*` e `poca-*`, com `turva: true` — o
//     `js/agua.js` a pinta de verde-lodo) e a ZONA do clima (`zonas.floresta`: `jardim` — a névoa, o céu,
//     a lama e a neblina baixa são do jogo: `js/jardim.js`, `corDoChao`);
//   - TIRA DA PASSAGEM, no mesmo índice, as árvores e pedras da borda das WindHills que estavam nela;
//   - PÕE as peças no FIM do `decor.json`, marcadas com `"de": "jardim"` (as de uma rodada anterior saem antes).
// A hidra (`CHEFES.mycohydra`, js/inimigos/nascimentos.js) e a fogueira (`jardim`, `FOGUEIRAS_DO_MAPA` no
// js/mapa-logico.js) ficam no código: os lugares aqui (`HIDRA`, `FOGUEIRA`) têm de ser os de lá.
//
// Antes, as peças: node ferramentas/cenarios/jardim-pecas.mjs
// Uso (da raiz do jogo): node ferramentas/cenarios/jardim.mjs
import fs from 'node:fs';

const CELL = 6, S = 1.5;
const LARGURA = 134;                                 // colunas do mapa com o jardim (eram 109)
const ELIPSE = { x: 720, z: 72, rx: 69, rz: 55 };    // o jardim (m)
const HIDRA = { x: 744, z: 66 };                     // = CHEFES.mycohydra
const FOGUEIRA = { x: 664, z: 78 };                  // = a fogueira `jardim`
const PASSAGEM = { linhas: [13, 15], colunas: [105, 108] };
const NIVEL = -0.3;                                  // a superfície da água (m)
// o RIACHO: nasce num poço atrás da hidra (ao norte dela) e desce serpenteando até a entrada, onde acaba num brejo
const RIACHO = [[764, 52], [750, 46], [734, 44], [720, 50], [708, 63], [696, 78], [682, 90], [676, 94]];
const POCOS = [{ x: 764, z: 52, r: 6.5 }, { x: 676, z: 94, r: 4.8 }];
const POCAS = [[688, 64, 3.4], [718, 86, 4], [729, 93, 3.2], [706, 104, 3.6], [753, 85, 3]];
const ZONA = { nome: 'jardim', area: [[1, 107], [24, LARGURA - 2]], borda: 2 };

const arqMapa = 'assets/mapa.json', arqDecor = 'assets/decor.json';
const mapa = JSON.parse(fs.readFileSync(arqMapa, 'utf8'));
const linhas = mapa.mapas.floresta, rel = mapa.relevo.floresta, pp = rel.passo;
const ANTES = 109;
if (linhas[0].length < ANTES) throw new Error('o mapa é mais estreito que o das WindHills: nada feito');

// ---- sorteio e ruído (determinísticos)
let semente = 20261207;
const rnd = () => ((semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296);
const entre = (a, b) => a + rnd() * (b - a);
const um = (l) => l[Math.floor(rnd() * l.length)];
const hash = (i, k) => { let h = (i * 374761393 + k * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sv = (t) => t * t * (3 - 2 * t);
const ruido = (x, z) => { const i = Math.floor(x), k = Math.floor(z), tx = sv(x - i), tz = sv(z - k), a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1); return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz; };
const suave = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

// ---- a FORMA: a elipse de borda irregular, a passagem e o terreiro da fogueira
const q = (x, z) => Math.hypot((x - ELIPSE.x) / ELIPSE.rx, (z - ELIPSE.z) / ELIPSE.rz);
const naPassagem = (r, c) => r >= PASSAGEM.linhas[0] && r <= PASSAGEM.linhas[1] && c >= PASSAGEM.colunas[0] && c <= PASSAGEM.colunas[1] + 2;
const doJardim = (r, c) => {
  if (r < 1 || r > linhas.length - 2 || c >= LARGURA - 1) return false;
  if (naPassagem(r, c) || Math.hypot(c * CELL - FOGUEIRA.x, r * CELL - FOGUEIRA.z) < 10) return true;
  if (c < ANTES) return false;
  const x = c * CELL, z = r * CELL, d = (x - ELIPSE.x) ** 2 / ELIPSE.rx ** 2 + (z - ELIPSE.z) ** 2 / ELIPSE.rz ** 2;
  return d < 0.8 + 0.3 * ruido(c * 0.21 + 40, r * 0.21 + 9);
};
// alarga e pinta (as colunas antigas só ganham a passagem)
for (let r = 0; r < linhas.length; r++) {
  const l = linhas[r].padEnd(LARGURA, '#').split('');
  for (let c = PASSAGEM.colunas[0]; c < LARGURA; c++) {
    if (c < ANTES) { if (doJardim(r, c)) l[c] = 'f'; continue; }
    l[c] = doJardim(r, c) ? 'f' : '#';
  }
  linhas[r] = l.join('');
}
const ch = (r, c) => linhas[r]?.[c] ?? '#';
const chEm = (x, z) => ch(Math.round(z / CELL), Math.round(x / CELL));
/** O ponto está no chão do jardim, com `folga` m de chão em volta? */
const livre = (x, z, folga = 1.5) => [[0, 0], [folga, 0], [-folga, 0], [0, folga], [0, -folga]].every(([dx, dz]) => chEm(x + dx, z + dz) === 'f');

// ---- o RIACHO: a distância até ele e a largura dele ali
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

// ---- o CHÃO
const BANCO = 3.5;
function altura(x, z) {
  let h = 0.3 + 0.7 * (ruido(x / 24, z / 24) - 0.5) + 0.3 * (ruido(x / 9 + 3, z / 9 - 2) - 0.5);
  // a borda SOBE (esconde a rocha), menos na passagem, que chega no nível das WindHills
  const naEntrada = suave(14, 4, Math.abs(z - 84)) * suave(686, 664, x);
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
const i0 = Math.ceil((PASSAGEM.colunas[0] * CELL - CELL / 2) / pp), i1 = Math.floor((LARGURA * CELL - CELL / 2) / pp);
for (let i = i0; i <= i1; i++) for (let k = 0; k <= Math.floor((linhas.length * CELL - CELL / 2) / pp); k++) {
  const x = i * pp, z = k * pp, r = Math.round(z / CELL), c = Math.round(x / CELL);
  // nas colunas antigas, só a passagem (e o pé da borda dela) muda
  if (c < ANTES && !(r >= PASSAGEM.linhas[0] - 1 && r <= PASSAGEM.linhas[1] + 1)) continue;
  rel.pontos[`${i},${k}`] = altura(x, z); nos++;
}

// ---- a ÁGUA: o riacho em fatias (caixas que não se cobrem: a de cada pedaço só tem chão do jardim) e as poças
const eAgua = (x, z) => { const { d, w } = riacho(x, z); return d < w; };
const agua = [];
{
  const xs = RIACHO.map((p) => p[0]), x0 = Math.min(...xs) - 9, x1 = Math.max(...xs) + 9, FATIAS = 7;
  for (let f = 0; f < FATIAS; f++) {
    const a = x0 + ((x1 - x0) * f) / FATIAS, b = x0 + ((x1 - x0) * (f + 1)) / FATIAS;
    let zmin = Infinity, zmax = -Infinity;
    for (let x = a; x <= b; x += 0.5) for (let z = 20; z <= 130; z += 0.5) if (eAgua(x, z)) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
    if (zmin === Infinity) continue;
    agua.push({ nome: `riacho-${agua.length + 1}`, nivel: NIVEL, turva: true, caixa: [Math.round(a), Math.floor(zmin - 1.5), Math.round(b), Math.ceil(zmax + 1.5)] });
  }
  for (const [px, pz, pr] of POCAS) agua.push({ nome: `poca-${agua.length + 1}`, nivel: NIVEL, turva: true, caixa: [Math.floor(px - pr - 0.5), Math.floor(pz - pr - 0.5), Math.ceil(px + pr + 0.5), Math.ceil(pz + pr + 0.5)] });
  // conferir: nenhuma caixa cobre outra e nenhuma pega rocha (a água turva some na rocha, mas o leito apareceria)
  const cruza = (A, B) => A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3];
  for (let i = 0; i < agua.length; i++) for (let j = i + 1; j < agua.length; j++) if (cruza(agua[i].caixa, agua[j].caixa)) throw new Error(`as águas ${agua[i].nome} e ${agua[j].nome} se cobrem`);
  for (const a of agua) for (let x = a.caixa[0]; x <= a.caixa[2]; x += 1.5) for (let z = a.caixa[1]; z <= a.caixa[3]; z += 1.5) if (chEm(x, z) !== 'f') throw new Error(`a água ${a.nome} pega rocha em ${x}, ${z}`);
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
itens = itens.filter((x) => x.d.de !== 'jardim');       // as de uma rodada anterior

const lugar = (d) => [d.cel[1] * CELL + (d.off?.[0] ?? 0) * S, d.cel[0] * CELL + (d.off?.[1] ?? 0) * S];
const arr = (v) => { const n = Math.round(v * 1000) / 1000; return Object.is(n, -0) ? 0 : n; };
const mudar = (d, x, z) => {
  x = Math.round(x / S * 1000) * S / 1000; z = Math.round(z / S * 1000) * S / 1000;
  const r = Math.round(z / CELL), c = Math.round(x / CELL);
  d.cel = [r, c]; d.off = [arr((x - c * CELL) / S), arr((z - r * CELL) / S)];
};
const ordem = ['prop', 'cel', 'off', 'giro', 'y', 'escala', 'colisao', 'flip', 'ger', 'troca', 'solta', 'de'];
const linhaDe = (d) => '    ' + JSON.stringify(Object.fromEntries(ordem.filter((k) => d[k] !== undefined).map((k) => [k, d[k]])));

// ---- TIRAR DA PASSAGEM as árvores e pedras da borda das WindHills (para a beira dela, no mesmo índice)
const zP0 = PASSAGEM.linhas[0] * CELL - CELL / 2, zP1 = PASSAGEM.linhas[1] * CELL + CELL / 2, xP0 = (PASSAGEM.colunas[0] - 0.6) * CELL;
let movidas = 0;
for (const it of itens) {
  const d = it.d, [x, z] = lugar(d);
  if (x < xP0 || x > ANTES * CELL || z < zP0 - 1 || z > zP1 + 1) continue;
  if (!/Tree|Bush|(^|-)Rock_|^rubble_/.test(d.prop)) continue;
  const nz = z < (zP0 + zP1) / 2 ? zP0 - entre(1.6, 3) : zP1 + entre(1.6, 3);
  mudar(d, x, nz); it.linha = linhaDe(d); movidas++;
}

// ---- as peças novas (o sorteio recomeça: o que foi movido acima não muda o que se põe aqui)
semente = 77;
const novas = [];
const por = (prop, x, z, { giro = entre(0, Math.PI * 2), escala = 1, colisao = 0 } = {}) => {
  const d = { prop }; mudar(d, x, z);
  d.giro = +giro.toFixed(3);
  if (escala !== 1) d.escala = +escala.toFixed(3);
  d.colisao = +colisao.toFixed(2); d.de = 'jardim';
  novas.push(d);
  return d;
};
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

// 1. a BORDA: árvores podres e pedras altas EM CIMA da rocha (são elas que mostram o paredão)
for (let r = 0; r < linhas.length; r++) for (let c = PASSAGEM.colunas[0]; c < LARGURA; c++) {
  if (ch(r, c) !== 'f' || (c < ANTES && !naPassagem(r, c))) continue;
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    if (ch(r + dr, c + dc) === 'f' || (c + dc < ANTES - 4)) continue;
    const ao = entre(-1.8, 1.8), x = c * CELL + (dc ? dc * 2.6 : ao), z = r * CELL + (dr ? dr * 2.6 : ao);
    if (rnd() < 0.74) por(um(ARVORES), x, z, { escala: entre(0.95, 1.35) });
    else por(um(PEDRAS_BORDA), x, z, { escala: entre(0.9, 1.3) });
  }
}
// 2. o POMAR: árvores soltas em fileiras tortas, longe da clareira, do riacho, do caminho e da fogueira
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
const celulas = linhas.reduce((s, l) => s + [...l.slice(ANTES)].filter((x) => x === 'f').length, 0);
console.log(`mapa: ${linhas[0].length} colunas, ${celulas} células de jardim · ${nos} pontos de relevo · ${agua.length} águas turvas · ${movidas} peças tiradas da passagem`);
console.log(`peças novas (${novas.length}): ${Object.entries(conta).map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const [nome, [x, z]] of [['hidra', [HIDRA.x, HIDRA.z]], ['fogueira', [FOGUEIRA.x, FOGUEIRA.z]]]) console.log(`${nome}: chão ${altura(x, z)} m, célula ${chEm(x, z)}`);
