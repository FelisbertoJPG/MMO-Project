// Carregamento de modelos: personagens (Quaternius UAL, CC0) e cenário (KayKit Dungeon, CC0)
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from '../vendor/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { categoriaDaPeca } from './categorias.js';
import { lerArquivoDoMapa } from './mapa-logico.js';
import { carregarPinturas } from './pintura.js';
import { usarPenteados, MOLDES, MOLDES_LIDOS, PENTEADOS_DE_MOLDE } from './penteado.js';
import { LUGARES } from './ficha.js';

// Exportado porque virou CONTRATO: o editor de cenas lê esta lista para montar
// a gaveta dele. Um .glb em assets/dungeon/ que NÃO esteja aqui existe no disco
// e o jogo não consegue usá-lo, porque Assets.prop() só conhece o que está
// nesta lista. Oferecer na gaveta o que não está aqui daria uma decoração que
// salva e derruba o jogo no carregamento. Para usar um, acrescente aqui (o
// `levar-ao-jogo.mjs` do editor faz isso).
export const PROPS = [
  'wall', 'wall_cracked', 'wall_gated', 'wall_doorway', 'wall_pillar', 'wall_shelves', 'wall_arched',
  'floor_tile_large', 'floor_tile_large_rocks', 'floor_dirt_large', 'floor_dirt_large_rocky', 'floor_tile_big_grate',
  'pillar', 'pillar_decorated', 'column', 'torch_mounted', 'chest', 'chest_gold',
  'barrel_large', 'barrel_small', 'box_stacked', 'crates_stacked', 'keg', 'rubble_large', 'rubble_half',
  'bed_floor', 'candle_triple', 'candle_lit', 'candle_melted', 'table_medium_broken', 'stool', 'shelf_small_candles',
  'keyring_hanging', 'sword_shield_broken', 'bottle_A_green', 'banner_patternA_red', 'banner_red', 'coin_stack_small',
  // levadas pelo editor de cenas (ferramentas/levar-ao-jogo.mjs) — pacotes KayKit: floresta, masmorra (CC0)
  'Tree_1_A', 'Tree_1_B', 'Tree_1_C', 'Tree_2_A', 'Tree_2_B', 'Tree_2_C',
  'Tree_2_D', 'Tree_3_A', 'Tree_3_B', 'Tree_4_A', 'Tree_4_B', 'Tree_4_C',
  'Tree_Bare_1_A', 'Tree_Bare_2_B', 'Bush_1_A', 'Bush_1_C', 'Bush_2_A', 'Bush_2_C',
  'Bush_3_A', 'Bush_4_B', 'Grass_1_A', 'Grass_1_C', 'Grass_2_A', 'Grass_2_B',
  'Rock_1_A', 'Rock_1_C', 'Rock_2_A', 'Rock_3_A', 'Rock_3_R', 'Rock_1_J',
  'Rock_2_H', 'Rock_3_M', 'wall_broken', 'wall_half', 'wall_half_endcap_sloped', 'wall_corner',
  'wall_endcap', 'barrier_colum_half', 'floor_dirt_small_weeds', 'floor_tile_small_broken_A', 'floor_tile_small_broken_B',
  // levadas pelo editor de cenas (ferramentas/levar-ao-jogo.mjs) — pacotes KayKit: masmorra (CC0)
  'barrier', 'stairs',
  // levadas pelo editor de cenas (ferramentas/levar-ao-jogo.mjs) — pacotes: estilizada, megakit, natureza (CC0)
  'estilizada-NormalTree_3', 'megakit-Rock_Medium_3', 'natureza-WoodLog',
  // levadas pelo editor de cenas (ferramentas/levar-ao-jogo.mjs) — pacotes: hex, natureza (CC0)
  'tent', 'weaponrack', 'target', 'wheelbarrow', 'fence_wood_straight', 'resource_lumber',
  'sack', 'crate_open', 'bucket_water', 'natureza-TreeStump',
  // levadas pelo editor de cenas (ferramentas/levar-ao-jogo.mjs) — pacotes: estilizada, megakit, natureza, masmorra, hex (CC0)
  'estilizada-MapleTree_2', 'megakit-CommonTree_1',
  'estilizada-BirchTree_2', 'megakit-Flower_3_Group', 'estilizada-Bush_Flowers', 'estilizada-Flower_1_Clump',
  'estilizada-Flower_4_Clump', 'megakit-Grass_Wispy_Tall', 'natureza-Rock_Moss_4', 'natureza-Rock_Moss_6',
  'wall_archedwindow_open', 'barrier_column', 'building_windmill_red', 'megakit-RockPath_Round_Wide',
  // levadas pelo editor de cenas (ferramentas/levar-ao-jogo.mjs) — pacotes: estilizada (CC0)
  'estilizada-NormalTree_1', 'estilizada-NormalTree_2', 'estilizada-NormalTree_4', 'estilizada-NormalTree_5',
  // levadas pelo editor de cenas (ferramentas/levar-ao-jogo.mjs) — pacotes: estilizada (CC0)
  'estilizada-DeadTree_1', 'estilizada-DeadTree_2', 'estilizada-DeadTree_3',
  // a vegetação `gi-` (11/10/2026): flores, ervas, cogumelo e trigo tirados de um .blend de fã com
  // peças do Genshin Impact (NÃO são CC0 — ver os Créditos do README), passados pelo filtro low poly
  // de `ferramentas/vegetacao-gi/lowpoly.py` e espalhados pelo `plantar.mjs` da mesma pasta
  'gi-Callas01', 'gi-Cecilia', 'gi-DropingBerry', 'gi-Flower07', 'gi-Flower_Blue_01', 'gi-Flower_Blue_03',
  'gi-Flower_Blue_02', 'gi-Flower_Common_C_01', 'gi-Flower_Common_D_02',
  'gi-Flower_Kikka_01', 'gi-Flower_Red_01', 'gi-Flower_Twigs_01', 'gi-Flower_Twigs_02', 'gi-Flower_White_01',
  'gi-Flower_Yellow_01', 'gi-Fuchsia01', 'gi-GlazedGrass', 'gi-GlazedLily_Day', 'gi-Grass_Reed', 'gi-HorseTail',
  'gi-Mint01', 'gi-Mushroom01', 'gi-QingxinBase_02', 'gi-Raspberry02', 'gi-RootlessSeed01', 'gi-Snapdragon01',
  'gi-Wheat01', 'gi-Wheat02', 'gi-Whiteballet01', 'gi-WindmillDaisy02',
  // as árvores e as pedras `lp-` das WindHills (11/10/2026): dois pacotes low poly da pasta `lowpoly/`,
  // convertidos por `ferramentas/lowpoly/converter.py` e postos no mapa pelo `trocar.mjs` da mesma pasta
  'lp-Tree_1', 'lp-Tree_2', 'lp-Tree_3', 'lp-Rock_1', 'lp-Rock_2', 'lp-Rock_3', 'lp-Rock_4', 'lp-Rock_5', 'lp-Rock_6',
  'lp-Rock_N1', 'lp-Rock_N2', 'lp-Rock_N3', 'lp-Rock_N4', 'lp-Rock_N5', 'lp-Rock_N6', 'lp-Rock_N7', 'lp-Rock_N8', 'lp-Rock_N9',
  'lp-Rock_N10', 'lp-Rock_Seixos_1', 'lp-Rock_Seixos_2', 'lp-Rock_Seixos_3', 'lp-Rock_Seixos_4',
  // as MOITAS DE CAPIM (os arbustos do mapa): desenhadas e postas por `ferramentas/lowpoly/arbusto.mjs`
  'lp-Bush_1', 'lp-Bush_2', 'lp-Bush_3',
  // o JARDIM APODRECIDO (07/12/2026): as árvores podres, as flores murchas, as folhas e as frutas caídas,
  // desenhadas e gravadas por `ferramentas/cenarios/jardim-pecas.mjs` (postas pelo jardim.mjs)
  'jd-Tree_Podre_1', 'jd-Tree_Podre_2', 'jd-Tree_Podre_3', 'jd-Flower_Murcha_1', 'jd-Flower_Murcha_2', 'jd-Flower_Murcha_3',
  'jd-Plant_Folhas_1', 'jd-Plant_Folhas_2', 'jd-Plant_Frutas', 'jd-Rock_Musgo_1', 'jd-Rock_Musgo_2', 'jd-Rock_Musgo_3',
];

// Os MODELOS DE BLOCOS (assets/modelos/<nome>.json), montados no Editor de
// modelo do editor de cenas e trazidos por `ferramentas/levar-modelo.mjs` —
// que também mantém esta lista. A montagem deles é `js/blocos.js`, uma CÓPIA
// da do editor (não edite lá: ver o cabeçalho do arquivo).
// Os ANIMAIS (03/10/2026, pacote Ultimate Animated Animals da Quaternius):
// GLB em assets/animais/<nome>.glb, com o esqueleto e as animações de cada um
// (Idle, Walk, Gallop, Attack…, Death). Quem os usa é `js/animais.js`.
// ANIMAÇÕES vindas de fora (Mixamo…), já passadas para o esqueleto do manequim UAL por
// `ferramentas/guerreiro/retarget-mixamo.mjs`: assets/animacoes/<nome>.json
// (AnimationClip.toJSON). Entram em Assets.clips pelo NOME do clipe, como as do UAL;
// faltando uma, o jogo segue com as de sempre.
export const ANIMACOES = ['greatsword-idle'];
// OS ESCULPIDOS PELO CONTORNO (esculpido.js; feitos de fotos por ferramentas/contorno/esculpir.mjs):
// assets/esculpidos/<nome>.glb, com o esqueleto do manequim UAL em outras proporções. Faltando
// um, ele só não aparece.
export const ESCULPIDOS = [];
// OS CHEFES DE ARQUIVO (25/11/2026; hidra.js): assets/chefes/<nome>.glb, um modelo pronto (o Meshy) com o
// esqueleto e os pesos postos por ferramentas/chefe-de-arquivo/rigar.mjs — sem clipes, animado por código.
// Faltando um, aquele chefe só não aparece.
export const CHEFES_DE_ARQUIVO = ['mycohydra'];
// OS CORPOS DE ARQUIVO (corpo-arquivo.js; um modelo pronto feito corpo do guerreiro por
// ferramentas/corpo-de-arquivo/importar.mjs): assets/corpos/<nome>.json. Faltando um, a opção some.
// (`<nome>:lisa` = só a versão LISA dele — 02/11/2026, a Feminino 4 lisa é o Feminino da Humana, raca.js `femininaDeArquivo`; a com
// textura fica no editor. O penteado "malha" acha o corpo pelo NÚMERO dele, `NUMERO_DOS_CORPOS`, não pelo lugar aqui)
// (08/11/2026: o MASCULINO JOVEM, `masculino3`, saiu da lista do editor para a do jogo — é o Masculino da Humana, raca.js
// `MASCULINO_DE_ARQUIVO`)
// (24/11/2026, o dono: "apaga o Feminino 2 e o Masculino Adulto do MMO, eram de teste e subiram por acidente": a `feminino2` e
// o `masculino1` voltaram para a lista do EDITOR — os arquivos ficam; quem tinha um deles joga com o corpo padrão do mesmo sexo,
// raca.js `sexoQueExiste`)
export const CORPOS_DE_ARQUIVO = ['feminino4:lisa', 'masculino3'];
// (os que SÓ O EDITOR carrega — a aba Modelo os edita antes de irem para o jogo: o jogo nem baixa o arquivo; 27/10/2026, a
// Feminino 3 e a 4, até o dono diminuir os triângulos delas. Pronta para o jogo = passar para a lista de cima. 01/11/2026: a
// Feminino 3 — a "Meshy 2", o modelo antigo — saiu, a pedido; os arquivos dela ficam. A 4 traz junto a versão LISA, o sexo 3)
// (02/11/2026: o HOMEM 2 — `masculino2`, o .glb do Meshy inteiro, liso — para o dono ajustar antes de ir para o jogo)
export const CORPOS_DO_EDITOR = ['feminino4', 'masculino2', 'feminino2', 'masculino1'];
/**
 * O NÚMERO de cada corpo de arquivo para o penteado `malha` (a régua `corpo` da aba Cabelo: o cabelo pronto de um modelo, o
 * "Coques (do modelo)" é o da `feminino2`). A ORDEM é o número: corpo novo entra no FIM, e tirar um corpo do jogo NÃO o tira daqui
 * (era o lugar em CORPOS_DE_ARQUIVO até 24/11/2026: tirar a Feminino 2 do jogo mudaria o número dos outros).
 */
export const NUMERO_DOS_CORPOS = ['feminino2', 'feminino4', 'masculino1', 'masculino3'];
export const ANIMAIS_MODELOS =['cervo', 'cervoReal', 'raposa', 'lobo', 'touro', 'cavalo'];

export const MODELOS = ['dragao', 'traje-knight', 'traje-corpse', 'traje-executioner', 'traje-skminion', 'traje-skwarrior', 'traje-skrogue', 'traje-skmage'];

/**
 * AS IMAGENS DIVIDIDAS (13/10/2026). Cada `.glb` de peça traz EMBUTIDA a textura do pacote dele
 * (o atlas do KayKit em 38 arquivos, o da floresta em 12…), e o carregador fazia uma imagem —
 * decodificada e depois na placa — POR ARQUIVO: ~444 MB de texturas, ~380 MB deles cópias. Num
 * iPhone o jogo nem abria ("Ocorreu um problema repetidamente": o Safari mata a aba que passa da
 * memória). Agora a imagem é reconhecida pelos BYTES, antes de ser decodificada: a primeira é
 * carregada e as iguais viram um `clone()` dela — outra `Texture` com a MESMA `source`, que o
 * three.js sobe à placa uma vez só (por conjunto de filtros). Cada material continua com a
 * SUA textura: mexer nos filtros de uma não mexe nas outras.
 */
const IMAGENS = new Map();   // a digital dos bytes → a promessa da primeira textura com aquela imagem

async function digitalDosBytes(bytes) {
  const u8 = new Uint8Array(bytes);
  if (globalThis.crypto?.subtle) {
    let s = '';
    for (const b of new Uint8Array(await crypto.subtle.digest('SHA-1', u8))) s += b.toString(16).padStart(2, '0');
    return s;
  }
  // sem https (o jogo aberto por http://<ip> na rede local): duas somas de 32 bits sobre todos os bytes
  let a = 0x811c9dc5, b = 0;
  for (let i = 0; i < u8.length; i++) { a = Math.imul(a ^ u8[i], 0x01000193); b = (Math.imul(b, 31) + u8[i]) | 0; }
  return `${u8.length}:${a >>> 0}:${b >>> 0}`;
}

/** Liga a divisão das imagens num `GLTFLoader` (vale para todo arquivo que ele abrir). */
function dividirImagens(loader) {
  loader.register((parser) => {
    const original = parser.loadImageSource.bind(parser);
    parser.loadImageSource = (indice, ldr) => {
      const def = parser.json.images?.[indice];
      // imagem por endereço, ou já pedida neste arquivo: o caminho de sempre
      if (def?.bufferView === undefined || parser.sourceCache[indice] !== undefined) return original(indice, ldr);
      const promessa = parser.getDependency('bufferView', def.bufferView).then(async (bytes) => {
        const chave = `${def.mimeType ?? ''}|${await digitalDosBytes(bytes)}`;
        const primeira = IMAGENS.get(chave);
        if (primeira) return (await primeira).clone();
        delete parser.sourceCache[indice];   // (o `original` devolveria a NOSSA promessa: esperaria por si mesmo)
        const p = original(indice, ldr);
        IMAGENS.set(chave, p);
        return p;
      });
      parser.sourceCache[indice] = promessa;
      return promessa;
    };
    return { name: 'imagens-divididas' };
  });
}

/** Quanto já chegou pela rede (a tela de carregamento mostra: é o sinal de que a rede anda). */
let bytesBaixados = 0;
/** Sem chegar NADA por este tempo, o pedido é dado por perdido e refeito. */
const REDE_PARADA_MS = 30000;

/**
 * Baixa um arquivo com até 3 tentativas (13/10/2026). No celular, um pedido que caía derrubava
 * o carregamento inteiro, e um que EMPERRAVA prendia a barra para sempre, sem dizer nada. O
 * corte é por rede PARADA (30 s sem chegar um byte), não pelo tempo total: os dois arquivos de
 * animações têm 7 MB cada, e numa rede lenta demoram mais que qualquer prazo razoável.
 */
async function baixar(url) {
  let erro;
  for (let vez = 0; vez < 3; vez++) {
    if (vez) await new Promise((ok) => setTimeout(ok, 700 * vez));
    const corte = new AbortController();
    let relogio = 0, recebidos = 0;
    const vivo = () => { clearTimeout(relogio); relogio = setTimeout(() => corte.abort(), REDE_PARADA_MS); };
    try {
      vivo();
      const r = await fetch(url, { signal: corte.signal });
      if (!r.ok) { const e = new Error(`HTTP ${r.status} em ${url}`); e.semVolta = r.status === 404; throw e; }
      const leitor = r.body?.getReader?.();
      if (!leitor) { const b = await r.arrayBuffer(); bytesBaixados += b.byteLength; return b; }
      const partes = [];
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        partes.push(value); recebidos += value.length; bytesBaixados += value.length; vivo();
      }
      const tudo = new Uint8Array(recebidos);
      let o = 0;
      for (const p of partes) { tudo.set(p, o); o += p.length; }
      return tudo.buffer;
    } catch (e) {
      bytesBaixados -= recebidos;
      erro = e.name === 'AbortError' ? new Error(`a rede parou em ${url}`) : e;
      if (e.semVolta) break;   // o arquivo não existe: tentar de novo não muda nada
    } finally { clearTimeout(relogio); }
  }
  throw erro;
}

/** Baixa e monta um `.glb`. */
const carregarGltf = async (loader, url) => loader.parseAsync(await baixar(url), url.slice(0, url.lastIndexOf('/') + 1));

/** Um modelo de blocos, ou `null` com o motivo no console (o jogo abre sem ele). */
export async function carregarAnimacao(nome) {
  try {
    const r = await fetch(`assets/animacoes/${nome}.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return THREE.AnimationClip.parse(await r.json());
  } catch (e) { console.warn(`[animação] sem assets/animacoes/${nome}.json:`, e.message); return null; }
}

// os ajustes da pegada das armas de duas mãos (a tela Empunhadura do editor grava);
// faltando ou torto, valem os números padrão do character.js
export async function carregarEmpunhadura() {
  try {
    const r = await fetch('assets/empunhadura.json', { cache: 'no-store' });
    if (!r.ok) return {};
    const j = await r.json();
    return j && typeof j === 'object' && !Array.isArray(j) ? (j.armas ?? {}) : {};
  } catch { return {}; }
}

/** A MODELAGEM (assets/modelagem.json, modelagem.js): { corpos: { <chave do corpo>: as edições da malha dele } } ({ corpos: {} } sem o arquivo). */
/** Os PENTEADOS DO ARQUIVO (assets/penteados.json, gravado pela aba Cabelo do editor; penteado.js `usarPenteados`): { penteados: {} } sem ele. */
export async function carregarPenteados() {
  await lerMoldesDoArquivo();
  await carregarMoldes();
  try {
    const r = await fetch('assets/penteados.json', { cache: 'no-store' });
    if (!r.ok) return { penteados: {} };
    const j = await r.json();
    return { penteados: j?.penteados && typeof j.penteados === 'object' && !Array.isArray(j.penteados) ? j.penteados : {} };
  } catch { return { penteados: {} }; }
}
// OS MOLDES DO ARQUIVO (08/11/2026; penteado.js `PENTEADOS_DE_MOLDE`): `assets/penteados/moldes.json` — cada { molde, id, nome } vai para
// o FIM de `MOLDES` (a ordem do arquivo é o número da forma: nunca reordenar) e o penteado dele nasce no `usarPenteados`. O torto fica de fora
async function lerMoldesDoArquivo() {
  try {
    const r = await fetch('assets/penteados/moldes.json', { cache: 'no-store' });
    if (!r.ok) return;
    const l = (await r.json())?.moldes;
    for (const m of Array.isArray(l) ? l : []) {
      // (o molde da VERSÃO de um corpo — a aba Cabelo, 17/11/2026 — vem SEM id: só entra em MOLDES, não nasce penteado)
      if (/^[a-z0-9-]{1,40}$/.test(m?.molde ?? '') && m.id === undefined) { if (!MOLDES.includes(m.molde)) MOLDES.push(m.molde); continue; }
      if (!/^[a-z0-9-]{1,40}$/.test(m?.molde ?? '') || !/^[A-Za-z]{1,30}$/.test(m?.id ?? '') || typeof m.nome !== 'string' || !m.nome.trim() || m.nome.length > 40) { console.warn('[penteados] molde torto em moldes.json:', m); continue; }
      if (!MOLDES.includes(m.molde)) MOLDES.push(m.molde);
      if (!PENTEADOS_DE_MOLDE.some((x) => x.id === m.id)) PENTEADOS_DE_MOLDE.push({ molde: m.molde, id: m.id, nome: m.nome.trim() });
    }
  } catch { /* sem o arquivo: só os moldes do código */ }
}
// OS MOLDES dos penteados (penteado.js `MOLDES`, a forma `molde`; 06/11/2026, o "Lobo preguiçoso"): `assets/penteados/<nome>.json`,
// lidos uma vez; o que falta ou vem torto fica de fora (o penteado dele não desenha nada)
async function carregarMoldes() {
  await Promise.all(MOLDES.filter((n) => !MOLDES_LIDOS.has(n)).map(async (nome) => {
    try {
      const r = await fetch(`assets/penteados/${nome}.json`, { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json(), c = j?.cranio;
      const bom = Array.isArray(j?.pos) && Array.isArray(j?.idx) && j.pos.length % 3 === 0 && j.idx.length % 3 === 0 && j.idx.every((i) => Number.isInteger(i) && i >= 0 && i < j.pos.length / 3)
        && c && [c.topo, c.l, c.z].every(Number.isFinite) && c.l > 0;
      if (bom) MOLDES_LIDOS.set(nome, { pos: Float32Array.from(j.pos), idx: Uint32Array.from(j.idx), cranio: { topo: c.topo, l: c.l, z: c.z } });
      else console.warn(`[penteados] o molde ${nome} veio torto`);
    } catch { /* fica sem */ }
  }));
}

export async function carregarModelagem() {
  try {
    const r = await fetch('assets/modelagem.json', { cache: 'no-store' });
    if (!r.ok) return { corpos: {} };
    const j = await r.json();
    return { corpos: j?.corpos && typeof j.corpos === 'object' && !Array.isArray(j.corpos) ? j.corpos : {} };
  } catch { return { corpos: {} }; }
}

/**
 * O ESQUELETO CORRIGIDO À MÃO (24/11/2026; `assets/esqueletos.json`, gravado pela aba Esqueleto do editor de cenas):
 * { <corpo>: { <osso>: [x, y, z] } } — onde a junta do osso fica, em cm no espaço da malha, na pose T. <corpo> = o nome do
 * arquivo do corpo de arquivo (a versão lisa usa o do arquivo dela) ou `guerreiro` (o corpo da Orc e das raças sem arquivo).
 * Só a JUNTA muda: a malha e os pesos ficam (corpo-arquivo.js `esqueletoCorrigido`; no corpo de arquivo, `carregarCorpos`
 * troca as juntas dele). Sem o arquivo, ou o que vier torto: nada corrigido.
 */
/**
 * O ESQUELETO DOS INIMIGOS (06/12/2026, T-037; `assets/inimigos/esqueleto.json`, gravado pelo
 * ferramentas/esqueleto-inimigo/montar.mjs — não edite o arquivo): a malha low poly da Meshy, um pedaço por
 * osso do manequim, já no lugar da pose T, e o meio da órbita esquerda (`olhos`). Aqui vira, por osso, uma
 * geometria de facetas (uma normal por triângulo) com a UV da sujeira do material `bone`, dividida por todos
 * os esqueletos (o `fundirTraje` copia). Sem o arquivo, ou torto: null — os ossos do traje (gear.js).
 */
export async function carregarEsqueletoInimigo() {
  try {
    const r = await fetch('assets/inimigos/esqueleto.json');
    if (!r.ok) return null;
    const j = await r.json();
    const de64 = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
    const ossos = new Map();
    for (const [osso, o] of Object.entries(j?.ossos ?? {})) {
      if (!/^\w{1,40}$/.test(osso) || typeof o?.pos !== 'string' || typeof o?.idx !== 'string') continue;
      const pos = de64(o.pos, Float32Array), idx = de64(o.idx, Uint16Array);
      if (!idx.length || idx.length % 3 || pos.length % 3 || !pos.every(Number.isFinite) || idx.some((i) => i * 3 >= pos.length)) continue;
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g = g.toNonIndexed();
      g.computeVertexNormals();
      const p = g.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + p.getZ(i)) * 3; uv[i * 2 + 1] = p.getY(i) * 3; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      ossos.set(osso, g);
    }
    const olhos = j?.olhos;
    if (!ossos.size || !Array.isArray(olhos) || olhos.length !== 3 || !olhos.every(Number.isFinite)) return null;
    return { ossos, olhos };
  } catch (e) {
    console.warn('[esqueleto dos inimigos] não carregou:', e.message);
    return null;
  }
}

export async function carregarEsqueletos() {
  try {
    const r = await fetch('assets/esqueletos.json', { cache: 'no-store' });
    if (!r.ok) return {};
    const j = (await r.json())?.corpos, bom = {};
    if (!j || typeof j !== 'object' || Array.isArray(j)) return {};
    for (const [corpo, ossos] of Object.entries(j)) {
      if (!/^[a-z0-9-]{1,40}$/.test(corpo) || !ossos || typeof ossos !== 'object' || Array.isArray(ossos)) continue;
      const l = Object.entries(ossos).filter(([n, v]) => /^\w{1,40}$/.test(n) && Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) <= 400));
      if (l.length) bom[corpo] = Object.fromEntries(l.map(([n, v]) => [n, v.slice()]));
    }
    return bom;
  } catch { return {}; }
}

/**
 * Os CORPOS DE ARQUIVO (assets/corpos/<nome>.json, corpo-arquivo.js): nome → os dados já abertos (as listas em
 * base64 viram arrays). Arquivo que falta ou vem torto fica de fora: a opção dele some do painel.
 * As juntas corrigidas à mão (`esqueletos`, `carregarEsqueletos`; sem elas, lidas aqui e guardadas em `Assets.esqueletos`,
 * que o guerreiro também lê) entram em `ossos`; as do importar.mjs ficam em `ossosAuto`, para a aba Esqueleto do editor.
 */
export async function carregarCorpos(lista = CORPOS_DE_ARQUIVO, esqueletos = null) {
  if (!esqueletos) esqueletos = Assets.esqueletos = await carregarEsqueletos();
  const de64 = (s, T) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return new T(b.buffer, 0, b.byteLength / T.BYTES_PER_ELEMENT); };
  const corpos = {}, inteiros = new Set(lista.filter((n) => !n.endsWith(':lisa')));
  await Promise.all([...new Set(lista.map((n) => n.replace(/:lisa$/, '')))].map(async (nome) => {
    const soLisa = !inteiros.has(nome);
    try {
      const r = await fetch(`assets/corpos/${nome}.json`, { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      const c = { nome, jogo: j.jogo ?? {}, ossos: j.ossos, nomes: j.nomes, pos: de64(j.pos, Float32Array), idx: j.idx32 ? de64(j.idx32, Uint32Array) : de64(j.idx, Uint16Array), regiao: de64(j.regiao, Uint8Array), ossoDe: de64(j.ossoDe, Uint8Array), peso: de64(j.peso, Uint8Array) };
      const nv = c.pos.length / 3;
      // (o modelo INTEIRO — `manter` no importar.mjs, com ou sem textura: traz as normais — o Simplificar do editor o reduz)
      if (j.normal) c.inteiro = true;
      if (!Array.isArray(c.nomes) || !c.ossos || c.idx.length !== c.regiao.length * 3 || c.ossoDe.length !== nv * 4 || c.peso.length !== nv * 4 || c.idx.some((i) => i >= nv)) throw new Error('torto');
      // (o modelo INTEIRO com a TEXTURA dele — a Feminino 3, `manter` no importar.mjs: a UV do arquivo; as normais vêm junto, mas
      // o corpo-arquivo.js o desenha facetado, a normal de cada face)
      if (j.uv && j.normal && typeof j.textura === 'string' && /^assets\/corpos\/[a-z0-9-]+\.(jpe?g|png|webp)$/.test(j.textura)) {
        const uv = de64(j.uv, Float32Array), normal = de64(j.normal, Float32Array);
        if (uv.length === nv * 2 && normal.length === nv * 3) Object.assign(c, { uv, normal, textura: j.textura });
      }
      // (os BURACOS DO ROSTO — corpo-arquivo.js, o rosto da modelo 1: a beira de cada um, cm, e a escala do pedaço)
      if (j.rosto && typeof j.rosto === 'object' && Object.values(j.rosto).every((b) => Array.isArray(b?.borda) && b.borda.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)))) c.rosto = j.rosto;
      // (o CABELO tirado do modelo — o penteado "malha" do penteado.js o desenha; torto, o corpo fica sem ele)
      if (j.cabelo?.pos && Array.isArray(j.cabelo.pivo)) {
        const cab = { pivo: j.cabelo.pivo, pos: de64(j.cabelo.pos, Float32Array), idx: de64(j.cabelo.idx, Uint16Array) };
        if (!cab.idx.some((i) => i >= cab.pos.length / 3)) c.cabelo = cab;
      }
      // (as juntas corrigidas na aba Esqueleto do editor: só as dos ossos que o corpo tem)
      c.ossosAuto = c.ossos;
      const fix = Object.entries(esqueletos[nome] ?? {}).filter(([n]) => n in c.ossosAuto);
      if (fix.length) c.ossos = { ...c.ossosAuto, ...Object.fromEntries(fix) };
      corpos[nome] = c;
      // (a versão LISA — 01/11/2026, o dono: "uma versão sem textura, pq ela tem uma maquiagem gótica, e eu quero
      // generalizar o modelo pra feminino"; e: "eu mandei remover a textura, MODELO LIMPO"): `jogo.lisa` { sexo, rotulo } no
      // arquivo → o MESMO corpo sem a textura, facetado como ele (a normal de cada face), numa cor só — a pele do painel; nada
      // pintado (nem olho nem boca). A mesma malha: simplificar um muda os dois. `base` = o arquivo dele, para o editor)
      const lisa = j.jogo?.lisa;
      if (c.textura && lisa && Number.isInteger(lisa.sexo) && lisa.sexo >= 2) {
        const { uv, normal, textura, ...semTextura } = c;
        corpos[`${nome}-lisa`] = { ...semTextura, nome: `${nome}-lisa`, base: nome, jogo: { ...c.jogo, ...lisa, lisa: undefined } };
      }
      if (soLisa) delete corpos[nome];   // (o jogo: só a lisa)
    } catch (e) { console.warn(`[corpo] sem assets/corpos/${nome}.json:`, e.message); }
  }));
  await carregarArmadurasDeArquivo(corpos);
  return corpos;
}

/**
 * AS ARMADURAS DE ARQUIVO (26/11/2026; ferramentas/armadura-de-arquivo/: o vestir.mjs, sozinho, ou o "virar armadura" da aba Armaduras
 * do editor, da-colagem.mjs → assets/armaduras-de-arquivo/<id>.json, e o id na LISTA, assets/armaduras-de-arquivo/lista.json): uma
 * malha vestida num corpo de arquivo, com a pintura e os pesos dele. Cada uma entra no corpo dela (e na versão lisa dele) em
 * `armaduras['<lugar><conjunto>']` (a última da lista vale): o item `arm<conjunto>_<lugar>` vestido nesse corpo a mostra
 * (guerreiro.js `vestir`, corpo-arquivo.js `pecaDaArmadura`). Arquivo que falta ou vem torto fica de fora: o corpo veste como antes.
 * O editor chama de novo depois de um "virar armadura" (as do corpo são trocadas).
 */
export async function carregarArmadurasDeArquivo(corpos) {
  const de64 = (s, T) => { const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return new T(b.buffer, 0, b.byteLength / T.BYTES_PER_ELEMENT); };
  let lista = [];
  try { const r = await fetch('assets/armaduras-de-arquivo/lista.json', { cache: 'no-store' }); if (r.ok) lista = (await r.json())?.armaduras ?? []; } catch { /* sem lista: nenhuma */ }
  lista = Array.isArray(lista) ? lista.filter((id) => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id)) : [];
  for (const c of Object.values(corpos)) delete c.armaduras;
  const lidas = await Promise.all(lista.map(async (id) => {
    try {
      const r = await fetch(`assets/armaduras-de-arquivo/${id}.json`, { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      const a = { id, rotulo: typeof j.rotulo === 'string' ? j.rotulo : id, corpo: j.corpo, lugar: j.lugar, conjunto: j.conjunto, nomes: j.nomes, pos: de64(j.pos, Float32Array), idx: de64(j.idx32, Uint32Array), cor: de64(j.cor, Uint8Array), ossoDe: de64(j.ossoDe, Uint8Array), peso: de64(j.peso, Uint8Array) };
      // (o ESCONDE — os triângulos da PELE do corpo que somem com ela vestida: a armadura vira aquela parte do corpo; a aba Armaduras do editor os escolhe)
      if (typeof j.esconde32 === 'string') a.esconde = de64(j.esconde32, Uint32Array);
      // (… e os triângulos CRIADOS na aba Modelo que somem também — o meio de cada um no modelo: guerreiro.js `criadosQueSomem`)
      if (Array.isArray(j.escondeCriados)) a.escondeCriados = j.escondeCriados.filter((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));
      // (a CAMADA: desenhada à frente da pele onde as duas se encostam — guerreiro.js `comCamada`)
      // (sem o campo, a camada 1: toda armadura de arquivo fica na frente da pele onde as duas se encostam — 0 desliga)
      a.camada = Number.isInteger(j.camada) ? (j.camada > 0 && j.camada < 10 ? j.camada : 0) : 1;
      // (a pele que ela manda PARA TRÁS no desenho — os triângulos no arquivo do corpo e quantos cm: guerreiro.js, a camada negativa)
      if (typeof j.atras32 === 'string') { a.atras = de64(j.atras32, Uint32Array); a.atrasCm = Number(j.atrasCm) > 0 && Number(j.atrasCm) < 20 ? Number(j.atrasCm) : 4; }
      const nv = a.pos.length / 3;
      if (!LUGARES.includes(a.lugar) || !Number.isInteger(a.conjunto) || a.conjunto < 1 || a.conjunto > 9 || !Array.isArray(a.nomes)
        || a.cor.length !== a.idx.length || a.ossoDe.length !== nv * 4 || a.peso.length !== nv * 4 || a.idx.some((i) => i >= nv)) throw new Error('torto');
      return { a, corpo: j.corpo };
    } catch (e) { console.warn(`[armadura] sem assets/armaduras-de-arquivo/${id}.json:`, e.message); return null; }
  }));
  // (na ordem da lista: a última de um lugar + conjunto vale)
  for (const l of lidas) if (l) for (const c of Object.values(corpos)) if (c.nome === l.corpo || c.base === l.corpo) (c.armaduras ??= {})[`${l.a.lugar}${l.a.conjunto}`] = l.a;
}

/** As ARMADURAS PINTADAS (assets/armaduras.json, casca.js): a lista de desenhos ([] sem o arquivo). */
export async function carregarArmaduras() {
  try {
    const r = await fetch('assets/armaduras.json', { cache: 'no-store' });
    if (!r.ok) return [];
    const j = await r.json();
    return Array.isArray(j?.desenhos) ? j.desenhos.filter((d) => d && typeof d.id === 'string' && d.partes && typeof d.partes === 'object') : [];
  } catch { return []; }
}

/**
 * As RAÇAS (assets/racas.json, raca.js): { racas: a lista, na ordem do arquivo ([] sem ele:
 * só o humano); humano: os OUTROS CORPOS do humano (hoje, `feminino`), ou null }.
 */
export async function lerRacas() {
  try {
    const r = await fetch('assets/racas.json', { cache: 'no-store' });
    if (!r.ok) return { racas: [], humano: null };
    const j = await r.json();
    return {
      racas: Array.isArray(j?.racas) ? j.racas.filter((x) => x && typeof x.id === 'string').slice(0, 9) : [],
      humano: j?.humano && typeof j.humano === 'object' ? j.humano : null,
    };
  } catch { return { racas: [], humano: null }; }
}
export const carregarRacas = async () => (await lerRacas()).racas;

async function carregarModelo(nome) {
  try {
    const r = await fetch(`assets/modelos/${nome}.json`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const m = await r.json();
    if (!Array.isArray(m?.pecas) || !(m.bloco > 0)) throw new Error('não é um modelo de blocos');
    return m;
  } catch (e) {
    console.warn(`[modelo] não consegui ler assets/modelos/${nome}.json:`, e.message);
    return null;
  }
}

/**
 * A decoração da masmorra, de `assets/decor.json` — gravada pelo editor de
 * cenas (`trhee_js_scene_editor`).
 *
 * Falhar aqui NÃO derruba o jogo: ele abre sem decoração, com o motivo no
 * console. Uma masmorra sem barril é jogável; uma tela preta não é. Mas o
 * `console.warn` não é opcional — "faltou e ninguém viu" é o defeito que faria
 * alguém procurar o bug no editor enquanto o arquivo nem estava sendo servido.
 */
/**
 * O RASCUNHO DO EDITOR DE MUNDO (25/11/2026; o dono: "tem um botão [testar] que poderia abrir o game localhost com o mapa novo
 * carregado"): com `?rascunho` no endereço e o jogo aberto pelo localhost, o mapa e a decoração vêm de `rascunho/` (o que está
 * na tela do editor, gravado lá pelo botão "testar no jogo" — a pasta fica fora do git), não de `assets/`. Nada é salvo nesse
 * modo (`Game.salvar` vira nada; o "novo jogo" não apaga o progresso; a morte não deixa mancha online) e o Mundo online fica
 * fechado: lá o servidor usa o mapa de verdade. Fora do localhost não faz nada.
 */
export function ehRascunho() {
  return typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('rascunho');
}
/** `assets/<nome>`, ou `rascunho/<nome>` no modo rascunho (faltando lá, o de `assets/`, com aviso) */
async function lerDoJogo(nome) {
  if (ehRascunho()) {
    const r = await fetch(`rascunho/${nome}`, { cache: 'no-store' }).catch(() => null);
    if (r?.ok) return r;
    console.warn(`[rascunho] sem rascunho/${nome} — usando assets/${nome}`);
  }
  return fetch(`assets/${nome}`, { cache: 'no-store' });
}

async function carregarDecor() {
  try {
    const r = await lerDoJogo('decor.json');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    // `grama`: a cor do chão do ar livre, escolhida no editor de cenas (a roda
    // de cor da placa de grama). Sem ela, os verdes de sempre do buildGrass.
    const grama = typeof d?.grama === 'string' && /^#[0-9a-f]{6}$/i.test(d.grama) ? d.grama : null;
    return { itens: Array.isArray(d?.itens) ? d.itens : [], grama };
  } catch (e) {
    console.warn('[decor] não consegui ler assets/decor.json — a masmorra abre vazia:', e.message);
    return { itens: [], grama: null };
  }
}

/**
 * O MAPA da masmorra, de `assets/mapa.json` — gravado pelo editor de cenas.
 *
 * O arquivo guarda VARIANTES e diz qual está ativa, para dar pra fazer uma
 * masmorra nova usando a atual de base sem perder a original.
 *
 * Devolve `null` quando não dá, e quem chama cai no `MAPA_DE_EMERGENCIA` do
 * `world.js` — a diferença para a decoração é que uma masmorra sem barril é
 * jogável e uma masmorra sem paredes não existe. Mas o `console.error` é
 * barulhento de propósito: abrir com um mapa DIFERENTE do que está no arquivo
 * é pior que não abrir, e é o tipo de coisa que se descobre meia hora depois.
 */
/**
 * O TAMANHO das peças (`assets/caixas-das-pecas.json`, medido nos .glb por
 * ferramentas/mapa-logico/medir-pecas.mjs): o mapa lógico tira dele o raio das pedras.
 * Sem ele, as pedras sem `colisao` no decor.json não barram (e o console grita).
 */
async function carregarCaixasDasPecas() {
  try {
    const r = await fetch('assets/caixas-das-pecas.json');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    console.error('[mapa] não consegui ler assets/caixas-das-pecas.json — as pedras ficam sem colisão:', e.message);
    return null;
  }
}

/** As animações dos bichos (assets/clipes-dos-bichos.json, medidas nos .glb por ferramentas/inimigos/medir-clipes.mjs). */
async function carregarClipesDosBichos() {
  try {
    const r = await fetch('assets/clipes-dos-bichos.json');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    console.warn('[bichos] não consegui ler assets/clipes-dos-bichos.json — uso as dos modelos:', e.message);
    return null;
  }
}

async function carregarMapa() {
  try {
    const r = await lerDoJogo('mapa.json');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    // a leitura (a variante ativa e o que é dela) é a do mapa lógico: o servidor lê igual
    const m = lerArquivoDoMapa(d);
    if (m.trocouAtivo) console.warn(`[mapa] "${d.ativo}" não existe no arquivo — usando "${m.nome}"`);
    // As mensagens e manchas online são gravadas com o nome do mapa: uma
    // mensagem deixada na `floresta` não pode aparecer dentro da rocha do `original`.
    Assets.mapaNome = m.nome;
    // o RELEVO desta variante (montarRelevo: sem ele, tudo plano), os espelhos d'água (js/agua.js)
    // e as TAGS de lugar (world.js, aplicarMarcos; faltando, valem as do código)
    Assets.relevo = m.relevo;
    Assets.agua = m.agua;
    Assets.zonas = m.zonas;   // as ZONAS de clima (o jardim: js/jardim.js)
    Assets.marcos = m.marcos;
    return m.linhas;
  } catch (e) {
    console.error('[mapa] não consegui ler assets/mapa.json — usando o mapa de '
      + 'EMERGÊNCIA embutido no world.js, que pode estar desatualizado:', e.message);
    return null;
  }
}

/**
 * O ANIMAL NUMA MALHA SÓ (11/10/2026). Os modelos vêm com uma malha animada POR MATERIAL (corpo,
 * cascos, olhos, chifres…: 5 a 8 por bicho), cada uma com o seu esqueleto — e cada esqueleto
 * manda todos os ossos para a placa a cada quadro. Com 7 bichos à vista eram 48 malhas com
 * ossos e 48 envios: numa GT 730 o "render" ficava em ~32 ms de CPU mesmo depois de as chamadas
 * de desenho caírem pela metade. Aqui, no carregamento (uma vez por espécie: todos os clones
 * herdam), as malhas viram UMA, com a cor de cada material nos VÉRTICES (são low poly, sem
 * textura) e um esqueleto só. Se as peças não casarem (textura, esqueletos diferentes), fica como veio.
 */
/**
 * O clone (`SkeletonUtils.clone`) dá um `Skeleton` novo a CADA malha, mesmo quando todas usam
 * os mesmos ossos — e cada um manda os ossos para a placa por conta própria, todo quadro. As
 * malhas de `cena` com os mesmos ossos (e as mesmas inversas) passam a dividir UM esqueleto.
 */
function umEsqueleto(cena) {
  const vistos = [];
  cena.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const igual = vistos.find((s) => s.bones.length === o.skeleton.bones.length && s.bones.every((b, i) => b === o.skeleton.bones[i]) && s.boneInverses.every((m, i) => m.equals(o.skeleton.boneInverses[i])));
    if (igual) o.skeleton = igual; else vistos.push(o.skeleton);
  });
}

/**
 * AS TRILHAS PARADAS DOS BICHOS (15/10/2026): ~80% das trilhas dos clipes dos animais
 * (Quaternius: ~1.400 por espécie, ~1.100 delas paradas) guardam o MESMO valor do começo ao
 * fim, igual à pose de repouso do osso — e o mixer as interpolava e aplicava todo quadro, em
 * cada bicho (a animação deles era ~12% da CPU do quadro com a CPU freada 8×, a conta de um
 * celular fraco). Sem elas o osso fica onde já está: nada muda na tela, nem nas transições (o
 * mixer mistura com o valor original o que nenhuma ação anima). SÓ NOS BICHOS: no manequim
 * UAL o código mexe nos ossos depois da animação (dedos, correções de pose), e sem a trilha
 * repondo o valor a cada quadro a mexida se acumularia.
 */
function semTrilhasParadas(clip, cena) {
  const tracks = clip.tracks.filter((t) => {
    const n = t.getValueSize(), v = t.values;
    for (let i = n; i < v.length; i++) if (Math.abs(v[i] - v[i % n]) > 1e-5) return true;
    const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name);
    const atual = THREE.PropertyBinding.findNode(cena, nodeName)?.[propertyName];
    if (!atual?.toArray) return true;
    const a = atual.toArray();
    return !(a.length === n && a.every((x, i) => Math.abs(x - v[i]) < 1e-4));
  });
  return tracks.length === clip.tracks.length ? clip : new THREE.AnimationClip(clip.name, clip.duration, tracks, clip.blendMode);
}

function fundirAnimal(cena, nome) {
  const malhas = [];
  cena.traverse((o) => { if (o.isSkinnedMesh) malhas.push(o); });
  if (malhas.length < 2) return;
  const base = malhas[0];
  const mesmoEsqueleto = (m) => m.skeleton.bones.length === base.skeleton.bones.length && m.skeleton.bones.every((b, i) => b === base.skeleton.bones[i])
    && m.skeleton.boneInverses.every((mt, i) => mt.equals(base.skeleton.boneInverses[i])) && m.bindMatrix.equals(base.bindMatrix) && m.parent === base.parent
    && m.position.equals(base.position) && m.quaternion.equals(base.quaternion) && m.scale.equals(base.scale);
  if (!malhas.every((m) => !Array.isArray(m.material) && !m.material.map && !m.material.transparent && mesmoEsqueleto(m))) {
    console.warn(`[animais] ${nome}: as malhas não casam — fica com ${malhas.length} peças`);
    return;
  }
  const geos = malhas.map((m) => {
    const g = new THREE.BufferGeometry(), n = m.geometry.attributes.position.count, c = m.material.color, cor = new Float32Array(n * 3);
    for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, m.geometry.attributes[k].clone());
    const propria = m.material.vertexColors ? m.geometry.attributes.color : null;
    for (let i = 0; i < n; i++) { cor[i * 3] = c.r * (propria?.getX(i) ?? 1); cor[i * 3 + 1] = c.g * (propria?.getY(i) ?? 1); cor[i * 3 + 2] = c.b * (propria?.getZ(i) ?? 1); }
    g.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    g.setIndex(m.geometry.index ? m.geometry.index.clone() : [...Array(n).keys()]);
    return g;
  });
  const geo = mergeGeometries(geos);
  if (!geo) { console.warn(`[animais] ${nome}: não deu para fundir — fica com ${malhas.length} peças`); return; }
  const mat = base.material.clone();
  mat.color.setRGB(1, 1, 1);
  mat.vertexColors = true;
  mat.name = 'animal';
  const unica = new THREE.SkinnedMesh(geo, mat);
  unica.name = `${nome}-fundido`;
  unica.position.copy(base.position); unica.quaternion.copy(base.quaternion); unica.scale.copy(base.scale);
  unica.castShadow = true; unica.receiveShadow = true;
  base.parent.add(unica);
  unica.bind(base.skeleton, base.bindMatrix);
  for (const m of malhas) m.removeFromParent();
}

export const Assets = {
  props: {},
  clips: {},
  baseScene: null,
  decor: [],
  caixasDasPecas: null,   // o tamanho de cada peça (assets/caixas-das-pecas.json; mapa-logico.js)
  clipesDosBichos: null,  // as animações de cada bicho e a duração delas (assets/clipes-dos-bichos.json; quadrupede.js)
  grama: null,   // a cor do chão do ar livre (decor.json), ou null = a de sempre
  mapa: null,
  mapaNome: 'emergencia',
  marcos: {},
  agua: [],
  relevo: null,  // as colinas da variante ativa (mapa.json → `relevo`): ver world.js    // as tags de lugar da variante ativa (mapa.json → `marcos`): ver world.js
  modelos: {},   // nome → modelo de blocos (MODELOS)
  animais: {},   // nome → { scene, clips } (ANIMAIS_MODELOS)
  empunhadura: {},   // arma de duas mãos → os ajustes da pegada (assets/empunhadura.json; character.js)
  armaduras: [],     // as armaduras PINTADAS (assets/armaduras.json; casca.js, guerreiro.js)
  racas: [],         // as RAÇAS (assets/racas.json; raca.js): o guerreiro com outra cor e proporções
  humano: null,      // os outros CORPOS do humano (`feminino`: raca.js `racaDe`), do mesmo arquivo
  modelagem: { corpos: {} },   // as edições da MALHA de cada corpo (assets/modelagem.json; modelagem.js)
  pinturas: new Map(),         // as imagens das folhas pintadas nos corpos (assets/pintura/; pintura.js): arquivo → imagem
  guerreiro: null,   // o corpo do jogador (guerreiro.js); faltando, todos usam o boneco antigo
  esculpidos: {},    // nome → a cena dos personagens feitos de fotos (esculpido.js)
  chefes: {},        // nome → a cena de um CHEFE DE ARQUIVO (CHEFES_DE_ARQUIVO; hidra.js)
  corpos: {},        // nome → um CORPO DE ARQUIVO (corpo-arquivo.js): a malha, os pesos e os ossos de um modelo pronto
  esqueletoInimigo: null,   // a malha low poly dos esqueletos inimigos (carregarEsqueletoInimigo; gear.js), ou null = os ossos do traje
  esqueletos: {},    // as JUNTAS corrigidas à mão (assets/esqueletos.json, a aba Esqueleto do editor): corpo → osso → [x, y, z] cm

  async load(onProgress = () => {}) {
    const loader = new GLTFLoader();
    const jobs = [
      ['char', 'UAL1', 'assets/characters/UAL1.glb'],
      ['char', 'UAL2', 'assets/characters/UAL2.glb'],
      ...PROPS.map((n) => ['prop', n, `assets/dungeon/${n}.glb`]),
      ...ANIMAIS_MODELOS.map((n) => ['animal', n, `assets/animais/${n}.glb`]),
      ['guerreiro', 'guerreiro', 'assets/corpos/esqueleto.glb'],   // o ESQUELETO do jogador (guerreiro.js): os 54 ossos e a paleta de cores — o corpo antigo e as armaduras do guerreiro.glb saíram (26/11/2026)
      ...ESCULPIDOS.map((n) => ['esculpido', n, `assets/esculpidos/${n}.glb`]),
      ...CHEFES_DE_ARQUIVO.map((n) => ['chefe', n, `assets/chefes/${n}.glb`]),
    ];
    dividirImagens(loader);   // a mesma imagem embutida em vários .glb: uma vez só na memória
    let done = 0;
    // (de 400 em 400 ms também: os MB andam enquanto um arquivo grande não termina)
    const avisar = () => onProgress(done / jobs.length, { feitos: done, total: jobs.length, bytes: bytesBaixados });
    const relogio = setInterval(avisar, 400);
    await Promise.all(jobs.map(async ([kind, name, url]) => {
      // um animal faltando não derruba o jogo: ele só não nasce (animais.js)
      const gltf = kind === 'animal' || kind === 'guerreiro' || kind === 'esculpido' || kind === 'chefe' ? await carregarGltf(loader, url).catch((e) => { console.warn(`[animais] sem ${url}:`, e.message); return null; }) : await carregarGltf(loader, url);
      if (!gltf) { done++; avisar(); return; }
      gltf.scene.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true; c.receiveShadow = true;
          if (c.material) { c.material.roughness = 1; c.material.metalness = 0; }
        }
      });
      if (kind === 'animal') {
        // a cor está no material (low poly, sem textura): escurecida para a noite,
        // como a natureza, uma vez por material
        const vistos = new Set();
        gltf.scene.traverse((c) => { if (c.isMesh && !vistos.has(c.material)) { vistos.add(c.material); c.material.color.multiply(new THREE.Color(0xb0b8b0)); } });
        fundirAnimal(gltf.scene, name);
        this.animais[name] = { scene: gltf.scene, clips: gltf.animations.map((c) => semTrilhasParadas(c, gltf.scene)) };
      } else if (kind === 'guerreiro') {
        this.guerreiro = gltf.scene;
      } else if (kind === 'esculpido') {
        this.esculpidos[name] = gltf.scene;
      } else if (kind === 'chefe') {
        this.chefes[name] = gltf.scene;
      } else if (kind === 'char') {
        for (const clip of gltf.animations) this.clips[clip.name] ??= clip;
        if (name === 'UAL1') this.baseScene = gltf.scene;
      } else this.props[name] = gltf.scene;
      done++; avisar();
    })).finally(() => clearInterval(relogio));
    // Depois dos glTF e antes de `new World(...)`, que é síncrono: assim o
    // mundo já encontra o mapa e a decoração prontos, e o boot não muda de forma.
    const [mapa, decor, caixas, clipes] = await Promise.all([carregarMapa(), carregarDecor(), carregarCaixasDasPecas(), carregarClipesDosBichos()]);
    this.caixasDasPecas = caixas;
    this.clipesDosBichos = clipes;
    this.empunhadura = await carregarEmpunhadura();
    this.armaduras = await carregarArmaduras();
    ({ racas: this.racas, humano: this.humano } = await lerRacas());
    this.esqueletos = await carregarEsqueletos();
    this.esqueletoInimigo = await carregarEsqueletoInimigo();
    this.corpos = await carregarCorpos(CORPOS_DE_ARQUIVO, this.esqueletos);
    this.modelagem = await carregarModelagem();
    this.pinturas = await carregarPinturas(this.modelagem);
    usarPenteados(await carregarPenteados());   // (os penteados editados na aba Cabelo do editor, por cima dos do código)
    for (const clip of await Promise.all(ANIMACOES.map(carregarAnimacao))) if (clip) this.clips[clip.name] = clip;
    this.mapa = mapa; this.decor = decor.itens; this.grama = decor.grama;
    for (const [nome, m] of await Promise.all(MODELOS.map(async (n) => [n, await carregarModelo(n)]))) {
      if (m) this.modelos[nome] = m;
    }
    this.tuneMaterials();
  },

  // Paleta mais fria e sombria para o cenário
  tuneMaterials() {
    for (const name of PROPS) {
      // A NATUREZA (pacote de floresta) mantém a cor da textura, só escurecida
      // para a noite: com o tom de pedra/madeira abaixo, as árvores sairiam
      // cinza-marrom, indistinguíveis das ruínas em volta.
      const natureza = /^(Tree|Bush|Grass|Rock)_/.test(name);
      // Os pacotes QUATERNIUS (prefixo do pacote no nome) têm a cor no próprio
      // material — o tronco low poly não tem textura nenhuma. Trocar a cor o
      // deixaria cinza; ela é MULTIPLICADA pelo mesmo tom da natureza (escurecer
      // para a noite). Uma vez por material: um material repetido em duas
      // malhas escureceria duas vezes.
      if (/^(megakit|vila|estilizada|arvores|natureza|plantio|gi|lp|jd)-/.test(name)) {
        const vistos = new Set();
        this.props[name].traverse((c) => {
          // As `gi-` são quase só CARTAS de pé (folhas, pétalas, espigas): com o sol a pino a
          // normal delas fica de lado para a luz e a planta sai preta no meio do capim claro.
          // As normais são puxadas para CIMA (sobra um pouco da faceta), e a planta recebe a
          // luz do chão onde está — como o capim.
          if (c.isMesh && name.startsWith('gi-') && !c.geometry.userData.normaisParaCima) {
            const n = c.geometry.attributes.normal, v = new THREE.Vector3();
            for (let i = 0; i < n.count; i++) {
              v.fromBufferAttribute(n, i).multiplyScalar(0.3); v.y += 1; v.normalize();
              n.setXYZ(i, v.x, v.y, v.z);
            }
            c.geometry.userData.normaisParaCima = true;
          }
          if (!c.isMesh || vistos.has(c.material)) return;
          vistos.add(c.material);
          // (as pedras `lp-` ficam com a cor do arquivo: escurecidas, saíam quase pretas no campo claro)
          // (as moitas `lp-Bush_` também: a cor delas já é a do capim; e as `jd-` do jardim, já na cor dele)
          if (!/^lp-(Rock|Bush)_|^jd-/.test(name)) c.material.color.multiply(new THREE.Color(0xa8b4a8));
        });
        continue;
      }
      const stone = /wall|floor|pillar|column|rubble|barrier/.test(name);
      const cor = natureza ? 0xa8b4a8 : stone ? 0x6f6a66 : 0x8a8078;
      this.props[name].traverse((c) => { if (c.isMesh) c.material.color.setHex(cor); });
    }
    // A VEGETAÇÃO EM LAMBERT (06/10/2026): árvores, arbustos, mato e flores (categoria
    // `natureza`) já tinham rugosidade 1 e metal 0 — o brilho especular do MeshStandard
    // quase não aparece nelas, mas era pago em TODO pixel, para cada luz, em cada camada de
    // folha. Olhando o acampamento no Alto, as árvores de perto eram metade do quadro (o
    // teste do lugar do monitor: +112% sem elas). O Lambert ilumina a mesma cor difusa, mais
    // barato. Um material novo por material antigo (os repetidos continuam repetidos).
    const lambert = new Map();
    const paraLambert = (m) => {
      if (!m?.isMeshStandardMaterial) return m;
      if (!lambert.has(m)) {
        lambert.set(m, new THREE.MeshLambertMaterial({
          name: m.name, color: m.color, map: m.map, alphaMap: m.alphaMap, vertexColors: m.vertexColors,
          transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, depthWrite: m.depthWrite,
          emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity, flatShading: m.flatShading,
        }));
      }
      return lambert.get(m);
    };
    for (const name of PROPS) {
      if (categoriaDaPeca(name) !== 'natureza' || !this.props[name]) continue;
      this.props[name].traverse((c) => {
        if (c.isMesh) c.material = Array.isArray(c.material) ? c.material.map(paraLambert) : paraLambert(c.material);
        // as `gi-` (normais para cima, ver acima): o material de dois lados VIRA a normal na
        // face de trás, e ela apontaria para o chão — metade de cada carta sairia preta. Aqui
        // os dois lados recebem a mesma luz.
        if (c.isMesh && name.startsWith('gi-')) for (const m of [c.material].flat()) {
          if (m.customProgramCacheKey() === 'gi-normal') continue;
          m.onBeforeCompile = (sh) => {
            sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n\tnormal = normalize( vNormal );');
          };
          m.customProgramCacheKey = () => 'gi-normal';
        }
      });
    }
    this.baseScene.traverse((c) => {
      if (c.isMesh) {
        c.material.roughness = 0.85; c.material.metalness = 0.1;
        c.material.color.setHex(c.material.name === 'M_Joints' ? 0x1c1916 : 0x2f2925);
      }
    });
  },

  character() {
    const scene = cloneSkinned(this.baseScene);
    umEsqueleto(scene);
    const materials = [];
    scene.traverse((c) => {
      if (c.isMesh) { c.material = c.material.clone(); materials.push(c.material); c.frustumCulled = false; }
    });
    return { scene, materials };
  },

  // de novo, se o carregamento do começo falhou (o provador tenta outra vez)
  carregarGuerreiro() {
    this._guerreiro ??= new GLTFLoader().loadAsync('assets/corpos/esqueleto.glb')
      .then((gltf) => { this.guerreiro = gltf.scene; return true; })
      .catch((e) => { console.warn('[guerreiro] não carregou:', e.message); this._guerreiro = null; return false; });
    return this.guerreiro ? Promise.resolve(true) : this._guerreiro;
  },

  prop(name) { return this.props[name].clone(true); },

  meshInfo(name) {
    const root = this.props[name];
    root.updateMatrixWorld(true);
    let info = null;
    root.traverse((c) => { if (c.isMesh && !info) info = { geometry: c.geometry, material: c.material, matrix: c.matrixWorld.clone() }; });
    return info;
  },
};
