# ⚔️ BRMATCHED — A Batalha de Mitos (Beta 4.0 • Beowulf vs Chapeuzinho Vermelho + Salas Online 24h)

**BRMATCHED** é um jogo brasileiro gratuito de **Deck-Building com Tabuleiro (Sistema DBT)** para Windows PC, com artes em estilo *graphic novel*, **12 heróis lendários**, **360 cartas oficiais em PT-BR**, **7 arenas ilustradas** (incluindo Heorot com portas táticas) e **Salas Online 24h**.

- 🌐 **Site oficial & Downloads:** https://brmatched.github.io/
- 🔒 **Privacy Policy / Política de Privacidade:** https://brmatched.github.io/privacy/
- 📦 **Releases oficiais:** https://github.com/brmatched/brmatched.github.io/releases

---

## 🎮 Conteúdo do Beta 4.0 (Beowulf vs Chapeuzinho Vermelho + Salas Online 24h)
- **12 Heróis Jogáveis:** Medusa, Rei Arthur, Alice, Sinbad, Pé-Grande, Robin Hood, Sherlock Holmes (Dr. Watson), Drácula (3 Irmãs), Homem Invisível (3 Névoas), Dr. Jekyll & Sr. Hyde, **Beowulf (com Wiglaf e pontos de Fúria)** e **Chapeuzinho Vermelho (com Caçador e mecânica da Cesta)**.
- **7 Arenas:** Marmoreal, Sarpedon, Floresta de Sherwood, Yukon, Soho, Mansão Baskerville (Passagens Secretas) e **Heorot (com 5 Portas Táticas)**.
- **Modos de Jogo:** Solo contra IA tática, 2 Jogadores no mesmo PC (com sigilo de mão) e **Salas Online 24h** com código de 6 letras e privacidade de mão.

---

## 💻 Como rodar localmente (desenvolvimento)

Requisitos: **Node.js >= 18**

```bash
npm install
npm run desktop
```

### Rodar os testes e gerar o instalador Windows (x64)

```bash
npm run verificar:beta
npm run test:beta3:rules
npm run test:beta4
node testes/teste_beta3_todas_cartas.js
npm run gerar-instalador:beta4
```

---

## 🔐 Code Signing Policy (SignPath Foundation)

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- **Build & Origin Integrity:** All official Windows installers (`.exe`) are built automatically from this public repository using **GitHub-hosted runners** (`windows-latest`) via [`.github/workflows/release-signed.yml`](.github/workflows/release-signed.yml).
- **Approval & Roles:** Code signing requests are submitted exclusively by the automated release workflow and approved by the project maintainer (`brmatched`).
- **Privacy:** BRMATCHED does not collect telemetry, personal data, or analytics, and does not transmit user files. Official offline releases run 100% locally without requiring an internet connection. Full Privacy Policy: https://brmatched.github.io/privacy/

---

## 📜 Licença

- **Código-fonte (`*.js`, `*.html`, `*.css`, `electron/*`):** licenciado sob a **GNU General Public License v3.0 (GPL-3.0)** — consulte o arquivo [`LICENSE`](LICENSE).
- **Artes, cartas, mapas e trilhas sonoras (`LAYOUT/`, `BARALHOS/`, `HABILIDADES/`, `SONS/`, `MAPAS_BETA/`):** direitos reservados ao projeto **BRMATCHED**; o uso fora da distribuição gratuita oficial do jogo requer autorização expressa do autor.
