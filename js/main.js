import * as THREE from 'three';
import { Assets, ehRascunho } from './assets.js';
import { initGear } from './gear.js';
import { Ceu } from './ceu.js';
import { Retrato } from './retrato.js';
import { EditorDeAparencia } from './aparencia.js';
import { TelaPerfis } from './perfis.js';
import { assarRefeicoes } from './refeicao.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { World, START_POS, SAQUES, horaDoMundo, CELL, RELOGIO } from './world.js';
import { Effects, Projectiles, flatDist, yawTo } from './combat.js';
import { Player } from './player.js';
import { Monitor } from './monitor.js';
import { spawnEnemies, criarChefe, criarCriatura } from './enemies.js';
import { Inventory } from './inventory.js';
import { UI } from './ui.js';
import { ITEMS } from './items.js';
import { lerProgresso, salvarProgresso, aplicarProgresso, apagarProgresso, fichaAtual } from './save.js';
import { Online } from './rede/online.js';
import { MAX_LETRAS } from './rede/mensagens.js';
import { SalaUI } from './salaui.js';
import { ArvoreUI } from './arvore.js';
import { MapaDoJogo } from './mapa-do-jogo.js';
import { ligarAoVivo } from './ao-vivo.js';
import { Voz } from './rede/voz.js';
import { VozUI } from './vozui.js';
import { ControlesToque, ehToque } from './toque.js';
import { Provador } from './provador.js';
import { Capim } from './capim.js';
import { Agua } from './agua.js';
import { NevoaDoJardim } from './jardim.js';
import { aquecerEsculpidos } from './esculpido.js';
import { Telemetria, enviarDesempenho, aparelho } from './telemetria.js';
import { tirarDoExpositor, derrubarItens } from './expositor.js';
import { tela } from './tela.js';
import { Graficos, qualidadeSalva, placaDeSoftware, TIPOS_LOD, DISTANCIAS_TIPO, escolherPerfil } from './graficos.js';
import { atualizarSombrasDoChao } from './capsulas.js';
import { medirDesempenho } from './medidor.js';
import { receitaDaMistura, NA_PANELA } from './receitas.js';
import { REGRAS } from './modo.js';
import { Mundo, CHEFES } from './rede/mundo.js';
import { tokenValido } from './rede/supabase.js';
import { MUNDO_PADRAO, detectarHospedagem, temSaveEmArquivo, serveOMundo } from './hospedagem.js';
import { vigiarVersao, notaDaAtualizacao } from './versao.js';
import { aquecerPintura } from './pintura.js';
import { aquecerBrilhoDosOlhos } from './cilios.js';
import { CAMADA_SOMBRA, carregarFotosGuardadas, gravarFotosNovas, apagarFotosGuardadas } from './lod.js';
import './relogio.js';   // o relógio de teste (só com ?relogio no endereço)
const CHAVE_DESVIO_DA_HORA = 'masmorra:hora-desvio';   // o desvio da hora da Jornada (world.js, RELOGIO)

/** Onde fica guardado o endereço do servidor de mundo escolhido na tela inicial ('' = o deste jogo). */
const CHAVE_ENDERECO = 'masmorra:mundo';

class Game {
  constructor() {
    globalThis.__jogoVivo = true;   // o vigia do index.html: o código do jogo chegou a rodar
    const container = document.getElementById('game');
    // A qualidade gráfica (js/graficos.js) vem antes do renderizador: o
    // antisserrilhado só se escolhe ao criar o contexto WebGL.
    this.graficos = new Graficos(this, qualidadeSalva(ehToque()), ehToque());
    this.renderer = new THREE.WebGLRenderer({ antialias: this.graficos.antialiasInicial, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(tela.w, tela.h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    container.appendChild(this.renderer.domElement);
    // a placa ficou sem memória (acontece no celular): a tela para de desenhar — diz o que houve
    this.renderer.domElement.addEventListener('webglcontextlost', () => {
      const m = 'A placa de vídeo ficou sem memória e o jogo parou de desenhar. Recarregue a página (fechar outros apps e abas ajuda).';
      globalThis.__erroDeCarga?.(m);
      this.ui?.toast(m);
      // (jogando, o vigia não manda: vai daqui, com o resumo de quando caiu — js/telemetria.js)
      if (this.state !== 'loading') enviarDesempenho('erro', { ...this.telemetria?.resumo(), aparelho: aparelho(), dados: { erro: 'contexto WebGL perdido (a placa ficou sem memória)', jogado: Math.round(this.telemetria?.jogado ?? 0) } });
    });

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, tela.w / tela.h, 0.1, 300);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.hitstop = 0;
    this.shake = 0;
    this.state = 'loading';
    this.menu = null;
    this.bossFight = false;
    this.fogueirasAcesas = new Set();   // ids das fogueiras em que já se descansou
    // 'offline' = a Jornada de sempre (acorda na cela, save local, sala com amigo);
    // 'mmo' = o Mundo online (um mapa para todos, o personagem no servidor).
    // Quem escolhe é o botão da tela de título; o que muda está em `js/modo.js`.
    this.modo = 'offline';
    // o DESVIO DA HORA da Jornada (descansar até…, `passarAte`), guardado neste navegador
    // (só pelo localhost: no publicado o relógio não existe, e a hora é a do relógio de verdade)
    try { const d = Number(localStorage.getItem(CHAVE_DESVIO_DA_HORA)); RELOGIO.desvio = this.ferramentasDeTeste && Number.isFinite(d) ? ((d % 24) + 24) % 24 : 0; } catch { RELOGIO.desvio = 0; }
    this.timers = [];
    this.sfx = new Sfx();
    this.input = new Input(this.renderer.domElement);
    addEventListener('resize', () => this.onResize());
    // o que der errado ao abrir aparece na tela de carregamento (o vigia do index.html)
    this.load().catch((e) => { globalThis.__erroDeCarga?.(`Erro ao abrir o jogo: ${e?.message ?? e}.`); throw e; });
  }

  async load() {
    const fill = document.querySelector('.load-fill'), text = document.querySelector('.load-text');
    // A TELA DE CARREGAMENTO DIZ ONDE ESTÁ (13/10/2026): num celular a barra enchia e a tela
    // ficava muda por dezenas de segundos (montar o mundo e compilar os shaders), ou parava
    // num pedido emperrado — "nunca terminou". (A pausa deixa o navegador pintar o texto antes
    // do trabalho pesado, que não solta a página; um erro aparece pelo vigia do index.html.)
    // (cada etapa também vai para o RASTRO da carga do vigia: se a página morrer aqui, a próxima
    // abertura sabe onde — js/telemetria.js)
    const dizer = (t) => { text.textContent = t; globalThis.__etapa?.(t); return new Promise((ok) => setTimeout(ok, 50)); };
    try {
      await Assets.load((k, i) => {
        fill.style.width = `${Math.round(k * 100)}%`;
        if (i) { text.textContent = `Baixando o jogo… ${i.feitos} de ${i.total} arquivos (${Math.round(i.bytes / 1048576)} MB)`; globalThis.__etapa?.(text.textContent); }
      });
    } catch (e) {
      e.message = 'não consegui baixar o jogo (' + e.message + ')';
      throw e;
    }
    await dizer('Montando o mundo…');
    // o CÉU antes de tudo: o reflexo dele é o mapa de ambiente das armas e do mundo, e tem
    // de existir antes da primeira compilação dos shaders (senão recompila no meio do jogo)
    this.ceu = new Ceu(this);
    initGear(this.renderer, this.ceu.reflexo);
    assarRefeicoes();   // as animações de comer e beber (refeicao.js), antes de qualquer boneco
    // PRÉ-CARREGAR TUDO (opção avançada, graficos.js): as fotos dos cartazes guardadas no navegador
    // (lod.js) são lidas ANTES do mundo, que as usa ao montar o LOD; as novas são gravadas depois
    if (this.graficos.preCarregar) {
      await dizer('Lendo as imagens guardadas…');
      const n = await carregarFotosGuardadas(true);
      globalThis.__etapa?.(`fotos dos cartazes guardadas: ${n}`);
    } else await carregarFotosGuardadas(false);
    this.world = new World(this);
    gravarFotosNovas();   // (sem esperar: o IndexedDB grava enquanto o resto carrega)
    this.capim = new Capim(this);   // as graminhas que balançam com o vento (capim.js)
    this.agua = new Agua(this);     // a lagoa e as vitórias-régias (agua.js)
    this.nevoaDoJardim = new NevoaDoJardim(this);   // a neblina baixa do Jardim Apodrecido (jardim.js)
    this.effects = new Effects(this);
    this.projectiles = new Projectiles(this);
    this.ui = new UI(this);
    this.retrato = new Retrato(this, document.getElementById('retrato'));
    this.provador = new Provador(this);   // Shift+G: os corpos do jogador (guerreiro.js)
    this.editorAparencia = new EditorDeAparencia(this);   // o rosto e o cabelo (pausa → Aparência)
    this.inventory = new Inventory(this);
    this.player = new Player(this);
    this.enemies = spawnEnemies(this);
    this.boss = criarChefe(this, 'carrasco');   // (a ficha dele: js/inimigos/tipos.js; os traços: tracos.js)
    this.dragao = criarChefe(this, 'wyrm');   // o chefe secreto do terraço (a ficha `wyrm`, tipos.js; o corpo: dragao.js)
    this.mycohydra = criarChefe(this, 'mycohydra');   // o chefe das WindHills (a ficha `mycohydra`; o corpo: hidra.js)
    // os CHEFES DO MAPA: acordam pela zona deles (`podeAcordar`: o terraço, a distância), sem névoa nem
    // arena — o Carrasco é o outro jeito. Chefe novo desse jeito = só entrar nesta lista (e no CHEFES do rede/mundo.js)
    this.chefesDoMapa = [this.dragao, this.mycohydra];
    this.bossAtual = null;            // de quem é a barra de chefe (null = o Carrasco)
    this.all = [...this.enemies, this.boss, ...this.chefesDoMapa];
    // ---- O terreno do co-op (níveis 2 e 3 do online) ----
    // `jogadores`: quem os inimigos podem perseguir e os projéteis atingir. Hoje
    // só o local; no co-op entra o `JogadorRemoto` sólido do outro (ver remoto.js).
    this.jogadores = [this.player];
    // `netId`: o nome estável de cada inimigo, para o anfitrião dizer ao
    // convidado "o inimigo e7 está ali" (TIPO.MUNDO em rede/protocolo.js).
    this.enemies.forEach((e, i) => { e.netId = `e${i}`; });
    this.boss.netId = 'carrasco';
    this.dragao.netId = 'wyrm';
    this.mycohydra.netId = 'mycohydra';
    this.contLacaios = 0;
    // `sessao`: a partida compartilhada (co-op/PvP). null = sozinho.
    this.sessao = null;
    this.online = new Online(this);
    this.perfil = null;                  // o personagem escolhido na tela de entrada (js/perfis.js); sem conta, null
    this.telaPerfis = new TelaPerfis(this);
    this.salaUI = new SalaUI(this);
    this.arvore = new ArvoreUI(this);   // a árvore de habilidades (tecla K)
    this.mapa = new MapaDoJogo(this);   // o mapa do mundo (tecla M)
    ligarAoVivo(this);                  // o balanceamento (assets/balanco.json) e, no local, o Editor de Árvore ao vivo
    // o chat de voz com quem está junto (rede/voz.js; as opções ficam no menu de pausa)
    this.voz = new Voz(this);
    this.vozUI = new VozUI(this);
    // celular: joystick, botões na tela e a tela deitada (js/toque.js)
    if (ehToque()) this.toque = new ControlesToque(this);
    this.player.startInCell();
    this.bindUI();
    this.onResize();
    // Aplica a qualidade gráfica e COMPILA todos os shaders agora, na tela de
    // carregamento — compilar na hora em que algo aparece era um engasgo.
    await dizer('Preparando os gráficos… (na primeira vez demora mais)');
    this.telemetria = new Telemetria(this);
    globalThis.__etapa?.(null, this.telemetria.gpu);
    this.graficos.aplicar();
    this.marcarGraficos();
    this.monitor = new Monitor(this);   // o monitor de desempenho (F3; monitor.js)
    this.preaquecer();
    // o AUTOMÁTICO (graficos.js): sem o perfil desta máquina, mede agora e aplica o melhor
    if (this.graficos.autoQ && !this.graficos.perfil) {
      await dizer('Medindo o desempenho deste computador… (só na primeira vez)');
      await this.medirEAplicar();
    }
    text.textContent = 'Entrando…'; globalThis.__etapa?.('Entrando…');
    // A conta guardada reabre sozinha; sem rede em 6 s, segue offline.
    await Promise.race([this.online.iniciar(), new Promise((ok) => setTimeout(ok, 6000))]);
    // Há um servidor nosso por trás da página, ou só arquivos (GitHub Pages)? Decide onde o save mora.
    await detectarHospedagem();
    document.getElementById('loading').classList.add('hidden');
    globalThis.__cargaPronta?.();   // abriu: o rastro da carga some (daqui em diante é o `masmorra:vivo`)
    await this.prepararTitulo();
    this.state = 'title';
    this.renderer.setAnimationLoop(() => this.loop());
    // quando sai uma versão nova, as páginas abertas salvam e recarregam sozinhas (js/versao.js)
    vigiarVersao(this);
    const nota = notaDaAtualizacao();
    if (nota) { const el = document.getElementById('aviso-versao'); el.textContent = `Jogo atualizado: ${nota}.`; el.classList.remove('hidden'); }
  }

  /** As regras do modo de jogo (`js/modo.js`): o código pergunta por elas, não pelo modo. */
  get regras() { return REGRAS[this.modo]; }
  /**
   * As FERRAMENTAS DE TESTE do dono na fogueira — o Viajar (`viajar`) e o relógio (`passarAte`) — só pelo
   * LOCALHOST, em qualquer modo (26/11/2026: "tirando o teleporte e o relógio na fogueira, pode subir uma
   * versão"): a versão publicada (Pages/Render) não as tem. Pelo localhost, a hora mudada é só deste navegador.
   */
  get ferramentasDeTeste() { return ['localhost', '127.0.0.1'].includes(location.hostname); }

  /** Tudo que o jogador pode travar a mira e golpear: os inimigos, e o rival no duelo. */
  allEnemies() {
    const rival = this.sessao?.rival;
    return rival ? [...this.all, rival] : this.all;
  }

  /**
   * O duelo acontece num mundo vazio: os inimigos somem e param (`active = false`
   * já faz o `update` deles não fazer nada). Ao voltar, `resetWorld` põe cada um
   * de pé no lugar dele — inclusive o Carrasco e o dragão, que respeitam `defeated`.
   */
  esconderMundo(sim) {
    this.mundoEscondido = sim;
    this.projectiles.clear();
    if (sim) {
      for (const e of this.all) { e.active = false; (e.model?.root ?? e.root).visible = false; }
      this.player.lockTarget = null;
    } else {
      this.resetWorld();
    }
  }

  /**
   * O jogador que um inimigo em `pos` deve perseguir: o vivo mais perto. Fica
   * com o `atual` se ele não estiver bem mais longe que o novo (3 m de folga),
   * para o inimigo não ficar trocando de alvo a cada passo de dois jogadores.
   */
  alvoPara(pos, atual = null, pode = () => true) {
    let melhor = null, dMelhor = Infinity;
    for (const j of this.jogadores) {
      if (j.dead || !pode(j)) continue;
      const d = flatDist(j.pos, pos);
      if (d < dMelhor) { melhor = j; dMelhor = d; }
    }
    if (atual && !atual.dead && pode(atual) && this.jogadores.includes(atual) && flatDist(atual.pos, pos) < dMelhor + 3) return atual;
    return melhor ?? this.player;
  }

  /**
   * Um inimigo INVOCADO (o traço `invocar`: os lacaios do Carrasco) entra no mundo: com corpo, na
   * lista de todos e com o nome de rede `lacaio<n>`. O cérebro pede; quem cria é o mundo.
   */
  invocar(cfg, pos, rumo, opts = {}) {
    const m = criarCriatura(this, cfg, pos, rumo, opts);
    m.netId = `lacaio${++this.contLacaios}`;
    this.all.push(m);
    return m;
  }

  /**
   * As animações de um bicho e a duração delas ({ clipe: s }): a tabela medida nos .glb
   * (assets/clipes-dos-bichos.json, a mesma do servidor). Faltando o modelo nela (a tabela velha),
   * as do próprio modelo carregado, com o aviso para medir de novo.
   */
  clipesDe(modelo) {
    const t = Assets.clipesDosBichos?.modelos?.[modelo];
    if (t) return t;
    const clips = Assets.animais?.[modelo]?.clips;
    if (!clips) return {};
    console.warn(`[bichos] "${modelo}" não está em assets/clipes-dos-bichos.json — rode node ferramentas/inimigos/medir-clipes.mjs`);
    return Object.fromEntries(clips.map((c) => [c.name, c.duration]));
  }

  /** Tira do mundo quem foi invocado (o lacaio que já sumiu, ou o chefe que voltou a dormir). */
  dispensar(m) {
    if (m.model) this.scene.remove(m.model.root);
    const i = this.all.indexOf(m);
    if (i >= 0) this.all.splice(i, 1);
  }

  /**
   * TODO golpe do jogador num inimigo passa por aqui (espada, bomba). Sozinho,
   * aplica direto. No co-op, o CONVIDADO não simula os inimigos: este é o
   * ponto em que o golpe vira um recado `TIPO.GOLPE` para o anfitrião aplicar.
   */
  golpear(alvo, dano, origem, poise, opts) {
    if (this.sessao?.golpear) return this.sessao.golpear(alvo, dano, origem, poise, opts);
    return alvo.takeDamage(dano, origem, poise, opts);
  }

  // Temporizador em tempo de jogo (respeita pausa e hitstop)
  after(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }

  runTimers() {
    const due = this.timers.filter((x) => x.t <= this.time);
    if (!due.length) return;
    this.timers = this.timers.filter((x) => x.t > this.time);
    for (const x of due) x.fn();
  }

  bindUI() {
    document.getElementById('start-btn').addEventListener('click', (ev) => {
      // no RASCUNHO do editor, começa do zero SEM apagar o progresso de verdade
      if (ehRascunho()) { this.progresso = null; this.vestirPerfil(); this.start(); return; }
      // Com progresso salvo, o primeiro clique só pergunta: começar do zero o apaga
      if (this.progresso && !this.confirmouNovo) {
        this.confirmouNovo = true;
        ev.currentTarget.textContent = 'Apagar o progresso e começar do zero?';
        return;
      }
      if (this.progresso) { apagarProgresso(this.online, this.perfil); this.progresso = null; }
      this.vestirPerfil();
      this.start();
    });
    document.getElementById('continue-btn').addEventListener('click', () => this.continuar());
    this.bindMundo();
    this.bindConta();
    this.bindEscrita();
    // Grava sozinho de tempos em tempos e ao fechar a janela
    setInterval(() => { if (!this.menu) this.salvar(); }, 15000);
    addEventListener('pagehide', () => this.salvar({ aoSair: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.salvar({ aoSair: true }); });
    document.getElementById('resume-btn').addEventListener('click', () => this.closeMenu());
    document.getElementById('aparencia-btn').addEventListener('click', () => { this.closeMenu(); this.openMenu('aparencia'); });
    document.getElementById('monitor-btn').addEventListener('click', () => this.monitor?.alternar());
    document.getElementById('bf-leave').addEventListener('click', () => this.closeMenu());
    this.renderer.domElement.addEventListener('click', () => {
      if (this.state === 'playing' && !this.menu && !this.input.locked) this.input.requestLock();
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.input.locked || this.state !== 'playing' || this.menu) return;
      if (this.provador.aberto) return;   // o provador soltou o mouse para os cliques
      // escrevendo no chat o mouse fica solto de propósito (rede/chat.js `abrirEscrita`):
      // não é "pausar" — o Esc chega à caixa e desiste de escrever
      if (this.online.chat?.escrevendo) return;
      this.openMenu('pause');
    });
  }

  /**
   * Quebrei um barril/caixote/saco (golpe ou bomba): estoura em pedaços, pode
   * cair um item (a tabela `SAQUES` do world.js) e — no Mundo online — o
   * quebrado vira de todos (`sessao.aoQuebrar`). O que cai é de quem quebrou.
   */
  quebrar(q, origem) {
    if (!this.world.quebrar(q, { origem })) return;
    const tabela = SAQUES[q.cfg.saque];
    if (tabela) {
      let r = Math.random() * tabela.reduce((t, [, peso]) => t + peso, 0), item = null;
      for (const [id, peso] of tabela) { r -= peso; if (r <= 0) { item = id; break; } }
      if (item) this.world.addPickup(item, 1, { x: q.pos.x + (Math.random() - 0.5) * 0.6, z: q.pos.z + (Math.random() - 0.5) * 0.6 }, false);
    }
    // o expositor (expositor.js): o que ainda estava nele cai no chão, para pegar
    if (q.cfg.expositor) derrubarItens(this.world, q.cfg.expositor, origem);
    if (!q.cfg.local) this.sessao?.aoQuebrar?.(q);   // a vegetação é de cada um
  }

  /**
   * Cozinha a MISTURA que está na panela (até `NA_PANELA` ingredientes, sem
   * ordem). Bateu com uma receita: sai a comida e a receita fica conhecida.
   * Não bateu: sai uma gororoba. Os ingredientes se gastam nos dois casos.
   * Devolve `{receita, nova}` (receita null = gororoba). O minigame entra aqui depois.
   */
  cozinhar(ids) {
    const inv = this.inventory, p = this.player;
    if (!ids?.length || ids.length > NA_PANELA) return null;
    const conta = {};
    for (const id of ids) conta[id] = (conta[id] ?? 0) + 1;
    if (!Object.entries(conta).every(([id, n]) => ITEMS[id]?.type === 'ingrediente' && inv.count(id) >= n)) return null;
    for (const [id, n] of Object.entries(conta)) inv.remove(id, n);
    const receita = receitaDaMistura(ids);
    if (!receita) { inv.add('gororoba', 1); this.sfx.cozinhar(); return { receita: null, nova: false }; }
    const nova = !p.receitas.has(receita.id);
    p.receitas.add(receita.id);
    inv.add(receita.resultado, receita.qtd);
    this.sfx.cozinhar();
    if (nova) this.ui.centerMessage(`RECEITA DESCOBERTA: ${ITEMS[receita.resultado].name.toUpperCase()}`, 'info', 3200);
    return { receita, nova };
  }

  /**
   * Mede este computador (medidor.js) e guarda o perfil; no Automático, aplica. Devolve o perfil
   * (ou `null` se a medição falhou: fica o que estava). SÓ NO CARREGAMENTO: a medição põe o
   * jogador no acampamento por ~2 s, e ali ainda não há laço, rede (o Mundo online liga depois)
   * nem save (`state` ainda não é 'playing') para levar essa posição para algum lugar.
   */
  async medirEAplicar() {
    const G = this.graficos;
    try {
      const m = await medirDesempenho(this);
      const p = G.guardarPerfil(escolherPerfil(m), m);
      G.aplicarPerfil(p);
      globalThis.__etapa?.(`medição: ${G.nomePerfil} (${m.tela}; Ultra ${m.ultra?.gpu?.toFixed(1)} ms, Alto+FXAA ${m.fxaa?.gpu?.toFixed(1)} ms, Alto ${m.alto?.gpu?.toFixed(1)} ms)`);
      this.marcarGraficos?.();
      return p;
    } catch (e) {
      console.warn('medição do desempenho:', e?.message ?? e);
      return null;
    }
  }

  /** Destaca, no menu de pausa, a qualidade gráfica em uso. */
  marcarGraficos() {
    for (const b of document.querySelectorAll('#graficos-opcoes button')) {
      const auto = b.dataset.q === 'auto';
      b.classList.toggle('ativo', auto ? this.graficos.autoQ : !this.graficos.autoQ && b.dataset.q === this.graficos.nome);
      // (o Automático só no computador; o texto diz o perfil escolhido)
      if (auto) { b.classList.toggle('hidden', !!this.graficos.toque); b.textContent = this.graficos.autoQ && this.graficos.nomePerfil ? `Automático (${this.graficos.nomePerfil})` : 'Automático'; }
    }
    // a resolução: a automática (com a fração em que ela está) ou a escolhida à mão
    const G = this.graficos;
    for (const b of document.querySelectorAll('#resolucao-opcao button')) {
      const auto = b.dataset.res === 'auto';
      b.classList.toggle('ativo', auto ? G.auto : !G.auto && Math.abs(Number(b.dataset.res) - G.escala) < 0.001);
      if (auto) b.textContent = G.auto ? `Automática (${Math.round(G.escala * 100)}%)` : 'Automática';
    }
    // as sombras: o Baixo não tem (os botões ficam apagados)
    for (const b of document.querySelectorAll('#sombras-opcao button')) {
      b.disabled = !G.q.sombra;
      b.classList.toggle('ativo', (b.dataset.sombras === 'sim') === G.comSombras);
    }
    // a distância de carregamento: "Padrão" diz a da qualidade
    for (const b of document.querySelectorAll('#distancia-opcao button')) {
      const padrao = b.dataset.dist === 'padrao', tipo = b.dataset.dist === 'tipo';
      b.classList.toggle('ativo', tipo ? G.distModo === 'tipo' : G.distModo !== 'tipo' && (padrao ? !G.distancia : G.distancia === Number(b.dataset.dist)));
      if (padrao) b.textContent = `Padrão (${Math.min(80, G.q.impostor ?? 110)} m)`;
    }
    for (const b of document.querySelectorAll('#dinamico-opcao button')) {
      const tipo = b.dataset.dinamico === 'tipo';
      b.classList.toggle('ativo', tipo ? G.passModo === 'tipo' : G.passModo !== 'tipo' && (b.dataset.dinamico === 'sim') === G.dinamico);
    }
    // (20/10/2026) POR TIPO: as linhas só aparecem no modo "Por tipo"
    document.getElementById('dist-tipos')?.classList.toggle('hidden', G.distModo !== 'tipo');
    document.getElementById('pass-tipos')?.classList.toggle('hidden', G.passModo !== 'tipo');
    for (const b of document.querySelectorAll('#dist-tipos button')) {
      const t = b.dataset.tipo, padrao = b.dataset.dt === 'padrao';
      b.classList.toggle('ativo', padrao ? !G.distTipos[t] : G.distTipos[t] === Number(b.dataset.dt));
      if (padrao) b.textContent = t === 'grama' || t === 'arvores' ? `Padrão (${G.distanciaDeCarga} m)` : 'Padrão (pelo tamanho)';
    }
    for (const b of document.querySelectorAll('#pass-tipos button')) b.classList.toggle('ativo', (b.dataset.pt === 'sim') === (G.passTipos[b.dataset.tipo] !== false));
    // a distância das sombras (só quem tem a sombra do sol: o Alto) e a passagem suave delas
    for (const b of document.querySelectorAll('#sombra-dist-opcao button')) {
      const padrao = b.dataset.sdist === 'padrao', sempre = b.dataset.sdist === 'sempre';
      b.disabled = !G.q.sol || !G.comSombras;
      b.classList.toggle('ativo', sempre ? G.sombraSempre : !G.sombraSempre && (padrao ? !G.distanciaSombra : G.distanciaSombra === Number(b.dataset.sdist)));
      if (padrao) b.textContent = G.q.sol ? `Padrão (${G.q.sol.raio} m)` : 'Padrão';
    }
    // (21/10/2026) o detalhe das sombras: "Desligado" = sem sombras; "Padrão" diz o mapa da qualidade
    for (const b of document.querySelectorAll('#sombra-detalhe-opcao button')) {
      const d = b.dataset.sdet;
      b.disabled = d !== 'desligado' && d !== 'padrao' && !G.q.sombra;
      b.classList.toggle('ativo', d === 'desligado' ? !G.comSombras : G.comSombras && (d === 'padrao' ? !G.sombraDetalhe : G.sombraDetalhe === d));
      if (d === 'padrao') b.textContent = G.q.sol ? `Padrão (${G.q.sol.mapa})` : 'Padrão';
    }
    for (const b of document.querySelectorAll('#sombra-suave-opcao button')) { b.disabled = !G.comSombras; b.classList.toggle('ativo', (b.dataset.suave === 'sim') === G.sombraSuave); }
    for (const b of document.querySelectorAll('#sombra-lua-opcao button')) { b.disabled = !G.q.sol || !G.comSombras; b.classList.toggle('ativo', (b.dataset.slua === 'sim') === G.sombraLua); }
    for (const b of document.querySelectorAll('#sombra-personagem-opcao button')) b.classList.toggle('ativo', (b.dataset.spers === 'sim') === G.sombraPersonagem);
    for (const b of document.querySelectorAll('#sombra-nuvens-opcao button')) { b.disabled = !G.q.nuvens; b.classList.toggle('ativo', (b.dataset.snuv === 'sim') === G.sombraNuvens); }
    for (const b of document.querySelectorAll('#precarregar-opcao button[data-pre]')) b.classList.toggle('ativo', (b.dataset.pre === 'sim') === G.preCarregar);
    // (20/10/2026) o antisserrilhado: "Padrão" diz o da qualidade; o aviso, se o MSAA pede reabrir
    for (const b of document.querySelectorAll('#aa-opcao button')) {
      const padrao = b.dataset.aa === 'padrao';
      b.classList.toggle('ativo', padrao ? !G.aa : G.aa === b.dataset.aa);
      if (padrao) b.textContent = `Padrão (${G.nomeAA(G.q.antialias ? 'msaa' : 'nao')})`;
    }
    const aviso = document.getElementById('aa-aviso');
    if (aviso) {
      aviso.classList.toggle('hidden', !G.aaReabrir);
      aviso.textContent = !G.aaReabrir ? '' : G.msaaDoContexto
        ? `Agora: MSAA — ele sai ao reabrir o jogo${G.tipoAA === 'fxaa' ? ' (aí entra o FXAA)' : ''}.`
        : 'Agora: FXAA — o MSAA liga ao reabrir o jogo.';
    }
  }

  /** Grava o progresso (ver `save.js`): `{aoSair}` = a página está fechando; `{nuvem}` = já, na nuvem. */
  // (no RASCUNHO do Editor de Mundo — assets.js, `ehRascunho` — nada é salvo: o mapa da tela ainda não é o do jogo)
  salvar(opts) { return ehRascunho() ? Promise.resolve() : salvarProgresso(this, opts); }

  // ---------- Tela de título: conta e progresso ----------
  /** Arruma a tela de entrada para quem está aqui: a conta, os personagens dela e o servidor. */
  async prepararTitulo() {
    this.mostrarConta();
    this.prepararMundo();
    // (sem `await`: a tela de entrada não espera a lista, que tem o próprio "Lendo…")
    if (this.temConta()) this.telaPerfis.carregar();
    else { this.telaPerfis.limpar(); await this.prepararJornada(); }
  }

  /** Quem está aqui passa pela tela de perfis? (`?teste=Nome`, o teste local, conta como logado) */
  temConta() { return this.online.estado !== 'deslogado' || new URLSearchParams(location.search).has('teste'); }

  /** O personagem da tela de perfis mudou (`null` = nenhum). */
  escolherPerfil(perfil) {
    this.perfil = perfil;
    this.liberarEntrada();
    this.prepararJornada();
  }

  /** O corpo do personagem escolhido: quem ainda não tem save entra com a aparência da criação. */
  vestirPerfil() {
    const c = this.perfil?.aparencia;
    if (!c || c === this.player.aparencia) return;
    this.player.aparencia = c;
    this.player.refreshEquipment();
  }

  /**
   * Lê o progresso da JORNADA de quem está jogando e arruma os botões dela (só com
   * `?jornada` na URL). Falhou em ler: mostra o erro e NÃO deixa começar — um jogo novo
   * gravaria por cima do progresso que não se conseguiu ler.
   */
  async prepararJornada() {
    const contBt = document.getElementById('continue-btn'), novoBt = document.getElementById('start-btn'), dica = document.getElementById('jornada-dica');
    contBt.classList.add('hidden');
    novoBt.disabled = true;
    this.progresso = null;
    this.confirmouNovo = false;
    if (!new URLSearchParams(location.search).has('jornada')) return;
    const perfil = this.perfil;
    if (this.temConta() && !perfil) { dica.textContent = 'Escolha um personagem para jogar a Jornada.'; return; }
    const lido = await lerProgresso(this.online, perfil);
    if (perfil !== this.perfil) return;   // trocou de personagem enquanto lia
    if (lido?.erro) {
      dica.textContent = `${lido.erro} `;
      const a = Object.assign(document.createElement('a'), { href: '#', textContent: 'Tentar de novo' });
      a.addEventListener('click', (e) => { e.preventDefault(); this.prepararJornada(); });
      dica.append(a);
      return;
    }
    this.progresso = lido;
    novoBt.disabled = false;
    novoBt.textContent = this.progresso ? 'Novo Jogo' : 'Iniciar Jornada';
    if (this.progresso) {
      const d = this.progresso.dados;
      const quando = new Date(d.salvoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      const de = this.progresso.origem === 'nuvem' ? ' · da nuvem' : '';
      contBt.innerHTML = `Continuar <small>nível ${d.jogador.nivel} · ${quando}${de}</small>`;
      contBt.classList.remove('hidden');
    }
    document.getElementById('jornada-dica').innerHTML = temSaveEmArquivo()
      ? 'O seu mundo, no seu ritmo. O progresso fica neste computador. Chame um amigo pela tecla <b>O</b>.'
      : 'O seu mundo, no seu ritmo. O progresso fica neste navegador — e na sua conta, se entrar com uma.';
  }

  /** "Entrar em Lubelion" só com o servidor no ar E um personagem escolhido. */
  liberarEntrada() {
    if (!this.entrando) document.getElementById('mmo-btn').disabled = !this.servidorPronto || !this.perfil;
  }

  // ---------- Tela de título: o MUNDO ONLINE ----------

  /**
   * O endereço do servidor de mundo. '' = o mesmo que serve este jogo — ou, num
   * host só de arquivos sem `MUNDO_PADRAO`, que ainda NÃO HÁ servidor (`haMundo`).
   * O que o jogador escolheu em "trocar" vence os dois.
   */
  enderecoDoMundo() {
    let escolhido = '';
    try { escolhido = (localStorage.getItem(CHAVE_ENDERECO) ?? '').replace(/\/+$/, ''); } catch { }
    return escolhido || (serveOMundo() ? '' : MUNDO_PADRAO.replace(/\/+$/, ''));
  }

  /** Há algum servidor de mundo para procurar? */
  haMundo() { return serveOMundo() || !!this.enderecoDoMundo(); }

  /**
   * De onde vem o token da conta para entrar no mundo. `?teste=<Nome>` na URL é
   * o atalho de duas janelas na mesma máquina — só vale num servidor subido com
   * `MUNDO_AUTH=teste` (os outros o recusam).
   */
  tokenDoMundo() {
    const teste = new URLSearchParams(location.search).get('teste');
    return teste ? async () => `teste:${teste}` : tokenValido;
  }

  /**
   * O estado do servidor, embaixo do painel de entrada: a bolinha (`data-estado`:
   * `ok` verde, `espera` amarela, `erro` vermelha) e quantos estão no mundo — ou
   * por que não dá para entrar. Libera o "Entrar em Lubelion".
   */
  async prepararMundo() {
    const st = document.getElementById('mmo-status');
    const base = this.enderecoDoMundo();
    document.getElementById('mmo-onde').textContent = base || (temSaveEmArquivo() ? 'este computador' : serveOMundo() ? 'este endereço' : 'nenhum ainda');
    this.servidorPronto = false;
    this.liberarEntrada();
    const mostrar = (estado, texto) => { st.dataset.estado = estado; st.textContent = texto; };
    if (ehRascunho()) { mostrar('erro', 'Rascunho do Editor de Mundo: só a Jornada'); return; }   // (o servidor tem o mapa de verdade)
    if (!this.haMundo()) { mostrar('erro', 'Servidor ainda não está no ar'); return; }
    mostrar('espera', 'Procurando o servidor…');
    // Um servidor em plataforma grátis DORME sem visita e leva perto de um minuto
    // para acordar: em vez de desistir no primeiro silêncio, insiste e diz o que
    // está esperando. (O desta própria máquina responde na hora ou não está.)
    const vez = this.buscaDoMundo = (this.buscaDoMundo ?? 0) + 1;
    const velha = () => vez !== this.buscaDoMundo || (this.state !== 'title' && this.state !== 'loading');
    const prazo = Date.now() + (base ? 100_000 : 5_000);
    let info = null;
    for (let i = 0; !info; i++) {
      info = await Mundo.info(base, i ? 15_000 : 5_000);
      if (velha()) return;
      if (info || Date.now() >= prazo) break;
      mostrar('espera', 'Acordando o servidor… (pode levar um minuto)');
      await new Promise((ok) => setTimeout(ok, 3000));
      if (velha()) return;
    }
    const teste = new URLSearchParams(location.search).has('teste');
    if (!info) {
      mostrar('erro', 'Servidor fora do ar · ');
      const a = Object.assign(document.createElement('a'), { href: '#', textContent: 'tentar de novo' });
      a.addEventListener('click', (e) => { e.preventDefault(); this.prepararMundo(); });
      st.append(a);
      return;
    }
    if (info.mapa && info.mapa !== Assets.mapaNome) { mostrar('erro', 'O servidor está em outra versão do mapa — atualize a página'); return; }
    const quantos = info.jogadores === 1 ? '1 jogador' : `${info.jogadores} jogadores`;
    if (info.jogadores >= info.max) { mostrar('espera', `Servidor cheio · ${quantos}`); return; }
    mostrar('ok', `Servidor online · ${quantos}`);
    // a conta logada, mas fora do jogo (Supabase fora, schema não exposto…): o motivo já está no painel
    this.servidorPronto = this.online.ativo || teste;
    this.liberarEntrada();
  }

  bindMundo() {
    const $ = (id) => document.getElementById(id);
    $('mmo-btn').addEventListener('click', () => this.entrarNoMundo());
    $('mmo-trocar').addEventListener('click', (e) => {
      e.preventDefault();
      $('mmo-form').classList.toggle('hidden');
      $('mmo-endereco').value = this.enderecoDoMundo();
      $('mmo-endereco').focus();
    });
    $('mmo-form').addEventListener('submit', (e) => {
      e.preventDefault();
      let v = $('mmo-endereco').value.trim().replace(/\/+$/, '');
      if (v && !/^https?:\/\//i.test(v)) v = `${location.protocol === 'https:' ? 'https' : 'http'}://${v}`;
      // página https não fala com servidor http: o navegador bloqueia sem dizer por quê
      if (location.protocol === 'https:' && /^http:\/\//i.test(v)) { $('mmo-status').dataset.estado = 'erro'; $('mmo-status').textContent = 'Esta página é https: o servidor também precisa ser https'; return; }
      try { if (v) localStorage.setItem(CHAVE_ENDERECO, v); else localStorage.removeItem(CHAVE_ENDERECO); } catch { }
      $('mmo-form').classList.add('hidden');
      this.prepararMundo();
    });
    $('sair-mundo-btn').addEventListener('click', () => this.voltarAoInicio());
    for (const b of document.querySelectorAll('#graficos-opcoes button')) {
      b.addEventListener('click', async () => {
        if (b.dataset.q !== 'auto') { this.graficos.trocar(b.dataset.q); this.marcarGraficos(); return; }
        // o AUTOMÁTICO: com o perfil desta máquina aplica na hora; sem ele, mede na próxima abertura
        const ja = this.graficos.escolherAutomatico();
        this.marcarGraficos();
        this.ui.toast(ja ? `Automático: ${this.graficos.nomePerfil}.` : 'Automático: o jogo mede este computador na próxima vez que abrir.');
      });
    }
    for (const b of document.querySelectorAll('#resolucao-opcao button')) {
      b.addEventListener('click', () => { this.graficos.escolherResolucao(b.dataset.res === 'auto' ? 'auto' : Number(b.dataset.res)); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#sombras-opcao button')) {
      b.addEventListener('click', () => { this.graficos.alternarSombras(b.dataset.sombras === 'sim'); this.marcarGraficos(); });
    }
    // as OPÇÕES AVANÇADAS (graficos.js): a distância de carregamento e o carregamento dinâmico
    for (const b of document.querySelectorAll('#distancia-opcao button')) {
      b.addEventListener('click', () => {
        if (b.dataset.dist === 'tipo') this.graficos.escolherModoDistancia('tipo');
        else { this.graficos.escolherModoDistancia('junto'); this.graficos.escolherDistancia(b.dataset.dist === 'padrao' ? null : Number(b.dataset.dist)); }
        this.marcarGraficos();
      });
    }
    for (const b of document.querySelectorAll('#dinamico-opcao button')) {
      b.addEventListener('click', () => {
        if (b.dataset.dinamico === 'tipo') this.graficos.escolherModoPassagem('tipo');
        else { this.graficos.escolherModoPassagem('todos'); this.graficos.alternarDinamico(b.dataset.dinamico === 'sim'); }
        this.marcarGraficos();
      });
    }
    // (20/10/2026) AS LINHAS POR TIPO (grama, pedras, árvores, cenário): montadas aqui, da lista do graficos.js
    const linha = (id, rotulo, botoes) => {
      const d = document.createElement('div');
      d.className = 'pausa-opcao';
      const s = document.createElement('span'); s.textContent = rotulo; d.append(s);
      for (const [dados, texto] of botoes) { const b = document.createElement('button'); Object.assign(b.dataset, dados); b.textContent = texto; d.append(b); }
      document.getElementById(id)?.append(d);
    };
    for (const { id, nome } of TIPOS_LOD) {
      linha('dist-tipos', nome, [[{ tipo: id, dt: 'padrao' }, 'Padrão'], ...DISTANCIAS_TIPO[id].map((v) => [{ tipo: id, dt: String(v) }, `${v} m`])]);
      linha('pass-tipos', nome, [[{ tipo: id, pt: 'sim' }, 'Suave'], [{ tipo: id, pt: 'nao' }, 'De uma vez']]);
    }
    for (const b of document.querySelectorAll('#dist-tipos button')) {
      b.addEventListener('click', () => { this.graficos.escolherDistanciaTipo(b.dataset.tipo, b.dataset.dt === 'padrao' ? null : Number(b.dataset.dt)); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#pass-tipos button')) {
      b.addEventListener('click', () => { this.graficos.alternarPassagemTipo(b.dataset.tipo, b.dataset.pt === 'sim'); this.marcarGraficos(); });
    }
    // (20/10/2026) a distância e a passagem suave das sombras, e o pré-carregar tudo
    for (const b of document.querySelectorAll('#sombra-dist-opcao button')) {
      b.addEventListener('click', () => { const v = b.dataset.sdist; this.graficos.escolherDistanciaSombra(v === 'padrao' ? null : v === 'sempre' ? 'sempre' : Number(v)); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#sombra-suave-opcao button')) {
      b.addEventListener('click', () => { this.graficos.alternarSombraSuave(b.dataset.suave === 'sim'); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#sombra-lua-opcao button')) {
      b.addEventListener('click', () => { this.graficos.alternarSombraLua(b.dataset.slua === 'sim'); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#sombra-personagem-opcao button')) {
      b.addEventListener('click', () => { this.graficos.alternarSombraPersonagem(b.dataset.spers === 'sim'); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#sombra-nuvens-opcao button')) {
      b.addEventListener('click', () => { this.graficos.alternarSombraNuvens(b.dataset.snuv === 'sim'); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#sombra-detalhe-opcao button')) {
      b.addEventListener('click', () => { this.graficos.escolherDetalheSombra(b.dataset.sdet === 'padrao' ? null : b.dataset.sdet); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#aa-opcao button')) {
      b.addEventListener('click', () => { this.graficos.escolherAntisserrilhado(b.dataset.aa === 'padrao' ? null : b.dataset.aa); this.marcarGraficos(); });
    }
    for (const b of document.querySelectorAll('#precarregar-opcao button[data-pre]')) {
      b.addEventListener('click', () => { this.graficos.alternarPreCarregar(b.dataset.pre === 'sim'); this.marcarGraficos(); this.ui.toast('Vale na próxima vez que o jogo abrir.'); });
    }
    // (20/10/2026) MEDIR DE NOVO: esquece o perfil; a próxima abertura mede (só no carregamento: `medirEAplicar`)
    document.getElementById('medir-btn')?.addEventListener('click', () => {
      this.graficos.esquecerPerfil();
      this.marcarGraficos();
      this.ui.toast('O jogo mede este computador de novo na próxima vez que abrir.');
    });
    document.getElementById('apagar-fotos-btn')?.addEventListener('click', async () => {
      const ok = await apagarFotosGuardadas();
      this.ui.toast(ok ? 'Imagens guardadas apagadas: na próxima abertura são feitas de novo.' : 'Não consegui apagar agora (feche outras abas do jogo e tente de novo).');
    });
    // O MENU DE PAUSA EM TELAS (16/10/2026): a principal (Continuar, Qualidade Gráfica, Aparência,
    // Controles, Interface, Sair) e uma tela por opção; "‹ Voltar" e o Esc voltam um passo
    for (const b of document.querySelectorAll('#pause [data-abre]')) b.addEventListener('click', () => this.telaDaPausa(b.dataset.abre));
    for (const b of document.querySelectorAll('#pause [data-volta]')) b.addEventListener('click', () => this.telaDaPausa(b.dataset.volta));
    // o chat global à vista ou não (Interface), guardado neste navegador
    let oculto = false;
    try { oculto = localStorage.getItem('masmorra:chat') === 'oculto'; } catch { }
    this.mostrarChat(!oculto);
    for (const b of document.querySelectorAll('#chat-opcao button')) b.addEventListener('click', () => this.mostrarChat(b.dataset.chat === 'sim', true));
    // a câmera (Interface): atrás do ombro, primeira pessoa ou estilo Diablo, guardada neste navegador
    let cam = 'ombro';
    try { cam = localStorage.getItem('masmorra:camera') || 'ombro'; } catch { }
    this.escolherCamera(cam);
    for (const b of document.querySelectorAll('#camera-opcao button')) b.addEventListener('click', () => this.escolherCamera(b.dataset.camera, true));
  }

  /** O modo da câmera (`Player.updateCamera`): `ombro`, `primeira` ou `isometrica`. */
  escolherCamera(modo, guardar = false) {
    if (modo === 'diablo') modo = 'isometrica';   // (o nome de antes)
    if (!['ombro', 'primeira', 'isometrica'].includes(modo)) modo = 'ombro';
    const antes = this.modoCamera;
    this.modoCamera = modo;
    for (const b of document.querySelectorAll('#camera-opcao button')) b.classList.toggle('ativo', b.dataset.camera === modo);
    if (guardar) try { localStorage.setItem('masmorra:camera', modo); } catch { }
    const p = this.player;
    if (p && antes && antes !== modo) {
      // a inclinação de cada modo tem outro sentido: volta à de sempre (a primeira pessoa olha reto)
      p.camPitch = modo === 'primeira' ? 0.1 : 0.3;
      p.esconderCorpo(false);
    }
    // a ISOMÉTRICA usa um plano de recorte global (a vista em corte da masmorra): pôr ou tirar o
    // plano muda TODOS os shaders — já aqui, e desenhando o mapa uma vez (senão, tranco no jogo)
    const r = this.renderer;
    if (r && (modo === 'isometrica') !== (r.clippingPlanes.length > 0)) {
      if (modo === 'isometrica') { p.planoIso ??= new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4); r.clippingPlanes = [p.planoIso]; } else r.clippingPlanes = [];
      if (this.state !== 'loading') this.preaquecer?.();
    }
  }

  /** Troca a tela do menu de pausa (`menu`, `graficos`, `controles`, `interface`, `voz`). */
  telaDaPausa(nome) {
    this.pausaTela = nome;
    for (const t of document.querySelectorAll('#pause .pausa-tela')) t.classList.toggle('hidden', t.dataset.tela !== nome);
    const TITULOS = { menu: 'Pausado', graficos: 'Qualidade Gráfica', avancado: 'Opções avançadas', sombras: 'Sombras', controles: 'Controles', interface: 'Interface', voz: 'Chat de voz' };
    document.getElementById('pausa-titulo').textContent = TITULOS[nome] ?? 'Pausado';
    // as coordenadas (e a hora) só na tela principal
    document.getElementById('coordenadas').classList.toggle('hidden', nome !== 'menu');
  }

  /**
   * O CHAT GLOBAL à vista ou oculto (menu de pausa → Interface). Oculto, ele ainda aparece
   * enquanto se escreve (Enter, ou o botão do celular): só as mensagens dos outros somem da tela.
   */
  mostrarChat(sim, guardar = false) {
    document.body.classList.toggle('sem-chat', !sim);
    for (const b of document.querySelectorAll('#chat-opcao button')) b.classList.toggle('ativo', (b.dataset.chat === 'sim') === sim);
    if (guardar) try { sim ? localStorage.removeItem('masmorra:chat') : localStorage.setItem('masmorra:chat', 'oculto'); } catch { }
  }

  /**
   * Entra no MUNDO ONLINE: o servidor confere a conta e devolve o personagem
   * (ou nada, se é a primeira vez — aí ele nasce no acampamento, com a adaga).
   */
  async entrarNoMundo() {
    if (this.state !== 'title' || this.entrando || !this.perfil) return;
    const bt = document.getElementById('mmo-btn'), aviso = document.getElementById('entrada-aviso');
    this.entrando = true;
    bt.disabled = true;
    bt.textContent = 'Entrando…';
    aviso.textContent = '';
    const r = await Mundo.entrar(this, { base: this.enderecoDoMundo(), obterToken: this.tokenDoMundo(), perfil: this.perfil });
    this.entrando = false;
    if (!r.ok) { bt.disabled = false; bt.textContent = 'Entrar em Lubelion'; aviso.textContent = r.error; return; }
    this.modo = 'mmo';
    if (!this.ferramentasDeTeste) RELOGIO.desvio = 0;   // no Mundo online a hora é a de todos (menos pelo localhost: `ferramentasDeTeste`)
    this.passagem = null;
    this.sessao = r.mundo;
    // personagem de outra ficha (ficha.js) recomeça do zero: é o reset de todos
    const salvo = fichaAtual(r.mundo.personagem);
    this.vestirPerfil();
    if (salvo) aplicarProgresso(this, salvo);
    this.world.destrancarCela();   // no mundo de todos ninguém acorda preso
    this.entrarNoJogo();
    this.online.comecarPartida();
    if (salvo) { this.snapCamera(); this.ui.centerMessage('Lubelion', 'info', 3000); }
    else this.comecarFora();
    document.getElementById('sair-mundo-btn').textContent = 'Sair do Mundo';
    r.mundo.ligar();
    this.salvar({ nuvem: true });   // o personagem novo já fica guardado
  }

  /**
   * "Sair para a tela inicial" (menu de pausa, nos dois modos; no MMO o botão
   * diz "Sair do mundo"): grava, sai da sala ou do mundo e recarrega a página,
   * que abre na tela inicial. Refazer o mundo local à mão seria refazer o
   * carregamento inteiro. No duelo e no mundo de outro jogador o save não grava
   * (`salvarProgresso` recusa) — vale o que estava antes, como deve ser.
   */
  async voltarAoInicio() {
    if (this.saindo) return;
    this.saindo = true;
    await this.salvar({ nuvem: true });
    this.sessao?.sair();
    location.reload();
  }

  /** O servidor encerrou a sessão (a conta entrou em outro lugar): avisa e volta à tela inicial. */
  aoCairDoMundo(motivo) {
    this.ui.centerMessage('DESCONECTADO', 'died', 4500);
    this.ui.toast(motivo);
    setTimeout(() => location.reload(), 4500);
  }

  /**
   * A TELA DE ENTRADA do Lubelion Online (07/10/2026), no jeito da tela de login
   * de um MMO: o logo e UM painel. Sem conta, o painel tem as abas Entrar / Criar
   * conta; logado, "Bem-vindo, <nome>" e o botão "Entrar em Lubelion". Embaixo,
   * o estado do servidor (`prepararMundo`). A Jornada (o modo offline) continua
   * no código, mas fora da tela: só aparece com `?jornada` na URL (testes).
   */
  mostrarConta() {
    const o = this.online, $ = (id) => document.getElementById(id), url = new URLSearchParams(location.search);
    // `?teste=Nome` (as duas janelas do teste local, sem conta) conta como logado
    const teste = url.get('teste');
    const logado = o.estado !== 'deslogado' || !!teste;
    $('conta').classList.toggle('hidden', logado);
    $('entrada').classList.toggle('hidden', !logado);
    $('modo-offline').classList.toggle('hidden', !url.has('jornada'));
    if (!logado) {
      $('conta-status').textContent = o.motivo ?? '';
      this.abrirFormConta(this.criandoConta);
      return;
    }
    $('entrada-nome').textContent = teste || o.nome || 'aventureiro';
    // logado, mas a conta não entrou no jogo (Supabase fora, schema não exposto…)
    $('entrada-aviso').textContent = o.estado === 'logado' || teste ? '' : o.motivo ?? '';
  }

  /** As abas do painel: `criar` = Criar conta (nome e confirmar senha à mostra). */
  abrirFormConta(criar = false, aviso = '') {
    const $ = (id) => document.getElementById(id);
    this.criandoConta = criar;
    for (const b of document.querySelectorAll('#conta .abas button')) b.classList.toggle('ativo', (b.dataset.aba === 'criar') === criar);
    $('campo-nome').classList.toggle('hidden', !criar);
    $('campo-senha2').classList.toggle('hidden', !criar);
    $('conta-ok').textContent = criar ? 'Criar conta' : 'Entrar';
    $('conta-senha').autocomplete = criar ? 'new-password' : 'current-password';
    $('conta-erro').textContent = aviso;
    $('conta-erro').classList.toggle('ok', !!aviso);
    if (!ehToque()) $(criar ? 'conta-nome' : 'conta-email').focus();
  }

  bindConta() {
    const $ = (id) => document.getElementById(id);
    for (const b of document.querySelectorAll('#conta .abas button')) {
      b.addEventListener('click', () => this.abrirFormConta(b.dataset.aba === 'criar'));
    }
    $('conta-sair').addEventListener('click', async (e) => {
      e.preventDefault();
      await this.online.sair();
      await this.prepararTitulo();
    });
    $('conta-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('conta-email').value.trim(), senha = $('conta-senha').value, nome = $('conta-nome').value.trim();
      const erro = $('conta-erro');
      const falhar = (texto) => { erro.textContent = texto; erro.classList.remove('ok'); };
      const criar = this.criandoConta;
      if (criar && nome.length < 3) return falhar('O nome precisa ter pelo menos 3 letras.');
      if (!email || !email.includes('@')) return falhar('Digite o seu e-mail.');
      if (!senha) return falhar('Digite a senha.');
      if (criar && senha.length < 6) return falhar('A senha precisa ter pelo menos 6 caracteres.');
      if (criar && senha !== $('conta-senha2').value) return falhar('As senhas não são iguais.');
      $('conta-ok').disabled = true;
      erro.classList.remove('ok');
      erro.textContent = criar ? 'Criando a conta…' : 'Entrando…';
      const r = criar ? await this.online.cadastrar(email, senha, nome) : await this.online.entrar(email, senha);
      $('conta-ok').disabled = false;
      if (!r.ok) return falhar(r.error);
      $('conta-senha').value = ''; $('conta-senha2').value = '';
      if (r.precisaConfirmar) return this.abrirFormConta(false, 'Conta criada! Confirme pelo link que mandamos no seu e-mail e depois entre aqui.');
      this.criandoConta = false;
      await this.prepararTitulo();
    });
  }

  // ---------- Mensagens no chão (online) ----------
  bindEscrita() {
    const $ = (id) => document.getElementById(id);
    const texto = $('msg-texto');
    texto.addEventListener('input', () => { $('msg-contador').textContent = `${texto.value.length} / ${MAX_LETRAS}`; });
    // O Input do jogo ignora o que se digita aqui, então Esc e Enter são tratados na própria caixa
    texto.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeMenu();
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('msg-gravar').click(); }
    });
    $('msg-cancelar').addEventListener('click', () => this.closeMenu());
    $('msg-gravar').addEventListener('click', async () => {
      const m = this.online.mensagens;
      if (!m) return;
      $('msg-gravar').disabled = true;
      $('msg-erro').textContent = 'gravando…';
      const r = await m.escrever(texto.value);
      $('msg-gravar').disabled = false;
      if (!r.ok) { $('msg-erro').textContent = r.error; return; }
      texto.value = '';
      this.closeMenu();
      this.ui.toast('Sua mensagem ficou gravada no chão.');
    });
  }

  /** Leitura de mensagem de outro jogador: vota (1/2) ou apaga a sua (X). */
  async votarNaMensagem(it, acao) {
    const m = this.online.mensagens;
    if (!m) return;
    const r = acao === 'apagar' ? await m.apagar(it) : await m.avaliar(it, acao);
    if (!r.ok) { if (r.error) this.ui.toast(r.error); return; }
    if (acao === 'apagar') { this.ui.hideReader(); this.ui.toast('Mensagem apagada.'); return; }
    this.ui.showReader(it.text, { autor: it.autor, nota: it.nota, minha: it.minha, voto: m.meuVoto(it) });
  }

  entrarNoJogo() {
    document.activeElement?.blur(); // o Espaço não pode "clicar" o botão de novo
    this.sfx.init();
    // o jogador já com a aparência e o equipamento do save: os shaders DELE (o corpo, a armadura
    // fundida — e os de PROFUNDIDADE, da sombra do sol e da tocha) desenhados agora, ainda com a
    // tela de título, e não no primeiro segundo de jogo (relatórios de 20/10/2026: 1 shader
    // MeshDepthMaterial compilado nele, 62–67 ms)
    this.aquecerEmVolta();
    document.getElementById('title-screen').classList.add('hidden');
    this.ui.show();
    this.state = 'playing';
    this.input.requestLock();
    // SEM PLACA DE VÍDEO (graficos.js): a CPU desenha, e nenhuma qualidade resolve — diz como ligar
    if (!this.avisouSemPlaca && placaDeSoftware()) {
      this.avisouSemPlaca = true;
      this.ui.toast('O navegador está desenhando SEM a placa de vídeo (por isso o jogo está lento). No Chrome: Configurações → Sistema → ligue "Usar aceleração gráfica quando disponível" e reinicie o navegador; se já estiver ligada, atualize o driver de vídeo.');
    }
    // (depois de o lugar do save ou do começo ser posto: o atalho de teste abaixo)
    this.after(0.1, () => this.irPertoDoChefe());
    this.after(0.1, () => this.irParaOEditor());
  }

  /**
   * O RASCUNHO DO EDITOR DE MUNDO (`?rascunho`, só no localhost — assets.js, `ehRascunho`): o jogador aparece onde a câmera do
   * editor olhava (`?em=x,z,rumo`, em m e rad) e o aviso diz que nada é salvo.
   */
  irParaOEditor() {
    if (!ehRascunho()) return;
    const [x, z, rumo] = (new URLSearchParams(location.search).get('em') ?? '').split(',').map(Number);
    if (Number.isFinite(x) && Number.isFinite(z)) {
      const p = this.player;
      p.pos.set(x, 0, z);
      p.pos.y = this.world.alturaChao(p.pos);
      if (Number.isFinite(rumo)) p.facing = p.camYaw = rumo;
      this.snapCamera();
    }
    this.ui.centerMessage('RASCUNHO DO EDITOR DE MUNDO', 'info', 3500);
    this.ui.toast('Teste do Editor de Mundo: o mapa da tela do editor, e nada é salvo.');
  }

  /**
   * ATALHO DE TESTE, SÓ NO LOCAL: com `?perto=<netId>` no endereço (`mycohydra`, `wyrm`) e o jogo aberto
   * pelo localhost, o jogador aparece a 28 m do chefe do mapa, à frente dele e olhando para ele — de onde
   * já o vê, fora da zona de acordar. No endereço publicado (e pela rede local) não faz nada. No Mundo
   * online o servidor confere o passo: lá o pulo é cortado (use na Jornada).
   */
  irPertoDoChefe() {
    const qual = new URLSearchParams(location.search).get('perto');
    if (!qual || !['localhost', '127.0.0.1'].includes(location.hostname)) return;
    const c = this.chefesDoMapa.find((x) => x.netId === qual);
    if (!c) return;
    const p = this.player, rumo = c.homeFacing ?? 0;
    p.pos.set(c.home.x + Math.sin(rumo) * 28, 0, c.home.z + Math.cos(rumo) * 28);
    p.pos.y = this.world.alturaChao(p.pos);
    p.facing = p.camYaw = yawTo(p.pos, c.home);
    this.snapCamera();
  }

  /** Volta de onde parou: o mundo como estava, o jogador se levantando. */
  continuar() {
    if (this.state !== 'title' || !this.progresso) return;
    this.vestirPerfil();
    aplicarProgresso(this, this.progresso.dados);
    this.entrarNoJogo();
    this.online.comecarPartida();
    this.snapCamera();
    this.ui.centerMessage('Masmorra dos Esquecidos', 'info', 3000);
    // Salvo antes de a chave cair (os primeiros segundos): ela cai agora, se ainda faz falta
    const celaTrancada = this.world.doors.some((d) => d.locked && !d.open);
    if (!this.world.chaveCaiu && celaTrancada && !this.inventory.count('cellKey')) this.after(2.5, () => { this.world.dropKey(); this.ui.toast('Algo caiu pela grade do teto...'); });
  }

  start() {
    if (this.state !== 'title') return;
    this.entrarNoJogo();
    this.online.comecarPartida();
    const p = this.player;
    p.setState('standing', { dur: 2.4 });
    p.model.play('LayToIdle', { loop: false, fade: 0.2, duration: 2.4, restart: true });
    this.snapCamera();
    this.ui.centerMessage('Masmorra dos Esquecidos', 'info', 3000);
    // Alguém lá em cima joga a chave pela grade do teto
    this.after(4.2, () => { this.world.dropKey(); this.ui.toast('Algo caiu pela grade do teto...'); });
  }

  /**
   * Personagem novo no MUNDO ONLINE: acorda no acampamento, do lado de fora, já
   * com a adaga na mão. A cela não é dele: a porta de lá nasce aberta e a chave
   * não cai (ninguém acorda preso).
   */
  comecarFora() {
    this.inventory.add('dagger', 1, true);   // a primeira arma já entra equipada
    this.inventory.add('paoDuro', 3, true);  // e um pouco de comida: a cura agora é comida (sem Estus)
    this.world.destrancarCela();
    this.player.startOutside();
    this.snapCamera();
    this.ui.centerMessage('Acampamento dos Recém-chegados', 'info', 3000);
    // o personagem NOVO escolhe o rosto antes de sair andando (quem passou pela tela de criação já escolheu)
    if (!this.perfil?.aparencia) this.after(1.2, () => { if (!this.menu) this.openMenu('aparencia'); });
  }

  /**
   * O PRÉ-AQUECIMENTO (06/10/2026), na tela de carregamento: um quadro do mapa INTEIRO visto
   * de cima, numa câmera ortográfica. O three.js só manda para a placa a textura e a
   * geometria de um objeto quando ele entra na tela pela primeira vez — era isso o tranco
   * de ~300 ms do primeiro quadro no mundo, e os de 100+ ms ao girar a câmera para um lado
   * novo ("+7 texturas, +7 geometrias" no monitor). Assim tudo já sobe aqui. A câmera
   * ortográfica não muda os shaders (no three.js `isOrthographic` é uniform, não define):
   * nada compila a mais.
   *
   * E DESENHA, não só compila: o Chrome (ANGLE) termina cada shader para o Direct3D no
   * primeiro desenho — `renderer.compile` não basta. Por isso um quadro com CADA orçamento
   * de luzes (dentro e ao ar livre: sem o de fora, chegar ao acampamento travava ~400 ms),
   * os cartazes das árvores com uma cópia cada, e a sombra da tocha redesenhada uma vez.
   * Também depois de TROCAR a qualidade (`Graficos.trocar`), com os grupos que o LOD
   * escondeu à mostra: sem isso, girar a câmera depois de trocar travava cada objeto novo
   * na tela (343 ms "fora do laço" num relatório, logo depois de "Alto → Baixo").
   */
  preaquecer() {
    const w = this.world, r = this.renderer, larg = w.cols * CELL, prof = w.rows * CELL;
    // (as PEÇAS SOLTAS ganham o pontilhado da distância antes de desenhar: lod.js, uma vez só)
    w.lod?.vestirSoltas();
    // (a PINTURA, pintura.js: o shader dela — transparente, com ossos — compila aqui, e não quando chega alguém pintado)
    const tirarPintura = aquecerPintura(this.player?.model?.guerreiro);
    // (o OLHO QUE BRILHA, cilios.js: o material dele compila aqui, e não quando chega alguém de olho brilhante)
    const tirarBrilhoDosOlhos = aquecerBrilhoDosOlhos(this.player?.model?.guerreiro);
    // (os ESCULPIDOS, esculpido.js: o shader de quem joga com a raça dele, e não quando ele chega)
    const tirarEsculpidos = aquecerEsculpidos(this.scene, new THREE.Vector3(larg / 2, 0, prof / 2));
    const cam = new THREE.OrthographicCamera(-larg / 2 - 10, larg / 2 + 10, prof / 2 + 10, -prof / 2 - 10, 1, 1200);
    cam.position.set(larg / 2, 600, prof / 2);
    cam.up.set(0, 0, -1);
    cam.lookAt(larg / 2, 0, prof / 2);
    cam.updateMatrixWorld();
    // (o PALCO, palco-criacao.js: o chão e o halo do inventário, que abre no meio do jogo)
    const tirarPalco = this.telaPerfis?.palco.aquecer(cam, larg / 2, prof / 2);
    // (a peça solta que o LOD escondeu pela distância está na camada 31: no 2º aquecimento — trocar
    // de qualidade, ligar as sombras — o shader novo dela também tem de ser desenhado aqui)
    cam.layers.enable(31);
    const cartazes = [...(w.lod?.cartazes?.values() ?? [])];
    for (const c of cartazes) if (c.malha.count === 0 && c.grupos[0]) { c.malha.setMatrixAt(0, c.grupos[0].matrizes[0]); c.malha.count = 1; c.malha.instanceMatrix.needsUpdate = true; }
    const tocha = this.player?.torchLight;
    // o que o LOD escondeu (longe, outro lado, detalhe) também tem de ser desenhado aqui
    w.lod?.mostrarTudo(true);
    // a SOMBRA DA TOCHA cobrindo o mapa inteiro, uma vez: cada tipo de peça tem o seu shader
    // de sombra, e ele só era terminado quando a tocha acesa chegava perto dela pela primeira
    // vez (trancos de 200–700 ms andando com a tocha acesa entre árvores novas, 07/10)
    const sombra = tocha?.castShadow ? { dist: tocha.distance, pos: tocha.position.clone() } : null;
    if (sombra) { tocha.distance = Math.max(larg, prof) * 1.5; tocha.position.set(larg / 2, 30, prof / 2); }
    // a SOMBRA DO SOL também, com a caixa dela esticada para o mapa inteiro (o shader de
    // profundidade de cada tipo de peça é outro que só terminava no primeiro desenho)
    const sol = w.ambience?.lua, caixaDoSol = sol?.castShadow ? { ...sol.shadow.camera, pos: sol.position.clone(), alvo: sol.target.position.clone() } : null;
    if (caixaDoSol) {
      const c = sol.shadow.camera, R = Math.max(larg, prof) / 2 + 20;
      c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.far = 2000; c.updateProjectionMatrix();
      sol.target.position.set(larg / 2, 0, prof / 2); sol.position.set(larg / 2 + 100, 600, prof / 2 + 60);
      sol.target.updateMatrixWorld(); sol.updateMatrixWorld();
    }
    // (o lote SÓ DE SOMBRA das árvores que já são cartaz — `imSombra`, world.js — está na camada que
    // só a luz do sol desenha, e tem o seu material de profundidade: o LOD liga a camada no primeiro
    // quadro de jogo, tarde para o aquecimento)
    sol?.shadow.camera.layers.enable(CAMADA_SOMBRA);
    // PRÉ-CARREGAR TUDO (opção avançada): TODAS as peças do jogo (as que só aparecem depois — item
    // caído, equipamento, peça solta) entram de passagem debaixo do chão: as texturas e as malhas
    // sobem para a placa e os shaders delas são desenhados aqui. Peça com luz ou ossos fica de fora
    // (mudaria a conta de luzes; os ossos não se clonam assim). Nada é descartado depois.
    const extras = this.graficos.preCarregar ? this.pecasDePassagem(larg / 2, prof / 2) : [];
    for (const fora of [true, false]) {
      w.distribuirLuzes(fora);
      if (caixaDoSol) sol.shadow.needsUpdate = true;
      if (w.ambience?.luaLonge?.castShadow) w.ambience.luaLonge.shadow.needsUpdate = true;   // (a cascata: graficos.js)
      if (tocha?.castShadow) tocha.shadow.needsUpdate = true;
      r.render(this.scene, cam);
      if (sombra) { tocha.distance = sombra.dist; tocha.position.copy(sombra.pos); }
    }
    if (caixaDoSol) {
      const c = sol.shadow.camera;
      c.left = caixaDoSol.left; c.right = caixaDoSol.right; c.top = caixaDoSol.top; c.bottom = caixaDoSol.bottom; c.far = caixaDoSol.far; c.updateProjectionMatrix();
      sol.position.copy(caixaDoSol.pos); sol.target.position.copy(caixaDoSol.alvo);
    }
    w.lod?.mostrarTudo(false);
    for (const o of extras) o.removeFromParent();
    for (const c of cartazes) if (c.malha.count === 1) { c.malha.count = 0; c.sujo = true; }
    w.distribuirLuzes();
    tirarPintura();
    tirarBrilhoDosOlhos();
    tirarEsculpidos();
    tirarPalco?.();
  }

  /**
   * As peças de `Assets.props` de passagem na cena (`preaquecer` com o pré-carregar tudo), em
   * (x, -40, z): debaixo do chão, dentro da câmera do aquecimento. Antes, as texturas delas vão
   * para a placa (`initTexture`). Devolve as cópias, que o `preaquecer` tira depois.
   */
  pecasDePassagem(x, z) {
    const r = this.renderer, feitas = new Set(), extras = [];
    for (const [nome, fonte] of Object.entries(Assets.props ?? {})) {
      if (!fonte?.isObject3D) continue;
      let pula = false;
      fonte.traverse((o) => {
        if (o.isLight || o.isSkinnedMesh) pula = true;
        if (!o.isMesh) return;
        for (const m of [].concat(o.material)) for (const v of Object.values(m ?? {})) {
          if (v?.isTexture && !feitas.has(v)) { feitas.add(v); try { r.initTexture(v); } catch { } }
        }
      });
      if (pula) continue;
      const c = fonte.clone(true);
      c.name = `aquecimento:${nome}`;
      c.position.set(x, -40, z);
      c.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      this.scene.add(c);
      extras.push(c);
    }
    return extras;
  }

  /**
   * O AQUECIMENTO EM VOLTA DO JOGADOR (20/10/2026): um quadro pequeno (uma câmera ortográfica de
   * 24 m em cima dele), com a sombra do sol centrada nele e a da tocha, com os dois orçamentos de
   * luzes — barato (pouca coisa à vista) — que desenha os shaders do que mudou depois do
   * `preaquecer` (a aparência, a armadura fundida). Chamado ao entrar no jogo, com a tela de título.
   */
  aquecerEmVolta() {
    const w = this.world, r = this.renderer, p = this.player?.pos;
    if (!w || !p) return;
    try {
      const cam = new THREE.OrthographicCamera(-12, 12, 12, -12, 1, 1200);
      cam.position.set(p.x, p.y + 600, p.z);
      cam.up.set(0, 0, -1);
      cam.lookAt(p.x, p.y, p.z);
      cam.updateMatrixWorld();
      const sol = w.ambience?.lua, tocha = this.player?.torchLight;
      const antes = sol?.castShadow ? { pos: sol.position.clone(), alvo: sol.target.position.clone() } : null;
      if (antes) {
        sol.shadow.camera.layers.enable(CAMADA_SOMBRA);
        sol.target.position.copy(p); sol.position.set(p.x + 100, p.y + 600, p.z + 60);
        sol.target.updateMatrixWorld(); sol.updateMatrixWorld();
      }
      for (const fora of [true, false]) {
        w.distribuirLuzes(fora);
        if (antes) sol.shadow.needsUpdate = true;
        if (tocha?.castShadow) tocha.shadow.needsUpdate = true;
        r.render(this.scene, cam);
      }
      if (antes) { sol.position.copy(antes.pos); sol.target.position.copy(antes.alvo); sol.target.updateMatrixWorld(); sol.updateMatrixWorld(); }
      w.distribuirLuzes();
      // e o quadro de sempre por cima (a tela não mostra, nem por um instante, a vista de cima)
      r.render(this.scene, this.camera);
    } catch (e) { console.warn('aquecerEmVolta:', e?.message ?? e); }
  }

  // ---------- Menus ----------
  /**
   * As COORDENADAS no menu de pausa: x y z em metros (y = altura do pé) e a célula do
   * mapa [linha, coluna] — para o jogador dizer "em x y z tem um bug". Clicar copia.
   */
  mostrarCoordenadas() {
    const p = this.player.pos, [lin, col] = this.world.cellOf(p);
    const h = horaDoMundo(), hora = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
    const texto = `x ${p.x.toFixed(1)}  y ${p.y.toFixed(1)}  z ${p.z.toFixed(1)}  ·  célula [${lin}, ${col}]  ·  ${hora}`;
    const el = document.getElementById('coordenadas');
    el.textContent = texto;
    el.onclick = () => { navigator.clipboard?.writeText(texto).then(() => this.ui.toast('Coordenadas copiadas.'), () => {}); };
  }

  openMenu(kind) {
    this.menu = kind;
    this.input.clearAll();
    if (kind === 'inventory') this.inventory.open();
    if (kind === 'bonfire') this.ui.openBonfire();
    if (kind === 'pause') { this.mostrarCoordenadas(); this.marcarGraficos(); this.telaDaPausa('menu'); document.getElementById('pause').classList.remove('hidden'); }
    if (kind === 'sala') this.salaUI.abrir();
    if (kind === 'habilidades') this.arvore.abrir();
    if (kind === 'mapa') this.mapa.abrir();
    if (kind === 'aparencia') this.editorAparencia.abrir();
    if (kind === 'escrever') {
      document.getElementById('msg-writer').classList.remove('hidden');
      document.getElementById('msg-erro').textContent = '';
      setTimeout(() => document.getElementById('msg-texto').focus(), 0);
    }
    this.input.exitLock();
  }

  closeMenu() {
    if (this.menu === 'inventory') this.inventory.close();
    if (this.menu === 'bonfire') {
      this.ui.closeBonfire();
      this.salvar({ nuvem: true });   // grava os níveis comprados na fogueira
      this.player.setState('restUp', { dur: 1.1 });
      this.player.model.play(this.player.idleAnim, { fade: 0.6 });
    }
    if (this.menu === 'pause') document.getElementById('pause').classList.add('hidden');
    if (this.menu === 'escrever') document.getElementById('msg-writer').classList.add('hidden');
    if (this.menu === 'sala') this.salaUI.fechar();
    if (this.menu === 'habilidades') this.arvore.fechar();
    if (this.menu === 'mapa') this.mapa.fechar();
    if (this.menu === 'aparencia') { this.editorAparencia.fechar(); this.salvar({ nuvem: true }); }
    this.menu = null;
    document.activeElement?.blur();
    this.input.clearAll();
    this.input.requestLock();
  }

  // ---------- Eventos ----------
  addSouls(n) { this.player.souls += Math.round(n); this.sfx.souls(); }
  addShake(v) { this.shake = Math.max(this.shake, v); }

  onEnemyKilled(e) {
    if (this.player.lockTarget === e) this.player.lockTarget = null;
    // O que ele deixa cair é sorteado UMA vez (no mundo online, quem simula sorteia para todos).
    let queda = null;
    for (const [id, chance] of e.cfg.drops ?? []) if (Math.random() < chance) { queda = id; break; }
    // Mundo online: almas e espólio são de quem lutou ou estava perto (`Mundo.repartir`)
    // — e quem simula o inimigo pode estar do outro lado do mapa.
    const levo = this.sessao?.repartir ? this.sessao.repartir(e, queda) : true;
    if (levo && e.cfg.souls > 0) {
      this.effects.soulStream(e.pos.clone().setY(e.pos.y + e.height * 0.5), e.isBoss ? 200 : 25);
      this.addSouls(e.cfg.souls);
    }
    if (levo && queda) this.world.addPickup(queda, 1, e.pos.clone().add(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5)), false);
    this.sessao?.coop?.aoMatarInimigo(e);   // as almas também são do convidado
    if (this.chefesDoMapa.includes(e)) this.onChefeDoMapaKilled(e);
    else if (e.isBoss) this.onBossKilled();
  }

  /** Caiu um chefe do mapa (o dragão, a hidra): o prêmio pelo `netId` dele (CHEFES, rede/mundo.js). */
  onChefeDoMapaKilled(chefe) {
    this.sfx.stopBossMusic();
    this.hitstop = 0.25;
    this.after(1.5, () => {
      // Mundo online: o prêmio é de quem lutou (`Mundo.aoVencerChefe` → `premiarChefe` em cada um)
      if (this.sessao?.aoVencerChefe) return this.sessao.aoVencerChefe(chefe);
      this.sessao?.coop?.aoVencerChefe(chefe.name.toUpperCase());
      this.bossFight = false;
      this.bossAtual = null;
      this.premiarChefe(chefe.netId);
    });
  }

  /** O que cabe a QUEM VENCEU um chefe: a festa, a alma dele, a vida cheia — e grava. */
  premiarChefe(qual) {
    const chefe = CHEFES[qual];
    this.sfx.victory();
    this.ui.centerMessage(chefe.titulo, 'victory', 5500);
    this.inventory.add(chefe.alma, 1);
    for (const id of chefe.armadura ?? []) if (!this.inventory.count(id)) this.inventory.add(id, 1);
    this.player.hp = this.player.maxHp;
    this.salvar({ nuvem: true });
  }

  /** Um jogador chegou onde o chefe do mapa dorme (o `podeAcordar` dele: o terraço do dragão, a zona da hidra). */
  onChefeAcorda(chefe) {
    chefe.wake();
    // no mundo online, a barra e a música são de quem está NA luta (`Mundo.atualizarLuta`)
    if (!this.regras.lutaDoMundo) return;
    this.bossFight = true;
    this.bossAtual = chefe;
    this.sfx.startBossMusic();
  }

  /** Fim da luta com um chefe do mapa SEM vitória (morte, fogueira, teleporte): ele volta a dormir em casa. */
  adormecerChefe(chefe) {
    chefe.sleep();
    if (this.bossAtual !== chefe) return;
    this.bossAtual = null;
    this.bossFight = false;
    this.sfx.stopBossMusic();
  }

  onBossKilled() {
    this.sfx.stopBossMusic();
    this.hitstop = 0.25;
    this.after(1.5, () => {
      this.world.openFog();
      if (this.sessao?.aoVencerChefe) return this.sessao.aoVencerChefe(this.boss);
      this.sessao?.coop?.aoVencerChefe('CARRASCO');
      this.bossFight = false;
      this.premiarChefe('carrasco');
    });
  }

  onEnterArena() {
    // mundo online: quem acorda o Carrasco é quem simula, e a luta é de quem está nela
    if (this.sessao?.aoEntrarNaArena) return this.sessao.aoEntrarNaArena();
    if (this.marionetes) return;
    this.bossFight = true;
    this.boss.wake();
    this.world.setBraziers(true);
    this.sfx.startBossMusic();
  }

  onTorchBurnedOut() {
    const inv = this.inventory;
    inv.torchTime = 0;
    inv.remove('torch');
    inv.equipped.left = inv.lastShield && inv.count(inv.lastShield) ? inv.lastShield : null;
    this.player.refreshEquipment();
    this.sfx.torchOut();
    this.effects.burst(this.player.model.handL.getWorldPosition(new THREE.Vector3()), { count: 20, color: [0.5, 0.5, 0.5], speed: 1.5, size: 0.12, life: 1, gravity: -1 });
    this.ui.toast('Sua tocha se apagou.');
  }

  onPlayerDeath() {
    if (this.menu === 'inventory' || this.menu === 'mapa') this.closeMenu();   // (o palco do inventário, ou o mapa, esconderia a morte)
    // No duelo, morrer só perde o duelo: sem mancha, sem almas perdidas
    if (this.sessao?.duelo?.fase === 'luta') return this.sessao.perdi();
    // No mundo de outro, morrer só manda de volta para casa, sem perder nada
    if (this.sessao?.coop && !this.sessao.coop.dono) return this.sessao.morriComoConvidado();
    // O dono morreu: o convidado volta para o mundo dele, e a morte segue normal aqui
    if (this.sessao?.coop) this.sessao.encerrarCoop('o dono do mundo morreu');
    this.deathPos = this.player.pos.clone();
    this.sfx.died();
    this.sfx.stopBossMusic();
    this.after(0.9, () => this.ui.centerMessage('VOCÊ MORREU', 'died', 4200));
    // Online: a mancha para os outros sai depois da queda, para o replay mostrá-la
    if (!ehRascunho()) this.after(1.5, () => this.online.mortes?.registrar());   // (no rascunho do editor, nada vai para os outros)
    this.after(5.6, () => this.respawnAfterDeath());
  }

  respawnAfterDeath() {
    this.world.setBloodstain(this.deathPos, this.player.souls);
    this.player.souls = 0;
    this.ui.displaySouls = 0;
    // no mundo de todos a minha morte não põe os inimigos dos outros de pé
    if (this.regras.mundoReinicia) this.resetWorld();
    this.player.respawn();
    this.snapCamera();
    this.salvar();
  }

  resetWorld() {
    for (const e of this.enemies) e.reset();
    for (const c of this.chefesDoMapa) this.adormecerChefe(c);
    if (!this.boss.defeated) {
      this.boss.sleep();
      this.bossFight = false;
      this.world.setBraziers(false);
      this.sfx.stopBossMusic();
    }
    this.projectiles.clear();
    this.world.restaurarQuebraveis();   // os barris voltam inteiros, como os inimigos
  }

  /** Descansa na fogueira `id`, que passa a ser o ponto de retorno. */
  rest(id) {
    this.sessao?.encerrarCoop?.('o dono do mundo descansou na fogueira');
    const p = this.player, fogueira = this.world.fogueira(id);
    p.fogueira = fogueira.id;
    p.lockTarget = null;
    p.facing = yawTo(p.pos, fogueira.pos);
    p.setState('rest');
    p.model.play('Crouch_Idle_Loop', { fade: 0.5 });
    p.hp = p.maxHp; p.stamina = p.maxStamina;
    p.descansarBarra();   // descansar esvazia o Éter e enche a Mana (caminhos.js)
    p.buffs.resin = 0;
    // no mundo de todos o descanso é só meu: os inimigos renascem por tempo (`Mundo.tique`)
    if (this.regras.mundoReinicia) this.resetWorld();
    this.sfx.bonfire();
    if (!this.fogueirasAcesas.has(fogueira.id)) { this.fogueirasAcesas.add(fogueira.id); this.ui.centerMessage('FOGUEIRA ACESA', 'info', 2600); }
    this.salvar({ nuvem: true });
    this.after(1.1, () => { if (this.player.state === 'rest' && this.state === 'playing') this.openMenu('bonfire'); });
  }

  /**
   * Viajar da fogueira em que se descansa para a fogueira `id` (o botão Viajar do menu, ui.renderViajar):
   * chega-se descansando nela, que vira a fogueira de renascer. No Mundo online o servidor aceita o salto
   * porque cai perto de uma fogueira (`PERTO_DA_FOGUEIRA`, regras-do-mundo.mjs).
   */
  viajar(id) {
    if (this.menu !== 'bonfire' || !this.ferramentasDeTeste) return;   // (ferramenta de teste: só pelo localhost)
    this.ui.closeBonfire();
    this.menu = null;
    const p = this.player, { pos, rumo } = this.world.retorno(id, this.regras.espalharAoAcordar);
    p.pos.copy(pos);
    p.inArena = false; p.lockTarget = null;
    p.facing = rumo; p.camYaw = rumo;
    this.projectiles.clear();
    this.snapCamera();
    this.rest(id);
  }

  /**
   * DESCANSAR ATÉ A HORA `alvo` (0–24; o relógio da fogueira, ui.js — só pelo localhost, `ferramentasDeTeste`):
   * o tempo corre só para a FRENTE, rápido (de 0,8 s a ~3,5 s), somando ao `RELOGIO.desvio` (world.js);
   * o céu, a luz e as sombras acompanham. No fim, o desvio fica guardado neste navegador.
   */
  passarAte(alvo) {
    if (!this.ferramentasDeTeste || this.passagem || !Number.isFinite(alvo)) return false;
    const falta = (((alvo - horaDoMundo()) % 24) + 24) % 24;
    if (falta < 1 / 60) return false;
    this.passagem = { de: RELOGIO.desvio, falta, t: 0, dur: 0.8 + falta * 0.11 };
    this.sfx.bonfire?.();
    return true;
  }

  andarPassagem(dt) {
    const P = this.passagem;
    P.t = Math.min(P.dur, P.t + dt);
    const u = P.t / P.dur, e = u * u * (3 - 2 * u);
    RELOGIO.desvio = (P.de + P.falta * e) % 24;
    this.ui.mostrarRelogio?.();
    if (P.t < P.dur) return;
    this.passagem = null;
    try { localStorage.setItem(CHAVE_DESVIO_DA_HORA, String(RELOGIO.desvio)); } catch { }
    this.ui.mostrarRelogio?.(true);
  }

  teleportHome() {
    if (this.sessao?.coop) return this.sessao.encerrarCoop(this.sessao.coop.dono ? 'o dono do mundo voltou à fogueira' : 'você voltou para casa');
    const p = this.player;
    // (no mundo online o chefe não é só meu: quem o põe para dormir é o simulador, quando a luta esvazia)
    if (this.regras.mundoReinicia) {
      if (this.chefesDoMapa.includes(this.bossAtual)) this.adormecerChefe(this.bossAtual);
      if (this.bossFight) { this.boss.sleep(); this.bossFight = false; this.world.setBraziers(false); this.sfx.stopBossMusic(); }
    }
    const { pos, rumo } = this.world.retorno(p.fogueira, this.regras.espalharAoAcordar);
    p.pos.copy(pos);
    p.inArena = false; p.lockTarget = null;
    p.facing = rumo; p.camYaw = rumo;
    this.projectiles.clear();
    this.snapCamera();
    this.sfx.bonfire();
  }

  snapCamera() {
    const p = this.player;
    this.camera.position.set(p.pos.x - Math.sin(p.camYaw) * 5, p.pos.y + 3.5, p.pos.z - Math.cos(p.camYaw) * 5);
  }

  // ---------- Interação ----------
  nearestInteractable() {
    const p = this.player;
    let best = null, bestD = Infinity;
    for (const it of this.world.interactables) {
      if (it.type === 'fog' && p.inArena) continue;
      const d = flatDist(it.pos, p.pos);
      if (d < it.radius && d < bestD) { best = it; bestD = d; }
    }
    return best;
  }

  interact(it) {
    const p = this.player, world = this.world, inv = this.inventory;
    if (this.marionetes && this.regras.visitaSoAjuda && ['pickup', 'expositor', 'chest', 'torch', 'door', 'bonfire', 'bloodstain'].includes(it.type)) {
      this.ui.toast('No mundo de outro jogador, você só pode ajudar.');
      this.sfx.locked();
      return;
    }
    const face = yawTo(p.pos, it.pos);
    switch (it.type) {
      case 'bonfire': this.rest(it.fogueira); break;
      case 'message':
        this.lendo = it;
        this.ui.showReader(it.text, it.online ? { autor: it.autor, nota: it.nota, minha: it.minha, voto: this.online.mensagens?.meuVoto(it) ?? 0 } : null);
        this.readingAt = p.pos.clone();
        break;
      case 'outraMancha': this.online.mortes?.tocar(it); break;
      case 'expositor':
        // o item no suporte de armas / cavalete de armadura (expositor.js)
        p.startInteract('PickUp', () => {
          if (it.tirado) return;
          inv.add(it.itemId, 1);
          tirarDoExpositor(world, it.exp, it.k);
          this.sfx.pickup();
        }, { dur: 1.3, at: 0.45, face });
        break;
      case 'pickup':
        p.startInteract('PickUp', () => {
          if (!world.pickups.includes(it)) return;
          inv.add(it.itemId, it.qty);
          world.removePickup(it);
          this.sfx.pickup();
          if (it.itemId === 'cellKey') this.ui.toast('Talvez abra a porta da cela...');
        }, { dur: 1.3, at: 0.45, face });   // abaixar, pegar e levantar (Farm_Harvest)
        break;
      case 'torch':
        if (inv.count('torch')) { this.ui.toast('Você só pode carregar uma tocha por vez.'); this.sfx.locked(); break; }
        p.startInteract('Interact', () => {
          world.takeTorch(it.torch);
          inv.add('torch', 1);
          if (inv.equipped.left && inv.equipped.left !== 'torch') inv.lastShield = inv.equipped.left;
          inv.equipped.left = 'torch';
          p.refreshEquipment();
          this.sfx.torchIgnite();
        }, { dur: 0.9, at: 0.5, face });
        break;
      case 'chest':
        p.startInteract('Interact', () => {
          world.openChest(it.chest);
          this.sfx.chest();
          this.after(0.7, () => { for (const [id, q] of it.chest.def.items) inv.add(id, q); });
        }, { dur: 1.1, at: 0.45, face });
        break;
      case 'door': {
        const d = it.door;
        if (d.locked && !inv.count(d.locked)) { this.sfx.locked(); this.ui.toast('Está trancada.'); break; }
        p.startInteract('Interact', () => {
          if (d.locked) { inv.remove(d.locked); this.ui.toast('A chave gira na fechadura.'); }
          world.openDoor(d);
          this.sessao?.aoAbrirPorta?.(d);   // mundo online: a porta é de todos
          this.sfx.door();
        }, { dur: 1.0, at: 0.5, face });
        break;
      }
      case 'fog':
        p.lockTarget = null;
        p.pos.x = THREE.MathUtils.clamp(p.pos.x, it.pos.x - 1, it.pos.x + 1);
        p.setState('fog');
        break;
      case 'bloodstain':
        this.addSouls(it.souls);
        this.effects.soulStream(it.pos.clone().setY(it.pos.y + 0.5), 30);
        world.clearBloodstain();
        break;
    }
  }

  separate() {
    const bodies = [this.player, ...this.all.filter((e) => e.active && !e.dead && e.state !== 'gone' && e.state !== 'dormant')];
    // os outros jogadores (o da sala; todos os do mundo online) são sólidos, mas quem os move é a rede
    for (const outro of this.sessao?.outros ?? []) if (!outro.dead) bodies.push(outro);
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.remoto && b.remoto) continue;
        // no ar = acima do chão DE ONDE ESTÁ (no andar de cima o chão é 6 m)
        if (this.world.acimaDoChao(a.pos) > 0.5 || this.world.acimaDoChao(b.pos) > 0.5) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const min = a.radius + b.radius, d2 = dx * dx + dz * dz;
        if (d2 >= min * min || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), push = min - d;
        let wa = b.radius / min, wb = a.radius / min;
        // (quem não sai do lugar — o remoto, que a rede move; o enraizado, `imovel` — empurra sem ser empurrado)
        if (b.remoto || b.imovel) { wa = 1; wb = 0; } else if (a.remoto || a.imovel) { wa = 0; wb = 1; }
        a.pos.x -= (dx / d) * push * wa; a.pos.z -= (dz / d) * push * wa;
        b.pos.x += (dx / d) * push * wb; b.pos.z += (dz / d) * push * wb;
      }
    }
  }

  onResize() {
    // (`tela`: o tamanho como o jogo o vê — com a página girada pelo CSS no iPhone, trocado)
    this.camera.aspect = tela.w / tela.h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(tela.w, tela.h);
    this.effects?.setScale(tela.h, this.camera.fov);
  }

  // ---------- Loop ----------
  handleInput() {
    const inp = this.input, p = this.player;
    if (this.ui.readerOpen) {
      if (inp.pressed('KeyE') || (this.readingAt && flatDist(this.readingAt, p.pos) > 1.5)) this.ui.hideReader();
      else if (this.lendo?.online && this.lendo.minha && inp.pressed('KeyX')) this.votarNaMensagem(this.lendo, 'apagar');
      else if (this.lendo?.online && !this.lendo.minha && inp.pressed('Digit1')) this.votarNaMensagem(this.lendo, 1);
      else if (this.lendo?.online && !this.lendo.minha && inp.pressed('Digit2')) this.votarNaMensagem(this.lendo, -1);
      return;
    }
    if (inp.pressed('Enter') && this.online.chat) { this.online.chat.abrirEscrita(); return; }
    if (this.sessao?.convite && inp.pressed('KeyY')) this.sessao.responderConvite(true);
    if (this.sessao?.convite && inp.pressed('KeyN')) this.sessao.responderConvite(false);
    if (inp.pressed('KeyO') && !p.dead) { this.openMenu('sala'); return; }
    // M = o MAPA (T-047). Antes o M abria "Escrever mensagem": no PC ela ficou sem tecla por ora (o dono:
    // "a da mensagem pode ficar desligada por hora"); no celular segue no botão "Escrever"
    if (inp.pressed('KeyM') && !p.dead) { this.openMenu('mapa'); return; }
    if ((inp.pressed('KeyI') || inp.pressed('Tab')) && !p.dead) { this.openMenu('inventory'); return; }
    if (inp.pressed('KeyK') && !p.dead) { this.openMenu('habilidades'); return; }
    if (inp.pressed('KeyC') || inp.pressed('ArrowDown') || inp.wheel > 0) this.inventory.cycleQuick(1);
    if (inp.pressed('ArrowUp') || inp.wheel < 0) this.inventory.cycleQuick(-1);
    const it = p.state === 'free' ? this.nearestInteractable() : null;
    const label = it ? (it.type === 'torch' && this.inventory.count('torch') ? 'Pegar tocha (você já tem uma)' : it.label) : null;
    // o item caído tem a FICHA dele ao lado (ui.js `mostrarLoot`); no PC ela toma o lugar do aviso
    // de baixo — no celular o aviso fica (é o botão de pegar)
    const ficha = it?.type === 'pickup' || it?.type === 'expositor';
    this.ui.setPrompt(ficha && !this.toque ? null : label);
    this.ui.mostrarLoot(ficha ? it : null);
    if (it && inp.pressed('KeyE')) { this.interact(it); this.ui.setPrompt(null); }
  }

  handleMenuInput() {
    const inp = this.input;
    if (this.menu === 'inventory' && (inp.pressed('KeyI') || inp.pressed('Tab') || inp.pressed('Escape'))) this.closeMenu();
    else if (this.menu === 'inventory' && (inp.pressed('KeyQ') || inp.pressed('KeyE'))) this.inventory.trocarAba(inp.pressed('KeyQ') ? -1 : 1);   // (as categorias, como no Elden Ring)
    // (no menu de pausa, numa tela de dentro o Esc volta um passo: a voz volta à Interface, o resto à principal)
    else if (this.menu === 'pause' && this.pausaTela && this.pausaTela !== 'menu' && inp.pressed('Escape')) this.telaDaPausa(this.pausaTela === 'voz' ? 'interface' : this.pausaTela === 'sombras' ? 'avancado' : 'menu');
    else if ((this.menu === 'bonfire' || this.menu === 'pause' || this.menu === 'escrever' || this.menu === 'sala' || this.menu === 'aparencia') && inp.pressed('Escape')) this.closeMenu();
    else if (this.menu === 'sala' && inp.pressed('KeyO')) this.closeMenu();
    else if (this.menu === 'habilidades' && (inp.pressed('KeyK') || inp.pressed('Escape'))) this.closeMenu();
    else if (this.menu === 'mapa' && (inp.pressed('KeyM') || inp.pressed('Escape'))) this.closeMenu();
  }

  loop() {
    const dt = Math.min(this.clock.getDelta(), 1 / 20);

    if (this.state === 'title') {
      this.time += dt;
      // Câmera lenta sobre o prisioneiro deitado na cela
      const a = this.time * 0.15;
      // (criando um personagem, js/perfis.js: a câmera do painel de Aparência, no rosto)
      if (this.criandoPerfil) this.editorAparencia.camera(this.camera);
      else {
        if (this.camera.view?.enabled) this.camera.clearViewOffset();
        this.camera.position.set(START_POS.x + Math.sin(a) * 3, 4.4, START_POS.z + Math.cos(a) * 3);
        this.camera.lookAt(START_POS.x, 0.3, START_POS.z);
      }
      this.player.model.update(dt);
      this.world.update(dt, this.camera);
      this.effects.update(dt);
      this.toque?.update();
      // (criando um personagem: só o corpo aceso, no escuro — js/palco-criacao.js)
      const palco = this.criandoPerfil ? this.telaPerfis.palco : null;
      palco?.antes();
      this.renderer.render(this.scene, this.camera);
      palco?.depois();
      this.graficos.apresentar();   // (o FXAA, se ligado: js/fxaa.js)
      this.input.endFrame();
      return;
    }

    // o MONITOR de desempenho (monitor.js, F3): cada `M.fase(nome)` fecha o tempo de CPU
    // gasto desde a marca anterior naquela fase
    const M = this.monitor;
    M?.inicio();
    // com alguém junto (na sala) ou no mundo de todos, abrir menu não para o tempo
    const congela = this.menu && this.regras.pausa && !this.sessao?.outros?.length;
    if (congela) {
      this.handleMenuInput();
      this.ui.setPrompt(null);
      M?.fase('entrada');
      this.player.model.update(dt);
      if (this.passagem) { this.andarPassagem(dt); this.world.updateAmbience(dt); }   // (o céu anda com o menu aberto)
      M?.fase('jogador');
    } else {
      if (this.menu) { this.handleMenuInput(); this.ui.setPrompt(null); } else this.handleInput();
      M?.fase('entrada');
      if (this.hitstop > 0) this.hitstop -= dt;
      else {
        this.time += dt;
        this.runTimers();
        if (this.passagem) this.andarPassagem(dt);
        this.player.update(dt);
        for (const c of this.chefesDoMapa) if (c.podeAcordar()) this.onChefeAcorda(c);
        M?.fase('jogador');
        for (const e of [...this.all]) e.update(dt);
        M?.fase('inimigos');
        this.separate();
        for (const e of this.all) if (!e.dead && this.world.acimaDoChao(e.pos) <= 0.01 && e.state !== 'dormant') this.world.resolve(e.pos, e.radius);
        if (this.player.state !== 'fog') this.world.resolve(this.player.pos, this.player.radius);
        this.projectiles.update(dt);
        M?.fase('colisão');
      }
      this.effects.update(dt);
      M?.fase('efeitos');
      this.world.update(dt, this.camera);
      M?.fase('mundo');
      this.capim.update(dt);
      this.agua.update(dt);
      M?.fase('capim');
      this.player.updateCamera(dt, this.camera);
      M?.fase('câmera');
    }
    this.online.update(dt);
    this.sessao?.update(dt);
    this.voz.update();
    this.salaUI.update();
    this.vozUI.update();
    M?.fase('rede');

    if (this.shake > 0 && !this.menu) {
      const s = this.shake * 0.2;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.position.z += (Math.random() - 0.5) * s;
      this.shake = Math.max(0, this.shake - dt * 2.5);
    }
    if (this.menu === 'aparencia') this.editorAparencia.camera(this.camera);   // a câmera no rosto
    else if (this.menu === 'inventory') this.inventory.camera(this.camera);   // o corpo inteiro, na janela da direita
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();   // (o painel tirava a imagem do meio)
    this.toque?.update();
    this.graficos.update();
    if (this.menu === 'mapa') this.mapa.desenhar();   // (a tela do M: a seta e os outros andam no Mundo online)
    this.ui.update(dt);
    this.input.endFrame();
    M?.fase('interface');
    atualizarSombrasDoChao(this);   // a sombra detalhada do personagem e a das nuvens no chão (capsulas.js)
    M?.fase('cápsulas');
    M?.antesDoRender();
    // (o INVENTÁRIO aberto: só o corpo aceso, no escuro — o palco da criação, js/palco-criacao.js)
    const palco = this.menu === 'inventory' ? this.telaPerfis.palco : null;
    palco?.antes(this.inventory.giro);
    this.renderer.render(this.scene, this.camera);
    palco?.depois();
    M?.fase('render');
    M?.depoisDoRender();
    if (!palco) this.ceu?.depoisDoQuadro(dt);   // o reflexo de lente do sol e da lua (por cima do quadro)
    M?.fase('clarão');
    if (!palco) this.retrato?.desenhar(dt);   // o rosto no quadro do jogador (js/retrato.js)
    M?.fase('retrato');
    this.graficos.apresentar();   // o FXAA, se ligado (js/fxaa.js): a passada que põe o quadro na tela
    M?.fase('fxaa');
    M?.fim();
  }
}

window.game = new Game();
