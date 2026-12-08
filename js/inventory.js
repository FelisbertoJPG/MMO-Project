import { ITEMS, TORCH_LIFE } from './items.js';
import { LUGARES, NOME_DO_LUGAR, ESCALA, SEM_REQUISITO } from './ficha.js';
import { podeDuasMaos, podePlacas } from './caminhos.js';
import { pontoNaTela } from './tela.js';

const TYPE_LABEL = { consumable: 'Consumível', ingrediente: 'Ingrediente — vai para a panela da fogueira', weapon: 'Arma', shield: 'Escudo', torch: 'Mão esquerda — fonte de luz', ring: 'Anel', key: 'Item especial', armadura: 'Armadura' };
const TAB_TYPES = { consumable: ['consumable'], ingrediente: ['ingrediente'], weapon: ['weapon', 'shield', 'torch'], armadura: ['armadura'], ring: ['ring'], key: ['key'] };
const ABAS = Object.keys(TAB_TYPES);
const pct = (v) => `${Math.round(v * 100)}%`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** O palco do inventário abre com o personagem meio de lado, olhando para os painéis (rad; arrastar gira). */
const GIRO_DO_PALCO = 0.45;
/** Quantas armas o jogador carrega (T-040): uma na mão, as outras nas costas e na cintura. */
export const VAGAS_DE_ARMA = 3;
/**
 * As VAGAS DO EQUIPAMENTO (a coluna do meio, como no Elden Ring): a 1ª coluna são as três armas
 * (a da mão acesa) e a mão esquerda; a 2ª, a armadura de cima para baixo; a 3ª, os anéis. Vazia,
 * a vaga mostra a silhueta de um item do tipo.
 */
const VAGAS = [
  ...Array.from({ length: VAGAS_DE_ARMA }, (_, i) => ({ nome: `Arma ${i + 1}`, aba: 'weapon', arma: i, id: (eq) => eq.armas[i], fantasma: () => ITEMS.longsword?.icon })),
  { nome: 'Mão esq.', aba: 'weapon', id: (eq) => eq.left, fantasma: () => ITEMS.shieldRound?.icon },
  ...LUGARES.map((l) => ({ nome: NOME_DO_LUGAR[l], aba: 'armadura', id: (eq) => eq.armadura[l], fantasma: () => Object.values(ITEMS).find((d) => d.type === 'armadura' && d.lugar === l)?.icon })),
  { nome: 'Anel', aba: 'ring', id: (eq) => eq.rings[0], fantasma: () => ITEMS.ringWolf?.icon },
  { nome: 'Anel', aba: 'ring', id: (eq) => eq.rings[1], fantasma: () => ITEMS.ringWolf?.icon },
];
/** Armadura vazia: um lugar para cada peça (ficha.js `LUGARES`). */
export const armaduraVazia = () => Object.fromEntries(LUGARES.map((l) => [l, null]));
/**
 * O equipamento vazio. AS TRÊS ARMAS (T-040): `armas` são as vagas e `ativa` a que está na mão;
 * `weapon` (o que o jogo todo lê e grava: o player, a rede, o HUD) é a arma da vaga ativa.
 */
export const equipadoVazio = () => ({
  armas: Array(VAGAS_DE_ARMA).fill(null), ativa: 0, left: null, rings: [null, null], armadura: armaduraVazia(),
  get weapon() { return this.armas[this.ativa] ?? null; },
  set weapon(id) { this.armas[this.ativa] = id; },
});

export const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class Inventory {
  constructor(game) {
    this.game = game;
    this.items = new Map();
    // O morto-vivo acorda na cela sem nada
    this.equipped = equipadoVazio();
    this.vagaArma = null;   // a vaga de arma tocada no inventário: o próximo "Equipar" de arma vai para ela
    this.lastShield = null;
    this.torchTime = 0;
    this.belt = [null, null, null, null];
    this.beltIdx = 0;
    this.tab = 'consumable';
    this.selected = null;
    this.isOpen = false;

    this.el = document.getElementById('inventory');
    this.gridEl = document.getElementById('inv-grid');
    this.beltEl = document.getElementById('inv-belt');
    this.equipEl = document.getElementById('inv-equip');
    this.detailEl = document.getElementById('inv-detail');
    this.statsEl = document.getElementById('inv-stats');
    this.quemEl = document.getElementById('inv-quem');
    this.el.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
      this.tab = b.dataset.tab; this.selected = null; this.render();
    }));
    // O PALCO (a janela da direita): arrastar gira o personagem (`giro`, lido pela câmera do palco)
    this.palcoEl = document.getElementById('inv-palco');
    this.giro = GIRO_DO_PALCO;
    this.arrasto = null;
    this.palcoEl.addEventListener('pointerdown', (e) => {
      this.palcoEl.setPointerCapture(e.pointerId);
      this.arrasto = { id: e.pointerId, x: pontoNaTela(e.clientX, e.clientY).x };
    });
    this.palcoEl.addEventListener('pointermove', (e) => {
      if (this.arrasto?.id !== e.pointerId) return;
      const x = pontoNaTela(e.clientX, e.clientY).x;
      this.giro += (x - this.arrasto.x) * 0.012;
      this.arrasto.x = x;
    });
    for (const ev of ['pointerup', 'pointercancel']) this.palcoEl.addEventListener(ev, () => { this.arrasto = null; });
    // (a grade completa as linhas com vagas vazias pelo tamanho da janela)
    addEventListener('resize', () => { if (this.isOpen) this.render(); });
  }

  count(id) { return this.items.get(id) ?? 0; }

  add(id, qty = 1, silent = false) {
    const def = ITEMS[id];
    if (!def) return;
    if (def.type === 'ingrediente') {
      // empilha como consumível, mas não vai para o cinto: não se usa sozinho
      this.items.set(id, Math.min(def.max ?? 99, this.count(id) + qty));
    } else if (def.type !== 'consumable') {
      this.items.set(id, 1);
      if (id === 'torch') this.torchTime = TORCH_LIFE;
      // Primeira arma/escudo encontrados já são equipados, como no início de DS
      const p = this.game.player;
      if (def.type === 'weapon' && !this.equipped.weapon && !this.trava(def)) { this.equipped.weapon = id; p?.refreshEquipment(); }
      // a primeira peça de cada lugar já é vestida
      if (def.type === 'armadura' && !this.equipped.armadura[def.lugar] && !this.trava(def)) { this.equipped.armadura[def.lugar] = id; p?.refreshEquipment(); }
      if (def.type === 'shield' && !this.lastShield) {
        this.lastShield = id;
        if (!this.equipped.left) { this.equipped.left = id; p?.refreshEquipment(); }
      }
    } else {
      this.items.set(id, Math.min(def.max ?? 99, this.count(id) + qty));
      if (!this.belt.includes(id)) {
        const free = this.belt.indexOf(null);
        if (free >= 0) { this.belt[free] = id; if (!this.belt[this.beltIdx]) this.beltIdx = free; }
      }
    }
    if (!silent) this.game.ui.notify(def, qty);
    if (this.isOpen) this.render();
  }

  remove(id, n = 1) {
    const left = this.count(id) - n;
    if (left > 0) { this.items.set(id, left); return; }
    this.items.delete(id);
    const i = this.belt.indexOf(id);
    if (i >= 0) this.belt[i] = null;
    if (!this.belt[this.beltIdx]) this.cycleQuick();
    if (this.equipped.left === id) this.equipped.left = null;
    const a = this.equipped.armas.indexOf(id);
    if (a >= 0) this.equipped.armas[a] = null;
  }

  currentQuick() { return this.belt[this.beltIdx]; }

  /**
   * ← / → (a cruz, como no Elden Ring): a arma da próxima vaga ocupada vai para a mão; as vazias
   * e as que a árvore tranca ficam de fora. Devolve se trocou (quem chama refaz o corpo).
   */
  trocarArma(dir = 1) {
    const eq = this.equipped, n = eq.armas.length;
    for (let i = 1; i < n; i++) {
      const k = (eq.ativa + i * dir + n * 2) % n;
      if (eq.armas[k] && !this.trava(ITEMS[eq.armas[k]])) { eq.ativa = k; return true; }
    }
    return false;
  }

  /** Para que vaga vai a próxima arma equipada: a tocada no inventário, a 1ª vazia, ou a da mão. */
  vagaParaArma() {
    const armas = this.equipped.armas;
    return this.vagaArma ?? (armas.includes(null) ? armas.indexOf(null) : this.equipped.ativa);
  }

  /** As armas GUARDADAS (as das outras vagas): o corpo as leva nas costas e na cintura. */
  get armasGuardadas() { return this.equipped.armas.filter((id, i) => id && i !== this.equipped.ativa); }

  cycleQuick(dir = 1) {
    for (let i = 1; i <= this.belt.length; i++) {
      const idx = (this.beltIdx + i * dir + this.belt.length * 4) % this.belt.length;
      if (this.belt[idx]) { this.beltIdx = idx; return; }
    }
  }

  useQuick() {
    const id = this.currentQuick();
    if (!id || this.count(id) <= 0) return null;
    this.remove(id, 1);
    return id;
  }

  /**
   * O que a árvore ainda não deixa usar (caminhos.js): a arma de duas mãos pede Armas
   * Pesadas; a armadura de placas (conjunto 3), a Couraça. Devolve o aviso, ou null.
   */
  trava(def) {
    const h = this.game.player?.habilidades;
    if (!h) return null;
    if (def.type === 'weapon' && def.twoHanded && !podeDuasMaos(h)) return 'Arma de duas mãos: aprenda Armas Pesadas, no caminho da Batalha (tecla K).';
    if (def.type === 'armadura' && def.conjunto === 3 && !podePlacas(h)) return 'Armadura de placas: aprenda a Couraça, no caminho da Batalha (tecla K).';
    return null;
  }

  /** Tira da mão e do corpo o que a árvore não deixa mais usar (refez a árvore, save antigo). Devolve os nomes. */
  soltarTrancados() {
    const eq = this.equipped, nomes = [];
    eq.armas.forEach((id, i) => { if (id && this.trava(ITEMS[id])) { nomes.push(ITEMS[id].name); eq.armas[i] = null; } });
    for (const l of LUGARES) if (eq.armadura[l] && this.trava(ITEMS[eq.armadura[l]])) { nomes.push(ITEMS[eq.armadura[l]].name); eq.armadura[l] = null; }
    if (nomes.length) { this.game.player.refreshEquipment(); if (this.isOpen) this.render(); }
    return nomes;
  }

  equip(id) {
    const def = ITEMS[id];
    const p = this.game.player;
    // vestir/empunhar o que a árvore tranca: só avisa (tirar sempre pode)
    const tirando = this.isEquipped(id);
    const trava = !tirando && this.trava(def);
    if (trava) { this.game.ui.toast(trava); return; }
    if (def.type === 'weapon') {
      // já numa vaga: sai dela. Senão entra na vaga tocada no inventário, ou na 1ª vazia, ou na da mão
      const armas = this.equipped.armas, em = armas.indexOf(id);
      if (em >= 0) armas[em] = null;
      else armas[this.vagaParaArma()] = id;
    } else if (def.type === 'shield') {
      if (this.equipped.left === id) this.equipped.left = null;
      else { this.equipped.left = id; this.lastShield = id; }
    } else if (def.type === 'torch') {
      if (this.equipped.left === 'torch') this.equipped.left = this.lastShield;
      else { this.equipped.left = 'torch'; this.game.sfx.torchIgnite(); }
    } else if (def.type === 'armadura') {
      const a = this.equipped.armadura;
      a[def.lugar] = a[def.lugar] === id ? null : id;
    } else if (def.type === 'ring') {
      const r = this.equipped.rings;
      const at = r.indexOf(id);
      if (at >= 0) r[at] = null;
      else { const free = r.indexOf(null); r[free >= 0 ? free : 0] = id; }
    }
    p.refreshEquipment();
    this.game.sfx.pickup();
    this.render();
  }

  toggleBelt(id) {
    const i = this.belt.indexOf(id);
    if (i >= 0) { this.belt[i] = null; if (i === this.beltIdx) this.cycleQuick(); }
    else {
      const free = this.belt.indexOf(null);
      if (free >= 0) this.belt[free] = id; else this.belt[this.beltIdx] = id;
    }
    this.render();
  }

  isEquipped(id) { return this.equipped.armas.includes(id) || this.equipped.left === id || this.equipped.rings.includes(id) || this.equipped.armadura[ITEMS[id]?.lugar] === id; }

  /**
   * Abre em TELA INTEIRA no palco da criação de personagem (js/palco-criacao.js: só o corpo aceso,
   * no escuro; o laço do `Game` liga o palco e usa a `camera` daqui enquanto o menu é o inventário).
   */
  open() {
    this.isOpen = true;
    this.giro = GIRO_DO_PALCO;
    this.vagaArma = null;
    this.el.classList.remove('hidden');
    document.body.classList.add('inventario');
    this.game.player.esconderCorpo?.(false);   // (a primeira pessoa esconde o corpo da câmera)
    this.game.telaPerfis?.palco.abrir();
    this.render();
  }
  close() {
    this.isOpen = false;
    this.arrasto = null;
    this.el.classList.add('hidden');
    document.body.classList.remove('inventario');
    this.game.telaPerfis?.palco.fechar();
  }

  /** A câmera do palco (o laço, com o inventário aberto): o corpo inteiro no meio da janela da direita. */
  camera(cam) { this.game.editorAparencia.camera(cam, { janela: this.palcoEl, giro: this.giro }); }

  /** Q / E: a categoria de antes / a seguinte. */
  trocarAba(dir) {
    this.tab = ABAS[(ABAS.indexOf(this.tab) + dir + ABAS.length) % ABAS.length];
    this.selected = null;
    this.render();
  }

  /** O que o clique duplo faz: equipar / tirar, ou pôr no cinto / tirar dele. */
  acaoPrincipal(id) {
    const t = ITEMS[id]?.type;
    if (['weapon', 'shield', 'torch', 'ring', 'armadura'].includes(t)) this.equip(id);
    else if (t === 'consumable') this.toggleBelt(id);
  }

  /** Escolhe o item: a marca dourada (na grade e nas vagas) e o detalhe. */
  selecionar(id) {
    this.selected = id;
    for (const c of this.el.querySelectorAll('[data-id]')) c.classList.toggle('sel', c.dataset.id === id);
    this.renderDetail();
  }

  /** Mostra na grade (e no detalhe) o item da vaga do equipamento ou do cinto. */
  mostrarDaVaga(aba, id) {
    this.tab = aba;
    this.selected = id ?? null;
    this.render();
  }

  iconFor(id) { return ITEMS[id].icon; }

  /** Quantas casas a grade mostra: as vazias completam a última linha e enchem a janela (como no Elden Ring). */
  casasDaGrade(n) {
    const cs = getComputedStyle(this.gridEl), trilhas = cs.gridTemplateColumns.split(' ');
    const cols = Math.max(1, trilhas.length), lado = parseFloat(trilhas[0]) || 68, vao = parseFloat(cs.rowGap) || 0;
    const alto = this.gridEl.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    const linhas = Math.max(Math.ceil(n / cols), Math.floor((alto + vao) / (lado + vao)));
    return linhas * cols;
  }

  render() {
    const types = TAB_TYPES[this.tab];
    const ids = [...this.items.keys()].filter((id) => types.includes(ITEMS[id].type));
    this.el.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === this.tab));
    const p = this.game.player;
    this.quemEl.textContent = `${(this.game.sessao?.meuNome || this.game.perfil?.nome || this.game.online?.nome || 'Aventureiro').split('@')[0]} · Nível ${p.level ?? 1}`;

    // A GRADE: os itens da categoria e, depois deles, as casas vazias
    this.gridEl.innerHTML = '';
    if (!this.selected || !ids.includes(this.selected)) this.selected = ids[0] ?? null;
    for (const id of ids) {
      const c = document.createElement('div');
      c.className = 'inv-cel' + (id === this.selected ? ' sel' : '');
      const def = ITEMS[id];
      const qty = def.type === 'consumable' || def.type === 'ingrediente' ? `<span class="q">${this.count(id)}</span>` : id === 'torch' ? `<span class="q">${fmtTime(this.torchTime)}</span>` : '';
      const eq = this.isEquipped(id) ? '<span class="eq">E</span>' : this.belt.includes(id) ? '<span class="eq">◆</span>' : '';
      c.innerHTML = this.iconFor(id) + qty + eq;
      c.title = def.name;
      c.dataset.id = id;
      // (escolher só troca a marca e o detalhe: refazer a grade no 1º clique perdia o clique duplo)
      c.addEventListener('click', () => this.selecionar(id));
      c.addEventListener('dblclick', () => this.acaoPrincipal(id));
      this.gridEl.appendChild(c);
    }
    const casas = this.casasDaGrade(ids.length);
    for (let k = ids.length; k < casas; k++) {
      const c = document.createElement('div');
      c.className = 'inv-cel vazia';
      this.gridEl.appendChild(c);
    }

    // AS VAGAS DO EQUIPAMENTO (tocar mostra o item na grade e no detalhe). As de ARMA: a acesa é a
    // da mão; a tocada (`vagaArma`, tracejada) recebe a próxima arma equipada
    this.equipEl.innerHTML = '';
    for (const v of VAGAS) {
      const id = v.id(this.equipped);
      const daArma = v.arma !== undefined;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'inv-vaga' + (id ? '' : ' vazia') + (id && id === this.selected ? ' sel' : '')
        + (daArma && v.arma === this.equipped.ativa ? ' ativa' : '') + (daArma && v.arma === this.vagaArma ? ' alvo' : '');
      if (id) b.dataset.id = id;
      b.title = (id ? `${v.nome}: ${ITEMS[id].name}` : `${v.nome} (vazia)`) + (daArma && v.arma === this.equipped.ativa ? ' — na mão' : '');
      b.innerHTML = `<span class="inv-caixa">${id ? this.iconFor(id) : (v.fantasma() ?? '')}${id === 'torch' ? `<span class="q">${fmtTime(this.torchTime)}</span>` : ''}</span><span class="inv-rotulo">${esc(v.nome)}</span>`;
      b.addEventListener('click', () => { if (daArma) this.vagaArma = v.arma; this.mostrarDaVaga(v.aba, id); });
      this.equipEl.appendChild(b);
    }

    // O CINTO (a vaga acesa é a do item rápido de agora)
    this.beltEl.innerHTML = '';
    this.belt.forEach((id, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'inv-vaga' + (id ? '' : ' vazia') + (i === this.beltIdx ? ' ativa' : '') + (id && id === this.selected ? ' sel' : '');
      if (id) b.dataset.id = id;
      b.title = id ? ITEMS[id].name : 'Vazio';
      b.innerHTML = `<span class="inv-caixa">${id ? this.iconFor(id) + `<span class="q">${this.count(id)}</span>` : ''}</span><span class="inv-rotulo">${i + 1}</span>`;
      b.addEventListener('click', () => { if (id) this.beltIdx = i; this.mostrarDaVaga('consumable', id); });
      this.beltEl.appendChild(b);
    });
    this.renderDetail();
    this.renderStats();
  }

  renderDetail() {
    const d = this.detailEl, id = this.selected;
    const q = (s) => d.querySelector(s);
    if (!id) {
      q('.d-icon').innerHTML = ''; q('.d-name').textContent = '—'; q('.d-type').textContent = '';
      q('.d-stats').innerHTML = ''; q('.d-desc').textContent = ''; q('.d-actions').innerHTML = '';
      return;
    }
    const def = ITEMS[id], p = this.game.player;
    q('.d-icon').innerHTML = this.iconFor(id);
    q('.d-name').textContent = def.name;
    q('.d-type').textContent = TYPE_LABEL[def.type] + (def.twoHanded ? ' (duas mãos)' : '') + (def.lugar ? ` — ${NOME_DO_LUGAR[def.lugar]}` : '');
    let stats = def.stats ? { ...def.stats } : {};
    if (def.type === 'weapon') {
      const fraco = p.forcaEfetiva < (def.requisito ?? 0);
      stats = {
        'Dano': `${def.damage} → ${Math.round(def.damage * p.forcaNaArma(def))}`,
        'Escala (força)': `${def.escala ?? 'E'} (+${pct(p.bonusForca * ESCALA[def.escala ?? 'E'])})`,
        'Força mínima': def.requisito ? (fraco ? `<b style="color:#c85a4a">${def.requisito} — golpes a ${pct(SEM_REQUISITO)}</b>` : def.requisito) : '—',
        'Peso': def.peso ?? 0,
        'Velocidade': def.speed >= 1.3 ? 'Muito rápida' : def.speed >= 1.05 ? 'Rápida' : def.speed >= 0.95 ? 'Média' : 'Lenta',
        'Custo de vigor': def.stamina, 'Alcance': def.reach.toFixed(1) + ' m', 'Quebra de postura': def.poise,
      };
    }
    if (def.type === 'armadura') stats = { 'Absorção': pct(def.absorcao), 'Equilíbrio': `+${def.equilibrio}`, 'Peso': def.peso };
    if (def.type === 'shield' || def.type === 'torch') stats['Peso'] = def.peso ?? 0;
    if (id === 'torch') stats['Restante'] = fmtTime(this.torchTime);
    if (def.type === 'consumable' || def.type === 'ingrediente') stats['Quantidade'] = `${this.count(id)} / ${def.max}`;
    q('.d-stats').innerHTML = Object.entries(stats).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    q('.d-desc').textContent = def.desc;

    const actions = q('.d-actions');
    actions.innerHTML = '';
    const btn = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); actions.appendChild(b); };
    if (def.type === 'weapon') btn(this.equipped.armas.includes(id) ? 'Desequipar' : `Equipar (arma ${this.vagaParaArma() + 1})`, () => this.equip(id));
    if (def.type === 'shield') btn(this.equipped.left === id ? 'Desequipar' : 'Equipar (mão esq.)', () => this.equip(id));
    if (def.type === 'torch') btn(this.equipped.left === 'torch' ? 'Apagar e guardar' : 'Acender (mão esq.)', () => this.equip(id));
    if (def.type === 'ring') btn(this.equipped.rings.includes(id) ? 'Remover' : 'Equipar', () => this.equip(id));
    if (def.type === 'armadura') btn(this.equipped.armadura[def.lugar] === id ? 'Tirar' : 'Vestir', () => this.equip(id));
    if (def.type === 'consumable') btn(this.belt.includes(id) ? 'Tirar do cinto' : 'Pôr no cinto', () => this.toggleBelt(id));
  }

  /** Os ATRIBUTOS (a coluna do meio, embaixo). O que está em cada mão e no corpo, as vagas já mostram. */
  renderStats() {
    const p = this.game.player;
    const w = p.weapon;
    const carga = p.carga;
    const rows = [
      ['Nível', p.level], ['Almas', p.souls],
      ['Vida', `${Math.ceil(p.hp)} / ${p.maxHp}`], ['Vigor', p.maxStamina],
      ['Força', String(Math.round(p.forcaEfetiva * 10) / 10).replace('.', ',')], ['Dano da arma', Math.round(w.damage * p.damageMul)],
      ['Defesa', pct(p.defense)], ['Equilíbrio', p.poise],
      ['Carga', `${p.peso} / ${p.cargaMax} <span style="color:${carga.fracao > 1 ? '#c85a4a' : carga.fracao > 0.7 ? '#c8a86a' : 'var(--text-dim)'}">${carga.nome}</span>`],
    ];
    this.statsEl.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }
}
