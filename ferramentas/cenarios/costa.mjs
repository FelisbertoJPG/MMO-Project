// A COSTA DAS WINDHILLS (08/12/2026, T-046) — a BASE das áreas 16 a 19 e 22 da planta "WindHills grande"
// do mapa conceitual (`quadro/mapa-conceito.json` → `plantas`): a LAGOA (11) se estende num RIO (16) ao pé
// das ruínas do platô, o rio se abre na FOZ (17), a foz encontra a ENSEADA (19), a PRAIA DO VENTO (18)
// corre da foz pela enseada e desce a costa leste, e as COLINAS DA COSTA (22) ficam entre a WindHills e a
// praia. É só a base: o chão, a água, a areia e umas árvores e pedras — o detalhe vem depois.
//
// Os contornos são os da planta (copiados em `PLANTA`, em [linha, coluna]); mudar a planta não muda o jogo:
// mude aqui e rode de novo. A praia vai, por enquanto, só até a linha `PRAIA_ATE` (onde as colinas acabam).
//
// O que faz (tudo determinístico; refaz a região inteira a cada rodada):
//   - ALONGA e ALARGA o mapa (`mapa.json` → `mapas.floresta`) só para o SUL e o LESTE (nada do que existia
//     muda de lugar) e repinta a região: da coluna 104 para leste é toda deste script (era o lugar antigo do
//     Jardim Apodrecido, que se mudou para o sul da masmorra — `jardim.mjs`), mais o rio e as colinas;
//   - ESCULPE o chão (`relevo.floresta.pontos`): o leito do rio e as margens (perto da lagoa e das ruínas
//     ele só ABAIXA o que já era chão), a praia rasa (a areia é do jogo: `corDoChao` pinta onde a água está
//     a menos de meio metro), o fundo da foz com bancos de areia, a plataforma rasa da enseada e as colinas,
//     que sobem junto da rocha de terra (esconde o paredão);
//   - o MAR fundo é ROCHA (não se anda): a água por cima dele mostra o fundo escuro, até o horizonte;
//   - grava a ÁGUA (`agua.floresta`: `rio`, `mar-*`; o `passo` maior nas de longe e `regias: false` no mar);
//   - TIRA DA ÁGUA, no mesmo índice, as peças que estavam onde agora é água (vão para a terra mais perto);
//   - PÕE as peças no FIM do `decor.json`, marcadas com `"de": "costa"` (as de uma rodada anterior saem antes).
//
// Uso (da raiz do jogo), DEPOIS do lagoa.mjs e do jardim.mjs: node ferramentas/cenarios/costa.mjs
// Depois: node ferramentas/mapa-conceito/conferir.mjs (o mapa conceitual tem de "bater" com o mundo).
import fs from 'node:fs';

const CELL = 6, S = 1.5, NIVEL = -0.3;
const LINHAS = 58, COLUNAS = 164;     // o tamanho do mapa com a costa (eram 26 × 134)
const DONO = 104;                     // da coluna 104 para leste, a região é toda deste script
const PRAIA_ATE = 52.5;               // a praia (18) vai até aqui por enquanto
const FUNDO_MAX = 0.95;               // mais fundo que isto, a célula é rocha (o mar onde não se anda)
const W0 = 6, BW = 22;                // a praia: os primeiros `W0` m ainda dentro d'água, a areia até `BW` m

// os contornos da planta "WindHills grande" ([linha, coluna]); o 16 sobe até a linha 0,5: a margem norte do rio
const PLANTA = {
  13: [[5.5, 82.5], [5.5, 92], [6.5, 98], [8, 104.5], [12.5, 104.5], [12.5, 82.5]],
  14: [[12.5, 82.5], [12.5, 104.5], [15.5, 104.5], [15.5, 103.5], [17.5, 103.5], [18.5, 102.5], [19.5, 101.5], [20.5, 100.5], [21.5, 98.5], [22.5, 96.5], [23.5, 93.5], [23.5, 82.5]],
  16: [[0.5, 82.5], [0.5, 85], [0.5, 90], [0.5, 95], [0.5, 100], [0.5, 104.5], [5, 104.5], [8, 104.5], [6.96, 100], [6.5, 98], [6, 95], [5.5, 92], [5.5, 90], [5.5, 85], [5.5, 82.5], [5, 82.5]],
  17: [[1.5, 104.5], [1.37, 105], [-0.07, 111.39], [-0.5, 113.52], [-0.5, 115.96], [-0.5, 120.2], [-0.5, 124.99], [-0.5, 128.13], [0.06, 127.89], [5.09, 125.81], [8.92, 126.28], [11.63, 127.8], [12.24, 124.83], [13.11, 121.95], [13.3, 120.04], [11.79, 115.13], [10.64, 109.85], [8.36, 105], [8, 104.5], [5, 104.5]],
  18: [[8, 104.5], [8.36, 105], [10.64, 109.85], [11.79, 115.13], [13.3, 120.04], [13.11, 121.95], [12.24, 124.83], [11.63, 127.8], [11.83, 129.87], [13.78, 134.25], [14.42, 135.38], [16.54, 141.22], [15.59, 146.98], [15.27, 148.08], [15.2, 152.13], [15.93, 153.95], [21.5, 154.9], [24.09, 155.62], [26.74, 154.85], [30.71, 154.81], [35.53, 157.52], [38.05, 157.7], [40.15, 156.13], [46.04, 153.03], [47.26, 152.74], [52.32, 151.18], [56.06, 150.66], [54.35, 147.07], [53.14, 147.2], [51.71, 147.34], [47.89, 148.62], [46.72, 148.9], [40.73, 151.86], [38.46, 153.33], [34.82, 152.92], [28.7, 149.89], [24.69, 150.37], [22.28, 151.63], [20.22, 150], [18.75, 148.49], [18.06, 146], [19, 140.67], [17.19, 135.46], [16.56, 134.46], [14.5, 130.62], [14.8, 126.08], [15.92, 123.36], [16.39, 121.49], [15.5, 116.45], [14.09, 110.56], [11.36, 105], [11, 104.5], [10, 104.5]],
  19: [[-0.5, 128.13], [-0.5, 130.3], [-0.5, 135.73], [-0.5, 140.77], [-0.5, 145.17], [-0.5, 149.13], [-0.16, 149.07], [3.16, 149.99], [8.71, 152.84], [14.74, 154.08], [15.93, 153.95], [15.2, 152.13], [15.27, 148.08], [15.59, 146.98], [16.54, 141.22], [14.42, 135.38], [13.78, 134.25], [11.83, 129.87], [11.63, 127.8], [8.92, 126.28], [5.09, 125.81], [0.06, 127.89]],
  22: [[11, 104.5], [11.36, 105], [14.09, 110.56], [15.5, 116.45], [16.39, 121.49], [15.92, 123.36], [14.8, 126.08], [14.5, 130.62], [16.56, 134.46], [17.19, 135.46], [19, 140.67], [18.06, 146], [18.75, 148.49], [20.22, 150], [22.28, 151.63], [24.69, 150.37], [28.7, 149.89], [34.82, 152.92], [38.46, 153.33], [40.73, 151.86], [46.72, 148.9], [47.89, 148.62], [51.71, 147.34], [53.14, 147.2], [51.94, 145.15], [50.51, 140.39], [51.79, 135.05], [52.42, 129.17], [50.75, 123.19], [50.24, 117.64], [52.6, 112.83], [53.91, 110.25], [51.65, 110.44], [45.83, 112], [40.34, 112.29], [35.5, 110.68], [30.96, 110.27], [26.04, 112.4], [24.41, 113.13], [23.55, 110.69], [23.5, 105], [23.5, 100], [23.5, 95], [23.5, 93.5], [23, 95], [22.5, 96.5], [21.5, 98.5], [20.75, 100], [20.5, 100.5], [19.5, 101.5], [18.5, 102.5], [17.5, 103.5], [15.5, 103.5], [15.5, 104.5], [15, 104.5], [12.5, 104.5]],
  // (as de terra que ainda não existem: a rocha delas não pode virar mar)
  23: [[23.5, 56], [23.5, 105], [23.55, 110.69], [24.41, 113.13], [26.04, 112.4], [30.96, 110.27], [35.5, 110.68], [40.34, 112.29], [45.83, 112], [51.65, 110.44], [53.91, 110.25], [56.36, 108.82], [58.11, 107.64], [59.64, 105.85], [60, 105.15], [59.96, 101.08], [60.31, 94.97], [62.49, 89.13], [62.56, 83.93], [61.2, 79.28], [62.01, 74.73], [64.11, 69.79], [63.55, 64.27], [60.99, 58.42], [60.41, 53.85], [58.88, 54.31], [55.06, 56.67], [50.67, 57.76], [45.55, 56.4], [40.16, 55.54], [35.15, 56.9], [30.81, 57.87], [25.29, 56.03]],
  24: [[53.91, 110.25], [52.6, 112.83], [50.24, 117.64], [50.75, 123.19], [52.42, 129.17], [51.79, 135.05], [50.51, 140.39], [51.94, 145.15], [53.14, 147.2], [54.35, 147.07], [56.06, 150.66], [56.08, 147.04], [56, 146.21], [55.64, 142.34], [57.48, 137.91], [58.29, 136.74], [62.38, 130.78], [66.12, 126.93], [67.22, 126.42], [72.13, 124.11], [76.32, 126.73], [76.55, 129.08], [77.06, 133.91], [78.96, 130.64], [80.1, 129.12], [80.56, 126.44], [80.49, 125.52], [79.23, 121.61], [77.95, 116.1], [79.72, 110.05], [81.95, 103.95], [82.06, 102.77], [76.06, 102.22], [70.08, 104.26], [64.73, 106.06], [60, 105.15], [59.64, 105.85], [58.11, 107.64], [56.36, 108.82]],
};
// o RIO: a linha do meio (m) e a meia largura — sai da lagoa (a leste dela) e corre ao pé das ruínas até a foz
const RIO = [[458, 18, 6], [480, 16, 5.5], [505, 15.5, 5.5], [530, 15.5, 5.5], [552, 15, 5], [575, 15, 5], [598, 16.5, 6], [616, 20, 7.5], [632, 26, 10], [650, 34, 14]];
// a ÁGUA (m): o rio (entre a lagoa e a foz) e o mar — o de perto (a grade fina: a beira e a espuma) e o de
// longe (só fundo: a grade grossa), até o horizonte. As caixas não se cobrem.
const AGUAS = [
  { nome: 'rio', caixa: [484, 9, 627, 40] },
  { nome: 'mar-perto', caixa: [627, -3, 990, 105], regias: false },
  { nome: 'mar-costa', caixa: [870, 105, 990, 308], regias: false },
  { nome: 'mar-ponta', caixa: [912, 308, 990, 360], regias: false },
  { nome: 'mar-longe-norte', caixa: [627, -330, 1320, -3], regias: false, passo: 9 },
  { nome: 'mar-longe-leste', caixa: [990, -3, 1320, 430], regias: false, passo: 9 },
  { nome: 'mar-longe-sul', caixa: [912, 360, 990, 430], regias: false, passo: 9 },
];

const arqMapa = 'assets/mapa.json', arqDecor = 'assets/decor.json';
const mapa = JSON.parse(fs.readFileSync(arqMapa, 'utf8'));
const linhas = mapa.mapas.floresta, rel = mapa.relevo.floresta, pp = rel.passo;
if (linhas.length < 26 || linhas[0].length < 134) throw new Error('o mapa é menor que o de antes da costa: nada feito');

// ---- sorteio e ruído (determinísticos)
let semente = 20261208;
const rnd = () => ((semente = (semente * 1664525 + 1013904223) >>> 0) / 4294967296);
const entre = (a, b) => a + rnd() * (b - a);
const um = (l) => l[Math.floor(rnd() * l.length)];
const hash = (i, k) => { let h = (i * 374761393 + k * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sv = (t) => t * t * (3 - 2 * t);
const ruido = (x, z) => { const i = Math.floor(x), k = Math.floor(z), tx = sv(x - i), tz = sv(z - k), a = hash(i, k), b = hash(i + 1, k), c = hash(i, k + 1), d = hash(i + 1, k + 1); return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz; };
const suave = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

// ---- o tamanho: linhas e colunas de rocha no fim
for (let r = 0; r < linhas.length; r++) linhas[r] = linhas[r].padEnd(COLUNAS, '#');
while (linhas.length < LINHAS) linhas.push('#'.repeat(COLUNAS));
const original = linhas.slice(), antigos = { ...rel.pontos };
const chOrig = (r, c) => original[r]?.[c] ?? '#';

// ---- as regiões, pelos contornos da planta
const dentroDe = (poly, r, c) => {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ri, ci] = poly[i], [rj, cj] = poly[j];
    if ((ri > r) !== (rj > r) && c < ((cj - ci) * (r - ri)) / (rj - ri) + ci) d = !d;
  }
  return d;
};
const em = (n, r, c) => (n === 18 ? r <= PRAIA_ATE : true) && dentroDe(PLANTA[n], r, c);
/** A célula é deste script (repintada e esculpida)? */
const doScript = (r, c) => r >= 0 && r < LINHAS && c < COLUNAS && (c >= DONO || em(16, r, c) || em(22, r, c));
/** A célula é de uma área que existe (com a costa)? — as de antes (até a 104) e as novas. */
const construida = (r, c) => [13, 14, 16, 17, 18, 19, 22].some((n) => em(n, r, c));
/** Terra (feita ou por fazer) — a rocha dela é paredão, nunca mar. A oeste da coluna 104, tudo é terra. */
const deTerra = (r, c) => c < DONO || [13, 14, 16, 22, 23, 24].some((n) => em(n, r, c)) || dentroDe(PLANTA[18], r, c);
const doMar = (r, c) => !deTerra(r, c);

// ---- o RIO: a distância até a linha do meio, a meia largura ali e o lado (norte/sul)
const trechosRio = RIO.slice(1).map((b, i) => [RIO[i], b]);
function rioEm(x, z) {
  let m = { d: Infinity, w: 0, zc: 0 };
  for (const [a, b] of trechosRio) {
    const vx = b[0] - a[0], vz = b[1] - a[1], l2 = vx * vx + vz * vz, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / l2));
    const px = a[0] + vx * t, pz = a[1] + vz * t, d = Math.hypot(x - px, z - pz);
    if (d < m.d) m = { d, w: a[2] + (b[2] - a[2]) * t, zc: pz, cx: px };
  }
  return m;
}
/** A altura que o rio cava em (x, z): o leito (até 65 cm de água) e a margem — mais em pé do lado das ruínas. */
function cavaRio(x, z) {
  const { d, w, zc } = rioEm(x, z);
  if (d < w) return NIVEL - 0.6 * (1 - (d / w) ** 2) - 0.05;
  return NIVEL + 0.04 + (d - w) * (z < zc ? 0.35 : 0.8);
}

// ---- a LINHA DA PRAIA (a beira de fora da 18, em m) e a distância até ela, com sinal (+ = terra)
const LINHA_PRAIA = PLANTA[18].slice(0, 27).map(([r, c]) => [c * CELL, r * CELL]);
function aPraia(x, z) {
  let d = Infinity;
  for (let i = 1; i < LINHA_PRAIA.length; i++) {
    const [ax, az] = LINHA_PRAIA[i - 1], [bx, bz] = LINHA_PRAIA[i], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return deTerra(z / CELL, x / CELL) ? d : -d;
}

// ---- a rocha de TERRA perto (o paredão: as colinas sobem junto dela) e o chão que já existia perto
const terraBarrada = (r, c) => deTerra(r, c) && (doScript(r, c) ? !construida(r, c) : chOrig(r, c) === '#');
const velho = (r, c) => !doScript(r, c) && chOrig(r, c) === 'f';
function perto(x, z, teste, raio = 4) {
  const cr = Math.round(z / CELL), cc = Math.round(x / CELL);
  let melhor = { d: Infinity, r: 0, c: 0 };
  for (let dr = -raio; dr <= raio; dr++) for (let dc = -raio; dc <= raio; dc++) {
    const r = cr + dr, c = cc + dc;
    if (r < 0 || r >= LINHAS || c < 0 || c >= COLUNAS || !teste(r, c)) continue;
    const dx = Math.max(Math.abs(x - c * CELL) - CELL / 2, 0), dz = Math.max(Math.abs(z - r * CELL) - CELL / 2, 0), d = Math.hypot(dx, dz);
    if (d < melhor.d) melhor = { d, r, c };
  }
  return melhor;
}
const alturaAntiga = (r, c) => { const v = antigos[`${Math.round((c * CELL) / pp)},${Math.round((r * CELL) / pp)}`]; return Number.isFinite(v) ? v : 0; };

// ---- o CHÃO
const colina = (x, z) => 0.8 + 5.2 * ruido(x / 60 + 3, z / 60 - 1) + 1.6 * (ruido(x / 20 - 4, z / 20 + 2) - 0.5);
const banco = (x, z) => 0.95 * Math.max(0, ruido(x / 18 + 2, z / 18 + 5) - 0.52) / 0.48;
function costa(x, z) {
  const r = z / CELL, c = x / CELL, s = aPraia(x, z);
  let h;
  if (s >= 0) {
    if (s < W0) h = NIVEL - (W0 - s) * 0.09;                          // a beira, ainda dentro d'água
    else if (s < BW) h = NIVEL + (s - W0) * (0.46 / (BW - W0));        // a areia
    else h = NIVEL + 0.46 + Math.max(0, colina(x, z)) * suave(BW, BW + 36, s);
    h += 3 * suave(14, 0, perto(x, z, terraBarrada, 3).d);             // sobe junto do paredão
    const v = perto(x, z, velho, 4);                                   // e emenda com o chão que já era
    if (v.d < 24) { const hv = alturaAntiga(v.r, v.c); h = hv + (h - hv) * suave(0, 24, v.d); }
  } else {
    let fundo = 0.54 + 0.03 * -s;
    if (em(17, r, c)) fundo = Math.min(fundo, 0.8) - banco(x, z);      // a foz: rasa, com bancos de areia
    h = NIVEL - fundo;
  }
  return h;
}
/** O chão da margem do rio onde ele não existia (a rocha que vira margem). */
function margem(x, z, i, k) {
  const { zc } = rioEm(x, z), c = Math.round(x / CELL);
  if (z < zc) return Math.min(3.2, 1.0 + 0.3 * (zc - z)) + 2.5 * suave(9, 0, perto(x, z, terraBarrada, 2).d);   // a margem norte sobe para a borda do mapa
  for (let dz = 2; dz <= 16; dz += 2) {                                  // ao sul: o chão que já era, mais perto
    const v = antigos[`${i},${k + dz / pp}`];
    if (Number.isFinite(v) && chOrig(Math.round((z + dz) / CELL), c) === 'f') return v;
  }
  return 1.5;
}
function alturaNova(x, z, i, k) {
  const r = Math.round(z / CELL), c = Math.round(x / CELL);
  let h;
  if (em(16, r, c)) {
    const v = antigos[`${i},${k}`];
    h = Number.isFinite(v) && chOrig(r, c) === 'f' ? v : margem(x, z, i, k);
  } else h = costa(x, z);
  if (x < 690 && rioEm(x, z).d < 30) h = Math.min(h, cavaRio(x, z));
  return +h.toFixed(2);
}

// os pontos da região (e, perto do rio, os que ele só abaixa)
const dono = new Set();
const ehDoScript = (r, c) => doScript(r, c) || dono.has(`${r},${c}`);
const pontos = rel.pontos;
let nos = 0, cavados = 0;
const esculpir = (teste) => {
  for (let i = Math.floor(450 / pp); i <= Math.floor((COLUNAS * CELL) / pp); i++) for (let k = 0; k <= Math.floor((LINHAS * CELL - CELL / 2) / pp); k++) {
    const x = i * pp, z = k * pp, r = Math.round(z / CELL), c = Math.round(x / CELL);
    if (!teste(r, c)) continue;
    pontos[`${i},${k}`] = alturaNova(x, z, i, k); nos++;
  }
};
esculpir(doScript);
// perto da lagoa e das ruínas o rio só ABAIXA o que já era chão
for (let i = Math.floor(450 / pp); i <= Math.floor(700 / pp); i++) for (let k = 0; k <= Math.floor(60 / pp); k++) {
  const x = i * pp, z = k * pp, r = Math.round(z / CELL), c = Math.round(x / CELL);
  if (doScript(r, c) || chOrig(r, c) !== 'f' || x < 456) continue;
  const v = pontos[`${i},${k}`], h = +cavaRio(x, z).toFixed(2);
  if (Number.isFinite(v) && h < v) { pontos[`${i},${k}`] = h; cavados++; }
}

// ---- as células: terra das áreas feitas = chão; mar = chão só onde é raso (o fundo, rocha)
const alturaEm = (x, z) => {
  const fx = x / pp, fz = z / pp, a = Math.floor(fx), b = Math.floor(fz), tx = fx - a, tz = fz - b;
  const no = (i, k) => { const v = pontos[`${i},${k}`]; return Number.isFinite(v) ? v : 0; };
  return no(a, b) * (1 - tx) * (1 - tz) + no(a + 1, b) * tx * (1 - tz) + no(a, b + 1) * (1 - tx) * tz + no(a + 1, b + 1) * tx * tz;
};
const pintar = (r, c) => {
  const l = linhas[r].split('');
  l[c] = construida(r, c) && alturaEm(c * CELL, r * CELL) >= NIVEL - FUNDO_MAX ? 'f' : '#';
  linhas[r] = l.join('');
};
for (let r = 0; r < LINHAS; r++) for (let c = 0; c < COLUNAS; c++) if (doScript(r, c)) pintar(r, c);
const ch = (r, c) => linhas[r]?.[c] ?? '#';
// os BURACOS: a rocha velha que ficou entre o chão de antes e o novo (a escada do contorno) vira chão
let buracos = 0;
for (let volta = 0; volta < 3; volta++) {
  const abrir = [];
  for (let r = 1; r < 25; r++) for (let c = 88; c < DONO; c++) {
    if (ch(r, c) !== '#' || doScript(r, c) || dono.has(`${r},${c}`) || !construida(r, c)) continue;
    const viz = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([dr, dc]) => ch(r + dr, c + dc) === 'f');
    if (viz.length >= 2 && viz.some(([dr, dc]) => doScript(r + dr, c + dc))) abrir.push([r, c]);
  }
  if (!abrir.length) break;
  for (const [r, c] of abrir) { dono.add(`${r},${c}`); buracos++; }
  esculpir((r, c) => dono.has(`${r},${c}`));
  for (const [r, c] of abrir) { const l = linhas[r].split(''); l[c] = 'f'; linhas[r] = l.join(''); }
}
const chEm = (x, z) => ch(Math.round(z / CELL), Math.round(x / CELL));

// ---- a ÁGUA, conferida: nenhuma caixa cobre outra; a rocha debaixo de uma caixa tem de ser MAR (a água a
// mostra funda); na de grade grossa, nada de chão (a beira ficaria torta)
const outras = mapa.agua.floresta.filter((a) => !AGUAS.some((b) => b.nome === a.nome));
const agua = AGUAS.map((a) => ({ nome: a.nome, nivel: NIVEL, caixa: a.caixa, ...(a.regias === false ? { regias: false } : {}), ...(a.passo ? { passo: a.passo } : {}) }));
{
  const cruza = (A, B) => A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3];
  const todas = [...outras, ...agua];
  for (let i = 0; i < todas.length; i++) for (let j = i + 1; j < todas.length; j++) if (cruza(todas[i].caixa, todas[j].caixa)) throw new Error(`as águas ${todas[i].nome} e ${todas[j].nome} se cobrem`);
  for (const a of agua) {
    const [x0, z0, x1, z1] = a.caixa, p = a.passo ?? 1.5;
    for (let x = x0; x <= x1 + 1e-6; x += p) for (let z = z0; z <= z1 + 1e-6; z += p) {
      const r = Math.round(z / CELL), c = Math.round(x / CELL), f = ch(r, c) === 'f';
      if (!f && !doMar(r, c)) throw new Error(`a água ${a.nome} pega rocha de terra em x ${x}, z ${z} (célula ${r}, ${c})`);
      if (f && a.passo) throw new Error(`a água ${a.nome} (grade grossa) pega chão em x ${x}, z ${z}`);
    }
  }
}
mapa.agua.floresta = [...outras, ...agua];
// os CAMPOS (o clima e o amarelo do capim das WindHills) vão até a costa
rel.area = [[rel.area[0][0], rel.area[0][1]], [LINHAS - 1, COLUNAS - 1]];

// ---- o decor.json, linha a linha
const texto = fs.readFileSync(arqDecor, 'utf8'), fimDeLinha = texto.includes('\r\n') ? '\r\n' : '\n';
const todasLinhas = texto.split(/\r?\n/);
const eItem = (l) => /^\s*\{"prop"/.test(l);
const a0 = todasLinhas.findIndex(eItem), b0 = todasLinhas.findLastIndex(eItem);
let itens = todasLinhas.slice(a0, b0 + 1).filter(eItem).map((l) => ({ linha: l.replace(/,\s*$/, ''), d: JSON.parse(l.replace(/,\s*$/, '')) }));
itens = itens.filter((x) => x.d.de !== 'costa');        // as de uma rodada anterior

const lugar = (d) => [d.cel[1] * CELL + (d.off?.[0] ?? 0) * S, d.cel[0] * CELL + (d.off?.[1] ?? 0) * S];
const arr = (v) => { const n = Math.round(v * 1000) / 1000; return Object.is(n, -0) ? 0 : n; };
const mudar = (d, x, z) => {
  x = Math.round(x / S * 1000) * S / 1000; z = Math.round(z / S * 1000) * S / 1000;
  const r = Math.round(z / CELL), c = Math.round(x / CELL);
  d.cel = [r, c]; d.off = [arr((x - c * CELL) / S), arr((z - r * CELL) / S)];
};
const ordem = ['prop', 'cel', 'off', 'giro', 'y', 'escala', 'colisao', 'flip', 'ger', 'troca', 'solta', 'de'];
const linhaDe = (d) => '    ' + JSON.stringify(Object.fromEntries(ordem.filter((k) => d[k] !== undefined).map((k) => [k, d[k]])));
/** Seco: chão, fora d'água (com folga) e sem paredão. */
const seco = (x, z, folga = 0.3) => chEm(x, z) === 'f' && alturaEm(x, z) >= NIVEL + folga;
const naAgua = (x, z) => { const r = Math.round(z / CELL), c = Math.round(x / CELL); return (ch(r, c) === 'f' && alturaEm(x, z) < NIVEL + 0.05) || (ch(r, c) === '#' && doMar(r, c) && doScript(r, c)); };

// ---- TIRAR DA ÁGUA (no mesmo índice) o que estava onde agora é água: vai para a terra seca mais perto
let movidas = 0, presas = 0;
for (const it of itens) {
  const d = it.d, [x, z] = lugar(d), r = Math.round(z / CELL), c = Math.round(x / CELL);
  if (d.de === 'jardim' || d.de === 'lagoa' || d.de === 'posto') continue;
  const daqui = ehDoScript(r, c) || (x >= 456 && x < 700 && z < 60);
  if (!daqui || !naAgua(x, z)) continue;
  let achou = null;
  for (let raio = 1; raio <= 60 && !achou; raio += 1) for (let g = 0; g < 24; g++) {
    const a = (g / 24) * Math.PI * 2, nx = x + Math.cos(a) * raio, nz = z + Math.sin(a) * raio;
    if (seco(nx, nz, 0.35) && seco(nx + 1, nz) && seco(nx - 1, nz) && seco(nx, nz + 1) && seco(nx, nz - 1)) { achou = [nx, nz]; break; }
  }
  if (!achou) { presas++; continue; }
  mudar(d, ...achou); it.linha = linhaDe(d); movidas++;
}

// ---- as peças novas
semente = 808;
const novas = [];
const por = (prop, x, z, { giro = entre(0, Math.PI * 2), escala = 1, colisao = 0 } = {}) => {
  const d = { prop }; mudar(d, x, z);
  d.giro = +giro.toFixed(3);
  if (escala !== 1) d.escala = +escala.toFixed(3);
  d.colisao = +colisao.toFixed(2); d.de = 'costa';
  novas.push(d);
  return d;
};
const ARVORES = ['lp-Tree_1', 'lp-Tree_2', 'lp-Tree_3'];
const PEDRAS = ['lp-Rock_N2', 'lp-Rock_N5', 'lp-Rock_N6', 'lp-Rock_N9', 'lp-Rock_N10', 'lp-Rock_2', 'lp-Rock_4'];
const SEIXOS = ['lp-Rock_Seixos_1', 'lp-Rock_Seixos_2', 'lp-Rock_Seixos_3', 'lp-Rock_Seixos_4'];
const MOITAS = ['lp-Bush_1', 'lp-Bush_2', 'lp-Bush_3'];
const FLORES = ['gi-WindmillDaisy02', 'gi-Flower_White_01', 'gi-Flower_Yellow_01', 'gi-Flower07', 'gi-Cecilia', 'gi-Flower_Blue_01'];
const JUNCOS = ['gi-Grass_Reed', 'gi-Grass_Reed', 'gi-HorseTail'];
const conta = { borda: 0, colinas: 0, praia: 0, juncos: 0 };
const livre = (x, z, folga = 1.2) => [[0, 0], [folga, 0], [-folga, 0], [0, folga], [0, -folga]].every(([dx, dz]) => seco(x + dx, z + dz, 0.25));

// 1. a BORDA: árvores e pedras EM CIMA da rocha de terra (escondem o paredão; nunca na rocha do mar)
for (let r = 0; r < LINHAS; r++) for (let c = 80; c < COLUNAS; c++) {
  if (ch(r, c) !== 'f' || !ehDoScript(r, c)) continue;
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const rr = r + dr, cc = c + dc;
    if (ch(rr, cc) === 'f' || !terraBarrada(rr, cc)) continue;
    const ao = entre(-1.8, 1.8), x = c * CELL + (dc ? dc * 2.6 : ao), z = r * CELL + (dr ? dr * 2.6 : ao);
    if (rnd() < 0.68) por(um(ARVORES), x, z, { escala: entre(0.85, 1.35) });
    else por(um(PEDRAS), x, z, { escala: entre(0.7, 1.4) });
    conta.borda++;
  }
}
// 2. as COLINAS: bosques soltos, pedras, moitas e flores (longe da praia)
for (let gx = 600; gx < COLUNAS * CELL; gx += 15) for (let gz = 60; gz < LINHAS * CELL; gz += 15) {
  const x = gx + entre(-6, 6), z = gz + entre(-6, 6), r = Math.round(z / CELL), c = Math.round(x / CELL);
  if (!em(22, r, c) || !livre(x, z, 2) || aPraia(x, z) < BW + 6) continue;
  const tipo = rnd();
  if (tipo < 0.3) {
    for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) {
      const tx = x + entre(-5, 5), tz = z + entre(-5, 5), e = entre(0.85, 1.35);
      if (livre(tx, tz, 1.5)) { por(um(ARVORES), tx, tz, { escala: e, colisao: 0.5 * e }); conta.colinas++; }
    }
  } else if (tipo < 0.45) { const e = entre(0.6, 1.5); por(um(PEDRAS), x, z, { escala: e, colisao: 0.45 * e }); conta.colinas++; }
  else if (tipo < 0.62) { por(um(MOITAS), x, z, { escala: entre(0.7, 1.3) }); conta.colinas++; }
  else if (tipo < 0.85) {
    const flor = um(FLORES);
    for (let k = 2 + Math.floor(rnd() * 4); k > 0; k--) { const fx = x + entre(-2.5, 2.5), fz = z + entre(-2.5, 2.5); if (livre(fx, fz, 0.5)) { por(flor, fx, fz, { escala: entre(0.8, 1.2) }); conta.colinas++; } }
  }
}
// 3. a PRAIA: seixos, pedras e troncos trazidos pelo mar, ao longo da linha da praia
{
  let ate = 0;
  for (let i = 1; i < LINHA_PRAIA.length; i++) {
    const [ax, az] = LINHA_PRAIA[i - 1], [bx, bz] = LINHA_PRAIA[i], l = Math.hypot(bx - ax, bz - az);
    for (; ate < l; ate += entre(9, 16)) {
      const t = ate / l, px = ax + (bx - ax) * t, pz = az + (bz - az) * t, nx = -(bz - az) / l, nz = (bx - ax) / l;
      // para dentro da terra: o lado em que `aPraia` é positivo
      const lado = aPraia(px + nx * 4, pz + nz * 4) > 0 ? 1 : -1, s = entre(W0 + 1, BW - 2), x = px + nx * s * lado, z = pz + nz * s * lado;
      if (!livre(x, z, 1) || z / CELL > PRAIA_ATE) continue;
      const tipo = rnd();
      if (tipo < 0.45) for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) { por(um(SEIXOS), x + entre(-1.5, 1.5), z + entre(-1.5, 1.5), { escala: entre(0.6, 1.2) }); conta.praia++; }
      else if (tipo < 0.65) { const e = entre(0.4, 0.9); por(um(PEDRAS), x, z, { escala: e, colisao: 0.45 * e }); conta.praia++; }
      else if (tipo < 0.78) { por('natureza-WoodLog', x, z, { escala: entre(0.8, 1.2), colisao: 0.5 }); conta.praia++; }
    }
    ate -= l;
  }
}
// 4. os JUNCOS nas duas margens do rio e na beira da foz
for (const [a, b] of trechosRio) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let t = 0; t < l; t += entre(3, 6)) {
    const u = t / l, cx = a[0] + (b[0] - a[0]) * u, cz = a[1] + (b[1] - a[1]) * u, w = a[2] + (b[2] - a[2]) * u;
    const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, lado = rnd() < 0.5 ? -1 : 1, off = w + entre(-0.6, 1.8);
    const x = cx + nx * off * lado, z = cz + nz * off * lado;
    if (chEm(x, z) !== 'f' || rnd() < 0.35) continue;
    const h = alturaEm(x, z);
    if (h < NIVEL - 0.35 || h > NIVEL + 0.6) continue;
    for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) { por(um(JUNCOS), x + entre(-1, 1), z + entre(-1, 1), { escala: entre(0.9, 1.35) }); conta.juncos++; }
  }
}

// ---- gravar
const linhasDecor = [...itens.map((x) => x.linha), ...novas.map(linhaDe)];
const novo = [...todasLinhas.slice(0, a0), ...linhasDecor.map((l, i) => l + (i < linhasDecor.length - 1 ? ',' : '')), ...todasLinhas.slice(b0 + 1)].join(fimDeLinha);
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

let celulas = 0, mar = 0;
for (let r = 0; r < LINHAS; r++) for (let c = 0; c < COLUNAS; c++) if (ehDoScript(r, c)) { if (ch(r, c) === 'f') celulas++; else if (doMar(r, c)) mar++; }
console.log(`mapa: ${LINHAS} linhas × ${COLUNAS} colunas · ${celulas} células de chão na costa (${buracos} buracos tapados), ${mar} de mar fundo · ${nos} pontos esculpidos, ${cavados} abaixados pelo rio`);
console.log(`água: ${agua.map((a) => a.nome).join(', ')} · ${movidas} peças tiradas da água${presas ? ` (${presas} sem terra perto: ficaram)` : ''}`);
console.log(`peças novas (${novas.length}): borda ${conta.borda}, colinas ${conta.colinas}, praia ${conta.praia}, juncos ${conta.juncos}`);
