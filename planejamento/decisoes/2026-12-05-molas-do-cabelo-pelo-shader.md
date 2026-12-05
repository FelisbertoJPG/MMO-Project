# As molas do cabelo balançam pelo shader, por cima da fase 1 (não por ossos de cabelo)

- **Data:** 2026-12-05 · **Commit:** T-029 · **Área:** `aparencia-e-racas`
- **Decidido:** o cabelo de molde com molas (`js/molas.js`) é desenhado assim:
  - cada ponto fica com os pesos da **fase 1**, a pele mais perto, ponto a ponto. Abaixo da nuca valem os ossos do tronco;
  - as cadeias de juntas (Verlet, colisores cápsula) só calculam o quanto cada junta saiu do lugar dela;
  - esse **desvio** vai num uniforme por boneco, e o shader do corpo (`comDesvio`) o soma nos pontos depois dos ossos, misturado pela altura e pelo ângulo (atributos `molaA`/`molaB`);
  - parado, o cabelo é exatamente a fase 1;
  - o esqueleto do jogador volta a ter só os 54 ossos do corpo.
- **Por quê:** com os ossos de cabelo, o dono viu "as malhas ficam se distorcendo no penteado… até pq parado as mechas do ombro se distorcem". Gravei as duas versões andando e parando, lado a lado, no jogo de verdade, e ele escolheu: "B".
- **Descartado:**
  - **Um osso por segmento da cadeia, no fim do esqueleto (32 `HeadMola`), com os pontos do cabelo presos a ele.** Cada faixa da mecha virava um pedaço rígido. A mecha do ombro deixava de seguir a pele e torcia entre duas cadeias, parada também. Foi a versão A da comparação, publicada em 2026-12-05.3 e 2026-12-05.4.
  - **Simular cada ponto do cabelo como pano.** São milhares de pontos por cabelo vezes cada jogador: pesado e instável (proposta da fase 2).
  - **Balançar só no shader, sem as cadeias.** Dá movimento parado, mas não resolve o atravessar (proposta da fase 2).
- **O que muda:** `js/molas.js` (só o desvio), `js/penteado.js` (forma `molde`: os desvios por ponto; a régua `mola`, padrão 0), `js/guerreiro.js` (o uniforme `desvioDasMolas`, os atributos na faixa do cabelo no fim da `geometriaFundida`, `comDesvio` no material), `js/character.js` (o gancho por quadro). Está na base `aparencia-e-racas`, em "AS MOLAS DO CABELO", e na `corpo-e-animacao`.
