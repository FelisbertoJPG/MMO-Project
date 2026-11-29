# A aba Armaduras tem um caminho só; as outras ferramentas vão para uma caixa fechada

- **Data:** 2026-11-28 · **Commit:** bb735e4 no editor (T-010); o botão Salvar armadura em 7f883af e eebf492 no editor (T-014 e T-015) · **Área:** `corpo-e-animacao` (o editor: `trhee_js_scene_editor`)
- **Decidido:**
  - A aba Armaduras do Editor de Personagem passa a ter um caminho só, **DA PEÇA À ARMADURA**, em quatro passos:
    1. abrir a peça solta;
    2. o esqueleto nela;
    3. vestir no corpo (prévia);
    4. gravar no jogo.
  - O que já existia foi para uma caixa fechada, **FERRAMENTAS ANTIGAS**: o esqueleto do corpo com o "quebrar osso" e o "vestir no esqueleto", o "esconder no corpo" por partes, o tamanho da linha player e o "virar armadura" da colagem.
  - Depois, o caminho que o dono usa de verdade (colar a peça, ajustar e salvar) ganhou o botão **Salvar armadura** no topo do Editor de Personagem.
- **Por quê:**
  - O dono, sobre a aba: "tá cheio de ferramenta nessa merda e tá tudo conflitando, ferramenta pra caralho e mal organizado". Sobre a proposta de reorganizar: "pode, arruma assim".
  - Sobre o botão: "transforma esse processo de agora em um salvar pras armaduras, pode ser um atalho lá em cima [Salvar armadura]".
- **Descartado:** deixar todas as ferramentas abertas lado a lado, porque elas conflitavam entre si. **Ficou pendente** devolver o "quebrar osso" e o "esconder no corpo" ao caminho do Salvar armadura. Ao fechá-los na caixa, eles saíram do caminho que o dono usa: a pele do peito ficou por cima depois do save dele, e esticar o peitoral era um problema que o "quebrar osso" resolveria. Ofereci ao dono em 29/11/2026; até agora ele não respondeu.
- **O que muda:** `modelagem.html`, `modelagempagina.js` (`sec-peca`, `vestirPeca`, a caixa `caixa-esqueleto`), `personagem.html` e `personagempagina.js` (o botão do topo), e a rota `peca-vestir` no `alvo-servidor.mjs`. Está no `CLAUDE.md` do editor, em "DA PEÇA À ARMADURA" e "SALVAR ARMADURA".
