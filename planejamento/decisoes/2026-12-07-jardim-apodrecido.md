> Substituída em parte por [2026-12-08-o-mundo-segue-a-planta.md](2026-12-08-o-mundo-segue-a-planta.md): o jardim se mudou para o sul da masmorra (o resto vale).

# A Mycohydra se muda para o Jardim Apodrecido, uma região nova a leste das WindHills

- **Data:** 2026-12-07 · **Commit:** T-038 · **Área:** `mapa-e-cenario` (e `ceu-capim-e-chao`)
- **Decidido:**
  - a casa da Mycohydra é uma região NOVA, o Jardim Apodrecido, a leste das WindHills: o mapa passou de 109 para 134 colunas, com a passagem nas linhas 13–15;
  - a hidra muda das ruínas do platô para a clareira do jardim (x 744, z 66). Ganha uma fogueira na entrada (`jardim`); a das ruínas fica;
  - as peças do jardim (árvores podres com frutas, flores gigantes murchas, folhas, frutas caídas, pedras com musgo) são DESENHADAS EM CÓDIGO (`ferramentas/cenarios/jardim-pecas.mjs`), no jeito da moita de capim;
  - o jardim tem clima próprio (névoa e céu amarelo-esverdeados, neblina baixa), água turva (o riacho e as poças) e chão de lama. Para isso nasceu a ZONA do `mapa.json` (`zonas`, `pesoDaZona`), que vale para outra região com clima próprio.
- **Por quê:** o pedido do dono: "monta uma area similar a esta imagem, um jardim 'apodrecido' onde vai ficar o mushroom hydra". Entre as opções que eu dei, ele escolheu "Área nova a leste", "Desenhadas em código (Recomendado)" e, para o clima, as três: "Névoa e céu amarelo-esverdeado", "Riacho de água parada" e "Chão de lama". O motivo de preferir a área nova não ficou registrado.
- **Descartado:**
  - **Transformar as ruínas do platô no jardim**, com a hidra, a fogueira e o save no mesmo lugar. Era a opção que eu tinha recomendado.
  - **Gerar as peças na Meshy** (~15 créditos por peça, 4 a 6 peças).
  - **Usar só as peças que já existiam** (as `lp-` e as `gi-` escurecidas), o que menos lembraria a imagem.
- **O que muda:** a região, as peças e as regras estão na base `mapa-e-cenario`, em "O Jardim Apodrecido"; as zonas de clima, na `ceu-capim-e-chao`. No código: `js/jardim.js`, `pesoDaZona` (`js/mapa-logico.js`), `JEITOS` (`js/agua.js`), `lamaEm` (`js/campo.js`), `CHEFES.mycohydra` (`js/inimigos/nascimentos.js`) e a fogueira `jardim` (`FOGUEIRAS_DO_MAPA`).
