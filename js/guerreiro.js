// O GUERREIRO (03/10/2026) — o corpo do jogador, nos dois modos. O PROVADOR
// (Shift+G, `provador.js`) troca entre o sem armadura, as três armaduras dele e o
// boneco antigo; a escolha fica no navegador (`corpoGuardado`) e VIAJA no
// instantâneo (`c`, protocolo.js), para os outros verem o mesmo corpo.
//
// Um corpo novo para o jogador, vindo do "Low Poly Axe Warrior" (FBX da loja da
// Unity): o corpo nu em peças, as três armaduras dele (A1, A2, A3) e um esqueleto
// PRÓPRIO, de 54 ossos. DESDE 26/11/2026 (o dono: "o que importa são os 2 modelos do
// online, o masculino e o feminino"), do guerreiro.glb só ficou o ESQUELETO:
// assets/corpos/esqueleto.glb — os 54 ossos (a árvore, a pose de repouso, os
// inversos de ligação), a paleta de cores e dois triângulos minúsculos presos aos
// ossos (o three só monta o Skeleton de uma malha com pele; o segundo tem cor por
// vértice, para o material com cor existir — o que o corpo de arquivo usa). O corpo
// antigo e as armaduras saíram: os corpos de arquivo (o Masculino jovem e a Modelo 4)
// são o corpo; as peças `A1_`/`A2_`/`A3_`, as cascas pintadas e o couro moldado ficam
// sem matéria (o código os pula), até haver armaduras feitas nos corpos novos; a raça
// sem corpo próprio vira Humano (raca.js, `racaQueExiste`). Conferido: os dois corpos
// montados com o arquivo velho e com o novo saem iguais (malha, cor, pesos, ossos: 0).
//
// As animações continuam sendo as do manequim UAL: o boneco de sempre segue
// montado e animado (golpes, janelas de acerto, tudo igual), só que INVISÍVEL, e
// a cada quadro o esqueleto do guerreiro COPIA o dele — o "retarget ao vivo":
//
//   • os dois estão na pose T no arquivo; guardamos a orientação de cada osso
//     nessa pose (no espaço do `pivot`, o mesmo para os dois);
//   • a cada quadro, o quanto o osso UAL girou desde a pose T (D = agora · T⁻¹)
//     é aplicado ao osso par do guerreiro (D · T_guerreiro);
//   • o quadril leva também o deslocamento (pulo, rolamento, agachar),
//     na proporção da altura dos dois.
//
// Osso do guerreiro sem par (a coluna tem um a mais) fica na pose do arquivo,
// preso ao pai. As armas, que o jogo constrói para a mão do UAL, vão para a mão
// do guerreiro com a mesma pegada (`pegada`).
import * as THREE from 'three';
import { Assets } from './assets.js';
import { clone as cloneSkinned } from '../vendor/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';
import { LUGARES } from './ficha.js';
import { pecasDaCasca, desenhoDe } from './casca.js';
import { Gear } from './gear.js';
import { tingir, APARENCIA_PADRAO, aparenciaValida, lerAparencia, CABELOS, OLHOS, naPele, corDaPele } from './aparencia.js';
import { racaDe, proporcoesDe, deformar, deformadorDe, pecasDaRaca, moldarPeca, largoDoQueixo, rostoDaRaca, torsoCosturado, sobOBustoDe, temFeminino, corpoDeArquivo } from './raca.js';
import { PENTEADOS, penteadoDe, BARBAS, barbaDe, SOBRANCELHAS, sobrancelhaDe, geometriaDoPenteado, PeleEmVolta, aplicarMalhaDoCabelo, formasDoPenteado, malhaDoPenteado } from './penteado.js';
import { triangulosDe, pesos } from './ima.js';
import { ORIGENS, origemDaPeca, edicoesDoCorpo, chaveDoCorpo, juntasDaModelagem, aplicarModelagem, acrescentarTriangulos, modelagemAberta, aplicarLuzes, peleEmEdicao } from './modelagem.js';
import { geometriaDaFolha, texturaDaFolha, materialDaPintura, olhosApagados, olhosLisos, cascaDoOlho, uvEscura, uvClara, CORES_DO_MODELO, folhasAtivas, olhoDoCorpo, ordemDaFolha } from './pintura.js';
import { geometriaDosCilios, alisarOlhos, materialComBrilho } from './cilios.js';
import { geometriasDasPalpebras, PISCADA, proximaPiscada } from './piscada.js';
import { folhaDaBoca } from './boca.js';
import { folhaDaSombra } from './sombra.js';
import { moverMolas, comDesvio, JUNTAS_MAX } from './molas.js';
import { peleNova, PELE, TROCADAS, OSSOS_DO_CORPO } from './retopologia.js';
import { pecaDoArquivo, pecaDaArmadura, ossosDoArquivo, inversosDoArquivo, esqueletoCorrigido, rostoDaModelo, edicoesDoRosto, transplantarRosto, materialDaTextura, batomDoArquivo } from './corpo-arquivo.js';

// O CORPO, como viaja na rede (`c` do instantâneo): 'antigo' = o manequim UAL, ou o
// CÓDIGO DA ARMADURA — um dígito por lugar (ficha.js `LUGARES`: cabeça, peito, braços,
// pernas), 0 = nada ali, 1/2/3 = a peça do conjunto A1/A2/A3 do modelo. '0000' = nu,
// '0213' = sem elmo, peito da malha, braços de couro, pernas de placas (04/10/2026: a
// armadura vem do EQUIPAMENTO; antes vinha do provador, inteira).
// Depois de ':' vem a APARÊNCIA (aparencia.js: pele, cabelo, barba, olhos — 5 dígitos):
// '0100:21310'. Sem ela, a do modelo. Um 6º dígito na aparência é a RAÇA (raca.js), um 7º, a
// SOBRANCELHA (penteado.js), um 8º, o SEXO (raca.js `racaDe`), e um 9º, o BATOM (boca.js); com 11, o 10º e o 11º são
// o TOM de pele livre (aparencia.js `corDoTom`); com 12, o 12º é a dezena do CABELO; com 13, o 13º é a SOMBRA (sombra.js).
export const NU = '0000';
const CODIGO = /^[0-9]{4}(:(?:[0-9]{5,9}|[0-9]{11,13}|[0-9]{13}~[0-9]{3}(?:\.|[0-9a-f]{6}){4}))?$/;   // (a aparência com a extensão `~`: aparencia.js)
/** O corpo que veio da rede é válido? (os nomes de antes — 'nu', 'A1'… — ainda valem) */
export const corpoValido = (c) => c === 'antigo' || CODIGO.test(c) || ['nu', 'A1', 'A2', 'A3'].includes(c);
/** corpo → o argumento de `CharacterModel.usarGuerreiro` (false = boneco antigo; senão o código) */
export function armaduraDe(c) {
  if (c === 'antigo') return false;
  if (CODIGO.test(c)) return c;
  const velho = /^A([123])$/.exec(c ?? '');
  return velho ? velho[1].repeat(4) : NU;
}
/** O código da armadura a partir do que está vestido: { cabeca: 2, peito: 1, … } (conjuntos) */
export const codigoDaArmadura = (conjuntos) => LUGARES.map((l) => conjuntos[l] ?? 0).join('');

// O PROVADOR (Shift+G) só escolhe entre o guerreiro ('nu': veste o que está equipado)
// e o boneco antigo; a escolha fica neste navegador
const CHAVE = 'masmorra.provador';
export function corpoGuardado() {
  let c = null;
  try { c = localStorage.getItem(CHAVE); } catch { /* sem armazenamento */ }
  return c === 'antigo' ? 'antigo' : 'nu';
}
export function guardarCorpo(c) { try { localStorage.setItem(CHAVE, c); } catch { /* só não lembra */ } }
/** o corpo que um boneco está usando agora (o que vai na rede) */
export const corpoDe = (modelo) => (!modelo.guerreiro ? 'antigo' : modelo.guerreiro.armadura ?? NU);

// osso UAL → osso do guerreiro
export const PARES = {
  root: 'Root', pelvis: 'Hips', spine_01: 'Spine003', spine_02: 'Spine002', spine_03: 'Spine001',
  neck_01: 'Neck', Head: 'Head',
  thigh_l: 'Thighl', calf_l: 'Shinl', foot_l: 'Footl', ball_l: 'ToeL',
  thigh_r: 'Thighr', calf_r: 'Shinr', foot_r: 'Footr', ball_r: 'ToeR',
};
for (const [l, L, cot] of [['l', 'L', 'l'], ['r', 'R', 'r']]) {
  Object.assign(PARES, {
    [`clavicle_${l}`]: `Collar${L}`, [`upperarm_${l}`]: `Arm${L}`, [`lowerarm_${l}`]: `Elbow${L}`, [`hand_${l}`]: `Hand${L}`,
  });
  // os dedos: três falanges em cada um (os nomes do pacote misturam maiúsculas)
  const dedos = { thumb: `Thumb${cot}`, index: `Index${cot}`, middle: `Middle${cot}`, ring: `Ring${L}`, pinky: `Pinky${L}` };
  for (const [u, g] of Object.entries(dedos)) {
    PARES[`${u}_01_${l}`] = g; PARES[`${u}_02_${l}`] = `${g}001`; PARES[`${u}_03_${l}`] = `${g}002`;
  }
}

// o que é peça de armadura (o resto é o corpo): A1_…, A2_…, A3_… e os machados
const ARMADURA = /^A([123])_/;
// a que LUGAR cada peça de armadura pertence, pelo nome (o resto — Armor, ombreiras,
// cinto, bolsas, tanga — é do peito)
const LUGAR_DA_PECA = [['cabeca', /Helmet/i], ['bracos', /Forearm/i], ['pernas', /Boot|Pant|Knee|Thigh/i]];
export const lugarDaPeca = (nome) => LUGAR_DA_PECA.find(([, re]) => re.test(nome))?.[0] ?? 'peito';
// onde o cabelo que cai pelas costas pode POUSAR (penteado.js): o pescoço e o tronco — e a
// armadura do peito, que se soma em `vestir`
// (… e o busto e o top da raça, raca.js: as mechas que caem pela frente pousam neles)
const APOIO = /^(neck|Trapezius|Shoulder|Upper_Torso|Lower_Torso|hips)(_tingido)?$|^(busto|top)_/;
// AS ARMADURAS PINTADAS (casca.js, assets/armaduras.json): o lugar + conjunto que tem
// desenho NÃO usa as peças do pacote, e sim a casca pintada sobre o corpo

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

// O COURO QUE SE MOLDA AO CORPO (06/11/2026; o dono: "minha ideia é as atuais armaduras se modelarem ao corpo do player. As de couro
// no caso"): no CORPO DE ARQUIVO, as peças do conjunto de COURO — o Batedor: as `A1_` do modelo e a casca pintada do couro (a Túnica,
// `couro` no `vestir`) — deixam de ser as do guerreiro só afinadas pelas proporções. Cada ponto mede, NO GUERREIRO, a que distância
// (com sinal) está da pele dele; no corpo de arquivo vai à pele mais perto de onde as proporções e as juntas o puseram, a essa
// distância (pelo menos COURO_FOLGA: a calça e a bota do guerreiro eram a própria pele), e passa aos OSSOS da pele dali — veste como
// a pele. O deslocamento é ALISADO pelos vizinhos da peça (as fivelas e as bordas não amassam) e, no fim, o que ficou dentro da pele
// sai. Guardado por corpo e peça (`couroMoldado`).
const COURO = /^A1_/, PELE_DO_GUERREIRO = /^(head|Face|neck|Trapezius|Shoulder|Upper_Torso|Lower_Torso|hips|arm|Forearm|Hand|thigh|shin|Feet)$/;
// (COURO_FOLGA 0,8 cm: com 0,3 a pele facetada do corpo de arquivo furava o couro entre os pontos dele — o peito, a barriga, as coxas)
const COURO_FOLGA = 0.8, COURO_ALCANCE = 12, COURO_ALISA = 6;
const couroMoldado = new Map(), peleCoberta = new Map();
// (até quantos cm por fora do triângulo de pele o couro o cobre: a pele debaixo sai)
const COURO_COBRE = 4;
let peleDoGuerreiro = null;
export const ehCouro = (p) => COURO.test(p.name) || !!p.couro;
// (para conferir: quantas peças de couro já foram moldadas e o que a última fusão de corpo de arquivo viu)
export const couroVisto = { moldadas: () => couroMoldado.size, cobertos: () => [...peleCoberta.values()].map((l) => l.length), ultima: null };
function moldarCouro(geo, pecas, faixas, originais, ini, fim, ordem) {
  const arq = pecas.at(-1), base = arq.peleDoGuerreiro;
  if (!base?.length) return;
  // a pele do guerreiro (no modelo, como as peças foram feitas): uma vez
  const chaveG = base.map((p) => p.geometry.uuid).join();
  if (peleDoGuerreiro?.chave !== chaveG) peleDoGuerreiro = { chave: chaveG, pele: new PeleEmVolta(triangulosDe(base, ordem), COURO_ALCANCE) };
  const pg = peleDoGuerreiro.pele, P = geo.attributes.position.array, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  let pc = null;   // (a pele do corpo de arquivo, na fundida: só se alguma peça não estiver guardada)
  const peleDoCorpo = () => {
    if (pc) return pc;
    const canto = (i) => ({ p: new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), o: [0, 1, 2, 3].map((k) => si.getComponent(i, k)), w: [0, 1, 2, 3].map((k) => sw.getComponent(i, k)) });
    const tris = [];
    for (let i = ini; i + 2 < fim; i += 3) tris.push([canto(i), canto(i + 1), canto(i + 2)]);
    return (pc = new PeleEmVolta(tris, COURO_ALCANCE));
  };
  for (const [i, [a, b]] of faixas) {
    const chave = `${arq.name}|${pecas[i].name}|${b - a}`;
    let feito = couroMoldado.get(chave);
    if (!feito) {
      const O = originais.get(i), n = b - a, d = new Float32Array(n * 3), ossos = [];
      const pele = peleDoCorpo();
      // 1. cada ponto: a distância à pele do guerreiro e, no corpo, a pele mais perto de onde ele está agora
      for (let k = 0; k < n; k++) {
        const g = pg.sinal(O[k * 3], O[k * 3 + 1], O[k * 3 + 2]), dist = g ? g.s : null;
        const j = a + k, t = pele.sinal(P[j * 3], P[j * 3 + 1], P[j * 3 + 2]);
        if (!t) { ossos.push(null); continue; }
        ossos.push(pesos({ tri: pele.tris[t.i], bar: t.bar }));
        if (dist === null) continue;
        const fora = dist < -0.5 ? dist : Math.max(dist, COURO_FOLGA);
        d[k * 3] = t.qx + t.nx * fora - P[j * 3]; d[k * 3 + 1] = t.qy + t.ny * fora - P[j * 3 + 1]; d[k * 3 + 2] = t.qz + t.nz * fora - P[j * 3 + 2];
      }
      // 2. o ALISAR: os cantos no mesmo lugar são um ponto só; cada passo, metade do deslocamento vem dos vizinhos
      const lugar = new Map(), de = new Int32Array(n);
      for (let k = 0; k < n; k++) { const c = `${O[k * 3].toFixed(3)},${O[k * 3 + 1].toFixed(3)},${O[k * 3 + 2].toFixed(3)}`; if (!lugar.has(c)) lugar.set(c, lugar.size); de[k] = lugar.get(c); }
      const m = lugar.size, viz = Array.from({ length: m }, () => new Set()), soma = new Float32Array(m * 3), conta = new Float32Array(m);
      for (let k = 0; k + 2 < n; k += 3) for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) { viz[de[k + x]].add(de[k + y]); viz[de[k + y]].add(de[k + x]); }
      for (let k = 0; k < n; k++) { for (let e = 0; e < 3; e++) soma[de[k] * 3 + e] += d[k * 3 + e]; conta[de[k]]++; }
      let D = soma.map((v, q) => v / Math.max(1, conta[Math.floor(q / 3)])), D2 = new Float32Array(m * 3);
      for (let passo = 0; passo < COURO_ALISA; passo++) {
        for (let q = 0; q < m; q++) {
          const v = viz[q];
          for (let e = 0; e < 3; e++) { let s = 0; for (const r of v) s += D[r * 3 + e]; D2[q * 3 + e] = v.size ? 0.5 * D[q * 3 + e] + (0.5 * s) / v.size : D[q * 3 + e]; }
        }
        [D, D2] = [D2, D];
      }
      // 3. no lugar novo; o que ficou dentro da pele sai até a folga
      const pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) {
        const j = a + k;
        for (let e = 0; e < 3; e++) pos[k * 3 + e] = P[j * 3 + e] + D[de[k] * 3 + e];
        const t = pele.sinal(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
        if (t && t.s < COURO_FOLGA && t.s > -3) { pos[k * 3] += t.nx * (COURO_FOLGA - t.s); pos[k * 3 + 1] += t.ny * (COURO_FOLGA - t.s); pos[k * 3 + 2] += t.nz * (COURO_FOLGA - t.s); }
      }
      feito = { pos, ossos };
      if (couroMoldado.size > 80) couroMoldado.delete(couroMoldado.keys().next().value);
      couroMoldado.set(chave, feito);
    }
    P.set(feito.pos, a * 3);
    feito.ossos.forEach((w, k) => { if (w) { si.setXYZW(a + k, ...w.o); sw.setXYZW(a + k, ...w.p); } });
  }
  // 4. A PELE DEBAIXO DO COURO SAI (como no guerreiro, em que a calça e a bota são a pele): o músculo do corpo de arquivo saía
  // por entre os pontos do couro — 1 a 2,5 cm entre um e outro, que a folga não cobria sem inchar a roupa. O triângulo da pele com
  // couro a até COURO_COBRE cm por fora dos TRÊS cantos (um raio pela normal dele) vira um ponto, como o cortado da aba Modelo; na
  // beirada da roupa, onde algum canto não tem couro em cima, fica. Guardado pelo corpo e pelas peças de couro que ele veste
  const chaveP = `${arq.name}|${[...faixas.keys()].map((i) => pecas[i].name).sort().join(',')}`;
  let some = peleCoberta.get(chaveP);
  if (!some) {
    some = peleCobertaPor(P, ini, fim, [...faixas.values()], COURO_COBRE);
    if (peleCoberta.size > 80) peleCoberta.delete(peleCoberta.keys().next().value);
    peleCoberta.set(chaveP, some);
  }
  sumirPele(P, ini, some);
  geo.attributes.position.needsUpdate = true; si.needsUpdate = true; sw.needsUpdate = true;
}

/**
 * A PELE COBERTA (o couro, 06/11/2026; o cabelo, 08/11/2026): os triângulos da pele [ini, fim) — vértices, sem índice — com a malha
 * das `faixas` ([de, até) em vértices) a até `alcance` cm por FORA dos TRÊS cantos (um raio pela normal; sai um pouco de dentro: o
 * rente também conta) ou por DENTRO deles (a pele furou a malha de cima: o raio volta pela normal). `aceita(A, B, C, normal)` — sem
 * mexer nos vetores — escolhe os triângulos da pele que entram na conta. Devolve os deslocamentos (em vértices, a partir de `ini`).
 */
function peleCobertaPor(P, ini, fim, faixas, alcance, aceita = null, { tambem = null, soDeFora = false } = {}) {
  const some = [], tris = [];
  for (const [a, b] of faixas) for (let k = a; k + 2 < b; k += 3) tris.push(k);
  const grade = new Map(), C = 3, ch = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  tris.forEach((k, t) => {
    const lo = [0, 1, 2].map((e) => Math.floor(Math.min(P[k * 3 + e], P[k * 3 + 3 + e], P[k * 3 + 6 + e]) / C)), hi = [0, 1, 2].map((e) => Math.floor(Math.max(P[k * 3 + e], P[k * 3 + 3 + e], P[k * 3 + 6 + e]) / C));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const c = ch(x, y, z); let l = grade.get(c); if (!l) grade.set(c, (l = [])); l.push(t); }
  });
  const o = new THREE.Vector3(), dir = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3(), alvo = new THREE.Vector3(), raio = new THREE.Ray();
  const fora = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();   // (a normal da pele; as arestas do triângulo de cima)
  const visto = new Uint32Array(tris.length);
  let selo = 0;
  const coberto = () => {
    // (o segmento de o até o + dir·alcance: os triângulos de cima das casas que ele atravessa)
    const sel = ++selo, fimR = o.clone().addScaledVector(dir, alcance);
    const lo = [o.x, o.y, o.z].map((v, e) => Math.floor(Math.min(v, [fimR.x, fimR.y, fimR.z][e]) / C)), hi = [o.x, o.y, o.z].map((v, e) => Math.floor(Math.max(v, [fimR.x, fimR.y, fimR.z][e]) / C));
    raio.set(o, dir);
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const t of grade.get(ch(x, y, z)) ?? []) {
      if (visto[t] === sel) continue;
      visto[t] = sel;
      const k = tris[t];
      A.fromArray(P, k * 3); B.fromArray(P, k * 3 + 3); Cc.fromArray(P, k * 3 + 6);
      if (!raio.intersectTriangle(A, B, Cc, false, alvo) || alvo.distanceTo(o) > alcance) continue;
      // (`soDeFora`: só a malha de cima VIRADA PARA FORA — a que aparece. A camada de dentro do cabelo, virada para a cabeça, não se
      // desenha vista de fora: escondendo a pele por ela, via-se através da cabeça — 17/11/2026, a nuca do Preguiçoso cortado)
      if (soDeFora && e1.subVectors(B, A).cross(e2.subVectors(Cc, A)).dot(fora) <= 0) continue;
      return true;
    }
    return false;
  };
  for (let k = ini; k + 2 < fim; k += 3) {
    A.fromArray(P, k * 3); B.fromArray(P, k * 3 + 3); Cc.fromArray(P, k * 3 + 6);
    dir.subVectors(B, A).cross(alvo.subVectors(Cc, A)).normalize();
    if (!dir.lengthSq() || (aceita && !aceita(A, B, Cc, dir))) continue;
    fora.copy(dir);
    // (cada canto: a malha de cima por FORA da pele — o raio sai um pouco de dentro: o rente também conta — ou por DENTRO dela,
    // onde a pele a furou: o raio volta pela normal)
    const cantos = [A.clone(), B.clone(), Cc.clone()];
    let todos = cantosCobertos(cantos);
    // (`tambem(A, B, C, normal)`: outra direção — um Vector3 novo — em que o triângulo também tem de estar coberto; null = só a normal. Aí
    // vale mais que os cantos: o meio dele e o de cada aresta, nas duas direções — o cabelo espetado deixa ver entre as mechas)
    if (todos && tambem) {
      // (dos cantos CLONADOS: o `coberto` reaproveita A, B e Cc para o triângulo de cima)
      const [a, b, c] = cantos, d = tambem(a, b, c, fora);
      if (d) {
        const meios = [a.clone().add(b).multiplyScalar(0.5), b.clone().add(c).multiplyScalar(0.5), c.clone().add(a).multiplyScalar(0.5), a.clone().add(b).add(c).divideScalar(3)];
        todos = cantosCobertos(meios) && (dir.copy(d), cantosCobertos([...cantos, ...meios]));
      }
    }
    if (todos) some.push(k - ini);
  }
  return some;
  function cantosCobertos(vs) {
    for (const V of vs) {
      o.copy(V).addScaledVector(dir, -0.2);
      if (coberto()) continue;
      o.copy(V).addScaledVector(dir, 0.2); dir.negate();
      const dentro = coberto();
      dir.negate();
      if (!dentro) return false;
    }
    return true;
  }
}
/** Some com os triângulos da pele (os deslocamentos de `peleCobertaPor`): cada um vira um ponto no meio dele, como o cortado da aba Modelo. */
function sumirPele(P, ini, some) {
  for (const k of some) {
    const j = (ini + k) * 3;
    for (let e = 0; e < 3; e++) { const m = (P[j + e] + P[j + 3 + e] + P[j + 6 + e]) / 3; P[j + e] = P[j + 3 + e] = P[j + 6 + e] = m; }
  }
}

// O COURO CABELUDO SOME DEBAIXO DO CABELO (08/11/2026; o dono, com o Longo com Franja posto na Feminino: "a cabeça ficou com uma
// parte de trás exposta… se tem cabelo, as malhas da cabeça não renderizam"). O cabelo de MOLDE é uma casca de triângulos grandes: a
// expulsão (penteado.js `PeleEmVolta.expelir`) tira da pele os PONTOS dele, mas o calombo do crânio ainda furava o MEIO de um
// triângulo no cocuruto. Como a pele debaixo do couro (`peleCobertaPor`): o triângulo da cabeça com cabelo a até CABELO_COBRE cm por
// fora dos três cantos — ou por dentro, onde furou — vira um ponto. Só o alto e a nuca: acima de CABELO_ALTURA cm abaixo do topo, e
// sem o que olha para a frente (a normal passa de CABELO_FRENTE: a testa, debaixo da franja — entre as mechas se veria o buraco); a
// nuca (a normal para trás) desce até CABELO_NUCA. Só o MOLDE: os penteados de código não são cascas fechadas (sob uma crista ou um
// moicano se veria o buraco). Na fundida pronta (com as edições do corpo): o corpo de arquivo ou a peça `head` do guerreiro
const CABELO_COBRE = 3, CABELO_ALTURA = 10, CABELO_NUCA = 15, CABELO_FRENTE = 0.35;
function esconderCouroCabeludo(geo, peles, cabelo, ctx = null) {
  const P = geo.attributes.position.array;
  let n = 0;
  // (o que sumiu fica no ctx da modelagem: a aba Modelo refaz a vista pelo `aplicarModelagem`, que o some de novo)
  if (ctx) ctx.couroCabeludo = [];
  for (const [ini, fim] of peles) {
    let topo = -Infinity;
    for (let i = ini; i < fim; i++) if (Math.abs(P[i * 3]) < 15) topo = Math.max(topo, P[i * 3 + 1]);
    // (A NUCA VISTA DE BAIXO — 17/11/2026, o dono, com o Preguiçoso cortado curto atrás: "a nuca continua sem a textura, tá um vão". O
    // raio pela normal da nuca, que olha para trás, ainda achava o cabelo do alto passando atrás dela, a menos de CABELO_COBRE cm: a pele
    // sumia e, de baixo, via-se através da cabeça. Na nuca — abaixo do alto — o cabelo tem de cobrir os cantos também num raio inclinado
    // 45° PARA BAIXO: o cabelo que desce por trás cobre; o que termina acima, não)
    const some = peleCobertaPor(P, ini, fim, [cabelo], CABELO_COBRE, (A, B, C, normal) => {
      const y = (A.y + B.y + C.y) / 3;
      return normal.z < CABELO_FRENTE && (y > topo - CABELO_ALTURA || (normal.z < -0.4 && y > topo - CABELO_NUCA));
    }, { soDeFora: true, tambem: (A, B, C, normal) => (normal.z < -0.4 ? new THREE.Vector3(normal.x, normal.y - 1, normal.z).normalize() : null) });
    sumirPele(P, ini, some);
    ctx?.couroCabeludo.push([ini, some]);
    n += some.length;
  }
  geo.attributes.position.needsUpdate = true;
  geo.userData.couroCabeludo = n;   // (quantos sumiram: para conferir)
}

// A MALHA FUNDIDA (03/10/2026). O arquivo traz ~50 peças, cada uma uma SkinnedMesh
// com o próprio Skeleton de 54 ossos: vestido, um guerreiro eram ~30 chamadas de
// desenho (mais as da sombra) e ~30 texturas de ossos refeitas por quadro — e cada
// jogador remoto pagava o mesmo. As peças visíveis viram UMA malha com UM esqueleto:
// todas já estão na mesma ligação (o conversor garante), então basta renumerar os
// ossos de cada uma para a ordem única e juntar. A geometria de cada corpo ('nu',
// 'A1'…) é feita uma vez e DIVIDIDA por todos os guerreiros (não se descarta).
// Umas peças têm COR POR VÉRTICE e o GLTFLoader dá a elas um material à parte (o
// mesmo, com `vertexColors`): as outras ganham cor branca — o mesmo que não ter —
// e todas vão no material com cor de vértice.
const fundidas = new Map();
/** Esquece as malhas fundidas (o editor de armaduras, depois de mudar um desenho). */
export function esquecerFundidas() { for (const g of fundidas.values()) { g?.dispose(); for (const f of g?.userData.pinturas ?? []) f.geometry.dispose(); for (const p of g?.userData.palpebras ?? []) p.dispose(); g?.userData.cilios?.dispose(); } fundidas.clear(); }

// OS PLANOS DO ROSTO (20/10/2026): o rosto do modelo tem a normal POR FACE — cada triângulo na sua
// luz, e os vizinhos quase no mesmo plano saíam cada um num tom (o "quadriculado"; os puxões da
// modelagem pioram). Os vizinhos que cabem num plano (até `PLANO` graus do primeiro do grupo e da
// média dele) ganham UMA normal, a média pela área: o rosto lê como poucas faces grandes, e nenhum
// ponto se mexe (raça, modelagem, cortes e criados valem igual). Grupos crescem a partir dos maiores
// triângulos. `faixas`: os vértices das peças do rosto; `extrasDe`: os triângulos CRIADOS (do fim da
// malha) entram quando dois cantos deles são pontos do rosto. (O pescoço vai junto.)
export const PLANO = 20;
export function planosDoRosto(geo, faixas, extrasDe = null, graus = PLANO) {
  const P = geo.attributes.position.array, nor = geo.attributes.normal;
  if (!nor || geo.index || !faixas?.length) return;
  const chave = (v) => `${Math.round(P[v * 3] * 500)},${Math.round(P[v * 3 + 1] * 500)},${Math.round(P[v * 3 + 2] * 500)}`;
  const tris = [], doRosto = new Set();
  for (const [de, ate] of faixas) for (let v = de; v + 2 < ate; v += 3) { tris.push(v); for (let e = 0; e < 3; e++) doRosto.add(chave(v + e)); }
  if (extrasDe != null) for (let v = extrasDe; v + 2 < P.length / 3; v += 3) if ([0, 1, 2].filter((e) => doRosto.has(chave(v + e))).length >= 2) tris.push(v);
  const n = tris.length, N = new Float32Array(n * 3), area = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const v = tris[t] * 3, ux = P[v + 3] - P[v], uy = P[v + 4] - P[v + 1], uz = P[v + 5] - P[v + 2], wx = P[v + 6] - P[v], wy = P[v + 7] - P[v + 1], wz = P[v + 8] - P[v + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z);
    if (l < 1e-9) continue;   // (o triângulo cortado — os cantos no mesmo ponto — fica como está)
    area[t] = l / 2; N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l;
  }
  // os vizinhos: os triângulos que dividem uma aresta (pelos pontos, que se repetem a cada triângulo)
  const arestas = new Map(), viz = Array.from({ length: n }, () => []);
  for (let t = 0; t < n; t++) {
    const k = [0, 1, 2].map((e) => chave(tris[t] + e));
    for (let e = 0; e < 3; e++) {
      const a = k[e], b = k[(e + 1) % 3], ab = a < b ? `${a}|${b}` : `${b}|${a}`, l = arestas.get(ab);
      if (!l) { arestas.set(ab, [t]); continue; }
      for (const o of l) { viz[t].push(o); viz[o].push(t); }
      l.push(t);
    }
  }
  const lim = Math.cos((graus * Math.PI) / 180), grupo = new Uint8Array(n), fila = [];
  const cos = (o, x, y, z) => N[o * 3] * x + N[o * 3 + 1] * y + N[o * 3 + 2] * z;
  for (const s of [...tris.keys()].sort((a, b) => area[b] - area[a])) {
    if (grupo[s] || !area[s]) continue;
    grupo[s] = 1;
    const membros = [s];
    let sx = N[s * 3] * area[s], sy = N[s * 3 + 1] * area[s], sz = N[s * 3 + 2] * area[s];
    fila.push(s);
    while (fila.length) {
      for (const o of viz[fila.pop()]) {
        if (grupo[o] || !area[o]) continue;
        const l = Math.hypot(sx, sy, sz);
        if (cos(o, N[s * 3], N[s * 3 + 1], N[s * 3 + 2]) < lim || cos(o, sx / l, sy / l, sz / l) < lim) continue;
        grupo[o] = 1; membros.push(o); fila.push(o);
        sx += N[o * 3] * area[o]; sy += N[o * 3 + 1] * area[o]; sz += N[o * 3 + 2] * area[o];
      }
    }
    const l = Math.hypot(sx, sy, sz);
    for (const t of membros) for (let e = 0; e < 3; e++) nor.setXYZ(tris[t] + e, sx / l, sy / l, sz / l);
  }
  nor.needsUpdate = true;
}

// (`maquiagem`: as folhas da aparência — a sombra dos olhos, sombra.js, e os lábios com batom, boca.js —, pintadas como
// as da modelagem, mesmo no corpo sem edição)
// (`pele`: 'antiga' ou 'nova' força a pele do corpo feminino — a comparação lado a lado do editor; null = a de sempre)
// A PELE QUE A ARMADURA ESCONDE (26/11/2026; o dono: "esconder partes específicas do player, tipo o peitoral… e transformo o peitoral como
// torso"): os triângulos `tris` do corpo de arquivo (o lugar no arquivo dele; `de` = o 1º ponto dele na fundida) viram um ponto, os três cantos
// com a posição e os pesos do 1º — achatado e preso a um osso só, ele não reaparece quando o corpo anda
function esconderPele(geo, de, tris) {
  const P = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = P.count;
  for (const t of tris) {
    const v = de + t * 3;
    if (v + 2 >= n) continue;
    for (let q = 1; q < 3; q++) {
      P.setXYZ(v + q, P.getX(v), P.getY(v), P.getZ(v));
      for (let k = 0; k < 4; k++) { si.setComponent(v + q, k, si.getComponent(v, k)); sw.setComponent(v + q, k, sw.getComponent(v, k)); }
    }
  }
  P.needsUpdate = si.needsUpdate = sw.needsUpdate = true;
}
// OS CRIADOS QUE A ARMADURA LEVA (28/11/2026; o dono marcou "peitoral residual": "esses pedaços de malha podem sair quando consideramos essa
// região como peitoral"): os triângulos CRIADOS na aba Modelo não estão no arquivo do corpo — a armadura os acha pelo meio no modelo (`antes`,
// o `em` do recado), e eles somem no fim como a pele (`esconderPele`)
// A CAMADA DAS ARMADURAS DE ARQUIVO (28/11/2026; o dono: "malha de layer 1 — corpo vai sempre ficar atrás dela: se ele encostar numa malha
// do corpo, a malha do corpo vai sumir e ela vai prevalecer (a parte que tá sendo encostada apenas)"): cada ponto da fundida leva `camada`
// = quantos cm ele passa À FRENTE no teste de profundidade (a armadura da camada 1: CM_DA_CAMADA; a pele, 0). O material o leva para a
// câmera por essa medida AO LONGO DO RAIO dela — o lugar na tela não muda, só a profundidade: onde a pele encosta ou fura a peça por menos
// que isso, a peça vale, pixel a pixel; o resto não muda (esconder triângulos inteiros da pele, low poly, abria buraco no braço)
export const CM_DA_CAMADA = 1.5;
const comCamadas = new WeakSet();
export function comCamada(m) {
  if (!m || comCamadas.has(m)) return m;
  comCamadas.add(m);
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    antes?.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float camada;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nif ( camada != 0.0 ) { mvPosition.xyz += normalize( - mvPosition.xyz ) * camada * length( modelMatrix[ 0 ].xyz ); gl_Position = projectionMatrix * mvPosition; }');
  };
  m.customProgramCacheKey = () => `${chave?.call(m) ?? ''}|camada`;
  m.needsUpdate = true;
  return m;
}
function criadosQueSomem(ctx, meios) {
  if (!meios.length || ctx?.novosDe == null) return [];
  const A = ctx.antes, out = [], perto = (p, m) => Math.abs(p[0] - m[0]) < 0.01 && Math.abs(p[1] - m[1]) < 0.01 && Math.abs(p[2] - m[2]) < 0.01;
  for (let t = ctx.novosDe / 3; t < A.length / 9; t++) {
    const i = t * 9, m = [0, 1, 2].map((k) => (A[i + k] + A[i + 3 + k] + A[i + 6 + k]) / 3);
    if (meios.some((p) => perto(p, m))) out.push(t);
  }
  return out;
}
function geometriaFundida(chave, pecas, ordem, raca = null, inversos = null, elmo = false, penteado = null, edicoes = null, maquiagem = [], corOlhos = null, pele = null) {
  if (fundidas.has(chave)) return fundidas.get(chave);
  const comCor = pecas.some((p) => p.geometry.attributes.color);
  const geos = pecas.map((p) => {
    const g = p.geometry.clone();
    for (const nome of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'color'].includes(nome)) g.deleteAttribute(nome);
    if (comCor && !g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    g.morphAttributes = {};
    if (raca || p.raca) moldarPeca(g, p.name, p.raca ?? raca, elmo);   // (o que a raça muda NA PEÇA: as orelhas, a arcada, o queixo — a peça pode trazer a dela: o rosto da modelo 1, corpo-arquivo.js)
    // o osso i DESTA peça → o índice dele na ordem única
    const troca = p.skeleton.bones.map((b) => ordem.indexOf(b.name));
    const si = g.attributes.skinIndex, novo = new Uint16Array(si.count * 4);
    for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) novo[i * 4 + k] = Math.max(0, troca[si.getComponent(i, k)]);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(novo, 4));
    return g;
  });
  const todasComIndice = geos.every((g) => g.index), nenhuma = geos.every((g) => !g.index);
  const lista = (todasComIndice && !penteado) || nenhuma ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
  // O PENTEADO, a BARBA e as SOBRANCELHAS (penteado.js): desenhados aqui, sobre o corpo que
  // se está fundindo (o que cai pousa nas costas, no peito e na armadura). Vêm JÁ com as
  // proporções da raça e sem índice: entram por último, e o `deformar` para antes deles
  let doCorpo = 0;
  for (const g of lista) doCorpo += g.attributes.position.count;
  // (o CORPO DE ARQUIVO — corpo-arquivo.js, a última peça — não se deforma pela raça: as proporções dele só afinam as armaduras)
  // (… e as ARMADURAS DE ARQUIVO logo antes dele — corpo-arquivo.js `pecaDaArmadura`, também `semRaca`: vestidas no lugar. `fixa` = o fim
  // que nem a raça nem as juntas mexem; `fixaCorpo` = só o corpo: a pele dele, onde o couro se molda e onde vai a textura)
  const fixaCorpo = pecas.at(-1)?.semRaca ? lista.at(-1).attributes.position.count : 0;
  let fixa = 0;
  if (fixaCorpo) for (let i = pecas.length - 1; i >= 0 && pecas[i].semRaca; i--) fixa += lista[i].attributes.position.count;
  const cabelo = penteado && inversos ? geometriaDoPenteado({
    ...penteado, ordem, molas: true, deformador: deformadorDe(raca, ordem, inversos, pecas[0].bindMatrix), escala: proporcoesDe(raca).cabeca, rosto: rostoDaRaca(raca), largo: largoDoQueixo(raca), modelo: lista[0], mapa: pecas[0].material?.map,
  }) : null;
  // (onde cada forma do cabelo cai na malha fundida: a aba Cabelo do editor acende a escolhida e acha a clicada)
  const formasDoCabelo = cabelo?.userData.formas.map(([a, b]) => [doCorpo + a, doCorpo + b]) ?? null;
  // (as MOLAS do cabelo comprido — molas.js: as cadeias, os colisores e o desvio de cada ponto; o CorpoGuerreiro as move a cada quadro, `molas`)
  const molasDoCabelo = cabelo?.userData.molas ?? null;
  // (o COURO CABELUDO debaixo do cabelo de MOLDE some — `esconderCouroCabeludo`, depois das edições: onde cai o cabelo e onde cai a pele
  // da cabeça, o corpo de arquivo ou a peça `head`. Também na aba Modelo do editor — 08/11/2026, o dono marcou lá os triângulos que
  // "passam pelo cabelo", e no jogo eles já sumiam: o editor mostra o que o jogo mostra; para mexer na cabeça, "sem cabelo")
  const cobreCabeca = cabelo && formasDoPenteado(penteado?.id, penteado?.chave)?.some((f) => f[0] === 'molde') ? {
    cabelo: cabelo.userData.partes.cabelo.map((v) => doCorpo + v),
    peles: fixaCorpo ? [[doCorpo - fixaCorpo, doCorpo]] : (() => { const l = []; let de = 0; lista.forEach((g, i) => { const n = g.attributes.position.count; if (/^head(_tingido)?$/.test(pecas[i].name)) l.push([de, de + n]); de += n; }); return l; })(),
  } : null;
  let geo = (cabelo && mergeGeometries([...lista, cabelo])) || (mergeGeometries(lista) ?? null);
  // (a CAMADA de cada peça — `comCamada`, acima: a armadura de arquivo com camada leva os cm dela em cada ponto; o resto, 0 — e a PELE
  // que uma armadura vestida manda PARA TRÁS (`atras`, os triângulos dela no arquivo do corpo, `atrasCm`): negativa, desenhada mais longe da
  // câmera — a ponta dela que atravessa a peça some atrás da peça, e o resto, fora da peça, aparece como sempre; 29/11/2026, o dono: "uma
  // malha extensa, começa numa região que não tem armadura e atravessa a armadura, então essa ponta que atravessa pode desaparecer")
  if (geo && pecas.some((p) => p.camada > 0 || p.atras?.length)) {
    const c = new Float32Array(geo.attributes.position.count);
    let de = 0;
    lista.forEach((g, i) => { const n = g.attributes.position.count; if (pecas[i].camada > 0) c.fill(pecas[i].camada * CM_DA_CAMADA, de, de + n); de += n; });
    const deCorpo = doCorpo - fixaCorpo;
    if (fixaCorpo && !geo.index) for (const p of pecas) for (const t of p.atras ?? []) { const v = deCorpo + t * 3; if (v + 2 < doCorpo) c.fill(-(p.atrasCm || 4), v, v + 3); }
    geo.setAttribute('camada', new THREE.BufferAttribute(c, 1));
  }
  // (O COURO no corpo de arquivo — `moldarCouro`, abaixo: onde cada peça dele cai na fundida e os pontos dela como o guerreiro os tem)
  const couro = new Map(), couroOriginal = new Map();
  if (fixa) couroVisto.ultima = { pele: pecas.at(-1).peleDoGuerreiro?.length ?? null, indice: !!geo?.index, couro: pecas.filter(ehCouro).map((p) => p.name) };
  if (geo && fixa && pecas.at(-1).peleDoGuerreiro && !geo.index) {
    let de = 0;
    lista.forEach((g, i) => { const n = g.attributes.position.count; if (i < pecas.length - 1 && ehCouro(pecas[i])) { couro.set(i, [de, de + n]); couroOriginal.set(i, g.attributes.position.array.slice()); } de += n; });
  }
  // A MODELAGEM (modelagem.js), só quando o corpo tem edição (ou a aba Modelo do editor está
  // aberta): de onde veio cada vértice (`origem`) e onde ele estava no MODELO, antes da raça
  // (`antes`: é onde o pincel guarda o centro), e as juntas no espaço da malha (os pivôs). A BOCA
  // pintada também precisa disso (sem edição, a malha continua bit a bit a de sempre)
  const comModelo = geo && (edicoes || modelagemAberta() || maquiagem.length || pecas.at(-1)?.transplante) ? { ordem } : null;
  if (comModelo) {
    const n = geo.attributes.position.count, origem = new Uint8Array(n), antes = new Float32Array(n * 3);
    let k = 0;
    const pedaco = (P, o, de = 0, ate = P.length / 3) => { antes.set(P.subarray(de * 3, ate * 3), k * 3); origem.fill(o, k, k + ate - de); k += ate - de; };
    const inicio = pecas.map((p, i) => { const de = k; pedaco((lista[i] === geos[i] ? p.geometry : p.geometry.toNonIndexed()).attributes.position.array, ORIGENS.indexOf(origemDaPeca(p.name))); return de; });
    // (a FAIXA do corpo de arquivo — a última peça, a que traz `juntas` —, em triângulos: o Simplificar do editor acha
    // nela a peça do corpo também na versão LISA, que não tem o pedaço da textura; 01/11/2026)
    if (pecas.at(-1)?.juntas) comModelo.faixaDoArquivo = [inicio.at(-1) / 3, k / 3];
    // (o couro do bojo segue a pele do seio: raca.js — cada vértice dele, o vértice da pele de onde saiu)
    const top = pecas.findIndex((p) => p.geometry.userData.segue), pele = pecas.findIndex((p) => /^busto_/.test(p.name));
    if (top >= 0 && pele >= 0) {
      comModelo.segue = new Int32Array(n).fill(-1);
      pecas[top].geometry.userData.segue.forEach((j, i) => { if (j >= 0) comModelo.segue[inicio[top] + i] = inicio[pele] + j; });
      comModelo.folgaDoTop = pecas[top].geometry.userData.folga;
    }
    if (cabelo) for (const nome of ['cabelo', 'barba', 'sobrancelhas']) pedaco(cabelo.attributes.position.array, ORIGENS.indexOf(nome), ...cabelo.userData.partes[nome]);
    const volta = pecas[0].bindMatrix.clone().invert(), m = new THREE.Matrix4();
    // (a pele do peito que o seio cobre: os puxões feitos nela não fazem nada — raca.js `sobOBustoDe`)
    comModelo.sobOBusto = sobOBustoDe(raca);
    Object.assign(comModelo, { origem, antes, juntas: new Map(inversos ? ordem.map((nome, i) => [nome, new THREE.Vector3().setFromMatrixPosition(m.copy(inversos[i]).invert()).applyMatrix4(volta)]) : []) });
    // (no corpo de arquivo, os pivôs das partes são as juntas DELE)
    for (const [nome, v] of pecas.at(-1)?.juntas ?? []) comModelo.juntas.set(nome, v.clone());
  }
  for (const g of geos) g.dispose();
  cabelo?.dispose();
  // a RAÇA: as proporções dela na malha (raca.js), uma vez por corpo
  if (geo && raca) deformar(geo, raca, ordem, inversos, pecas[0].bindMatrix, doCorpo - fixa);
  // (no CORPO DE ARQUIVO as armaduras andam com as juntas dele — o esqueleto tem os inversos deste corpo, corpo-arquivo.js:
  // cada ponto delas mais o quanto os ossos dele andaram; a malha do arquivo já está no lugar)
  if (geo && fixa && pecas.at(-1).anda) {
    const anda = pecas.at(-1).anda, P = geo.attributes.position.array, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    for (let i = 0; i < doCorpo - fixa; i++) for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k), d = anda[si.getComponent(i, k)];
      if (w && d) { P[i * 3] += d.x * w; P[i * 3 + 1] += d.y * w; P[i * 3 + 2] += d.z * w; }
    }
    geo.attributes.position.needsUpdate = true;
  }
  // (o COURO se molda à pele do corpo de arquivo — depois das proporções e das juntas: é de onde ele parte)
  if (geo && couro.size) moldarCouro(geo, pecas, couro, couroOriginal, doCorpo - fixaCorpo, doCorpo, ordem);
  // (O ROSTO DA MODELO 1 no corpo de arquivo — corpo-arquivo.js: as edições dela na boca e nos olhos, o lugar e a costura —,
  // ANTES das edições deste corpo: o `base` da aba Modelo já o tem)
  const transplante = pecas.at(-1)?.transplante;
  if (geo && transplante && comModelo) {
    const faixa = (re) => { let de = 0; for (let i = 0; i < lista.length; i++) { const n = lista[i].attributes.position.count; if (re.test(pecas[i].name)) return [de, de + n]; de += n; } return null; };
    // (o transplante que falha não derruba o corpo: fica sem o rosto novo)
    try { geo = transplantarRosto(geo, comModelo, transplante, { face: faixa(/^Face/), olhos: faixa(/^Eyes/), arq: faixa(/^corpo_/) }); } catch (e) { console.warn('[rosto da modelo 1] falhou:', e); }
  }
  // (a pele que as ARMADURAS DE ARQUIVO escondem — `esconderPele`, acima: antes das edições, para a vista da aba Modelo; e no fim)
  const peleEscondida = fixaCorpo && !transplante && geo && !geo.index ? pecas.flatMap((p) => (p.esconde ? [...p.esconde] : [])) : [];
  if (peleEscondida.length) esconderPele(geo, doCorpo - fixaCorpo, peleEscondida);
  // … e as EDIÇÕES do corpo, por cima (a aba guarda também a malha de antes delas: `base`)
  if (comModelo) {
    // (a malha antes das edições: a aba Modelo refaz a vista dela, e a pintura projeta nela — pintura.js)
    comModelo.base = geo.attributes.position.array.slice();
    if (modelagemAberta()) geo.userData.modelagem = comModelo;
    aplicarModelagem(geo, edicoes, comModelo);
    // (os triângulos CRIADOS entram no fim: outra geometria, com o ctx crescido junto)
    geo = acrescentarTriangulos(geo, comModelo);
    // (os criados que as armaduras de arquivo vestidas levam junto — `criadosQueSomem`: somem no fim; a aba Modelo os tira da vista)
    comModelo.criadosQueSomem = fixaCorpo ? criadosQueSomem(comModelo, pecas.flatMap((p) => p.escondeCriados ?? [])) : [];
  }
  // (A MALHA DO CABELO editada no PINCEL da aba Cabelo — a `malha` do penteado, 09/11/2026: só nos pontos do cabelo, depois das edições do
  // corpo, antes do couro cabeludo sumir debaixo dele; o corpo não muda)
  const malhaDoCabelo = malhaDoPenteado(penteado?.id, penteado?.chave);
  if (geo && malhaDoCabelo && formasDoCabelo && !geo.index) aplicarMalhaDoCabelo(geo, malhaDoCabelo, formasDoCabelo, ordem);
  // (o couro cabeludo debaixo do cabelo de molde, no corpo como ficou — o transplante e os criados entram no FIM: as faixas valem)
  if (geo && cobreCabeca && !geo.index && cobreCabeca.cabelo[1] > cobreCabeca.cabelo[0]) esconderCouroCabeludo(geo, cobreCabeca.peles, cobreCabeca.cabelo, fixa ? comModelo : null);   // (a lista no ctx só no corpo de arquivo: no do guerreiro com busto, a PELE NOVA, abaixo, tira peças do meio e os números andam)
  // OS PLANOS DO ROSTO (acima), no rosto como ficou — antes das folhas, que tomam a luz da pele de baixo
  if (geo && !geo.index) {
    const rosto = [];
    let de = 0;
    lista.forEach((g, i) => { const n = g.attributes.position.count; if (/^(Face|head|neck)(_tingido)?$/.test(pecas[i].name)) rosto.push([de, de + n]); de += n; });
    planosDoRosto(geo, rosto, comModelo?.novosDe);
    geo.userData.rosto = rosto;
    if (comModelo) comModelo.rosto = rosto;   // (a aba Modelo do editor refaz os planos na vista)
  }
  // … e as LUZES escolhidas no editor (modelagem.js `aplicarLuzes`: o triângulo com a luz de outro), por cima dos planos
  if (comModelo && edicoes?.luzes?.length) aplicarLuzes(geo, edicoes.luzes, comModelo);
  // (o olho LISO com uma luz só em cada olho — cilios.js `alisarOlhos`: as facetas dele saíam claras e escuras)
  if (comModelo?.origem && edicoes?.olhosLisos) alisarOlhos(geo, comModelo.origem);
  if (comModelo) {
    // … e as FOLHAS da pintura (pintura.js), sobre o corpo como ficou: uma malha cada, presa aos mesmos ossos
    // (as da MAQUIAGEM por último — a da boca no fim: os lábios por cima de qualquer pintura do rosto)
    // (as folhas de MAQUIAGEM do corpo — o Esfumado — só quando escolhidas: `folhasAtivas`)
    const folhas = [...folhasAtivas(edicoes), ...maquiagem];
    if (folhas.length) geo.userData.pinturas = folhas.map((folha) => ({ folha, geometry: geometriaDaFolha(folha, geo, comModelo) })).filter((f) => f.geometry);
  }
  // AS PÁLPEBRAS (piscada.js), sobre o olho como ele ficou (a raça, a modelagem): a tampa da frente
  // da peça dos olhos, na cor de um ponto de pele da cabeça
  if (geo && !geo.index) {
    // (a cor da pálpebra é a de um ponto de pele da cabeça — sem a peça `head`, o corpo de arquivo, a do rosto)
    const io = pecas.findIndex((p) => /^Eyes(_tingido)?$/.test(p.name)), ic0 = pecas.findIndex((p) => /^head(_tingido)?$/.test(p.name)), ic = ic0 >= 0 ? ic0 : pecas.findIndex((p) => /^Face(_tingido)?$/.test(p.name));
    if (io >= 0 && ic >= 0 && !pecas[io].geometry.index) {
      const faixa = (i) => { let de = 0; for (let k = 0; k < i; k++) de += lista[k].attributes.position.count; return { de, n: lista[i].attributes.position.count }; };
      const cabeca = faixa(ic), uv = geo.attributes.uv;
      let pele = -1;
      for (let i = cabeca.de; i < cabeca.de + cabeca.n && pele < 0; i++) if (naPele(uv.getX(i), uv.getY(i))) pele = i;
      geo.userData.palpebras = geometriasDasPalpebras(geo, faixa(io), cascaDoOlho(pecas[io].geometry), pele);
    } else if (io < 0 && pecas.at(-1)?.juntas && comModelo?.faixaDoArquivo) {
      // (o corpo de ARQUIVO sem a peça dos olhos — a Feminino 4 lisa, 02/11/2026, o dono: "sabe onde estão os olhos, né? adiciona
      // a animação de piscada": o olho são os triângulos pintados da cor dele, os da folha da íris — pintura.js `olhoDoCorpo` —, e a
      // pálpebra vai na cor de um ponto de pele do corpo dele, um triângulo sem tinta)
      const olho = olhoDoCorpo(geo, comModelo, edicoes?.pinturas), [t0, t1] = comModelo.faixaDoArquivo;
      let pele = -1;
      if (olho?.size) for (let t = t0; t < t1 && pele < 0; t++) if (!olho.has(t) && !comModelo.pintados?.has(t)) pele = t * 3;
      if (olho?.size) geo.userData.palpebras = geometriasDasPalpebras(geo, { tris: olho }, null, pele);
    }
  }
  // OS CÍLIOS-DELINEADO, a ÍRIS e as CORES DO OLHO (cilios.js, `cilios`, `iris` e `olhoCor` no corpo): sobre o olho como ele ficou
  if (geo && !geo.index && (edicoes?.cilios || edicoes?.iris || edicoes?.olhoCor) && comModelo?.origem) {
    const io = pecas.findIndex((p) => /^Eyes(_tingido)?$/.test(p.name));
    if (io >= 0) geo.userData.cilios = geometriaDosCilios(geo, comModelo.origem, { cilios: edicoes.cilios, iris: edicoes.iris, olhoCor: edicoes.olhoCor }, { escuro: uvEscura(pecas[io]), claro: uvClara(pecas[io]) }, corOlhos ?? undefined);
  }
  // A PELE NOVA (retopologia.js, 26/10/2026): no corpo FEMININO (o que tem busto), as peças da pele do tronco, dos
  // braços, das pernas e do pescoço — com o busto e os triângulos criados no corpo — viram UMA pele de anéis, feita
  // por cima de tudo (a raça e as edições: a forma é copiada). Com a aba Modelo do editor aberta editando as PEÇAS, não
  // (`peleEmEdicao`: 'antiga'); editando a pele nova, sim — e ela leva o que a aba precisa (`ctxNova`)
  let tirados = null;
  const querNova = pele ? pele === 'nova' : !modelagemAberta() || peleEmEdicao() === 'nova';
  if (geo && !geo.index && inversos && PELE.ligada && proporcoesDe(raca).busto > 0.01 && querNova) {
    const nt = geo.attributes.position.count / 3, trocar = new Uint8Array(nt), faixas = new Map();
    let de = 0;
    lista.forEach((g, i) => {
      const n = g.attributes.position.count, nome = pecas[i].name.replace(/_tingido$/, '');
      if (TROCADAS.test(nome)) trocar.fill(1, de / 3, (de + n) / 3);
      if (!faixas.has(nome)) faixas.set(nome, [de, de + n]);
      de += n;
    });
    // (os triângulos CRIADOS na aba Modelo, no corpo ou no busto, presos a um osso do corpo: são parte da forma)
    if (comModelo?.novosDe != null) {
      const si = geo.attributes.skinIndex.array, sw = geo.attributes.skinWeight.array, oc = ORIGENS.indexOf('corpo'), ob = ORIGENS.indexOf('busto');
      for (let t = comModelo.novosDe / 3; t < nt; t++) {
        const v = t * 3, o = comModelo.origem[v];
        if (o !== oc && o !== ob) continue;
        let k = 0;
        for (let j = 1; j < 4; j++) if (sw[v * 4 + j] > sw[v * 4 + k]) k = j;
        if (OSSOS_DO_CORPO.test(ordem[si[v * 4 + k]] ?? '')) trocar[t] = 1;
      }
    }
    // onde está cada osso, como a raça o deixou (o eixo dos anéis)
    const ligacao = pecas[0].bindMatrix, volta = ligacao.clone().invert(), def = deformadorDe(raca, ordem, inversos, ligacao), mm = new THREE.Matrix4();
    const junta = (nome) => { const i = Math.max(0, ordem.indexOf(nome)); return def(new THREE.Vector3().setFromMatrixPosition(mm.copy(inversos[i]).invert()).applyMatrix4(volta), [i, 0, 0, 0], [1, 0, 0, 0]); };
    // (a pele nova que falha não derruba o corpo: fica a de antes)
    let r = null;
    try { r = peleNova(geo, { trocar, junta, faixa: (n) => faixas.get(n) ?? null, ctx: comModelo }); } catch (e) { console.warn('[pele nova] falhou; fica a pele de antes:', e); }
    if (r) {
      if (geo.userData.rosto) r.geo.userData.rosto = geo.userData.rosto.map(([a, b]) => [a - r.removidos(a), b - r.removidos(b)]);
      tirados = r.removidos;
      geo.dispose();
      geo = r.geo;
      // A CAMADA DA PELE NOVA (`edicoes.nova`, editada na aba Modelo com "pele nova"): o que a modelagem precisa saber da
      // malha nova — de onde veio cada vértice e onde estava no MODELO (pela pele de baixo em que caiu) — e as edições por cima
      if (comModelo && r.antes) {
        const ctxNova = { ordem, origem: r.origem, antes: r.antes, juntas: comModelo.juntas, sobOBusto: comModelo.sobOBusto, rosto: geo.userData.rosto ?? [] };
        ctxNova.base = geo.attributes.position.array.slice();
        if (modelagemAberta() && !pele && peleEmEdicao() === 'nova') geo.userData.modelagem = ctxNova; else delete geo.userData.modelagem;
        if (edicoes?.nova) {
          aplicarModelagem(geo, edicoes.nova, ctxNova);
          geo = acrescentarTriangulos(geo, ctxNova);
          if (edicoes.nova.luzes?.length) aplicarLuzes(geo, edicoes.nova.luzes, ctxNova);
        }
      }
    }
  }
  if (geo && formasDoCabelo) geo.userData.formasDoCabelo = tirados ? formasDoCabelo.map(([a, b]) => [a - tirados(a), b - tirados(b)]) : formasDoCabelo;
  // (o corpo de arquivo COM TEXTURA — a Feminino 3, corpo-arquivo.js: o pedaço dele é o grupo do 2º material; o resto, e
  // os triângulos criados na aba Modelo, no fim, o 1º)
  if (geo && fixa && pecas.at(-1).textura && !tirados && !transplante) {
    const de = doCorpo - fixaCorpo, ate = doCorpo, n = geo.attributes.position.count;
    geo.clearGroups();
    if (de > 0) geo.addGroup(0, de, 0);
    geo.addGroup(de, ate - de, 1);
    if (n > ate) geo.addGroup(ate, n - ate, 0);
    geo.userData.textura = pecas.at(-1).textura;
  }
  if (peleEscondida.length && geo && !geo.index) esconderPele(geo, doCorpo - fixaCorpo, peleEscondida);
  if (comModelo?.criadosQueSomem?.length && !tirados && geo && !geo.index) esconderPele(geo, 0, comModelo.criadosQueSomem);
  if (geo) geo.userData.molas = molasDoCabelo;
  // (as molas: os atributos molaA/molaB na faixa do cabelo — postos AQUI, no fim: a pele nova refaz a malha só com o que conhece. O
  // cabelo vem logo depois do corpo; a pele nova tira vértices só do corpo)
  if (geo && molasDoCabelo?.desvio && !transplante) {
    const D = molasDoCabelo.desvio, n = geo.attributes.position.count, ini = doCorpo - (tirados ? tirados(doCorpo) : 0), A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    for (let v = 0; v < D.length / 8 && ini + v < n; v++) { A.set(D.subarray(v * 8, v * 8 + 4), (ini + v) * 4); B.set(D.subarray(v * 8 + 4, v * 8 + 8), (ini + v) * 4); }
    geo.setAttribute('molaA', new THREE.BufferAttribute(A, 4)); geo.setAttribute('molaB', new THREE.BufferAttribute(B, 4));
  }
  fundidas.set(chave, geo);
  return geo;
}

export class CorpoGuerreiro {
  constructor(modelo, armadura = null) {
    this.modelo = modelo;
    const cena = cloneSkinned(Assets.guerreiro);
    this.cena = cena;
    const mat = [];
    this.pecas = [];    // as SkinnedMesh do arquivo (só servem de matéria-prima para a fundida)
    this.rigidas = [];  // os machados do pacote, presos às mãos: nunca aparecem
    cena.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
      if (!mat.includes(o.material)) mat.push(o.material);
      (o.isSkinnedMesh ? this.pecas : this.rigidas).push(o);
    });
    // um material por boneco, para o clarão de dano não acender os outros
    const proprio = new Map(mat.map((m) => [m, m.clone()]));
    cena.traverse((o) => { if (o.isMesh) o.material = proprio.get(o.material); });
    this.materiais = [...proprio.values()];
    for (const m of this.materiais) {
      m.roughness = 0.85; m.metalness = 0;
      // o céu de agora (ceu.js), de leve: a armadura e o corpo tomam o tom do dia/noite
      if (Gear.env) { m.envMap = Gear.env; m.envMapIntensity = 0.5; }
      modelo.flashMats.push(m); modelo.baseEmissive.push(m.emissive.clone());
    }
    // o esqueleto ÚNICO da malha fundida: os ossos da cena, na ordem dela, com o
    // inverso de ligação de qualquer peça que use o osso (são todos iguais)
    const ossos = [];
    cena.traverse((o) => { if (o.isBone) ossos.push(o); });
    this.ordem = ossos.map((b) => b.name);
    const inversos = ossos.map((b) => {
      for (const p of this.pecas) { const i = p.skeleton.bones.findIndex((x) => x.name === b.name); if (i >= 0) return p.skeleton.boneInverses[i].clone(); }
      return new THREE.Matrix4();
    });
    // (o esqueleto com uma CÓPIA dos inversos: o corpo de arquivo troca os dele — corpo-arquivo.js —, e `this.inversos`
    // segue o do guerreiro: o das proporções e das juntas da malha)
    this.esqueleto = new THREE.Skeleton(ossos, inversos.map((m) => m.clone()));
    // (o desvio das juntas das MOLAS do cabelo: o uniforme do shader do corpo deste boneco — molas.js `comDesvio`)
    this.desvioDasMolas = { value: Array.from({ length: JUNTAS_MAX }, () => new THREE.Vector3()) };
    this.inversos = inversos;
    // (onde cada osso fica no arquivo: o corpo de ARQUIVO os move para as juntas dele, e a volta é para cá)
    this.ossosDeResto = ossos.map((b) => b.position.clone());
    // (a raça nos ossos ainda não: ela entra depois das medidas da pose T)
    this.vestir(armadura);

    // o manequim UAL some (corpo e traje), mas continua animando
    // — menos as ARMAS: trocado com o jogo rodando (o provador), a arma ainda está
    // na mão do UAL e vai para a do guerreiro logo depois (`usarGuerreiro`); escondê-la
    // aqui a deixava invisível na mão nova
    this.escondidos = [];
    const armas = new Set();
    for (const slot of [modelo.slotR, modelo.slotL, modelo.slotCostas]) slot?.traverse((o) => armas.add(o));
    modelo.scene.traverse((o) => { if (o.isMesh && o.visible && !armas.has(o)) { o.visible = false; this.escondidos.push(o); } });

    // a pose T dos dois, no espaço do pivot. A do UAL vem do manequim-FONTE
    // (Assets.baseScene, que nunca anima): o boneco pode estar no meio de um golpe
    // quando o provador troca o corpo.
    modelo.root.updateMatrixWorld(true);
    modelo.pivot.add(cena);
    const ual = modelo.scene;
    const fonte = Assets.baseScene;
    fonte.updateMatrixWorld(true);
    const fonteInv = new THREE.Matrix4().copy(fonte.matrixWorld).invert();
    ual.updateMatrix();
    const pivoInv = new THREE.Matrix4().copy(modelo.pivot.matrixWorld).invert();
    const noPivo = (o) => { o.updateWorldMatrix(true, false); return new THREE.Matrix4().multiplyMatrices(pivoInv, o.matrixWorld); };
    const naPoseT = (nome) => new THREE.Matrix4().multiplyMatrices(ual.matrix, fonteInv).multiply(fonte.getObjectByName(nome).matrixWorld);
    // a escala: o quadril do guerreiro na altura do quadril UAL (os pés no chão)
    const hipU = new THREE.Vector3().setFromMatrixPosition(naPoseT('pelvis'));
    const hipG = new THREE.Vector3().setFromMatrixPosition(noPivo(cena.getObjectByName('Hips')));
    cena.scale.setScalar(hipU.y / hipG.y);
    cena.updateMatrixWorld(true);

    this.ossos = [];   // na ordem da hierarquia (pai antes do filho)
    this.indice = new Map();
    cena.traverse((o) => {
      if (!o.isBone) return;
      const par = Object.entries(PARES).find(([, g]) => g === o.name)?.[0];
      const u = par ? ual.getObjectByName(par) : null;
      const e = {
        osso: o, pai: this.indice.get(o.parent) ?? null, u,
        restoLocal: o.quaternion.clone(),
        tG: new THREE.Quaternion(), tUinv: null, agora: new THREE.Quaternion(),
        mG: noPivo(o), mU: u ? naPoseT(par) : null,   // as matrizes inteiras da pose T (para a pegada)
      };
      e.mG.decompose(_v, e.tG, _s);
      if (u) { e.mU.decompose(_v, _q, _s); e.tUinv = _q.clone().invert(); }
      this.indice.set(o, e);
      this.ossos.push(e);
    });
    this.calibrarDedos();
    this.raizQ = new THREE.Quaternion();   // a orientação da cena do guerreiro no pivot
    this.hips = this.indice.get(cena.getObjectByName('Hips'));
    this.hipRestoU = hipU.clone();
    // o quadril do guerreiro na pose T, no espaço da cena DELE (a cena pode andar no pivot)
    this.hipRestoG = cena.worldToLocal(cena.getObjectByName('Hips').getWorldPosition(new THREE.Vector3()));
    this.hipRestoBase = this.hipRestoG.clone();
    this.proporcao = 1 / cena.scale.x;   // o deslocamento do UAL (em metros do pivot) na escala da cena
    this.pivoInv = new THREE.Matrix4();
    // A RAÇA NOS OSSOS (raca.js): a escala da cena sem raça, e os ossos que se afastam
    // para o lado (os braços com os ombros, as coxas com o quadril) — o lugar de cada um
    // na pose T e a direção "para o lado" vista do pai dele
    this.escalaBase = cena.scale.x;
    this.altura = 1;
    this.maos = 1;   // a escala do osso de cada mão (os dedos herdam)
    this.ossosDasMaos = ['HandL', 'HandR'].map((n) => cena.getObjectByName(n));
    const ladoCena = cena.getObjectByName('ArmL').getWorldPosition(new THREE.Vector3()).sub(cena.getObjectByName('ArmR').getWorldPosition(new THREE.Vector3())).normalize();
    this.afastados = [['ArmL', 'ombros'], ['ArmR', 'ombros'], ['Thighl', 'quadril'], ['Thighr', 'quadril']].map(([nome, chave]) => {
      const osso = cena.getObjectByName(nome);
      const lado = ladoCena.clone().applyQuaternion(osso.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
      return { osso, chave, resto: osso.position.clone(), lado };
    });
    this.aplicarRaca();
  }

  // OS DEDOS (12/10/2026). Na pose do arquivo os dedos do guerreiro NÃO estão retos como
  // os do manequim: vêm ~40° dobrados (e a palma, virada de outro jeito). Copiar só "o
  // quanto o osso girou desde a pose T" dobrava por cima do que já estava dobrado — a mão
  // em garra, os dedos tortos em toda animação. Para os dedos a conta é outra: o dedo do
  // guerreiro fica, EM RELAÇÃO À PALMA DELE, como o do manequim está em relação à dele.
  //  - `R`: o giro que leva a palma do manequim à do guerreiro na pose T (a palma = o
  //    pulso e as bases do indicador, do médio e do mínimo);
  //  - `c`: o giro que põe o osso do dedo, na pose T, na direção em que o do manequim
  //    está (visto pela palma) — o "dedo reto" do guerreiro;
  //  - a cada quadro: dedo = Dmão · R · Dmão⁻¹ · Ddedo · R⁻¹ · c · (dedo na pose T).
  calibrarDedos() {
    const porU = new Map(this.ossos.filter((e) => e.u).map((e) => [e.u.name, e]));
    const P = (m) => new THREE.Vector3().setFromMatrixPosition(m);
    const palma = (h, i, m, k) => {
      const x = m.clone().sub(h).normalize(), n = i.clone().sub(h).cross(k.clone().sub(h)).normalize();
      const y = new THREE.Vector3().crossVectors(n, x).normalize();
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
    };
    for (const l of ['l', 'r']) {
      const mao = porU.get(`hand_${l}`), bases = ['index', 'middle', 'pinky'].map((d) => porU.get(`${d}_01_${l}`));
      if (!mao || bases.some((b) => !b)) continue;
      const R = palma(P(mao.mG), ...bases.map((b) => P(b.mG))).multiply(palma(P(mao.mU), ...bases.map((b) => P(b.mU))).invert());
      const Rinv = R.clone().invert();
      mao.D = new THREE.Quaternion();
      for (const d of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const f of [1, 2, 3]) {
        const e = porU.get(`${d}_0${f}_${l}`);
        // a direção do osso: dele ao seguinte (a ponta usa a do osso anterior até ela)
        const [de, ate] = f < 3 ? [e, porU.get(`${d}_0${f + 1}_${l}`)] : [porU.get(`${d}_02_${l}`), e];
        if (!e || !de || !ate) continue;
        const dG = P(ate.mG).sub(P(de.mG)).normalize(), dU = P(ate.mU).sub(P(de.mU)).normalize().applyQuaternion(R);
        const c = new THREE.Quaternion().setFromUnitVectors(dG, dU);
        e.dedo = { mao, R, K: Rinv.clone().multiply(c).multiply(e.tG) };
      }
    }
  }

  /** a raça do código vestido, no corpo do sexo dele (null = o humano do modelo) */
  get raca() { const a = lerAparencia(this.armadura?.split(':')[1]); return racaDe(a.raca, a.sexo); }

  // A raça nos ossos: a altura (a cena inteira, os pés no chão), os ossos afastados e o
  // tamanho das mãos. Devolve se a ALTURA ou as MÃOS mudaram — a pegada das armas depende
  // delas (`usarGuerreiro` as repõe).
  aplicarRaca() {
    if (!this.afastados) return false;   // (no construtor, antes das medidas)
    const p = proporcoesDe(this.raca), antes = this.altura * 1000 + this.maos;
    this.altura = p.altura;
    this.maos = p.maos;
    for (const o of this.ossosDasMaos) o?.scale.setScalar(p.maos);
    this.cena.scale.setScalar(this.escalaBase * p.altura);
    this.proporcao = 1 / this.cena.scale.x;
    // OS OSSOS: no lugar de sempre (com os ombros e o quadril da raça) — ou, no CORPO DE ARQUIVO (corpo-arquivo.js),
    // nas juntas DELE (as pernas mais longas, os ombros mais estreitos); o quadril que o `seguir` anda vai junto
    // (… e o esqueleto ganha os inversos de ligação DELE: a malha do arquivo está na forma verdadeira)
    const ossos = this.esqueleto.bones, arq = corpoDeArquivo(this.raca), inv = this.esqueleto.boneInverses;
    ossos.forEach((b, i) => b.position.copy(this.ossosDeResto[i]));
    if (arq) {
      const ligacao = this.pecas[0].bindMatrix;
      this.doArquivo ??= new Map();
      // (as JUNTAS ACOMPANHAM AS PARTES editadas na aba Modelo — modelagem.js `juntasDaModelagem`, 26/11/2026: o "Corpo inteiro →
      // tamanho" encolhia a malha e o ombro ficava; na animação o braço girava em volta do ombro antigo e entrava no tronco)
      const lida = lerAparencia(this.armadura?.split(':')[1]), partes = edicoesDoCorpo(lida.raca, lida.sexo)?.partes;
      const chave = partes && Object.keys(partes).length ? `${arq.nome}|${JSON.stringify(partes)}` : arq.nome;
      if (!this.doArquivo.has(chave)) {
        const ed = chave === arq.nome ? arq : { ...arq, ossos: juntasDaModelagem(arq.ossos, partes) };
        this.doArquivo.set(chave, { locais: ossosDoArquivo(ed, ossos, this.ordem, this.inversos, ligacao), inversos: inversosDoArquivo(ed, this.ordem, this.inversos, ligacao), quadril: ed.ossos.Hips });
      }
      const d = this.doArquivo.get(chave);
      d.locais.forEach((v, i) => { if (v) ossos[i].position.copy(v); });
      d.inversos.forEach((m, i) => inv[i].copy(m));
      if (d.quadril) this.hipRestoG.set(...d.quadril).applyMatrix4(ligacao);
    } else {
      // (as juntas CORRIGIDAS à mão — a aba Esqueleto do editor, assets/esqueletos.json: o osso vai para lá, a malha fica; a
      // raça afasta os ombros e o quadril a partir do lugar corrigido)
      const fix = this.correcao(), ligacao = this.pecas[0].bindMatrix;
      (fix?.inversos ?? this.inversos).forEach((m, i) => inv[i].copy(m));
      fix?.locais.forEach((v, i) => { if (v) ossos[i].position.copy(v); });
      for (const a of this.afastados) {
        const base = fix?.locais[ossos.indexOf(a.osso)] ?? a.resto;
        a.osso.position.copy(base).addScaledVector(a.lado, base.dot(a.lado) * (p[a.chave] - 1));
      }
      this.hipRestoG.copy(this.hipRestoBase);
      const h = fix?.anda[this.ordem.indexOf('Hips')];
      if (h) this.hipRestoG.add(h.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(ligacao)));
    }
    return antes !== this.altura * 1000 + this.maos;
  }

  /** As juntas do guerreiro corrigidas à mão (`Assets.esqueletos.guerreiro`; corpo-arquivo.js `esqueletoCorrigido`), feitas uma vez por correção — ou null. */
  correcao() {
    const c = Assets.esqueletos?.guerreiro, chave = c ? JSON.stringify(c) : '';
    if (this.correcaoFeita?.chave !== chave) {
      this.correcaoFeita = { chave, feita: c ? esqueletoCorrigido(c, this.esqueleto.bones, this.ordem, this.inversos, this.pecas[0].bindMatrix, this.ossosDeResto) : null };
    }
    return this.correcaoFeita.feita;
  }

  // a armadura dele: o CÓDIGO (um dígito por lugar, ver `NU`, e a aparência depois de ':');
  // null = sem armadura.
  // Cada peça do arquivo entra se o lugar dela pede o conjunto dela. Os machados do
  // pacote nunca aparecem (as armas são as do jogo).
  vestir(armadura) {
    armadura = armaduraDe(armadura ?? NU) || NU;
    this.armadura = armadura;
    this.alturaMudou = this.aplicarRaca();
    const aparencia = armadura.split(':')[1] ?? APARENCIA_PADRAO;
    for (const o of this.rigidas) o.visible = false;
    const desenho = (lugar, conj) => desenhoDe(Assets.armaduras, lugar, conj);
    // (o CORPO DE ARQUIVO — corpo-arquivo.js: a malha dele no lugar das peças do corpo; as armaduras ficam)
    const arq = corpoDeArquivo(this.raca);
    // (AS ARMADURAS DE ARQUIVO — assets.js, corpo-arquivo.js `pecaDaArmadura`: a malha vestida NESTE corpo para o lugar + conjunto do
    // código; onde há uma, nem a peça do pacote nem a casca pintada daquele lugar)
    const deArquivo = LUGARES.map((lugar, i) => arq?.armaduras?.[`${lugar}${armadura[i]}`] ?? null);
    const usadas = this.pecas.filter((o) => {
      // (o cabelo solto do modelo saiu do jogo, e a barba e as sobrancelhas dele são só a
      // matéria das do jogo: o PENTEADO, a BARBA e as SOBRANCELHAS desenhados, abaixo; o COLAR
      // — `Chain`, a corrente de plaquinha de soldado, 170 triângulos — saiu de todos os corpos, 19/10/2026)
      if (o.name === 'Hair' || o.name === 'Beard' || o.name === 'Eye_Brows' || o.name === 'Chain') return false;
      // (o QUADRIL vinha duas vezes — `hips`, a pele, e `hips_02`, a roupa de baixo, com os MESMOS pontos: 52 triângulos
      // um em cima do outro, e a de baixo, desenhada depois, é a que se via. 26/10/2026: a pele sai)
      if (o.name === 'hips' && this.pecas.some((p) => p.name === 'hips_02')) return false;
      const a = o.name.match(ARMADURA);
      if (!a) return !arq;
      const lugar = lugarDaPeca(o.name);
      return armadura[LUGARES.indexOf(lugar)] === a[1] && !desenho(lugar, a[1]) && !deArquivo[LUGARES.indexOf(lugar)];
    });
    // há ELMO? (uma peça de cabeça do pacote, ou um desenho nosso para a cabeça — o dígito
    // sozinho não diz: o couro não tem elmo.) Com ele, a raça não estica as orelhas
    const elmo = usadas.some((o) => ARMADURA.test(o.name) && lugarDaPeca(o.name) === 'cabeca') || !!desenho('cabeca', armadura[0]);
    // os nossos desenhos entram como mais peças da malha fundida
    // (a casca do conjunto de COURO — a Túnica do Batedor — se molda ao corpo de arquivo: `moldarCouro`)
    LUGARES.forEach((lugar, i) => { const d = desenho(lugar, armadura[i]); if (d && !deArquivo[i]) usadas.push(...pecasDaCasca(d, this.pecas).map((p) => (String(d.conjunto) === '1' ? { ...p, couro: true } : p))); });
    // a APARÊNCIA: as peças de pele e de olhos tingidas
    if (aparenciaValida(aparencia)) for (let i = usadas.length - 1; i >= 0; i--) {
      if (!usadas[i].isSkinnedMesh) continue;
      const t = tingir(usadas[i], aparencia);
      if (t) usadas[i] = t; else usadas.splice(i, 1);
    }
    // o OLHO DO MODELO apagado debaixo de uma folha pintada (pintura.js: o desenho velho aparecia nas bordas)
    // (o corpo de arquivo tem as edições DELE na aba Modelo: `chaveDoCorpo` = '<raça>:arquivo')
    const lida = lerAparencia(aparencia);
    let edicoes = edicoesDoCorpo(lida.raca, lida.sexo);
    // O ROSTO DA MODELO 1 no corpo de arquivo (corpo-arquivo.js, `rosto` no arquivo dele): a boca e os olhos da peça `Face`
    // do guerreiro (recortada) e a peça `Eyes`, tingidas como as dela; os OLHOS como os dela (lisos, cílios-delineado, íris,
    // cores — o que este corpo não diz, vale o da modelo 1)
    const doRosto = arq?.rosto ? edicoesDoCorpo(lida.raca, 1, true) : null;   // (as da feminina ANTIGA: o Feminino da Humana agora é a modelo 4)
    // O BATOM no corpo de arquivo SEM o rosto da modelo 1 (corpo-arquivo.js `batomDoArquivo`; sem batom, o Natural): pinta os lábios marcados no corpo
    // (`boca`; modelagem.js) — a fundida é guardada pelo código inteiro, com o dígito do batom
    if (arq && !arq.rosto && edicoes?.boca?.length) edicoes = { ...edicoes, batomNaBoca: batomDoArquivo(arq, aparencia, this.materiais.find((m) => m.vertexColors) ?? this.materiais[0]) };
    // AS CAMADAS ESCOLHIDAS NO JOGO (02/11/2026): a sobrancelha pintada, o delineado e a maquiagem do corpo de arquivo e as cores livres
    // deles — a extensão `~` do código (aparencia.js). Só quando o código a traz: no editor, o VER escolhe (na memória das edições)
    if (arq && !arq.rosto && edicoes && lida.extra) {
      const maquiagens = [...new Set((edicoes.pinturas ?? []).map((f) => f.maquiagem).filter(Boolean))];
      edicoes = { ...edicoes, sobrancelhaEscolhida: lida.pintada, delineadoEscolhido: lida.delineado, maquiagemEscolhida: maquiagens[lida.maquiagem - 1], sobrancelhaCor: lida.cores.pintada, delineadoCor: lida.cores.delineado };
    }
    if (arq?.rosto) {
      const face = this.pecas.find((o) => o.name === 'Face'), olho = this.pecas.find((o) => o.name === 'Eyes');
      const tinta = (o) => (aparenciaValida(aparencia) ? tingir(o, aparencia) ?? o : o);
      if (face) usadas.push(rostoDaModelo(tinta(face)));
      if (olho) usadas.push(tinta(olho));
      const herda = {};
      for (const k of ['olhosLisos', 'semOlhos', 'cilios', 'iris', 'olhoCor']) if (doRosto?.[k] !== undefined && edicoes?.[k] === undefined) herda[k] = doRosto[k];
      if (Object.keys(herda).length) edicoes = { ...(edicoes ?? {}), ...herda };
    }
    // (… ou SEM o olho do modelo — `semOlhos` no corpo, 24/10/2026, pedido do dono: era mal feito. A peça sai
    // inteira (o rosto debaixo dela é fechado) e o olho é a IMAGEM que o dono pôs numa folha; sem a peça não
    // há pálpebra: esse corpo não pisca)
    if (edicoes?.semOlhos) { const i = usadas.findIndex((x) => /^Eyes(_tingido)?$/.test(x.name)); if (i >= 0) usadas.splice(i, 1); }
    // (… ou LISOS — `olhosLisos`, pintura.js: só a plaquinha da frente de cada olho, sem textura, para o dono moldar)
    else if (edicoes?.olhosLisos) { const i = usadas.findIndex((x) => /^Eyes(_tingido)?$/.test(x.name)); if (i >= 0) usadas[i] = olhosLisos(usadas[i]); }
    else if (edicoes?.pinturas?.some((f) => f.apagaOlhos)) {
      const i = usadas.findIndex((x) => /^Eyes(_tingido)?$/.test(x.name));
      if (i >= 0) usadas.splice(i, 1, ...olhosApagados(usadas[i], usadas.find((x) => /^head(_tingido)?$/.test(x.name))));
    }
    // o que a RAÇA acrescenta (as presas do orc; o busto e o top do corpo feminino — só no
    // peito nu). O que é PELE (o busto) é tingido como ela — DEPOIS das peças do corpo: a
    // razão da cor da pele é uma só, e quem a mede são elas
    if (this.raca && !arq) for (const o of pecasDaRaca(this.raca, this.pecas, elmo, armadura[LUGARES.indexOf('peito')] !== '0')) {
      usadas.push(o.pele && aparenciaValida(aparencia) ? tingir(o, aparencia) : o);
      // (o busto é COSTURADO no peito: a pele debaixo dele sai e o buraco fecha até o pé dele — raca.js)
      const i = o.costura ? usadas.findIndex((x) => /^Upper_Torso(_tingido)?$/.test(x.name)) : -1;
      if (i >= 0) usadas[i] = torsoCosturado(usadas[i], o.costura);
    }
    // o PENTEADO, a BARBA e as SOBRANCELHAS (penteado.js): desenhados em código ao fundir o corpo
    const ap = lerAparencia(aparencia), cabelo = penteadoDe(this.raca, ap.cabelo), barba = barbaDe(this.raca, ap.barba), sobrancelha = sobrancelhaDe(this.raca, ap.sobrancelha), doPeito = desenho('peito', armadura[LUGARES.indexOf('peito')]);
    const peca = (nome) => this.pecas.find((o) => o.name === nome);
    // (no corpo de arquivo, só o cabelo — os penteados da lista dele —, e o Original é a cor do cabelo do modelo)
    const penteado = PENTEADOS[cabelo]?.formas || BARBAS[barba]?.formas || SOBRANCELHAS[sobrancelha]?.formas ? {
      id: cabelo, chave: chaveDoCorpo(ap.raca, ap.sexo), barba, sobrancelha, cor: CABELOS[ap.cor][1] ?? (arq ? arq.jogo?.cores?.cabelo : null), elmo, pecaDaBarba: peca('Beard'), pecaDaSobrancelha: peca('Eye_Brows'), pecaDoRosto: peca('Face'), pecaDaCabeca: peca('head'),
      apoio: usadas.filter((o) => APOIO.test(o.name) || (ARMADURA.test(o.name) && lugarDaPeca(o.name) === 'peito') || (doPeito && o.name.startsWith(`casca_${doPeito.id}_`))),
    } : null;
    // a peça do CORPO DE ARQUIVO entra por ÚLTIMO (a fundida a deixa fora das proporções da raça)
    if (arq) {
      const pecaArq = pecaDoArquivo(arq, aparencia, { ordem: this.ordem, inversos: this.inversos, esqueleto: this.esqueleto, ligacao: this.pecas[0].bindMatrix, material: this.materiais.find((m) => m.vertexColors) ?? this.materiais[0] });
      // (o transplante do rosto: os buracos dele e as edições da modelo 1 que caem na boca e nos olhos)
      if (arq.rosto) pecaArq.transplante = { buracos: arq.rosto, fem: edicoesDoRosto(doRosto) };
      // (as armaduras de arquivo logo antes dele: são do mesmo espaço, fora das proporções da raça — geometriaFundida, `fixa`)
      for (const a of deArquivo) if (a) usadas.push(pecaDaArmadura(a, { ordem: this.ordem, esqueleto: this.esqueleto, ligacao: this.pecas[0].bindMatrix, material: pecaArq.material }));
      usadas.push(pecaArq);
      // (o penteado de MOLDE mede o crânio DESTE corpo — penteado.js `cabeca()`; 06/11/2026, o "Lobo preguiçoso")
      if (penteado) penteado.corpo = pecaArq;
      // (e o COURO se molda a ele, medindo a distância de cada ponto à pele do GUERREIRO — `moldarCouro`)
      pecaArq.peleDoGuerreiro = this.pecas.filter((o) => PELE_DO_GUERREIRO.test(o.name));
    }
    // o material: o com cor de vértice, se alguma peça tem (ver geometriaFundida)
    // (uma peça TINGIDA tem cor mas guarda o material da original, que pode ser o sem cor
    // de vértice — nu, só com a aparência, a cor não aparecia: vale o material com cor)
    const comCor = usadas.some((o) => o.geometry.attributes.color);
    const material = (comCor && this.materiais.find((m) => m.vertexColors)) || (usadas.find((o) => o.geometry.attributes.color) ?? usadas[0])?.material;
    // atributos que não casam: o mergeGeometries devolve null, e as peças ficam soltas
    // (o BATOM — boca.js: os lábios, uma folha pintada no rosto; 0 = sem, nada muda)
    // (no corpo de arquivo, só com o rosto da modelo 1: a folha é projetada no `antes` dele, o do guerreiro)
    const boca = (!arq || arq.rosto) && aparenciaValida(aparencia) ? folhaDaBoca(ap.batom, ap.cores?.batom) : null;   // (a cor LIVRE do batom: a roda de cores)
    // (a SOMBRA dos olhos — sombra.js: uma folha esfumada em volta de cada olho; 0 = sem)
    const sombra = (!arq || arq.rosto) && aparenciaValida(aparencia) ? folhaDaSombra(ap.sombra) : null;
    // (a cor da ÍRIS desenhada em malha — cilios.js: a dos olhos da raça, ou a escolhida; no corpo de arquivo, o Original é a do modelo)
    const corOlhos = this.raca?.olhos ?? OLHOS[ap.olhos]?.[1] ?? (arq ? arq.jogo?.cores?.olhos : null) ?? null;
    // (`this.pele`: a versão da pele forçada neste boneco — a comparação lado a lado do editor; entra na chave da malha guardada)
    const geo = material ? geometriaFundida(this.pele ? `${armadura}|pele:${this.pele}` : armadura, usadas, this.ordem, this.raca, this.inversos, elmo, penteado, edicoes, [sombra, boca].filter(Boolean), corOlhos, this.pele ?? null) : null;
    for (const o of this.pecas) o.visible = !geo && usadas.includes(o);   // (sem a fundida, os desenhos, a aparência e a raça não aparecem)
    if (!geo) { if (this.fundida) this.fundida.visible = false; if (this.palpebras) this.palpebras.visible = false; if (this.cilios) this.cilios.visible = false; return; }
    // (o corpo com TEXTURA: a fundida com dois materiais — o do guerreiro e o da textura dele, um por boneco: o clarão de dano)
    let mats = material;
    if (geo.userData.textura) {
      if (this.matTextura?.userData.caminho !== geo.userData.textura) {
        this.matTextura = materialDaTextura(geo.userData.textura, material);
        this.matTextura.userData.caminho = geo.userData.textura;
        this.modelo.flashMats.push(this.matTextura); this.modelo.baseEmissive.push(this.matTextura.emissive.clone());
      }
      mats = [material, this.matTextura];
    }
    if (geo.attributes.camada) for (const m of [].concat(mats)) comCamada(m);   // (a armadura de arquivo com CAMADA: na frente da pele onde as duas se encostam)
    if (geo.attributes.molaA) for (const m of [].concat(mats)) comDesvio(m, this.desvioDasMolas);   // (as molas do cabelo: o desvio somado no shader, molas.js)
    if (!this.fundida) {
      this.fundida = new THREE.SkinnedMesh(geo, mats);
      this.fundida.name = 'guerreiro-fundido';
      this.fundida.frustumCulled = false; this.fundida.castShadow = true; this.fundida.receiveShadow = true;
      this.cena.add(this.fundida);
      this.fundida.bind(this.esqueleto, usadas[0].bindMatrix.clone());
    } else { this.fundida.geometry = geo; this.fundida.material = mats; }
    this.fundida.visible = true;
    this.vestirPinturas(geo, material, ap);
    this.vestirPalpebras(geo, material);
    this.vestirCilios(geo, material);
  }

  // OS CÍLIOS-DELINEADO (cilios.js): uma malha a mais, presa ao mesmo esqueleto, com o material do corpo
  // (a cor é um texel escuro da paleta) — o material de agora vem a cada quadro, no `piscar`; com as cores do olho que
  // BRILHAM (o atributo `brilho`), a cópia dele que emite luz (cilios.js `materialComBrilho`)
  vestirCilios(geo, material) {
    const g = geo.userData.cilios ?? null;
    if (!g) { if (this.cilios) this.cilios.visible = false; return; }
    if (!this.cilios) {
      const m = new THREE.SkinnedMesh(g, g.attributes.brilho ? materialComBrilho(material) : material);
      m.name = 'cilios'; m.frustumCulled = false; m.receiveShadow = true;
      this.cena.add(m);
      m.bind(this.esqueleto, this.fundida.bindMatrix);
      this.cilios = m;
    } else { this.cilios.geometry = g; this.cilios.material = g.attributes.brilho ? materialComBrilho(material) : material; }
    this.cilios.visible = true;
  }

  // AS PÁLPEBRAS (piscada.js): uma malha a mais, presa ao mesmo esqueleto e com o material do
  // corpo (o mesmo shader), que só é desenhada enquanto o olho pisca (`piscar`)
  vestirPalpebras(geo, material) {
    const etapas = geo.userData.palpebras ?? null;
    this.etapasDaPiscada = etapas;
    if (this.palpebras) this.palpebras.visible = false;
    if (!etapas || this.palpebras) return;
    const m = new THREE.SkinnedMesh(etapas[etapas.length - 1], material);
    m.name = 'palpebras'; m.frustumCulled = false; m.receiveShadow = true; m.visible = false;
    this.cena.add(m);
    m.bind(this.esqueleto, this.fundida.bindMatrix);
    this.palpebras = m;
    this.piscaEm = 0.5 + Math.random() * 4;   // (cada um no seu tempo)
  }

  // AS MOLAS DO CABELO (molas.js), a cada quadro, depois da animação (character.js `update`). É só desenho: se der erro, as molas
  // DESTE boneco desligam e o cabelo fica como na fase 1 — o laço do jogo não para
  molas(dt) {
    if (this.molasQuebradas) return;
    try { moverMolas(this, dt); } catch (e) {
      this.molasQuebradas = true;
      for (const v of this.desvioDasMolas.value) v.set(0, 0, 0);
      console.warn('[molas do cabelo] falharam, desligadas neste boneco:', e);
    }
  }

  // A PISCADA: de tempos em tempos a pálpebra desce, fica e sobe (os tempos: `PISCADA`), um
  // degrau por geometria. `fechados`: os olhos fecham e ficam (morto). A cada quadro, depois
  // do `seguir` (character.js)
  piscar(dt, fechados = false) {
    const m = this.palpebras, etapas = this.etapasDaPiscada, mat = [].concat(this.fundida?.material)[0];
    // (os cílios com o material de agora — o do jogador remoto é uma cópia, o do fantasma é translúcido — e só com o corpo)
    if (this.cilios) { this.cilios.material = !mat ? this.cilios.material : this.cilios.geometry.attributes.brilho ? materialComBrilho(mat) : mat; this.cilios.visible = !!this.fundida?.visible && !!this.fundida.geometry.userData.cilios; }
    if (!m) return;
    // (o fantasma, translúcido, não pisca: a pálpebra sairia translúcida por cima do olho)
    if (!etapas || !this.fundida.visible || mat.transparent) { m.visible = false; return; }
    const T = PISCADA;
    if (fechados) this.tPisca = Math.min((this.tPisca ?? 0) + dt, T.fecha);
    else if (this.tPisca != null) { this.tPisca += dt; if (this.tPisca >= T.fecha + T.parada + T.abre) { this.tPisca = null; this.piscaEm = proximaPiscada(); } }
    else if ((this.piscaEm -= dt) <= 0) this.tPisca = 0;
    const t = this.tPisca;
    const f = t == null ? 0 : t < T.fecha ? t / T.fecha : t < T.fecha + T.parada ? 1 : 1 - (t - T.fecha - T.parada) / T.abre;
    const k = Math.min(etapas.length, Math.ceil(f * etapas.length - 1e-6));
    if (k <= 0) { m.visible = false; return; }
    // (o material de AGORA do corpo: o jogador remoto troca o dele por uma cópia — remoto.js)
    m.geometry = etapas[k - 1]; m.material = mat; m.visible = true;
  }

  // A PINTURA (pintura.js): uma malha por folha do corpo, por cima da pele, presa ao mesmo
  // esqueleto; a imagem nas cores DESTE personagem (as tintas "pele", "olhos" e "cabelo")
  vestirPinturas(geo, material, ap) {
    this.pinturas ??= [];
    const folhas = geo.userData.pinturas ?? [], raca = this.raca;
    const cores = { pele: raca?.pele ?? corDaPele(ap) ?? CORES_DO_MODELO.pele, olhos: raca?.olhos ?? OLHOS[ap.olhos][1] ?? CORES_DO_MODELO.olhos, cabelo: CABELOS[ap.cor][1] ?? CORES_DO_MODELO.cabelo };
    folhas.forEach(({ folha, geometry }, i) => {
      const map = texturaDaFolha(folha, cores, Assets.pinturas, folha.maquiagem ? ap.cores?.maquiagem : folha.sobrancelha ? ap.cores?.pintada : folha.delineado ? ap.cores?.delineado : null);   // (a maquiagem, a sobrancelha e o delineado desenhados na cor livre)
      let m = this.pinturas[i];
      if (!map) { if (m) m.visible = false; return; }
      if (!m) {
        m = new THREE.SkinnedMesh(geometry, materialDaPintura(material, map));
        m.name = 'pintura'; m.frustumCulled = false; m.receiveShadow = true;
        this.cena.add(m);
        m.bind(this.esqueleto, this.fundida.bindMatrix);
        this.pinturas.push(m);
      } else { m.geometry = geometry; m.material.map = map; }
      m.renderOrder = ordemDaFolha(folha);   // (o delineado desenhado por cima da maquiagem)
      m.visible = true;
    });
    for (let i = folhas.length; i < this.pinturas.length; i++) this.pinturas[i].visible = false;
  }

  // devolve o boneco antigo, como estava
  remover() {
    const { modelo } = this;
    this.cena.removeFromParent();
    for (const o of this.escondidos) o.visible = true;
    for (const m of this.materiais) {
      const i = modelo.flashMats.indexOf(m);
      if (i >= 0) { modelo.flashMats.splice(i, 1); modelo.baseEmissive.splice(i, 1); }
    }
  }

  // depois do mixer: o esqueleto do guerreiro copia o do UAL
  seguir() {
    const { modelo } = this;
    modelo.pivot.updateWorldMatrix(true, false);
    modelo.scene.updateMatrixWorld(true);
    this.pivoInv.copy(modelo.pivot.matrixWorld).invert();
    for (const e of this.ossos) {
      const paiQ = e.pai ? e.pai.agora : this.raizQ;
      if (e.u) {
        // D = (UAL agora) · (UAL na pose T)⁻¹, e o guerreiro = D · (guerreiro na pose T)
        _m.multiplyMatrices(this.pivoInv, e.u.matrixWorld).decompose(_v, _q, _s);
        _q.multiply(e.tUinv);   // D: o giro desde a pose T
        if (e.D) e.D.copy(_q);  // (a mão guarda o dela: os dedos são medidos pela palma)
        if (e.dedo) e.agora.copy(e.dedo.mao.D).multiply(e.dedo.R).multiply(_q2.copy(e.dedo.mao.D).invert()).multiply(_q).multiply(e.dedo.K);
        else e.agora.copy(_q).multiply(e.tG);
        e.osso.quaternion.copy(paiQ).invert().multiply(e.agora);
      } else {
        e.agora.copy(paiQ).multiply(e.restoLocal);
      }
    }
    // o quadril: o deslocamento do UAL desde a pose T, no espaço do pai dele
    const h = this.hips;
    if (h?.u) {
      _v.setFromMatrixPosition(_m.multiplyMatrices(this.pivoInv, h.u.matrixWorld)).sub(this.hipRestoU)
        .multiplyScalar(this.proporcao).add(this.hipRestoG);
      const pai = h.osso.parent;
      pai.updateWorldMatrix(true, false);
      _m.copy(this.cena.matrixWorld).invert().multiply(pai.matrixWorld).invert();
      h.osso.position.copy(_v.applyMatrix4(_m));
    }
  }

  // a matriz local de uma arma no osso do guerreiro, a partir da pegada no osso UAL:
  // na pose T, a arma fica em relação à mão do guerreiro como ficava à do UAL
  // (a mesma orientação e o mesmo afastamento, medidos no osso UAL)
  pegada(ossoUal, matrizNoUal) {
    const e = this.indice.get(this.cena.getObjectByName(PARES[ossoUal]));
    const pU = new THREE.Vector3(), qU = new THREE.Quaternion(), sU = new THREE.Vector3();
    e.mU.decompose(pU, qU, sU);
    const uNaMaoG = new THREE.Matrix4().compose(new THREE.Vector3().setFromMatrixPosition(e.mG), qU, sU);
    // (as medidas da pose T são de antes da ALTURA e das MÃOS da raça: a arma fica do
    // tamanho dela)
    const k = 1 / (this.altura * (this.ossosDasMaos.includes(e.osso) ? this.maos : 1));
    const semAltura = new THREE.Matrix4().makeScale(k, k, k);
    return { osso: e.osso, matriz: semAltura.multiply(e.mG.clone().invert()).multiply(uNaMaoG).multiply(matrizNoUal) };
  }
}
