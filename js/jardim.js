/**
 * O JARDIM APODRECIDO (07/12/2026) — o clima da casa da Mycohydra, a leste das WindHills: um pomar podre
 * e enevoado, no jeito da imagem que o dono trouxe (o céu amarelo-esverdeado, o sol pálido atrás da
 * névoa, a neblina rente ao chão). O lugar é a ZONA `jardim` do mapa.json (`zonas`, lida pelo mapa
 * lógico: `pesoDaZona`, que vai de 0 na borda da área a 1 no miolo); a região foi montada por
 * `ferramentas/cenarios/jardim.mjs` (o chão, o riacho, as peças) e as peças desenhadas pelo
 * `jardim-pecas.mjs`.
 *
 * Daqui:
 *  • `climaDoJardim(F, k)` — tinge o céu da hora (`cicloDoDia`, world.js) pelo quanto o jogador está
 *    no jardim (`k`, que o `updateAmbience` aproxima devagar): a névoa e o fundo amarelo-esverdeados
 *    (de noite, verde-escuro), a névoa mais fechada, o sol amarelado e mais fraco, o chão rebatendo lama;
 *  • `zeniteDoJardim(U, F, k)` — o alto do céu (o shader do ceu.js), depois do `Ceu.update`;
 *  • `NevoaDoJardim` — a NEBLINA BAIXA: bancos de névoa (sprites largos e rasos, uma textura desenhada
 *    aqui) rente ao chão, da cor da névoa da cena, que somem perto da câmera.
 * A lama do chão e o capim que não nasce nela são do campo.js (`lamaEm`); a água turva, do agua.js.
 */
import * as THREE from 'three';
import { CELL } from './mapa-logico.js';

const J = {
  nevoaDia: new THREE.Color(0x8e8842), nevoaNoite: new THREE.Color(0x191d10),
  fundoDia: new THREE.Color(0x8c843e), fundoNoite: new THREE.Color(0x12150b),
  zeniteDia: new THREE.Color(0x66622c), zeniteNoite: new THREE.Color(0x0c0f08),
  luz: new THREE.Color(0xe8cf78), ceu: new THREE.Color(0xb4b077), chao: new THREE.Color(0x3a3418), amb: new THREE.Color(0x3c3c24),
  dens: 0.017,      // a névoa (FogExp2) no miolo do jardim: a 50 m, metade some
};
const _c = new THREE.Color();

/** Tinge o céu da hora `F` pelo jardim (`k` de 0 a 1). `F` é refeito a cada quadro (cicloDoDia). */
export function climaDoJardim(F, k) {
  const d = F.dia;
  F.nevoa.lerp(_c.copy(J.nevoaNoite).lerp(J.nevoaDia, d), 0.95 * k);
  F.fundo.lerp(_c.copy(J.fundoNoite).lerp(J.fundoDia, d), 0.95 * k);
  F.dens += (Math.max(F.dens, J.dens) - F.dens) * k;
  F.luz.lerp(J.luz, 0.6 * k * d);
  F.ceu.lerp(J.ceu, 0.5 * k * d);
  F.chao.lerp(J.chao, 0.6 * k);
  F.ambCor.lerp(J.amb, 0.5 * k);
  F.lua *= 1 - 0.3 * k;        // o sol pálido, atrás da névoa
  F.hemi *= 1 - 0.2 * k;       // e o dia mais apagado
  F.amb *= 1 - 0.15 * k;
}

/** O alto do céu (o `uZenite` do ceu.js, que o `Ceu.update` acabou de pôr) puxado para o amarelo-esverdeado. */
export function zeniteDoJardim(U, F, k) {
  U?.uZenite?.value.lerp(_c.copy(J.zeniteNoite).lerp(J.zeniteDia, F.dia), 0.92 * k);
}

/** A textura de um banco de névoa: uma mancha larga e rasa, borrada, que some no alto e no pé. */
function texturaDaNevoa() {
  const L = 128, A = 64, c = document.createElement('canvas');
  c.width = L; c.height = A;
  const g = c.getContext('2d'), img = g.createImageData(L, A);
  let s = 311; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const bolhas = Array.from({ length: 9 }, () => [0.2 + rnd() * 0.6, 0.45 + rnd() * 0.15, 0.12 + rnd() * 0.12]);
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
    const u = x / (L - 1), v = y / (A - 1);
    let a = 0;
    for (const [bx, by, br] of bolhas) a += Math.exp(-(((u - bx) / br) ** 2 + ((v - by) / (br * 0.9)) ** 2) * 2.2);
    // some nas pontas e, mais ainda, no pé (o sprite entra no chão sem fazer risco) e no alto
    a *= Math.sin(Math.PI * u) ** 1.5 * Math.sin(Math.PI * Math.min(1, v * 1.15)) ** 1.2;
    const i = (y * L + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(Math.min(1, a * 0.75) * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BANCOS = 34;          // quantos bancos de névoa
const PERTO = [6, 16];      // (m) some de todo a menos de 6 m da câmera, inteiro a partir de 16

/**
 * A NEBLINA BAIXA do jardim. Os sprites vão direto na cena (o LOD não mexe em sprite) e já estão lá
 * no `preaquecer`; um material por banco (o mesmo programa), para cada um sumir perto da câmera.
 */
export class NevoaDoJardim {
  constructor(game) {
    this.bancos = [];
    const w = game.world, Z = w.zonas?.find((z) => z.nome === 'jardim');
    if (!Z) return;
    const tex = texturaDaNevoa(), [[r0, c0], [r1, c1]] = Z.area;
    let s = 9137; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let n = 0; n < 600 && this.bancos.length < BANCOS; n++) {
      const x = (c0 + rnd() * (c1 - c0)) * CELL, z = (r0 + rnd() * (r1 - r0)) * CELL;
      if (w.ch(Math.round(z / CELL), Math.round(x / CELL)) !== 'f' || w.pesoDaZona('jardim', x, z) < 0.6) continue;
      const base = 0.36 + rnd() * 0.16;
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: base, depthWrite: false, fog: true });
      const sp = new THREE.Sprite(mat), larg = 13 + rnd() * 11, alto = larg * (0.24 + rnd() * 0.08);
      sp.scale.set(larg, alto, 1);
      sp.position.set(x, w.relevoEm(x, z) + alto * 0.32, z);
      sp.name = 'névoa do jardim';
      sp.userData.opacidade = base;
      game.scene.add(sp);
      this.bancos.push(sp);
    }
  }

  /** Todo quadro (world.updateAmbience): a cor da névoa da cena, um pouco mais clara; perto da câmera, some. */
  atualizar(corDaNevoa, camera) {
    if (!this.bancos.length || !camera) return;
    _c.copy(corDaNevoa).multiplyScalar(1.3);
    const p = camera.position;
    for (const sp of this.bancos) {
      const d = Math.hypot(sp.position.x - p.x, sp.position.z - p.z), t = Math.min(1, Math.max(0, (d - PERTO[0]) / (PERTO[1] - PERTO[0])));
      sp.material.color.copy(_c);
      sp.material.opacity = sp.userData.opacidade * t * t * (3 - 2 * t);
    }
  }
}
