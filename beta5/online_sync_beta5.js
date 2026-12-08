(function (root) {
'use strict';
// ============================================================================
// BRMATCHED — PROTOCOLO ONLINE 24H, TIMEOUT AUTO-RESOLVE & SAVE/RESUME (5.0)
// Módulo UMD Beta 5.0 compatível com Node (server.js) e Electron/Browser.
// ============================================================================

const R = (typeof require === 'function') ? require('./regras_beta5.js') : (root.BRM5_REGRAS || {});

// ----------------------------------------------------------------------------
// 1. ESTADOS INTERATIVOS NOVOS DA BETA 5.0
// ----------------------------------------------------------------------------
const BETA5_ONLINE_STATES = {
  // Defensor escolhe se defende um Ataque Bônus em cadeia
  B5_BONUS_ATTACK_DEFENSE: { owner: 'defender', masksAttackerCard: false },
  // Sun Wukong decide no início do turno se perde 1 PV para invocar Clone
  B5_WUKONG_SUMMON_CLONE: { owner: 'active', masksAttackerCard: false },
  // Yennenga divide dano sofrido entre Arqueiras na mesma zona
  B5_YENNENGA_SPLIT_DAMAGE: { owner: 'pendingChoiceOwner', masksAttackerCard: false },
  // Aquiles decide se troca de lugar com Pátroclo (Under Achilles' Helm)
  B5_ACHILLES_HELM_SWAP: { owner: 'defender', masksAttackerCard: false },
  // Pátroclo decide se sofre 2 de dano em The Day of Your Doom
  B5_ACHILLES_DOOM_CHOICE: { owner: 'active', masksAttackerCard: false },
  // Maria Sangrenta escolhe -1 / 0 / +1 em Broken Glass
  B5_MARY_BROKEN_GLASS: { owner: 'pendingChoiceOwner', masksAttackerCard: false },
  // Oponente escolhe se reforça carta contra Ox Form (defensor) ou Tortoise Form (atacante)
  B5_WUKONG_OPP_BOOST: { owner: 'pendingChoiceOwner', masksAttackerCard: false },
  // Defensor decide se descarta 1 carta contra Taunting Laughter
  B5_WUKONG_TAUNT_CHOICE: { owner: 'defender', masksAttackerCard: false },
  // Atacante decide se descarta 1 carta contra Shield Formation
  B5_YENNENGA_SHIELD_CHOICE: { owner: 'active', masksAttackerCard: false },
  // Maria Sangrenta olha mão oponente e escolhe 1 carta (Stolen Memories)
  B5_MARY_STOLEN_MEMORIES_PICK: { owner: 'active', revealOpponentHandToOwner: true },
  // Oponente decide se descarta a carta escolhida ou toma dano = BOOST
  B5_MARY_STOLEN_MEMORIES_RESPOND: { owner: 'defender', masksAttackerCard: false },
  // Sun Wukong olha mão oponente e envia 1 carta ao fundo do baralho (Fiery Eyes That See)
  B5_WUKONG_FIERY_EYES_PICK: { owner: 'active', revealOpponentHandToOwner: true },
  // Sun Wukong escolhe espaço na zona para Sly Monkey
  B5_WUKONG_SLY_MONKEY_PLACE: { owner: 'pendingChoiceOwner', masksAttackerCard: false },
  // Sun Wukong escolhe Ox/Tortoise/Phoenix do descarte (72 Transformations)
  B5_WUKONG_72_TRANS: { owner: 'pendingChoiceOwner', masksAttackerCard: false },
  // Aquiles escolhe carta do descarte (Battle Hardened)
  B5_ACHILLES_BATTLE_HARDENED: { owner: 'pendingChoiceOwner', masksAttackerCard: false },
  // Yennenga decide se revive Arqueira na zona do alvo (Surprise Volley)
  B5_YENNENGA_SURPRISE_VOLLEY: { owner: 'active', masksAttackerCard: false }
};

// ----------------------------------------------------------------------------
// 2. CONTROLE DE ASSENTO NO SERVIDOR (getControllingSeat espelhado do server.js)
// ----------------------------------------------------------------------------
function brm5GetControllingSeat(gameState) {
  if (!gameState) return 1;
  const activeSeat = gameState.activePlayer === 2 ? 2 : 1;
  const defenderSeat = activeSeat === 1 ? 2 : 1;
  const meta = BETA5_ONLINE_STATES[gameState.interactionState];
  if (!meta) return null; // Deixa o server.js tratar os estados da Beta 4.0 normalmente!

  if (meta.owner === 'active') return activeSeat;
  if (meta.owner === 'defender') return defenderSeat;
  if (meta.owner === 'pendingChoiceOwner') {
    return gameState.b5ChoiceOwnerSeat === 2 ? 2 : 1;
  }
  return activeSeat;
}

// ----------------------------------------------------------------------------
// 3. OPERAÇÃO EXTRA DE SERVIDOR: putBottomDeck (Fiery Eyes That See)
// Complementa mergeGameState() no server.js sem quebrar ops existentes!
// ----------------------------------------------------------------------------
function brm5ApplyServerOpponentOp(realOppHand, realOppDeck, op) {
  if (!op || typeof op !== 'object') return { applied: false };
  if (op.type === 'putBottomDeck' && Number.isInteger(op.index) && realOppHand[op.index]) {
    const [card] = realOppHand.splice(op.index, 1);
    // Fundo do baralho = início do array (deck.pop() compra do topo)
    realOppDeck.unshift(card);
    return { applied: true, card };
  }
  return { applied: false };
}

// ----------------------------------------------------------------------------
// 4. AUTO-RESOLVE DE TIMEOUT (ANTI-TRAVAMENTO EM SALAS ONLINE)
// Se o tempo de 90s zerar em qualquer janela da Beta 5.0, resolve com segurança.
// ----------------------------------------------------------------------------
function brm5AutoResolveTimeout(gameState) {
  if (!gameState || !BETA5_ONLINE_STATES[gameState.interactionState]) {
    return { handled: false };
  }
  const st = gameState.interactionState;
  const prevState = st;

  switch (st) {
    case 'B5_BONUS_ATTACK_DEFENSE':
      // Timeout na defesa de ataque bônus = não joga carta de defesa (resolve direto)
      gameState.b5BonusDefenseCard = null;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'NO_DEFENSE_ON_BONUS_ATTACK' };

    case 'B5_WUKONG_SUMMON_CLONE':
      // Timeout no início do turno = opta por não invocar Clone
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'SKIP_CLONE_SUMMON' };

    case 'B5_YENNENGA_SPLIT_DAMAGE': {
      // Timeout na divisão de dano = Yennenga recebe o dano restante diretamente
      const ownerKey = gameState.b5ChoiceOwnerSeat === 2 ? 'fighter2' : 'fighter1';
      const fighter = gameState[ownerKey];
      const dmg = Math.max(0, Number(gameState.b5PendingDamage || 0));
      if (fighter) fighter.hp = Math.max(0, fighter.hp - dmg);
      gameState.b5PendingDamage = 0;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: `YENNENGA_TOOK_FULL_DAMAGE:${dmg}` };
    }

    case 'B5_ACHILLES_HELM_SWAP':
      gameState.b5HelmSwapChosen = false;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'DECLINE_HELM_SWAP' };

    case 'B5_ACHILLES_DOOM_CHOICE':
      gameState.b5DoomSelfDamageChosen = false;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'DECLINE_DOOM_SELF_DMG' };

    case 'B5_MARY_BROKEN_GLASS':
      gameState.b5BrokenGlassDelta = 0;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'BROKEN_GLASS_DELTA_0' };

    case 'B5_WUKONG_OPP_BOOST':
      gameState.b5OppBoostIndex = -1;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'DECLINE_OPP_BOOST' };

    case 'B5_WUKONG_TAUNT_CHOICE':
      gameState.b5TauntDiscardIndex = -1;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'TAUNT_IGNORE_DEF_VALUE' };

    case 'B5_YENNENGA_SHIELD_CHOICE':
      gameState.b5ShieldDiscardIndex = -1;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'DECLINE_SHIELD_DISCARD' };

    case 'B5_MARY_STOLEN_MEMORIES_PICK':
      gameState.b5StolenCardIndex = 0;
      gameState.revealHandToSeat = null;
      gameState.interactionState = 'B5_MARY_STOLEN_MEMORIES_RESPOND';
      return { handled: true, prevState, resolution: 'AUTO_PICK_CARD_0' };

    case 'B5_MARY_STOLEN_MEMORIES_RESPOND':
      gameState.b5StolenOpponentDiscards = false;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'TAKE_BOOST_DAMAGE' };

    case 'B5_WUKONG_FIERY_EYES_PICK':
      gameState.b5FieryEyesIndex = 0;
      gameState.revealHandToSeat = null;
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'AUTO_BOTTOM_CARD_0' };

    case 'B5_WUKONG_SLY_MONKEY_PLACE':
    case 'B5_WUKONG_72_TRANS':
    case 'B5_ACHILLES_BATTLE_HARDENED':
    case 'B5_YENNENGA_SURPRISE_VOLLEY':
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'SKIP_OPTIONAL_CHOICE' };

    default:
      gameState.interactionState = 'IDLE';
      return { handled: true, prevState, resolution: 'FALLBACK_IDLE' };
  }
}

// ----------------------------------------------------------------------------
// 5. SERIALIZAÇÃO & HIDRATAÇÃO (ONLINE SYNC + SAVE/RESUME EM partidas.js)
// ----------------------------------------------------------------------------
function brm5SerializePlayerState(playerState) {
  if (!playerState) return null;
  return {
    heroId: playerState.heroId,
    patroclusFallen: Boolean(playerState.patroclusFallen),
    actionsTakenThisTurn: Number(playerState.actionsTakenThisTurn || 0),
    turnStartPos: playerState.turnStartPos != null ? Number(playerState.turnStartPos) : null,
    clonesInReserve: Number(playerState.clonesInReserve || 0),
    pendingBonusAttacks: Array.isArray(playerState.pendingBonusAttacks)
      ? playerState.pendingBonusAttacks.map((b) => ({ ...b }))
      : []
  };
}

function brm5HydratePlayerState(raw, heroIdFallback = null) {
  const base = R.brm5CreateHeroRuntimeState(raw?.heroId || heroIdFallback);
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    patroclusFallen: Boolean(raw.patroclusFallen),
    actionsTakenThisTurn: Math.max(0, Number(raw.actionsTakenThisTurn || 0)),
    turnStartPos: raw.turnStartPos != null ? Number(raw.turnStartPos) : null,
    clonesInReserve:
      raw.clonesInReserve != null ? Math.max(0, Math.min(3, Number(raw.clonesInReserve))) : base.clonesInReserve,
    pendingBonusAttacks: Array.isArray(raw.pendingBonusAttacks) ? raw.pendingBonusAttacks.map((b) => ({ ...b })) : []
  };
}

// ----------------------------------------------------------------------------
// 6. MASCARAMENTO DE VISÃO POR ASSENTO (SEGURANÇA ONLINE)
// ----------------------------------------------------------------------------
function brm5MaskStateForSeat(fullState, seat) {
  const copy = JSON.parse(JSON.stringify(fullState));
  const meta = BETA5_ONLINE_STATES[copy.interactionState];
  const controllingSeat = brm5GetControllingSeat(copy);
  const canRevealOppHand = Boolean(meta?.revealOpponentHandToOwner && seat === controllingSeat);

  const maskCards = (cards, label) =>
    (cards || []).map((_, idx) => ({ hidden: true, hiddenIndex: idx, name: label, type: 'HIDDEN', val: 0, boost: 0 }));

  if (seat === 0) {
    if (copy.fighter1) {
      copy.fighter1.hand = maskCards(copy.fighter1.hand, 'Carta Oculta');
      copy.fighter1.deck = maskCards(copy.fighter1.deck, 'Baralho');
    }
    if (copy.fighter2) {
      copy.fighter2.hand = maskCards(copy.fighter2.hand, 'Carta Oculta');
      copy.fighter2.deck = maskCards(copy.fighter2.deck, 'Baralho');
    }
  } else {
    const oppKey = seat === 1 ? 'fighter2' : 'fighter1';
    if (copy[oppKey]) {
      if (!canRevealOppHand) {
        copy[oppKey].hand = maskCards(copy[oppKey].hand, 'Carta Oculta');
      }
      copy[oppKey].deck = maskCards(copy[oppKey].deck, 'Baralho');
    }
  }
  return copy;
}

const api = {
  BETA5_ONLINE_STATES,
  brm5GetControllingSeat,
  brm5ApplyServerOpponentOp,
  brm5AutoResolveTimeout,
  brm5SerializePlayerState,
  brm5HydratePlayerState,
  brm5MaskStateForSeat
};
root.BRM5_ONLINE_SYNC = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
