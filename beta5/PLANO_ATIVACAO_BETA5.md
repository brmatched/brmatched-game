# Plano de Ativação — BRMATCHED Beta 5.0 (Go / No-Go)

> **Regra de ouro:** Nada é ativado no Beta 4.0 nem divulgado no site (`brmatched-site`) até **todas** as etapas abaixo estarem 100% concluídas e aprovadas.

## O que JÁ está pronto em `beta5/`
- [x] `dados_beta5.js`: 4 heróis do Volume 2 (120 cartas / 49 únicas) + Jardins Suspensos (33 espaços, 8 zonas, Terreno Elevado `+1`) + slot para 2º mapa.
- [x] `regras_beta5.js`: motor completo das 49 cartas únicas, Ataques Bônus em cadeia, Terreno Elevado incancelável e os 5 edge cases oficiais blindados.
- [x] `ia_beta5.js`: IA tática completa (defesa, esquemas, 3 cartas da Maria Sangrenta, kiting/Stallion/divisão da Yennenga, Clones/Sly Monkey do Sun Wukong, troca/Fúria de Aquiles).
- [x] `online_sync_beta5.js`: 16 estados novos no `getControllingSeat`, `autoResolveTimeout` (anti-travamento), operação `putBottomDeck`, mascaramento por assento e Save/Resume.
- [x] `ui_hud_beta5.css` + `ui_hud_beta5.js` + `modais_beta5.js`: paletas, badges de HUD, overlay SVG de Terreno Elevado `+1` e 6 modais padronizados.
- [x] `calibrador_mapa_beta5.html`: calibrador visual offline pronto para a arte final do(s) mapa(s).
- [x] 6 suítes de testes automatizados (`node beta5/rodar_todos_testes_beta5.js`).

## O que aguarda as artes (próxima fase)
1. [ ] Salvar as **73 artes** listadas no `CHECKLIST_ARTES_BETA5.md` nas pastas `BARALHOS/` e `LAYOUT/`.
2. [ ] Abrir `beta5/calibrador_mapa_beta5.html`, carregar `JARDINS_SUSPENSOS.png` (e o 2º mapa, se houver) e exportar as coordenadas finais para `dados_beta5.js` (`calibrated: true`).
3. [ ] Rodar `node beta5/gate_ativacao_beta5.js` e confirmar `73/73 artes` + `LIBERADO PARA ATIVAR`.
4. [ ] Plugar `beta5/` no jogo (`dados.js`, `engine.js`, `graficos.js`, `online_multiplayer.js`, `partidas.js`, `server.js`), rodar testes no Render com os **16 heróis** e gerar o instalador `BRMATCHED-Beta-5.0-Setup-Windows-x64.exe`.
5. [ ] **Somente após aprovação final:** publicar a Beta 5.0 no site (`brmatched-site`).
