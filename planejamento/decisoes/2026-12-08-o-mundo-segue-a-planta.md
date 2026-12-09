# O mundo segue a planta "WindHills grande": a costa ganha a base e o Jardim Apodrecido vai para o sul da masmorra

- **Data:** 2026-12-08 · **Commit:** T-046 · **Área:** `mapa-e-cenario`
- **Decidido:**
  - o mundo do jogo passa a seguir a planta `windhills-grande` do mapa conceitual. Começou pela BASE das áreas 11, 16, 17, 18, 19 e 22: a Lagoa se estende no Rio, a Foz, a Enseada, a Praia do Vento e as Colinas da Costa. O detalhe vem depois;
  - o Jardim Apodrecido (com a Mycohydra, a fogueira, o riacho turvo e a névoa) SE MUDA de a leste das WindHills para o SUL DA MASMORRA. Ele desce da ponta sul da Floresta, como na área 15 da planta. O lugar antigo virou a costa;
  - o mapa cresce para o SUL e o LESTE (58 × 164); nada do que existia muda de índice;
  - o mar fundo é ROCHA (não se anda); a água por cima o mostra até o horizonte;
  - a planta continua planta. O mapa atual de antes ficou guardado como a planta "Mapa antigo", e o atual foi refeito com os números da planta.
- **Por quê:** o pedido do dono: "pode começar pelo 11, 16, 17, 18, 19, 22, pode ser só uma base de como vai ser essas regiões, n precisa ter os detalhes cheios por hora, mas ja pode atualizar pro mapa seguir essa planta (mas mantem ela como planta e salva o antigo mapa como de fato 'mapa antigo')". A foz, a praia e as colinas da planta ficam onde o jardim estava. Entre as opções, ele escolheu "Mover para a masmorra (Recomendado)", como na planta.
- **Descartado:**
  - **Tirar o jardim por enquanto**, com a Mycohydra de volta às ruínas do platô;
  - **Fazer agora só a lagoa e o rio (11 e 16)** e deixar a costa esperando o jardim.
- **O que muda:** a base `mapa-e-cenario` traz as seções "O Jardim Apodrecido" (o lugar novo) e "A costa das WindHills".
  - **O jardim:** `ferramentas/cenarios/jardim.mjs` desenha na planta do jardim e gira 90° para o lugar novo.
  - **A costa:** `ferramentas/cenarios/costa.mjs`.
  - **A hidra e a fogueira:** `CHEFES.mycohydra` e a fogueira `jardim` mudaram de lugar.
  - **A água do mar:** `js/agua.js` aceita `passo` (a grade grossa do mar de longe) e `regias: false`.
  - **O mapa conceitual:** `quadro/mapa-conceito.json` tem o atual novo e a planta "Mapa antigo".
