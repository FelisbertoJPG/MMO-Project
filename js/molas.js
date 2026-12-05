/**
 * AS MOLAS DO CABELO (05/12/2026, T-027 e T-029; o dono: "os cabelos hoje são estáticos… na hora do personagem se movimentar, o cabelo
 * atravessa" — a fase 2, depois da fase 1 do penteado.js, que leva o comprido abaixo da nuca para o tronco).
 *
 * O cabelo de MOLDE comprido (só o que tem a régua `mola` > 0: o padrão é 0) ganha CADEIAS de juntas que balançam: até `SETORES`
 * cadeias em volta da cabeça (uma por setor de 45° que tem cabelo abaixo da nuca), cada uma com `SEGMENTOS` + 1 juntas, da RAIZ (um
 * pouco acima da nuca) até a ponta. Cada junta é uma partícula (Verlet, no mundo): cai com o peso, perde velocidade (`solta`), é puxada
 * para o ALVO (o lugar dela pela fase 1 — a cabeça em cima, o tronco embaixo) com a `firmeza`, guarda o comprimento até a junta de cima e
 * é empurrada para fora dos COLISORES (cápsulas na cabeça, no pescoço, nas costas, nas clavículas e nos braços, medidas na pele do corpo;
 * para cada junta, o raio encolhe até ela parada ficar do lado de fora — a cortina que cai sobre o ombro já está "dentro" dele: só ela
 * perde aquele colisor).
 *
 * O DESVIO (T-029; o dono comparou lado a lado, andando e parada, e escolheu este): os pontos do cabelo ficam com os pesos da FASE 1 (a
 * pele, ponto a ponto) e o shader do corpo soma por cima o quanto cada junta saiu do alvo (`comDesvio`), misturado pela altura (as duas
 * juntas da faixa) e pelo ângulo (a cadeia do setor e a do vizinho). Parado, é a fase 1. Descartado: cada segmento ser um OSSO no fim do
 * esqueleto e os pontos irem com ele — rígido, a mecha do ombro deixava de seguir a pele e torcia, parada também.
 * É só desenho: cada máquina simula os cabelos que vê; nada viaja pela rede e o servidor não sabe.
 */
import * as THREE from 'three';

const SETORES = 8, SEGMENTOS = 4;
export const JUNTAS_MAX = SETORES * (SEGMENTOS + 1);   // (as juntas de todas as cadeias: o tamanho do uniforme do desvio)
const RAIZ_ACIMA = 2;      // (cm acima da nuca: onde a cadeia nasce)
const MIN_PONTOS = 20;     // (setor com menos pontos de cabelo abaixo da raiz: sem cadeia)
const MIN_QUEDA = 10;      // (cm: o cabelo do setor tem de descer pelo menos isso abaixo da raiz — o curto, como o Desgrenhado, fica sem)
const FOLGA = 0.8;         // (cm: para cada junta, o colisor fica pelo menos isso para dentro do lugar dela parada)
// as cápsulas: [osso que as move, junta do fim] (sem fim: a esfera no meio da pele do osso)
const CAPSULAS = [['Head', null], ['Neck', 'Head'], ['Spine', 'Neck'], ['Spine001', 'Spine'], ['Spine002', 'Spine001'], ['Spine003', 'Spine002'],
  ['CollarL', 'ArmL'], ['CollarR', 'ArmR'], ['ArmL', 'ElbowL'], ['ArmR', 'ElbowR']];

const entre = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/**
 * AS CADEIAS de um cabelo de molde, no lugar final (`pos`, cm, o espaço da malha). `fase1(x, y, z)`: os pesos da fase 1 de um ponto
 * ({ o, p }); `nuca`: a altura dela; `cranio`: o de quem veste. Devolve null (cabelo curto) ou { cadeias, desvioDoPonto(x, y, z) } — cada
 * cadeia { setor, passo, yRaiz, juntas: [[x, y, z]…], pesos: [{ o, p }…] }.
 */
export function cadeiasDoCabelo(pos, { nuca, cranio, fase1 }) {
  if (!Number.isFinite(nuca) || !cranio) return null;
  const yRaiz = nuca + RAIZ_ACIMA, cz = cranio.z, n = pos.length / 3, porSetor = Array.from({ length: SETORES }, () => []);
  const setorDe = (x, z) => { const s = Math.atan2(x, z - cz) / ((2 * Math.PI) / SETORES); return ((s % SETORES) + SETORES) % SETORES; };
  for (let i = 0; i < n; i++) porSetor[Math.round(setorDe(pos[i * 3], pos[i * 3 + 2])) % SETORES].push(i);
  const cadeias = [], doSetor = new Array(SETORES).fill(null);
  for (let s = 0; s < SETORES; s++) {
    const l = porSetor[s];
    let fundo = Infinity, abaixo = 0;
    for (const i of l) if (pos[i * 3 + 1] < yRaiz) { abaixo++; fundo = Math.min(fundo, pos[i * 3 + 1]); }
    if (abaixo < MIN_PONTOS || yRaiz - fundo < MIN_QUEDA) continue;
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
    const c = { setor: s, passo, yRaiz, juntas, pesos: juntas.map(([x, y, z]) => fase1(x, y, z)) };
    cadeias.push(c);
    doSetor[s] = c;
  }
  if (!cadeias.length) return null;
  // (o DESVIO de um ponto: as juntas que o levam e quanto — [j0, p0, p1, j1, j2, p2, p3, j3], o nº da junta contado de todas as cadeias:
  // a ordem dos atributos molaA/molaB, em que o valor que falta num atributo, (0, 0, 0, 1), não leva nada)
  const desvioDoPonto = (x, y, z) => {
    const r = [0, 0, 0, 0, 0, 0, 0, 0];
    if (y >= yRaiz) return r;
    const s = setorDe(x, z), i0 = Math.floor(s) % SETORES, i1 = (i0 + 1) % SETORES, a = s - Math.floor(s);
    const usadas = [[doSetor[i0], 1 - a], [doSetor[i1], a]].filter(([c, f]) => c && f > 0);
    const soma = usadas.reduce((t, [, f]) => t + f, 0), lista = [];
    for (const [c, f] of usadas) {
      const t = (c.yRaiz - y) / c.passo, k = entre(Math.floor(t), 0, SEGMENTOS - 1), u = entre(t - k), j = cadeias.indexOf(c) * (SEGMENTOS + 1) + k;
      lista.push([j, (f / soma) * (1 - u)], [j + 1, (f / soma) * u]);
    }
    lista.forEach(([j, p], i) => { const o = [[0, 1], [3, 2], [4, 5], [7, 6]][i]; r[o[0]] = j; r[o[1]] = p; });
    return r;
  };
  return { cadeias, desvioDoPonto };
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

/**
 * O SHADER DO DESVIO: o material do corpo soma a cada ponto, depois dos ossos, o desvio das juntas que ele lê nos atributos molaA/molaB
 * (`uniforme`: { value: [Vector3 × JUNTAS_MAX] }, no espaço da malha, um por boneco — guerreiro.js `desvioDasMolas`). Ponto sem os
 * atributos (o corpo, os cílios, que dividem o material): (0, 0, 0, 1) — os pesos .y e .z são 0, não leva nada.
 */
const comDesvios = new WeakSet();
export function comDesvio(m, uniforme) {
  if (!m || comDesvios.has(m)) return m;
  comDesvios.add(m);
  const antes = m.onBeforeCompile, chave = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => {
    antes?.call(m, s, r);
    s.uniforms.molaDesvio = uniforme;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 molaA;\nattribute vec4 molaB;\nuniform vec3 molaDesvio[ ${JUNTAS_MAX} ];`)
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\ntransformed += molaDesvio[ int( molaA.x ) ] * molaA.y + molaDesvio[ int( molaA.w ) ] * molaA.z + molaDesvio[ int( molaB.x ) ] * molaB.y + molaDesvio[ int( molaB.w ) ] * molaB.z;');
  };
  m.customProgramCacheKey = () => `${chave?.call(m) ?? ''}|molas`;
  m.needsUpdate = true;
  return m;
}

// (as contas do quadro: nada é criado a cada vez)
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _Mi = new THREE.Matrix4();

function estadoDe(d) {
  const J = d.cadeias.reduce((t, c) => t + c.juntas.length, 0), q = new Float32Array(J * 3), wo = new Int16Array(J * 4), wp = new Float32Array(J * 4);
  const inicio = [], usados = new Set([d.cabeca]);
  let j = 0;
  for (const c of d.cadeias) {
    inicio.push(j);
    c.juntas.forEach((p, k) => {
      q.set(p, j * 3);
      const w = c.pesos[k];
      for (let e = 0; e < 4; e++) { wo[j * 4 + e] = w.o[e]; wp[j * 4 + e] = w.p[e]; if (w.p[e] > 0) usados.add(w.o[e]); }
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
  return { d, J, q, wo, wp, inicio, usados: [...usados], B, R, x: new Float32Array(J * 3), p: new Float32Array(J * 3), T: new Float32Array(J * 3), cw: new Float32Array(K * 6), novo: true };
}

/**
 * A CADA QUADRO (character.js `update`, depois da animação): as molas do corpo `corpo` (o CorpoGuerreiro) andam `dt` s e o desvio de
 * cada junta vai para o uniforme dele. Sem cabelo de molas (ou sem a malha à mostra): o desvio volta a zero.
 */
export function moverMolas(corpo, dt) {
  const U = corpo.desvioDasMolas?.value, f = corpo.fundida;
  if (!U) return;
  const d = f?.visible ? f.geometry.userData.molas : null;
  if (!d?.desvio || d.firmeza == null) {
    if (corpo.estadoDasMolas) { for (const v of U) v.set(0, 0, 0); corpo.estadoDasMolas = null; }
    return;
  }
  let st = corpo.estadoDasMolas;
  if (st?.d !== d) { st = corpo.estadoDasMolas = estadoDe(d); for (const v of U) v.set(0, 0, 0); }
  const bones = corpo.esqueleto.bones, inv = corpo.esqueleto.boneInverses, H = d.cabeca, lig = f.bindMatrix;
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
  // O DESVIO: o quanto cada junta saiu do alvo, no espaço da malha — o shader soma nos pontos (`comDesvio`)
  _Mi.copy(f.matrixWorld).invert();
  for (let j = 0; j < st.J && j < U.length; j++) {
    _a.set(x[j * 3], x[j * 3 + 1], x[j * 3 + 2]).applyMatrix4(_Mi);
    _b.set(T[j * 3], T[j * 3 + 1], T[j * 3 + 2]).applyMatrix4(_Mi);
    U[j].subVectors(_a, _b);
  }
}
