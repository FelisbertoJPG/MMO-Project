/**
 * AS MOLAS DO CABELO (05/12/2026, T-027; o dono: "os cabelos hoje são estáticos… na hora do personagem se movimentar, o cabelo
 * atravessa" — a fase 2, depois da fase 1 do penteado.js, que leva o comprido abaixo da nuca para o tronco).
 *
 * O cabelo de MOLDE comprido ganha CADEIAS de ossos que balançam: até `SETORES` cadeias em volta da cabeça (uma por setor de 45°
 * que tem cabelo abaixo da nuca), cada uma com `SEGMENTOS` ossos, da RAIZ (um pouco acima da nuca) até a ponta. Cada junta é uma
 * partícula (Verlet): cai com o peso, perde velocidade (`solta`), é puxada para o ALVO (o lugar dela na fase 1 — a cabeça em cima, o
 * tronco embaixo: parada, a mola fica como a fase 1) com a `firmeza`, guarda o comprimento até a junta de cima e é empurrada para fora
 * dos COLISORES (cápsulas na cabeça, no pescoço, nas costas, nas clavículas e nos braços, medidas na pele do corpo; para cada junta, o
 * raio encolhe até ela parada ficar do lado de fora — a cortina que cai sobre o ombro já está "dentro" dele: só ela perde aquele colisor). Os pontos do cabelo vão com os ossos da cadeia do setor deles (e do vizinho, misturados
 * pelo ângulo), e perto da raiz passam aos poucos para os pesos da fase 1.
 *
 * Os ossos das molas são `MOLAS_MAX` objetos no FIM do esqueleto do guerreiro (guerreiro.js), filhos do osso da cabeça, com o inverso
 * de ligação da cabeça: parados (matriz identidade) eles SÃO a cabeça — onde ninguém os move (o editor), o cabelo fica preso a ela.
 * É só desenho: cada máquina simula os cabelos que vê; nada viaja pela rede e o servidor não sabe.
 */
import * as THREE from 'three';
import { misturar } from './ima.js';

export const MOLAS_MAX = 32;
const SETORES = 8, SEGMENTOS = 4;
const RAIZ_ACIMA = 2;      // (cm acima da nuca: onde a cadeia nasce)
const MIN_PONTOS = 20;     // (setor com menos pontos de cabelo abaixo da raiz: sem cadeia)
const MIN_QUEDA = 10;      // (cm: o cabelo do setor tem de descer pelo menos isso abaixo da raiz — o curto, como o Desgrenhado, fica sem)
const TOPO = 0.6;          // (em segmentos: a faixa abaixo da raiz em que os pontos passam da fase 1 à cadeia)
const FOLGA = 0.8;         // (cm: para cada junta, o colisor fica pelo menos isso para dentro do lugar dela parada)
// as cápsulas: [osso que as move, junta do fim] (sem fim: a esfera no meio da pele do osso)
const CAPSULAS = [['Head', null], ['Neck', 'Head'], ['Spine', 'Neck'], ['Spine001', 'Spine'], ['Spine002', 'Spine001'], ['Spine003', 'Spine002'],
  ['CollarL', 'ArmL'], ['CollarR', 'ArmR'], ['ArmL', 'ElbowL'], ['ArmR', 'ElbowR']];

const entre = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const dominante = (w) => w.o[w.p.indexOf(Math.max(...w.p))];

/**
 * AS CADEIAS de um cabelo de molde, no lugar final (`pos`, cm, o espaço da malha). `fase1(x, y, z)`: os pesos da fase 1 de um
 * ponto; `nuca`: a altura dela; `cranio`: o de quem veste; `base`: o nº do 1º osso das molas no esqueleto.
 * Devolve null (cabelo curto) ou { cadeias, pesoDoPonto(x, y, z, w1) } — cada cadeia { setor, passo, juntas: [[x, y, z]…],
 * pesos: [{ o, p }…], osso: o 1º osso dela (contado das molas) }.
 */
export function cadeiasDoCabelo(pos, { nuca, cranio, fase1, base }) {
  if (!Number.isFinite(nuca) || !cranio) return null;
  const yRaiz = nuca + RAIZ_ACIMA, cz = cranio.z, n = pos.length / 3, porSetor = Array.from({ length: SETORES }, () => []);
  const setorDe = (x, z) => { const s = Math.atan2(x, z - cz) / ((2 * Math.PI) / SETORES); return ((s % SETORES) + SETORES) % SETORES; };
  for (let i = 0; i < n; i++) porSetor[Math.round(setorDe(pos[i * 3], pos[i * 3 + 2])) % SETORES].push(i);
  const cadeias = [], doSetor = new Array(SETORES).fill(null);
  for (let s = 0; s < SETORES; s++) {
    const l = porSetor[s];
    let fundo = Infinity, abaixo = 0;
    for (const i of l) if (pos[i * 3 + 1] < yRaiz) { abaixo++; fundo = Math.min(fundo, pos[i * 3 + 1]); }
    if (abaixo < MIN_PONTOS || yRaiz - fundo < MIN_QUEDA || (cadeias.length + 1) * SEGMENTOS > MOLAS_MAX) continue;
    const passo = (yRaiz - fundo) / SEGMENTOS, juntas = [];
    for (let j = 0; j <= SEGMENTOS; j++) {
      const y = yRaiz - j * passo, m = [0, 0, 0];
      let k = 0;
      for (const i of l) if (Math.abs(pos[i * 3 + 1] - y) <= passo / 2) { m[0] += pos[i * 3]; m[1] += pos[i * 3 + 1]; m[2] += pos[i * 3 + 2]; k++; }
      juntas.push(k ? [m[0] / k, y, m[2] / k] : null);
    }
    // (a faixa sem ponto nenhum: a junta vem das vizinhas)
    for (let j = 0; j <= SEGMENTOS; j++) if (!juntas[j]) {
      const a = juntas.slice(0, j).reverse().find(Boolean), b = juntas.slice(j + 1).find(Boolean), r = a ?? b;
      juntas[j] = a && b ? [(a[0] + b[0]) / 2, yRaiz - j * passo, (a[2] + b[2]) / 2] : [r[0], yRaiz - j * passo, r[2]];
    }
    const c = { setor: s, passo, yRaiz, juntas, pesos: juntas.map(([x, y, z]) => fase1(x, y, z)), osso: cadeias.length * SEGMENTOS };
    cadeias.push(c);
    doSetor[s] = c;
  }
  if (!cadeias.length) return null;
  // os ossos de um ponto numa cadeia: o segmento em que ele cai e o vizinho, misturados perto das juntas (a malha não abre)
  const naCadeia = (c, y, f, out) => {
    const t = (c.yRaiz - y) / c.passo, k = entre(Math.floor(t), 0, SEGMENTOS - 1), u = entre(t - k);
    const o = (q) => base + c.osso + q;
    if (u < 0.5 && k > 0) out.push([o(k - 1), f * (0.5 - u)], [o(k), f * (0.5 + u)]);
    else if (u >= 0.5 && k < SEGMENTOS - 1) out.push([o(k), f * (1.5 - u)], [o(k + 1), f * (u - 0.5)]);
    else out.push([o(k), f]);
  };
  const pesoDoPonto = (x, y, z, w1) => {
    if (y >= yRaiz) return w1;
    const s = setorDe(x, z), i0 = Math.floor(s) % SETORES, i1 = (i0 + 1) % SETORES, a = s - Math.floor(s);
    const usadas = [[doSetor[i0], 1 - a], [doSetor[i1], a]].filter(([c, f]) => c && f > 0);
    if (!usadas.length) return w1;
    const soma = usadas.reduce((t, [, f]) => t + f, 0), ossos = [];
    for (const [c, f] of usadas) naCadeia(c, y, f / soma, ossos);
    const fTopo = entre((yRaiz - y) / (TOPO * usadas[0][0].passo));
    return misturar([[w1, 1 - fTopo], ...ossos.map(([o, f]) => [{ o: [o, 0, 0, 0], p: [1, 0, 0, 0] }, f * fTopo])]);
  };
  return { cadeias, pesoDoPonto };
}

/**
 * OS COLISORES de um corpo de arquivo para estas cadeias: cápsulas { o: o osso que a move, a, b: as pontas (cm), r: o raio (cm) }.
 * `pontos`: [[x, y, z, o dominante]…] da pele; `juntas`: o Map das juntas do corpo (o nome → Vector3); `ordem`: os nomes dos ossos.
 * Cada cadeia ganha `raios`: por junta, o raio de cada colisor para ela (encolhido até a junta parada ficar fora; ≤ 0 = não bate).
 */
export function colisoresDoCorpo(pontos, juntas, ordem, cadeias) {
  if (!juntas || !pontos?.length) return [];
  const lista = [], ab = new THREE.Vector3(), ap = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
  const dist = (p) => { P.set(p[0], p[1], p[2]); ab.subVectors(B, A); ap.subVectors(P, A); const l2 = ab.lengthSq(), t = l2 > 1e-9 ? entre(ap.dot(ab) / l2) : 0; return P.distanceTo(ab.multiplyScalar(t).add(A)); };
  for (const [nome, fim] of CAPSULAS) {
    const o = ordem.indexOf(nome), ja = juntas.get(nome);
    if (o < 0 || !ja) continue;
    const dele = pontos.filter((p) => p[3] === o);
    if (dele.length < 8) continue;
    if (fim) { if (!juntas.get(fim)) continue; A.copy(ja); B.copy(juntas.get(fim)); }
    else { A.set(0, 0, 0); for (const p of dele) A.x += p[0], A.y += p[1], A.z += p[2]; A.multiplyScalar(1 / dele.length); B.copy(A); }
    const d = dele.map(dist).sort((x, y) => x - y), r = d[Math.floor(d.length * 0.5)];
    if (r < 1) continue;
    lista.push({ o, a: A.toArray(), b: B.toArray(), r });
    for (const c of cadeias) (c.raios ??= c.juntas.map(() => [])).forEach((l, j) => l.push(Math.min(r, dist(c.juntas[j]) - FOLGA)));
  }
  return lista;
}

/** Os objetos das molas (os ossos do fim do esqueleto), filhos do osso da cabeça: parados, são a cabeça. */
export function criarOssosDasMolas(cabeca) {
  return Array.from({ length: MOLAS_MAX }, (_, j) => {
    const o = new THREE.Object3D();
    o.name = `HeadMola${j}`;   // (o "Head" no nome: o esqueleto desmontado o põe na cabeça — desmontar.js `parteDoOsso`)
    o.matrixAutoUpdate = false;
    cabeca?.add(o);
    return o;
  });
}

// (as contas do quadro: nada é criado a cada vez)
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
const _R = new THREE.Matrix4(), _M = new THREE.Matrix4(), _C = new THREE.Matrix4(), _I = new THREE.Matrix4(), _HWi = new THREE.Matrix4();

function estadoDe(d) {
  const J = d.cadeias.reduce((t, c) => t + c.juntas.length, 0), q = new Float32Array(J * 3), wo = new Int16Array(J * 4), wp = new Float32Array(J * 4), dom = new Int16Array(J);
  const inicio = [], usados = new Set([d.cabeca]);
  let j = 0;
  for (const c of d.cadeias) {
    inicio.push(j);
    c.juntas.forEach((p, k) => {
      q.set(p, j * 3);
      const w = c.pesos[k];
      for (let e = 0; e < 4; e++) { wo[j * 4 + e] = w.o[e]; wp[j * 4 + e] = w.p[e]; if (w.p[e] > 0) usados.add(w.o[e]); }
      dom[j] = dominante(w); usados.add(dom[j]);
      j++;
    });
  }
  for (const k of d.colisores) usados.add(k.o);
  // (o raio de cada colisor para cada junta)
  const K = d.colisores.length, R = new Float32Array(J * K);
  j = 0;
  for (const c of d.cadeias) for (let k = 0; k < c.juntas.length; k++, j++) for (let i = 0; i < K; i++) R[j * K + i] = c.raios?.[k]?.[i] ?? 0;
  const B = [];
  for (const o of usados) B[o] = new THREE.Matrix4();
  return { d, J, q, wo, wp, dom, inicio, usados: [...usados], B, R, x: new Float32Array(J * 3), p: new Float32Array(J * 3), T: new Float32Array(J * 3), cw: new Float32Array(d.colisores.length * 6), novo: true };
}

/**
 * A CADA QUADRO (character.js `update`, depois da animação): as molas do corpo `corpo` (o CorpoGuerreiro) andam `dt` s.
 * Sem cabelo de molas (ou sem a malha à mostra): os ossos delas voltam a ser a cabeça.
 */
export function moverMolas(corpo, dt) {
  const ossos = corpo.ossosDasMolas, f = corpo.fundida;
  if (!ossos) return;
  const d = f?.visible ? f.geometry.userData.molas : null;
  if (!d || d.firmeza == null) {
    if (corpo.estadoDasMolas) { for (const o of ossos) { o.matrix.identity(); if (o.parent) o.matrixWorld.copy(o.parent.matrixWorld); } corpo.estadoDasMolas = null; }
    return;
  }
  let st = corpo.estadoDasMolas;
  if (st?.d !== d) {
    st = corpo.estadoDasMolas = estadoDe(d);
    for (const o of ossos) o.matrix.identity();
  }
  const esq = corpo.esqueleto, bones = esq.bones, inv = esq.boneInverses, n0 = corpo.ordem.length, H = d.cabeca, lig = f.bindMatrix;
  for (let j = 0; j < ossos.length; j++) inv[n0 + j].copy(inv[H]);   // (parados, são a cabeça — também depois de a raça trocar os inversos)
  corpo.cena.updateWorldMatrix(true, true);
  // (cada osso usado: da malha — cm, o espaço do cabelo — para o mundo)
  for (const o of st.usados) st.B[o].multiplyMatrices(bones[o].matrixWorld, inv[o]).multiply(lig);
  const s = _v.setFromMatrixColumn(st.B[H], 0).length();
  dt = Math.min(Math.max(dt || 0, 0), 1 / 30);
  // os ALVOS: as juntas como a fase 1 as levaria
  const { q, wo, wp, T, x, p } = st;
  for (let j = 0; j < st.J; j++) {
    _w.set(0, 0, 0);
    for (let e = 0; e < 4; e++) {
      const w = wp[j * 4 + e];
      if (w > 0) _w.addScaledVector(_v.set(q[j * 3], q[j * 3 + 1], q[j * 3 + 2]).applyMatrix4(st.B[wo[j * 4 + e]]), w);
    }
    T[j * 3] = _w.x; T[j * 3 + 1] = _w.y; T[j * 3 + 2] = _w.z;
  }
  // (longe demais do quadro passado — nasceu, teleportou, voltou de escondido: no alvo, parado)
  const pulo = !st.novo && Math.hypot(T[0] - x[0], T[1] - x[1], T[2] - x[2]) > 40 * s;
  if (st.novo || pulo || !dt) { x.set(T); p.set(T); st.novo = false; }
  else {
    // os colisores no mundo
    const K = d.colisores;
    for (let i = 0; i < K.length; i++) {
      _a.fromArray(K[i].a).applyMatrix4(st.B[K[i].o]).toArray(st.cw, i * 6);
      _b.fromArray(K[i].b).applyMatrix4(st.B[K[i].o]).toArray(st.cw, i * 6 + 3);
    }
    const guarda = Math.pow(1 - entre(d.solta, 0, 0.99), dt * 60), puxa = 1 - Math.pow(1 - entre(d.firmeza, 0, 1), dt * 60), queda = 980 * s * d.peso * dt * dt;
    for (let ci = 0; ci < d.cadeias.length; ci++) {
      const j0 = st.inicio[ci], n = d.cadeias[ci].juntas.length;
      for (let e = 0; e < 3; e++) x[j0 * 3 + e] = p[j0 * 3 + e] = T[j0 * 3 + e];   // (a raiz vai com o alvo)
      for (let k = 1; k < n; k++) {
        const j = (j0 + k) * 3;
        for (let e = 0; e < 3; e++) {
          const vel = (x[j + e] - p[j + e]) * guarda;
          p[j + e] = x[j + e];
          x[j + e] += vel;
          x[j + e] += (T[j + e] - x[j + e]) * puxa;
        }
        x[j + 1] -= queda;
        // o comprimento até a de cima
        const i = j - 3, L = Math.hypot(q[j] - q[i], q[j + 1] - q[i + 1], q[j + 2] - q[i + 2]) * s;
        _d.set(x[j] - x[i], x[j + 1] - x[i + 1], x[j + 2] - x[i + 2]);
        const l = _d.length();
        if (l > 1e-9) { _d.multiplyScalar(L / l); x[j] = x[i] + _d.x; x[j + 1] = x[i + 1] + _d.y; x[j + 2] = x[i + 2] + _d.z; }
        // para fora dos colisores
        for (let ki = 0; ki < K.length; ki++) {
          _a.fromArray(st.cw, ki * 6); _b.fromArray(st.cw, ki * 6 + 3); _v.set(x[j], x[j + 1], x[j + 2]);
          _d.subVectors(_b, _a);
          const l2 = _d.lengthSq(), t = l2 > 1e-12 ? entre(_w.subVectors(_v, _a).dot(_d) / l2) : 0;
          _w.copy(_a).addScaledVector(_d, t);   // (o ponto da cápsula mais perto)
          _v.sub(_w);
          const r = st.R[(j0 + k) * K.length + ki] * s, dd = _v.length();
          if (dd < r && dd > 1e-9) { _v.multiplyScalar(r / dd).add(_w); x[j] = _v.x; x[j + 1] = _v.y; x[j + 2] = _v.z; }
        }
      }
    }
  }
  // OS OSSOS: cada segmento gira do jeito parado (o osso dominante da junta de cima) para onde as juntas estão agora
  const cab = bones[H].matrixWorld;
  _HWi.copy(cab).invert();
  _C.copy(lig).invert().multiply(_I.copy(inv[H]).invert());   // (malha → ligação → a cabeça parada)
  for (let ci = 0; ci < d.cadeias.length; ci++) {
    const c = d.cadeias[ci], j0 = st.inicio[ci];
    for (let k = 0; k < c.juntas.length - 1; k++) {
      const j = (j0 + k) * 3, o = ossos[c.osso + k], Bd = st.B[st.dom[j0 + k]];
      _a.set(q[j + 3] - q[j], q[j + 4] - q[j + 1], q[j + 5] - q[j + 2]).transformDirection(Bd);   // (parado)
      _b.set(x[j + 3] - x[j], x[j + 4] - x[j + 1], x[j + 5] - x[j + 2]);
      if (_b.lengthSq() < 1e-12) _b.copy(_a); else _b.normalize();
      _R.makeRotationFromQuaternion(_q.setFromUnitVectors(_a, _b));
      _M.copy(Bd).setPosition(0, 0, 0).premultiply(_R);
      _v.set(q[j], q[j + 1], q[j + 2]).applyMatrix4(_M);
      _M.setPosition(x[j] - _v.x, x[j + 1] - _v.y, x[j + 2] - _v.z);   // (a junta de cima no lugar dela)
      o.matrix.multiplyMatrices(_HWi, _M).multiply(_C);
      o.matrixWorld.multiplyMatrices(cab, o.matrix);
    }
  }
}
