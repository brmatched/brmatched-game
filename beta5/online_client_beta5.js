(function (root) {
'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — EXTENSÃO DO CLIENTE MULTIPLAYER ONLINE
// Módulo UMD compatível com Electron/Browser e Node.js.
// ============================================================================

const ON = (typeof require === 'function') ? require('./online_sync_beta5.js') : (root.BRM5_ONLINE_SYNC || {});

// ----------------------------------------------------------------------------
// 1. EXTENSÃO DO lastSyncHash (evita que mudanças 5.0 sejam ignoradas pelo dedup)
// ----------------------------------------------------------------------------
function brm5BuildSyncHashPayload(exported, eventLabel = '', mergedOps = []) {
  const f1 = exported?.fighter1 || {};
  const f2 = exported?.fighter2 || {};
  return {
    ap: exported?.activePlayer || 1,
    al: exported?.actionsLeft ?? 0,
    is: exported?.interactionState || 'IDLE',
    b5Owner: exported?.b5ChoiceOwnerSeat || 0,
    b5Dmg: exported?.b5PendingDamage || 0,
    b5StolenIdx: exported?.b5StolenCardIndex ?? null,
    b5GlassDelta: exported?.b5BrokenGlassDelta ?? null,
    b5HelmSwap: exported?.b5HelmSwapChosen ?? null,
    b5Doom: exported?.b5DoomSelfDamageChosen ?? null,
    f1b5: [
      Boolean(f1.patroclusFallen),
      Number(f1.actionsTakenThisTurn || 0),
      f1.turnStartPos ?? null,
      Number(f1.clonesInReserve || 0),
      (f1.pendingBonusAttacks || []).map((b) => `${b.name}:${b.val}`)
    ],
    f2b5: [
      Boolean(f2.patroclusFallen),
      Number(f2.actionsTakenThisTurn || 0),
      f2.turnStartPos ?? null,
      Number(f2.clonesInReserve || 0),
      (f2.pendingBonusAttacks || []).map((b) => `${b.name}:${b.val}`)
    ],
    sk1: (f1.sidekicks || []).map((s) => [s.id || '', s.hp, s.pos]),
    sk2: (f2.sidekicks || []).map((s) => [s.id || '', s.hp, s.pos]),
    ev: eventLabel || '',
    ops: Array.isArray(mergedOps) ? mergedOps.length : 0
  };
}

function brm5BuildSyncHash(exported, eventLabel = '', mergedOps = []) {
  return JSON.stringify(brm5BuildSyncHashPayload(exported, eventLabel, mergedOps));
}

// ----------------------------------------------------------------------------
// 2. GERADOR DE opponentOps AUTORITATIVOS PARA CARTAS DO VOLUME 2
// ----------------------------------------------------------------------------
function brm5BuildOpponentOpsForCard(cardName, payload = {}) {
  switch (cardName) {
    case 'Fiery Eyes That See':
      // Envia carta escolhida da mão oponente ao fundo do baralho + oponente compra 1
      return [
        { type: 'putBottomDeck', index: Number(payload.chosenIndex || 0) },
        { type: 'draw', count: 1 }
      ];
    case 'Out of the Mirror':
      // Oponente descarta 1 carta aleatória no servidor (valor de BOOST retornado em lastServerRandomDiscard)
      return [{ type: 'discardRandom' }];
    case 'Pin the Prey':
      return [{ type: 'discardIndex', index: Number(payload.discardIndex || 0), alreadyInDiscard: Boolean(payload.alreadyInDiscard) }];
    case 'Stolen Memories':
      if (payload.opponentDiscards) {
        return [{ type: 'discardIndex', index: Number(payload.chosenIndex || 0), alreadyInDiscard: Boolean(payload.alreadyInDiscard) }];
      }
      return [];
    case 'Taunting Laughter':
      if (payload.defenderDiscards) {
        return [{ type: 'discardIndex', index: Number(payload.discardIndex || 0), alreadyInDiscard: Boolean(payload.alreadyInDiscard) }];
      }
      return [];
    case 'Shield Formation':
      if (payload.attackerDiscards) {
        return [{ type: 'discardIndex', index: Number(payload.discardIndex || 0), alreadyInDiscard: Boolean(payload.alreadyInDiscard) }];
      }
      return [];
    default:
      return [];
  }
}

// ----------------------------------------------------------------------------
// 3. GUARDA CONTRA POLL ATRASADO DURANTE MODAIS INTERATIVOS B5_*
// ----------------------------------------------------------------------------
function brm5ShouldDeferRemoteApply(localCtx = {}) {
  if (localCtx.combatAnimating) return true;
  if (localCtx.activeB5ChoiceModal && ON.BETA5_ONLINE_STATES[localCtx.localInteractionState]) {
    // Só adia se o jogador local for o dono do modal aberto e a revisão remota ainda não mudou de fase
    const localController = ON.brm5GetControllingSeat({
      activePlayer: localCtx.activePlayer,
      interactionState: localCtx.localInteractionState,
      b5ChoiceOwnerSeat: localCtx.b5ChoiceOwnerSeat
    });
    if (localController === localCtx.mySeat) return true;
  }
  return false;
}

// ----------------------------------------------------------------------------
// 4. HANDLER DE TIMEOUT NO CLIENTE (espelha brmOnlineHandleTurnTimeout da 4.0)
// ----------------------------------------------------------------------------
function brm5OnlineHandleTurnTimeout(gameState) {
  if (!gameState || !ON.BETA5_ONLINE_STATES[gameState.interactionState]) {
    return { handled: false };
  }
  const prevState = gameState.interactionState;
  const res = ON.brm5AutoResolveTimeout(gameState);
  return {
    handled: res.handled,
    prevState,
    nextState: gameState.interactionState,
    resolution: res.resolution,
    eventLabel: `b5-timeout:${prevState}`,
    opponentOps: [],
    toast: `⏱️ Tempo esgotado em ${prevState}: ação automática aplicada.`
  };
}

// ----------------------------------------------------------------------------
// 5. BANNERS DE TURNO NA BARRA SUPERIOR ONLINE (P1, P2 e Espectador)
// ----------------------------------------------------------------------------
const B5_BANNER_LABELS = {
  B5_BONUS_ATTACK_DEFENSE: {
    mine: '⚡ SUA VEZ: Defenda o Ataque Bônus em cadeia!',
    wait: '⚡ Aguardando adversário responder ao Ataque Bônus...',
    spec: '⚡ Ataque Bônus em cadeia — aguardando defesa'
  },
  B5_WUKONG_SUMMON_CLONE: {
    mine: '🐒 SUA VEZ: Decida se invoca um Clone (-1 PV)',
    wait: '🐒 Sun Wukong decidindo se invoca um Clone...',
    spec: '🐒 Sun Wukong avaliando invocação de Clone'
  },
  B5_YENNENGA_SPLIT_DAMAGE: {
    mine: '🏹 SUA VEZ: Divida o dano entre Yennenga e as Arqueiras',
    wait: '🏹 Yennenga distribuindo dano entre as Arqueiras...',
    spec: '🏹 Yennenga redirecionando dano na zona'
  },
  B5_ACHILLES_HELM_SWAP: {
    mine: '⚔️ SUA VEZ: Trocar Aquiles por Pátroclo na defesa?',
    wait: '⚔️ Aquiles decidindo Sob o Elmo de Aquiles...',
    spec: '⚔️ Aquiles decidindo troca com Pátroclo'
  },
  B5_ACHILLES_DOOM_CHOICE: {
    mine: '⚔️ SUA VEZ: Causar 2 dano em Pátroclo para ataque valor 5?',
    wait: '⚔️ Pátroclo escolhendo O Dia da Sua Ruína...',
    spec: '⚔️ Pátroclo decidindo sacrifício de PV'
  },
  B5_MARY_BROKEN_GLASS: {
    mine: '🪞 SUA VEZ: Ajuste Vidro Estilhaçado (−1 / 0 / +1)',
    wait: '🪞 Maria Sangrenta ajustando Vidro Estilhaçado...',
    spec: '🪞 Maria Sangrenta ajustando valor de combate'
  },
  B5_WUKONG_OPP_BOOST: {
    mine: '🐒 SUA VEZ: Deseja REFORÇAR sua carta contra a Forma?',
    wait: '🐒 Aguardando oponente decidir reforço...',
    spec: '🐒 Oponente decidindo reforço contra Forma de Wukong'
  },
  B5_WUKONG_TAUNT_CHOICE: {
    mine: '🐒 SUA VEZ: Descartar 1 carta ou ignorar sua defesa?',
    wait: '🐒 Aguardando resposta à Risada Provocadora...',
    spec: '🐒 Decisão de Risada Provocadora'
  },
  B5_YENNENGA_SHIELD_CHOICE: {
    mine: '🏹 SUA VEZ: Descartar 1 carta ou deixar reviver Arqueira?',
    wait: '🏹 Aguardando resposta à Formação de Escudos...',
    spec: '🏹 Decisão de Formação de Escudos'
  },
  B5_MARY_STOLEN_MEMORIES_PICK: {
    mine: '🪞 SUA VEZ: Escolha 1 carta da mão do oponente (Memórias Roubadas)',
    wait: '🪞 Maria Sangrenta olhando sua mão...',
    spec: '🪞 Maria Sangrenta usando Memórias Roubadas'
  },
  B5_MARY_STOLEN_MEMORIES_RESPOND: {
    mine: '🪞 SUA VEZ: Descartar a carta escolhida ou sofrer dano de BOOST?',
    wait: '🪞 Aguardando oponente responder a Memórias Roubadas...',
    spec: '🪞 Resposta a Memórias Roubadas'
  },
  B5_WUKONG_FIERY_EYES_PICK: {
    mine: '🔥 SUA VEZ: Escolha 1 carta do oponente para o fundo do baralho',
    wait: '🔥 Sun Wukong usando Olhos de Fogo Que Tudo Veem...',
    spec: '🔥 Sun Wukong inspecionando mão adversária'
  },
  B5_WUKONG_SLY_MONKEY_PLACE: {
    mine: '🐒 SUA VEZ: Escolha espaço na zona para Macaco Ardiloso',
    wait: '🐒 Sun Wukong reposicionando após Macaco Ardiloso...',
    spec: '🐒 Sun Wukong usando Macaco Ardiloso'
  },
  B5_WUKONG_72_TRANS: {
    mine: '🐒 SUA VEZ: Escolha uma Forma do descarte (72 Transformações)',
    wait: '🐒 Sun Wukong resgatando Forma do descarte...',
    spec: '🐒 Sun Wukong usando 72 Transformações'
  },
  B5_ACHILLES_BATTLE_HARDENED: {
    mine: '⚔️ SUA VEZ: Escolha 1 carta do descarte para retornar à mão',
    wait: '⚔️ Aquiles escolhendo carta em Calejado pela Batalha...',
    spec: '⚔️ Aquiles usando Calejado pela Batalha'
  },
  B5_YENNENGA_SURPRISE_VOLLEY: {
    mine: '🏹 SUA VEZ: Reviver Arqueira na zona do alvo ou ganhar +1 ação?',
    wait: '🏹 Yennenga decidindo Saraivada Surpresa...',
    spec: '🏹 Yennenga resolvendo Saraivada Surpresa'
  }
};

function brm5GetOnlineTurnBanner(gameState, mySeat) {
  const st = gameState?.interactionState;
  const labels = B5_BANNER_LABELS[st];
  if (!labels) return null;
  if (!mySeat || mySeat === 0) return { mode: 'spec', text: labels.spec };
  const ctrl = ON.brm5GetControllingSeat(gameState);
  return ctrl === mySeat ? { mode: 'mine', text: labels.mine } : { mode: 'wait', text: labels.wait };
}

const api = {
  brm5BuildSyncHashPayload,
  brm5BuildSyncHash,
  brm5BuildOpponentOpsForCard,
  brm5ShouldDeferRemoteApply,
  brm5OnlineHandleTurnTimeout,
  B5_BANNER_LABELS,
  brm5GetOnlineTurnBanner
};
root.BRM5_ONLINE_CLIENT = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
