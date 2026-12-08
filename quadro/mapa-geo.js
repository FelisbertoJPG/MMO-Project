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

/** A distância do ponto p ao segmento a–b, em células. */
function aoSegmento([y, x], [y1, x1], [y2, x2]) {
  const dy = y2 - y1, dx = x2 - x1, t2 = dy * dy + dx * dx;
  const t = t2 ? Math.max(0, Math.min(1, ((y - y1) * dy + (x - x1) * dx) / t2)) : 0;
  return Math.hypot(y - (y1 + t * dy), x - (x1 + t * dx));
}

/**
 * O MUNDO × O MAPA CONCEITUAL, o que tem de andar junto (o dono, 08/12/2026: "sempre quando
 * atualizar o mundo, o mapa tem que atualizar junto"). `grade` = as linhas da variante ativa do
 * assets/mapa.json ('#' = rocha); `d` = os dados do mapa conceitual. Devolve:
 *  - soltas: os lugares do jogo SEM ÁREA — células abertas fora de toda área e longe de toda
 *    ligação (um corredor coberto por uma ligação conta como coberto), em grupos de vizinhas:
 *    { celulas: [[l, c]…], caixa: [l0, c0, l1, c1], vizinhas: [{ n, lado }] } (as áreas a até 2 células; lado = de que lado
 *    da área vizinha o lugar fica);
 *  - planejadasComChao: as áreas 'planejada' onde o jogo já tem chão que nenhuma área 'existe'
 *    cobre (virou 'existe'?): { n, celulas };
 *  - existeSemChao: os números das áreas 'existe' sem nenhuma célula aberta do jogo dentro.
 */
export function conferirMundo(grade, d) {
  const areas = d.areas.filter((a) => a.pontos.length >= 3);
  const ligs = d.ligacoes.filter((g) => g.pontos.length >= 2);
  const caixas = new Map(areas.map((a) => [a, caixa(a.pontos)]));
  const em = (p, a) => {
    const [l0, c0, l1, c1] = caixas.get(a);
    return p[0] >= l0 && p[0] <= l1 && p[1] >= c0 && p[1] <= c1 && dentro(p, a.pontos);
  };
  const naLigacao = (p) => ligs.some((g) => g.pontos.some((q, i) => i > 0 && aoSegmento(p, g.pontos[i - 1], q) <= 0.75));
  const existe = areas.filter((a) => a.estado !== 'planejada'), planejadas = areas.filter((a) => a.estado === 'planejada');
  const chao = new Map(), comChao = new Map(), soltas = new Map();
  grade.forEach((linha, l) => {
    for (let c = 0; c < linha.length; c++) {
      if (linha[c] === '#') continue;
      const p = [l, c];
      let coberta = false;
      for (const a of existe) if (em(p, a)) { coberta = true; chao.set(a.n, (chao.get(a.n) ?? 0) + 1); }
      if (coberta) continue;
      let planejada = false;
      for (const a of planejadas) if (em(p, a)) { planejada = true; comChao.set(a.n, (comChao.get(a.n) ?? 0) + 1); }
      if (!planejada && !naLigacao(p)) soltas.set(`${l},${c}`, p);
    }
  });
  // as soltas em grupos de vizinhas (pelos 4 lados), o maior primeiro
  const grupos = [], visto = new Set();
  for (const [k, p0] of soltas) {
    if (visto.has(k)) continue;
    visto.add(k);
    const celulas = [], fila = [p0];
    while (fila.length) {
      const p = fila.pop();
      celulas.push(p);
      for (const [dl, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const kk = `${p[0] + dl},${p[1] + dc}`;
        if (soltas.has(kk) && !visto.has(kk)) { visto.add(kk); fila.push(soltas.get(kk)); }
      }
    }
    celulas.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cx = caixa(celulas), meio = [(cx[0] + cx[2]) / 2, (cx[1] + cx[3]) / 2];
    const perto = new Set();
    for (const [l, c] of celulas) {
      for (let dl = -2; dl <= 2; dl++) for (let dc = -2; dc <= 2; dc++) {
        if (!dl && !dc) continue;
        for (const a of areas) if (em([l + dl, c + dc], a)) perto.add(a);
      }
    }
    const vizinhas = [...perto].sort((a, b) => a.n - b.n).map((a) => ({ n: a.n, lado: lado(meio, a.pontos) }));
    grupos.push({ celulas, caixa: cx, vizinhas });
  }
  grupos.sort((a, b) => b.celulas.length - a.celulas.length);
  return {
    soltas: grupos,
    planejadasComChao: [...comChao].sort((a, b) => a[0] - b[0]).map(([n, celulas]) => ({ n, celulas })),
    existeSemChao: existe.filter((a) => !chao.has(a.n)).map((a) => a.n).sort((a, b) => a - b),
  };
}

/** O que a conferência achou, em frases (a página e o ferramentas/mapa-conceito/conferir.mjs). */
export function frasesDaConferencia(r, areas) {
  const nome = (n) => { const a = areas.find((x) => x.n === n); return a?.nome ? `${n} (${a.nome})` : String(n); };
  const out = [];
  for (const g of r.soltas) {
    const [l0, c0, l1, c1] = g.caixa, q = g.celulas.length;
    const onde = `linhas ${l0}${l1 > l0 ? `–${l1}` : ''}, colunas ${c0}${c1 > c0 ? `–${c1}` : ''}`;
    const viz = g.vizinhas.length ? `; fica ${g.vizinhas.map((v) => (v.lado === 'meio' ? `dentro da área ${nome(v.n)}` : `${/^(leste|oeste)$/.test(v.lado) ? 'a' : 'ao'} ${v.lado} da área ${nome(v.n)}`)).join(', ')}` : '';
    out.push({ tipo: 'solta', caixa: g.caixa, texto: `Chão do jogo sem área: ${q} célula${q > 1 ? 's' : ''} (${onde})${viz}.` });
  }
  for (const p of r.planejadasComChao) {
    out.push({ tipo: 'planejada', n: p.n, texto: `A área ${nome(p.n)} está "planejada", mas o jogo já tem ${p.celulas} célula${p.celulas > 1 ? 's' : ''} de chão nela: virou "existe"?` });
  }
  for (const n of r.existeSemChao) out.push({ tipo: 'sem-chao', n, texto: `A área ${nome(n)} está "existe", mas não tem chão do jogo dentro (o mundo mudou ou ela saiu do lugar?).` });
  return out;
}

const numero = (v) => typeof v === 'number' && Number.isFinite(v);
const ponto = (p) => Array.isArray(p) && p.length === 2 && p.every(numero);
const texto = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const COR = /^#[0-9a-f]{6}$/i;
const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Os TERRENOS de uma área (o campo `terreno`, opcional): numa PLANTA a área se pinta com a cor
 * dele, como num mapa de verdade; sem terreno, ela é só o contorno sobre o chão do jogo.
 * A ordem é a da lista do painel; chave nova entra em qualquer lugar (o arquivo guarda a chave).
 */
export const TERRENOS = {
  'mar-profundo': { nome: 'mar profundo', cor: '#173561' },
  mar: { nome: 'mar', cor: '#2c6aa3' },
  lago: { nome: 'lago / lagoa', cor: '#4a93c9' },
  rio: { nome: 'rio / foz', cor: '#5aa6d8' },
  praia: { nome: 'praia (areia)', cor: '#e8d59c' },
  pradaria: { nome: 'pradaria', cor: '#a8c56b' },
  colinas: { nome: 'colinas', cor: '#86ad5a' },
  campo: { nome: 'campo / trigal', cor: '#d6c46a' },
  floresta: { nome: 'floresta', cor: '#3d7a3a' },
  pantano: { nome: 'pântano / brejo', cor: '#5f6b3c' },
  podre: { nome: 'terra podre (jardim)', cor: '#7a6a2c' },
  montanha: { nome: 'montanha', cor: '#8c8376' },
  pico: { nome: 'pico (neve)', cor: '#dfe3e8' },
  penhasco: { nome: 'penhasco / falésia', cor: '#6f655a' },
  cidade: { nome: 'cidade', cor: '#c47a4c' },
  vila: { nome: 'vila / acampamento', cor: '#d09c64' },
  ruinas: { nome: 'ruínas', cor: '#a29483' },
  masmorra: { nome: 'masmorra / caverna', cor: '#4e4741' },
};

/** Uma camada limpa (o mapa atual ou uma planta): as áreas, as ligações, as marcas e as notas. */
function normalizarCamada(o) {
  const areas = [], vistos = new Set();
  for (const a of Array.isArray(o.areas) ? o.areas : []) {
    const pontos = (Array.isArray(a?.pontos) ? a.pontos : []).filter(ponto).map(([l, c]) => [r2(l), r2(c)]);
    if (pontos.length < 3) continue;
    let n = Number.isInteger(a.n) && a.n > 0 ? a.n : 0;
    if (!n || vistos.has(n)) n = 0;
    areas.push({
      n, nome: texto(a.nome, 120), estado: a.estado === 'planejada' ? 'planejada' : 'existe',
      terreno: Object.hasOwn(TERRENOS, a.terreno ?? '') ? a.terreno : '',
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

const ID_PLANTA = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** Um id de planta a partir do nome ("WindHills grande" → "windhills-grande"), sem repetir os `usados`. */
export function idDaPlanta(nome, usados) {
  const base = String(nome ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'planta';
  let id = base;
  for (let i = 2; usados.has(id); i++) id = `${base}-${i}`;
  return id;
}

/**
 * O arquivo lido, LIMPO: o que estiver torto sai (ponto sem número, área com menos de 3
 * pontos, ligação para área que não existe), número repetido ganha um novo. O mapa atual fica
 * em cima (areas, ligacoes, marcas, notas); as PLANTAS (ideias de mundo, cada uma com as suas
 * áreas e números) em `plantas`.
 */
export function normalizar(d) {
  const o = d && typeof d === 'object' ? d : {};
  const plantas = [], usados = new Set();
  for (const p of Array.isArray(o.plantas) ? o.plantas : []) {
    if (!p || typeof p !== 'object') continue;
    const nome = texto(p.nome, 120) || 'Planta sem nome';
    const id = ID_PLANTA.test(p.id ?? '') && !usados.has(p.id) ? p.id : idDaPlanta(nome, usados);
    usados.add(id);
    plantas.push({ id, nome, base: p.base !== false, ...normalizarCamada(p) });
  }
  return { ...normalizarCamada(o), plantas };
}

/** O cabeçalho do arquivo: como ler (para o agente e para quem abrir o JSON). */
export const LEIAME = "O MAPA CONCEITUAL do mundo: quadro/mapa.html o desenha por cima do mapa de verdade e grava aqui (no localhost, pela rota /__mapa-conceito do server.js). Coordenadas em [linha, coluna] do assets/mapa.json, as mesmas dos `marcos`: o centro da célula [l, c] fica em x = c·6 m, z = l·6 m, e a borda dela em ±0,5. O NORTE é a linha menor (em cima), o LESTE a coluna maior (à direita). Fora da grade do jogo (linha < 0 ou > 25, coluna < 0 ou > 133) é mundo que ainda não existe. areas: n (o número que o dono fala: 'a área 3'), nome, estado ('existe' = já está no jogo, 'planejada' = ideia), cor, pontos (o contorno), notas. ligacoes: id (L1, L2…), de/para (números de área), lados (de que lado de cada área o caminho sai e chega; a página calcula), sentido ('duplo' ou 'ida' = só de → para), pontos (o caminho), texto. marcas: id (A, B…), em, texto. notas: as notas gerais do dono. terreno (opcional, numa área): o que a área É ('mar-profundo', 'mar', 'lago', 'rio', 'praia', 'pradaria', 'colinas', 'campo', 'floresta', 'pantano', 'podre', 'montanha', 'pico', 'penhasco', 'cidade', 'vila', 'ruinas', 'masmorra'); a página a pinta com a cor dele. plantas: as PLANTAS do mundo, ideias de como ele pode ficar, cada uma com id, nome, base (true = desenha o mapa do jogo por baixo), notas e as suas próprias areas, ligacoes e marcas, no mesmo formato e nas mesmas coordenadas de cima. 'A área 3' sem dizer a planta = o mapa atual (o de cima); 'a área 20 da planta X' = a da planta.";

/** Uma camada para o arquivo: as áreas em ordem de número (o terreno só quando há) e os lados das ligações. */
function camadaParaArquivo(d) {
  return {
    areas: [...d.areas].sort((a, b) => a.n - b.n).map((a) => ({
      n: a.n, nome: a.nome, estado: a.estado, ...(a.terreno ? { terreno: a.terreno } : {}), cor: a.cor, pontos: a.pontos, notas: a.notas,
    })),
    ligacoes: d.ligacoes.map((l) => {
      const [ladoDe, ladoPara] = ladosDaLigacao(l, d.areas);
      return { id: l.id, de: l.de, para: l.para, lados: [ladoDe, ladoPara], sentido: l.sentido, pontos: l.pontos, texto: l.texto };
    }),
    marcas: d.marcas,
  };
}

/** O que vai para o arquivo: o leiame, o mapa atual e as plantas. */
export function paraArquivo(d, leiame = LEIAME) {
  return {
    _leiame: leiame,
    versao: 1,
    ...camadaParaArquivo(d),
    notas: d.notas,
    plantas: (d.plantas ?? []).map((p) => ({ id: p.id, nome: p.nome, base: p.base, notas: p.notas, ...camadaParaArquivo(p) })),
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
