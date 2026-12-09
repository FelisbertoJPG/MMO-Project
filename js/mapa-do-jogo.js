/**
 * O MAPA DO JOGO (tecla M, T-047). O dono: "o mapa dentro de jogo, onde aperto M e vejo ele, e
 * consigo ver a posição do player no mapa". É uma tela por cima do jogo (`openMenu('mapa')`, como a
 * árvore da tecla K). Ela mostra:
 *   • o chão do mundo, de cima: a MESMA pintura do mapa conceitual (`pintarChao`, js/mapa-pintado.js),
 *     feita uma vez, na primeira abertura;
 *   • os NOMES das áreas que existem, do mapa conceitual (`quadro/mapa-conceito.json`, o mapa atual).
 *     Os números ficam de fora. Um nome que encosta em outro já desenhado não sai: as salas pequenas
 *     da masmorra aparecem quando se aproxima;
 *   • as FOGUEIRAS (`world.fogueiras`), as acesas (`game.fogueirasAcesas`) com o nome;
 *   • os OUTROS JOGADORES que o jogo já recebe: os da sala ou do Mundo online (`sessao.outros`) e os
 *     fantasmas (`online.fantasmas`);
 *   • VOCÊ: a seta dourada, apontando para onde o personagem olha (`player.facing`).
 * O norte fica em cima (a linha menor do mapa), o leste à direita: x = coluna·CELL, z = linha·CELL.
 * Roda ou pinça aproximam; arrastar move; os botões aproximam, afastam, mostram tudo e voltam a você.
 * Redesenha a cada quadro com a tela aberta (`Game.loop`), para quem anda no Mundo online.
 */
import { CELL } from './mapa-logico.js';
import { Assets } from './assets.js';
import { pintarChao } from './mapa-pintado.js';
import { pontoDoRotulo, tamanho } from '../quadro/mapa-geo.js';
import { pontoNaTela, retanguloNaTela } from './tela.js';

const PX = 6;               // pixels por célula na imagem do chão (1 pixel por metro)
const ZOOM_INICIAL = 2.5;   // pixels de tela por metro ao abrir
const ZOOM_MAX = 12;
const SERIF = "'Cinzel', 'Trajan Pro', Georgia, serif";   // (o --serif do css)

export class MapaDoJogo {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('mapa-jogo');
    this.cv = this.el.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.chao = null;     // o <canvas> do chão pintado
    this.areas = null;    // [{ nome, l, c, tam }] — as áreas que existem, do mapa conceitual
    this.vista = { x: 0, z: 0, zoom: ZOOM_INICIAL };   // o meio da tela (m) e pixels de tela por metro
    this.dedos = new Map();   // pointerId → {x, y} (arrastar com um, pinçar com dois)
    this.ligar();
  }

  abrir() {
    this.el.classList.remove('hidden');
    if (!this.chao) this.pintar();
    if (!this.areas) this.lerAreas();
    this.voce();
  }

  fechar() {
    this.el.classList.add('hidden');
    this.dedos.clear();
  }

  /** O chão pintado, uma vez (o mundo não muda com o jogo aberto). */
  pintar() {
    const w = this.game.world;
    this.limites = { colunas: w.cols, linhas: w.rows };
    this.chao = pintarChao({
      linhas: w.rows, colunas: w.cols, ch: (l, c) => w.ch(l, c),
      relevo: Assets.relevo, agua: Assets.agua, zonas: Assets.zonas,
    }, { px: PX });
  }

  /** Os nomes das áreas que já existem, do mapa conceitual (sem ele, o mapa sai sem nomes). */
  lerAreas() {
    this.areas = [];
    fetch('quadro/mapa-conceito.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!Array.isArray(d?.areas)) return;
        this.areas = d.areas
          .filter((a) => a.estado === 'existe' && typeof a.nome === 'string' && Array.isArray(a.pontos) && a.pontos.length > 2)
          .map((a) => {
            const [l, c] = pontoDoRotulo(a.pontos);
            return { nome: a.nome, l, c, tam: tamanho(a.pontos) };
          })
          .sort((a, b) => b.tam - a.tam);   // as grandes primeiro: elas ganham o lugar quando os nomes se encostam
      })
      .catch(() => {});
  }

  // ---------- a vista ----------
  get largura() { return this.cv.clientWidth || 1; }
  get altura() { return this.cv.clientHeight || 1; }

  /** O zoom que mostra o mundo inteiro. */
  zoomDeTudo() {
    const L = this.limites ?? { colunas: 1, linhas: 1 };
    return Math.min(this.largura / (L.colunas * CELL), this.altura / (L.linhas * CELL)) * 0.96;
  }

  voce() {
    const p = this.game.player.pos;
    this.vista = { x: p.x, z: p.z, zoom: Math.max(ZOOM_INICIAL, this.zoomDeTudo()) };
    this.prender();
  }

  tudo() {
    const L = this.limites;
    this.vista = { x: (L.colunas * CELL) / 2 - CELL / 2, z: (L.linhas * CELL) / 2 - CELL / 2, zoom: this.zoomDeTudo() };
  }

  /** Aproxima (f > 1) ou afasta mantendo parado o ponto da tela (sx, sy). */
  zoom(f, sx = this.largura / 2, sy = this.altura / 2) {
    const v = this.vista;
    const [mx, mz] = this.paraMundo(sx, sy);
    v.zoom = Math.min(ZOOM_MAX, Math.max(this.zoomDeTudo(), v.zoom * f));
    v.x = mx - (sx - this.largura / 2) / v.zoom;
    v.z = mz - (sy - this.altura / 2) / v.zoom;
    this.prender();
  }

  /** Não deixa o meio da vista sair do mundo. */
  prender() {
    const L = this.limites;
    if (!L) return;
    const v = this.vista;
    v.x = Math.min(L.colunas * CELL - CELL / 2, Math.max(-CELL / 2, v.x));
    v.z = Math.min(L.linhas * CELL - CELL / 2, Math.max(-CELL / 2, v.z));
  }

  paraTela(x, z) {
    const v = this.vista;
    return [(x - v.x) * v.zoom + this.largura / 2, (z - v.z) * v.zoom + this.altura / 2];
  }

  paraMundo(sx, sy) {
    const v = this.vista;
    return [v.x + (sx - this.largura / 2) / v.zoom, v.z + (sy - this.altura / 2) / v.zoom];
  }

  /** Um evento do ponteiro no sistema do canvas (a página pode estar girada: js/tela.js). */
  noCanvas(e) {
    const p = pontoNaTela(e.clientX, e.clientY), r = retanguloNaTela(this.cv.getBoundingClientRect());
    return { x: p.x - r.left, y: p.y - r.top };
  }

  ligar() {
    const cv = this.cv;
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = this.noCanvas(e);
      this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y);
    }, { passive: false });
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture?.(e.pointerId);
      this.dedos.set(e.pointerId, this.noCanvas(e));
    });
    cv.addEventListener('pointermove', (e) => {
      const antes = this.dedos.get(e.pointerId);
      if (!antes) return;
      const agora = this.noCanvas(e);
      if (this.dedos.size === 1) {
        this.vista.x -= (agora.x - antes.x) / this.vista.zoom;
        this.vista.z -= (agora.y - antes.y) / this.vista.zoom;
        this.prender();
      } else if (this.dedos.size === 2) {
        // a pinça: a distância entre os dois dedos, antes e agora; o meio deles fica parado
        const outro = [...this.dedos].find(([id]) => id !== e.pointerId)[1];
        const d0 = Math.hypot(antes.x - outro.x, antes.y - outro.y), d1 = Math.hypot(agora.x - outro.x, agora.y - outro.y);
        if (d0 > 4) this.zoom(d1 / d0, (agora.x + outro.x) / 2, (agora.y + outro.y) / 2);
      }
      this.dedos.set(e.pointerId, agora);
    });
    const soltar = (e) => this.dedos.delete(e.pointerId);
    cv.addEventListener('pointerup', soltar);
    cv.addEventListener('pointercancel', soltar);
    this.el.querySelector('.mapa-zoom').addEventListener('click', (e) => {
      const z = e.target.closest('button')?.dataset.z;
      if (z === 'mais') this.zoom(1.5);
      else if (z === 'menos') this.zoom(1 / 1.5);
      else if (z === 'tudo') this.tudo();
      else if (z === 'voce') this.voce();
    });
  }

  // ---------- o desenho ----------
  desenhar() {
    if (!this.chao) return;
    const cv = this.cv, ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1), W = this.largura, H = this.altura;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d0c0a';
    ctx.fillRect(0, 0, W, H);

    // o chão (de perto, sem borrar: os pixels da pintura viram quadradinhos nítidos)
    const L = this.limites, z = this.vista.zoom;
    const [x0, y0] = this.paraTela(-CELL / 2, -CELL / 2);
    ctx.imageSmoothingEnabled = z < 3;
    ctx.drawImage(this.chao, x0, y0, L.colunas * CELL * z, L.linhas * CELL * z);

    // os nomes das áreas
    const ocupados = [];
    const livre = (r) => !ocupados.some((o) => r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = `15px ${SERIF}`;
    for (const a of this.areas ?? []) {
      const [sx, sy] = this.paraTela(a.c * CELL, a.l * CELL);
      const w = ctx.measureText(a.nome).width + 10, r = { x: sx - w / 2, y: sy - 11, w, h: 22 };
      if (sx < -w || sx > W + w || sy < -20 || sy > H + 20 || !livre(r)) continue;
      ocupados.push(r);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10, 8, 6, 0.85)'; ctx.strokeText(a.nome, sx, sy);
      ctx.fillStyle = '#f1e6c8'; ctx.fillText(a.nome, sx, sy);
    }

    // as fogueiras: todas com o ícone, as acesas com o nome
    ctx.font = `12px ${SERIF}`;
    for (const f of this.game.world.fogueiras ?? []) {
      const p = f.pos;
      if (!p) continue;
      const [sx, sy] = this.paraTela(p.x, p.z);
      if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
      const acesa = this.game.fogueirasAcesas?.has(f.id);
      this.chama(ctx, sx, sy, acesa);
      if (acesa && f.nome) {
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10, 8, 6, 0.85)'; ctx.strokeText(f.nome, sx, sy + 17);
        ctx.fillStyle = '#ffc878'; ctx.fillText(f.nome, sx, sy + 17);
      }
    }

    // os outros jogadores
    for (const r of this.outros()) {
      const [sx, sy] = this.paraTela(r.pos.x, r.pos.z);
      if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
      ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#8fc4ff'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#0d1a2c'; ctx.stroke();
      if (r.nome) {
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10, 8, 6, 0.85)'; ctx.strokeText(r.nome, sx, sy - 13);
        ctx.fillStyle = '#cfe4ff'; ctx.fillText(r.nome, sx, sy - 13);
      }
    }

    // você: a seta, para onde o personagem olha (a frente é (sen f, cos f) em (x, z))
    const pl = this.game.player, [px, py] = this.paraTela(pl.pos.x, pl.pos.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(Math.cos(pl.facing), Math.sin(pl.facing)));
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(-7, 7); ctx.lineTo(-3, 0); ctx.lineTo(-7, -7); ctx.closePath();
    ctx.fillStyle = '#ffd76a'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#2a1c06'; ctx.stroke();
    ctx.restore();
  }

  /** Uma chama pequena: laranja acesa, cinza apagada. */
  chama(ctx, x, y, acesa) {
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.quadraticCurveTo(x + 6, y - 1, x + 4, y + 4);
    ctx.quadraticCurveTo(x, y + 7, x - 4, y + 4);
    ctx.quadraticCurveTo(x - 6, y - 1, x, y - 8);
    ctx.fillStyle = acesa ? '#ff9a3c' : '#8a8378';
    ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#1a120a'; ctx.stroke();
  }

  /** Os outros jogadores que o jogo conhece: a sala ou o Mundo online, e os fantasmas. */
  outros() {
    const g = this.game, vistos = new Map();
    for (const r of g.sessao?.outros ?? []) if (r?.pos) vistos.set(r.id ?? r, r);
    for (const [id, r] of g.online?.fantasmas?.remotos ?? []) if (!r.sumindo && !vistos.has(id)) vistos.set(id, r);
    return vistos.values();
  }
}
