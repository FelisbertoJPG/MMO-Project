# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## REGRA PRIMÁRIA — vale antes de qualquer outra, e nunca se pula (29/11/2026)

O dono: "marca como regra primária… pra nunca mais pular. Muita coisa não teria dado errado se já tivesse seguindo o planejamento e decisões; o mesmo erro 2× é inadmissível a partir do momento que tu anota e aprende com eles." **Todo pedido que muda arquivo, sem exceção, nesta ordem:**
1. **O cartão no quadro ANTES de mexer** (`quadro/tarefas.json`, etapa `fazendo`); `feito` só no fim (o fluxo abaixo).
2. **Ler antes de agir:** o trecho da base da área (`memory_claude/<área>.md`) que o pedido toca, `planejamento/decisoes/` (`grep -ri <assunto>`: o que já foi decidido e o que foi descartado) e as memórias de feedback do assunto. **Erro já anotado não se repete:** se a anotação diz "não faça X", X não se faz.
3. **A skill do tipo de tarefa** (`.claude/skills/`), se houver, e **as ferramentas que o dono já tem** antes de inventar outra. Esconder, tirar ou trocar uma ferramenta dele só perguntando.
4. **O trabalho do dono não se desfaz** (malha, edição, arquivo, ferramenta): conserta-se só o pedido, do jeito menos destrutivo; apagar ou trocar algo dele, só perguntando antes.
5. **Não afirmar o que não conferiu.** Os testes pesados (o jogo rodando, o Chrome, o `npm test`) são do agente forte. Mas antes de dizer ao dono "tem um botão em X", "aparece em Y" ou "funciona assim", confira no código o caminho até onde ELE vai olhar: a página que ele usa (o Editor de Personagem embute as abas), o CSS que esconde, a classe do modo. O que não foi conferido se diz como "não conferido". O dono: "inadmissível tu falar que tem um botão aonde não tinha na primeira vez e ter que procurar o porquê".
6. **Decisão grande → `planejamento/decisoes/`**, no mesmo commit (skill `registrar-decisao`). O commit leva o `(T-NNN)`.
7. **Errou:** o porquê e a regra vão para a base da área ou para a memória de feedback, no mesmo commit do conserto. Tarefa trabalhosa que se repete: proponha a skill.

Só ficam de fora a pergunta que se responde sem mexer em arquivo e o "commita isso aí" do dono (o atalho do fluxo).

**Este arquivo é o ÍNDICE.** O detalhe de cada parte do jogo mora na **BASE DE CONHECIMENTO** da área, `memory_claude/<agente>.md` (a única cópia; tabela no fim). Cada área tem dois agentes que a usam: o **LEVE** (`/agent_<x>`: lê só o trecho da base que o pedido toca, faz direto, confere só a sintaxe — barato) e o **FORTE** (`/agent_<x>_forte`: lê a base inteira, investiga e valida de verdade, com o jogo rodando, fotos e medidas — caro). Aqui só entram regra curta que vale para o projeto todo e a linha do índice — este arquivo tem de ficar bem abaixo de 40 mil caracteres.

**Quando o pedido se enquadrar numa área, sugira o agente dela e PERGUNTE (AskUserQuestion), antes de começar, como o usuário prefere seguir:**
1. **Ler a base de conhecimento** — você lê em `memory_claude/<agente>.md` só os trechos ligados ao pedido e faz aqui mesmo;
2. **Chamar o agente leve** direto (você mesmo, ferramenta Agent, subagent_type `<agente>`) — rápido e econômico, sem testes pesados;
3. **Chamar o agente forte** (subagent_type `<agente>-forte`) — para mudança grande ou delicada, ou bug difícil.

Marque como recomendada a que cabe (dúvida ou ajuste pequeno → ler a base; tarefa pontual → leve; grande/delicada → forte). Não pergunte se é AJUSTE PEQUENO OU PONTUAL (aí faça direto lendo a base — regra do dono, 18/10/2026; só pergunte em tarefa grande ou delicada), se o pedido já veio por um `/agent_…`, se o usuário já disse nesta conversa como prefere, ou se é pergunta que se responde sem mexer em código. Documentação nova vai na base da área (área nova = a base + os dois agentes + os dois comandos em `.claude/commands/` + linha na tabela).

**GASTO PROPORCIONAL AO PEDIDO** (regra do dono, 20/10/2026 — um batom custou ~300 mil tokens e 20 min de agente forte, e o rosto, que era a queixa principal, ficou para depois):
- **Pedido com várias partes: entregue TODAS.** Não adie a parte principal (a queixa que abriu o pedido) para "depois" nem recomende fatiar; só divida se o dono pedir.
- **O forte é exceção**, não a recomendação padrão: só para o que mexe em save/rede/malha de muita gente ou bug que o leve não achou. Coisa visual pontual (uma cor, uma peça, um desenho, uma régua) = ler a base e fazer, ou o leve.
- **Todo agente vai com TETO no prompt**: o que entregar, e a validação MÍNIMA — uma prancha de fotos do caso pedido (não todas as raças × cores × elmos × distâncias), sem medir o que não mudou. Teste a mais só se o dono pedir.
- **No fim, diga o custo** (tokens e tempo do agente). Se passou de ~100 mil tokens numa tarefa pequena, diga por quê.

**O FLUXO DE TODA TAREFA** (o padrão do vídeo do devleor, adotado em 27/11/2026; o estudo está em `planejamento/estudos/devleor-godot-ia-notas.md`, fora do git):
- **O quadro**: `quadro/tarefas.json`, que se vê em `localhost:5173/quadro/index.html` (e no Pages, em `/quadro/`). Todo pedido que muda arquivo do projeto ganha um cartão. Pergunta sem código não ganha. O cartão tem `id` (`T-NNN`, do `proximo`, que você sobe), `titulo`, `pedido` (a fala do dono), `area`, `quem` (sessão, leve, forte ou revisor), `etapa`, `aberta`/`fechada` (AAAA-MM-DD), `notas` e `atalho`. Quem chama um agente abre o cartão e passa o `T-NNN` no prompt.
- **As etapas**: `a-fazer` → `fazendo` → `revisar` → `testar` → `feito`. O leve e a sessão marcam só o começo e o fim. O forte passa por `revisar` (relê o próprio diff contra as regras daqui) e por `testar` (o `npm test` do que ele cobre e o jogo). Os testes ficam com o forte: o leve só confere a sintaxe. O commit leva `(T-NNN)`.
- **"Commita isso aí"** (ou "sobe isso"), dito pelo dono: commit e push **na hora**, pulando as etapas que faltam. O cartão vai para `feito` com `"atalho": true`.
- **Revisor separado só quando o dono pedir** (`/revisar`): o agente `revisor` não escreveu o código, lê só o diff e a base da área, aponta e nunca edita.
- **Decisão grande** (um sistema sai ou volta, arquitetura nova, um "não vamos fazer X") vira um arquivo em `planejamento/decisoes/` no mesmo commit (skill `registrar-decisao`). Antes de propor algo grande, procure lá o que já foi descartado.
- **Skills por tipo de tarefa** (`.claude/skills/`: `publicar-versao`, `peca-do-meshy`, `estudar-video`, `registrar-decisao`). Use a que couber. Tarefa que deu trabalho e vai se repetir: no fim, proponha ao dono "anotar o que aprendi numa skill".

## Projeto

"Lubelion Online - MMO Project" (antes "Masmorra do Carrasco"; o código, o servidor e o Supabase seguem com "masmorra" nos nomes — não renomear, é protocolo e banco) — um RPG de ação souls-like em Three.js puro (navegador, módulos ES). Sem build, sem linter; os únicos testes são os do servidor de mundo (`npm test`). Three.js e os addons estão em `vendor/` (import map no `index.html`). O JOGO não tem dependência npm; o SERVIDOR tem uma, o `three` na MESMA versão do `vendor/` (roda a lógica dos inimigos; o `npm test` confere que é o mesmo arquivo — subiu o vendor, `npm install --save-exact three@<versão>`). **Todo texto do jogo, da interface e dos comentários é em português do Brasil.**

```bash
npm install          # uma vez (e quando o package-lock mudar): o three do servidor
npm start            # node server.js → http://localhost:5173 (PORT muda)
npm test             # node testes/mundo.test.mjs — o servidor de mundo, por HTTP
masmorra.exe         # sobe o servidor e abre o jogo em janela de app (launcher/)
dotnet publish launcher -c Release -o .    # recompila o masmorra.exe (.NET 8)
```

Nada a compilar: editou, recarregue a página. `window.game` é o `Game` no console (`game.player.pos`, `game.inventory.add('greatsword', 1)`).

## Regras que valem sempre

**Servidor, hospedagem e publicação** (→ base `servidor-e-publicacao`)
- O estático é LISTA BRANCA (`FRENTE` no `server.js`): pasta nova que a página carregue entra nela; `saves/` e `mundo/` ficam fora.
- O jogo roda no GitHub Pages (só arquivos): **rota nova do `server.js` precisa de um plano para o Pages**, e **caminho de arquivo tem de bater maiúscula/minúscula**. Publicar = `git push`.
- **Mudou o que VIAJA pela rede (protocolo, `MUNDO`)? Suba a `versao` de `assets/versao.json`** — ela recarrega todos em até 1 min.
- Rota nova que confie em `soDaqui` precisa da trava do `HOSPEDAR=1`.
- Servidor no Render: disco apagado a cada reinício; personagem na nuvem. **Falhar em LER o personagem nunca vira "personagem novo".** `personagem_valido()` (SQL) = `saveTorto()`: mudou um, mude o outro.
- **Testar sem estragar o save**: `game.salvar = () => {}` e `game.progresso = null; game.start()` antes de mexer; desligue o cache do Chrome de teste; mundo online com `MUNDO_DIR` temporário.

**Código do jogo** (→ base `nucleo-do-jogo`)
- Atraso em jogo é `game.after(sec, fn)`, nunca `setTimeout`.
- `.glb` novo só carrega se estiver em `PROPS` (`assets.js`); peça nova de pacote passa antes pelo `ferramentas/enxugar-glb.mjs`.
- Retimou um golpe (`ATTACKS`, em `js/ataques.js`)? Ajuste a janela `hit`.
- **As armaduras vêm de ARQUIVO** (`assets/modelos/traje-*.json`): mudar o `gear.js` não muda nada; edite no Editor de modelo. Os OSSOS dos 4 esqueletos inimigos não: são a malha da Meshy (`assets/inimigos/esqueleto.json`, `ferramentas/esqueleto-inimigo/montar.mjs`), no lugar dos blocos `bone`/`socket`/`olho` do traje (base `corpo-e-animacao`).
- `js/blocos.js` é CÓPIA gerada do editor — não edite aqui.
- Árvore de habilidades (tecla K): a página dos Caminhos é desenhada no Editor de Árvore (`planejamento/arvores/resumo-3-comecos.json`) e entra no jogo por `node ferramentas/habilidades/gerar-catalogo.mjs`; o que cada card FAZ mora em `js/caminhos.js`, pelo id `caminho.<nome sem acento>` (o id nasce do nome e fica: renomear o card não muda nada). Com o editor ligado, o jogo LOCAL muda ao vivo (`js/ao-vivo.js`). O golpe, o vigor, o rolamento (e o dash) e o movimento do jogador vêm de `assets/balanco.json` (o painel Balanceamento do editor), não de número no código (→ base `interface-e-celular`, `combate-e-itens`).
- Altura no mundo é RELATIVA ao chão: `X.clone().setY(X.y + h)`, nunca `setY(h)` (terraço, relevo).
- Medida de tela em JS: `tela.w`/`tela.h` (nunca `innerWidth`); em CSS, `var(--vw)` (→ base `interface-e-celular`).
- Teclas em `input`/`textarea` são ignoradas pelo `Input`.

**Rede, modos e save** (→ base `rede-e-mmo`, `nucleo-do-jogo`; o que vira regra do servidor → `migracao-servidor`)
- **A IA nunca lê `game.player`** (usa `alvo` / `game.alvoPara`); golpe do jogador passa SEMPRE por `game.golpear`.
- **O servidor do Mundo online confere o passo e o golpe pelos números do JOGO** (`regras-do-mundo.mjs`; a PAREDE no passo, pelo mapa lógico — `mapa-do-servidor.mjs`): conta nova de dano, velocidade, VIGOR ou ritmo do golpe no `player.js` vai também para lá (os números divididos ficam na `ficha.js`: `GOLPE_FORTE`, `BUFF_DANO`, `FOLEGO_DA_COMIDA`…; a tabela dos golpes em `js/ataques.js`), senão o jogador honesto é cortado.
- Diferença entre Jornada e Mundo online é `game.regras.<nome>` (`js/modo.js`), não `if (game.modo === 'mmo')`.
- Ganchos de `game.sessao` são chamados com `?.`: método novo num modo não pode quebrar o outro.
- Inimigo novo com estado próprio precisa do seu `retomar` (troca de simulador).
- **Inimigo = CÉREBRO + CORPO**: a regra (decidir, dano, estado, caminho) mora no cérebro (`js/inimigos/`: a base em `cerebro.js` e o COMPORTAMENTO da ficha — `humanoide.js`, `quadrupede.js`, `dragao.js`; `criar.js` escolhe —, sem desenho: o servidor vai rodá-lo); o desenho no corpo (`Enemy` em `enemies.js`, `Animal` em `animais.js`, `Dragao` em `js/dragao.js`). Bicho novo = ficha em `tipos.js` + `node ferramentas/inimigos/medir-clipes.mjs` (as animações dele: o `npm test` acusa). Efeito ou som novo = um evento do cérebro (`emitir`) e a resposta em `aoEvento`; nunca `game.effects`/`sfx`/`model` no cérebro. Animação = `tocar`/`posar`. Se aparece é `visivel` (o corpo segue). Os tipos e os nascimentos são dados em `js/inimigos/`. **Inimigo diferente = FICHA + TRAÇOS** (`js/inimigos/tracos.js`: `chefe`, `arena`, `fases`, `perseguir`, `firme`, `invocar`, `morte`, `lacaio`), não classe nova: o Carrasco é só a ficha `carrasco` em `tipos.js`. Mecânica nova que outro inimigo possa usar = um traço novo. Chefe que acorda pela zona dele (o dragão, a Mycohydra) = `Game.chefesDoMapa`; chefe feito de um .glb pronto (Meshy) = `ferramentas/chefe-de-arquivo/rigar.mjs` → `CHEFES_DE_ARQUIVO` (base `nucleo-do-jogo`).
- Tudo que chega da rede passa por `limparInstantaneo`/`protocolo.js`; dado torto é descartado.
- Estado novo que deva sobreviver ao fechar: `coletar`/`aplicarProgresso`. Regras mudaram a ponto de o progresso antigo não servir: suba `FICHA`. Mapa mudou movendo coisas: suba `MAPA_REV`. Reordenar `doors`/`chests`/`torches` embaralha saves.
- **A ORDEM das listas é o número no save**: cores de cabelo, raças, penteados, barbas, sobrancelhas, batons — item novo entra no FIM.

**Mapa e decoração** (→ base `mapa-e-cenario`)
- **"Área N", "ligação LN", "marca X" na fala do dono = o MAPA CONCEITUAL** (`quadro/mapa.html`, que ele edita; os dados em `quadro/mapa-conceito.json`, em [linha, coluna] do mapa): leia o arquivo antes de responder ou de estruturar o mundo. As áreas e os números são dele: não renumere sem ele pedir. "Área N" sem dizer a planta = o MAPA ATUAL (o de cima do arquivo); "na planta X" = `plantas[]` do mesmo arquivo (ideias de mundo, cada uma com os seus números; mudar uma planta não muda o jogo). **Mudou o mundo (o chão do `assets/mapa.json`: área nova, passagem, uma planejada que ficou pronta)? O mapa conceitual vai JUNTO, no mesmo commit** (o dono, 08/12/2026): `node ferramentas/mapa-conceito/conferir.mjs` tem de dizer "batem" — chão novo ganha área (`existe`) ou entra no contorno de uma, a planejada construída vira `existe` com o contorno no chão, passagem nova vira ligação. O desenho de baixo da página (chão, árvores, fogueiras, chefes) se refaz sozinho.
- Decoração é DADO (`assets/decor.json`, gravado pelo editor de cenas). Ferramenta que escreva nele: nada de campo que o editor não conheça e nada de `y` para "pousar".
- **Colisão é do MAPA LÓGICO** (`js/mapa-logico.js`: grade, chão, colisões, caminho; o `World` é um `MapaLogico` que desenha): colisão nova entra em `montarColisoes`, nunca no desenho — o servidor monta as mesmas. O relevo íngreme (> 1,4 m por m) barra sozinho: o paredão (`montarParedoes`). Peça nova no `PROPS` → `node ferramentas/mapa-logico/medir-pecas.mjs` (o `npm test` acusa).
- Spawns de bichos ficam no FIM de `spawnEnemies` (não mexer nos `netId`).
- Tag de lugar nova = entrada em `aplicarMarcos`.
- Peça solta que tenha de aparecer de longe: raio > 20 m ou fora da lista do `LOD.soltas`.

**Personagem** (→ base `aparencia-e-racas`)
- Raça é sempre `racaDe(a.raca, a.sexo)`, nunca `Assets.racas[n]`.
- Coisa que encoste no corpo (brinco, chifre, cicatriz) prende-se pelo ÍMÃ (`js/ima.js`), não por conta paralela às réguas. Régua nova que mexa no rosto entra em `rostoDaRaca`.
- Antes de acrescentar uma parte do corpo, confira se o modelo já não a tem.
- **Armadura de MALHA PRONTA (Meshy) num corpo de arquivo** = a aba **Armaduras** do Editor de Personagem (colar no corpo, ajustar e **Salvar armadura**, no topo — o caminho do dono) ou, sozinha, `ferramentas/armadura-de-arquivo/vestir.mjs <config>` → `assets/armaduras-de-arquivo/<id>.json` + `lista.json` (a última de um corpo + lugar + conjunto vale); o item `arm<conjunto>_<lugar>` a veste. Guardada na pose T, com os pesos da pele, no corpo do ARQUIVO — sem as partes da aba Modelo, que o jogo põe por cima dela (`desfazerPartes`, `js/partes.js`; gravada como a tela a mostra, a da Modelo 4 descia para a barriga) (base `corpo-e-animacao`). **Todo caminho de gravar armadura** (`vestir.mjs`, `gravar.mjs`, `da-colagem.mjs`) esconde a pele debaixo dela e a grava na **camada 1** (desenhada na frente da pele onde encostam); regra nova de armadura entra nos três. Na peça que o dono montou, nenhum triângulo sai sem ele pedir.
- Junta do esqueleto fora do lugar = a aba ESQUELETO do Editor de Personagem → `assets/esqueletos.json` (só a junta muda; a malha e os pesos ficam), nunca o `.json` do corpo nem número no código (base `corpo-e-animacao`).
- O MASCULINO da Humana é o MASCULINO JOVEM (08/11/2026: o corpo de arquivo `masculino3`, o corpo + o busto unidos, `MASCULINO_DE_ARQUIVO` = 7 no raca.js; edições em `humano:arquivo7`; cabelos de molde). O de antes, o `masculino1` (edições em `humano:arquivo5`), é o "Masculino Adulto": o dígito 5 do sexo (`MASCULINO_ADULTO`). A linha Sexo do painel anda por `sexosDoPainel` (dígito, nome), não pelo lugar no `sexosDe`. O `guerreiro.glb` SAIU (26/11/2026): dele só ficou o ESQUELETO, `assets/corpos/esqueleto.glb` (54 ossos + a paleta de cores; os dois corpos do online saem idênticos); as armaduras dele (`A1_`/`A2_`/`A3_`, as cascas pintadas, o couro moldado) ficaram sem visual até haver armaduras feitas nos corpos novos; a Orc e o Elfo saíram do jogo — raça sem corpo próprio vira Humano do mesmo sexo (`racaQueExiste`, raca.js). Os recortes ficam em `ferramentas/corpo-de-arquivo/<nome>.json` (refazer = rodar o importar.mjs). ESPELHAR um corpo de arquivo = `ferramentas/corpo-de-arquivo/simetria.mjs` (mede o plano do rosto e endireita a cabeça antes: o Meshy a faz girada, e espelhar no plano do corpo dá dois narizes), nunca à mão; conferir o nariz DE PERTO.
- O FEMININO da Humana é a MODELO 4 (o corpo de arquivo `feminino4-lisa`, `femininaDeArquivo` no raca.js): o dígito do sexo não mudou; as edições dela ficam em `humano:arquivo3`. A feminina antiga (`humano:feminino`, `chaveDoCorpo(…, 1, true)`) segue só para o rosto que a Feminino 2 transplanta; a Orc feminina não mudou.
- **A "Feminino 2" e o "Masculino Adulto" saíram do jogo (24/11/2026, eram de teste)**: estão em `CORPOS_DO_EDITOR` (assets.js), só o Editor de Personagem os carrega; quem tinha um deles joga com o corpo padrão do mesmo sexo (`sexoQueExiste`, raca.js — também vale para qualquer corpo que o jogo não tenha). O cabelo pronto (`malha`) acha o corpo por `NUMERO_DOS_CORPOS`, não pelo lugar na lista do jogo.
- O 3º corpo (sexo 2, a "Feminino 2") é um CORPO DE ARQUIVO (`js/corpo-arquivo.js`, `assets/corpos/`): gerado pelo `ferramentas/corpo-de-arquivo/importar.mjs` (usa o Blender) — mude o recorte e rode de novo, não edite o `.json`. Os dados dele (rótulo, cores, proporções) ficam no arquivo do corpo, não no `racas.json`. Ele é CARECA: o cabelo do modelo é o penteado "Coques (do modelo)" (forma `malha`, réguas na aba Cabelo); na aba Modelo, a ferramenta "cabelo ⇄ pele" marca os triângulos errados (`ferramentas/corpo-de-arquivo/<nome>-marcas.json`) e "refazer o corpo" roda a importação. A boca e os olhos dela são os da MODELO 1, transplantados na fusão (`transplantarRosto`, com as edições dela; buracos no arquivo, `rosto`). A aba Modelo do editor o edita (sexo "Feminino 2", chave `humano:arquivo`; a ferramenta "olho + pele ◎" move os olhos): a malha dele vai na forma verdadeira e o esqueleto troca os inversos de ligação (`inversosDoArquivo`) — nada de gravar a malha "compensada".
- Corpo FEMININO (com busto): a pele do tronco/braços/pernas é refeita em anéis por cima das peças (`js/retopologia.js`, no fim do `geometriaFundida`), menos com a aba Modelo aberta editando as PEÇAS; editando a pele nova, as edições vão na camada `nova` do corpo (só campos de forma). `CorpoGuerreiro.pele` força a versão de um boneco (a comparação do editor). Peça de pele nova do guerreiro = entra em `TROCADAS`. A malha nova tem de fechar: `userData.peleNova.abertos` = só as bocas (44), `dobrados` 0 (base `corpo-e-animacao`).
- Penteado que está em `assets/penteados.json` (a aba Cabelo do editor grava lá) vale NO LUGAR do do código: mexa no arquivo, não no `PENTEADOS`. Forma nova do cabelo = função em `FORMAS` + lista em `MEDIDAS`. "Deixei recados no cabelo" = ler `referencias/recados-cabelo.json` do editor (base `aparencia-e-racas`). "Deixei marcas nos triângulos" = ler `referencias/marcas-triangulos.json` do editor (a ferramenta "marcar △" da aba Modelo: cada triângulo em `de`/`em`, como no `modelagem.json`, e uma foto).

**Desempenho** (→ base `desempenho-do-jogo`)
- Nunca ler pixels da placa no meio do jogo (`readPixels`) nem criar/descartar material a cada vez.
- Luz: nunca ligar/desligar `visible` fora de `World.distribuirLuzes` (recompila tudo).
- Material ou luz que só aparece no meio do jogo: desenhe-a uma vez no `Game.preaquecer` — e NÃO descarte (`dispose`) o material do aquecimento logo depois: o three.js apaga o programa junto e ele compila de novo no jogo (ver `aquecerEsculpidos`).
- `InstancedMesh` novo: geometria só dele. Malha animada: uma por personagem e um `Skeleton` por personagem. Objeto parado: `matrixAutoUpdate = false`. `frustumCulled = false` só com motivo.
- A IMAGEM das texturas é dividida entre peças: nada de desenhar por cima de `map.image`.
- Fase nova no laço = um `M?.fase('nome')`; mudou a configuração de algo que pesa → ponha o teste dele no diagnóstico do monitor. O monitor não pode gerar lixo por quadro.
- "Como esse aparelho roda?" → rode `node ferramentas/desempenho/ler.mjs` antes de pedir relatório a alguém.

## As áreas: os agentes (`.claude/agents/`) e a base (`memory_claude/`)

| Leve | Forte | Agente = base `memory_claude/<agente>.md` | Área |
|---|---|---|---|
| `/agent_servidor` | `/agent_servidor_forte` | `servidor-e-publicacao` | `server.js`, launcher, lista branca, Pages × Render × Supabase (`hospedagem.js`), `versao.json`, `HOSPEDAR`, publicar, testar pela automação |
| `/agent_nucleo` | `/agent_nucleo_forte` | `nucleo-do-jogo` | `Game` e o laço, assets e `PROPS`, `CharacterModel`/trajes, `ATTACKS`, `World` (MAP, células, `SPECIAL_EDGES`), entidades, itens/inventário, o save (`save.js`, marcos, `MAPA_REV`) |
| `/agent_mapa` | `/agent_mapa_forte` | `mapa-e-cenario` | floresta, mata, acampamento, WindHills, relevo, `decor.json` e o decorador, vegetação `gi-`/`lp-`, água e lagoas, animais, o terraço e o dragão |
| `/agent_ceu` | `/agent_ceu_forte` | `ceu-capim-e-chao` | ciclo do dia, céu (`ceu.js`: sol, lua, nuvens, reflexo, clarão), luz, o tapete de capim, a cor do chão, caminhos, categorias das peças |
| `/agent_corpo` | `/agent_corpo_forte` | `corpo-e-animacao` | o esqueleto do jogador (`assets/corpos/esqueleto.glb`; o `guerreiro.glb` saiu), retarget, malha fundida, dedos, clipes do Mixamo, guarda, duas mãos (IK), empunhadura, personagens esculpidos de fotos (`ferramentas/contorno`, `esculpido.js`), corpo de arquivo (modelo pronto → `ferramentas/corpo-de-arquivo`) |
| `/agent_aparencia` | `/agent_aparencia_forte` | `aparencia-e-racas` | painel de Aparência, raças e corpo feminino, o 3º corpo (corpo de arquivo), raça esculpida, proporções, busto, rosto, presas, orelhas, penteados, barbas, sobrancelhas, boca e batom, ímã, modelagem, pintura, piscada |
| `/agent_combate` | `/agent_combate_forte` | `combate-e-itens` | escudo e postura, fratura, esqueleto desmontado, item caído e raridade, expositores, quebráveis, comida e receitas, a ficha (atributos, armaduras, peso, `FICHA`) |
| `/agent_migracao` | `/agent_migracao_forte` | `migracao-servidor` | a MIGRAÇÃO PARA O SERVIDOR (o caminho 2 contra trapaça): o que o jogador pode manipular vira regra do servidor — `regras-do-mundo.mjs` (passo, parede, golpe, vigor, ritmo), o mapa lógico (`mapa-logico.js`, `mapa-do-servidor.mjs`), as criaturas em camadas (`js/inimigos/`: base, comportamentos, traços, fichas), as tabelas medidas dos `.glb`, os projéteis, o simulador no servidor, a vida do jogador, o save no Supabase e os itens como ficha + efeitos; a receita em camadas e a validação (foto de antes/depois, Node, honesto × trapaceiro) |
| `/agent_rede` | `/agent_rede_forte` | `rede-e-mmo` | `js/rede/`, protocolo, sala, duelo, co-op, o Mundo online (`servidor-mundo.mjs`, simulador, `game.sessao`), chat global, chat de voz |
| `/agent_interface` | `/agent_interface_forte` | `interface-e-celular` | tela de entrada, HUD, menu de pausa em telas, o mapa do mundo (tecla M), coordenadas, câmeras (primeira pessoa, isométrica, véu), toque, tela deitada, carregamento no celular |
| `/agent_desempenho` | `/agent_desempenho_forte` | `desempenho-do-jogo` | qualidades gráficas, luzes, LOD, sombras, resolução automática, máquina fraca e celular, o monitor (F3), perfil de CPU, telemetria |
| — | `/agent_otimizador` | `otimizador-de-desempenho` (do usuário) | lentidão NOVA a investigar medindo: o método (medir, achar o gargalo, uma mudança por vez, provar) com o kit — monitor portátil e perfil de CPU (`--freio`). Ajuste ou dúvida sobre o que já foi feito aqui = `/agent_desempenho` |
| `/agent_rapido` | — | `executor-rapido` (do usuário) | qualquer área, com pressa: faz direto, sem a fase longa de testes |
| `/revisar` | — | `revisor` (sem base própria: lê a da área do que mudou) | só quando o dono pede: lê o diff com olhos de fora, aponta bugs e regras quebradas, nunca edita |

O otimizador e o rápido ficam em `~/.claude/` (valem em todos os projetos); a fonte do otimizador e do comando dele é `ferramentas/agente-desempenho/` (mudou lá → `node ferramentas/agente-desempenho/instalar.mjs --usuario`).
