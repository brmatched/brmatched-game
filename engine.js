// ====================================================
// MOTOR PRINCIPAL DO JOGO (ENGINE.JS - BUILD V118 - FINAL COMPLETO)
// ====================================================

let activeArenaId = 'marmoreal';
let selectedBattleArena = 'marmoreal';
let ADJ_LIST = [];
let DIST_MATRIX = [];
let brm4ClosedDoors = new Set();
let currentManeuverActorDoorSpent = 0;

function brm4GetActiveDoors() {
  if (typeof ARENAS_DATA === 'undefined' || !ARENAS_DATA[activeArenaId]) return [];
  return Array.isArray(ARENAS_DATA[activeArenaId].doors) ? ARENAS_DATA[activeArenaId].doors : [];
}
function brm4GetMaxClosedDoors() {
  if (typeof ARENAS_DATA === 'undefined' || !ARENAS_DATA[activeArenaId]) return 3;
  return Number(ARENAS_DATA[activeArenaId].maxClosedDoors) || 3;
}
function brm4IsEdgeBlockedByDoor(u, v) {
  if (!brm4ClosedDoors || brm4ClosedDoors.size === 0) return false;
  const doors = brm4GetActiveDoors();
  for (const door of doors) {
    if (!brm4ClosedDoors.has(door.id) || !Array.isArray(door.edges)) continue;
    for (const [a, b] of door.edges) {
      if ((a === u && b === v) || (a === v && b === u)) return true;
    }
  }
  return false;
}
function brm4UnitAdjacentDoors(pos) {
  if (!Number.isInteger(pos) || pos < 0) return [];
  return brm4GetActiveDoors().filter(door =>
    Array.isArray(door.edges) && door.edges.some(([a, b]) => a === pos || b === pos)
  );
}

function getTotalNodes() {
  return (typeof BOARD_NODES !== 'undefined' && BOARD_NODES.length) ? BOARD_NODES.length : 31;
}

function formatCardUrl(path) {
  if (!path) return 'none';
  const encoded = encodeURI(path);
  return `url("${encoded}"), url("${path}")`;
}

function rebuildGraph() {
  if (typeof BOARD_NODES === 'undefined' || typeof BOARD_EDGES === 'undefined') return;
  const total = BOARD_NODES.length;
  ADJ_LIST = Array(total).fill(null).map(() => []);
  BOARD_EDGES.forEach(([u, v]) => { 
    if (brm4IsEdgeBlockedByDoor(u, v)) return;
    if (Number.isInteger(u) && Number.isInteger(v) && u >= 0 && v >= 0 && u !== v && u < total && v < total) {
      if (!ADJ_LIST[u].includes(v)) ADJ_LIST[u].push(v); 
      if (!ADJ_LIST[v].includes(u)) ADJ_LIST[v].push(u);
    }
  });
  DIST_MATRIX = Array(total).fill(null).map(() => Array(total).fill(99));
  for(let i = 0; i < total; i++) DIST_MATRIX[i][i] = 0;
  BOARD_EDGES.forEach(([u, v]) => { 
    if (brm4IsEdgeBlockedByDoor(u, v)) return;
    if (Number.isInteger(u) && Number.isInteger(v) && u >= 0 && v >= 0 && u !== v && u < total && v < total) {
      DIST_MATRIX[u][v] = 1; DIST_MATRIX[v][u] = 1; 
    }
  });
  for(let k = 0; k < total; k++) {
    for(let i = 0; i < total; i++) {
      for(let j = 0; j < total; j++) {
        if(DIST_MATRIX[i][k] + DIST_MATRIX[k][j] < DIST_MATRIX[i][j]) {
          DIST_MATRIX[i][j] = DIST_MATRIX[i][k] + DIST_MATRIX[k][j];
        }
      }
    }
  }
}
rebuildGraph();

function calcDistance(a, b) { 
  const total = getTotalNodes();
  if (a < 0 || b < 0 || a >= total || b >= total || !DIST_MATRIX[a]) return 99; 
  return DIST_MATRIX[a][b]; 
}

function shareZone(a, b) { 
  const total = getTotalNodes();
  if (a < 0 || b < 0 || a >= total || b >= total || !BOARD_NODES[a] || !BOARD_NODES[b]) return false; 
  const zA = BOARD_NODES[a].zones || BOARD_NODES[a].colors || [];
  const zB = BOARD_NODES[b].zones || BOARD_NODES[b].colors || [];
  const common = zA.filter(z => zB.includes(z));
  if (!common.length) return false;
  // Heorot: portas fechadas dividem zonas — exige caminho contínuo da mesma cor usando apenas arestas abertas.
  if (brm4ClosedDoors && brm4ClosedDoors.size > 0 && a !== b) {
    return common.some(color => {
      const seen = new Set([a]);
      const queue = [a];
      for (let i = 0; i < queue.length; i++) {
        const cur = queue[i];
        for (const nxt of (ADJ_LIST[cur] || [])) {
          if (seen.has(nxt)) continue;
          const zN = BOARD_NODES[nxt]?.zones || BOARD_NODES[nxt]?.colors || [];
          if (!zN.includes(color)) continue;
          if (nxt === b) return true;
          seen.add(nxt);
          queue.push(nxt);
        }
      }
      return false;
    });
  }
  return true;
}

// Aceita tanto o combatente cru como a referência devolvida por getFighterAt.
// Merlin e outros ajudantes usam seu próprio alcance, nunca o do herói principal.
function getCombatantRange(piece) {
  const unit = piece && piece.obj ? piece.obj : piece;
  if (!unit) return 1;
  const owner = (piece && piece.owner) || unit.owner || null;
  const hero = (piece && typeof piece.isHero === 'boolean') ? piece.isHero : unit.isHero !== false;
  const range = hero ? (unit.range ?? owner?.range) : (unit.range ?? owner?.sidekick?.range);
  return Math.max(1, Number(range) || 1);
}
function canAttack(attackerObj, defenderObj) {
  const attacker = attackerObj && attackerObj.obj ? attackerObj.obj : attackerObj;
  const defender = defenderObj && defenderObj.obj ? defenderObj.obj : defenderObj;
  if (!attacker || !defender || !Number.isInteger(attacker.pos) || !Number.isInteger(defender.pos)) return false;
  if (attacker.pos < 0 || defender.pos < 0 || attacker.pos === defender.pos) return false;
  // A adjacência vale para todos. À distância, compartilham qualquer cor/zona.
  if (calcDistance(attacker.pos, defender.pos) === 1) return true;
  return getCombatantRange(attackerObj) > 1 && shareZone(attacker.pos, defender.pos);
}
function explainAttackRange(attackerPiece, targetPiece) {
  const attacker = attackerPiece?.obj || attackerPiece;
  const target = targetPiece?.obj || targetPiece;
  if (!attacker || !target) return 'Selecione um atacante e um alvo válidos.';
  const range = getCombatantRange(attackerPiece);
  const aZones = BOARD_NODES[attacker.pos]?.zones || [];
  const tZones = BOARD_NODES[target.pos]?.zones || [];
  const common = aZones.filter(z => tZones.includes(z));
  console.info('[BRMATCHED] Verificação de alcance', {
    atacante: attacker.name, casaAtacante: attacker.pos + 1, alcance: range,
    alvo: target.name, casaAlvo: target.pos + 1,
    zonasAtacante: aZones, zonasAlvo: tZones,
    zonasCompartilhadas: common,
    distancia: calcDistance(attacker.pos,target.pos)
  });
  const translated = {
    brown:'marrom', blue:'azul', dark_blue:'azul escuro', green:'verde', purple:'roxa', pink:'rosa', magenta:'magenta',
    gold:'amarela', white:'branca', red:'vermelha',
    light_gray:'cinza claro', dark_gray:'cinza escuro',
    dark_green:'verde escuro', light_green:'verde claro',
    light_brown:'marrom claro', dark_brown:'marrom escuro',
    orange:'laranja'
  };
  const fmt = zs => zs.map(z => translated[z] || z).join(', ');
  return `⚠️ ${attacker.name} não alcança ${target.name}. ` +
    (range === 1 ? 'Atacante corpo a corpo: precisa de espaço adjacente.' :
    `Ataque à distância: casas #${attacker.pos+1} (${fmt(aZones)}) e #${target.pos+1} (${fmt(tZones)}) precisam compartilhar uma cor.`);
}

// O bônus de tamanho pertence EXCLUSIVAMENTE à combatente Alice.
// Coelho Raivoso jamais recebe +2 ataque ou +1 defesa por seu tamanho.
function aliceSizeCombatBonus(owner, combatant, kind) {
  if (!owner || owner.id !== 'alice' || !combatant || !combatant.isHero) return 0;
  if (kind === 'attack' && owner.size === 'BIG') return 2;
  if (kind === 'defense' && owner.size === 'SMALL') return 1;
  return 0;
}

function countVoyages(fighter) { if (!fighter || !fighter.discard) return 0; return fighter.discard.filter(c => c && c.isVoyage).length; }

let currentGameMode = 'solo', p1HeroIdx = 1, p2HeroIdx = 2, p1Confirmed = true, p2Confirmed = true;
// Segurança da mão em 1v1 local: nenhum participante recebe cartas do
// próximo jogador antes da confirmação explícita de passagem de controle.
let localHandAuthorizedPlayer = 0;
let localHandPendingPlayer = 0;
let localPrivateEffectPlayer = 0;
let localPrivateEffectCallback = null;
function localHandViewer() {
  if (currentGameMode !== 'multi') return 0;
  if (localPrivateEffectPlayer) return localPrivateEffectPlayer;
  if (interactionState === 'POST_COMBAT_MOVE' && postCombatQueue.length > 0) return postCombatQueue[0].controllerPlayer || postCombatQueue[0].unit.player;
  if (interactionState === 'HAND_CARD_PICK' && pendingHandPick) return pendingHandPick.controller;
  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) return pendingBoardPick.controller;
  if (interactionState === 'WINGED_FRENZY_REVIVE' && pendingWingedFrenzyRevive) return pendingWingedFrenzyRevive.player;
  if (interactionState === 'SETUP_SIDEKICKS' || interactionState === 'SETUP_ALICE_SIZE' || interactionState === 'SETUP_FOG' || interactionState === 'SETUP_MULLIGAN')
    return currentSetupTask ? currentSetupTask.player : 1;
  if (interactionState === 'DEFEND_SELECT_CARD' && tempTarget) return tempTarget.player;
  if (interactionState === 'LOOKING_GLASS_TELEPORT' && pendingTeleportUnit) {
    // Merlin e outros ajudantes nao sao o objeto fighter1/fighter2.
    // Nunca adivinhar o controlador como Jogador 2 para um ajudante.
    if (pendingTeleportController === 1 || pendingTeleportController === 2) return pendingTeleportController;
    if (pendingTeleportUnit === fighter1 || fighter1.sidekicks?.includes(pendingTeleportUnit)) return 1;
    if (pendingTeleportUnit === fighter2 || fighter2.sidekicks?.includes(pendingTeleportUnit)) return 2;
    return 0; // falha segura: nenhuma mao privada fica automaticamente liberada.
  }
  if (interactionState === 'CHOOSE_COMBAT_MOVER' && pendingCombatMoveChoice)
    return pendingCombatMoveChoice.controllerPlayer;
  if (interactionState === 'BIGFOOT_ZONE_SELECT' && pendingBigfootZoneSelection)
    return pendingBigfootZoneSelection.ownerPlayer;
  return activePlayer;
}
let onlineMySeat = 0;
let v59ActiveControllerPlayer = 0;
function onlineControllingSeat() {
  if (currentGameMode !== 'online') return 0;
  if (v59ChoiceActive && (v59ActiveControllerPlayer === 1 || v59ActiveControllerPlayer === 2)) return v59ActiveControllerPlayer;
  if (interactionState === 'ONLINE_RESOLVE_COMBAT' || interactionState === 'ONLINE_B5_RESUME_COMBAT_AFTER_SPLIT') return activePlayer;
  if (interactionState === 'ONLINE_TURN_START') return activePlayer;
  if ((interactionState === 'ONLINE_ROBIN_STEAL' || interactionState === 'ONLINE_LARGE_HANDS' || interactionState === 'ONLINE_CODED_NOTES' || interactionState === 'ONLINE_DEFENDER_COMBAT_CHOICE' || interactionState === 'ONLINE_ROBIN_REVIVE' || interactionState === 'ONLINE_STUDY_METHODS' || interactionState === 'ONLINE_LURKING' || interactionState === 'ONLINE_CHOOSE_DISCARD' || interactionState === 'ONLINE_SLIP_AWAY' || interactionState === 'ONLINE_MOVE_FOG' || interactionState === 'ONLINE_CONFOUND_CHOICE' || interactionState === 'ONLINE_CONFOUND_MOVE_FOGS' || interactionState === 'ONLINE_BIGFOOT_TURN_END' || interactionState === 'ONLINE_CONFIRM_SUSPICION' || interactionState === 'B5_YENNENGA_SPLIT_DAMAGE' || interactionState === 'B5_MARY_STOLEN_MEMORIES_RESPOND' || interactionState === 'ONLINE_B5_AFTER_COMBAT') && pendingOnlineEffect?.controllerPlayer) {
    return pendingOnlineEffect.controllerPlayer;
  }
  if (interactionState === 'POST_COMBAT_MOVE' && postCombatQueue.length > 0) return postCombatQueue[0].controllerPlayer || postCombatQueue[0].unit?.player || activePlayer;
  if (interactionState === 'HAND_CARD_PICK' && pendingHandPick) return pendingHandPick.controller;
  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) return pendingBoardPick.controller;
  if (interactionState === 'WINGED_FRENZY_REVIVE' && pendingWingedFrenzyRevive) return pendingWingedFrenzyRevive.player;
  if (interactionState === 'SETUP_SIDEKICKS' || interactionState === 'SETUP_ALICE_SIZE' || interactionState === 'SETUP_FOG' || interactionState === 'SETUP_MULLIGAN')
    return currentSetupTask ? currentSetupTask.player : 1;
  if (interactionState === 'DEFEND_SELECT_CARD' && tempTarget) return tempTarget.player;
  if (interactionState === 'LOOKING_GLASS_TELEPORT' && pendingTeleportController) return pendingTeleportController;
  if (interactionState === 'ONLINE_LOOKING_GLASS' && pendingLookingGlassPlayer) return pendingLookingGlassPlayer;
  if (interactionState === 'CHOOSE_COMBAT_MOVER' && pendingCombatMoveChoice) return pendingCombatMoveChoice.controllerPlayer;
  if (interactionState === 'BIGFOOT_ZONE_SELECT' && pendingBigfootZoneSelection) return pendingBigfootZoneSelection.ownerPlayer;
  return activePlayer;
}
function isOnlineWaitingOpponent() {
  if (currentGameMode !== 'online') return false;
  if (onlineMySeat === 0) return true; // Modo Espectador: somente leitura
  return onlineMySeat > 0 && onlineControllingSeat() !== onlineMySeat;
}
function localHandLocked() {
  return currentGameMode === 'multi' && localHandViewer() !== localHandAuthorizedPlayer;
}
function refreshLocalHandoff() {
  const overlay = document.getElementById('local-hand-pass-overlay');
  if (!overlay) return;
  if (currentGameMode !== 'multi' || isGameOver || !document.getElementById('arena-screen')?.classList.contains('active')) {
    overlay.hidden = true;
    localHandPendingPlayer = 0;
    return;
  }
  const targetPlayer = localHandViewer();
  if (targetPlayer === localHandAuthorizedPlayer) {
    overlay.hidden = true;
    localHandPendingPlayer = 0;
    return;
  }
  localHandPendingPlayer = targetPlayer;
  hideCardPreview();
  // A mão é apagada antes de mostrar qualquer informação do novo jogador.
  document.getElementById('cards-hand-rack')?.replaceChildren();
  for (const modalId of ['card-inspect-modal', 'inspect-hand-modal', 'opponent-hand-modal', 'mulligan-modal']) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
  }
  const name = (targetPlayer === 1 ? fighter1 : fighter2)?.name || `Jogador ${targetPlayer}`;
  const title = document.getElementById('local-hand-pass-title');
  if (title) title.textContent = `VEZ DO JOGADOR ${targetPlayer}`;
  const subtitle = document.getElementById('local-hand-pass-description');
  if (subtitle) subtitle.textContent = `Passe o computador ao Jogador ${targetPlayer} (${name}). As cartas ficarão ocultas até ele confirmar.`;
  overlay.hidden = false;
}
function revealLocalHand() {
  if (currentGameMode !== 'multi' || !localHandPendingPlayer) return;
  localHandAuthorizedPlayer = localHandPendingPlayer;
  localHandPendingPlayer = 0;
  document.getElementById('local-hand-pass-overlay').hidden = true;
  updateArenaUI();
  if (interactionState === 'SETUP_MULLIGAN' && currentSetupTask && currentSetupTask.player === localHandAuthorizedPlayer && typeof openMulliganModalForTask === 'function') {
    openMulliganModalForTask(currentSetupTask);
  }
  if (localPrivateEffectCallback) {
    const next = localPrivateEffectCallback;
    localPrivateEffectCallback = null;
    next();
  }
}
// Se uma carta permite ver cartas privadas, só o dono da habilidade
// poderá usar a visão, depois de receber o controle do computador.
function ensureLocalPrivateEffectViewer(playerNum, callback) {
  if (currentGameMode !== 'multi') return false;
  localPrivateEffectPlayer = playerNum;
  if (localHandAuthorizedPlayer === playerNum) return false;
  if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
  localPrivateEffectCallback = callback;
  updateArenaUI();
  return true;
}
function releaseLocalPrivateEffectViewer() {
  if (currentGameMode !== 'multi') return;
  localPrivateEffectPlayer = 0;
  localPrivateEffectCallback = null;
  updateArenaUI();
}

let fighter1 = {}, fighter2 = {}, activePlayer = 1, startingPlayer = 1, actionsLeft = 2, isGameOver = false, isProcessingTurn = false;
let lastDefeatByExhaustion = false;
let interactionState = 'IDLE', maneuverFightersQueue = [], currentManeuverActor = null, currentManeuverBoostBonus = 0, isSelectingBoostCard = false;
let tempAttackCardIdx = -1, tempAttacker = null, tempTarget = null, pendingAttackCard = null, pendingDefenseCard = null, pendingArthurBoostCard = null;
let pendingCombatMoveChoice = null;
let aiTimer = null, turnTransitionTimer = null, gameOverTimer = null;
let combatTimers = [];
let postCombatQueue = [];
let pendingWingedFrenzyRevive = null;
let pendingJackalopeHorns = null;
let bigfootTurnEndProcessed = false;
let pendingBigfootZoneSelection = null;
let pendingOnlineEffect = null;
let pendingOnlineAfterMover = null;
let isCleanArtMode = true;
let globalAudioCtx = null, lastAudioTime = 0;
let audioMixer = { master: 1.0, music: 1.0, sfx: 1.0, ambience: 1.0 };
let setupQueue = [], currentSetupTask = null;
let isMapEditorActive = false, draggedNodeId = null, hasDraggedMoved = false, edgeSourceNode = null, edgeDelSourceNode = null;
let editorIgnoreNextClick = false;
let lastRightClickNodeId = null, lastRightClickNodeTime = 0, lastRightClickEdgeIdx = null, lastRightClickEdgeTime = 0;

let lookingGlassChoices = [];
let pendingLookingGlassOwner = null;
let pendingTeleportUnit = null;
let pendingBewildermentChoice = false;
let pendingTeleportController = 0;
let pendingLookingGlassPlayer = 0;
let pendingBewildermentAfterEffect = null;
let prophecySelected = [];
let prophecyAvailable = [];
let v59PendingChoices = [];
let v59ChoiceActive = false;
let v59ActiveAutoResolve = null;

// V59: escolha explícita para efeitos com múltiplos alvos ou descartes.
// O jogador que sofre o descarte escolhe qual carta perde; o autor do
// dano escolhe o combatente atingido. No modo solo a IA escolhe sozinha.
function v59FindTargetMeta(target) {
  if (!target) return null;
  const locateOnSide = (hero, player) => {
    if (!hero) return null;
    if (target === hero) return { player, owner: hero, isHero: true, iconImg: hero.iconImg || '', iconFallback: hero.iconFallback || '🛡️', name: hero.name, hp: target.hp };
    const sidekicks = Array.isArray(hero.sidekicks) ? hero.sidekicks : [];
    const idx = sidekicks.indexOf(target);
    if (idx >= 0) {
      const sameName = sidekicks.filter(sk => sk && sk.name === target.name);
      const ordinal = sameName.length > 1 ? sameName.indexOf(target) + 1 : 0;
      return {
        player,
        owner: hero,
        isHero: false,
        iconImg: target.iconImg || hero.sidekick?.iconImg || '',
        iconFallback: target.iconFallback || hero.sidekick?.iconFallback || '✦',
        name: ordinal ? `${String(target.name || 'Ajudante').replace(/s$/i,'')} ${ordinal}` : (target.name || 'Ajudante'),
        hp: target.hp
      };
    }
    return null;
  };
  return locateOnSide(fighter1, 1) || locateOnSide(fighter2, 2) || { player: 0, owner: null, isHero: !!target.isHero, iconImg: target.iconImg || '', iconFallback: target.iconFallback || '✦', name: target.name || 'Combatente', hp: target.hp };
}
function v59ExtractCardTitle(title) {
  if (typeof title !== 'string') return '';
  const parts = title.split(':');
  if (parts.length > 1) return parts[0].trim();
  return '';
}
function v59IsTargetSelectionMode(options, title) {
  if (!Array.isArray(options) || options.length < 2) return false;
  const targetOptions = options.filter(opt => opt && opt.target && typeof opt.target === 'object' && Number.isFinite(opt.target.hp));
  if (targetOptions.length < 2) return false;
  return /alvo|combatente|quem recebe/i.test(String(title || '')) || targetOptions.length === options.length;
}
function v59BuildTargetChoiceModal(modal, options, title, finalize) {
  const titleEl = document.getElementById('v59-choice-title');
  const helpEl = document.getElementById('v59-choice-help');
  const groupsEl = document.getElementById('v59-choice-player-groups');
  const choicesEl = document.getElementById('v59-choice-options');
  const extrasEl = document.getElementById('v59-choice-extras');
  const confirmBtn = document.getElementById('v59-choice-confirm');
  const noteEl = document.getElementById('v59-choice-note');
  const cardnameEl = document.getElementById('v59-choice-cardname');
  if (!titleEl || !helpEl || !groupsEl || !choicesEl || !extrasEl || !confirmBtn || !noteEl || !cardnameEl) throw new Error('V59 premium: elementos do modal ausentes');
  modal.classList.remove('v59-simple-mode', 'v59-value-picker', 'v59-card-gallery');
  modal.classList.add('v59-target-mode');
  helpEl.hidden = false;

  const mainTargets = options.filter(opt => opt && opt.target && typeof opt.target === 'object' && Number.isFinite(opt.target.hp));
  const extraOptions = options.filter(opt => !mainTargets.includes(opt));
  const cardTitle = v59ExtractCardTitle(title);
  titleEl.textContent = 'ESCOLHA O ALVO DA HABILIDADE';
  helpEl.textContent = 'Clique no personagem desejado e confirme (ou clique duas vezes)';
  cardnameEl.hidden = !cardTitle;
  if (cardTitle) cardnameEl.textContent = `🎯 ${cardTitle}`;

  groupsEl.hidden = false;
  choicesEl.hidden = true;
  extrasEl.hidden = extraOptions.length === 0;
  confirmBtn.hidden = false;
  confirmBtn.disabled = true;
  noteEl.hidden = true;
  groupsEl.replaceChildren();
  extrasEl.replaceChildren();

  let selectedOpt = null;
  let selectedBtn = null;
  const groups = new Map();
  const order = [1, 2, 0];
  const ensureGroup = (player) => {
    if (groups.has(player)) return groups.get(player);
    const side = document.createElement('section');
    side.className = 'v59-choice-side';
    side.dataset.player = String(player);
    const sideTitle = document.createElement('div');
    sideTitle.className = 'v59-choice-side-title';
    sideTitle.textContent = player === 1 ? 'JOGADOR 1' : player === 2 ? 'JOGADOR 2' : 'OUTROS';
    const cards = document.createElement('div');
    cards.className = 'v59-choice-side-cards';
    side.append(sideTitle, cards);
    groups.set(player, { side, cards });
    return groups.get(player);
  };
  const escapeHtml = (str) => String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  mainTargets.forEach((opt, idx) => {
    const meta = v59FindTargetMeta(opt.target);
    const grp = ensureGroup(meta?.player ?? 0);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v59-target-card';
    btn.setAttribute('aria-pressed', 'false');
    btn.dataset.player = String(meta?.player ?? 0);
    const portrait = meta?.iconImg
      ? `<img src="${escapeHtml(meta.iconImg)}" alt="${escapeHtml(meta.name)}" onerror="this.style.display='none';this.nextElementSibling.hidden=false;">`
      : '';
    const fallbackHidden = meta?.iconImg ? ' hidden' : '';
    btn.innerHTML = `
      <div class="v59-target-portrait">${portrait}<span class="v59-target-fallback"${fallbackHidden}>${escapeHtml((meta?.name || 'A').slice(0,1))}</span></div>
      <div class="v59-target-info">
        <div class="v59-target-name">${escapeHtml(meta?.name || opt.label)}</div>
        <div class="v59-target-meta">
          <span class="v59-target-hp">❤️ ${Number.isFinite(meta?.hp) ? meta.hp : ''} PV</span>
        </div>
      </div>
      <div class="v59-target-check">✓</div>`;
    btn.onclick = () => {
      if (!v59ChoiceActive) return;
      if (selectedBtn) {
        selectedBtn.classList.remove('is-selected');
        selectedBtn.setAttribute('aria-pressed', 'false');
      }
      selectedOpt = opt;
      selectedBtn = btn;
      btn.classList.add('is-selected');
      btn.setAttribute('aria-pressed', 'true');
      confirmBtn.disabled = false;
    };
    btn.ondblclick = () => { btn.click(); if (!confirmBtn.disabled) confirmBtn.click(); };
    grp.cards.appendChild(btn);
  });

  order.forEach(player => { if (groups.has(player)) groupsEl.appendChild(groups.get(player).side); });
  [...groups.keys()].filter(p => !order.includes(p)).forEach(p => groupsEl.appendChild(groups.get(p).side));
  groupsEl.classList.toggle('v59-single-group', groups.size <= 1);

  confirmBtn.onclick = () => {
    if (!v59ChoiceActive || !selectedOpt) return;
    finalize(selectedOpt);
  };

  extraOptions.forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v59-choice-btn';
    btn.textContent = opt.label;
    btn.onclick = () => { if (v59ChoiceActive) finalize(opt); };
    extrasEl.appendChild(btn);
  });
}
function v59BuildSimpleChoiceModal(modal, options, title, finalize) {
  const titleEl = document.getElementById('v59-choice-title');
  const helpEl = document.getElementById('v59-choice-help');
  const groupsEl = document.getElementById('v59-choice-player-groups');
  const choicesEl = document.getElementById('v59-choice-options');
  const extrasEl = document.getElementById('v59-choice-extras');
  const confirmBtn = document.getElementById('v59-choice-confirm');
  const noteEl = document.getElementById('v59-choice-note');
  const cardnameEl = document.getElementById('v59-choice-cardname');
  if (!titleEl || !helpEl || !groupsEl || !choicesEl || !extrasEl || !confirmBtn || !noteEl || !cardnameEl) throw new Error('V59: painel de escolha ausente');
  modal.classList.remove('v59-target-mode');
  modal.classList.add('v59-simple-mode');
  const getOptionCard = (o) => {
    const c = o && (o.card || o.choice);
    return (c && typeof c === 'object' && typeof c.img === 'string' && c.img) ? c : null;
  };
  const isCardGallery = options.some(o => !!getOptionCard(o));
  const isValuePicker = !isCardGallery && options.length >= 4 && options.every(o => o && Number.isInteger(o.value) && o.value >= 0 && o.value <= 12);
  modal.classList.toggle('v59-value-picker', isValuePicker);
  modal.classList.toggle('v59-card-gallery', isCardGallery);
  titleEl.textContent = title;
  helpEl.textContent = isCardGallery
    ? 'Clique na carta desejada para escolher • Passe o mouse para ampliar'
    : (isValuePicker ? 'Escolha o valor numérico da carta para continuar' : '');
  helpEl.hidden = !(isValuePicker || isCardGallery);
  groupsEl.hidden = true;
  groupsEl.replaceChildren();
  choicesEl.hidden = false;
  choicesEl.classList.toggle('v59-many-options', !isValuePicker && !isCardGallery && options.length >= 5);
  choicesEl.classList.toggle('v59-value-grid', isValuePicker);
  choicesEl.classList.toggle('v59-card-strip', isCardGallery);
  choicesEl.replaceChildren();
  extrasEl.hidden = true;
  extrasEl.replaceChildren();
  confirmBtn.hidden = true;
  confirmBtn.disabled = true;
  noteEl.hidden = true;
  const customBadge = isCardGallery ? (options.find(o => o && o.revealBadge)?.revealBadge || '👁️ CARTAS REVELADAS') : '';
  cardnameEl.hidden = !(isValuePicker || isCardGallery);
  cardnameEl.textContent = isCardGallery ? customBadge : (isValuePicker ? '🔎 DEDUÇÃO • ESCOLHA DE VALOR' : '');
  const isGhostOption = (opt) => {
    if (!opt) return false;
    if (opt.stop || opt.skip || opt.cancel) return true;
    const lbl = String(opt.label || '').trim();
    return /^(n[ãa]o\b|pular\b|cancelar\b|manter\b|nenhum|encerrar\b|fechar\b|voltar\b|ignorar\b)/i.test(lbl);
  };
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const cardObj = isCardGallery ? getOptionCard(opt) : null;
    if (cardObj) {
      btn.className = 'v59-choice-btn v59-reveal-card-btn';
      btn.style.backgroundImage = typeof formatCardUrl === 'function' ? formatCardUrl(cardObj.img) : `url("${cardObj.img}")`;
      btn.title = opt.label || cardObj.titlePt || cardObj.name || '';
      btn.setAttribute('aria-label', opt.label || cardObj.titlePt || cardObj.name || 'Selecionar carta');
      if (opt.tag) {
        const tagEl = document.createElement('span');
        tagEl.className = 'v59-reveal-card-tag';
        tagEl.textContent = opt.tag;
        btn.appendChild(tagEl);
      }
      if (typeof showCardPreview === 'function') {
        btn.onmouseenter = () => showCardPreview(cardObj, opt.cardOwnerId);
        btn.onfocus = () => showCardPreview(cardObj, opt.cardOwnerId);
      }
      if (typeof hideCardPreview === 'function') {
        btn.onmouseleave = () => hideCardPreview();
        btn.onblur = () => hideCardPreview();
      }
      btn.onclick = () => {
        if (typeof hideCardPreview === 'function') hideCardPreview();
        if (v59ChoiceActive) finalize(opt);
      };
      choicesEl.appendChild(btn);
    } else if (isCardGallery) {
      btn.className = 'v59-choice-btn v59-choice-btn--ghost';
      btn.textContent = opt.label;
      btn.onclick = () => {
        if (typeof hideCardPreview === 'function') hideCardPreview();
        if (v59ChoiceActive) finalize(opt);
      };
      extrasEl.hidden = false;
      extrasEl.appendChild(btn);
    } else if (isValuePicker) {
      btn.className = 'v59-choice-btn v59-value-token';
      btn.textContent = String(opt.value);
      btn.title = opt.label;
      btn.setAttribute('aria-label', opt.label);
      btn.onclick = () => { if (v59ChoiceActive) finalize(opt); };
      choicesEl.appendChild(btn);
    } else {
      btn.className = `v59-choice-btn ${isGhostOption(opt) ? 'v59-choice-btn--ghost' : 'v59-choice-btn--primary'}`;
      btn.textContent = opt.label;
      btn.onclick = () => { if (v59ChoiceActive) finalize(opt); };
      choicesEl.appendChild(btn);
    }
  });
}
let pendingBoardPick = null;
let pendingHandPick = null;
function closeHandPickConfirmModal() {
  const m = typeof document !== 'undefined' ? document.getElementById('brm-hand-confirm-modal') : null;
  if (m) m.classList.remove('active');
}
function ensureHandPickConfirmModal() {
  let m = document.getElementById('brm-hand-confirm-modal');
  if (m) return m;
  m = document.createElement('div');
  m.id = 'brm-hand-confirm-modal';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.innerHTML =
    `<div class="brm-hc-box">` +
      `<div class="brm-hc-card" id="brm-hc-card"></div>` +
      `<h3 class="brm-hc-title" id="brm-hc-title">Confirmar descarte</h3>` +
      `<p class="brm-hc-sub" id="brm-hc-sub"></p>` +
      `<div class="brm-hc-actions">` +
        `<button type="button" class="brm-hc-btn brm-hc-yes" id="brm-hc-yes">✅ SIM</button>` +
        `<button type="button" class="brm-hc-btn brm-hc-no" id="brm-hc-no">✕ NÃO</button>` +
      `</div>` +
    `</div>`;
  m.addEventListener('click', ev => { if (ev.target === m) closeHandPickConfirmModal(); });
  document.body.appendChild(m);
  return m;
}
function v59StartDirectHandPick(options, controllerPlayer, title, onChosen, privateHand) {
  if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
  const modal = document.getElementById('v59-choice-modal');
  if (modal) modal.classList.remove('active');
  v59ChoiceActive = false;
  v59ActiveAutoResolve = null;
  const handOwner = controllerPlayer === 1 ? fighter1 : fighter2;
  const byCardIndex = new Map();
  let stopOption = null;
  let actionVerb = 'descartar';
  for (const opt of options) {
    if (!opt) continue;
    if (opt.actionVerb) actionVerb = opt.actionVerb;
    if (opt.stop) { stopOption = opt; continue; }
    let idx = -1;
    if (opt.card && Array.isArray(handOwner?.hand)) idx = handOwner.hand.indexOf(opt.card);
    else if (Number.isInteger(opt.idx)) idx = opt.idx;
    else if (Number.isInteger(opt.index)) idx = opt.index;
    if (idx >= 0 && handOwner?.hand?.[idx]) byCardIndex.set(idx, opt);
  }
  if (!byCardIndex.size) { onChosen(stopOption || null); return; }
  const openHandPick = () => {
    const prevState = interactionState;
    pendingHandPick = { controller: controllerPlayer, handOwner, byCardIndex, stopOption, actionVerb, title, prevState, privateHand, onChosen };
    interactionState = 'HAND_CARD_PICK';
    setBannerLog(
      stopOption
        ? `🃏 ${title} — Clique em uma carta da sua mão para ${actionVerb}, ou clique em "${stopOption.label}"!`
        : `🃏 ${title} — Clique diretamente em uma carta iluminada da sua mão!`,
      'sys', true
    );
    updateArenaUI();
  };
  if (privateHand && ensureLocalPrivateEffectViewer(controllerPlayer, openHandPick)) return;
  openHandPick();
}
function onHumanHandPickCard(idx) {
  if (interactionState !== 'HAND_CARD_PICK' || !pendingHandPick) return;
  const pick = pendingHandPick;
  const opt = pick.byCardIndex.get(idx);
  const card = pick.handOwner?.hand?.[idx];
  if (!opt || !card) return;
  const modal = ensureHandPickConfirmModal();
  const cardBox = document.getElementById('brm-hc-card');
  const titleEl = document.getElementById('brm-hc-title');
  const subEl = document.getElementById('brm-hc-sub');
  const yesBtn = document.getElementById('brm-hc-yes');
  const noBtn = document.getElementById('brm-hc-no');
  const cardLabel = card.titlePt || card.name;
  if (cardBox) {
    cardBox.style.backgroundImage = card.img ? formatCardUrl(card.img) : 'none';
    cardBox.style.display = card.img ? 'block' : 'none';
  }
  if (titleEl) titleEl.textContent = `Deseja realmente ${pick.actionVerb} "${cardLabel}"?`;
  if (subEl) subEl.textContent = pick.title;
  yesBtn.onclick = () => {
    closeHandPickConfirmModal();
    if (pendingHandPick !== pick) return;
    pendingHandPick = null;
    interactionState = pick.prevState === 'HAND_CARD_PICK' ? 'IDLE' : pick.prevState;
    playSoundEffect('discard.mp3', 320, 'triangle', 0.14);
    if (pick.privateHand) releaseLocalPrivateEffectViewer();
    if (typeof window !== 'undefined') window.BRMatchedOptimizeFX?.choiceDone();
    pick.onChosen(opt);
    if (interactionState !== 'HAND_CARD_PICK') updateArenaUI();
  };
  noBtn.onclick = () => {
    closeHandPickConfirmModal();
    playSoundEffect('click.mp3', 420, 'sine', 0.08);
  };
  modal.classList.add('active');
}
function finishHandCardPick() {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (interactionState !== 'HAND_CARD_PICK' || !pendingHandPick?.stopOption) return;
  closeHandPickConfirmModal();
  const pick = pendingHandPick;
  pendingHandPick = null;
  interactionState = pick.prevState === 'HAND_CARD_PICK' ? 'IDLE' : pick.prevState;
  playSoundEffect('confirm.mp3', 520, 'sine', 0.12);
  if (pick.privateHand) releaseLocalPrivateEffectViewer();
  if (typeof window !== 'undefined') window.BRMatchedOptimizeFX?.choiceDone();
  pick.onChosen(pick.stopOption);
  if (interactionState !== 'HAND_CARD_PICK') updateArenaUI();
}
function v59CanUseDirectBoardPick(controllerPlayer) {
  if (typeof document === 'undefined') return false;
  if (currentGameMode === 'online') {
    if (onlineMySeat <= 0 || controllerPlayer !== onlineMySeat) return false;
  } else if (!(currentGameMode === 'multi' || controllerPlayer === 1)) return false;
  const arena = document.getElementById('arena-screen');
  if (!arena || !arena.classList?.contains('active')) return false;
  const cells = document.querySelectorAll?.('#board-nodes-container .board-cell');
  return !!(cells && cells.length > 0);
}
function v59InferBoardDragUnit(controllerPlayer, title, options) {
  const actorOwner = controllerPlayer === 1 ? fighter1 : fighter2;
  const t = String(title || '').toLowerCase();
  if (t.includes('watson')) {
    const w = (actorOwner?.sidekicks || []).find(s => s.hp > 0 && s.pos >= 0);
    if (w) return { obj: w, player: controllerPlayer, isHero: false };
  }
  const explicitUnit = options.find(o => o.dragUnit?.obj?.pos >= 0)?.dragUnit;
  if (explicitUnit) return explicitUnit;
  // Efeitos de invocação/reviver colocam uma unidade nova no espaço clicado (não arrastam o herói).
  if (t.includes('irmã') || t.includes('reaparecer') || t.includes('reviver') || t.includes('invocar')) {
    return null;
  }
  if (actorOwner && actorOwner.hp > 0 && actorOwner.pos >= 0) {
    return { obj: actorOwner, player: controllerPlayer, isHero: true };
  }
  return null;
}
function finishBoardPickSkip() {
  if (localHandLocked() || (typeof isOnlineWaitingOpponent === 'function' && isOnlineWaitingOpponent())) return false;
  if (interactionState !== 'BOARD_DIRECT_PICK' || !pendingBoardPick || pendingBoardPick.kind !== 'SPACE' || !pendingBoardPick.skipOption) return false;
  const pick = pendingBoardPick;
  pendingBoardPick = null;
  interactionState = pick.prevState === 'BOARD_DIRECT_PICK' ? 'IDLE' : pick.prevState;
  playSoundEffect('click.mp3', 340, 'sine', 0.09);
  updateArenaUI();
  pick.onChosen(pick.skipOption);
  return true;
}
function v59StartDirectBoardPick(kind, options, controllerPlayer, title, onChosen) {
  if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
  const modal = document.getElementById('v59-choice-modal');
  if (modal) modal.classList.remove('active');
  v59ChoiceActive = false;
  v59ActiveAutoResolve = null;
  const prevState = interactionState;
  if (kind === 'FOG') {
    const fogOwner = options[0].fogOwner;
    const byIndex = new Map();
    options.forEach(o => {
      if (!byIndex.has(o.index)) byIndex.set(o.index, []);
      byIndex.get(o.index).push(o);
    });
    const indices = [...byIndex.keys()];
    const selectedIndex = indices.length === 1 ? indices[0] : null;
    pendingBoardPick = { kind: 'FOG', controller: controllerPlayer, fogOwner, byIndex, selectedIndex, title, prevState, onChosen };
    interactionState = 'BOARD_DIRECT_PICK';
    setBannerLog(
      selectedIndex !== null
        ? `🌫️ ${title} — Clique numa casa verde ou arraste a ficha de névoa destacada!`
        : `🌫️ ${title} — Clique ou arraste uma das fichas de névoa destacadas para movê-la!`,
      'sys', true
    );
  } else if (kind === 'SPACE') {
    const spaceOptions = options.filter(o => o && Number.isInteger(o.pos) && o.pos >= 0);
    const skipOption = options.find(o => o && Number.isInteger(o.pos) && o.pos < 0) || null;
    const dragUnit = v59InferBoardDragUnit(controllerPlayer, title, spaceOptions);
    pendingBoardPick = { kind: 'SPACE', controller: controllerPlayer, options: spaceOptions, skipOption, dragUnit, title, prevState, onChosen };
    interactionState = 'BOARD_DIRECT_PICK';
    const skipHint = skipOption ? ` (ou clique em "${skipOption.label}")` : '';
    setBannerLog(
      dragUnit
        ? `📍 ${title} — Clique numa casa circulada ou arraste ${dragUnit.obj.name} no mapa${skipHint}!`
        : `📍 ${title} — Clique em uma das casas circuladas no mapa${skipHint}!`,
      'sys', true
    );
  } else if (kind === 'UNIT') {
    pendingBoardPick = { kind: 'UNIT', controller: controllerPlayer, options, title, prevState, onChosen };
    interactionState = 'BOARD_DIRECT_PICK';
    setBannerLog(`🎯 ${title} — Clique diretamente no personagem destacado no mapa!`, 'sys', true);
  }
  updateArenaUI();
}
function v59Choose(options, controllerPlayer, title, onChosen, privateHand = false) {
  if (!options.length) { onChosen(null); return; }
  if (options.length === 1) { onChosen(options[0]); return; }
  const human = currentGameMode === 'multi' || (currentGameMode === 'online' ? (controllerPlayer === onlineMySeat) : (controllerPlayer === 1));
  if (!human) {
    const best = options.reduce((a,b) => (b.score || 0) > (a.score || 0) ? b : a);
    onChosen(best); return;
  }
  // Escolha direta na própria mão (com confirmação Sim/Não ao clicar na carta).
  if (v59CanUseDirectBoardPick(controllerPlayer)) {
    const handOwner = controllerPlayer === 1 ? fighter1 : fighter2;
    const isOwnHandPick = options.some(o => o && o.handPickOwner === handOwner) &&
      options.every(o => o && (o.stop || o.handPickOwner === handOwner));
    if (isOwnHandPick) {
      v59StartDirectHandPick(options, controllerPlayer, title, onChosen, privateHand);
      return;
    }
  }
  // Seleção e arrasto direto no tabuleiro para névoas, casas de movimento/teleporte e escolha de lutador.
  if (!privateHand && v59CanUseDirectBoardPick(controllerPlayer)) {
    if (options.every(o => o && Number.isInteger(o.index) && Number.isInteger(o.to) && o.fogOwner)) {
      v59StartDirectBoardPick('FOG', options, controllerPlayer, title, onChosen);
      return;
    }
    const allHavePos = options.every(o => o && Number.isInteger(o.pos) && o.pos >= -1);
    const spaceOpts = allHavePos ? options.filter(o => o.pos >= 0) : [];
    const skipOpts = allHavePos ? options.filter(o => o.pos < 0) : [];
    if (allHavePos && spaceOpts.length > 0 && skipOpts.length <= 1) {
      v59StartDirectBoardPick('SPACE', options, controllerPlayer, title, onChosen);
      return;
    }
    if (options.every(o => o && o.unit && Number.isInteger(o.unit.obj?.pos) && o.unit.obj.pos >= 0)) {
      v59StartDirectBoardPick('UNIT', options, controllerPlayer, title, onChosen);
      return;
    }
  }
  const open = () => {
    const modal = document.getElementById('v59-choice-modal');
    if (!modal) throw new Error('V59: painel de escolha ausente');
    v59ChoiceActive = true;
    v59ActiveControllerPlayer = controllerPlayer;
    const finalize = (opt) => {
      if (!v59ChoiceActive) return;
      v59ActiveAutoResolve = null;
      v59ActiveControllerPlayer = 0;
      if (typeof hideCardPreview === 'function') hideCardPreview();
      v59ChoiceActive = false;
  v59ActiveAutoResolve = null; modal.classList.remove('active', 'v59-simple-mode', 'v59-value-picker', 'v59-card-gallery', 'v59-target-mode');
      if (privateHand) releaseLocalPrivateEffectViewer();
      if (typeof window !== 'undefined') window.BRMatchedOptimizeFX?.choiceDone();
      onChosen(opt);
    };
    v59ActiveAutoResolve = () => finalize(options[0]);
    if (typeof v59IsTargetSelectionMode === 'function' && v59IsTargetSelectionMode(options, title)) {
      v59BuildTargetChoiceModal(modal, options, title, finalize);
    } else if (typeof v59BuildSimpleChoiceModal === 'function') {
      v59BuildSimpleChoiceModal(modal, options, title, finalize);
    } else {
      // Compatibilidade com testes legados que isolam v59Choose do restante do motor.
      const choices = document.getElementById('v59-choice-options');
      const heading = document.getElementById('v59-choice-title');
      if (!choices || !heading) throw new Error('V59: painel de escolha ausente');
      heading.textContent = title;
      choices.replaceChildren();
      options.forEach(opt => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'v59-choice-btn'; btn.textContent = opt.label;
        btn.onclick = () => finalize(opt);
        choices.appendChild(btn);
      });
    }
    modal.classList.add('active');
    if (typeof window !== 'undefined') window.BRMatchedAdvancedFX?.phase('Escolha de efeito');
  };
  if (privateHand && ensureLocalPrivateEffectViewer(controllerPlayer, open)) return;
  open();
}
function v59ApplyDamage(target, damage, label, dealerPlayer = 0) {
  if (!target || target.hp <= 0) return;
  // V96.15: manter a última casa válida para efeitos que eliminam ajudantes.
  // killSidekick() retira a peça do tabuleiro (pos=-1) e não deve apagar
  // a origem da animação nem transformar um alvo nulo em outro combatente.
  const impactNode = target.pos;
  const hpBefore = target.hp;
  const actualDamage = Math.max(0, Math.min(target.hp, Number(damage) || 0));
  if (actualDamage <= 0) return;
  if (typeof brm5InterceptYennengaDamage === 'function' && brm5InterceptYennengaDamage(target, actualDamage, label, dealerPlayer)) return;
  target.hp = Math.max(0, target.hp - actualDamage);
  if (target.hp === 0 && !target.isHero) killSidekick(target);
  if (Number.isInteger(impactNode) && impactNode >= 0) {
    spawnFloatingText(impactNode, `-${actualDamage}`, '#a55eea');
    triggerCellAnimation(impactNode, 'damage-anim');
    if (/defesa|contra|counter/i.test(String(label))) window.BRMatchedAdvancedFX?.counterAttack(impactNode);
  }
  const targetPlayer = typeof brmGetUnitPlayerNum === 'function' ? brmGetUnitPlayerNum(target) : 0;
  const isSelfDamageLabel = /Manobra de Sr\. Hyde/i.test(String(label || ''));
  let sourcePlayer = (dealerPlayer === 1 || dealerPlayer === 2) ? dealerPlayer : 0;
  if (!sourcePlayer && targetPlayer) {
    sourcePlayer = isSelfDamageLabel ? targetPlayer : (targetPlayer === 1 ? 2 : 1);
  }
  const pTag = sourcePlayer === 1 ? 'p1' : (sourcePlayer === 2 ? 'p2' : 'sys');
  if (sourcePlayer && targetPlayer && sourcePlayer !== targetPlayer && typeof brmRecordDamageDealt === 'function') {
    brmRecordDamageDealt(sourcePlayer, actualDamage);
  }
  addBattleLog(`💥 DANO CAUSADO [${label}]: ${actualDamage} de dano em ${target.name} (${hpBefore} → ${target.hp} PV).`, pTag);
  if (typeof brm4OnUnitDamaged === 'function') brm4OnUnitDamaged(target, actualDamage);
  checkGameWinner(); updateArenaUI();
}
function v59ChooseDiscard(victim, player, source, done) {
  if (!victim.hand.length) { done(); return; }
  if (currentGameMode === 'online' && victim.hand.some(c => c && c.hidden)) {
    brmDiscardRandomFromVictim(victim);
    window.BRMatchedFX?.forcedDiscard?.(victim, fighter1, fighter2);
    addBattleLog(`${source}: ${victim.name} descartou 1 carta (sincronizada pelo servidor).`, 'sys');
    updateArenaUI(); done(); return;
  }
  const opts = victim.hand.map((card,idx) => ({label: `${card.titlePt||card.name} (valor ${card.val || 0})`, idx, handPickOwner: victim, score: card.val || card.boost || 0}));
  v59Choose(opts, player, `${source}: ${victim.name}, escolha 1 carta para descartar`, choice => {
    if (choice && victim.hand[choice.idx]) {
      const card = victim.hand.splice(choice.idx,1)[0]; victim.discard.push(card); window.BRMatchedFX?.forcedDiscard?.(victim, fighter1, fighter2);
      addBattleLog(`${source}: ${victim.name} descartou [${card.name}].`, 'sys');
      if (typeof brm6OnCardDiscardedByOpponent === 'function' && source && !/Ira Aprisionada|Seu Desejo|Poder Infinito|Limite/i.test(source)) {
        brm6OnCardDiscardedByOpponent(victim, card, source);
      }
    }
    updateArenaUI(); done();
  }, true);
}
function v59RunQueuedChoices(choices, done) {
  const next = () => {
    if (!choices.length || isGameOver) { done(); return; }
    const task = choices.shift(); task(next);
  }; next();
}


function clearCombatTimers() { combatTimers.forEach(t => clearTimeout(t)); combatTimers = []; }
function trackTimeout(fn, delay) { let t = setTimeout(fn, delay); combatTimers.push(t); return t; }

// ==========================================
// ÁUDIO E UTILITÁRIOS
// ==========================================
function loadAudioMixerPreferences() {
  let saved = localStorage.getItem('brmatched_audiomixer');
  if (saved) { try { audioMixer = Object.assign(audioMixer, JSON.parse(saved)); } catch(e){} }
  ['master', 'music', 'sfx', 'ambience'].forEach(ch => {
    let input = document.getElementById(`cfg-audio-${ch}`); let lbl = document.getElementById(`lbl-audio-${ch}`);
    let val = Math.round((audioMixer[ch] ?? 1.0) * 100);
    if (input) input.value = val; if (lbl) lbl.innerText = `${val}%`;
  });
  applyMixerVolumes();
}

function onAudioSliderChange(channel) {
  let input = document.getElementById(`cfg-audio-${channel}`); let lbl = document.getElementById(`lbl-audio-${channel}`); let val = parseInt(input.value);
  if (lbl) lbl.innerText = `${val}%`; audioMixer[channel] = val / 100;
  localStorage.setItem('brmatched_audiomixer', JSON.stringify(audioMixer)); applyMixerVolumes(); manageBgmState();
}

function applyMixerVolumes() {
  if (window.BRMatchedAudio) { window.BRMatchedAudio.levels(audioMixer); window.BRMatchedAudio.sync(); return; }
  const bgmMenu = document.getElementById('bgm-menu'); const bgmBattle = document.getElementById('bgm-battle'); const ambArena = document.getElementById('amb-arena');
  let effectiveMusicVol = audioMixer.master * audioMixer.music; let effectiveAmbVol = audioMixer.master * audioMixer.ambience;
  if (bgmMenu) bgmMenu.volume = Math.max(0, Math.min(1, effectiveMusicVol)); if (bgmBattle) bgmBattle.volume = Math.max(0, Math.min(1, effectiveMusicVol)); if (ambArena) ambArena.volume = Math.max(0, Math.min(1, effectiveAmbVol));
}

function manageBgmState() {
  if (window.BRMatchedAudio) { window.BRMatchedAudio.levels(audioMixer); window.BRMatchedAudio.sync(); return; }
  const bgmMenu = document.getElementById('bgm-menu'); const bgmBattle = document.getElementById('bgm-battle'); const ambArena = document.getElementById('amb-arena');
  const arenaEl = document.getElementById('arena-screen');
  const isArenaActive = arenaEl ? arenaEl.classList.contains('active') : false;
  if (audioMixer.master === 0 || audioMixer.music === 0) { if (bgmMenu) bgmMenu.pause(); if (bgmBattle) bgmBattle.pause(); } else {
    try { if (isArenaActive) { if (bgmMenu) bgmMenu.pause(); if (bgmBattle && bgmBattle.paused) bgmBattle.play().catch(()=>{}); }
      else { if (bgmBattle) bgmBattle.pause(); if (bgmMenu && bgmMenu.paused) bgmMenu.play().catch(()=>{}); } } catch(e) {}
  }
  if (ambArena) { if (audioMixer.master === 0 || audioMixer.ambience === 0 || !isArenaActive) ambArena.pause(); else if (ambArena.paused) ambArena.play().catch(()=>{}); }
}

function playSoundEffect(soundFilename, fallbackFreq = 440, fallbackType = 'sine', duration = 0.12) {
  if (window.BRMatchedAudio) return window.BRMatchedAudio.playEffect(soundFilename, () => playTone(fallbackFreq, fallbackType, duration, audioMixer.master * audioMixer.sfx));
  if (window.BRMatchedOptions && !window.BRMatchedOptions.allowedSound(soundFilename)) return;
  let effectiveSfxVol = audioMixer.master * audioMixer.sfx; if (effectiveSfxVol === 0) return; initAudio();
  if (soundFilename) {
    let audio = new Audio(`SONS/SFX/${soundFilename}`); audio.volume = Math.max(0, Math.min(1, effectiveSfxVol));
    let playPromise = audio.play(); if (playPromise !== undefined) { playPromise.catch(() => { playTone(fallbackFreq, fallbackType, duration, effectiveSfxVol); }); return; }
  }
  playTone(fallbackFreq, fallbackType, duration, effectiveSfxVol);
}

function playTone(freq, type = 'sine', duration = 0.12, vol = 1.0) {
  let effectiveVol = vol; if (effectiveVol === 0) return;
  const now = performance.now(); if (now - lastAudioTime < 50) return; lastAudioTime = now;
  try {
    if (!globalAudioCtx) initAudio(); if (!globalAudioCtx) return;
    const osc = globalAudioCtx.createOscillator(); const gain = globalAudioCtx.createGain();
    let gainLevel = 0.15 * effectiveVol; osc.type = type; osc.frequency.setValueAtTime(freq, globalAudioCtx.currentTime);
    gain.gain.setValueAtTime(gainLevel, globalAudioCtx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, globalAudioCtx.currentTime + duration);
    osc.connect(gain); gain.connect(globalAudioCtx.destination); osc.start(); osc.stop(globalAudioCtx.currentTime + duration);
  } catch(e) {}
}

function playTestSFX() { playSoundEffect('card_draw.mp3', 600, 'triangle', 0.2); }
function initAudio() { try { if (!globalAudioCtx && window.AudioContext) globalAudioCtx = new AudioContext(); if (globalAudioCtx && globalAudioCtx.state === 'suspended') globalAudioCtx.resume(); manageBgmState(); } catch(e){} }

// Arte limpa nas cartas (sem texto HTML por cima)
function renderCardHTML(card, currentFighterId) {
  return ``;
}

function brmEscapeCardText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function brmResolveCardWhoLabel(card, ownerId) {
  const hero = (typeof HEROES_DATA !== 'undefined') ? HEROES_DATA.find(h => h.id === ownerId) : null;
  if (!card) return 'Qualquer';
  if (card.who === 'HERO') {
    if (ownerId === 'jekyll') {
      if (card.form === 'JEKYLL') return 'Dr. Jekyll';
      if (card.form === 'HYDE') return 'Sr. Hyde';
    }
    return hero?.name || 'Herói';
  }
  if (card.who === 'SIDEKICK') return hero?.sidekick?.name || 'Ajudante';
  return 'Qualquer';
}

function brmFormatCardDescHTML(rawDesc) {
  let text = String(rawDesc || '').trim();
  if (!text) return '<span class="brm-reader-empty">Sem efeito adicional.</span>';
  // Normaliza abreviações antigas para o padrão completo em português
  text = text
    .replace(/\bINSTANTÂNEO\s*:/gi, 'INSTANTÂNEO:')
    .replace(/\bDURANTE O COMBATE\s*:/gi, 'DURANTE O COMBATE:')
    .replace(/\bAPÓS O COMBATE\s*:/gi, 'APÓS O COMBATE:')
    .replace(/\bDURANTE\s*:(?!\s*O COMBATE)/gi, 'DURANTE O COMBATE:')
    .replace(/\bAPÓS\s*:(?!\s*O COMBATE)/gi, 'APÓS O COMBATE:');
  let html = brmEscapeCardText(text);
  // Quebra limpa antes de um segundo/terceiro gatilho na mesma carta
  html = html.replace(/\s+(?=(?:INSTANTÂNEO|DURANTE O COMBATE|APÓS O COMBATE):)/g, '<br>');
  html = html
    .replace(/INSTANTÂNEO:/g, '<span class="brm-kw brm-kw-instant">INSTANTÂNEO:</span>')
    .replace(/DURANTE O COMBATE:/g, '<span class="brm-kw brm-kw-during">DURANTE O COMBATE:</span>')
    .replace(/APÓS O COMBATE:/g, '<span class="brm-kw brm-kw-after">APÓS O COMBATE:</span>')
    .replace(/\[(LOBO|FLOR|LÂMINAS|CORINGA)\]/g, '<span class="brm-kw-basket">[$1]</span>');
  return html;
}

function brmBuildCardReaderHTML(card, ownerId, variant = 'zoom') {
  if (!card || card.hidden) return '';
  const typeMeta = {
    ATAQUE:   { label: 'ATAQUE',   cls: 'atk', icon: '⚔️' },
    DEFESA:   { label: 'DEFESA',   cls: 'def', icon: '🛡️' },
    VERSATIL: { label: 'VERSÁTIL', cls: 'ver', icon: '⚔️🛡️' },
    ESQUEMA:  { label: 'ESQUEMA',  cls: 'sch', icon: '⚡' }
  }[card.type] || { label: card.type || 'CARTA', cls: 'ver', icon: '🃏' };
  const title = brmEscapeCardText(card.titlePt || card.name || 'Carta');
  const whoLabel = brmEscapeCardText(brmResolveCardWhoLabel(card, ownerId));
  const boostVal = Number(card.boost ?? 0);
  const valPill = card.type === 'ESQUEMA'
    ? `<span class="brm-reader-stat">⚡ Esquema</span>`
    : `<span class="brm-reader-stat"><b>${typeMeta.icon} ${Number(card.val ?? 0)}</b></span>`;
  const boostPill = `<span class="brm-reader-stat">⚡ Reforço <b>+${boostVal}</b></span>`;
  const whoPill = `<span class="brm-reader-stat">👤 ${whoLabel}</span>`;
  const qtyPill = (variant === 'inspect' && card.count)
    ? `<span class="brm-reader-stat">📚 ×${card.count}</span>`
    : '';
  const descHtml = brmFormatCardDescHTML(card.desc);
  const footer = variant === 'inspect'
    ? `<div class="brm-reader-foot">Clique fora da carta para fechar</div>`
    : '';
  const wrapClass = variant === 'zoom' ? 'brm-card-reader-panel brm-card-reader-zoom' : '';
  const inner = `
    <div class="brm-reader-head">
      <span class="brm-reader-type brm-type-${typeMeta.cls}">${typeMeta.label}</span>
      <div class="brm-reader-title">${title}</div>
    </div>
    <div class="brm-reader-stats">${valPill}${boostPill}${whoPill}${qtyPill}</div>
    <div class="brm-reader-desc">${descHtml}</div>
    ${footer}
  `;
  return wrapClass ? `<div class="${wrapClass}" aria-hidden="true">${inner}</div>` : inner;
}

function brmBuildAbilityReaderHTML(heroId) {
  const hero = (typeof HEROES_DATA !== 'undefined') ? HEROES_DATA.find(h => h.id === heroId) : null;
  if (!hero) return '';
  const rangeLabel = Number(hero.range) > 1 ? 'À Distância' : 'Corpo a Corpo';
  const sidekickLabel = hero.sidekick
    ? `${hero.sidekick.name}${hero.sidekick.count > 1 ? ` (×${hero.sidekick.count})` : ''}${hero.sidekick.hp ? ` · ${hero.sidekick.hp} PV` : ''}`
    : 'Sem ajudante';
  return `
    <div class="brm-reader-head">
      <span class="brm-reader-type brm-type-ability">HABILIDADE ESPECIAL</span>
      <div class="brm-reader-title">${brmEscapeCardText(hero.name)}</div>
    </div>
    <div class="brm-reader-stats">
      <span class="brm-reader-stat">❤️ Vida <b>${hero.hp}</b></span>
      <span class="brm-reader-stat">👣 Mov <b>${hero.move}</b></span>
      <span class="brm-reader-stat">🎯 ${rangeLabel}</span>
    </div>
    <div class="brm-reader-desc">${brmFormatCardDescHTML(hero.passive)}</div>
    <div class="brm-reader-sub">🛡️ Ajudante: <b>${brmEscapeCardText(sidekickLabel)}</b></div>
    <div class="brm-reader-foot">Clique fora para fechar</div>
  `;
}

function showCardPreview(card, ownerId) {
  if (localHandLocked()) return;
  if (isMapEditorActive) return;
  const preview = document.getElementById('card-zoom-preview');
  if (!preview) return;
  const resolvedOwnerId = ownerId || (activePlayer === 1 ? fighter1?.id : fighter2?.id);
  preview.className = `deck-card ${card.type}`;
  preview.style.backgroundImage = formatCardUrl(card.img);
  const b5ZoomHtml = (typeof brm5BuildCardZoomBonusesHtml === 'function')
    ? brm5BuildCardZoomBonusesHtml(card, resolvedOwnerId)
    : '';
  const readerHtml = brmBuildCardReaderHTML(card, resolvedOwnerId, 'zoom');
  preview.innerHTML = renderCardHTML(card, resolvedOwnerId) + b5ZoomHtml + readerHtml;
  preview.classList.add('visible');
}

function hideCardPreview() {
  const preview = document.getElementById('card-zoom-preview');
  if (preview) preview.classList.remove('visible');
}

function inspectCard(card, ownerId) {
  if (localHandLocked()) return;
  hideCardPreview(); playSoundEffect('card_open.mp3', 600, 'sine', 0.1);
  const modal = document.getElementById('card-inspect-modal');
  const container = document.getElementById('inspect-card-container');
  const resolvedOwnerId = ownerId || (activePlayer === 1 ? fighter1?.id : fighter2?.id);
  container.className = `deck-card ${card.type}`;
  container.style.backgroundImage = formatCardUrl(card.img);
  container.innerHTML = renderCardHTML(card, resolvedOwnerId);
  const reader = document.getElementById('inspect-card-reader');
  if (reader) {
    reader.innerHTML = brmBuildCardReaderHTML(card, resolvedOwnerId, 'inspect');
    reader.hidden = !reader.innerHTML;
  }
  modal.classList.add('active');
}
function closeInspectModal() { playSoundEffect('click.mp3', 300, 'sine', 0.08); document.getElementById('card-inspect-modal').classList.remove('active'); }

// ==========================================
// FUNÇÕES DE TABULEIRO E ENTIDADES
// ==========================================
function drawBoardSvg() {
  const svg = document.getElementById('board-svg'); if (!svg) return;
  svg.innerHTML = '';
  if (typeof BOARD_EDGES === 'undefined' || typeof BOARD_NODES === 'undefined') return;
  BOARD_EDGES.forEach(([a, b], edgeIdx) => {
    const n1 = BOARD_NODES[a], n2 = BOARD_NODES[b];
    if (!n1 || !n2) return;
    const shadowLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    shadowLine.setAttribute('x1', n1.x); shadowLine.setAttribute('y1', n1.y); shadowLine.setAttribute('x2', n2.x); shadowLine.setAttribute('y2', n2.y);
    shadowLine.setAttribute('stroke', 'rgba(0,0,0,0.85)'); shadowLine.setAttribute('stroke-width', '6'); svg.appendChild(shadowLine);
    
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', n1.x); line.setAttribute('y1', n1.y); line.setAttribute('x2', n2.x); line.setAttribute('y2', n2.y);
    line.setAttribute('stroke', isMapEditorActive ? '#38bdf8' : '#e2e8f0');
    line.setAttribute('stroke-width', isMapEditorActive ? '3.5' : '2.5');
    line.setAttribute('stroke-dasharray', '7,5');
    svg.appendChild(line);

    if (isMapEditorActive) {
      const hitLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      hitLine.setAttribute('x1', n1.x); hitLine.setAttribute('y1', n1.y); hitLine.setAttribute('x2', n2.x); hitLine.setAttribute('y2', n2.y);
      hitLine.setAttribute('stroke', 'rgba(255,255,255,0.012)'); hitLine.setAttribute('stroke-width', '20'); hitLine.setAttribute('pointer-events','stroke'); hitLine.classList.add('edge-hitbox');
      hitLine.oncontextmenu = (e) => {
        e.preventDefault(); e.stopPropagation();
        const now = performance.now();
        if (lastRightClickEdgeIdx === edgeIdx && (now - lastRightClickEdgeTime) < 750) {
          BOARD_EDGES.splice(edgeIdx, 1); lastRightClickEdgeIdx = null; lastRightClickEdgeTime = 0; playSoundEffect('discard.mp3', 220, 'sawtooth', 0.14);
          setBannerLog(`🗑️ Linha REMOVIDA entre a Casa #${a + 1} e a Casa #${b + 1}! (Total: ${BOARD_EDGES.length} linhas)`, 'sys', true);
          rebuildGraph(); drawBoardSvg(); updateArenaUI(); saveCalibratedMap();
        } else {
          lastRightClickEdgeIdx = edgeIdx; lastRightClickEdgeTime = now; playSoundEffect('click.mp3', 360, 'sine', 0.06);
          setBannerLog(`⚠️ Dê mais 1 clique rápido com o botão direito nesta linha (#${a + 1} ↔ #${b + 1}) para removê-la!`, 'sys', true);
        }
      };
      svg.appendChild(hitLine);
    }
  });
  // Beta 5.0 — Setas direcionais de Terreno Elevado (+1 ATK) nos Jardins Suspensos
  const activeArenaObj = (typeof ARENAS_DATA !== 'undefined' && activeArenaId) ? ARENAS_DATA[activeArenaId] : null;
  if (activeArenaObj && Array.isArray(activeArenaObj.highGroundEdges) && activeArenaObj.highGroundEdges.length) {
    const ns = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(ns, 'defs');
    const marker = document.createElementNS(ns, 'marker');
    marker.setAttribute('id', 'b5-hg-arrow-head');
    marker.setAttribute('markerWidth', '7'); marker.setAttribute('markerHeight', '7');
    marker.setAttribute('refX', '5.5'); marker.setAttribute('refY', '3.5');
    marker.setAttribute('orient', 'auto');
    const poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', '0 0, 7 3.5, 0 7');
    poly.setAttribute('fill', '#fbbf24');
    marker.appendChild(poly);
    defs.appendChild(marker);
    svg.appendChild(defs);
    activeArenaObj.highGroundEdges.forEach(([fromId, toId]) => {
      const a = BOARD_NODES[fromId], b = BOARD_NODES[toId];
      if (!a || !b) return;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const padStart = Math.min(20, dist * 0.25);
      const padEnd = Math.min(24, dist * 0.3);
      const x1 = a.x + (dx / dist) * padStart, y1 = a.y + (dy / dist) * padStart;
      const x2 = b.x - (dx / dist) * padEnd, y2 = b.y - (dy / dist) * padEnd;
      const hgLine = document.createElementNS(ns, 'line');
      hgLine.setAttribute('x1', x1.toFixed(1)); hgLine.setAttribute('y1', y1.toFixed(1));
      hgLine.setAttribute('x2', x2.toFixed(1)); hgLine.setAttribute('y2', y2.toFixed(1));
      hgLine.setAttribute('stroke', '#fbbf24');
      hgLine.setAttribute('stroke-width', '3.5');
      hgLine.setAttribute('marker-end', 'url(#b5-hg-arrow-head)');
      hgLine.setAttribute('opacity', '0.92');
      svg.appendChild(hgLine);
    });
  }
}

function getFighterAt(cellId) {
  if (cellId < 0) return null;
  if (fighter1.hp > 0 && fighter1.pos === cellId) return { player: 1, obj: fighter1, isHero: true, owner: fighter1 };
  if (fighter2.hp > 0 && fighter2.pos === cellId) return { player: 2, obj: fighter2, isHero: true, owner: fighter2 };
  let sk1 = fighter1.sidekicks?.find(s => s.hp > 0 && s.pos === cellId); if (sk1) return { player: 1, obj: sk1, isHero: false, owner: fighter1 };
  let sk2 = fighter2.sidekicks?.find(s => s.hp > 0 && s.pos === cellId); if (sk2) return { player: 2, obj: sk2, isHero: false, owner: fighter2 };
  return null;
}

function getAllMyFighters(playerNum) {
  let p = playerNum === 1 ? fighter1 : fighter2; let arr = [];
  if (p.hp > 0 && !p.vanished && p.pos >= 0) arr.push({ player: playerNum, obj: p, isHero: true, owner: p });
  if (p.sidekicks) p.sidekicks.forEach(sk => { if (sk.hp > 0 && sk.pos >= 0) arr.push({ player: playerNum, obj: sk, isHero: false, owner: p }); });
  return arr;
}
function isNodeOccupied(nodeId) { return getFighterAt(nodeId) !== null; }
function killSidekick(sk, suppressVisual = false) {
  if (!sk) return;
  const lastPosition = sk.pos;
  // O efeito usa a última casa conhecida; não altera o combate nem a remoção.
  if (!suppressVisual && lastPosition >= 0) { window.BRMatchedFinalFX?.eliminate(lastPosition); window.BRMatchedPolishFX?.sidekickKO(lastPosition); }
  sk.hp = 0;
  sk.pos = -1;
  if (typeof brm5OnSidekickKilled === 'function') brm5OnSidekickKilled(sk);
}

function onNodeLeftClick(cellId) {
  if (!isMapEditorActive) return;
  edgeDelSourceNode = null;
  if (edgeSourceNode === null) {
    edgeSourceNode = cellId; playSoundEffect('click.mp3', 550, 'sine', 0.1);
    setBannerLog(`🟣 Casa #${cellId + 1} selecionada! Clique em outra casa para criar a conexão.`, 'sys', true); updateArenaUI();
  } else if (edgeSourceNode === cellId) {
    edgeSourceNode = null; playSoundEffect('click.mp3', 300, 'sine', 0.08); setBannerLog(`Seleção cancelada.`, 'sys', true); updateArenaUI();
  } else {
    let u = Math.min(edgeSourceNode, cellId); let v = Math.max(edgeSourceNode, cellId);
    let exists = BOARD_EDGES.some(([a, b]) => (a === u && b === v) || (a === v && b === u));
    if (!exists) {
      BOARD_EDGES.push([u, v]); playSoundEffect('confirm.mp3', 700, 'triangle', 0.14);
      setBannerLog(`✅ Linha ADICIONADA entre #${u + 1} e #${v + 1}!`, 'sys', true); rebuildGraph(); drawBoardSvg(); saveCalibratedMap();
    } else { playSoundEffect('error.mp3', 240, 'sawtooth', 0.1); setBannerLog(`⚠️ Já existe linha!`, 'sys', true); }
    edgeSourceNode = null; updateArenaUI();
  }
}

function onNodeLeftDblClick(cellId) { /* Compatibilidade: dois cliques não são necessários. */ }
function onNodeRightClick(e, cellId) {
  if (!isMapEditorActive) return;
  e.preventDefault(); e.stopPropagation(); const now = performance.now();
  if (lastRightClickNodeId === cellId && (now - lastRightClickNodeTime) < 450) {
    lastRightClickNodeId = null; lastRightClickNodeTime = 0; edgeSourceNode = null;
    if (edgeDelSourceNode === null) {
      edgeDelSourceNode = cellId; playSoundEffect('click.mp3', 380, 'sawtooth', 0.1);
      setBannerLog(`🔴 Casa #${cellId + 1} marcada! 2x Clique Dir na 2ª para REMOVER linha.`, 'sys', true); updateArenaUI();
    } else if (edgeDelSourceNode === cellId) {
      edgeDelSourceNode = null; playSoundEffect('click.mp3', 250, 'sine', 0.08); setBannerLog(`Seleção de remoção cancelada.`, 'sys', true); updateArenaUI();
    } else {
      let u = Math.min(edgeDelSourceNode, cellId); let v = Math.max(edgeDelSourceNode, cellId);
      let idx = BOARD_EDGES.findIndex(([a, b]) => (a === u && b === v) || (a === v && b === u));
      if (idx >= 0) {
        BOARD_EDGES.splice(idx, 1); playSoundEffect('discard.mp3', 200, 'sawtooth', 0.15);
        setBannerLog(`🗑️ Linha REMOVIDA entre #${u + 1} e #${v + 1}!`, 'sys', true); rebuildGraph(); drawBoardSvg(); saveCalibratedMap();
      } else { playSoundEffect('error.mp3', 180, 'sawtooth', 0.1); setBannerLog(`⚠️ Não existe linha.`, 'sys', true); }
      edgeDelSourceNode = null; updateArenaUI();
    }
  } else { lastRightClickNodeId = cellId; lastRightClickNodeTime = now; }
}

// V86.1 — movimento pelo grafo, respeitando todas as casas do trajeto.
// Pode atravessar aliados, mas nunca adversários; o destino deve estar vazio.
// A mesma busca é usada pelas casas verdes, por cliques, arrasto e pela IA.
function getLegalMovementRoutes(fighterObj, maxDist, movingPlayerNum, ignoreEnemies = false) {
  const routes = new Map();
  if (!fighterObj || !Number.isInteger(fighterObj.pos) || fighterObj.pos < 0 ||
      !Number.isFinite(maxDist) || maxDist <= 0) return routes;
  const start = fighterObj.pos;
  const visited = new Set([start]);
  const queue = [{ id:start, path:[start] }];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (current.path.length - 1 >= maxDist) continue;
    // Homem Invisível: apenas o HERÓI pode tratar duas névoas como adjacentes
    // ao mover. A névoa não cria adjacência para ataques ou efeitos.
    const fogOwner=[fighter1,fighter2].find(o=>o?.id==='invisible'&&o===fighterObj);
    const fogLinks=fogOwner?.fogNodes?.includes(current.id)
      ? fogOwner.fogNodes.filter(id=>id!==current.id) : [];
    // Passagens Secretas (ex.: Mansão Baskerville): espaços marcados com secretPassage
    // são adjacentes entre si APENAS para movimento (1 passo), nunca para ataques ou efeitos.
    const secretList=(typeof BOARD_NODES!=='undefined'&&Array.isArray(BOARD_NODES))
      ? BOARD_NODES.filter(n=>n&&n.secretPassage).map(n=>n.id) : [];
    const secretLinks=secretList.includes(current.id)
      ? secretList.filter(id=>id!==current.id) : [];
    for (const neighbor of [...new Set([...(ADJ_LIST[current.id] || []),...fogLinks,...secretLinks])]) {
      if (visited.has(neighbor)) continue;
      const occupant = getFighterAt(neighbor);
      // Mesmo que haja um destino livre atrás dele, não se atravessa um inimigo.
      if (occupant && !ignoreEnemies && occupant.player !== movingPlayerNum) continue;
      visited.add(neighbor);
      const path = current.path.concat(neighbor);
      if (!occupant && neighbor !== start) routes.set(neighbor, path);
      // Casas de aliados podem servir de passagem, mas não de destino.
      queue.push({ id:neighbor, path });
    }
  }
  return routes;
}

function getValidMoves(fighterObj, maxDist, movingPlayerNum, ignoreEnemies = false) {
  return [...getLegalMovementRoutes(fighterObj, maxDist, movingPlayerNum, ignoreEnemies).keys()];
}

// Regra de exaustão (Unmatched): uma compra obrigatória com baralho vazio
// causa 2 de dano a CADA combatente vivo do mesmo jogador, simultaneamente.
function applyExhaustion(fighter) {
  const affected = [fighter, ...(fighter.sidekicks || [])]
    .filter(unit => unit && unit.hp > 0 && unit.pos >= 0);
  const snapshots = affected.map(unit => ({ unit, position: unit.pos, hpBefore: unit.hp }));
  const victimTag = fighter === fighter1 ? 'p1' : (fighter === fighter2 ? 'p2' : 'sys');
  // Aplicar o dano a todos antes de remover ajudantes ou testar vitória.
  for (const {unit} of snapshots) unit.hp = Math.max(0, unit.hp - 2);
  for (const {unit, position, hpBefore} of snapshots) {
    const dealt = Math.max(0, hpBefore - unit.hp);
    spawnFloatingText(position, '-2', '#ef4444');
    triggerCellAnimation(position, 'damage-anim');
    if (dealt > 0 && typeof addBattleLog === 'function') {
      addBattleLog(`💥 DANO DE EXAUSTÃO: ${unit.name} sofreu ${dealt} de dano por baralho vazio (${hpBefore} → ${unit.hp} PV).`, victimTag);
    }
    if (!unit.isHero && unit.hp === 0) killSidekick(unit);
    if (typeof brm4OnUnitDamaged === 'function') brm4OnUnitDamaged(unit, 2);
  }
  lastDefeatByExhaustion = fighter1.hp <= 0 || fighter2.hp <= 0;
  if (lastDefeatByExhaustion) window.BRMatchedOptimizeFX?.ending('exhaustion');
  setBannerLog(`⚠️ EXAUSTÃO! ${fighter.name} não pôde comprar uma carta: todos os seus combatentes sofreram 2 de dano.`, 'sys');
  window.BRMatchedFX?.exhaust?.(fighter === fighter1 ? 1 : 2, snapshots.map(item => item.position));
  playSoundEffect('exhaustion.mp3', 180, 'sawtooth', 0.3);
  if (checkGameWinner()) {
    clearTimeout(turnTransitionTimer);
    clearTimeout(aiTimer);
    return false;
  }
  return true;
}

function drawCard(fighter, silent = false) {
  if (fighter.hp <= 0) return false;
  if (fighter.deck.length === 0) return applyExhaustion(fighter);
  const isOnlineMaskedOpp = currentGameMode === 'online' && (
    fighter.deck.some(c => c && c.hidden) || fighter.hand.some(c => c && c.hidden)
  );
  // Conferir as cópias já em jogo antes de comprar, inclusive em salvamentos antigos.
  if (!isOnlineMaskedOpp && typeof window !== 'undefined' && window.BRMatchedCardAudit) {
    try {
      const heroDef = HEROES_DATA.find(h => h.id === fighter.id);
      window.BRMatchedCardAudit.validateInventory(heroDef, [fighter.deck, fighter.hand, fighter.discard]);
    } catch (e) {
      console.error('[BRMATCHED] Compra interrompida — inventário de cartas inválido:', e);
      if (typeof setBannerLog === 'function') setBannerLog('⚠️ Quantidade de cartas inconsistente. Inicie uma nova partida para corrigir o baralho.', 'sys', true);
      return false;
    }
  }
  fighter.hand.push(fighter.deck.pop());
  if (isOnlineMaskedOpp && typeof brmOnlineQueueOpponentOp === 'function') {
    brmOnlineQueueOpponentOp({ type: 'draw', count: 1 });
  }
  if (!silent) {
    playSoundEffect('card_draw.mp3', 520, 'sine', 0.08);
    // Não representar a compra secreta do bot na mão visível do humano.
    if (currentGameMode !== 'solo' || fighter === fighter1) window.BRMatchedFX?.draw(fighter);
  }
  return true;
}

function getSidekickHUD(fighter) {
  if (!fighter.sidekick) return ''; let alive = (fighter.sidekicks || []).filter(s => s.hp > 0 && s.pos >= 0);
  if (alive.length === 0 && interactionState !== 'SETUP_SIDEKICKS' && interactionState !== 'SETUP_ALICE_SIZE' && interactionState !== 'SETUP_FOG' && interactionState !== 'SETUP_MULLIGAN') return `<span style="font-size:10px; color:var(--accent-red); margin-left:6px;">(☠️ ${fighter.sidekick.name})</span>`;
  const lifeSummary = fighter.id === 'robinhood' ? '' : ` ❤️${alive.reduce((sum, s) => sum + s.hp, 0)}`;
  return `<span style="font-size:11px; color:#aaa; margin-left:6px; font-weight:normal;">| ${fighter.sidekick.name} (x${alive.length})${lifeSummary}</span>`;
}
function getManeuverMaxDist(actor) {
  const base = (actor.owner.move || 2) + (actor.owner.id === 'sinbad' ? countVoyages(actor.owner) : 0) + currentManeuverBoostBonus;
  const spent = (actor && currentManeuverActor && actor.obj === currentManeuverActor.obj) ? currentManeuverActorDoorSpent : 0;
  return Math.max(0, base - spent);
}


// ====================================================
// MODAIS ESPECIAIS (CARTAS)
// ====================================================
function openProphecyModal(owner, cards) {
  if (ensureLocalPrivateEffectViewer(owner === fighter1 ? 1 : 2, () => openProphecyModal(owner, cards))) return;
  playSoundEffect('card_open.mp3', 650, 'sine', 0.15);
  prophecySelected = []; prophecyAvailable = cards;
  let modal = document.getElementById('prophecy-modal');
  const container = document.getElementById('prophecy-cards-container'); container.innerHTML = '';
  
  cards.forEach((card) => {
    let cardEl = document.createElement('div'); cardEl.className = `deck-card ${card.type}`;
    if (card.img) cardEl.style.backgroundImage = formatCardUrl(card.img);
    cardEl.innerHTML = renderCardHTML(card, owner.id);
    
    cardEl.onclick = () => {
      if (prophecySelected.includes(card)) return;
      prophecySelected.push(card);
      cardEl.style.borderColor = 'var(--accent-green)'; cardEl.style.boxShadow = '0 0 15px var(--accent-green)';
      
      let targetKeep = Math.min(2, prophecyAvailable.length);
      if (prophecySelected.length >= targetKeep) {
         owner.hand.push(...prophecySelected);
         let remaining = prophecyAvailable.filter(c => !prophecySelected.includes(c));
         owner.deck.push(...remaining);
         modal.classList.remove('active'); releaseLocalPrivateEffectViewer(); playSoundEffect('confirm.mp3', 600, 'sine', 0.1);
         addBattleLog(`🔮 Profecia resolvida por ${owner.name}. ${prophecySelected.length} carta(s) na mão, resto no topo!`, activePlayer === 1 ? 'p1' : 'p2');
         updateArenaUI(); if (!checkGameWinner() && actionsLeft <= 0) checkHandLimitBeforeEndTurn();
      }
    };
    container.appendChild(cardEl);
  });
  modal.classList.add('active');
}

let pendingInspectHandCallback = null;
function openInspectHandModal(targetOwner, customTitle = '👁️ OLHAR A MÃO DO OPONENTE', onClose = null, viewerPlayer = activePlayer) {
  if (ensureLocalPrivateEffectViewer(viewerPlayer, () => openInspectHandModal(targetOwner, customTitle, onClose, viewerPlayer))) return;
  const modal = document.getElementById('inspect-hand-modal'); const grid = document.getElementById('inspect-hand-grid');
  const done = typeof onClose === 'function' ? onClose : () => processNextPostCombatMove();
  if (!modal || !grid || targetOwner.hand.length === 0) {
    addBattleLog(`👁️ A mão de ${targetOwner.name} está vazia!`, 'sys');
    setBannerLog(`👁️ ${customTitle}: a mão de ${targetOwner.name} está vazia!`, 'sys', true);
    done(); return;
  }
  const renderInspectCards = (cardsList) => {
    const header = modal.querySelector?.('.discard-modal-header');
    if (header) header.textContent = customTitle;
    pendingInspectHandCallback = typeof onClose === 'function' ? onClose : null;
    playSoundEffect('card_open.mp3', 550, 'sine', 0.12); grid.innerHTML = '';
    (cardsList || []).forEach((card) => {
      const cardEl = document.createElement('div'); cardEl.className = `deck-card ${card.type} discard-card-item`;
      if (card.img) cardEl.style.backgroundImage = formatCardUrl(card.img);
      cardEl.innerHTML = renderCardHTML(card, targetOwner.id); cardEl.onclick = () => inspectCard(card, targetOwner.id);
      grid.appendChild(cardEl);
    });
    modal.classList.add('active');
  };
  if (currentGameMode === 'online' && targetOwner.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
    window.BRMatchedOnline.peekOpponentHand(customTitle).then(realHand => {
      renderInspectCards(Array.isArray(realHand) && realHand.length ? realHand : targetOwner.hand);
    }).catch(() => renderInspectCards(targetOwner.hand));
    return;
  }
  renderInspectCards(targetOwner.hand);
}
function brm3RevealOpponentHand(viewerPlayer, targetOwner, title, done) {
  const proceed = () => {
    const human = currentGameMode === 'multi' || (currentGameMode === 'online' ? (viewerPlayer === onlineMySeat) : (viewerPlayer === 1));
    if (human && v59CanUseDirectBoardPick(viewerPlayer)) {
      openInspectHandModal(targetOwner, `👁️ ${title}`, done, viewerPlayer);
      return;
    }
    addBattleLog(`👁️ ${title}: ${targetOwner.name} revelou a mão (${targetOwner.hand.length} carta(s)).`, viewerPlayer === 1 ? 'p1' : 'p2');
    done();
  };
  if (typeof brm6CheckRevealHandCancel === 'function') {
    brm6CheckRevealHandCancel(viewerPlayer, targetOwner, title, proceed, done);
    return;
  }
  proceed();
}
function closeInspectHandModal() {
  releaseLocalPrivateEffectViewer();
  playSoundEffect('click.mp3', 300, 'sine', 0.08);
  const modal = document.getElementById('inspect-hand-modal');
  if (modal) modal.classList.remove('active');
  const cb = pendingInspectHandCallback;
  pendingInspectHandCallback = null;
  if (cb) cb(); else processNextPostCombatMove();
}

function openLookingGlassModal(owner) {
  if (ensureLocalPrivateEffectViewer(owner === fighter1 ? 1 : 2, () => openLookingGlassModal(owner))) return;
  pendingLookingGlassOwner = owner; lookingGlassChoices = []; const modal = document.getElementById('looking-glass-modal');
  if (!modal) { const healed = Math.max(0, Math.min(owner.maxHp, owner.hp + 3) - owner.hp); owner.hp += healed; if (healed) { playSoundEffect('healing.mp3'); window.BRMatchedFX?.heal?.(owner.pos, healed); } for(let i=0; i<2; i++) drawCard(owner); updateArenaUI(); return; }
  ['draw', 'heal', 'teleport'].forEach(opt => { const btn = document.getElementById(`lg-opt-${opt}`); if (btn) btn.style.borderColor = '#000'; });
  document.getElementById('btn-confirm-lg').style.display = 'none'; modal.classList.add('active');
}
function toggleLookingGlassChoice(choice) {
  playSoundEffect('click.mp3', 500, 'sine', 0.1); const idx = lookingGlassChoices.indexOf(choice);
  if (idx >= 0) { lookingGlassChoices.splice(idx, 1); } else { if (lookingGlassChoices.length < 2) lookingGlassChoices.push(choice); }
  ['draw', 'heal', 'teleport'].forEach(opt => { const btn = document.getElementById(`lg-opt-${opt}`); if (btn) btn.style.borderColor = lookingGlassChoices.includes(opt) ? 'var(--accent-gold)' : '#000'; });
  const confirmBtn = document.getElementById('btn-confirm-lg'); if (confirmBtn) confirmBtn.style.display = lookingGlassChoices.length === 2 ? 'block' : 'none';
}
function confirmLookingGlassChoices() {
  const modal = document.getElementById('looking-glass-modal'); if (modal) modal.classList.remove('active');
  localPrivateEffectPlayer = 0; localPrivateEffectCallback = null;
  pendingLookingGlassPlayer = 0;
  if (interactionState === 'ONLINE_LOOKING_GLASS') interactionState = 'IDLE';
  const owner = pendingLookingGlassOwner || (activePlayer === 1 ? fighter2 : fighter1);
  if (lookingGlassChoices.includes('draw')) { for(let i=0; i<2; i++) drawCard(owner); addBattleLog(`🪞 Looking Glass: ${owner.name} comprou 2 cartas.`, owner === fighter1 ? 'p1' : 'p2'); }
  if (lookingGlassChoices.includes('heal')) { const healed = Math.max(0, Math.min(owner.maxHp, owner.hp + 3) - owner.hp); owner.hp += healed; if (healed) { spawnFloatingText(owner.pos, `+${healed}`, '#2ed573'); triggerCellAnimation(owner.pos, 'heal-anim'); playSoundEffect('healing.mp3'); window.BRMatchedFX?.heal?.(owner.pos, healed); } addBattleLog(`🪞 Looking Glass: ${owner.name} recuperou ${healed} de vida.`, owner === fighter1 ? 'p1' : 'p2'); }
  if (lookingGlassChoices.includes('teleport')) {
    if (owner === fighter1 || currentGameMode === 'multi' || currentGameMode === 'online') {
      pendingBewildermentChoice = false; pendingTeleportController = (owner === fighter1 ? 1 : 2); pendingTeleportUnit = owner; interactionState = 'LOOKING_GLASS_TELEPORT'; setBannerLog(`🪞 Looking Glass: Clique em QUALQUER espaço vazio para posicionar ${owner.name}!`, 'sys', true); updateArenaUI(); return;
    } else {
      let emptyNodes = BOARD_NODES.map(n => n.id).filter(id => !isNodeOccupied(id));
      if (emptyNodes.length > 0) { let oppPos = fighter1.pos; emptyNodes.sort((a,b) => calcDistance(b, oppPos) - calcDistance(a, oppPos)); owner.pos = emptyNodes[0]; addBattleLog(`🪞 Looking Glass: IA Alice colocou-se em outro espaço.`, 'p2'); }
    }
  }
  updateArenaUI(); brmOnlineResumeAfterEffect();
}

function openSnickerSnackModal(targetOwner) {
  if (ensureLocalPrivateEffectViewer(activePlayer, () => openSnickerSnackModal(targetOwner))) return;
  const modal = document.getElementById('opponent-hand-modal'); const grid = document.getElementById('opponent-hand-grid');
  if (!modal || !grid || targetOwner.hand.length === 0) {
    if (targetOwner.hand.length > 0) { let discarded = brmDiscardRandomFromVictim(targetOwner); window.BRMatchedFX?.forcedDiscard?.(targetOwner, fighter1, fighter2); addBattleLog(`🗡️ Snicker-Snack: Oponente descartou [${discarded?.name || '1 carta'}].`, 'sys'); }
    processNextPostCombatMove(); return;
  }
  const renderChoiceCards = (cardsList, isOnlinePeek = false) => {
    grid.innerHTML = '';
    cardsList.forEach((card, idx) => {
      const cardEl = document.createElement('div'); cardEl.className = `deck-card ${card.type} discard-card-item`;
      if (card.img) cardEl.style.backgroundImage = formatCardUrl(card.img);
      cardEl.innerHTML = renderCardHTML(card, targetOwner.id);
      cardEl.onclick = () => {
        const localRemoved = targetOwner.hand.splice(idx, 1)[0];
        if (isOnlinePeek || (currentGameMode === 'online' && localRemoved?.hidden)) {
          brmOnlineQueueOpponentOp({ type: 'discardIndex', index: idx });
        } else {
          const discCard = localRemoved || card;
          targetOwner.discard.push(discCard);
          if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(targetOwner, discCard, 'Snicker-Snack');
        }
        window.BRMatchedFX?.forcedDiscard?.(targetOwner, fighter1, fighter2); playSoundEffect('discard.mp3', 300, 'square', 0.15); addBattleLog(`🗡️ Snicker-Snack: Você escolheu e descartou [${card.titlePt || card.name}] da mão do oponente!`, activePlayer === 1 ? 'p1' : 'p2');
        modal.classList.remove('active'); releaseLocalPrivateEffectViewer(); updateArenaUI(); processNextPostCombatMove();
      };
      grid.appendChild(cardEl);
    });
    modal.classList.add('active');
  };
  if (currentGameMode === 'online' && targetOwner.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
    window.BRMatchedOnline.peekOpponentHand('Snicker-Snack').then(realHand => {
      renderChoiceCards(Array.isArray(realHand) ? realHand : targetOwner.hand, true);
    }).catch(() => renderChoiceCards(targetOwner.hand, false));
    return;
  }
  renderChoiceCards(targetOwner.hand, false);
}

const AVAILABLE_COLORS = ['purple', 'gold', 'green', 'red', 'blue', 'pink', 'brown', 'white'];
function getClickedSliceIndex(e, cellElement, divisions) {
  if (!divisions || divisions <= 1) return 0;
  const rect = cellElement.getBoundingClientRect(); const centerX = rect.left + rect.width / 2; const centerY = rect.top + rect.height / 2;
  const dx = e.clientX - centerX; const dy = e.clientY - centerY;
  if (divisions === 2) { return dy < 0 ? 0 : 1; } else if (divisions === 3) {
    let angleDeg = Math.atan2(dx, -dy) * (180 / Math.PI); if (angleDeg < 0) angleDeg += 360;
    if (angleDeg < 120) return 0; if (angleDeg < 240) return 1; return 2;
  }
  return 0;
}
function cycleNodeDivision(nodeId) {
  let node = BOARD_NODES[nodeId]; if (!node) return; node.divisions = (node.divisions || node.zones.length || 1); node.divisions = (node.divisions % 3) + 1;
  if (!node.colors || node.colors.length === 0) node.colors = [...node.zones];
  while (node.colors.length < node.divisions) { let nextDefault = AVAILABLE_COLORS[node.colors.length % AVAILABLE_COLORS.length]; node.colors.push(nextDefault); }
  node.colors = node.colors.slice(0, node.divisions); node.zones = [...node.colors];
  playSoundEffect('click.mp3', 500, 'sine', 0.1); setBannerLog(`🎨 Nó #${nodeId + 1} alterado para ${node.divisions} divisão(ões). Clique com Alt+Direito em cada fatia para mudar a cor!`, 'sys', true); updateArenaUI();
}
function cycleNodeColor(nodeId, segmentIndex = 0) {
  let node = BOARD_NODES[nodeId]; if (!node) return; let divs = node.divisions || node.zones.length || 1;
  if (!node.colors || node.colors.length === 0) node.colors = [...node.zones];
  while (node.colors.length < divs) { node.colors.push('purple'); }
  let safeIdx = Math.min(segmentIndex, divs - 1); let currentColor = node.colors[safeIdx] || 'purple'; let currIdx = AVAILABLE_COLORS.indexOf(currentColor); let nextColor = AVAILABLE_COLORS[(currIdx + 1) % AVAILABLE_COLORS.length];
  node.colors[safeIdx] = nextColor; node.zones = [...node.colors.slice(0, divs)];
  let posLabel = divs === 1 ? 'Inteira' : (divs === 2 ? (safeIdx === 0 ? 'Cima' : 'Baixo') : (safeIdx === 0 ? 'Direita/Topo' : (safeIdx === 1 ? 'Baixo' : 'Esquerda/Topo')));
  playSoundEffect('confirm.mp3', 600, 'sine', 0.1); setBannerLog(`🎨 Cor do Nó #${nodeId + 1} [Fatia ${safeIdx + 1} - ${posLabel}] alterada para ${nextColor.toUpperCase()}.`, 'sys', true); updateArenaUI();
}

// V98.4.1 — Fundos aleatórios da seleção: alterna automaticamente entre os cenários disponíveis.
// A pasta LAYOUT do usuário pode conter os arquivos em PNG, JPG, JPEG ou WEBP.
const brmSelectionBackgrounds = [
  ['fundo_seleção4', 'fundo_selecao4']
];
let brmSelectionBackgroundIndex = -1;
let brmSelectionBackgroundRequest = 0;
let brmSelectionBackgroundTimer = null;
const BRM_SELECTION_BG_INTERVAL_MS = 15000;
function brmSetSelectionBackground(index) {
  const screen = document.getElementById('hero-select-screen');
  const total = brmSelectionBackgrounds.length;
  if (!screen || !total) return;
  const wanted = ((index % total) + total) % total;
  brmSelectionBackgroundIndex = wanted;
  const request = ++brmSelectionBackgroundRequest;
  const candidates = brmSelectionBackgrounds[wanted].flatMap(name =>
    ['png', 'jpg', 'jpeg', 'webp'].map(ext => `LAYOUT/${name}.${ext}`));
  const previousBackground = screen.style.backgroundImage;
  function probe(i) {
    if (request !== brmSelectionBackgroundRequest) return;
    if (i >= candidates.length) {
      // Se a imagem adicional não estiver disponível, preserva o cenário principal.
      if (wanted !== 0) {
        brmSelectionBackgroundIndex = 0;
        brmSetSelectionBackground(0);
      } else if (previousBackground) {
        screen.style.backgroundImage = previousBackground;
      } else {
        screen.style.removeProperty('background-image');
      }
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (request !== brmSelectionBackgroundRequest) return;
      screen.style.backgroundImage = `url("${encodeURI(candidates[i])}")`;
      screen.dataset.fundoAtual = String(wanted + 1);
    };
    img.onerror = () => probe(i + 1);
    img.src = encodeURI(candidates[i]);
  }
  probe(0);
}
function brmRandomSelectionBackground() {
  const total = brmSelectionBackgrounds.length;
  if (!total) return;
  if (total === 1) { brmSetSelectionBackground(0); return; }
  const pool = [];
  for (let i = 0; i < total; i++) {
    if (i !== brmSelectionBackgroundIndex) pool.push(i);
  }
  const chosen = brmSelectionBackgroundIndex < 0
    ? Math.floor(Math.random() * total)
    : pool[Math.floor(Math.random() * pool.length)];
  brmSetSelectionBackground(chosen);
}
function brmStopSelectionBackgroundAuto() {
  if (brmSelectionBackgroundTimer) {
    clearInterval(brmSelectionBackgroundTimer);
    brmSelectionBackgroundTimer = null;
  }
}
function brmStartSelectionBackgroundAuto() {
  brmStopSelectionBackgroundAuto();
  brmRandomSelectionBackground();
  if (brmSelectionBackgrounds.length > 1) {
    brmSelectionBackgroundTimer = setInterval(() => {
      const selScreen = document.getElementById('hero-select-screen');
      const olScreen = document.getElementById('online-lobby-screen');
      const anyActive = (selScreen && selScreen.classList.contains('active')) ||
                        (olScreen && olScreen.classList.contains('active'));
      if (!anyActive) { brmStopSelectionBackgroundAuto(); return; }
      if (typeof document !== 'undefined' && document.hidden) return;
      brmRandomSelectionBackground();
    }, BRM_SELECTION_BG_INTERVAL_MS);
  }
}
function brmNextSelectionBackground() { brmRandomSelectionBackground(); }
function brmToggleSelectionBackground() { brmRandomSelectionBackground(); }

function showScreen(id) {
  const isSelectionBgScreen = id === 'hero-select-screen' || id === 'online-lobby-screen';
  if (!isSelectionBgScreen) brmStopSelectionBackgroundAuto();
  if (id !== 'arena-screen') { abandonInvalidMapDraft(); localHandAuthorizedPlayer = 0; localHandPendingPlayer = 0; localPrivateEffectPlayer = 0; localPrivateEffectCallback = null; const cover = document.getElementById('local-hand-pass-overlay'); if (cover) cover.hidden = true; }
  clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); clearTimeout(gameOverTimer); clearCombatTimers();
  isProcessingTurn = false; interactionState = 'IDLE'; hideCardPreview();
  const aliceModal = document.getElementById('alice-size-modal'); if (aliceModal) aliceModal.classList.remove('active');
  const mulliganModal = document.getElementById('mulligan-modal'); if (mulliganModal) mulliganModal.classList.remove('active');
  const prophModal = document.getElementById('prophecy-modal'); if (prophModal) prophModal.classList.remove('active');
  const lgModal = document.getElementById('looking-glass-modal'); if (lgModal) lgModal.classList.remove('active');
  const oppModal = document.getElementById('opponent-hand-modal'); if (oppModal) oppModal.classList.remove('active');
  const inspModal = document.getElementById('inspect-hand-modal'); if (inspModal) inspModal.classList.remove('active');
  document.querySelectorAll('.screen').forEach(s => { s.classList.remove('active'); s.style.display = 'none'; });
  if (isSelectionBgScreen) brmStartSelectionBackgroundAuto();
  const target = document.getElementById(id); if (target) { target.classList.add('active'); target.style.display = 'flex'; }
  if (typeof window !== 'undefined') window.BRMatchedOptimizeFX?.screen(id);
  manageBgmState(); if (id === 'hall-screen') renderHallOfFame(); if (id === 'history-screen') renderHistory();
}
function openAbilityModal(heroId) { 
  if (typeof HABILIDADES_ARTS === 'undefined') return; const imgPath = HABILIDADES_ARTS[heroId]; if (!imgPath) return; 
  playSoundEffect('card_open.mp3', 550, 'sine', 0.1); const modal = document.getElementById('ability-modal'); const img = document.getElementById('ability-modal-img'); img.src = imgPath;
  const reader = document.getElementById('ability-modal-reader');
  if (reader && typeof brmBuildAbilityReaderHTML === 'function') {
    reader.innerHTML = brmBuildAbilityReaderHTML(heroId);
    reader.hidden = !reader.innerHTML;
  }
  modal.classList.add('active'); 
}
function closeAbilityModal() { playSoundEffect('click.mp3', 300, 'sine', 0.08); document.getElementById('ability-modal').classList.remove('active'); }

let brmDiscardModalPlayer = 1;
let brmDiscardSortMode = 'recent'; // 'recent' | 'type' | 'value' | 'name'

function setDiscardSortMode(mode) {
  const valid = ['recent', 'type', 'value', 'name'];
  brmDiscardSortMode = valid.includes(mode) ? mode : 'recent';
  playSoundEffect('click.mp3', 520, 'sine', 0.08);
  openDiscardModal(brmDiscardModalPlayer, true);
}

function openDiscardModal(playerNum, silentOpen = false) {
  brmDiscardModalPlayer = (playerNum === 2) ? 2 : 1;
  const targetFighter = (brmDiscardModalPlayer === 1) ? fighter1 : fighter2;
  if (!targetFighter || !targetFighter.discard) return;
  if (!silentOpen) playSoundEffect('card_open.mp3', 500, 'sine', 0.1);
  const tabP1 = document.getElementById('tab-discard-p1'); const tabP2 = document.getElementById('tab-discard-p2');
  tabP1.innerText = `🗑️ ${fighter1.name.toUpperCase()} (${fighter1.discard.length})`; tabP2.innerText = `🗑️ ${fighter2.name.toUpperCase()} (${fighter2.discard.length})`;
  if (brmDiscardModalPlayer === 1) { tabP1.classList.add('active'); tabP2.classList.remove('active'); } else { tabP2.classList.add('active'); tabP1.classList.remove('active'); }
  document.querySelectorAll('#discard-sort-bar .brm-discard-sort-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.sort === brmDiscardSortMode);
  });
  const grid = document.getElementById('discard-modal-grid'); grid.innerHTML = '';
  const totalLen = targetFighter.discard.length;
  if (totalLen === 0) {
    grid.innerHTML = `<div class="discard-empty-msg">Nenhuma carta foi descartada por ${targetFighter.name} até agora.</div>`;
  } else {
    const typeOrder = { ATAQUE: 0, DEFESA: 1, VERSATIL: 2, ESQUEMA: 3 };
    // Preserva 100% a ordem real de targetFighter.discard (organização puramente visual)
    const entries = targetFighter.discard.map((card, origIdx) => ({ card, origIdx, isTop: origIdx === totalLen - 1 }));
    if (brmDiscardSortMode === 'recent') {
      entries.reverse();
    } else if (brmDiscardSortMode === 'type') {
      entries.sort((a, b) => {
        const ta = typeOrder[a.card.type] ?? 9;
        const tb = typeOrder[b.card.type] ?? 9;
        if (ta !== tb) return ta - tb;
        const va = Number(a.card.val) || 0;
        const vb = Number(b.card.val) || 0;
        if (vb !== va) return vb - va;
        return String(a.card.titlePt || a.card.name || '').localeCompare(String(b.card.titlePt || b.card.name || ''), 'pt-BR');
      });
    } else if (brmDiscardSortMode === 'value') {
      entries.sort((a, b) => {
        const va = Number(a.card.val) || 0;
        const vb = Number(b.card.val) || 0;
        if (vb !== va) return vb - va;
        const ta = typeOrder[a.card.type] ?? 9;
        const tb = typeOrder[b.card.type] ?? 9;
        if (ta !== tb) return ta - tb;
        return String(a.card.titlePt || a.card.name || '').localeCompare(String(b.card.titlePt || b.card.name || ''), 'pt-BR');
      });
    } else if (brmDiscardSortMode === 'name') {
      entries.sort((a, b) => {
        const cmp = String(a.card.titlePt || a.card.name || '').localeCompare(String(b.card.titlePt || b.card.name || ''), 'pt-BR');
        return cmp !== 0 ? cmp : (b.origIdx - a.origIdx);
      });
    }
    entries.forEach(({ card, isTop }) => {
      const cardEl = document.createElement('div');
      cardEl.className = `deck-card ${card.type} discard-card-item${isTop ? ' is-discard-top' : ''}`;
      if (card.img) cardEl.style.backgroundImage = formatCardUrl(card.img);
      cardEl.innerHTML = isTop ? '<span class="brm-discard-top-badge">🔝 TOPO</span>' : '';
      cardEl.onclick = () => inspectCard(card, targetFighter.id);
      cardEl.oncontextmenu = (e) => { e.preventDefault(); inspectCard(card, targetFighter.id); };
      grid.appendChild(cardEl);
    });
  }
  const counts = { ATAQUE: 0, DEFESA: 0, VERSATIL: 0, ESQUEMA: 0 };
  targetFighter.discard.forEach(c => { if (counts[c.type] !== undefined) counts[c.type]++; });
  const breakdown = totalLen > 0 ? ` · ⚔️ ${counts.ATAQUE} · 🛡️ ${counts.DEFESA} · ⚡ ${counts.VERSATIL} · ✨ ${counts.ESQUEMA}` : '';
  const extraVoyageInfo = (targetFighter.id === 'sinbad') ? ` | ⛵ Viagens: ${countVoyages(targetFighter)}` : '';
  const extraBasketInfo = (targetFighter.id === 'littlered')
    ? ` | ${(BRM4_BASKET_META[brm4GetLittleRedBasketIcon(targetFighter)] || BRM4_BASKET_META.curinga).emoji} Cesta: ${(BRM4_BASKET_META[brm4GetLittleRedBasketIcon(targetFighter)] || BRM4_BASKET_META.curinga).label}`
    : '';
  document.getElementById('discard-modal-footer').innerText = `Descarte de ${targetFighter.name}: ${totalLen} carta(s)${breakdown}${extraVoyageInfo}${extraBasketInfo} (Clique para ampliar)`;
  document.getElementById('discard-modal').classList.add('active');
}
function closeDiscardModal() { playSoundEffect('click.mp3', 300, 'sine', 0.08); document.getElementById('discard-modal').classList.remove('active'); }
// V97.6: histórico estruturado e limitado; registra apenas eventos já públicos.
const brmBattleHistory = [];
const brmDamageStats = { p1: 0, p2: 0 };
let brmBattleRound = 1;
function brmGetUnitPlayerNum(unit) {
  if (!unit) return 0;
  if (typeof fighter1 !== 'undefined' && fighter1) {
    if (unit === fighter1 || (Array.isArray(fighter1.sidekicks) && fighter1.sidekicks.includes(unit))) return 1;
  }
  if (typeof fighter2 !== 'undefined' && fighter2) {
    if (unit === fighter2 || (Array.isArray(fighter2.sidekicks) && fighter2.sidekicks.includes(unit))) return 2;
  }
  if (unit.owner && typeof fighter1 !== 'undefined' && unit.owner === fighter1) return 1;
  if (unit.owner && typeof fighter2 !== 'undefined' && unit.owner === fighter2) return 2;
  return 0;
}
function brmRenderDamageSummary() {
  const el1 = document.getElementById('brm-dmg-p1');
  const el2 = document.getElementById('brm-dmg-p2');
  const n1 = (typeof fighter1 !== 'undefined' && fighter1?.name) ? fighter1.name : 'J1';
  const n2 = (typeof fighter2 !== 'undefined' && fighter2?.name) ? fighter2.name : 'J2';
  if (el1) {
    el1.textContent = `${n1}: ${brmDamageStats.p1}`;
    el1.title = `Dano total causado por ${n1} (Jogador 1): ${brmDamageStats.p1} PV`;
  }
  if (el2) {
    el2.textContent = `${n2}: ${brmDamageStats.p2}`;
    el2.title = `Dano total causado por ${n2} (Jogador 2): ${brmDamageStats.p2} PV`;
  }
}
function brmRecordDamageDealt(dealerPlayer, amount) {
  const val = Math.max(0, Number(amount) || 0);
  if (val <= 0) return;
  if (dealerPlayer === 1) brmDamageStats.p1 += val;
  else if (dealerPlayer === 2) brmDamageStats.p2 += val;
  brmRenderDamageSummary();
}
function brmIsDamageLogText(text) {
  return /^💥 DANO|causou \+?\d+ (?:de )?dano|sofreu \d+ (?:de )?dano/i.test(String(text || ''));
}
function brmHistoryText(message) {
  const div = document.createElement('div');
  div.innerHTML = String(message);
  return (div.textContent || '').replace(/\s+/g, ' ').trim();
}
function brmHistoryCategory(text) {
  if (/📋 COMBATE|⚔️ CARTA DE ATAQUE|🛡️ CARTA DE DEFESA|🛡️ COMBATE DEFENDIDO|💥 DANO|✨ EFEITO|✅ EFEITO ATIVADO|⛔ EFEITO CANCELADO|⚪ EFEITO NÃO ATIVADO|➖ SEM EFEITO|ataque|defes|dano|combate|fint|reforç|golpe/i.test(text)) return 'combat';
  if (/moveu|manobra|posicion|casa|espaço|teleport/i.test(text)) return 'move';
  if (/carta|descart|comprou|baralho|tática|profecia/i.test(text)) return 'card';
  return 'system';
}
function brmHistoryFilter() {
  const search = (document.getElementById('brm-history-search')?.value || '').toLocaleLowerCase('pt-BR').trim();
  const category = document.getElementById('brm-history-filter')?.value || 'all';
  return brmBattleHistory.filter(x => {
    const matchesCat = category === 'all'
      || (category === 'damage' ? brmIsDamageLogText(x.text) : x.category === category);
    return matchesCat && (!search || x.text.toLocaleLowerCase('pt-BR').includes(search));
  });
}
function brmRenderHistory() {
  brmRenderDamageSummary();
  const content = document.getElementById('battle-log-content'); if (!content) return;
  const filtered = brmHistoryFilter();
  content.replaceChildren();
  const fragment = document.createDocumentFragment();
  filtered.forEach(item => {
    const entry = document.createElement('div'); entry.className = `log-entry ${item.player}`;
    entry.dataset.category = item.category;
    if (/^📋 COMBATE/.test(item.text)) entry.classList.add('brm-history-combat-header');
    if (brmIsDamageLogText(item.text)) entry.classList.add('brm-history-damage');
    if (/^💥 DANO|^✨ EFEITO/.test(item.text)) entry.classList.add('brm-history-effect');
    if (/^✅ EFEITO ATIVADO/.test(item.text)) entry.classList.add('brm-history-fx-on');
    if (/^⛔ EFEITO CANCELADO/.test(item.text)) entry.classList.add('brm-history-fx-cancel');
    if (/^⚪ EFEITO NÃO ATIVADO|^➖ SEM EFEITO/.test(item.text)) entry.classList.add('brm-history-fx-off');
    const meta = document.createElement('span'); meta.className = 'brm-history-meta';
    meta.textContent = `[${item.time}] · T${item.round} · ${item.player === 'p1' ? 'J1' : item.player === 'p2' ? 'J2' : 'Sistema'}`;
    const body = document.createElement('span'); body.textContent = item.text;
    entry.append(meta,body); fragment.appendChild(entry);
  });
  content.appendChild(fragment); content.scrollTop = content.scrollHeight;
  const count = document.getElementById('brm-history-count');
  if (count) count.textContent = `${filtered.length}/${brmBattleHistory.length}`;
}
function brmHistorySnapshot() {
  return {
    round: brmBattleRound,
    damageStats: { p1: brmDamageStats.p1, p2: brmDamageStats.p2 },
    events: brmBattleHistory.slice(-600).map(e => ({
      time: String(e.time || '').slice(0, 20), round: Math.max(1, Number(e.round) || 1),
      player: ['p1','p2'].includes(e.player) ? e.player : 'sys',
      text: String(e.text || '').slice(0, 600)
    }))
  };
}
function brmHistoryRestore(saved) {
  brmBattleHistory.length = 0;
  if (saved && Array.isArray(saved.events)) {
    for (const raw of saved.events.slice(-600)) {
      if (!raw || typeof raw !== 'object') continue;
      const text = String(raw.text || '').slice(0, 600);
      brmBattleHistory.push({ time: String(raw.time || '').slice(0,20),
        round: Math.max(1, Number(raw.round) || 1),
        player: ['p1','p2'].includes(raw.player) ? raw.player : 'sys',
        text, category: brmHistoryCategory(text) });
    }
  }
  if (saved && saved.damageStats && typeof saved.damageStats === 'object') {
    brmDamageStats.p1 = Math.max(0, Number(saved.damageStats.p1) || 0);
    brmDamageStats.p2 = Math.max(0, Number(saved.damageStats.p2) || 0);
  }
  brmBattleRound = Math.max(1, Number(saved?.round) || 1);
  brmRenderHistory();
}
function brmResetHistory() {
  brmBattleHistory.length = 0;
  brmBattleRound = 1;
  brmDamageStats.p1 = 0;
  brmDamageStats.p2 = 0;
  _brmMatchHistorySavedThisMatch = false;
  brmRenderHistory();
}

// =========================================================================
// v5.0.17 — MODO HISTÓRICO PÓS-PARTIDA & ARQUIVO DE PARTIDAS CONCLUÍDAS
// =========================================================================
const BRM_MATCH_HISTORY_KEY = 'brmatched_match_history_v1';
const BRM_MATCH_HISTORY_MAX = 25;
let _brmMatchHistorySavedThisMatch = false;
let _brmMatchHistorySelectedId = null;

function brmLoadMatchHistory() {
  try {
    const raw = localStorage.getItem(BRM_MATCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function brmPersistMatchHistory(list) {
  const trimmed = Array.isArray(list) ? list.slice(0, BRM_MATCH_HISTORY_MAX) : [];
  try {
    localStorage.setItem(BRM_MATCH_HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Se estourar cota do localStorage, mantém as 12 partidas mais recentes com menos eventos
    try {
      const compact = trimmed.slice(0, 12).map(m => ({ ...m, events: (m.events || []).slice(-180) }));
      localStorage.setItem(BRM_MATCH_HISTORY_KEY, JSON.stringify(compact));
    } catch {}
  }
  return trimmed;
}

function brmSaveFinishedMatchToHistory(title, desc, isVictory) {
  if (_brmMatchHistorySavedThisMatch) return null;
  if (typeof fighter1 === 'undefined' || !fighter1 || typeof fighter2 === 'undefined' || !fighter2) return null;
  _brmMatchHistorySavedThisMatch = true;
  const snap = brmHistorySnapshot();
  const arenaObj = (typeof ARENAS_DATA !== 'undefined' && ARENAS_DATA[activeArenaId]) ? ARENAS_DATA[activeArenaId] : null;
  const outcome = /EMPATE/i.test(String(title || '')) ? 'draw' : (isVictory ? 'victory' : 'defeat');
  const record = {
    id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    finishedAt: new Date().toISOString(),
    title: String(title || 'FIM DE PARTIDA'),
    desc: String(desc || ''),
    outcome,
    mode: typeof currentGameMode === 'string' ? currentGameMode : 'solo',
    arenaId: typeof activeArenaId === 'string' ? activeArenaId : 'marmoreal',
    arenaName: arenaObj?.name || (typeof activeArenaId === 'string' ? activeArenaId : 'Arena'),
    rounds: Math.max(1, Number(snap.round) || 1),
    p1: {
      id: fighter1.id || '',
      name: fighter1.name || 'Jogador 1',
      hp: Math.max(0, Number(fighter1.hp) || 0),
      maxHp: Math.max(1, Number(fighter1.maxHp) || 1),
      icon: fighter1.iconImg || '',
      dmgDealt: Number(snap.damageStats?.p1) || 0,
    },
    p2: {
      id: fighter2.id || '',
      name: fighter2.name || 'Jogador 2',
      hp: Math.max(0, Number(fighter2.hp) || 0),
      maxHp: Math.max(1, Number(fighter2.maxHp) || 1),
      icon: fighter2.iconImg || '',
      dmgDealt: Number(snap.damageStats?.p2) || 0,
    },
    events: (snap.events || []).slice(-350),
  };
  const list = brmLoadMatchHistory();
  list.unshift(record);
  brmPersistMatchHistory(list);
  _brmMatchHistorySelectedId = record.id;
  return record;
}

function brmFormatMatchDate(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function brmModeLabel(mode) {
  if (mode === 'online') return '🌐 Online 24h';
  if (mode === 'multi') return '👥 2P Local';
  return '🤖 Solo vs IA';
}

function brmRenderMatchHistoryModal() {
  const listEl = document.getElementById('brm-mh-list');
  const careerEl = document.getElementById('brm-mh-career');
  const detailHeadEl = document.getElementById('brm-mh-detail-head');
  const logEl = document.getElementById('brm-mh-log');
  const countEl = document.getElementById('brm-mh-count');
  if (!listEl || !detailHeadEl || !logEl) return;

  const list = brmLoadMatchHistory();
  if (careerEl) {
    const total = list.length;
    const wins = list.filter(m => m.outcome === 'victory').length;
    const losses = list.filter(m => m.outcome === 'defeat').length;
    const draws = list.filter(m => m.outcome === 'draw').length;
    const rate = total > 0 ? Math.round((wins / total) * 100) : 0;
    const heroCounts = {};
    list.forEach(m => { if (m.p1?.name) heroCounts[m.p1.name] = (heroCounts[m.p1.name] || 0) + 1; });
    const favHero = Object.entries(heroCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
    careerEl.innerHTML =
      `<div class="brm-mh-stat"><span>Partidas</span><strong>${total}</strong></div>` +
      `<div class="brm-mh-stat win"><span>Vitórias</span><strong>${wins}</strong></div>` +
      `<div class="brm-mh-stat loss"><span>Derrotas</span><strong>${losses}</strong></div>` +
      `<div class="brm-mh-stat"><span>Empates</span><strong>${draws}</strong></div>` +
      `<div class="brm-mh-stat gold"><span>Taxa Vitória</span><strong>${rate}%</strong></div>` +
      `<div class="brm-mh-stat"><span>Herói + Jogado</span><strong>${favHero}</strong></div>`;
  }

  listEl.replaceChildren();
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'brm-mh-empty';
    empty.textContent = 'Nenhuma partida concluída ainda. Termine um duelo Offline ou Online para ver o histórico completo aqui!';
    listEl.appendChild(empty);
    detailHeadEl.innerHTML = '<div class="brm-mh-empty">Selecione uma partida para visualizar o registro completo da batalha.</div>';
    logEl.replaceChildren();
    if (countEl) countEl.textContent = '0/0';
    return;
  }

  let selected = list.find(m => m.id === _brmMatchHistorySelectedId) || list[0];
  _brmMatchHistorySelectedId = selected.id;

  list.forEach(m => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `brm-mh-item ${m.id === selected.id ? 'active' : ''} outcome-${m.outcome || 'draw'}`;
    item.onclick = () => { _brmMatchHistorySelectedId = m.id; brmRenderMatchHistoryModal(); };
    const badgeTxt = m.outcome === 'victory' ? '🏆 VITÓRIA' : (m.outcome === 'defeat' ? '💀 DERROTA' : '🤝 EMPATE');
    const top = document.createElement('div');
    top.className = 'brm-mh-item-top';
    const badge = document.createElement('span');
    badge.className = `brm-mh-badge ${m.outcome || 'draw'}`;
    badge.textContent = badgeTxt;
    const dt = document.createElement('span');
    dt.className = 'brm-mh-date';
    dt.textContent = brmFormatMatchDate(m.finishedAt);
    top.append(badge, dt);

    const duel = document.createElement('div');
    duel.className = 'brm-mh-duel';
    duel.textContent = `${m.p1?.name || 'J1'} × ${m.p2?.name || 'J2'}`;

    const meta = document.createElement('div');
    meta.className = 'brm-mh-meta';
    meta.textContent = `🗺️ ${m.arenaName || m.arenaId} · ${brmModeLabel(m.mode)} · T${m.rounds || 1} · 💥 ${m.p1?.dmgDealt || 0}×${m.p2?.dmgDealt || 0}`;

    item.append(top, duel, meta);
    listEl.appendChild(item);
  });

  // Cabeçalho detalhado da partida selecionada
  detailHeadEl.replaceChildren();
  const card = document.createElement('div');
  card.className = `brm-mh-scorecard outcome-${selected.outcome || 'draw'}`;
  const resTitle = document.createElement('div');
  resTitle.className = 'brm-mh-res-title';
  resTitle.textContent = `${selected.outcome === 'victory' ? '🏆' : (selected.outcome === 'defeat' ? '💀' : '🤝')} ${selected.title} — ${selected.arenaName || selected.arenaId} (${brmModeLabel(selected.mode)})`;
  const resSub = document.createElement('div');
  resSub.className = 'brm-mh-res-sub';
  resSub.textContent = `${selected.desc ? selected.desc + ' · ' : ''}${brmFormatMatchDate(selected.finishedAt)} · ${selected.rounds || 1} turno(s)`;
  const fightersRow = document.createElement('div');
  fightersRow.className = 'brm-mh-fighters-row';
  const mkSide = (p, sideLbl, cls) => {
    const box = document.createElement('div');
    box.className = `brm-mh-side ${cls}`;
    const nameEl = document.createElement('div');
    nameEl.className = 'brm-mh-side-name';
    nameEl.textContent = `${sideLbl}: ${p?.name || sideLbl}`;
    const statsEl = document.createElement('div');
    statsEl.className = 'brm-mh-side-stats';
    statsEl.textContent = `❤️ ${p?.hp ?? 0}/${p?.maxHp ?? 0} PV · 💥 ${p?.dmgDealt ?? 0} dano causado`;
    box.append(nameEl, statsEl);
    return box;
  };
  fightersRow.append(mkSide(selected.p1, 'J1', 'p1'), mkSide(selected.p2, 'J2', 'p2'));
  card.append(resTitle, resSub, fightersRow);
  detailHeadEl.appendChild(card);

  // Filtra e renderiza eventos da batalha selecionada
  const search = (document.getElementById('brm-mh-search')?.value || '').toLocaleLowerCase('pt-BR').trim();
  const cat = document.getElementById('brm-mh-filter')?.value || 'all';
  const allEvents = Array.isArray(selected.events) ? selected.events : [];
  const filtered = allEvents.filter(ev => {
    const txt = String(ev?.text || '');
    const evCat = brmHistoryCategory(txt);
    const okCat = cat === 'all' || (cat === 'damage' ? brmIsDamageLogText(txt) : evCat === cat);
    return okCat && (!search || txt.toLocaleLowerCase('pt-BR').includes(search));
  });

  logEl.replaceChildren();
  const frag = document.createDocumentFragment();
  filtered.forEach(item => {
    const txt = String(item.text || '');
    const evCat = brmHistoryCategory(txt);
    const entry = document.createElement('div');
    entry.className = `log-entry ${item.player || 'sys'}`;
    entry.dataset.category = evCat;
    if (/^📋 COMBATE/.test(txt)) entry.classList.add('brm-history-combat-header');
    if (brmIsDamageLogText(txt)) entry.classList.add('brm-history-damage');
    if (/^💥 DANO|^✨ EFEITO/.test(txt)) entry.classList.add('brm-history-effect');
    if (/^✅ EFEITO ATIVADO/.test(txt)) entry.classList.add('brm-history-fx-on');
    if (/^⛔ EFEITO CANCELADO/.test(txt)) entry.classList.add('brm-history-fx-cancel');
    if (/^⚪ EFEITO NÃO ATIVADO|^➖ SEM EFEITO/.test(txt)) entry.classList.add('brm-history-fx-off');
    const meta = document.createElement('span');
    meta.className = 'brm-history-meta';
    meta.textContent = `[${item.time || '--:--'}] · T${item.round || 1} · ${item.player === 'p1' ? 'J1' : item.player === 'p2' ? 'J2' : 'Sistema'}`;
    const body = document.createElement('span');
    body.textContent = txt;
    entry.append(meta, body);
    frag.appendChild(entry);
  });
  logEl.appendChild(frag);
  if (countEl) countEl.textContent = `${filtered.length}/${allEvents.length}`;
}

function brmExportSelectedMatchHistory() {
  const list = brmLoadMatchHistory();
  const selected = list.find(m => m.id === _brmMatchHistorySelectedId) || list[0];
  if (!selected) return;
  const header = [
    `BRMATCHED — HISTÓRICO PÓS-PARTIDA`,
    `Resultado: ${selected.title} (${selected.desc || '-'})`,
    `Duelo: ${selected.p1?.name || 'J1'} (${selected.p1?.hp}/${selected.p1?.maxHp} PV, ${selected.p1?.dmgDealt} dano) vs ${selected.p2?.name || 'J2'} (${selected.p2?.hp}/${selected.p2?.maxHp} PV, ${selected.p2?.dmgDealt} dano)`,
    `Arena: ${selected.arenaName || selected.arenaId} | Modo: ${brmModeLabel(selected.mode)} | Turnos: ${selected.rounds} | Data: ${brmFormatMatchDate(selected.finishedAt)}`,
    '------------------------------------------------------------',
  ];
  const lines = (selected.events || []).map(e => `[${e.time || '--:--'}] [T${e.round || 1}] [${e.player === 'p1' ? 'J1' : e.player === 'p2' ? 'J2' : 'Sistema'}] ${e.text}`);
  const blob = new Blob([[...header, ...lines].join('\n')], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `brmatched-historico-${(selected.p1?.id || 'j1')}-vs-${(selected.p2?.id || 'j2')}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const BRM_DEFAULT_ONLINE_SERVER = 'https://brmatched-online.onrender.com';
let _brmMatchHistoryTab = 'matches';
let _brmLeaderboardCache = { fetchedAt: 0, data: null };

function brmEscapeHtmlSafe(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function brmComputeLocalHeroStats(list) {
  const byHero = new Map();
  (Array.isArray(list) ? list : []).forEach(m => {
    const heroId = m?.p1?.id || '';
    const heroName = m?.p1?.name || heroId || 'Desconhecido';
    if (!heroName) return;
    const key = heroId || heroName.toLowerCase();
    if (!byHero.has(key)) {
      const def = (typeof HEROES_DATA !== 'undefined') ? HEROES_DATA.find(h => h.id === heroId) : null;
      byHero.set(key, {
        id: heroId,
        name: def?.name || heroName,
        icon: m?.p1?.icon || def?.iconImg || '',
        matches: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        dmgDealt: 0,
        totalRounds: 0,
      });
    }
    const rec = byHero.get(key);
    rec.matches += 1;
    if (m.outcome === 'victory') rec.wins += 1;
    else if (m.outcome === 'defeat') rec.losses += 1;
    else rec.draws += 1;
    rec.dmgDealt += Number(m?.p1?.dmgDealt || 0);
    rec.totalRounds += Number(m?.rounds || 1);
  });
  return Array.from(byHero.values())
    .map(r => ({
      ...r,
      winRate: r.matches > 0 ? Math.round((r.wins / r.matches) * 100) : 0,
      avgDmg: r.matches > 0 ? (r.dmgDealt / r.matches).toFixed(1) : '0.0',
      avgRounds: r.matches > 0 ? (r.totalRounds / r.matches).toFixed(1) : '0.0',
    }))
    .sort((a, b) => (b.matches - a.matches) || (b.winRate - a.winRate) || (b.wins - a.wins));
}

function brmRenderHeroStatsTab(list) {
  const wrap = document.getElementById('brm-mh-hero-stats');
  if (!wrap) return;
  const stats = brmComputeLocalHeroStats(list);
  if (!stats.length) {
    wrap.innerHTML = '<div class="brm-mh-empty">Jogue pelo menos uma partida (Offline ou Online) para acompanhar sua taxa de vitória por herói aqui!</div>';
    return;
  }
  const rows = stats.map(s => {
    const iconHtml = s.icon ? `<img src="${encodeURI(s.icon)}" alt="">` : '';
    return `<tr>
      <td><div class="brm-mh-hero-cell">${iconHtml}<span>${brmEscapeHtmlSafe(s.name)}</span></div></td>
      <td><strong>${s.matches}</strong></td>
      <td style="color:#4ade80;font-weight:800;">${s.wins}</td>
      <td style="color:#f87171;font-weight:800;">${s.losses}</td>
      <td>
        <div class="brm-mh-winbar-wrap">
          <div class="brm-mh-winbar"><span style="width:${s.winRate}%"></span></div>
          <strong style="min-width:38px;text-align:right;color:#fde047;">${s.winRate}%</strong>
        </div>
      </td>
      <td>${s.avgDmg}</td>
      <td>${s.avgRounds}</td>
    </tr>`;
  }).join('');
  wrap.innerHTML = `<table class="brm-mh-hero-table">
    <thead><tr><th>Herói (Seu Baralho)</th><th>Partidas</th><th>Vitórias</th><th>Derrotas</th><th>Taxa de Vitória</th><th>Dano Méd.</th><th>Turnos Méd.</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function brmGetLeaderboardServerBase() {
  try {
    const saved = localStorage.getItem('brmatched_online_server_url');
    if (saved && /^https?:\/\//i.test(saved.trim())) return saved.trim().replace(/\/+$/, '');
  } catch {}
  return BRM_DEFAULT_ONLINE_SERVER;
}

function brmRenderOnlineLeaderboardData(data) {
  const wrap = document.getElementById('brm-mh-lb-content');
  const meta = document.getElementById('brm-mh-lb-meta');
  if (!wrap) return;
  if (meta && data) {
    meta.textContent = `${data.totalMatches || 0} duelo(s) ranqueado(s) no servidor 24h · Vitória = +3 pts · Participação = +1 pt`;
  }
  const players = Array.isArray(data?.topPlayers) ? data.topPlayers : [];
  const heroes = Array.isArray(data?.topHeroes) ? data.topHeroes : [];

  const playersHtml = players.length
    ? `<table class="brm-mh-hero-table">
        <thead><tr><th>#</th><th>Duelista</th><th>Pts</th><th>V/D</th><th>Taxa</th><th>Favorito</th></tr></thead>
        <tbody>${players.map((p, idx) => {
          const cls = idx === 0 ? 'top1' : (idx === 1 ? 'top2' : (idx === 2 ? 'top3' : ''));
          return `<tr>
            <td><span class="brm-mh-rank-badge ${cls}">${idx + 1}º</span></td>
            <td><strong>${brmEscapeHtmlSafe(p.name)}</strong></td>
            <td style="color:#fde047;font-weight:900;">${p.points}</td>
            <td><span style="color:#4ade80;">${p.wins}</span>/<span style="color:#f87171;">${p.losses}</span></td>
            <td><strong>${p.winRate}%</strong></td>
            <td style="color:#cbd5e1;font-size:12px;">${brmEscapeHtmlSafe(p.favoriteHero || '—')}</td>
          </tr>`;
        }).join('')}</tbody>
      </table>`
    : '<div class="brm-mh-empty">Ainda não há duelos concluídos no placar Online 24h. Abra uma sala pública ou convide um amigo para estrear o ranking!</div>';

  const heroesHtml = heroes.length
    ? `<table class="brm-mh-hero-table">
        <thead><tr><th>Herói</th><th>V/D</th><th>Taxa de Vitória</th></tr></thead>
        <tbody>${heroes.slice(0, 18).map(h => `<tr>
          <td><strong>${brmEscapeHtmlSafe(h.name)}</strong></td>
          <td><span style="color:#4ade80;">${h.wins}</span>/<span style="color:#f87171;">${h.losses}</span></td>
          <td>
            <div class="brm-mh-winbar-wrap">
              <div class="brm-mh-winbar"><span style="width:${h.winRate}%"></span></div>
              <strong style="min-width:36px;text-align:right;color:#fde047;">${h.winRate}%</strong>
            </div>
          </td>
        </tr>`).join('')}</tbody>
      </table>`
    : '<div class="brm-mh-empty">As estatísticas globais dos 18 heróis aparecerão automaticamente conforme as partidas Online 24h forem finalizadas.</div>';

  wrap.innerHTML = `<div class="brm-mh-lb-grid">
    <div class="brm-mh-lb-card"><h3>🏆 Top Duelistas Online 24h</h3>${playersHtml}</div>
    <div class="brm-mh-lb-card"><h3>⚔️ Heróis Mais Vitoriosos (Global)</h3>${heroesHtml}</div>
  </div>`;
}

async function brmFetchAndRenderOnlineLeaderboard(force = false) {
  const wrap = document.getElementById('brm-mh-lb-content');
  if (!wrap) return;
  const now = Date.now();
  if (!force && _brmLeaderboardCache.data && (now - _brmLeaderboardCache.fetchedAt) < 30000) {
    brmRenderOnlineLeaderboardData(_brmLeaderboardCache.data);
    return;
  }
  wrap.innerHTML = '<div class="brm-mh-empty">🌐 Carregando placar comunitário do servidor Online 24h...</div>';
  try {
    const base = brmGetLeaderboardServerBase();
    const res = await fetch(`${base}/api/leaderboard`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.ok) throw new Error('Resposta inválida');
    _brmLeaderboardCache = { fetchedAt: Date.now(), data };
    brmRenderOnlineLeaderboardData(data);
  } catch (err) {
    wrap.innerHTML = `<div class="brm-mh-empty">⚠️ Não foi possível carregar o Ranking Online agora (servidor acordando ou sem conexão).<br><br><button type="button" class="brm-mh-export-btn" onclick="BRMatchedMatchHistory.refreshLeaderboard()">🔄 Tentar novamente</button></div>`;
  }
}

function brmSetMatchHistoryTab(tab = 'matches') {
  _brmMatchHistoryTab = ['matches', 'heroes', 'leaderboard'].includes(tab) ? tab : 'matches';
  const tabs = ['matches', 'heroes', 'leaderboard'];
  tabs.forEach(t => {
    const btn = document.getElementById(`brm-mh-tab-${t}`);
    const panel = document.getElementById(`brm-mh-panel-${t}`);
    const active = t === _brmMatchHistoryTab;
    if (btn) {
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    if (panel) panel.hidden = !active;
  });
  if (_brmMatchHistoryTab === 'heroes') {
    brmRenderHeroStatsTab(brmLoadMatchHistory());
  } else if (_brmMatchHistoryTab === 'leaderboard') {
    brmFetchAndRenderOnlineLeaderboard(false);
  }
}

const BRMatchedMatchHistory = {
  open(selectLatest = false, initialTab = 'matches') {
    const modal = document.getElementById('brm-match-history-modal');
    if (!modal) return;
    const list = brmLoadMatchHistory();
    if (selectLatest && list.length) _brmMatchHistorySelectedId = list[0].id;
    const searchEl = document.getElementById('brm-mh-search');
    const filterEl = document.getElementById('brm-mh-filter');
    if (searchEl) searchEl.value = '';
    if (filterEl) filterEl.value = 'all';
    brmRenderMatchHistoryModal();
    brmRenderHeroStatsTab(list);
    brmSetMatchHistoryTab(initialTab || 'matches');
    modal.classList.add('active');
    if (typeof playSoundEffect === 'function') playSoundEffect('click.mp3', 520, 'sine', 0.08);
  },
  close() {
    const modal = document.getElementById('brm-match-history-modal');
    if (modal) modal.classList.remove('active');
  },
  setTab: brmSetMatchHistoryTab,
  refreshLeaderboard: () => brmFetchAndRenderOnlineLeaderboard(true),
  render: brmRenderMatchHistoryModal,
  exportSelected: brmExportSelectedMatchHistory,
  clearAll() {
    if (typeof confirm === 'function' && !confirm('Deseja realmente apagar todo o histórico de partidas salvas?')) return;
    try { localStorage.removeItem(BRM_MATCH_HISTORY_KEY); } catch {}
    _brmMatchHistorySelectedId = null;
    brmRenderMatchHistoryModal();
    brmRenderHeroStatsTab([]);
  },
  list: brmLoadMatchHistory,
  heroStats: () => brmComputeLocalHeroStats(brmLoadMatchHistory()),
  saveCurrent: brmSaveFinishedMatchToHistory,
};
if (typeof window !== 'undefined') {
  window.BRMatchedMatchHistory = BRMatchedMatchHistory;
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('brm-match-history-modal')?.classList.contains('active')) {
      BRMatchedMatchHistory.close();
      e.preventDefault();
    }
  });
}
function brmExportHistory() {
  const n1 = (typeof fighter1 !== 'undefined' && fighter1?.name) ? fighter1.name : 'Jogador 1';
  const n2 = (typeof fighter2 !== 'undefined' && fighter2?.name) ? fighter2.name : 'Jogador 2';
  const lines = [
    'BRMATCHED — HISTÓRICO DETALHADO DA BATALHA',
    `Exportado em: ${new Date().toLocaleString('pt-BR')}`,
    `Dano total causado: ${n1} (J1): ${brmDamageStats.p1} PV | ${n2} (J2): ${brmDamageStats.p2} PV`,
    ''
  ];
  brmHistoryFilter().forEach(item => lines.push(`[${item.time}] Turno ${item.round} · ${item.player.toUpperCase()} · ${item.text}`));
  const blob = new Blob([lines.join('\r\n')],{type:'text/plain;charset=utf-8'});
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href=url; a.download='BRMATCHED_HISTORICO_PARTIDA.txt'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function brmCombatantBadgeInfo(piece) {
  const unit = piece?.obj || piece;
  const name = unit?.name || 'Combatente';
  const isSidekick = piece ? (piece.isHero === false) : (unit?.isHero === false);
  const isRanged = typeof getCombatantRange === 'function' ? getCombatantRange(piece) > 1 : Number(unit?.range || 1) > 1;
  const lower = String(name).toLowerCase();
  let icon = isSidekick ? '🛡️' : (isRanged ? '🏹' : '⚔️');
  if (lower.includes('watson')) icon = '🩺';
  else if (lower.includes('merlin')) icon = '🧙';
  else if (lower.includes('harpia')) icon = '🦅';
  else if (lower.includes('coelho') || lower.includes('jabber')) icon = '🐰';
  else if (lower.includes('marujo') || lower.includes('porteiro')) icon = '⚓';
  else if (lower.includes('fora da lei') || lower.includes('outlaw')) icon = '🏹';
  else if (lower.includes('irmã') || lower.includes('irma') || lower.includes('sister')) icon = '🦇';
  else if (lower.includes('lebr') || lower.includes('jackalope')) icon = '🦌';
  const rangeLabel = isRanged ? 'À DISTÂNCIA' : 'CORPO A CORPO';
  const roleLabel = isSidekick ? `AJUDANTE · ${rangeLabel}` : rangeLabel;
  return { icon, name, isSidekick, isRanged, rangeLabel, roleLabel };
}
function brmCombatantBannerLabel(piece) {
  const info = brmCombatantBadgeInfo(piece);
  return (info.isSidekick || info.isRanged)
    ? `${info.icon} ${info.name} (${info.roleLabel})`
    : info.name;
}
function brmRenderRevealFighterName(el, piece) {
  if (!el) return;
  const info = brmCombatantBadgeInfo(piece);
  el.replaceChildren();
  const nameSpan = document.createElement('span');
  nameSpan.className = 'brm-rev-fighter-title';
  nameSpan.textContent = info.isSidekick ? `${info.icon} ${info.name}` : info.name;
  const pill = document.createElement('span');
  pill.className = `brm-rev-role-pill${info.isSidekick ? ' is-sidekick' : ''}${info.isRanged ? ' is-ranged' : ''}`;
  pill.textContent = info.isSidekick ? info.roleLabel : (info.isRanged ? `🏹 ${info.rangeLabel}` : `⚔️ ${info.rangeLabel}`);
  el.append(nameSpan, pill);
}
// V98 Beta: o histórico de combate registra quem jogou cada carta e
// diferencia dano da comparação de valores do dano provocado por efeitos.
function brmCardCombatLog(state) {
  if (!state || !state.card || !state.tempAttacker || !state.tempTarget) return;
  const ap = state.tempAttacker.player;
  const dp = state.tempTarget.player;
  const who = (p, piece) => `Jogador ${p} (${brmCombatantBannerLabel(piece)})`;
  addBattleLog(`📋 COMBATE: ${who(ap,state.tempAttacker)} atacou ${who(dp,state.tempTarget)}.`, 'sys');
  addBattleLog(`⚔️ CARTA DE ATAQUE: ${who(ap,state.tempAttacker)} jogou [${state.card.name}] — valor final ${state.atkPower}.`, ap === 1 ? 'p1' : 'p2');
  if (state.defCardUsed) {
    addBattleLog(`🛡️ CARTA DE DEFESA: ${who(dp,state.tempTarget)} jogou [${state.defCardUsed.name}] — valor final ${state.defPower}.`, dp === 1 ? 'p1' : 'p2');
  } else {
    addBattleLog(`🛡️ SEM DEFESA: ${who(dp,state.tempTarget)} não jogou carta de defesa.`, dp === 1 ? 'p1' : 'p2');
  }
  (state.visualLogs || []).forEach(note => addBattleLog(`✨ CÁLCULO: ${note}`, 'sys'));
  if (state.atkFeinted) addBattleLog(`✨ EFEITO: [${state.defCardUsed?.name}] cancelou os efeitos da carta de ataque [${state.card.name}].`, dp === 1 ? 'p1' : 'p2');
  if (state.defFeinted) addBattleLog(`✨ EFEITO: [${state.card.name}] cancelou os efeitos da carta de defesa [${state.defCardUsed?.name}].`, ap === 1 ? 'p1' : 'p2');
}
function brmCardDisplayName(card) {
  if (!card) return 'Carta';
  return (card.titlePt && card.titlePt !== card.name) ? `${card.titlePt} (${card.name})` : card.name;
}
function brmCardHasEffect(card) {
  if (!card) return false;
  if (['Excalibur!', 'Service Revolver', 'Maior que a Vida', 'Olho de Caçador'].includes(card.name)) return false;
  const d = String(card.desc || '').trim();
  if (!d) return false;
  if (/sem efeitos especiais|^rev[óo]lver de servi[çc]o\.?$/i.test(d)) return false;
  return true;
}
function brmMarkCardEffect(state, side, note) {
  if (!state) return;
  const key = side === 'def' ? 'defEffectNotes' : 'atkEffectNotes';
  if (!Array.isArray(state[key])) state[key] = [];
  const txt = String(note || '').trim();
  if (txt && !state[key].includes(txt)) state[key].push(txt);
}
function brmLogSingleCardEffect(card, roleLabel, playerNum, feinted, canceledBy, notes, missReason) {
  if (!card) return;
  const pTag = playerNum === 1 ? 'p1' : 'p2';
  const label = brmCardDisplayName(card);
  const desc = String(card.desc || '').trim();
  if (!brmCardHasEffect(card)) {
    addBattleLog(`➖ SEM EFEITO [${roleLabel} · ${label}]: ${desc || 'Carta sem efeito especial.'}`, pTag);
    return;
  }
  if (feinted) {
    const byTxt = canceledBy ? ` por [${brmCardDisplayName(canceledBy)}]` : '';
    addBattleLog(`⛔ EFEITO CANCELADO [${roleLabel} · ${label}]: ${desc} → Não ativou (cancelado${byTxt}).`, pTag);
    return;
  }
  const list = Array.isArray(notes) ? notes.filter(Boolean) : [];
  if (list.length > 0) {
    addBattleLog(`✅ EFEITO ATIVADO [${roleLabel} · ${label}]: ${desc} → ${list.join('; ')}.`, pTag);
  } else {
    const why = missReason ? missReason : 'condição não atendida';
    addBattleLog(`⚪ EFEITO NÃO ATIVADO [${roleLabel} · ${label}]: ${desc} → Não ativou (${why}).`, pTag);
  }
}
function brmLogCombatEffectsOutcome(state) {
  if (!state || state.effectsOutcomeLogged) return;
  state.effectsOutcomeLogged = true;
  if (state.card) {
    brmLogSingleCardEffect(
      state.card, 'Ataque', state.tempAttacker?.player || 1,
      !!state.atkFeinted, state.defCardUsed, state.atkEffectNotes, state.atkMissReason
    );
  }
  if (state.defCardUsed) {
    brmLogSingleCardEffect(
      state.defCardUsed, 'Defesa', state.tempTarget?.player || 2,
      !!state.defFeinted, state.card, state.defEffectNotes, state.defMissReason
    );
  }
}
function brmLogSchemeEffect(card, playerNum, activated, detail = '') {
  if (!card) return;
  const pTag = playerNum === 1 ? 'p1' : 'p2';
  const label = brmCardDisplayName(card);
  const desc = String(card.desc || '').trim();
  if (activated) {
    addBattleLog(`✅ EFEITO ATIVADO [Tática · ${label}]: ${desc}${detail ? ' → ' + detail : ''}`, pTag);
  } else {
    addBattleLog(`⚪ EFEITO NÃO ATIVADO [Tática · ${label}]: ${desc} → ${detail || 'Condição não atendida.'}`, pTag);
  }
}
function brmCombatDamageLog(state, actual, hpBefore) {
  const atkTag = state.tempAttacker.player === 1 ? 'p1' : 'p2';
  const atkCardLabel = typeof brmCardDisplayName === 'function' ? brmCardDisplayName(state.card) : state.card.name;
  const defCardLabel = state.defCardUsed
    ? (typeof brmCardDisplayName === 'function' ? brmCardDisplayName(state.defCardUsed) : state.defCardUsed.name)
    : '';
  const detail = state.defCardUsed ? ` contra [${defCardLabel}]` : ' sem carta de defesa';
  if (actual > 0) {
    if (typeof brmRecordDamageDealt === 'function') brmRecordDamageDealt(state.tempAttacker.player, actual);
    addBattleLog(`💥 DANO CAUSADO (Combate): [${atkCardLabel}]${detail} causou ${actual} de dano em ${state.tempTarget.obj.name} (${hpBefore} → ${state.tempTarget.obj.hp} PV). Ataque ${state.atkPower} × Defesa ${state.defPower}.`, atkTag);
  } else {
    addBattleLog(`🛡️ COMBATE DEFENDIDO: [${atkCardLabel}]${detail} causou 0 de dano em ${state.tempTarget.obj.name} (${state.tempTarget.obj.hp} PV). Ataque ${state.atkPower} × Defesa ${state.defPower}.`, state.tempTarget.player === 1 ? 'p1' : 'p2');
  }
}
function addBattleLog(message, playerType = 'sys') {
  const content = document.getElementById('battle-log-content'); if (!content) return;
  const item = {time:new Date().toLocaleTimeString('pt-BR'), round:brmBattleRound, player:['p1','p2'].includes(playerType)?playerType:'sys', text:brmHistoryText(message)};
  item.category = brmHistoryCategory(item.text);
  brmBattleHistory.push(item);
  if (brmBattleHistory.length > 600) brmBattleHistory.shift();
  brmRenderHistory();
  window.BRMatchedAdvancedFX?.logEntry?.(content.lastElementChild);
}

function setBattleLogVisible(visible) {
  const panel = document.getElementById('battle-log-container');
  const icon = document.getElementById('log-toggle-icon');
  const button = document.getElementById('btn-toggle-log');
  const checkbox = document.getElementById('cfg-show-battle-log');
  if (!panel) return;
  panel.classList.toggle('collapsed', !visible);
  panel.classList.toggle('log-hidden', !visible);
  if (icon) icon.innerText = visible ? '▶' : '◀';
  if (button) button.innerText = visible ? '📜 Ocultar Log' : '📜 Mostrar Log';
  const toggle = document.getElementById('battle-log-toggle');
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(visible));
    toggle.setAttribute('aria-label', visible ? 'Ocultar histórico de combate' : 'Mostrar histórico de combate');
    toggle.title = visible ? 'Ocultar Histórico da Batalha (▶)' : 'Mostrar Histórico da Batalha (◀)';
  }
  if (checkbox) checkbox.checked = visible;
  try { localStorage.setItem('brmatched_battle_log_visible', String(visible)); } catch (_) {}
}
function toggleBattleLog() {
  const panel = document.getElementById('battle-log-container');
  if (panel) setBattleLogVisible(panel.classList.contains('log-hidden'));
}

function setBannerLog(txt, playerType = 'sys', ignoreLog = false) {
  if (isGameOver && txt.includes('EXAUSTÃO') && fighter1.hp > 0 && fighter2.hp > 0) return;
  const b = document.getElementById('combat-banner');
  if (b) b.innerHTML = txt; // compatibilidade: histórico e testes anteriores
  const instruction = document.getElementById('combat-instruction');
  if (instruction) {
    // Texto plano (sem HTML injetado) e sem ocultar as escolhas obrigatórias.
    instruction.textContent = String(txt).replace(/<[^>]*>/g,'').trim();
    instruction.hidden = !instruction.textContent;
    instruction.classList.toggle('warning',/⚠️|EXAUSTÃO|INVÁLID/.test(txt));
    if (/⚠️|INVÁLID|NÃO PODE/i.test(String(txt))) window.BRMatchedAdvancedFX?.invalidAction(instruction);
  }
  if (/Selecione|Escolha|Clique/.test(txt)) window.BRMatchedFX?.choicePrompt?.(String(txt).replace(/<[^>]*>/g,'').trim());
  if (!ignoreLog && !txt.includes('Selecione') && !txt.includes('Clique no seu combatente') && !txt.includes('Clique numa carta') && !txt.includes('Onde deseja posicionar') && !txt.includes('Clique no combatente envolvido que deseja mover')) addBattleLog(txt, playerType);
}
function setCleanArtMode(enabled) {
  isCleanArtMode = !!enabled;
  const svg = document.getElementById('board-svg');
  const checkbox = document.getElementById('cfg-clean-art');
  if (checkbox) checkbox.checked = isCleanArtMode;
  if (svg) svg.style.opacity = isMapEditorActive ? '1' : (isCleanArtMode ? '0' : '1');
  try { localStorage.setItem('brmatched_clean_art', String(isCleanArtMode)); } catch (_) {}
  if (Array.isArray(fighter1.hand) && Array.isArray(fighter2.hand)) updateArenaUI();
}
function toggleCleanArtMode() { setCleanArtMode(!isCleanArtMode); }
// Arquivos de arte já existentes na pasta LAYOUT/MARCADORES do usuário.
// Extensões não aparecem no print do Windows: procurar PNG, WEBP, JPG e JPEG.
const LIFE_MARKER_FILES = Object.freeze({
  alice: 'alice_marcador',
  arthur: 'reiarthur_marcador',
  medusa: 'medusa_marcador',
  sinbad: 'sinbad_marcador',
  bigfoot: 'pegrande_marcador',
  jackalope: 'leibrilope_marcador',
  'coelho raivoso': 'coelho_marcador',
  merlin: 'merlin_marcador',
  marujo: 'marujo_marcador',
  robinhood: 'robinhood_marcador',
  sherlock: 'sherlockholmes_marcador',
  'dr. watson': 'watson_marcador',
  dracula: 'dracula_marcador',
  invisible: 'homeminvisivel_marcador',
  jekyll: 'jekyll e hyde_marcador',
  beowulf: 'beowulf_marcador',
  wiglaf: 'wiglaf_marcador',
  littlered: 'chapeuzinho_marcador',
  'caçador': 'caçador_marcador',
  cacador: 'caçador_marcador',
  aquiles: 'aquiles_marcador',
  'pátroclo': 'patroclo_marcador',
  patroclo: 'patroclo_marcador',
  maria_sangrenta: 'bloodymary_marcador',
  sun_wukong: 'sunwukong_marcador',
  yennenga: 'yennenga_marcador',
  houdini: 'houdini_marcador',
  bess: 'bess_marcador',
  genio: 'genio_marcador'
});
function lifeMarkerAsset(base) {
  const extensions = ['png', 'webp', 'jpg', 'jpeg', 'svg'];
  const paths = extensions.map(ext => encodeURI(`LAYOUT/MARCADORES/${base}.${ext}`));
  // Fallbacks seguros caso algum marcador seja renomeado.
  if (base === 'leibrilope_marcador') {
    paths.push(...extensions.map(ext => encodeURI(`LAYOUT/MARCADORES/jackalope_marcador.${ext}`)));
    paths.push(...extensions.map(ext => encodeURI(`LAYOUT/ICONES DOS HEROIS/jackalope.${ext}`)));
  }
  if (base === 'chapeuzinho_marcador') {
    paths.push(...extensions.map(ext => encodeURI(`LAYOUT/MARCADORES/chapeuzinho vermelho_marcador.${ext}`)));
    paths.push(...extensions.map(ext => encodeURI(`LAYOUT/MARCADORES/chapeuzinhovermelho_marcador.${ext}`)));
  }
  if (base === 'caçador_marcador') {
    paths.push(...extensions.map(ext => encodeURI(`LAYOUT/MARCADORES/cacador_marcador.${ext}`)));
  }
  const iconFallbackMap = {
    sherlockholmes_marcador: 'sherlock holmes',
    watson_marcador: 'watson',
    dracula_marcador: 'dracula',
    homeminvisivel_marcador: 'homem invisivel',
    'jekyll e hyde_marcador': 'jekyll',
    beowulf_marcador: 'beowulf',
    wiglaf_marcador: 'wiglaf',
    chapeuzinho_marcador: 'chapeuzinho vermelho',
    'caçador_marcador': 'caçador',
    aquiles_marcador: 'aquiles',
    patroclo_marcador: 'patroclo',
    bloodymary_marcador: 'bloody mary',
    sunwukong_marcador: 'sun wukong',
    yennenga_marcador: 'yennenga',
    houdini_marcador: 'houdini',
    bess_marcador: 'bess',
    genio_marcador: 'genio'
  };
  if (iconFallbackMap[base]) {
    paths.push(...extensions.map(ext => encodeURI(`LAYOUT/ICONES DOS HEROIS/${iconFallbackMap[base]}.${ext}`)));
  }
  return paths;
}
function createLifeMarker(label, key, hp, maxHp) {
  const group = document.createElement('div');
  group.className = 'life-dial-group';
  group.dataset.markerKey = key;
  const dial = document.createElement('div');
  dial.className = 'life-dial';
  dial.setAttribute('role', 'img');
  const base = LIFE_MARKER_FILES[key];
  if (base) {
    const img = document.createElement('img');
    img.className = 'life-dial-art';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    const paths = lifeMarkerAsset(base);
    let index = 0;
    img.onerror = () => {
      index++;
      if (index < paths.length) img.src = paths[index];
      else group.classList.add('marker-art-missing');
    };
    img.src = paths[0];
    dial.appendChild(img);
    group.classList.add('marker-has-art');
  } else {
    group.classList.add('marker-art-missing');
  }
  const number = document.createElement('span');
  number.className = 'life-current-number';
  dial.appendChild(number);
  group.append(dial);
  updateLifeMarker(group, label, hp, maxHp);
  return group;
}
function animateLifeMarker(group, delta) {
  if (!group || !delta) return;
  group.classList.remove('marker-hit', 'marker-heal');
  void group.offsetWidth;
  group.classList.add(delta < 0 ? 'marker-hit' : 'marker-heal');
  clearTimeout(group._markerFxTimer);
  group._markerFxTimer = setTimeout(() => {
    group.classList.remove('marker-hit', 'marker-heal');
  }, 950);
}
function updateLifeMarker(group, label, hp, maxHp) {
  const value = Math.max(0, hp);
  const max = Math.max(1, maxHp || 1);
  const dial = group.querySelector('.life-dial');
  const number = group.querySelector('.life-current-number');
  const prev = group.dataset.currentHp === undefined ? null : Number(group.dataset.currentHp);
  if (prev !== null && !Number.isNaN(prev) && prev !== value) animateLifeMarker(group, value - prev);
  group.dataset.currentHp = String(value);
  if (dial) {
    dial.style.setProperty('--dial-angle', Math.round(360 * Math.min(1, value/max)) + 'deg');
    dial.setAttribute('aria-label', `${label}: ${value} de ${max} pontos de vida`);
  }
  if (number) number.textContent = String(value);
}
// BRMATCHED V21 — Informações visuais (sem interferência nas regras).
function combatUnitTooltip(piece) {
  if (!piece) return '';
  const unit = piece.obj;
  const owner = piece.owner;
  const maxHp = unit.maxHp || (piece.isHero ? owner.maxHp : owner.sidekick?.hp) || unit.hp;
  const range = piece.isHero ? owner.range : (owner.sidekick?.range ?? unit.range ?? 1);
  const rangeText = range > 1 ? 'À distância' : 'Corpo a corpo';
  const size = piece.isHero && owner.id === 'alice'
    ? (owner.size === 'BIG' ? ' · Gigante (+2 Ataque)' : ' · Pequena (+1 Defesa)')
    : '';
  return {title: unit.name + size, lines: [
    `Jogador ${piece.player}${currentGameMode === 'solo' && piece.player === 2 ? ' (Bot)' : ''} · ${piece.isHero ? 'Herói' : 'Ajudante'}`,
    `Vida: ${Math.max(0,unit.hp)} / ${maxHp}`,
    `Alcance: ${rangeText}`
  ]};
}
function positionCombatTooltip(evt) {
  const tooltip = document.getElementById('battle-hover-info');
  if (!tooltip || tooltip.hidden) return;
  // O tooltip é posicionado em coordenadas de viewport e não herda a escala do mapa.
  const bounds = tooltip.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - bounds.width - 8, evt.clientX + 18));
  const top = Math.max(8, Math.min(window.innerHeight - bounds.height - 8, evt.clientY - bounds.height - 14));
  tooltip.style.left = left + 'px';
  tooltip.style.top = top + 'px';
}
function showCombatTooltip(data, evt) {
  const tooltip = document.getElementById('battle-hover-info');
  if (!tooltip || !data || isMapEditorActive) return;
  tooltip.replaceChildren();
  const heading = document.createElement('strong'); heading.textContent = data.title;
  tooltip.appendChild(heading);
  for (const line of data.lines) {
    const row = document.createElement('span'); row.textContent = line;
    tooltip.appendChild(row);
  }
  tooltip.hidden = false;
  positionCombatTooltip(evt);
}
function hideCombatTooltip() {
  const tooltip = document.getElementById('battle-hover-info');
  if (tooltip) tooltip.hidden = true;
}
function getCombatTooltipForNode(nodeId) {
  const node = BOARD_NODES.find(n => n.id === nodeId);
  if (!node) return null;
  const piece = getFighterAt(nodeId);
  const cell = document.querySelector(`#board-nodes-container .board-cell[data-id="${nodeId}"]`);
  const flags = [];
  if (cell?.classList.contains('valid-target')) flags.push('Alvo ao alcance');
  if (cell?.classList.contains('valid-move')) flags.push('Movimento permitido');
  if (cell?.classList.contains('selected-actor')) flags.push('Selecionado');
  if (cell?.classList.contains('blocked-space')) flags.push('Casa ocupada');
  const zones = (node.zones || node.colors || []).join(', ');
  const base = piece ? combatUnitTooltip(piece) : {title:`Espaço ${nodeId + 1}`,lines:[piece ? '' : 'Espaço livre']};
  base.lines.push(`Casa ${nodeId + 1}${zones ? ' · Zonas: '+zones : ''}`);
  if (flags.length) base.lines.push(flags.join(' · '));
  return base;
}
function initBattleHoverInfo() {
  const board = document.getElementById('board-nodes-container');
  if (board && !board.dataset.combatHoverBound) {
    board.dataset.combatHoverBound = '1';
    board.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') { hideCombatTooltip(); return; }
      const cell = e.target.closest('.board-cell');
      if (!cell || !board.contains(cell)) { hideCombatTooltip(); return; }
      const id = Number(cell.dataset.id);
      if (!Number.isInteger(id)) return;
      showCombatTooltip(getCombatTooltipForNode(id),e);
    });
    board.addEventListener('pointerleave',hideCombatTooltip);
    board.addEventListener('pointerdown',hideCombatTooltip);
  }
  [1,2].forEach(n => {
    const card = document.getElementById('hero-side-p'+n);
    if (!card || card.dataset.combatHoverBound) return;
    card.dataset.combatHoverBound = '1';
    card.addEventListener('pointermove',e => {
      if (e.pointerType === 'touch') return;
      const f = n===1 ? fighter1 : fighter2;
      if (!f || !f.id) return;
      const group = e.target.closest('.life-dial-group');
      let piece = {obj:f,owner:f,isHero:true,player:n};
      if (group && group.dataset.markerKey !== f.id) {
        const sk = (f.sidekicks||[]).find(x=>x.name.toLocaleLowerCase('pt-BR')===group.dataset.markerKey && x.hp>0);
        if (sk) piece = {obj:sk,owner:f,isHero:false,player:n};
      }
      showCombatTooltip(combatUnitTooltip(piece),e);
    });
    card.addEventListener('pointerleave',hideCombatTooltip);
    card.addEventListener('pointerdown',hideCombatTooltip);
  });
}
function updateCombatVisualState(displayedPlayerNum, isSetupState) {
  const highlighted = isSetupState ? displayedPlayerNum : activePlayer;
  [1,2].forEach(num=>{
    const side = document.getElementById('hero-side-p'+num);
    if (!side) return;
    const on = !isGameOver && num === highlighted;
    side.classList.toggle('turn-active',on);
    side.classList.toggle('turn-waiting',!on);
    const name = (num===1 ? fighter1 : fighter2).name;
    side.setAttribute('aria-label', `Ficha ${name} — ${on?'turno ativo':'aguardando'}`);
  });
  if (!isGameOver) window.BRMatchedFX?.turnChange?.(highlighted, isSetupState ? 'PREPARAÇÃO' : 'TURNO');
}
function renderHeroSideCard(fighter, num) {
  if (!fighter) return;
  const img = document.getElementById('hero-side-p' + num + '-image');
  const dials = document.getElementById('hero-side-p' + num + '-dials');
  if (!img || !dials) return;
  if (img.getAttribute('src') !== fighter.abilityCard) img.src = fighter.abilityCard;
  img.alt = 'Ficha de habilidade: ' + fighter.name;
  const handCount = document.getElementById('hero-side-p' + num + '-hand-count');
  if (handCount) {
    const count = fighter.hand?.length || 0;
    handCount.textContent = `🃏 ${count} ${count === 1 ? 'carta na mão' : 'cartas na mão'}`;
    handCount.setAttribute('aria-label', `${fighter.name}: ${count} cartas na mão`);
  }
  const markers = [{label: fighter.name, key: fighter.id, hp: fighter.hp, max: fighter.maxHp}];
  // Ajudantes de 1 PV (Fora da Lei, Harpias, Irmãs, Clones) e Arqueiras de Yennenga não usam marcador circular de vida.
  const hideSidekickDial = fighter.id === 'robinhood' || fighter.id === 'dracula' || fighter.id === 'sun_wukong' || fighter.id === 'yennenga' || fighter.sidekick?.name === 'Harpias' || fighter.sidekick?.name === 'Irmãs';
  if (fighter.sidekick && !hideSidekickDial) {
    const living = (fighter.sidekicks || []).filter(sk => sk.hp > 0);
    markers.push({
      label: fighter.sidekick.name,
      key: fighter.sidekick.name.toLocaleLowerCase('pt-BR'),
      hp: living.reduce((total,sk) => total + sk.hp, 0),
      max: fighter.sidekick.hp * fighter.sidekick.count
    });
  }
  // Reaproveitar as imagens carregadas em vez de recriá-las a cada atualização.
  for (const [i, marker] of markers.entries()) {
    let group = dials.children[i];
    if (!group || group.dataset.markerKey !== marker.key) {
      group = createLifeMarker(marker.label, marker.key, marker.hp, marker.max);
      if (dials.children[i]) dials.replaceChild(group, dials.children[i]);
      else dials.appendChild(group);
    } else updateLifeMarker(group, marker.label, marker.hp, marker.max);
  }
  while (dials.children.length > markers.length) dials.lastElementChild.remove();
  // Beta 5.0 — Badges táticos do herói e de Terreno Elevado (+1 ATK)
  const sideCardEl = document.getElementById('hero-side-p' + num);
  if (sideCardEl && typeof globalThis !== 'undefined' && globalThis.BRM5_UI_HUD?.brm5GetHeroHudBadges) {
    let badgeWrap = sideCardEl.querySelector('.b5-hud-badges');
    const arenaObj = (typeof ARENAS_DATA !== 'undefined' && activeArenaId) ? ARENAS_DATA[activeArenaId] : null;
    const pState = {
      heroId: fighter.id,
      hand: fighter.hand || [],
      patroclusFallen: !!fighter.patroclusFallen,
      actionsTakenThisTurn: Number(fighter.actionsTakenThisTurn || 0),
      clonesInReserve: Number(fighter.clonesInReserve ?? (fighter.id === 'sun_wukong' ? 3 : 0))
    };
    const badges = globalThis.BRM5_UI_HUD.brm5GetHeroHudBadges(pState, fighter, fighter.sidekicks || [], arenaObj) || [];
    if (typeof brm6GetHeroHudBadges === 'function') {
      (brm6GetHeroHudBadges(fighter) || []).forEach(txt => {
        badges.push({ text: txt, variant: txt.includes('ATIVO') || txt.includes('= 4') ? 'gold' : 'default' });
      });
    }
    if (badges.length) {
      if (!badgeWrap) {
        badgeWrap = document.createElement('div');
        badgeWrap.className = 'b5-hud-badges';
        sideCardEl.appendChild(badgeWrap);
      }
      badgeWrap.hidden = false;
      badgeWrap.replaceChildren();
      badges.forEach(b => {
        const pill = document.createElement('span');
        pill.className = 'b5-badge' + (b.variant && b.variant !== 'default' ? ` b5-badge-${b.variant}` : '');
        pill.textContent = b.text;
        badgeWrap.appendChild(pill);
      });
    } else if (badgeWrap) {
      badgeWrap.hidden = true;
      badgeWrap.replaceChildren();
    }
  }
}

function spawnFloatingText(nodeId, text, color) { const container = document.getElementById('board-nodes-container'); const node = BOARD_NODES.find(n => n.id === nodeId); if (!node || !container) return; const el = document.createElement('div'); el.className = 'floating-text'; el.innerText = text; el.style.left = node.x + 'px'; el.style.top = node.y + 'px'; el.style.color = color; container.appendChild(el); setTimeout(() => el.remove(), 1200); }
function triggerCellAnimation(nodeId, animClass) { setTimeout(() => { const cell = document.querySelector(`.board-cell[data-id='${nodeId}']`); if (cell) { cell.classList.add(animClass); setTimeout(() => cell.classList.remove(animClass), 600); } }, 50); }

function openHeroSelect(mode) {
  initAudio(); currentGameMode = mode; p1HeroIdx = 1; p2HeroIdx = 2; p1Confirmed = true; p2Confirmed = true;
  const badge = document.getElementById('mode-badge-title'); if (badge) badge.innerText = mode === 'solo' ? 'MODO SOLO (VS IA)' : 'MULTIPLAYER (1V1 LOCAL)';
  const p2Banner = document.getElementById('p2-player-label'); if (p2Banner) p2Banner.innerText = mode === 'solo' ? 'BOT / IA' : 'JOGADOR 2';
  const randomStatus = document.getElementById('selection-random-status'); if (randomStatus) randomStatus.textContent = '';
  renderSelectionCard('p1'); renderSelectionCard('p2'); selectBattleArena(selectedBattleArena); updateConfirmButtons(); showScreen('hero-select-screen');
}
// V97.3: sorteios separados para heróis e mapas; nunca alteram regras ou baralhos.
function brmRandomIndex(length) {
  if (!Number.isInteger(length) || length < 1) return -1;
  // Inteiro uniforme; não depende de Math.random quando a API criptográfica está disponível.
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const data = new Uint32Array(1);
    const limit = Math.floor(4294967296 / length) * length;
    do { crypto.getRandomValues(data); } while (data[0] >= limit);
    return data[0] % length;
  }
  return Math.floor(Math.random() * length);
}
function randomizeHeroes() {
  if (!Array.isArray(HEROES_DATA) || HEROES_DATA.length < 2) return;
  const first = brmRandomIndex(HEROES_DATA.length);
  // O segundo herói é escolhido com a mesma probabilidade entre os restantes.
  const other = brmRandomIndex(HEROES_DATA.length - 1);
  if (first < 0 || other < 0) return;
  p1HeroIdx = first;
  p2HeroIdx = other >= first ? other + 1 : other;
  p1Confirmed = false;
  p2Confirmed = currentGameMode === 'solo';
  renderSelectionCard('p1');
  renderSelectionCard('p2');
  updateConfirmButtons();
  if (typeof window !== 'undefined') {
    window.BRMatchedExtraFX?.heroSelect('p1');
    window.BRMatchedExtraFX?.heroSelect('p2');
  }
  const status = document.getElementById('selection-random-status');
  if (status) status.textContent = `Heróis sorteados: ${HEROES_DATA[p1HeroIdx].name} × ${HEROES_DATA[p2HeroIdx].name}. Confirme para iniciar.`;
  playSoundEffect('confirm.mp3', 550, 'triangle', 0.12);
}
function randomizeBattleArena() {
  if (typeof ARENAS_DATA === 'undefined') return;
  const maps = Object.keys(ARENAS_DATA).filter(id => isBattleArenaReady(id));
  if (!maps.length) {
    const status = document.getElementById('selection-random-status');
    if (status) status.textContent = 'Nenhum mapa válido está disponível para sorteio.';
    return;
  }
  const pick = maps[brmRandomIndex(maps.length)];
  selectBattleArena(pick);
  const status = document.getElementById('selection-random-status');
  if (status) status.textContent = `Mapa sorteado: ${ARENAS_DATA[pick].name}. Os heróis continuam os mesmos.`;
  playSoundEffect('click.mp3', 550, 'sine', 0.1);
}
function cycleHero(player, dir) {
  if (typeof HEROES_DATA === 'undefined' || !HEROES_DATA.length) return;
  playSoundEffect('click.mp3', 450, 'triangle', 0.08); const total = HEROES_DATA.length;
  if (player === 'p1') { p1HeroIdx = (p1HeroIdx + dir + total) % total; if (p1HeroIdx === p2HeroIdx) p1HeroIdx = (p1HeroIdx + dir + total) % total; } else { p2HeroIdx = (p2HeroIdx + dir + total) % total; if (p2HeroIdx === p1HeroIdx) p2HeroIdx = (p2HeroIdx + dir + total) % total; }
  if (player === 'p1') p1Confirmed = false; else if (currentGameMode !== 'solo') p2Confirmed = false;
  renderSelectionCard(player); window.BRMatchedExtraFX?.heroSelect(player); updateConfirmButtons();
}
function toggleConfirm(player) { playSoundEffect('confirm.mp3', 550, 'sine', 0.15); if (player === 'p1') p1Confirmed = !p1Confirmed; else p2Confirmed = !p2Confirmed; updateConfirmButtons(); window.BRMatchedOptimizeFX?.ready(p1Confirmed,p2Confirmed,currentGameMode); }
// V87: validação completa de integridade, sem alterar a geometria cadastrada.
// Rejeita mapas desconectados, zonas inconsistentes e preparações impossíveis.
function validateArenaMap(arena) {
  const errors = [];
  if (!arena || arena.ready === false || !Array.isArray(arena.nodes) || !Array.isArray(arena.edges))
    return { valid: false, errors: ['Mapa inexistente, incompleto ou desativado.'] };
  const nodes = arena.nodes, edges = arena.edges, total = nodes.length;
  if (total < 2 || total > 200 || (arena.expectedSpaces && arena.expectedSpaces !== total))
    errors.push('Quantidade de casas incompatível com o mapa.');
  const width = Number(arena.width) || 900, height = Number(arena.height) || 520;
  for (let i = 0; i < total; i++) {
    const n = nodes[i];
    if (!n || n.id !== i || !Number.isFinite(n.x) || !Number.isFinite(n.y) ||
        n.x < 0 || n.x > width || n.y < 0 || n.y > height) {
      errors.push(`Casa #${i + 1} com índice ou coordenadas inválidos.`); continue;
    }
    if (!Array.isArray(n.zones) || !Array.isArray(n.colors) ||
        !Number.isInteger(n.divisions) || n.divisions < 1 || n.divisions > 3 ||
        n.zones.length !== n.divisions || n.colors.length !== n.divisions ||
        new Set(n.zones).size !== n.zones.length ||
        n.zones.some((z, k) => typeof z !== 'string' ||
          !Object.prototype.hasOwnProperty.call(ZONE_COLORS, z) || n.colors[k] !== z))
      errors.push(`Casa #${i + 1} com zonas, cores ou divisões inválidas.`);
  }
  const starts = arena.startNodes;
  if (!Array.isArray(starts) || starts.length !== 2 ||
      !starts.every(n => Number.isInteger(n) && n >= 0 && n < total) || starts[0] === starts[1])
    errors.push('Posições iniciais dos heróis inválidas ou coincidentes.');
  if (edges.length === 0 || edges.length > 400) errors.push('Quantidade de conexões inválida.');
  const adj = Array.from({length:total}, () => []), unique = new Set();
  for (const edge of edges) {
    if (!Array.isArray(edge) || edge.length !== 2 ||
        !edge.every(v => Number.isInteger(v) && v >= 0 && v < total) || edge[0] === edge[1]) {
      errors.push('Conexão com índices inválidos ou com origem igual ao destino.'); continue;
    }
    const [u, v] = edge, key = `${Math.min(u,v)}-${Math.max(u,v)}`;
    if (unique.has(key)) { errors.push(`Conexão duplicada entre casas #${u+1} e #${v+1}.`); continue; }
    unique.add(key); adj[u].push(v); adj[v].push(u);
  }
  if (total >= 2) {
    const seen = new Set([0]), queue = [0];
    while (queue.length) for (const next of adj[queue.shift()])
      if (!seen.has(next)) { seen.add(next); queue.push(next); }
    if (seen.size !== total) errors.push(`Mapa desconectado: ${total - seen.size} casa(s) inacessível(is).`);
  }
  // Para a configuração mais exigente (Medusa x Medusa), cabem 3 ajudantes
  // de cada lado sem sobreposição, em casas da mesma zona.
  if (Array.isArray(starts) && starts.length === 2 && starts.every(n => Number.isInteger(n) && n >= 0 && n < total) && starts[0] !== starts[1] &&
      nodes.every(n => n && Array.isArray(n.zones))) {
    const options = starts.map(start => nodes.filter((n, id) =>
      id !== starts[0] && id !== starts[1] &&
      nodes[start].zones.some(color => n.zones.includes(color)))
      .map(n => n.id));
    const assigned = new Map();
    function assign(slot, visited) {
      for (const id of options[slot < 3 ? 0 : 1]) {
        if (visited.has(id)) continue;
        visited.add(id);
        if (!assigned.has(id) || assign(assigned.get(id), visited)) {
          assigned.set(id,slot); return true;
        }
      }
      return false;
    }
    if (![0,1,2,3,4,5].every(slot => assign(slot,new Set())))
      errors.push('Sem casas livres suficientes para preparar 3 ajudantes por jogador.');
  }
  return {valid:errors.length===0,errors};
}
function isBattleArenaReady(id) {
  const arena = typeof ARENAS_DATA !== 'undefined' ? ARENAS_DATA[id] : null;
  return validateArenaMap(arena).valid;
}
function cycleBattleArena(direction) {
  const maps = Object.keys(ARENAS_DATA);
  const next = (maps.indexOf(selectedBattleArena) + (direction < 0 ? -1 : 1) + maps.length) % maps.length;
  selectBattleArena(maps[next]);
  playSoundEffect('click.mp3', 500, 'sine', 0.09);
}
function selectBattleArena(id) {
  selectedBattleArena = ARENAS_DATA[id] ? id : 'marmoreal';
  applyBattleTheme(selectedBattleArena);
  const arena = ARENAS_DATA[selectedBattleArena];

  const badge = document.getElementById('selected-arena-badge'); if (badge) badge.textContent = arena.name.toUpperCase();
  const preview = document.getElementById('arena-preview');
  if (preview) {
    preview.setAttribute('aria-label', `Prévia do mapa ${arena.name}`);
    const selected = selectedBattleArena;
    const stems = [arena.image.replace(/\.(png|jpe?g|webp)$/i, '')];
    // Respeita o nome informado pelo usuário e aceita extensões usuais.
    const images = stems.flatMap(stem => ['.png','.jpg','.jpeg','.webp'].map(ext => stem + ext));
    let cursor = 0;
    function probeNext() {
      if (selectedBattleArena !== selected) return;
      if (cursor >= images.length) {
        preview.style.backgroundImage = 'none';
        preview.style.removeProperty('--brm-preview-map-image');
        preview.style.backgroundColor = '#263039';
        return;
      }
      const path = images[cursor++], probe = new Image();
      probe.onload = () => {
        if (selectedBattleArena !== selected) return;
        // Exibe a arte inteira em orientação vertical apenas na miniatura.
        // A geometria e a orientação real da batalha não são modificadas.
        preview.style.setProperty('--brm-preview-map-image', `url("${encodeURI(path)}")`);
        preview.style.backgroundImage = 'none';
      };
      probe.onerror = probeNext;
      probe.src = encodeURI(path);
    }
    preview.style.backgroundImage = 'none';
    preview.style.removeProperty('--brm-preview-map-image');
    preview.style.backgroundColor = '#15334a';
    probeNext();
  }
  const hint = document.getElementById('arena-calibration-hint');
  if (hint) {
    hint.hidden = isBattleArenaReady(selectedBattleArena);
    hint.textContent = arena.ready === false
      ? `${arena.name}: arte cadastrada; falta calibrar casas, zonas e conexões para liberar partidas.`
      : (selectedBattleArena === 'sarpedon' ? 'Sarpedon: 38 casas calibradas. Revise as conexões no teste visual.' : '');
  }
  updateConfirmButtons();
  window.BRMatchedExtraFX?.mapChange(selectedBattleArena);
}
function updateConfirmButtons() {
  const btnP1 = document.getElementById('btn-confirm-p1'); const btnP2 = document.getElementById('btn-confirm-p2'); const btnStart = document.getElementById('btn-start-battle');
  if (btnP1) { if (p1Confirmed) { btnP1.classList.add('confirmed'); btnP1.innerText = '✓ JOGADOR 1 PRONTO!'; } else { btnP1.classList.remove('confirmed'); btnP1.innerText = 'CONFIRMAR HERÓI'; } }
  if (btnP2) { if (currentGameMode === 'solo') { p2Confirmed = true; btnP2.classList.add('confirmed'); btnP2.innerText = '✓ IA PRONTA!'; } else { if (p2Confirmed) { btnP2.classList.add('confirmed'); btnP2.innerText = '✓ JOGADOR 2 PRONTO!'; } else { btnP2.classList.remove('confirmed'); btnP2.innerText = 'CONFIRMAR HERÓI'; } } }
  const ready = !!p1Confirmed && (currentGameMode === 'solo' || !!p2Confirmed) && isBattleArenaReady(selectedBattleArena);
  if (btnStart) { btnStart.disabled = !ready; btnStart.setAttribute('aria-disabled', String(!ready)); }
  const hint = document.getElementById('selection-ready-hint');
  if (hint) hint.textContent = ready ? '✓ Prontos para a batalha' : (!isBattleArenaReady(selectedBattleArena) ? '⚠ Mapa ainda não calibrado: é necessário cadastrar casas, zonas e conexões.' : 'Confirme os heróis antes de iniciar.');
  // Confirmações visuais nunca alteram prontidão ou outras regras.
  if (typeof window !== 'undefined' && window.BRMatchedOptimizeFX && !btnP1?.dataset?.brm9611Init) { if (btnP1) btnP1.dataset.brm9611Init='1'; window.BRMatchedOptimizeFX.ready(p1Confirmed,p2Confirmed,currentGameMode); }
}
function renderSelectionCard(player) {
  if (typeof HEROES_DATA === 'undefined') return;
  const hero = HEROES_DATA[player === 'p1' ? p1HeroIdx : p2HeroIdx]; if (!hero) return;
  const cardArtEl = document.getElementById(`${player}-card-display`); const topPlateEl = document.getElementById(`${player}-top-plate`);
  if (topPlateEl) { topPlateEl.innerHTML = `<span class="plate-ico">${hero.iconFallback}</span> <span class="plate-name">${hero.name.toUpperCase()}</span>`; }
  if (cardArtEl) { cardArtEl.style.backgroundImage = formatCardUrl(hero.abilityCard); }
  window.BRMatchedExtraFX?.heroSelect(player);
}
window.addEventListener('keydown', (e) => {
  const selectScreen = document.getElementById('hero-select-screen'); if (!selectScreen || !selectScreen.classList.contains('active')) return;
  if (e.key === 'a' || e.key === 'A') cycleHero('p1', -1); else if (e.key === 'd' || e.key === 'D') cycleHero('p1', 1); else if (e.key === 'ArrowLeft') cycleHero('p2', -1); else if (e.key === 'ArrowRight') cycleHero('p2', 1); else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); launchBattle(); }
});

function safeBgImg(path) { if (typeof buildSafeBgImage === 'function') return buildSafeBgImage(path); return formatCardUrl(path); }
function createDeck(hero) {
  const deck = [];
  // A quantidade precisa estar explicitamente cadastrada: nunca usar 3 como padrão.
  (hero.cards || []).forEach((card, cardIndex) => {
    if (!Number.isInteger(card.count) || card.count < 1 || card.count > 4) {
      throw new Error(`Quantidade inválida no baralho de ${hero.name}: ${card.name}`);
    }
    for (let i = 0; i < card.count; i++) {
      deck.push({ ...card, brmInstanceId: `${hero.id}:${cardIndex}:${i}` });
    }
  });
  if (typeof window !== 'undefined' && window.BRMatchedCardAudit) {
    window.BRMatchedCardAudit.validateDeck(hero, deck);
  }
  return deck.sort(() => Math.random() - 0.5);
}
// V84: temas sincronizados à seleção do tabuleiro. As artes continuam externas.
// A grafia dos arquivos fornecidos para Sarpedon é "saperdon".
const BATTLE_ART_THEMES = Object.freeze({
  marmoreal: {
    arena: ['LAYOUT/MAPAS/fundo_marmoreal'],
    hand: [
      'LAYOUT/MAPAS/handarena/marmoreal_handarena',
      'LAYOUT/MAPAS/hand arena/marmoreal_handarena',
      'LAYOUT/MAPAS/handearena/marmoreal_handarena'
    ]
  },
  sarpedon: {
    arena: [
      'LAYOUT/MAPAS/fundo_saperdon',
      'LAYOUT/MAPAS/fundo_sarpedon',
      'LAYOUT/MAPAS/fundo_sarperdon'
    ],
    hand: [
      'LAYOUT/MAPAS/handarena/saperdon_handarena',
      'LAYOUT/MAPAS/handarena/sarpedon_handarena',
      'LAYOUT/MAPAS/handarena/sarperdon_handarena',
      'LAYOUT/MAPAS/handarena/saperdon_handaarena',
      'LAYOUT/MAPAS/handarena/sarpedon_handaarena',
      'LAYOUT/MAPAS/handarena/sarperdon_handaarena',
      'LAYOUT/MAPAS/hand arena/saperdon_handarena',
      'LAYOUT/MAPAS/hand arena/sarpedon_handarena',
      'LAYOUT/MAPAS/hand arena/sarperdon_handarena',
      'LAYOUT/MAPAS/hand arena/saperdon_handaarena',
      'LAYOUT/MAPAS/hand arena/sarpedon_handaarena',
      'LAYOUT/MAPAS/hand arena/sarperdon_handaarena',
      'LAYOUT/MAPAS/handearena/saperdon_handarena',
      'LAYOUT/MAPAS/handearena/sarpedon_handarena',
      'LAYOUT/MAPAS/handearena/sarperdon_handarena',
      'LAYOUT/MAPAS/handearena/saperdon_handaarena',
      'LAYOUT/MAPAS/handearena/sarpedon_handaarena',
      'LAYOUT/MAPAS/handearena/sarperdon_handaarena'
    ]
  }
  ,floresta_sherwood: {
    // Fundo da ÁREA DE COMBATE, não a imagem do tabuleiro usada na seleção.
    arena: ['LAYOUT/MAPAS/fundo_floresta_sherwood'],
    hand: ['LAYOUT/MAPAS/handarena/floresta_sherwood_handarena']
  },
  yukon: {
    arena: ['LAYOUT/MAPAS/fundo_yukon'],
    hand: ['LAYOUT/MAPAS/handarena/yukon_handarena']
  },
  soho: {
    arena: ['LAYOUT/MAPAS/fundo_soho', 'LAYOUT/MAPAS/fundo_marmoreal'],
    hand: ['LAYOUT/MAPAS/handarena/soho_handarena', 'LAYOUT/MAPAS/handarena/marmoreal_handarena']
  },
  mansao_baskerville: {
    arena: ['LAYOUT/MAPAS/fundo_mansão baskerville', 'LAYOUT/MAPAS/fundo_mansao_baskerville', 'LAYOUT/MAPAS/fundo_baskerville', 'LAYOUT/MAPAS/fundo_marmoreal'],
    hand: ['LAYOUT/MAPAS/handarena/mansão baskerville_handarena', 'LAYOUT/MAPAS/handarena/mansao_baskerville_handarena', 'LAYOUT/MAPAS/handarena/baskerville_handarena', 'LAYOUT/MAPAS/handarena/marmoreal_handarena']
  },
  heorot: {
    arena: ['LAYOUT/MAPAS/fundo_heorot', 'LAYOUT/MAPAS/fundo_yukon', 'LAYOUT/MAPAS/fundo_marmoreal'],
    hand: ['LAYOUT/MAPAS/handarena/heorot_handarena', 'LAYOUT/MAPAS/handarena/yukon_handarena', 'LAYOUT/MAPAS/handarena/marmoreal_handarena']
  },
  jardins_suspensos: {
    arena: ['LAYOUT/MAPAS/fundo_jardins_suspensos', 'LAYOUT/MAPAS/fundo_sarpedon', 'LAYOUT/MAPAS/fundo_marmoreal'],
    hand: ['LAYOUT/MAPAS/handarena/jardimsuspenso_handarena', 'LAYOUT/MAPAS/handarena/jardins_suspensos_handarena', 'LAYOUT/MAPAS/handarena/marmoreal_handarena']
  },
  mina_rei_salomao: {
    arena: ['LAYOUT/MAPAS/fundo_mina do rei salomão', 'LAYOUT/MAPAS/fundo_mina_rei_salomao', 'LAYOUT/MAPAS/fundo_marmoreal'],
    hand: ['LAYOUT/MAPAS/handarena/minadoreisalomao_handarena', 'LAYOUT/MAPAS/handarena/mina_rei_salomao_handarena', 'LAYOUT/MAPAS/handarena/marmoreal_handarena']
  }
});
let battleThemeRevision = 0;
function resolveBattleArt(stems, onFound, revision) {
  const exts = ['.png', '.jpg', '.jpeg', '.webp'];
  const candidates = stems.flatMap(stem => exts.map(ext => stem + ext));
  let at = 0;
  function next() {
    if (revision !== battleThemeRevision) return;
    if (at >= candidates.length) { onFound(''); return; }
    const path = encodeURI(candidates[at++]);
    const probe = new Image();
    probe.onload = () => {
      if (revision === battleThemeRevision) onFound(path);
    };
    probe.onerror = next;
    probe.src = path;
  }
  next();
}
function applyBattleTheme(mapId) {
  const themeId = BATTLE_ART_THEMES[mapId] ? mapId : 'marmoreal';
  const config = BATTLE_ART_THEMES[themeId];
  const revision = ++battleThemeRevision;
  const screen = document.getElementById('arena-screen');
  const hand = screen?.querySelector('.hud-bottom');
  if (!screen || !hand) return;
  screen.dataset.battleTheme = themeId;
  hand.dataset.battleTheme = themeId;
  // Retira imediatamente o tema anterior para impedir visual trocado durante o carregamento.
  screen.style.backgroundImage = 'none';
  hand.style.backgroundImage = 'none';
  hand.style.backgroundColor = '#101421';
  const load = (paths, element) => resolveBattleArt(paths, path => {
    element.style.backgroundImage = path ? `url("${path}")` : 'none';
  }, revision);
  load(config.arena, screen);
  load(config.hand, hand);
}
// Editar permanece livre: um rascunho inválido nunca substitui o último mapa válido.
function saveCalibratedMap() {
  if (!isMapEditorActive || !ARENAS_DATA[activeArenaId]) return false;
  const arena = ARENAS_DATA[activeArenaId];
  const candidate = {
    ...arena,
    nodes: BOARD_NODES.map(n => ({...n, zones:[...n.zones], colors:[...(n.colors || n.zones)]})),
    edges: BOARD_EDGES.map(e => [...e])
  };
  const result = validateArenaMap(candidate);
  if (!result.valid) {
    console.warn('[BRMATCHED] Rascunho não salvo:',result.errors.join(' '));
    return false;
  }
  // Persistência somente depois que todas as verificações passaram.
  try {
    localStorage.setItem('brmatched_map_edits_'+activeArenaId, JSON.stringify({
      version: arena.calibrationVersion || (activeArenaId === 'sarpedon' ? 2 : 1),
      nodes:candidate.nodes,edges:candidate.edges
    }));
    arena.nodes=candidate.nodes; arena.edges=candidate.edges;
    return true;
  } catch(err) { console.warn('Não foi possível salvar a calibração:', err); return false; }
}
function loadCalibratedMap(mapId) {
  const arena = ARENAS_DATA[mapId]; if (!arena) return;
  try {
    const key='brmatched_map_edits_'+mapId;
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved) return;
    const candidate = {...arena,nodes:saved.nodes,edges:saved.edges};
    if (saved.version !== (arena.calibrationVersion || (mapId === 'sarpedon' ? 2 : 1)) || !validateArenaMap(candidate).valid) {
      console.warn('[BRMATCHED] Calibração inválida ignorada:',mapId);
      localStorage.removeItem?.(key); return;
    }
    arena.nodes = saved.nodes.map(n => ({...n,zones:[...n.zones],colors:[...n.colors]}));
    arena.edges = saved.edges.map(e => [...e]);
  } catch(err) { console.warn('Calibração local ignorada:', err); }
}
function abandonInvalidMapDraft() {
  if (!isMapEditorActive) return;
  const arena=ARENAS_DATA[activeArenaId];
  if (arena && !validateArenaMap({...arena,nodes:BOARD_NODES,edges:BOARD_EDGES}).valid) {
    console.warn('[BRMATCHED] Rascunho inválido descartado; restauração do último mapa válido.');
    applyArenaMap(activeArenaId);
  }
  isMapEditorActive=false;
  const edit=document.getElementById('btn-edit-map');
  if (edit) {edit.innerText='🛠️ Modo Editor: OFF';edit.style.background='#8b5cf6';}
  for (const id of ['btn-clear-edges','btn-export-map']) {
    const element=document.getElementById(id);if(element)element.style.display='none';
  }
  document.getElementById('board-nodes-container')?.classList.remove('editor-mode');
}
function applyArenaMap(mapId) { 
  if (ARENAS_DATA[mapId] && !isBattleArenaReady(mapId)) {
    console.warn('[BRMATCHED] Mapa bloqueado até a calibração:', mapId);
    return false;
  }
  const defaultMap = { id: 'marmoreal', image: 'LAYOUT/MAPAS/MARMOREAL.png', width: 900, height: 520 };
  const mapData = (typeof ARENAS_DATA !== 'undefined' && ARENAS_DATA[mapId]) ? ARENAS_DATA[mapId] : defaultMap; activeArenaId = mapData.id || 'marmoreal';
  loadCalibratedMap(activeArenaId);
  if (Array.isArray(mapData.nodes) && mapData.nodes.length && Array.isArray(mapData.edges)) {
    const secretSet = new Set(Array.isArray(mapData.secretPassages) ? mapData.secretPassages : []);
    brm4ClosedDoors = new Set();
    currentManeuverActorDoorSpent = 0;
    BOARD_NODES = mapData.nodes.map(n => ({...n, zones:[...n.zones], colors:[...n.colors], secretPassage: !!(n.secretPassage || secretSet.has(n.id))}));
    BOARD_EDGES = mapData.edges.map(e => [...e]);
    P1_START_NODE = mapData.startNodes[0];
    P2_START_NODE = mapData.startNodes[1];
    rebuildGraph();
  }
  applyBattleTheme(activeArenaId);
  const container = document.getElementById('board-nodes-container'); 
  if (container) {
    const primaryImage = encodeURI(mapData.image);
    container.style.backgroundImage = activeArenaId === 'sarpedon' ? `url('${primaryImage}')` : `url('${primaryImage}'), url('LAYOUT/MAPAS/MARMOREAL.png')`;
    container.style.width = `${mapData.width || 900}px`;
    container.style.height = `${mapData.height || 520}px`;
    if (activeArenaId === 'sarpedon') {
      const expectedArenaId = activeArenaId;
      const probe = new Image();
      probe.onerror = () => {
        if (activeArenaId !== expectedArenaId) return;
        container.style.backgroundImage = "url('LAYOUT/MAPAS/SARPEDON.PNG'), url('LAYOUT/MAPAS/SARPEDON.png')";
        console.warn('[BRMATCHED] Arte Sarpedon Beta indisponível, tentando imagem original.');
      };
      probe.src = primaryImage;
    }
  }
}
// Preparação: uma zona é uma região CONTÍNUA da mesma cor.
// Compartilhar uma cor com uma ilha desconectada não autoriza o posicionamento.
function isSameConnectedSetupArea(from, to) {
  if (from === to || !BOARD_NODES[from] || !BOARD_NODES[to]) return false;
  const common = (BOARD_NODES[from].zones || []).filter(z => (BOARD_NODES[to].zones || []).includes(z));
  return common.some(color => {
    const seen = new Set([from]); const queue = [from];
    while (queue.length) {
      const here = queue.shift();
      for (const next of (ADJ_LIST[here] || [])) {
        if (seen.has(next) || !(BOARD_NODES[next]?.zones || []).includes(color)) continue;
        if (next === to) return true;
        seen.add(next); queue.push(next);
      }
    }
    return false;
  });
}

function getSidekickSetupAnchor(fighter) {
  if (!fighter) return -1;
  return Number.isInteger(fighter.setupAnchorPos) ? fighter.setupAnchorPos : fighter.pos;
}

function getValidSidekickSetupNodes(fighter) {
  const origin = getSidekickSetupAnchor(fighter);
  if (!fighter || origin < 0) return [];
  // V97.8.1: toda preparação de ajudante usa a posição inicial do herói
  // como âncora estável. Isso impede regressões com Marujo, Merlin,
  // Coelho, Arqueiros e qualquer outro ajudante de abertura.
  return BOARD_NODES
    .filter(node => !isNodeOccupied(node.id) && isSameConnectedSetupArea(origin, node.id))
    .map(node => node.id);
}

function getValidFogSetupNodes(fighter) {
  const origin = getSidekickSetupAnchor(fighter);
  if (!fighter || fighter.id !== 'invisible' || origin < 0) return [];
  // Regra oficial do Homem Invisível: 3 fichas de névoa em espaços diferentes da sua zona
  // (pode inclusive colocar uma ficha no espaço ocupado por um lutador).
  const taken = new Set([...(fighter1?.fogNodes || []), ...(fighter2?.fogNodes || [])]);
  return BOARD_NODES
    .filter(node => shareZone(origin, node.id) && !taken.has(node.id))
    .map(node => node.id);
}

function autoPlaceAiSidekicks(fighter) {
  if (!fighter.sidekick || fighter.sidekick.startsOffBoard) { fighter.sidekicks = []; return; }
  fighter.sidekicks = [];
  for (let i = 0; i < fighter.sidekick.count; i++) {
    let validNodes = getValidSidekickSetupNodes(fighter); validNodes.sort((a, b) => calcDistance(fighter.pos, a) - calcDistance(fighter.pos, b));
    if (validNodes.length === 0) {
      console.warn('[BRMATCHED] Sem espaço de preparação válido para', fighter.sidekick.name);
      break;
    }
    let chosenPos = validNodes[0];
    const skIcon = (Array.isArray(fighter.sidekick.iconImgs) && fighter.sidekick.iconImgs[fighter.sidekicks.length]) || fighter.sidekick.iconImg;
    fighter.sidekicks.push({ name: fighter.sidekick.name, maxHp: fighter.sidekick.hp, hp: fighter.sidekick.hp, range: fighter.sidekick.range, pos: chosenPos, startTurnPos: chosenPos, isHero: false, iconImg: skIcon, iconFallback: fighter.sidekick.iconFallback, owner: fighter });
  }
}

function launchBattle(forcedStartingPlayer = null) {
  try {
    if (!p1Confirmed || (currentGameMode === 'multi' && !p2Confirmed)) {
      updateConfirmButtons(); return;
    }
    localHandAuthorizedPlayer = 0; localHandPendingPlayer = 0;
    if (typeof HEROES_DATA === 'undefined' || !HEROES_DATA.length) { alert("ERRO CRÍTICO: O arquivo dados.js não foi carregado. Verifique se o nome do arquivo é exatamente dados.js."); return; }
    if (!isBattleArenaReady(selectedBattleArena)) { alert('Mapa inválido: ' + validateArenaMap(ARENAS_DATA[selectedBattleArena]).errors.join(' ')); return; }
    applyArenaMap(selectedBattleArena);
    rebuildGraph(); clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); clearTimeout(gameOverTimer); clearCombatTimers(); initAudio(); hideCardPreview();
    window.BRMatchedFinalFX?.reset();
    const goOverlay = document.getElementById('game-over-overlay'); if (goOverlay) goOverlay.style.display = 'none';
    const discModal = document.getElementById('discard-modal'); if (discModal) discModal.classList.remove('active');
    const choiceModal = document.getElementById('v59-choice-modal'); if (choiceModal) choiceModal.classList.remove('active'); v59ChoiceActive = false;
    const aliceModal = document.getElementById('alice-size-modal'); if (aliceModal) aliceModal.classList.remove('active');
  const mulliganModal = document.getElementById('mulligan-modal'); if (mulliganModal) mulliganModal.classList.remove('active');
    const prophModal = document.getElementById('prophecy-modal'); if (prophModal) prophModal.classList.remove('active');
    const inspModal = document.getElementById('inspect-hand-modal'); if (inspModal) inspModal.classList.remove('active');
    window.BRMatchedLearning?.newGame?.();
    brmResetHistory();
    
    addBattleLog(`⚔️ Preparação da Batalha em ${ARENAS_DATA[activeArenaId]?.name || 'Marmoreal'}!`, 'sys');
    const total = getTotalNodes();
    const startNode1 = (typeof P1_START_NODE !== 'undefined' && P1_START_NODE < total) ? P1_START_NODE : 0;
    const startNode2 = (typeof P2_START_NODE !== 'undefined' && P2_START_NODE < total) ? P2_START_NODE : 27;

    const h1 = HEROES_DATA[p1HeroIdx] || HEROES_DATA[0]; const h2 = HEROES_DATA[p2HeroIdx] || HEROES_DATA[1];
    
    fighter1 = { id: h1.id, name: h1.name, iconImg: h1.iconImg, iconFallback: h1.iconFallback, move: h1.move, range: h1.range, passive: h1.passive, sidekick: h1.sidekick, sidekicks: [], cardBack: h1.cardBack, abilityCard: h1.abilityCard, maxHp: h1.hp, hp: h1.hp, pos: startNode1, startTurnPos: startNode1, setupAnchorPos: startNode1, isHero: true, deck: createDeck(h1), hand: [], discard: [], mulliganUsed: false, size: (h1.id === 'alice' ? 'BIG' : null), form: (h1.id==='jekyll'?'JEKYLL':null), rage: (h1.id === 'beowulf' ? 1 : 0), fogNodes: [] }; fighter1.owner = fighter1;
    fighter2 = { id: h2.id, name: h2.name, iconImg: h2.iconImg, iconFallback: h2.iconFallback, move: h2.move, range: h2.range, passive: h2.passive, sidekick: h2.sidekick, sidekicks: [], cardBack: h2.cardBack, abilityCard: h2.abilityCard, maxHp: h2.hp, hp: h2.hp, pos: startNode2, startTurnPos: startNode2, setupAnchorPos: startNode2, isHero: true, deck: createDeck(h2), hand: [], discard: [], mulliganUsed: false, size: (h2.id === 'alice' ? 'BIG' : null), form: (h2.id==='jekyll'?'JEKYLL':null), rage: (h2.id === 'beowulf' ? 1 : 0), fogNodes: [] }; fighter2.owner = fighter2;
    if (typeof brm5InitFighter === 'function') { brm5InitFighter(fighter1); brm5InitFighter(fighter2); }
    if (typeof brm6InitFighter === 'function') { brm6InitFighter(fighter1); brm6InitFighter(fighter2); }
    if (typeof brm5PendingBonusAttack !== 'undefined') brm5PendingBonusAttack = null;
    
    for (let i = 0; i < 5; i++) { drawCard(fighter1, true); drawCard(fighter2, true); }
    
    startingPlayer = (forcedStartingPlayer === 1 || forcedStartingPlayer === 2)
      ? forcedStartingPlayer
      : ((Math.random() < 0.5) ? 1 : 2);
    activePlayer = (currentGameMode === 'solo') ? 1 : startingPlayer; actionsLeft = 2; isGameOver = false; lastDefeatByExhaustion = false; isProcessingTurn = false; maneuverFightersQueue = []; currentManeuverActor = null; currentManeuverBoostBonus = 0; isSelectingBoostCard = false; postCombatQueue = []; pendingWingedFrenzyRevive = null; pendingJackalopeHorns = null; bigfootTurnEndProcessed = false; pendingBigfootZoneSelection = null; pendingBoardPick = null; pendingHandPick = null; closeHandPickConfirmModal(); pendingInspectHandCallback = null; tempAttackCardIdx = -1; tempAttacker = null; tempTarget = null; pendingAttackCard = null; pendingDefenseCard = null; pendingArthurBoostCard = null; pendingTeleportUnit = null; pendingBewildermentChoice = false; pendingTeleportController = 0; pendingBewildermentAfterEffect = null; pendingCombatMoveChoice = null;
    const starterFighter = startingPlayer === 1 ? fighter1 : fighter2;
    const starterLabel = (currentGameMode === 'solo' && startingPlayer === 2)
      ? `${starterFighter.name} (IA)`
      : `Jogador ${startingPlayer} (${starterFighter.name})`;
    addBattleLog(`🎲 SORTEIO INICIAL: ${starterLabel} venceu o sorteio e começa a partida!`, startingPlayer === 1 ? 'p1' : 'p2');
    
    const hudP1Ico = document.getElementById('hud-p1-ico'); if (hudP1Ico) { if (fighter1.iconImg) { hudP1Ico.style.backgroundImage = safeBgImg(fighter1.iconImg); hudP1Ico.innerText = ''; } else { hudP1Ico.style.backgroundImage = 'none'; hudP1Ico.innerText = fighter1.iconFallback; } }
    const p1Pass = document.getElementById('hud-p1-passive'); if (p1Pass) p1Pass.innerText = fighter1.passive;
    
    const hudP2Ico = document.getElementById('hud-p2-ico'); if (hudP2Ico) { if (fighter2.iconImg) { hudP2Ico.style.backgroundImage = safeBgImg(fighter2.iconImg); hudP2Ico.innerText = ''; } else { hudP2Ico.style.backgroundImage = 'none'; hudP2Ico.innerText = fighter2.iconFallback; } }
    const p2Pass = document.getElementById('hud-p2-passive'); if (p2Pass) p2Pass.innerText = fighter2.passive;
    
    applyArenaMap(activeArenaId); drawBoardSvg();
    setupQueue = [];
    const enqueueSetupFor = (playerNum) => {
      const f = playerNum === 1 ? fighter1 : fighter2;
      if (f.sidekick && !f.sidekick.startsOffBoard) { for (let i = 0; i < f.sidekick.count; i++) { setupQueue.push({ type: 'PLACE_SIDEKICK', player: playerNum, fighter: f, index: i + 1, total: f.sidekick.count }); } }
      if (f.id === 'alice') { setupQueue.push({ type: 'ALICE_SIZE', player: playerNum, fighter: f }); }
      if (f.id === 'invisible') { f.fogNodes = []; for (let i = 0; i < 3; i++) { setupQueue.push({ type: 'PLACE_FOG', player: playerNum, fighter: f, index: i + 1, total: 3 }); } }
    };
    if (currentGameMode === 'multi' || currentGameMode === 'online') {
      const setupOrder = startingPlayer === 2 ? [2, 1] : [1, 2];
      setupOrder.forEach((pNum) => {
        const f = pNum === 1 ? fighter1 : fighter2;
        setupQueue.push({ type: 'MULLIGAN', player: pNum, fighter: f });
      });
      setupOrder.forEach(enqueueSetupFor);
    } else {
      setupQueue.push({ type: 'MULLIGAN', player: 1, fighter: fighter1 });
      enqueueSetupFor(1);
      if (typeof brmAiEvaluateInitialMulligan === 'function') brmAiEvaluateInitialMulligan(fighter2);
      autoPlaceAiSidekicks(fighter2); if (fighter2.id === 'alice') fighter2.size = 'BIG'; brm3InitializeFog(fighter2);
    }

    showScreen('arena-screen'); window.BRMatchedExtraFX?.opening(); playSoundEffect('battle_start.mp3', 523, 'sine', 0.25);
    if (currentGameMode !== 'online' && typeof brmOnlineShowTurnToast === 'function') {
      brmOnlineShowTurnToast(`🎲 SORTEIO: ${starterLabel} começa a partida!`, 'turn', 4200);
    }
    processNextSetupStep();
  } catch(e) { console.error("Erro ao Iniciar Batalha:", e); alert("Erro ao iniciar a batalha: " + e.message); }
}

function processNextSetupStep() {
  if (setupQueue.length === 0) {
    interactionState = 'IDLE';
    currentSetupTask = null;
    activePlayer = startingPlayer === 2 ? 2 : 1;
    actionsLeft = 2;
    const starter = activePlayer === 1 ? fighter1 : fighter2;
    const other = activePlayer === 1 ? fighter2 : fighter1;
    const starterLabel = (currentGameMode === 'solo' && activePlayer === 2)
      ? `${starter.name} (IA)`
      : `Jogador ${activePlayer} (${starter.name})`;
    const isBuildingOnlineInit = currentGameMode === 'online' && !(typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.());
    if (isBuildingOnlineInit) {
      if (typeof brmHasPendingTurnStartAbility === 'function' && brmHasPendingTurnStartAbility(starter, other)) {
        interactionState = 'ONLINE_TURN_START';
      }
      setBannerLog(`🎲 Sorteio inicial: ${starterLabel} começa o Turno 1!`, 'sys');
      updateArenaUI(true);
      return;
    }
    if (currentGameMode === 'online' && activePlayer !== onlineMySeat && typeof brmHasPendingTurnStartAbility === 'function' && brmHasPendingTurnStartAbility(starter, other)) {
      interactionState = 'ONLINE_TURN_START';
      isProcessingTurn = false;
      setBannerLog(`⏳ Aguardando ${starter.name} resolver habilidade de início de turno (Online)...`, 'sys', true);
      updateArenaUI(true);
      return;
    }
    setBannerLog(`⚔️ Preparação concluída! Turno 1 de ${starterLabel} iniciado!`, 'sys');
    updateArenaUI(true);
    if (currentGameMode === 'solo' && activePlayer === 2) {
      brmRunTurnStartAbility();
      return;
    }
    if (typeof brmHasPendingTurnStartAbility === 'function' && brmHasPendingTurnStartAbility(starter, other)) {
      if (currentGameMode === 'online') {
        brmRunTurnStartAbility(() => {
          if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
            window.BRMatchedOnline.scheduleSync('turn-start-resolved');
          }
        });
      } else {
        brmRunTurnStartAbility();
      }
    }
    return;
  }
  currentSetupTask = setupQueue.shift();
  if (currentSetupTask.type === 'PLACE_SIDEKICK') { interactionState = 'SETUP_SIDEKICKS'; let f = currentSetupTask.fighter; let countTxt = currentSetupTask.total > 1 ? ` (${currentSetupTask.index}/${currentSetupTask.total})` : ''; setBannerLog(`📍 PREPARAÇÃO (Jogador ${currentSetupTask.player}): Onde deseja posicionar o ajudante ${f.sidekick.name}${countTxt} em uma casa livre da mesma região contínua de ${f.name}? Clique num espaço verde!`, 'sys', true); updateArenaUI(true); }
  else if (currentSetupTask.type === 'PLACE_FOG') {
    const validFog = getValidFogSetupNodes(currentSetupTask.fighter);
    if (!validFog.length) { processNextSetupStep(); return; }
    interactionState = 'SETUP_FOG';
    setBannerLog(`🌫️ PREPARAÇÃO (Jogador ${currentSetupTask.player}): Posicione a ficha de névoa (${currentSetupTask.index}/${currentSetupTask.total}) em um espaço diferente da zona de ${currentSetupTask.fighter.name}. Clique num espaço verde!`, 'sys', true);
    updateArenaUI(true);
  }
  else if (currentSetupTask.type === 'MULLIGAN') {
    interactionState = 'SETUP_MULLIGAN';
    const f = currentSetupTask.fighter;
    const pNum = currentSetupTask.player;
    const isBuildingOnlineInit = currentGameMode === 'online' && !(typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.());
    if (isBuildingOnlineInit || (currentGameMode === 'online' && pNum !== onlineMySeat)) {
      const m = document.getElementById('mulligan-modal');
      if (m) m.classList.remove('active');
      setBannerLog(`🃏 MULLIGAN: Aguardando Jogador ${pNum} (${f.name}) decidir sobre a mão inicial (Online)...`, 'sys', true);
      updateArenaUI(true);
    } else if (currentGameMode === 'multi') {
      setBannerLog(`🃏 Jogador ${pNum} (${f.name}): deseja fazer Mulligan ou iniciar a partida com essas cartas?`, 'sys', true);
      updateArenaUI(true);
      if (!localHandLocked()) openMulliganModalForTask(currentSetupTask);
    } else {
      setBannerLog(`🃏 Jogador ${pNum} (${f.name}): deseja fazer Mulligan ou iniciar a partida com essas cartas?`, 'sys', true);
      updateArenaUI(true);
      openMulliganModalForTask(currentSetupTask);
    }
  }
  else if (currentSetupTask.type === 'ALICE_SIZE') {
    interactionState = 'SETUP_ALICE_SIZE';
    let modal = document.getElementById('alice-size-modal');
    if (currentGameMode === 'online' && currentSetupTask.player !== onlineMySeat) {
      if (modal) modal.classList.remove('active');
      setBannerLog(`🍄 PREPARAÇÃO: Aguardando Jogador ${currentSetupTask.player} escolher o tamanho inicial da Alice (Online)...`, 'sys', true);
    } else {
      const titleEl = document.getElementById('alice-modal-title');
      if (titleEl) titleEl.innerText = `🍄 TAMANHO DA ALICE (JOGADOR ${currentSetupTask.player})`;
      if (modal) modal.classList.add('active');
      setBannerLog(`🍄 PREPARAÇÃO: Escolha se a Alice começará GIGANTE (+2 Ataque) ou PEQUENA (+1 Defesa)!`, 'sys', true);
    }
    updateArenaUI();
  }
}
function confirmAliceInitialSize(chosenSize) {
  if (isOnlineWaitingOpponent()) return;
  if (interactionState !== 'SETUP_ALICE_SIZE' || !currentSetupTask) return;
  let f = currentSetupTask.fighter; f.size = chosenSize; window.BRMatchedFX?.heroAbility('alice', f.pos, 'size'); document.getElementById('alice-size-modal').classList.remove('active'); playSoundEffect('confirm.mp3', 620, 'triangle', 0.15); addBattleLog(`🍄 ${f.name} iniciou no modo ${chosenSize === 'BIG' ? 'GIGANTE (+2 Ataque)' : 'PEQUENA (+1 Defesa)'}.`, currentSetupTask.player === 1 ? 'p1' : 'p2'); processNextSetupStep();
}
function brmShufflePile(pile) {
  if (!Array.isArray(pile)) return;
  for (let i = pile.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pile[i], pile[j]] = [pile[j], pile[i]];
  }
}
function brmExecuteMulligan(fighter) {
  if (!fighter || fighter.mulliganUsed) return false;
  fighter.mulliganUsed = true;
  const count = Array.isArray(fighter.hand) && fighter.hand.length > 0 ? fighter.hand.length : 5;
  while (fighter.hand.length > 0) fighter.deck.push(fighter.hand.pop());
  brmShufflePile(fighter.deck);
  for (let i = 0; i < count; i++) {
    if (!drawCard(fighter, true)) break;
  }
  return true;
}
function brmAiEvaluateInitialMulligan(aiFighter) {
  if (!aiFighter || aiFighter.mulliganUsed || !Array.isArray(aiFighter.hand)) return false;
  const hasOffense = aiFighter.hand.some(c => c && (c.type === 'ATAQUE' || c.type === 'VERSATIL'));
  const hasDefense = aiFighter.hand.some(c => c && (c.type === 'DEFESA' || c.type === 'VERSATIL'));
  if (!hasOffense || !hasDefense) {
    if (brmExecuteMulligan(aiFighter)) {
      addBattleLog(`🔄 MULLIGAN: ${aiFighter.name} (IA) embaralhou a mão inicial e comprou 5 novas cartas.`, 'p2');
      return true;
    }
  }
  return false;
}
function openMulliganModalForTask(task) {
  if (!task || !task.fighter) return;
  const modal = document.getElementById('mulligan-modal');
  if (!modal) return;
  const f = task.fighter;
  const titleEl = document.getElementById('mulligan-modal-title');
  if (titleEl) titleEl.textContent = `MÃO INICIAL — JOGADOR ${task.player} (${f.name.toUpperCase()})`;
  const qEl = document.getElementById('mulligan-modal-question');
  if (qEl) qEl.textContent = `Jogador ${task.player} (${f.name}), você deseja fazer Mulligan ou iniciar a partida com essas cartas?`;
  const grid = document.getElementById('mulligan-cards-grid');
  if (grid) {
    grid.replaceChildren();
    (f.hand || []).forEach((card) => {
      const tile = document.createElement('div');
      tile.className = 'mulligan-card-tile';
      tile.title = `${card.titlePt || card.name} (${card.type} · Valor ${card.val || 0} · Reforço ${card.boost || 0}) — clique para ampliar`;
      if (card.img && typeof formatCardUrl === 'function') {
        tile.style.backgroundImage = formatCardUrl(card.img);
      } else {
        const fb = document.createElement('div');
        fb.className = 'mulligan-card-fallback';
        fb.textContent = `${card.titlePt || card.name} (${card.val || 0})`;
        tile.appendChild(fb);
      }
      tile.onclick = () => { if (typeof inspectCard === 'function') inspectCard(card, f.id); };
      grid.appendChild(tile);
    });
  }
  const redrawBtn = modal.querySelector ? modal.querySelector('.mulligan-redraw-btn') : null;
  if (redrawBtn) redrawBtn.disabled = !!f.mulliganUsed;
  modal.classList.add('active');
}
function confirmMulliganDecision(doMulligan) {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (interactionState !== 'SETUP_MULLIGAN' || !currentSetupTask) return;
  const f = currentSetupTask.fighter;
  const pNum = currentSetupTask.player;
  const modal = document.getElementById('mulligan-modal');
  if (modal) modal.classList.remove('active');
  if (doMulligan && !f.mulliganUsed) {
    brmExecuteMulligan(f);
    playSoundEffect('card_draw.mp3', 560, 'triangle', 0.2);
    addBattleLog(`🔄 MULLIGAN: Jogador ${pNum} (${f.name}) trocou a mão inicial (1/1) e comprou 5 novas cartas!`, pNum === 1 ? 'p1' : 'p2');
    if (typeof brmOnlineShowTurnToast === 'function' && (currentGameMode !== 'online' || onlineMySeat === pNum)) {
      brmOnlineShowTurnToast(`🔄 Mulligan feito! Nova mão de 5 cartas comprada.`, 'turn', 2600);
    }
  } else {
    playSoundEffect('confirm.mp3', 620, 'triangle', 0.15);
    addBattleLog(`✓ MÃO MANTIDA: Jogador ${pNum} (${f.name}) decidiu jogar com a mão inicial.`, pNum === 1 ? 'p1' : 'p2');
  }
  processNextSetupStep();
}
function resetBattle() {
  if (currentGameMode === 'online' && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
    window.BRMatchedOnline.requestRematch?.('instant');
    return;
  }
  window.BRMatchedFinalFX?.reset(); gameOverImageRequest++; document.getElementById('game-over-overlay').style.display = 'none'; launchBattle();
}

let restlessSpiritsPrimaryNode = null;
function executeRestlessSpiritsOnNode(owner, cellId, adjacentId) {
  let allEnemies = getAllMyFighters(activePlayer === 1 ? 2 : 1);
  let killedAny = false;
  const atkTag = activePlayer === 1 ? 'p1' : 'p2';
  allEnemies.forEach(enemy => {
    if (enemy.obj.pos === cellId || enemy.obj.pos === adjacentId) {
      const hpBefore = enemy.obj.hp;
      enemy.obj.hp = Math.max(0, enemy.obj.hp - 2);
      const dealt = Math.max(0, hpBefore - enemy.obj.hp);
      if (dealt > 0) {
        if (typeof brmRecordDamageDealt === 'function') brmRecordDamageDealt(activePlayer, dealt);
        addBattleLog(`💥 DANO CAUSADO [Espíritos Inquietos]: ${dealt} de dano em ${enemy.obj.name} (${hpBefore} → ${enemy.obj.hp} PV).`, atkTag);
      }
      if (enemy.obj.hp === 0 && !enemy.isHero) killSidekick(enemy.obj);
      if (enemy.obj.hp === 0) killedAny = true;
      spawnFloatingText(enemy.obj.pos, '-2', '#ef4444'); triggerCellAnimation(enemy.obj.pos, 'damage-anim');
      if (typeof brm4OnUnitDamaged === 'function') brm4OnUnitDamaged(enemy.obj, 2);
    }
  });
  playSoundEffect('sword_hit.mp3', 300, 'square', 0.2);
  // V83: o dano termina a partida antes de efeitos de compra. Comprar
  // depois de eliminar o herói pode causar exaustão e alterar um vencedor.
  if (checkGameWinner()) { interactionState = 'IDLE'; restlessSpiritsPrimaryNode = null; return; }
  if (killedAny) {
    addBattleLog(`💀 Restless Spirits eliminou inimigo(s)! ${owner.name} comprou 1 carta.`, activePlayer === 1 ? 'p1' : 'p2');
    drawCard(owner);
  } else {
    addBattleLog(`✨ Restless Spirits atingiu o espaço #${cellId + 1}.`, activePlayer === 1 ? 'p1' : 'p2');
  }
  interactionState = 'IDLE'; restlessSpiritsPrimaryNode = null; updateArenaUI();
  if (!checkGameWinner()) {
    if (actionsLeft <= 0) checkHandLimitBeforeEndTurn(); else if (currentGameMode === 'solo' && activePlayer === 2) { aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); }
  }
}

// ==========================================
// V84+ - ARRASTAR MARCADOR PARA UMA CASA VÁLIDA
// Mantém a validação oficial de onCellClicked; arrastar é somente outra forma
// de escolher o destino. O modo editor usa o arrasto de casas separado.
// ==========================================
let combatPointerDrag = null;
let combatPointerSuppressClickUntil = 0;
function getDraggableCombatActor() {
  if (isMapEditorActive || isGameOver || localHandLocked() || isOnlineWaitingOpponent()) return null;
  if (interactionState === 'CHOOSE_COMBAT_MOVER' && pendingCombatMoveChoice) {
    if (currentGameMode === 'solo' && pendingCombatMoveChoice.controllerPlayer === 2) return null;
    const cands = (pendingCombatMoveChoice.candidates || []).filter(c => c?.obj?.hp > 0 && c.obj.pos >= 0);
    return cands.map(c => ({
      unit: c.obj,
      player: c.player,
      valid: getValidMoves(c.obj, pendingCombatMoveChoice.dist, c.player)
    }));
  }
  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) {
    if (currentGameMode === 'solo' && pendingBoardPick.controller === 2) return null;
    if (pendingBoardPick.kind === 'SPACE' && pendingBoardPick.dragUnit?.obj?.pos >= 0) {
      return {
        unit: pendingBoardPick.dragUnit.obj,
        player: pendingBoardPick.dragUnit.player,
        valid: pendingBoardPick.options.map(o => o.pos)
      };
    }
    return null;
  }
  // During the bot's turn, the human defender still owns post-combat movement.
  // Blocking all dragging on activePlayer===2 prevented Alice from moving
  // after defending with Mad as a Hatter.
  if (currentGameMode === 'solo' && activePlayer === 2 &&
      !(interactionState === 'POST_COMBAT_MOVE' && (postCombatQueue[0]?.controllerPlayer || postCombatQueue[0]?.unit.player) === 1)) return null;
  if (interactionState === 'MANEUVER_QUEUE') {
    // O jogador escolhe livremente qualquer combatente ainda disponível.
    // O arrasto seleciona o combatente de origem, mesmo antes do primeiro movimento.
    const remaining = currentManeuverActor ? [currentManeuverActor] : maneuverFightersQueue;
    const validActors = remaining.filter(f => f?.obj?.hp > 0 && f.obj.pos >= 0);
    return validActors.map(f => ({ unit: f.obj, player: activePlayer,
      valid: (typeof brm6GetHoudiniManeuverTeleportNodes === 'function' && brm6GetHoudiniManeuverTeleportNodes(f)) || getValidMoves(f.obj, getManeuverMaxDist(f), activePlayer) }));
  }
  if (interactionState === 'POST_COMBAT_MOVE' && postCombatQueue.length) {
    const move = postCombatQueue[0];
    if (move.unit.obj.hp <= 0 || (currentGameMode === 'solo' && (move.controllerPlayer || move.unit.player) === 2)) return null;
    return { unit: move.unit.obj, player: move.unit.player,
      valid: getValidMoves(move.unit.obj, move.dist, move.unit.player, move.ignoreEnemies) };
  }
  return null;
}
function combatDragCellAt(x, y) {
  const hit = document.elementFromPoint(x, y);
  const cell = hit?.closest?.('#board-nodes-container .board-cell');
  return cell ? Number(cell.dataset.id) : null;
}
function clearCombatDrag() {
  if (!combatPointerDrag) return;
  combatPointerDrag.ghost?.remove();
  const board = document.getElementById('board-nodes-container');
  board?.querySelectorAll('.drag-hover-valid, .drag-hover-invalid, .drag-source').forEach(el =>
    el.classList.remove('drag-hover-valid', 'drag-hover-invalid', 'drag-source'));
  combatPointerDrag = null;
}
function initCombatTokenDragging() {
  const board = document.getElementById('board-nodes-container');
  if (!board || board.dataset.tokenDraggingBound) return;
  board.dataset.tokenDraggingBound = '1';
  board.addEventListener('pointerdown', e => {
    if (e.button !== 0 || combatPointerDrag || isMapEditorActive || localHandLocked() || isOnlineWaitingOpponent()) return;
    // Arrasto direto de ficha de névoa durante escolha no mapa (BOARD_DIRECT_PICK / FOG).
    if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick?.kind === 'FOG') {
      const cell = e.target.closest('.board-cell');
      if (!cell) return;
      const cellId = Number(cell.dataset.id);
      const fogOwner = pendingBoardPick.fogOwner;
      let fogIndex = -1;
      for (const idx of pendingBoardPick.byIndex.keys()) {
        if (fogOwner?.fogNodes?.[idx] === cellId) { fogIndex = idx; break; }
      }
      if (fogIndex >= 0) {
        const dests = pendingBoardPick.byIndex.get(fogIndex).map(o => o.to);
        if (dests.length) {
          pendingBoardPick.selectedIndex = fogIndex;
          updateArenaUI();
          combatPointerDrag = {
            pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
            currentX: e.clientX, currentY: e.clientY, source: cell, token: null,
            isFogDrag: true, fogIndex, unit: null, allowed: new Set(dests), active: false, ghost: null
          };
          try { board.setPointerCapture(e.pointerId); } catch (_) { /* browser fallback */ }
          return;
        }
      }
      return;
    }
    const token = e.target.closest('.cell-token, .sidekick-token');
    const sourceCell = token?.closest('.board-cell');
    const dragCandidates = getDraggableCombatActor();
    const mover = Array.isArray(dragCandidates)
      ? dragCandidates.find(m => m.unit.pos === Number(sourceCell?.dataset.id))
      : dragCandidates;
    if (!token || !sourceCell || !mover || mover.unit.pos !== Number(sourceCell.dataset.id)) return;
    if (!mover.valid.length) return;
    combatPointerDrag = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
      currentX: e.clientX, currentY: e.clientY, source: sourceCell, token,
      unit: mover.unit, allowed: new Set(mover.valid), active: false, ghost: null };
    // Captura o ponteiro para que soltar fora do tabuleiro também cancele.
    try { board.setPointerCapture(e.pointerId); } catch (_) { /* browser fallback */ }
  });
  board.addEventListener('pointermove', e => {
    const d = combatPointerDrag;
    if (!d || d.pointerId !== e.pointerId) return;
    d.currentX = e.clientX; d.currentY = e.clientY;
    if (!d.active && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) >= 7) {
      d.active = true;
      let ghost;
      if (d.isFogDrag) {
        ghost = document.createElement('div');
        ghost.className = 'combat-drag-ghost fog-drag-ghost';
        ghost.style.width = '62px';
        ghost.style.height = '62px';
        ghost.style.borderRadius = '50%';
        ghost.style.backgroundImage = `url("${encodeURI('LAYOUT/ICONES DOS HEROIS/ficha de nevoa.png')}")`;
        ghost.style.backgroundSize = 'cover';
        ghost.style.backgroundPosition = 'center';
        ghost.style.border = '2px solid #7dd3fc';
        ghost.style.boxShadow = '0 0 16px rgba(56,189,248,0.95)';
        ghost.style.opacity = '0.85';
      } else {
        ghost = d.token.cloneNode(true);
        ghost.classList.add('combat-drag-ghost');
        ghost.style.width = `${d.token.getBoundingClientRect().width}px`;
        ghost.style.height = `${d.token.getBoundingClientRect().height}px`;
      }
      document.body.appendChild(ghost);
      d.ghost = ghost;
      d.source.classList.add('drag-source');
      hideCombatTooltip();
      if (e.pointerType === 'touch') e.preventDefault();
    }
    if (!d.active) return;
    if (e.cancelable) e.preventDefault();
    d.ghost.style.left = `${e.clientX}px`;
    d.ghost.style.top = `${e.clientY}px`;
    board.querySelectorAll('.drag-hover-valid, .drag-hover-invalid').forEach(el =>
      el.classList.remove('drag-hover-valid', 'drag-hover-invalid'));
    const id = combatDragCellAt(e.clientX, e.clientY);
    if (id === null || !Number.isInteger(id)) return;
    const target = board.querySelector(`.board-cell[data-id="${id}"]`);
    target?.classList.add(d.allowed.has(id) ? 'drag-hover-valid' : 'drag-hover-invalid');
  });
  board.addEventListener('pointerup', e => {
    const d = combatPointerDrag;
    if (!d || e.pointerId !== d.pointerId) return;
    const id = combatDragCellAt(e.clientX, e.clientY);
    const wasDragging = d.active;
    const wasAllowed = wasDragging && d.allowed.has(id);
    const actor = d.unit;
    const wasFog = !!d.isFogDrag;
    const fogIdx = d.fogIndex;
    clearCombatDrag();
    if (!wasDragging) return; // Clique convencional continua funcionando.
    combatPointerSuppressClickUntil = Date.now() + 350;
    if (e.cancelable) e.preventDefault();
    if (wasFog) {
      if (wasAllowed && interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick?.kind === 'FOG') {
        pendingBoardPick.selectedIndex = fogIdx;
        onCellClicked(id);
      } else {
        setBannerLog('🌫️ Movimento da névoa cancelado: solte em uma casa verde disponível.', 'sys', true);
      }
      return;
    }
    if (wasAllowed && interactionState === 'CHOOSE_COMBAT_MOVER' && pendingCombatMoveChoice) {
      const cand = pendingCombatMoveChoice.candidates.find(c => c.obj === actor);
      if (cand) {
        onCellClicked(cand.obj.pos);
        if (interactionState === 'POST_COMBAT_MOVE') onCellClicked(id);
        return;
      }
    }
    if (wasAllowed && (interactionState === 'MANEUVER_QUEUE'
      ? selectManeuverActor(actor)
      : getDraggableCombatActor()?.unit === actor)) {
      // Seleciona a peça arrastada; o clique no destino revalida a jogada.
      onCellClicked(id);
    } else {
      setBannerLog('👣 Movimento cancelado: solte o personagem numa casa verde disponível.', 'sys', true);
    }
  });
  board.addEventListener('pointercancel', clearCombatDrag);
  board.addEventListener('lostpointercapture', clearCombatDrag);
  // Em algumas versões do Chromium o pointerup chega fora do tabuleiro.
  // Nenhum ícone de arrasto pode permanecer destacado/solto após esse evento.
  window.addEventListener('pointerup', e => {
    if (combatPointerDrag && combatPointerDrag.pointerId === e.pointerId) clearCombatDrag();
  });
  window.addEventListener('blur', clearCombatDrag);
  // Após drag bem-sucedido o navegador pode gerar click na casa de origem/destino.
  // Bloqueia apenas esse clique sintético, nunca os cliques normais seguintes.
  board.addEventListener('click', e => {
    if (Date.now() < combatPointerSuppressClickUntil) {
      e.preventDefault(); e.stopImmediatePropagation();
    }
  }, true);
}

// Fúria Alada: a Harpia volta SOMENTE depois das movimentações da carta.
// O jogador escolhe um espaço livre que compartilhe uma zona com Medusa.
function wingedFrenzyReviveNodes(owner) {
  if (!owner || owner.hp <= 0 || owner.pos < 0) return [];
  return BOARD_NODES.map(node => node.id)
    .filter(id => !isNodeOccupied(id) && shareZone(owner.pos, id));
}
function completeWingedFrenzyRevive(cellId) {
  const pending = pendingWingedFrenzyRevive;
  if (!pending) return false;
  const {owner, player} = pending;
  const fallen = (owner.sidekicks || []).find(sk => sk.hp <= 0 || sk.pos < 0);
  if (!fallen || !wingedFrenzyReviveNodes(owner).includes(cellId)) return false;
  fallen.hp = fallen.maxHp;
  fallen.pos = cellId;
  fallen.startTurnPos = cellId;
  window.BRMatchedAdvancedFX?.summon(cellId);
  window.BRMatchedPolishFX?.sidekickReturn(cellId);
  window.BRMatchedFX?.heroAbility('medusa', cellId, 'harpy');
  addBattleLog(`🪽 Fúria Alada: Harpia retornou à casa #${cellId + 1}.`, player === 1 ? 'p1' : 'p2');
  pendingWingedFrenzyRevive = null;
  interactionState = 'IDLE';
  updateArenaUI();
  if (!checkGameWinner()) {
    if (actionsLeft <= 0) checkHandLimitBeforeEndTurn();
    else if (currentGameMode === 'solo' && activePlayer === 2) {
      clearTimeout(aiTimer);
      aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action'));
    }
  }
  return true;
}
function startWingedFrenzyReviveChoice() {
  const pending = pendingWingedFrenzyRevive;
  if (!pending) return false;
  const {owner, player} = pending;
  const fallen = (owner.sidekicks || []).find(sk => sk.hp <= 0 || sk.pos < 0);
  const options = fallen ? wingedFrenzyReviveNodes(owner) : [];
  if (!fallen || !options.length) {
    pendingWingedFrenzyRevive = null;
    addBattleLog('🪽 Fúria Alada: nenhuma Harpia derrotada ou casa livre na zona da Medusa.', 'sys');
    return false;
  }
  if (currentGameMode === 'solo' && player === 2) {
    // Somente o bot escolhe automaticamente, nunca o jogador humano.
    const enemies = getAllMyFighters(1);
    const sorted = options.slice().sort((a,b) => {
      const da = Math.min(...enemies.map(f=>calcDistance(a,f.obj.pos)), 999);
      const db = Math.min(...enemies.map(f=>calcDistance(b,f.obj.pos)), 999);
      return da - db;
    });
    completeWingedFrenzyRevive(sorted[0]);
    return true;
  }
  interactionState = 'WINGED_FRENZY_REVIVE';
  setBannerLog('🪽 FÚRIA ALADA: escolha uma casa VERDE, livre, na zona da Medusa para retornar uma Harpia.', 'sys', true);
  updateArenaUI();
  return true;
}

// ==========================================
// LÓGICA DE MOVIMENTO E CLIQUES
// ==========================================
function onCellClicked(cellId) {
  // Clique antigo, ponteiro fora do mapa ou casa órfã nunca move peças.
  if (typeof BOARD_NODES !== 'undefined' &&
      (!Number.isInteger(cellId) || !BOARD_NODES[cellId] || BOARD_NODES[cellId].id !== cellId)) return;
  if (localHandLocked() || (typeof isOnlineWaitingOpponent === 'function' && isOnlineWaitingOpponent())) return;
  if (isMapEditorActive || isGameOver) return;

  // Desengajar (Pé Grande): destinos são escolhidos diretamente no tabuleiro.
  if (interactionState === 'BIGFOOT_ZONE_SELECT' && pendingBigfootZoneSelection) {
    const pending = pendingBigfootZoneSelection;
    const unit = pending.unit;
    const choices = brmBigfootValidZoneNodes(unit);
    if (cellId !== unit.pos && !choices.includes(cellId)) {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog('⚠️ Escolha uma casa VERDE válida, ou clique no próprio lutador para permanecer.', 'sys', true);
      return;
    }
    pendingBigfootZoneSelection = null;
    interactionState = 'IDLE';
    if (unit.hp > 0 && unit.pos >= 0 && cellId !== unit.pos) {
      const from = unit.pos;
      unit.pos = cellId;
      window.BRMatchedFX?.moveUnit(unit, from, cellId, 'teleport');
      addBattleLog(`🌲 ${pending.label}: ${unit.name} colocado na casa #${cellId + 1}.`, pending.ownerPlayer === 1 ? 'p1' : 'p2');
    }
    updateArenaUI();
    pending.done();
    return;
  }

  if (interactionState === 'WINGED_FRENZY_REVIVE') {
    if (!completeWingedFrenzyRevive(cellId)) {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog('⚠️ Selecione uma casa LIVRE na zona da Medusa para retornar a Harpia.', 'sys', true);
    }
    return;
  }

  if (interactionState === 'CHOOSE_COMBAT_MOVER' && pendingCombatMoveChoice) {
    let clicked = getFighterAt(cellId);
    if (clicked && pendingCombatMoveChoice.candidates.some(c => c.obj === clicked.obj)) {
      // Quem escolhe o deslocamento nao altera a equipe do lutador movido.
      // Escaramuca pode mover o adversario: a passagem por aliados/inimigos
      // deve seguir a equipe REAL da peca escolhida.
      let chosenUnit = {
        player: clicked.player,
        obj: clicked.obj,
        isHero: clicked.isHero,
        owner: clicked.owner
      };
      let dist = pendingCombatMoveChoice.dist;
      const movementController = pendingCombatMoveChoice.controllerPlayer;
      pendingCombatMoveChoice = null;
      postCombatQueue.unshift({ unit: chosenUnit, dist: dist, controllerPlayer: movementController });
      processNextPostCombatMove();
    } else {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog('⚠️ Clique em um dos combatentes envolvidos destacados em DOURADO!', 'sys', true);
    }
    return;
  }

  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) {
    const pick = pendingBoardPick;
    if (pick.kind === 'FOG') {
      const fogOwner = pick.fogOwner;
      // Clicar em uma ficha de névoa elegível seleciona (ou troca) a névoa ativa.
      for (const idx of pick.byIndex.keys()) {
        if (fogOwner?.fogNodes?.[idx] === cellId) {
          pick.selectedIndex = idx;
          playSoundEffect('click.mp3', 520, 'sine', 0.1);
          setBannerLog(`🌫️ ${pick.title} — Névoa selecionada! Clique em uma casa verde (ou arraste-a) para mover.`, 'sys', true);
          updateArenaUI();
          return;
        }
      }
      if (pick.selectedIndex !== null) {
        const match = (pick.byIndex.get(pick.selectedIndex) || []).find(o => o.to === cellId);
        if (match) {
          pendingBoardPick = null;
          interactionState = pick.prevState === 'BOARD_DIRECT_PICK' ? 'IDLE' : pick.prevState;
          playSoundEffect('teleport.mp3', 560, 'sine', 0.14);
          pick.onChosen(match);
          return;
        }
      }
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog(
        pick.selectedIndex === null
          ? '⚠️ Primeiro clique ou arraste uma das fichas de névoa destacadas no mapa!'
          : '⚠️ Destino inválido: clique em uma casa verde disponível!',
        'sys', true
      );
      return;
    }
    if (pick.kind === 'SPACE') {
      const match = pick.options.find(o => o.pos === cellId);
      if (match) {
        pendingBoardPick = null;
        interactionState = pick.prevState === 'BOARD_DIRECT_PICK' ? 'IDLE' : pick.prevState;
        playSoundEffect('teleport.mp3', 560, 'sine', 0.14);
        pick.onChosen(match);
      } else if (pick.skipOption && pick.dragUnit?.obj?.pos === cellId && !/ganhar|ação/i.test(String(pick.skipOption.label || ''))) {
        finishBoardPickSkip();
      } else {
        playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
        setBannerLog('⚠️ Espaço inválido: clique em uma das casas circuladas no mapa!', 'sys', true);
      }
      return;
    }
    if (pick.kind === 'UNIT') {
      const match = pick.options.find(o => o.unit?.obj?.pos === cellId);
      if (match) {
        pendingBoardPick = null;
        interactionState = pick.prevState === 'BOARD_DIRECT_PICK' ? 'IDLE' : pick.prevState;
        playSoundEffect('confirm.mp3', 560, 'sine', 0.12);
        pick.onChosen(match);
      } else {
        playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
        setBannerLog('⚠️ Clique em um dos personagens destacados no mapa!', 'sys', true);
      }
      return;
    }
  }

  if (interactionState === 'SETUP_SIDEKICKS' && currentSetupTask) {
    let validNodes = getValidSidekickSetupNodes(currentSetupTask.fighter);
    if (validNodes.includes(cellId)) {
      window.BRMatchedAdvancedFX?.summon(cellId); window.BRMatchedPolishFX?.sidekickReturn(cellId);
      let f = currentSetupTask.fighter; const skIcon = (Array.isArray(f.sidekick.iconImgs) && f.sidekick.iconImgs[f.sidekicks.length]) || f.sidekick.iconImg; f.sidekicks.push({ name: f.sidekick.name, maxHp: f.sidekick.hp, hp: f.sidekick.hp, range: f.sidekick.range, pos: cellId, startTurnPos: cellId, isHero: false, iconImg: skIcon, iconFallback: f.sidekick.iconFallback, owner: f });
      playSoundEffect('step.mp3', 640, 'triangle', 0.12); addBattleLog(`📍 ${f.sidekick.name} posicionado na casa #${cellId + 1}.`, currentSetupTask.player === 1 ? 'p1' : 'p2'); processNextSetupStep();
    } else { playSoundEffect('error.mp3', 160, 'sawtooth', 0.1); setBannerLog('⚠️ Casa inválida: escolha uma casa livre na região contínua da zona do seu herói!', 'sys', true); }
    return;
  }

  if (interactionState === 'SETUP_FOG' && currentSetupTask) {
    let validNodes = getValidFogSetupNodes(currentSetupTask.fighter);
    if (validNodes.includes(cellId)) {
      let f = currentSetupTask.fighter;
      if (!Array.isArray(f.fogNodes)) f.fogNodes = [];
      f.fogNodes.push(cellId);
      window.BRMatchedAdvancedFX?.summon?.(cellId);
      playSoundEffect('teleport.mp3', 520, 'sine', 0.14);
      addBattleLog(`🌫️ Ficha de névoa (${currentSetupTask.index}/${currentSetupTask.total}) posicionada na casa #${cellId + 1}.`, currentSetupTask.player === 1 ? 'p1' : 'p2');
      processNextSetupStep();
    } else {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog('⚠️ Espaço inválido: escolha um espaço diferente na zona do Homem Invisível (iluminado em verde)!', 'sys', true);
    }
    return;
  }

  if (interactionState === 'RESTLESS_SPIRITS_SELECT') {
    let currentOwner = activePlayer === 1 ? fighter1 : fighter2;
    let merlin = (currentOwner.sidekicks || []).find(s => s.name === 'Merlin' && s.hp > 0 && s.pos >= 0);
    if (!merlin) {
      setBannerLog('⚠️ Merlin já foi derrotado!', 'sys', true);
      interactionState = 'IDLE'; updateArenaUI(); 
      if (actionsLeft <= 0) checkHandLimitBeforeEndTurn();
      return;
    }
    if (shareZone(merlin.pos, cellId)) {
      restlessSpiritsPrimaryNode = cellId;
      interactionState = 'RESTLESS_SPIRITS_ADJACENT';
      setBannerLog(`🧙‍♂️ Restless Spirits: escolha UMA casa adjacente à casa #${cellId + 1}.`, 'sys', true);
      updateArenaUI();
    } else {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1); 
      setBannerLog('⚠️ O espaço deve estar na mesma zona (cor) que o Merlin!', 'sys', true);
    }
    return;
  }

  if (interactionState === 'RESTLESS_SPIRITS_ADJACENT') {
    if (restlessSpiritsPrimaryNode !== null && calcDistance(restlessSpiritsPrimaryNode, cellId) === 1) {
      executeRestlessSpiritsOnNode(activePlayer === 1 ? fighter1 : fighter2, restlessSpiritsPrimaryNode, cellId);
    } else {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog('⚠️ Escolha uma única casa diretamente adjacente à primeira!', 'sys', true);
    }
    return;
  }

  if (interactionState === 'DIVINE_INTERVENTION_TELEPORT') {
    let arthurNode = fighter1.id === 'arthur' ? fighter1 : fighter2;
    let validNodes = BOARD_NODES.map(n => n.id).filter(id => !isNodeOccupied(id) && shareZone(arthurNode.pos, id));
    if (validNodes.includes(cellId)) {
      window.BRMatchedFX?.moveUnit(arthurNode, arthurNode.pos, cellId, 'teleport'); arthurNode.pos = cellId; playSoundEffect('teleport.mp3', 750, 'sine', 0.2); addBattleLog(`✨ Rei Arthur teleportou-se para a casa #${cellId + 1}.`, 'sys'); interactionState = 'IDLE'; updateArenaUI(); processNextPostCombatMove();
    } else { playSoundEffect('error.mp3', 160, 'sawtooth', 0.1); setBannerLog('⚠️ Escolha uma casa vazia na mesma zona!', 'sys', true); }
    return;
  }

  if (interactionState === 'LOOKING_GLASS_TELEPORT') {
    // Desconcerto move exclusivamente o lutador que DEFENDEU (ex.: Merlin).
    // Um fallback para fighter1/fighter2 aqui movia outro heroi se a escolha pendente se perdesse.
    const targetUnit = pendingTeleportUnit;
    const controller = pendingTeleportController;
    const owner = controller === 1 ? fighter1 : controller === 2 ? fighter2 : null;
    const belongsToDefender = !!owner &&
      (targetUnit === owner || owner.sidekicks?.includes(targetUnit));
    if (!targetUnit || !belongsToDefender || targetUnit.hp <= 0 || targetUnit.pos < 0) {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog('⚠️ Desconcerto: lutador defensor indisponível. Nenhum personagem foi movido.', 'sys', true);
      // Solta um efeito pendente inconsistente sem trocar a posicao de outro lutador.
      pendingTeleportUnit = null; pendingBewildermentChoice = false; pendingTeleportController = 0;
      interactionState = 'IDLE'; updateArenaUI(); resumeBewildermentAfterEffect();
      return;
    }
    if (!isNodeOccupied(cellId)) {
      const origin = targetUnit.pos;
      window.BRMatchedFX?.moveUnit(targetUnit, origin, cellId, 'teleport');
      targetUnit.pos = cellId;
      playSoundEffect('teleport.mp3', 750, 'sine', 0.2);
      addBattleLog(`✨ ${pendingBewildermentChoice ? 'Desconcerto: ' : ''}${targetUnit.name} foi da casa #${origin + 1} para a casa #${cellId + 1}.`, 'sys');
      pendingTeleportUnit = null; pendingBewildermentChoice = false; pendingTeleportController = 0;
      interactionState = 'IDLE'; updateArenaUI(); resumeBewildermentAfterEffect();
    } else {
      playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
      setBannerLog('⚠️ Escolha um espaço VAZIO do tabuleiro para o lutador que defendeu!', 'sys', true);
    }
    return;
  }

  if (interactionState === 'IDLE' || interactionState === 'SETUP_ALICE_SIZE' || interactionState === 'SETUP_MULLIGAN' || interactionState === 'DEFEND_SELECT_CARD' || interactionState === 'ATTACK_BOOST_SELECT' || interactionState === 'ARTHUR_PRE_BOOST_SELECT' || interactionState === 'CHOOSE_COMBAT_MOVER') return;
  let clicked = getFighterAt(cellId); let currentOwner = activePlayer === 1 ? fighter1 : fighter2;
  
  if (interactionState === 'MANEUVER_QUEUE') {
    if (clicked && clicked.player === activePlayer && selectManeuverActor(clicked.obj)) return;
    if (!currentManeuverActor) {
      setBannerLog('👣 Selecione primeiro o herói ou um ajudante disponível.', 'sys', true); return;
    }
    const houdiniTpNodes = (typeof brm6GetHoudiniManeuverTeleportNodes === 'function') ? brm6GetHoudiniManeuverTeleportNodes(currentManeuverActor) : null;
    if (Array.isArray(houdiniTpNodes) && houdiniTpNodes.includes(cellId)) {
      const fromPos = currentManeuverActor.obj.pos;
      window.BRMatchedFX?.moveUnit(currentManeuverActor.obj, fromPos, cellId, 'teleport');
      currentManeuverActor.obj.pos = cellId;
      currentManeuverActor.obj.houdiniBoostedManeuver = false;
      window.BRMatchedFX?.houdiniEscapeFX?.(fromPos, cellId, '🎩 Artista da Fuga!');
      if (typeof playBeta6Sfx === 'function') playBeta6Sfx('houdini_escape');
      spawnFloatingText(cellId, 'ARTISTA DA FUGA!', '#f5c542');
      addBattleLog(`🎩 ARTISTA DA FUGA: Houdini foi colocado na casa #${cellId+1} (teleporte de reforço)!`, activePlayer === 1 ? 'p1' : 'p2');
      startNextManeuverPiece();
      return;
    }
    const legalRoutes = getLegalMovementRoutes(currentManeuverActor.obj, getManeuverMaxDist(currentManeuverActor), activePlayer);
    if (legalRoutes.has(cellId)) {
      const route = legalRoutes.get(cellId);
      const stepsUsed = route ? Math.max(1, route.length - 1) : 1;
      window.BRMatchedFX?.moveUnit(currentManeuverActor.obj, currentManeuverActor.obj.pos, cellId, 'walk');
      currentManeuverActor.obj.pos = cellId;
      playSoundEffect('step.mp3', 600, 'triangle', 0.1);
      addBattleLog(`👣 ${currentManeuverActor.obj.name} moveu para a casa #${cellId+1}.`, activePlayer === 1 ? 'p1' : 'p2');
      if (brm4GetActiveDoors().length > 0) {
        currentManeuverActorDoorSpent += stepsUsed;
        const leftMoves = getManeuverMaxDist(currentManeuverActor);
        const adjDoors = brm4UnitAdjacentDoors(cellId);
        const canCloseAdj = adjDoors.some(d => !brm4ClosedDoors.has(d.id)) && brm4ClosedDoors.size < brm4GetMaxClosedDoors();
        const canOpenAdj = leftMoves >= 1 && adjDoors.some(d => brm4ClosedDoors.has(d.id));
        if (leftMoves > 0 || canCloseAdj || canOpenAdj) {
          setBannerLog(`🚪 ${currentManeuverActor.obj.name} na casa #${cellId+1}: ${leftMoves} mov. restante(s). Clique em uma porta adjacente para fechar/abrir ou clique em "Concluir movimento".`, activePlayer === 1 ? 'p1' : 'p2', true);
          updateArenaUI();
          return;
        }
      }
      startNextManeuverPiece();
    } else { playSoundEffect('error.mp3', 160, 'sawtooth', 0.1); setBannerLog('⚠️ Destino inválido ou bloqueado!', 'sys', true); }
    return;
  }
  if (interactionState === 'POST_COMBAT_MOVE' && postCombatQueue.length > 0) {
    let activeMovers = postCombatQueue[0];
    if (getValidMoves(activeMovers.unit.obj, activeMovers.dist, activeMovers.unit.player, activeMovers.ignoreEnemies).includes(cellId)) { 
        window.BRMatchedFX?.moveUnit(activeMovers.unit.obj, activeMovers.unit.obj.pos, cellId, 'walk'); activeMovers.unit.obj.pos = cellId; playSoundEffect('step.mp3', 600, 'triangle', 0.1); addBattleLog(`👣 ${activeMovers.unit.obj.name} moveu para a casa #${cellId+1}.`, activeMovers.unit.player === 1 ? 'p1' : 'p2'); postCombatQueue.shift(); processNextPostCombatMove();
    } else { playSoundEffect('error.mp3', 160, 'sawtooth', 0.1); setBannerLog('⚠️ Destino inválido para o movimento!', 'sys', true); }
    return;
  }
  if (interactionState === 'ATTACK_SELECT_ATTACKER') {
    if (clicked && clicked.player === activePlayer) {
      let card = currentOwner.hand[tempAttackCardIdx];
      if (card.who === 'HERO' && !clicked.isHero) { playSoundEffect('error.mp3', 160,'sawtooth',0.1); setBannerLog('⚠️ Exclusiva do HERÓI!', 'sys', true); return; }
      if (card.who === 'SIDEKICK' && clicked.isHero) { playSoundEffect('error.mp3', 160,'sawtooth',0.1); setBannerLog('⚠️ Exclusiva do AJUDANTE!', 'sys', true); return; }
      tempAttacker = clicked; interactionState = 'ATTACK_SELECT_TARGET'; playSoundEffect('target.mp3', 400, 'sine', 0.1); setBannerLog(`⚔️ ${clicked.obj.name} selecionado(a) — alcance ${getCombatantRange(clicked) > 1 ? 'à distância (mesma zona)' : 'corpo a corpo (adjacente)'}. Selecione um alvo vermelho.`, 'sys', true); updateArenaUI();
    } return;
  }
  if (interactionState === 'ATTACK_SELECT_TARGET') {
    if (clicked && clicked.player !== activePlayer) {
      if (canAttack(tempAttacker, clicked)) { 
          tempTarget = clicked; 
          let owner = activePlayer === 1 ? fighter1 : fighter2;
          if (owner.id === 'arthur' && tempAttacker.isHero && owner.hand.length > 1) {
              if (activePlayer === 1 || currentGameMode === 'multi' || currentGameMode === 'online') { interactionState = 'ARTHUR_PRE_BOOST_SELECT'; setBannerLog(`⚡ Habilidade de Rei Arthur: Clique em OUTRA carta da mão para Reforçar o ataque, ou clique em "⏩ Não Reforçar".`, 'sys', true); updateArenaUI(); } else { let expendable = owner.hand.filter((c, i) => i !== tempAttackCardIdx && c.name !== 'Excalibur!' && c.name !== 'Gaze of Stone' && !c.isFeint); if (expendable.length > 0) { expendable.sort((a,b) => (b.boost||1) - (a.boost||1)); const boostIndex = owner.hand.indexOf(expendable[0]); pendingArthurBoostCard = owner.hand.splice(boostIndex, 1)[0]; if (boostIndex < tempAttackCardIdx) tempAttackCardIdx--; window.BRMatchedFX?.heroAbility('arthur', owner.pos, 'boost'); addBattleLog(`⚡ IA Arthur preparou um Reforço!`, 'p2'); } processCombatLogic(); }
          } else { processCombatLogic(); }
      } else { playSoundEffect('error.mp3', 160, 'sawtooth', 0.1); setBannerLog(explainAttackRange(tempAttacker, clicked), 'sys', true); }
    } else if (clicked && clicked.player === activePlayer) {
      // Durante a seleção do alvo, clicar num aliado NÃO cancela o ataque.
      // Permite escolher Merlin após clicar acidentalmente em Rei Arthur.
      const selectedCard = currentOwner.hand[tempAttackCardIdx];
      const allowed = selectedCard && (selectedCard.who === 'ANY' ||
        (selectedCard.who === 'HERO' && clicked.isHero) ||
        (selectedCard.who === 'SIDEKICK' && !clicked.isHero));
      if (!allowed) {
        const role = selectedCard?.who === 'HERO' ? 'somente pelo herói' :
          selectedCard?.who === 'SIDEKICK' ? 'somente pelo ajudante' : 'por outro combatente';
        setBannerLog(`⚠️ A carta [${selectedCard?.name || 'selecionada'}] pode ser usada ${role}. Selecione um atacante permitido.`, 'sys', true);
      } else {
        tempAttacker = clicked;
        const rangeDesc = getCombatantRange(clicked) > 1 ? 'à distância: qualquer cor compartilhada' : 'corpo a corpo: casa adjacente';
        setBannerLog(`⚔️ Atacante: ${clicked.obj.name} (${rangeDesc}). Agora clique no adversário.`, 'sys', true);
        updateArenaUI();
      }
      return;
    } return;
  }
}

// Painel de manobra: interface apenas; as regras permanecem nas funções originais.
let maneuverOptionsCollapsed = false;
function openManeuverOptions() {
  if (localHandLocked()) return;
  maneuverOptionsCollapsed = false;
  refreshManeuverOptions();
}
function focusManeuverBoard() {
  if (localHandLocked()) return;
  if (interactionState !== 'MANEUVER_QUEUE') return;
  if (isSelectingBoostCard) {
    isSelectingBoostCard = false;
    updateArenaUI();
  }
  maneuverOptionsCollapsed = true;
  refreshManeuverOptions();
  const board = document.getElementById('board-nodes-container');
  if (board) board.focus({preventScroll:true});
}
function refreshManeuverOptions() {
  const panel = document.getElementById('maneuver-options');
  const reopen = document.getElementById('btn-reopen-maneuver');
  const hint = document.getElementById('maneuver-options-hint');
  const move = document.getElementById('btn-move-now');
  if (!panel || !reopen) return;
  const waitingOnline = isOnlineWaitingOpponent();
  const maneuver = interactionState === 'MANEUVER_QUEUE';
  const otherMove = interactionState === 'POST_COMBAT_MOVE' || interactionState === 'CHOOSE_COMBAT_MOVER';
  const showing = !waitingOnline && (maneuver || otherMove);
  panel.hidden = !showing || maneuverOptionsCollapsed;
  reopen.hidden = !showing || !maneuverOptionsCollapsed;
  if (move) move.style.display = maneuver ? 'inline-flex' : 'none';
  if (hint) hint.textContent = maneuver
    ? (isSelectingBoostCard ? '⚡ Clique em uma carta da sua mão para descartá-la como BOOST da manobra.' :
      (currentManeuverActor ? `Mova ${currentManeuverActor.obj.name} ou pule. ${currentManeuverBoostBonus ? 'BOOST aplicado: +' + currentManeuverBoostBonus + ' espaço(s).' : 'Você ainda pode reforçar a manobra.'}` :
        (currentManeuverBoostBonus ? `⚡ BOOST +${currentManeuverBoostBonus} ativo. Escolha quem movimentar.` :
        'Escolha: ⚡ REFORÇAR MANOBRA (descartar 1 carta) ou selecione um combatente.')))
    : 'Movimento após o combate: selecione um espaço ou pule.';
}
function actionManeuver() {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (isGameOver || (typeof brmOnlineCombatAnimating !== 'undefined' && brmOnlineCombatAnimating) || actionsLeft < 1 || interactionState !== 'IDLE' || isProcessingTurn) return;
  maneuverOptionsCollapsed = false;
  const currentFighter = (activePlayer === 1) ? fighter1 : fighter2; actionsLeft--; if (typeof brm5RecordActionTaken === 'function') brm5RecordActionTaken(currentFighter); currentManeuverBoostBonus = 0; isSelectingBoostCard = false;
  addBattleLog(`[AÇÃO] ${currentFighter.name} iniciou uma Manobra e comprou 1 carta.`, activePlayer === 1 ? 'p1' : 'p2');
  if (!drawCard(currentFighter) || checkGameWinner()) return;
  if (currentFighter.id === 'jekyll' && currentFighter.form === 'HYDE') {
    v59ApplyDamage(currentFighter,1,'Manobra de Sr. Hyde');
    if (checkGameWinner()) return;
  }
  maneuverFightersQueue = getAllMyFighters(activePlayer);
  currentManeuverActor = null;
  startNextManeuverPiece();
}
function activateManeuverBoostMode() {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (interactionState !== 'MANEUVER_QUEUE') return;
  // O BOOST pertence à manobra, e não exige selecionar um combatente primeiro.
  if (currentManeuverBoostBonus > 0) return;
  const fighter = activePlayer === 1 ? fighter1 : fighter2;
  if (!fighter?.hand?.length) {
    setBannerLog('⚠️ Não há cartas na mão para reforçar esta manobra.', 'sys', true);
    return;
  }
  isSelectingBoostCard = !isSelectingBoostCard;
  maneuverOptionsCollapsed = false;
  playSoundEffect('boost.mp3', 500, 'sine', 0.1);
  setBannerLog(isSelectingBoostCard
    ? '⚡ BOOST DA MANOBRA: escolha UMA carta da sua mão para descartar e aumentar o movimento de todos os combatentes nesta manobra.'
    : '👣 Reforço cancelado: escolha um combatente ou movimente-o normalmente.', activePlayer === 1 ? 'p1' : 'p2', true);
  updateArenaUI();
}
function applyBoostCardToManeuver(cardIdx) {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (interactionState !== 'MANEUVER_QUEUE' || !isSelectingBoostCard || currentManeuverBoostBonus > 0) return;
  const currentFighter = activePlayer === 1 ? fighter1 : fighter2;
  if (!Number.isInteger(cardIdx) || cardIdx < 0 || cardIdx >= currentFighter.hand.length) return;
  const boostCard = currentFighter.hand.splice(cardIdx, 1)[0];
  currentFighter.discard.push(boostCard);
  currentManeuverBoostBonus = Number(boostCard.boost) || 1;
  isSelectingBoostCard = false;
  maneuverOptionsCollapsed = false;
  playSoundEffect('boost.mp3', 720, 'triangle', 0.15);
  addBattleLog(`⚡ ${currentFighter.name} descartou [${boostCard.name}] para REFORÇAR a manobra (+${currentManeuverBoostBonus}).`, activePlayer === 1 ? 'p1' : 'p2');
  if (typeof brm6OnManeuverBoost === 'function' && brm6OnManeuverBoost(currentFighter, boostCard, activePlayer)) {
    updateArenaUI();
    return;
  }
  setBannerLog(`⚡ MANOBRA REFORÇADA: +${currentManeuverBoostBonus} espaço(s) para seus combatentes nesta manobra. Agora escolha quem movimentar.`, activePlayer === 1 ? 'p1' : 'p2', true);
  updateArenaUI();
}
// Um combatente só pode ser escolhido uma vez por manobra.
// A seleção não consome movimento: somente mover ou pular remove a peça da fila.
function selectManeuverActor(unit) {
  if (localHandLocked() || isOnlineWaitingOpponent()) return false;
  if (interactionState !== 'MANEUVER_QUEUE' || isSelectingBoostCard || !unit || unit.hp <= 0) return false;
  if (currentManeuverActor?.obj === unit) return true;
  if (currentManeuverActor) return false;
  const selected = maneuverFightersQueue.find(f => f.obj === unit && f.obj.pos >= 0);
  if (!selected) return false;
  currentManeuverActor = selected;
  currentManeuverActorDoorSpent = 0;
  isSelectingBoostCard = false;
  const maxDist = getManeuverMaxDist(selected);
  const adjDoors = brm4UnitAdjacentDoors(unit.pos);
  const doorTip = adjDoors.length ? ' (ou clique em uma porta adjacente para fechar/abrir)' : '';
  setBannerLog(`👣 ${unit.name} selecionado. Mova em até ${maxDist} espaços${doorTip} ou pule.`,
    activePlayer === 1 ? 'p1' : 'p2', true);
  updateArenaUI();
  return true;
}
function brm4FindManeuverDoorActor(doorId) {
  const isBotTurn = (currentGameMode === 'solo' && activePlayer === 2);
  if (interactionState !== 'MANEUVER_QUEUE' || isSelectingBoostCard || isBotTurn) return null;
  const check = (entry) => entry && entry.obj && entry.obj.hp > 0 && entry.obj.pos >= 0 &&
    brm4UnitAdjacentDoors(entry.obj.pos).some(d => d.id === doorId);
  if (currentManeuverActor) return check(currentManeuverActor) ? currentManeuverActor : null;
  if (Array.isArray(maneuverFightersQueue)) {
    return maneuverFightersQueue.find(check) || null;
  }
  return null;
}
function brm4ToggleDoorDuringManeuver(doorId) {
  if (localHandLocked() || isOnlineWaitingOpponent() || isGameOver) return false;
  if (interactionState !== 'MANEUVER_QUEUE' || isSelectingBoostCard) return false;
  if (!currentManeuverActor) {
    const autoActor = brm4FindManeuverDoorActor(doorId);
    if (!autoActor || !selectManeuverActor(autoActor.obj)) return false;
  }
  const door = brm4GetActiveDoors().find(d => d.id === doorId);
  if (!door) return false;
  const unit = currentManeuverActor.obj;
  const adj = brm4UnitAdjacentDoors(unit.pos);
  if (!adj.some(d => d.id === doorId)) {
    setBannerLog(`🚪 ${unit.name} precisa estar adjacente à ${door.label} para interagir com ela.`, 'sys', true);
    return false;
  }
  const isClosed = brm4ClosedDoors.has(doorId);
  if (!isClosed) {
    const limit = brm4GetMaxClosedDoors();
    if (brm4ClosedDoors.size >= limit) {
      playSoundEffect('error.mp3', 200, 'sawtooth', 0.14);
      setBannerLog(`🚪 Limite atingido: no máximo ${limit} portas podem ficar fechadas ao mesmo tempo em Heorot.`, 'sys', true);
      return false;
    }
    brm4ClosedDoors.add(doorId);
    rebuildGraph();
    playSoundEffect('porta fechando.mp3', 210, 'triangle', 0.28);
    addBattleLog(`🚪 ${unit.name} fechou a ${door.label} (0 movimento).`, activePlayer === 1 ? 'p1' : 'p2');
    setBannerLog(`🚪 ${door.label} FECHADA! ${unit.name} ainda pode mover até ${getManeuverMaxDist(currentManeuverActor)} espaço(s).`, activePlayer === 1 ? 'p1' : 'p2', true);
    window.BRMatchedFX?.doorFX?.(door, true);
    updateArenaUI();
    return true;
  } else {
    const remaining = getManeuverMaxDist(currentManeuverActor);
    if (remaining < 1) {
      playSoundEffect('error.mp3', 200, 'sawtooth', 0.14);
      setBannerLog(`🚪 Sem movimento restante para abrir a ${door.label} (custa 1 movimento).`, 'sys', true);
      return false;
    }
    currentManeuverActorDoorSpent++;
    brm4ClosedDoors.delete(doorId);
    rebuildGraph();
    playSoundEffect('porta abrindo.mp3', 380, 'triangle', 0.28);
    const leftAfter = getManeuverMaxDist(currentManeuverActor);
    addBattleLog(`🚪 ${unit.name} abriu a ${door.label} (-1 movimento; restam ${leftAfter}).`, activePlayer === 1 ? 'p1' : 'p2');
    setBannerLog(`🚪 ${door.label} ABERTA! ${unit.name} tem ${leftAfter} movimento(s) restante(s).`, activePlayer === 1 ? 'p1' : 'p2', true);
    window.BRMatchedFX?.doorFX?.(door, false);
    updateArenaUI();
    return true;
  }
}
function startNextManeuverPiece() {
  isSelectingBoostCard = false;
  currentManeuverActorDoorSpent = 0;
  if (currentManeuverActor) {
    maneuverFightersQueue = maneuverFightersQueue.filter(f => f.obj !== currentManeuverActor.obj);
  }
  currentManeuverActor = null;
  maneuverFightersQueue = maneuverFightersQueue.filter(f => f.obj.hp > 0 && f.obj.pos >= 0);
  if (maneuverFightersQueue.length === 0) {
    interactionState = 'IDLE'; currentManeuverBoostBonus = 0;
    setBannerLog('👣 Manobra concluída.', activePlayer === 1 ? 'p1' : 'p2', true);
    updateArenaUI();
    if (actionsLeft <= 0) checkHandLimitBeforeEndTurn();
    return;
  }
  interactionState = 'MANEUVER_QUEUE';
  const names = maneuverFightersQueue.map(f => f.obj.name).join(' ou ');
  setBannerLog(`👣 Escolha quem mover: ${names}. Clique ou arraste o marcador.`,
    activePlayer === 1 ? 'p1' : 'p2', true);
  updateArenaUI();
}

function resumeBewildermentAfterEffect() {
  const continuation = pendingBewildermentAfterEffect;
  pendingBewildermentAfterEffect = null;
  if (continuation) continuation();
  else brmOnlineResumeAfterEffect();
}

function skipCurrentFighterMove() {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  isSelectingBoostCard = false;
  if (interactionState === 'LOOKING_GLASS_TELEPORT' && pendingBewildermentChoice && pendingTeleportUnit) {
    addBattleLog(`✨ Bewilderment: ${pendingTeleportUnit.name} optou por permanecer na casa atual.`, 'sys');
    pendingTeleportUnit = null; pendingBewildermentChoice = false; pendingTeleportController = 0; interactionState = 'IDLE';
    playSoundEffect('click.mp3', 300, 'sine', 0.08);
    updateArenaUI(); resumeBewildermentAfterEffect();
    return;
  }
  if (interactionState === 'CHOOSE_COMBAT_MOVER') {
    playSoundEffect('click.mp3', 300, 'sine', 0.08);
    pendingCombatMoveChoice = null;
    processNextPostCombatMove();
  } else if (interactionState === 'MANEUVER_QUEUE') {
    playSoundEffect('click.mp3', 300, 'sine', 0.08);
    if (!currentManeuverActor) {
      // Sem seleção, pular encerra a manobra (nenhuma peça precisa mover).
      maneuverFightersQueue = [];
    }
    startNextManeuverPiece(); 
  } else if (interactionState === 'POST_COMBAT_MOVE') { 
    playSoundEffect('click.mp3', 300, 'sine', 0.08); 
    postCombatQueue.shift(); 
    processNextPostCombatMove(); 
  }
}

// Regra única para todos os fluxos de defesa (jogador, bot e interface).
// ATAQUE e ESQUEMA nunca podem defender, exceto "Que Orelhas Grandes Você Tem" da Chapeuzinho quando [LÂMINAS] estiver na cesta.
function isCardValidForDefense(card, target, alreadyInDiscard = false) {
  if (!card || !target || !target.obj || target.obj.hp <= 0) return false;
  const owner = target.owner || (target.player === 1 ? fighter1 : fighter2);
  const isRedBigEarsDefense = !!(
    card.name === 'What Big Ears You Have' &&
    owner?.id === 'littlered' &&
    target.isHero === true &&
    typeof brm4BasketMatches === 'function' &&
    brm4BasketMatches(owner, 'laminas', alreadyInDiscard ? card : null)
  );
  if (card.type !== 'DEFESA' && card.type !== 'VERSATIL' && !isRedBigEarsDefense) return false;
  if (!brm3CardFormAllowed(card, owner)) return false;
  return card.who === 'ANY' ||
    (card.who === 'HERO' && target.isHero === true) ||
    (card.who === 'SIDEKICK' && target.isHero === false);
}
// Beta 3.0: restrições de forma de Jekyll/Hyde (além das categorias HERO/SIDEKICK).
function brm3CardFormAllowed(card, owner) {
  if (!card || !owner || owner.id !== 'jekyll') return true;
  if (card.brm3role === 'HYDE') return owner.form === 'HYDE';
  if (card.brm3role === 'JEKYLL') return owner.form !== 'HYDE';
  return true;
}
// Regras Beta 3: névoas são marcadores de casa, NÃO combatentes.
function brm3InitializeFog(owner) {
  if (!owner || owner.id !== 'invisible') return;
  const available = BOARD_NODES.map(n => n.id).filter(id => shareZone(owner.pos,id) && !isNodeOccupied(id));
  const selected = [];
  while (selected.length < 3 && available.length > selected.length) {
    const choices = available.filter(id => !selected.includes(id));
    choices.sort((a,b) => (selected.length ? Math.min(...selected.map(p => calcDistance(b,p))) - Math.min(...selected.map(p => calcDistance(a,p))) : calcDistance(b,owner.pos)-calcDistance(a,owner.pos)));
    selected.push(choices[0]);
  }
  owner.fogNodes = selected;
}
function brm3FogAt(owner, pos) { return owner?.id === 'invisible' && Array.isArray(owner.fogNodes) && owner.fogNodes.includes(pos); }
function brm3MoveFog(owner, controller, done, title='Mover marcador de névoa', restrictions={}) {
  if (owner?.id !== 'invisible' || !owner.fogNodes?.length) { done(); return; }
  const destinations=BOARD_NODES.filter(n=>!owner.fogNodes.includes(n.id)).map(n=>n.id);
  if (!destinations.length) { done(); return; }
  const options=[];
  owner.fogNodes.forEach((from,index)=>{
    if (index===restrictions.excludeIndex || (restrictions.onlyIndex!=null && index!==restrictions.onlyIndex)) return;
    destinations.filter(to=>restrictions.maxDistance==null || calcDistance(from,to)<=restrictions.maxDistance)
      .filter(to=>!isNodeOccupied(to) || restrictions.allowOccupied)
      .forEach(to=>options.push({label:`Névoa ${index+1} → casa ${to+1}`,index,to,fogOwner:owner,score:Math.min(calcDistance(to,owner.pos),5)*-1}));
  });
  if(!options.length) {done(null);return;}
  v59Choose(options,controller,title,chosen=>{
    if(chosen && Number.isInteger(chosen.index) && destinations.includes(chosen.to)) {
      const prevFogPos = owner.fogNodes[chosen.index];
      owner.fogNodes[chosen.index]=chosen.to;
      globalThis.BRMatchedFX?.fogDrift?.(prevFogPos, chosen.to);
      addBattleLog(`🌫️ Névoa movida para casa ${chosen.to+1}.`,'sys');
    }
    updateArenaUI();done(chosen);
  });
}
function brm3Heal(fighter, amount) { if (fighter?.hp>0) fighter.hp=Math.min(fighter.maxHp,fighter.hp+Math.max(0,amount)); }
function brm3OwnerNumber(owner) {return owner===fighter1?1:2;}
function brm3AfterCombatCard(card, state, cardOwner, player, isAttacking, choices) {
  if (!card || !['sherlock','dracula','invisible','jekyll'].includes(cardOwner.id)) return;
  const markFx = (txt) => { if (typeof brmMarkCardEffect === 'function') brmMarkCardEffect(state, isAttacking ? 'atk' : 'def', txt); };
  const enemy=isAttacking ? state.tempTarget.obj : state.tempAttacker.obj;
  const win=isAttacking ? state.attackerWonCombat : state.defenderWonCombat;
  if(card.name==='Education Never Ends') {
    // Um empate conta como vitória da defesa, não da carta atacante.
    const beneficiary=win?(isAttacking?state.enemyOwner:state.owner):cardOwner;
    const amount=win?1:2;
    for(let i=0;i<amount;i++) if(!drawCard(beneficiary)) break;
    markFx(`${beneficiary.name} comprou ${amount} carta(s)`);
  }
  if(card.name==='Fixed Point in a Changing Age') {
    const watson=(cardOwner.sidekicks||[]).find(sk=>sk.hp>0&&sk.pos>=0);
    if(watson&&cardOwner.hp>0&&calcDistance(watson.pos,cardOwner.pos)===1) {
      const bW=watson.hp, bH=cardOwner.hp;
      brm3Heal(watson,1);brm3Heal(cardOwner,1);
      if(watson.hp>bW && typeof spawnFloatingText==='function'){spawnFloatingText(watson.pos,'+1','#2ed573');triggerCellAnimation?.(watson.pos,'heal-anim');}
      if(cardOwner.hp>bH && typeof spawnFloatingText==='function'){spawnFloatingText(cardOwner.pos,'+1','#2ed573');triggerCellAnimation?.(cardOwner.pos,'heal-anim');}
      if((watson.hp>bW||cardOwner.hp>bH) && typeof playSoundEffect==='function') playSoundEffect('healing.mp3');
      markFx('Watson adjacente: recuperou vida');
    }
  }
  if(card.name==='Study Methods' && win) {
    const opponent=isAttacking?state.enemyOwner:state.owner;
    markFx(`revelou a mão de ${opponent.name}`);
    choices.push(done=>{
      if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
        pendingOnlineEffect = {
          type: 'STUDY_METHODS',
          controllerPlayer: player,
          targetName: opponent.name,
          targetId: opponent.id,
          revealedHand: (opponent.hand || []).map(c => Object.assign({}, c))
        };
        interactionState = 'ONLINE_STUDY_METHODS';
        setBannerLog(`👁️ Métodos de Estudo: revelando a mão de ${opponent.name} para ${cardOwner.name} (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      brm3RevealOpponentHand(player, opponent, `Métodos de Estudo: mão de ${opponent.name}`, done);
    });
  }
  if(card.name==='Coded Notes') {
    markFx('comprou 3 cartas e devolveu 2 ao topo do baralho');
    // UMDB: compre 3 cartas, depois escolha 2 cartas da MÃO para devolver
    // ao topo do baralho, na ordem escolhida (última devolvida fica no topo).
    choices.push(done=>{
      if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
        pendingOnlineEffect = { type: 'CODED_NOTES', controllerPlayer: player };
        interactionState = 'ONLINE_CODED_NOTES';
        setBannerLog(`📝 Anotações Codificadas: aguardando ${cardOwner.name} comprar 3 cartas e devolver 2 ao topo (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      for(let i=0;i<3;i++) if(!drawCard(cardOwner)) break;
      const returnOne=(left)=>{
        if(left<=0 || !cardOwner.hand.length){updateArenaUI();done();return;}
        v59Choose(cardOwner.hand.map((c,i)=>({label:`Devolver ${c.titlePt||c.name}`,index:i,handPickOwner:cardOwner,actionVerb:'devolver ao topo do baralho',score:-(c.val||0)})),player,'Anotações Codificadas: escolha uma carta para o topo do baralho',pick=>{
          if(pick && cardOwner.hand[pick.index]) cardOwner.deck.push(cardOwner.hand.splice(pick.index,1)[0]);
          returnOne(left-1);
        },true);
      };returnOne(2);
    });
  }
  if(card.name==='Dreaming of Revenge' && (brm3FogAt(cardOwner,cardOwner.pos)||brm3FogAt(fighter1,cardOwner.pos)||brm3FogAt(fighter2,cardOwner.pos))) {
    const opp=isAttacking?state.enemyOwner:state.owner;
    const hitUnits=[opp,...(opp.sidekicks||[])].filter(u=>u.hp>0&&u.pos>=0&&(brm3FogAt(cardOwner,u.pos)||brm3FogAt(fighter1,u.pos)||brm3FogAt(fighter2,u.pos)));
    if (hitUnits.length) {
      globalThis.BRMatchedFX?.areaBurst?.(cardOwner.pos, 'spectral');
      markFx(`causou 1 de dano em ${hitUnits.length} oponente(s) na névoa`);
    }
    hitUnits.forEach(u=>{ globalThis.BRMatchedFX?.areaBurst?.(u.pos, 'spectral'); v59ApplyDamage(u,1,card.name); });
  }
  if(card.name==='Surprise Attack' && cardOwner.id==='invisible' && brm3FogAt(cardOwner,cardOwner.pos)) {
    markFx('moveu ficha de névoa da sua casa');
    choices.push(done=>{
      const index=cardOwner.fogNodes.indexOf(cardOwner.pos);
      brm3MoveFog(cardOwner,player,()=>done(),
        'Ataque Surpresa: mova a névoa desta casa', {onlyIndex:index,allowOccupied:true});
    });
  }
  if(card.name==='Slip Away') {
    markFx('moveu ficha de névoa e reposicionou o Homem Invisível');
    choices.push(done=>{
      if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
        pendingOnlineEffect = { type: 'SLIP_AWAY', controllerPlayer: player };
        interactionState = 'ONLINE_SLIP_AWAY';
        setBannerLog(`🌫️ Fuga na Névoa: aguardando ${cardOwner.name} mover 1 ficha de névoa (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      brm3MoveFog(cardOwner,player,chosen=>{
        if(chosen && cardOwner.hp>0 && !isNodeOccupied(chosen.to)) {
          cardOwner.pos=chosen.to;
          addBattleLog('🌫️ Homem Invisível entrou na névoa deslocada.', 'sys');
          updateArenaUI();
        }
        done();
      },'Fuga na Névoa: mova 1 ficha de névoa para um espaço vazio');
    });
  }
  if(card.name==='Covert Preparation') {
    markFx('movimentação de fichas de névoa');
    const enemyPlayer=player===1?2:1;
    choices.push(done=>{
      if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
        pendingOnlineEffect = {
          type: 'MOVE_FOG',
          controllerPlayer: player,
          fogOwnerPlayer: player,
          maxDistance: 2,
          allowOccupied: true,
          title: 'Preparação Secreta: mova uma névoa até 2 espaços',
          chainNext: {
            controllerPlayer: enemyPlayer,
            fogOwnerPlayer: player,
            maxDistance: 2,
            allowOccupied: true,
            title: 'Preparação Secreta: adversário move outra névoa'
          }
        };
        interactionState = 'ONLINE_MOVE_FOG';
        setBannerLog(`🌫️ Preparação Secreta: aguardando ${cardOwner.name} mover uma névoa (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      brm3MoveFog(cardOwner,player,first=>{
        if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && enemyPlayer !== onlineMySeat) {
          pendingOnlineEffect = {
            type: 'MOVE_FOG',
            controllerPlayer: enemyPlayer,
            fogOwnerPlayer: player,
            maxDistance: 2,
            excludeIndex: first?.index,
            allowOccupied: true,
            title: 'Preparação Secreta: adversário move outra névoa'
          };
          interactionState = 'ONLINE_MOVE_FOG';
          setBannerLog('🌫️ Preparação Secreta: aguardando adversário mover outra névoa (Online)...', 'sys', true);
          updateArenaUI();
          return;
        }
        brm3MoveFog(cardOwner,enemyPlayer,()=>done(),
          'Preparação Secreta: adversário move outra névoa',
          {maxDistance:2,excludeIndex:first?.index,allowOccupied:true});
      },'Preparação Secreta: mova uma névoa até 2 espaços',{maxDistance:2,allowOccupied:true});
    });
  }
  if(card.name==='Recoiling Blow' && cardOwner.hp>0) {
    markFx('reposicionou na zona e transformou-se em Dr. Jekyll');
    choices.push(done=>{
      const positions=BOARD_NODES.filter(n=>!isNodeOccupied(n.id)&&shareZone(cardOwner.pos,n.id));
      const choicesToMove=[{label:'Permanecer nesta casa',pos:cardOwner.pos,score:0},
        ...positions.map(n=>({label:`Mover para casa ${n.id+1}`,pos:n.id,score:2}))];
      v59Choose(choicesToMove,player,'Golpe de Retorno: posicione o Sr. Hyde na sua zona',chosen=>{
        if(chosen&&Number.isInteger(chosen.pos))cardOwner.pos=chosen.pos;
        brm3SwitchForm(cardOwner,'JEKYLL');
        updateArenaUI();done();
      });
    });
  }
  if(card.name==='Thirst for Sustenance' && win && cardOwner.id==='dracula' && cardOwner.hp>0 && enemy?.pos>=0) {
    const spaces=BOARD_NODES.filter(n=>!isNodeOccupied(n.id)&&calcDistance(n.id,enemy.pos)===1);
    if(spaces.length) {
      markFx('colocou Drácula adjacente ao oponente');
      choices.push(done=>{
        v59Choose(spaces.map(n=>({label:`Colocar Drácula na casa ${n.id+1}`,pos:n.id,score:10})),
          player,'Sede por Sustento: coloque Drácula adjacente ao oponente',chosen=>{
            if(chosen && Number.isInteger(chosen.pos) && !isNodeOccupied(chosen.pos)) {
              const from=cardOwner.pos;
              cardOwner.pos=chosen.pos;
              window.BRMatchedFX?.moveUnit?.(cardOwner,from,chosen.pos,'teleport');
              addBattleLog(`🧛 Sede por Sustento: Drácula foi colocado na casa #${chosen.pos+1}.`,'sys');
              updateArenaUI();
            }
            done();
          });
      });
    }
  }
  if(card.name==='Into Thin Air' && cardOwner.id==='invisible' && cardOwner.fogNodes?.length) {
    markFx('oponente moveu uma ficha de névoa');
    const enemyPlayer=player===1?2:1;
    choices.push(done=>{
      if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && enemyPlayer !== onlineMySeat) {
        pendingOnlineEffect = {
          type: 'MOVE_FOG',
          controllerPlayer: enemyPlayer,
          fogOwnerPlayer: player,
          maxDistance: 3,
          allowOccupied: true,
          title: 'No Ar Rarefeito: oponente move uma névoa até 3 espaços'
        };
        interactionState = 'ONLINE_MOVE_FOG';
        setBannerLog('🌫️ No Ar Rarefeito: aguardando oponente mover uma névoa (Online)...', 'sys', true);
        updateArenaUI();
        return;
      }
      brm3MoveFog(cardOwner,enemyPlayer,()=>done(),
        'No Ar Rarefeito: oponente move uma névoa até 3 espaços',{maxDistance:3,allowOccupied:true});
    });
  }
  if(card.name==='Lurking' && cardOwner.id==='invisible' && cardOwner.fogNodes?.length) {
    markFx('efeito de névoa/reposicionamento ativado');
    choices.push(done=>{
      if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
        pendingOnlineEffect = { type: 'LURKING', controllerPlayer: player };
        interactionState = 'ONLINE_LURKING';
        setBannerLog(`🌫️ Espreitando: aguardando ${cardOwner.name} escolher mover para névoa ou mover uma névoa (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      const freeFog=cardOwner.fogNodes.filter(pos=>pos!==cardOwner.pos && !isNodeOccupied(pos));
      const opts=[];
      if(freeFog.length) opts.push({label:'Mover Homem Invisível para um espaço com névoa',mode:'hero',score:15});
      opts.push({label:'Mover 1 ficha de névoa até 3 espaços',mode:'fog',score:10});
      v59Choose(opts,player,'Espreitando: escolha 1 efeito',pick=>{
        if(pick?.mode==='hero' && freeFog.length) {
          v59Choose(freeFog.map(pos=>({label:`Mover Homem Invisível para névoa (casa ${pos+1})`,pos,score:15})),
            player,'Espreitando: escolha o espaço com névoa para o Homem Invisível',dest=>{
              if(dest && Number.isInteger(dest.pos) && !isNodeOccupied(dest.pos)) {
                const from=cardOwner.pos;
                cardOwner.pos=dest.pos;
                window.BRMatchedFX?.moveUnit?.(cardOwner,from,dest.pos,'teleport');
                addBattleLog(`🌫️ Espreitando: Homem Invisível moveu-se para a névoa na casa #${dest.pos+1}.`,'sys');
                updateArenaUI();
              }
              done();
            });
        } else {
          brm3MoveFog(cardOwner,player,()=>done(),'Espreitando: mova 1 névoa até 3 espaços',{maxDistance:3,allowOccupied:true});
        }
      });
    });
  }
  if(card.name==='Confound' && cardOwner.id==='invisible') {
    markFx('oponente decide entre descartar 1 carta ou mover todas as névoas');
    const enemyPlayer=player===1?2:1;
    const opp=isAttacking?state.enemyOwner:state.owner;
    choices.push(done=>{
      const moveAllFogs=()=>{
        if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
          pendingOnlineEffect = { type: 'CONFOUND_MOVE_FOGS', controllerPlayer: player, fogOwnerPlayer: player };
          interactionState = 'ONLINE_CONFOUND_MOVE_FOGS';
          setBannerLog(`🌫️ Confundir: aguardando ${cardOwner.name} mover todas as névoas (Online)...`, 'sys', true);
          updateArenaUI();
          return;
        }
        const count=(cardOwner.fogNodes||[]).length;
        const step=(idx)=>{
          if(idx>=count){done();return;}
          brm3MoveFog(cardOwner,player,()=>step(idx+1),`Confundir: mova a névoa ${idx+1}`,{onlyIndex:idx,allowOccupied:true});
        };
        step(0);
      };
      if(!opp?.hand?.length) { moveAllFogs(); return; }
      if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && enemyPlayer !== onlineMySeat) {
        pendingOnlineEffect = { type: 'CONFOUND_CHOICE', controllerPlayer: enemyPlayer, fogOwnerPlayer: player };
        interactionState = 'ONLINE_CONFOUND_CHOICE';
        setBannerLog(`🌫️ Confundir: aguardando ${opp.name} decidir descartar 1 carta ou liberar as névoas (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      const opts=[
        {label:'Descartar 1 carta',discard:true,score:opp.hand.length>=4?10:-5},
        {label:'Não descartar (Invisível move todas as névoas)',discard:false,score:0}
      ];
      v59Choose(opts,enemyPlayer,'Confundir: escolha do oponente',choice=>{
        if(choice?.discard && opp.hand.length) {
          if (currentGameMode === 'online' && opp.hand.some(c => c && c.hidden)) {
            const rem = brmDiscardRandomFromVictim(opp);
            addBattleLog(`🌫️ Confundir: ${opp.name} descartou [${rem?.titlePt || rem?.name || '1 carta'}].`,'sys');
            updateArenaUI();done();
            return;
          }
          v59Choose(opp.hand.map((c,i)=>({label:`${c.titlePt||c.name} (BOOST ${c.boost||0})`,index:i,handPickOwner:opp,score:-(c.val||0)-(c.boost||0)})),
            enemyPlayer,'Confundir: escolha 1 carta para descartar',pick=>{
              if(pick && opp.hand[pick.index]) {
                const rem=opp.hand.splice(pick.index,1)[0];
                opp.discard.push(rem);
                addBattleLog(`🌫️ Confundir: ${opp.name} descartou [${rem.name}].`,'sys');
                if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(opp, rem, 'Confundir');
              }
              updateArenaUI();done();
            },true);
        } else { moveAllFogs(); }
      });
    });
  }
  if(card.name==='Succumb to Compulsion' && cardOwner.hp>0) {
    const actor=isAttacking?state.tempAttacker:state.tempTarget;
    postCombatQueue.push({unit:actor,dist:2});
    markFx('move até 2 espaços');
  }
}
function brm3Announce(msg, player=activePlayer) { addBattleLog('🕯️ ' + msg, player === 1 ? 'p1' : 'p2'); }
function brm3SwitchForm(fighter, form) {
  if (!fighter || fighter.id !== 'jekyll') return;
  const normalized = form === 'HYDE' ? 'HYDE' : 'JEKYLL';
  const changed = fighter.form && fighter.form !== normalized;
  fighter.form = normalized;
  fighter.iconImg = normalized === 'HYDE' ? 'LAYOUT/ICONES DOS HEROIS/hyde.png' : 'LAYOUT/ICONES DOS HEROIS/jekyll.png';
  const sideNum = fighter === fighter1 ? 1 : (fighter === fighter2 ? 2 : 0);
  const hudEl = sideNum ? document.getElementById(`hud-p${sideNum}-ico`) : null;
  if (hudEl) hudEl.style.backgroundImage = safeBgImg(fighter.iconImg);
  brm3Announce(fighter.name + ' assumiu a forma ' + (normalized === 'HYDE' ? 'Sr. Hyde' : 'Dr. Jekyll'));
  updateArenaUI();
  if (changed && sideNum && typeof document !== 'undefined') {
    if (typeof playSoundEffect === 'function') playSoundEffect('card_flip.mp3', normalized === 'HYDE' ? 220 : 480, 'triangle', 0.16);
    globalThis.BRMatchedFX?.transformFX?.(fighter.pos, normalized);
    const triggerFlip = (el) => {
      if (!el) return;
      el.classList.remove('jekyll-coin-flipping');
      void el.offsetWidth;
      el.classList.add('jekyll-coin-flipping');
      clearTimeout(el._jekyllFlipTimer);
      el._jekyllFlipTimer = setTimeout(() => el.classList.remove('jekyll-coin-flipping'), 820);
    };
    triggerFlip(document.getElementById(`jekyll-form-marker-p${sideNum}`));
    triggerFlip(document.querySelector(`#board-nodes-container .jekyll-coin-token.token-${sideNum}`));
  }
}

// ====================================================
// BETA 4.0 — BEOWULF (FÚRIA) & CHAPEUZINHO VERMELHO (CESTA)
// ====================================================
const BRM4_STARTING_BASKET = Object.freeze({
  name: 'Cesta Inicial',
  titlePt: 'Cesta Inicial',
  basketIcon: 'curinga',
  isStartingBasket: true,
  img: 'LAYOUT/ACESSÓRIOS/acessorio_cestadachapeuzinho.png'
});

const BRM4_BASKET_META = Object.freeze({
  curinga: { key: 'curinga', label: 'Coringa', emoji: '✨', color: '#f5c542', img: 'LAYOUT/ACESSÓRIOS/acessorio_curingasimbolo.png' },
  lobo:    { key: 'lobo',    label: 'Lobo',    emoji: '🐺', color: '#f97316', img: 'LAYOUT/ACESSÓRIOS/acessorio_simbolo lobo.png' },
  flor:    { key: 'flor',    label: 'Flor',    emoji: '🌸', color: '#f472b6', img: 'LAYOUT/ACESSÓRIOS/acessorio_simbolo flor.png' },
  laminas: { key: 'laminas', label: 'Lâminas', emoji: '⚔️', color: '#38bdf8', img: 'LAYOUT/ACESSÓRIOS/acessorio_simbolo laminas.png' }
});

function brmFindCardIndexInPile(pile, targetCard) {
  if (!Array.isArray(pile) || !targetCard) return -1;
  const direct = pile.lastIndexOf(targetCard);
  if (direct !== -1) return direct;
  if (targetCard.brmInstanceId) {
    for (let i = pile.length - 1; i >= 0; i--) {
      if (pile[i] && pile[i].brmInstanceId === targetCard.brmInstanceId) return i;
    }
  }
  for (let i = pile.length - 1; i >= 0; i--) {
    if (pile[i] && pile[i].name === targetCard.name && pile[i].type === targetCard.type) return i;
  }
  return -1;
}

function brm4GetLittleRedBasketCard(owner, excludeCard = null) {
  if (!owner || owner.id !== 'littlered') return null;
  const discard = Array.isArray(owner.discard) ? owner.discard : [];
  const skipIdx = excludeCard ? brmFindCardIndexInPile(discard, excludeCard) : -1;
  for (let i = discard.length - 1; i >= 0; i--) {
    const c = discard[i];
    if (!c) continue;
    if (i === skipIdx || (excludeCard && c === excludeCard)) continue;
    return c;
  }
  return BRM4_STARTING_BASKET;
}

function brm4GetLittleRedBasketIcon(owner, excludeCard = null) {
  const top = brm4GetLittleRedBasketCard(owner, excludeCard);
  return top?.basketIcon || 'curinga';
}

function brm4BasketMatches(owner, requiredIcon, excludeCard = null) {
  if (!owner || owner.id !== 'littlered' || !requiredIcon) return false;
  const current = brm4GetLittleRedBasketIcon(owner, excludeCard);
  return current === 'curinga' || current === requiredIcon;
}

function brm4GetRage(owner) {
  if (!owner || owner.id !== 'beowulf') return 0;
  return Math.max(0, Math.min(3, Number(owner.rage) || 0));
}

function brm4GainRage(owner, amount, reason = '') {
  if (!owner || owner.id !== 'beowulf' || owner.hp <= 0) return 0;
  const cur = brm4GetRage(owner);
  const next = Math.min(3, cur + Math.max(0, Number(amount) || 0));
  const gained = next - cur;
  owner.rage = next;
  if (gained > 0) {
    if (Number.isInteger(owner.pos) && owner.pos >= 0 && typeof spawnFloatingText === 'function') {
      spawnFloatingText(owner.pos, `🔥 +${gained} FÚRIA`, '#f97316');
    }
    globalThis.BRMatchedFX?.rageFX?.(owner.pos, gained, next);
    const pTag = owner === fighter1 ? 'p1' : (owner === fighter2 ? 'p2' : 'sys');
    if (typeof addBattleLog === 'function') {
      addBattleLog(`🔥 ${owner.name} ganhou +${gained} Fúria${reason ? ` (${reason})` : ''} — Total: ${next}/3.`, pTag);
    }
  }
  return gained;
}

function brm4SpendRage(owner, amount, reason = '') {
  if (!owner || owner.id !== 'beowulf') return false;
  const need = Math.max(0, Number(amount) || 0);
  if (need === 0) return true;
  const cur = brm4GetRage(owner);
  if (cur < need) return false;
  owner.rage = cur - need;
  if (Number.isInteger(owner.pos) && owner.pos >= 0 && typeof spawnFloatingText === 'function') {
    spawnFloatingText(owner.pos, `🔥 -${need} FÚRIA`, '#fb923c');
  }
  globalThis.BRMatchedFX?.rageFX?.(owner.pos, -need, owner.rage);
  const pTag = owner === fighter1 ? 'p1' : (owner === fighter2 ? 'p2' : 'sys');
  if (typeof addBattleLog === 'function') {
    addBattleLog(`🔥 ${owner.name} gastou ${need} de Fúria${reason ? ` (${reason})` : ''} — Restante: ${owner.rage}/3.`, pTag);
  }
  return true;
}

function brm4OnUnitDamaged(unit, amount) {
  if (!unit || !unit.isHero || unit.id !== 'beowulf' || unit.hp <= 0) return 0;
  if ((Number(amount) || 0) <= 0) return 0;
  return brm4GainRage(unit, 1, 'sofreu dano');
}

function brm4CleanCardFlags(card) {
  if (!card) return;
  delete card.brm4EqualGrendelResolved;
  delete card.brm4EqualGrendelSpent;
  delete card.brm4WarKingResolved;
  delete card.brm4WarKingSpent;
  delete card.brm4HeirloomResolved;
  delete card.brm4HeirloomSet5;
  delete card.brm4HeirloomBoostCard;
  delete card._b4BigEarsDefValid;
}

function brm4AfterCombatCard(card, state, cardOwner, player, isAttacking, choices) {
  if (!card || !cardOwner || !['beowulf', 'littlered'].includes(cardOwner.id)) return;
  const markFx = (txt) => { if (typeof brmMarkCardEffect === 'function') brmMarkCardEffect(state, isAttacking ? 'atk' : 'def', txt); };
  const enemy = isAttacking ? state.tempTarget.obj : state.tempAttacker.obj;
  const enemyOwner = isAttacking ? state.enemyOwner : state.owner;
  const win = isAttacking ? state.attackerWonCombat : state.defenderWonCombat;

  // --- BEOWULF & WIGLAF ---
  if (cardOwner.id === 'beowulf') {
    if (card.name === 'Fatal Struggle') {
      const beneficiary = win ? cardOwner : enemyOwner;
      for (let i = 0; i < 2; i++) if (!drawCard(beneficiary)) break;
      markFx(win ? `venceu: ${cardOwner.name} comprou 2 cartas` : `perdeu: ${enemyOwner.name} comprou 2 cartas`);
    }
    if (card.name === 'Hot for Battle') {
      const wiglaf = (cardOwner.sidekicks || []).find(s => s.hp > 0 && s.pos >= 0);
      if (wiglaf && cardOwner.hp > 0 && cardOwner.pos >= 0) {
        markFx('Wiglaf pode trocar de espaço com Beowulf');
        choices.push(done => {
          const opts = [
            { label: `Trocar de espaço com Beowulf (Casa #${wiglaf.pos + 1} ↔ #${cardOwner.pos + 1})`, swap: true, score: calcDistance(cardOwner.pos, enemy?.pos ?? -1) > calcDistance(wiglaf.pos, enemy?.pos ?? -1) ? 16 : 4 },
            { label: 'Permanecer no lugar', swap: false, score: 8 }
          ];
          v59Choose(opts, player, 'Pronto para a Batalha: Wiglaf deseja trocar de espaço com Beowulf?', pick => {
            if (pick?.swap && wiglaf.hp > 0 && cardOwner.hp > 0) {
              const pW = wiglaf.pos, pB = cardOwner.pos;
              wiglaf.pos = pB; cardOwner.pos = pW;
              window.BRMatchedFX?.moveUnit?.(wiglaf, pW, pB, 'teleport');
              window.BRMatchedFX?.moveUnit?.(cardOwner, pB, pW, 'teleport');
              addBattleLog(`🛡️ Pronto para a Batalha: Wiglaf trocou de lugar com Beowulf (Casas #${pW + 1} ↔ #${pB + 1}).`, player === 1 ? 'p1' : 'p2');
              updateArenaUI();
            }
            done();
          });
        });
      }
    }
    if (card.name === 'No Contest Expecteth' && isAttacking && win && !state.tempTarget.isHero && enemy && enemy.hp > 0 && brm4GetRage(cardOwner) >= 3) {
      markFx('pode gastar 3 de Fúria para derrotar ajudante');
      choices.push(done => {
        const opts = [
          { label: `Gastar 3 de Fúria para DERROTAR ${enemy.name} imediatamente!`, kill: true, score: enemy.hp >= 4 ? 30 : 12 },
          { label: 'Guardar Fúria', kill: false, score: 6 }
        ];
        v59Choose(opts, player, `Sem Contestação: gastar 3 de Fúria para derrotar ${enemy.name}?`, pick => {
          if (pick?.kill && enemy.hp > 0 && brm4SpendRage(cardOwner, 3, 'Sem Contestação')) {
            const pos = enemy.pos;
            enemy.hp = 0;
            killSidekick(enemy);
            if (Number.isInteger(pos) && pos >= 0) {
              spawnFloatingText(pos, 'DERROTADO!', '#ef4444');
              triggerCellAnimation(pos, 'damage-anim');
            }
            addBattleLog(`🪓 Sem Contestação: Beowulf gastou 3 de Fúria e derrotou ${enemy.name}!`, player === 1 ? 'p1' : 'p2');
            checkGameWinner();
            updateArenaUI();
          }
          done();
        });
      });
    }
  }

  // --- CHAPEUZINHO VERMELHO & CAÇADOR ---
  if (cardOwner.id === 'littlered') {
    if (card.name === 'Once Upon a Time') {
      if (brm4BasketMatches(cardOwner, 'laminas', card)) {
        if (enemy && enemy.hp > 0) {
          markFx('[⚔️ Lâminas] causou 3 de dano ao oponente');
          globalThis.BRMatchedFX?.basketFX?.(cardOwner.pos, 'laminas');
          v59ApplyDamage(enemy, 3, 'Era Uma Vez');
        }
      } else {
        if (isAttacking) state.atkMissReason = 'cesta não possui [Lâminas]';
        else state.defMissReason = 'cesta não possui [Lâminas]';
      }
    }
    if (card.name === "The Wolf's Skin") {
      if (brm4BasketMatches(cardOwner, 'lobo', card)) {
        let drawn = 0;
        for (let i = 0; i < 2; i++) { if (!drawCard(cardOwner)) break; drawn++; }
        globalThis.BRMatchedFX?.basketFX?.(cardOwner.pos, 'lobo');
        markFx(`[🐺 Lobo] comprou ${drawn} carta(s)`);
      } else {
        if (isAttacking) state.atkMissReason = 'cesta não possui [Lobo]';
        else state.defMissReason = 'cesta não possui [Lobo]';
      }
    }
    if (card.name === 'What a Terrible Big Mouth You Have') {
      if (brm4BasketMatches(cardOwner, 'lobo', card)) {
        const oppPrintedVal = isAttacking ? Number(state.defCardUsed?.val || 0) : Number(state.card?.val || 0);
        if (enemy && enemy.hp > 0 && oppPrintedVal > 0) {
          markFx(`[🐺 Lobo] causou ${oppPrintedVal} de dano (valor impresso)`);
          globalThis.BRMatchedFX?.basketFX?.(cardOwner.pos, 'lobo');
          v59ApplyDamage(enemy, oppPrintedVal, 'Que Boca Grande Você Tem');
        } else {
          markFx('[🐺 Lobo] valor impresso da carta oponente é 0');
        }
      } else {
        if (isAttacking) state.atkMissReason = 'cesta não possui [Lobo]';
        else state.defMissReason = 'cesta não possui [Lobo]';
      }
    }
    if (card.name === 'What Large Hands You Have') {
      const hasFlor = brm4BasketMatches(cardOwner, 'flor', card);
      const topOther = brm4GetLittleRedBasketCard(cardOwner, card);
      const hasRealTopDiscard = !!(topOther && !topOther.isStartingBasket && cardOwner.discard.includes(topOther));
      markFx(hasFlor && hasRealTopDiscard ? '[🌸 Flor] pode recuperar esta carta ou topo do descarte' : 'pode retornar esta carta para a mão');
      choices.push(done => {
        if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
          pendingOnlineEffect = { type: 'LARGE_HANDS', controllerPlayer: player, cardName: card.name, hasFlor };
          interactionState = 'ONLINE_LARGE_HANDS';
          setBannerLog(`🧺 Que Mãos Grandes Você Tem: aguardando ${cardOwner.name} escolher o que retornar para a mão (Online)...`, 'sys', true);
          updateArenaUI();
          return;
        }
        const opts = [];
        if (hasFlor && hasRealTopDiscard) {
          const topName = topOther.titlePt || topOther.name;
          opts.push({ label: `🌸 [Flor] Recuperar [${topName}] do topo do descarte`, mode: 'top', card: topOther, score: (topOther.val || 0) * 3 + (topOther.type === 'ESQUEMA' ? 10 : 8) });
        }
        opts.push({ label: `Retornar [${card.titlePt || card.name}] para a mão`, mode: 'self', card, score: 12 });
        opts.push({ label: 'Deixar no descarte (manter símbolo [🐺 Lobo] na cesta)', mode: 'none', score: 2 });
        v59Choose(opts, player, 'Que Mãos Grandes Você Tem: escolha o que retornar para a mão', pick => {
          if (pick?.mode === 'self') {
            const idx = brmFindCardIndexInPile(cardOwner.discard, card);
            if (idx !== -1) {
              brm4CleanCardFlags(card);
              cardOwner.hand.push(cardOwner.discard.splice(idx, 1)[0]);
              addBattleLog(`🧺 Que Mãos Grandes Você Tem: ${cardOwner.name} retornou [${card.titlePt || card.name}] para a mão.`, player === 1 ? 'p1' : 'p2');
            }
          } else if (pick?.mode === 'top' && pick.card) {
            const idx = brmFindCardIndexInPile(cardOwner.discard, pick.card);
            if (idx !== -1) {
              brm4CleanCardFlags(pick.card);
              cardOwner.hand.push(cardOwner.discard.splice(idx, 1)[0]);
              globalThis.BRMatchedFX?.basketFX?.(cardOwner.pos, 'flor');
              addBattleLog(`🌸 Que Mãos Grandes Você Tem: ${cardOwner.name} recuperou [${pick.card.titlePt || pick.card.name}] do descarte!`, player === 1 ? 'p1' : 'p2');
            }
          }
          updateArenaUI();
          done();
        });
      });
    }
  }
}

function brm4ResolveScheme(owner, card, player) {
  if (!owner || !card || !['beowulf', 'littlered'].includes(owner.id)) return false;
  const foe = player === 1 ? fighter2 : fighter1;
  const pTag = player === 1 ? 'p1' : 'p2';

  // --- BEOWULF SCHEMES ---
  if (owner.id === 'beowulf') {
    if (card.name === 'Vigor and Courage') {
      if (foe.hand.length > 0) {
        const finishVigor = (discarded) => {
          window.BRMatchedFX?.forcedDiscard?.(foe, fighter1, fighter2);
          const boostGain = Number(discarded?.boost) || 0;
          addBattleLog(`🪓 Vigor e Coragem: ${foe.name} descartou [${discarded?.titlePt || discarded?.name || 'carta'}] (REFORÇO ${boostGain}).`, pTag);
          if (boostGain > 0) brm4GainRage(owner, boostGain, 'Vigor e Coragem');
          brmRobinResumeScheme();
          if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
            window.BRMatchedOnline.scheduleSync('vigor-courage');
          }
        };
        if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && foe.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
          window.BRMatchedOnline.peekOpponentHand('Vigor e Coragem').then(realHand => {
            if (Array.isArray(realHand) && realHand.length > 0) {
              const pickIdx = Math.floor(Math.random() * realHand.length);
              const realCard = Object.assign({}, realHand[pickIdx]);
              if (foe.hand[pickIdx]) foe.hand.splice(pickIdx, 1);
              else if (foe.hand.length) foe.hand.pop();
              brmOnlineQueueOpponentOp({ type: 'discardIndex', index: pickIdx });
              finishVigor(realCard);
            } else {
              finishVigor(brmDiscardRandomFromVictim(foe));
            }
          }).catch(() => finishVigor(brmDiscardRandomFromVictim(foe)));
          return true;
        }
        const discarded = brmDiscardRandomFromVictim(foe);
        finishVigor(discarded);
      } else {
        addBattleLog(`🪓 Vigor e Coragem: ${foe.name} não tinha cartas na mão.`, pTag);
        brmRobinResumeScheme();
      }
      return true;
    }

    if (card.name === 'Remnant of Valor') {
      const wiglaf = (owner.sidekicks || []).find(s => s.hp > 0 && s.pos >= 0);
      if (!wiglaf) { brmRobinResumeScheme(); return true; }
      const adjUnits = [...getAllMyFighters(1), ...getAllMyFighters(2)]
        .filter(f => f.obj !== wiglaf && f.obj.hp > 0 && f.obj.pos >= 0 && calcDistance(wiglaf.pos, f.obj.pos) === 1);
      let beowulfDamaged = false;
      if (adjUnits.length) globalThis.BRMatchedFX?.areaBurst?.(wiglaf.pos, 'crimson');
      adjUnits.forEach(f => {
        const before = f.obj.hp;
        v59ApplyDamage(f.obj, 1, 'Vestígio de Valor', owner === fighter1 ? 1 : 2);
        if (f.obj === owner && f.obj.hp < before) beowulfDamaged = true;
      });
      if (beowulfDamaged && !isGameOver) {
        actionsLeft++;
        addBattleLog(`🔥 Vestígio de Valor: Beowulf sofreu dano adjacente a Wiglaf e ganhou +1 ação!`, pTag);
      } else if (!adjUnits.length) {
        addBattleLog(`🛡️ Vestígio de Valor: nenhum lutador adjacente a Wiglaf.`, pTag);
      }
      brmRobinResumeScheme();
      return true;
    }

    if (card.name === 'Golden Drinking Horn') {
      const maxSpend = Math.min(3, brm4GetRage(owner));
      if (maxSpend <= 0) {
        addBattleLog(`🍺 Chifre Dourado: Beowulf não possui Fúria para gastar.`, pTag);
        brmRobinResumeScheme();
        return true;
      }
      const chosenEffects = new Set();
      const allEffects = [
        { id: 'draw', label: '🃏 Comprar 2 cartas (custa 1 Fúria)', score: owner.hand.length <= 4 ? 22 : 12 },
        { id: 'move', label: '👣 Mover Beowulf até 4 espaços (custa 1 Fúria)', score: calcDistance(owner.pos, foe.pos) > 1 ? 18 : 6 },
        { id: 'heal', label: '❤️ Beowulf recupera 2 pontos de vida (custa 1 Fúria)', score: owner.hp <= owner.maxHp - 2 ? 25 : -5 }
      ];
      const pickNext = () => {
        const remRage = brm4GetRage(owner);
        const available = allEffects.filter(e => !chosenEffects.has(e.id));
        if (remRage <= 0 || available.length === 0) {
          finishHorn();
          return;
        }
        const opts = [
          ...available.map(e => ({ label: e.label, effectId: e.id, score: e.score })),
          { label: chosenEffects.size ? `✅ Concluir (${chosenEffects.size} efeito(s) escolhido(s))` : '⏩ Não gastar Fúria', effectId: 'stop', score: chosenEffects.size ? 10 : -5 }
        ];
        v59Choose(opts, player, `Chifre Dourado (Fúria disponível: ${remRage}/3): escolha um efeito`, pick => {
          if (!pick || pick.effectId === 'stop') { finishHorn(); return; }
          if (brm4SpendRage(owner, 1, 'Chifre Dourado')) {
            chosenEffects.add(pick.effectId);
          }
          pickNext();
        });
      };
      const finishHorn = () => {
        if (chosenEffects.has('heal') && owner.hp > 0) {
          const before = owner.hp;
          brm3Heal(owner, 2);
          const rec = owner.hp - before;
          if (rec > 0) {
            spawnFloatingText(owner.pos, `+${rec}`, '#2ed573');
            triggerCellAnimation(owner.pos, 'heal-anim');
            playSoundEffect('healing.mp3');
            globalThis.BRMatchedFX?.heal?.(owner.pos, rec);
          }
        }
        if (chosenEffects.has('draw')) {
          for (let i = 0; i < 2; i++) if (!drawCard(owner)) break;
        }
        if (chosenEffects.has('move') && owner.hp > 0 && !isGameOver) {
          postCombatQueue.push({ unit: { player, obj: owner, isHero: true, owner }, dist: 4, effect: 'Chifre Dourado' });
          processNextPostCombatMove();
          return;
        }
        brmRobinResumeScheme();
      };
      pickNext();
      return true;
    }
  }

  // --- CHAPEUZINHO VERMELHO SCHEMES ---
  if (owner.id === 'littlered') {
    if (card.name === 'A Grimm Tale') {
      const hasWolf = brm4BasketMatches(owner, 'lobo', card);
      const healAmt = hasWolf ? 4 : 2;
      const before = owner.hp;
      brm3Heal(owner, healAmt);
      const rec = owner.hp - before;
      if (hasWolf) globalThis.BRMatchedFX?.basketFX?.(owner.pos, 'lobo');
      if (rec > 0) {
        spawnFloatingText(owner.pos, `+${rec}`, '#2ed573');
        triggerCellAnimation(owner.pos, 'heal-anim');
        playSoundEffect('healing.mp3');
        globalThis.BRMatchedFX?.heal?.(owner.pos, rec);
      }
      addBattleLog(`🧺 Um Conto Sombrio${hasWolf ? ' [🐺 Lobo]' : ''}: ${owner.name} recuperou ${rec} PV (máx. ${healAmt}).`, pTag);
      brmRobinResumeScheme();
      return true;
    }

    if (card.name === 'Into the Woods') {
      actionsLeft++;
      addBattleLog(`🌲 Para a Floresta: ${owner.name} ganhou +1 ação e pode mover até 3 espaços.`, pTag);
      postCombatQueue.push({ unit: { player, obj: owner, isHero: true, owner }, dist: 3, effect: 'Para a Floresta' });
      processNextPostCombatMove();
      return true;
    }

    if (card.name === 'Never Leave the Path') {
      const topIcon = brm4GetLittleRedBasketIcon(owner, card);
      const runMode = (mode) => {
        globalThis.BRMatchedFX?.basketFX?.(owner.pos, mode);
        if (mode === 'lobo') {
          const spaces = BOARD_NODES.filter(n => !isNodeOccupied(n.id));
          if (!spaces.length) { actionsLeft++; brmRobinResumeScheme(); return; }
          v59Choose(
            spaces.map(n => ({ label: `Posicionar Chapeuzinho na casa #${n.id + 1}`, pos: n.id, score: calcDistance(n.id, foe.pos) === 1 ? 24 : 5 })),
            player,
            'Nunca Saia do Caminho [🐺 Lobo]: coloque Chapeuzinho em qualquer espaço vazio (+1 ação)',
            selected => {
              if (selected && Number.isInteger(selected.pos) && !isNodeOccupied(selected.pos)) {
                const from = owner.pos;
                owner.pos = selected.pos;
                window.BRMatchedFX?.moveUnit?.(owner, from, selected.pos, 'teleport');
                addBattleLog(`🐺 Nunca Saia do Caminho: ${owner.name} posicionou-se na casa #${selected.pos + 1} e ganhou +1 ação!`, pTag);
              }
              actionsLeft++;
              brmRobinResumeScheme();
            }
          );
          return;
        }
        if (mode === 'laminas') {
          const targets = getAllMyFighters(player === 1 ? 2 : 1)
            .filter(f => f.obj.hp > 0 && f.obj.pos >= 0 && shareZone(owner.pos, f.obj.pos));
          if (targets.length) globalThis.BRMatchedFX?.areaBurst?.(owner.pos, 'crimson');
          targets.forEach(t => v59ApplyDamage(t.obj, 2, 'Nunca Saia do Caminho'));
          addBattleLog(`⚔️ Nunca Saia do Caminho [Lâminas]: causou 2 de dano em ${targets.length} oponente(s) na zona.`, pTag);
          brmRobinResumeScheme();
          return;
        }
        if (mode === 'flor') {
          let drawn = 0;
          for (let i = 0; i < 3; i++) { if (!drawCard(owner)) break; drawn++; }
          addBattleLog(`🌸 Nunca Saia do Caminho [Flor]: ${owner.name} comprou ${drawn} carta(s).`, pTag);
          brmRobinResumeScheme();
          return;
        }
        brmRobinResumeScheme();
      };

      if (topIcon === 'curinga') {
        const zoneEnemies = getAllMyFighters(player === 1 ? 2 : 1)
          .filter(f => f.obj.hp > 0 && f.obj.pos >= 0 && shareZone(owner.pos, f.obj.pos)).length;
        const opts = [
          { label: '🐺 [Lobo] Posicionar Chapeuzinho em qualquer espaço + 1 ação', mode: 'lobo', score: 16 },
          { label: `⚔️ [Lâminas] Causar 2 de dano a cada oponente na zona (${zoneEnemies} alvo(s))`, mode: 'laminas', score: zoneEnemies > 0 ? 20 * zoneEnemies : -10 },
          { label: '🌸 [Flor] Comprar 3 cartas', mode: 'flor', score: owner.hand.length <= 4 ? 22 : 10 }
        ];
        v59Choose(opts, player, 'Nunca Saia do Caminho [✨ Coringa]: escolha 1 dos 3 efeitos', pick => {
          runMode(pick?.mode || 'flor');
        });
        return true;
      }
      runMode(topIcon);
      return true;
    }
  }

  return false;
}
function validarCartaJogada(carta, fase, estadoHeroi) {
  const isRedBigEarsDef = !!(
    fase === 'DEFESA' &&
    carta?.name === 'What Big Ears You Have' &&
    estadoHeroi?.id === 'littlered' &&
    typeof brm4BasketMatches === 'function' &&
    brm4BasketMatches(estadoHeroi, 'laminas')
  );
  if (fase === 'DEFESA' && (!carta || (carta.type !== 'DEFESA' && carta.type !== 'VERSATIL' && !isRedBigEarsDef))) { alert(`❌ Defesa inválida! Somente cartas de DEFESA (azuis) ou VERSÁTEIS podem defender. Cartas de ATAQUE não podem ser usadas.`); return false; }
  if (fase === 'ATAQUE' && carta.type !== 'ATAQUE' && carta.type !== 'VERSATIL') { alert(`❌ Movimento inválido! Não pode usar uma carta de ${carta.type} para atacar.`); return false; }
  if (fase === 'ESQUEMA' && carta.type !== 'ESQUEMA') { alert(`❌ Movimento inválido! Apenas cartas de ESQUEMA podem ser usadas nesta ação.`); return false; }
  if (!brm3CardFormAllowed(carta, estadoHeroi)) { setBannerLog('⚠️ Carta exclusiva da outra forma de Jekyll/Hyde.','sys',true); return false; }
  if (carta.who === 'SIDEKICK') { let temAjudanteVivo = false; if (estadoHeroi.sidekicks) { temAjudanteVivo = estadoHeroi.sidekicks.some(sk => sk.hp > 0 && sk.pos >= 0); } if (!temAjudanteVivo) { alert("❌ Jogada inválida! O seu ajudante já foi derrotado e não pode usar esta carta."); return false; } }
  if (carta.who === 'HERO') { if (estadoHeroi.hp <= 0) { alert("❌ Jogada inválida! O seu herói já foi derrotado."); return false; } } return true;
}

// ==========================================
// CARTAS DE ESQUEMA E COMBATE
// ==========================================
function brmRobinResumeScheme() {
  updateArenaUI();
  if (!checkGameWinner()) {
    if (actionsLeft<=0) checkHandLimitBeforeEndTurn();
    else if (currentGameMode==='solo' && activePlayer===2) {clearTimeout(aiTimer); aiTimer=setTimeout(runAiTurn,aiPresentationDelay('action'));}
  }
}
function brmRobinWilyDamage(fighter, opponentPlayer) {
  if(!fighter?.obj || fighter.obj.hp<=0 || fighter.obj.pos<0) return;
  const enemies=getAllMyFighters(opponentPlayer).filter(f=>f.obj.hp>0&&calcDistance(f.obj.pos,fighter.obj.pos)===1);
  enemies.forEach(f=>v59ApplyDamage(f.obj,1,'Luta Astuta'));
}
function brmRobinReviveOutlaw(owner, player, done) {
  const fallen=(owner.sidekicks||[]).filter(sk=>sk.hp<=0||sk.pos<0);
  if(!fallen.length || owner.hp<=0 || owner.pos<0) {done();return;}
  const spaces=BOARD_NODES.filter(n=>shareZone(owner.pos,n.id)&&!isNodeOccupied(n.id));
  if(!spaces.length){done();return;}
  if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && player !== onlineMySeat) {
    pendingOnlineEffect = { type: 'ROBIN_REVIVE', controllerPlayer: player };
    interactionState = 'ONLINE_ROBIN_REVIVE';
    setBannerLog(`🏹 Defensores de Sherwood: aguardando ${owner.name} escolher onde retornar o Fora da Lei (Online)...`, 'sys', true);
    updateArenaUI();
    return;
  }
  const enemies=getAllMyFighters(player===1?2:1).filter(e=>e.obj?.hp>0&&e.obj.pos>=0);
  const options=spaces.map(n=>{
    const distHero=calcDistance(n.id,owner.pos);
    const enemyDists=enemies.map(e=>calcDistance(n.id,e.obj.pos));
    const nearestEnemy=enemyDists.length?Math.min(...enemyDists):5;
    const threatened=enemies.some(e=>calcDistance(n.id,e.obj.pos)===1||(getCombatantRange(e)>1&&shareZone(n.id,e.obj.pos)));
    // Prefere casa segura (sem morrer de graça com 1 PV), próxima para apoiar/bloquear pelo Robin Hood.
    let score=20+(threatened?-24:14);
    if(nearestEnemy===2) score+=12;
    else if(nearestEnemy===3) score+=8;
    if(distHero>=1&&distHero<=2) score+=6;
    return {label:`Casa #${n.id+1}`,pos:n.id,score};
  });
  v59Choose(options,player,'Defensores de Sherwood: retorne um Fora da Lei',opt=>{
    if(opt){const sk=fallen[0];sk.hp=1;sk.pos=opt.pos;sk.startTurnPos=opt.pos;addBattleLog(`🏹 Fora da Lei retornou à casa #${opt.pos+1}.`,'sys');}
    done();
  });
}

function playCardAction(idx) {
  if (localHandLocked() || (typeof isOnlineWaitingOpponent === 'function' && isOnlineWaitingOpponent())) return;
  clearTimeout(turnTransitionTimer); hideCardPreview();
  if (isGameOver || (typeof brmOnlineCombatAnimating !== 'undefined' && brmOnlineCombatAnimating) || actionsLeft < 1 || interactionState !== 'IDLE' || (currentGameMode === 'solo' && activePlayer === 2 && !isProcessingTurn)) return;
  const owner = (activePlayer === 1) ? fighter1 : fighter2; const card = owner.hand[idx]; if (!card) return;
  if (!brm3CardFormAllowed(card, owner)) { setBannerLog('⚠️ Esta carta pertence à outra personalidade.','sys',true); return; }
  let validAttackers = getAllMyFighters(activePlayer).filter(f => card.who === 'ANY' || (card.who === 'HERO' && f.isHero) || (card.who === 'SIDEKICK' && !f.isHero));
  
  if (card.type === 'ESQUEMA') {
    if (!validarCartaJogada(card, 'ESQUEMA', owner)) return;
    // A mão fica com +2 ao jogar Riches Beyond Compare porque o esquema
    // consome uma carta antes de comprar 3. Contabilizamos a compra real.
    const handBeforeScheme = owner.hand.length;
    
    if (card.isBigfootTreeCrash || card.isJackalopeHorns) {
      const unit=card.isBigfootTreeCrash ? owner : (owner.sidekicks||[]).find(sk=>sk.hp>0&&sk.pos>=0);
      if (!unit || unit.hp<=0 || unit.pos<0) {
        setBannerLog('⚠️ Combatente necessário indisponível para esta carta.','sys',true);return;
      }
      actionsLeft--; owner.hand.splice(idx,1); owner.discard.push(card);
      playSoundEffect('scheme.mp3',700,'square',0.15);
      addBattleLog(`[AÇÃO] ${owner.name} jogou [${card.titlePt||card.name}].`,activePlayer===1?'p1':'p2');
      if (card.isJackalopeHorns) pendingJackalopeHorns={unit,player:activePlayer};
      postCombatQueue.push({unit:{player:activePlayer,obj:unit,isHero:unit===owner,owner},dist:5,ignoreEnemies:true,effect:card.name});
      processNextPostCombatMove();
      return;
    }

    if (card.isRobinSteal) {
      actionsLeft--; owner.hand.splice(idx,1); owner.discard.push(card);
      drawCard(owner);
      const opponent = activePlayer===1 ? fighter2 : fighter1;
      const oppPlayer = activePlayer===1 ? 2 : 1;
      if (currentGameMode === 'online' && opponent.hand.length > 0 && oppPlayer !== onlineMySeat) {
        pendingOnlineEffect = { type: 'ROBIN_STEAL', controllerPlayer: oppPlayer, ownerPlayer: activePlayer };
        interactionState = 'ONLINE_ROBIN_STEAL';
        addBattleLog(`🏹 Roubo dos Ricos: ${owner.name} comprou 1 carta e aguarda decisão de ${opponent.name}.`, activePlayer === 1 ? 'p1' : 'p2');
        setBannerLog(`🏹 Roubo dos Ricos: aguardando ${opponent.name} escolher descartar 1 carta ou deixar ${owner.name} comprar +1 (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      const opts = [{label:'Descartar 1 carta',discard:true,score:opponent.hand.length?10:-100}, {label:'Não descartar (Robin compra 1)',discard:false,score:0}];
      if (!opponent.hand.length) opts.shift();
      v59Choose(opts,oppPlayer,'Roubo dos Ricos: escolha do oponente',choice=>{
        if (choice?.discard && opponent.hand.length) {
          const handOpts=opponent.hand.map((c,i)=>({label:`${c.titlePt||c.name} (REFORÇO ${c.boost||0})`,index:i,handPickOwner:opponent,score:-(c.val||0)-(c.boost||0)}));
          v59Choose(handOpts,oppPlayer,'Roubo dos Ricos: descarte uma carta',pick=>{
            const removed=opponent.hand.splice(pick.index,1)[0];if(removed)opponent.discard.push(removed);
            brmRobinResumeScheme();
          },true);
        } else {drawCard(owner);brmRobinResumeScheme();}
      });
      return;
    }
    if (card.isRestlessSpirits) {
      actionsLeft--; owner.hand.splice(idx, 1); owner.discard.push(card); playSoundEffect('scheme.mp3', 700, 'square', 0.15);
      addBattleLog(`[AÇÃO] ${owner.name} jogou Tática: [${card.name}].`, activePlayer === 1 ? 'p1' : 'p2');
      let merlin = (owner.sidekicks || []).find(s => s.name === 'Merlin' && s.hp > 0 && s.pos >= 0);
      if (!merlin) { updateArenaUI(); if (actionsLeft <= 0) checkHandLimitBeforeEndTurn(); return; }
      if (activePlayer === 1 || currentGameMode === 'multi' || currentGameMode === 'online') {
        interactionState = 'RESTLESS_SPIRITS_SELECT';
        setBannerLog(`🧙‍♂️ Restless Spirits: Escolha um espaço na zona (cor) de Merlin.`, 'sys', true);
        updateArenaUI();
      } else {
        let validZoneNodes = BOARD_NODES.map(n => n.id).filter(id => shareZone(merlin.pos, id));
        let allEnemies = getAllMyFighters(activePlayer === 1 ? 2 : 1);
        let bestNode = validZoneNodes[0] ?? merlin.pos, bestAdjacent = null, maxHits = -1;
        validZoneNodes.forEach(nId => {
          BOARD_NODES.filter(n => calcDistance(n.id, nId) === 1).forEach(other => {
            const hits = allEnemies.filter(e => e.obj.pos === nId || e.obj.pos === other.id).length;
            if (hits > maxHits) { maxHits = hits; bestNode = nId; bestAdjacent = other.id; }
          });
        });
        if (bestAdjacent !== null) executeRestlessSpiritsOnNode(owner, bestNode, bestAdjacent);
        else { interactionState='IDLE'; updateArenaUI(); }
      }
      return; 
    }

    if (card.name === 'Command the Storms') {
      actionsLeft--; owner.hand.splice(idx, 1); owner.discard.push(card); playSoundEffect('scheme.mp3', 700, 'square', 0.15);
      addBattleLog(`[AÇÃO] ${owner.name} jogou Tática: [${card.name}].`, activePlayer === 1 ? 'p1' : 'p2');
      let allFighters = [...getAllMyFighters(1), ...getAllMyFighters(2)];
      allFighters.forEach(f => { 
         postCombatQueue.push({ unit: { player: f.player, obj: f.obj, isHero: f.isHero, owner: f.owner }, dist: 3, controllerPlayer: activePlayer }); 
      });
      processNextPostCombatMove();
      return; 
    }

    if (card.isProphecyNew || card.name === 'Prophecy') {
      actionsLeft--; owner.hand.splice(idx, 1); owner.discard.push(card); playSoundEffect('scheme.mp3', 700, 'square', 0.15);
      addBattleLog(`[AÇÃO] ${owner.name} jogou Tática: [${card.name}].`, activePlayer === 1 ? 'p1' : 'p2');
      if (owner.deck.length === 0) { setBannerLog('⚠️ O baralho está vazio para realizar a Profecia!', 'sys', true); updateArenaUI(); if (actionsLeft <= 0) checkHandLimitBeforeEndTurn(); return; }
      let topCards = []; 
      for (let i = 0; i < 4; i++) { if (owner.deck.length > 0) topCards.push(owner.deck.pop()); }
      if (activePlayer === 1 || currentGameMode === 'multi' || currentGameMode === 'online') { 
        openProphecyModal(owner, topCards); 
      } else {
        topCards.sort((a,b) => (b.val||0) - (a.val||0));
        let keep = topCards.slice(0, 2);
        let back = topCards.slice(2);
        owner.hand.push(...keep);
        owner.deck.push(...back);
        addBattleLog(`🔮 IA resolveu a Profecia. Ficou com ${keep.length} carta(s) e devolveu o resto.`, 'p2');
        updateArenaUI();
        if (!checkGameWinner()) { if (actionsLeft <= 0) checkHandLimitBeforeEndTurn(); else aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); }
      }
      return;
    }

    // Beta 3.0: alguns esquemas resolvidos no motor oficial existente.
    if (owner.brm3key || ['sherlock','dracula','invisible','jekyll'].includes(owner.id)) {
      const foe=activePlayer===1?fighter2:fighter1;
      if(card.name==='Reign of Terror' && !(owner.fogNodes||[]).includes(owner.pos)) { setBannerLog('⚠️ Reinado do Terror exige que o Homem Invisível esteja em um espaço com ficha de névoa!','sys',true); return; }
      if(card.name==='Step Lightly' && ![...getAllMyFighters(1),...getAllMyFighters(2)].some(f=>f.obj!==owner&&f.obj.hp>0&&f.obj.pos>=0&&calcDistance(owner.pos,f.obj.pos)===1)) { setBannerLog('⚠️ Passo Silencioso exige um lutador adjacente ao Homem Invisível!','sys',true); return; }
      if(card.name==='Strange Case' && ![...getAllMyFighters(1),...getAllMyFighters(2)].some(f=>f.obj!==owner&&f.obj.hp>0&&f.obj.pos>=0&&calcDistance(owner.pos,f.obj.pos)===1)) { setBannerLog('⚠️ Caso Estranho exige um lutador adjacente ao Sr. Hyde!','sys',true); return; }
      if(card.name==='Prey Upon' && ![foe,...(foe.sidekicks||[])].some(t=>t.hp>0&&t.pos>=0&&calcDistance(owner.pos,t.pos)===1)) { setBannerLog('⚠️ Presa Fácil exige ao menos um lutador oponente adjacente a Drácula!','sys',true); return; }
      if(card.name==='Rolling Fog') card.extraAction=1;
      if(card.name==='Mistform') card.extraAction=1;
      if(card.name==='Administer Aid') {card.heal=1;card.draw=1;}
      if(card.name==='Calming Research') card.heal=2;
      if(card.name==='Baptism of Blood') card.heal=2;
    }
    actionsLeft--; if (typeof brm5RecordActionTaken === 'function') brm5RecordActionTaken(owner); owner.hand.splice(idx, 1); owner.discard.push(card); playSoundEffect('scheme.mp3', 700, 'square', 0.15);
    addBattleLog(`[AÇÃO] ${owner.name} jogou Tática: [${card.name}].`, activePlayer === 1 ? 'p1' : 'p2');
    const schemeNoTarget = (owner.id === 'sherlock' && card.name === 'Eliminate the Impossible' && !(activePlayer === 1 ? fighter2 : fighter1).hand.length)
      || (card.searchExcalibur && owner.id === 'arthur' && !owner.deck.some(c => c.name === 'Excalibur!') && !owner.discard.some(c => c.name === 'Excalibur!'))
      || (owner.id === 'beowulf' && card.name === 'Golden Drinking Horn' && typeof brm4GetRage === 'function' && brm4GetRage(owner) <= 0);
    if (typeof brmLogSchemeEffect === 'function') brmLogSchemeEffect(card, activePlayer, !schemeNoTarget, schemeNoTarget ? 'alvo/carta ou Fúria indisponível no momento' : '');
    if (typeof brm4ResolveScheme === 'function' && brm4ResolveScheme(owner, card, activePlayer)) return;
    if (typeof brm5ResolveScheme === 'function' && brm5ResolveScheme(owner, card, activePlayer)) return;
    if (typeof brm6ResolveScheme === 'function' && brm6ResolveScheme(owner, card, activePlayer)) return;

    if(owner.id==='invisible' && card.name==='Reign of Terror') {
      const targets=getAllMyFighters(activePlayer===1?2:1);
      if(!targets.length){brmRobinResumeScheme();return;}
      v59Choose(targets.map(t=>({label:t.obj.name,target:t.obj,score:t.isHero?40:10})),activePlayer,'Reinado do Terror: escolha o alvo',choice=>{
        if(choice?.target) { globalThis.BRMatchedFX?.areaBurst?.(choice.target.pos, 'spectral'); globalThis.BRMatchedFX?.heroAbility?.('invisible', owner.pos, 'terror'); v59ApplyDamage(choice.target,2,card.name); }
        brmRobinResumeScheme();
      });return;
    }
    if(owner.id==='dracula' && card.name==='Mistform') {
      // Colocação, não movimento: alcance ilimitado e não pode ocupar casa de lutador.
      const spaces=BOARD_NODES.filter(n=>!isNodeOccupied(n.id));
      v59Choose(spaces.map(n=>({label:`Posicionar Drácula na casa ${n.id+1}`,pos:n.id,score:0})),
        activePlayer,'Forma de Névoa: escolha qualquer casa vazia',selected=>{
          if(selected && Number.isInteger(selected.pos) && !isNodeOccupied(selected.pos)) {
            const from=owner.pos; owner.pos=selected.pos;
            globalThis.BRMatchedFX?.moveUnit?.(owner, from, selected.pos, 'teleport');
            globalThis.BRMatchedFX?.heroAbility?.('dracula', selected.pos, 'mistform');
          }
          actionsLeft++;brmRobinResumeScheme();
        });return;
    }
    if(owner.id==='invisible' && card.name==='Rolling Fog') {
      brm3MoveFog(owner,activePlayer,()=>{actionsLeft++;brmRobinResumeScheme();},'Névoa Móvel: mova 1 ficha de névoa para outro espaço',{allowOccupied:true});return;
    }
    if(owner.id==='dracula' && card.name==='Baptism of Blood') {
      const dead=(owner.sidekicks||[]).filter(u=>u.hp<=0||u.pos<0);
      const positions=BOARD_NODES.filter(n=>!isNodeOccupied(n.id)&&shareZone(owner.pos,n.id));
      if(dead.length&&positions.length) {
        const hpBefore=owner.hp;
        brm3Heal(owner,2);
        const rec=owner.hp-hpBefore;
        if(rec>0){spawnFloatingText(owner.pos,`+${rec}`,'var(--accent-green)');triggerCellAnimation(owner.pos,'heal-anim');playSoundEffect('healing.mp3');globalThis.BRMatchedFX?.heal?.(owner.pos,rec);}
        v59Choose(positions.map(n=>({label:`Casa ${n.id+1}`,pos:n.id,score:-calcDistance(n.id,owner.pos)})),activePlayer,'Batismo de Sangue: retorne uma Irmã',chosen=>{
          if(chosen){dead[0].hp=1;dead[0].pos=chosen.pos;dead[0].startTurnPos=chosen.pos;globalThis.BRMatchedPolishFX?.sidekickReturn?.(chosen.pos);globalThis.BRMatchedFX?.heroAbility?.('dracula',chosen.pos,'baptism');addBattleLog(`🧛 Batismo de Sangue: ${dead[0].name} retornou à casa #${chosen.pos+1}.`,activePlayer===1?'p1':'p2');}brmRobinResumeScheme();
        });return;
      }
    }
    if(owner.id==='dracula' && card.name==='Ravening Seduction') {
      const livingSisters=(owner.sidekicks||[]).filter(sk=>sk.hp>0&&sk.pos>=0);
      const allFighters=[...getAllMyFighters(1),...getAllMyFighters(2)].filter(f=>f.obj.hp>0&&f.obj.pos>=0);
      if(allFighters.length) {
        const fighterOpts=allFighters.map(f=>{
          const moves=[f.obj.pos,...getValidMoves(f.obj,2,f.player)];
          const bestAdj=Math.max(...moves.map(m=>livingSisters.filter(sk=>sk!==f.obj&&calcDistance(sk.pos,m)===1).length));
          const score=(f.player!==activePlayer?30:-30)+bestAdj*25+(f.isHero&&f.player!==activePlayer?12:0);
          return {label:`${f.obj.name} (casa #${f.obj.pos+1})`,unit:f,score};
        });
        v59Choose(fighterOpts,activePlayer,'Sedução Impiedosa: escolha qualquer lutador para mover até 2 espaços',picked=>{
          if(!picked?.unit){brmRobinResumeScheme();return;}
          const unit=picked.unit;
          const moves=[unit.obj.pos,...getValidMoves(unit.obj,2,unit.player)];
          const destOpts=moves.map(pos=>{
            const adj=livingSisters.filter(sk=>sk!==unit.obj&&calcDistance(sk.pos,pos)===1).length;
            return {label:`Casa #${pos+1}${adj?` (${adj} Irmã(s) adjacente(s))`:''}`,pos,dragUnit:unit,score:unit.player!==activePlayer?adj*30:-adj*30};
          });
          v59Choose(destOpts,activePlayer,`Sedução Impiedosa: mova ${unit.obj.name} até 2 espaços`,dest=>{
            if(dest && Number.isInteger(dest.pos)) {
              const from=unit.obj.pos;
              unit.obj.pos=dest.pos;
              if(from!==dest.pos) window.BRMatchedFX?.moveUnit?.(unit.obj,from,dest.pos,'walk');
            }
            const adjDmg=livingSisters.filter(sk=>sk!==unit.obj&&calcDistance(sk.pos,unit.obj.pos)===1).length;
            if(adjDmg>0) v59ApplyDamage(unit.obj,adjDmg,'Sedução Impiedosa');
            brmRobinResumeScheme();
          });
        });return;
      }
    }
    if(owner.id==='sherlock' && card.name==='Administer Aid') {
      const watson=(owner.sidekicks||[]).find(u=>u.hp>0&&u.pos>=0);
      if(watson) {
        const adjacent=BOARD_NODES.filter(n=>!isNodeOccupied(n.id)&&calcDistance(n.id,owner.pos)===1);
        if(adjacent.length>1) {
          v59Choose(adjacent.map(n=>({label:`Colocar Dr. Watson na casa #${n.id+1}`,pos:n.id,score:10})),
            activePlayer,'Auxílio Essencial: escolha um espaço adjacente a Holmes',pick=>{
              if(pick && Number.isInteger(pick.pos) && !isNodeOccupied(pick.pos)) {
                const from=watson.pos; watson.pos=pick.pos;
                window.BRMatchedFX?.moveUnit?.(watson,from,pick.pos,'teleport');
              }
              const beforeHp=owner.hp;
              brm3Heal(owner,1);
              if(owner.hp>beforeHp){spawnFloatingText(owner.pos,'+1','var(--accent-green)');triggerCellAnimation(owner.pos,'heal-anim');playSoundEffect('healing.mp3');}
              drawCard(owner); brmRobinResumeScheme();
            });return;
        } else if(adjacent.length===1) {
          const from=watson.pos;
          watson.pos=adjacent[0].id;
          window.BRMatchedFX?.moveUnit?.(watson,from,watson.pos,'teleport');
        }
      }
    }
    if(owner.id==='invisible' && card.name==='Vanish') {
      const prevPos=owner.pos;
      const beforeHp=owner.hp;
      brm3Heal(owner,1);
      if(owner.hp>beforeHp && prevPos>=0) {
        spawnFloatingText(prevPos,'+1','var(--accent-green)');
        triggerCellAnimation(prevPos,'heal-anim');
        playSoundEffect('healing.mp3');
      }
      owner.vanished=true;
      owner.pos=-1; // fora do tabuleiro até o início do próximo turno
      globalThis.BRMatchedFX?.vanishFX?.(prevPos, false);
      if(actionsLeft===1) actionsLeft=0; // primeira ação: encerrar turno
      addBattleLog('🌫️ Desaparecer: Homem Invisível recuperou 1 PV e saiu do tabuleiro até o próximo turno.','sys');
    }
    // Reign of Terror resolvido pela escolha de alvo acima (sem dano duplicado).
    if (owner.id==='invisible' && card.name==='Step Lightly') {
      const targets=[...getAllMyFighters(1),...getAllMyFighters(2)]
        .filter(f=>f.obj!==owner && f.obj.hp>0 && f.obj.pos>=0 && calcDistance(owner.pos,f.obj.pos)===1);
      const oppPlayer = activePlayer === 1 ? 2 : 1;
      v59Choose(targets.map(t=>({label:t.obj.name,target:t.obj,score:t.player===activePlayer?-20:20})),
        activePlayer,'Passo Silencioso: escolha um lutador adjacente',choice=>{
          if(choice?.target)v59ApplyDamage(choice.target,brm3FogAt(owner,owner.pos)?3:1,card.name);
          if(isGameOver){brmRobinResumeScheme();return;}
          if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && oppPlayer !== onlineMySeat && owner.fogNodes?.length) {
            pendingOnlineEffect = {
              type: 'MOVE_FOG',
              controllerPlayer: oppPlayer,
              fogOwnerPlayer: activePlayer,
              maxDistance: 2,
              allowOccupied: true,
              title: 'Passo Silencioso: oponente move névoa até 2 espaços'
            };
            interactionState = 'ONLINE_MOVE_FOG';
            setBannerLog('🌫️ Passo Silencioso: aguardando adversário mover 1 ficha de névoa (Online)...', 'sys', true);
            updateArenaUI();
            return;
          }
          brm3MoveFog(owner,oppPlayer,()=>brmRobinResumeScheme(),
            'Passo Silencioso: oponente move névoa até 2 espaços',{maxDistance:2,allowOccupied:true});
        });return;
    }
    if (owner.id==='dracula' && card.name==='Prey Upon') {
      const foe=activePlayer===1?fighter2:fighter1;
      const enemies=[foe,...(foe.sidekicks||[])].filter(t=>t.hp>0&&t.pos>=0&&calcDistance(owner.pos,t.pos)===1);
      let actual=0;
      if (enemies.length) globalThis.BRMatchedFX?.areaBurst?.(owner.pos, 'crimson');
      enemies.forEach(t=>{const posT=t.pos, before=t.hp;v59ApplyDamage(t,1,card.name);actual+=Math.max(0,before-t.hp);if(before>t.hp)globalThis.BRMatchedFX?.bloodDrain?.(posT, owner.pos);});
      const beforeHeal=owner.hp;
      brm3Heal(owner,actual);
      if(owner.hp>beforeHeal){globalThis.BRMatchedFX?.heal?.(owner.pos, owner.hp-beforeHeal);playSoundEffect('healing.mp3');}
    }
    if (owner.id==='jekyll' && card.name==='Strange Case' && owner.deck.length) {
      const top=owner.deck.pop();owner.hand.push(top);
      addBattleLog(`🧪 Caso Estranho: revelou [${top.titlePt||top.name}] (REFORÇO ${top.boost||0}) e colocou na mão.`, activePlayer === 1 ? 'p1' : 'p2');
      const targets=[...getAllMyFighters(1),...getAllMyFighters(2)]
        .filter(f=>f.obj!==owner&&f.obj.hp>0&&f.obj.pos>=0&&calcDistance(owner.pos,f.obj.pos)===1);
      v59Choose(targets.map(t=>({label:`${t.obj.name} (${top.boost||0} dano)`,target:t.obj,score:t.player===activePlayer?-20:20})),
        activePlayer,`Caso Estranho: revelou [${top.titlePt||top.name}] (dano ${top.boost||0}) — escolha um lutador adjacente`,choice=>{
          if(choice?.target)v59ApplyDamage(choice.target,top.boost||0,card.name);
          brmRobinResumeScheme();
        });return;
    }
    if (owner.id==='jekyll' && card.name==='Pure Evil') {
      const destinations=BOARD_NODES.filter(n=>!isNodeOccupied(n.id)&&shareZone(owner.pos,n.id));
      const resolve=()=>{
        globalThis.BRMatchedFX?.areaBurst?.(owner.pos, 'toxic');
        globalThis.BRMatchedFX?.heroAbility?.('jekyll', owner.pos, 'pure_evil');
        const targets=[...getAllMyFighters(1),...getAllMyFighters(2)]
          .filter(f=>f.obj!==owner&&f.obj.hp>0&&f.obj.pos>=0&&calcDistance(owner.pos,f.obj.pos)===1);
        targets.forEach(f=>v59ApplyDamage(f.obj,2,card.name));
        updateArenaUI();brmRobinResumeScheme();
      };
      v59Choose([{label:`Permanecer na casa ${owner.pos+1}`,pos:owner.pos,score:0},
        ...destinations.map(n=>({label:`Mover Hyde para casa ${n.id+1}`,pos:n.id,score:4}))],
        activePlayer,'Maldade Pura: escolha uma casa da zona de Hyde',choice=>{
          if(choice&&Number.isInteger(choice.pos)){const prev=owner.pos;owner.pos=choice.pos;if(prev!==choice.pos)window.BRMatchedFX?.moveUnit?.(owner,prev,choice.pos,'teleport');}
          resolve();
        });return;
    }
    if(owner.id==='sherlock' && card.name==='Master of Disguise') {
      const foe=activePlayer===1?fighter2:fighter1;
      if(foe.hp>0 && foe.pos>=0 && owner.pos>=0) {
        const previous=owner.pos, foePrev=foe.pos;
        owner.pos=foePrev; foe.pos=previous;
        window.BRMatchedFX?.moveUnit?.(owner,previous,foePrev,'teleport');
        window.BRMatchedFX?.moveUnit?.(foe,foePrev,previous,'teleport');
        globalThis.BRMatchedFX?.deduceFX?.(owner.pos, 'MESTRE DO DISFARCE!', 'gold');
        addBattleLog(`🕵️ Mestre do Disfarce: Holmes trocou de lugar com ${foe.name} (casas #${previous+1} ↔ #${foePrev+1}).`, activePlayer===1?'p1':'p2');
        v59ApplyDamage(foe,1,card.name);
      }
    }
    if(owner.id==='sherlock' && card.name==='Confirm Suspicion') {
      const foe=activePlayer===1?fighter2:fighter1, opponent=activePlayer===1?2:1;
      const values=Array.from({length:10},(_,i)=>({label:`Anunciar valor ${i}`,value:i,score:1})); // IA não pode consultar a mão oculta para anunciar o valor
      v59Choose(values,activePlayer,'Confirmar Suspeita: nomeie um valor',chosen=>{
        const resolveConfirmWithHand = (sourceHand, isOnlinePeek) => {
          const matching=(sourceHand||[]).map((c,i)=>({...c,index:i})).filter(c=>c.val===chosen?.value && c.type!=='ESQUEMA');
          if(!matching.length) {
            brm3RevealOpponentHand(activePlayer, foe, `Confirmar Suspeita: ${foe.name} não possui valor ${chosen?.value}`, () => brmRobinResumeScheme());
          } else {
            if (isOnlinePeek && matching.length > 1 && opponent !== onlineMySeat) {
              pendingOnlineEffect = {
                type: 'CONFIRM_SUSPICION',
                controllerPlayer: opponent,
                namedValue: Number(chosen?.value),
                source: card.titlePt || card.name
              };
              interactionState = 'ONLINE_CONFIRM_SUSPICION';
              addBattleLog(`🔎 Confirmar Suspeita: ${foe.name} possui ${matching.length} cartas de valor ${chosen?.value} e escolhe qual descartar.`, activePlayer === 1 ? 'p1' : 'p2');
              setBannerLog(`🔎 Confirmar Suspeita: aguardando ${foe.name} escolher qual carta de valor ${chosen?.value} descartar (Online)...`, 'sys', true);
              updateArenaUI();
              return;
            }
            v59Choose(matching.map(c=>({label:`Descartar ${c.titlePt||c.name} (REFORÇO ${c.boost||0})`,index:c.index,realCard:c,handPickOwner:foe,score:-(c.boost||0)})),
              opponent,'Confirmar Suspeita: escolha a carta para descartar',pick=>{
                if(pick) {
                  if (isOnlinePeek) {
                    const realCard = pick.realCard || sourceHand[pick.index];
                    if (foe.hand[pick.index]) foe.hand.splice(pick.index, 1);
                    else if (foe.hand.length) foe.hand.pop();
                    brmOnlineQueueOpponentOp({ type: 'discardIndex', index: pick.index });
                    globalThis.BRMatchedFX?.deduceFX?.(foe.pos,'SUSPEITA CONFIRMADA!','cyan');
                    v59ApplyDamage(foe, realCard?.boost || 0, card.name);
                    addBattleLog(`🔎 Confirmar Suspeita: ${foe.name} descartou [${realCard?.titlePt || realCard?.name || 'carta'}] e sofreu ${realCard?.boost || 0} de dano!`, activePlayer === 1 ? 'p1' : 'p2');
                  } else if (foe.hand[pick.index]) {
                    const discarded=foe.hand.splice(pick.index,1)[0];
                    foe.discard.push(discarded);
                    globalThis.BRMatchedFX?.deduceFX?.(foe.pos,'SUSPEITA CONFIRMADA!','cyan');
                    v59ApplyDamage(foe,discarded.boost||0,card.name);
                    if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(foe, discarded, 'Confirmar Suspeita');
                  }
                }
                brmRobinResumeScheme();
              },true);
          }
        };
        if (currentGameMode === 'online' && foe.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
          window.BRMatchedOnline.peekOpponentHand('Confirmar Suspeita').then(realHand => {
            resolveConfirmWithHand(Array.isArray(realHand) ? realHand : [], true);
          }).catch(() => brmRobinResumeScheme());
          return;
        }
        resolveConfirmWithHand(foe.hand, false);
      });return;
    }
    if(owner.id==='jekyll' && card.name==='Calming Research') {
      const hpBefore=owner.hp;
      brm3Heal(owner,2);
      const rec=owner.hp-hpBefore;
      if(rec>0){spawnFloatingText(owner.pos,`+${rec}`,'var(--accent-green)');triggerCellAnimation(owner.pos,'heal-anim');playSoundEffect('healing.mp3');}
      const max=Math.min(3,owner.deck.length);
      const opts=Array.from({length:max+1},(_,i)=>({label:`Comprar ${i} carta(s)`,count:i,score:i}));
      v59Choose(opts,activePlayer,'Pesquisa Calmante: quantas cartas comprar?',picked=>{
        const drawn=[];
        for(let i=0;i<(picked?.count||0);i++) {if(!owner.deck.length)break;const c=owner.deck.pop();owner.hand.push(c);drawn.push(c);}
        if(!drawn.length){brmRobinResumeScheme();return;}
        v59Choose(drawn.map((c,i)=>({label:`Manter ${c.name}`,card:c,revealBadge:'🧪 PESQUISA CALMANTE • CARTAS COMPRADAS',index:i,score:c.val||0})),activePlayer,
          'Pesquisa Calmante: escolha uma carta para manter',selected=>{
            const returnCards=drawn.filter((_,i)=>i!==selected?.index);
            const putBack=()=>{
              if(!returnCards.length){updateArenaUI();brmRobinResumeScheme();return;}
              v59Choose(returnCards.map((c,i)=>({label:`Colocar ${c.name} no fundo`,card:c,revealBadge:'🧪 PESQUISA CALMANTE • ORDEM NO FUNDO DO BARALHO',index:i,score:0})),activePlayer,
                'Pesquisa Calmante: escolha a ordem de retorno',choice=>{
                  const cardToReturn=returnCards.splice(choice?.index??0,1)[0];
                  if(cardToReturn){owner.hand.splice(owner.hand.indexOf(cardToReturn),1);owner.deck.unshift(cardToReturn);}
                  putBack();
                });
            };putBack();
          },true);
      });return;
    }
    if (owner.id==='sherlock' && card.name==='Eliminate the Impossible') {
      const foe=activePlayer===1?fighter2:fighter1;
      if(foe.hand.length) {
        const resolveEliminateWithHand = (sourceHand, isOnlinePeek) => {
          if (!sourceHand.length) { brmRobinResumeScheme(); return; }
          v59Choose(sourceHand.map((c,i)=>({label:`${c.titlePt||c.name} (val ${c.val||0} / BOOST ${c.boost||0})`,card:c,revealBadge:`👁️ MÃO REVELADA DE ${String(foe.name||'OPONENTE').toUpperCase()}`,index:i,score:(c.val||0)+(c.boost||0)})),
            activePlayer,'Eliminar o Impossível: escolha 1 carta adversária para descartar',pick=>{
              if(pick) {
                if (isOnlinePeek) {
                  const realCard = pick.card || sourceHand[pick.index];
                  if (foe.hand[pick.index]) foe.hand.splice(pick.index, 1);
                  else if (foe.hand.length) foe.hand.pop();
                  brmOnlineQueueOpponentOp({ type: 'discardIndex', index: pick.index });
                  addBattleLog(`🔎 Eliminar o Impossível: ${foe.name} descartou [${realCard?.titlePt||realCard?.name||'carta'}].`,'sys');
                } else if (foe.hand[pick.index]) {
                  const rem=foe.hand.splice(pick.index,1)[0];foe.discard.push(rem);
                  addBattleLog(`🔎 Eliminar o Impossível: ${foe.name} descartou [${rem.titlePt||rem.name}].`,'sys');
                  if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(foe, rem, 'Eliminar o Impossível');
                }
              }
              brmRobinResumeScheme();
            },true);
        };
        const runEliminate = () => {
          if (currentGameMode === 'online' && foe.hand.some(c => c && c.hidden) && typeof window !== 'undefined' && window.BRMatchedOnline?.peekOpponentHand) {
            window.BRMatchedOnline.peekOpponentHand('Eliminar o Impossível').then(realHand => {
              resolveEliminateWithHand(Array.isArray(realHand) ? realHand : [], true);
            }).catch(() => brmRobinResumeScheme());
            return;
          }
          resolveEliminateWithHand(foe.hand, false);
        };
        if (typeof brm6CheckRevealHandCancel === 'function') {
          brm6CheckRevealHandCancel(activePlayer, foe, 'Eliminar o Impossível', runEliminate, () => brmRobinResumeScheme());
          return;
        }
        runEliminate();
        return;
      }
    }
    if (card.toggleSize && owner.id === 'alice') { owner.size = (owner.size === 'BIG') ? 'SMALL' : 'BIG'; window.BRMatchedFX?.heroAbility('alice', owner.pos, 'size'); addBattleLog(`🍄 Alice mudou para o modo ${owner.size === 'BIG' ? 'GIGANTE (+2 Ataque)' : 'PEQUENA (+1 Defesa)'}.`, activePlayer === 1 ? 'p1' : 'p2'); }
    if (card.heal) { owner.hp = Math.min(owner.maxHp, owner.hp + card.heal); spawnFloatingText(owner.pos, `+${card.heal}`, 'var(--accent-green)'); triggerCellAnimation(owner.pos, 'heal-anim'); }
    if (card.extraAction) actionsLeft += card.extraAction; let baseLog = `⚡ Tática [${card.name}] ativada!`;

    if (card.searchExcalibur && owner.id === 'arthur') { window.BRMatchedFX?.heroAbility('arthur', owner.pos, 'excalibur');
      let foundInDeck = owner.deck.findIndex(c => c.name === 'Excalibur!'); let foundInDiscard = owner.discard.findIndex(c => c.name === 'Excalibur!');
      if (foundInDeck >= 0) { let excal = owner.deck.splice(foundInDeck, 1)[0]; owner.hand.push(excal); owner.deck.sort(() => Math.random() - 0.5); baseLog += ` Excalibur resgatada do baralho para a mão!`; addBattleLog(`✨ Excalibur resgatada do baralho!`, activePlayer === 1 ? 'p1' : 'p2'); } 
      else if (foundInDiscard >= 0) { let excal = owner.discard.splice(foundInDiscard, 1)[0]; owner.hand.push(excal); baseLog += ` Excalibur recuperada do descarte para a mão!`; addBattleLog(`✨ Excalibur recuperada do descarte!`, activePlayer === 1 ? 'p1' : 'p2'); } else { baseLog += ` Excalibur já está na mão!`; }
    }
    if (card.reviveHarpia && owner.sidekicks) {
      // Não reviver automaticamente. A escolha só acontece APÓS os movimentos.
      pendingWingedFrenzyRevive = {owner, player: activePlayer};
    }
    if (card.directDmg) {
      // "Qualquer combatente" inclui aliados e inimigos, desde que
      // compartilhem uma zona com Medusa.
      const candidates = [...getAllMyFighters(1), ...getAllMyFighters(2)]
        .filter(f => f.obj.hp > 0 && f.obj.pos >= 0 && shareZone(owner.pos, f.obj.pos));
      const options = candidates.map(f => ({label: `${f.obj.name} (${f.obj.hp} PV)`, target: f.obj, score: f.player === activePlayer ? -100 : (f.obj.hp <= card.directDmg ? 100 : 10)}));
      if (!options.length) { baseLog += ' Nenhum alvo na zona.'; }
      else {
        const controller = activePlayer;
        v59Choose(options, controller, `${card.name}: escolha o alvo`, choice => {
          if (choice) v59ApplyDamage(choice.target, card.directDmg, card.name);
          if (!isGameOver) {
            if (card.draw) for(let i=0; i<card.draw; i++) if(!drawCard(owner)) break;
            updateArenaUI();
            if (actionsLeft <= 0) checkHandLimitBeforeEndTurn();
            else if (currentGameMode === 'solo' && activePlayer === 2) { clearTimeout(aiTimer); aiTimer=setTimeout(runAiTurn, aiPresentationDelay('action')); }
          }
        });
        return;
      }
    }
    if (checkGameWinner()) return;
    const handBeforeDraw = owner.hand.length;
    if (card.draw) { for(let i=0; i<card.draw; i++) { if (!drawCard(owner)) break; } }
    if (card.name === 'Riches Beyond Compare' && owner.id === 'sinbad') {
      const purchased = owner.hand.length - handBeforeDraw;
      const message = `💰 Riquezas Incomparáveis: ${purchased} carta(s) comprada(s) de ${card.draw} prevista(s). Mão: ${handBeforeScheme} → ${owner.hand.length} (1 carta usada para jogar o esquema).`;
      baseLog += ` ${message}`;
      addBattleLog(message, activePlayer === 1 ? 'p1' : 'p2');
    }
    setBannerLog(baseLog, 'sys');
    updateArenaUI();

    if (card.isWingedFrenzy) {
      let myFighters = getAllMyFighters(activePlayer);
      myFighters.forEach(f => { postCombatQueue.push({ unit: f, dist: 3, ignoreEnemies: true }); });
      processNextPostCombatMove();
      return;
    }

    if (card.pushSelf && owner.hp > 0) {
      if ((activePlayer === 1) || (currentGameMode === 'multi') || (currentGameMode === 'online')) {
        let validMoves = getValidMoves(owner, card.pushSelf, activePlayer); if (validMoves.length > 0) { postCombatQueue.push({ unit: { player: activePlayer, obj: owner, isHero: true, owner: owner }, dist: card.pushSelf }); processNextPostCombatMove(); return; }
      } else {
        let validMoves = getValidMoves(owner, card.pushSelf, activePlayer);
        if (validMoves.length > 0) { let oppPos = (activePlayer === 1) ? fighter2.pos : fighter1.pos; validMoves.sort((a,b) => calcDistance(a, oppPos) - calcDistance(b, oppPos)); window.BRMatchedFX?.moveUnit(owner, owner.pos, validMoves[0], 'walk'); owner.pos = validMoves[0]; addBattleLog(`👣 ${owner.name} moveu ${card.pushSelf} espaços por efeito.`, 'p2'); updateArenaUI(); }
      }
    }
    if (!checkGameWinner()) { if (actionsLeft <= 0) checkHandLimitBeforeEndTurn(); else if (currentGameMode === 'solo' && activePlayer === 2) { clearTimeout(aiTimer); aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); } }
    return;
  }
  
  if (!validarCartaJogada(card, 'ATAQUE', owner)) return;
  tempAttackCardIdx = idx;
  if (validAttackers.length === 1) {
    tempAttacker = validAttackers[0]; interactionState = 'ATTACK_SELECT_TARGET';
    setBannerLog(`⚔️ ${tempAttacker.obj.name} prepara [${card.name}]. ${getCombatantRange(tempAttacker) > 1 ? 'Ataque à distância: compartilhe uma cor com o alvo.' : 'Ataque corpo a corpo: escolha alvo adjacente.'}`, 'sys', true);
  } else {
    interactionState = 'ATTACK_SELECT_ATTACKER';
    setBannerLog(`⚔️ Carta [${card.name}]: escolha o atacante (herói ou ajudante); depois escolha um alvo.`, 'sys', true);
  } updateArenaUI();
}

// V96.13.1 — desistir da preparação do ataque, antes de confirmar o alvo.
// Enquanto a carta ainda está na mão, nenhuma ação foi consumida.
function cancelAttackSelection() {
  const states = ['ATTACK_SELECT_ATTACKER', 'ATTACK_SELECT_TARGET', 'ARTHUR_PRE_BOOST_SELECT'];
  if (!states.includes(interactionState) || isGameOver || localHandLocked() || isOnlineWaitingOpponent() ||
      (currentGameMode === 'solo' && activePlayer === 2) ||
      pendingAttackCard || pendingArthurBoostCard) return false;
  // A etapa de reforço de Arthur também pode ser abandonada se ele não usou carta.
  tempAttackCardIdx = -1;
  tempAttacker = null;
  tempTarget = null;
  interactionState = 'IDLE';
  hideCardPreview();
  playSoundEffect('click.mp3', 250, 'sine', .07);
  setBannerLog('↩️ Seleção de ataque cancelada. A carta permanece na mão e nenhuma ação foi gasta.', 'sys', true);
  updateArenaUI();
  return true;
}

// =========================================================================
// v5.0.11 — PREVIEW TÁTICO AO PASSAR O MOUSE NA MANOBRA (ALCANCE & +1 TERRENO ELEVADO)
// Somente leitura visual: nunca altera estado do motor nem do servidor.
// =========================================================================
let _brmMovePreviewNodeId = null;
let _brmLastValidMoves = [];

function brmGetActiveMovingUnit() {
  if (isMapEditorActive || isGameOver) return null;
  if (interactionState === 'MANEUVER_QUEUE' && currentManeuverActor?.obj) return currentManeuverActor;
  if (interactionState === 'POST_COMBAT_MOVE' && postCombatQueue.length > 0 && postCombatQueue[0]?.unit?.obj) {
    return postCombatQueue[0].unit;
  }
  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick?.kind === 'SPACE' && pendingBoardPick.dragUnit?.obj) {
    return pendingBoardPick.dragUnit;
  }
  return null;
}

function brmComputeMoveTacticalPreview(movingPiece, destNodeId) {
  if (!movingPiece?.obj || !Number.isInteger(destNodeId) || destNodeId < 0 || !BOARD_NODES[destNodeId]) {
    return { destNodeId, range: 1, targets: [], highGroundCount: 0 };
  }
  const range = getCombatantRange(movingPiece);
  const enemyOwner = movingPiece.player === 1 ? fighter2 : fighter1;
  const enemies = [];
  if (enemyOwner && enemyOwner.hp > 0 && Number.isInteger(enemyOwner.pos) && enemyOwner.pos >= 0) {
    enemies.push({ obj: enemyOwner, isHero: true, player: movingPiece.player === 1 ? 2 : 1, owner: enemyOwner });
  }
  (enemyOwner?.sidekicks || []).forEach(sk => {
    if (sk && sk.hp > 0 && Number.isInteger(sk.pos) && sk.pos >= 0) {
      enemies.push({ obj: sk, isHero: false, player: movingPiece.player === 1 ? 2 : 1, owner: enemyOwner });
    }
  });

  const targets = [];
  let highGroundCount = 0;
  for (const enemy of enemies) {
    const ePos = enemy.obj.pos;
    if (ePos === destNodeId) continue;
    const isAdjacent = calcDistance(destNodeId, ePos) === 1;
    const byZone = !isAdjacent && range > 1 && shareZone(destNodeId, ePos);
    if (!isAdjacent && !byZone) continue;
    const highGround = (typeof brm5GetLiveHighGroundBonus === 'function')
      ? brm5GetLiveHighGroundBonus(destNodeId, ePos)
      : 0;
    if (highGround > 0) highGroundCount++;
    targets.push({
      nodeId: ePos,
      name: enemy.obj.name || 'Inimigo',
      isHero: enemy.isHero,
      isAdjacent,
      byZone,
      highGround,
    });
  }
  return { destNodeId, range, targets, highGroundCount };
}

function brmClearMoveTacticalPreview(containerEl) {
  _brmMovePreviewNodeId = null;
  if (typeof document === 'undefined') return;
  const container = containerEl || document.getElementById('board-nodes-container');
  if (!container) return;
  container.querySelectorAll('.brm-move-preview-origin, .brm-move-preview-target, .brm-move-preview-hg').forEach(el => {
    el.classList.remove('brm-move-preview-origin', 'brm-move-preview-target', 'brm-move-preview-hg');
    delete el.dataset.brmPreviewBadge;
  });
  const pill = document.getElementById('brm-move-preview-pill');
  if (pill) pill.hidden = true;
}

function brmShowMoveTacticalPreview(destNodeId, containerEl) {
  if (typeof document === 'undefined') return;
  const container = containerEl || document.getElementById('board-nodes-container');
  if (!container) return;
  const movingPiece = brmGetActiveMovingUnit();
  const originCellCheck = container.querySelector(`.board-cell[data-id="${destNodeId}"]`);
  const allowedList = (typeof validMoves !== 'undefined' && Array.isArray(validMoves)) ? validMoves : _brmLastValidMoves;
  const isDestValid = (Array.isArray(allowedList) && allowedList.includes(destNodeId)) || !!originCellCheck?.classList?.contains('valid-move');
  if (!movingPiece || !isDestValid) {
    brmClearMoveTacticalPreview(container);
    return;
  }
  if (_brmMovePreviewNodeId === destNodeId) return;
  brmClearMoveTacticalPreview(container);
  _brmMovePreviewNodeId = destNodeId;

  const preview = brmComputeMoveTacticalPreview(movingPiece, destNodeId);
  const originCell = container.querySelector(`.board-cell[data-id="${destNodeId}"]`);
  if (originCell) originCell.classList.add('brm-move-preview-origin');

  for (const t of preview.targets) {
    const targetCell = container.querySelector(`.board-cell[data-id="${t.nodeId}"]`);
    if (!targetCell) continue;
    targetCell.classList.add('brm-move-preview-target');
    if (t.highGround > 0) {
      targetCell.classList.add('brm-move-preview-hg');
      targetCell.dataset.brmPreviewBadge = `⛰️ +${t.highGround}`;
    } else {
      targetCell.dataset.brmPreviewBadge = '🎯';
    }
  }

  let pill = document.getElementById('brm-move-preview-pill');
  if (!pill) {
    pill = document.createElement('div');
    pill.id = 'brm-move-preview-pill';
    pill.className = 'brm-move-preview-pill';
    pill.setAttribute('aria-live', 'off');
    container.appendChild(pill);
  }
  const spaceNum = destNodeId + 1;
  let chargeHtml = '';
  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick?.kind === 'SPACE') {
    const pickedOpt = (pendingBoardPick.options || []).find(o => o.pos === destNodeId);
    if (pickedOpt?.crossed?.length) {
      const hitNames = pickedOpt.crossed.map(e => e.obj?.name || 'Inimigo').join(', ');
      chargeHtml = ` <span class="brm-mp-hg">🐎 Atravessa ${hitNames} (${pickedOpt.crossed.length} dano)</span>`;
    }
  }
  if (preview.targets.length > 0 || chargeHtml) {
    const names = preview.targets.slice(0, 3).map(t => t.name).join(', ') + (preview.targets.length > 3 ? ` +${preview.targets.length - 3}` : '');
    const hgHtml = preview.highGroundCount > 0
      ? ` <span class="brm-mp-hg">⛰️ +1 Terreno Elevado</span>`
      : '';
    const targetsHtml = preview.targets.length > 0
      ? `<span class="brm-mp-sep">•</span><span class="brm-mp-targets">🎯 Alcance: ${names}</span>`
      : '';
    pill.classList.remove('is-safe');
    pill.classList.toggle('has-hg', preview.highGroundCount > 0 || !!chargeHtml);
    pill.innerHTML = `<span class="brm-mp-cell">Casa #${spaceNum}</span>${chargeHtml}${targetsHtml}${hgHtml}`;
  } else {
    pill.classList.add('is-safe');
    pill.classList.remove('has-hg');
    pill.innerHTML = `<span class="brm-mp-cell">Casa #${spaceNum}</span><span class="brm-mp-sep">•</span><span class="brm-mp-safe">Sem inimigos ao alcance</span>`;
  }
  pill.hidden = false;
}

function brmInitMoveTacticalPreview(container) {
  if (!container || container.dataset.brmMovePreviewBound === '1') return;
  container.dataset.brmMovePreviewBound = '1';
  container.addEventListener('mouseover', (e) => {
    const cell = e.target?.closest?.('.board-cell');
    if (!cell || !cell.classList.contains('valid-move')) {
      if (_brmMovePreviewNodeId !== null) brmClearMoveTacticalPreview(container);
      return;
    }
    const nodeId = Number(cell.dataset.id);
    if (!Number.isInteger(nodeId)) return;
    brmShowMoveTacticalPreview(nodeId, container);
  });
  container.addEventListener('mouseleave', () => {
    if (_brmMovePreviewNodeId !== null) brmClearMoveTacticalPreview(container);
  });
}

// =========================================================================
// v5.0.11 — ATALHOS DE TECLADO NA ARENA (M, Espaço, H, T, Esc)
// Respeita campos de texto (chat/busca), modais bloqueantes e turnos travados.
// =========================================================================
function brmIsTypingTarget(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!el.isContentEditable;
}

function brmHandleArenaShortcut(event) {
  if (!event || event.defaultPrevented || event.repeat) return false;
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  if (!document.getElementById('arena-screen')?.classList.contains('active')) return false;
  if (brmIsTypingTarget(event.target)) return false;

  const key = event.key;
  const lower = String(key || '').toLowerCase();
  const tutEl = document.getElementById('brm-tutorial');
  const tutorialOpen = !!(tutEl && tutEl.hidden === false);
  const combatRevealOpen = document.getElementById('combat-reveal-overlay')?.style.display === 'flex';
  const blockingChoiceOpen = !!document.querySelector('.v59-choice-overlay.active, .local-hand-pass-overlay:not([hidden]), .brm-choice-overlay.active');
  const anyModalOpen = !!document.querySelector('.modal-overlay.active');

  // ESC — fecha modais simples de consulta (Zoom/Descarte/Habilidade/Regras/Config) ou cancela seleção de ataque.
  if (key === 'Escape') {
    if (tutorialOpen) return false; // tutorial.js já trata Escape
    if (blockingChoiceOpen || combatRevealOpen) return false;
    const zoomEl = document.getElementById('card-zoom-overlay');
    if (zoomEl && (zoomEl.classList.contains('active') || zoomEl.style.display === 'flex')) {
      if (typeof closeCardZoom === 'function') closeCardZoom();
      else { zoomEl.classList.remove('active'); zoomEl.style.display = 'none'; }
      event.preventDefault(); event.stopPropagation(); return true;
    }
    const closableIds = ['brm-match-history-modal', 'discard-modal', 'ability-modal', 'rules-modal', 'settings-modal'];
    for (const mid of closableIds) {
      const m = document.getElementById(mid);
      if (m && m.classList.contains('active')) {
        m.classList.remove('active');
        event.preventDefault(); event.stopPropagation(); return true;
      }
    }
    if (anyModalOpen) return false;
    if (cancelAttackSelection()) {
      event.preventDefault(); event.stopPropagation(); return true;
    }
    return false;
  }

  // T — abre ou fecha o Tutorial de Regras
  if (lower === 't') {
    if (tutorialOpen) {
      window.BRMatchedTutorial?.close?.();
      event.preventDefault(); return true;
    }
    if (!blockingChoiceOpen && !combatRevealOpen && !anyModalOpen && window.BRMatchedTutorial?.open) {
      window.BRMatchedTutorial.open();
      event.preventDefault(); return true;
    }
    return false;
  }

  // Demais atalhos não rodam com tutorial, modais ou revelação de combate abertos
  if (tutorialOpen || blockingChoiceOpen || combatRevealOpen || anyModalOpen) return false;

  // H — mostra/oculta o Histórico da Batalha
  if (lower === 'h') {
    if (typeof toggleBattleLog === 'function') {
      toggleBattleLog();
      event.preventDefault(); return true;
    }
    return false;
  }

  // M — inicia Manobra (somente se botão habilitado e permitido)
  if (lower === 'm') {
    const manBtn = document.getElementById('btn-maneuver');
    if (manBtn && !manBtn.disabled && !manBtn.hidden && manBtn.style.display !== 'none' && typeof actionManeuver === 'function') {
      actionManeuver();
      event.preventDefault(); return true;
    }
    return false;
  }

  // Espaço — Encerrar Turno (somente se não estiver focado em outro botão e o botão estiver habilitado)
  if (event.code === 'Space' || key === ' ') {
    if (String(event.target?.tagName || '').toUpperCase() === 'BUTTON') return false;
    const endBtn = document.getElementById('btn-endturn');
    if (endBtn && !endBtn.disabled && !endBtn.hidden && endBtn.style.display !== 'none' && typeof endTurnManual === 'function') {
      event.preventDefault();
      endTurnManual();
      return true;
    }
    return false;
  }

  return false;
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('keydown', brmHandleArenaShortcut);
}

function processCombatLogic() {
  interactionState = 'IDLE'; let owner = activePlayer === 1 ? fighter1 : fighter2; let enemyOwner = activePlayer === 1 ? fighter2 : fighter1;
  if (!owner || tempAttackCardIdx < 0 || tempAttackCardIdx >= owner.hand.length || !owner.hand[tempAttackCardIdx]) {
    console.error('[BRMATCHED] processCombatLogic abortado: tempAttackCardIdx inválido', tempAttackCardIdx, owner?.hand?.length);
    if (pendingArthurBoostCard && owner) {
      owner.hand.push(pendingArthurBoostCard);
      pendingArthurBoostCard = null;
    }
    tempAttackCardIdx = -1; tempAttacker = null; tempTarget = null;
    interactionState = 'IDLE';
    updateArenaUI();
    return;
  }
  pendingAttackCard = owner.hand.splice(tempAttackCardIdx, 1)[0]; tempAttackCardIdx = -1; pendingDefenseCard = null; actionsLeft--; if (typeof brm5RecordActionTaken === 'function') brm5RecordActionTaken(owner); owner.discard.push(pendingAttackCard);
  addBattleLog(`[AÇÃO] ${tempAttacker.obj.name} DECLARA ATAQUE contra ${tempTarget.obj.name}!`, activePlayer === 1 ? 'p1' : 'p2'); playSoundEffect('target.mp3', 480, 'triangle', 0.1);

  let validDefCards = enemyOwner.hand.filter(c => isCardValidForDefense(c, tempTarget));
  let isHumanDefender = (tempTarget.player === 1) || (currentGameMode === 'multi') || (currentGameMode === 'online');
  // No modo Online, a mão do defensor está mascarada no PC do atacante; sempre delega ao defensor se ele tiver cartas.
  let canPromptDefense = currentGameMode === 'online' ? (enemyOwner.hand.length > 0) : (validDefCards.length > 0);

  if (isHumanDefender && canPromptDefense) {
    interactionState = 'DEFEND_SELECT_CARD'; playSoundEffect('target.mp3', 520, 'sine', 0.15); setBannerLog(`🛡️ ${tempTarget.obj.name} está sob ataque de ${brmCombatantBannerLabel(tempAttacker)}! Escolha uma carta de DEFESA (azul) ou VERSÁTIL (roxa), ou clique em "Sofrer Golpe".`, 'sys', true); updateArenaUI(); return;
  }
  let defCardUsed = null;
  if (!isHumanDefender && validDefCards.length > 0) { defCardUsed = chooseSmartAiDefense(enemyOwner, tempAttacker, tempTarget); if (defCardUsed) { if (defCardUsed.name === 'What Big Ears You Have') defCardUsed._b4BigEarsDefValid = true; enemyOwner.discard.push(defCardUsed); } } checkAttackBoostPhase(pendingAttackCard, defCardUsed);
}

function chooseSmartAiDefense(enemyOwner, attackerUnit, targetUnit) {
  const legal = enemyOwner.hand.filter(c => isCardValidForDefense(c, targetUnit));
  if (!legal.length || !targetUnit?.obj) return null;
  const aiDifficulty = window.BRMatchedOptions?.getDifficulty?.() || 'normal';
  const hp = targetUnit.obj.hp;
  const attack = pendingAttackCard || {};
  const attackingOwner = attackerUnit?.owner || (activePlayer === 1 ? fighter1 : fighter2);
  let incoming = Number(attack.val) || 0;
  incoming += aliceSizeCombatBonus(attackingOwner, attackerUnit, 'attack');
  if (attack.isVoyage && attackingOwner?.id === 'sinbad') incoming += countVoyages(attackingOwner);
  if (attack.bonusVsHero && targetUnit.isHero) incoming = Math.max(incoming, 5);
  if (attack.isMomentous && attackerUnit?.obj?.pos !== attackerUnit?.obj?.startTurnPos) incoming = Math.max(incoming, 5);
  if (attack.isRobinAmbush) incoming += 2; // estimativa pública de BOOST médio (sem ler a mão do oponente)
  if (attack.canBoostAtk) incoming += 1;
  if (typeof brm5GetLiveHighGroundBonus === 'function' && attackerUnit?.obj && targetUnit?.obj) incoming += brm5GetLiveHighGroundBonus(attackerUnit.obj.pos, targetUnit.obj.pos);
  if (attackingOwner?.id === 'aquiles' && attackingOwner.patroclusFallen && attackerUnit?.isHero) incoming += 2;

  // Contra Assalto na Estrada (ignora defesa e cancela efeitos), somente Finta funciona.
  // Não queimar cartas de defesa comuns que terão valor 0 e efeitos cancelados.
  if (attack.isRobinRobbery) {
    const feints = legal.filter(c => c.isFeint);
    if (!feints.length) return null;
    if (!targetUnit.isHero && hp <= 1 && enemyOwner.hand.length <= 4) return null;
    const chosen = feints[0];
    const idx = enemyOwner.hand.indexOf(chosen);
    if (idx >= 0 && enemyOwner === fighter2 && currentGameMode === 'solo') brmAiLearnStart(enemyOwner.id, 'defense', chosen.name);
    return idx >= 0 ? enemyOwner.hand.splice(idx, 1)[0] : null;
  }

  // Mesmo uma carta 0 pode ter efeitos importantes: preservar a possibilidade de Feint.
  const threateningEffect = Boolean(
    attack.bonusDmg || attack.directDmg || attack.isVoyage || attack.isRegroupNew ||
    attack.isRobinAmbush || attack.isRobinDisarming || attack.isBigfootSavagery ||
    attack.adjDmgAfter || attack.damageOpposingFighter || attack.discardOpponent ||
    attack.isSnickerSnack || attack.canBoostAtk
  );
  const lethal = incoming >= hp;
  if (!lethal && !threateningEffect && incoming <= 1 && hp > 3) return null;

  const isDisposableSidekick = !targetUnit.isHero && hp <= 1;
  const fallenSidekicks = (enemyOwner.sidekicks || []).filter(sk => sk.hp <= 0 || sk.pos < 0).length;
  const isAdjacentCombat = attackerUnit?.obj && calcDistance(attackerUnit.obj.pos, targetUnit.obj.pos) === 1;

  let best = null, bestScore = -Infinity;
  for (const card of legal) {
    const defense = (Number(card.val) || 0) + aliceSizeCombatBonus(enemyOwner, targetUnit, 'defense');
    const stopsEffects = !!card.isFeint;
    const preventsAll = Boolean(card.isBewilderment || card.isBewildermentNew);
    const stopped = preventsAll ? incoming : Math.min(incoming, defense);
    const residual = preventsAll ? 0 : Math.max(0, incoming - defense);
    let score = stopped * 9 - Math.max(0, defense - incoming) * 1.5;

    if (targetUnit.isHero) {
      if (lethal && residual < hp) score += 85;
      if (residual >= hp) score -= 25;
    } else if (isDisposableSidekick) {
      // Ajudante de 1 PV (Harpia / Fora da Lei): não desperdiçar defesa premium sem retorno.
      score = stopped * 4 - (Number(card.val) || 0) * 5;
      if (residual === 0) score += 12;
      if (card.isFeint) score -= threateningEffect ? 4 : 38;
      if (card.isRegroup || card.isRegroupNew) score += (residual === 0 ? 22 : 12);
      if (card.isRobinDefenders && fallenSidekicks > 0) score += 26;
      if (card.isRobinWily && isAdjacentCombat) score += 16;
      if (card.isRobinSnark && isAdjacentCombat) score += 14;
      if (enemyOwner.hand.length <= 3) score -= 18;
    } else {
      if (lethal && residual < hp) score += 45;
      if (residual >= hp) score -= 18;
    }

    if (stopsEffects) {
      if (attack.bonusDmg || attack.isRobinAmbush || attack.isSnickerSnack) score += 42;
      else if (threateningEffect) score += 28;
      else score -= 14;
    }
    if (card.isGrail && targetUnit.isHero) score += (hp - residual <= 4 && hp - residual > 0) ? 55 : (hp <= 5 ? 32 : -35);
    if (card.isLookingGlass && targetUnit.isHero) score += (hp <= 9 || enemyOwner.hand.length <= 4) ? 26 : 8;
    if (card.isRobinDefenders && !isDisposableSidekick) score += 14 + (fallenSidekicks > 0 ? 18 : 0);
    if (card.isRobinWily && isAdjacentCombat && !isDisposableSidekick) score += 12;
    if (card.isRobinSnark && isAdjacentCombat && !isDisposableSidekick) score += 10;
    if ((card.isRegroup || card.isRegroupNew) && enemyOwner.hand.length <= 4 && !isDisposableSidekick) score += 12;
    if ((card.isBigfootDisengage || card.pushSelf) && targetUnit.isHero && hp <= Math.ceil(enemyOwner.maxHp / 2)) score += 10;
    if (attack.isRobinDisarming && residual === 0) score += 16; // zerar dano impede Robin de comprar cartas
    if (card.type === 'VERSATIL') score -= (aiDifficulty === 'hard' ? 9 : 6);
    if (aiDifficulty === 'hard') {
      // Novo Difícil (Mestre): evita desperdiçar cartas versáteis ofensivas fortes quando há defesa pura equivalente,
      // e prioriza sobreviver a sequências letais de 2 ataques no mesmo turno.
      if (card.type === 'DEFESA' && stopped > 0) score += 8;
      if (card.type === 'VERSATIL' && (Number(card.val) || 0) >= 4 && legal.some(c => c.type === 'DEFESA' && (Number(c.val) || 0) >= (Number(card.val) || 0) - 1)) {
        score -= 14;
      }
      if (targetUnit.isHero && hp <= incoming + 3 && residual < hp) score += 22;
      if (stopsEffects && (attack.isBonusAttack || attack.bonusDmg || threateningEffect)) score += 16;
    }
    if (preventsAll) score += (incoming >= 4 || threateningEffect) ? 26 : 4;
    if (enemyOwner === fighter2 && currentGameMode === 'solo') score += brmAiLearnBonus(enemyOwner.id, 'defense', card.name, aiDifficulty);
    if (score > bestScore) { bestScore = score; best = card; }
  }
  // Para ajudante descartável de 1 PV, aceitar a baixa se todas as defesas forem prejuízo.
  if (isDisposableSidekick && bestScore < 6) return null;
  if (!best) return null;
  const idx = enemyOwner.hand.indexOf(best);
  if (idx >= 0 && enemyOwner === fighter2 && currentGameMode === 'solo') brmAiLearnStart(enemyOwner.id, 'defense', best.name);
  return idx >= 0 ? enemyOwner.hand.splice(idx, 1)[0] : null;
}

// V96.14.1: o mesmo instante de layout dispara as duas rotações.
// A decoração (brilho) é aplicada aos invólucros, não às faces que giram.
function brmFlipCombatCardsTogether(attackBox, defenseBox, hasDefense) {
  if (!attackBox || !defenseBox) return;
  attackBox.style.setProperty('transition', 'none', 'important');
  defenseBox.style.setProperty('transition', 'none', 'important');
  attackBox.classList.remove('flipped');
  defenseBox.classList.remove('flipped');
  // Leitura de layout sincroniza o estado inicial das duas cartas.
  void attackBox.offsetWidth;
  void defenseBox.offsetWidth;
  attackBox.style.removeProperty('transition');
  defenseBox.style.removeProperty('transition');
  requestAnimationFrame(() => {
    attackBox.classList.add('flipped');
    if (hasDefense) defenseBox.classList.add('flipped');
  });
}

// Mostra ambas as cartas antes de oferecer o reforço DURANTE O COMBATE.
// Nenhuma vida, efeito ou carta extra é calculada durante a pré-revelação.
function revealBeforeDuringBoost(card, defCardUsed, onRevealed) {
  const overlay = document.getElementById('combat-reveal-overlay');
  const atk = document.getElementById('rev-atk-box');
  const def = document.getElementById('rev-def-box');
  const defWrap = document.getElementById('rev-def-wrapper');
  if (!overlay || !atk || !def || !defWrap) { onRevealed(); return; }
  const owner = activePlayer === 1 ? fighter1 : fighter2;
  const other = activePlayer === 1 ? fighter2 : fighter1;
  brmOnlineCombatAnimating = true;
  interactionState = 'COMBAT_PRE_REVEAL';
  brmRenderRevealFighterName(document.getElementById('rev-atk-name'), tempAttacker);
  brmRenderRevealFighterName(document.getElementById('rev-def-name'), tempTarget);
  document.getElementById('rev-atk-front').style.backgroundImage = formatCardUrl(card.img);
  document.getElementById('rev-atk-back').style.backgroundImage = formatCardUrl(owner.cardBack);
  document.getElementById('rev-def-front').style.backgroundImage = defCardUsed ? formatCardUrl(defCardUsed.img) : 'none';
  document.getElementById('rev-def-back').style.backgroundImage = defCardUsed ? formatCardUrl(other.cardBack) : 'none';
  document.getElementById('rev-atk-cross').style.opacity = '0';
  document.getElementById('rev-def-cross').style.opacity = '0';
  document.getElementById('rev-atk-pow').style.opacity = '1';
  document.getElementById('rev-atk-pow').textContent = String(card.val);
  document.getElementById('rev-def-pow').style.opacity = '1';
  document.getElementById('rev-def-pow').textContent = defCardUsed ? String(defCardUsed.val) : '0';
  document.getElementById('rev-log-text').textContent = `CARTAS REVELADAS — ${card.name}: decidir reforço DURANTE o combate`;
  document.getElementById('rev-log-text').style.color = '#facc15';
  defWrap.style.opacity = defCardUsed ? '1' : '.4';
  atk.classList.remove('flipped'); def.classList.remove('flipped');
  overlay.style.display = 'flex';
  trackTimeout(() => brmFlipCombatCardsTogether(atk, def, !!defCardUsed), 180);
  trackTimeout(() => {
    overlay.style.display = 'none';
    brmOnlineCombatAnimating = false;
    if (!isGameOver) onRevealed();
  }, 2200);
}

function brmHidePreCombatReveal() {
  if (typeof document === 'undefined') return;
  const overlay = document.getElementById('combat-reveal-overlay');
  if (overlay && overlay.classList.contains('brm-pre-reveal-holding')) {
    overlay.classList.remove('brm-pre-reveal-holding');
    overlay.style.display = 'none';
  }
  document.body?.classList?.remove('brm-has-pre-reveal');
}

// Vira e exibe ambas as cartas face-up ANTES de escolhas INSTANTÂNEO / DURANTE O COMBATE
// (ex.: Vidro Estilhaçado, O Dia da Sua Ruína, Sob o Elmo de Aquiles, Forma de Boi/Tartaruga).
// Mantém as duas cartas visíveis acima da caixa de decisão para o jogador ler a carta oponente!
function brmRevealCardsBeforeCombatChoice(card, defCardUsed, labelText, onReady) {
  const hasRealDom = typeof document !== 'undefined' && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';
  const overlay = hasRealDom ? document.getElementById('combat-reveal-overlay') : null;
  const atk = hasRealDom ? document.getElementById('rev-atk-box') : null;
  const def = hasRealDom ? document.getElementById('rev-def-box') : null;
  const defWrap = hasRealDom ? document.getElementById('rev-def-wrapper') : null;
  const isDomInteractive = !!(overlay && typeof overlay.getBoundingClientRect === 'function' && typeof window.getComputedStyle === 'function');
  const isTestEnv = typeof navigator !== 'undefined' && /node-test|headless/i.test(navigator.userAgent || '');
  if (!overlay || !atk || !def || !defWrap || !card || card._brmPreChoiceRevealed || !isDomInteractive || isTestEnv) {
    if (card) card._brmPreChoiceRevealed = true;
    if (overlay && overlay.classList.contains('brm-pre-reveal-holding')) {
      const logEl = document.getElementById('rev-log-text');
      if (logEl) logEl.textContent = `CARTAS REVELADAS — ${labelText || (card?.titlePt || card?.name || '')}`;
    }
    onReady();
    return;
  }
  card._brmPreChoiceRevealed = true;
  const owner = activePlayer === 1 ? fighter1 : fighter2;
  const other = activePlayer === 1 ? fighter2 : fighter1;
  brmOnlineCombatAnimating = true;
  brmRenderRevealFighterName(document.getElementById('rev-atk-name'), tempAttacker);
  brmRenderRevealFighterName(document.getElementById('rev-def-name'), tempTarget);
  document.getElementById('rev-atk-front').style.backgroundImage = card.img ? formatCardUrl(card.img) : 'none';
  document.getElementById('rev-atk-back').style.backgroundImage = owner?.cardBack ? formatCardUrl(owner.cardBack) : 'none';
  document.getElementById('rev-def-front').style.backgroundImage = defCardUsed?.img ? formatCardUrl(defCardUsed.img) : 'none';
  document.getElementById('rev-def-back').style.backgroundImage = (defCardUsed && other?.cardBack) ? formatCardUrl(other.cardBack) : 'none';
  document.getElementById('rev-atk-cross').style.opacity = '0';
  document.getElementById('rev-def-cross').style.opacity = '0';
  document.getElementById('rev-atk-pow').style.opacity = '1';
  document.getElementById('rev-atk-pow').textContent = String(card.val ?? 0);
  document.getElementById('rev-def-pow').style.opacity = '1';
  document.getElementById('rev-def-pow').textContent = defCardUsed ? String(defCardUsed.val ?? 0) : '0';
  const logEl = document.getElementById('rev-log-text');
  if (logEl) {
    logEl.textContent = `CARTAS REVELADAS — ${labelText || (card.titlePt || card.name)}`;
    logEl.style.color = '#facc15';
  }
  defWrap.style.opacity = defCardUsed ? '1' : '.4';
  atk.classList.remove('flipped');
  def.classList.remove('flipped');
  overlay.classList.add('brm-pre-reveal-holding');
  document.body?.classList?.add('brm-has-pre-reveal');
  overlay.style.display = 'flex';
  playSoundEffect('card_flip.mp3', 600, 'triangle', 0.2);
  trackTimeout(() => brmFlipCombatCardsTogether(atk, def, !!defCardUsed), 140);
  trackTimeout(() => {
    brmOnlineCombatAnimating = false;
    if (!isGameOver) onReady();
  }, 920);
}


function startDuringCombatBoostChoice(card, defCardUsed) {
  const owner = activePlayer === 1 ? fighter1 : fighter2;
  const isHumanAttacker = (activePlayer === 1) || (currentGameMode === 'multi') || (currentGameMode === 'online');
  pendingAttackCard = card;
  pendingDefenseCard = defCardUsed;

  if (isHumanAttacker) {
    if (typeof brmHidePreCombatReveal === 'function') brmHidePreCombatReveal();
    interactionState = 'ATTACK_BOOST_SELECT';
    playSoundEffect('boost.mp3', 600, 'sine', 0.12);
    setBannerLog(`⚡ DURANTE O COMBATE: as cartas já foram reveladas. Clique numa carta da mão para REFORÇAR o ataque, ou clique em "Não Reforçar Ataque".`, 'sys', true);
    updateArenaUI();
    return;
  }

  let manualBoostCard = null;
  if (owner.hand.length > 0) {
    // Ambas as cartas já foram reveladas na fase DURANTE o combate.
    const defCancelsDamage = !!(defCardUsed && (defCardUsed.isBewilderment || defCardUsed.isBewildermentNew));
    const targetHp = Math.max(0, Number(tempTarget?.obj?.hp) || 0);
    const atkBase = (Number(card?.val) || 0) + aliceSizeCombatBonus(owner, tempAttacker, 'attack') +
      (pendingArthurBoostCard ? (Number(pendingArthurBoostCard.boost) || 1) : 0);
    const defOwner = activePlayer === 1 ? fighter2 : fighter1;
    const defBase = defCardUsed ? ((Number(defCardUsed.val) || 0) + aliceSizeCombatBonus(defOwner, tempTarget, 'defense')) : 0;
    const baseNetDamage = Math.max(0, atkBase - defBase);
    const alreadyLethal = targetHp > 0 && baseNetDamage >= targetHp;
    const disposableTarget = !tempTarget?.isHero && targetHp <= 1;

    if (!defCancelsDamage && !alreadyLethal && !(disposableTarget && owner.hand.length <= 3)) {
      const defensePool = owner.hand.filter(c => c && (c.type === 'DEFESA' || c.type === 'VERSATIL'));
      const expendableCards = owner.hand.filter(c => c && c.name !== 'Excalibur!' && c.name !== 'Gaze of Stone' && !c.isFeint && !(defensePool.length === 1 && c === defensePool[0]));
      if (expendableCards.length > 0) {
        const aiDifficulty = window.BRMatchedOptions?.getDifficulty?.() || 'normal';
        const ranked = expendableCards.map(c => {
          const boost = Number(c.boost) || 1;
          const nextDamage = Math.max(0, atkBase + boost - defBase);
          const addedDamage = nextDamage - baseNetDamage;
          const killsTarget = targetHp > 0 && nextDamage >= targetHp;
          const overkill = killsTarget ? Math.max(0, nextDamage - targetHp) : 0;
          const cardCost = (c.type === 'DEFESA' || c.type === 'VERSATIL') ? 10 : ((Number(c.val) || 0) >= 5 ? 12 : 4);
          let score = addedDamage * (tempTarget?.isHero ? 12 : 7) + (killsTarget ? (tempTarget?.isHero ? 90 : 18) : 0) - overkill * 4 - cardCost;
          if (disposableTarget && boost >= 3) score -= 18;
          return { card: c, score };
        }).sort((a, b) => b.score - a.score);
        const minThreshold = aiDifficulty === 'hard' ? 12 : 10;
        if (ranked[0] && ranked[0].score >= minThreshold) {
          let chosenBoost = ranked[0].card;
          manualBoostCard = owner.hand.splice(owner.hand.indexOf(chosenBoost), 1)[0];
          owner.discard.push(manualBoostCard);
          addBattleLog(`⚡ IA descartou [${manualBoostCard.name}] para REFORÇAR o ataque (+${manualBoostCard.boost || 1}).`, 'p2');
        }
      }
    }
  }
  executeCombatCalculation(card, defCardUsed, manualBoostCard);
}

function brm3ChooseCombatDiscards(owner, predicate, player, title, done) {
  let discarded=0;
  const next=()=>{
    const choices=[{label:`Encerrar descarte (+${discarded})`,stop:true,score:owner.hand.length<=2?100:-1},
      ...owner.hand.filter(predicate).map(c=>({label:`Descartar ${c.titlePt||c.name} (BOOST ${c.boost})`,card:c,handPickOwner:owner,score:owner.hand.length>2?10-(c.val||0):0}))];
    if(choices.length===1){done(discarded);return;}
    v59Choose(choices,player,title,chosen=>{
      if(!chosen||chosen.stop||!owner.hand.includes(chosen.card)){done(discarded);return;}
      owner.hand.splice(owner.hand.indexOf(chosen.card),1);
      owner.discard.push(chosen.card);
      discarded++;
      next();
    });
  };next();
}
// Beta 3.0 / Elementary — defesa revelada antes da carta de ataque.
// A previsão é feita depois de o atacante COMPROMETER a carta, mas ANTES
// de a carta de ataque ser revelada. A IA NÃO recebe a carta oculta.
function brm3ElementaryOptions(attackingOwner) {
  const publicDiscard = (attackingOwner?.discard || []).filter(c =>
    c && (c.type === 'ATAQUE' || c.type === 'VERSATIL'));
  const frequency = new Map();
  for (const c of publicDiscard) {
    // A carta atualmente comprometida ainda não foi revelada: não entra na estimativa.
    if (c === pendingAttackCard) continue;
    const v = Number(c.val);
    if (Number.isInteger(v) && v >= 0) frequency.set(v, (frequency.get(v)||0)+1);
  }
  return Array.from({length: 11}, (_, value) => ({
    label: `Valor impresso ${value}`, value,
    score: (frequency.get(value)||0)*10 + (value===4 ? 1 : 0)
  }));
}
function brm3ResolveElementaryDefense(defCardUsed, attackingOwner, defenderOwner, done) {
  if (!defCardUsed || defCardUsed.name !== 'Elementary' || defenderOwner?.id !== 'sherlock' || defCardUsed.brm3ElementaryResolved) {
    done(); return;
  }
  const defenderPlayer = defenderOwner === fighter1 ? 1 : 2;
  addBattleLog('🔎 Sherlock revela ELEMENTARY virada para cima antes de revelar o ataque.','sys');
  v59Choose(brm3ElementaryOptions(attackingOwner), defenderPlayer,
    'Elementary: preveja o VALOR IMPRESSO da carta de ataque (ainda oculta)', choice => {
      // Ausência de opção não deve revelar nem usar automaticamente o valor do ataque.
      defCardUsed.brm3ElementaryPrediction = Number.isInteger(choice?.value) ? choice.value : -1;
      defCardUsed.brm3ElementaryResolved = true;
      addBattleLog(`🔎 Sherlock anunciou valor ${defCardUsed.brm3ElementaryPrediction}.`,'sys');
      done();
    });
}
function checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed = false, biddingResolved = false, powerDiscardResolved = false) {
  let owner = activePlayer === 1 ? fighter1 : fighter2;
  let atkFeinted = defCardUsed && defCardUsed.isFeint;
  const defender=activePlayer===1?fighter2:fighter1;
  if (defCardUsed?.name === 'Elementary' && defender.id === 'sherlock' && !defCardUsed.brm3ElementaryResolved) {
    brm3ResolveElementaryDefense(defCardUsed,owner,defender,()=>checkAttackBoostPhase(card,defCardUsed,duringBoostRevealed,biddingResolved,powerDiscardResolved));
    return;
  }
  const cancelsBidding=!!card?.isFeint && !(owner.id==='sherlock' && card.who!=='ANY');
  if(!biddingResolved && defCardUsed?.name==='Do My Bidding' && defender.id==='dracula' && !cancelsBidding) {
    if (defCardUsed._onlineBiddingPick) {
      const pick = defCardUsed._onlineBiddingPick;
      delete defCardUsed._onlineBiddingPick;
      let selected = card;
      if (!pick.existing) {
        let replacement = (Number.isInteger(pick.handIdx) && owner.hand[pick.handIdx] && owner.hand[pick.handIdx].name === pick.cardName)
          ? owner.hand[pick.handIdx]
          : owner.hand.find(c => c && c.name === pick.cardName && (c.type === 'ATAQUE' || c.type === 'VERSATIL'));
        if (replacement) {
          delete card.brm3DeduceChoice; delete card.brm3DiscardBonus;
          owner.hand.push(card);
          const oldIndex = typeof brmFindCardIndexInPile === 'function'
            ? brmFindCardIndexInPile(owner.discard, card)
            : owner.discard.indexOf(card);
          if (oldIndex !== -1) owner.discard.splice(oldIndex, 1);
          selected = owner.hand.splice(owner.hand.indexOf(replacement), 1)[0];
          owner.discard.push(selected);
        }
      }
      pendingAttackCard = selected;
      defCardUsed.brm3BiddingActivated = true;
      checkAttackBoostPhase(selected, defCardUsed, duringBoostRevealed, true);
      return;
    }
    const defPlayer = activePlayer === 1 ? 2 : 1;
    const proceedBidding = () => {
    const legal = [
      { card, existing: true, handIdx: -1 },
      ...owner.hand.map((c, handIdx) => ({ card: c, existing: false, handIdx })).filter(({ card: c }) =>
        (c.type === 'ATAQUE' || c.type === 'VERSATIL') &&
        brm3CardFormAllowed(c, owner) &&
        (c.who === 'ANY' || (c.who === 'HERO' && tempAttacker.isHero) || (c.who === 'SIDEKICK' && !tempAttacker.isHero))
      )
    ];
    if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && defPlayer !== onlineMySeat && legal.length > 1) {
      pendingAttackCard = card;
      pendingDefenseCard = defCardUsed;
      pendingOnlineEffect = {
        type: 'DO_MY_BIDDING',
        controllerPlayer: defPlayer,
        attackerName: owner.name,
        options: legal.map(item => ({
          existing: item.existing,
          handIdx: item.handIdx,
          card: Object.assign({}, item.card)
        }))
      };
      interactionState = 'ONLINE_DEFENDER_COMBAT_CHOICE';
      setBannerLog(`🧛 A Meu Comando: aguardando ${defender.name} escolher a carta de ataque de ${owner.name} (Online)...`, 'sys', true);
      updateArenaUI();
      return;
    }
    v59Choose(legal.map(({card:option,existing})=>({
      label:`Escolher ataque: ${option.titlePt||option.name} (valor ${option.val})`,choice:option,card:option,existing,
      tag: existing ? 'CARTA JOGADA' : 'DA MÃO',
      revealBadge: `👁️ MÃO REVELADA DE ${String(owner.name||'OPONENTE').toUpperCase()}`,
      score:-Number(option.val||0)
    })),defPlayer,'Drácula — Cumpra Minhas Ordens: escolha o ataque',picked=>{
      let selected=card;
      if(picked && !picked.existing && owner.hand.includes(picked.choice)) {
        delete card.brm3DeduceChoice; delete card.brm3DiscardBonus;
        owner.hand.push(card);
        const oldIndex = typeof brmFindCardIndexInPile === 'function'
          ? brmFindCardIndexInPile(owner.discard, card)
          : owner.discard.indexOf(card);
        if (oldIndex !== -1) owner.discard.splice(oldIndex, 1);
        selected=owner.hand.splice(owner.hand.indexOf(picked.choice),1)[0];
        owner.discard.push(selected);
      }
      pendingAttackCard=selected;
      defCardUsed.brm3BiddingActivated = true;
      checkAttackBoostPhase(selected,defCardUsed,duringBoostRevealed,true);
    },true);
    };
    if (typeof brm6CheckRevealHandCancel === 'function') {
      brm6CheckRevealHandCancel(defPlayer, owner, 'Cumpra Minhas Ordens', proceedBidding, () => checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, true));
      return;
    }
    proceedBidding();
    return;
  }
  const elementaryCanceledAtk = !!(defCardUsed?.name==='Elementary' && defender.id==='sherlock' && defCardUsed.brm3ElementaryResolved && Number(defCardUsed.brm3ElementaryPrediction)===Number(card?.val));
  const atkCanceledPre = !card?.uncancellable && !(owner.id==='sherlock' && card?.who!=='ANY') && (elementaryCanceledAtk || !!defCardUsed?.isFeint);
  const defCanceledPre = !defCardUsed?.uncancellable && !(defender.id==='sherlock' && defCardUsed?.who!=='ANY') && (!!card?.isFeint || (card?.name==='Surprise Attack' && owner.id==='invisible'));

  // Beta 4.0 — Beowulf: O Igual de Grendel (INSTANTÂNEO — defensor resolve antes do atacante)
  if (defCardUsed?.name === 'The Equal of Grendel' && defCardUsed._onlineEqualGrendelApplyDmg) {
    const dmgVal = Number(defCardUsed._onlineEqualGrendelApplyDmg) || 0;
    delete defCardUsed._onlineEqualGrendelApplyDmg;
    const defPlayer = activePlayer === 1 ? 2 : 1;
    if (dmgVal > 0 && tempAttacker?.obj?.hp > 0) v59ApplyDamage(tempAttacker.obj, dmgVal, 'O Igual de Grendel', defPlayer);
    if (checkGameWinner()) return;
    if (tempAttacker?.obj?.hp <= 0) {
      pendingAttackCard = null; pendingDefenseCard = null; pendingArthurBoostCard = null;
      interactionState = 'IDLE'; updateArenaUI();
      if (actionsLeft <= 0) checkHandLimitBeforeEndTurn();
      return;
    }
  }
  if (defCardUsed?.name === 'The Equal of Grendel' && defender.id === 'beowulf' && !defCanceledPre && !defCardUsed.brm4EqualGrendelResolved && brm4GetRage(defender) >= 2 && card) {
    const dmgVal = Number(card.val) || 0;
    const defPlayer = activePlayer === 1 ? 2 : 1;
    if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && defPlayer !== onlineMySeat) {
      pendingAttackCard = card;
      pendingDefenseCard = defCardUsed;
      pendingOnlineEffect = {
        type: 'EQUAL_GRENDEL_DEF',
        controllerPlayer: defPlayer,
        attackVal: dmgVal,
        attackerName: tempAttacker.obj.name
      };
      interactionState = 'ONLINE_DEFENDER_COMBAT_CHOICE';
      setBannerLog(`🔥 O Igual de Grendel: aguardando ${defender.name} decidir se gasta 2 de Fúria (Online)...`, 'sys', true);
      updateArenaUI();
      return;
    }
    v59Choose([
      { label: `🔥 Gastar 2 de Fúria: causar ${dmgVal} de dano imediato a ${tempAttacker.obj.name}`, spend: true, score: dmgVal >= 3 ? 24 : 4 },
      { label: 'Não gastar Fúria', spend: false, score: 6 }
    ], defPlayer, 'O Igual de Grendel (INSTANTÂNEO): gastar 2 de Fúria?', pick => {
      defCardUsed.brm4EqualGrendelResolved = true;
      if (pick?.spend && brm4SpendRage(defender, 2, 'O Igual de Grendel')) {
        defCardUsed.brm4EqualGrendelSpent = true;
        if (dmgVal > 0 && tempAttacker?.obj?.hp > 0) v59ApplyDamage(tempAttacker.obj, dmgVal, 'O Igual de Grendel', defPlayer);
      }
      if (checkGameWinner()) return;
      if (tempAttacker?.obj?.hp <= 0) {
        pendingAttackCard = null; pendingDefenseCard = null; pendingArthurBoostCard = null;
        interactionState = 'IDLE'; updateArenaUI();
        if (actionsLeft <= 0) checkHandLimitBeforeEndTurn();
        else if (currentGameMode === 'solo' && activePlayer === 2) { clearTimeout(aiTimer); aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); }
        return;
      }
      checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
    });
    return;
  }
  if (card?.name === 'The Equal of Grendel' && owner.id === 'beowulf' && !atkCanceledPre && !card.brm4EqualGrendelResolved && brm4GetRage(owner) >= 2 && defCardUsed) {
    const dmgVal = Number(defCardUsed.val) || 0;
    v59Choose([
      { label: `🔥 Gastar 2 de Fúria: causar ${dmgVal} de dano imediato a ${tempTarget.obj.name}`, spend: true, score: dmgVal >= 3 ? 24 : 4 },
      { label: 'Não gastar Fúria', spend: false, score: 6 }
    ], activePlayer, 'O Igual de Grendel (INSTANTÂNEO): gastar 2 de Fúria?', pick => {
      card.brm4EqualGrendelResolved = true;
      if (pick?.spend && brm4SpendRage(owner, 2, 'O Igual de Grendel')) {
        card.brm4EqualGrendelSpent = true;
        if (dmgVal > 0 && tempTarget?.obj?.hp > 0) v59ApplyDamage(tempTarget.obj, dmgVal, 'O Igual de Grendel');
      }
      if (checkGameWinner()) return;
      if (tempTarget?.obj?.hp <= 0) {
        pendingAttackCard = null; pendingDefenseCard = null; pendingArthurBoostCard = null;
        interactionState = 'IDLE'; updateArenaUI();
        if (actionsLeft <= 0) checkHandLimitBeforeEndTurn();
        else if (currentGameMode === 'solo' && activePlayer === 2) { clearTimeout(aiTimer); aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); }
        return;
      }
      checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
    });
    return;
  }

  // Beta 4.0 — Beowulf: O Rei da Guerra (DURANTE — gaste qualquer quantidade de Fúria para +2 por Fúria)
  if (defCardUsed?.name === 'The War-King' && defender.id === 'beowulf' && !defCanceledPre && !defCardUsed.brm4WarKingResolved && brm4GetRage(defender) > 0) {
    const maxR = brm4GetRage(defender);
    const defPlayer = activePlayer === 1 ? 2 : 1;
    if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && defPlayer !== onlineMySeat) {
      pendingAttackCard = card;
      pendingDefenseCard = defCardUsed;
      pendingOnlineEffect = {
        type: 'WAR_KING_DEF',
        controllerPlayer: defPlayer,
        maxRage: maxR,
        attackName: card?.titlePt || card?.name || 'Ataque',
        attackVal: Number(card?.val) || 0,
        defVal: Number(defCardUsed.val) || 1
      };
      interactionState = 'ONLINE_DEFENDER_COMBAT_CHOICE';
      setBannerLog(`🔥 O Rei da Guerra: aguardando ${defender.name} escolher quanta Fúria gastar (Online)...`, 'sys', true);
      updateArenaUI();
      return;
    }
    const opts = [];
    for (let s = 0; s <= maxR; s++) {
      const projDef = (Number(defCardUsed.val) || 1) + s * 2;
      const needed = Math.max(0, (Number(card?.val) || 0) - projDef);
      opts.push({ label: s === 0 ? 'Não gastar Fúria (Defesa 1)' : `🔥 Gastar ${s} de Fúria (Defesa +${s * 2} → ${projDef})`, spend: s, score: needed === 0 ? 28 - s * 3 : (s === maxR ? 18 : 10) });
    }
    v59Choose(opts, defPlayer, `O Rei da Guerra (Fúria: ${maxR}/3): quanta Fúria deseja gastar?`, pick => {
      defCardUsed.brm4WarKingResolved = true;
      const spent = Number(pick?.spend) || 0;
      if (spent > 0 && brm4SpendRage(defender, spent, 'O Rei da Guerra')) defCardUsed.brm4WarKingSpent = spent;
      else defCardUsed.brm4WarKingSpent = 0;
      checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
    });
    return;
  }
  if (card?.name === 'The War-King' && owner.id === 'beowulf' && !atkCanceledPre && !card.brm4WarKingResolved && brm4GetRage(owner) > 0) {
    const maxR = brm4GetRage(owner);
    const opts = [];
    for (let s = 0; s <= maxR; s++) {
      const projAtk = (Number(card.val) || 1) + s * 2;
      opts.push({ label: s === 0 ? 'Não gastar Fúria (Ataque 1)' : `🔥 Gastar ${s} de Fúria (Ataque +${s * 2} → ${projAtk})`, spend: s, score: s === maxR ? 24 : 8 + s * 4 });
    }
    v59Choose(opts, activePlayer, `O Rei da Guerra (Fúria: ${maxR}/3): quanta Fúria deseja gastar?`, pick => {
      card.brm4WarKingResolved = true;
      const spent = Number(pick?.spend) || 0;
      if (spent > 0 && brm4SpendRage(owner, spent, 'O Rei da Guerra')) card.brm4WarKingSpent = spent;
      else card.brm4WarKingSpent = 0;
      checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
    });
    return;
  }

  // Beta 4.0 — Beowulf: A Antiga Herança (DURANTE — imune a cancelamento; pode gastar 2 Fúria para valor 5 e/ou 1 Fúria para REFORÇAR)
  if (card?.name === 'The Ancient Heirloom' && owner.id === 'beowulf' && !card.brm4HeirloomResolved && brm4GetRage(owner) >= 1) {
    const r = brm4GetRage(owner);
    const hasHand = owner.hand.length > 0;
    const opts = [];
    if (r >= 3 && hasHand) opts.push({ label: '🔥 Gastar 3 Fúria: Valor 5 + REFORÇAR com 1 carta da mão', set5: true, doBoost: true, score: 30 });
    if (r >= 2) opts.push({ label: '🔥 Gastar 2 Fúria: Valor desta carta passa a 5', set5: true, doBoost: false, score: 22 });
    if (r >= 1 && hasHand) opts.push({ label: '🔥 Gastar 1 Fúria: REFORÇAR esta carta com 1 carta da mão', set5: false, doBoost: true, score: 15 });
    opts.push({ label: 'Não gastar Fúria (manter valor 3)', set5: false, doBoost: false, score: 2 });
    v59Choose(opts, activePlayer, `A Antiga Herança (Fúria: ${r}/3): escolha como usar sua Fúria`, pick => {
      card.brm4HeirloomResolved = true;
      if (pick?.set5 && brm4SpendRage(owner, 2, 'A Antiga Herança (Valor 5)')) {
        card.brm4HeirloomSet5 = true;
      }
      if (pick?.doBoost && owner.hand.length > 0 && brm4SpendRage(owner, 1, 'A Antiga Herança (Reforço)')) {
        const handOpts = owner.hand.map((c, i) => ({
          label: `${c.titlePt || c.name} (REFORÇO +${c.boost || 0})`,
          index: i,
          handPickOwner: owner,
          actionVerb: 'descartar como REFORÇO',
          score: (Number(c.boost) || 0) * 6 - (Number(c.val) || 0)
        }));
        v59Choose(handOpts, activePlayer, 'A Antiga Herança: escolha 1 carta da mão para REFORÇAR o ataque', bPick => {
          if (bPick && owner.hand[bPick.index]) {
            const boostC = owner.hand.splice(bPick.index, 1)[0];
            owner.discard.push(boostC);
            card.brm4HeirloomBoostCard = boostC;
            playSoundEffect('boost.mp3', 740, 'triangle', 0.15);
            addBattleLog(`⚡ A Antiga Herança: ${owner.name} reforçou com [${boostC.titlePt || boostC.name}] (+${boostC.boost || 0}).`, activePlayer === 1 ? 'p1' : 'p2');
          }
          checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
        }, true);
        return;
      }
      checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
    });
    return;
  }

  if(!powerDiscardResolved && !elementaryCanceledAtk && !(defCardUsed?.isFeint && !(owner.id==='sherlock'&&card?.who!=='ANY')) && (card?.name==='Beastform' || card?.name==='Forever Hyde')) {
    const valid=card.name==='Forever Hyde'
      ? c=>c.brm3role==='JEKYLL'
      : c=>true;
    brm3ChooseCombatDiscards(owner,valid,activePlayer,
      `${card.titlePt||card.name}: descarte quantas cartas desejar`,count=>{
        card.brm3DiscardBonus=count;
        checkAttackBoostPhase(card,defCardUsed,duringBoostRevealed,true,true);
      });
    return;
  }

  // Deduce Strategy: carta exclusiva de HOLMES (imune a cancelamento pela passiva).
  // A carta oponente já foi comprometida; a escolha não altera os dados de origem.
  if(defCardUsed?.name==='Deduce Strategy' && defender.id==='sherlock' && defCardUsed.brm3DeduceChoice===undefined) {
    const defPlayer = activePlayer === 1 ? 2 : 1;
    if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && defPlayer !== onlineMySeat) {
      pendingAttackCard = card;
      pendingDefenseCard = defCardUsed;
      pendingOnlineEffect = {
        type: 'DEDUCE_DEF',
        controllerPlayer: defPlayer,
        attackName: card.titlePt || card.name,
        attackVal: Number(card.val || 0),
        attackBoost: Number(card.boost || 0)
      };
      interactionState = 'ONLINE_DEFENDER_COMBAT_CHOICE';
      setBannerLog(`🔎 Estratégia Dedutiva: aguardando ${defender.name} decidir sobre o valor de [${card.titlePt || card.name}] (Online)...`, 'sys', true);
      updateArenaUI();
      return;
    }
    v59Choose([{label:'Usar REFORÇO como valor impresso do ataque',apply:true,score:Number(card.boost||0)<Number(card.val||0)?10:0},
      {label:'Manter valor impresso do ataque',apply:false,score:Number(card.boost||0)>=Number(card.val||0)?10:0}],
      defPlayer,'Deduzir Estratégia: substituir o valor impresso pelo REFORÇO?',pick=>{
        defCardUsed.brm3DeduceChoice=!!pick?.apply;
        checkAttackBoostPhase(card,defCardUsed,duringBoostRevealed,biddingResolved,powerDiscardResolved);
      });return;
  }
  if(card?.name==='Deduce Strategy' && owner.id==='sherlock' && defCardUsed && card.brm3DeduceChoice===undefined) {
    v59Choose([{label:'Usar REFORÇO como valor impresso da defesa',apply:true,score:Number(defCardUsed.boost||0)<Number(defCardUsed.val||0)?10:0},
      {label:'Manter valor impresso da defesa',apply:false,score:Number(defCardUsed.boost||0)>=Number(defCardUsed.val||0)?10:0}],
      activePlayer,'Deduzir Estratégia: substituir o valor impresso pelo REFORÇO?',pick=>{
        card.brm3DeduceChoice=!!pick?.apply;
        checkAttackBoostPhase(card,defCardUsed,duringBoostRevealed,biddingResolved,powerDiscardResolved);
      });return;
  }

  // Beta 5.0 — Escolhas Instantâneas e Durante o Combate (Aquiles, Bloody Mary, Sun Wukong, Yennenga)
  if (typeof brm5CheckPreCombatChoices === 'function' && brm5CheckPreCombatChoices(card, defCardUsed, owner, defender, atkCanceledPre, defCanceledPre, () => checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved))) {
    return;
  }
  // Beta 6.0 — Escolhas Instantâneas e Durante o Combate (Houdini & Bess, O Gênio)
  if (typeof brm6CheckPreCombatChoices === 'function' && brm6CheckPreCombatChoices(card, defCardUsed, owner, defender, atkCanceledPre, defCanceledPre, () => checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved))) {
    return;
  }

  // Cartas com efeito DURANTE O COMBATE (ex.: Second Shot) só oferecem
  // a escolha de reforço depois que as duas cartas já foram reveladas.
  if (card?.canBoostAtk && !duringBoostRevealed && !atkFeinted && owner.hand.length > 0) {
    pendingDefenseCard = defCardUsed;
    revealBeforeDuringBoost(card, defCardUsed, () => startDuringCombatBoostChoice(card, defCardUsed));
    return;
  }

  // No Online, cartas de ataque com descarte aleatório + BOOST (Emboscada / Pedras no Estômago)
  // sorteiam 1 carta REAL via servidor antes do cálculo para usar o BOOST exato (sem "+2" fixo).
  const needsRealRandomBoost = !atkCanceledPre && !card?._onlineRandomDiscardResolved &&
    typeof currentGameMode !== 'undefined' && currentGameMode === 'online' &&
    defender.hand.some(c => c && c.hidden) &&
    typeof window !== 'undefined' && typeof window.BRMatchedOnline?.peekOpponentHand === 'function' &&
    (
      card?.isRobinAmbush ||
      (card?.name === 'Stones in the Belly' && owner.id === 'littlered' && brm4BasketMatches(owner, 'laminas', card)) ||
      (card?.name === 'Out of the Mirror' && owner.id === 'maria_sangrenta')
    );
  if (needsRealRandomBoost) {
    brmOnlineCombatAnimating = true;
    window.BRMatchedOnline.peekOpponentHand(card.titlePt || card.name).then(realHand => {
      brmOnlineCombatAnimating = false;
      if (Array.isArray(realHand) && realHand.length > 0) {
        const pickIdx = Math.floor(Math.random() * realHand.length);
        card._onlineRandomDiscardResolved = { index: pickIdx, card: Object.assign({}, realHand[pickIdx]) };
      } else {
        card._onlineRandomDiscardResolved = { fallback: true };
      }
      checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
      if (!brmOnlineCombatAnimating && !v59ChoiceActive && interactionState !== 'ONLINE_DEFENDER_COMBAT_CHOICE' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('combat-resolved');
      }
    }).catch(() => {
      brmOnlineCombatAnimating = false;
      card._onlineRandomDiscardResolved = { fallback: true };
      checkAttackBoostPhase(card, defCardUsed, duringBoostRevealed, biddingResolved, powerDiscardResolved);
    });
    return;
  }

  // A passiva de Arthur já foi comprometida antes da defesa.
  // Não abrir uma segunda janela da passiva após a revelação.
  executeCombatCalculation(card, defCardUsed, null);
}

function onHumanDefenseSelected(handIdx) {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (interactionState !== 'DEFEND_SELECT_CARD') return; let enemyOwner = (activePlayer === 1) ? fighter2 : fighter1; let defCardUsed = null;
  if (handIdx >= 0 && enemyOwner.hand[handIdx]) { 
    defCardUsed = enemyOwner.hand[handIdx];
    if (!isCardValidForDefense(defCardUsed, tempTarget) || !validarCartaJogada(defCardUsed, 'DEFESA', enemyOwner)) {
      alert('❌ Esta carta não pode defender este combatente. Use uma carta de DEFESA ou VERSÁTIL válida para o alvo.');
      return; // mantém a carta na mão e o jogador na fase de defesa
    }
    defCardUsed = enemyOwner.hand.splice(handIdx, 1)[0]; if (defCardUsed.name === 'What Big Ears You Have') defCardUsed._b4BigEarsDefValid = true; enemyOwner.discard.push(defCardUsed); addBattleLog(`🛡️ ${tempTarget.obj.name} jogou uma carta de defesa.`, tempTarget.player === 1 ? 'p1' : 'p2'); 
  } else { addBattleLog(`🛡️ ${tempTarget.obj.name} optou por não defender.`, tempTarget.player === 1 ? 'p1' : 'p2'); }
  // No Online, a carta de ataque está mascarada (hidden) no PC do defensor.
  // Resolvemos escolhas privadas do defensor (ex.: Elementary do Sherlock, O Rei da Guerra do Beowulf)
  // aqui no PC do próprio defensor antes de enviar ONLINE_RESOLVE_COMBAT ao atacante!
  if (currentGameMode === 'online' && pendingAttackCard && (pendingAttackCard.hidden || pendingAttackCard.isBonusAttack)) {
    const attackerOwner = (activePlayer === 1) ? fighter1 : fighter2;
    const sendOnlineDefense = () => {
      pendingDefenseCard = defCardUsed || null;
      brmOnlinePendingResolveToken = `${Date.now()}-${++brmOnlineRevealSeq}`;
      interactionState = 'ONLINE_RESOLVE_COMBAT';
      setBannerLog(`⚔️ Defesa enviada! Revelando combate...`, 'sys', true);
      brmOnlineSuppressAutoSync = true;
      try { updateArenaUI(); } finally { brmOnlineSuppressAutoSync = false; }
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        if (typeof window.BRMatchedOnline.pushStateNow === 'function') window.BRMatchedOnline.pushStateNow('defense-selected');
        else window.BRMatchedOnline.scheduleSync('defense-selected');
      }
    };
    if (defCardUsed?.name === 'Elementary' && enemyOwner.id === 'sherlock' && !defCardUsed.brm3ElementaryResolved) {
      brm3ResolveElementaryDefense(defCardUsed, attackerOwner, enemyOwner, sendOnlineDefense);
      return;
    }
    if (defCardUsed?.isManxomeFoe && Array.isArray(enemyOwner.deck) && enemyOwner.deck.length > 0 && !enemyOwner.deck.some(c => c && c.hidden)) {
      defCardUsed._onlineTopDeckCard = Object.assign({}, enemyOwner.deck[enemyOwner.deck.length - 1]);
    }
    sendOnlineDefense();
    return;
  }
  interactionState = 'IDLE'; checkAttackBoostPhase(pendingAttackCard, defCardUsed);
}

function onHumanAttackBoostSelected(handIdx) {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (interactionState !== 'ATTACK_BOOST_SELECT' && interactionState !== 'ARTHUR_PRE_BOOST_SELECT') return;
  let owner = activePlayer === 1 ? fighter1 : fighter2; let boostCard = null;
  const isSecretArthur = interactionState === 'ARTHUR_PRE_BOOST_SELECT';
  if (isSecretArthur && handIdx >= 0 && handIdx === tempAttackCardIdx) {
    playSoundEffect('error.mp3', 200, 'triangle', 0.08);
    setBannerLog('⚔️ Esta já é a carta escolhida para o ataque! Clique em OUTRA carta da mão para reforçar, ou clique em "⏩ Não Reforçar".', 'sys', true);
    return;
  }
  if (handIdx >= 0 && owner.hand[handIdx]) {
    boostCard = owner.hand.splice(handIdx, 1)[0];
    if (isSecretArthur && handIdx < tempAttackCardIdx) tempAttackCardIdx--;
    if (!isSecretArthur) owner.discard.push(boostCard);
    playSoundEffect('boost.mp3', 740, 'triangle', 0.15);
    addBattleLog(isSecretArthur ? `⚡ ${owner.name} escolheu uma carta de reforço virada para baixo.` : `⚡ ${owner.name} descartou [${boostCard.name}] para REFORÇAR o ataque (+${boostCard.boost || 1}).`, activePlayer === 1 ? 'p1' : 'p2');
  } else { playSoundEffect('click.mp3', 320, 'sine', 0.08); addBattleLog(`⏩ ${owner.name} optou por não reforçar.`, activePlayer === 1 ? 'p1' : 'p2'); }
  if (isSecretArthur) { if (boostCard) window.BRMatchedFX?.heroAbility('arthur', owner.pos, 'boost'); pendingArthurBoostCard = boostCard; interactionState = 'IDLE'; updateArenaUI(); processCombatLogic(); } else { interactionState = 'IDLE'; executeCombatCalculation(pendingAttackCard, pendingDefenseCard, boostCard); }
}

// Unmatched: dano zero significa vitoria da defesa, inclusive por empate.
// Carta versatil na defesa recebe efeitos que dizem 'se voce venceu'.
function brmCombatWinner(netDamage) {
  return Number(netDamage) > 0 ? 'attacker' : 'defender';
}

function executeCombatCalculation(card, defCardUsed, boostCardUsed = null) {
  let owner = activePlayer === 1 ? fighter1 : fighter2; let enemyOwner = activePlayer === 1 ? fighter2 : fighter1;
  // Proteção final: nenhuma carta ilegal entra no cálculo de defesa.
  // Exceção oficial Beta 5.0/4.0: Sob o Elmo de Aquiles (HERO) troca o defensor para Pátroclo;
  // Que Orelhas Grandes Você Tem (Chapeuzinho) pode ter sua cesta alterada no meio do combate por reforço/descarte (ex.: Houdini).
  if (defCardUsed && !(defCardUsed.name === "Under Achilles' Helm" && defCardUsed._b5SwappedToPatroclus) && !(defCardUsed.name === 'What Big Ears You Have' && defCardUsed._b4BigEarsDefValid) && !isCardValidForDefense(defCardUsed, tempTarget, true)) {
    console.error('[BRMATCHED] Defesa inválida bloqueada na resolução:', defCardUsed.name, defCardUsed.type);
    defCardUsed = null;
  }
  let atkPower = card.val; let defPower = defCardUsed ? defCardUsed.val : 0; let atkFeinted = defCardUsed && defCardUsed.isFeint; let defFeinted = card && (card.isFeint || (card.name==='Surprise Attack' && owner.id==='invisible')); let boostApplied = 0; let visualLogs = [];
  const atkEffectNotes = []; const defEffectNotes = []; let atkMissReason = ''; let defMissReason = '';
  
  const elementaryHit = !!(defCardUsed?.name === 'Elementary' && enemyOwner.id === 'sherlock' &&
    defCardUsed.brm3ElementaryResolved && Number(defCardUsed.brm3ElementaryPrediction) === Number(card.val));
  if (defCardUsed?.name === 'Elementary' && enemyOwner.id === 'sherlock' && defCardUsed.brm3ElementaryResolved && !elementaryHit) {
    defMissReason = `previsão ${defCardUsed.brm3ElementaryPrediction} ≠ valor impresso ${card.val}`;
  }
  if (defCardUsed?.brm3BiddingActivated) defEffectNotes.push('escolheu a carta de ataque do oponente');
  // Passiva de Sherlock Holmes: cartas de HOLMES e DR. WATSON não podem ter efeitos cancelados.
  // Deve rodar ANTES de Deduce Strategy e demais efeitos DURANTE O COMBATE.
  if (elementaryHit && !(owner.id === 'sherlock' && card.who !== 'ANY')) atkFeinted=true;
  if (owner.id === 'sherlock' && card.who !== 'ANY') {
    if (atkFeinted) defMissReason = 'carta exclusiva de Sherlock/Watson é imune a cancelamento';
    atkFeinted=false;
  }
  if (enemyOwner.id === 'sherlock' && defCardUsed?.who !== 'ANY') {
    if (defFeinted) atkMissReason = 'carta exclusiva de Sherlock/Watson é imune a cancelamento';
    defFeinted=false;
  }
  // Beta 4.0 — Cartas imunes a cancelamento (ex.: A Antiga Herança de Beowulf)
  if (card?.uncancellable) {
    if (atkFeinted) defMissReason = 'efeitos de A Antiga Herança não podem ser cancelados';
    atkFeinted = false;
  }
  if (defCardUsed?.uncancellable) {
    if (defFeinted) atkMissReason = 'efeitos desta carta não podem ser cancelados';
    defFeinted = false;
  }
  // Beta 4.0 — Efeitos INSTANTÂNEOS de Beowulf & Chapeuzinho
  if (defCardUsed?.name === 'The Equal of Grendel' && enemyOwner.id === 'beowulf' && !defFeinted && defCardUsed.brm4EqualGrendelSpent) {
    defEffectNotes.push(`gastou 2 Fúria e causou ${card.val} de dano imediato`);
  }
  if (card?.name === 'The Equal of Grendel' && owner.id === 'beowulf' && !atkFeinted && card.brm4EqualGrendelSpent) {
    atkEffectNotes.push(`gastou 2 Fúria e causou ${defCardUsed?.val || 0} de dano imediato`);
  }
  if (card?.name === 'Epic Poem' && owner.id === 'beowulf' && !atkFeinted) {
    brm4GainRage(owner, 1, 'Poema Épico');
    const rageBonus = brm4GetRage(owner);
    atkPower += rageBonus;
    atkEffectNotes.push(`ganhou 1 Fúria e +${rageBonus} de ataque pela Fúria atual`);
    visualLogs.push(`Poema Épico: +${rageBonus} de ataque (${rageBonus} Fúria)!`);
  }
  if (defCardUsed?.name === 'What Big Ears You Have' && enemyOwner.id === 'littlered') {
    defEffectNotes.push('[⚔️ Lâminas] jogada como carta de Defesa');
  }
  const _brmCardLbl = (c) => (typeof brmCardDisplayName === 'function' ? brmCardDisplayName(c) : (c?.titlePt || c?.name || 'Carta'));
  if (defCardUsed?.isFeint && atkFeinted) defEffectNotes.push(`cancelou efeitos de [${_brmCardLbl(card)}]`);
  if ((card.isFeint || (card.name==='Surprise Attack' && owner.id==='invisible')) && defCardUsed && defFeinted) atkEffectNotes.push(`cancelou efeitos de [${_brmCardLbl(defCardUsed)}]`);
  if (card.isFeint && !defCardUsed) atkMissReason = 'oponente não jogou carta de defesa';
  // Deduce Strategy substitui apenas o valor IMPRESSO da carta contrária
  // (nunca modifica card.val / defCardUsed.val). Por ser carta de HOLMES, é imune a Finta.
  // Regra oficial: efeitos DURANTE O COMBATE do defensor resolvem antes dos do atacante.
  if(defCardUsed?.name==='Deduce Strategy' && enemyOwner.id==='sherlock' && defCardUsed.brm3DeduceChoice && !defFeinted) {
    const prevAtk = atkPower;
    atkPower=Number(card.boost)||0;
    defEffectNotes.push(`alterou ataque de ${prevAtk} para ${atkPower} (REFORÇO)`);
    globalThis.BRMatchedFX?.deduceFX?.(tempAttacker.obj.pos, `DEDUZIDO: ${prevAtk} → ${atkPower}`, 'cyan');
    globalThis.BRMatchedFX?.combatValue?.(tempAttacker.obj.pos, prevAtk, atkPower);
  }
  if (defCardUsed?.name === 'Duality of Man' && enemyOwner.id==='jekyll' && enemyOwner.form!=='HYDE' && !defFeinted) { defPower=6; defEffectNotes.push('como Dr. Jekyll, valor de defesa passou a 6'); }
  if (defCardUsed && defCardUsed.isMomentous && !defFeinted && tempTarget.obj.pos !== tempTarget.obj.startTurnPos) { defPower = 5; defEffectNotes.push('iniciou em outro espaço: defesa passou a 5'); visualLogs.push("Defesa: Momentous Shift! (Base: 5)"); }
  if(card.name==='Deduce Strategy' && owner.id==='sherlock' && card.brm3DeduceChoice && !atkFeinted && defCardUsed) {
    const prevDef = defPower;
    defPower=Number(defCardUsed.boost)||0;
    atkEffectNotes.push(`alterou defesa de ${prevDef} para ${defPower} (REFORÇO)`);
    globalThis.BRMatchedFX?.deduceFX?.(tempTarget.obj.pos, `DEDUZIDO: ${prevDef} → ${defPower}`, 'cyan');
    globalThis.BRMatchedFX?.combatValue?.(tempTarget.obj.pos, prevDef, defPower);
  }
  if (card.name === 'Duality of Man' && owner.id==='jekyll' && owner.form==='HYDE' && !atkFeinted) { atkPower=6; atkEffectNotes.push('como Sr. Hyde, valor de ataque passou a 6'); }
  if (card.name === 'Emerge From Mist' && owner.id==='invisible' && (owner.fogNodes||[]).includes(tempAttacker.obj.startTurnPos) && !atkFeinted) { atkPower=5; atkEffectNotes.push('iniciou na névoa: ataque passou a 5'); }
  if (card.name === 'Feeding Frenzy' && owner.id==='dracula' && !atkFeinted) {
    const sistersInZone = (owner.sidekicks||[]).filter(sk=>sk.hp>0 && shareZone(sk.pos,tempTarget.obj.pos)).length;
    atkPower += sistersInZone;
    if (sistersInZone > 0) atkEffectNotes.push(`+${sistersInZone} por Irmã(s) na zona`);
    else atkMissReason = 'nenhuma Irmã na zona do alvo';
  }
  if (card.name === 'Forever Hyde' && owner.id==='jekyll' && !atkFeinted) {
    const hydeBonus = 2*(card.brm3DiscardBonus||0);
    atkPower += hydeBonus;
    if (hydeBonus > 0) { atkEffectNotes.push(`+${hydeBonus} de ataque por cartas descartadas`); globalThis.BRMatchedFX?.reinforce?.(tempAttacker.obj.pos, hydeBonus); globalThis.BRMatchedFX?.heroAbility?.('jekyll', tempAttacker.obj.pos, 'forever_hyde'); }
    else atkMissReason = 'nenhuma carta de Dr. Jekyll descartada';
  }
  if (card.name === 'Beastform' && owner.id==='dracula' && !atkFeinted) {
    const beastBonus = (card.brm3DiscardBonus||0);
    atkPower += beastBonus;
    if (beastBonus > 0) { atkEffectNotes.push(`+${beastBonus} de ataque por cartas descartadas`); globalThis.BRMatchedFX?.reinforce?.(tempAttacker.obj.pos, beastBonus); globalThis.BRMatchedFX?.heroAbility?.('dracula', tempAttacker.obj.pos, 'beastform'); }
    else atkMissReason = 'nenhuma carta descartada';
  }
  if (defCardUsed?.name === 'Look Into My Eyes' && !defFeinted) {
    const eyeBonus = Number(card.boost)||0;
    defPower += eyeBonus;
    if (eyeBonus > 0) defEffectNotes.push(`+${eyeBonus} do valor de REFORÇO do ataque`);
    else defMissReason = 'carta de ataque possui REFORÇO 0';
  }
  // Impossible to See é aplicado depois de todos os modificadores de valor.
  if (defCardUsed && enemyOwner.id === 'invisible' && (enemyOwner.fogNodes||[]).includes(tempTarget.obj.pos)) defPower += 1;
  if (card.isMomentous && !atkFeinted && tempAttacker.obj.pos !== tempAttacker.obj.startTurnPos) { atkPower = 5; atkEffectNotes.push('iniciou em outro espaço: ataque passou a 5'); visualLogs.push("Ataque: Momentous Shift! (Base: 5)"); }
  if (card.isManxomeFoe && !atkFeinted && owner.deck.length > 0) { let topDiscard = owner.deck.pop(); owner.discard.push(topDiscard); let foeBoost = topDiscard.boost || 1; atkPower += foeBoost; atkEffectNotes.push(`descartou [${topDiscard.name}] (+${foeBoost})`); visualLogs.push(`Ataque: Manxome Foe! Descartou [${topDiscard.name}] (+${foeBoost} Boost)`); }
  if (defCardUsed && defCardUsed.isManxomeFoe && !defFeinted && enemyOwner.deck.length > 0) {
    const isOnlineMaskedDefDeck = currentGameMode === 'online' && enemyOwner.deck.some(c => c && c.hidden);
    let topDiscardDef = null;
    if (isOnlineMaskedDefDeck && defCardUsed._onlineTopDeckCard) {
      topDiscardDef = Object.assign({}, defCardUsed._onlineTopDeckCard);
      delete topDiscardDef.hidden;
      enemyOwner.deck.pop();
      enemyOwner.discard.push(topDiscardDef);
      brmOnlineQueueOpponentOp({ type: 'discardTopDeck', cardName: topDiscardDef.name });
    } else if (isOnlineMaskedDefDeck) {
      enemyOwner.deck.pop();
      brmOnlineQueueOpponentOp({ type: 'discardTopDeck' });
      topDiscardDef = { name: 'Carta do topo', titlePt: 'Carta do topo', boost: 2 };
    } else {
      topDiscardDef = enemyOwner.deck.pop();
      enemyOwner.discard.push(topDiscardDef);
    }
    let foeBoostDef = topDiscardDef.boost || 1;
    defPower += foeBoostDef;
    const topLabel = topDiscardDef.titlePt || topDiscardDef.name;
    defEffectNotes.push(`descartou [${topLabel}] (+${foeBoostDef})`);
    visualLogs.push(`Defesa: Manxome Foe! Descartou [${topLabel}] (+${foeBoostDef} Boost)`);
  }
  if (card.bonusVsHero && !atkFeinted && tempTarget.isHero) { atkPower = 5; atkEffectNotes.push('alvo é herói: ataque passou a 5'); visualLogs.push("Ataque: Claws That Catch! (Base: 5)"); }
  if (aliceSizeCombatBonus(owner, tempAttacker, 'attack')) { atkPower += 2; visualLogs.push("Ataque: +2 (Alice GIGANTE)"); }
  if (defCardUsed && aliceSizeCombatBonus(enemyOwner, tempTarget, 'defense')) { defPower += 1; visualLogs.push("Defesa: +1 (Alice PEQUENA)"); }
  // Robin Hood / Drácula: Emboscada acontece DURANTE o combate, antes do dano.
  if (card.isRobinAmbush && !atkFeinted && enemyOwner.hand.length) {
    let discarded = null;
    if (card._onlineRandomDiscardResolved && card._onlineRandomDiscardResolved.card) {
      const resolved = card._onlineRandomDiscardResolved;
      delete card._onlineRandomDiscardResolved;
      discarded = Object.assign({}, resolved.card);
      delete discarded.hidden;
      if (enemyOwner.hand[resolved.index]) enemyOwner.hand.splice(resolved.index, 1);
      else if (enemyOwner.hand.length) enemyOwner.hand.pop();
      enemyOwner.discard.push(discarded);
      brmOnlineQueueOpponentOp({ type: 'discardIndex', index: resolved.index, alreadyInDiscard: true, cardName: discarded.name });
    } else {
      discarded = brmDiscardRandomFromVictim(enemyOwner);
    }
    const bonus = Number(discarded?.boost) || 0; atkPower += bonus;
    const discLabel = discarded?.titlePt || discarded?.name || 'carta';
    atkEffectNotes.push(`descartou [${discLabel}] (+${bonus})`);
    visualLogs.push(`Emboscada: [${discLabel}] descartada aleatoriamente (+${bonus} REFORÇO).`);
  }
  // Beta 4.0 — Beowulf & Chapeuzinho (DURANTE O COMBATE — defensor antes do atacante)
  if (defCardUsed?.name === 'The War-King' && enemyOwner.id === 'beowulf' && !defFeinted && (defCardUsed.brm4WarKingSpent || 0) > 0) {
    const wkBonus = defCardUsed.brm4WarKingSpent * 2;
    defPower += wkBonus;
    defEffectNotes.push(`gastou ${defCardUsed.brm4WarKingSpent} Fúria (+${wkBonus} defesa)`);
    visualLogs.push(`Defesa: O Rei da Guerra (+${wkBonus} por Fúria)!`);
  }
  if (defCardUsed?.name === 'Stones in the Belly' && enemyOwner.id === 'littlered' && !defFeinted) {
    if (brm4BasketMatches(enemyOwner, 'laminas', defCardUsed)) {
      if (owner.hand.length > 0) {
        const idxS = Math.floor(Math.random() * owner.hand.length);
        const discS = owner.hand.splice(idxS, 1)[0]; owner.discard.push(discS);
        const bVal = Number(discS.boost) || 0; defPower += bVal;
        window.BRMatchedFX?.forcedDiscard?.(owner, fighter1, fighter2);
        globalThis.BRMatchedFX?.basketFX?.(enemyOwner.pos, 'laminas');
        defEffectNotes.push(`[⚔️ Lâminas] ${owner.name} descartou [${discS.titlePt || discS.name}] (+${bVal})`);
        visualLogs.push(`Defesa: Pedras no Estômago (+${bVal} REFORÇO)!`);
      } else {
        defMissReason = 'oponente sem cartas na mão';
      }
    } else {
      defMissReason = 'cesta não possui [Lâminas]';
    }
  }
  if (card?.name === 'The War-King' && owner.id === 'beowulf' && !atkFeinted && (card.brm4WarKingSpent || 0) > 0) {
    const wkBonus = card.brm4WarKingSpent * 2;
    atkPower += wkBonus;
    atkEffectNotes.push(`gastou ${card.brm4WarKingSpent} Fúria (+${wkBonus} ataque)`);
    visualLogs.push(`Ataque: O Rei da Guerra (+${wkBonus} por Fúria)!`);
  }
  if (card?.name === 'The Ancient Heirloom' && owner.id === 'beowulf') {
    if (card.brm4HeirloomSet5) {
      atkPower = 5;
      atkEffectNotes.push('gastou 2 Fúria: valor passou a 5');
      visualLogs.push('A Antiga Herança: valor passou a 5!');
    }
    if (card.brm4HeirloomBoostCard) {
      const hBoost = Number(card.brm4HeirloomBoostCard.boost) || 0;
      atkPower += hBoost;
      boostApplied += hBoost;
      atkEffectNotes.push(`gastou 1 Fúria para reforçar com [${card.brm4HeirloomBoostCard.titlePt || card.brm4HeirloomBoostCard.name}] (+${hBoost})`);
      visualLogs.push(`A Antiga Herança: Reforço +${hBoost}!`);
    }
  }
  if (card?.name === 'Long Have I Sought You' && owner.id === 'littlered' && !atkFeinted) {
    if (calcDistance(tempAttacker.obj.pos, tempTarget.obj.pos) === 1) {
      atkPower = 6;
      atkEffectNotes.push('Caçador adjacente: ataque passou a 6');
      visualLogs.push('Há Muito Procurei Você: Caçador adjacente (Valor 6)!');
    } else {
      atkMissReason = 'Caçador não está adjacente ao alvo';
    }
  }
  if (card?.name === 'Stones in the Belly' && owner.id === 'littlered' && !atkFeinted) {
    if (brm4BasketMatches(owner, 'laminas', card)) {
      if (enemyOwner.hand.length > 0) {
        let discS = null;
        if (card._onlineRandomDiscardResolved && card._onlineRandomDiscardResolved.card) {
          const resolved = card._onlineRandomDiscardResolved;
          delete card._onlineRandomDiscardResolved;
          discS = Object.assign({}, resolved.card);
          delete discS.hidden;
          if (enemyOwner.hand[resolved.index]) enemyOwner.hand.splice(resolved.index, 1);
          else if (enemyOwner.hand.length) enemyOwner.hand.pop();
          enemyOwner.discard.push(discS);
          brmOnlineQueueOpponentOp({ type: 'discardIndex', index: resolved.index, alreadyInDiscard: true, cardName: discS.name });
        } else {
          discS = brmDiscardRandomFromVictim(enemyOwner);
        }
        const bVal = Number(discS?.boost) || 0; atkPower += bVal;
        window.BRMatchedFX?.forcedDiscard?.(enemyOwner, fighter1, fighter2);
        globalThis.BRMatchedFX?.basketFX?.(owner.pos, 'laminas');
        const discLabel = discS?.titlePt || discS?.name || 'carta';
        atkEffectNotes.push(`[⚔️ Lâminas] ${enemyOwner.name} descartou [${discLabel}] (+${bVal})`);
        visualLogs.push(`Ataque: Pedras no Estômago: [${discLabel}] (+${bVal} REFORÇO)!`);
      } else {
        atkMissReason = 'oponente sem cartas na mão';
      }
    } else {
      atkMissReason = 'cesta não possui [Lâminas]';
    }
  }
  // Assalto na Estrada cancela os efeitos do defensor (exceto cartas imunes de Sherlock) e IGNORA sua defesa.
  if (card.isRobinRobbery && !atkFeinted) {
    if (!defCardUsed?.uncancellable && !(enemyOwner.id === 'sherlock' && defCardUsed?.who !== 'ANY')) defFeinted = true;
    defPower = 0;
    atkEffectNotes.push('ignorou defesa e cancelou efeitos do defensor');
    visualLogs.push('Assalto na Estrada: defesa ignorada e efeitos canceláveis anulados.');
  }
  if (card.isVoyage && owner.id === 'sinbad' && !atkFeinted) { window.BRMatchedFX?.heroAbility('sinbad', tempAttacker.obj.pos, 'voyage'); let vBonus = countVoyages(owner) - 1; atkPower += vBonus; if(vBonus > 0) { atkEffectNotes.push(`+${vBonus} por Viagens no descarte`); visualLogs.push(`Ataque: +${vBonus} (Viagens)`); } }

  // Bônus independentes: Arthur antes da defesa; carta Noble/Second Shot durante.
  const preArthurBoost = pendingArthurBoostCard;
  if (preArthurBoost && !owner.discard.some(c => c === preArthurBoost)) owner.discard.push(preArthurBoost);
  const combatBoosts = [preArthurBoost, boostCardUsed].filter(Boolean);
  if (card.canBoostAtk && !atkFeinted) {
    if (boostCardUsed) atkEffectNotes.push(`reforçado com [${boostCardUsed.name}] (+${Number(boostCardUsed.boost)||0})`);
    else atkMissReason = 'jogador optou por não reforçar';
  }
  for (const used of combatBoosts) {
    if (atkFeinted) visualLogs.push(`Reforço [${used.name}] ANULADO por Feint!`);
    else { const amount = Number(used.boost)||0; boostApplied += amount; atkPower += amount; visualLogs.push(`Ataque: +${amount} (Reforço: ${used.name})`); }
  }
  // A carta anula o VALOR oponente, inclusive reforços e modificadores futuros.
  // Os outros efeitos da carta adversária permanecem ativos.
  if (defCardUsed?.name==='Impossible to See' && enemyOwner.id==='invisible' && !defFeinted) {
    if (atkPower > 0) globalThis.BRMatchedFX?.combatValue?.(tempAttacker.obj.pos, atkPower, 0);
    globalThis.BRMatchedFX?.heroAbility?.('invisible', tempTarget.obj.pos, 'impossible');
    defEffectNotes.push(`zerou valor de ataque (${atkPower} → 0)`);
    atkPower=0;
  }
  if (card.name==='Impossible to See' && owner.id==='invisible' && !atkFeinted) {
    if (defPower > 0) globalThis.BRMatchedFX?.combatValue?.(tempTarget.obj.pos, defPower, 0);
    globalThis.BRMatchedFX?.heroAbility?.('invisible', tempAttacker.obj.pos, 'impossible');
    atkEffectNotes.push(`zerou valor de defesa (${defPower} → 0)`);
    defPower=0;
  }
  if (elementaryHit && !defFeinted) {
    atkPower = 0;
    defEffectNotes.push(`previsão correta (${defCardUsed.brm3ElementaryPrediction}): anulou ataque e efeitos`);
    globalThis.BRMatchedFX?.deduceFX?.(tempTarget.obj.pos, `ELEMENTAR! (${defCardUsed.brm3ElementaryPrediction})`, 'gold');
    globalThis.BRMatchedFX?.cancel?.(tempAttacker.obj.pos, 'Ataque anulado por Elementar!');
    visualLogs.push(`Elementary: previsão correta (${defCardUsed.brm3ElementaryPrediction}); valor de ataque ignorado e efeitos canceláveis anulados.`);
  }
  // Beta 4.0 — Chapeuzinho Vermelho: Que Olhos Grandes Você Tem ([🌸 FLOR] ignora o valor da carta oponente)
  if (defCardUsed?.name === 'What Big Eyes You Have' && enemyOwner.id === 'littlered' && !defFeinted && typeof brm4BasketMatches === 'function' && brm4BasketMatches(enemyOwner, 'flor', defCardUsed)) {
    if (atkPower > 0) globalThis.BRMatchedFX?.combatValue?.(tempAttacker.obj.pos, atkPower, 0);
    globalThis.BRMatchedFX?.basketFX?.(enemyOwner.pos, 'flor');
    defEffectNotes.push(`[🌸 Flor] ignorou o valor de ataque (${atkPower} → 0)`);
    visualLogs.push('Que Olhos Grandes Você Tem [🌸 Flor]: valor do ataque ignorado!');
    atkPower = 0;
  }
  if (card?.name === 'What Big Eyes You Have' && owner.id === 'littlered' && !atkFeinted && defCardUsed && typeof brm4BasketMatches === 'function' && brm4BasketMatches(owner, 'flor', card)) {
    if (defPower > 0) globalThis.BRMatchedFX?.combatValue?.(tempTarget.obj.pos, defPower, 0);
    globalThis.BRMatchedFX?.basketFX?.(owner.pos, 'flor');
    atkEffectNotes.push(`[🌸 Flor] ignorou o valor de defesa (${defPower} → 0)`);
    visualLogs.push('Que Olhos Grandes Você Tem [🌸 Flor]: valor da defesa ignorado!');
    defPower = 0;
  }
  if (typeof brm4CleanCardFlags === 'function') {
    brm4CleanCardFlags(card);
    brm4CleanCardFlags(defCardUsed);
  }
  let b5ReflectDamageToAttacker = false;
  if (typeof brm5ApplyCombatCalculation === 'function') {
    const b5Ctx = { owner, enemyOwner, card, defCardUsed, atkFeinted, defFeinted, atkPower, defPower, visualLogs, atkEffectNotes, defEffectNotes, b5ReflectDamageToAttacker: false };
    brm5ApplyCombatCalculation(b5Ctx);
    atkPower = b5Ctx.atkPower;
    defPower = b5Ctx.defPower;
    b5ReflectDamageToAttacker = !!b5Ctx.b5ReflectDamageToAttacker;
  }
  if (typeof brm6ApplyCombatCalculation === 'function') {
    const b6Ctx = { owner, enemyOwner, card, defCardUsed, atkFeinted, defFeinted, atkPower, defPower, visualLogs, atkEffectNotes, defEffectNotes };
    brm6ApplyCombatCalculation(b6Ctx);
    atkPower = b6Ctx.atkPower;
    defPower = b6Ctx.defPower;
  }
  if (typeof brm5CleanCardFlags === 'function') {
    brm5CleanCardFlags(card);
    brm5CleanCardFlags(defCardUsed);
  }
  if (typeof brm6CleanCardFlags === 'function') {
    brm6CleanCardFlags(card);
    brm6CleanCardFlags(defCardUsed);
  }
  let netDamage = Math.max(0, atkPower - defPower);
  if (defCardUsed && (defCardUsed.isBewildermentNew || defCardUsed.isBewilderment) && !defFeinted) { netDamage = 0; defEffectNotes.push('dano de combate anulado'); visualLogs.push("Defesa: Ilusão! (Dano anulado)"); }

  const combatWinner = brmCombatWinner(b5ReflectDamageToAttacker ? 0 : netDamage);
  let state = { owner, enemyOwner, card, defCardUsed, atkFeinted, defFeinted, atkPower, defPower, netDamage, b5ReflectDamageToAttacker, attackerWonCombat: combatWinner === 'attacker', defenderWonCombat: combatWinner === 'defender', tempAttacker, tempTarget, boostApplied, visualLogs, atkEffectNotes, defEffectNotes, atkMissReason, defMissReason };
  if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online') {
    brmOnlineLastCombatReveal = {
      id: ++brmOnlineRevealSeq + Date.now(),
      actorSeat: onlineMySeat || activePlayer,
      atkPlayer: tempAttacker?.player || activePlayer,
      atkName: tempAttacker?.obj?.name || owner.name,
      atkIsHero: tempAttacker?.isHero !== false,
      atkCardBack: owner.cardBack || '',
      atkCardImg: card?.img || '',
      atkCardVal: Number(card?.val) || 0,
      atkPower,
      atkFeinted: !!atkFeinted,
      defPlayer: tempTarget?.player || (activePlayer === 1 ? 2 : 1),
      defName: tempTarget?.obj?.name || enemyOwner.name,
      defIsHero: tempTarget?.isHero !== false,
      defCardBack: enemyOwner.cardBack || '',
      defCardImg: defCardUsed?.img || '',
      defCardVal: defCardUsed ? (Number(defCardUsed.val) || 0) : 0,
      hasDefCard: !!defCardUsed,
      defPower,
      defFeinted: !!defFeinted,
      netDamage,
      defenderWonCombat: !!state.defenderWonCombat,
      visualLogs: [...visualLogs],
    };
    brmOnlineLastSeenRevealId = brmOnlineLastCombatReveal.id;
  }
  brmOnlineCombatAnimating = true;
  interactionState = 'IDLE';
  pendingAttackCard = null; pendingDefenseCard = null; pendingArthurBoostCard = null;
  if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.() && typeof window.BRMatchedOnline.pushStateNow === 'function') {
    // Envia a revelação imediatamente ao iniciar o combate para ambos verem as cartas virarem ao mesmo tempo!
    window.BRMatchedOnline.pushStateNow('combat-reveal');
  }
  updateArenaUI(); playCombatReveal(state);
}

function playCombatReveal(state) {
  brmHidePreCombatReveal();
  if (state?.card) delete state.card._brmPreChoiceRevealed;
  brmOnlineCombatAnimating = true;
  const overlay = document.getElementById('combat-reveal-overlay'); overlay.style.display = 'flex';
  brmRenderRevealFighterName(document.getElementById('rev-atk-name'), state.tempAttacker);
  brmRenderRevealFighterName(document.getElementById('rev-def-name'), state.tempTarget);
  const atkBox = document.getElementById('rev-atk-box'); atkBox.classList.remove('flipped'); document.getElementById('rev-atk-back').style.backgroundImage = formatCardUrl(state.owner.cardBack); document.getElementById('rev-atk-front').style.backgroundImage = formatCardUrl(state.card.img); document.getElementById('rev-atk-cross').style.opacity = 0;
  let atkPowBadge = document.getElementById('rev-atk-pow'); atkPowBadge.style.opacity = 0; atkPowBadge.innerText = state.card.val; atkPowBadge.style.transform = "scale(1)";
  let defWrapper = document.getElementById('rev-def-wrapper'), defBox = document.getElementById('rev-def-box'), defCross = document.getElementById('rev-def-cross'), defPowBadge = document.getElementById('rev-def-pow');
  defBox.classList.remove('flipped'); defCross.style.opacity = 0; defPowBadge.style.opacity = 0; defPowBadge.style.transform = "scale(1)";

  if (state.defCardUsed) { defWrapper.style.opacity = 1; document.getElementById('rev-def-back').style.backgroundImage = formatCardUrl(state.enemyOwner.cardBack); document.getElementById('rev-def-front').style.backgroundImage = formatCardUrl(state.defCardUsed.img); defPowBadge.innerText = state.defCardUsed.val; } else { defWrapper.style.opacity = 0.4; document.getElementById('rev-def-back').style.backgroundImage = 'none'; document.getElementById('rev-def-front').style.backgroundImage = 'none'; defPowBadge.innerText = "0"; }
  const logText = document.getElementById('rev-log-text'); logText.innerText = `${brmCombatantBannerLabel(state.tempAttacker)} atacou ${state.tempTarget.obj.name}!`; logText.style.color = state.tempAttacker?.isHero === false ? "#7dd3fc" : "#e2e8f0";

  window.BRMatchedAdvancedFX?.phase('Revelação de cartas');
  if (state.card?.name && (state.card.val >= 5 || /Excalibur|Gaze of Stone|Second Shot|Manxome Foe|Beastform|Forever Hyde|Pure Evil|Duality of Man|Elementary|Deduce Strategy|Surprise Attack|Impossible to See|Assalto na Estrada|Maior que a Vida|Olho de Caçador|Selvageria/i.test(state.card.name))) window.BRMatchedPolishFX?.cardSpecial(state.card.titlePt || state.card.name, state.owner?.id);
  // Ritmo legível (~2s por etapa) para ambos os jogadores acompanharem as cartas e efeitos com clareza.
  const onlinePacing = (currentGameMode === 'online');
  let delay = 400;
  trackTimeout(() => { window.BRMatchedAdvancedFX?.cardReveal(); window.BRMatchedFX?.combatStart(state); playSoundEffect('card_flip.mp3', 600, 'triangle', 0.2); brmFlipCombatCardsTogether(atkBox, defBox, !!state.defCardUsed); }, delay);
  delay += onlinePacing ? 1400 : 800;
  trackTimeout(() => { atkPowBadge.style.opacity = 1; if(state.defCardUsed) defPowBadge.style.opacity = 1; }, delay);
  delay += onlinePacing ? 1500 : 800;

  if (state.atkFeinted || state.defFeinted) {
    trackTimeout(() => { playSoundEffect('feint.mp3', 150, 'sawtooth', 0.3); logText.style.color = "var(--accent-red)";
      if (state.atkFeinted) { logText.innerText = "⚠️ O ATAQUE FOI FINTADO!"; document.getElementById('rev-atk-cross').style.opacity = 1; window.BRMatchedFX?.cancel?.(state.tempAttacker?.obj?.pos, 'Ataque anulado por Feint'); }
      if (state.defFeinted) { logText.innerText = "⚠️ A DEFESA FOI FINTADA!"; defCross.style.opacity = 1; window.BRMatchedFX?.cancel?.(state.tempTarget?.obj?.pos, 'Defesa anulada por Feint'); }
    }, delay); delay += onlinePacing ? 2000 : 1200;
  }
  state.visualLogs.forEach(log => {
    trackTimeout(() => { const prevAtk = Number(atkPowBadge.innerText)||0, prevDef = Number(defPowBadge.innerText)||0; window.BRMatchedFX?.power(state); if (state.boostApplied) window.BRMatchedFX?.reinforce?.(state.tempAttacker?.obj?.pos, state.boostApplied); playSoundEffect('power_up.mp3', 700, 'sine', 0.1); logText.style.color = "var(--accent-gold)"; logText.innerText = log;
      atkPowBadge.innerText = state.atkPower; defPowBadge.innerText = state.defPower; window.BRMatchedFX?.combatValue?.(state.tempAttacker?.obj?.pos, prevAtk, state.atkPower); if (state.defCardUsed) window.BRMatchedFX?.combatValue?.(state.tempTarget?.obj?.pos, prevDef, state.defPower); atkPowBadge.style.transform = "scale(1.3)"; defPowBadge.style.transform = "scale(1.3)"; setTimeout(() => { atkPowBadge.style.transform = "scale(1)"; defPowBadge.style.transform = "scale(1)"; }, 300);
    }, delay); delay += onlinePacing ? 2000 : 1200;
  });

  trackTimeout(() => { if (state.defenderWonCombat) { playSoundEffect('block.mp3', 250, 'sawtooth', 0.4); logText.style.color = "var(--accent-cyan)"; logText.innerText = `🛡️ DEFESA SUCESSO! Dano anulado.`; } else { if(!window.BRMatchedAudio?.playAttack?.(state.tempAttacker,state.owner)) playSoundEffect('sword_hit.mp3', 180, 'square', 0.4); logText.style.color = "var(--accent-red)"; logText.innerText = `💥 SUCESSO! Causou ${state.netDamage} de dano!`; } }, delay);
  delay += onlinePacing ? 2300 : 1700; trackTimeout(() => { overlay.style.display = 'none'; brmOnlineCombatAnimating = false; finalizeCombatPhaseTwo(state); }, delay);
}

// Desengajar: selecionar no próprio mapa, sem lista de casas.
function brmBigfootValidZoneNodes(unit) {
  if (!unit || unit.hp <= 0 || !BOARD_NODES[unit.pos]) return [];
  return BOARD_NODES.filter(node => node && Number.isInteger(node.id) &&
    !isNodeOccupied(node.id) && shareZone(unit.pos, node.id)).map(node => node.id);
}
function brmBigfootSelectZoneSpace(unit, ownerPlayer, label, done) {
  if (!unit || unit.hp <= 0 || !BOARD_NODES[unit.pos]) { done(); return; }
  const enemies = getAllMyFighters(ownerPlayer === 1 ? 2 : 1).filter(e => e.obj?.hp > 0 && e.obj.pos >= 0);
  const owner = ownerPlayer === 1 ? fighter1 : fighter2;
  const isHero = unit === owner;
  const wantsSafeZone = isHero && (actionsLeft <= 0 || unit.hp <= Math.ceil((unit.maxHp || 16) / 2));
  const scorePos = (pos) => {
    const dists = enemies.map(e => calcDistance(pos, e.obj.pos));
    const nearest = dists.length ? Math.min(...dists) : 4;
    const sharedWithEnemy = enemies.some(e => shareZone(pos, e.obj.pos));
    const threats = enemies.filter(e => calcDistance(pos, e.obj.pos) === 1 || (getCombatantRange(e) > 1 && shareZone(pos, e.obj.pos))).length;
    let s = nearest * 6 - threats * 16;
    if (wantsSafeZone && !sharedWithEnemy) s += 34; // prepara a passiva de compra no fim do turno
    if (!wantsSafeZone && nearest === 1) s += 10;
    return s;
  };
  const options = brmBigfootValidZoneNodes(unit).map(id => ({label:`Casa #${id + 1}`,pos:id,score:scorePos(id)}));
  options.push({label:'Permanecer no lugar',pos:unit.pos,score:scorePos(unit.pos) - 1});
  const human = currentGameMode === 'multi' || currentGameMode === 'online' || ownerPlayer === 1;
  if (!human) {
    const selected = options.reduce((a, b) => (b.score || 0) > (a.score || 0) ? b : a);
    if (selected.pos !== unit.pos && brmBigfootValidZoneNodes(unit).includes(selected.pos)) {
      const from = unit.pos;
      unit.pos = selected.pos;
      window.BRMatchedFX?.moveUnit(unit, from, selected.pos, 'teleport');
    }
    done();
    return;
  }
  pendingBigfootZoneSelection = {unit, ownerPlayer, label, done};
  interactionState = 'BIGFOOT_ZONE_SELECT';
  setBannerLog(`🌲 ${label}: clique numa casa VERDE para posicionar ${unit.name}. Clique no próprio lutador para PERMANECER.`, 'sys', true);
  updateArenaUI();
}
function brmBigfootCompleteHorns() {
  const pending=pendingJackalopeHorns;
  pendingJackalopeHorns=null;
  if (!pending || pending.unit.hp<=0 || pending.unit.pos<0) return false;
  const options=[...getAllMyFighters(1),...getAllMyFighters(2)]
    .filter(f=>f.obj.hp>0&&f.obj.pos>=0&&f.obj!==pending.unit&&calcDistance(f.obj.pos,pending.unit.pos)===1)
    .map(f=>({label:`${f.obj.name} (${f.obj.hp} PV)`,target:f.obj,score:f.player===pending.player?-10:20}));
  if (!options.length) { addBattleLog('🐇 Chifres de Jackalope: nenhum lutador adjacente.','sys'); return false; }
  v59Choose(options,pending.player,'Chifres de Jackalope: escolha quem recebe 2 de dano',choice=>{
    if (choice?.target) v59ApplyDamage(choice.target,2,'Chifres de Jackalope');
    if (!checkGameWinner()) processNextPostCombatMove();
  });
  return true;
}
function brmAiChoosePostCombatDest(next, validMoves) {
  const controller = next.controllerPlayer || next.unit.player;
  const mover = next.unit;
  const aiOwner = controller === 1 ? fighter1 : fighter2;
  const oppOwner = controller === 1 ? fighter2 : fighter1;
  const aiUnits = getAllMyFighters(controller).filter(f => f.obj?.hp > 0 && f.obj.pos >= 0);
  const enemyUnits = getAllMyFighters(controller === 1 ? 2 : 1).filter(f => f.obj?.hp > 0 && f.obj.pos >= 0);

  // Chifres de Jackalope: posicionar exatamente adjacente ao melhor alvo para causar 2 de dano!
  if (pendingJackalopeHorns && pendingJackalopeHorns.unit === mover.obj) {
    const opp = brmAiJackalopeHornsOpportunity(mover.obj, enemyUnits, controller);
    if (opp && validMoves.includes(opp.dest)) return opp.dest;
  }

  const isMovingEnemy = mover.player !== controller;
  let bestDest = mover.obj.pos;
  let bestScore = -Infinity;

  if (isMovingEnemy) {
    // A IA está movendo um adversário (Escaramuça, Leap Away, Command the Storms).
    const enemyRange = getCombatantRange(mover);
    const aiRange = getCombatantRange({ obj: aiOwner, isHero: true, owner: aiOwner });
    for (const dest of validMoves) {
      const distToAiHero = calcDistance(dest, aiOwner.pos);
      let score = 0;
      if (enemyRange === 1) {
        // Afastar combatente corpo a corpo do herói da IA (ou empurrar para longe de aliados frágeis)
        score += distToAiHero * 14;
        if (distToAiHero === 1) score -= 35;
      } else {
        // Inimigo à distância: tirá-lo da zona do herói da IA quando possível
        if (!shareZone(dest, aiOwner.pos)) score += 32;
        score += (aiRange === 1 && actionsLeft > 0) ? -distToAiHero * 6 : distToAiHero * 6;
      }
      if (aiOwner.id === 'bigfoot' && !shareZone(dest, aiOwner.pos)) score += 16;
      if (aiOwner.id === 'medusa' && shareZone(dest, aiOwner.pos) && distToAiHero > 1) score += 14;
      if (score > bestScore || (score === bestScore && dest === mover.obj.pos)) { bestScore = score; bestDest = dest; }
    }
    return bestDest;
  }

  // A IA está movendo um dos próprios combatentes (habilidade Robin Hood, Boato, Dash, etc.).
  const moverRange = getCombatantRange(mover);
  const canFollowUpAttack = (activePlayer === controller && actionsLeft > 0) && aiOwner.hand.some(c =>
    c && (c.type === 'ATAQUE' || c.type === 'VERSATIL') &&
    (c.who === 'ANY' || (mover.isHero && c.who === 'HERO') || (!mover.isHero && c.who === 'SIDEKICK'))
  );
  const lowHp = mover.obj.hp <= (mover.isHero ? Math.ceil((mover.obj.maxHp || 13) / 2) : 2);

  for (const dest of validMoves) {
    const dists = enemyUnits.map(e => calcDistance(dest, e.obj.pos));
    const nearest = dists.length ? Math.min(...dists) : 4;
    const distToOppHero = oppOwner?.pos >= 0 ? calcDistance(dest, oppOwner.pos) : nearest;
    const threats = enemyUnits.filter(e =>
      calcDistance(dest, e.obj.pos) === 1 || (getCombatantRange(e) > 1 && shareZone(dest, e.obj.pos))
    );
    const meleeThreats = enemyUnits.filter(e => getCombatantRange(e) === 1 && calcDistance(dest, e.obj.pos) === 1);
    const canHitFromDest = enemyUnits.some(e =>
      calcDistance(dest, e.obj.pos) === 1 || (moverRange > 1 && shareZone(dest, e.obj.pos))
    );
    const sharedWithAnyEnemy = enemyUnits.some(e => shareZone(dest, e.obj.pos));
    let score = 0;

    if (moverRange > 1) {
      // Arqueiro (Robin Hood, Medusa, Merlin): manter distância de corpo a corpo e controlar zona.
      score += Math.min(nearest, 4) * 10 - threats.length * 18 - meleeThreats.length * 24;
      if (canFollowUpAttack && canHitFromDest && nearest > 1) score += 32;
      if (!canFollowUpAttack && threats.length === 0) score += 24;
      if (aiOwner.id === 'medusa' && mover.isHero && sharedWithAnyEnemy && nearest > 1) score += 18;
    } else if (!mover.isHero && mover.obj.hp <= 1) {
      // Ajudante de 1 PV (Fora da Lei / Harpia): sair de ameaça imediata após atacar (kiting).
      score -= threats.length * 26;
      if (canFollowUpAttack && canHitFromDest) score += 18;
      else score += Math.min(nearest, 3) * 8;
    } else {
      // Lutador corpo a corpo (Arthur, Alice, Sinbad, Pé Grande, Jackalope, Coelho, Marujo)
      if (aiOwner.id === 'bigfoot' && mover.isHero && !canFollowUpAttack) {
        score += (!sharedWithAnyEnemy ? 42 : -10) + Math.min(nearest, 4) * 8 - threats.length * 16;
      } else if (lowHp || !canFollowUpAttack) {
        score += Math.min(nearest, 4) * 9 - threats.length * 18;
        if (oppOwner?.id === 'medusa' && !sharedWithAnyEnemy) score += 12;
      } else {
        score += (canHitFromDest ? 34 : -distToOppHero * 6) - Math.max(0, threats.length - 1) * 16;
      }
    }
    if (score > bestScore || (score === bestScore && dest === mover.obj.pos)) { bestScore = score; bestDest = dest; }
  }
  return bestDest;
}

function processNextPostCombatMove() {
  if (postCombatQueue.length === 0 || checkGameWinner()) {
      if (!isGameOver && pendingJackalopeHorns && brmBigfootCompleteHorns()) return;
      if (!isGameOver && pendingWingedFrenzyRevive && startWingedFrenzyReviveChoice()) return;
      if (!isGameOver && typeof brm5TryLaunchBonusAttack === 'function' && brm5TryLaunchBonusAttack()) return;
      interactionState = 'IDLE'; updateArenaUI();
      if (!checkGameWinner()) { if (actionsLeft <= 0) checkHandLimitBeforeEndTurn(); else if (currentGameMode === 'solo' && activePlayer === 2) { clearTimeout(aiTimer); aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); } } return;
  }
  let next = postCombatQueue[0];
  if (next.unit.obj.hp <= 0 || next.unit.obj.pos < 0) { postCombatQueue.shift(); processNextPostCombatMove(); return; }
  
  interactionState = 'POST_COMBAT_MOVE';
  // Na Escaramuca, quem venceu controla a escolha, mesmo ao mover o adversario.
  let isHuman = ((next.controllerPlayer || next.unit.player) === 1) || (currentGameMode === 'multi') || (currentGameMode === 'online');
  if (isHuman) {
      if (next.effect === 'MAD_AS_A_HATTER') {
        const total = postCombatQueue.filter(m => m.effect === 'MAD_AS_A_HATTER').length;
        const otherNames = postCombatQueue.filter(m => m.effect === 'MAD_AS_A_HATTER').slice(1).map(m => m.unit.obj.name);
        setBannerLog(`🎩 Louco como o Chapeleiro: mova ${next.unit.obj.name} em até 2 espaços (casas verdes) ou clique em PERMANECER NO LUGAR.${otherNames.length ? ' Em seguida: ' + otherNames.join(', ') + '.' : ''}`, 'sys', true);
      } else {
        setBannerLog(`👣 ${next.unit.obj.name} pode mover até ${next.dist} espaços!`, 'sys', true);
      }
      updateArenaUI();
  } else {
      let validMoves = getValidMoves(next.unit.obj, next.dist, next.unit.player, next.ignoreEnemies); validMoves.push(next.unit.obj.pos);
      const chosenDest = brmAiChoosePostCombatDest(next, validMoves);
      if (chosenDest !== undefined && chosenDest !== next.unit.obj.pos) { window.BRMatchedFX?.moveUnit(next.unit.obj, next.unit.obj.pos, chosenDest, 'walk'); next.unit.obj.pos = chosenDest; addBattleLog(`👣 IA moveu ${next.unit.obj.name}.`, 'p2'); }
      postCombatQueue.shift(); setTimeout(processNextPostCombatMove, 300);
  }
}

function resolveCombatMoverSelection(controllerPlayer, unitA, unitB, dist, cardLabel) {
  let candidates = [];
  if (unitA && unitA.obj.hp > 0 && unitA.obj.pos >= 0) candidates.push(unitA);
  if (unitB && unitB.obj.hp > 0 && unitB.obj.pos >= 0 && (!unitA || unitB.obj !== unitA.obj)) candidates.push(unitB);

  if (candidates.length === 0) return false;

  let isHuman = (controllerPlayer === 1) || (currentGameMode === 'multi') || (currentGameMode === 'online');

  if (candidates.length === 1) {
    postCombatQueue.push({
      unit: { player: candidates[0].player, obj: candidates[0].obj, isHero: candidates[0].isHero, owner: candidates[0].owner },
      dist: dist, controllerPlayer: controllerPlayer
    });
    return false;
  }

  if (isHuman) {
    pendingCombatMoveChoice = {
      controllerPlayer: controllerPlayer,
      candidates: candidates,
      dist: dist,
      cardLabel: cardLabel
    };
    interactionState = 'CHOOSE_COMBAT_MOVER';
    const namesLabel = candidates.map(c => c.obj.name).join(' ou ');
    setBannerLog(`👣 ${cardLabel}: Clique (ou arraste) ${namesLabel} (destacados em DOURADO) para mover em até ${dist} espaços!`, 'sys', true);
    updateArenaUI();
    return true;
  } else {
    let aiUnit = candidates.find(c => c.player === controllerPlayer) || candidates[0];
    let enemyUnit = candidates.find(c => c.player !== controllerPlayer) || candidates[1];
    let aiRange = aiUnit.isHero ? aiUnit.owner.range : (aiUnit.owner.sidekick ? aiUnit.owner.sidekick.range : 1);
    let chosen = (aiUnit.obj.hp <= 5 || aiRange > 1) ? enemyUnit : aiUnit;

    postCombatQueue.push({
      unit: { player: chosen.player, obj: chosen.obj, isHero: chosen.isHero, owner: chosen.owner },
      dist: dist, controllerPlayer: controllerPlayer
    });
    return false;
  }
}

// V98.0 beta.4: ambos os lutadores de Alice escolhem individualmente
// sua movimentação após Mad as a Hatter, inclusive quando a carta defende.
// A prioridade é do combatente envolvido para que o próximo passo fique claro.
function queueMadAsAHatterMovements(playerNum, combatant) {
  const fighters = getAllMyFighters(playerNum)
    .filter(f => f.obj.hp > 0 && f.obj.pos >= 0);
  fighters.sort((a, b) =>
    (a.obj === combatant ? -1 : 0) - (b.obj === combatant ? -1 : 0));
  fighters.forEach(f => postCombatQueue.push({
    unit: f, dist: 2, effect: 'MAD_AS_A_HATTER'
  }));
  return fighters.length;
}

// V98.3.5: a habilidade do Robin Hood deve sobreviver aos painéis
// intermediários de cartas (Ilusão, Espelho, inspeção da mão).
function brmRobinScheduleAttackMove(state, choiceQueue = null) {
  if (state.owner.id !== 'robinhood' || state.tempAttacker.obj.hp <= 0 || state.tempAttacker.obj.pos < 0) return;
  window.BRMatchedFX?.heroAbility?.('robinhood', state.tempAttacker.obj.pos, 'move');
  const movement = {unit: state.tempAttacker, dist: 2, effect: 'HABILIDADE_ROBIN_HOOD'};
  if (choiceQueue) choiceQueue.push(done => {postCombatQueue.push(movement); done();});
  else postCombatQueue.push(movement);
}

function finalizeCombatPhaseTwo(state) {
  // Exibe o resultado no momento em que a vida será atualizada, antes de
  // remover ajudantes derrotados ou abrir a tela de fim de partida.
  window.BRMatchedFX?.combatResult(state);
  window.BRMatchedAdvancedFX?.phase('Pós-combate');
  let combatLog = "";
  if (state.netDamage >= 5) window.BRMatchedPolishFX?.critical(state.tempTarget?.obj?.pos, state.netDamage);
  const brmHpBeforeCombat = state.tempTarget.obj.hp;
  brmCardCombatLog(state);
  if (state.b5ReflectDamageToAttacker && state.netDamage > 0) {
    combatLog = `🛡️ COTA DE MALHA DOURADA! Refletiu ${state.netDamage} de dano de volta para ${state.tempAttacker.obj.name}!`;
    spawnFloatingText(state.tempTarget.obj.pos, 'REFLETIDO!', '#facc15');
    window.BRMatchedFX?.goldenReflectFX?.(state.tempTarget.obj.pos, state.tempAttacker.obj.pos, state.netDamage);
    v59ApplyDamage(state.tempAttacker.obj, state.netDamage, 'Cota de Malha Dourada', state.tempTarget.player);
  } else if (!state.defenderWonCombat && !state._b5YennengaDamageHandled && state.netDamage > 0 && state.tempTarget?.isHero && state.tempTarget.obj.id === 'yennenga' && typeof brm5InterceptYennengaDamage === 'function') {
    const intercepted = brm5InterceptYennengaDamage(state.tempTarget.obj, state.netDamage, state.card?.titlePt || state.card?.name || 'Combate', state.tempAttacker?.player || 0, (remDmg) => {
      state._b5YennengaDamageHandled = true;
      state._b5YennengaActualDmg = remDmg;
      finalizeCombatPhaseTwo(state);
    }, state);
    if (intercepted) return;
    state.tempTarget.obj.hp = Math.max(0, state.tempTarget.obj.hp - state.netDamage);
    combatLog = `⚔️ ATAQUE VENCEU! ${state.netDamage} de dano em ${state.tempTarget.obj.name}!`;
    spawnFloatingText(state.tempTarget.obj.pos, `-${state.netDamage}`, '#ef4444');
    triggerCellAnimation(state.tempTarget.obj.pos, 'damage-anim');
  } else if (state._b5YennengaDamageHandled) {
    combatLog = `⚔️ ATAQUE VENCEU! Dano distribuído pela Passiva de Yennenga (${state._b5YennengaActualDmg || 0} em Yennenga)!`;
  } else if (state.defenderWonCombat) { combatLog = `🛡️ DEFESA VENCEU! [${state.defCardUsed ? state.defCardUsed.name : 'Sem defesa'}: ${state.defPower}] bloqueou [${state.card.name}: ${state.atkPower}]!`; spawnFloatingText(state.tempTarget.obj.pos, 'DEFENDIDO!', '#00e5ff'); } else { state.tempTarget.obj.hp = Math.max(0, state.tempTarget.obj.hp - state.netDamage); if (state.tempTarget.obj.hp === 0 && !state.tempTarget.isHero && state.defCardUsed?.name !== 'All Part of the Show') killSidekick(state.tempTarget.obj); combatLog = `⚔️ ATAQUE VENCEU! ${state.netDamage} de dano em ${state.tempTarget.obj.name}!`; spawnFloatingText(state.tempTarget.obj.pos, `-${state.netDamage}`, '#ef4444'); triggerCellAnimation(state.tempTarget.obj.pos, 'damage-anim'); if (typeof brm4OnUnitDamaged === 'function') brm4OnUnitDamaged(state.tempTarget.obj, state.netDamage); }
  state.actualDamage = state._b5YennengaDamageHandled ? (state._b5YennengaActualDmg || 0) : Math.max(0, brmHpBeforeCombat - state.tempTarget.obj.hp);
  brmCombatDamageLog(state, Math.max(0, brmHpBeforeCombat - state.tempTarget.obj.hp), brmHpBeforeCombat);
  if (state.boostApplied > 0) combatLog += ` (Reforço +${state.boostApplied})`;
  if (typeof brm6InterceptAllPartOfTheShow === 'function') brm6InterceptAllPartOfTheShow(state);
  if (state.netDamage > 0 && state.tempTarget?.isHero && state.tempTarget.obj.hp <= 0) window.BRMatchedOptimizeFX?.ending('combat',state.tempAttacker?.player);
  if (checkGameWinner()) { brmLogCombatEffectsOutcome(state); return; }

  postCombatQueue = [];
  pendingCombatMoveChoice = null;
  let pendingChoiceAfterModals = null;
  const v59AfterCombatChoices = [];
  
  if (state.defCardUsed && !state.defFeinted) {
    let dCard = state.defCardUsed;
    if (dCard.heal && !dCard.isGrail && !dCard.isLookingGlass && state.tempTarget.obj.hp > 0) { const recovered = Math.max(0, Math.min(state.tempTarget.obj.maxHp, state.tempTarget.obj.hp + dCard.heal) - state.tempTarget.obj.hp); state.tempTarget.obj.hp += recovered; brmMarkCardEffect(state, 'def', recovered ? `recuperou ${recovered} PV` : 'vida já estava no máximo'); if (recovered) addBattleLog(`✨ EFEITO DE [${dCard.name}]: ${state.tempTarget.obj.name} recuperou ${recovered} PV.`, state.tempTarget.player === 1 ? 'p1' : 'p2'); if (recovered) { spawnFloatingText(state.tempTarget.obj.pos, `+${recovered}`, '#2ed573'); triggerCellAnimation(state.tempTarget.obj.pos, 'heal-anim'); playSoundEffect('healing.mp3'); window.BRMatchedFX?.heal?.(state.tempTarget.obj.pos, recovered); } }
    if (dCard.isGrail && state.enemyOwner.id === 'arthur' && state.tempTarget.isHero && state.enemyOwner.hp > 0 && state.enemyOwner.hp <= 4) { let curaGraal = 8 - state.enemyOwner.hp; state.enemyOwner.hp = 8; brmMarkCardEffect(state, 'def', 'PV ajustado para 8'); window.BRMatchedFX?.heroAbility('arthur', state.enemyOwner.pos, 'grail'); combatLog += ` ✨ Santo Graal: PV ajustado para 8!`; spawnFloatingText(state.tempTarget.obj.pos, `+${curaGraal}`, '#facc15'); triggerCellAnimation(state.tempTarget.obj.pos, 'heal-anim'); playSoundEffect('healing.mp3'); window.BRMatchedFX?.heal?.(state.tempTarget.obj.pos, curaGraal); }
    if (state.enemyOwner.id==='jekyll' && ['Madness Relents','Succumb to Compulsion'].includes(dCard.name)) { brm3SwitchForm(state.enemyOwner,dCard.name==='Succumb to Compulsion'?'HYDE':'JEKYLL'); brmMarkCardEffect(state, 'def', dCard.name==='Succumb to Compulsion'?'transformou-se em Sr. Hyde':'transformou-se em Dr. Jekyll'); }
    if (state.enemyOwner.id==='jekyll' && dCard.name==='Distracted Triage' && state.defenderWonCombat && state.enemyOwner.hp>0) {
      const before=state.enemyOwner.hp; brm3Heal(state.enemyOwner,2);
      const rec=state.enemyOwner.hp-before;
      brmMarkCardEffect(state, 'def', rec > 0 ? `venceu e recuperou ${rec} PV` : 'venceu (vida já no máximo)');
      if(rec>0){spawnFloatingText(state.tempTarget.obj.pos,`+${rec}`,'#2ed573');triggerCellAnimation(state.tempTarget.obj.pos,'heal-anim');playSoundEffect('healing.mp3');window.BRMatchedFX?.heal?.(state.tempTarget.obj.pos,rec);}
    }
    if (state.enemyOwner.id==='jekyll' && dCard.name==='Scientific Method') {
      let drawnSci = 0;
      for(let i=0;i<(state.actualDamage||0);i++) { if(!drawCard(state.enemyOwner)) break; drawnSci++; }
      if (drawnSci > 0) brmMarkCardEffect(state, 'def', `comprou ${drawnSci} carta(s) pelo dano`);
    }
    if (state.enemyOwner.id==='sherlock' && dCard.name==='Counterpunch' && state.tempTarget.obj.hp>0 && state.tempAttacker.obj.hp>0 && calcDistance(state.tempTarget.obj.pos,state.tempAttacker.obj.pos)===1) { brmMarkCardEffect(state, 'def', `causou 2 de dano em ${state.tempAttacker.obj.name}`); v59ApplyDamage(state.tempAttacker.obj,2,dCard.name); }
    if (dCard.discardOpponent && state.owner.hand.length > 0) {
      brmMarkCardEffect(state, 'def', `${state.owner.name} descarta 1 carta`);
      v59AfterCombatChoices.push(done => v59ChooseDiscard(state.owner, state.tempAttacker.player, dCard.name, done));
    }
    if (dCard.toggleSize && state.enemyOwner.id === 'alice') { state.enemyOwner.size = (state.enemyOwner.size === 'BIG') ? 'SMALL' : 'BIG'; brmMarkCardEffect(state, 'def', `Alice mudou para ${state.enemyOwner.size}`); window.BRMatchedFX?.heroAbility('alice', state.enemyOwner.pos, 'size'); combatLog += ` Alice mudou para ${state.enemyOwner.size}!`; }
    if (dCard.isRegroupNew || dCard.isRegroup) { let dCount = state.defenderWonCombat ? 2 : 1; for (let d = 0; d < dCount; d++) { if (!drawCard(state.enemyOwner)) break; } brmMarkCardEffect(state, 'def', `comprou ${dCount} carta(s)`); } else if (dCard.draw && !['Scientific Method','Coded Notes'].includes(dCard.name)) { for (let d = 0; d < dCard.draw; d++) { if (!drawCard(state.enemyOwner)) break; } brmMarkCardEffect(state, 'def', `comprou ${dCard.draw} carta(s)`); }
    
    brm3AfterCombatCard(dCard,state,state.enemyOwner,state.tempTarget.player,false,v59AfterCombatChoices);
    if (typeof brm4AfterCombatCard === 'function') brm4AfterCombatCard(dCard,state,state.enemyOwner,state.tempTarget.player,false,v59AfterCombatChoices);
    if (typeof brm5AfterCombatCard === 'function') brm5AfterCombatCard(dCard,state,state.enemyOwner,state.tempTarget.player,false,v59AfterCombatChoices);
    if (typeof brm6AfterCombatCard === 'function') brm6AfterCombatCard(dCard,state,state.enemyOwner,state.tempTarget.player,false,v59AfterCombatChoices);
    if (dCard.isRobinDefenders && state.enemyOwner.id === 'robinhood') {
      brmMarkCardEffect(state, 'def', 'retorno de Fora da Lei');
      v59AfterCombatChoices.push(done => brmRobinReviveOutlaw(state.enemyOwner, state.tempTarget.player, done));
    }
    if (dCard.isRobinSnark && state.tempTarget.obj.hp>0 && state.tempAttacker.obj.hp>0 && calcDistance(state.tempTarget.obj.pos,state.tempAttacker.obj.pos)===1) { drawCard(state.enemyOwner); brmMarkCardEffect(state, 'def', 'adjacente: comprou 1 carta'); }
    if (dCard.isRobinWily && state.tempTarget.obj.hp>0) { brmMarkCardEffect(state, 'def', 'causou dano ao atacante'); brmRobinWilyDamage(state.tempTarget, state.tempAttacker.player); }
    if (dCard.isBigfootDisengage && state.tempTarget.obj.hp>0) {
      brmMarkCardEffect(state, 'def', 'reposicionamento na zona');
      v59AfterCombatChoices.push(done => brmBigfootSelectZoneSpace(state.tempTarget.obj,state.tempTarget.player,'Desengajar',done));
    }
    if (dCard.isSkirmish && state.defenderWonCombat) {
      // Empate de valores = vitoria da defesa; Escaramuca deve ativar.
      brmMarkCardEffect(state, 'def', 'venceu: move combatente até 2 espaços');
      pendingChoiceAfterModals = { player: state.tempTarget.player, unitA: state.tempTarget, unitB: state.tempAttacker, dist: 2, label: 'Escaramuça' };
      combatLog += ' 👣 Escaramuça: defesa venceu (inclusive por empate). Escolha quem mover até 2 espaços.';
    } else if (dCard.isLeapAwaySinbad && state.defenderWonCombat) {
      brmMarkCardEffect(state, 'def', 'venceu: move combatente até 4 espaços');
      pendingChoiceAfterModals = { player: state.tempTarget.player, unitA: state.tempTarget, unitB: state.tempAttacker, dist: 4, label: 'Leap Away' };
      combatLog += ` Leap Away: Escolha quem mover!`;
    } else if (dCard.isMadAsAHatter || dCard.name === 'Mad as a Hatter') {
      // Defender com Coelho (ou Alice) dá a CADA lutador vivo até 2 casas.
      // Não depende de quem está com a vez: o defensor decide cada movimento.
      brmMarkCardEffect(state, 'def', 'move seus lutadores até 2 espaços');
      queueMadAsAHatterMovements(state.tempTarget.player, state.tempTarget.obj);
    } else if (dCard.pushSelf && !(dCard.isBewildermentNew || dCard.isBewilderment) && state.tempTarget.obj.hp > 0) {
      brmMarkCardEffect(state, 'def', `move até ${dCard.pushSelf} espaço(s)`);
      postCombatQueue.push({ unit: state.tempTarget, dist: dCard.pushSelf, ignoreEnemies: !!dCard.ignoreEnemiesOnMove });
    }
    if (dCard.name === 'The Hounds of Mighty Zeus') { let harpies = getAllMyFighters(state.tempTarget.player).filter(f => !f.isHero); harpies.forEach(h => postCombatQueue.push({ unit: h, dist: 3 })); if (harpies.length) brmMarkCardEffect(state, 'def', `move ${harpies.length} Harpia(s) até 3 espaços`); } 
    if (dCard.isLookingGlass && state.tempTarget.obj.hp > 0) brmMarkCardEffect(state, 'def', 'efeito do Espelho ativado');
  }

  if (state.card && !state.atkFeinted) {
    let aCard = state.card;
    if (state.owner.id==='jekyll' && ['Madness Relents','Succumb to Compulsion'].includes(aCard.name)) { brm3SwitchForm(state.owner,aCard.name==='Succumb to Compulsion'?'HYDE':'JEKYLL'); brmMarkCardEffect(state, 'atk', aCard.name==='Succumb to Compulsion'?'transformou-se em Sr. Hyde':'transformou-se em Dr. Jekyll'); }
    if (state.owner.id==='jekyll' && aCard.name==='Distracted Triage' && state.attackerWonCombat && state.owner.hp>0) {
      const before=state.owner.hp; brm3Heal(state.owner,2);
      const rec=state.owner.hp-before;
      brmMarkCardEffect(state, 'atk', rec > 0 ? `venceu e recuperou ${rec} PV` : 'venceu (vida já no máximo)');
      if(rec>0){spawnFloatingText(state.tempAttacker.obj.pos,`+${rec}`,'#2ed573');triggerCellAnimation(state.tempAttacker.obj.pos,'heal-anim');playSoundEffect('healing.mp3');window.BRMatchedFX?.heal?.(state.tempAttacker.obj.pos,rec);}
    }
    if (state.owner.id==='sherlock' && aCard.name==='Counterpunch' && state.tempAttacker.obj.hp>0 && state.tempTarget.obj.hp>0 && calcDistance(state.tempAttacker.obj.pos,state.tempTarget.obj.pos)===1) { brmMarkCardEffect(state, 'atk', `causou 2 de dano em ${state.tempTarget.obj.name}`); v59ApplyDamage(state.tempTarget.obj,2,aCard.name); }
    brm3AfterCombatCard(aCard,state,state.owner,state.tempAttacker.player,true,v59AfterCombatChoices);
    if (typeof brm4AfterCombatCard === 'function') brm4AfterCombatCard(aCard,state,state.owner,state.tempAttacker.player,true,v59AfterCombatChoices);
    if (typeof brm5AfterCombatCard === 'function') brm5AfterCombatCard(aCard,state,state.owner,state.tempAttacker.player,true,v59AfterCombatChoices);
    if (typeof brm6AfterCombatCard === 'function') brm6AfterCombatCard(aCard,state,state.owner,state.tempAttacker.player,true,v59AfterCombatChoices);
    if (aCard.isAidChosen && state.attackerWonCombat) { for (let i = 0; i < 2; i++) { if (!drawCard(state.owner)) break; } brmMarkCardEffect(state, 'atk', 'venceu e comprou 2 cartas'); combatLog += ` 🃏 Aid the Chosen One comprou 2 cartas!`; }
    if (aCard.bonusDmg && state.attackerWonCombat && state.tempTarget.obj.hp > 0) { const beforeEffectHp = state.tempTarget.obj.hp; window.BRMatchedFX?.heroAbility('medusa', state.tempTarget.obj.pos, 'gaze'); state.tempTarget.obj.hp = Math.max(0, state.tempTarget.obj.hp - aCard.bonusDmg); const bonusDealt = Math.max(0, beforeEffectHp - state.tempTarget.obj.hp); brmMarkCardEffect(state, 'atk', `venceu e causou +${bonusDealt} de dano`); if (bonusDealt > 0 && typeof brmRecordDamageDealt === 'function') brmRecordDamageDealt(state.tempAttacker.player, bonusDealt); const cardLbl = typeof brmCardDisplayName === 'function' ? brmCardDisplayName(aCard) : aCard.name; addBattleLog(`💥 DANO CAUSADO [Efeito · ${cardLbl}]: +${bonusDealt} de dano adicional em ${state.tempTarget.obj.name} (${beforeEffectHp} → ${state.tempTarget.obj.hp} PV).`, state.tempAttacker.player === 1 ? 'p1' : 'p2'); if (state.tempTarget.obj.hp === 0 && !state.tempTarget.isHero) killSidekick(state.tempTarget.obj); combatLog += ` 🐍 Olhar de Pedra causou +${aCard.bonusDmg} de dano!`; spawnFloatingText(state.tempTarget.obj.pos, `-${aCard.bonusDmg}`, '#ef4444'); triggerCellAnimation(state.tempTarget.obj.pos, 'damage-anim'); if (typeof brm4OnUnitDamaged === 'function') brm4OnUnitDamaged(state.tempTarget.obj, bonusDealt); }
    if (aCard.adjDmgAfter && state.tempAttacker.obj.hp > 0 && state.tempAttacker.obj.pos >= 0) {
      const enemies = [...getAllMyFighters(1), ...getAllMyFighters(2)].filter(e => e.obj.hp > 0 && e.obj.pos >= 0 && calcDistance(state.tempAttacker.obj.pos, e.obj.pos) === 1);
      const options = enemies.map(e => ({label: `${e.obj.name} (${e.obj.hp} PV)`, target: e.obj, score: e.obj.hp <= aCard.adjDmgAfter ? 100 : 10}));
      if (options.length) {
        brmMarkCardEffect(state, 'atk', `causa ${aCard.adjDmgAfter} de dano em alvo adjacente`);
        v59AfterCombatChoices.push(done => v59Choose(options, state.tempAttacker.player, `${aCard.name}: escolha o alvo adjacente`, choice => {
          if (choice) v59ApplyDamage(choice.target, aCard.adjDmgAfter, aCard.name);
          done();
        }));
      }
    }
    if (aCard.directDmg) {
      const candidates = [...getAllMyFighters(1), ...getAllMyFighters(2)]
        .filter(f => f.obj.hp > 0 && f.obj.pos >= 0);
      const options = candidates.map(f => ({label: `${f.obj.name} (${f.obj.hp} PV)`, target: f.obj, score: f.player === state.tempAttacker.player ? -100 : (f.obj.hp <= aCard.directDmg ? 100 : 10)}));
      if (options.length) {
        brmMarkCardEffect(state, 'atk', `causa ${aCard.directDmg} de dano direto`);
        v59AfterCombatChoices.push(done => v59Choose(options, state.tempAttacker.player, `${aCard.name}: escolha um combatente`, choice => {
          if (choice) v59ApplyDamage(choice.target, aCard.directDmg, aCard.name);
          done();
        }));
      }
    }
    if (aCard.discardOpponent && state.enemyOwner.hand.length > 0) {
      brmMarkCardEffect(state, 'atk', `${state.enemyOwner.name} descarta 1 carta`);
      v59AfterCombatChoices.push(done => {
        if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && state.tempTarget.player !== onlineMySeat) {
          pendingOnlineEffect = { type: 'CHOOSE_DISCARD', controllerPlayer: state.tempTarget.player, source: aCard.titlePt || aCard.name };
          interactionState = 'ONLINE_CHOOSE_DISCARD';
          setBannerLog(`🃏 ${aCard.titlePt || aCard.name}: aguardando ${state.enemyOwner.name} escolher 1 carta para descartar (Online)...`, 'sys', true);
          updateArenaUI();
          return;
        }
        v59ChooseDiscard(state.enemyOwner, state.tempTarget.player, aCard.titlePt || aCard.name, done);
      });
    }
    if (aCard.randomDiscardOpponent && state.enemyOwner.hand.length > 0) {
      const victim = state.enemyOwner;
      const discarded = brmDiscardRandomFromVictim(victim);
      brmMarkCardEffect(state, 'atk', `${victim.name} descartou [${discarded?.name || 'carta'}]`);
      window.BRMatchedFX?.forcedDiscard?.(victim, fighter1, fighter2);
      combatLog += ` ${aCard.name}: ${victim.name} descartou aleatoriamente ${discarded?.name || '1 carta'}.`;
    }
    if (aCard.damageOpposingFighter && state.tempTarget.obj.hp > 0) {
      brmMarkCardEffect(state, 'atk', `causa ${aCard.damageOpposingFighter} de dano em ${state.tempTarget.obj.name}`);
      v59ApplyDamage(state.tempTarget.obj, aCard.damageOpposingFighter, aCard.name, state.tempAttacker.player);
    }
    if (aCard.name === 'Voyage Home' && state.owner.id === 'sinbad') { let recovered = 0; for (let i = state.owner.discard.length - 1; i >= 0; i--) { if (state.owner.discard[i].isVoyage && state.owner.discard[i].name !== 'Voyage Home') { state.owner.hand.push(state.owner.discard.splice(i, 1)[0]); recovered++; } } if (recovered > 0) { brmMarkCardEffect(state, 'atk', `recuperou ${recovered} Viagem(ns) para a mão`); window.BRMatchedAdvancedFX?.recoverCards(state.owner, recovered, state.owner === fighter1 ? 1 : 2, currentGameMode === 'solo' ? state.owner === fighter1 : currentGameMode === 'multi' && !localHandPendingPlayer && localHandViewer() === (state.owner === fighter1 ? 1 : 2)); window.BRMatchedFX?.heroAbility('sinbad', state.owner.pos, 'voyage'); combatLog += ` Retornou ${recovered} Viagens para a mão!`; } }
    if (aCard.toggleSize && state.owner.id === 'alice') { state.owner.size = (state.owner.size === 'BIG') ? 'SMALL' : 'BIG'; brmMarkCardEffect(state, 'atk', `Alice mudou para ${state.owner.size}`); window.BRMatchedFX?.heroAbility('alice', state.owner.pos, 'size'); combatLog += ` Alice mudou para ${state.owner.size}!`; } 
    if (aCard.isMadAsAHatter || aCard.name === 'Mad as a Hatter') {
      brmMarkCardEffect(state, 'atk', 'move seus lutadores até 2 espaços');
      queueMadAsAHatterMovements(state.tempAttacker.player, state.tempAttacker.obj);
    }
    
    if (aCard.isRobinDisarming) { let drawnDis = 0; for(let i=0;i<(state.actualDamage||0);i++) { if(!drawCard(state.owner)) break; drawnDis++; } if (drawnDis > 0) brmMarkCardEffect(state, 'atk', `comprou ${drawnDis} carta(s) pelo dano`); }
    if (aCard.isRobinSnark && state.tempAttacker.obj.hp>0 && state.tempTarget.obj.hp>0 && calcDistance(state.tempAttacker.obj.pos,state.tempTarget.obj.pos)===1) { drawCard(state.owner); brmMarkCardEffect(state, 'atk', 'adjacente: comprou 1 carta'); }
    if (aCard.isRobinWily && state.tempAttacker.obj.hp>0) { brmMarkCardEffect(state, 'atk', 'causou dano ao defensor'); brmRobinWilyDamage(state.tempAttacker,state.tempTarget.player); }
    if (aCard.isBigfootDisengage && state.tempAttacker.obj.hp>0) {
      brmMarkCardEffect(state, 'atk', 'reposicionamento na zona');
      v59AfterCombatChoices.push(done => brmBigfootSelectZoneSpace(state.tempAttacker.obj,state.tempAttacker.player,'Desengajar',done));
    }
    if (aCard.isBigfootSavagery && state.attackerWonCombat && state.tempAttacker.obj.hp>0) {
      // Danifica CADA lutador adjacente ao Pé Grande, aliado ou inimigo.
      brmMarkCardEffect(state, 'atk', 'venceu: dano em lutadores adjacentes');
      const adjacent=[...getAllMyFighters(1),...getAllMyFighters(2)]
        .filter(f=>f.obj!==state.tempAttacker.obj&&f.obj.hp>0&&f.obj.pos>=0&&calcDistance(f.obj.pos,state.tempAttacker.obj.pos)===1);
      adjacent.forEach(f=>v59ApplyDamage(f.obj,1,'Selvageria',state.tempAttacker.player));
      addBattleLog(`🌲 Selvageria: ${adjacent.length} lutador(es) adjacente(s) receberam 1 de dano.`,'sys');
    }
    if (aCard.isSkirmish && state.attackerWonCombat && !pendingChoiceAfterModals) {
      brmMarkCardEffect(state, 'atk', 'venceu: move combatente até 2 espaços');
      pendingChoiceAfterModals = { player: state.tempAttacker.player, unitA: state.tempAttacker, unitB: state.tempTarget, dist: 2, label: 'Escaramuça' };
    }
    if (aCard.heal && state.owner.hp > 0) { const recovered = Math.max(0, Math.min(state.owner.maxHp, state.owner.hp + aCard.heal) - state.owner.hp); state.owner.hp += recovered; brmMarkCardEffect(state, 'atk', recovered ? `recuperou ${recovered} PV` : 'vida já estava no máximo'); if (recovered) { spawnFloatingText(state.tempAttacker.obj.pos, `+${recovered}`, '#2ed573'); triggerCellAnimation(state.tempAttacker.obj.pos, 'heal-anim'); playSoundEffect('healing.mp3'); window.BRMatchedFX?.heal?.(state.tempAttacker.obj.pos, recovered); } }
    if (aCard.isRegroupNew || aCard.isRegroup) { let drawCount = state.attackerWonCombat ? 2 : 1; for (let d = 0; d < drawCount; d++) { if (!drawCard(state.owner)) break; } brmMarkCardEffect(state, 'atk', `comprou ${drawCount} carta(s)`); } else if (aCard.draw && !aCard.isAidChosen) { for (let i = 0; i < aCard.draw; i++) { if (!drawCard(state.owner)) break; } brmMarkCardEffect(state, 'atk', `comprou ${aCard.draw} carta(s)`); }
    if (aCard.name === 'The Hounds of Mighty Zeus') { let harpies = getAllMyFighters(state.tempAttacker.player).filter(f => !f.isHero); harpies.forEach(h => postCombatQueue.push({ unit: h, dist: 3 })); if (harpies.length) brmMarkCardEffect(state, 'atk', `move ${harpies.length} Harpia(s) até 3 espaços`); } else if (aCard.pushSelf && state.tempAttacker.obj.hp > 0 && !aCard.isMadAsAHatter) { brmMarkCardEffect(state, 'atk', `move até ${aCard.pushSelf} espaço(s)`); postCombatQueue.push({ unit: state.tempAttacker, dist: aCard.pushSelf, ignoreEnemies: !!aCard.ignoreEnemiesOnMove }); }
    if (aCard.inspectHand) brmMarkCardEffect(state, 'atk', `olhou a mão de ${state.enemyOwner.name}`);
  }

  if (!pendingChoiceAfterModals && state._b5PendingMoverChoice) pendingChoiceAfterModals = state._b5PendingMoverChoice;
  if (typeof brm5OnCombatFinishedWinCheck === 'function') brm5OnCombatFinishedWinCheck(state);
  brmLogCombatEffectsOutcome(state);
  if (checkGameWinner()) return;
  
  setBannerLog(combatLog, 'sys');
  if (!pendingChoiceAfterModals && !v59AfterCombatChoices.length) updateArenaUI();
  
  if (state.defCardUsed && !state.defFeinted) {
    if ((state.defCardUsed.isBewildermentNew || state.defCardUsed.isBewilderment) && state.tempTarget.obj.hp > 0) {
      tempAttacker = null; tempTarget = null; tempAttackCardIdx = -1; pendingArthurBoostCard = null;
      if (state.tempTarget.player === 1 || currentGameMode === 'multi' || currentGameMode === 'online') {
        pendingBewildermentChoice = true;
        pendingTeleportUnit = state.tempTarget.obj;
        pendingTeleportController = state.tempTarget.player;
        brmRobinScheduleAttackMove(state);
        pendingOnlineAfterMover = pendingChoiceAfterModals || null;
        pendingBewildermentAfterEffect = () => finishRemainingCombatEffects(v59AfterCombatChoices, pendingChoiceAfterModals);
        interactionState = 'LOOKING_GLASS_TELEPORT';
        setBannerLog(`✨ Bewilderment: Escolha uma casa vazia para ${state.tempTarget.obj.name} ou clique em PERMANECER NO LUGAR.`, 'sys', true); updateArenaUI(); return;
      } else {
        let emptyNodes = BOARD_NODES.map(n => n.id).filter(id => !isNodeOccupied(id));
        if (emptyNodes.length > 0) {
          let oppPos = state.owner.pos; emptyNodes.sort((a,b) => calcDistance(b, oppPos) - calcDistance(a, oppPos));
          const defendingUnit = state.tempTarget.obj;
          window.BRMatchedFX?.moveUnit(defendingUnit, defendingUnit.pos, emptyNodes[0], 'teleport'); defendingUnit.pos = emptyNodes[0]; addBattleLog(`✨ ${defendingUnit.name} teleportou-se para longe!`, 'p2');
        }
      }
    }
    if (state.defCardUsed.isLookingGlass) {
      tempAttacker = null; tempTarget = null; tempAttackCardIdx = -1; pendingArthurBoostCard = null;
      if (currentGameMode === 'online' && state.tempTarget.player !== onlineMySeat) {
        brmRobinScheduleAttackMove(state);
        pendingOnlineAfterMover = pendingChoiceAfterModals || null;
        pendingLookingGlassPlayer = state.tempTarget.player;
        interactionState = 'ONLINE_LOOKING_GLASS';
        setBannerLog(`🪞 Looking Glass: Aguardando ${state.enemyOwner.name} escolher 2 efeitos (Online)...`, 'sys', true);
        updateArenaUI();
        return;
      }
      if (state.tempTarget.player === 1 || currentGameMode === 'multi' || currentGameMode === 'online') { brmRobinScheduleAttackMove(state); pendingOnlineAfterMover = pendingChoiceAfterModals || null; openLookingGlassModal(state.enemyOwner); return; } 
      else { state.enemyOwner.hp = Math.min(state.enemyOwner.maxHp, state.enemyOwner.hp + 3); for(let i=0; i<2; i++) drawCard(state.enemyOwner); addBattleLog(`🪞 IA Alice curou 3 de vida e comprou 2 cartas!`, 'p2'); }
    }
  }

  if (state.card && !state.atkFeinted) {
    if (state.card.inspectHand) {
      tempAttacker = null; tempTarget = null; tempAttackCardIdx = -1; pendingArthurBoostCard = null;
      const resumeInspect = () => {
        brmRobinScheduleAttackMove(state);
        pendingOnlineAfterMover = pendingChoiceAfterModals || null;
        finishRemainingCombatEffects(v59AfterCombatChoices, pendingChoiceAfterModals);
      };
      const doInspect = () => {
        if (state.owner.id === fighter1.id || currentGameMode === 'multi' || currentGameMode === 'online') {
          brmRobinScheduleAttackMove(state); pendingOnlineAfterMover = pendingChoiceAfterModals || null; openInspectHandModal(state.enemyOwner);
        } else {
          addBattleLog(`👁️ A IA observou a sua mão.`, 'p2');
          resumeInspect();
        }
      };
      if (typeof brm6CheckRevealHandCancel === 'function') {
        brm6CheckRevealHandCancel(state.owner === fighter1 ? 1 : 2, state.enemyOwner, state.card.titlePt || state.card.name, doInspect, resumeInspect);
        return;
      }
      doInspect();
      return;
    }
    if (state.card.isSnickerSnack && state.attackerWonCombat && state.enemyOwner.hand.length > 0) {
      tempAttacker = null; tempTarget = null; tempAttackCardIdx = -1; pendingArthurBoostCard = null;
      const resumeSnicker = () => {
        brmRobinScheduleAttackMove(state);
        pendingOnlineAfterMover = pendingChoiceAfterModals || null;
        finishRemainingCombatEffects(v59AfterCombatChoices, pendingChoiceAfterModals);
      };
      const doSnicker = () => {
        if (state.owner.id === fighter1.id || currentGameMode === 'multi' || currentGameMode === 'online') {
          brmRobinScheduleAttackMove(state); pendingOnlineAfterMover = pendingChoiceAfterModals || null; openSnickerSnackModal(state.enemyOwner);
        } else {
          state.enemyOwner.hand.sort((a,b) => (b.val || 0) - (a.val || 0));
          let discarded = state.enemyOwner.hand.shift();
          state.enemyOwner.discard.push(discarded);
          addBattleLog(`[Snicker-Snack] IA descartou [${discarded.name}] da sua mão!`, 'p2');
          if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(state.enemyOwner, discarded, 'Snicker-Snack');
          resumeSnicker();
        }
      };
      if (typeof brm6CheckRevealHandCancel === 'function') {
        brm6CheckRevealHandCancel(state.owner === fighter1 ? 1 : 2, state.enemyOwner, state.card.titlePt || state.card.name, doSnicker, resumeSnicker);
        return;
      }
      doSnicker();
      return;
    }
  }

  tempAttacker = null; tempTarget = null; tempAttackCardIdx = -1; pendingArthurBoostCard = null;

  // O movimento é opcional e ocorre após os efeitos das cartas (serializado em postCombatQueue).
  brmRobinScheduleAttackMove(state);
  pendingOnlineAfterMover = pendingChoiceAfterModals || null;
  finishRemainingCombatEffects(v59AfterCombatChoices, pendingChoiceAfterModals);
}

function brmOnlineResumeAfterEffect() {
  if (isGameOver) return;
  if (pendingOnlineAfterMover) {
    const mc = pendingOnlineAfterMover;
    pendingOnlineAfterMover = null;
    const awaitingHuman = resolveCombatMoverSelection(mc.player, mc.unitA, mc.unitB, mc.dist, mc.label);
    if (awaitingHuman) return;
  }
  processNextPostCombatMove();
}

function finishRemainingCombatEffects(queuedChoices, moverChoice) {
  v59RunQueuedChoices(queuedChoices, () => {
    const mc = moverChoice || pendingOnlineAfterMover;
    pendingOnlineAfterMover = null;
    if (mc) {
      const awaitingHuman = resolveCombatMoverSelection(
        mc.player, mc.unitA, mc.unitB,
        mc.dist, mc.label
      );
      if (awaitingHuman) return;
    }
    processNextPostCombatMove();
  });
}

function checkHandLimitBeforeEndTurn() {
  // As duas ações são obrigatórias mesmo durante a exaustão.
  if (actionsLeft > 0 || isGameOver) return;
  const currentFighter = (activePlayer === 1) ? fighter1 : fighter2;
  let isHuman = (activePlayer === 1) || (currentGameMode === 'multi') || (currentGameMode === 'online');
  if (currentFighter.hand.length > 7) {
    if (isHuman) {
      interactionState = 'DISCARD_EXCESS'; let excess = currentFighter.hand.length - 7; playSoundEffect('error.mp3', 350, 'sawtooth', 0.2);
      setBannerLog(`⚖️ LIMITE DE MÃO! Você possui ${currentFighter.hand.length} cartas. Descarte ${excess} para continuar!`, 'sys', true); updateArenaUI(); return;
    } else {
      let excess = currentFighter.hand.length - 7;
      currentFighter.hand.sort((a, b) => { let valA = (a.val || 0) + (a.isFeint ? 5 : 0) + (a.bonusDmg ? 6 : 0); let valB = (b.val || 0) + (b.isFeint ? 5 : 0) + (b.bonusDmg ? 6 : 0); return valA - valB; });
      for (let i = 0; i < excess; i++) { let discarded = currentFighter.hand.shift(); currentFighter.discard.push(discarded); }
      addBattleLog(`⚖️ Limite de mão! IA descartou ${excess} carta(s).`, 'p2'); updateArenaUI();
    }
  }
  interactionState = 'IDLE'; switchTurn();
}

function manualDiscardCard(idx) {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (interactionState !== 'DISCARD_EXCESS') return;
  const currentFighter = (activePlayer === 1) ? fighter1 : fighter2; const discarded = currentFighter.hand.splice(idx, 1)[0]; if (!discarded) return;
  currentFighter.discard.push(discarded); playSoundEffect('discard.mp3', 280, 'square', 0.12); addBattleLog(`Descartou [${discarded.name}] (Excesso de Mão).`, activePlayer === 1 ? 'p1' : 'p2');
  if (currentFighter.hand.length > 7) { let excess = currentFighter.hand.length - 7; setBannerLog(`⚖️ Carta descartada! Faltam ${excess}.`, 'sys', true); updateArenaUI(); } 
  else { isProcessingTurn = true; setBannerLog(`✓ Descarte concluído!`, 'sys', true); interactionState = 'IDLE'; updateArenaUI(); setTimeout(() => { if (!isGameOver) switchTurn(); }, 400); }
}

function endTurnManual() {
  if (localHandLocked() || isOnlineWaitingOpponent()) return;
  if (isGameOver || (typeof brmOnlineCombatAnimating !== 'undefined' && brmOnlineCombatAnimating) || (currentGameMode === 'solo' && activePlayer === 2) || interactionState !== 'IDLE') return;
  if (actionsLeft > 0) {
    playSoundEffect('error.mp3', 160, 'sawtooth', 0.1);
    setBannerLog('⚠️ Você deve realizar as 2 ações do turno! Mesmo sem cartas no baralho, pode fazer Manobra (exaustão).', 'sys', true);
    return;
  }
  clearTimeout(aiTimer);
  clearTimeout(turnTransitionTimer);
  checkHandLimitBeforeEndTurn();
}

// V98.2: passiva do Pé Grande — somente ao FIM do próprio turno.
// A compra é opcional e nunca antecipa a troca de turno.
function brmBigfootTurnEnd(fighter, playerNum, done) {
  if (!fighter || fighter.id !== 'bigfoot' || fighter.hp <= 0 || isGameOver) { done(); return; }
  const enemy = playerNum === 1 ? fighter2 : fighter1;
  const units = [enemy, ...(enemy.sidekicks || [])].filter(unit => unit && unit.hp > 0 && BOARD_NODES[unit.pos]);
  const zoneNames = pos => (BOARD_NODES[pos]?.zones || BOARD_NODES[pos]?.colors || []);
  const sharedUnits = units.filter(unit => shareZone(fighter.pos, unit.pos));
  // Registro verificável: zonas reais do MAPA ativo, não a proximidade visual das peças.
  console.info('[BRMATCHED] Passiva do Pé Grande — verificação', {
    mapa: activeArenaId, casaPeGrande: fighter.pos + 1, zonasPeGrande: zoneNames(fighter.pos),
    adversarios: units.map(unit => ({nome: unit.name, casa: unit.pos + 1,
      zonas: zoneNames(unit.pos), compartilhaZona: shareZone(fighter.pos, unit.pos)})),
    bloqueada: sharedUnits.length > 0
  });
  if (sharedUnits.length || !BOARD_NODES[fighter.pos]) { done(); return; }
  if (!fighter.deck.length) { done(); return; } // compra opcional, sem exaustão: limite da mão verificado em seguida
  const apply = (selected) => {
    // Impede compra indevida se posições/zona mudaram durante uma escolha assíncrona.
    const enemyNow = playerNum === 1 ? fighter2 : fighter1;
    const liveEnemies = [enemyNow, ...(enemyNow.sidekicks || [])].filter(unit => unit && unit.hp > 0 && BOARD_NODES[unit.pos]);
    const stillEligible = fighter.hp > 0 && BOARD_NODES[fighter.pos] && !liveEnemies.some(unit => shareZone(fighter.pos, unit.pos));
    if (selected?.draw && stillEligible && fighter.deck.length) {
      drawCard(fighter);
      window.BRMatchedFX?.heroAbility?.('bigfoot', fighter.pos, 'draw');
      addBattleLog(`🌲 Habilidade de Pé Grande: ${fighter.name} comprou 1 carta no fim do turno.`, playerNum===1?'p1':'p2');
    } else if (selected?.draw && !stillEligible) {
      console.warn('[BRMATCHED] Compra do Pé Grande cancelada: há adversário na mesma zona.');
    }
    done();
  };
  if (typeof currentGameMode !== 'undefined' && currentGameMode === 'online' && typeof onlineMySeat !== 'undefined' && playerNum !== onlineMySeat) {
    pendingOnlineEffect = { type: 'BIGFOOT_TURN_END', controllerPlayer: playerNum };
    interactionState = 'ONLINE_BIGFOOT_TURN_END';
    setBannerLog(`🌲 Pé Grande: aguardando ${fighter.name} decidir se compra 1 carta no fim do turno (Online)...`, 'sys', true);
    updateArenaUI();
    return;
  }
  const avoidOverdraw = fighter.hand.length >= 7 && fighter.deck.length <= 3;
  v59Choose([{label:'Comprar 1 carta (Pé Grande)',draw:true,score:avoidOverdraw?0:10},
             {label:'Não comprar',draw:false,score:avoidOverdraw?10:0}], playerNum,
             'Pé Grande — fim do turno', apply);
}
function brmHasPendingTurnStartAbility(nextFighter, finishedFighter) {
  if (!nextFighter || !finishedFighter || nextFighter.hp <= 0 || finishedFighter.hp <= 0 || isGameOver) return false;
  if (nextFighter.id === 'invisible' && nextFighter.vanished) return true;
  if (nextFighter.id === 'jekyll') return true;
  if (nextFighter.id === 'dracula') {
    const enemyParty = [finishedFighter, ...(finishedFighter.sidekicks || []).filter(sk => sk.hp > 0 && sk.pos >= 0)];
    const targets = [...enemyParty, ...(nextFighter.sidekicks || [])].filter(sk => sk.hp > 0 && sk.pos >= 0 && calcDistance(nextFighter.pos, sk.pos) === 1);
    return targets.length > 0;
  }
  if (nextFighter.id === 'medusa') {
    const enemyParty = [finishedFighter, ...(finishedFighter.sidekicks || []).filter(s => s.hp > 0 && s.pos >= 0)];
    const targetsInZone = enemyParty.filter(target => target.hp > 0 && target.pos >= 0 && shareZone(nextFighter.pos, target.pos));
    return targetsInZone.length > 0;
  }
  if (typeof brm5HasTurnStartAbility === 'function' && brm5HasTurnStartAbility(nextFighter)) return true;
  if (typeof brm6HasTurnStartAbility === 'function' && brm6HasTurnStartAbility(nextFighter)) return true;
  return false;
}
function brmRunTurnStartAbility(onDone = null) {
  const nextFighter = (activePlayer === 1) ? fighter1 : fighter2;
  const finishedFighter = (activePlayer === 1) ? fighter2 : fighter1;
  const finish = () => {
    if (typeof onDone === 'function') onDone();
    v59ContinueTurnStart();
  };
  if (!isGameOver && nextFighter && finishedFighter && nextFighter.hp > 0 && finishedFighter.hp > 0) {
    if (nextFighter.id === 'invisible' && nextFighter.vanished) {
      const cells = BOARD_NODES.filter(n => !isNodeOccupied(n.id));
      v59Choose(cells.map(n => ({ label: `Reaparecer na casa ${n.id + 1}`, pos: n.id, score: 0 })),
        activePlayer, 'Homem Invisível: escolha onde reaparecer', picked => {
          if (picked && Number.isInteger(picked.pos)) nextFighter.pos = picked.pos;
          nextFighter.vanished = false;
          updateArenaUI();
          globalThis.BRMatchedFX?.vanishFX?.(nextFighter.pos, true);
          finish();
        });
      return true;
    }
    if (nextFighter.id === 'jekyll') {
      const choices = [{ label: 'Dr. Jekyll', form: 'JEKYLL', score: nextFighter.hp <= 5 ? 40 : 10 }, { label: 'Sr. Hyde', form: 'HYDE', score: nextFighter.hp > 5 ? 32 : 0 }];
      v59Choose(choices, activePlayer, 'Transformação: escolha a forma', chosen => {
        brm3SwitchForm(nextFighter, chosen?.form || nextFighter.form || 'JEKYLL');
        finish();
      });
      return true;
    }
    if (nextFighter.id === 'dracula') {
      const enemyParty = [finishedFighter, ...(finishedFighter.sidekicks || []).filter(sk => sk.hp > 0 && sk.pos >= 0)];
      const targets = [...enemyParty, ...(nextFighter.sidekicks || [])].filter(sk => sk.hp > 0 && sk.pos >= 0 && calcDistance(nextFighter.pos, sk.pos) === 1);
      if (targets.length) {
        const deckEmpty = !(nextFighter.deck && nextFighter.deck.length > 0);
        const handLen = (nextFighter.hand || []).length;
        const liveSisters = (nextFighter.sidekicks || []).filter(sk => sk && sk.hp > 0 && sk.pos >= 0).length;
        const opts = [
          ...targets.map(t => {
            const isAlly = (nextFighter.sidekicks || []).includes(t);
            const isEnemyHero = t === finishedFighter;
            let score;
            if (isEnemyHero) {
              score = t.hp <= 1 ? 120 : (deckEmpty && nextFighter.hp <= 2 ? -50 : (deckEmpty ? -5 : 48));
            } else if (!isAlly) {
              const wakesAchillesFury = finishedFighter.id === 'aquiles' && !finishedFighter.patroclusFallen && t.hp <= 1 && finishedFighter.hp > 6;
              score = deckEmpty ? -20 : (wakesAchillesFury ? -10 : (t.hp <= 1 ? 36 : 28));
            } else {
              // Habilidade opcional: não sacrificar as próprias Irmãs à toa;
              // o bot só considera sacrificar em emergência extrema (mão <= 1, baralho disponível e > 1 Irmã viva).
              score = (!deckEmpty && handLen <= 1 && liveSisters > 1 && nextFighter.hp > 4) ? 10 : -30;
            }
            const label = isAlly
              ? `🩸 Sacrificar aliada ${t.name} (1 dano → compra 1 carta)`
              : `🩸 Causar 1 de dano em ${t.name} (+1 carta)`;
            return { label, target: t, score };
          }),
          { label: 'Não usar (habilidade opcional)', target: null, score: 5 }
        ];
        v59Choose(opts, activePlayer, 'Drácula: drenar sangue e comprar (opcional)', choice => {
          if (choice?.target) { const tPos = choice.target.pos; globalThis.BRMatchedFX?.bloodDrain?.(tPos, nextFighter.pos); globalThis.BRMatchedFX?.heroAbility?.('dracula', nextFighter.pos, 'drain'); v59ApplyDamage(choice.target, 1, 'Habilidade de Drácula', activePlayer); if (!isGameOver) drawCard(nextFighter); }
          finish();
        });
        return true;
      }
    }
    if (nextFighter.id === 'medusa') {
      let enemyParty = [finishedFighter, ...(finishedFighter.sidekicks || []).filter(s => s.hp > 0 && s.pos >= 0)];
      let targetsInZone = enemyParty.filter(target => target.hp > 0 && target.pos >= 0 && shareZone(nextFighter.pos, target.pos));
      if (targetsInZone.length > 0) {
        const options = [...targetsInZone.map(t => ({ label: `${t.name} (${t.hp} PV)`, target: t, score: t.hp === 1 ? 100 : (t.isHero ? 30 : 10) })), { label: 'Não usar a habilidade de Medusa neste turno', target: null, score: -1 }];
        v59Choose(options, activePlayer, 'Medusa: escolha quem recebe 1 de dano', choice => {
          if (choice?.target) { window.BRMatchedFX?.heroAbility('medusa', choice.target.pos, 'gaze'); v59ApplyDamage(choice.target, 1, 'Habilidade da Medusa', activePlayer); }
          finish();
        });
        return true;
      }
    }
    if (typeof brm5RunTurnStartAbility === 'function' && brm5RunTurnStartAbility(nextFighter, finishedFighter, activePlayer, finish)) {
      return true;
    }
    if (typeof brm6RunTurnStartAbility === 'function' && brm6RunTurnStartAbility(nextFighter, finishedFighter, activePlayer, finish)) {
      return true;
    }
  }
  finish();
  return false;
}
function switchTurn() {
  if (!bigfootTurnEndProcessed && !isGameOver) {
    const ending = activePlayer === 1 ? fighter1 : fighter2;
    if (ending?.id === 'bigfoot') {
      bigfootTurnEndProcessed = true;
      brmBigfootTurnEnd(ending, activePlayer, () => {
        if (!isGameOver) checkHandLimitBeforeEndTurn();
      });
      return;
    }
  }
  bigfootTurnEndProcessed = false;
  brmAiLearnSettle();
  if (isGameOver) return; clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); hideCardPreview();
  const finishedFighter = (activePlayer === 1) ? fighter1 : fighter2; const nextFighter = (activePlayer === 1) ? fighter2 : fighter1;
  const secondPlayer = (startingPlayer === 2) ? 1 : 2;
  if (activePlayer === secondPlayer) brmBattleRound++;
  activePlayer = (activePlayer === 1) ? 2 : 1; actionsLeft = 2; interactionState = 'IDLE'; currentManeuverActor = null; maneuverFightersQueue = []; currentManeuverBoostBonus = 0; isSelectingBoostCard = false;
  if (typeof brm5OnTurnStartAuto === 'function') brm5OnTurnStartAuto(nextFighter);
  if (typeof brm6OnTurnStartAuto === 'function') brm6OnTurnStartAuto(nextFighter);
  // V97.8.2: Momentous Shift usa o INÍCIO DO TURNO ATUAL,
  // inclusive para quem defende no turno do adversário.
  // Antes, apenas o jogador ativo recebia a nova referência, e uma defesa
  // podia ativar o valor 5 por movimento realizado no turno anterior.
  [fighter1, fighter2].forEach(fighter => {
    if (!fighter) return;
    [fighter, ...(fighter.sidekicks || [])].forEach(unit => {
      if (unit && unit.hp > 0 && unit.pos >= 0) unit.startTurnPos = unit.pos;
      else if (unit && unit.hp > 0 && unit.vanished) unit.startTurnPos = -1;
    });
  });

  // No Multiplayer Online, a habilidade de início de turno (Medusa, Drácula, Jekyll/Hyde, Homem Invisível)
  // deve abrir NO PC DO PRÓPRIO JOGADOR que está começando o turno, nunca ser decidida pela IA no PC de quem passou a vez.
  if (currentGameMode === 'online' && activePlayer !== onlineMySeat && brmHasPendingTurnStartAbility(nextFighter, finishedFighter)) {
    interactionState = 'ONLINE_TURN_START';
    isProcessingTurn = false;
    setBannerLog(`⏳ Aguardando ${nextFighter.name} resolver habilidade de início de turno (Online)...`, 'sys', true);
    updateArenaUI();
    return;
  }

  brmRunTurnStartAbility();
}
function v59ContinueTurnStart() {
  isProcessingTurn = false; updateArenaUI(); if (checkGameWinner()) return;
  if (currentGameMode === 'solo' && activePlayer === 2) { 
    isProcessingTurn = true; 
    if (actionsLeft > 0) { aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); }
    else { checkHandLimitBeforeEndTurn(); }
  }
}

// V61: ritmo centralizado e persistido em Configurações.
function aiPresentationDelay(kind='action') {
  const delay=window.BRMatchedOptions?.botDelay(kind);
  return Number.isFinite(delay) && delay>=0 ? delay : (kind==='move' ? 1400 : 2000);
}
// V98.2.2: não gastar Chifres de Jackalope olhando apenas a distância.
// O golpe só é taticamente útil quando há uma CASA LEGAL ao alcance de 5
// movimentos (atravessando inimigos) adjacente a um inimigo vivo.
// Inclui a casa atual, pois a carta permite mover ATÉ cinco espaços (zero é legal).
function brmAiJackalopeHornsOpportunity(jack, enemies, playerNum) {
  if (!jack || jack.hp <= 0 || jack.pos < 0) return null;
  const destinations = [jack.pos, ...getValidMoves(jack, 5, playerNum, true)];
  let best = null;
  for (const node of destinations) {
    for (const enemy of enemies) {
      if (!enemy?.obj || enemy.obj.hp <= 0 || enemy.obj.pos < 0) continue;
      if (calcDistance(node, enemy.obj.pos) !== 1) continue;
      const score = (enemy.isHero ? 30 : 10) + (enemy.obj.hp <= 2 ? 50 : 0);
      if (!best || score > best.score) best = {dest:node, target:enemy.obj, score};
    }
  }
  return best;
}

// V97.4 + v5.0.18: Escala de dificuldade renovada (sem antigo Fácil/Médio):
// - 'easy'   (Fácil)   = nível do antigo Difícil (tier 1)
// - 'normal' (Médio)   = nível do antigo Especialista (tier 2)
// - 'hard'   (Difícil) = NOVO nível Mestre acima do Especialista (tier 3)
function brmAiAttackResourcePenalty(card, owner, target, expectedPower, difficulty) {
  if (!card || !owner) return 0;
  const tier = brmAiTier(difficulty);
  let penalty = 0;
  const hp = Math.max(0, Number(target?.obj?.hp) || 0);
  const power = Math.max(0, Number(expectedPower) || 0);
  const overkill = Math.max(0, power - hp);
  // Ataques especiais e valores altos são recursos escassos (todos os 3 novos níveis aplicam economia).
  if (!target?.isHero) {
    penalty += Math.min(36, overkill * (tier >= 3 ? 13 : 11));
    if ((Number(card.val) || 0) >= 5 && hp <= 2) penalty += tier >= 3 ? 32 : 26;
  }
  const defensesRemaining = owner.hand.filter(c => c && (c.type === 'DEFESA' || c.type === 'VERSATIL')).length;
  if (card.type === 'VERSATIL' && defensesRemaining <= 1) {
    penalty += owner.hp <= Math.ceil(owner.maxHp / 2) ? (tier >= 3 ? 58 : 48) : (tier >= 3 ? 28 : 20);
  }
  if (card.name === 'Excalibur!' && !target?.isHero && hp <= 2) penalty += 36;
  // Quando o golpe vence a partida, não economizar.
  if (target?.isHero && hp > 0 && power >= hp) penalty = 0;
  return penalty;
}
function brmAiTier(difficulty) {
  if (difficulty === 'hard') return 3;
  if (difficulty === 'normal' || difficulty === 'expert') return 2;
  return 1;
}
function brmAiChooseArthurBoost(hand, attackIndex, target, expectedPower, difficulty) {
  const tier = brmAiTier(difficulty);
  const candidates = hand.map((card, index) => ({card, index})).filter(({card,index}) =>
    index !== attackIndex && card && card.name !== 'Excalibur!' && card.name !== 'Gaze of Stone' && !card.isFeint);
  if (!candidates.length) return -1;
  const protection = hand.filter(c => c && (c.type === 'DEFESA' || c.type === 'VERSATIL'));
  const safe = candidates.filter(({card}) => !(protection.length === 1 && card === protection[0]));
  if (!safe.length) return -1;
  const hp = Math.max(0, Number(target?.obj?.hp) || 0);
  const power = Math.max(0, Number(expectedPower) || 0);
  // Não desperdiçar uma segunda carta em golpe que já é letal.
  if (hp > 0 && power >= hp) return -1;
  // Caso não esteja em risco, reservar cartas de reforço para outro combate.
  if (hp > power + 5 && hand.length <= (tier >= 3 ? 4 : 3)) return -1;
  const ranked = safe.map(({card,index}) => {
    const boost = Math.max(0, Number(card.boost) || 0);
    const defenseCost = (card.type === 'DEFESA' || card.type === 'VERSATIL') ? (tier >= 3 ? 22 : 18) : 0;
    const overboost = Math.max(0, power + boost - hp);
    const finish = hp > power && power + boost >= hp ? (tier >= 3 ? 65 : 50) : 0;
    return {index, score: finish + Math.min(boost, Math.max(0,hp-power))*12 - overboost*5 - defenseCost};
  }).sort((x,y) => y.score-x.score || x.index-y.index);
  return ranked[0].score > (tier >= 3 ? 15 : 12) ? ranked[0].index : -1;
}
// V98.4.7 — IA Especialista: avalia consequências de uma ação sem
// consultar a mão oculta do adversário e sem alterar regras de combate.
function brmAiExpertAttackAdjustment(card, attacker, target, power, ai, allies, enemies) {
  const hp = Math.max(0, Number(target?.obj?.hp) || 0);
  const lethal = target.isHero && hp > 0 && power >= hp;
  if (lethal) return 240;
  let score = 0;
  const defenseLeft = ai.hand.filter(c=>c && (c.type==='DEFESA' || c.type==='VERSATIL')).length - (card.type==='VERSATIL'?1:0);
  const enemyPressure = enemies.filter(e=>e?.obj?.hp>0 && e?.obj?.pos>=0 &&
    (calcDistance(e.obj.pos,ai.pos)===1 || (getCombatantRange(e)>1 && shareZone(e.obj.pos,ai.pos)))).length;
  if (card.type==='VERSATIL' && defenseLeft<=0 && enemyPressure>0) score -= ai.hp<=Math.ceil(ai.maxHp/2)?115:65;
  if (card.type==='VERSATIL' && defenseLeft===1 && ai.hp<=Math.ceil(ai.maxHp/2)) score -= 18;
  // Não sacrificar uma carta forte por um ajudante quando um golpe mais
  // econômico oferece um resultado semelhante.
  if (!target.isHero && hp<=1) score -= Math.max(0,power-2)*18;
  // Evitar exaustão da mão: com uma carta restante, o ataque deve valer a pena.
  if (ai.hand.length<=2 && !target.isHero && power<3) score -= 24;
  // Atacar o herói prejudicado e manter pressão caso sobre apenas uma ação.
  if (target.isHero) score += Math.max(0, (Number(target.obj.maxHp)||13)-hp)*2;
  return score;
}
function brmAiExpertMoveAdjustment(mover, dest, enemies, ai, eligibleAttack) {
  const living = enemies.filter(e=>e?.obj?.hp>0 && e?.obj?.pos>=0);
  if (!living.length) return 0;
  const inRange = (at, enemy) => calcDistance(at,enemy.obj.pos)===1 ||
    (getCombatantRange(mover)>1 && shareZone(at,enemy.obj.pos));
  const exposed = (at,enemy) => calcDistance(at,enemy.obj.pos)===1 ||
    (getCombatantRange(enemy)>1 && shareZone(at,enemy.obj.pos));
  const threats=living.filter(e=>exposed(dest,e));
  const currentThreats=living.filter(e=>exposed(mover.obj.pos,e));
  let score=0;
  // Uma casa com ataque legal na próxima ação tem valor, mas não vale
  // entregar o herói indefeso a vários atacantes.
  if(eligibleAttack && living.some(e=>inRange(dest,e))) score += 32;
  if(mover.isHero) {
    const hp=Number(mover.obj.hp)||0;
    const low=hp<=Math.ceil((Number(mover.obj.maxHp)||13)/2);
    score -= Math.max(0,threats.length-currentThreats.length)*(low?45:23);
    if(threats.length>=2) score -= low?95:45;
    if(threats.length===0 && currentThreats.length>0 && low) score += 38;
    if(getCombatantRange(mover)>1 && living.some(e=>calcDistance(dest,e.obj.pos)===1)) score -= 28;
  } else if(mover.obj.hp<=1 && threats.length && !eligibleAttack) score-=34;
  // Ao ter poucas ações, preparar uma faixa de ataque no turno seguinte.
  if(eligibleAttack && living.some(e=>!inRange(dest,e) && calcDistance(dest,e.obj.pos)<=2)) score+=5;
  return score;
}

// v5.0.18 — NOVO NÍVEL DIFÍCIL (MESTRE): acima do antigo Especialista.
// Usa somente informações públicas (posições, zonas, Terreno Elevado, PV, tamanho da mão e descartes).
function brmAiMasterAttackAdjustment(card, attacker, target, power, ai, allies, enemies) {
  let score = 0;
  const hp = Math.max(0, Number(target?.obj?.hp) || 0);
  const enemyHero = enemies.find(e => e?.isHero && e.obj?.hp > 0);
  const remActions = typeof actionsLeft === 'number' ? actionsLeft : 1;

  // 1) Aproveita Terreno Elevado (+1 ATK incancelável) em Jardins Suspensos
  if (typeof brm5GetLiveHighGroundBonus === 'function' && attacker?.obj && target?.obj) {
    const hg = brm5GetLiveHighGroundBonus(attacker.obj.pos, target.obj.pos);
    if (hg > 0) score += 24;
  }
  // 2) Valoriza ataques que concedem ação extra ou ataque bônus para combos de pressão
  if (card.extraAction || card.name === 'Brothers in Arms' || card.name === 'Infinite Strikes' || card.name === 'Rain of Arrows') {
    score += target.isHero ? 26 : 12;
  }
  // 3) Com 2+ ações, prepara sequência letal (deixa o herói adversário <= 4 PV para o 2º golpe!)
  if (remActions >= 2 && target.isHero && hp > power && hp - power <= 4 && ai.hand.length >= 3) {
    score += 22;
  }
  // 4) Contra Aquiles: evita despertar a Fúria (+2 ATK) matando Pátroclo se Aquiles ainda está saudável e acessível
  if (!target.isHero && target.owner?.id === 'aquiles' && !target.owner.patroclusFallen && enemyHero && enemyHero.obj.hp > 6) {
    if (power >= hp) score -= 28;
  }
  // 5) Contra Yennenga: se há Arqueiras na mesma zona dela, golpes pequenos drenam a guarda antes da carta pesada
  if (target.isHero && target.owner?.id === 'yennenga') {
    const zoneArchers = (target.owner.sidekicks || []).filter(sk => sk && sk.hp > 0 && sk.pos >= 0 && shareZone(target.obj.pos, sk.pos)).length;
    if (zoneArchers > 0 && power >= 5 && remActions >= 2) score -= 18;
    if (zoneArchers === 0) score += 22;
  }
  // 6) Nunca queimar Finta como ataque medíocre quando o oponente tem pressão de mão
  if (card.isFeint && (!target.isHero || hp > 2)) score -= 35;
  // 7) Pressão quando adversário tem poucas cartas na mão (menos chance de defesa)
  const oppHandLen = (enemyHero?.owner?.hand?.length ?? 4);
  if (target.isHero && oppHandLen <= 2 && power >= 4) score += 24;
  return score;
}

function brmAiMasterMoveAdjustment(mover, dest, enemies, ai, eligibleAttack) {
  const living = enemies.filter(e => e?.obj?.hp > 0 && e?.obj?.pos >= 0);
  if (!living.length) return 0;
  let score = 0;
  const remActions = typeof actionsLeft === 'number' ? actionsLeft : 0;
  const ownRange = getCombatantRange(mover);
  const defCards = ai.hand.filter(c => c && (c.type === 'DEFESA' || c.type === 'VERSATIL')).length;

  // 1) Domínio de Terreno Elevado em Jardins Suspensos (buscar +1 ATK e evitar ficar sob seta inimiga!)
  if (typeof brm5GetLiveHighGroundBonus === 'function') {
    for (const e of living) {
      if (brm5GetLiveHighGroundBonus(dest, e.obj.pos) > 0 && eligibleAttack) score += 28;
      if (brm5GetLiveHighGroundBonus(e.obj.pos, dest) > 0 && mover.isHero) score -= 24;
    }
  }
  // 2) Sem defesa na mão e encerrando o turno: manter distância segura fora do alcance imediato
  const nearest = Math.min(...living.map(e => calcDistance(dest, e.obj.pos)));
  const enemyMeleeAdj = living.some(e => calcDistance(dest, e.obj.pos) === 1);
  if (mover.isHero && remActions <= 0 && defCards === 0) {
    if (nearest >= 3) score += 34;
    else if (enemyMeleeAdj) score -= 42;
  }
  // 3) Sinergias táticas específicas dos heróis da Beta 5.0
  if (ai.id === 'yennenga') {
    const archers = (ai.sidekicks || []).filter(sk => sk && sk.hp > 0 && sk.pos >= 0);
    if (mover.isHero && archers.some(a => shareZone(dest, a.pos))) score += 24;
    if (!mover.isHero && ai.pos >= 0 && shareZone(dest, ai.pos)) score += 26;
  }
  if (ai.id === 'sun_wukong' && !mover.isHero) {
    // Clones cercam o herói adversário para potencializar Golpes Infinitos e travar fuga
    const oppHero = living.find(e => e.isHero);
    if (oppHero && calcDistance(dest, oppHero.obj.pos) === 1) score += 28;
  }
  if (ai.id === 'maria_sangrenta' && mover.isHero && remActions <= 0 && ai.hand.length === 3) {
    // Protege a configuração de 3 cartas para abrir o próximo turno com 3 ações
    if (nearest >= 2 && nearest <= 3) score += 22;
  }
  // 4) Evitar que arqueiros encostem sem necessidade em inimigos corpo a corpo
  if (ownRange > 1 && enemyMeleeAdj && nearest === 1) score -= 20;
  return score;
}
// V98.2.3: os modelos aprendidos apenas desempatarão/ajustarão escores
// de jogadas já validadas. Sem acesso à mão oculta do jogador humano.
function brmAiLearnBonus(hero, kind, context, difficulty) {
  return window.BRMatchedLearning?.bonus(hero, kind, context, difficulty) || 0;
}
// Risco de posição usa APENAS combatentes e alcance já visíveis no tabuleiro.
function brmAiVisiblePositionRisk(ai, opponent) {
  if (!ai || !opponent || ai.hp <= 0 || ai.pos < 0) return 0;
  const enemies=[opponent,...(opponent.sidekicks||[])].filter(u=>u&&u.hp>0&&u.pos>=0);
  const threatAt=(unit, pos)=>enemies.reduce((total,e)=>{
    const dist=calcDistance(pos,e.pos);
    const range=getCombatantRange({obj:e,isHero:e===opponent,owner:opponent});
    return total+((dist===1||(range>1&&shareZone(pos,e.pos)))?1:0);
  },0);
  const heroRisk=threatAt(ai,ai.pos)*(ai.hp<=Math.ceil(ai.maxHp/3)?2:1);
  const allyRisk=(ai.sidekicks||[]).filter(u=>u.hp>0&&u.pos>=0)
    .reduce((total,u)=>total+(u.hp<=2?0.7:0.35)*threatAt(u,u.pos),0);
  return Math.min(10,heroRisk+allyRisk);
}
function brmAiLearningMetrics() {
  return {positionRisk:brmAiVisiblePositionRisk(fighter2,fighter1)};
}
function brmAiLearnStart(hero, kind, context) {
  if (currentGameMode !== 'solo' || activePlayer !== 2) return;
  window.BRMatchedLearning?.start(hero, kind, context, fighter2, fighter1, brmAiLearningMetrics());
}
function brmAiLearnSettle() {
  if (currentGameMode === 'solo' && fighter2?.id)
    window.BRMatchedLearning?.settle(fighter2, fighter1, brmAiLearningMetrics());
}
// V98.4.6: oportunidade de finalização baseada apenas em lutadores visíveis
// e cartas da própria mão do bot. Não lê cartas ocultas do adversário.
function brmAiHasFinishingAttack(ai, ownUnits, enemyUnits) {
  const enemyHeroes = enemyUnits.filter(t => t.isHero && t.obj?.hp > 0 && t.obj.pos >= 0);
  if (!enemyHeroes.length) return false;
  return ai.hand.some(card => {
    if (!card || (card.type !== 'ATAQUE' && card.type !== 'VERSATIL')) return false;
    return ownUnits.some(attacker => {
      if (!(card.who === 'ANY' || (card.who === 'HERO' && attacker.isHero) || (card.who === 'SIDEKICK' && !attacker.isHero))) return false;
      return enemyHeroes.some(target => {
        if (!canAttack(attacker, target)) return false;
        let power = Number(card.val) || 0;
        if (card.isMomentous && attacker.obj.pos !== attacker.obj.startTurnPos) power = 5;
        if (card.bonusVsHero) power = Math.max(power, 5);
        power += aliceSizeCombatBonus(ai, attacker, 'attack');
        if (card.isVoyage && ai.id === 'sinbad') power += countVoyages(ai);
        return power >= target.obj.hp;
      });
    });
  });
}

function runAiTurn() {
  // V29: timers de efeitos podem sobreviver à troca de fases. Não permitir
  // decisões da IA fora do próprio turno, com ações esgotadas ou fora de IDLE.
  if (isGameOver || currentGameMode !== 'solo' || activePlayer !== 2 || actionsLeft <= 0 || interactionState !== 'IDLE' || !document.getElementById('arena-screen')?.classList.contains('active')) {
    isProcessingTurn = false; return;
  }
  brmAiLearnSettle();
  clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); isProcessingTurn = true;
  const ai = (activePlayer === 1) ? fighter1 : fighter2; const player = (activePlayer === 1) ? fighter2 : fighter1;
  let myFighters = getAllMyFighters(activePlayer); let enemyFighters = getAllMyFighters(activePlayer === 1 ? 2 : 1);

  const aiDifficulty = window.BRMatchedOptions?.getDifficulty() || 'normal';
  const hasLegalAttackNow = ai.hand.some(c => c && brm3CardFormAllowed(c, ai) && (c.type === 'ATAQUE' || c.type === 'VERSATIL') && myFighters.some(a =>
    (c.who === 'ANY' || (c.who === 'HERO' && a.isHero) || (c.who === 'SIDEKICK' && !a.isHero)) && enemyFighters.some(e => canAttack(a, e))));
  const hasHeroAttackNow = ai.hand.some(c => c && brm3CardFormAllowed(c, ai) && (c.type === 'ATAQUE' || c.type === 'VERSATIL') && (c.who === 'ANY' || c.who === 'HERO') &&
    myFighters.some(a => a.isHero && enemyFighters.some(e => canAttack(a, e))));
  const hasAttackInHand = ai.hand.some(x => x && brm3CardFormAllowed(x, ai) && (x.type === 'ATAQUE' || x.type === 'VERSATIL'));

  let schemaIdx = -1;
  let bestSchemaScore = 0;
  for (let i = 0; i < ai.hand.length; i++) {
    const c = ai.hand[i];
    if (!c || c.type !== 'ESQUEMA' || !brm3CardFormAllowed(c, ai)) continue;
    const validAtks = myFighters.filter(f => c.who === 'ANY' || (c.who === 'HERO' && f.isHero) || (c.who === 'SIDEKICK' && !f.isHero));
    if (validAtks.length === 0) continue;
    let sScore = 0;
    if (c.heal && ai.hp <= ai.maxHp - c.heal) sScore = Math.max(sScore, ai.hp <= Math.floor(ai.maxHp / 2) ? 65 : 28);
    if (c.searchExcalibur && ai.id === 'arthur') {
      const alreadyHasExcal = ai.hand.some(x => x.name === 'Excalibur!');
      if (!alreadyHasExcal) sScore = Math.max(sScore, 70);
    }
    if (c.reviveHarpia && ai.sidekicks && ai.sidekicks.some(s => s.hp <= 0)) sScore = Math.max(sScore, 52);
    if (c.isWingedFrenzy && myFighters.length > 0) sScore = Math.max(sScore, hasLegalAttackNow ? 12 : 34);
    // V98.2.1: a IA deve saber quando gastar os esquemas do Pé Grande.
    // Nunca escolher Chifres caso o Jackalope já tenha sido derrotado.
    if (ai.id === 'bigfoot' && c.isJackalopeHorns) {
      const jack = (ai.sidekicks || []).find(s => s.hp > 0 && s.pos >= 0);
      const opp = jack ? brmAiJackalopeHornsOpportunity(jack, enemyFighters, activePlayer) : null;
      if (opp) sScore = Math.max(sScore, opp.score >= 60 ? 85 : 58);
    }
    if (ai.id === 'bigfoot' && c.isBigfootTreeCrash) {
      if (ai.hp > 0 && ai.pos >= 0) {
        const near = enemyFighters.some(e => calcDistance(ai.pos, e.obj.pos) <= 2);
        const canReach = enemyFighters.some(e => calcDistance(ai.pos, e.obj.pos) > 2 && calcDistance(ai.pos, e.obj.pos) <= 6);
        const threatened = ai.hp <= Math.ceil(ai.maxHp / 3) && near;
        if (threatened) sScore = Math.max(sScore, 48);
        else if (canReach && hasAttackInHand && !hasLegalAttackNow && actionsLeft >= 2) sScore = Math.max(sScore, 44);
        else if (canReach && !hasAttackInHand) sScore = Math.max(sScore, 26);
      }
    }
    // Robin Hood: Roubo dos Ricos gera pressão de mão sem gastar posicionamento.
    if (ai.id === 'robinhood' && c.isRobinSteal && ai.deck.length > 0 && ai.hand.length <= 5) {
      sScore = Math.max(sScore, ai.hand.length <= 3 ? 54 : 36);
    }
    if (c.toggleSize && ai.id === 'alice') {
      // Alice: evitar mudar de GIGANTE para PEQUENA logo antes de um ataque pronto!
      if (ai.size === 'SMALL' && (hasHeroAttackNow || actionsLeft >= 2)) sScore = Math.max(sScore, 46);
      else if (ai.size === 'BIG' && !hasHeroAttackNow && (ai.hp <= 7 || c.draw)) sScore = Math.max(sScore, 34);
      else if (ai.size === 'BIG' && hasHeroAttackNow) sScore = 0;
      else if (c.draw && ai.hand.length <= 4) sScore = Math.max(sScore, 28);
    }
    if (c.isProphecyNew && ai.deck.length > 0 && ai.hand.length <= 5) sScore = Math.max(sScore, 42);
    if (c.name === 'Command the Storms' && myFighters.length > 0) sScore = Math.max(sScore, hasLegalAttackNow ? 0 : 22);
    if (c.isRestlessSpirits) {
      const merlin = (ai.sidekicks || []).find(s => s.name === 'Merlin' && s.hp > 0 && s.pos >= 0);
      if (merlin) {
        let maxHits = 0, lethalHit = false;
        BOARD_NODES.filter(n => shareZone(merlin.pos, n.id)).forEach(n => {
          BOARD_NODES.filter(o => calcDistance(o.id, n.id) === 1).forEach(o => {
            const hitUnits = enemyFighters.filter(e => e.obj.pos === n.id || e.obj.pos === o.id);
            if (hitUnits.length > maxHits) maxHits = hitUnits.length;
            if (hitUnits.some(e => e.obj.hp <= 2)) lethalHit = true;
          });
        });
        if (maxHits > 0) sScore = Math.max(sScore, 44 + maxHits * 18 + (lethalHit ? 28 : 0));
      }
    }
    if (c.directDmg) {
      const hitTargets = enemyFighters.filter(enemy => validAtks.some(atk => shareZone(atk.obj.pos, enemy.obj.pos)));
      if (hitTargets.length) {
        const kills = hitTargets.some(e => e.obj.hp <= c.directDmg);
        const hitsHero = hitTargets.some(e => e.isHero);
        sScore = Math.max(sScore, 48 + (hitsHero ? 16 : 0) + (kills ? 34 : 0));
      }
    }
    if ((!hasAttackInHand || ai.hand.length <= 4) && (c.draw || c.extraAction)) {
      sScore = Math.max(sScore, ai.hand.length <= 2 ? 50 : 32);
    }
    // Beta 3.0 (Becos e Brumas): pontuação tática dos esquemas respeitando pré-condições.
    if (ai.id === 'invisible') {
      const onFog = (ai.fogNodes || []).includes(ai.pos);
      if (c.name === 'Reign of Terror' && onFog && enemyFighters.length) sScore = Math.max(sScore, enemyFighters.some(e => e.obj.hp <= 2) ? 90 : 58);
      if (c.name === 'Rolling Fog' && (ai.fogNodes || []).length) sScore = Math.max(sScore, 38);
      if (c.name === 'Step Lightly') {
        const adjEnemy = enemyFighters.some(e => calcDistance(ai.pos, e.obj.pos) === 1);
        if (adjEnemy) sScore = Math.max(sScore, onFog ? 82 : 42);
      }
      if (c.name === 'Vanish' && (actionsLeft === 1 || ai.hp <= 7)) sScore = Math.max(sScore, ai.hp <= 6 ? 68 : 40);
    }
    if (ai.id === 'dracula') {
      if (c.name === 'Mistform') sScore = Math.max(sScore, hasLegalAttackNow ? 22 : 48);
      if (c.name === 'Prey Upon') {
        const adjCount = enemyFighters.filter(e => calcDistance(ai.pos, e.obj.pos) === 1).length;
        if (adjCount > 0) sScore = Math.max(sScore, 45 + adjCount * 18 + (ai.hp < ai.maxHp ? 14 : 0));
      }
      if (c.name === 'Ravening Seduction') {
        const liveSisters = (ai.sidekicks || []).filter(sk => sk.hp > 0 && sk.pos >= 0);
        if (liveSisters.length && enemyFighters.length) sScore = Math.max(sScore, 46);
      }
      if (c.name === 'Baptism of Blood' && (ai.sidekicks || []).some(sk => sk.hp <= 0 || sk.pos < 0)) sScore = Math.max(sScore, 56);
    }
    if (ai.id === 'sherlock') {
      if (c.name === 'Administer Aid' && (ai.hp < ai.maxHp || ai.hand.length <= 4)) sScore = Math.max(sScore, 44);
      if (c.name === 'Master of Disguise' && player.hp > 0 && player.pos >= 0) sScore = Math.max(sScore, player.hp <= 1 ? 95 : 42);
      if (c.name === 'Eliminate the Impossible' && player.hand.length > 0) sScore = Math.max(sScore, 52);
      if (c.name === 'Confirm Suspicion' && player.hand.length > 0) sScore = Math.max(sScore, 44);
    }
    if (ai.id === 'jekyll') {
      if (c.name === 'Pure Evil') {
        const canHit = BOARD_NODES.some(n => (n.id === ai.pos || !isNodeOccupied(n.id)) && shareZone(ai.pos, n.id) && enemyFighters.some(e => calcDistance(n.id, e.obj.pos) === 1));
        if (canHit) sScore = Math.max(sScore, 66);
      }
      if (c.name === 'Strange Case' && ai.deck.length > 0 && enemyFighters.some(e => calcDistance(ai.pos, e.obj.pos) === 1)) sScore = Math.max(sScore, 62);
      if (c.name === 'Calming Research' && (ai.hp <= ai.maxHp - 2 || ai.hand.length <= 3)) sScore = Math.max(sScore, 48);
    }
    // Beta 4.0 — Beowulf & Chapeuzinho Vermelho: pontuação tática dos esquemas
    if (ai.id === 'beowulf') {
      const r = brm4GetRage(ai);
      if (c.name === 'Vigor and Courage' && player.hand.length > 0) sScore = Math.max(sScore, r < 3 ? 58 : 34);
      if (c.name === 'Golden Drinking Horn' && r >= 1) sScore = Math.max(sScore, (ai.hp <= ai.maxHp - 2 || ai.hand.length <= 3) ? 56 + r * 6 : 30 + r * 4);
      if (c.name === 'Remnant of Valor') {
        const wiglaf = (ai.sidekicks || []).find(s => s.hp > 0 && s.pos >= 0);
        if (wiglaf) {
          const adjEnemies = enemyFighters.filter(e => calcDistance(wiglaf.pos, e.obj.pos) === 1).length;
          const adjBeo = calcDistance(wiglaf.pos, ai.pos) === 1 && ai.hp > 3;
          if (adjEnemies > 0 || adjBeo) sScore = Math.max(sScore, 36 + adjEnemies * 20 + (adjBeo ? 22 : 0));
        }
      }
    }
    if (ai.id === 'littlered') {
      if (c.name === 'A Grimm Tale') {
        const hasWolf = brm4BasketMatches(ai, 'lobo');
        const healVal = hasWolf ? 4 : 2;
        if (ai.hp <= ai.maxHp - 2) sScore = Math.max(sScore, (ai.hp <= 8 ? 66 : 38) + (hasWolf ? 18 : 0));
        else if (ai.hp <= ai.maxHp - 1 && healVal >= 4) sScore = Math.max(sScore, 24);
      }
      if (c.name === 'Into the Woods') sScore = Math.max(sScore, hasLegalAttackNow ? 26 : 52);
      if (c.name === 'Never Leave the Path') {
        const topIcon = brm4GetLittleRedBasketIcon(ai);
        const zoneEnemies = enemyFighters.filter(e => shareZone(ai.pos, e.obj.pos)).length;
        if (topIcon === 'laminas' && zoneEnemies > 0) sScore = Math.max(sScore, 52 + zoneEnemies * 22);
        else if (topIcon === 'flor' && ai.hand.length <= 5) sScore = Math.max(sScore, 58);
        else if (topIcon === 'lobo') sScore = Math.max(sScore, hasLegalAttackNow ? 28 : 54);
        else if (topIcon === 'curinga') sScore = Math.max(sScore, zoneEnemies > 0 ? 68 : 54);
      }
    }
    if (typeof brm5AiScoreScheme === 'function') {
      sScore = Math.max(sScore, brm5AiScoreScheme(ai, player, c, myFighters, enemyFighters));
    }
    if (typeof brm6AiScoreScheme === 'function') {
      sScore = Math.max(sScore, brm6AiScoreScheme(ai, player, c, myFighters, enemyFighters));
    }
    if (sScore > 0) {
      sScore += brmAiLearnBonus(ai.id, 'scheme', c.name, aiDifficulty);
      if (sScore > bestSchemaScore) { bestSchemaScore = sScore; schemaIdx = i; }
    }
  }
  // Todos os 3 níveis atuais (Fácil=ex-Difícil, Médio=ex-Especialista, Difícil=Mestre) não desperdiçam finalização em esquema.
  const aiTier = brmAiTier(aiDifficulty);
  const finishingAttackAvailable = brmAiHasFinishingAttack(ai, myFighters, enemyFighters);
  if (aiTier >= 2 && schemaIdx >= 0) {
    const scheme = ai.hand[schemaIdx];
    const essential = !!(scheme.heal && ai.hp <= Math.floor(ai.maxHp / 2)) || !!scheme.isJackalopeHorns || !!scheme.directDmg || !!scheme.isRestlessSpirits || !!scheme.searchExcalibur;
    if (hasLegalAttackNow && !essential && bestSchemaScore < (aiTier >= 3 ? 60 : 55)) schemaIdx = -1;
  }
  const schemeSkipChance = aiTier >= 3 ? 0 : (aiTier === 2 ? 0.05 : 0.10);
  if (schemaIdx >= 0 && !finishingAttackAvailable && Math.random() > schemeSkipChance - brmAiLearnBonus(ai.id, 'scheme', ai.hand[schemaIdx].name, aiDifficulty)/120) { brmAiLearnStart(ai.id, 'scheme', ai.hand[schemaIdx].name); tempAttackCardIdx = schemaIdx; playCardAction(schemaIdx); return; }

  let bestAtk = -1; let bestAttacker = null; let bestTarget = null; let bestAtkScore = -999; let bestAtkEffVal = 0;
  for(let i = 0; i < ai.hand.length; i++) {
    let c = ai.hand[i];
    if(c && brm3CardFormAllowed(c,ai) && (c.type === 'ATAQUE' || c.type === 'VERSATIL')) {
      let validAtks = myFighters.filter(f => c.who === 'ANY' || (c.who === 'HERO' && f.isHero) || (c.who === 'SIDEKICK' && !f.isHero));
      for(let atk of validAtks) {
        for(let tgt of enemyFighters) {
          if(canAttack(atk, tgt)) {
            let effVal = c.val || 0;
            if (c.isMomentous && atk.obj.pos !== atk.obj.startTurnPos) effVal = 5;
            if (c.bonusVsHero && tgt.isHero) effVal = 5;
            effVal += aliceSizeCombatBonus(ai, atk, 'attack');
            if (c.isVoyage && ai.id === 'sinbad') effVal += countVoyages(ai);
            if (c.isRobinAmbush) effVal += 2; // valor esperado com BOOST da carta descartada
            // Beta 4.0 — avaliação de ataque para Beowulf & Chapeuzinho Vermelho
            if (ai.id === 'beowulf') {
              const r = brm4GetRage(ai);
              if (c.name === 'Epic Poem') effVal += Math.min(3, r + 1);
              if (c.name === 'The War-King') effVal += r * 2;
              if (c.name === 'The Ancient Heirloom' && r >= 2) effVal = 5;
            }
            if (ai.id === 'littlered') {
              if (c.name === 'Long Have I Sought You' && calcDistance(atk.obj.pos, tgt.obj.pos) === 1) effVal = 6;
              if (c.name === 'Stones in the Belly' && brm4BasketMatches(ai, 'laminas') && player.hand.length > 0) effVal += 2;
              if (c.name === 'Once Upon a Time' && brm4BasketMatches(ai, 'laminas')) effVal += 3;
            }
            if (typeof brm5AiAttackBonus === 'function') effVal += brm5AiAttackBonus(ai, atk, tgt, c);
            if (typeof brm6AiAttackBonus === 'function') effVal += brm6AiAttackBonus(ai, atk, tgt, c);
            // Cartas que não causam dano imediato não devem ser tratadas
            // como golpes certeiros na heurística de finalização.
            effVal = Math.max(0, Number(effVal) || 0);
            const guaranteedExtraDmg = (c.damageOpposingFighter || 0) + (c.adjDmgAfter && calcDistance(atk.obj.pos, tgt.obj.pos) === 1 ? c.adjDmgAfter : 0);

            let score = effVal * 10 + guaranteedExtraDmg * 8;
            if (tgt.isHero) { score += 25; if (c.bonusDmg) score += 45; } else { if (c.name === 'Excalibur!' || c.bonusDmg) score -= 55; }
            if (c.isFeint && tgt.obj.hp > 2) score -= 25;
            // Efeitos táticos exclusivos dos heróis (sem ler cartas ocultas do adversário)
            if (c.isRobinAmbush) score += tgt.isHero ? 24 : 8;
            if (c.isRobinRobbery) score += tgt.isHero ? 36 : (tgt.obj.hp > 1 ? 20 : -8);
            if (c.isRobinDisarming && tgt.isHero) score += ai.hand.length <= 4 ? 22 : 12;
            if (c.isRobinSnark && calcDistance(atk.obj.pos, tgt.obj.pos) === 1) score += 14;
            if (c.isRobinWily) {
              const adjEnemies = enemyFighters.filter(e => e.obj.hp > 0 && calcDistance(e.obj.pos, atk.obj.pos) === 1);
              score += adjEnemies.length * 16 + adjEnemies.filter(e => e.obj.hp === 1).length * 14;
            }
            if (c.isBigfootSavagery) {
              const adjEnemies = enemyFighters.filter(e => e.obj.hp > 0 && calcDistance(e.obj.pos, atk.obj.pos) === 1);
              const adjAllies = myFighters.filter(a => a.obj !== atk.obj && a.obj.hp > 0 && calcDistance(a.obj.pos, atk.obj.pos) === 1);
              score += adjEnemies.length * 14 - adjAllies.filter(a => a.obj.hp <= 2).length * 18;
            }
            if (c.isBigfootDisengage) score += 12;
            if (c.canBoostAtk && tgt.isHero && ai.hand.length >= 3) score += 12;
            if ((c.discardOpponent || c.randomDiscardOpponent || c.isSnickerSnack) && tgt.isHero) score += 14;
            // Reservar efeitos fortes para o herói quando restam vários ajudantes.
            if (!tgt.isHero && c.val >= 5 && tgt.obj.hp <= 1) score -= 24;
            if (tgt.obj.hp <= effVal + guaranteedExtraDmg) score += 45;
            if (tgt.obj.hp <= 2 && c.val >= 5) score -= 12;
            if ((c.isRegroup || c.isRegroupNew) && ai.hand.length >= 6) score -= 15;
            if (c.isAidChosen) score += 20;
            // Gastar força 6 contra ajudante de 1 PV é desperdício,
            // salvo quando for a única jogada legal disponível.
            if (!tgt.isHero && effVal > tgt.obj.hp) score -= Math.min(42,(effVal-tgt.obj.hp)*9);
            // Preservar a última defesa, sobretudo quando o herói está vulnerável.
            const remainingDefense = ai.hand.filter((item,j) => j!==i && (item.type==='DEFESA' || item.type==='VERSATIL')).length;
            if (c.type==='VERSATIL' && remainingDefense===0 && ai.hp <= Math.ceil(ai.maxHp/2)) score -= 32;
            // Ataque capaz de vencer a partida merece prioridade mesmo com carta valiosa.
            if (tgt.isHero && tgt.obj.hp <= effVal + guaranteedExtraDmg) score += 45; 
            
            // Nova escala v5.0.18:
            // Tier 1 (Fácil = antigo Difícil): foco forte em nocaute e pressão no herói.
            // Tier 2 (Médio = antigo Especialista): soma brmAiExpertAttackAdjustment.
            // Tier 3 (Difícil = Mestre): soma Especialista + brmAiMasterAttackAdjustment!
            if (tgt.obj.hp <= effVal + guaranteedExtraDmg) score += 75;
            if (tgt.isHero) score += 18;
            if (aiTier >= 2) score += brmAiExpertAttackAdjustment(c, atk, tgt, effVal, ai, myFighters, enemyFighters);
            if (aiTier >= 3) score += brmAiMasterAttackAdjustment(c, atk, tgt, effVal, ai, myFighters, enemyFighters);
            score -= brmAiAttackResourcePenalty(c, ai, tgt, effVal, aiDifficulty);
            score += brmAiLearnBonus(ai.id, 'attack', c.name, aiDifficulty);
            if (score > bestAtkScore) { bestAtkScore = score; bestAtk = i; bestAttacker = atk; bestTarget = tgt; bestAtkEffVal = effVal; }
          }
        }
      }
    }
  }
  if (bestAtk !== -1 && bestAtkScore > 0) { 
      brmAiLearnStart(ai.id, 'attack', ai.hand[bestAtk].name);
      tempAttackCardIdx = bestAtk; tempAttacker = bestAttacker; tempTarget = bestTarget; 
      if (ai.id === 'arthur' && tempAttacker.isHero && ai.hand.length > 1) {
          const boostIndex = brmAiChooseArthurBoost(ai.hand, tempAttackCardIdx, tempTarget, bestAtkEffVal || (Number(ai.hand[tempAttackCardIdx]?.val) || 0), aiDifficulty);
          if (boostIndex >= 0) { pendingArthurBoostCard = ai.hand.splice(boostIndex, 1)[0]; if (boostIndex < tempAttackCardIdx) tempAttackCardIdx--; window.BRMatchedFX?.heroAbility('arthur', ai.pos, 'boost'); addBattleLog(`⚡ IA Arthur preparou um Reforço!`, 'p2'); }
      }
      processCombatLogic(); return; 
  }

  brmAiLearnStart(ai.id, 'maneuver', ai.hp <= Math.ceil(ai.maxHp/3) ? 'retreat' : 'approach');
  actionsLeft--; if (typeof brm5RecordActionTaken === 'function') brm5RecordActionTaken(ai); addBattleLog(`[AÇÃO] A IA iniciou uma Manobra e comprou 1 carta.`, 'p2');
  const survived = drawCard(ai, true); if (!survived || checkGameWinner()) { isProcessingTurn = false; return; }
  performAiManeuvers(0, myFighters, enemyFighters);
}

// V29: heurística central e testável de destino. Escolhe em função dos
// combatentes INIMIGOS vivos, não apenas da posição do herói adversário.
function aiScoreManeuverDestination(mover, destNode, enemies, ai) {
  // V98.2.7: dificuldade definida aqui, nao apenas dentro de runAiTurn.
  const aiDifficulty = window.BRMatchedOptions?.getDifficulty?.() || 'normal';
  const targets = enemies.filter(e => e.obj && e.obj.hp > 0 && e.obj.pos >= 0);
  if (!targets.length) return 0;
  const ownRange = getCombatantRange(mover);
  const eligibleAttack = ai.hand.some(c => c && (c.type === 'ATAQUE' || c.type === 'VERSATIL') &&
    (c.who === 'ANY' || (mover.isHero && c.who === 'HERO') || (!mover.isHero && c.who === 'SIDEKICK')));
  const distances = targets.map(t => calcDistance(destNode, t.obj.pos));
  const nearest = Math.min(...distances);
  // V96.16: cada inimigo é avaliado por sua distância real. O menor
  // valor agregado não pode validar um alvo diferente, sobretudo ao usar
  // ataques à distância e casas com zonas sobrepostas.
  const attackable = targets.some(t => {
    const distance = calcDistance(destNode, t.obj.pos);
    return distance < 99 && (distance === 1 || (ownRange > 1 && shareZone(destNode,t.obj.pos)));
  });
  const currentNearest = Math.min(...targets.map(t => calcDistance(mover.obj.pos,t.obj.pos)));
  const remainingActions = typeof actionsLeft === 'number' ? actionsLeft : 0;
  const threats = targets.filter(t => calcDistance(t.obj.pos,destNode)===1 ||
    (getCombatantRange(t)>1 && shareZone(t.obj.pos,destNode)));
  const sharedWithEnemy = targets.some(t => shareZone(destNode, t.obj.pos));
  const enemyHero = targets.find(t => t.isHero);

  const retreat = ai.hp <= Math.max(3, Math.floor(ai.maxHp / 3)) && mover.isHero && ai.deck.length > 2;
  if (retreat) {
    // Quando em perigo, a IA prioriza sair do alcance real (inclusive zonas de arqueiros)
    // e aumentar distância, preservando opção segura de contra-ataque à distância.
    let retreatScore = nearest * 12 - threats.length * 18 + (attackable && ownRange > 1 && nearest > 1 ? 16 : 0);
    if (ai.id === 'bigfoot' && !sharedWithEnemy) retreatScore += 22;
    if (enemyHero?.obj?.id === 'medusa' && !shareZone(destNode, enemyHero.obj.pos)) retreatScore += 14;
    return retreatScore;
  }
  let score = (currentNearest-nearest)*8 - nearest*2;
  if (eligibleAttack && attackable) score += 55;
  if (!eligibleAttack && !mover.isHero && attackable) score += 8;
  if (destNode === mover.obj.pos && eligibleAttack && attackable) score += 5;
  const aiTier = brmAiTier(aiDifficulty);
  // Passivas de zona dos heróis (ativas em todos os 3 níveis: Fácil=ex-Difícil, Médio=ex-Especialista, Difícil=Mestre):
  if (mover.isHero) {
    if (ai.id === 'bigfoot' && (remainingActions <= 0 || !eligibleAttack) && !sharedWithEnemy) {
      score += 34; // garante a compra grátis no fim do turno do Pé Grande
    }
    if (ai.id === 'medusa' && sharedWithEnemy && nearest > 1) {
      score += 18; // prepara o dano de início de turno da Medusa mantendo distância segura
    }
    if (enemyHero?.obj?.id === 'medusa' && remainingActions <= 0 && shareZone(destNode, enemyHero.obj.pos) && nearest > 1) {
      score -= 14; // evita dar 1 de dano grátis à Medusa sem pressioná-la de perto
    }
    if (ownRange > 1 && nearest === 1 && targets.some(t => getCombatantRange(t) === 1 && calcDistance(t.obj.pos, destNode) === 1)) {
      score -= 22; // arqueiros (Robin Hood / Medusa) evitam colar em lutadores corpo a corpo
    }
  }
  // Evitar sacrificar ajudantes com pouca vida quando outra casa é segura.
  if (!mover.isHero && mover.obj.hp <= 2) {
    const exposed=threats.length > 0;
    if (exposed) score -= (aiTier >= 3 ? 36 : 30);
  }
  // Avaliar ameaças usando apenas alcance, posições e zonas visíveis.
  // A IA não sabe quais cartas o jogador guarda na mão.
  if (mover.isHero && mover.obj.hp <= Math.ceil(mover.obj.maxHp/3) && threats.length) score -= 35;
  {
    const currentThreats = targets.filter(t => calcDistance(t.obj.pos,mover.obj.pos)===1 ||
      (getCombatantRange(t)>1 && shareZone(t.obj.pos,mover.obj.pos))).length;
    // Fugir de cercos reais; não fugir só por existir uma peça distante.
    if (mover.isHero) {
      score -= Math.max(0, threats.length - currentThreats) * (ai.hp <= Math.ceil(ai.maxHp/2) ? 32 : 16);
      if (threats.length >= 2) score -= ai.hp <= Math.ceil(ai.maxHp/2) ? 50 : 22;
      // Arqueiros precisam manter pressão à distância, evitando adjacência
      // quando a casa atual já oferece um ataque legal.
      if (ownRange > 1 && eligibleAttack && attackable && nearest > 1) score += 22;
      if (ownRange > 1 && nearest === 1 && targets.some(t => getCombatantRange(t)===1 && calcDistance(t.obj.pos,destNode)===1)) score -= 16;
    }
    if (!mover.isHero && mover.obj.hp === 1 && threats.length && !attackable) score -= 28;
  }
  if (aiTier >= 2) score += brmAiExpertMoveAdjustment(mover,destNode,targets,ai,eligibleAttack);
  if (aiTier >= 3) score += brmAiMasterMoveAdjustment(mover,destNode,targets,ai,eligibleAttack);
  return score + brmAiLearnBonus(ai.id, 'maneuver', retreat ? 'retreat' : 'approach', window.BRMatchedOptions?.getDifficulty());
}
// =========================================================================
// v5.0.16 — IA TÁTICA EM HEOROT: ABRIR PORTAS (-1 MOV) & FECHAR PORTAS (0 MOV)
// =========================================================================
function brm4AiPlanDoorManeuver(mover, maxDist, enemyFighters, ai, baseDest, baseScore) {
  let best = { openDoor: null, midPos: null, dest: baseDest, score: baseScore };
  const activeDoors = brm4GetActiveDoors();
  if (!activeDoors.length || !brm4ClosedDoors || brm4ClosedDoors.size === 0 || maxDist < 1) {
    return best;
  }
  const startPos = mover.obj.pos;
  const liveEnemies = enemyFighters.filter(e => e.obj && e.obj.hp > 0 && e.obj.pos >= 0);
  if (!liveEnemies.length) return best;

  const baseNearestDist = Math.min(...liveEnemies.map(e => calcDistance(baseDest, e.obj.pos)));
  // Rotas legais atuais (com portas fechadas) até casas adjacentes a alguma porta fechada
  const routesBefore = (typeof getLegalMovementRoutes === 'function')
    ? getLegalMovementRoutes(mover.obj, maxDist, activePlayer)
    : new Map();
  const reachableWithSteps = new Map();
  reachableWithSteps.set(startPos, 0);
  for (const [nodeId, path] of routesBefore.entries()) {
    const steps = Math.max(0, (path?.length || 1) - 1);
    if (steps <= maxDist - 1) reachableWithSteps.set(nodeId, steps);
  }
  // Fallback caso getLegalMovementRoutes não esteja disponível em algum harness
  if (reachableWithSteps.size === 1 && maxDist > 1) {
    const vm = getValidMoves(mover.obj, maxDist - 1, activePlayer);
    for (const id of vm) {
      const d = calcDistance(startPos, id);
      if (d <= maxDist - 1) reachableWithSteps.set(id, d);
    }
  }

  const savedPos = mover.obj.pos;
  for (const door of activeDoors) {
    if (!brm4ClosedDoors.has(door.id) || !Array.isArray(door.edges)) continue;
    // Casas alcançáveis (com >= 1 mov sobrando para abrir) que tocam esta porta
    const doorTouchNodes = new Set();
    for (const [a, b] of door.edges) { doorTouchNodes.add(a); doorTouchNodes.add(b); }
    const candidates = [];
    for (const [nodeId, steps] of reachableWithSteps.entries()) {
      if (doorTouchNodes.has(nodeId) && steps <= maxDist - 1) {
        candidates.push({ nodeId, remAfterOpen: maxDist - steps - 1 });
      }
    }
    if (!candidates.length) continue;

    // Simula abrir a porta temporariamente (sempre restaura no finally)
    brm4ClosedDoors.delete(door.id);
    rebuildGraph();
    try {
      for (const cand of candidates) {
        mover.obj.pos = cand.nodeId;
        const nextMoves = cand.remAfterOpen > 0
          ? getValidMoves(mover.obj, cand.remAfterOpen, activePlayer)
          : [];
        const destPool = [cand.nodeId, ...nextMoves];
        for (const destNode of destPool) {
          // Restaura pos original durante a pontuação para manter referência coerente com currentNearest
          mover.obj.pos = savedPos;
          let sc = aiScoreManeuverDestination(mover, destNode, enemyFighters, ai);
          const openNearestDist = Math.min(...liveEnemies.map(e => calcDistance(destNode, e.obj.pos)));
          // Incentivo claro para abrir a porta quando encurta o caminho em >= 2 casas em vez de dar a volta
          if (openNearestDist + 1 < baseNearestDist) {
            sc += Math.min(26, (baseNearestDist - openNearestDist) * 7);
          } else if (openNearestDist < baseNearestDist) {
            sc += 5;
          }
          if (sc > best.score) {
            best = { openDoor: door, midPos: cand.nodeId, dest: destNode, score: sc };
          }
        }
      }
    } finally {
      mover.obj.pos = savedPos;
      brm4ClosedDoors.add(door.id);
      rebuildGraph();
    }
  }
  return best;
}

function brm4AiTryCloseTacticalDoor(mover, enemyFighters, ai) {
  if (!mover?.obj || mover.obj.hp <= 0 || mover.obj.pos < 0) return false;
  const activeDoors = brm4GetActiveDoors();
  if (!activeDoors.length) return false;
  if (brm4ClosedDoors.size >= brm4GetMaxClosedDoors()) return false;

  const openAdjDoors = brm4UnitAdjacentDoors(mover.obj.pos).filter(d => !brm4ClosedDoors.has(d.id));
  if (!openAdjDoors.length) return false;

  const liveEnemies = enemyFighters.filter(e => e.obj && e.obj.hp > 0 && e.obj.pos >= 0);
  if (!liveEnemies.length) return false;

  const aiDifficulty = window.BRMatchedOptions?.getDifficulty?.() || 'normal';
  const aiTier = brmAiTier(aiDifficulty);

  const hasAtkCard = ai.hand.some(c => c && (c.type === 'ATAQUE' || c.type === 'VERSATIL') &&
    (c.who === 'ANY' || (mover.isHero && c.who === 'HERO') || (!mover.isHero && c.who === 'SIDEKICK')));
  const wantsToAttackNow = actionsLeft > 0 && hasAtkCard;
  const canAttackBefore = wantsToAttackNow && liveEnemies.some(e => canAttack(mover, e));
  const retreating = ai.hp <= Math.ceil(ai.maxHp * 0.55) || actionsLeft <= 0 || !hasAtkCard;
  const heroPos = ai.pos;
  const enemyMeleeBefore = liveEnemies.filter(e => calcDistance(e.obj.pos, heroPos) === 1).length;
  const minDistToHeroBefore = Math.min(...liveEnemies.map(e => calcDistance(e.obj.pos, heroPos)));
  const minDistToMoverBefore = Math.min(...liveEnemies.map(e => calcDistance(e.obj.pos, mover.obj.pos)));

  let bestDoor = null;
  let bestGain = 0;

  for (const door of openAdjDoors) {
    brm4ClosedDoors.add(door.id);
    rebuildGraph();
    try {
      // Nunca fechar a porta se isso impedir um ataque imediato que a IA quer fazer neste turno
      if (canAttackBefore && !liveEnemies.some(e => canAttack(mover, e))) continue;

      const enemyMeleeAfter = liveEnemies.filter(e => calcDistance(e.obj.pos, heroPos) === 1).length;
      const minDistToHeroAfter = Math.min(...liveEnemies.map(e => calcDistance(e.obj.pos, heroPos)));
      const minDistToMoverAfter = Math.min(...liveEnemies.map(e => calcDistance(e.obj.pos, mover.obj.pos)));

      let gain = 0;
      // 1) Bloqueia inimigo corpo a corpo que estava colado através da porta!
      if (enemyMeleeAfter < enemyMeleeBefore && (retreating || ai.hp <= Math.ceil(ai.maxHp * 0.75))) {
        gain += (enemyMeleeBefore - enemyMeleeAfter) * 35;
      }
      // 2) Aumenta bastante a distância até o herói da IA (força o oponente a gastar mov para abrir/contornar)
      const heroDistDelta = minDistToHeroAfter - minDistToHeroBefore;
      if (retreating && heroDistDelta >= 2) {
        gain += heroDistDelta * 12;
      } else if (actionsLeft <= 0 && !mover.isHero && (minDistToMoverAfter - minDistToMoverBefore) >= 2 && mover.obj.hp <= 2) {
        gain += 16;
      }
      if (gain > bestGain) {
        bestGain = gain;
        bestDoor = door;
      }
    } finally {
      brm4ClosedDoors.delete(door.id);
      rebuildGraph();
    }
  }

  if (bestDoor && bestGain >= (aiTier >= 3 ? 12 : 16)) {
    brm4ClosedDoors.add(bestDoor.id);
    rebuildGraph();
    playSoundEffect('porta fechando.mp3', 210, 'triangle', 0.28);
    addBattleLog(`🚪 IA ${mover.obj.name} fechou a ${bestDoor.label} (0 movimento).`, 'p2');
    window.BRMatchedFX?.doorFX?.(bestDoor, true);
    updateArenaUI();
    return true;
  }
  return false;
}

function performAiManeuvers(moversIndex, myFighters, enemyFighters) {
  if (currentGameMode !== 'solo' || activePlayer !== 2 || isGameOver) return;
  const ai = fighter2; const player = fighter1;
  if (moversIndex === 0) ai._b6AiManeuverBoostVal = 0;
  if (moversIndex >= myFighters.length || checkGameWinner()) {
      ai._b6AiManeuverBoostVal = 0;
      if (!isGameOver && ai.id === 'jekyll' && ai.form === 'HYDE' && ai.hp > 0) {
        v59ApplyDamage(ai, 1, 'Manobra de Sr. Hyde');
        if (checkGameWinner()) { isProcessingTurn = false; return; }
      }
      updateArenaUI();
      if (actionsLeft > 0) { aiTimer = setTimeout(runAiTurn, aiPresentationDelay('action')); }
      else { checkHandLimitBeforeEndTurn(); }
      return;
  }
  let mover = myFighters[moversIndex];
  if (mover.obj.hp <= 0 || mover.obj.pos < 0) { performAiManeuvers(moversIndex + 1, myFighters, enemyFighters); return; }

  let maxDist = (mover.owner.move || 2) + (Number(ai._b6AiManeuverBoostVal) || 0); if (ai.id === 'sinbad') maxDist += countVoyages(ai);
  let validMoves = getValidMoves(mover.obj, maxDist, activePlayer); validMoves.push(mover.obj.pos); 
  let bestScore = -Infinity; let bestDest = mover.obj.pos;
  // Determinístico em empates: facilita reproduzir e depurar as partidas.
  for (const destNode of validMoves) {
    const score = aiScoreManeuverDestination(mover, destNode, enemyFighters, ai);
    if (score > bestScore || (score === bestScore && destNode === mover.obj.pos)) {
      bestScore = score;
      bestDest = destNode;
    }
  }

  // Beta 6.0 — IA de Houdini avalia usar Artista da Fuga (reforço de manobra = teleporte + efeito de reforço!)
  if (typeof brm6AiTryHoudiniEscapeManeuver === 'function' && ai.id === 'houdini' && mover.isHero) {
    const usedEscape = brm6AiTryHoudiniEscapeManeuver(mover, enemyFighters, ai, bestDest, bestScore, () => {
      if (isGameOver || checkGameWinner()) { isProcessingTurn = false; return; }
      updateArenaUI();
      aiTimer = setTimeout(() => performAiManeuvers(moversIndex + 1, myFighters, enemyFighters), aiPresentationDelay('move'));
    });
    if (usedEscape) return;
  }

  const doorPlan = brm4AiPlanDoorManeuver(mover, maxDist, enemyFighters, ai, bestDest, bestScore);
  let acted = false;
  if (doorPlan.openDoor) {
    if (Number.isInteger(doorPlan.midPos) && doorPlan.midPos >= 0 && mover.obj.pos !== doorPlan.midPos) {
      window.BRMatchedFX?.moveUnit(mover.obj, mover.obj.pos, doorPlan.midPos, 'walk');
      mover.obj.pos = doorPlan.midPos;
    }
    brm4ClosedDoors.delete(doorPlan.openDoor.id);
    rebuildGraph();
    playSoundEffect('porta abrindo.mp3', 380, 'triangle', 0.28);
    addBattleLog(`🚪 IA ${mover.obj.name} abriu a ${doorPlan.openDoor.label} (-1 movimento).`, 'p2');
    window.BRMatchedFX?.doorFX?.(doorPlan.openDoor, false);
    acted = true;
    bestDest = doorPlan.dest;
  }

  if (mover.obj.pos !== bestDest) {
      window.BRMatchedFX?.moveUnit(mover.obj, mover.obj.pos, bestDest, 'walk'); mover.obj.pos = bestDest; addBattleLog(`👣 IA moveu ${mover.obj.name}.`, 'p2'); playSoundEffect('step.mp3', 440, 'sine', 0.1);
      acted = true;
  }

  // Após mover (ou ficar parado), avalia fechar alguma porta adjacente taticamente (custo 0 movimento)
  if (!doorPlan.openDoor && brm4AiTryCloseTacticalDoor(mover, enemyFighters, ai)) {
      acted = true;
  }

  if (acted) {
      updateArenaUI();
      aiTimer = setTimeout(() => performAiManeuvers(moversIndex + 1, myFighters, enemyFighters), aiPresentationDelay('move'));
  } else { performAiManeuvers(moversIndex + 1, myFighters, enemyFighters); }
}

// Mantém a arte original da tela final; se o arquivo não existir, exibe
// título, descrição e botões reais, em vez de um fundo preto sem comandos.
let gameOverImageRequest = 0;
function showGameOverScreen(title, desc, isVictory) {
  window.BRMatchedSaves?.clearFinished();
  brmSaveFinishedMatchToHistory(title, desc, isVictory);
  const handoffCover = document.getElementById('local-hand-pass-overlay');
  if (handoffCover) handoffCover.hidden = true;
  localHandPendingPlayer = 0; localPrivateEffectPlayer = 0; localPrivateEffectCallback = null;
  const overlay = document.getElementById('game-over-overlay');
  const imgBox = document.getElementById('game-over-image');
  const fallback = document.getElementById('game-over-fallback');
  const heading = document.getElementById('game-over-result');
  const description = document.getElementById('game-over-description');
  if (!overlay || !imgBox || !fallback) return;
  const request = ++gameOverImageRequest;
  const candidatePaths = isVictory ? ['LAYOUT/1.png'] : ['LAYOUT/2.png', 'LAYOUT/2_2.png'];
  heading.textContent = title || 'FIM DE PARTIDA';
  description.textContent = desc || '';
  imgBox.style.backgroundImage = 'none';
  imgBox.classList.remove('game-over-has-art');
  fallback.hidden = false;
  const rematchBtn = document.getElementById('btn-game-over-rematch');
  const lobbyBtn = document.getElementById('btn-game-over-lobby');
  const rematchStatus = document.getElementById('game-over-rematch-status');
  if (rematchBtn) {
    rematchBtn.hidden = false;
    rematchBtn.disabled = false;
    rematchBtn.classList.remove('is-accept-ready', 'is-waiting');
    rematchBtn.textContent = (currentGameMode === 'online') ? '🔄 JOGAR NOVAMENTE' : 'JOGAR NOVAMENTE';
  }
  if (lobbyBtn) {
    lobbyBtn.hidden = currentGameMode !== 'online';
    lobbyBtn.disabled = false;
  }
  if (rematchStatus) {
    rematchStatus.hidden = true;
    rematchStatus.textContent = '';
  }
  if (currentGameMode === 'online' && typeof window !== 'undefined' && window.BRMatchedOnline?.syncGameOverUI) {
    window.BRMatchedOnline.syncGameOverUI();
  }
  overlay.style.display = 'flex';
  window.BRMatchedAudio?.sync?.();
  window.BRMatchedFinalFX?.showResult(isVictory, title);
  window.BRMatchedExtraFX?.victory(isVictory, title);
  if (!/EMPATE/i.test(String(title))) { const winner = isVictory ? fighter1 : fighter2; window.BRMatchedPolishFX?.victory(winner?.id); }
  function tryLoadGameOverArt(idx) {
    if (request !== gameOverImageRequest) return;
    if (idx >= candidatePaths.length) {
      imgBox.style.backgroundImage = 'none';
      imgBox.classList.remove('game-over-has-art');
      fallback.hidden = false;
      console.warn('[BRMATCHED] Arte de fim de partida não encontrada:', candidatePaths.join(', '));
      return;
    }
    const path = candidatePaths[idx];
    const testImage = new Image();
    testImage.onload = () => {
      if (request !== gameOverImageRequest || overlay.style.display !== 'flex') return;
      imgBox.style.backgroundImage = `url("${path}")`;
      imgBox.classList.add('game-over-has-art');
      fallback.hidden = true;
    };
    testImage.onerror = () => tryLoadGameOverArt(idx + 1);
    testImage.src = path;
  }
  tryLoadGameOverArt(0);
}

function checkGameWinner(forceShow = false) {
  if (isGameOver && !forceShow) return true;
  const syncOnlineGameOver = () => {
    if (!forceShow && currentGameMode === 'online' && onlineMySeat > 0 && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
      brmOnlineCombatAnimating = false;
      brmOnlineSuppressAutoSync = true;
      try { updateArenaUI(); } finally { brmOnlineSuppressAutoSync = false; }
      if (typeof window.BRMatchedOnline.pushStateNow === 'function') window.BRMatchedOnline.pushStateNow('game-over');
      else window.BRMatchedOnline.scheduleSync('game-over');
    }
  };
  const delayMs = forceShow ? 150 : 1500;
  if (fighter1.hp <= 0 && fighter2.hp <= 0) { 
    if (!isGameOver && currentGameMode === 'solo') window.BRMatchedLearning?.finish(fighter2, fighter1, 'draw', brmAiLearningMetrics());
    window.BRMatchedFX?.simultaneousKO?.([fighter1.pos, fighter2.pos].filter(pos => Number.isInteger(pos) && pos >= 0));
    isGameOver = true; if (currentGameMode !== 'online') window.BRMatchedSaves?.clearFinished(); isProcessingTurn = false; clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); clearCombatTimers();
    window.BRMatchedFinalFX?.heroFallen([fighter1.pos, fighter2.pos], 'draw');
    document.getElementById('combat-banner').innerHTML = `⚖️ DUPLO NOCAUTE!`; playSoundEffect('game_over.mp3', 200, 'sawtooth', 0.4); 
    syncOnlineGameOver();
    clearTimeout(gameOverTimer);
    gameOverTimer = setTimeout(() => showGameOverScreen('EMPATE', lastDefeatByExhaustion ? 'Ambos caíram por exaustão do baralho!' : 'Ambos caíram!', false), delayMs); return true; 
  }
  if (fighter2.hp <= 0) { 
    const isP2Perspective = currentGameMode === 'online' && onlineMySeat === 2;
    const isSpectator = currentGameMode === 'online' && onlineMySeat === 0;
    const iWon = !isP2Perspective;
    if (!isGameOver) {
      if (currentGameMode === 'solo') window.BRMatchedLearning?.finish(fighter2, fighter1, 'human', brmAiLearningMetrics());
      if (fighter2.sidekicks) fighter2.sidekicks.forEach(sk => killSidekick(sk, true));
      saveMatchResult(fighter1.name, fighter2.name);
    }
    isGameOver = true; if (currentGameMode !== 'online') window.BRMatchedSaves?.clearFinished(); isProcessingTurn = false; clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); clearCombatTimers();
    window.BRMatchedFinalFX?.heroFallen([fighter2.pos], iWon ? 'victory' : 'defeat');
    const title = isSpectator ? `VITÓRIA DE ${fighter1.name.toUpperCase()}!` : (iWon ? 'VITÓRIA!' : 'DERROTA!');
    const desc = lastDefeatByExhaustion ? `${fighter2.name} caiu por exaustão do baralho.` : (iWon ? `${fighter1.name} venceu a batalha!` : `${fighter1.name} derrotou ${fighter2.name}.`);
    document.getElementById('combat-banner').innerHTML = iWon ? `🏆 VITÓRIA! O Herói ${fighter2.name} caiu!` : `💀 DERROTA! O Herói ${fighter2.name} caiu!`;
    playSoundEffect(iWon ? 'victory.mp3' : 'defeat.mp3', iWon ? 587 : 150, iWon ? 'sine' : 'sawtooth', 0.4); 
    syncOnlineGameOver();
    clearTimeout(gameOverTimer);
    gameOverTimer = setTimeout(() => showGameOverScreen(title, desc, iWon), delayMs); return true; 
  }
  if (fighter1.hp <= 0) { 
    const isP2Perspective = currentGameMode === 'online' && onlineMySeat === 2;
    const isSpectator = currentGameMode === 'online' && onlineMySeat === 0;
    const iWon = isP2Perspective;
    if (!isGameOver) {
      if (currentGameMode === 'solo') window.BRMatchedLearning?.finish(fighter2, fighter1, 'bot', brmAiLearningMetrics());
      if (fighter1.sidekicks) fighter1.sidekicks.forEach(sk => killSidekick(sk, true));
      saveMatchResult(fighter2.name, fighter1.name);
    }
    isGameOver = true; if (currentGameMode !== 'online') window.BRMatchedSaves?.clearFinished(); isProcessingTurn = false; clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); clearCombatTimers();
    window.BRMatchedFinalFX?.heroFallen([fighter1.pos], iWon ? 'victory' : 'defeat');
    const title = isSpectator ? `VITÓRIA DE ${fighter2.name.toUpperCase()}!` : (iWon ? 'VITÓRIA!' : 'DERROTA!');
    const desc = lastDefeatByExhaustion ? `${fighter1.name} caiu por exaustão do baralho.` : `${fighter2.name} venceu a batalha.`;
    document.getElementById('combat-banner').innerHTML = iWon ? `🏆 VITÓRIA! O Herói ${fighter1.name} caiu!` : `💀 DERROTA! O Herói ${fighter1.name} caiu!`;
    playSoundEffect(iWon ? 'victory.mp3' : 'defeat.mp3', iWon ? 587 : 150, iWon ? 'sine' : 'sawtooth', 0.4); 
    syncOnlineGameOver();
    clearTimeout(gameOverTimer);
    gameOverTimer = setTimeout(() => showGameOverScreen(title, desc, iWon), delayMs); return true; 
  }
  return false;
}

function exitToMenu() {
  const wasOnlineActive = currentGameMode === 'online' && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.();
  if (wasOnlineActive) {
    if (onlineMySeat === 0) {
      document.getElementById('game-over-overlay').style.display = 'none';
      window.BRMatchedOnline.leaveRoom(true);
      return;
    }
    if (!isGameOver && onlineMySeat > 0) {
      const me = onlineMySeat === 1 ? fighter1 : fighter2;
      const ok = typeof window.confirm === 'function'
        ? window.confirm('Deseja desistir desta partida online? A vitória será dada ao adversário e a partida será encerrada.')
        : true;
      if (!ok) return;
      if (me) me.hp = 0;
      addBattleLog(`🏳️ ${me?.name || 'Jogador ' + onlineMySeat} desistiu da partida online!`, onlineMySeat === 1 ? 'p1' : 'p2');
      checkGameWinner(true);
      if (typeof window.BRMatchedOnline.pushStateNow === 'function') window.BRMatchedOnline.pushStateNow('surrender');
      else window.BRMatchedOnline.scheduleSync('surrender');
      return;
    }
  }
  window.BRMatchedFinalFX?.reset();
  gameOverImageRequest++;
  clearTimeout(aiTimer); clearTimeout(turnTransitionTimer); clearTimeout(gameOverTimer); clearCombatTimers(); hideCardPreview();
  document.getElementById('game-over-overlay').style.display = 'none';
  document.getElementById('discard-modal').classList.remove('active');
  document.getElementById('alice-size-modal').classList.remove('active');
  const mExit = document.getElementById('mulligan-modal'); if (mExit) mExit.classList.remove('active');
  document.getElementById('prophecy-modal').classList.remove('active');
  document.getElementById('looking-glass-modal')?.classList.remove('active');
  document.getElementById('opponent-hand-modal')?.classList.remove('active');
  document.getElementById('inspect-hand-modal')?.classList.remove('active');
  document.getElementById('card-inspect-modal').classList.remove('active');
  isProcessingTurn = false; interactionState = 'IDLE'; p1HeroIdx = 1; p2HeroIdx = 2;
  if (wasOnlineActive) {
    window.BRMatchedOnline.leaveRoom(true);
    return;
  }
  showScreen('main-menu');
}

function saveMatchResult(winner, loser) {
  let hist = JSON.parse(localStorage.getItem('brmatched_history') || '[]');
  const p1Dmg = typeof brmDamageStats !== 'undefined' ? (Number(brmDamageStats.p1) || 0) : 0;
  const p2Dmg = typeof brmDamageStats !== 'undefined' ? (Number(brmDamageStats.p2) || 0) : 0;
  const n1 = (typeof fighter1 !== 'undefined' && fighter1?.name) ? fighter1.name : 'J1';
  const n2 = (typeof fighter2 !== 'undefined' && fighter2?.name) ? fighter2.name : 'J2';
  const modeLabel = currentGameMode === 'solo' ? 'Solo (IA)' : (currentGameMode === 'online' ? 'Online 1v1' : 'Local 1v1');
  hist.unshift({
    date: new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}),
    winner,
    loser,
    p1Damage: p1Dmg,
    p2Damage: p2Dmg,
    damageSummary: `${n1} ${p1Dmg} × ${p2Dmg} ${n2}`,
    mode: modeLabel
  });
  if (hist.length > 20) hist.pop();
  localStorage.setItem('brmatched_history', JSON.stringify(hist));
  let hall = JSON.parse(localStorage.getItem('brmatched_hall') || '{}');
  hall[winner] = (hall[winner] || 0) + 1;
  localStorage.setItem('brmatched_hall', JSON.stringify(hall));
}
function renderHallOfFame() { const tbody = document.getElementById('hall-tbody'); tbody.innerHTML = ''; let hall = JSON.parse(localStorage.getItem('brmatched_hall') || '{}'); let entries = Object.entries(hall).sort((a,b) => b[1] - a[1]); if (entries.length === 0) { tbody.innerHTML = '<tr><td colspan="2" style="text-align:center; color:#475569; font-weight:bold;">Nenhuma vitória registada.</td></tr>'; return; } entries.forEach(([hero, wins]) => { let tr = document.createElement('tr'); tr.innerHTML = `<td><b>${hero}</b></td><td style="color:#16a34a; font-weight:900;">${wins} vitória(s)</td>`; tbody.appendChild(tr); }); }
function renderHistory() {
  const tbody = document.getElementById('history-tbody');
  tbody.innerHTML = '';
  let hist = JSON.parse(localStorage.getItem('brmatched_history') || '[]');
  if (hist.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#475569; font-weight:bold;">Nenhum confronto registado.</td></tr>';
    return;
  }
  hist.forEach(h => {
    let tr = document.createElement('tr');
    const dmgTxt = h.damageSummary ? `💥 ${h.damageSummary}` : '—';
    tr.innerHTML = `<td>${h.date}</td><td style="color:#0284c7; font-weight:900;">${h.winner}</td><td style="color:#dc2626; font-weight:900;">${h.loser}</td><td style="color:#f59e0b; font-weight:800;">${dmgTxt}</td><td>${h.mode}</td>`;
    tbody.appendChild(tr);
  });
}
function clearGameData() { if (confirm('Limpar o Histórico e o Hall da Fama?')) { localStorage.removeItem('brmatched_history'); localStorage.removeItem('brmatched_hall'); alert('Dados limpos!'); } }

// ==========================================
// EDITOR VISUAL DE TABULEIRO
// ==========================================
function toggleMapEditor() {
  if (isMapEditorActive) {
    const result=validateArenaMap({...ARENAS_DATA[activeArenaId],nodes:BOARD_NODES,edges:BOARD_EDGES});
    if (!result.valid) {
      const message='Corrija o tabuleiro antes de sair do editor.\n' + result.errors.slice(0,5).join('\n');
      setBannerLog('⚠️ Mapa inválido: corrija as conexões, casas e zonas antes de sair.', 'sys', true);
      if (typeof alert === 'function') alert(message);
      return;
    }
    saveCalibratedMap();
  }
  isMapEditorActive = !isMapEditorActive; edgeSourceNode = null; edgeDelSourceNode = null;
  const btnEdit = document.getElementById('btn-edit-map'); const btnClearEdges = document.getElementById('btn-clear-edges'); const btnExport = document.getElementById('btn-export-map');
  const svg = document.getElementById('board-svg');

  if (isMapEditorActive) {
    btnEdit.innerText = '🛠️ Modo Editor: ON'; btnEdit.style.background = '#f59e0b'; btnClearEdges.style.display = 'inline-block'; btnExport.style.display = 'inline-block'; svg.style.opacity = '1';
    setBannerLog('🛠️ EDITOR ON: Arraste nós | Alt+Esq = Divisões (1/2/3) | Alt+Dir na Fatia = Muda Cor da Fatia | 2x Clique = Linha', 'sys', true);
  } else {
    btnEdit.innerText = '🛠️ Modo Editor: OFF'; btnEdit.style.background = '#8b5cf6'; btnClearEdges.style.display = 'none'; btnExport.style.display = 'none'; svg.style.opacity = isCleanArtMode ? '0' : '1';
    setBannerLog('Modo Editor desativado.', 'sys', true);
  }
  document.getElementById('board-nodes-container')?.classList.toggle('editor-mode', isMapEditorActive);
  drawBoardSvg(); updateArenaUI(); enableNodeDragging();
}
function clearAllEdges() {
  if (!confirm('Deseja apagar TODAS as linhas do mapa?')) return;
  BOARD_EDGES = []; edgeSourceNode = null; edgeDelSourceNode = null; rebuildGraph(); drawBoardSvg(); updateArenaUI(); saveCalibratedMap(); setBannerLog('🗑️ Todas as linhas foram removidas!', 'sys', true);
}
function enableNodeDragging() {
  const cells = document.getElementById('board-nodes-container').querySelectorAll('.board-cell');
  cells.forEach((cell, idx) => { cell.onmousedown = (e) => { if (!isMapEditorActive || e.button !== 0 || e.altKey) return; e.stopPropagation(); draggedNodeId = idx; hasDraggedMoved = false; editorIgnoreNextClick = false; }; });
}
window.addEventListener('mousemove', (e) => {
  if (!isMapEditorActive || draggedNodeId === null) return;
  const rect = document.getElementById('board-nodes-container').getBoundingClientRect();
  let newX = Math.round((e.clientX - rect.left) * 900 / rect.width); let newY = Math.round((e.clientY - rect.top) * 520 / rect.height);
  newX = Math.max(20, Math.min(880, newX)); newY = Math.max(20, Math.min(500, newY));
  if (Math.abs(BOARD_NODES[draggedNodeId].x - newX) > 2 || Math.abs(BOARD_NODES[draggedNodeId].y - newY) > 2) { hasDraggedMoved = true; }
  BOARD_NODES[draggedNodeId].x = newX; BOARD_NODES[draggedNodeId].y = newY; drawBoardSvg();
  const cell = document.querySelector(`.board-cell[data-id='${draggedNodeId}']`); if (cell) { cell.style.left = newX + 'px'; cell.style.top = newY + 'px'; }
  if (hasDraggedMoved) { setBannerLog(`🛠️ Movendo Casa #${draggedNodeId + 1} -> { x: ${newX}, y: ${newY} }`, 'sys', true); }
});
window.addEventListener('mouseup', () => { if (draggedNodeId !== null) { if (hasDraggedMoved) { editorIgnoreNextClick = true; saveCalibratedMap(); } draggedNodeId = null; hasDraggedMoved = false; } });
function exportCalibratedMap() {
  let output = "const BOARD_NODES = [\n";
  BOARD_NODES.forEach((n, idx) => { 
    const divs = n.divisions || n.zones.length || 1;
    const activeColors = (n.colors || n.zones || ['purple']).slice(0, divs);
    const zonesStr = activeColors.map(z => `'${z}'`).join(', '); 
    const comma = idx < BOARD_NODES.length - 1 ? "," : ""; 
    output += `  { id: ${String(n.id).padEnd(2, ' ')}, x: ${String(n.x).padEnd(3, ' ')}, y: ${String(n.y).padEnd(3, ' ')}, zones: [${zonesStr}], divisions: ${divs}, colors: [${zonesStr}] }${comma}\n`; 
  });
  output += "];\n\n";
  const sortedEdges = [...BOARD_EDGES].map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort((e1, e2) => e1[0] - e2[0] || e1[1] - e2[1]);
  output += "let BOARD_EDGES = [\n  "; output += sortedEdges.map(([u, v]) => `[${u}, ${v}]`).join(", "); output += "\n];";
  const fallbackCopyAndDownload = () => {
    let copied = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = output;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      copied = document.execCommand('copy');
      ta.remove();
    } catch {}
    try {
      const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `calibragem_${activeArenaId || 'mapa'}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {}
    console.log(output);
    alert(copied
      ? `✅ Mapa copiado e salvo em arquivo (${BOARD_NODES.length} nós e ${BOARD_EDGES.length} linhas)!`
      : `✅ Arquivo calibragem_${activeArenaId || 'mapa'}.txt baixado (${BOARD_NODES.length} nós e ${BOARD_EDGES.length} linhas)!`);
  };
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(output)
      .then(() => { alert(`✅ Mapa copiado com divisões estilo pizza (${BOARD_NODES.length} nós e ${BOARD_EDGES.length} linhas)!`); })
      .catch(fallbackCopyAndDownload);
  } else {
    fallbackCopyAndDownload();
  }
}
window.addEventListener('DOMContentLoaded', () => { loadAudioMixerPreferences(); });

// ==========================================
// MÓDULO DA COLEÇÃO DE BARALHOS (LIBRARY)
// ==========================================
let brmLibraryHeroId = null;
let brmLibraryFilter = 'ALL'; // 'ALL' | 'ATAQUE' | 'DEFESA' | 'VERSATIL' | 'ESQUEMA'
let brmLibrarySort = 'type';  // 'type' | 'value' | 'name'

function openLibraryScreen() {
  brmLibraryFilter = 'ALL';
  brmLibrarySort = 'type';
  showScreen('library-screen');
  renderLibrarySidebar();
  if (typeof HEROES_DATA !== 'undefined' && HEROES_DATA.length > 0) {
    loadHeroLibrary(brmLibraryHeroId || HEROES_DATA[0].id);
  }
}

function setLibraryFilter(filterKey) {
  const valid = ['ALL', 'ATAQUE', 'DEFESA', 'VERSATIL', 'ESQUEMA'];
  brmLibraryFilter = valid.includes(filterKey) ? filterKey : 'ALL';
  playSoundEffect('click.mp3', 520, 'sine', 0.08);
  if (brmLibraryHeroId) loadHeroLibrary(brmLibraryHeroId);
}

function setLibrarySort(sortKey) {
  const valid = ['type', 'value', 'name'];
  brmLibrarySort = valid.includes(sortKey) ? sortKey : 'type';
  playSoundEffect('click.mp3', 500, 'sine', 0.08);
  if (brmLibraryHeroId) loadHeroLibrary(brmLibraryHeroId);
}

function brmOpenCurrentLibraryAbility() {
  if (brmLibraryHeroId) openAbilityModal(brmLibraryHeroId);
}

function renderLibrarySidebar() {
  const sidebar = document.getElementById('library-heroes-list');
  if (!sidebar) return;
  sidebar.innerHTML = '';
  
  HEROES_DATA.forEach(hero => {
    const btn = document.createElement('div');
    btn.className = 'lib-hero-btn';
    btn.id = `lib-tab-${hero.id}`;
    
    let bgImgStyle = hero.iconImg ? `background-image: ${safeBgImg(hero.iconImg)};` : '';
    let innerTxt = hero.iconImg ? '' : (hero.iconFallback || '★');
    
    btn.innerHTML = `<div class="p-ico" style="${bgImgStyle}">${innerTxt}</div> <span>${hero.name}</span>`;
    btn.onclick = () => { playSoundEffect('click.mp3', 480, 'triangle', 0.08); brmLibraryFilter = 'ALL'; loadHeroLibrary(hero.id); };
    sidebar.appendChild(btn);
  });
}

function loadHeroLibrary(heroId) {
  brmLibraryHeroId = heroId;
  document.querySelectorAll('.lib-hero-btn').forEach(btn => btn.classList.remove('active'));
  const activeTab = document.getElementById(`lib-tab-${heroId}`);
  if (activeTab) activeTab.classList.add('active');
  
  const hero = HEROES_DATA.find(h => h.id === heroId);
  if (!hero) return;
  
  const icoEl = document.getElementById('lib-hero-icon');
  if (icoEl) {
    if (hero.iconImg) { icoEl.style.backgroundImage = safeBgImg(hero.iconImg); icoEl.innerText = ''; } 
    else { icoEl.style.backgroundImage = 'none'; icoEl.innerText = hero.iconFallback; }
  }

  const thumbEl = document.getElementById('lib-ability-thumb');
  if (thumbEl) {
    const art = hero.abilityCard || (typeof HABILIDADES_ARTS !== 'undefined' ? HABILIDADES_ARTS[hero.id] : '');
    thumbEl.style.backgroundImage = art ? formatCardUrl(art) : 'none';
    thumbEl.setAttribute('aria-label', `Ver ficha de habilidade de ${hero.name}`);
  }
  
  document.getElementById('lib-hero-name').innerText = hero.name.toUpperCase();

  const pillsEl = document.getElementById('lib-hero-pills');
  if (pillsEl) {
    const rangeLabel = hero.range > 1 ? 'À Distância' : 'Corpo a Corpo';
    const skPill = hero.sidekick
      ? `<span class="brm-lib-pill is-sk">👥 ${hero.sidekick.name} ×${hero.sidekick.count} · ❤️ ${hero.sidekick.hp}</span>`
      : '';
    pillsEl.innerHTML =
      `<span class="brm-lib-pill is-hp">❤️ ${hero.hp} PV</span>` +
      `<span class="brm-lib-pill is-mv">🥾 Mov. ${hero.move}</span>` +
      `<span class="brm-lib-pill is-rg">⚔️ ${rangeLabel}</span>` +
      skPill;
  }
  document.getElementById('lib-hero-passive').textContent = hero.passive || '';

  document.querySelectorAll('#library-screen [data-lib-filter]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.libFilter === brmLibraryFilter);
  });
  document.querySelectorAll('#library-screen [data-lib-sort]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.libSort === brmLibrarySort);
  });
  
  let tTotal = 0, tAtk = 0, tDef = 0, tVer = 0, tSch = 0;
  (hero.cards || []).forEach(card => {
    const qty = card.count || 1;
    tTotal += qty;
    if (card.type === 'ATAQUE') tAtk += qty;
    if (card.type === 'DEFESA') tDef += qty;
    if (card.type === 'VERSATIL') tVer += qty;
    if (card.type === 'ESQUEMA') tSch += qty;
  });

  const grid = document.getElementById('library-cards-grid');
  grid.innerHTML = '';

  const typeOrder = { 'ATAQUE': 1, 'DEFESA': 2, 'VERSATIL': 3, 'ESQUEMA': 4 };
  const filteredCards = (hero.cards || []).filter(c => brmLibraryFilter === 'ALL' || c.type === brmLibraryFilter);
  const sortedCards = [...filteredCards].sort((a, b) => {
    if (brmLibrarySort === 'value') {
      const diff = (Number(b.val) || 0) - (Number(a.val) || 0);
      if (diff !== 0) return diff;
      return (typeOrder[a.type] || 9) - (typeOrder[b.type] || 9);
    }
    if (brmLibrarySort === 'name') {
      return String(a.titlePt || a.name || '').localeCompare(String(b.titlePt || b.name || ''), 'pt-BR');
    }
    if ((typeOrder[a.type] || 9) !== (typeOrder[b.type] || 9)) return (typeOrder[a.type] || 9) - (typeOrder[b.type] || 9);
    return (Number(b.val) || 0) - (Number(a.val) || 0);
  });

  if (!sortedCards.length) {
    grid.innerHTML = `<div class="discard-empty-msg" style="grid-column:1/-1;">Nenhuma carta deste tipo no baralho de ${hero.name}.</div>`;
  } else {
    sortedCards.forEach(card => {
      const qty = card.count || 1;
      const cardEl = document.createElement('div');
      cardEl.className = `deck-card ${card.type}`;
      if (card.img) cardEl.style.backgroundImage = formatCardUrl(card.img);
      cardEl.innerHTML = renderCardHTML(card, hero.id);
      
      const badge = document.createElement('div');
      badge.className = 'card-badge-qty';
      badge.innerText = `×${qty}`;
      cardEl.appendChild(badge);
      
      cardEl.onclick = () => inspectCard(card, hero.id);
      grid.appendChild(cardEl);
    });
  }
  
  document.getElementById('lib-count-total').innerText = tTotal;
  document.getElementById('lib-count-atk').innerText = tAtk;
  document.getElementById('lib-count-def').innerText = tDef;
  document.getElementById('lib-count-ver').innerText = tVer;
  document.getElementById('lib-count-sch').innerText = tSch;
}

// ==========================================
// ATUALIZAÇÃO DA INTERFACE DA ARENA
// ==========================================
function updateArenaUI(forceInitNodes = false) {
  if (typeof window !== 'undefined' && window.BRMatchedAudio) { window.BRMatchedAudio.healthChanged?.(fighter1); window.BRMatchedAudio.healthChanged?.(fighter2); }
  const privacyCoverActive = localHandLocked();
  const isSetupState = (interactionState === 'SETUP_SIDEKICKS' || interactionState === 'SETUP_ALICE_SIZE' || interactionState === 'SETUP_FOG' || interactionState === 'SETUP_MULLIGAN'); const isDefendingState = (interactionState === 'DEFEND_SELECT_CARD'); const isAtkBoostState = (interactionState === 'ATTACK_BOOST_SELECT' || interactionState === 'ARTHUR_PRE_BOOST_SELECT'); const isHandPickState = (interactionState === 'HAND_CARD_PICK' && !!pendingHandPick);
  const displayedPlayerNum = isHandPickState ? pendingHandPick.controller : (isSetupState ? (currentSetupTask ? currentSetupTask.player : 1) : (isDefendingState ? (activePlayer === 1 ? 2 : 1) : activePlayer)); const currentFighter = (displayedPlayerNum === 1) ? fighter1 : fighter2;
  
  let p1Extra = fighter1.id === 'alice' ? `<span class="size-pill ${fighter1.size.toLowerCase()}">${fighter1.size}</span>` : (fighter1.id === 'sinbad' ? `<span class="voyage-pill">Viagens: ${countVoyages(fighter1)}</span>` : '');
  let p2Extra = fighter2.id === 'alice' ? `<span class="size-pill ${fighter2.size.toLowerCase()}">${fighter2.size}</span>` : (fighter2.id === 'sinbad' ? `<span class="voyage-pill">Viagens: ${countVoyages(fighter2)}</span>` : '');
  if(fighter1.id==='jekyll') p1Extra+=`<span class="size-pill">${fighter1.form==='HYDE'?'Sr. Hyde':'Dr. Jekyll'}</span>`;
  if(fighter2.id==='jekyll') p2Extra+=`<span class="size-pill">${fighter2.form==='HYDE'?'Sr. Hyde':'Dr. Jekyll'}</span>`;
  if(fighter1.id==='beowulf') p1Extra+=`<span class="brm4-rage-pill">🔥 Fúria: ${brm4GetRage(fighter1)}/3</span>`;
  if(fighter2.id==='beowulf') p2Extra+=`<span class="brm4-rage-pill">🔥 Fúria: ${brm4GetRage(fighter2)}/3</span>`;
  if(fighter1.id==='littlered') { const m1 = BRM4_BASKET_META[brm4GetLittleRedBasketIcon(fighter1)] || BRM4_BASKET_META.curinga; p1Extra+=`<span class="brm4-basket-pill" style="border-color:${m1.color};color:${m1.color};">${m1.emoji} ${m1.label}</span>`; }
  if(fighter2.id==='littlered') { const m2 = BRM4_BASKET_META[brm4GetLittleRedBasketIcon(fighter2)] || BRM4_BASKET_META.curinga; p2Extra+=`<span class="brm4-basket-pill" style="border-color:${m2.color};color:${m2.color};">${m2.emoji} ${m2.label}</span>`; }
  let p1CardsHUD = `<span style="font-size:10px; color:#cbd5e1; font-weight:800; background:rgba(0,0,0,0.65); padding:2px 8px; border-radius:6px; border:1px solid var(--panel-border);">🃏 Mão: <span style="${fighter1.hand.length >= 7 ? 'color:var(--accent-red);' : ''}">${fighter1.hand.length}</span> | 📚 Deck: ${fighter1.deck.length}</span>`;
  let p2CardsHUD = `<span style="font-size:10px; color:#cbd5e1; font-weight:800; background:rgba(0,0,0,0.65); padding:2px 8px; border-radius:6px; border:1px solid var(--panel-border);">🃏 Mão: <span style="${fighter2.hand.length >= 7 ? 'color:var(--accent-red);' : ''}">${fighter2.hand.length}</span> | 📚 Deck: ${fighter2.deck.length}</span>`;

  document.getElementById('hud-p1-name').innerHTML = `<span>${fighter1.name} ${p1Extra} ${getSidekickHUD(fighter1)}</span> <span style="display:flex; align-items:center; gap:6px;">${p1CardsHUD} <span class="p-hp" id="hud-p1-hp">❤️ ${Math.max(0, fighter1.hp)}</span></span>`; document.getElementById('hud-p2-name').innerHTML = `<span>${fighter2.name}${currentGameMode === 'solo' ? ' (IA)' : ''} ${p2Extra} ${getSidekickHUD(fighter2)}</span> <span style="display:flex; align-items:center; gap:6px;">${p2CardsHUD} <span class="p-hp" id="hud-p2-hp">❤️ ${Math.max(0, fighter2.hp)}</span></span>`;
  if (isSetupState) { document.getElementById('hud-turn-pill').innerText = `📍 FASE DE PREPARAÇÃO`; document.getElementById('hud-turn-pill').style.background = 'var(--accent-green)'; } else if (isHandPickState) { document.getElementById('hud-turn-pill').innerText = `🃏 ESCOLHA NA MÃO (${currentFighter.name.toUpperCase()})`; document.getElementById('hud-turn-pill').style.background = 'var(--accent-red)'; } else if (isDefendingState) { document.getElementById('hud-turn-pill').innerText = `🛡️ DEFESA DE ${currentFighter.name.toUpperCase()}`; document.getElementById('hud-turn-pill').style.background = 'var(--accent-cyan)'; } else if (isAtkBoostState) { document.getElementById('hud-turn-pill').innerText = `⚡ REFORÇAR ATAQUE (${currentFighter.name.toUpperCase()})`; document.getElementById('hud-turn-pill').style.background = 'var(--accent-gold)'; } else if (currentGameMode === 'online') { const myTurnNow = (activePlayer === onlineMySeat); document.getElementById('hud-turn-pill').innerText = myTurnNow ? '🌐 SEU TURNO (ONLINE)' : `⏳ VEZ DE ${currentFighter.name.toUpperCase()}`; document.getElementById('hud-turn-pill').style.background = myTurnNow ? 'var(--accent-gold)' : 'var(--accent-red)'; } else { document.getElementById('hud-turn-pill').innerText = (currentGameMode === 'solo') ? ((activePlayer === 1) ? 'SEU TURNO' : 'TURNO DA IA') : `TURNO: ${currentFighter.name.toUpperCase()}`; document.getElementById('hud-turn-pill').style.background = (activePlayer === 1) ? 'var(--accent-gold)' : 'var(--accent-red)'; }
  // Indicador contextual: mostra o nome do personagem e a fase, sem
  // alterar quem joga ou qualquer transição do motor de combate.
  const turnSubtitle = document.getElementById('hud-turn-subtitle');
  if (turnSubtitle) {
    const who = currentFighter.name + (currentGameMode === 'solo' && displayedPlayerNum === 2 ? ' (Bot)' : ` · Jogador ${displayedPlayerNum}`);
    turnSubtitle.textContent = isSetupState
      ? `Preparação · ${who}`
      : (isHandPickState ? `Escolha na mão · ${who}`
      : (isDefendingState ? `Escolhendo defesa · ${who}`
      : (isAtkBoostState ? `Reforço de ataque · ${who}`
      : `${who} · ${actionsLeft === 0 ? 'sem ações restantes' : actionsLeft === 1 ? 'última ação' : actionsLeft === 2 ? 'duas ações disponíveis' : `${actionsLeft} ações disponíveis`}`)));
  }
  // Quantidade de cartas é informação pública. Não expõe as identidades.
  const publicHandCounter = document.getElementById('hud-public-hand-count');
  if (publicHandCounter && fighter1?.hand && fighter2?.hand) {
    const label = currentGameMode === 'solo' ? `Adversário: ${fighter2.hand.length} cartas` :
      `Jogador 1: ${fighter1.hand.length} · Jogador 2: ${fighter2.hand.length} cartas`;
    publicHandCounter.textContent = `🃏 ${label}`;
  }
  // Privacidade da mão: no modo solo, a mão aberta pertence SEMPRE
  // ao jogador humano. O bot nunca tem suas cartas renderizadas no leque.
  // Revelações por habilidades continuam nos modais específicos.
  const handOwner = currentGameMode === 'online'
    ? (onlineMySeat === 2 ? fighter2 : fighter1)
    : (currentGameMode === 'solo' ? fighter1 : (currentGameMode === 'multi' ? (localHandViewer() === 1 ? fighter1 : fighter2) : currentFighter));
  const waitingOnline = isOnlineWaitingOpponent();
  const botIsActing = waitingOnline || (currentGameMode === 'solo' && activePlayer === 2 && !isSetupState && !isDefendingState && !(isHandPickState && pendingHandPick.controller === 1));
  const handCountLabel = document.getElementById('hand-count-display');
  if (handCountLabel) handCountLabel.textContent = `${handOwner.hand.length} ${handOwner.hand.length === 1 ? 'carta' : 'cartas'}`;
  const actionMaxDisplay = Math.max(2, actionsLeft);
  const actionLabel=`Ações: ${actionsLeft} / ${actionMaxDisplay}`;
  const actionElement=document.getElementById('hud-actions-pill');
  if (actionElement.textContent !== actionLabel) actionElement.textContent=actionLabel;
  window.BRMatchedPolishFX?.localState(fighter1, fighter2, activePlayer, actionsLeft);
  document.getElementById('deck-status-txt').innerText = `Limite Mão: 7`;
  document.getElementById('btn-discard-p1').innerText = `🗑️ Descarte ${fighter1.name} (${fighter1.discard.length})`;
  document.getElementById('btn-discard-p2').innerText = `🗑️ Descarte ${fighter2.name} (${fighter2.discard.length})`;
  const p1Caption = document.getElementById('pile-player-caption-p1'); if (p1Caption) p1Caption.textContent = fighter1.name;
  const p2Caption = document.getElementById('pile-player-caption-p2'); if (p2Caption) p2Caption.textContent = fighter2.name;
  const p1Title = document.getElementById('left-piles-title'); if (p1Title) p1Title.textContent = `JOGADOR 1 · ${fighter1.name}`;
  const p2Title = document.getElementById('right-piles-title'); if (p2Title) p2Title.textContent = `${currentGameMode === 'solo' ? 'IA' : 'JOGADOR 2'} · ${fighter2.name}`;

  renderHeroSideCard(fighter1, 1); renderHeroSideCard(fighter2, 2);
  updateCombatVisualState(displayedPlayerNum, isSetupState);
  initBattleHoverInfo();
  const aliceMarker = document.getElementById('alice-size-marker');
  if (aliceMarker) {
    let alicePlayer = null;
    if (fighter1.id === 'alice') alicePlayer = fighter1;
    else if (fighter2.id === 'alice') alicePlayer = fighter2;
    
    if (alicePlayer && alicePlayer.size) {
       // V57: o marcador de tamanho da Alice acompanha a FICHA lateral,
       // próximo ao canto superior esquerdo da carta de habilidade.
       const aliceSide = fighter1.id === 'alice' ? 1 : 2;
       const sideCard = document.getElementById('hero-side-p' + aliceSide);
       const boardWrapper = document.querySelector('#arena-screen .board-wrapper');
       const target = sideCard || boardWrapper;
       if (target && aliceMarker.parentElement !== target) target.appendChild(aliceMarker);
       aliceMarker.classList.toggle('alice-p1', aliceSide === 1);
       aliceMarker.classList.toggle('alice-p2', aliceSide === 2);
       aliceMarker.style.display = 'block';
       const imgPath = alicePlayer.size === 'BIG' ? 'LAYOUT/ACESSÓRIOS/alicegrande.png' : 'LAYOUT/ACESSÓRIOS/alicepequena.png';
       const fallbackPath = alicePlayer.size === 'BIG' ? 'LAYOUT/ACESSORIOS/alicegrande.png' : 'LAYOUT/ACESSORIOS/alicepequena.png';
       aliceMarker.style.backgroundImage = `${formatCardUrl(imgPath)}, ${formatCardUrl(fallbackPath)}`;
       aliceMarker.title = alicePlayer.size === 'BIG' ? 'Alice: GIGANTE (+2 Ataque)' : 'Alice: PEQUENA (+1 Defesa)';
    } else { aliceMarker.style.display = 'none'; }
  }

  // Beta 3.0 — Acessório 3D de duas faces (moeda) de Jekyll & Hyde ao lado da carta de habilidade.
  for (const [sideNum, fighterObj] of [[1, fighter1], [2, fighter2]]) {
    const markerId = `jekyll-form-marker-p${sideNum}`;
    let jMarker = document.getElementById(markerId);
    if (fighterObj?.id === 'jekyll') {
      const form = fighterObj.form === 'HYDE' ? 'HYDE' : 'JEKYLL';
      const sideCard = document.getElementById('hero-side-p' + sideNum);
      if (sideCard) {
        if (!jMarker) {
          jMarker = document.createElement('div');
          jMarker.id = markerId;
          jMarker.className = `jekyll-form-marker jekyll-p${sideNum}`;
          const inner = document.createElement('div');
          inner.className = 'jekyll-coin-inner';
          const front = document.createElement('div');
          front.className = 'jekyll-coin-face jekyll-coin-front';
          front.style.backgroundImage = `${formatCardUrl('LAYOUT/ACESSÓRIOS/acessorio_jekyll.png')}, ${formatCardUrl('LAYOUT/ACESSORIOS/acessorio_jekyll.png')}`;
          const back = document.createElement('div');
          back.className = 'jekyll-coin-face jekyll-coin-back';
          back.style.backgroundImage = `${formatCardUrl('LAYOUT/ACESSÓRIOS/acessorio_hyde.png')}, ${formatCardUrl('LAYOUT/ACESSORIOS/acessorio_hyde.png')}`;
          inner.append(front, back);
          jMarker.appendChild(inner);
        }
        if (jMarker.parentElement !== sideCard) sideCard.appendChild(jMarker);
        jMarker.style.display = 'block';
        jMarker.dataset.form = form;
        jMarker.classList.toggle('form-hyde', form === 'HYDE');
        jMarker.classList.toggle('form-jekyll', form !== 'HYDE');
        jMarker.title = form === 'HYDE'
          ? 'Forma atual: Sr. Hyde (após Manobra sofre 1 de dano)'
          : 'Forma atual: Dr. Jekyll';
      }
    } else if (jMarker) {
      jMarker.style.display = 'none';
    }
  }

  // Beta 4.0 — Acessórios de HUD: Fúria de Beowulf (0-3) e Símbolo da Cesta da Chapeuzinho Vermelho.
  for (const [sideNum, fighterObj] of [[1, fighter1], [2, fighter2]]) {
    const rageId = `brm4-rage-marker-p${sideNum}`;
    let rMarker = document.getElementById(rageId);
    if (fighterObj?.id === 'beowulf') {
      const rage = brm4GetRage(fighterObj);
      const sideCard = document.getElementById('hero-side-p' + sideNum);
      if (sideCard) {
        if (!rMarker) {
          rMarker = document.createElement('div');
          rMarker.id = rageId;
          rMarker.className = `brm4-rage-marker brm4-p${sideNum}`;
        }
        if (rMarker.parentElement !== sideCard) sideCard.appendChild(rMarker);
        rMarker.style.display = 'flex';
        rMarker.dataset.rage = String(rage);
        rMarker.title = `Pontos de Fúria de Beowulf: ${rage}/3 (inicia com 1; +1 sempre que sofrer dano)`;
        rMarker.innerHTML = `<div class="brm4-rage-medallion"></div><div class="brm4-rage-pips">${[1,2,3].map(n=>`<span class="brm4-rage-pip ${rage>=n?'lit':''}">🔥</span>`).join('')}</div><div class="brm4-rage-label">FÚRIA ${rage}/3</div>`;
        const rMed = rMarker.querySelector('.brm4-rage-medallion');
        if (rMed) rMed.style.backgroundImage = `${formatCardUrl('LAYOUT/ACESSÓRIOS/acessorio_beowulf.png')}, ${formatCardUrl('LAYOUT/ACESSORIOS/acessorio_beowulf.png')}`;
      }
    } else if (rMarker) {
      rMarker.style.display = 'none';
    }

    const basketId = `brm4-basket-marker-p${sideNum}`;
    let bMarker = document.getElementById(basketId);
    if (fighterObj?.id === 'littlered') {
      const iconKey = brm4GetLittleRedBasketIcon(fighterObj);
      const meta = BRM4_BASKET_META[iconKey] || BRM4_BASKET_META.curinga;
      const sideCard = document.getElementById('hero-side-p' + sideNum);
      if (sideCard) {
        if (!bMarker) {
          bMarker = document.createElement('div');
          bMarker.id = basketId;
          bMarker.className = `brm4-basket-marker brm4-p${sideNum}`;
        }
        if (bMarker.parentElement !== sideCard) sideCard.appendChild(bMarker);
        bMarker.style.display = 'flex';
        bMarker.dataset.icon = iconKey;
        bMarker.style.setProperty('--basket-accent', meta.color);
        bMarker.title = `Item atual na Cesta da Chapeuzinho: ${meta.label} (${iconKey === 'curinga' ? 'vale por Lobo, Flor ou Lâminas' : 'ativa efeitos com símbolo ' + meta.label})`;
        bMarker.innerHTML = `<div class="brm4-basket-icon"></div><div class="brm4-basket-label">${meta.emoji} ${meta.label.toUpperCase()}</div>`;
        const bIco = bMarker.querySelector('.brm4-basket-icon');
        if (bIco) bIco.style.backgroundImage = `${formatCardUrl(meta.img)}, ${formatCardUrl(meta.img.replace('ACESSÓRIOS', 'ACESSORIOS'))}`;
      }
    } else if (bMarker) {
      bMarker.style.display = 'none';
    }
  }

  const sideP1 = document.getElementById('hero-side-p1');
  const sideP2 = document.getElementById('hero-side-p2');
  const defendingSeat = (interactionState === 'DEFEND_SELECT_CARD' && tempTarget) ? tempTarget.player : 0;
  if (sideP1) {
    sideP1.classList.toggle('brm-active-turn', !isGameOver && activePlayer === 1 && !defendingSeat);
    sideP1.classList.toggle('brm-under-attack', !isGameOver && defendingSeat === 1);
  }
  if (sideP2) {
    sideP2.classList.toggle('brm-active-turn', !isGameOver && activePlayer === 2 && !defendingSeat);
    sideP2.classList.toggle('brm-under-attack', !isGameOver && defendingSeat === 2);
  }

  function updatePlayerPileUI(fighter, slotPlayerNum) {
    const drawPileEl = document.getElementById(`visual-draw-pile-p${slotPlayerNum}`);
    const drawCountEl = document.getElementById(`visual-draw-count-p${slotPlayerNum}`);
    if (drawPileEl && drawCountEl) {
      drawPileEl.style.backgroundImage = formatCardUrl(fighter.cardBack);
      drawCountEl.innerText = fighter.deck.length;
      if (fighter.deck.length === 0) drawPileEl.classList.add('empty-deck'); else drawPileEl.classList.remove('empty-deck');
    }
    const discardPileEl = document.getElementById(`visual-discard-pile-p${slotPlayerNum}`);
    const discardCountEl = document.getElementById(`visual-discard-count-p${slotPlayerNum}`);
    const discardSlotEl = document.getElementById(`visual-discard-slot-p${slotPlayerNum}`);
    if (discardPileEl && discardCountEl) {
      discardCountEl.innerText = `(${fighter.discard.length})`;
      if (discardSlotEl) discardSlotEl.onclick = () => openDiscardModal(slotPlayerNum);
      if (fighter.discard.length > 0 && fighter.discard[fighter.discard.length - 1]) {
        const lastCard = fighter.discard[fighter.discard.length - 1];
        discardPileEl.className = `visual-discard-pile has-card ${lastCard.type}`;
        discardPileEl.style.backgroundImage = formatCardUrl(lastCard.img);
        discardPileEl.innerHTML = ``;
      } else if (fighter.id === 'littlered') {
        discardPileEl.className = 'visual-discard-pile has-card brm4-starting-basket';
        discardPileEl.style.backgroundImage = formatCardUrl(BRM4_STARTING_BASKET.img);
        discardPileEl.innerHTML = ``;
      } else {
        discardPileEl.className = 'visual-discard-pile';
        discardPileEl.style.backgroundImage = 'none';
        discardPileEl.innerHTML = `<div class="discard-empty-placeholder">VAZIO</div>`;
      }
    }
  }
  updatePlayerPileUI(fighter1, 1);
  updatePlayerPileUI(fighter2, 2);

  let isLocked = isSetupState || isHandPickState || waitingOnline || (typeof brmOnlineCombatAnimating !== 'undefined' && brmOnlineCombatAnimating) || (isProcessingTurn && !isDefendingState && !isAtkBoostState) || (currentGameMode === 'solo' && activePlayer === 2 && !isDefendingState) || isGameOver;
  let isMoving = (interactionState === 'MANEUVER_QUEUE' || interactionState === 'POST_COMBAT_MOVE' || interactionState === 'CHOOSE_COMBAT_MOVER'); 
  let isDiscardingExcess = (interactionState === 'DISCARD_EXCESS');
  
  const isSpecialBoardSelect = (interactionState === 'BOARD_DIRECT_PICK' || interactionState === 'DIVINE_INTERVENTION_TELEPORT' || interactionState === 'LOOKING_GLASS_TELEPORT' || interactionState === 'RESTLESS_SPIRITS_SELECT' || interactionState === 'RESTLESS_SPIRITS_ADJACENT' || interactionState === 'BIGFOOT_ZONE_SELECT' || interactionState === 'WINGED_FRENZY_REVIVE');
  document.getElementById('btn-maneuver').disabled = isLocked || isDefendingState || isAtkBoostState || actionsLeft <= 0 || isMoving || isDiscardingExcess || isSpecialBoardSelect;
  const cancelAttackBtn = document.getElementById('btn-cancel-attack-select');
  if (cancelAttackBtn) cancelAttackBtn.hidden = !(!waitingOnline && ['ATTACK_SELECT_ATTACKER','ATTACK_SELECT_TARGET','ARTHUR_PRE_BOOST_SELECT'].includes(interactionState) && !pendingArthurBoostCard && !pendingAttackCard && !localHandLocked() && !isGameOver && !(currentGameMode === 'solo' && activePlayer === 2));
  if (typeof brm5RenderAttackPreviewBar === 'function') brm5RenderAttackPreviewBar();
  document.getElementById('btn-skip-move').style.display = (!waitingOnline && (isMoving || (interactionState === 'LOOKING_GLASS_TELEPORT' && pendingBewildermentChoice))) ? 'inline-block' : 'none';
  document.getElementById('btn-skip-move').innerText = (interactionState === 'LOOKING_GLASS_TELEPORT' && pendingBewildermentChoice) ? '🛡️ Permanecer no lugar' : ((interactionState === 'POST_COMBAT_MOVE' && postCombatQueue[0]?.effect === 'MAD_AS_A_HATTER') ? '🎩 Permanecer no lugar' : '⏭️ Pular movimento'); document.getElementById('btn-skip-defense').style.display = (isDefendingState && !waitingOnline) ? 'inline-block' : 'none'; document.getElementById('btn-skip-atk-boost').style.display = (isAtkBoostState && !waitingOnline) ? 'inline-block' : 'none';
  const endHandPickBtn = document.getElementById('btn-end-hand-pick');
  if (endHandPickBtn) {
    const showStop = isHandPickState && !!pendingHandPick?.stopOption && !botIsActing;
    endHandPickBtn.style.display = showStop ? 'inline-block' : 'none';
    if (showStop) endHandPickBtn.innerText = `✅ ${pendingHandPick.stopOption.label}`;
  }
  const boardPickSkipBtn = document.getElementById('btn-board-pick-skip');
  if (boardPickSkipBtn) {
    const showBoardSkip = interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick?.kind === 'SPACE' && !!pendingBoardPick.skipOption && !waitingOnline && !(currentGameMode === 'solo' && pendingBoardPick.controller === 2);
    boardPickSkipBtn.style.display = showBoardSkip ? 'inline-block' : 'none';
    if (showBoardSkip) boardPickSkipBtn.innerText = `⏭️ ${pendingBoardPick.skipOption.label}`;
  }
  const endTurnBtn = document.getElementById('btn-endturn');
  if (isDiscardingExcess) { endTurnBtn.disabled = true; endTurnBtn.className = "btn-action discard-mode"; endTurnBtn.innerText = `⚠️ Descarte ${currentFighter.hand.length - 7} Carta(s)`; } else { let hasPlayableCards = currentFighter.hand.some(c => c.type === 'ESQUEMA' || c.type === 'ATAQUE' || c.type === 'VERSATIL'); let canPassExhaustion = (!hasPlayableCards && currentFighter.deck.length === 0); endTurnBtn.disabled = isLocked || isDefendingState || isAtkBoostState || isMoving || isSpecialBoardSelect || (actionsLeft > 0); endTurnBtn.className = "btn-action"; endTurnBtn.innerText = "⏭️ ENCERRAR TURNO"; }
  const maneuverBoostButton = document.getElementById('btn-boost-move');
  if (maneuverBoostButton) {
    const showBoost = interactionState === 'MANEUVER_QUEUE' && currentManeuverBoostBonus === 0 && !isLocked;
    maneuverBoostButton.style.display = showBoost ? 'inline-flex' : 'none';
    maneuverBoostButton.disabled = !currentFighter.hand.length;
    maneuverBoostButton.textContent = isSelectingBoostCard ? '✕ Cancelar seleção de BOOST' : '⚡ REFORÇAR MANOBRA';
    maneuverBoostButton.title = 'Descarte uma carta da mão para somar seu valor de BOOST ao movimento da manobra';
  }
  refreshManeuverOptions();

  let validMoves = [];
  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) {
    if (pendingBoardPick.kind === 'FOG' && pendingBoardPick.selectedIndex !== null) {
      validMoves = (pendingBoardPick.byIndex.get(pendingBoardPick.selectedIndex) || []).map(o => o.to);
    } else if (pendingBoardPick.kind === 'SPACE') {
      validMoves = pendingBoardPick.options.map(o => o.pos);
    }
  }
  else if (interactionState === 'WINGED_FRENZY_REVIVE' && pendingWingedFrenzyRevive) { validMoves = wingedFrenzyReviveNodes(pendingWingedFrenzyRevive.owner); }
  else if (interactionState === 'SETUP_SIDEKICKS' && currentSetupTask) { validMoves = getValidSidekickSetupNodes(currentSetupTask.fighter); }
  else if (interactionState === 'SETUP_FOG' && currentSetupTask) { validMoves = getValidFogSetupNodes(currentSetupTask.fighter); } 
  else if (interactionState === 'MANEUVER_QUEUE' && currentManeuverActor) { validMoves = (typeof brm6GetHoudiniManeuverTeleportNodes === 'function' && brm6GetHoudiniManeuverTeleportNodes(currentManeuverActor)) || getValidMoves(currentManeuverActor.obj, getManeuverMaxDist(currentManeuverActor), activePlayer); } 
  else if (interactionState === 'POST_COMBAT_MOVE' && postCombatQueue.length > 0) { validMoves = getValidMoves(postCombatQueue[0].unit.obj, postCombatQueue[0].dist, postCombatQueue[0].unit.player, postCombatQueue[0].ignoreEnemies); } 
  else if (interactionState === 'DIVINE_INTERVENTION_TELEPORT') { let arthurNode = fighter1.id === 'arthur' ? fighter1 : fighter2; validMoves = BOARD_NODES.map(n => n.id).filter(id => !isNodeOccupied(id) && shareZone(arthurNode.pos, id)); } 
  else if (interactionState === 'LOOKING_GLASS_TELEPORT') { validMoves = BOARD_NODES.map(n => n.id).filter(id => !isNodeOccupied(id)); }
  else if (interactionState === 'BIGFOOT_ZONE_SELECT' && pendingBigfootZoneSelection) { validMoves = brmBigfootValidZoneNodes(pendingBigfootZoneSelection.unit); }
  _brmLastValidMoves = validMoves;

  const container = document.getElementById('board-nodes-container');
  // Uma troca de mapa ou restauração de calibração invalida o DOM antigo.
  // Conferir IDs e quantidade evita casas órfãs e personagens aparentando
  // estar fora da posição registrada pelo motor.
  const existingCells = [...container.querySelectorAll('.board-cell')];
  const staleBoard = existingCells.length !== BOARD_NODES.length ||
    existingCells.some(cell => !BOARD_NODES[Number(cell.dataset.id)] ||
      !Number.isInteger(Number(cell.dataset.id)));
  if (forceInitNodes || staleBoard) {
    clearCombatDrag();
    container.querySelectorAll('.board-cell').forEach(n => n.remove());
    BOARD_NODES.forEach(n => {
      const div = document.createElement('div'); div.className = 'board-cell'; div.style.left = n.x + 'px'; div.style.top = n.y + 'px'; div.setAttribute('data-id', n.id);
      div.onclick = (e) => { e.stopPropagation(); if (isMapEditorActive) { if (editorIgnoreNextClick) { editorIgnoreNextClick = false; return; } if (hasDraggedMoved) return; if (e.altKey) cycleNodeDivision(n.id); else onNodeLeftClick(n.id); } else { onCellClicked(n.id); } };
      div.ondblclick = (e) => { if (isMapEditorActive) { e.preventDefault(); e.stopPropagation(); } };
      div.oncontextmenu = (e) => { if (e.altKey && isMapEditorActive) { e.preventDefault(); e.stopPropagation(); let currNode = BOARD_NODES[n.id]; let divsCount = currNode ? (currNode.divisions || currNode.zones.length || 1) : 1; let clickedSlice = getClickedSliceIndex(e, div, divsCount); cycleNodeColor(n.id, clickedSlice); } else { onNodeRightClick(e, n.id); } };
      container.appendChild(div);
    });
    enableNodeDragging();
  }
  initCombatTokenDragging();
  brmInitMoveTacticalPreview(container);
  brmClearMoveTacticalPreview(container);

  // Reutiliza nós já criados; evita buscas CSS repetidas para cada uma das 31 casas.
  const boardCells = window.BRMatchedRenderV64?.cells(container);
  BOARD_NODES.forEach(n => {
    const div = boardCells?.get(n.id) || container.querySelector(`.board-cell[data-id='${n.id}']`);
    if (!div) return;
    // Posição absoluta centralizada no nó: atualizada em TODAS as
    // renderizações, não apenas na primeira criação do elemento.
    // Não arredondar ou deslocar coordenadas calibradas manualmente.
    div.style.left = `${n.x}px`;
    div.style.top = `${n.y}px`;
    div.className = 'board-cell';
    if (brm3FogAt(fighter1,n.id)||brm3FogAt(fighter2,n.id)) {div.classList.add('brm3-fog-cell');div.dataset.fog='🌫';} else {delete div.dataset.fog;}
    let divs = n.divisions || n.zones.length || 1; let cols = n.colors || n.zones || ['purple']; let mappedCols = cols.map(c => (typeof ZONE_COLORS !== 'undefined' && ZONE_COLORS[c]) ? ZONE_COLORS[c] : c);
    if (divs === 1) { div.style.background = isCleanArtMode && !isMapEditorActive ? 'transparent' : (mappedCols[0] || '#9b59b6'); } else if (divs === 2) { let c1 = mappedCols[0] || '#9b59b6'; let c2 = mappedCols[1] || c1; div.style.background = isCleanArtMode && !isMapEditorActive ? 'transparent' : `linear-gradient(180deg, ${c1} 50%, ${c2} 50%)`; } else if (divs === 3) { let c1 = mappedCols[0] || '#9b59b6'; let c2 = mappedCols[1] || c1; let c3 = mappedCols[2] || c1; div.style.background = isCleanArtMode && !isMapEditorActive ? 'transparent' : `conic-gradient(${c1} 0deg 120deg, ${c2} 120deg 240deg, ${c3} 240deg 360deg)`; }

    if (draggedNodeId === n.id) div.classList.add('editor-active-node');
    if (isMapEditorActive) { if (edgeSourceNode === n.id) div.classList.add('edge-source-add'); if (edgeDelSourceNode === n.id) div.classList.add('edge-source-del'); }
    if ((interactionState === 'SETUP_SIDEKICKS' || interactionState === 'SETUP_FOG') && currentSetupTask && currentSetupTask.fighter.pos === n.id) div.classList.add('selected-actor');
    if (interactionState === 'MANEUVER_QUEUE') {
      if (currentManeuverActor?.obj?.pos === n.id) div.classList.add('selected-actor');
      if (!currentManeuverActor && maneuverFightersQueue.some(f => f.obj.pos === n.id)) {
        div.classList.add('selectable-attacker');
      }
    }
    if (interactionState === 'POST_COMBAT_MOVE' && postCombatQueue.length > 0 && postCombatQueue[0].unit.obj.pos === n.id) div.classList.add('selected-actor');
    if (interactionState === 'BIGFOOT_ZONE_SELECT' && pendingBigfootZoneSelection?.unit.pos === n.id) { div.classList.add('selected-actor'); div.classList.add('brm-choice-valid'); }
    if (isDefendingState && tempTarget && tempTarget.obj.pos === n.id) div.classList.add('selected-actor');
    if (isAtkBoostState && tempAttacker && tempAttacker.obj.pos === n.id) div.classList.add('selected-actor');
    
    // Destaque de lutadores válidos para mover
    const isCombatMoverCandidate = interactionState === 'CHOOSE_COMBAT_MOVER' && pendingCombatMoveChoice && pendingCombatMoveChoice.candidates.some(c => c.obj.pos === n.id);
    if (isCombatMoverCandidate) {
      div.classList.add('selected-actor', 'selectable-attacker', 'brm-choice-valid');
    }
    
    if (interactionState === 'RESTLESS_SPIRITS_SELECT') {
      let merlin = (currentFighter.sidekicks || []).find(s => s.name === 'Merlin' && s.hp > 0 && s.pos >= 0);
      if (merlin && shareZone(merlin.pos, n.id)) div.classList.add('valid-target');
    }
    if (interactionState === 'RESTLESS_SPIRITS_ADJACENT' && restlessSpiritsPrimaryNode !== null && calcDistance(restlessSpiritsPrimaryNode, n.id) === 1) {
      div.classList.add('valid-target');
    }

    if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) {
      if (pendingBoardPick.kind === 'FOG') {
        const fogNodes = pendingBoardPick.fogOwner?.fogNodes || [];
        for (const idx of pendingBoardPick.byIndex.keys()) {
          if (fogNodes[idx] === n.id) {
            div.classList.add(pendingBoardPick.selectedIndex === idx ? 'selected-actor' : 'selectable-attacker');
          }
        }
      } else if (pendingBoardPick.kind === 'SPACE') {
        if (pendingBoardPick.dragUnit?.obj?.pos === n.id) div.classList.add('selected-actor');
        const spaceOpt = (pendingBoardPick.options || []).find(o => o.pos === n.id);
        if (spaceOpt?.crossed?.length) {
          div.classList.add('brm-charge-hit-cell');
          div.dataset.brmChargeHit = `🐎 -${spaceOpt.crossed.length}`;
        } else {
          delete div.dataset.brmChargeHit;
        }
      } else if (pendingBoardPick.kind === 'UNIT' && pendingBoardPick.options.some(o => o.unit?.obj?.pos === n.id)) {
        div.classList.add('selectable-attacker');
      }
    }
    if ((isMoving || interactionState === 'BOARD_DIRECT_PICK' || interactionState === 'SETUP_SIDEKICKS' || interactionState === 'SETUP_FOG' || interactionState === 'DIVINE_INTERVENTION_TELEPORT' || interactionState === 'LOOKING_GLASS_TELEPORT' || interactionState === 'BIGFOOT_ZONE_SELECT') && validMoves.includes(n.id)) div.classList.add('valid-move');
    // V96.6: apenas casas já consideradas válidas pelo motor recebem contorno de escolha.
    if (!isMapEditorActive && (validMoves.includes(n.id) || div.classList.contains('valid-target') || div.classList.contains('selectable-attacker'))) div.classList.add('brm-choice-valid');

    let piece = getFighterAt(n.id);
    if (piece && div.classList.contains('brm3-fog-cell')) div.classList.add('brm3-fog-occupied');
    // Destaques V21: derivados das mesmas condições usadas pelo clique na casa.
    // Não altera caminho, alcance, ação ou validação de ataque.
    if (!isMapEditorActive && piece && !isCombatMoverCandidate && (isMoving || interactionState === 'SETUP_SIDEKICKS' || interactionState === 'ATTACK_SELECT_TARGET')) {
      div.classList.add('blocked-space');
    }
    if (!isMapEditorActive && piece && interactionState === 'ATTACK_SELECT_TARGET' &&
        tempAttacker && piece.player !== activePlayer && canAttack(tempAttacker,piece)) {
      div.classList.add('valid-target');
      div.classList.remove('blocked-space');
    }
    if (!isMapEditorActive && piece && interactionState === 'ATTACK_SELECT_ATTACKER' &&
        piece.player === activePlayer && tempAttackCardIdx >= 0) {
      const atkCard = (activePlayer===1?fighter1:fighter2).hand[tempAttackCardIdx];
      if (atkCard && (atkCard.who==='ANY' || (atkCard.who==='HERO' && piece.isHero) ||
          (atkCard.who==='SIDEKICK' && !piece.isHero))) div.classList.add('selectable-attacker');
    }
    if (!isMapEditorActive && (div.classList.contains('valid-target') || div.classList.contains('selectable-attacker'))) div.classList.add('brm-choice-valid');
    if (piece && !isMapEditorActive) {
       let cssClass = piece.isHero ? 'cell-token' : 'sidekick-token'; let pClass = piece.player === 1 ? 'token-1' : 'token-2';
       if (piece.isHero && piece.obj.id === 'jekyll') {
         const form = piece.obj.form === 'HYDE' ? 'HYDE' : 'JEKYLL';
         const formTitle = `${piece.obj.name} (${form === 'HYDE' ? 'Sr. Hyde' : 'Dr. Jekyll'})`;
         const existingCoin = div.querySelector(`.jekyll-coin-token.${pClass}`);
         if (existingCoin) {
           existingCoin.dataset.form = form;
           existingCoin.classList.toggle('form-hyde', form === 'HYDE');
           existingCoin.classList.toggle('form-jekyll', form !== 'HYDE');
           existingCoin.title = formTitle;
         } else {
           const tokenWrap = document.createElement('div');
           tokenWrap.className = `${cssClass} ${pClass} jekyll-coin-token ${form === 'HYDE' ? 'form-hyde' : 'form-jekyll'}`;
           tokenWrap.dataset.form = form;
           tokenWrap.title = formTitle;
           const coin = document.createElement('div');
           coin.className = 'jekyll-token-coin';
           const frontFace = document.createElement('div');
           frontFace.className = 'jekyll-token-face jekyll-token-front';
           const frontImg = document.createElement('img');
           frontImg.className = 'token-art-img';
           frontImg.src = encodeURI('LAYOUT/ICONES DOS HEROIS/jekyll.png');
           frontImg.alt = '';
           frontImg.draggable = false;
           frontFace.appendChild(frontImg);
           const backFace = document.createElement('div');
           backFace.className = 'jekyll-token-face jekyll-token-back';
           const backImg = document.createElement('img');
           backImg.className = 'token-art-img';
           backImg.src = encodeURI('LAYOUT/ICONES DOS HEROIS/hyde.png');
           backImg.alt = '';
           backImg.draggable = false;
           backFace.appendChild(backImg);
           coin.append(frontFace, backFace);
           tokenWrap.appendChild(coin);
           div.replaceChildren(tokenWrap);
         }
       } else {
         let extraAliceClass = (piece.isHero && piece.obj.id === 'alice') ? (piece.obj.size === 'BIG' ? 'alice-big' : 'alice-small') : '';
         const tokenImgSrc = piece.obj.iconImg ? encodeURI(piece.obj.iconImg) : '';
         const tokenArtHtml = tokenImgSrc
           ? `<img class="token-art-img" src="${tokenImgSrc}" alt="" draggable="false" decoding="async">`
           : (piece.obj.iconFallback || piece.obj.icon || '★');
         let hpBadge = (!piece.isHero && piece.owner.id !== 'robinhood') ? `<div class="token-hp-badge">❤️${piece.obj.hp}</div>` : '';
         let bonusTagHtml = '';
         if (div.classList.contains('valid-target') && tempAttacker && typeof brm5GetAttackPreviewBonuses === 'function') {
           const atkOwner = activePlayer === 1 ? fighter1 : fighter2;
           const atkCard = (atkOwner && tempAttackCardIdx >= 0) ? atkOwner.hand?.[tempAttackCardIdx] : pendingAttackCard;
           const prevB = atkCard ? brm5GetAttackPreviewBonuses(tempAttacker, piece, atkCard, atkOwner) : null;
           if (prevB && prevB.items.length > 0) {
             const shortTxt = prevB.items.map(it => it.shortLabel).join(' · ');
             const valPart = prevB.effectiveVal !== prevB.baseVal ? ` (⚔️${prevB.effectiveVal})` : '';
             bonusTagHtml = `<div class="b5-target-bonus-tag">${shortTxt}${valPart}</div>`;
           }
         }
         const nextToken = `<div class="${cssClass} ${pClass} ${extraAliceClass}" title="${piece.obj.name}">${tokenArtHtml}${hpBadge}${bonusTagHtml}</div>`;
         if (div.innerHTML !== nextToken) div.innerHTML = nextToken;
       }
    } else {
      const nextEmpty=isMapEditorActive ? `<span style="font-size:10px; color:#fff; text-shadow:0 1px 3px #000; font-weight:900; background:rgba(0,0,0,0.6); padding:1px 5px; border-radius:4px; pointer-events:none;">${n.id + 1}</span>` : '';
      if (div.innerHTML !== nextEmpty) div.innerHTML=nextEmpty;
    }
  });

  // Beta 4.0 — Portas Táticas de Heorot (abrem por 1 movimento, fecham por 0 durante Manobra)
  container.querySelectorAll('.brm4-door-token').forEach(el => el.remove());
  const activeDoors = brm4GetActiveDoors();
  if (activeDoors.length > 0 && !isMapEditorActive) {
    const inManeuverDoors = interactionState === 'MANEUVER_QUEUE' && !isSelectingBoostCard && !botIsActing;
    const maxClosed = brm4GetMaxClosedDoors();
    activeDoors.forEach(door => {
      const closed = brm4ClosedDoors.has(door.id);
      const actorForDoor = inManeuverDoors ? brm4FindManeuverDoorActor(door.id) : null;
      const isAdj = !!actorForDoor;
      const remainingMov = actorForDoor ? (actorForDoor === currentManeuverActor ? getManeuverMaxDist(actorForDoor) : ((actorForDoor.owner?.move || 2) + currentManeuverBoostBonus)) : 0;
      const canClose = isAdj && !closed && brm4ClosedDoors.size < maxClosed;
      const canOpen = isAdj && closed && remainingMov >= 1;
      const adjClosedNoMov = isAdj && closed && remainingMov < 1;
      const interactive = canClose || canOpen;
      if (!closed && !interactive) return;
      const dEl = document.createElement('button');
      dEl.type = 'button';
      dEl.className = `brm4-door-token ${door.orientation === 'vertical' ? 'door-vertical' : 'door-horizontal'} ${closed ? 'is-closed' : 'is-open-action'} ${interactive ? 'is-interactive' : ''}`;
      dEl.style.left = `${door.x}px`;
      dEl.style.top = `${door.y}px`;
      dEl.dataset.doorId = door.id;
      dEl.title = closed
        ? (canOpen ? `${door.label} (FECHADA) — Clique para ABRIR (custa 1 mov.)` : (adjClosedNoMov ? `${door.label} (FECHADA) — Sem movimento restante para abrir (custa 1 mov.; use Reforço ou abra no próximo turno)` : `${door.label} (FECHADA — bloqueia movimento, ataques e zonas)`))
        : `${door.label} (ABERTA) — Clique para FECHAR (grátis: 0 mov.)`;
      if (closed) {
        const tagHtml = canOpen
          ? '<span class="brm4-door-tag unlock-tag">🔓 ABRIR (-1)</span>'
          : (adjClosedNoMov ? '<span class="brm4-door-tag locked-tag">🔒 0 MOV.</span>' : '');
        dEl.innerHTML = `<span class="brm4-door-bar"></span>${tagHtml}`;
        const dBar = dEl.querySelector('.brm4-door-bar');
        if (dBar) dBar.style.backgroundImage = `${formatCardUrl('LAYOUT/ACESSÓRIOS/marcador de porta fechada_heorot.png')}, ${formatCardUrl('LAYOUT/ACESSORIOS/marcador de porta fechada_heorot.png')}`;
      } else {
        dEl.innerHTML = `<span class="brm4-door-tag open-tag">🚪 FECHAR (0)</span>`;
      }
      if (interactive) {
        dEl.onclick = (e) => { e.stopPropagation(); brm4ToggleDoorDuringManeuver(door.id); };
      } else {
        dEl.disabled = true;
      }
      container.appendChild(dEl);
    });
  }

  const handBox = document.getElementById('cards-hand-rack'); handBox.innerHTML = '';
  let myAliveSidekicks = (handOwner.sidekicks || []).filter(s => s.hp > 0 && s.pos >= 0).length;
  const totalHand = handOwner.hand.length; const midIndex = (totalHand - 1) / 2;

  if (!privacyCoverActive) handOwner.hand.forEach((card, idx) => {
    const cardEl = document.createElement('div'); let isSidekickDeadLock = (card.who === 'SIDEKICK' && myAliveSidekicks === 0); let isValidDefenseCard = false;
    if (isDefendingState && tempTarget) { isValidDefenseCard = isCardValidForDefense(card, tempTarget); }

    const isValidHandPick = isHandPickState && pendingHandPick?.byCardIndex?.has(idx);
    const isArthurSelectedAttackCard = (interactionState === 'ARTHUR_PRE_BOOST_SELECT' && idx === tempAttackCardIdx);
    let cardLocked = botIsActing;
    if (isHandPickState) { cardLocked = !isValidHandPick; }
    else if (isSetupState || isSpecialBoardSelect || interactionState === 'CHOOSE_COMBAT_MOVER') { cardLocked = true; }
    else if (isDefendingState) { cardLocked = !isValidDefenseCard; } 
    else if (isAtkBoostState) { cardLocked = isArthurSelectedAttackCard; } 
    else { cardLocked = isLocked || (isMoving && !isSelectingBoostCard) || (!isSelectingBoostCard && !isDiscardingExcess && isSidekickDeadLock); }

    if (botIsActing) cardLocked = true;

    const offset = idx - midIndex; const rotAngle = (offset * 3.8).toFixed(2); const arcY = (Math.abs(offset) * Math.abs(offset) * 2.2).toFixed(1);
    cardEl.style.setProperty('--fan-rot', `${rotAngle}deg`); cardEl.style.setProperty('--fan-y', `${arcY}px`); cardEl.style.zIndex = 10 + idx;

    cardEl.className = `deck-card ${card.type} ${(isDefendingState && !isValidDefenseCard) ? 'not-defense-card' : ''} ${cardLocked ? 'locked' : ''} ${isArthurSelectedAttackCard ? 'arthur-attack-selected' : ''} ${(isSelectingBoostCard || (isAtkBoostState && !isArthurSelectedAttackCard)) ? 'boost-selectable' : ''} ${(isDiscardingExcess || isValidHandPick) ? 'discard-selectable' : ''} ${(isDefendingState && isValidDefenseCard) ? 'defend-selectable' : ''}`;
    if (isDefendingState) {
      cardEl.title = isValidDefenseCard
        ? `${card.name} — válida para defender ${tempTarget.obj.name}`
        : `${card.name} — NÃO pode defender (${card.type === 'ATAQUE' ? 'carta de ataque' : card.type === 'ESQUEMA' ? 'carta de esquema' : 'combatente incompatível'})`;
      cardEl.setAttribute('aria-disabled', String(!isValidDefenseCard));
    } else if (isArthurSelectedAttackCard) {
      cardEl.title = `⚔️ ${card.titlePt || card.name} — carta escolhida para o ataque (escolha OUTRA carta para reforçar ou clique em "⏩ Não Reforçar")`;
    } else if (isAtkBoostState) {
      cardEl.title = `⚡ Clique para usar [${card.titlePt || card.name}] como REFORÇO (+${card.boost || 1})`;
    }
    if (card.img) cardEl.style.backgroundImage = formatCardUrl(card.img);
    cardEl.innerHTML = isArthurSelectedAttackCard ? `<span class="arthur-atk-badge">⚔️ ATAQUE</span>` : ''; 
    
    cardEl.tabIndex = cardLocked ? -1 : 0;
    cardEl.setAttribute('role','button');
    cardEl.setAttribute('aria-label',`${card.name}, carta ${card.type}, valor ${card.val || 0}${cardLocked ? ', indisponível' : ''}`);
    cardEl.setAttribute('aria-disabled',String(cardLocked));
    cardEl.onmouseenter = () => showCardPreview(card, handOwner.id); cardEl.onmouseleave = () => hideCardPreview(); cardEl.oncontextmenu = (e) => { e.preventDefault(); inspectCard(card, handOwner.id); };
    cardEl.onfocus = () => showCardPreview(card, handOwner.id);
    cardEl.onblur = () => hideCardPreview();
    cardEl.onkeydown = e => {
      if (e.key==='Enter' || e.key===' ') {e.preventDefault();if(!cardLocked && cardEl.onclick) cardEl.click();}
      else if(e.key.toLowerCase()==='i'){e.preventDefault();inspectCard(card,handOwner.id);}
    };

    if (botIsActing) cardEl.onclick = null;
    else if (isHandPickState && isValidHandPick) cardEl.onclick = () => { hideCardPreview(); onHumanHandPickCard(idx); };
    else if (isDefendingState && isValidDefenseCard) cardEl.onclick = () => { hideCardPreview(); onHumanDefenseSelected(idx); };
    else if (isAtkBoostState) cardEl.onclick = () => { hideCardPreview(); onHumanAttackBoostSelected(idx); };
    else if (isDiscardingExcess && !cardLocked) cardEl.onclick = () => { hideCardPreview(); manualDiscardCard(idx); };
    else if (isSelectingBoostCard && !cardLocked) cardEl.onclick = () => { hideCardPreview(); applyBoostCardToManeuver(idx); };
    else if (!cardLocked && !isDefendingState && !isAtkBoostState) cardEl.onclick = () => { hideCardPreview(); playCardAction(idx); };
    handBox.appendChild(cardEl);
  });
  window.BRMatchedFX?.syncDiscard(fighter1, fighter2, currentFighter);
  refreshLocalHandoff();
  const isTransientZeroActionIdle = (interactionState === 'IDLE' && actionsLeft <= 0 && !isGameOver);
  if (currentGameMode === 'online' && onlineMySeat > 0 && !brmOnlineCombatAnimating && !brmOnlineSuppressAutoSync && !isTransientZeroActionIdle && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.() && !window.BRMatchedOnline.isApplyingRemote()) {
    window.BRMatchedOnline.scheduleSync();
  }
}

// ==========================================
// PONTE DO MULTIPLAYER ONLINE (v4.0 SALAS)
// ==========================================
let brmOnlineRevealSeq = 0;
let brmOnlineLastCombatReveal = null;
let brmOnlineLastSeenRevealId = 0;
let brmOnlineCombatAnimating = false;
let brmOnlineSuppressAutoSync = false;
let brmOnlinePendingResolveToken = '';
const brmOnlineConsumedResolveTokens = new Set();
let brmOnlineActiveDefenderChoiceKey = '';
let brmOnlineWasWaiting = false;
let brmOnlineLastAlertSig = '';
const brmOnlinePendingOpponentOps = [];

function brmOnlineQueueOpponentOp(op) {
  if (currentGameMode === 'online' && op) brmOnlinePendingOpponentOps.push(op);
}
function brmOnlineDrainOpponentOps() {
  return brmOnlinePendingOpponentOps.splice(0, brmOnlinePendingOpponentOps.length);
}
function brmDiscardRandomFromVictim(victim) {
  if (!victim || !Array.isArray(victim.hand) || !victim.hand.length) return null;
  const idx = Math.floor(Math.random() * victim.hand.length);
  const removed = victim.hand.splice(idx, 1)[0];
  if (currentGameMode === 'online' && removed && removed.hidden) {
    brmOnlineQueueOpponentOp({ type: 'discardRandom' });
    return { ...removed, name: 'Carta aleatória', titlePt: 'Carta aleatória', boost: 2, onlinePendingServer: true };
  }
  victim.discard.push(removed);
  if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(victim, removed, 'descarte aleatório');
  return removed;
}
function brmOnlineShowTurnToast(text, kind = 'turn', durationMs = 3000) {
  if (typeof document === 'undefined' || !document.body) return;
  let el = document.getElementById('brm-online-turn-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'brm-online-turn-toast';
    el.className = 'brm-online-turn-toast';
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.dataset.kind = kind;
  el.classList.remove('is-show');
  void el.offsetWidth;
  el.classList.add('is-show');
  clearTimeout(el._hideTimer);
  el._hideTimer = setTimeout(() => el.classList.remove('is-show'), Math.max(1200, Number(durationMs) || 3000));
}
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('focus', () => {
    window.BRMatchedDesktop?.flashFrame?.(false);
    if (typeof document !== 'undefined' && /^(🔔|🛡️|🎉)/.test(document.title || '')) {
      document.title = 'BRMATCHED — Beta 6.0 (Salas Online 24h)';
    }
  });
}
function brmOnlineNotifyTurnIfNeeded() {
  if (currentGameMode !== 'online' || isGameOver || !onlineMySeat) return;
  const waitingNow = isOnlineWaitingOpponent();
  const sig = `${activePlayer}:${interactionState}:${waitingNow}`;
  if (!waitingNow && (brmOnlineWasWaiting || (interactionState === 'DEFEND_SELECT_CARD' && sig !== brmOnlineLastAlertSig))) {
    brmOnlineLastAlertSig = sig;
    const notifyWindows = () => {
      try { window.BRMatchedDesktop?.flashFrame?.(true); } catch {}
    };
    if (interactionState === 'DEFEND_SELECT_CARD') {
      playSoundEffect('target.mp3', 660, 'triangle', 0.22);
      brmOnlineShowTurnToast('🛡️ VOCÊ ESTÁ SOB ATAQUE! Escolha sua defesa!', 'defense');
      notifyWindows();
      if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus?.())) document.title = '🛡️ DEFENDA-SE! — BRMATCHED';
    } else if (interactionState === 'IDLE') {
      playSoundEffect('confirm.mp3', 620, 'sine', 0.2);
      brmOnlineShowTurnToast('⚔️ É A SUA VEZ!', 'turn');
      notifyWindows();
      if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus?.())) document.title = '🔔 SUA VEZ! — BRMATCHED';
    } else if (interactionState === 'SETUP_SIDEKICKS' || interactionState === 'SETUP_FOG' || interactionState === 'SETUP_ALICE_SIZE' || interactionState === 'SETUP_MULLIGAN') {
      playSoundEffect('confirm.mp3', 560, 'sine', 0.16);
      brmOnlineShowTurnToast(interactionState === 'SETUP_MULLIGAN' ? '🃏 SUA VEZ: MULLIGAN DA MÃO INICIAL!' : '📍 SUA VEZ NA PREPARAÇÃO!', 'turn');
      notifyWindows();
      if (typeof document !== 'undefined' && (document.hidden || !document.hasFocus?.())) document.title = '🔔 SUA VEZ! — BRMATCHED';
    }
  }
  brmOnlineWasWaiting = waitingNow;
}
function brmOnlineReplayCombatReveal(rev) {
  if (!rev || !rev.id || rev.id <= brmOnlineLastSeenRevealId) return;
  brmOnlineLastSeenRevealId = rev.id;
  if (rev.actorSeat === onlineMySeat) return;
  clearCombatTimers();
  const overlay = document.getElementById('combat-reveal-overlay');
  if (!overlay) return;
  overlay.style.display = 'flex';
  const atkRef = { player: rev.atkPlayer, isHero: rev.atkIsHero, obj: { name: rev.atkName } };
  const defRef = { player: rev.defPlayer, isHero: rev.defIsHero, obj: { name: rev.defName } };
  brmRenderRevealFighterName(document.getElementById('rev-atk-name'), atkRef);
  brmRenderRevealFighterName(document.getElementById('rev-def-name'), defRef);
  const atkBox = document.getElementById('rev-atk-box');
  const defBox = document.getElementById('rev-def-box');
  const defWrapper = document.getElementById('rev-def-wrapper');
  const atkCross = document.getElementById('rev-atk-cross');
  const defCross = document.getElementById('rev-def-cross');
  const atkPow = document.getElementById('rev-atk-pow');
  const defPow = document.getElementById('rev-def-pow');
  const logText = document.getElementById('rev-log-text');
  if (atkBox) atkBox.classList.remove('flipped');
  if (defBox) defBox.classList.remove('flipped');
  const atkBack = document.getElementById('rev-atk-back'); if (atkBack) atkBack.style.backgroundImage = formatCardUrl(rev.atkCardBack);
  const atkFront = document.getElementById('rev-atk-front'); if (atkFront) atkFront.style.backgroundImage = formatCardUrl(rev.atkCardImg);
  if (atkCross) atkCross.style.opacity = 0;
  if (atkPow) { atkPow.style.opacity = 0; atkPow.innerText = String(rev.atkCardVal); }
  if (defCross) defCross.style.opacity = 0;
  if (defPow) { defPow.style.opacity = 0; defPow.innerText = rev.hasDefCard ? String(rev.defCardVal) : '0'; }
  if (defWrapper) defWrapper.style.opacity = rev.hasDefCard ? 1 : 0.4;
  const defBack = document.getElementById('rev-def-back'); if (defBack) defBack.style.backgroundImage = rev.hasDefCard ? formatCardUrl(rev.defCardBack) : 'none';
  const defFront = document.getElementById('rev-def-front'); if (defFront) defFront.style.backgroundImage = rev.hasDefCard ? formatCardUrl(rev.defCardImg) : 'none';
  if (logText) { logText.innerText = `${rev.atkName} atacou ${rev.defName}!`; logText.style.color = '#e2e8f0'; }

  // Ritmo espelhado (~2s por etapa) para o defensor e espectadores lerem as cartas, Fintas e cada efeito!
  let delay = 350;
  trackTimeout(() => {
    playSoundEffect('card_flip.mp3', 600, 'triangle', 0.2);
    if (atkBox && defBox) brmFlipCombatCardsTogether(atkBox, defBox, !!rev.hasDefCard);
  }, delay);
  delay += 1400;
  trackTimeout(() => {
    if (atkPow) { atkPow.innerText = String(rev.atkCardVal); atkPow.style.opacity = 1; }
    if (defPow && rev.hasDefCard) { defPow.innerText = String(rev.defCardVal); defPow.style.opacity = 1; }
  }, delay);
  delay += 1500;
  if (rev.atkFeinted || rev.defFeinted) {
    trackTimeout(() => {
      playSoundEffect('feint.mp3', 150, 'sawtooth', 0.3);
      if (logText) logText.style.color = 'var(--accent-red)';
      if (rev.atkFeinted) {
        if (logText) logText.innerText = '⚠️ O ATAQUE FOI FINTADO!';
        if (atkCross) atkCross.style.opacity = 1;
      }
      if (rev.defFeinted) {
        if (logText) logText.innerText = '⚠️ A DEFESA FOI FINTADA!';
        if (defCross) defCross.style.opacity = 1;
      }
    }, delay);
    delay += 2000;
  }
  const replayLogs = Array.isArray(rev.visualLogs) ? rev.visualLogs : [];
  replayLogs.forEach(log => {
    trackTimeout(() => {
      playSoundEffect('power_up.mp3', 700, 'sine', 0.1);
      if (logText) { logText.style.color = 'var(--accent-gold)'; logText.innerText = log; }
      if (atkPow) { atkPow.innerText = String(rev.atkPower); atkPow.style.transform = 'scale(1.25)'; setTimeout(() => { atkPow.style.transform = 'scale(1)'; }, 300); }
      if (defPow && rev.hasDefCard) { defPow.innerText = String(rev.defPower); defPow.style.transform = 'scale(1.25)'; setTimeout(() => { defPow.style.transform = 'scale(1)'; }, 300); }
    }, delay);
    delay += 2000;
  });
  trackTimeout(() => {
    if (atkPow) { atkPow.innerText = String(rev.atkPower); atkPow.style.opacity = 1; }
    if (defPow && rev.hasDefCard) { defPow.innerText = String(rev.defPower); defPow.style.opacity = 1; }
    if (logText) {
      if (rev.defenderWonCombat) {
        playSoundEffect('block.mp3', 250, 'sawtooth', 0.35);
        logText.style.color = 'var(--accent-cyan)';
        logText.innerText = '🛡️ DEFESA SUCESSO! Dano anulado.';
      } else {
        playSoundEffect('sword_hit.mp3', 180, 'square', 0.35);
        logText.style.color = 'var(--accent-red)';
        logText.innerText = `💥 SUCESSO! Causou ${rev.netDamage} de dano!`;
      }
    }
  }, delay);
  delay += 2300;
  trackTimeout(() => { overlay.style.display = 'none'; }, delay);
}
function brmOnlineCloneFighter(f) {
  if (!f) return null;
  const copy = Object.assign({}, f);
  delete copy.owner;
  copy.hand = Array.isArray(f.hand) ? f.hand.map(c => Object.assign({}, c)) : [];
  copy.deck = Array.isArray(f.deck) ? f.deck.map(c => Object.assign({}, c)) : [];
  copy.discard = Array.isArray(f.discard) ? f.discard.map(c => Object.assign({}, c)) : [];
  copy.fogNodes = Array.isArray(f.fogNodes) ? [...f.fogNodes] : [];
  copy.sidekicks = Array.isArray(f.sidekicks) ? f.sidekicks.map(s => {
    const sc = Object.assign({}, s);
    delete sc.owner;
    return sc;
  }) : [];
  return copy;
}
function brmOnlineSerializeUnitRef(ref) {
  if (!ref || !ref.obj) return null;
  const owner = ref.player === 1 ? fighter1 : fighter2;
  let skIdx = -1;
  if (!ref.isHero) {
    const sks = owner?.sidekicks || [];
    skIdx = sks.indexOf(ref.obj);
    if (skIdx < 0) skIdx = sks.findIndex(s => s && s.pos === ref.obj.pos && s.name === ref.obj.name);
  }
  return { player: ref.player, isHero: !!ref.isHero, skIdx };
}
function brmOnlineHydrateUnitRef(raw) {
  if (!raw || !raw.player) return null;
  const owner = raw.player === 1 ? fighter1 : fighter2;
  if (!owner) return null;
  const obj = raw.isHero ? owner : owner.sidekicks?.[raw.skIdx];
  if (!obj) return null;
  return { player: raw.player, obj, isHero: !!raw.isHero, owner };
}
function onlineExportLocalState() {
  if (!fighter1 || !fighter2 || !fighter1.id || !fighter2.id) return null;
  const mapTask = (t) => t ? { player: t.player, type: t.type, index: t.index, total: t.total, count: t.count, placed: t.placed } : null;
  return {
    activeArenaId,
    activePlayer,
    startingPlayer: startingPlayer === 2 ? 2 : 1,
    actionsLeft,
    interactionState,
    isGameOver,
    lastDefeatByExhaustion: !!lastDefeatByExhaustion,
    brmBattleRound: typeof brmBattleRound !== 'undefined' ? brmBattleRound : 1,
    closedDoors: [...brm4ClosedDoors],
    fighter1: brmOnlineCloneFighter(fighter1),
    fighter2: brmOnlineCloneFighter(fighter2),
    setupQueue: Array.isArray(setupQueue) ? setupQueue.map(mapTask) : [],
    currentSetupTask: mapTask(currentSetupTask),
    pendingAttackCard: pendingAttackCard ? Object.assign({}, pendingAttackCard) : null,
    pendingDefenseCard: pendingDefenseCard ? Object.assign({}, pendingDefenseCard) : null,
    pendingArthurBoostCard: pendingArthurBoostCard ? Object.assign({}, pendingArthurBoostCard) : null,
    tempAttacker: brmOnlineSerializeUnitRef(tempAttacker),
    tempTarget: brmOnlineSerializeUnitRef(tempTarget),
    postCombatQueue: Array.isArray(postCombatQueue)
      ? postCombatQueue.map(q => ({ unit: brmOnlineSerializeUnitRef(q.unit), dist: q.dist, ignoreEnemies: !!q.ignoreEnemies, effect: q.effect || null, controllerPlayer: q.controllerPlayer || null }))
      : [],
    pendingTeleportController: pendingTeleportController || 0,
    pendingBewildermentChoice: !!pendingBewildermentChoice,
    pendingTeleportUnitRef: (() => {
      if (!pendingTeleportUnit) return null;
      if (pendingTeleportUnit === fighter1) return { player: 1, isHero: true, skIdx: -1 };
      if (pendingTeleportUnit === fighter2) return { player: 2, isHero: true, skIdx: -1 };
      const s1 = (fighter1.sidekicks || []).indexOf(pendingTeleportUnit);
      if (s1 >= 0) return { player: 1, isHero: false, skIdx: s1 };
      const s2 = (fighter2.sidekicks || []).indexOf(pendingTeleportUnit);
      if (s2 >= 0) return { player: 2, isHero: false, skIdx: s2 };
      return null;
    })(),
    pendingLookingGlassPlayer: pendingLookingGlassPlayer || 0,
    pendingCombatMoveChoice: pendingCombatMoveChoice ? {
      controllerPlayer: pendingCombatMoveChoice.controllerPlayer,
      candidates: (pendingCombatMoveChoice.candidates || []).map(brmOnlineSerializeUnitRef).filter(Boolean),
      dist: pendingCombatMoveChoice.dist,
      cardLabel: pendingCombatMoveChoice.cardLabel || ''
    } : null,
    pendingBigfootZoneSelection: pendingBigfootZoneSelection && pendingBigfootZoneSelection.unit ? {
      unit: brmOnlineSerializeUnitRef({
        player: pendingBigfootZoneSelection.ownerPlayer,
        obj: pendingBigfootZoneSelection.unit,
        isHero: pendingBigfootZoneSelection.unit.isHero !== false
      }),
      ownerPlayer: pendingBigfootZoneSelection.ownerPlayer,
      label: pendingBigfootZoneSelection.label || 'Desengajar'
    } : null,
    pendingWingedFrenzyRevive: pendingWingedFrenzyRevive ? { player: pendingWingedFrenzyRevive.player } : null,
    pendingJackalopeHorns: pendingJackalopeHorns && pendingJackalopeHorns.unit ? {
      player: pendingJackalopeHorns.player,
      unit: brmOnlineSerializeUnitRef({
        player: pendingJackalopeHorns.player,
        obj: pendingJackalopeHorns.unit,
        isHero: pendingJackalopeHorns.unit.isHero !== false
      })
    } : null,
    bigfootTurnEndProcessed: !!bigfootTurnEndProcessed,
    restlessSpiritsPrimaryNode: Number.isInteger(restlessSpiritsPrimaryNode) ? restlessSpiritsPrimaryNode : null,
    pendingOnlineAfterMover: pendingOnlineAfterMover ? {
      player: pendingOnlineAfterMover.player,
      unitA: brmOnlineSerializeUnitRef(pendingOnlineAfterMover.unitA),
      unitB: brmOnlineSerializeUnitRef(pendingOnlineAfterMover.unitB),
      dist: pendingOnlineAfterMover.dist,
      label: pendingOnlineAfterMover.label || ''
    } : null,
    pendingOnlineEffect: pendingOnlineEffect ? Object.assign({}, pendingOnlineEffect) : null,
    brm5PendingBonusAttack: (typeof brm5PendingBonusAttack !== 'undefined' && brm5PendingBonusAttack) ? {
      attacker: brmOnlineSerializeUnitRef(brm5PendingBonusAttack.attacker),
      target: brmOnlineSerializeUnitRef(brm5PendingBonusAttack.target),
      card: brm5PendingBonusAttack.card ? Object.assign({}, brm5PendingBonusAttack.card) : null
    } : null,
    pendingCombatResolveToken: brmOnlinePendingResolveToken || '',
    lastCombatReveal: brmOnlineLastCombatReveal ? Object.assign({}, brmOnlineLastCombatReveal) : null,
    damageStats: typeof brmDamageStats !== 'undefined'
      ? { p1: Math.max(0, Number(brmDamageStats.p1) || 0), p2: Math.max(0, Number(brmDamageStats.p2) || 0) }
      : { p1: 0, p2: 0 },
    battleHistory: Array.isArray(brmBattleHistory)
      ? brmBattleHistory.slice(-60).map(e => ({
          time: String(e.time || '').slice(0, 20),
          round: Math.max(1, Number(e.round) || 1),
          player: ['p1', 'p2'].includes(e.player) ? e.player : 'sys',
          text: String(e.text || '').slice(0, 280),
        }))
      : [],
    bannerText: document.getElementById('turn-banner')?.innerText || '',
  };
}
function onlineApplyServerState(remote, mySeat, forceInitNodes = false) {
  if (!remote || !remote.fighter1 || !remote.fighter2) return true;
  if (brmOnlineCombatAnimating && !forceInitNodes) return false;
  if (v59ChoiceActive && !remote.isGameOver && !forceInitNodes) return false;
  if (isGameOver && !remote.isGameOver && !forceInitNodes) return true;
  onlineMySeat = (mySeat === 0) ? 0 : (mySeat || onlineMySeat || 1);
  currentGameMode = 'online';
  const targetArena = (remote.activeArenaId && ARENAS_DATA[remote.activeArenaId]) ? remote.activeArenaId : activeArenaId;
  const arenaChanged = !!(targetArena && targetArena !== activeArenaId);
  if (arenaChanged || forceInitNodes) {
    selectedBattleArena = targetArena || 'marmoreal';
    applyArenaMap(selectedBattleArena);
    drawBoardSvg();
  }
  fighter1 = brmOnlineCloneFighter(remote.fighter1); fighter1.owner = fighter1;
  (fighter1.sidekicks || []).forEach(s => { s.owner = fighter1; });
  fighter2 = brmOnlineCloneFighter(remote.fighter2); fighter2.owner = fighter2;
  (fighter2.sidekicks || []).forEach(s => { s.owner = fighter2; });
  const hudP1Ico = document.getElementById('hud-p1-ico'); if (hudP1Ico) { if (fighter1.iconImg) { hudP1Ico.style.backgroundImage = safeBgImg(fighter1.iconImg); hudP1Ico.innerText = ''; } else { hudP1Ico.style.backgroundImage = 'none'; hudP1Ico.innerText = fighter1.iconFallback || ''; } }
  const p1Pass = document.getElementById('hud-p1-passive'); if (p1Pass) p1Pass.innerText = fighter1.passive || '';
  const hudP2Ico = document.getElementById('hud-p2-ico'); if (hudP2Ico) { if (fighter2.iconImg) { hudP2Ico.style.backgroundImage = safeBgImg(fighter2.iconImg); hudP2Ico.innerText = ''; } else { hudP2Ico.style.backgroundImage = 'none'; hudP2Ico.innerText = fighter2.iconFallback || ''; } }
  const p2Pass = document.getElementById('hud-p2-passive'); if (p2Pass) p2Pass.innerText = fighter2.passive || '';
  activePlayer = remote.activePlayer || 1;
  startingPlayer = remote.startingPlayer === 2 ? 2 : 1;
  actionsLeft = Number.isInteger(remote.actionsLeft) ? remote.actionsLeft : 2;
  interactionState = remote.interactionState || 'IDLE';
  const wasAlreadyGameOver = isGameOver;
  isGameOver = !!remote.isGameOver;
  lastDefeatByExhaustion = !!remote.lastDefeatByExhaustion;
  isProcessingTurn = false;
  if (Number.isInteger(remote.brmBattleRound)) brmBattleRound = remote.brmBattleRound;
  brm4ClosedDoors = new Set(Array.isArray(remote.closedDoors) ? remote.closedDoors : []);
  rebuildGraph();
  const hydrateTask = (t) => t ? { player: t.player, type: t.type, index: t.index, total: t.total, count: t.count, placed: t.placed, fighter: t.player === 1 ? fighter1 : fighter2 } : null;
  setupQueue = Array.isArray(remote.setupQueue) ? remote.setupQueue.map(hydrateTask).filter(Boolean) : [];
  currentSetupTask = hydrateTask(remote.currentSetupTask);
  pendingAttackCard = remote.pendingAttackCard ? Object.assign({}, remote.pendingAttackCard) : null;
  pendingDefenseCard = remote.pendingDefenseCard ? Object.assign({}, remote.pendingDefenseCard) : null;
  pendingArthurBoostCard = remote.pendingArthurBoostCard ? Object.assign({}, remote.pendingArthurBoostCard) : null;
  tempAttacker = brmOnlineHydrateUnitRef(remote.tempAttacker);
  tempTarget = brmOnlineHydrateUnitRef(remote.tempTarget);
  postCombatQueue = Array.isArray(remote.postCombatQueue)
    ? remote.postCombatQueue.map(q => ({ unit: brmOnlineHydrateUnitRef(q.unit), dist: q.dist, ignoreEnemies: !!q.ignoreEnemies, effect: q.effect || null, controllerPlayer: q.controllerPlayer || null })).filter(q => q.unit)
    : [];
  pendingTeleportController = remote.pendingTeleportController || 0;
  pendingBewildermentChoice = !!remote.pendingBewildermentChoice;
  pendingTeleportUnit = brmOnlineHydrateUnitRef(remote.pendingTeleportUnitRef)?.obj || null;
  pendingLookingGlassPlayer = remote.pendingLookingGlassPlayer || 0;
  pendingCombatMoveChoice = remote.pendingCombatMoveChoice ? {
    controllerPlayer: remote.pendingCombatMoveChoice.controllerPlayer,
    candidates: (remote.pendingCombatMoveChoice.candidates || []).map(brmOnlineHydrateUnitRef).filter(Boolean),
    dist: remote.pendingCombatMoveChoice.dist,
    cardLabel: remote.pendingCombatMoveChoice.cardLabel || ''
  } : null;
  pendingBigfootZoneSelection = remote.pendingBigfootZoneSelection ? (() => {
    const hydrated = brmOnlineHydrateUnitRef(remote.pendingBigfootZoneSelection.unit);
    if (!hydrated?.obj) return null;
    return {
      unit: hydrated.obj,
      ownerPlayer: remote.pendingBigfootZoneSelection.ownerPlayer || hydrated.player,
      label: remote.pendingBigfootZoneSelection.label || 'Desengajar',
      done: () => {
        brmOnlineResumeAfterEffect();
        if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          window.BRMatchedOnline.scheduleSync('bigfoot-zone-done');
        }
      }
    };
  })() : null;
  pendingWingedFrenzyRevive = remote.pendingWingedFrenzyRevive ? {
    player: remote.pendingWingedFrenzyRevive.player,
    owner: remote.pendingWingedFrenzyRevive.player === 1 ? fighter1 : fighter2
  } : null;
  pendingJackalopeHorns = remote.pendingJackalopeHorns ? (() => {
    const hydrated = brmOnlineHydrateUnitRef(remote.pendingJackalopeHorns.unit);
    return hydrated?.obj ? { player: remote.pendingJackalopeHorns.player || hydrated.player, unit: hydrated.obj } : null;
  })() : null;
  bigfootTurnEndProcessed = !!remote.bigfootTurnEndProcessed;
  restlessSpiritsPrimaryNode = Number.isInteger(remote.restlessSpiritsPrimaryNode) ? remote.restlessSpiritsPrimaryNode : null;
  pendingOnlineAfterMover = remote.pendingOnlineAfterMover ? {
    player: remote.pendingOnlineAfterMover.player,
    unitA: brmOnlineHydrateUnitRef(remote.pendingOnlineAfterMover.unitA),
    unitB: brmOnlineHydrateUnitRef(remote.pendingOnlineAfterMover.unitB),
    dist: remote.pendingOnlineAfterMover.dist,
    label: remote.pendingOnlineAfterMover.label || ''
  } : null;
  pendingOnlineEffect = remote.pendingOnlineEffect ? Object.assign({}, remote.pendingOnlineEffect) : null;
  if (typeof brm5PendingBonusAttack !== 'undefined') {
    brm5PendingBonusAttack = remote.brm5PendingBonusAttack ? {
      attacker: brmOnlineHydrateUnitRef(remote.brm5PendingBonusAttack.attacker),
      target: brmOnlineHydrateUnitRef(remote.brm5PendingBonusAttack.target),
      card: remote.brm5PendingBonusAttack.card ? Object.assign({}, remote.brm5PendingBonusAttack.card) : null
    } : null;
  }
  brmOnlinePendingResolveToken = String(remote.pendingCombatResolveToken || '');
  pendingBoardPick = null;
  pendingHandPick = null;
  closeHandPickConfirmModal();
  const aliceModal = document.getElementById('alice-size-modal');
  if (aliceModal) {
    if (interactionState === 'SETUP_ALICE_SIZE' && currentSetupTask && currentSetupTask.player === onlineMySeat) {
      const titleEl = document.getElementById('alice-modal-title');
      if (titleEl) titleEl.innerText = `🍄 TAMANHO DA ALICE (JOGADOR ${currentSetupTask.player})`;
      aliceModal.classList.add('active');
    } else {
      aliceModal.classList.remove('active');
    }
  }
  const mulliganModal = document.getElementById('mulligan-modal');
  if (mulliganModal) {
    if (interactionState === 'SETUP_MULLIGAN' && currentSetupTask && currentSetupTask.player === onlineMySeat) {
      openMulliganModalForTask(currentSetupTask);
    } else {
      mulliganModal.classList.remove('active');
    }
  }
  if (onlineMySeat === 0) {
    setBannerLog(`👁️ Modo Espectador — Assistindo ao duelo ao vivo (${fighter1.name} × ${fighter2.name})!`, 'sys', true);
  } else if (isOnlineWaitingOpponent()) {
    const opp = onlineMySeat === 1 ? fighter2 : fighter1;
    setBannerLog(`⏳ Aguardando jogada de ${opp.name} (Online)...`, 'sys', true);
  } else if (remote.bannerText) {
    setBannerLog(remote.bannerText, activePlayer === 1 ? 'p1' : 'p2', true);
  }
  updateArenaUI(!!(forceInitNodes || arenaChanged));
  if (remote.lastCombatReveal) {
    brmOnlineReplayCombatReveal(remote.lastCombatReveal);
  }
  if (Array.isArray(remote.battleHistory) && remote.battleHistory.length) {
    brmHistoryRestore({ round: remote.brmBattleRound || brmBattleRound, events: remote.battleHistory, damageStats: remote.damageStats });
  } else if (remote.damageStats && typeof brmDamageStats !== 'undefined') {
    brmDamageStats.p1 = Math.max(0, Number(remote.damageStats.p1) || 0);
    brmDamageStats.p2 = Math.max(0, Number(remote.damageStats.p2) || 0);
    brmRenderDamageSummary();
  }
  brmOnlineNotifyTurnIfNeeded();
  if (isGameOver) {
    const goOverlay = document.getElementById('game-over-overlay');
    const overlayOpen = goOverlay && goOverlay.style.display === 'flex';
    if (!wasAlreadyGameOver || !overlayOpen) {
      isGameOver = false;
      checkGameWinner(true);
    }
    return;
  }
  if (interactionState === 'ONLINE_LOOKING_GLASS' && pendingLookingGlassPlayer === onlineMySeat) {
    const lgOwner = pendingLookingGlassPlayer === 1 ? fighter1 : fighter2;
    if (lgOwner) openLookingGlassModal(lgOwner);
    return;
  }
  if (interactionState === 'ONLINE_TURN_START' && activePlayer === onlineMySeat) {
    interactionState = 'IDLE';
    setTimeout(() => {
      if (isGameOver || activePlayer !== onlineMySeat) return;
      brmRunTurnStartAbility(() => {
        if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          window.BRMatchedOnline.scheduleSync('turn-start-resolved');
        }
      });
    }, 0);
    return;
  }
  if (interactionState === 'ONLINE_ROBIN_STEAL' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    const robinOwner = fx.ownerPlayer === 1 ? fighter1 : fighter2;
    const finishSteal = () => {
      brmRobinResumeScheme();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('robin-steal-resolved');
      }
    };
    const opts = [
      { label: 'Descartar 1 carta', discard: true, score: myFighter.hand.length ? 10 : -100 },
      { label: 'Não descartar (Robin compra 1)', discard: false, score: 0 }
    ];
    if (!myFighter.hand.length) opts.shift();
    v59Choose(opts, onlineMySeat, 'Roubo dos Ricos: escolha do oponente', choice => {
      if (choice?.discard && myFighter.hand.length) {
        const handOpts = myFighter.hand.map((c, i) => ({
          label: `${c.titlePt || c.name} (REFORÇO ${c.boost || 0})`,
          index: i, handPickOwner: myFighter, score: -(c.val || 0) - (c.boost || 0)
        }));
        v59Choose(handOpts, onlineMySeat, 'Roubo dos Ricos: descarte uma carta', pick => {
          const removed = (pick && myFighter.hand[pick.index]) ? myFighter.hand.splice(pick.index, 1)[0] : null;
          if (removed) {
            myFighter.discard.push(removed);
            addBattleLog(`🏹 Roubo dos Ricos: ${myFighter.name} descartou [${removed.titlePt || removed.name}].`, onlineMySeat === 1 ? 'p1' : 'p2');
          }
          finishSteal();
        }, true);
      } else {
        drawCard(robinOwner);
        addBattleLog(`🏹 Roubo dos Ricos: ${myFighter.name} não descartou — ${robinOwner.name} comprou +1 carta.`, fx.ownerPlayer === 1 ? 'p1' : 'p2');
        finishSteal();
      }
    });
    return;
  }
  if (interactionState === 'ONLINE_LARGE_HANDS' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    const card = [...(myFighter.discard || [])].reverse().find(c => c && c.name === (fx.cardName || 'What Large Hands You Have')) || null;
    const hasFlor = !!fx.hasFlor;
    const topOther = card ? brm4GetLittleRedBasketCard(myFighter, card) : null;
    const hasRealTopDiscard = !!(topOther && !topOther.isStartingBasket && myFighter.discard.includes(topOther));
    const opts = [];
    if (hasFlor && hasRealTopDiscard) {
      const topName = topOther.titlePt || topOther.name;
      opts.push({ label: `🌸 [Flor] Recuperar [${topName}] do topo do descarte`, mode: 'top', card: topOther, score: (topOther.val || 0) * 3 + 8 });
    }
    if (card) opts.push({ label: `Retornar [${card.titlePt || card.name}] para a mão`, mode: 'self', card, score: 12 });
    opts.push({ label: 'Deixar no descarte (manter símbolo [🐺 Lobo] na cesta)', mode: 'none', score: 2 });
    v59Choose(opts, onlineMySeat, 'Que Mãos Grandes Você Tem: escolha o que retornar para a mão', pick => {
      if (pick?.mode === 'self' && card) {
        const idx = brmFindCardIndexInPile(myFighter.discard, card);
        if (idx !== -1) {
          brm4CleanCardFlags(card);
          myFighter.hand.push(myFighter.discard.splice(idx, 1)[0]);
          addBattleLog(`🧺 Que Mãos Grandes Você Tem: ${myFighter.name} retornou [${card.titlePt || card.name}] para a mão.`, onlineMySeat === 1 ? 'p1' : 'p2');
        }
      } else if (pick?.mode === 'top' && pick.card) {
        const idx = brmFindCardIndexInPile(myFighter.discard, pick.card);
        if (idx !== -1) {
          brm4CleanCardFlags(pick.card);
          myFighter.hand.push(myFighter.discard.splice(idx, 1)[0]);
          globalThis.BRMatchedFX?.basketFX?.(myFighter.pos, 'flor');
          addBattleLog(`🌸 Que Mãos Grandes Você Tem: ${myFighter.name} recuperou [${pick.card.titlePt || pick.card.name}] do descarte!`, onlineMySeat === 1 ? 'p1' : 'p2');
        }
      }
      updateArenaUI();
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('large-hands-resolved');
      }
    });
    return;
  }
  if (interactionState === 'ONLINE_CODED_NOTES' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    for (let i = 0; i < 3; i++) if (!drawCard(myFighter)) break;
    if (isGameOver) return;
    const returnOne = (left) => {
      if (isGameOver) return;
      if (left <= 0 || !myFighter.hand.length) {
        brmOnlineSuppressAutoSync = true;
        try { updateArenaUI(); } finally { brmOnlineSuppressAutoSync = false; }
        brmOnlineResumeAfterEffect();
        if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          window.BRMatchedOnline.scheduleSync('coded-notes-resolved');
        }
        return;
      }
      v59Choose(myFighter.hand.map((c, i) => ({
        label: `Devolver ${c.titlePt || c.name}`,
        index: i, handPickOwner: myFighter, actionVerb: 'devolver ao topo do baralho', score: -(c.val || 0)
      })), onlineMySeat, 'Anotações Codificadas: escolha uma carta para o topo do baralho', pick => {
        if (pick && myFighter.hand[pick.index]) {
          myFighter.deck.push(myFighter.hand.splice(pick.index, 1)[0]);
        }
        returnOne(left - 1);
      }, true);
    };
    returnOne(2);
    return;
  }
  if (interactionState === 'ONLINE_DEFENDER_COMBAT_CHOICE' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    const choiceKey = `${fx.type}:${pendingAttackCard?.name || ''}:${pendingDefenseCard?.name || ''}:${activePlayer}`;
    if (brmOnlineActiveDefenderChoiceKey === choiceKey) return;
    brmOnlineActiveDefenderChoiceKey = choiceKey;
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    const sendBackToResolve = (evName) => {
      brmOnlineActiveDefenderChoiceKey = '';
      pendingOnlineEffect = null;
      brmOnlinePendingResolveToken = `${Date.now()}-${++brmOnlineRevealSeq}`;
      interactionState = 'ONLINE_RESOLVE_COMBAT';
      brmOnlineSuppressAutoSync = true;
      try { updateArenaUI(); } finally { brmOnlineSuppressAutoSync = false; }
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        if (typeof window.BRMatchedOnline.pushStateNow === 'function') window.BRMatchedOnline.pushStateNow(evName);
        else window.BRMatchedOnline.scheduleSync(evName);
      }
    };
    const runDeferredDefenderChoice = () => {
      if (isGameOver || interactionState !== 'ONLINE_DEFENDER_COMBAT_CHOICE') { brmOnlineActiveDefenderChoiceKey = ''; return; }
    if (typeof brm5HandleOnlineDefenderChoice === 'function' && brm5HandleOnlineDefenderChoice(fx, myFighter, onlineMySeat, sendBackToResolve)) {
      return;
    }
    if (typeof brm6HandleOnlineDefenderChoice === 'function' && brm6HandleOnlineDefenderChoice(fx, myFighter, onlineMySeat, sendBackToResolve)) {
      return;
    }
    if (fx.type === 'DO_MY_BIDDING' && pendingDefenseCard && Array.isArray(fx.options) && fx.options.length) {
      v59Choose(fx.options.map(item => ({
        label: `Escolher ataque: ${item.card?.titlePt || item.card?.name} (valor ${item.card?.val || 0})`,
        choice: item.card, card: item.card, existing: !!item.existing, handIdx: item.handIdx,
        tag: item.existing ? 'CARTA JOGADA' : 'DA MÃO',
        revealBadge: `👁️ MÃO REVELADA DE ${String(fx.attackerName || 'OPONENTE').toUpperCase()}`,
        score: -Number(item.card?.val || 0)
      })), onlineMySeat, 'Drácula — Cumpra Minhas Ordens: escolha o ataque', picked => {
        pendingDefenseCard._onlineBiddingPick = {
          existing: !!(picked ? picked.existing : true),
          handIdx: picked ? picked.handIdx : -1,
          cardName: picked?.card?.name || ''
        };
        pendingDefenseCard.brm3BiddingActivated = true;
        sendBackToResolve('bidding-chosen');
      }, true);
      return;
    }
    if (fx.type === 'EQUAL_GRENDEL_DEF' && pendingDefenseCard) {
      const dmgVal = Number(fx.attackVal) || 0;
      v59Choose([
        { label: `🔥 Gastar 2 de Fúria: causar ${dmgVal} de dano imediato a ${fx.attackerName || 'atacante'}`, spend: true, score: dmgVal >= 3 ? 24 : 4 },
        { label: 'Não gastar Fúria', spend: false, score: 6 }
      ], onlineMySeat, 'O Igual de Grendel (INSTANTÂNEO): gastar 2 de Fúria?', pick => {
        pendingDefenseCard.brm4EqualGrendelResolved = true;
        if (pick?.spend && brm4SpendRage(myFighter, 2, 'O Igual de Grendel')) {
          pendingDefenseCard.brm4EqualGrendelSpent = true;
          pendingDefenseCard._onlineEqualGrendelApplyDmg = dmgVal;
        }
        sendBackToResolve('equal-grendel-chosen');
      });
      return;
    }
    if (fx.type === 'DEDUCE_DEF' && pendingDefenseCard) {
      const aVal = Number(fx.attackVal) || 0;
      const aBoost = Number(fx.attackBoost) || 0;
      v59Choose([
        { label: `Usar REFORÇO (${aBoost}) como valor impresso de [${fx.attackName || 'Ataque'}]`, apply: true, score: aBoost < aVal ? 10 : 0 },
        { label: `Manter valor impresso (${aVal}) de [${fx.attackName || 'Ataque'}]`, apply: false, score: aBoost >= aVal ? 10 : 0 }
      ], onlineMySeat, 'Deduzir Estratégia: substituir o valor impresso pelo REFORÇO?', pick => {
        pendingDefenseCard.brm3DeduceChoice = !!pick?.apply;
        sendBackToResolve('deduce-chosen');
      });
      return;
    }
    if (fx.type === 'WAR_KING_DEF' && pendingDefenseCard) {
      const maxR = Math.min(Number(fx.maxRage) || 0, brm4GetRage(myFighter));
      const baseDef = Number(fx.defVal) || Number(pendingDefenseCard.val) || 1;
      const atkVal = Number(fx.attackVal) || 0;
      const opts = [];
      for (let s = 0; s <= maxR; s++) {
        const projDef = baseDef + s * 2;
        const needed = Math.max(0, atkVal - projDef);
        opts.push({
          label: s === 0 ? `Não gastar Fúria (Defesa ${baseDef} contra [${fx.attackName || 'Ataque'}]: ${atkVal})` : `🔥 Gastar ${s} de Fúria (Defesa +${s * 2} → ${projDef})`,
          spend: s,
          score: needed === 0 ? 28 - s * 3 : (s === maxR ? 18 : 10)
        });
      }
      v59Choose(opts, onlineMySeat, `O Rei da Guerra (Fúria: ${maxR}/3 · Ataque [${fx.attackName || 'Ataque'}]: ${atkVal}): quanta Fúria deseja gastar?`, pick => {
        pendingDefenseCard.brm4WarKingResolved = true;
        const spent = Number(pick?.spend) || 0;
        if (spent > 0 && brm4SpendRage(myFighter, spent, 'O Rei da Guerra')) pendingDefenseCard.brm4WarKingSpent = spent;
        else pendingDefenseCard.brm4WarKingSpent = 0;
        sendBackToResolve('war-king-chosen');
      });
      return;
    }
    };
    setTimeout(runDeferredDefenderChoice, 0);
    return;
  }
  if (interactionState === 'ONLINE_ROBIN_REVIVE' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    brmRobinReviveOutlaw(myFighter, onlineMySeat, () => {
      updateArenaUI();
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('robin-revive-resolved');
      }
    });
    return;
  }
  if (interactionState === 'ONLINE_STUDY_METHODS' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const fakeOwner = { name: fx.targetName || 'Oponente', id: fx.targetId || 'sherlock', hand: Array.isArray(fx.revealedHand) ? fx.revealedHand : [] };
    openInspectHandModal(fakeOwner, `👁️ Métodos de Estudo: mão de ${fakeOwner.name}`, () => {
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('study-methods-closed');
      }
    }, onlineMySeat);
    return;
  }
  if (interactionState === 'ONLINE_LURKING' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    const finishLurking = () => {
      updateArenaUI();
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('lurking-resolved');
      }
    };
    const freeFog = (myFighter.fogNodes || []).filter(pos => pos !== myFighter.pos && !isNodeOccupied(pos));
    const opts = [];
    if (freeFog.length) opts.push({ label: 'Mover Homem Invisível para um espaço com névoa', mode: 'hero', score: 15 });
    opts.push({ label: 'Mover 1 ficha de névoa até 3 espaços', mode: 'fog', score: 10 });
    v59Choose(opts, onlineMySeat, 'Espreitando: escolha 1 efeito', pick => {
      if (pick?.mode === 'hero' && freeFog.length) {
        v59Choose(freeFog.map(pos => ({ label: `Mover Homem Invisível para névoa (casa ${pos + 1})`, pos, score: 15 })),
          onlineMySeat, 'Espreitando: escolha o espaço com névoa para o Homem Invisível', dest => {
            if (dest && Number.isInteger(dest.pos) && !isNodeOccupied(dest.pos)) {
              const from = myFighter.pos;
              myFighter.pos = dest.pos;
              window.BRMatchedFX?.moveUnit?.(myFighter, from, dest.pos, 'teleport');
              addBattleLog(`🌫️ Espreitando: Homem Invisível moveu-se para a névoa na casa #${dest.pos + 1}.`, onlineMySeat === 1 ? 'p1' : 'p2');
            }
            finishLurking();
          });
      } else {
        brm3MoveFog(myFighter, onlineMySeat, finishLurking, 'Espreitando: mova 1 névoa até 3 espaços', { maxDistance: 3, allowOccupied: true });
      }
    });
    return;
  }
  if (interactionState === 'ONLINE_CHOOSE_DISCARD' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    v59ChooseDiscard(myFighter, onlineMySeat, fx.source || 'Descarte', () => {
      updateArenaUI();
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('choose-discard-resolved');
      }
    });
    return;
  }
  if (interactionState === 'ONLINE_SLIP_AWAY' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    brm3MoveFog(myFighter, onlineMySeat, chosen => {
      if (chosen && myFighter.hp > 0 && !isNodeOccupied(chosen.to)) {
        myFighter.pos = chosen.to;
        addBattleLog('🌫️ Homem Invisível entrou na névoa deslocada.', onlineMySeat === 1 ? 'p1' : 'p2');
      }
      updateArenaUI();
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('slip-away-resolved');
      }
    }, 'Fuga na Névoa: mova 1 ficha de névoa para um espaço vazio');
    return;
  }
  if (interactionState === 'ONLINE_MOVE_FOG' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const fogOwner = fx.fogOwnerPlayer === 1 ? fighter1 : fighter2;
    brm3MoveFog(fogOwner, onlineMySeat, chosen => {
      if (fx.chainNext && fx.chainNext.controllerPlayer !== onlineMySeat) {
        pendingOnlineEffect = Object.assign({ type: 'MOVE_FOG', excludeIndex: chosen?.index }, fx.chainNext);
        interactionState = 'ONLINE_MOVE_FOG';
        setBannerLog('🌫️ Preparação Secreta: aguardando adversário mover outra névoa (Online)...', 'sys', true);
        updateArenaUI();
        if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          window.BRMatchedOnline.scheduleSync('move-fog-chain');
        }
        return;
      }
      updateArenaUI();
      brmOnlineResumeAfterEffect();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('move-fog-resolved');
      }
    }, fx.title || 'Mova 1 ficha de névoa', {
      maxDistance: fx.maxDistance,
      excludeIndex: fx.excludeIndex,
      allowOccupied: fx.allowOccupied !== false
    });
    return;
  }
  if (interactionState === 'ONLINE_CONFOUND_CHOICE' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    const fogOwner = fx.fogOwnerPlayer === 1 ? fighter1 : fighter2;
    const opts = [
      { label: 'Descartar 1 carta', discard: true, score: myFighter.hand.length >= 4 ? 10 : -5 },
      { label: 'Não descartar (Invisível move todas as névoas)', discard: false, score: 0 }
    ];
    if (!myFighter.hand.length) opts.shift();
    v59Choose(opts, onlineMySeat, 'Confundir: escolha do oponente', choice => {
      if (choice?.discard && myFighter.hand.length) {
        v59Choose(myFighter.hand.map((c, i) => ({
          label: `${c.titlePt || c.name} (BOOST ${c.boost || 0})`,
          index: i, handPickOwner: myFighter, score: -(c.val || 0) - (c.boost || 0)
        })), onlineMySeat, 'Confundir: escolha 1 carta para descartar', pick => {
          if (pick && myFighter.hand[pick.index]) {
            const rem = myFighter.hand.splice(pick.index, 1)[0];
            myFighter.discard.push(rem);
            addBattleLog(`🌫️ Confundir: ${myFighter.name} descartou [${rem.titlePt || rem.name}].`, onlineMySeat === 1 ? 'p1' : 'p2');
          }
          updateArenaUI();
          brmOnlineResumeAfterEffect();
          if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
            window.BRMatchedOnline.scheduleSync('confound-discarded');
          }
        }, true);
      } else {
        pendingOnlineEffect = { type: 'CONFOUND_MOVE_FOGS', controllerPlayer: fx.fogOwnerPlayer, fogOwnerPlayer: fx.fogOwnerPlayer };
        interactionState = 'ONLINE_CONFOUND_MOVE_FOGS';
        setBannerLog(`🌫️ Confundir: aguardando ${fogOwner.name} mover todas as névoas (Online)...`, 'sys', true);
        updateArenaUI();
        if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          window.BRMatchedOnline.scheduleSync('confound-move-fogs');
        }
      }
    });
    return;
  }
  if (interactionState === 'ONLINE_CONFOUND_MOVE_FOGS' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const fogOwner = fx.fogOwnerPlayer === 1 ? fighter1 : fighter2;
    const count = (fogOwner.fogNodes || []).length;
    const step = (idx) => {
      if (idx >= count) {
        updateArenaUI();
        brmOnlineResumeAfterEffect();
        if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
          window.BRMatchedOnline.scheduleSync('confound-fogs-done');
        }
        return;
      }
      brm3MoveFog(fogOwner, onlineMySeat, () => step(idx + 1), `Confundir: mova a névoa ${idx + 1}`, { onlyIndex: idx, allowOccupied: true });
    };
    step(0);
    return;
  }
  if (interactionState === 'ONLINE_BIGFOOT_TURN_END' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    bigfootTurnEndProcessed = true;
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    brmBigfootTurnEnd(myFighter, onlineMySeat, () => {
      if (!isGameOver) checkHandLimitBeforeEndTurn();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('bigfoot-turn-end');
      }
    });
    return;
  }
  if (interactionState === 'ONLINE_CONFIRM_SUSPICION' && pendingOnlineEffect?.controllerPlayer === onlineMySeat) {
    const fx = pendingOnlineEffect;
    pendingOnlineEffect = null;
    interactionState = 'IDLE';
    const myFighter = onlineMySeat === 1 ? fighter1 : fighter2;
    const matching = (myFighter.hand || []).map((c, i) => ({ ...c, index: i })).filter(c => c.val === fx.namedValue && c.type !== 'ESQUEMA');
    if (!matching.length) {
      brmRobinResumeScheme();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) window.BRMatchedOnline.scheduleSync('confirm-suspicion-done');
      return;
    }
    v59Choose(matching.map(c => ({
      label: `Descartar ${c.titlePt || c.name} (REFORÇO ${c.boost || 0})`,
      index: c.index, handPickOwner: myFighter, score: -(c.boost || 0)
    })), onlineMySeat, 'Confirmar Suspeita: escolha a carta para descartar', pick => {
      if (pick && myFighter.hand[pick.index]) {
        const discarded = myFighter.hand.splice(pick.index, 1)[0];
        myFighter.discard.push(discarded);
        globalThis.BRMatchedFX?.deduceFX?.(myFighter.pos, 'SUSPEITA CONFIRMADA!', 'cyan');
        v59ApplyDamage(myFighter, discarded.boost || 0, fx.source || 'Confirmar Suspeita', onlineMySeat === 1 ? 2 : 1);
        if (typeof brm6OnCardDiscardedByOpponent === 'function') brm6OnCardDiscardedByOpponent(myFighter, discarded, fx.source || 'Confirmar Suspeita');
      }
      brmRobinResumeScheme();
      if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('confirm-suspicion-done');
      }
    }, true);
    return;
  }
  if (typeof brm5HandleOnlineStateEffect === 'function' && brm5HandleOnlineStateEffect(onlineMySeat)) {
    return;
  }
  // Auto-recuperação caso um estado sincronizado antigo chegue em IDLE com 0 ações restantes
  if (interactionState === 'IDLE' && actionsLeft <= 0 && !isGameOver && activePlayer === onlineMySeat) {
    setTimeout(() => {
      if (!isGameOver && interactionState === 'IDLE' && actionsLeft <= 0 && activePlayer === onlineMySeat) {
        checkHandLimitBeforeEndTurn();
      }
    }, 20);
    return;
  }
  // Quando o defensor envia sua carta de defesa no Online, o atacante recebe
  // interactionState === 'ONLINE_RESOLVE_COMBAT' já com a carta de ataque real desmascarada
  // pelo servidor e dispara o cálculo oficial do combate para ambos!
  if (interactionState === 'ONLINE_RESOLVE_COMBAT' && activePlayer === onlineMySeat && pendingAttackCard && !pendingAttackCard.hidden && tempAttacker && tempTarget) {
    const resolveTok = brmOnlinePendingResolveToken;
    if (resolveTok && brmOnlineConsumedResolveTokens.has(resolveTok)) return;
    if (resolveTok) {
      brmOnlineConsumedResolveTokens.add(resolveTok);
      if (brmOnlineConsumedResolveTokens.size > 40) {
        const firstTok = brmOnlineConsumedResolveTokens.values().next().value;
        brmOnlineConsumedResolveTokens.delete(firstTok);
      }
    }
    brmOnlinePendingResolveToken = '';
    const atkCard = pendingAttackCard;
    const defCard = pendingDefenseCard || null;
    brmOnlineCombatAnimating = true;
    interactionState = 'IDLE';
    pendingAttackCard = null;
    pendingDefenseCard = null;
    updateArenaUI();
    setTimeout(() => {
      brmOnlineCombatAnimating = false;
      if (isGameOver || !tempAttacker || !tempTarget) { updateArenaUI(); return; }
      checkAttackBoostPhase(atkCard, defCard);
      if (!brmOnlineCombatAnimating && !v59ChoiceActive && !['ONLINE_DEFENDER_COMBAT_CHOICE', 'COMBAT_PRE_REVEAL', 'ATTACK_BOOST_SELECT'].includes(interactionState) && typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
        window.BRMatchedOnline.scheduleSync('combat-resolved');
      }
    }, 30);
  }
}
function onlineBuildInitialMatchState(room) {
  const p1Id = room.players?.[0]?.heroId || 'sherlock';
  const p2Id = room.players?.[1]?.heroId || 'dracula';
  const idx1 = HEROES_DATA.findIndex(h => h.id === p1Id);
  const idx2 = HEROES_DATA.findIndex(h => h.id === p2Id);
  p1HeroIdx = idx1 >= 0 ? idx1 : 0;
  p2HeroIdx = idx2 >= 0 ? idx2 : 1;
  p1Confirmed = true;
  p2Confirmed = true;
  currentGameMode = 'online';
  onlineMySeat = 1;
  if (room.mapId && ARENAS_DATA[room.mapId]) {
    selectedBattleArena = room.mapId;
    if (typeof selectBattleArena === 'function') selectBattleArena(room.mapId);
  }
  launchBattle();
  return onlineExportLocalState();
}
function onlineStartFromServer(room, mySeat) {
  const p1Id = room.players?.[0]?.heroId || 'sherlock';
  const p2Id = room.players?.[1]?.heroId || 'dracula';
  p1HeroIdx = Math.max(0, HEROES_DATA.findIndex(h => h.id === p1Id));
  p2HeroIdx = Math.max(0, HEROES_DATA.findIndex(h => h.id === p2Id));
  p1Confirmed = true;
  p2Confirmed = true;
  currentGameMode = 'online';
  onlineMySeat = mySeat;
  brmOnlineLastCombatReveal = null;
  brmOnlineLastSeenRevealId = 0;
  brmOnlineCombatAnimating = false;
  brmOnlineSuppressAutoSync = false;
  brmOnlinePendingResolveToken = '';
  brmOnlineConsumedResolveTokens.clear();
  brmOnlineActiveDefenderChoiceKey = '';
  brmOnlineWasWaiting = false;
  brmOnlineLastAlertSig = '';
  brmOnlinePendingOpponentOps.length = 0;
  pendingOnlineEffect = null;
  if (typeof brm5PendingBonusAttack !== 'undefined') brm5PendingBonusAttack = null;
  pendingOnlineAfterMover = null;
  pendingBigfootZoneSelection = null;
  pendingWingedFrenzyRevive = null;
  pendingJackalopeHorns = null;
  bigfootTurnEndProcessed = false;
  restlessSpiritsPrimaryNode = null;
  lastDefeatByExhaustion = false;
  initAudio();
  hideCardPreview();
  window.BRMatchedFinalFX?.reset();
  const goOverlay = document.getElementById('game-over-overlay'); if (goOverlay) goOverlay.style.display = 'none';
  ['discard-modal', 'v59-choice-modal', 'alice-size-modal', 'mulligan-modal', 'prophecy-modal', 'inspect-hand-modal'].forEach(id => {
    const el = document.getElementById(id); if (el) el.classList.remove('active');
  });
  v59ChoiceActive = false;
  v59ActiveAutoResolve = null;
  brmResetHistory();
  const targetMap = room.gameState?.activeArenaId || room.mapId || 'marmoreal';
  selectedBattleArena = ARENAS_DATA[targetMap] ? targetMap : 'marmoreal';
  applyArenaMap(selectedBattleArena);
  drawBoardSvg();
  if (typeof showScreen === 'function') showScreen('arena-screen');
  if (room.gameState) {
    onlineApplyServerState(room.gameState, mySeat, true);
    const stP = startingPlayer === 2 ? 2 : 1;
    const stF = stP === 1 ? fighter1 : fighter2;
    const starterToast = (mySeat === stP)
      ? `🎲 SORTEIO: VOCÊ (${stF?.name || 'J' + stP}) começa a partida!`
      : `🎲 SORTEIO: Jogador ${stP} (${stF?.name || 'J' + stP}) começa a partida!`;
    brmOnlineShowTurnToast(starterToast, 'turn', 4200);
  } else if (fighter1?.id && fighter2?.id) {
    updateArenaUI(true);
  }
  window.BRMatchedExtraFX?.opening();
  playSoundEffect('battle_start.mp3', 523, 'sine', 0.25);
}
function brmOnlineHandleTurnTimeout() {
  if (currentGameMode !== 'online' || isGameOver || brmOnlineCombatAnimating) return false;
  if (onlineMySeat <= 0 || onlineControllingSeat() !== onlineMySeat) return false;
  const lgModal = document.getElementById('looking-glass-modal');
  if (lgModal && lgModal.classList.contains('active')) {
    if (typeof toggleLookingGlassChoice === 'function' && typeof confirmLookingGlassChoices === 'function') {
      toggleLookingGlassChoice('draw');
      toggleLookingGlassChoice('heal');
      confirmLookingGlassChoices();
      return true;
    }
  }
  const inspectModal = document.getElementById('inspect-hand-modal');
  if (inspectModal && inspectModal.classList.contains('active') && typeof closeInspectHandModal === 'function') {
    closeInspectHandModal();
    return true;
  }
  const oppHandModal = document.getElementById('opponent-hand-modal');
  if (oppHandModal && oppHandModal.classList.contains('active')) {
    const firstCard = document.getElementById('opponent-hand-grid')?.children?.[0];
    if (firstCard && typeof firstCard.click === 'function') { firstCard.click(); return true; }
  }
  if (v59ChoiceActive && typeof v59ActiveAutoResolve === 'function') {
    v59ActiveAutoResolve();
    return true;
  }
  if (typeof brm5HandleOnlineTimeout === 'function' && brm5HandleOnlineTimeout(onlineMySeat)) {
    return true;
  }
  const v59Modal = document.getElementById('v59-choice-modal');
  if (v59ChoiceActive || (v59Modal && v59Modal.classList.contains('active'))) {
    const firstBtn = document.getElementById('v59-choice-options')?.querySelector?.('button')
      || document.getElementById('v59-choice-options')?.children?.[0]
      || v59Modal?.querySelector?.('button');
    if (firstBtn && typeof firstBtn.click === 'function') { firstBtn.click(); return true; }
  }
  if (interactionState === 'HAND_CARD_PICK' && pendingHandPick) {
    const pick = pendingHandPick;
    const chosen = pick.stopOption || (pick.byCardIndex && pick.byCardIndex.size ? [...pick.byCardIndex.values()][0] : null);
    if (chosen) {
      closeHandPickConfirmModal();
      pendingHandPick = null;
      interactionState = pick.prevState === 'HAND_CARD_PICK' ? 'IDLE' : pick.prevState;
      if (pick.privateHand) releaseLocalPrivateEffectViewer();
      pick.onChosen(chosen);
      if (interactionState !== 'HAND_CARD_PICK') updateArenaUI();
      return true;
    }
  }
  if (interactionState === 'BOARD_DIRECT_PICK' && pendingBoardPick) {
    const pick = pendingBoardPick;
    const chosen = pick.skipOption || pick.options?.[0] || (pick.byIndex ? [...pick.byIndex.values()][0]?.[0] : null);
    if (chosen) {
      pendingBoardPick = null;
      interactionState = pick.prevState === 'BOARD_DIRECT_PICK' ? 'IDLE' : pick.prevState;
      updateArenaUI();
      pick.onChosen(chosen);
      return true;
    }
  }
  if (interactionState === 'SETUP_MULLIGAN' && typeof confirmMulliganDecision === 'function') {
    confirmMulliganDecision(false);
    return true;
  }
  if (interactionState === 'SETUP_ALICE_SIZE' && typeof confirmAliceInitialSize === 'function') {
    confirmAliceInitialSize('BIG');
    return true;
  }
  if ((interactionState === 'SETUP_SIDEKICKS' || interactionState === 'SETUP_FOG') && currentSetupTask && typeof onCellClicked === 'function') {
    const f = currentSetupTask.fighter;
    const node = interactionState === 'SETUP_FOG'
      ? (BOARD_NODES.map(n => n.id).find(id => f && shareZone(f.pos, id) && !(f.fogNodes || []).includes(id) && !isNodeOccupied(id))
        ?? BOARD_NODES.map(n => n.id).find(id => f && shareZone(f.pos, id) && !(f.fogNodes || []).includes(id)))
      : (BOARD_NODES.map(n => n.id).find(id => f && shareZone(f.pos, id) && !isNodeOccupied(id))
        ?? BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id)));
    if (Number.isInteger(node)) { onCellClicked(node); return true; }
  }
  if (interactionState === 'DEFEND_SELECT_CARD') {
    addBattleLog('⏱️ Tempo esgotado na defesa: ataque recebido sem defesa.', onlineMySeat === 1 ? 'p1' : 'p2');
    onHumanDefenseSelected(-1);
    return true;
  }
  if (interactionState === 'ATTACK_BOOST_SELECT') {
    addBattleLog('⏱️ Tempo esgotado no reforço: seguindo sem reforçar.', onlineMySeat === 1 ? 'p1' : 'p2');
    onHumanAttackBoostSelected(-1);
    return true;
  }
  if (['ATTACK_SELECT_ATTACKER', 'ATTACK_SELECT_TARGET', 'ARTHUR_PRE_BOOST_SELECT'].includes(interactionState)) {
    if (typeof cancelAttackSelection === 'function') cancelAttackSelection();
  }
  if (interactionState === 'BIGFOOT_ZONE_SELECT' && pendingBigfootZoneSelection?.unit && typeof onCellClicked === 'function') {
    onCellClicked(pendingBigfootZoneSelection.unit.pos);
    return true;
  }
  if (interactionState === 'WINGED_FRENZY_REVIVE' && pendingWingedFrenzyRevive?.owner && typeof onCellClicked === 'function') {
    const f = pendingWingedFrenzyRevive.owner;
    const node = BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id) && shareZone(f.pos, id))
      ?? BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id));
    if (Number.isInteger(node)) { onCellClicked(node); return true; }
  }
  if (interactionState === 'RESTLESS_SPIRITS_SELECT' && typeof onCellClicked === 'function') {
    const me = activePlayer === 1 ? fighter1 : fighter2;
    const m = (me?.sidekicks || []).find(s => s.hp > 0 && s.pos >= 0);
    if (m) { onCellClicked(m.pos); return true; }
  }
  if (interactionState === 'RESTLESS_SPIRITS_ADJACENT' && Number.isInteger(restlessSpiritsPrimaryNode) && typeof onCellClicked === 'function') {
    const adj = ADJ_LIST[restlessSpiritsPrimaryNode]?.[0];
    if (Number.isInteger(adj)) { onCellClicked(adj); return true; }
  }
  if (interactionState === 'MANEUVER_QUEUE' && typeof skipCurrentFighterMove === 'function') {
    let guard = 0;
    while (interactionState === 'MANEUVER_QUEUE' && !isGameOver && guard++ < 16) skipCurrentFighterMove();
  }
  if (['POST_COMBAT_MOVE', 'CHOOSE_COMBAT_MOVER'].includes(interactionState) && typeof skipCurrentFighterMove === 'function') {
    let guard = 0;
    while (['POST_COMBAT_MOVE', 'CHOOSE_COMBAT_MOVER'].includes(interactionState) && !isGameOver && guard++ < 16) skipCurrentFighterMove();
  }
  if (interactionState === 'LOOKING_GLASS_TELEPORT') {
    if (pendingBewildermentChoice && typeof skipCurrentFighterMove === 'function') {
      skipCurrentFighterMove();
      return true;
    }
    const freeNode = BOARD_NODES.map(n => n.id).find(id => !isNodeOccupied(id));
    if (Number.isInteger(freeNode) && typeof onCellClicked === 'function') { onCellClicked(freeNode); return true; }
  }
  if (interactionState === 'DISCARD_EXCESS') {
    const me = activePlayer === 1 ? fighter1 : fighter2;
    let guard = 0;
    while (interactionState === 'DISCARD_EXCESS' && me && me.hand.length > 7 && guard++ < 16) {
      manualDiscardCard(me.hand.length - 1);
    }
    return true;
  }
  if (interactionState === 'IDLE' && activePlayer === onlineMySeat) {
    actionsLeft = 0;
    addBattleLog(`⏱️ Tempo do turno esgotado — encerrando turno automaticamente.`, onlineMySeat === 1 ? 'p1' : 'p2');
    const me = activePlayer === 1 ? fighter1 : fighter2;
    while (me && me.hand.length > 7) {
      const dropped = me.hand.pop();
      if (dropped) me.discard.push(dropped);
    }
    checkHandLimitBeforeEndTurn();
    if (typeof window !== 'undefined' && window.BRMatchedOnline?.isActive?.()) {
      window.BRMatchedOnline.scheduleSync('turn-timeout');
    }
    return true;
  }
  return false;
}
if (typeof window !== 'undefined') {
  window.onlineExportLocalState = onlineExportLocalState;
  window.onlineApplyServerState = onlineApplyServerState;
  window.onlineBuildInitialMatchState = onlineBuildInitialMatchState;
  window.onlineStartFromServer = onlineStartFromServer;
  window.brmOnlineDrainOpponentOps = brmOnlineDrainOpponentOps;
  window.brmOnlineHandleTurnTimeout = brmOnlineHandleTurnTimeout;
}