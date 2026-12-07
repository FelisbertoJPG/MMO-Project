// AS PEÇAS DO JARDIM APODRECIDO (07/12/2026) — a casa da Mycohydra, no jeito da imagem que o dono
// trouxe (um pomar podre e enevoado: árvores retorcidas com frutas podres penduradas, flores gigantes
// murchas, folhas largas e um riacho de água parada). Tudo DESENHADO EM CÓDIGO, como a moita de capim
// (`ferramentas/lowpoly/arbusto.mjs`): low poly, faces planas, sem textura, a cor nos vértices.
//
// Grava em `assets/dungeon/`:
//   - jd-Tree_Podre_1..3      a árvore retorcida (tronco torto, raízes, galhos que se curvam, tufos
//                             escuros de folha e as frutas podres penduradas por um cabinho);
//   - jd-Flower_Murcha_1..3   a flor gigante murcha: de pé com a cabeça tombada, CAÍDA no chão com as
//                             pétalas espalhadas, e a pequena de cabeça para baixo;
//   - jd-Plant_Folhas_1..2    a touceira de folhas largas que se arqueiam até o chão;
//   - jd-Plant_Frutas         as frutas podres caídas (e umas pétalas soltas);
//   - jd-Rock_Musgo_1..3      a pedra escura com musgo em cima: baixa (do riacho), redonda e alta (da borda)
//                             — as `lp-Rock` claras saltavam no escuro do jardim.
// O nome diz a categoria e o LOD (categorias.js, lod.js): `Tree` = natureza e cartaz de longe; `Flower` e
// `Plant` = natureza, some antes; `Rock_` = pedra. A cor NÃO é multiplicada no `tuneMaterials` (já é a do jardim).
// Quem as põe no mapa é `ferramentas/cenarios/jardim.mjs`.
//
// Determinístico: rodar de novo redesenha os mesmos modelos.
// Uso (da raiz do jogo): node ferramentas/cenarios/jardim-pecas.mjs
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gravarGlb, caixaDoGlb } from '../lowpoly/glb.mjs';

// ---- cor (o .glb guarda a cor LINEAR) e vetores
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (h) => [16, 8, 0].map((d) => linear(((h >> d) & 255) / 255));
const mistura = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const tom = (c, k) => c.map((v) => v * k);
const soma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const menos = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const esc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const pv = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pe = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return esc(a, 1 / l); };
const CIMA = [0, 1, 0];
/** Dois vetores unitários perpendiculares a `e` (e entre si). */
const base = (e) => { const h = unit(pv(Math.abs(e[1]) < 0.9 ? CIMA : [1, 0, 0], e)); return [h, unit(pv(e, h))]; };

// ---- a paleta do jardim (sRGB, como no desenho)
const C = {
  casca: hex(0x3b2e24), cascaClara: hex(0x55473a), musgo: hex(0x4a4c26), raiz: hex(0x2c231b),
  folha: hex(0x24301a), folhaMeio: hex(0x36421f), folhaPonta: hex(0x5a5a28), folhaSeca: hex(0x5a4222),
  fruta: hex(0x5a2414), frutaViva: hex(0x7a3418), frutaPodre: hex(0x26140a), cabo: hex(0x2a2016),
  petalaPe: hex(0xb2552f), petala: hex(0x933b25), petalaPonta: hex(0x5e2416), mancha: hex(0x3c1e0e),
  miolo: hex(0x3a2a12), mioloClaro: hex(0x6e5622), mioloPonta: hex(0x24180a),
  haste: hex(0x45502a), hasteEscura: hex(0x323a1e),
  pedra: hex(0x47443b), pedraMusgo: hex(0x4a522c), pedraEscura: hex(0x2a2822),
  folhao: hex(0x23361a), folhaoMeio: hex(0x334622), folhaoPonta: hex(0x5a5026), folhaoSeca: hex(0x553a1c),
};

/** A malha de uma peça: triângulos soltos (faces planas), a cor nos vértices. */
class Malha {
  constructor(semente) { this.pos = []; this.normal = []; this.cor = []; this.s = semente >>> 0 || 1; }
  rnd() { return ((this.s = (this.s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  entre(a, b) { return a + this.rnd() * (b - a); }
  /** Grava o triângulo com a normal `n` (puxada para CIMA por `cima`: recebe a luz do céu, como o capim). */
  empurra(a, b, c, ca, cb, cc, n, cima) {
    const m = unit([n[0], n[1] + cima, n[2]]);
    this.pos.push(...a, ...b, ...c); this.cor.push(...ca, ...cb, ...cc);
    for (let i = 0; i < 3; i++) this.normal.push(...m);
  }
  /** Um triângulo virado para FORA de `dentro`. */
  tri(a, b, c, ca, cb = ca, cc = ca, { dentro = null, cima = 0 } = {}) {
    let n = pv(menos(b, a), menos(c, a));
    if (Math.hypot(...n) < 1e-12) return;
    n = unit(n);
    if (dentro && pe(n, menos(soma(soma(a, b), c), esc(dentro, 3))) < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; n = esc(n, -1); }
    this.empurra(a, b, c, ca, cb, cc, n, cima);
  }
  /** As DUAS faces (pétala, folha), cada uma com a sua normal. */
  lamina(a, b, c, ca, cb = ca, cc = ca, cima = 0) {
    let n = pv(menos(b, a), menos(c, a));
    if (Math.hypot(...n) < 1e-12) return;
    n = unit(n);
    this.empurra(a, b, c, ca, cb, cc, n, cima);
    this.empurra(a, c, b, ca, cc, cb, esc(n, -1), cima);
  }

  /**
   * Um TUBO (tronco, galho, raiz, haste) pela espinha `P` com os raios `R`: `lados` faces por anel,
   * o anel um pouco torto (`rugas`), a cor de cada vértice por `cor(i, k)` e a ponta fechada.
   */
  tubo(P, R, lados, cor, { fecha = true, rugas = 0.1, cima = 0 } = {}) {
    const n = P.length, T = P.map((_, i) => unit(menos(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)])));
    let nn = base(T[0])[0];
    const aneis = [], cores = [];
    for (let i = 0; i < n; i++) {
      nn = unit(menos(nn, esc(T[i], pe(nn, T[i]))));
      const bb = pv(T[i], nn);
      aneis.push([]); cores.push([]);
      for (let k = 0; k < lados; k++) {
        const t = (k / lados) * Math.PI * 2 + i * 0.35, r = R[i] * (1 + (this.rnd() - 0.5) * 2 * rugas);
        aneis[i].push(soma(P[i], soma(esc(nn, Math.cos(t) * r), esc(bb, Math.sin(t) * r))));
        cores[i].push(cor(i, k));
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const m = esc(soma(P[i], P[i + 1]), 0.5);
      for (let k = 0; k < lados; k++) {
        const k2 = (k + 1) % lados, a = aneis[i][k], b = aneis[i][k2], c = aneis[i + 1][k2], d = aneis[i + 1][k];
        this.tri(a, b, c, cores[i][k], cores[i][k2], cores[i + 1][k2], { dentro: m, cima });
        this.tri(a, c, d, cores[i][k], cores[i + 1][k2], cores[i + 1][k], { dentro: m, cima });
      }
    }
    if (fecha) {
      const ponta = soma(P[n - 1], esc(T[n - 1], R[n - 1] * 0.9)), dentro = menos(P[n - 1], esc(T[n - 1], R[n - 1]));
      for (let k = 0; k < lados; k++) this.tri(aneis[n - 1][k], aneis[n - 1][(k + 1) % lados], ponta, cores[n - 1][k], cores[n - 1][(k + 1) % lados], cores[n - 1][k], { dentro, cima });
    }
  }

  /** Uma BOLOTA facetada (o tufo de folhas, a fruta): o icosaedro dividido `div` vezes, torto e achatado. */
  bolota(centro, raio, { achata = 1, torto = 0.22, div = 1, cor, cima = 0 }) {
    const t = (1 + Math.sqrt(5)) / 2;
    let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let d = 0; d < div; d++) {
      const meio = new Map(), F2 = [];
      const m = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!meio.has(k)) { meio.set(k, V.length); V.push(unit(soma(V[a], V[b]))); } return meio.get(k); };
      for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); F2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
      F = F2;
    }
    const P = V.map((v) => { const r = raio * (1 + (this.rnd() - 0.5) * 2 * torto); return soma(centro, [v[0] * r, v[1] * r * achata, v[2] * r]); });
    const K = V.map((v) => cor(v[1], this.rnd()));
    for (const [a, b, c] of F) this.tri(P[a], P[b], P[c], K[a], K[b], K[c], { dentro: centro, cima });
  }

  /**
   * Uma PÉTALA (ou folha): nasce em `pe0` saindo do eixo `eixo` para o lado `h`, aberta `abre` rad do
   * eixo, e PESA (`peso`: a ponta vai caindo, como a pétala murcha); `comp` × `larg` m, as beiradas
   * em concha (`concha`, + = para o lado do eixo) e amassadas (`amassa`). `chao`: nada passa dele
   * (a pétala caída se deita no chão). `cores(u, v, sorte)` = a cor de cada vértice (u ao longo, v de lado).
   */
  petala(pe0, eixo, h, { comp, larg, abre, peso, concha = 0.2, amassa = 0.05, chao = -Infinity, cores, cima = 0.35, nU = 5 }) {
    const lado = unit(pv(eixo, h));
    let dir = unit(soma(esc(eixo, Math.cos(abre)), esc(h, Math.sin(abre))));
    const linhas = [];
    let S = pe0;
    for (let j = 0; j <= nU; j++) {
      const u = j / nU;
      if (j) { dir = unit(soma(dir, [0, -peso / nU, 0])); S = soma(S, esc(dir, comp / nU)); }
      const n = unit(pv(dir, lado)), w = larg * Math.sin(Math.PI * (0.1 + 0.9 * u)) ** 0.65;
      linhas.push([-1, 0, 1].map((v) => {
        const rug = v ? (this.rnd() - 0.5) * 2 * amassa * comp : 0;
        let p = soma(soma(S, esc(lado, v * w)), esc(n, concha * v * v * w + rug));
        if (p[1] < chao) p = [p[0], chao + this.rnd() * 0.02, p[2]];
        return { p, c: cores(u, v, this.rnd()) };
      }));
    }
    for (let j = 0; j < nU; j++) for (let k = 0; k < 2; k++) {
      const a = linhas[j][k], b = linhas[j][k + 1], c = linhas[j + 1][k + 1], d = linhas[j + 1][k];
      this.lamina(a.p, b.p, c.p, a.c, b.c, c.c, cima);
      this.lamina(a.p, c.p, d.p, a.c, c.c, d.c, cima);
    }
  }
}

// ---- as cores das partes
const corDaPetala = (u, v, sorte) => {
  let c = u < 0.45 ? mistura(C.petalaPe, C.petala, u / 0.45) : mistura(C.petala, C.petalaPonta, (u - 0.45) / 0.55);
  if (v) c = tom(c, 0.84);
  if (sorte < 0.14) c = mistura(c, C.mancha, 0.6);           // as manchas da podridão
  return tom(c, 0.9 + sorte * 0.2);
};
const corDoFolhao = (seca) => (u, v, sorte) => {
  let c = u < 0.5 ? mistura(C.folhao, C.folhaoMeio, u / 0.5) : mistura(C.folhaoMeio, C.folhaoPonta, (u - 0.5) / 0.5);
  if (seca) c = mistura(c, C.folhaoSeca, 0.75);
  if (v) c = tom(c, 0.85);
  return tom(c, 0.88 + sorte * 0.22);
};
const corDaFruta = (viva) => (y, sorte) => {
  // o alto mais vivo, o fundo PODRE (escuro), umas manchas
  let c = mistura(viva ? C.frutaViva : C.fruta, C.frutaPodre, Math.max(0, -y) * 0.85);
  if (sorte < 0.18) c = mistura(c, C.frutaPodre, 0.7);
  return tom(c, 0.85 + sorte * 0.3);
};

/** Uma FRUTA (a esfera torta) com o cabinho saindo de cima, pendurada em `ponto` por `cabo` m. */
function frutaPendurada(M, ponto, cabo, r) {
  const fim = soma(ponto, [M.entre(-0.08, 0.08), -cabo, M.entre(-0.08, 0.08)]);
  M.tubo([ponto, esc(soma(ponto, fim), 0.5), fim], [0.03, 0.025, 0.02], 3, () => C.cabo, { fecha: false, rugas: 0 });
  M.bolota(soma(fim, [0, -r * 0.85, 0]), r, { achata: 0.92, torto: 0.12, div: 0, cor: corDaFruta(M.rnd() < 0.4), cima: 0.15 });
}

// ---------------------------------------------------------------- a ÁRVORE retorcida
function arvore({ semente, altura, tronco, galhos, frutas, inclina, copa }) {
  const M = new Malha(semente);
  const fase = M.entre(0, Math.PI * 2), H = altura * 0.5;
  const lean = [Math.cos(fase) * inclina, Math.sin(fase) * inclina];
  // o TRONCO: torto (dois senos de fases diferentes) e inclinado, grosso no pé
  const P = [], R = [];
  for (let i = 0, n = 9; i <= n; i++) {
    const t = i / n;
    P.push([lean[0] * t * t * H * 0.45 + Math.sin(t * 4.6 + fase) * 0.5 * t, t * H, lean[1] * t * t * H * 0.45 + Math.cos(t * 3.7 + fase * 1.3) * 0.5 * t]);
    R.push(tronco * (i === 0 ? 1.75 : i === 1 ? 1.3 : 1.15 - 0.4 * t));
  }
  P[0] = [P[0][0], -0.3, P[0][2]];
  const corCasca = () => {
    const s = M.rnd();
    return tom(s < 0.2 ? mistura(C.casca, C.musgo, 0.65) : mistura(C.casca, C.cascaClara, M.rnd() * 0.55), 0.85 + M.rnd() * 0.3);
  };
  M.tubo(P, R, 7, corCasca, { rugas: 0.16 });
  // as RAÍZES: saem do pé, vão para fora e entram no chão
  const nRaizes = 4 + Math.floor(M.rnd() * 2);
  for (let j = 0; j < nRaizes; j++) {
    const g = fase + (j / nRaizes) * Math.PI * 2 + M.entre(-0.3, 0.3), d = [Math.cos(g), 0, Math.sin(g)], l = M.entre(1.3, 2.2) * tronco / 0.6;
    // (deitada no chão: a ponta entra na terra, nada de "perna" em pé)
    const o = [P[0][0], 0.45, P[0][2]];
    M.tubo([soma(o, esc(d, R[0] * 0.3)), soma(soma(o, esc(d, R[0] * 0.5 + l * 0.4)), [0, -0.3, 0]), soma(soma(o, esc(d, R[0] * 0.5 + l * 0.75)), [0, -0.6, 0]), soma(soma(o, esc(d, R[0] * 0.5 + l)), [0, -1.0, 0])],
      [tronco * 0.55, tronco * 0.36, tronco * 0.24, tronco * 0.12], 5, () => tom(C.raiz, 0.85 + M.rnd() * 0.3), { rugas: 0.15 });
  }
  // os GALHOS: do terço de cima do tronco, sobem e se curvam para baixo na ponta (com um galho menor)
  const noTronco = (t) => { const f = t * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), u = f - i; return mistura(P[i], P[i + 1], u); };
  const tufos = [], pontos = [];   // os tufos de folha [centro, raio] e os pontos dos galhos (para as frutas)
  const galho = (o, g, sobe, L, r0, r1, nivel, seco = false) => {
    const h = [Math.cos(g), 0, Math.sin(g)], lado = [-h[2], 0, h[0]], onda = M.entre(0, 6);
    const S = [];
    for (let i = 0, n = 7; i <= n; i++) {
      const s = i / n;
      // sobe e CAI na ponta (o galho velho pesa), torcendo para os lados
      S.push(soma(soma(soma(o, esc(h, L * s)), [0, L * Math.sin(sobe) * s * (1.3 - s * 1.35), 0]), esc(lado, Math.sin(s * 5.5 + onda) * 0.34 * s * L / 4)));
    }
    M.tubo(S, S.map((_, i) => r0 + (r1 - r0) * (i / (S.length - 1))), 5, corCasca, { rugas: 0.14 });
    for (let i = 2; i < S.length; i++) pontos.push(S[i]);
    // a folhagem, em tufos soltos: na ponta e no meio (um pouco acima do galho); o galho SECO fica pelado
    if (seco) return S;
    const rt = copa * M.entre(0.8, 1.1) * (nivel ? 0.8 : 1);
    tufos.push([soma(S[S.length - 1], [0, rt * 0.3, 0]), rt]);
    if (!nivel) tufos.push([soma(S[4], [0, rt * 0.5, 0]), rt * 0.8]);
    return S;
  };
  for (let j = 0; j < galhos; j++) {
    const o = noTronco(M.entre(0.55, 1)), g = fase + (j / galhos) * Math.PI * 2 + M.entre(-0.35, 0.35);
    const L = altura * M.entre(0.45, 0.6), S = galho(o, g, M.entre(0.6, 1.0), L, tronco * 0.55, 0.07, 0, j === 1);
    galho(S[3], g + (M.rnd() < 0.5 ? -1 : 1) * M.entre(0.6, 1.0), M.entre(0.3, 0.7), L * M.entre(0.4, 0.55), tronco * 0.26, 0.04, 1);
  }
  // um tufo no alto do tronco
  tufos.push([soma(P[P.length - 1], [0, copa * 0.9, 0]), copa * 1.1]);
  const corDaCopa = (y, s) => {
    const c = y > 0.3 ? mistura(C.folhaMeio, C.folhaPonta, (y - 0.3) * 0.7) : mistura(C.folha, C.folhaMeio, (y + 1) / 1.3);
    return tom(s < 0.12 ? mistura(c, C.folhaSeca, 0.7) : c, 0.85 + s * 0.3);
  };
  for (const [c, r] of tufos) M.bolota(c, r, { achata: 0.7, torto: 0.3, div: 1, cor: corDaCopa, cima: 0.55 });
  // as FRUTAS penduradas: debaixo dos galhos, fora dos tufos
  for (let n = 0, postas = 0; n < frutas * 6 && postas < frutas; n++) {
    const p = pontos[Math.floor(M.rnd() * pontos.length)], cabo = M.entre(0.3, 0.9), r = M.entre(0.2, 0.3);
    const fruta = soma(p, [0, -cabo - r, 0]);
    if (tufos.some(([c, rt]) => Math.hypot(fruta[0] - c[0], (fruta[1] - c[1]) / 0.7, fruta[2] - c[2]) < rt + r * 0.6)) continue;
    frutaPendurada(M, p, cabo, r);
    postas++;
  }
  return M;
}

// ---------------------------------------------------------------- a FLOR gigante murcha
/** A cabeça da flor em `centro`, virada para `eixo`: o miolo, o cálice e as pétalas murchas. */
function cabeca(M, centro, eixo, { petalas, comp, larg, abre, peso, chao = -Infinity, falta = 1 }) {
  const [h0, l0] = base(eixo), rd = comp * 0.3;
  // o cálice (liga a haste ao miolo) e o MIOLO: um disco abaulado escuro, mais claro em anel
  M.tubo([soma(centro, esc(eixo, -0.42)), soma(centro, esc(eixo, -0.14)), centro], [0.09, rd * 0.62, rd * 0.95], 7, () => tom(C.hasteEscura, 0.9 + M.rnd() * 0.2), { fecha: false, rugas: 0.05 });
  const anel = (r, alt) => Array.from({ length: 10 }, (_, k) => { const t = (k / 10) * Math.PI * 2; return soma(soma(centro, esc(eixo, alt)), soma(esc(h0, Math.cos(t) * r), esc(l0, Math.sin(t) * r))); });
  const a1 = anel(rd, 0), a2 = anel(rd * 0.55, rd * 0.22), topo = soma(centro, esc(eixo, rd * 0.3));
  for (let k = 0; k < 10; k++) {
    const k2 = (k + 1) % 10, s = () => tom(C.miolo, 0.8 + M.rnd() * 0.4);
    M.tri(a1[k], a1[k2], a2[k2], s(), s(), tom(C.mioloClaro, 0.9), { dentro: centro });
    M.tri(a1[k], a2[k2], a2[k], s(), tom(C.mioloClaro, 0.9), tom(C.mioloClaro, 0.9), { dentro: centro });
    M.tri(a2[k], a2[k2], topo, tom(C.mioloClaro, 0.8), tom(C.mioloClaro, 0.8), C.mioloPonta, { dentro: centro });
  }
  // as PÉTALAS em volta do miolo (uma ou outra já caiu: `falta`)
  const g0 = M.entre(0, 6);
  for (let k = 0; k < petalas; k++) {
    if (k === falta) continue;
    const t = g0 + (k / petalas) * Math.PI * 2 + M.entre(-0.12, 0.12), h = unit(soma(esc(h0, Math.cos(t)), esc(l0, Math.sin(t))));
    M.petala(soma(centro, esc(h, rd * 0.8)), eixo, h, {
      comp: comp * M.entre(0.85, 1.15), larg: larg * M.entre(0.85, 1.1), abre: abre + M.entre(-0.15, 0.25), peso: peso * M.entre(0.7, 1.3),
      concha: M.entre(0.05, 0.35), amassa: 0.06, chao, cores: corDaPetala, nU: 6,
    });
  }
}
/** Uma folha da haste (ou do chão): sai de `pe0` para o lado `h`, arqueando. */
const folhaDe = (M, pe0, h, comp, larg, seca = false, abre = 0.7, peso = 2) => M.petala(pe0, CIMA, h, {
  comp, larg, abre, peso, concha: -0.18, amassa: 0.04, chao: 0.02, cores: corDoFolhao(seca), cima: 0.45, nU: 5,
});
/** A haste curva (Bézier) de `de` até `ate` passando por `meio`. */
const haste = (de, meio, ate, n = 7) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return soma(soma(esc(de, (1 - t) ** 2), esc(meio, 2 * t * (1 - t))), esc(ate, t * t)); });

function florEmPe({ semente, altura, arco, petalas, comp, larg, peso, abre }) {
  const M = new Malha(semente), g = M.entre(0, 6.28), h = [Math.cos(g), 0, Math.sin(g)];
  const ate = soma(esc(h, arco), [0, altura * 0.82, 0]), S = haste([0, -0.1, 0], [0, altura * 1.08, 0], ate);
  M.tubo(S, S.map((_, i) => 0.11 - 0.04 * (i / (S.length - 1))), 5, () => tom(C.haste, 0.85 + M.rnd() * 0.3), { fecha: false, rugas: 0.06 });
  const eixo = unit(menos(S[S.length - 1], S[S.length - 2]));
  cabeca(M, soma(S[S.length - 1], esc(eixo, 0.25)), eixo, { petalas, comp, larg, abre, peso, chao: 0.03, falta: Math.floor(M.rnd() * petalas) });
  // as folhas da haste
  for (const f of [0.22, 0.42]) {
    const gf = g + M.entre(1.6, 4.6), p = S[Math.round(f * (S.length - 1))];
    folhaDe(M, p, [Math.cos(gf), 0, Math.sin(gf)], comp * 0.75, comp * 0.28, M.rnd() < 0.4, 0.75, 2.4);
  }
  return M;
}

function florCaida({ semente, petalas, comp, larg }) {
  // a cabeça DEITADA de lado no chão (o rosto olhando para o lado e para cima), as pétalas espalhadas
  // no chão, e o toco da haste quebrada
  const M = new Malha(semente), eixo = unit([Math.sin(1.2), Math.cos(1.2), 0]);
  const centro = [0, comp * 0.26, 0];
  cabeca(M, centro, eixo, { petalas, comp, larg, abre: 1.5, peso: 1.1, chao: 0.04, falta: -1 });
  const S = haste(soma(centro, esc(eixo, -0.4)), [-comp * 0.9, 0.16, 0.25], [-comp * 1.8, 0.1, 0.5], 5);
  M.tubo(S, S.map(() => 0.09), 5, () => tom(C.hasteEscura, 0.85 + M.rnd() * 0.3), { rugas: 0.08 });
  folhaDe(M, S[3], unit([0.2, 0, 1]), comp * 0.6, comp * 0.22, true, 1.4, 0.6);
  return M;
}

function florPendurada({ semente, altura, petalas, comp, larg }) {
  // a pequena de cabeça para BAIXO: a haste faz a volta e a flor fecha num sino murcho
  const M = new Malha(semente), g = M.entre(0, 6.28), h = [Math.cos(g), 0, Math.sin(g)];
  const S = haste([0, -0.1, 0], soma([0, altura * 1.35, 0], esc(h, altura * 0.1)), soma([0, altura * 0.78, 0], esc(h, altura * 0.42)));
  M.tubo(S, S.map((_, i) => 0.085 - 0.03 * (i / (S.length - 1))), 5, () => tom(C.haste, 0.85 + M.rnd() * 0.3), { fecha: false, rugas: 0.06 });
  const eixo = unit(menos(S[S.length - 1], S[S.length - 2]));
  cabeca(M, soma(S[S.length - 1], esc(eixo, 0.2)), eixo, { petalas, comp, larg, abre: 0.75, peso: 0.9, chao: 0.03, falta: Math.floor(M.rnd() * petalas) });
  folhaDe(M, S[2], unit(esc(h, -1)), comp * 0.9, comp * 0.3, false, 0.8, 2.2);
  return M;
}

// ---------------------------------------------------------------- as FOLHAS largas e as FRUTAS caídas
function folhas({ semente, n, comp, larg }) {
  const M = new Malha(semente), g0 = M.entre(0, 6.28);
  for (let k = 0; k < n; k++) {
    const g = g0 + (k / n) * Math.PI * 2 + M.entre(-0.25, 0.25), h = [Math.cos(g), 0, Math.sin(g)];
    folhaDe(M, soma(esc(h, 0.08), [0, -0.05, 0]), h, comp * M.entre(0.75, 1.15), larg * M.entre(0.85, 1.15), M.rnd() < 0.25, M.entre(0.25, 0.55), M.entre(1.4, 2.3));
  }
  return M;
}

function frutasCaidas({ semente }) {
  const M = new Malha(semente);
  for (let k = 0; k < 5; k++) {
    const g = M.entre(0, 6.28), d = k ? M.entre(0.25, 0.7) : 0, r = M.entre(0.18, 0.28);
    M.bolota([Math.cos(g) * d, r * 0.62, Math.sin(g) * d], r, { achata: 0.8, torto: 0.16, div: 1, cor: corDaFruta(k % 2 === 0), cima: 0.2 });
  }
  for (let k = 0; k < 3; k++) {
    const g = M.entre(0, 6.28), h = [Math.cos(g), 0, Math.sin(g)];
    M.petala(soma(esc(h, M.entre(0.4, 0.9)), [0, 0.06, 0]), CIMA, h, { comp: M.entre(0.6, 0.9), larg: 0.3, abre: 1.5, peso: 0.4, concha: 0.15, amassa: 0.05, chao: 0.03, cores: corDaPetala, nU: 4 });
  }
  return M;
}

// ---------------------------------------------------------------- a PEDRA com musgo
/** Pedras escuras (bolotas juntas, o pé enterrado), com musgo no alto: `blocos` = [[x, y, z, raio, achata]]. */
function pedra({ semente, blocos }) {
  const M = new Malha(semente);
  const cor = (y, s) => { let c = mistura(C.pedra, C.pedraMusgo, Math.max(0, y) ** 1.5 * 0.95); if (s < 0.16) c = mistura(c, C.pedraEscura, 0.6); return tom(c, 0.85 + s * 0.3); };
  for (const [x, y, z, r, achata] of blocos) M.bolota([x, y, z], r, { achata, torto: 0.3, div: 1, cor, cima: 0.25 });
  return M;
}

const MODELOS = {
  'jd-Tree_Podre_1': () => arvore({ semente: 11, altura: 9.5, tronco: 0.6, galhos: 5, frutas: 16, inclina: 0.45, copa: 1.15 }),
  'jd-Tree_Podre_2': () => arvore({ semente: 29, altura: 8, tronco: 0.55, galhos: 4, frutas: 11, inclina: 1.0, copa: 1.05 }),
  'jd-Tree_Podre_3': () => arvore({ semente: 53, altura: 11, tronco: 0.72, galhos: 6, frutas: 20, inclina: 0.3, copa: 1.25 }),
  'jd-Flower_Murcha_1': () => florEmPe({ semente: 7, altura: 2.9, arco: 1.1, petalas: 9, comp: 1.15, larg: 0.52, peso: 2.2, abre: 1.05 }),
  'jd-Flower_Murcha_2': () => florCaida({ semente: 17, petalas: 9, comp: 1.55, larg: 0.7 }),
  'jd-Flower_Murcha_3': () => florPendurada({ semente: 31, altura: 1.7, petalas: 7, comp: 0.75, larg: 0.36 }),
  'jd-Plant_Folhas_1': () => folhas({ semente: 5, n: 8, comp: 1.7, larg: 0.42 }),
  'jd-Plant_Folhas_2': () => folhas({ semente: 41, n: 6, comp: 1.25, larg: 0.36 }),
  'jd-Plant_Frutas': () => frutasCaidas({ semente: 13 }),
  'jd-Rock_Musgo_1': () => pedra({ semente: 3, blocos: [[0, 0.15, 0, 0.95, 0.55], [0.75, 0.05, 0.35, 0.6, 0.6]] }),
  'jd-Rock_Musgo_2': () => pedra({ semente: 19, blocos: [[0, 0.45, 0, 1.25, 0.8], [-1.0, 0.1, 0.5, 0.55, 0.75]] }),
  'jd-Rock_Musgo_3': () => pedra({ semente: 47, blocos: [[0, 0.9, 0, 1.6, 0.85], [0.2, 2.6, -0.1, 1.15, 0.9], [-0.1, 3.8, 0.15, 0.7, 0.95], [1.3, 0.3, 0.6, 0.8, 0.7]] }),
};

export const PECAS_DO_JARDIM = Object.keys(MODELOS);
/** As malhas (sem gravar): a prévia usa. */
export const malhasDoJardim = () => Object.fromEntries(Object.entries(MODELOS).map(([n, f]) => [n, f()]));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const [nome, f] of Object.entries(MODELOS)) {
    const m = f();
    gravarGlb(`assets/dungeon/${nome}.glb`, nome, m);
    const c = caixaDoGlb(`assets/dungeon/${nome}.glb`);
    console.log(`${nome.padEnd(20)} ${c.map((v) => v.toFixed(2)).join(' × ')} m, ${m.pos.length / 9} triângulos`);
  }
}
