# Checklist de Artes — BRMATCHED Beta 5.0 (Staging Isolado)

> **Status:** Estrutura pronta em `beta5/` — **NÃO** ativada no jogo Beta 4.0 e **NÃO** publicada no site.
> Sempre que salvar novas artes nas pastas abaixo, rode no terminal:
> ```powershell
> node beta5/validar_beta5.js
> ```
> O script valida os 4 baralhos (120 cartas), testa as regras e mostra exatamente quantas artes já estão prontas!

---

## 1. Aquiles & Pátroclo (18 PV / 6 PV — 12 artes de cartas, 30 cópias)

### Layout & Tokens
- [ ] `LAYOUT/ICONES DOS HEROIS/aquiles.png`
- [ ] `LAYOUT/ICONES DOS HEROIS/patroclo.png`
- [ ] `LAYOUT/HABILIDADES/aquiles_habilidade.png`
- [ ] `LAYOUT/VERSO DO BARALHO/aquiles_verso.png`
- [ ] `LAYOUT/MARCADORES/aquiles_marcador.png`
- [ ] `LAYOUT/MARCADORES/patroclo_marcador.png`

### Cartas (`BARALHOS/aquiles/`)
| Arquivo | Carta (PT-BR) | Tipo | Valor | Boost | Cópias | Quem |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `brothers in arms.png` | Irmãos de Armas | ATAQUE | 4 | 2 | 3× | ANY |
| `test for weakness.png` | Testar Fraquezas | ATAQUE | 1 | 3 | 3× | ANY |
| `the day of your doom.png` | O Dia da Sua Ruína | ATAQUE | 3 | 2 | 2× | PÁTROCLO |
| `battle frenzy.png` | Frenesi de Batalha | ATAQUE | 3 | 2 | 2× | PÁTROCLO |
| `achilles heel.png` | Calcanhar de Aquiles | DEFESA | 4 | 2 | 3× | AQUILES |
| `under achilles helm.png` | Sob o Elmo de Aquiles | DEFESA | 2 | 4 | 3× | AQUILES |
| `blessed by hermes.png` | Abençoado por Hermes | VERSÁTIL | 3 | 1 | 2× | ANY |
| `battle hardened.png` | Calejado pela Batalha | VERSÁTIL | 2 | 2 | 2× | ANY |
| `wily fighting.png` | Luta Astuta | VERSÁTIL | 3 | 1 | 2× | ANY |
| `skirmish.png` | Escaramuça | VERSÁTIL | 4 | 1 | 3× | ANY |
| `feint.png` | Finta | VERSÁTIL | 2 | 1 | 3× | ANY |
| `spear throw.png` | Arremesso de Lança | ESQUEMA | — | 1 | 2× | AQUILES |

---

## 2. Maria Sangrenta (16 PV, Mov 3 — 13 artes de cartas, 30 cópias)

### Layout & Tokens
- [ ] `LAYOUT/ICONES DOS HEROIS/maria sangrenta.png`
- [ ] `LAYOUT/HABILIDADES/maria_sangrenta_habilidade.png`
- [ ] `LAYOUT/VERSO DO BARALHO/maria_sangrenta_verso.png`
- [ ] `LAYOUT/MARCADORES/maria_sangrenta_marcador.png`

### Cartas (`BARALHOS/maria sangrenta/`)
| Arquivo | Carta (PT-BR) | Tipo | Valor | Boost | Cópias | Quem |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `bloody requiem.png` | Réquiem Sangrento | ATAQUE | 3 | 4 | 3× | HERO |
| `speak three times.png` | Fale Três Vezes | ATAQUE | 3 | 2 | 2× | HERO |
| `out of the mirror.png` | Saindo do Espelho | ATAQUE | 1 | 2 | 2× | HERO |
| `ghostly touch.png` | Toque Fantasmagórico | ATAQUE | 1 | 2 | 2× | HERO |
| `jump scare.png` | Susto Repentino | ATAQUE | 3 | 2 | 2× | HERO |
| `mirror image.png` | Imagem no Espelho | DEFESA | 0 | 2 | 2× | HERO |
| `infinity mirror.png` | Espelho Infinito | VERSÁTIL | 4 | 2 | 2× | HERO |
| `broken glass.png` | Vidro Estilhaçado | VERSÁTIL | 3 | 2 | 3× | HERO |
| `trick of the light.png` | Truque de Luz | VERSÁTIL | 2 | 3 | 3× | HERO |
| `evade.png` | Evasão | VERSÁTIL | 3 | 1 | 3× | HERO |
| `feint.png` | Finta | VERSÁTIL | 2 | 2 | 2× | HERO |
| `closer than she appears.png` | Mais Perto do Que Parece | ESQUEMA | — | 2 | 2× | HERO |
| `stolen memories.png` | Memórias Roubadas | ESQUEMA | — | 3 | 2× | HERO |

---

## 3. Sun Wukong & 3 Clones (17 PV / 1 PV×3 — 12 artes de cartas, 30 cópias)

### Layout & Tokens
- [ ] `LAYOUT/ICONES DOS HEROIS/sun wukong.png`
- [ ] `LAYOUT/ICONES DOS HEROIS/clone.png` *(ou `clone1.png`/`clone2.png`/`clone3.png` se quiser 3 artes distintas como as Irmãs do Drácula)*
- [ ] `LAYOUT/HABILIDADES/sun_wukong_habilidade.png`
- [ ] `LAYOUT/VERSO DO BARALHO/sun_wukong_verso.png`
- [ ] `LAYOUT/MARCADORES/sun_wukong_marcador.png`

### Cartas (`BARALHOS/sun wukong/`)
| Arquivo | Carta (PT-BR) | Tipo | Valor | Boost | Cópias | Quem |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `ox form.png` | Forma de Boi | ATAQUE | 7 | 2 | 2× | ANY |
| `taunting laughter.png` | Risada Provocadora | ATAQUE | 3 | 2 | 3× | ANY |
| `infinite strikes.png` | Golpes Infinitos | ATAQUE | 2 | 2 | 3× | ANY |
| `ruyi jingu bang.png` | Bastão Ruyi Jingu | ATAQUE | 0 | 3 | 3× | ANY |
| `tortoise form.png` | Forma de Tartaruga | DEFESA | 5 | 2 | 2× | ANY |
| `golden chain mail.png` | Cota de Malha Dourada | DEFESA | 4 | 2 | 2× | ANY |
| `bewilderment.png` | Desconcerto | DEFESA | 0 | 2 | 2× | ANY |
| `sly monkey.png` | Macaco Ardiloso | VERSÁTIL | 2 | 3 | 4× | ANY |
| `72 transformations.png` | 72 Transformações | VERSÁTIL | 2 | 2 | 3× | ANY |
| `wily fighting.png` | Luta Astuta | VERSÁTIL | 3 | 1 | 3× | ANY |
| `fiery eyes that see.png` | Olhos de Fogo Que Tudo Veem | ESQUEMA | — | 1 | 2× | ANY |
| `phoenix form.png` | Forma de Fênix | ESQUEMA | — | 1 | 1× | ANY |

---

## 4. Yennenga & 2 Arqueiras (15 PV / 2 PV×2 — 12 artes de cartas, 30 cópias)

### Layout & Tokens
- [ ] `LAYOUT/ICONES DOS HEROIS/yennenga.png`
- [ ] `LAYOUT/ICONES DOS HEROIS/arqueira.png` *(ou `arqueira1.png`/`arqueira2.png` se quiser 2 artes distintas)*
- [ ] `LAYOUT/HABILIDADES/yennenga_habilidade.png`
- [ ] `LAYOUT/VERSO DO BARALHO/yennenga_verso.png`
- [ ] `LAYOUT/MARCADORES/yennenga_marcador.png`
- [ ] `LAYOUT/MARCADORES/arqueiras_marcador.png`

### Cartas (`BARALHOS/yennenga/`)
| Arquivo | Carta (PT-BR) | Tipo | Valor | Boost | Cópias | Quem |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `rain of arrows.png` | Chuva de Flechas | ATAQUE | 3 | 3 | 3× | YENNENGA |
| `surprise volley.png` | Saraivada Surpresa | ATAQUE | 3 | 3 | 3× | ANY |
| `pin the prey.png` | Imobilizar a Presa | VERSÁTIL | 1 | 2 | 2× | ARQUEIRA |
| `shield formation.png` | Formação de Escudos | DEFESA | 3 | 3 | 2× | YENNENGA |
| `stallion charge.png` | Investida do Garanhão | VERSÁTIL | 3 | 3 | 3× | YENNENGA |
| `jaws of the beast.png` | Mandíbulas da Fera | VERSÁTIL | 3 | 3 | 3× | YENNENGA |
| `point blank.png` | À Queima-Roupa | VERSÁTIL | 2 | 2 | 3× | YENNENGA |
| `divide and conquer.png` | Dividir e Conquistar | VERSÁTIL | 2 | 1 | 2× | ANY |
| `momentous shift.png` | Mudança Decisiva | VERSÁTIL | 3 | 2 | 3× | ANY |
| `skirmish.png` | Escaramuça | VERSÁTIL | 4 | 2 | 2× | ANY |
| `master of the hunt.png` | Mestre da Caçada | ESQUEMA | — | 3 | 2× | YENNENGA |
| `one with the land.png` | Um Com a Terra | ESQUEMA | — | 2 | 2× | YENNENGA |

---

## 5. Arenas Novas

### Arena 1: Jardins Suspensos da Babilônia *(Terreno Elevado +1)*
- [ ] `LAYOUT/MAPAS/JARDINS_SUSPENSOS.png` *(tabuleiro principal 900×520)*
- [ ] `LAYOUT/MAPAS/fundo_jardins_suspensos.png` *(fundo da mesa)*
- [ ] `LAYOUT/MAPAS/handarena/jardins_suspensos_handarena.png` *(miniatura/banner de seleção)*
- [ ] Calibração final das coordenadas `(x, y)` dos 33 espaços e das setas `highGroundEdges` sobre a arte definitiva.

### Arena 2: Slot Extra (`arena_beta5_extra`)
- [ ] Definir nome, tema e mecânica do 2º mapa novo *(ex.: Mina do Rei Salomão, arena customizada ou 2º mapa bônus)*.
- [ ] `LAYOUT/MAPAS/<NOME_MAPA_2>.png`
- [ ] `LAYOUT/MAPAS/fundo_<mapa_2>.png`
- [ ] `LAYOUT/MAPAS/handarena/<mapa_2>_handarena.png`
