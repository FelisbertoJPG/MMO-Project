// O MAPA CONCEITUAL (quadro/mapa.html): as contas sem tela, que o Node também roda.
// Coordenadas em [linha, coluna] do assets/mapa.json (as dos `marcos`): o centro da célula
// [l, c] fica em x = c·CELL, z = l·CELL, e a borda dela em ±0,5. O NORTE é a linha menor
// (em cima no desenho), o LESTE a coluna maior (à direita).

/** As oito direções, na ordem do ângulo (0 = leste, girando para o norte). */
const RUMOS = ['leste', 'nordeste', 'norte', 'noroeste', 'oeste', 'sudoeste', 'sul', 'sudeste'];

/** O ponto [l, c] está dentro do polígono (lista de [l, c])? */
export function dentro(p, poli) {
  const [y, x] = p;
  let d = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [yi, xi] = poli[i], [yj, xj] = poli[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

/** A área do polígono, em células² (sempre positiva). */
export function tamanho(poli) {
  let s = 0;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) s += poli[j][1] * poli[i][0] - poli[i][1] * poli[j][0];
  return Math.abs(s) / 2;
}

/** O centro de massa do polígono; polígono sem área: a média dos pontos. */
export function centro(poli) {
  let a = 0, cl = 0, cc = 0;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [lj, cj] = poli[j], [li, ci] = poli[i];
    const f = cj * li - ci * lj;
    a += f; cc += (cj + ci) * f; cl += (lj + li) * f;
  }
  if (Math.abs(a) < 1e-9) {
    const n = poli.length || 1;
    return [poli.reduce((s, p) => s + p[0], 0) / n, poli.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cl / (3 * a), cc / (3 * a)];
}

/** O retângulo que cerca os pontos: [linha mín., coluna mín., linha máx., coluna máx.]. */
export function caixa(pontos) {
  let l0 = Infinity, c0 = Infinity, l1 = -Infinity, c1 = -Infinity;
  for (const [l, c] of pontos) { l0 = Math.min(l0, l); c0 = Math.min(c0, c); l1 = Math.max(l1, l); c1 = Math.max(c1, c); }
  return [l0, c0, l1, c1];
}

/**
 * Onde pôr o número da área: o centro de massa, ou, se ele cair fora (área em L, em U),
 * o meio do trecho de dentro mais largo na linha do centro.
 */
export function pontoDoRotulo(poli) {
  const c = centro(poli);
  if (dentro(c, poli)) return c;
  const y = c[0], xs = [];
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [yi, xi] = poli[i], [yj, xj] = poli[j];
    if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
  }
  xs.sort((a, b) => a - b);
  let melhor = null;
  for (let k = 0; k + 1 < xs.length; k += 2) if (!melhor || xs[k + 1] - xs[k] > melhor[1] - melhor[0]) melhor = [xs[k], xs[k + 1]];
  return melhor ? [y, (melhor[0] + melhor[1]) / 2] : c;
}

/**
 * De que LADO da área fica o ponto: a direção a partir do centro dela, medida na proporção
 * da caixa (numa área comprida, a ponta leste é "leste" mesmo estando longe do centro).
 */
export function lado(p, poli) {
  const [l0, c0, l1, c1] = caixa(poli), [cl, cc] = centro(poli);
  const dx = (p[1] - cc) / Math.max((c1 - c0) / 2, 0.5), dy = (p[0] - cl) / Math.max((l1 - l0) / 2, 0.5);
  if (Math.hypot(dx, dy) < 0.25) return 'meio';
  const i = Math.round(Math.atan2(-dy, dx) / (Math.PI / 4));
  return RUMOS[((i % 8) + 8) % 8];
}

/** A menor área (a mais específica) que contém o ponto, ou null. */
export function areaEm(p, areas) {
  let melhor = null, menor = Infinity;
  for (const a of areas) {
    if (a.pontos.length < 3 || !dentro(p, a.pontos)) continue;
    const t = tamanho(a.pontos);
    if (t < menor) { menor = t; melhor = a; }
  }
  return melhor;
}

/** Os lados por onde a ligação sai da área `de` e chega à `para` (calculados, para quem lê o arquivo). */
export function ladosDaLigacao(lig, areas) {
  const de = areas.find((a) => a.n === lig.de), para = areas.find((a) => a.n === lig.para);
  const p = lig.pontos;
  return [de && p.length ? lado(p[0], de.pontos) : null, para && p.length ? lado(p[p.length - 1], para.pontos) : null];
}

/** A próxima letra livre para uma marca: A…Z, depois AA, AB… */
export function proximaLetra(marcas) {
  const usadas = new Set(marcas.map((m) => m.id));
  for (let i = 0; ; i++) {
    let s = '', n = i;
    do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
    if (!usadas.has(s)) return s;
  }
}

/** O próximo número de área (depois do maior). */
export const proximoNumero = (areas) => areas.reduce((m, a) => Math.max(m, a.n), 0) + 1;

/** O próximo id de ligação (L + depois do maior). */
export const proximaLigacao = (ligs) => 'L' + (ligs.reduce((m, l) => Math.max(m, Number(String(l.id).slice(1)) || 0), 0) + 1);

const numero = (v) => typeof v === 'number' && Number.isFinite(v);
const ponto = (p) => Array.isArray(p) && p.length === 2 && p.every(numero);
const texto = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const COR = /^#[0-9a-f]{6}$/i;
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * O arquivo lido, LIMPO: o que estiver torto sai (ponto sem número, área com menos de 3
 * pontos, ligação para área que não existe), número repetido ganha um novo.
 */
export function normalizar(d) {
  const o = d && typeof d === 'object' ? d : {};
  const areas = [], vistos = new Set();
  for (const a of Array.isArray(o.areas) ? o.areas : []) {
    const pontos = (Array.isArray(a?.pontos) ? a.pontos : []).filter(ponto).map(([l, c]) => [r2(l), r2(c)]);
    if (pontos.length < 3) continue;
    let n = Number.isInteger(a.n) && a.n > 0 ? a.n : 0;
    if (!n || vistos.has(n)) n = 0;
    areas.push({
      n, nome: texto(a.nome, 120), estado: a.estado === 'planejada' ? 'planejada' : 'existe',
      cor: COR.test(a.cor ?? '') ? a.cor : '#c9a46a', pontos, notas: texto(a.notas),
    });
    if (n) vistos.add(n);
  }
  for (const a of areas) if (!a.n) { a.n = proximoNumero(areas); vistos.add(a.n); }
  const ligacoes = [], ids = new Set();
  for (const l of Array.isArray(o.ligacoes) ? o.ligacoes : []) {
    const pontos = (Array.isArray(l?.pontos) ? l.pontos : []).filter(ponto).map(([a, b]) => [r2(a), r2(b)]);
    if (pontos.length < 2) continue;
    const lig = {
      id: /^L\d+$/.test(l.id ?? '') && !ids.has(l.id) ? l.id : null,
      de: vistos.has(l.de) ? l.de : null, para: vistos.has(l.para) ? l.para : null,
      sentido: l.sentido === 'ida' ? 'ida' : 'duplo', pontos, texto: texto(l.texto, 400),
    };
    if (!lig.id) lig.id = proximaLigacao([...ids].map((id) => ({ id })));
    ids.add(lig.id);
    ligacoes.push(lig);
  }
  const marcas = [];
  for (const m of Array.isArray(o.marcas) ? o.marcas : []) {
    if (!ponto(m?.em)) continue;
    const id = /^[A-Z]{1,3}$/.test(m.id ?? '') && !marcas.some((x) => x.id === m.id) ? m.id : proximaLetra(marcas);
    marcas.push({ id, em: [r2(m.em[0]), r2(m.em[1])], texto: texto(m.texto, 1000) });
  }
  return { areas, ligacoes, marcas, notas: texto(o.notas, 20000) };
}

/** O cabeçalho do arquivo: como ler (para o agente e para quem abrir o JSON). */
export const LEIAME = "O MAPA CONCEITUAL do mundo: quadro/mapa.html o desenha por cima do mapa de verdade e grava aqui (no localhost, pela rota /__mapa-conceito do server.js). Coordenadas em [linha, coluna] do assets/mapa.json, as mesmas dos `marcos`: o centro da célula [l, c] fica em x = c·6 m, z = l·6 m, e a borda dela em ±0,5. O NORTE é a linha menor (em cima), o LESTE a coluna maior (à direita). Fora da grade do jogo (linha < 0 ou > 25, coluna < 0 ou > 133) é mundo que ainda não existe. areas: n (o número que o dono fala: 'a área 3'), nome, estado ('existe' = já está no jogo, 'planejada' = ideia), cor, pontos (o contorno), notas. ligacoes: id (L1, L2…), de/para (números de área), lados (de que lado de cada área o caminho sai e chega; a página calcula), sentido ('duplo' ou 'ida' = só de → para), pontos (o caminho), texto. marcas: id (A, B…), em, texto. notas: as notas gerais do dono.";

/** O que vai para o arquivo: o leiame, as áreas em ordem de número e os lados das ligações. */
export function paraArquivo(d, leiame = LEIAME) {
  const areas = [...d.areas].sort((a, b) => a.n - b.n);
  return {
    _leiame: leiame,
    versao: 1,
    areas,
    ligacoes: d.ligacoes.map((l) => {
      const [ladoDe, ladoPara] = ladosDaLigacao(l, d.areas);
      return { id: l.id, de: l.de, para: l.para, lados: [ladoDe, ladoPara], sentido: l.sentido, pontos: l.pontos, texto: l.texto };
    }),
    marcas: d.marcas,
    notas: d.notas,
  };
}

/**
 * JSON com recuo, mas a lista de números (um ponto) e a lista de pontos numa linha só:
 * o arquivo fica curto e o diff do git, legível.
 */
export function jsonBonito(v, ind = '') {
  const simples = (x) => x === null || typeof x !== 'object';
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    if (v.every((x) => simples(x) || (Array.isArray(x) && x.every(simples)))) return JSON.stringify(v);
    const i2 = ind + '  ';
    return '[\n' + v.map((x) => i2 + jsonBonito(x, i2)).join(',\n') + '\n' + ind + ']';
  }
  if (v && typeof v === 'object') {
    const ks = Object.keys(v).filter((k) => v[k] !== undefined);
    if (!ks.length) return '{}';
    const i2 = ind + '  ';
    return '{\n' + ks.map((k) => i2 + JSON.stringify(k) + ': ' + jsonBonito(v[k], i2)).join(',\n') + '\n' + ind + '}';
  }
  return JSON.stringify(v);
}
