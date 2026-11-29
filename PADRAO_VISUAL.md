# 🎨 BRMATCHED — Padrão Visual Oficial (Modelo de Referência)

Todas as telas, janelas e modais do **BRMATCHED** devem compartilhar esta identidade visual unificada, independentemente do personagem ou arena escolhida. A folha de estilos oficial responsável por este padrão é [`brm_ui_theme_v4.css`](brm_ui_theme_v4.css).

## 1. Estrutura dos Elementos

| Elemento | Padronização Oficial | Classe CSS |
| --- | --- | --- |
| **Molduras** | Dourado metálico, bordas simétricas e cantos ornamentados | `.brm-std-window`, `.brm-win-key`, `.brm-win-crest` |
| **Fundo das janelas** | Azul-marinho escuro com textura diagonal discreta | `var(--brm-navy-1)` → `var(--brm-navy-3)` |
| **Títulos** | Fonte estilo quadrinhos (`Bangers`), dourada, inclinada e em maiúsculas | `.brm-win-title`, `.brm-section-title` |
| **Aba ativa** | Dourada iluminada com brilho superior | `.brm-std-tab.is-active` |
| **Aba inativa** | Cinza-escuro com borda prateada | `.brm-std-tab` |
| **Divisórias** | Linhas douradas simétricas (com losango central nas seções) | `.ol-gold-flare`, `.brm-diamond-divider` |
| **Botão de fechar** | Circular, vermelho brilhante, com `✕` branco e aro dourado | `.brm-win-close`, `.btn-close-modal` |

## 2. Cores Semânticas dos Botões

| Cor | Função | Classe CSS |
| --- | --- | --- |
| 🟡 **Dourado** | Confirmar e selecionar | `.brm-btn-gold` |
| 🔵 **Azul** | Continuar e avançar | `.brm-btn-cyan` |
| 🟢 **Verde** | Concluir e salvar | `.brm-btn-green` |
| 🔴 **Vermelho** | Sair e desistir | `.brm-btn-red` |
| ⚫ **Cinza** | Cancelar e voltar | `.brm-btn-steel` |

## 3. Superfícies Padronizadas

1. **Salas online** (`#online-lobby-screen`, `#online-arena-bar`, `#online-arena-chat`)
2. **Pilha de descarte** (`#discard-modal`)
3. **Visualização do baralho** (`#library-screen`)
4. **Habilidades especiais** (`#ability-modal`)
5. **Seleção de alvos** (`#v59-choice-modal`, `#maneuver-options`)
6. **Configurações** (`#settings-modal` — janela única dourada com 4 abas: Áudio, Jogabilidade, Gráficos e Arena)
7. **Janelas de confirmação** (`#local-hand-pass-overlay`, `#game-over-overlay`)
8. **Efeitos de cartas** (`#alice-size-modal`, `#prophecy-modal`, `#looking-glass-modal`, `#opponent-hand-modal`, `#inspect-hand-modal`)
9. **Tutorial e Regras** (`#brm-tutorial`, `#rules-modal`, `#combat-help-modal`)
10. **Histórico da partida** (`#battle-log-container`)

## 4. Tela de Seleção (VS Bot, 1v1 Local e Salas Online)

- **Fundo fixo:** floresta nevada (`LAYOUT/fundo_seleção4.png`).
- **Três painéis simétricos:** molduras douradas metálicas com fundo azul-marinho escuro escovado.
- **Identificação por cor:** Jogador 1 (**vermelho**), Arena (**dourado**), Adversário (**azul**).
- **Setas de navegação:** tamanho e bordas douradas padronizadas nos 3 painéis.
- **Botões de prontidão:** verdes com acabamento metálico.
- **Botões de sorteio:** azul-escuro com bordas douradas.
- **Iniciar batalha:** botão verde metálico centralizado e destacado.
- **Legendas dos atributos:** integradas dentro dos painéis dos heróis.
- **Cartas de habilidade e miniaturas de mapas originais** preservadas integralmente.

