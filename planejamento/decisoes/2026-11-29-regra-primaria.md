# O fluxo de toda tarefa vira a regra primária, e erro anotado não se repete

- **Data:** 2026-11-29 · **Commit:** T-017 · **Área:** o processo (`CLAUDE.md`)
- **Decidido:** o topo do `CLAUDE.md` ganha a **REGRA PRIMÁRIA**, que vale antes de qualquer outra. Todo pedido que muda arquivo segue, nesta ordem:
  1. o cartão no quadro antes de mexer;
  2. ler a base da área, as decisões e as memórias de feedback do assunto;
  3. usar a skill do tipo de tarefa e as ferramentas que o dono já tem;
  4. não desfazer o trabalho do dono;
  5. não afirmar o que não conferiu (o teste pesado segue com o agente forte; mas "tem um botão em X" se confere no código até onde o dono olha);
  6. registrar a decisão grande no mesmo commit;
  7. anotar o erro e a regra no conserto.

  Erro já anotado não se repete.
- **Por quê:** numa sessão sobre as armaduras (28 e 29/11/2026), o fluxo de 27/11 foi pulado. Os cartões eram abertos só no fim, já como feitos. Decisões grandes, como a camada e o caminho único da aba Armaduras, não foram registradas. A skill `peca-do-meshy` não foi aberta. Disse ao dono que havia um botão "Salvar armadura" no topo da aba, e ele não estava lá: a barra da página fica escondida dentro do Editor de Personagem. Erros já anotados se repetiram: apaguei malha da armadura do dono e escondi ferramentas dele, como o "quebrar osso" e o "esconder no corpo". O dono: "eu quero que tu marque como regra primária no claude.md pra nunca mais pular. Pq muita coisa não teria dado errado se já tivesse seguindo o planejamento e decisões, tipo o mesmo erro 2× é inadmissível a partir do momento que tu anota e aprende com eles"; e: "a questão dos testes é só pra agente forte, mas quem nem eu acho inadmissível tu falar que tem um botão aonde não tinha na primeira vez e ter que procurar o porquê".
- **Descartado:** o bloqueio duro, isto é, um hook ou portão que impede editar sem tarefa, que já tinha sido descartado em [2026-11-27-fluxo-de-toda-tarefa](2026-11-27-fluxo-de-toda-tarefa.md). Os motivos continuam valendo. A regra fica escrita, no topo, em vez de imposta por ferramenta.
- **O que muda:** a seção "REGRA PRIMÁRIA" no começo do `CLAUDE.md`. O fluxo de 27/11 continua igual; esta regra só o põe acima de tudo e acrescenta "ler antes de agir" e "erro anotado não se repete".
