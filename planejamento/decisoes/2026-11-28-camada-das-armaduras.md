# A armadura de arquivo é a camada 1: desenhada na frente da pele onde as duas se encostam

- **Data:** 2026-11-28 · **Commit:** 2d10a23 (T-011) · **Área:** `corpo-e-animacao`
- **Decidido:** toda armadura de arquivo é da **camada 1**.
  - Cada ponto dela leva o atributo `camada`, e o material passa por `comCamada` (`guerreiro.js`).
  - No teste de profundidade, a peça vale 1,5 cm (`CM_DA_CAMADA`) mais perto da câmera, ao longo do raio dela. O lugar na tela não muda.
  - Onde a pele encosta ou fura a peça por menos que isso, a peça aparece, pixel a pixel.
  - A pele só some de verdade quando fica **inteira** debaixo da peça, com a margem da borda (`peleCoberta`). Assim nenhum buraco fica à mostra.
  - Armadura sem o campo `camada` conta como 1 (`assets.js`). O editor faz o mesmo na vista, na prévia e no amarelo do "marcar △".
- **Por quê:** o dono: "adicionar uma regra no corpo da armadura 'malha de layer 1 — corpo vai sempre ficar atrás dela', então se ele encostar numa malha do corpo, a malha do corpo vai sumir e ela vai prevalecer (a parte que tá sendo encostada apenas né pelo amor de deus)".
- **Descartado:**
  - **Esconder os triângulos da pele que encostam na peça** (`peleEncostada`). A pele do corpo é low poly e tem triângulos grandes, então o triângulo inteiro sumia, inclusive a parte longe da peça. O braço ficou oco entre a ombreira e o punho, que é o contrário de "a parte encostada apenas".
  - **Uma camada maior, de uns 4 cm.** Cobriria a pele que passa mais fundo, mas a peça também cobriria o braço encostado no tronco.
- **O que muda:** `guerreiro.js` (`comCamada`, `CM_DA_CAMADA` e o atributo na `geometriaFundida`), `assets.js` (a camada padrão 1), `corpo-arquivo.js` (`pecaDaArmadura`) e a vista do editor. Está na base `corpo-e-animacao`, em "APAGAR NA PEÇA e a CAMADA".
