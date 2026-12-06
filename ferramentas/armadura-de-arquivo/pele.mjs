// O que as ferramentas das ARMADURAS DE ARQUIVO dividem (26/11/2026): o corpo de arquivo lido do disco, a PELE dele para achar o
// ponto mais perto (com o lado de fora), os PESOS de uma malha pela pele mais perto e GRAVAR a armadura (o arquivo e a lista).
//   vestir.mjs      — uma malha pronta (a Meshy) vestida sozinha num corpo (encaixe por medidas, braços baixados)
//   da-colagem.mjs  — uma COLAGEM que o dono pôs no corpo na aba Armaduras do editor (a posição é a dele)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const LUGARES = ['cabeca', 'peito', 'bracos', 'pernas'];   // (a ordem do código da armadura: js/ficha.js)
export const ID_VALIDO = /^[a-z0-9-]{1,40}$/;
export const de64 = (s, T) => { const u = Buffer.from(s, 'base64'); return new T(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); };
export const para64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
/** o nome dado pelo dono → o id do arquivo (letras sem acento, números e hífen) */
export const idDoNome = (nome) => nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** O corpo de arquivo (assets/corpos/<nome>.json), com as juntas corrigidas na aba Esqueleto do editor por cima, como no jogo. */
export function lerCorpo(nome) {
  const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets/corpos', `${nome}.json`), 'utf8'));
  const corpo = { nome, P: de64(j.pos, Float32Array), I: j.idx32 ? de64(j.idx32, Uint32Array) : de64(j.idx, Uint16Array), nomes: j.nomes, ossoDe: de64(j.ossoDe, Uint8Array), peso: de64(j.peso, Uint8Array), ossos: { ...j.ossos } };
  try {
    const e = JSON.parse(fs.readFileSync(path.join(RAIZ, 'assets/esqueletos.json'), 'utf8'));
    Object.assign(corpo.ossos, Object.fromEntries(Object.entries(e?.[nome] ?? e?.corpos?.[nome] ?? {}).filter(([n, v]) => n in corpo.ossos && Array.isArray(v))));
  } catch { /* sem correções */ }
  return corpo;
}

// ------------------------------------------------------------------ a geometria
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const pt = (P, v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
export const media = (l) => l.reduce((s, x) => s + x, 0) / l.length;

/**
 * OS PESOS EM 255 (29/11/2026, T-022): os valores (qualquer escala) viram inteiros que somam EXATAMENTE 255, nunca negativos — a sobra do
 * arredondamento vai para o MAIOR. Antes o último levava "o que sobra": três arredondados para cima (154 + 51 + 51 = 256) davam −1, e −1
 * num Uint8Array é 255 — o ponto somava 511 e, com o boneco animado, ia para o dobro da altura (as "fitas" subindo dos ombros do peitoral
 * do dono). Toda conta de peso de armadura passa por aqui.
 */
export function em255(valores) {
  const soma = valores.reduce((a, b) => a + Math.max(0, b), 0);
  if (!(soma > 0)) return valores.map((_, k) => (k === 0 ? 255 : 0));
  const q = valores.map((b) => Math.round(Math.max(0, b) / soma * 255));
  let maior = 0;
  for (let k = 1; k < q.length; k++) if (q[k] > q[maior]) maior = k;
  q[maior] += 255 - q.reduce((a, b) => a + b, 0);
  return q;
}
// o ponto do triângulo mais perto de p (Ericson, Real-Time Collision Detection 5.1.5), com o baricentro
function pertoNoTri(p, { a, b, c }) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return [a, [1, 0, 0]];
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return [b, [0, 1, 0]];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [[a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v], [1 - v, v, 0]]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return [c, [0, 0, 1]];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [[a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w], [1 - w, 0, w]]; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [[b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w], [0, 1 - w, w]]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return [[a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w], [1 - v - w, v, w]];
}

/**
 * A PELE de um corpo (os pontos P, que podem ser os da pose — os braços baixados —, e os triângulos I): `perto(p)` = a pele mais perto
 * { q, t (o triângulo), bar (o baricentro), d (com sinal: − = dentro), fora (a direção para fora) }. A normal de fora é a do jogo
 * (corpo-arquivo.js: (c − b) × (a − b)).
 */
// (`vale`: só os triângulos t com vale(t) — os pesos da peça do peito, sem o antebraço, a mão e as pernas)
export function pele(P, I, vale = null) {
  const TRI = [];
  for (let t = 0; t < I.length / 3; t++) {
    const a = pt(P, I[t * 3]), b = pt(P, I[t * 3 + 1]), c = pt(P, I[t * 3 + 2]);
    if (vale && !vale(t)) { TRI.push({ fora: true }); continue; }
    TRI.push({ a, b, c, n: norm(cross(sub(c, b), sub(a, b))), mn: [0, 1, 2].map((k) => Math.min(a[k], b[k], c[k])), mx: [0, 1, 2].map((k) => Math.max(a[k], b[k], c[k])) });
  }
  return {
    // (`n`: só a pele virada para o mesmo lado — o produto com a normal dela acima de 0,2; sem nenhuma assim, a mais perto de todas)
    perto(p, n = null) {
      let mel = null, md = Infinity;
      for (let t = 0; t < TRI.length; t++) {
        const T = TRI[t];
        if (T.fora || (n && dot(T.n, n) < 0.2)) continue;
        // (a caixa do triângulo já mais longe que o melhor: pula)
        const dx = Math.max(T.mn[0] - p[0], 0, p[0] - T.mx[0]), dy = Math.max(T.mn[1] - p[1], 0, p[1] - T.mx[1]), dz = Math.max(T.mn[2] - p[2], 0, p[2] - T.mx[2]);
        if (dx * dx + dy * dy + dz * dz >= md) continue;
        const [q, bar] = pertoNoTri(p, T), d2 = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
        if (d2 < md) { md = d2; mel = { q, t, bar }; }
      }
      if (!mel) return this.perto(p);
      const v = sub(p, mel.q), d = Math.sqrt(md), lado = dot(v, TRI[mel.t].n) >= 0 ? 1 : -1;
      return { ...mel, d: d * lado, fora: d > 1e-4 ? (lado > 0 ? norm(v) : norm([-v[0], -v[1], -v[2]])) : TRI[mel.t].n };
    },
  };
}

/** O RAIO (Möller–Trumbore): a distância da 1ª batida a partir de `o` na direção `dir` (unitária) numa malha; Infinity se não bate. */
export function raio(o, dir, P, I) {
  let melhor = Infinity;
  for (let t = 0; t < I.length / 3; t++) {
    const a = pt(P, I[t * 3]), b = pt(P, I[t * 3 + 1]), c = pt(P, I[t * 3 + 2]), e1 = sub(b, a), e2 = sub(c, a), h = cross(dir, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-9) continue;
    const f = 1 / det, s = sub(o, a), u = f * dot(s, h); if (u < 0 || u > 1) continue;
    const q = cross(s, e1), v = f * dot(dir, q); if (v < 0 || u + v > 1) continue;
    const k = f * dot(e2, q); if (k > 1e-6 && k < melhor) melhor = k;
  }
  return melhor;
}

/**
 * A PELE QUE A PEÇA COBRE (27/11/2026; o dono: "apagar a malha correspondente ao torso no corpo do personagem: ombro, peito e um pedaço
 * de manga curta"): os triângulos do corpo que ela tapa — o lugar deles no arquivo do corpo, o `esconde` da armadura (guerreiro.js
 * `esconderPele`). Um ponto da pele está coberto quando o raio que sai dele para fora (a normal do jogo) bate na peça a até `alcance` cm
 * em TODAS as `poses` ([os pontos do corpo, os da peça], na mesma pose): com os braços baixados, o raio de dentro do braço batia no colete;
 * na pose T, a "asa" da manga tapava o sovaco; nas duas juntas, só fica o que a peça cobre de verdade. Pescoço e cabeça nunca (a gola).
 * Perto da borda (a menos de `margem` cm de um ponto descoberto, andando pela malha na pose T) fica à mostra, e o triângulo só some com
 * os três cantos cobertos: a pele vai até debaixo da barra e da manga, sem buraco na beirada.
 */
// (`dentro` cm — 28/11/2026, a peça APERTADA: a pele que fura a peça por pouco — o raio para DENTRO bate nela até `dentro` cm — também está
// coberta: o peito saltado do corpo aparecia em manchas pela peça justa)
export function peleCoberta(corpo, poses, XI, { alcance = 8, margem = 1, dentro = 0 } = {}) {
  const { id, vizinhos } = soldar(corpo.P, corpo.I), n = corpo.P.length / 3, unicos = [...new Set(id)], I = corpo.I;
  const cabeca = new Set(['Neck', 'Head'].map((x) => corpo.nomes.indexOf(x)).filter((i) => i >= 0));
  const naCabeca = (v) => { let w = 0; for (let j = 0; j < 4; j++) if (cabeca.has(corpo.ossoDe[v * 4 + j])) w += corpo.peso[v * 4 + j]; return w > 127; };
  const coberto = new Uint8Array(n);
  for (const v of unicos) coberto[v] = naCabeca(v) ? 0 : 1;
  for (const [P, X] of poses) {
    // a normal de cada ponto soldado: a soma das dos triângulos em volta (pela área), a de fora do jogo — (c − b) × (a − b)
    const N = new Float32Array(n * 3);
    for (let t = 0; t < I.length; t += 3) {
      const a = pt(P, I[t]), b = pt(P, I[t + 1]), c = pt(P, I[t + 2]), f = cross(sub(c, b), sub(a, b));
      for (let q = 0; q < 3; q++) { const u = id[I[t + q]]; N[u * 3] += f[0]; N[u * 3 + 1] += f[1]; N[u * 3 + 2] += f[2]; }
    }
    // (a caixa da peça, folgada pelo alcance: o ponto fora dela nem atira)
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let v = 0; v < X.length / 3; v++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], X[v * 3 + k] - alcance); mx[k] = Math.max(mx[k], X[v * 3 + k] + alcance); }
    for (const v of unicos) {
      if (!coberto[v]) continue;
      const p = pt(P, v), dir = norm(pt(N, v));
      if (p.some((x, k) => x < mn[k] || x > mx[k])) { coberto[v] = 0; continue; }
      coberto[v] = raio([p[0] + dir[0] * 0.05, p[1] + dir[1] * 0.05, p[2] + dir[2] * 0.05], dir, X, XI) <= alcance
        || (dentro > 0 && raio([p[0] - dir[0] * 0.05, p[1] - dir[1] * 0.05, p[2] - dir[2] * 0.05], [-dir[0], -dir[1], -dir[2]], X, XI) <= dentro) ? 1 : 0;
    }
  }
  // a margem: a distância (pela malha, na pose T) até o ponto descoberto mais perto
  const dist = new Float32Array(n).fill(Infinity), fila = [];
  for (const v of unicos) if (!coberto[v]) { dist[v] = 0; fila.push(v); }
  while (fila.length) {
    const v = fila.shift();
    for (const w of vizinhos[v]) {
      const d = dist[v] + Math.hypot(...sub(pt(corpo.P, v), pt(corpo.P, w)));
      if (d < margem && d < dist[w]) { dist[w] = d; fila.push(w); }
    }
  }
  const some = (v) => coberto[id[v]] && dist[id[v]] >= margem;
  const esconde = [];
  for (let t = 0; t < I.length / 3; t++) if (some(I[t * 3]) && some(I[t * 3 + 1]) && some(I[t * 3 + 2])) esconde.push(t);
  return esconde;
}

// ------------------------------------------------------------------ o CONTATO entre duas malhas (contato.mjs)
// o segmento p→q atravessa o triângulo? (Möller–Trumbore, 0 ≤ t ≤ 1)
export function segCruza(p, q, [a, b, c]) {
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h);
  if (Math.abs(det) < 1e-12) return false;
  const f = 1 / det, s = sub(p, a), u = f * dot(s, h); if (u < 0 || u > 1) return false;
  const r = cross(s, e1), v = f * dot(d, r); if (v < 0 || u + v > 1) return false;
  const t = f * dot(e2, r); return t >= 0 && t <= 1;
}
export const cruzam = (A, Bt) => [0, 1, 2].some((k) => segCruza(A[k], A[(k + 1) % 3], Bt) || segCruza(Bt[k], Bt[(k + 1) % 3], A));
// a distância de p ao triângulo (Ericson 5.1.5)
export function aoTri(p, [a, b, c]) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap), D = (x) => Math.hypot(...sub(p, x));
  if (d1 <= 0 && d2 <= 0) return D(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return D(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return D([a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]); }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return D(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return D([a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return D([b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]); }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return D([a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w]);
}
// a distância entre dois segmentos (Ericson 5.1.9)
export function segSeg(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s = 0, t = 0;
  if (a < 1e-12 && e < 1e-12) return Math.hypot(...r);
  if (a < 1e-12) t = Math.min(1, Math.max(0, f / e));
  else {
    const c = dot(d1, r);
    if (e < 1e-12) s = Math.min(1, Math.max(0, -c / a));
    else { const b = dot(d1, d2), den = a * e - b * b; s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); } }
  }
  return Math.hypot(...sub([p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s], [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t]));
}
export function distTri(A, Bt) {
  let m = Infinity;
  for (let k = 0; k < 3; k++) { m = Math.min(m, aoTri(A[k], Bt), aoTri(Bt[k], A)); for (let j = 0; j < 3; j++) m = Math.min(m, segSeg(A[k], A[(k + 1) % 3], Bt[j], Bt[(j + 1) % 3])); }
  return m;
}


/**
 * OS BRAÇOS ABAIXADOS `graus` (como o vestir.mjs e a aba Armaduras: cada osso do braço — o de fora do ombro — gira em volta do ombro;
 * os pesos fazem o resto): os pontos P de uma malha com os pesos dela (`ossoDe`/`peso` 4 por ponto, o osso = o lugar em `nomes`).
 */
export function bracosAbaixo(corpo, P, ossoDe, peso, nomes, graus) {
  const sL = corpo.ossos.ArmL[0], lado = (n) => { const o = corpo.ossos[n]; return !o || /^Collar/.test(n) ? 0 : o[0] >= sL - 0.1 ? 1 : o[0] <= -sL + 0.1 ? -1 : 0; };
  const ld = nomes.map(lado), out = new Float32Array(P.length), q = graus * Math.PI / 180;
  for (let v = 0; v < P.length / 3; v++) {
    let s = 0, w = 0;
    for (let k = 0; k < 4; k++) { const l = ld[ossoDe[v * 4 + k]]; if (l) { s = l; w += peso[v * 4 + k] / 255; } }
    const p = pt(P, v);
    if (!s || !w) { out.set(p, v * 3); continue; }
    const [cx, cy] = corpo.ossos[s > 0 ? 'ArmL' : 'ArmR'], c = Math.cos(-q * s), si = Math.sin(-q * s), x = p[0] - cx, y = p[1] - cy;
    out.set([p[0] + w * (cx + c * x - si * y - p[0]), p[1] + w * (cy + si * x + c * y - p[1]), p[2]], v * 3);
  }
  return out;
}

/**
 * A PEÇA RÍGIDA NO TRONCO (29/11/2026; o dono: "o peitoral tá esticando uma região que não deveria quando os braços abrem; na T pose
 * consigo observar bem"): os pesos copiados da pele deixam as costas e o peito perto do sovaco meio braço, meio tronco — a pele estica
 * quando o braço abre, o couro não pode. Na pose da hora de salvar (`graus`), cada ponto vira do braço OU do tronco (o peso do braço
 * afiado: abaixo de 0,3 fica no tronco, acima de 0,7 vai inteiro, a costura estreita) e a pose T sai de novo, pela conta DIRETA (o braço
 * subindo o ponto pelo peso novo): nos braços baixados a peça fica onde o dono a pôs; na pose T, sem esticar.
 * Devolve { pos (a pose T nova), ossoDe, peso, baixo (a peça nos braços baixados, onde o dono a pôs) }.
 */
export function rigidaNoTronco(corpo, { pos, ossoDe, peso, nomes }, graus) {
  const sL = corpo.ossos.ArmL[0], lado = (n) => { const o = corpo.ossos[n]; return !o || /^Collar/.test(n) ? 0 : o[0] >= sL - 0.1 ? 1 : o[0] <= -sL + 0.1 ? -1 : 0; };
  const ld = nomes.map(lado), X = bracosAbaixo(corpo, pos, ossoDe, peso, nomes, graus), q = graus * Math.PI / 180;
  const afiar = (w) => { const x = Math.min(1, Math.max(0, (w - 0.3) / 0.4)); return x * x * (3 - 2 * x); };
  const T = new Float32Array(pos.length), O = Uint8Array.from(ossoDe), W = new Uint8Array(peso.length);
  for (let v = 0; v < pos.length / 3; v++) {
    let s = 0, w = 0;
    for (let k = 0; k < 4; k++) { const l = ld[ossoDe[v * 4 + k]]; if (l) { s = l; w += peso[v * 4 + k] / 255; } }
    const w2 = afiar(w), p = pt(X, v);
    // (os pesos novos: os do braço vezes w2/w, os do tronco vezes (1 − w2)/(1 − w); somam 255)
    const f = (k) => (ld[ossoDe[v * 4 + k]] ? (w > 0 ? w2 / w : 0) : (w < 1 ? (1 - w2) / (1 - w) : 0)) * peso[v * 4 + k];
    W.set(em255([0, 1, 2, 3].map(f)), v * 4);
    if (!s || !w2) { T.set(p, v * 3); continue; }
    const [cx, cy] = corpo.ossos[s > 0 ? 'ArmL' : 'ArmR'], c = Math.cos(q * s), si = Math.sin(q * s), x = p[0] - cx, y = p[1] - cy;
    T.set([p[0] + w2 * (cx + c * x - si * y - p[0]), p[1] + w2 * (cy + si * x + c * y - p[1]), p[2]], v * 3);
  }
  return { pos: T, ossoDe: O, peso: W, baixo: X };
}

/**
 * EVITAR DE DISTORCER (29/11/2026; o dono marcou na armadura dele "evitar de distorcer": "aplica exatamente isso nessas malhas"): os
 * triângulos `marcados` (os números na armadura) viram RÍGIDOS — cada região ligada deles segue UM osso só, o que mais pesa nela (como o
 * "quebrar osso" da aba: rígida, sem deformar por dentro). Nos braços baixados `graus` (onde o dono a pôs) cada ponto fica onde estava; a
 * pose T sai de novo para eles (o do braço sobe inteiro com o braço; o do tronco fica). Os outros pontos não mudam. Nenhum triângulo sai.
 * Devolve { pos, ossoDe, peso, regioes: [{ triangulos, osso }] }.
 */
export function rigidaNasMarcas(corpo, { pos, idx, ossoDe, peso, nomes }, graus, marcados) {
  const sL = corpo.ossos.ArmL[0], lado = (n) => { const o = corpo.ossos[n]; return !o || /^Collar/.test(n) ? 0 : o[0] >= sL - 0.1 ? 1 : o[0] <= -sL + 0.1 ? -1 : 0; };
  const X = bracosAbaixo(corpo, pos, ossoDe, peso, nomes, graus), q = graus * Math.PI / 180;
  const T = Float32Array.from(pos), O = Uint8Array.from(ossoDe), W = Uint8Array.from(peso);
  // as regiões: os triângulos marcados ligados por um ponto (o mesmo lugar conta como o mesmo ponto)
  const chave = (v) => `${pos[v * 3].toFixed(3)},${pos[v * 3 + 1].toFixed(3)},${pos[v * 3 + 2].toFixed(3)}`, pai = new Map();
  const raiz = (k) => { while (pai.get(k) !== k) k = pai.get(k); return k; };
  for (const t of marcados) for (let q2 = 0; q2 < 3; q2++) { const k = chave(idx[t * 3 + q2]); if (!pai.has(k)) pai.set(k, k); }
  for (const t of marcados) { const a = raiz(chave(idx[t * 3])); for (let q2 = 1; q2 < 3; q2++) pai.set(raiz(chave(idx[t * 3 + q2])), a); }
  const regioes = new Map();
  for (const t of marcados) { const r = raiz(chave(idx[t * 3])); if (!regioes.has(r)) regioes.set(r, { tris: [], pontos: new Set() }); const g = regioes.get(r); g.tris.push(t); for (let q2 = 0; q2 < 3; q2++) g.pontos.add(idx[t * 3 + q2]); }
  const saida = [];
  for (const g of regioes.values()) {
    const soma = new Map();
    for (const v of g.pontos) for (let k = 0; k < 4; k++) soma.set(ossoDe[v * 4 + k], (soma.get(ossoDe[v * 4 + k]) ?? 0) + peso[v * 4 + k]);
    const osso = [...soma].sort((a, b) => b[1] - a[1])[0][0], s = lado(nomes[osso]);
    for (const v of g.pontos) {
      O.set([osso, 0, 0, 0], v * 4); W.set([255, 0, 0, 0], v * 4);
      const p = pt(X, v);
      if (!s) { T.set(p, v * 3); continue; }
      const [cx, cy] = corpo.ossos[s > 0 ? 'ArmL' : 'ArmR'], c = Math.cos(q * s), si = Math.sin(q * s), x = p[0] - cx, y = p[1] - cy;
      T.set([cx + c * x - si * y, cy + si * x + c * y, p[2]], v * 3);
    }
    saida.push({ triangulos: g.tris.length, osso: nomes[osso] });
  }
  return { pos: T, ossoDe: O, peso: W, regioes: saida };
}

/**
 * DESLIGAR O BRAÇO (29/11/2026; o dono, depois do "evitar de distorcer" piorar: "o ideal seria ir aonde que tá distorcendo e sei lá
 * desligar"): nos pontos dos triângulos `marcados` (ou em TODOS, com `marcados` null) o peso dos ossos do braço sai — ficam só os do
 * tronco, na mesma proporção (sem nenhum do tronco, a clavícula do lado). Nos braços baixados `graus` cada ponto fica onde estava, e na
 * pose T também (o braço não o move mais). Nenhum triângulo sai. Devolve { pos, ossoDe, peso, pontos }.
 */
export function semBraco(corpo, { pos, idx, ossoDe, peso, nomes }, graus, marcados = null) {
  const sL = corpo.ossos.ArmL[0], lado = (n) => { const o = corpo.ossos[n]; return !o || /^Collar/.test(n) ? 0 : o[0] >= sL - 0.1 ? 1 : o[0] <= -sL + 0.1 ? -1 : 0; };
  const ld = nomes.map(lado), X = bracosAbaixo(corpo, pos, ossoDe, peso, nomes, graus);
  const T = Float32Array.from(pos), O = Uint8Array.from(ossoDe), W = Uint8Array.from(peso);
  const pontos = marcados ? new Set(marcados.flatMap((t) => [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]])) : new Set(Array.from({ length: pos.length / 3 }, (_, v) => v));
  const clavicula = (s) => Math.max(0, nomes.indexOf(s > 0 ? 'CollarL' : 'CollarR'));
  for (const v of pontos) {
    let s = 0;
    const fica = [];
    for (let k = 0; k < 4; k++) { const o = ossoDe[v * 4 + k], w = peso[v * 4 + k]; if (!w) continue; if (ld[o]) s = ld[o]; else fica.push([o, w]); }
    const soma = fica.reduce((a, [, w]) => a + w, 0);
    if (!soma) { O.set([clavicula(s || Math.sign(pos[v * 3]) || 1), 0, 0, 0], v * 4); W.set([255, 0, 0, 0], v * 4); }
    else { const b = em255([0, 1, 2, 3].map((k) => fica[k]?.[1] ?? 0)); for (let k = 0; k < 4; k++) { O[v * 4 + k] = fica[k]?.[0] ?? 0; W[v * 4 + k] = b[k]; } }
    T.set(pt(X, v), v * 3);
  }
  return { pos: T, ossoDe: O, peso: W, pontos: pontos.size };
}

/**
 * ESPELHAR A ARMADURA JÁ VESTIDA (29/11/2026; o dono: "aplica um espelhamento na armadura já no corpo do player (a minha)"): fica o lado
 * `lado` (1 = +x, a esquerda do boneco) — todo triângulo com algum ponto dele; o ponto do outro lado vai para x = 0, a costura — e o outro
 * lado é a cópia espelhada: x → −x, a volta trocada (a face para fora), a mesma cor e os pesos no osso do outro lado (ArmL ↔ ArmR,
 * Thumbl001 ↔ Thumbr001…). O corpo é simétrico (simetria.mjs), então a cópia veste o outro lado.
 * Devolve { pos, idx, cor, ossoDe, peso, ficou, saiu } (triângulos do lado que ficou / do que foi trocado).
 */
export function espelharArmadura({ pos, idx, cor, ossoDe, peso, nomes }, lado = 1) {
  const troca = { L: 'R', R: 'L', l: 'r', r: 'l' };
  const par = nomes.map((n, i) => { const m = /(L|R|l|r)(\d*)$/.exec(n); if (!m) return i; const k = nomes.indexOf(n.slice(0, m.index) + troca[m[1]] + m[2]); return k >= 0 ? k : i; });
  const P = [], O = [], W = [], I = [], C = [], novo = new Map();
  const ponto = (v) => {
    if (!novo.has(v)) {
      let x = pos[v * 3];
      if (x * lado < 0.05) x = 0;
      novo.set(v, P.length / 3); P.push(x, pos[v * 3 + 1], pos[v * 3 + 2]);
      for (let k = 0; k < 4; k++) { O.push(ossoDe[v * 4 + k]); W.push(peso[v * 4 + k]); }
    }
    return novo.get(v);
  };
  const nT = idx.length / 3;
  let ficou = 0;
  for (let t = 0; t < nT; t++) {
    const vs = [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]];
    if (!vs.some((v) => pos[v * 3] * lado > 0.05)) continue;
    I.push(...vs.map(ponto)); C.push(cor[t * 3], cor[t * 3 + 1], cor[t * 3 + 2]); ficou++;
  }
  const n = P.length / 3, espelho = new Int32Array(n);
  for (let v = 0; v < n; v++) {
    if (P[v * 3] === 0) { espelho[v] = v; continue; }
    espelho[v] = P.length / 3; P.push(-P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    for (let k = 0; k < 4; k++) { O.push(par[O[v * 4 + k]]); W.push(W[v * 4 + k]); }
  }
  const metade = I.length;
  for (let t = 0; t < metade; t += 3) {
    if (P[I[t] * 3] === 0 && P[I[t + 1] * 3] === 0 && P[I[t + 2] * 3] === 0) continue;   // (deitado na costura: um só)
    I.push(espelho[I[t]], espelho[I[t + 2]], espelho[I[t + 1]]);
    C.push(C[t], C[t + 1], C[t + 2]);
  }
  return { pos: Float32Array.from(P), idx: Uint32Array.from(I), cor: Uint8Array.from(C), ossoDe: Uint8Array.from(O), peso: Uint8Array.from(W), ficou, saiu: nT - ficou };
}

/**
 * A PELE QUE UMA ARMADURA GRAVADA ESCONDE (28/11/2026; o dono: "ele tá com a malha do peito por cima da malha da armadura (aquele problema
 * das layers)"): a `peleCoberta` na pose T e de braços baixados `graus` (a da hora de salvar), com o `dentro` largo — a pele que passa na
 * frente da peça com ela logo atrás (o peito saltado do corpo por cima da peça encaixada à mão) some; a margem da borda fica. O resto do
 * encosto é da CAMADA (guerreiro.js `comCamada`).
 */
export function escondeDaArmadura(corpo, { pos, idx, ossoDe, peso, nomes }, { graus = 70, alcance = 5, margem = 1, dentro = 6 } = {}) {
  const corpoBaixo = bracosAbaixo(corpo, corpo.P, corpo.ossoDe, corpo.peso, corpo.nomes, graus), pecaBaixo = bracosAbaixo(corpo, pos, ossoDe, peso, nomes, graus);
  return peleCoberta(corpo, [[corpo.P, pos], [corpoBaixo, pecaBaixo]], idx, { alcance, margem, dentro });
}

/** Os pontos SOLDADOS pela posição (a malha da Meshy e a colagem repetem o ponto em cada triângulo) e os vizinhos de cada um. */
export function soldar(P, I, casas = 3) {
  const n = P.length / 3, mapa = new Map(), id = new Int32Array(n);
  for (let v = 0; v < n; v++) { const k = `${P[v * 3].toFixed(casas)},${P[v * 3 + 1].toFixed(casas)},${P[v * 3 + 2].toFixed(casas)}`; if (!mapa.has(k)) mapa.set(k, v); id[v] = mapa.get(k); }
  const vizinhos = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) { const a = id[I[t + q]], b = id[I[t + (q + 1) % 3]]; vizinhos[a].add(b); vizinhos[b].add(a); }
  return { id, vizinhos };
}

/**
 * Os PESOS de uma malha (os pontos X) pela pele mais perto (`pele`, feita dos pontos do corpo na mesma pose que X): os dos três cantos
 * do triângulo, pelo baricentro, SEM pescoço e cabeça (viram a coluna de cima: as edições da aba Modelo mexem no pescoço e a gola
 * iria junto), alisados pelos vizinhos (`soldar`); `rigidos` (ponto → o ponto de onde copia: as fivelas) copiam. Devolve { nomes,
 * ossoDe, peso } como o corpo: 4 por ponto, o osso é o lugar em `nomes`, os pesos somam 255.
 */
// (`normais`: a normal de cada ponto de X — cada um pega a pele virada para o mesmo lado: no sovaco, a manga segue o braço e a lateral o
// tronco; sem isso, o ponto perto dos dois seguia os dois e esticava em "asa" ao subir o braço)
export function pesosPelaPele(X, { id, vizinhos }, corpo, aPele, rigidos = new Map(), normais = null) {
  const n = X.length / 3, nomes = corpo.nomes.slice(), sem = new Set(['Neck', 'Head']);
  const troca = nomes.indexOf('Spine') >= 0 ? nomes.indexOf('Spine') : nomes.indexOf('Spine001');
  const unicos = [...new Set(id)];
  let W = Array.from({ length: n }, () => new Float32Array(nomes.length));
  for (const v of unicos) {
    const p = aPele.perto(pt(X, v), normais ? pt(normais, v) : null), cantos = [0, 1, 2].map((k) => corpo.I[p.t * 3 + k]);
    cantos.forEach((c, k) => {
      for (let j = 0; j < 4; j++) {
        let o = corpo.ossoDe[c * 4 + j];
        const w = corpo.peso[c * 4 + j] / 255 * p.bar[k];
        if (!w) continue;
        if (sem.has(nomes[o]) && troca >= 0) o = troca;
        W[v][o] += w;
      }
    });
  }
  for (let it = 0; it < 3; it++) {
    const novo = W.map((w) => w.slice());
    for (const v of unicos) { const vz = [...vizinhos[v]]; if (!vz.length) continue; for (let o = 0; o < nomes.length; o++) novo[v][o] = 0.5 * W[v][o] + 0.5 * media(vz.map((w) => W[w][o])); }
    W = novo;
  }
  for (const [v, de] of rigidos) W[v] = W[de].slice();
  const ossoDe = new Uint8Array(n * 4), peso = new Uint8Array(n * 4);
  for (let v = 0; v < n; v++) {
    const w = W[id[v]], top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4).filter((o) => w[o] > 0.01), q = em255(top.map((o) => w[o]));
    top.forEach((o, j) => { ossoDe[v * 4 + j] = o; peso[v * 4 + j] = q[j]; });
    if (!top.length) { ossoDe[v * 4] = troca; peso[v * 4] = 255; }
  }
  return { nomes, ossoDe, peso };
}

/**
 * GRAVA uma armadura: assets/armaduras-de-arquivo/<id>.json e o id no FIM da lista (assets/armaduras-de-arquivo/lista.json, que o
 * jogo lê — js/assets.js `carregarArmadurasDeArquivo`). Outra armadura da lista no MESMO corpo, lugar e conjunto sai da lista (o
 * arquivo dela fica): é esta que veste o item agora. Devolve { arquivo, substituidas }. Com `previa` (um caminho), grava o mesmo
 * arquivo LÁ e não mexe no jogo nem na lista (a prévia do tamanho no editor).
 */
export function gravarArmadura({ id, rotulo, corpo, lugar, conjunto, de, nomes, pos, idx, cor, ossoDe, peso, esconde = null, escondeCriados = null, camada = 0, atras = null, atrasCm = 0, previa = null }) {
  if (!ID_VALIDO.test(id)) throw new Error(`id torto: ${id}`);
  if (!LUGARES.includes(lugar) || !Number.isInteger(conjunto) || conjunto < 1 || conjunto > 9) throw new Error('lugar ou conjunto torto');
  const pasta = path.join(RAIZ, 'assets/armaduras-de-arquivo'), cam = previa ? path.resolve(previa) : path.join(pasta, `${id}.json`);
  // (a TRAVA dos pesos, nos três caminhos de gravar: ponto cujos 4 pesos não somam 255 — ou que aponta para osso fora de `nomes` — é refeito
  // em 255 antes de ir para o arquivo; com soma errada o boneco animado leva o ponto para longe — T-022, as fitas nos ombros)
  let tortos = 0;
  peso = Uint8Array.from(peso); ossoDe = Uint8Array.from(ossoDe);
  for (let v = 0; v < pos.length / 3; v++) {
    for (let k = 0; k < 4; k++) if (ossoDe[v * 4 + k] >= nomes.length) { ossoDe[v * 4 + k] = 0; peso[v * 4 + k] = 0; }
    const w = [...peso.slice(v * 4, v * 4 + 4)], soma = w.reduce((a, b) => a + b, 0);
    if (soma === 255) continue;
    // (o "−1 que virou 255": uma fatia de 253 a 255 com as outras somando 255 a 258 é a sobra negativa do arredondamento — vale 0)
    const virou = w.findIndex((b) => b >= 253 && soma - b >= 255 && soma - b <= 258);
    if (virou >= 0) w[virou] = 0;
    peso.set(em255(w), v * 4); tortos++;
  }
  if (tortos) console.log(`[armadura] pesos refeitos em 255 em ${tortos} pontos (somavam outra coisa)`);
  fs.mkdirSync(path.dirname(cam), { recursive: true });
  fs.writeFileSync(cam, JSON.stringify({
    _leiame: `Armadura de arquivo "${id}" (${de} — não edite à mão): a malha vestida no corpo "${corpo}" (cm, pose T, o espaço da malha dele). pos (Float32), idx32 (Uint32), cor (Uint8 rgb por triângulo), ossoDe/peso (Uint8, 4 por ponto; o osso é o lugar em nomes; os pesos somam 255). Veste o item arm${conjunto}_${lugar} nesse corpo.`,
    id, rotulo, corpo, lugar, conjunto, nomes, vertices: pos.length / 3, triangulos: idx.length / 3,
    pos: para64(pos), idx32: para64(idx), cor: para64(cor), ossoDe: para64(ossoDe), peso: para64(peso),
    // (os triângulos da PELE do corpo que somem com ela vestida — o lugar deles no arquivo do corpo, Uint32)
    ...(esconde?.length ? { esconde: esconde.length, esconde32: para64(Uint32Array.from(esconde)) } : {}),
    // (… e os triângulos CRIADOS na aba Modelo que somem também: o meio de cada um no modelo, cm — guerreiro.js `criadosQueSomem`)
    ...(escondeCriados?.length ? { escondeCriados } : {}),
    // (a CAMADA: a peça vale na frente da pele onde as duas se encostam — guerreiro.js `comCamada`)
    ...(camada > 0 ? { camada } : {}),
    // (a pele que ela manda PARA TRÁS no desenho — a ponta que atravessa a peça some atrás dela: o lugar no arquivo do corpo, Uint32, e os cm)
    ...(atras?.length ? { atras: atras.length, atras32: para64(Uint32Array.from(atras)), atrasCm } : {}),
  }) + '\n');
  if (previa) return { arquivo: cam, substituidas: [] };
  const camLista = path.join(pasta, 'lista.json');
  let lista = [];
  try { lista = JSON.parse(fs.readFileSync(camLista, 'utf8')).armaduras ?? []; } catch { /* lista nova */ }
  const substituidas = lista.filter((x) => {
    if (x === id) return false;
    try { const o = JSON.parse(fs.readFileSync(path.join(pasta, `${x}.json`), 'utf8')); return o.corpo === corpo && o.lugar === lugar && o.conjunto === conjunto; } catch { return false; }
  });
  lista = [...lista.filter((x) => x !== id && !substituidas.includes(x)), id];
  fs.writeFileSync(camLista, `${JSON.stringify({ _leiame: 'As ARMADURAS DE ARQUIVO que o jogo carrega (js/assets.js `carregarArmadurasDeArquivo`): o id = assets/armaduras-de-arquivo/<id>.json. Gravada pelas ferramentas de ferramentas/armadura-de-arquivo/ (vestir.mjs, da-colagem.mjs — o "virar armadura" do editor).', armaduras: lista }, null, 2)}\n`);
  return { arquivo: path.relative(RAIZ, cam), substituidas };
}

/**
 * JUSTAR REGIÕES (06/12/2026, T-034; o dono: "essa armadura fica fora do encaixe do personagem, a parte da gola e ombreiras" → "pode
 * aproximar a gola e os ombros"): a armadura gravada (pose T, no corpo do arquivo) vai até `folga` cm da pele só onde a MÁSCARA pega —
 * `gola` (acima do pé do pescoço, perto do meio) e `ombros` (de perto do ombro para fora, na altura dele) —, sumindo em volta: o resto fica
 * como o dono a pôs. Quanto cada ponto anda sai da face de FORA (longe da pele e virada para fora), a distância dela alisada pela malha;
 * a face de dentro e as tampas da Meshy andam com o ponto de fora mais perto (o couro mantém a espessura), e os pedaços pequenos (os
 * laços) com o ponto da peça mais perto. Nenhum triângulo sai e os pesos ficam. Devolve { pos, mediu: { antes, depois } } — a folga de
 * cada região (90% dos pontos de fora).
 */
export function justarRegioes(corpo, { pos, idx }, { regioes = ['gola', 'ombros'], folga = 0.8 } = {}) {
  const X = Float32Array.from(pos), n = X.length / 3, { id, vizinhos } = soldar(X, idx), aPele = pele(corpo.P, corpo.I);
  const unicos = [...new Set(id)], J = corpo.ossos, pescoco = J.Neck[1], ombroX = J.ArmL[0], ombroY = J.ArmL[1];
  const s = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mascara = (p) => {
    const ax = Math.abs(p[0]);
    const gola = regioes.includes('gola') ? s(p[1], pescoco - 9, pescoco - 4) * (1 - s(ax, 10, 14)) : 0;
    const ombros = regioes.includes('ombros') ? s(ax, ombroX - 7, ombroX - 2) * s(p[1], ombroY - 16, ombroY - 11) : 0;
    return Math.max(gola, ombros);
  };
  const regiao = (p) => (p[1] > pescoco - 6 && Math.abs(p[0]) < 9 ? 'gola' : Math.abs(p[0]) > ombroX - 3 && p[1] > ombroY - 12 ? 'ombros' : null);
  // os pedaços: os grandes são a peça; os pequenos (laços, fivelas) andam com o ponto dela mais perto
  const pai = Int32Array.from({ length: n }, (_, i) => i), raiz = (x) => { while (pai[x] !== x) x = pai[x] = pai[pai[x]]; return x; };
  for (let t = 0; t < idx.length; t += 3) { const a = raiz(id[idx[t]]); pai[raiz(id[idx[t + 1]])] = a; pai[raiz(id[idx[t + 2]])] = a; }
  const tam = new Map(); for (const v of unicos) { const r = raiz(v); tam.set(r, (tam.get(r) ?? 0) + 1); }
  const maior = Math.max(...tam.values()), daPeca = (v) => tam.get(raiz(v)) >= 0.05 * maior;
  const perto = (v, lista) => { let b = -1, bd = Infinity; for (const w of lista) { const d = (X[v * 3] - X[w * 3]) ** 2 + (X[v * 3 + 1] - X[w * 3 + 1]) ** 2 + (X[v * 3 + 2] - X[w * 3 + 2]) ** 2; if (d < bd) { bd = d; b = w; } } return b; };
  const peca = unicos.filter(daPeca), soltos = unicos.filter((v) => !daPeca(v)), apoio = new Map(soltos.map((v) => [v, perto(v, peca)]));
  const normaisDe = () => {
    const N = new Float32Array(n * 3);
    for (let t = 0; t < idx.length; t += 3) { const a = pt(X, idx[t]), b = pt(X, idx[t + 1]), c = pt(X, idx[t + 2]), f = cross(sub(b, a), sub(c, a)); for (let q = 0; q < 3; q++) { const u = id[idx[t + q]]; N[u * 3] += f[0]; N[u * 3 + 1] += f[1]; N[u * 3 + 2] += f[2]; } }
    return N;
  };
  const medir = () => {
    const r = { gola: [], ombros: [] };
    const N = normaisDe();
    for (const v of peca) { const p = pt(X, v), g = regiao(p), q = aPele.perto(p); if (g && dot(pt(N, v), q.fora) > 0) r[g].push(q.d); }
    return Object.fromEntries(Object.entries(r).map(([k, l]) => { l.sort((a, b) => a - b); return [k, l.length ? { '90%': +l[Math.floor(l.length * 0.9)].toFixed(1), dentro: l.filter((d) => d < 0).length } : null]; }));
  };
  const antes = medir();
  for (let volta = 0; volta < 3; volta++) {
    // a normal de cada ponto (a soma das dos triângulos em volta): a face de fora é a virada para longe da pele
    const N = normaisDe();
    const D = new Map(), F = new Map(), M = new Map();
    for (const v of peca) { const p = pt(X, v), q = aPele.perto(p); D.set(v, q.d); F.set(v, q.fora); M.set(v, mascara(p)); }
    const fora = new Set(peca.filter((v) => dot(pt(N, v), F.get(v)) > 0 && M.get(v) > 0.01));
    // (a distância da face de fora alisada por ela mesma: o relevo não vira degrau)
    let S = new Map([...fora].map((v) => [v, D.get(v)]));
    for (let it = 0; it < 3; it++) { const nS = new Map(S); for (const v of fora) { const vz = [...vizinhos[v]].filter((w) => S.has(w)); if (vz.length) nS.set(v, 0.5 * S.get(v) + 0.5 * media(vz.map((w) => S.get(w)))); } S = nS; }
    const u = new Float32Array(n * 3), tem = new Set();
    for (const v of fora) { const k = Math.max((folga - S.get(v)) * M.get(v), 0.5 * folga - D.get(v)), f = F.get(v); u[v * 3] = f[0] * k; u[v * 3 + 1] = f[1] * k; u[v * 3 + 2] = f[2] * k; tem.add(v); }
    // (a face de dentro e as tampas: com o ponto de fora mais perto, vezes a máscara dela)
    const lista = [...fora];
    if (lista.length) for (const v of peca) if (!tem.has(v) && M.get(v) > 0.01) { const b = perto(v, lista), m = M.get(v) / Math.max(M.get(b), 1e-3); for (let k = 0; k < 3; k++) u[v * 3 + k] = u[b * 3 + k] * Math.min(1, m); }
    // (alisado pela malha: a peça anda inteira)
    for (let it = 0; it < 4; it++) { const nu = u.slice(); for (const v of peca) { const vz = [...vizinhos[v]].filter(daPeca); if (!vz.length) continue; for (let k = 0; k < 3; k++) nu[v * 3 + k] = 0.5 * u[v * 3 + k] + 0.5 * media(vz.map((w) => u[w * 3 + k])); } u.set(nu); }
    for (const v of soltos) { const b = apoio.get(v); for (let k = 0; k < 3; k++) u[v * 3 + k] = u[b * 3 + k]; }
    for (let v = 0; v < n; v++) { const r = id[v]; X[v * 3] += u[r * 3]; X[v * 3 + 1] += u[r * 3 + 1]; X[v * 3 + 2] += u[r * 3 + 2]; }
  }
  return { pos: X, mediu: { antes, depois: medir() } };
}
