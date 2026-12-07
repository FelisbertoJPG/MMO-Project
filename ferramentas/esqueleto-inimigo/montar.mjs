// O ESQUELETO DOS INIMIGOS DE ARQUIVO (06/12/2026, T-037; o dono: "cria um esqueleto lowpoly pra usarmos
// no lugar dos esqueletos q tem hj em jogo").
//
// O .glb da Meshy vem SEM esqueleto, sem cor e sem UV, em pose T (de frente para +Z, o braço esquerdo
// em +X, como o manequim). Os esqueletos inimigos são o MANEQUIM UAL escondido com os ossos presos aos
// ossos dele (gear.js `buildSkeleton`; o character.js `fundirTraje` os junta numa malha com 1 osso por
// ponto). Esta ferramenta prepara a malha para isso:
//   1. escala para `altura` m, os pés no chão, o meio da caixa em x = z = 0;
//   2. ESTICA para as juntas do manequim: a altura por `mapaY` (tornozelo, joelho, quadril, o alto do
//      crânio) e o braço (acima de `bracoAcima`) pelo |x| em `mapaBraco` (ombro, cotovelo, pulso, dedos) —
//      sem isso o osso giraria em volta de uma junta fora do lugar dele;
//   3. reparte pelos OSSOS do manequim (as juntas lidas do `manequim`, na pose do arquivo): os pedaços
//      soltos da Meshy (cada mão, antebraço, úmero, pé, omoplata, a caixa das costelas) vão INTEIROS para o
//      osso da maioria dos triângulos (ou o de `pecas`); os pedaços grandes (a coluna + o crânio, a bacia +
//      as pernas) são cortados triângulo a triângulo pelo segmento de osso mais perto, com as regras da
//      `cabeca` e da `bacia`. O osso é RÍGIDO (como os de antes): o desmontar (desmontar.js) o separa
//      pelo mesmo osso;
//   4. grava `saida`: por osso, os pontos (m, no espaço do manequim na pose T) e os triângulos, em base64;
//      e o lugar das órbitas (`olhos`), onde o jogo põe o brilho.
// Com `--foto <png>`: a prancha de frente, de lado e de costas, cada osso de uma cor, e a cabeça de perto
// (o ponto vermelho = o olho).
//
// Uso: node ferramentas/esqueleto-inimigo/montar.mjs ferramentas/esqueleto-inimigo/esqueleto.json [--foto <png>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { prancha } from '../corpo-de-arquivo/foto.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arqCfg = process.argv[2];
if (!arqCfg) { console.error('uso: node ferramentas/esqueleto-inimigo/montar.mjs <config.json> [--foto <png>]'); process.exit(1); }
const iFoto = process.argv.indexOf('--foto');
const arqFoto = iFoto > 0 ? process.argv[iFoto + 1] : null;
const cfg = JSON.parse(fs.readFileSync(arqCfg, 'utf8'));

// ---------------------------------------------------------------- ler um .glb
function lerGlb(arq) {
  const buf = fs.readFileSync(arq);
  const jLen = buf.readUInt32LE(12);
  const J = JSON.parse(buf.subarray(20, 20 + jLen).toString('utf8'));
  const bOff = 20 + jLen, BIN = buf.subarray(bOff + 8, bOff + 8 + buf.readUInt32LE(bOff));
  const TIPOS = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
  const LARG = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const ler = (ai) => {
    const a = J.accessors[ai], v = J.bufferViews[a.bufferView], T = TIPOS[a.componentType];
    const ini = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * LARG[a.type];
    if (v.byteStride && v.byteStride !== LARG[a.type] * T.BYTES_PER_ELEMENT) throw new Error('bufferView intercalado: não previsto');
    return new T(BIN.buffer.slice(BIN.byteOffset + ini, BIN.byteOffset + ini + n * T.BYTES_PER_ELEMENT));
  };
  return { J, ler };
}

// ---------------------------------------------------------------- a malha da Meshy
const meshy = lerGlb(path.resolve(path.dirname(arqCfg), cfg.fonte));
if (meshy.J.meshes.length !== 1 || meshy.J.meshes[0].primitives.length !== 1) throw new Error('esperava UMA malha com UMA primitiva (o .glb da Meshy)');
const prim = meshy.J.meshes[0].primitives[0];
const P0 = meshy.ler(prim.attributes.POSITION), IDX = meshy.ler(prim.indices);
const N = P0.length / 3, NT = IDX.length / 3;

// 1. escala e lugar
const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P0[i * 3 + k]); mx[k] = Math.max(mx[k], P0[i * 3 + k]); }
const esc = cfg.altura / (mx[1] - mn[1]);
const cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;

// 2. esticar para as juntas do manequim (linha por partes entre os nós [de, para])
const porPartes = (nos, v) => {
  if (v <= nos[0][0]) return nos[0][1] + (v - nos[0][0]);
  for (let k = 1; k < nos.length; k++) {
    const [a0, b0] = nos[k - 1], [a1, b1] = nos[k];
    if (v <= a1) return b0 + (v - a0) * (b1 - b0) / (a1 - a0);
  }
  const [a, b] = nos[nos.length - 1];
  return b + (v - a);
};
const P = new Float32Array(N * 3);
for (let i = 0; i < N; i++) {
  const x = (P0[i * 3] - cx) * esc, y = (P0[i * 3 + 1] - mn[1]) * esc, z = (P0[i * 3 + 2] - cz) * esc;
  P[i * 3] = y > cfg.bracoAcima ? Math.sign(x) * porPartes(cfg.mapaBraco, Math.abs(x)) : x;
  P[i * 3 + 1] = porPartes(cfg.mapaY, y);
  P[i * 3 + 2] = z;
}

// ---------------------------------------------------------------- os pedaços soltos (solda pela posição)
const solda = new Map(), soldado = new Int32Array(N);
for (let i = 0; i < N; i++) {
  const k = `${Math.round(P0[i * 3] * 1e5)},${Math.round(P0[i * 3 + 1] * 1e5)},${Math.round(P0[i * 3 + 2] * 1e5)}`;
  if (!solda.has(k)) solda.set(k, i);
  soldado[i] = solda.get(k);
}
const pai = Int32Array.from({ length: N }, (_, i) => i);
const raiz = (i) => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; };
for (let t = 0; t < NT; t++) {
  const a = raiz(soldado[IDX[t * 3]]);
  for (const k of [1, 2]) { const b = raiz(soldado[IDX[t * 3 + k]]); if (b !== a) pai[b] = a; }
}
const pedacoDe = new Int32Array(NT);
const pedacos = new Map();   // raiz → { tris, min, max, soma }
for (let t = 0; t < NT; t++) {
  const r = raiz(soldado[IDX[t * 3]]);
  if (!pedacos.has(r)) pedacos.set(r, { tris: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
  const p = pedacos.get(r); p.tris.push(t); pedacoDe[t] = r;
  for (let k = 0; k < 3; k++) {
    const v = IDX[t * 3 + k];
    for (let e = 0; e < 3; e++) { p.min[e] = Math.min(p.min[e], P[v * 3 + e]); p.max[e] = Math.max(p.max[e], P[v * 3 + e]); }
  }
}

// ---------------------------------------------------------------- as juntas do manequim (pose do arquivo)
const ual = lerGlb(path.resolve(RAIZ, cfg.manequim)).J;
const paiNo = []; ual.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => (paiNo[c] = i)));
const mundo = [];
const matMundo = (i) => {
  if (mundo[i]) return mundo[i];
  const n = ual.nodes[i], m = new THREE.Matrix4();
  if (n.matrix) m.fromArray(n.matrix);
  else m.compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1])));
  return (mundo[i] = paiNo[i] === undefined ? m : matMundo(paiNo[i]).clone().multiply(m));
};
const J = {};
ual.nodes.forEach((n, i) => { J[n.name] = new THREE.Vector3().setFromMatrixPosition(matMundo(i)); });
const ponta = (de, dx, dy = 0) => J[de].clone().add(new THREE.Vector3(dx, dy, 0));
// os segmentos: osso → [de, até]
const SEG = {
  Head: [J.Head, new THREE.Vector3(J.Head.x, cfg.mapaY.at(-1)[1], J.Head.z)],
  neck_01: [J.neck_01, J.Head],
  spine_03: [J.spine_03, J.neck_01],
  spine_02: [J.spine_02, J.spine_03],
  spine_01: [J.spine_01, J.spine_02],
  pelvis: [J.pelvis, J.spine_01],
};
for (const [s, n] of [['l', 1], ['r', -1]]) {
  SEG['clavicle_' + s] = [J['clavicle_' + s], J['upperarm_' + s]];
  SEG['upperarm_' + s] = [J['upperarm_' + s], J['lowerarm_' + s]];
  SEG['lowerarm_' + s] = [J['lowerarm_' + s], J['hand_' + s]];
  SEG['hand_' + s] = [J['hand_' + s], ponta('hand_' + s, n * 0.2)];
  SEG['thigh_' + s] = [J['thigh_' + s], J['calf_' + s]];
  SEG['calf_' + s] = [J['calf_' + s], J['foot_' + s]];
  SEG['foot_' + s] = [J['foot_' + s], J['ball_leaf_' + s]];
}
const PERNA = /^(thigh|calf|foot)_/;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3();
const distSeg = (p, [a, b]) => {
  _a.subVectors(b, a); _b.subVectors(p, a);
  const t = Math.max(0, Math.min(1, _b.dot(_a) / _a.lengthSq()));
  return _p.copy(a).addScaledVector(_a, t).distanceTo(p);
};
const lado = (x) => (x > 0.02 ? 'l' : x < -0.02 ? 'r' : '');
const candidato = (osso, x) => { const s = osso.match(/_([lr])$/)?.[1]; return !s || s === lado(x); };

// 3. o osso de cada triângulo
const meio = (t) => {
  const c = new THREE.Vector3();
  for (let k = 0; k < 3; k++) { const v = IDX[t * 3 + k]; c.x += P[v * 3] / 3; c.y += P[v * 3 + 1] / 3; c.z += P[v * 3 + 2] / 3; }
  return c;
};
const maisPerto = (c, filtro = () => true) => {
  let melhor = null, d = Infinity;
  for (const [osso, seg] of Object.entries(SEG)) {
    if (!candidato(osso, c.x) || !filtro(osso)) continue;
    const e = distSeg(c, seg);
    if (e < d) { d = e; melhor = osso; }
  }
  return melhor;
};
const B = cfg.bacia;
const Q = cfg.queixo;
// `comPernas`: o pedaço da bacia + as pernas (nele não há coluna: o que não é perna é bacia)
const ossoDoTriangulo = (t, comPernas) => {
  const c = meio(t);
  if (comPernas) {
    // a bacia × as pernas: a regra da `bacia`, e o resto vai para a perna do lado
    if (c.y > B.acima || (Math.abs(c.x) < B.meio && c.y > B.meioAcima) || !lado(c.x)) return 'pelvis';
    return maisPerto(c, (o) => PERNA.test(o));
  }
  // a cabeça: acima de `cabeca`, e a mandíbula (na frente do pescoço, acima de `queixo.acima`)
  if (c.y > cfg.cabeca || (c.y > Q.acima && c.z > Q.frente)) return 'Head';
  return maisPerto(c, (o) => !PERNA.test(o) && o !== 'Head');
};
const ossoDe = new Array(NT);
const resumo = [];
for (const p of pedacos.values()) {
  const alto = p.max[1] - p.min[1];
  const comPernas = p.min[1] < 0.5;
  if (alto > 0.5) { for (const t of p.tris) ossoDe[t] = ossoDoTriangulo(t, comPernas); resumo.push(`cortado (${p.tris.length} tri, ${alto.toFixed(2)} m)`); continue; }
  const c = new THREE.Vector3((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, (p.min[2] + p.max[2]) / 2);
  let osso = (cfg.pecas ?? []).find((q) => c.distanceTo(new THREE.Vector3(...q.perto)) < 0.1)?.osso;
  if (!osso) {
    const votos = new Map();
    for (const t of p.tris) { const o = ossoDoTriangulo(t, comPernas); votos.set(o, (votos.get(o) ?? 0) + 1); }
    osso = [...votos].sort((a, b) => b[1] - a[1])[0][0];
  }
  for (const t of p.tris) ossoDe[t] = osso;
  resumo.push(`inteiro → ${osso} (${p.tris.length} tri)`);
}

// 4. gravar: por osso, os pontos e os triângulos
const porOsso = {};
for (let t = 0; t < NT; t++) (porOsso[ossoDe[t]] ??= []).push(t);
const ossos = {};
const b64 = (arr) => Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString('base64');
for (const [osso, tris] of Object.entries(porOsso)) {
  const novo = new Map(), pos = [], idx = [];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const v = IDX[t * 3 + k];
    if (!novo.has(v)) { novo.set(v, pos.length / 3); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    idx.push(novo.get(v));
  }
  ossos[osso] = { tri: tris.length, pos: b64(new Float32Array(pos)), idx: b64(new Uint16Array(idx)) };
}
const saida = {
  _: 'gerado por ferramentas/esqueleto-inimigo/montar.mjs (não edite: mude o config e rode de novo)',
  fonte: path.relative(RAIZ, path.resolve(path.dirname(arqCfg), cfg.fonte)).replaceAll('\\', '/'),
  triangulos: NT,
  olhos: cfg.olhos,
  ossos,
};
fs.mkdirSync(path.dirname(path.resolve(RAIZ, cfg.saida)), { recursive: true });
fs.writeFileSync(path.resolve(RAIZ, cfg.saida), JSON.stringify(saida));
console.log(`${NT} triângulos, ${pedacos.size} pedaços:`);
for (const r of resumo) console.log('  ' + r);
console.log('por osso:', Object.entries(porOsso).map(([o, t]) => `${o} ${t.length}`).join(', '));
console.log('gravado:', cfg.saida, `(${(fs.statSync(path.resolve(RAIZ, cfg.saida)).size / 1024).toFixed(1)} KB)`);

// ---------------------------------------------------------------- a foto
if (arqFoto) {
  const nomes = Object.keys(SEG);
  const cor = (o) => { const h = (nomes.indexOf(o) * 0.618) % 1; const c = new THREE.Color().setHSL(h, 0.65, 0.6); return [c.r * 255, c.g * 255, c.b * 255]; };
  const cores = Array.from({ length: NT }, (_, t) => cor(ossoDe[t]));
  const juntas = Object.values(SEG).map(([a]) => [[a.x, a.y, a.z], [255, 255, 255]]);
  const [ox, oy, oz] = cfg.olhos;
  const olhos = [[[ox, oy, oz], [255, 40, 40]], [[-ox, oy, oz], [255, 40, 40]]];
  const vistas = [{ giro: 0, centro: [0, 0.93], escala: 280 }, { giro: 90, centro: [0, 0.93], escala: 280 }, { giro: 180, centro: [0, 0.93], escala: 280 }];
  prancha(arqFoto, P, IDX, { vistas, W: 560, H: 560, cores, pontos: [...juntas, ...olhos] });
  const perto = arqFoto.replace(/\.png$/i, '-cabeca.png');
  prancha(perto, P, IDX, { vistas: [{ giro: 0, centro: [0, 1.66], escala: 1400 }, { giro: 90, centro: [0, 1.66], escala: 1400 }, { giro: 0, centro: [0, 0.93], escala: 1100 }], W: 400, H: 400, cores, pontos: [...olhos, ...juntas] });
  console.log('fotos:', arqFoto, perto);
}
