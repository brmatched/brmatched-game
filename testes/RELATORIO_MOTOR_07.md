# BRMATCHED Beta 3.0 — Validação do motor local 07

## O que foi realmente executado

- **7792 cenários de combate** com as funções originais `executeCombatCalculation` e `finalizeCombatPhaseTwo` do `engine.js`, num ambiente Node VM com interface visual simulada.
- **7792 cenários encerraram sem exceção**; 0 exceções nessa bateria.
- **256 combinações herói/mapa**, que representam 64 pares ordenados com um herói novo, em 4 mapas.
- **38 dos 53 modelos de carta novos** apareceram em papéis de ataque ou defesa. Esquemas e diversas escolhas condicionais não foram forçados pela bateria.
- O teste verifica que o cálculo invoca a fase pós-combate e que os PV permanecem dentro dos limites. Ele **não** prova fidelidade de todos os efeitos à carta original.
- A seleção pré-combate de `Elementary` e `Deduce Strategy` foi fornecida pela instrumentação, não pelos cliques da interface.
- A camada de UI, efeitos visuais e temporizadores foi interceptada para permitir execução sem navegador.

## Regressões adicionais

- `npm run test:beta3:rules`: passou.
- `npm run test:beta3:legacy`: passou, incluindo 16 partidas no servidor antigo (quatro heróis originais).
- A tentativa de abrir a interface no Chromium permanece bloqueada por `ERR_BLOCKED_BY_ADMINISTRATOR`.

## Cartas novas sem cobertura de combate (15)

- sherlock — Administer Aid
- sherlock — Confirm Suspicion
- sherlock — Eliminate the Impossible
- sherlock — Master of Disguise
- dracula — Baptism of Blood
- dracula — Mistform
- dracula — Prey Upon
- dracula — Ravening Seduction
- invisible — Reign of Terror
- invisible — Rolling Fog
- invisible — Step Lightly
- invisible — Vanish
- jekyll — Calming Research
- jekyll — Pure Evil
- jekyll — Strange Case

## Próximo bloqueio objetivo

Para alegar partidas completas dos dez heróis no motor oficial, precisa-se executar o ciclo real de seleção de ataque/defesa, escolhas, manobras, fim de turno e condição de vitória; esta bateria exercita **somente o cálculo de combate e sua fase posterior**. Os novos heróis também não estão presentes na implementação de partidas completas do servidor legado. Sem esses passos, nenhum modelo deve receber o selo de homologação final.

## Distribuição

Este ZIP contém alterações cumulativas de desenvolvimento sobre o Beta 2.0, incluindo o novo executor reproduzível `testes/teste_beta3_motor_local_07.js`. Instale sobre uma cópia de segurança do Beta 2.0 completo, não sobre a pasta de produção.
