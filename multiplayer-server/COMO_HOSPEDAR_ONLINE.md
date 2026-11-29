# BRMATCHED — Servidor Multiplayer Online (Beta 3.0)

Este servidor permite que dois jogadores criem uma sala com código curto (6 caracteres), escolham qualquer um dos **10 heróis** e **6 mapas** do Beta 3.0 e joguem entre si em tempo real com **mão privada por jogador**.

## 1. Testar localmente no seu PC (ou rede Wi-Fi / LAN)

1. Dê um duplo clique em `iniciar-servidor-online.bat` na pasta principal do jogo (ou execute `node multiplayer-server/server.js`).
2. Abra o jogo em **2 janelas** (ou em dois PCs na mesma rede Wi-Fi).
3. No menu principal, clique em **MULTIPLAYER ONLINE**.
   - No mesmo PC, use o endereço padrão: `http://localhost:8787`
   - Em outro PC da mesma rede Wi-Fi, use o IP do seu PC (ex.: `http://192.168.0.15:8787`)
4. **Jogador 1** clica em **Criar Sala** e passa o código (ex.: `K7M4P9`) para o amigo.
5. **Jogador 2** digita o código e clica em **Entrar na Sala**.
6. Ambos escolhem seu herói, clicam em **PRONTO** e o criador clica em **INICIAR PARTIDA**!

## 2. Colocar Online Grátis na Internet (Render.com)

Para jogar com amigos de qualquer lugar do Brasil sem precisar abrir portas no roteador:

1. Suba a pasta `multiplayer-server` para um repositório no GitHub.
2. Acesse [render.com](https://render.com), clique em **New → Web Service** e conecte o repositório.
3. Configurações:
   - **Root Directory:** `multiplayer-server` (se subir o projeto inteiro) ou vazio (se subir só esta pasta)
   - **Build Command:** *(deixe vazio — 0 dependências!)*
   - **Start Command:** `node server.js`
   - **Environment Variable:** `SERVE_STATIC=false`
   - **Instance Type:** `Free`
4. Clique em **Create Web Service**. Em ~1 minuto o Render gera uma URL fixa como:
   `https://brmatched-online.onrender.com`
5. Cole essa URL no campo **Servidor Online** dentro do jogo (ela fica salva automaticamente!) ou defina como URL padrão em `online_multiplayer.js` (`DEFAULT_ONLINE_SERVER`).
