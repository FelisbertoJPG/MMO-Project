/**
 * O CHÃO PINTADO (T-047): a imagem do mundo visto de cima, feita dos dados do mapa — a grade, o
 * relevo, as águas e as zonas do `assets/mapa.json`. É uma pintura só para os dois que a mostram:
 * o mapa conceitual (`quadro/mapa.js`, o desenho de baixo) e o mapa do jogo (tecla M,
 * `js/mapa-do-jogo.js`). Sem three.js: só um <canvas> 2D.
 *
 * `J` = { linhas, colunas, ch(l, c), relevo, agua, zonas } (o `montarJogo` do quadro; o jogo
 * monta o mesmo do `game.world` e do `Assets`). A célula [l, c] tem o centro em x = c·CELL,
 * z = l·CELL: o pixel (0, 0) da imagem é o canto de cima à esquerda da célula [0, 0], em
 * (−CELL/2, −CELL/2), e cada célula ocupa `px` pixels.
 */
import { CELL } from './mapa-logico.js';

/** A cor de cada tipo de célula (o ar livre é 'f'; '#' é rocha). */
export const COR_CEL = {
  '#': [52, 47, 41], '.': [150, 143, 130], ',': [140, 110, 75], c: [118, 110, 98], X: [152, 98, 82],
  f: [116, 158, 84], a: [170, 160, 140], e: [198, 184, 152],
};
/** O chão de uma zona de clima com cor própria. */
export const COR_DA_ZONA = { jardim: [100, 108, 60] };
/** A encosta íngreme (o paredão dos rochedos, T-049): rocha, como o jogo a pinta (`corDoChao`). */
const COR_DA_ROCHA = [142, 148, 152];
/** O mar fundo: é ROCHA na grade (não se anda, T-046), mas o jogo desenha a água por cima dele. */
const COR_DO_FUNDO = [44, 92, 140];

/** A altura do chão (m) em (x, z), dos pontos do relevo (bilinear, como o jogo). */
export function alturasDoRelevo(J) {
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

/**
 * Pinta o chão: a cor de cada célula; no ar livre, o relevo (sombra e curvas de 1 m, se `relevo`)
 * e a água; a rocha debaixo de uma água clara é o mar fundo. Devolve o <canvas>.
 */
export function pintarChao(J, { px = 16, relevo = true } = {}) {
  const W = J.colunas * px, H = J.linhas * px, m = CELL / px;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), dados = img.data;
  const alt = alturasDoRelevo(J);
  const agua = J.agua ?? [], zonas = J.zonas ?? [];
  const h = new Float32Array(W * H), livre = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = J.ch(Math.floor(y / px), Math.floor(x / px)), i = y * W + x;
      if (ch === 'f') { livre[i] = 1; h[i] = alt((x + 0.5) * m - CELL / 2, (y + 0.5) * m - CELL / 2); }
    }
  }
  const luz = [-1, 1.4, -1], nl = Math.hypot(...luz);
  const plano = luz[1] / nl;
  const aguaEm = (wx, wz) => agua.find((a) => {
    const [x0, z0, x1, z1] = a.caixa ?? [];
    return wx >= x0 && wx <= x1 && wz >= z0 && wz <= z1;
  });
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const l = Math.floor(y / px), c = Math.floor(x / px), ch = J.ch(l, c), i = y * W + x, o = i * 4;
      const wx = (x + 0.5) * m - CELL / 2, wz = (y + 0.5) * m - CELL / 2;
      let cor = COR_CEL[ch] ?? [190, 40, 190], f = 1;
      if (ch === 'f') {
        const zona = zonas.find((z) => l >= z.area[0][0] && l <= z.area[1][0] && c >= z.area[0][1] && c <= z.area[1][1]);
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
          // a encosta íngreme é rocha (a inclinação: dx e dz acima são o dobro dela)
          const incl = Math.hypot(dx, dz) / 2;
          if (incl > 0.7) { const u = Math.min(1, (incl - 0.7) / 0.55), t = u * u * (3 - 2 * u); cor = cor.map((v, j) => v + (COR_DA_ROCHA[j] - v) * t); }
        }
        for (const a of agua) {
          const [x0, z0, x1, z1] = a.caixa ?? [];
          if (!(wx >= x0 && wx <= x1 && wz >= z0 && wz <= z1)) continue;
          const nivel = a.nivel ?? 0;
          if (hh < nivel) {
            cor = a.turva ? [84, 94, 50] : [68, 126, 176];
            f = 1 - Math.min(nivel - hh, 2) * 0.12;
          } else if (hh < nivel + 0.3) {
            // a AREIA da praia (a lama, na água turva): no jogo é o `corDoChao` (campo.js), até ~0,3 m acima da água
            cor = a.turva ? [74, 58, 38] : [222, 207, 160];
          }
          break;
        }
      } else if (ch === '#') {
        const a = aguaEm(wx, wz);
        if (a && !a.turva) cor = COR_DO_FUNDO;
      }
      dados[o] = Math.min(255, cor[0] * f); dados[o + 1] = Math.min(255, cor[1] * f); dados[o + 2] = Math.min(255, cor[2] * f); dados[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}
