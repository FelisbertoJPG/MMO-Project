// O MAPA CONCEITUAL do mundo (quadro/mapa.html, T-043).
// EMBAIXO, o mapa DE VERDADE, desenhado dos dados do jogo: a grade, o relevo, as águas e as zonas
// (assets/mapa.json), as árvores, as pedras e as construções (assets/decor.json), as fogueiras e
// os chefes (o código: mapa-logico.js, inimigos/nascimentos.js). Ele muda sozinho quando o mundo muda:
// no localhost a página relê essas fontes (vigiarMundo) e redesenha sem recarregar. As ÁREAS não mudam
// sozinhas: a conferência (geo.conferirMundo) pinta de vermelho o chão do jogo sem área e avisa no painel.
// EM CIMA, o que o dono edita e o agente lê: as ÁREAS numeradas, as LIGAÇÕES entre elas e as
// MARCAS, gravadas em quadro/mapa-conceito.json pela rota /__mapa-conceito do server.js (só no
// localhost). As coordenadas são [linha, coluna] do mapa (ver mapa-geo.js); no SVG, x = coluna e
// y = linha, e 1 unidade = 1 célula de 6 m.
import { CELL, S as ESCALA, FOGUEIRAS_DO_MAPA, lugaresDasFogueiras } from '../js/mapa-logico.js';
import { CHEFES, ESQUELETOS, BICHOS } from '../js/inimigos/nascimentos.js';
import * as geo from './mapa-geo.js';

/** O código do jogo que o desenho usa (as fogueiras, os chefes, os bichos): o vigia do mundo o relê se o arquivo mudar. */
const COD = { FOGUEIRAS_DO_MAPA, lugaresDasFogueiras, CHEFES, ESQUELETOS, BICHOS };

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = (v) => Math.round(v * 100) / 100;
const fmt = (v) => Number(v.toFixed(3));
const pts = (lista) => lista.map(([l, c]) => `${fmt(c)},${fmt(l)}`).join(' ');
const resumo = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

const ARQUIVO = 'mapa-conceito.json';
const ROTA = '/__mapa-conceito';
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const CORES_NOVAS = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#2bb5c9', '#f032e6', '#9bbf2a', '#d17a9a', '#469990', '#9a6324', '#7b2d26', '#6d6d00', '#2b3a8c'];
const NOMES_CEL = { '#': 'rocha', '.': 'piso da masmorra', ',': 'terra', c: 'cela', X: 'arena', f: 'ar livre', a: 'terraço (andar de cima)', e: 'escada' };
/** Os terrenos que têm um desenho por cima da cor (os <pattern id="p-…"> do mapa.html). */
const PADROES = new Set(['mar-profundo', 'mar', 'praia', 'campo', 'floresta', 'pantano', 'podre', 'montanha', 'pico', 'penhasco', 'cidade', 'vila', 'ruinas']);
const NOME_DO_CHEFE = { carrasco: 'O Carrasco', wyrm: 'Wyrm das Cinzas', mycohydra: 'Mycohydra' };
const CAMADAS = [
  ['relevo', 'Relevo', true], ['decor', 'Árvores, pedras, construções', true], ['grade', 'Grade', true],
  ['pontos', 'Fogueiras, chefes, início', true], ['bichos', 'Bichos e esqueletos', false],
  ['areas', 'Áreas', true], ['soltas', 'Chão do jogo sem área (vermelho)', true], ['ligacoes', 'Ligações', true], ['marcas', 'Marcas', true],
];

const svg = $('mapa'), mundo = $('mundo'), camadasG = $('camadas');

const E = {
  jogo: null,           // o mapa do jogo (montarJogo)
  dados: { areas: [], ligacoes: [], marcas: [], notas: '', plantas: [] },
  vendo: null,          // null = o MAPA ATUAL (o de cima do arquivo); senão, o id da PLANTA que se vê e se edita
  leiame: geo.LEIAME,
  sel: null,            // { tipo: 'area' | 'lig' | 'marca', id }
  ferramenta: 'mover',
  rascunho: null,       // a área ou a ligação sendo desenhada: { tipo: 'area' | 'ligacao', pontos }
  previa: null,         // o retângulo sendo arrastado: [p0, p1]
  vista: { c: 0, l: 0, k: 8 },   // [coluna, linha] do canto de cima à esquerda da tela; k = pixels por célula
  mouse: null,          // [l, c] sob o cursor (encaixado; livre com Shift)
  conferencia: null,    // o mundo × as áreas (geo.conferirMundo): o chão sem área, as planejadas com chão…
  camadas: Object.fromEntries(CAMADAS.map(([k, , v]) => [k, v])),
};
try { Object.assign(E.camadas, JSON.parse(localStorage.getItem('mapa-conceito:camadas') ?? '{}')); } catch { /* sem preferências */ }
try { E.vendo = localStorage.getItem('mapa-conceito:vendo') || null; } catch { /* sem preferências */ }

/** A planta que se vê (ou null = o mapa atual). */
const planta = () => (E.vendo ? E.dados.plantas.find((p) => p.id === E.vendo) ?? null : null);
/** A CAMADA que se vê e se edita: o mapa atual (E.dados) ou a planta escolhida. Tudo o que desenha e edita passa por aqui. */
const D = () => planta() ?? E.dados;
/** O mapa do jogo aparece por baixo? No mapa atual, sempre; numa planta, se ela pedir (`base`). */
const comBase = () => planta()?.base ?? true;

// ---------- o arquivo: ler, gravar, vigiar ----------

// noDisco = o texto que está no arquivo (o lido ou o gravado por último): se o arquivo mudar fora
// daqui (o agente o editou), a página não grava por cima sem perguntar.
const G = { noDisco: null, sujo: false, gravando: false, edicao: 0, salvas: 0, timer: 0, bloqueado: false, conflito: false, erro: null, nota: '' };

async function lerTexto() {
  const r = await fetch(`${ARQUIVO}?t=${Date.now()}`, { cache: 'no-store' });
  if (r.status === 404) return '';
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.text()).replace(/\r\n/g, '\n');
}
function lerDados(t) {
  const d = t.trim() ? JSON.parse(t) : {};
  return { dados: geo.normalizar(d), leiame: typeof d._leiame === 'string' && d._leiame ? d._leiame : geo.LEIAME };
}
function usarDados({ dados, leiame }, texto) {
  E.dados = dados; E.leiame = leiame;
  G.noDisco = texto; G.sujo = false; G.conflito = false;
  if (E.vendo && !planta()) E.vendo = null;
  if (E.sel && !objSel()) E.sel = null;
  seletor(); aplicarCamadas(); conferir(); desenhar(); listas(); painelSel(); botoes();
}
const textoDoArquivo = () => geo.jsonBonito(geo.paraArquivo(E.dados, E.leiame)) + '\n';

function agendarGravacao(ms = 700) {
  clearTimeout(G.timer);
  if (LOCAL && !G.bloqueado && !G.conflito) G.timer = setTimeout(() => gravar(), ms);
  estado();
}
async function gravar(porCima = false) {
  if (!LOCAL || G.bloqueado || G.gravando || (G.conflito && !porCima)) return;
  G.gravando = true; estado();
  const edicao = G.edicao;
  try {
    if (!porCima) {
      const agora = await lerTexto();
      if (G.noDisco !== null && agora !== G.noDisco) { G.conflito = true; avisoConflito(); return; }
    }
    const texto = textoDoArquivo();
    const r = await fetch(ROTA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: texto });
    if (!r.ok) {
      throw new Error(r.status === 403 ? 'o servidor só grava pedidos deste computador'
        : r.status === 404 ? 'o servidor não conhece a rota de gravar (reinicie o servidor do jogo)' : `HTTP ${r.status}`);
    }
    G.noDisco = texto; G.salvas++; G.conflito = false; G.erro = null; aviso(null);
    if (G.edicao === edicao) G.sujo = false;
    G.nota = `gravado às ${new Date().toLocaleTimeString('pt-BR')}`;
  } catch (e) {
    G.erro = e.message;
  } finally {
    G.gravando = false; estado();
    if (G.sujo && !G.erro && !G.conflito) agendarGravacao(300);
  }
}

// o arquivo mudou fora daqui? sem mudanças por gravar, a página o recarrega; com elas, pergunta
async function vigiarArquivo() {
  if (!LOCAL || !E.jogo || G.gravando) return;
  const salvas = G.salvas;
  let t;
  try { t = await lerTexto(); } catch { return; }
  // gravou enquanto lia? o texto lido pode ser o de antes da gravação: fica para a próxima
  if (G.gravando || G.salvas !== salvas || t === G.noDisco) return;
  let d;
  try { d = lerDados(t); } catch (e) {
    G.bloqueado = true; estado();
    aviso(`O ${ARQUIVO} está com erro (${e.message}): a página não grava por cima até ele ser consertado.`);
    return;
  }
  if (G.bloqueado) { G.bloqueado = false; aviso(null); }
  if (G.sujo) { G.conflito = true; avisoConflito(); estado(); return; }
  usarDados(d, t);
  G.nota = `recarregado do arquivo às ${new Date().toLocaleTimeString('pt-BR')}`;
  estado();
}

function avisoConflito() {
  aviso(`O ${ARQUIVO} foi mudado fora desta página (pelo agente?) e aqui há mudanças que não foram gravadas.`, [
    ['Ficar com o do arquivo (perde as daqui)', async () => {
      try { const t = await lerTexto(); usarDados(lerDados(t), t); aviso(null); estado(); } catch (e) { aviso(`Não deu para ler o arquivo: ${e.message}`); }
    }],
    ['Gravar o daqui por cima', () => { G.conflito = false; aviso(null); gravar(true); }],
  ]);
}

function aviso(texto, botoesDoAviso = []) {
  const a = $('aviso');
  if (!texto) { a.hidden = true; a.innerHTML = ''; return; }
  a.hidden = false;
  a.innerHTML = `<span>${esc(texto)}</span>`;
  for (const [nome, fn] of botoesDoAviso) {
    const b = document.createElement('button');
    b.textContent = nome; b.onclick = fn; a.append(b);
  }
}

function estado() {
  const el = $('salvo');
  let t, cls = '';
  if (!LOCAL) t = G.sujo ? 'as mudanças ficam só nesta aba (fora do localhost não grava): use Baixar JSON' : 'só leitura fora do localhost';
  else if (G.bloqueado) { t = 'não grava: o arquivo está com erro'; cls = 'erro'; }
  else if (G.conflito) { t = 'o arquivo mudou fora daqui'; cls = 'erro'; }
  else if (G.gravando) t = 'gravando…';
  else if (G.erro) { t = `não gravou: ${G.erro}`; cls = 'erro'; }
  else if (G.sujo) t = 'mudanças por gravar…';
  else { t = G.nota || 'tudo gravado'; cls = 'ok'; }
  el.textContent = t; el.className = cls;
}

// ---------- desfazer ----------

const pilha = { desfazer: [], refazer: [] };
let junta = { chave: null, t: 0 };
/** Guarde o estado ANTES de mudar. Com `chave`, mudanças seguidas da mesma coisa (digitar um nome) viram um passo só. */
function antes(chave = null) {
  const t = performance.now();
  if (chave && chave === junta.chave && t - junta.t < 2000) { junta.t = t; return; }
  pilha.desfazer.push(JSON.stringify(E.dados));
  if (pilha.desfazer.length > 300) pilha.desfazer.shift();
  pilha.refazer.length = 0;
  junta = { chave, t };
}
function voltar(de, para) {
  if (!de.length) return;
  para.push(JSON.stringify(E.dados));
  E.dados = JSON.parse(de.pop());
  junta = { chave: null, t: 0 };
  if (E.vendo && !planta()) E.vendo = null;
  if (E.sel && !objSel()) E.sel = null;
  aplicarCamadas();
  E.rascunho = null;
  mudou();
}
const desfazer = () => voltar(pilha.desfazer, pilha.refazer);
const refazer = () => voltar(pilha.refazer, pilha.desfazer);

/** Depois de mudar os dados: grava (logo), redesenha, refaz as listas e (se pedir) o painel. */
function mudou({ painel = true } = {}) {
  G.sujo = true; G.edicao++;
  agendarGravacao();
  conferir(); seletor(); desenhar(); listas(); if (painel) painelSel(); botoes();
}
function botoes() {
  $('b-desfazer').disabled = !pilha.desfazer.length;
  $('b-refazer').disabled = !pilha.refazer.length;
  $('b-gravar').disabled = !LOCAL;
}

// ---------- o mundo mudou? a página acompanha (o dono: "sempre quando atualizar o mundo, o mapa tem que atualizar junto") ----------

/** As fontes do desenho de baixo; `lido` = o texto de cada uma na última montagem. */
const FONTES = {
  mapa: { url: '../assets/mapa.json', nome: 'o mapa' },
  decor: { url: '../assets/decor.json', nome: 'a decoração' },
  logico: { url: '../js/mapa-logico.js', nome: 'as fogueiras' },
  nascimentos: { url: '../js/inimigos/nascimentos.js', nome: 'os chefes e os bichos' },
};
const lido = {};
let vigiandoMundo = false;
async function lerFontes() {
  const ks = Object.keys(FONTES);
  const ts = await Promise.all(ks.map((k) => fetch(`${FONTES[k].url}?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : null)).catch(() => null)));
  return Object.fromEntries(ks.map((k, i) => [k, ts[i]]));
}
/** Relê as fontes; se alguma mudou, remonta o desenho de baixo (a vista, a seleção e o que se edita ficam). */
async function vigiarMundo() {
  if (!LOCAL || !E.jogo || vigiandoMundo) return;
  vigiandoMundo = true;
  try {
    const novo = await lerFontes();
    const mudaram = Object.keys(FONTES).filter((k) => novo[k] !== null && novo[k] !== lido[k]);
    if (!mudaram.length) return;
    let mapa, decor;
    // um JSON pela metade (o editor gravando) fica para a próxima volta
    try { mapa = JSON.parse(novo.mapa ?? lido.mapa); decor = JSON.parse(novo.decor ?? lido.decor); } catch { return; }
    const v = Date.now();
    if (mudaram.includes('logico')) {
      const m = await import(`../js/mapa-logico.js?v=${v}`);
      Object.assign(COD, { FOGUEIRAS_DO_MAPA: m.FOGUEIRAS_DO_MAPA, lugaresDasFogueiras: m.lugaresDasFogueiras });
    }
    if (mudaram.includes('nascimentos')) {
      const m = await import(`../js/inimigos/nascimentos.js?v=${v}`);
      Object.assign(COD, { CHEFES: m.CHEFES, ESQUELETOS: m.ESQUELETOS, BICHOS: m.BICHOS });
    }
    E.jogo = montarJogo(mapa, decor);
    for (const k of mudaram) lido[k] = novo[k];
    montarChao(); montarDecor(); montarParedes();
    conferir(); desenhar(); listas();
    if (!$('selecao').contains(document.activeElement)) painelSel();
    G.nota = `o mundo mudou (${mudaram.map((k) => FONTES[k].nome).join(', ')}): redesenhado às ${new Date().toLocaleTimeString('pt-BR')}`;
    estado();
  } catch (e) {
    // um .js com erro no meio da edição: fica o desenho de antes, e a próxima volta tenta de novo
    console.warn('mapa conceitual: não deu para reler o mundo', e);
  } finally { vigiandoMundo = false; }
}

// ---------- o mapa do jogo (embaixo) ----------

function montarJogo(mapa, decor) {
  const ativo = mapa.ativo, grade = mapa.mapas?.[ativo];
  if (!Array.isArray(grade)) throw new Error(`a variante "${ativo}" não está no mapa.json`);
  const J = {
    ativo, grade, linhas: grade.length, colunas: Math.max(...grade.map((r) => r.length)),
    marcos: mapa.marcos?.[ativo] ?? {}, relevo: mapa.relevo?.[ativo], agua: mapa.agua?.[ativo] ?? [], zonas: mapa.zonas?.[ativo] ?? [],
    decor: Array.isArray(decor?.itens) ? decor.itens : [], moinhos: [],
  };
  J.ch = (l, c) => J.grade[l]?.[c];
  // as fogueiras (o lugar da tag do mapa, ou o do código), o início, os chefes
  J.fogueiras = COD.lugaresDasFogueiras(J.marcos).filter((f) => f.x >= 0 && f.z >= 0).map((f) => ({
    l: f.z / CELL, c: f.x / CELL, nome: COD.FOGUEIRAS_DO_MAPA.find((g) => g.id === f.id)?.nome ?? f.id, nasce: J.marcos.nascer === f.id,
  }));
  J.inicio = Array.isArray(J.marcos.inicio) ? J.marcos.inicio : null;
  J.chefes = [];
  for (const [id, ch] of Object.entries(COD.CHEFES)) {
    if (id === 'wyrm') {
      const ninho = ninhoDoWyrm(J);
      if (ninho) J.chefes.push({ l: ninho[0], c: ninho[1], nome: `Chefe: ${NOME_DO_CHEFE.wyrm} (o ninho)` });
      continue;
    }
    J.chefes.push({ l: ch.z / CELL, c: ch.x / CELL, nome: `Chefe: ${NOME_DO_CHEFE[id] ?? id}` });
  }
  const lugar = (n) => ({ l: n.r + ((n.dz ?? 0) * ESCALA) / CELL, c: n.c + ((n.dx ?? 0) * ESCALA) / CELL, tipo: n.tipo });
  J.esqueletos = COD.ESQUELETOS.map(lugar);
  J.bichos = COD.BICHOS.filter((b) => J.ch(b.r, b.c) === 'f').map(lugar);
  return J;
}

/** O ninho do Wyrm: a célula do terraço mais longe da escada (como o traço `territorio` o acha). */
function ninhoDoWyrm(J) {
  let escada = null;
  const terraco = [];
  J.grade.forEach((linha, l) => [...linha].forEach((ch, c) => { if (ch === 'e') escada = [l, c]; if (ch === 'a') terraco.push([l, c]); }));
  if (!escada || !terraco.length) return null;
  const d = (p) => Math.hypot(p[0] - escada[0], p[1] - escada[1]);
  return terraco.reduce((m, p) => (d(p) > d(m) ? p : m));
}

/** A altura do chão (m) em (x, z), dos pontos do relevo (bilinear, como o jogo). */
function alturas(J) {
  const r = J.relevo;
  if (!r?.pontos) return () => 0;
  const passo = r.passo ?? 2;
  const NI = Math.ceil((J.colunas * CELL) / passo) + 3, NK = Math.ceil((J.linhas * CELL) / passo) + 3;
  const g = new Float32Array(NI * NK);
  for (const [k, v] of Object.entries(r.pontos)) {
    const [i, j] = k.split(',').map(Number);
    if (i >= 0 && j >= 0 && i < NI && j < NK && Number.isFinite(v)) g[j * NI + i] = v;
  }
  const H = (i, j) => (i < 0 || j < 0 || i >= NI || j >= NK ? 0 : g[j * NI + i]);
  return (x, z) => {
    const fi = x / passo, fj = z / passo, i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j;
    return (H(i, j) * (1 - a) + H(i + 1, j) * a) * (1 - b) + (H(i, j + 1) * (1 - a) + H(i + 1, j + 1) * a) * b;
  };
}

const PX = 16;   // pixels por célula na imagem do chão
const COR_CEL = {
  '#': [52, 47, 41], '.': [150, 143, 130], ',': [140, 110, 75], c: [118, 110, 98], X: [152, 98, 82],
  f: [116, 158, 84], a: [170, 160, 140], e: [198, 184, 152],
};
const COR_DA_ZONA = { jardim: [100, 108, 60] };
let urlDoChao = null;

/** A imagem do chão: a cor de cada célula; no ar livre, o relevo (sombra e curvas de 1 m) e a água. */
function montarChao() {
  const J = E.jogo, W = J.colunas * PX, H = J.linhas * PX, m = CELL / PX;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), px = img.data;
  const alt = alturas(J);
  const h = new Float32Array(W * H), livre = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = J.ch(Math.floor(y / PX), Math.floor(x / PX)), i = y * W + x;
      if (ch === 'f') { livre[i] = 1; h[i] = alt((x + 0.5) * m - CELL / 2, (y + 0.5) * m - CELL / 2); }
    }
  }
  const luz = [-1, 1.4, -1], nl = Math.hypot(...luz);
  const plano = luz[1] / nl;
  const relevo = E.camadas.relevo;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const l = Math.floor(y / PX), c = Math.floor(x / PX), ch = J.ch(l, c), i = y * W + x, o = i * 4;
      let cor = COR_CEL[ch] ?? [190, 40, 190], f = 1;
      if (ch === 'f') {
        const zona = J.zonas.find((z) => l >= z.area[0][0] && l <= z.area[1][0] && c >= z.area[0][1] && c <= z.area[1][1]);
        if (zona && COR_DA_ZONA[zona.nome]) cor = COR_DA_ZONA[zona.nome];
        const hh = h[i];
        const viz = (j) => (livre[j] ? h[j] : hh);
        if (relevo) {
          const dx = ((x + 1 < W ? viz(i + 1) : hh) - (x > 0 ? viz(i - 1) : hh)) / (2 * m) * 2;
          const dz = ((y + 1 < H ? viz(i + W) : hh) - (y > 0 ? viz(i - W) : hh)) / (2 * m) * 2;
          const n = Math.hypot(dx, 1, dz);
          f = Math.min(1.3, Math.max(0.55, ((-dx * luz[0] + luz[1] - dz * luz[2]) / (n * nl)) / plano));
          f *= 0.94 + Math.min(hh, 10) * 0.012;
          if ((x + 1 < W && livre[i + 1] && Math.floor(h[i + 1]) !== Math.floor(hh)) || (y + 1 < H && livre[i + W] && Math.floor(h[i + W]) !== Math.floor(hh))) f *= 0.86;
        }
        const wx = (x + 0.5) * m - CELL / 2, wz = (y + 0.5) * m - CELL / 2;
        for (const a of J.agua) {
          const [x0, z0, x1, z1] = a.caixa ?? [];
          if (wx >= x0 && wx <= x1 && wz >= z0 && wz <= z1 && hh < (a.nivel ?? 0)) {
            cor = a.turva ? [84, 94, 50] : [68, 126, 176];
            f = 1 - Math.min((a.nivel ?? 0) - hh, 2) * 0.12;
            break;
          }
        }
      }
      px[o] = Math.min(255, cor[0] * f); px[o + 1] = Math.min(255, cor[1] * f); px[o + 2] = Math.min(255, cor[2] * f); px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const im = $('chao');
  im.setAttribute('x', -0.5); im.setAttribute('y', -0.5);
  im.setAttribute('width', J.colunas); im.setAttribute('height', J.linhas);
  cv.toBlob((b) => {
    if (urlDoChao) URL.revokeObjectURL(urlDoChao);
    urlDoChao = URL.createObjectURL(b);
    im.setAttribute('href', urlDoChao);
  });
}

// as peças da decoração que ajudam a ler o lugar: tamanho (células) e cor; na ordem de desenhar
const FORMAS = {
  trigo: { r: 0.06, cor: '#e0c95a' },
  piso: { r: 0.17, cor: '#cfc8b8', quadrado: true },
  trilha: { r: 0.1, cor: '#ddd3bb' },
  arbusto: { r: 0.16, cor: '#3f7a34', op: 0.75, escala: true },
  pedra: { r: 0.11, cor: '#a39e92', escala: true },
  'pedra-musgo': { r: 0.14, cor: '#56604b', escala: true },
  ruina: { r: 0.12, cor: '#8f8576', quadrado: true },
  tenda: { r: 0.2, cor: '#d8b06a', quadrado: true },
  'arvore-seca': { r: 0.2, cor: '#7a6650', op: 0.9, escala: true },
  arvore: { r: 0.3, cor: '#2f6b2c', op: 0.9, escala: true },
  'arvore-podre': { r: 0.34, cor: '#4b3d2a', op: 0.92, escala: true },
  moinho: { r: 0.42, cor: '#b0433a', quadrado: true },
};
function tipoDaPeca(nome) {
  if (/^jd-Tree/.test(nome)) return 'arvore-podre';
  if (/DeadTree|Tree_Bare/.test(nome)) return 'arvore-seca';
  if (/Tree(?!Stump)/.test(nome)) return 'arvore';
  if (/RockPath/.test(nome)) return 'trilha';
  if (/^jd-Rock/.test(nome)) return 'pedra-musgo';
  if (/Rock|rubble/.test(nome)) return 'pedra';
  if (/Bush/.test(nome)) return 'arbusto';
  if (/^gi-Wheat/.test(nome)) return 'trigo';
  if (/^building_windmill/.test(nome)) return 'moinho';   // a gi-WindmillDaisy02 é uma FLOR (margarida), não moinho
  if (/^tent/.test(nome)) return 'tenda';
  if (/^(floor_tile|floor_dirt)/.test(nome)) return 'piso';
  if (/^(wall|pillar|column|barrier)/.test(nome)) return 'ruina';
  return null;
}
const circulo = (c, l, r) => `M${fmt(c - r)} ${fmt(l)}a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(2 * r)} 0a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-2 * r)} 0`;

/** A decoração do ar livre (a de dentro da masmorra são paredes e pisos: ficam de fora). */
function montarDecor() {
  const J = E.jogo, caminhos = {};
  for (const d of J.decor) {
    if (!d?.prop || !Array.isArray(d.cel)) continue;
    const ch = J.ch(d.cel[0], d.cel[1]);
    if (ch !== 'f' && ch !== 'a' && ch !== 'e') continue;
    const tipo = tipoDaPeca(d.prop);
    if (!tipo) continue;
    const off = Array.isArray(d.off) ? d.off : [0, 0];
    const c = d.cel[1] + ((off[0] ?? 0) * ESCALA) / CELL, l = d.cel[0] + ((off[1] ?? 0) * ESCALA) / CELL;
    const f = FORMAS[tipo], r = f.r * (f.escala ? Math.min(Math.max(d.escala ?? 1, 0.5), 2.2) : 1);
    (caminhos[tipo] ??= []).push(f.quadrado ? `M${fmt(c - r)} ${fmt(l - r)}h${fmt(2 * r)}v${fmt(2 * r)}h${fmt(-2 * r)}z` : circulo(c, l, r));
    if (tipo === 'moinho') J.moinhos.push([l, c]);
  }
  $('decor').innerHTML = Object.keys(FORMAS).filter((t) => caminhos[t])
    .map((t) => `<path d="${caminhos[t].join('')}" fill="${FORMAS[t].cor}" fill-opacity="${FORMAS[t].op ?? 1}"/>`).join('');
}

/** As paredes: a borda entre o aberto e a rocha, e entre o terraço e o chão (menos na escada). */
function montarParedes() {
  const J = E.jogo;
  const aberto = (ch) => ch !== undefined && ch !== '#';
  const parede = (a, b) => !aberto(a) || !aberto(b) || (a !== 'e' && b !== 'e' && (a === 'a') !== (b === 'a'));
  let d = '';
  for (let l = 0; l < J.linhas; l++) {
    for (let c = 0; c < J.colunas; c++) {
      const ch = J.ch(l, c);
      if (!aberto(ch)) continue;
      if (parede(ch, J.ch(l - 1, c))) d += `M${c - 0.5} ${l - 0.5}h1`;
      if (parede(ch, J.ch(l + 1, c))) d += `M${c - 0.5} ${l + 0.5}h1`;
      if (parede(ch, J.ch(l, c - 1))) d += `M${c - 0.5} ${l - 0.5}v1`;
      if (parede(ch, J.ch(l, c + 1))) d += `M${c + 0.5} ${l - 0.5}v1`;
    }
  }
  $('paredes').setAttribute('d', d);
}

/** A grade das células, bem além do mapa de hoje (o mundo planejado cresce para os lados). */
function montarGrade() {
  const L0 = -100, L1 = 260, C0 = -100, C1 = 400;
  let fina = '', grossa = '';
  for (let c = C0; c <= C1; c++) { const s = `M${c - 0.5} ${L0 - 0.5}V${L1 + 0.5}`; if (c % 10 === 0) grossa += s; else fina += s; }
  for (let l = L0; l <= L1; l++) { const s = `M${C0 - 0.5} ${l - 0.5}H${C1 + 0.5}`; if (l % 10 === 0) grossa += s; else fina += s; }
  $('grade').innerHTML = `<path class="fina" d="${fina}"/><path class="grossa" d="${grossa}"/>`;
}

function aplicarCamadas() {
  const base = comBase();
  $('chao').style.display = base ? '' : 'none';
  $('paredes').style.display = base ? '' : 'none';
  $('decor').style.display = base && E.camadas.decor ? '' : 'none';
  $('grade').style.display = E.camadas.grade ? '' : 'none';
}

// ---------- a vista ----------

function aplicarVista() {
  const { c, l, k } = E.vista;
  mundo.setAttribute('transform', `scale(${k}) translate(${-c} ${-l})`);
  svg.classList.toggle('longe', k < 6);
  reguas(); escala();
}
let pedido = 0;
function agendarDesenho() {
  if (pedido) return;
  pedido = requestAnimationFrame(() => { pedido = 0; desenhar(); });
}
function daTela(ev) {
  const r = svg.getBoundingClientRect();
  return [(ev.clientY - r.top) / E.vista.k + E.vista.l, (ev.clientX - r.left) / E.vista.k + E.vista.c];
}
const encaixe = (p, livre) => (livre ? [r2(p[0]), r2(p[1])] : [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2]);
const distTela = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * E.vista.k;

function zoomEm(p, k, sx, sy) {
  const r = svg.getBoundingClientRect();
  k = Math.min(160, Math.max(1.5, k));
  E.vista.k = k;
  E.vista.c = p[1] - (sx - r.left) / k;
  E.vista.l = p[0] - (sy - r.top) / k;
  aplicarVista(); agendarDesenho();
}
function zoomCentro(f) {
  const r = svg.getBoundingClientRect(), sx = r.left + r.width / 2, sy = r.top + r.height / 2;
  zoomEm([(sy - r.top) / E.vista.k + E.vista.l, (sx - r.left) / E.vista.k + E.vista.c], E.vista.k * f, sx, sy);
}
function verCaixa([l0, c0, l1, c1], margem = 40, aproximar = true) {
  const r = svg.getBoundingClientRect();
  let k = Math.min((r.width - 2 * margem) / Math.max(c1 - c0, 0.01), (r.height - 2 * margem) / Math.max(l1 - l0, 0.01));
  k = Math.min(160, Math.max(1.5, aproximar ? k : Math.min(k, E.vista.k)));
  E.vista.k = k;
  E.vista.c = (c0 + c1) / 2 - r.width / 2 / k;
  E.vista.l = (l0 + l1) / 2 - r.height / 2 / k;
  aplicarVista(); desenhar();
}
function enquadrar() {
  const J = E.jogo, d = D(), todos = comBase() || !d.areas.length ? [[-0.5, -0.5], [J.linhas - 0.5, J.colunas - 0.5]] : [];
  for (const a of d.areas) todos.push(...a.pontos);
  for (const l of d.ligacoes) todos.push(...l.pontos);
  for (const m of d.marcas) todos.push(m.em);
  verCaixa(geo.caixa(todos), 30);
}
function centrar(o) {
  if (o) verCaixa(geo.caixa(o.em ? [o.em] : o.pontos), 60, false);
}

function reguas() {
  const r = svg.getBoundingClientRect(), { c, l, k } = E.vista;
  const passo = [1, 2, 5, 10, 20, 50, 100].find((p) => p * k >= 30) ?? 200;
  let s = '';
  for (let x = Math.ceil(c / passo) * passo; x <= c + r.width / k; x += passo) s += `<span style="left:${((x - c) * k).toFixed(1)}px">${x}</span>`;
  $('regua-topo').innerHTML = s;
  s = '';
  for (let y = Math.ceil(l / passo) * passo; y <= l + r.height / k; y += passo) s += `<span style="top:${((y - l) * k).toFixed(1)}px">${y}</span>`;
  $('regua-lado').innerHTML = s;
}
function escala() {
  const k = E.vista.k, m = [6, 12, 30, 60, 120, 300, 600, 1200].find((v) => (v / CELL) * k >= 70) ?? 1200;
  const el = $('escala');
  el.querySelector('i').style.width = `${(m / CELL) * k}px`;
  el.lastElementChild.textContent = `${m} m (${m / CELL} ${m === CELL ? 'célula' : 'células'})`;
}
function mostrarCursor(p) {
  const l = Math.round(p[0]), c = Math.round(p[1]), ch = E.jogo.ch(l, c), a = geo.areaEm(p, D().areas);
  $('cursor').textContent = `linha ${l} · coluna ${c} — x ${Math.round(p[1] * CELL)} m, z ${Math.round(p[0] * CELL)} m — `
    + `${ch === undefined ? 'fora do mapa de hoje' : NOMES_CEL[ch] ?? ch}${a ? ` — área ${a.n}${a.nome ? ' ' + a.nome : ''}${a.terreno ? ` (${geo.TERRENOS[a.terreno].nome})` : ''}` : ''}${planta() ? ` — planta "${planta().nome}"` : ''}`;
}

// ---------- as camadas do dono (em cima) ----------

function objSel() {
  const s = E.sel;
  if (!s) return null;
  const d = D();
  if (s.tipo === 'area') return d.areas.find((a) => a.n === s.id) ?? null;
  if (s.tipo === 'lig') return d.ligacoes.find((l) => l.id === s.id) ?? null;
  return d.marcas.find((m) => m.id === s.id) ?? null;
}
function selecionar(tipo, id) {
  E.sel = tipo ? { tipo, id } : null;
  desenhar(); listas(); painelSel();
}

function meioDaLinha(p) {
  let total = 0;
  for (let i = 1; i < p.length; i++) total += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  let falta = total / 2;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d >= falta && d > 0) { const t = falta / d; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; }
    falta -= d;
  }
  return p[0];
}
/** A ponta da seta em b, vindo de a. */
function seta(a, b, cor, u) {
  const dl = b[0] - a[0], dc = b[1] - a[1], d = Math.hypot(dl, dc) || 1, ul = dl / d, uc = dc / d;
  const L = u(13), W = u(6.5), bl = b[0] - ul * L, bc = b[1] - uc * L;
  return `<polygon points="${pts([b, [bl + uc * W, bc - ul * W], [bl - uc * W, bc + ul * W]])}" fill="${cor}" stroke="#2a2416" stroke-width="${fmt(u(1.5))}" stroke-linejoin="round" pointer-events="none"/>`;
}
function etiqueta(p, texto, u, sel) {
  const fs = u(10.5), w = (texto.length * 0.62 + 1) * fs, h = fs * 1.6;
  return `<g class="etiq" transform="translate(${fmt(p[1])} ${fmt(p[0])})"><rect x="${fmt(-w / 2)}" y="${fmt(-h / 2)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(h / 2)}" fill="${sel ? '#ffd54a' : '#2a2416'}"/>`
    + `<text font-size="${fmt(fs)}" fill="${sel ? '#2a2416' : '#f3e3a0'}">${esc(texto)}</text></g>`;
}
function nomeDoPonto(l, c, texto, cor, u) {
  return `<text x="${fmt(c + u(9))}" y="${fmt(l)}" font-size="${fmt(u(10.5))}" fill="${cor}" class="halo" stroke="rgba(0,0,0,.8)" stroke-width="${fmt(u(3))}">${esc(texto)}</text>`;
}

function pontosDoJogo(u) {
  const J = E.jogo;
  let s = '';
  for (const f of J.fogueiras) {
    s += `<circle cx="${fmt(f.c)}" cy="${fmt(f.l)}" r="${fmt(u(5.5))}" fill="#ff9a2e" stroke="#3a1a00" stroke-width="${fmt(u(1.5))}"/>`
      + nomeDoPonto(f.l, f.c, `Fogueira: ${f.nome}${f.nasce ? ' (nasce no Mundo online)' : ''}`, '#ffd9a8', u);
  }
  if (J.inicio) {
    const [l, c] = J.inicio, R = u(7), r = u(3);
    const estrela = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R; return [l + Math.sin(a) * q, c + Math.cos(a) * q]; });
    s += `<polygon points="${pts(estrela)}" fill="#fff4c2" stroke="#3a2a00" stroke-width="${fmt(u(1.2))}"/>` + nomeDoPonto(l, c, 'Início da Jornada', '#fff4c2', u);
  }
  for (const ch of J.chefes) {
    const R = u(6.5);
    s += `<polygon points="${pts([[ch.l - R, ch.c], [ch.l, ch.c + R], [ch.l + R, ch.c], [ch.l, ch.c - R]])}" fill="#d9412f" stroke="#2a0700" stroke-width="${fmt(u(1.5))}"/>`
      + nomeDoPonto(ch.l, ch.c, ch.nome, '#ffb8ad', u);
  }
  for (const [l, c] of J.moinhos) s += nomeDoPonto(l, c, 'Moinho', '#f3e2d2', u);
  return `<g class="poi">${s}</g>`;
}
function bichosDoJogo(u) {
  const J = E.jogo, R = u(3.2), w = fmt(u(1));
  let s = '';
  for (const e of J.esqueletos) s += `<circle cx="${fmt(e.c)}" cy="${fmt(e.l)}" r="${fmt(R)}" fill="#ece7da" stroke="#333" stroke-width="${w}"/>`;
  for (const b of J.bichos) s += `<circle cx="${fmt(b.c)}" cy="${fmt(b.l)}" r="${fmt(R)}" fill="${b.tipo === 'lobo' ? '#e0483e' : '#c9a06a'}" stroke="#333" stroke-width="${w}"/>`;
  return `<g class="poi">${s}</g>`;
}

function alcas(u) {
  const o = objSel();
  if (!o?.pontos) return '';
  const p = o.pontos, n = p.length, fechado = E.sel.tipo === 'area', S = u(9);
  let s = '';
  for (let i = 0; i < (fechado ? n : n - 1); i++) {
    const a = p[i], b = p[(i + 1) % n];
    s += `<circle class="alca meio" data-h="m:${i}" cx="${fmt((a[1] + b[1]) / 2)}" cy="${fmt((a[0] + b[0]) / 2)}" r="${fmt(u(4.5))}" stroke-width="${fmt(u(1))}"/>`;
  }
  for (let i = 0; i < n; i++) s += `<rect class="alca" data-h="v:${i}" x="${fmt(p[i][1] - S / 2)}" y="${fmt(p[i][0] - S / 2)}" width="${fmt(S)}" height="${fmt(S)}" stroke-width="${fmt(u(1.2))}"/>`;
  return s;
}

function rascunhoSvg(u) {
  let s = '';
  const tr = `stroke="#fff" stroke-width="${fmt(u(2))}" stroke-dasharray="${fmt(u(6))} ${fmt(u(4))}"`;
  if (E.previa) {
    const [[l0, c0], [l1, c1]] = E.previa;
    s += `<rect x="${fmt(Math.min(c0, c1))}" y="${fmt(Math.min(l0, l1))}" width="${fmt(Math.abs(c1 - c0))}" height="${fmt(Math.abs(l1 - l0))}" fill="rgba(255,255,255,.15)" ${tr}/>`;
  }
  const r = E.rascunho;
  if (r) {
    const p = E.mouse ? [...r.pontos, E.mouse] : r.pontos;
    if (r.tipo === 'area' && p.length >= 3) s += `<polygon points="${pts(p)}" fill="rgba(255,255,255,.14)"/>`;
    s += `<polyline points="${pts(p)}" fill="none" ${tr}/>`;
    r.pontos.forEach(([l, c], i) => {
      s += `<circle cx="${fmt(c)}" cy="${fmt(l)}" r="${fmt(u(i === 0 && r.tipo === 'area' ? 6 : 3.5))}" fill="#fff" stroke="#111" stroke-width="${fmt(u(1))}"/>`;
    });
  }
  return s ? `<g pointer-events="none">${s}</g>` : '';
}

function desenhar() {
  if (!E.jogo) return;
  const k = E.vista.k, u = (n) => n / k, sel = E.sel;
  const d = D(), pl = planta();
  let fundo = '', ligs = '', rot = '', topo = '';
  if (E.camadas.areas) {
    const areas = [...d.areas].sort((a, b) => geo.tamanho(b.pontos) - geo.tamanho(a.pontos));
    for (const a of areas) {
      const s = sel?.tipo === 'area' && sel.id === a.n;
      const traco = a.estado === 'planejada' ? ` stroke-dasharray="${fmt(u(8))} ${fmt(u(5))}"` : '';
      const t = geo.TERRENOS[a.terreno], p = pts(a.pontos);
      if (t) {
        // com terreno, a área se pinta como num mapa (a cor do terreno e o desenho dele por cima)
        fundo += `<g class="area terreno${s ? ' sel' : ''}" data-obj="area:${a.n}"><polygon points="${p}" fill="${t.cor}" style="fill-opacity:${s ? 1 : 0.9}" stroke="${s ? '#fff' : 'rgba(25,20,12,.55)'}" stroke-width="${fmt(u(s ? 3 : 1.2))}" stroke-linejoin="round"${traco}/>`
          + (PADROES.has(a.terreno) ? `<polygon points="${p}" fill="url(#p-${a.terreno})" style="fill-opacity:1" pointer-events="none"/>` : '') + '</g>';
      } else {
        fundo += `<g class="area ${a.estado}${s ? ' sel' : ''}" data-obj="area:${a.n}"><polygon points="${p}" fill="${a.cor}" stroke="${s ? '#fff' : a.cor}" stroke-width="${fmt(u(s ? 3 : 2))}" stroke-linejoin="round"${traco}/></g>`;
      }
      const [l, c] = geo.pontoDoRotulo(a.pontos), R = u(11);
      rot += `<g class="rotulo" data-obj="area:${a.n}" transform="translate(${fmt(c)} ${fmt(l)})">`
        + `<circle r="${fmt(R)}" fill="${a.cor}" stroke="${s ? '#ffd54a' : '#fff'}" stroke-width="${fmt(u(s ? 3 : 1.5))}"/>`
        + `<text fill="#fff" font-size="${fmt(u(a.n > 99 ? 9.5 : 12))}">${a.n}</text>`
        + (a.nome && k >= 4 ? `<text y="${fmt(R + u(9))}" font-size="${fmt(u(11))}" fill="#fff" class="halo" stroke="rgba(0,0,0,.78)" stroke-width="${fmt(u(3))}">${esc(a.nome)}</text>` : '')
        + '</g>';
    }
  }
  if (!pl && E.camadas.soltas && E.conferencia?.soltas.length) {
    let d = '';
    for (const g of E.conferencia.soltas) for (const [l, c] of g.celulas) d += `M${c - 0.5} ${l - 0.5}h1v1h-1z`;
    fundo += `<path d="${d}" fill="#ff2d20" fill-opacity=".42" stroke="#ff2d20" stroke-width="${fmt(u(1))}" pointer-events="none"/>`;
  }
  if (E.camadas.ligacoes) {
    for (const lg of d.ligacoes) {
      const s = sel?.tipo === 'lig' && sel.id === lg.id, p = pts(lg.pontos), n = lg.pontos.length, cor = s ? '#ffd54a' : '#f3e3a0';
      ligs += `<g class="lig" data-obj="lig:${lg.id}">`
        + `<polyline points="${p}" fill="none" stroke="transparent" stroke-width="${fmt(u(14))}" pointer-events="stroke"/>`
        + `<polyline points="${p}" fill="none" stroke="#2a2416" stroke-width="${fmt(u(s ? 6.5 : 5))}" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>`
        + `<polyline points="${p}" fill="none" stroke="${cor}" stroke-width="${fmt(u(s ? 3.5 : 2.5))}" stroke-linejoin="round" stroke-linecap="round" pointer-events="none"/>`
        + seta(lg.pontos[n - 2], lg.pontos[n - 1], cor, u) + (lg.sentido === 'duplo' ? seta(lg.pontos[1], lg.pontos[0], cor, u) : '')
        + etiqueta(meioDaLinha(lg.pontos), lg.id, u, s) + '</g>';
    }
  }
  if (E.camadas.pontos && comBase()) topo += pontosDoJogo(u);
  if (E.camadas.bichos && comBase()) topo += bichosDoJogo(u);
  if (E.camadas.marcas) {
    for (const m of d.marcas) {
      const s = sel?.tipo === 'marca' && sel.id === m.id, [l, c] = m.em, R = u(10);
      topo += `<g class="marca" data-obj="marca:${m.id}" transform="translate(${fmt(c)} ${fmt(l)})">`
        + `<circle r="${fmt(R)}" fill="#c8443c" stroke="${s ? '#ffd54a' : '#fff'}" stroke-width="${fmt(u(s ? 3 : 1.5))}"/>`
        + `<text font-size="${fmt(u(m.id.length > 1 ? 9 : 11.5))}" fill="#fff">${m.id}</text>`
        + (m.texto ? `<text x="${fmt(R + u(4))}" font-size="${fmt(u(11))}" fill="#fff" class="halo" stroke="rgba(0,0,0,.8)" stroke-width="${fmt(u(3))}" style="text-anchor:start;font-weight:600">${esc(resumo(m.texto, 40))}</text>` : '')
        + '</g>';
    }
  }
  camadasG.innerHTML = fundo + ligs + rot + topo + alcas(u) + rascunhoSvg(u);
}

// ---------- o painel ----------

const fraseDoLado = (lado) => (lado === 'meio' ? 'pelo meio' : `pelo lado ${lado}`);
function fraseCurta(l) {
  const [ld, lp] = geo.ladosDaLigacao(l, D().areas);
  return `${l.de ?? '?'}${ld ? ` (${ld})` : ''} ${l.sentido === 'ida' ? '→' : '↔'} ${l.para ?? '?'}${lp ? ` (${lp})` : ''}${l.texto ? ` — ${l.texto}` : ''}`;
}

function listas() {
  const s = E.sel, d = D();
  const marca = (tipo, id) => (s?.tipo === tipo && s.id === id ? ' class="sel"' : '');
  $('lista-areas').innerHTML = [...d.areas].sort((a, b) => a.n - b.n).map((a) => `<li data-ir="area:${a.n}"${marca('area', a.n)}>`
    + `<span class="bola" style="background:${a.cor}">${a.n}</span><span>${esc(a.nome || 'sem nome')}${a.estado === 'planejada' ? ' <em>planejada</em>' : ''}</span></li>`).join('')
    || '<li class="vazia">nenhuma: desenhe com a ferramenta Área</li>';
  $('lista-ligacoes').innerHTML = d.ligacoes.map((l) => `<li data-ir="lig:${l.id}"${marca('lig', l.id)}><span class="bola lig">${l.id}</span><span>${esc(fraseCurta(l))}</span></li>`).join('')
    || '<li class="vazia">nenhuma</li>';
  $('lista-marcas').innerHTML = d.marcas.map((m) => `<li data-ir="marca:${m.id}"${marca('marca', m.id)}><span class="bola marca">${m.id}</span><span>${esc(resumo(m.texto, 70) || 'sem texto')}</span></li>`).join('')
    || '<li class="vazia">nenhuma</li>';
  if (document.activeElement !== $('notas')) $('notas').value = d.notas;
  $('t-notas').textContent = planta() ? 'Notas da planta' : 'Notas gerais';
  listaDaConferencia(); legenda();
}

/** A legenda dos terrenos que a camada usa (as cores e quantas áreas). */
function legenda() {
  const usados = new Map();
  for (const a of D().areas) if (a.terreno) usados.set(a.terreno, (usados.get(a.terreno) ?? 0) + 1);
  $('t-legenda').hidden = !usados.size;
  $('legenda').innerHTML = Object.entries(geo.TERRENOS).filter(([k]) => usados.has(k))
    .map(([k, t]) => `<li class="leg"><span class="amostra" style="background:${t.cor}"></span><span>${esc(t.nome)} <em>${usados.get(k)}</em></span></li>`).join('');
}

/** O mundo × as áreas: refeita a cada mudança dos dados e a cada mudança do mundo. */
function conferir() {
  E.conferencia = E.jogo ? geo.conferirMundo(E.jogo.grade, E.dados) : null;
}
function listaDaConferencia() {
  const el = $('lista-conferencia');
  if (!el) return;
  if (planta()) { el.innerHTML = '<li class="vazia">Numa planta não se confere: ela é ideia. A conferência é a do Mapa atual.</li>'; return; }
  if (!E.conferencia) { el.innerHTML = ''; return; }
  const frases = geo.frasesDaConferencia(E.conferencia, E.dados.areas);
  el.innerHTML = frases.map((f) => `<li class="conf-aviso" ${f.caixa ? `data-caixa="${f.caixa.join(',')}"` : `data-ir="area:${f.n}"`}><span class="bola conf">!</span><span>${esc(f.texto)}</span></li>`).join('')
    || '<li class="conf-ok">✔ batem: todo chão do jogo está numa área ou numa ligação.</li>';
}

function painelSel() {
  const box = $('selecao'), o = objSel(), J = E.jogo, d = D(), pl = planta();
  if (!o && pl) {
    box.innerHTML = `<h3>Planta</h3>`
      + `<label>Nome<input data-planta="nome" value="${esc(pl.nome)}"></label>`
      + `<label class="marcar"><input type="checkbox" data-planta="base"${pl.base ? ' checked' : ''}> desenhar o mapa do jogo por baixo</label>`
      + `<p class="info">${d.areas.length} áreas, ${d.ligacoes.length} ligações, ${d.marcas.length} marcas. Uma planta é uma IDEIA de mundo: as áreas e os números são só dela, e o jogo não muda. Dê um terreno a cada área (no painel dela) e ela se pinta como num mapa.</p>`
      + '<div class="botoes"><button data-acao="duplicar-planta">Duplicar a planta</button><button data-acao="apagar-planta">Apagar a planta</button></div>';
    return;
  }
  if (!o) {
    box.innerHTML = '<p class="dica">Clique numa área, numa ligação ou numa marca para editar. Para criar, use <b>Área</b> (A), <b>Ligação</b> (L) ou <b>Marca</b> (M), no alto.</p>'
      + (J ? `<p class="info">O mapa de hoje: ${J.colunas} × ${J.linhas} células (${J.colunas * CELL} × ${J.linhas * CELL} m). O norte é para cima.</p>` : '');
    return;
  }
  const areasOrd = [...d.areas].sort((a, b) => a.n - b.n);
  if (E.sel.tipo === 'area') {
    const b = geo.caixa(o.pontos);
    const ligs = d.ligacoes.filter((l) => l.de === o.n || l.para === o.n).map((l) => {
      const [ld, lp] = geo.ladosDaLigacao(l, d.areas), sai = l.de === o.n, outra = sai ? l.para : l.de, lado = sai ? ld : lp;
      return `${l.id}: ${l.sentido === 'ida' ? (sai ? 'vai para' : 'vem de') : 'liga com'} a área ${outra ?? '?'}${lado ? `, ${fraseDoLado(lado)} desta` : ''}`;
    });
    box.innerHTML = `<h3>Área <input type="number" min="1" step="1" data-campo="n" value="${o.n}" title="O número da área. Um número que já existe troca as duas."></h3>`
      + `<label>Nome<input data-campo="nome" value="${esc(o.nome)}" placeholder="ex.: Vila do Porto"></label>`
      + `<label>Estado<select data-campo="estado"><option value="existe"${o.estado === 'existe' ? ' selected' : ''}>já existe no jogo</option><option value="planejada"${o.estado === 'planejada' ? ' selected' : ''}>planejada</option></select></label>`
      + `<label>Terreno<select data-campo="terreno"><option value="">(nenhum: só o contorno, o chão de baixo aparece)</option>${Object.entries(geo.TERRENOS).map(([k, t]) => `<option value="${k}"${o.terreno === k ? ' selected' : ''}>${esc(t.nome)}</option>`).join('')}</select></label>`
      + `<label>Cor <input type="color" data-campo="cor" value="${o.cor}"></label>`
      + `<label>Notas<textarea data-campo="notas" rows="6" placeholder="O que tem aqui, quem mora, o que o jogador faz…">${esc(o.notas)}</textarea></label>`
      + `<p class="info">Linhas ${Math.ceil(b[0])} a ${Math.floor(b[2])}, colunas ${Math.ceil(b[1])} a ${Math.floor(b[3])} · cerca de ${Math.round((b[3] - b[1]) * CELL)} × ${Math.round((b[2] - b[0]) * CELL)} m · ${o.pontos.length} cantos</p>`
      + (ligs.length ? `<p class="info">${ligs.map(esc).join('<br>')}</p>` : '')
      + '<div class="botoes"><button data-acao="centrar">Centrar</button><button data-acao="apagar">Apagar a área</button></div>';
  } else if (E.sel.tipo === 'lig') {
    const [ld, lp] = geo.ladosDaLigacao(o, d.areas);
    const opcoes = (v) => '<option value="">(nenhuma)</option>' + areasOrd.map((a) => `<option value="${a.n}"${a.n === v ? ' selected' : ''}>${a.n} · ${esc(a.nome || 'sem nome')}</option>`).join('');
    const frase = `${o.de ? `Sai da área ${o.de} ${fraseDoLado(ld)}` : 'Começa fora de qualquer área'} e ${o.para ? `chega à área ${o.para} ${fraseDoLado(lp)}` : 'termina fora de qualquer área'}${o.sentido === 'ida' ? ' (só nesse sentido)' : ' (nos dois sentidos)'}.`;
    box.innerHTML = `<h3>Ligação ${o.id}</h3>`
      + `<label>De<select data-campo="de">${opcoes(o.de)}</select></label>`
      + `<label>Para<select data-campo="para">${opcoes(o.para)}</select></label>`
      + `<label>Sentido<select data-campo="sentido"><option value="duplo"${o.sentido === 'duplo' ? ' selected' : ''}>nos dois sentidos (↔)</option><option value="ida"${o.sentido === 'ida' ? ' selected' : ''}>só de → para</option></select></label>`
      + `<label>Texto<input data-campo="texto" value="${esc(o.texto)}" placeholder="ex.: a ponte, a trilha da serra"></label>`
      + `<p class="info">${esc(frase)}</p>`
      + '<div class="botoes"><button data-acao="inverter">Inverter</button><button data-acao="centrar">Centrar</button><button data-acao="apagar">Apagar</button></div>';
  } else {
    const a = geo.areaEm(o.em, d.areas);
    box.innerHTML = `<h3>Marca ${o.id}</h3>`
      + `<label>Texto<textarea data-campo="texto" rows="4" placeholder="O que é este ponto?">${esc(o.texto)}</textarea></label>`
      + `<p class="info">Linha ${o.em[0]} · coluna ${o.em[1]} (x ${Math.round(o.em[1] * CELL)} m, z ${Math.round(o.em[0] * CELL)} m)${a ? ` — dentro da área ${a.n}${a.nome ? ` (${esc(a.nome)})` : ''}` : ''}</p>`
      + '<div class="botoes"><button data-acao="centrar">Centrar</button><button data-acao="apagar">Apagar</button></div>';
  }
}

function renumerar(a, novo) {
  if (!Number.isInteger(novo) || novo < 1 || novo === a.n) { painelSel(); return; }
  antes();
  const velho = a.n, d = D(), outra = d.areas.find((x) => x.n === novo);
  if (outra) outra.n = velho;
  for (const l of d.ligacoes) {
    for (const k of ['de', 'para']) {
      if (outra && l[k] === novo) l[k] = velho;
      else if (l[k] === velho) l[k] = novo;
    }
  }
  a.n = novo; E.sel.id = novo;
  mudou();
}

function apagarSel() {
  const o = objSel();
  if (!o) return;
  antes();
  const d = D();
  if (E.sel.tipo === 'area') {
    d.areas = d.areas.filter((a) => a !== o);
    for (const l of d.ligacoes) { if (l.de === o.n) l.de = null; if (l.para === o.n) l.para = null; }
  } else if (E.sel.tipo === 'lig') d.ligacoes = d.ligacoes.filter((l) => l !== o);
  else d.marcas = d.marcas.filter((m) => m !== o);
  E.sel = null;
  mudou();
}
function apagarCanto(i) {
  const o = objSel();
  if (!o?.pontos || o.pontos.length <= (E.sel.tipo === 'area' ? 3 : 2)) return;
  antes();
  o.pontos.splice(i, 1);
  mudou({ painel: false });
}

// ---------- as plantas ----------

/** O seletor do alto: o mapa atual ou uma das plantas. */
function seletor() {
  const el = $('vendo');
  el.innerHTML = '<option value="">Mapa atual (o jogo)</option>'
    + E.dados.plantas.map((p) => `<option value="${esc(p.id)}">Planta: ${esc(p.nome)}</option>`).join('');
  el.value = E.vendo ?? '';
}
/** Passa a ver (e a editar) o mapa atual (id vazio) ou uma planta. */
function ver(id) {
  E.vendo = id || null;
  try { localStorage.setItem('mapa-conceito:vendo', E.vendo ?? ''); } catch { /* sem espaço */ }
  E.sel = null; E.rascunho = null; E.previa = null;
  seletor(); aplicarCamadas(); desenhar(); listas(); painelSel();
  if (E.jogo) enquadrar();
}
/** Uma planta nova, COPIANDO o que está na tela (o mapa atual ou a planta vista): é o jeito de começar a mexer. */
function novaPlanta() {
  antes();
  const de = D(), pl = planta(), usados = new Set(E.dados.plantas.map((p) => p.id));
  const nome = pl ? `${pl.nome} (cópia)` : `Planta ${E.dados.plantas.length + 1}`;
  const copia = JSON.parse(JSON.stringify({ areas: de.areas, ligacoes: de.ligacoes, marcas: de.marcas }));
  const nova = { id: geo.idDaPlanta(nome, usados), nome, base: pl ? pl.base : true, notas: pl ? pl.notas : '', ...copia };
  E.dados.plantas.push(nova);
  ver(nova.id);
  mudou();
  $('selecao').querySelector('[data-planta="nome"]')?.select?.();
}

// ---------- criar ----------

function ferramenta(nome) {
  if (nome !== E.ferramenta) { E.rascunho = null; E.previa = null; }
  E.ferramenta = nome;
  for (const f of ['mover', 'area', 'ligacao', 'marca']) svg.classList.toggle(`ferr-${f}`, f === nome);
  for (const b of document.querySelectorAll('[data-ferramenta]')) b.classList.toggle('ativa', b.dataset.ferramenta === nome);
  desenhar();
}
function adicionarAoRascunho(q) {
  const r = E.rascunho, p = r.pontos, ult = p[p.length - 1];
  // clicar no 1º ponto (área) ou de novo no último termina o desenho
  if (r.tipo === 'area' && p.length >= 3 && distTela(q, p[0]) < 10) { terminarRascunho(); return; }
  if (distTela(q, ult) < 6) { if (p.length >= (r.tipo === 'area' ? 3 : 2)) terminarRascunho(); return; }
  p.push(q);
  desenhar();
}
function terminarRascunho() {
  const r = E.rascunho;
  if (!r) return;
  E.rascunho = null;
  const p = r.pontos.filter((q, i, a) => i === 0 || distTela(q, a[i - 1]) >= 1);
  if (r.tipo === 'area' && p.length >= 3 && geo.tamanho(p) > 0.01) criarArea(p);
  else if (r.tipo === 'ligacao' && p.length >= 2) criarLigacao(p);
  else desenhar();
}
function criarArea(pontos) {
  antes();
  const n = geo.proximoNumero(D().areas);
  D().areas.push({ n, nome: '', estado: 'planejada', terreno: '', cor: CORES_NOVAS[(n - 1) % CORES_NOVAS.length], pontos, notas: '' });
  E.sel = { tipo: 'area', id: n };
  ferramenta('mover'); mudou();
  $('selecao').querySelector('[data-campo="nome"]')?.focus();
}
function criarLigacao(pontos) {
  antes();
  const d = D(), de = geo.areaEm(pontos[0], d.areas)?.n ?? null, para = geo.areaEm(pontos[pontos.length - 1], d.areas)?.n ?? null;
  const lig = { id: geo.proximaLigacao(d.ligacoes), de, para, sentido: 'duplo', pontos, texto: '' };
  d.ligacoes.push(lig);
  E.sel = { tipo: 'lig', id: lig.id };
  ferramenta('mover'); mudou();
  $('selecao').querySelector('[data-campo="texto"]')?.focus();
}
function criarMarca(q) {
  antes();
  const m = { id: geo.proximaLetra(D().marcas), em: q, texto: '' };
  D().marcas.push(m);
  E.sel = { tipo: 'marca', id: m.id };
  ferramenta('mover'); mudou();
  $('selecao').querySelector('[data-campo="texto"]')?.focus();
}

// ---------- o mouse e o teclado ----------

let arraste = null, espaco = false;
function comecarPan(ev) {
  arraste = { tipo: 'pan', x: ev.clientX, y: ev.clientY, c: E.vista.c, l: E.vista.l };
  svg.classList.add('arrastando');
}

svg.addEventListener('pointerdown', (ev) => {
  if (!E.jogo) return;
  const p = daTela(ev), q = encaixe(p, ev.shiftKey);
  const alvoH = ev.target.closest?.('[data-h]'), alvoO = ev.target.closest?.('[data-obj]');
  // o botão direito num canto apaga o canto
  if (ev.button === 2 && alvoH?.dataset.h.startsWith('v:') && E.ferramenta === 'mover') { apagarCanto(Number(alvoH.dataset.h.slice(2))); return; }
  svg.setPointerCapture(ev.pointerId);
  if (ev.button === 1 || ev.button === 2 || espaco) { comecarPan(ev); return; }
  if (ev.button !== 0) return;
  if (E.ferramenta === 'mover') {
    if (alvoH && objSel()) {
      const [t, i] = alvoH.dataset.h.split(':');
      let idx = Number(i);
      if (t === 'm') { antes(); idx += 1; objSel().pontos.splice(idx, 0, q); desenhar(); }
      arraste = { tipo: 'canto', idx, mexeu: t === 'm' };
      return;
    }
    if (alvoO) {
      const [tipo, id] = alvoO.dataset.obj.split(':');
      selecionar(tipo, tipo === 'area' ? Number(id) : id);
      const o = objSel();
      if (o) arraste = { tipo: 'mover', de: q, original: JSON.parse(JSON.stringify(o.em ? [o.em] : o.pontos)), mexeu: false };
      return;
    }
    if (E.sel) selecionar(null);
    comecarPan(ev);
    return;
  }
  if (E.ferramenta === 'area') {
    if (!E.rascunho) arraste = { tipo: 'retangulo', de: q, x: ev.clientX, y: ev.clientY };
    else adicionarAoRascunho(q);
    return;
  }
  if (E.ferramenta === 'ligacao') {
    if (!E.rascunho) { E.rascunho = { tipo: 'ligacao', pontos: [q] }; desenhar(); } else adicionarAoRascunho(q);
    return;
  }
  if (E.ferramenta === 'marca') criarMarca(q);
});

svg.addEventListener('pointermove', (ev) => {
  if (!E.jogo) return;
  const p = daTela(ev), q = encaixe(p, ev.shiftKey), antigo = E.mouse;
  E.mouse = q;
  mostrarCursor(p);
  const a = arraste;
  if (!a) { if (E.rascunho && (!antigo || antigo[0] !== q[0] || antigo[1] !== q[1])) agendarDesenho(); return; }
  if (a.tipo === 'pan') {
    E.vista.c = a.c - (ev.clientX - a.x) / E.vista.k;
    E.vista.l = a.l - (ev.clientY - a.y) / E.vista.k;
    aplicarVista();
    return;
  }
  if (a.tipo === 'retangulo') {
    if (E.previa || Math.hypot(ev.clientX - a.x, ev.clientY - a.y) > 6) { E.previa = [a.de, q]; agendarDesenho(); }
    return;
  }
  const o = objSel();
  if (!o) return;
  if (a.tipo === 'canto') {
    const atual = o.pontos[a.idx];
    if (atual[0] === q[0] && atual[1] === q[1]) return;
    if (!a.mexeu) { antes(); a.mexeu = true; }
    o.pontos[a.idx] = q;
    agendarDesenho();
    return;
  }
  if (a.tipo === 'mover') {
    const dl = r2(q[0] - a.de[0]), dc = r2(q[1] - a.de[1]);
    if (!a.mexeu && !dl && !dc) return;
    if (!a.mexeu) { antes(); a.mexeu = true; }
    const novos = a.original.map(([l, c]) => [r2(l + dl), r2(c + dc)]);
    if (o.em) o.em = novos[0]; else o.pontos = novos;
    agendarDesenho();
  }
});

function soltar(ev, cancelou = false) {
  const a = arraste;
  arraste = null;
  svg.classList.remove('arrastando');
  if (svg.hasPointerCapture?.(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
  if (!a) return;
  if (a.tipo === 'retangulo') {
    const pr = E.previa;
    E.previa = null;
    if (cancelou) { desenhar(); return; }
    if (pr) {
      const [[l0, c0], [l1, c1]] = pr;
      if (Math.abs(l1 - l0) >= 0.5 && Math.abs(c1 - c0) >= 0.5) criarArea([[l0, c0], [l0, c1], [l1, c1], [l1, c0]]);
      else desenhar();
    } else { E.rascunho = { tipo: 'area', pontos: [a.de] }; desenhar(); }
    return;
  }
  if ((a.tipo === 'canto' || a.tipo === 'mover') && a.mexeu) {
    // a ponta de uma ligação levada para dentro de outra área: a ligação passa a ser dela
    const o = objSel();
    if (a.tipo === 'canto' && E.sel?.tipo === 'lig' && o && (a.idx === 0 || a.idx === o.pontos.length - 1)) {
      const ar = geo.areaEm(o.pontos[a.idx], D().areas);
      if (ar) o[a.idx === 0 ? 'de' : 'para'] = ar.n;
    }
    mudou();
  }
}
svg.addEventListener('pointerup', (ev) => soltar(ev));
svg.addEventListener('pointercancel', (ev) => soltar(ev, true));
svg.addEventListener('dblclick', () => { if (E.rascunho) terminarRascunho(); });
svg.addEventListener('contextmenu', (ev) => ev.preventDefault());
svg.addEventListener('pointerleave', () => { if (!arraste) $('cursor').textContent = ''; });
svg.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  if (!E.jogo) return;
  const f = Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0015));
  zoomEm(daTela(ev), E.vista.k * f, ev.clientX, ev.clientY);
}, { passive: false });

window.addEventListener('keydown', (ev) => {
  const k = ev.key, ctrl = ev.ctrlKey || ev.metaKey;
  if (ctrl && k.toLowerCase() === 's') { ev.preventDefault(); clearTimeout(G.timer); gravar(); return; }
  if (ev.target.closest?.('input, textarea, select')) return;
  if (ctrl && k.toLowerCase() === 'z') { ev.preventDefault(); if (ev.shiftKey) refazer(); else desfazer(); return; }
  if (ctrl && k.toLowerCase() === 'y') { ev.preventDefault(); refazer(); return; }
  if (ctrl || ev.altKey || !E.jogo) return;
  if (ev.code === 'Space') { ev.preventDefault(); if (!espaco) { espaco = true; svg.classList.add('mao'); } return; }
  const atalho = { v: 'mover', a: 'area', l: 'ligacao', m: 'marca' }[k.toLowerCase()];
  if (atalho) { ferramenta(atalho); return; }
  if (k === 'f' || k === 'F') { enquadrar(); return; }
  if (k === 'Escape') {
    if (E.rascunho || E.previa) { E.rascunho = null; E.previa = null; arraste = null; desenhar(); } else if (E.sel) selecionar(null);
    return;
  }
  if (k === 'Enter') { terminarRascunho(); return; }
  if (k === 'Delete' || k === 'Backspace') {
    ev.preventDefault();
    if (E.rascunho) { E.rascunho.pontos.pop(); if (!E.rascunho.pontos.length) E.rascunho = null; desenhar(); } else apagarSel();
    return;
  }
  if (k === '+' || k === '=') zoomCentro(1.25);
  if (k === '-') zoomCentro(0.8);
});
window.addEventListener('keyup', (ev) => { if (ev.code === 'Space') { espaco = false; svg.classList.remove('mao'); } });
window.addEventListener('resize', () => { if (E.jogo) { reguas(); escala(); } });
window.addEventListener('beforeunload', (ev) => { if (G.sujo) { ev.preventDefault(); ev.returnValue = ''; } });
window.addEventListener('focus', () => { vigiarArquivo(); vigiarMundo(); });
setInterval(() => { if (!document.hidden) vigiarArquivo(); }, 4000);
setInterval(() => { if (!document.hidden) vigiarMundo(); }, 10000);

// o painel: campos de texto mudam ao digitar; número, listas e botões ao confirmar
$('selecao').addEventListener('input', (ev) => {
  const el = ev.target, pl = planta();
  if (el.dataset?.planta === 'nome' && pl) { antes(`planta:${pl.id}:nome`); pl.nome = el.value; mudou({ painel: false }); return; }
  const campo = el.dataset?.campo, o = objSel();
  if (!campo || !o || campo === 'n' || el.tagName === 'SELECT') return;
  antes(`campo:${E.sel.tipo}:${E.sel.id}:${campo}`);
  o[campo] = el.value;
  mudou({ painel: false });
});
$('selecao').addEventListener('change', (ev) => {
  const el = ev.target, pl = planta();
  if (el.dataset?.planta === 'base' && pl) { antes(); pl.base = el.checked; aplicarCamadas(); mudou(); return; }
  const campo = el.dataset?.campo, o = objSel();
  if (!campo || !o) return;
  if (campo === 'n') { renumerar(o, Number(el.value)); return; }
  if (el.tagName !== 'SELECT') return;
  antes();
  o[campo] = campo === 'de' || campo === 'para' ? (el.value ? Number(el.value) : null) : el.value;
  mudou();
});
$('selecao').addEventListener('click', (ev) => {
  const botao = ev.target.closest('[data-acao]'), acao = botao?.dataset.acao, o = objSel(), pl = planta();
  if (acao === 'duplicar-planta' && pl) { novaPlanta(); return; }
  if (acao === 'apagar-planta' && pl) {
    // dois cliques: o primeiro só pergunta (e o Ctrl+Z ainda a traz de volta)
    if (botao.dataset.certeza !== '1') {
      botao.dataset.certeza = '1'; botao.textContent = 'Clique de novo para apagar';
      setTimeout(() => { if (botao.isConnected) { botao.dataset.certeza = ''; botao.textContent = 'Apagar a planta'; } }, 3000);
      return;
    }
    antes(); E.dados.plantas = E.dados.plantas.filter((p) => p !== pl); ver(null); mudou();
    return;
  }
  if (!acao || !o) return;
  if (acao === 'apagar') apagarSel();
  else if (acao === 'centrar') centrar(o);
  else if (acao === 'inverter') { antes(); o.pontos.reverse(); [o.de, o.para] = [o.para, o.de]; mudou(); }
});
for (const id of ['lista-areas', 'lista-ligacoes', 'lista-marcas', 'lista-conferencia']) {
  $(id).addEventListener('click', (ev) => {
    const cx = ev.target.closest('[data-caixa]')?.dataset.caixa;
    if (cx) { verCaixa(cx.split(',').map(Number), 80, false); return; }
    const ir = ev.target.closest('[data-ir]')?.dataset.ir;
    if (!ir) return;
    const [tipo, v] = ir.split(':');
    selecionar(tipo, tipo === 'area' ? Number(v) : v);
    centrar(objSel());
  });
}
$('notas').addEventListener('input', (ev) => { antes(`notas:${E.vendo ?? ''}`); D().notas = ev.target.value; mudou({ painel: false }); });
$('camadas-opcoes').addEventListener('change', (ev) => {
  const k = ev.target.dataset?.camada;
  if (!k) return;
  E.camadas[k] = ev.target.checked;
  try { localStorage.setItem('mapa-conceito:camadas', JSON.stringify(E.camadas)); } catch { /* sem espaço */ }
  if (k === 'relevo' && E.jogo) montarChao();
  aplicarCamadas(); desenhar();
});
for (const b of document.querySelectorAll('[data-ferramenta]')) b.addEventListener('click', () => ferramenta(b.dataset.ferramenta));
// o botão clicado não fica com o foco: o Enter e o Espaço são do mapa (terminar o desenho, arrastar a vista)
document.addEventListener('click', (ev) => ev.target.closest?.('button')?.blur());
$('b-desfazer').addEventListener('click', desfazer);
$('b-refazer').addEventListener('click', refazer);
$('b-enquadrar').addEventListener('click', () => { if (E.jogo) enquadrar(); });
$('vendo').addEventListener('change', (ev) => ver(ev.target.value));
$('b-planta').addEventListener('click', () => { if (E.jogo) novaPlanta(); });
$('b-gravar').addEventListener('click', () => { clearTimeout(G.timer); gravar(); });
$('b-baixar').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([textoDoArquivo()], { type: 'application/json' }));
  a.download = ARQUIVO;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

// ---------- começar ----------

async function iniciar() {
  $('camadas-opcoes').innerHTML = CAMADAS.map(([k, nome]) => `<label><input type="checkbox" data-camada="${k}"${E.camadas[k] ? ' checked' : ''}> ${nome}</label>`).join('');
  ferramenta('mover'); botoes(); estado(); painelSel();
  try {
    const t = await lerFontes();
    if (t.mapa === null) throw new Error('../assets/mapa.json não abriu');
    Object.assign(lido, t);
    let decor = { itens: [] };
    try { decor = JSON.parse(t.decor); } catch { /* sem a decoração, o mapa sai sem árvores */ }
    E.jogo = montarJogo(JSON.parse(t.mapa), decor);
  } catch (e) {
    $('carregando').textContent = `Não deu para ler o mapa do jogo: ${e.message}`;
    return;
  }
  montarChao(); montarDecor(); montarParedes(); montarGrade(); aplicarCamadas();
  try {
    const t = await lerTexto();
    usarDados(lerDados(t), t);
  } catch (e) {
    G.bloqueado = true;
    aviso(`Não deu para ler o ${ARQUIVO} (${e.message}): a página não grava por cima até ele ser consertado.`);
  }
  $('carregando').remove();
  enquadrar(); listas(); painelSel(); estado();
}
iniciar();
