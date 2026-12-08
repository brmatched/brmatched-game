/* BRMATCHED V33 — salvar e continuar com privacidade.
   Armazena um único checkpoint local, apenas entre ações estáveis.
   Não serializa timers, callbacks ou estados intermediários de combate. */
(() => {
  'use strict';
  const KEY = 'brmatched_checkpoint_v33';
  const VERSION = 33;
  const AUTOSAVE_KEY = 'brmatched_autosave_v63';
  let autosaveEnabled = true;
  let autosaveTimer = null;
  let lastSavedState = '';
  let resuming = false;
  const $ = id => document.getElementById(id);
  let feedbackTimer = null;
  const clone = obj => JSON.parse(JSON.stringify(obj, (key, value) => key === 'owner' ? undefined : value));
  const isArenaOpen = () => !!$('arena-screen')?.classList.contains('active');
  function safeToSave() {
    if (!isArenaOpen() || isGameOver || isMapEditorActive || interactionState !== 'IDLE' ||
        ![1,2].includes(activePlayer) || !Number.isInteger(actionsLeft) || actionsLeft < 1 || actionsLeft > 6 ||
        !fighter1?.id || !fighter2?.id || !Array.isArray(fighter1?.hand) || !Array.isArray(fighter2?.hand)) return false;
    if (currentGameMode === 'online') return false;
    if (currentGameMode === 'solo' && activePlayer !== 1) return false;
    if (currentGameMode === 'multi' && (localHandLocked() || localPrivateEffectCallback)) return false;
    if (isProcessingTurn || pendingAttackCard || pendingDefenseCard || pendingArthurBoostCard ||
        tempAttacker || tempTarget || currentManeuverActor ||
        (postCombatQueue && postCombatQueue.length) ||
        (setupQueue && setupQueue.length) || currentSetupTask || pendingCombatMoveChoice ||
        (typeof pendingWingedFrenzyRevive !== 'undefined' && pendingWingedFrenzyRevive) ||
        (typeof pendingJackalopeHorns !== 'undefined' && pendingJackalopeHorns) ||
        (typeof pendingBigfootZoneSelection !== 'undefined' && pendingBigfootZoneSelection) ||
        (typeof pendingBoardPick !== 'undefined' && pendingBoardPick) ||
        (typeof pendingHandPick !== 'undefined' && pendingHandPick) ||
        (typeof brm5PendingBonusAttack !== 'undefined' && brm5PendingBonusAttack) ||
        (typeof v59ChoiceActive !== 'undefined' && v59ChoiceActive)) return false;
    return true;
  }
  function message(text, error=false) {
    const box=$('save-feedback');
    if (!box) { if(error) window.alert(text); return; }
    clearTimeout(feedbackTimer);
    box.textContent=text; box.classList.toggle('error',error); box.hidden=false;
    feedbackTimer=setTimeout(()=>{box.hidden=true;},4300);
  }
  function read() {
    try {
      const data=localStorage.getItem(KEY);
      if (!data) return null;
      const s=JSON.parse(data);
      const validHeroIds=(typeof HEROES_DATA!=='undefined'&&Array.isArray(HEROES_DATA))
        ? HEROES_DATA.map(h=>h?.id).filter(Boolean)
        : ['alice','arthur','medusa','sinbad','bigfoot','robinhood'];
      if (s?.version!==VERSION || !['solo','multi'].includes(s.mode) ||
          ![1,2].includes(s.player) || !Number.isInteger(s.actions) || s.actions < 1 || s.actions > 6 ||
          !s.f1?.id || !s.f2?.id || !Array.isArray(s.f1?.hand) ||
          !Array.isArray(s.f2?.hand) || !Array.isArray(s.f1?.deck) || !Array.isArray(s.f2?.deck) ||
          !Array.isArray(s.f1?.sidekicks) || !Array.isArray(s.f2?.sidekicks) ||
          !validHeroIds.includes(s.f1.id) ||
          !validHeroIds.includes(s.f2.id)) return null;
      // Não reabrir salvamentos antigos que contenham mais cópias que o catálogo.
      if (window.BRMatchedCardAudit && typeof HEROES_DATA !== 'undefined') {
        for (const f of [s.f1, s.f2]) {
          const hero = HEROES_DATA.find(h => h.id === f.id);
          window.BRMatchedCardAudit.validateInventory(hero, [f.deck, f.hand, f.discard]);
        }
      }
      return s;
    } catch(e) {console.warn('[BRMATCHED] Checkpoint inválido:', e);return null;}
  }
  function updateMenu() {
    const s=read(), b=$('btn-resume-game'), meta=$('save-menu-meta');
    if (b) b.hidden=!s;
    if (meta) meta.textContent=s ? `${s.mode==='solo'?'VS BOT':'1V1 LOCAL'} · ${s.f1.name} × ${s.f2.name} · Jogador ${s.player} · ${s.actions} ação(ões) disponível(is)` : '';
    const saveButton=$('btn-save-game');
    if (saveButton) {saveButton.disabled=!safeToSave(); saveButton.title=saveButton.disabled?'Aguarde o fim da ação para salvar.':'Salvar partida neste navegador';}
  }
  function save(silent=false) {
    if (!safeToSave()) {
      if (!silent) message('Salve entre ações, durante seu turno, fora de movimentos, efeitos e escolhas pendentes.',true);
      return false;
    }
    try {
      const data = {
        version:VERSION, savedAt:new Date().toISOString(),
        mode:currentGameMode, player:activePlayer, actions:actionsLeft,
        startingPlayer:(typeof startingPlayer !== 'undefined' && startingPlayer === 2) ? 2 : 1,
        f1:clone(fighter1), f2:clone(fighter2),
        heroIdx:[p1HeroIdx,p2HeroIdx], arena:activeArenaId,
        closedDoors: (typeof brm4ClosedDoors !== 'undefined' && brm4ClosedDoors instanceof Set) ? [...brm4ClosedDoors] : [],
        banner:$('combat-banner')?.textContent || '',
        log:$('battle-log-content')?.textContent?.slice(-5000) || '',
        history: typeof brmHistorySnapshot === 'function' ? brmHistorySnapshot() : null
      };
      const payload=JSON.stringify(data);
      localStorage.setItem(KEY,payload);
      lastSavedState=JSON.stringify([data.mode,data.player,data.actions,data.f1,data.f2]);
      updateMenu();
      if (!silent) message('✓ Partida salva neste navegador. Você poderá continuar pelo menu inicial.');
      if (typeof window !== 'undefined') window.BRMatchedOptimizeFX?.saved(silent);
      return true;
    } catch(e) {
      console.error('[BRMATCHED] Não foi possível salvar:',e);
      if (!silent) message('Não foi possível salvar. Verifique o espaço ou as permissões do navegador.',true);
      return false;
    }
  }
  function rebindFighter(data, hero) {
    const f=clone(data);
    // Restaurar propriedades estáticas diretamente da definição do herói.
    Object.assign(f,{
      id:hero.id, name:hero.name,
      iconImg:(hero.id==='jekyll' && f.form==='HYDE') ? 'LAYOUT/ICONES DOS HEROIS/hyde.png' : hero.iconImg,
      iconFallback:hero.iconFallback,
      move:hero.move,range:hero.range,passive:hero.passive,sidekick:hero.sidekick,
      cardBack:hero.cardBack,abilityCard:hero.abilityCard,isHero:true
    });
    f.owner=f;
    f.sidekicks=(f.sidekicks||[]).map(s=>({...s,isHero:false,owner:f}));
    return f;
  }
  function resume() {
    const state=read();
    if (!state) {updateMenu();message('Não foi encontrado um salvamento válido.',true);return false;}
    const h1=HEROES_DATA.find(h=>h.id===state.f1.id);
    const h2=HEROES_DATA.find(h=>h.id===state.f2.id);
    // A validação deve usar a geometria do MAPA SALVO, suportando todas as arenas prontas
    // (Marmoreal, Sarpedon, Floresta de Sherwood, Yukon e futuras expansões).
    const savedMapId = (typeof ARENAS_DATA !== 'undefined' && state.arena && Object.hasOwn(ARENAS_DATA, state.arena) && ARENAS_DATA[state.arena]?.ready !== false)
      ? state.arena
      : (state.arena === 'sarpedon' ? 'sarpedon' : 'marmoreal');
    const savedMap = (typeof ARENAS_DATA !== 'undefined') ? ARENAS_DATA[savedMapId] : null;
    const limit = savedMap?.nodes?.length || (typeof getTotalNodes === 'function' ? getTotalNodes() : 31);
    if (!h1||!h2 || ![state.f1,state.f2].every(f=>Number.isInteger(f.pos)&&((f.pos>=0&&f.pos<limit)||(f.id==='invisible'&&f.vanished&&f.pos===-1))&&
         Number.isFinite(f.hp)&&f.hp>0&&f.hp<=f.maxHp&&
         f.sidekicks.every(k=>Number.isInteger(k.pos)&&k.pos>=-1&&k.pos<limit))) {
      message('Os dados salvos estão incompletos ou incompatíveis.',true); return false;
    }
    try {
      resuming=true;
      clearTimeout(aiTimer);clearTimeout(turnTransitionTimer);clearTimeout(gameOverTimer);clearCombatTimers();
      gameOverImageRequest++;
      isGameOver=false; isProcessingTurn=false;
      currentGameMode=state.mode; p1Confirmed=true;p2Confirmed=true;
      p1HeroIdx=HEROES_DATA.findIndex(h=>h.id===h1.id);
      p2HeroIdx=HEROES_DATA.findIndex(h=>h.id===h2.id);
      // Resetar os estados transitórios antes de carregar as mãos.
      interactionState='IDLE';
      maneuverFightersQueue=[];currentManeuverActor=null;currentManeuverBoostBonus=0;
      isSelectingBoostCard=false;postCombatQueue=[];pendingCombatMoveChoice=null;
      tempAttackCardIdx=-1;tempAttacker=null;tempTarget=null;
      pendingAttackCard=null;pendingDefenseCard=null;pendingArthurBoostCard=null;
      pendingTeleportUnit=null;lookingGlassChoices=[];pendingLookingGlassOwner=null;
      prophecySelected=[];prophecyAvailable=[];setupQueue=[];currentSetupTask=null;
      if (typeof pendingWingedFrenzyRevive !== 'undefined') pendingWingedFrenzyRevive=null;
      if (typeof pendingJackalopeHorns !== 'undefined') pendingJackalopeHorns=null;
      if (typeof pendingBigfootZoneSelection !== 'undefined') pendingBigfootZoneSelection=null;
      if (typeof pendingBoardPick !== 'undefined') pendingBoardPick=null;
      if (typeof pendingHandPick !== 'undefined') pendingHandPick=null;
      if (typeof closeHandPickConfirmModal === 'function') closeHandPickConfirmModal();
      if (typeof bigfootTurnEndProcessed !== 'undefined') bigfootTurnEndProcessed=false;
      if (typeof pendingBewildermentChoice !== 'undefined') pendingBewildermentChoice=false;
      if (typeof pendingTeleportController !== 'undefined') pendingTeleportController=0;
      if (typeof pendingBewildermentAfterEffect !== 'undefined') pendingBewildermentAfterEffect=null;
      if (typeof v59PendingChoices !== 'undefined') v59PendingChoices=[];
      if (typeof v59ChoiceActive !== 'undefined') v59ChoiceActive=false;
      localPrivateEffectPlayer=0;localPrivateEffectCallback=null;
      isMapEditorActive=false;draggedNodeId=null;edgeSourceNode=null;edgeDelSourceNode=null;
      fighter1=rebindFighter(state.f1,h1);fighter2=rebindFighter(state.f2,h2);
      activePlayer=state.player;actionsLeft=state.actions;
      if (typeof startingPlayer !== 'undefined') startingPlayer = state.startingPlayer === 2 ? 2 : 1;
      activeArenaId=savedMapId; selectedBattleArena=savedMapId;
      // NUNCA autorizar a mão local automaticamente após retomar.
      localHandAuthorizedPlayer=0;localHandPendingPlayer=0;
      const end=$('game-over-overlay');if(end)end.style.display='none';
      document.querySelectorAll('.modal-overlay.active').forEach(m=>m.classList.remove('active'));
      showScreen('arena-screen');
      // showScreen reseta interactionState e controla timers, mas não deve
      // modificar os dados de combate restaurados.
      applyArenaMap(activeArenaId);
      if (typeof brm4ClosedDoors !== 'undefined') {
        brm4ClosedDoors = new Set(Array.isArray(state.closedDoors) ? state.closedDoors : []);
        if (typeof rebuildGraph === 'function') rebuildGraph();
      }
      drawBoardSvg();
      if (typeof brmHistoryRestore === 'function') brmHistoryRestore(state.history);
      else {const log=$('battle-log-content');if(log)log.textContent=state.log||'';}
      if ($('combat-banner')) $('combat-banner').textContent= '💾 Partida retomada. '+(state.banner||'');
      updateArenaUI(true);
      window.BRMatchedGraphics?.refresh?.();
      updateMenu();
      message('✓ Partida retomada. Continue sua batalha!');
      resuming=false;
      scheduleAutoSave();
      return true;
    } catch(e) {resuming=false;console.error('[BRMATCHED] Erro ao retomar:',e);message('Falha ao retomar. O salvamento foi preservado.',true);return false;}
  }
  function clearFinished() {
    clearTimeout(autosaveTimer);
    lastSavedState='';
    try {localStorage.removeItem(KEY);} catch(_) {}
    updateMenu();
  }
  function scheduleAutoSave() {
    if (!autosaveEnabled || resuming || !safeToSave()) return;
    clearTimeout(autosaveTimer);
    // Debounce em estado estável: não interrompe animações nem escolha de cartas.
    autosaveTimer=setTimeout(()=>{
      if (!autosaveEnabled || resuming || !safeToSave()) return;
      const snapshot=JSON.stringify([currentGameMode,activePlayer,actionsLeft,
        clone(fighter1),clone(fighter2)]);
      if (snapshot===lastSavedState) return;
      save(true);
    },1400);
  }
  function setAutoSave(enabled) {
    autosaveEnabled=!!enabled;
    if (!autosaveEnabled) clearTimeout(autosaveTimer);
    try {localStorage.setItem(AUTOSAVE_KEY,String(autosaveEnabled));} catch (_) {}
    const el=$('cfg-auto-save'); if(el)el.checked=autosaveEnabled;
    if (autosaveEnabled) scheduleAutoSave();
  }
  function onStateUpdated() {updateMenu();scheduleAutoSave();}
  // Chamado sem depender de temporizadores. Não intercepta cartas nem ações.
  function start() {
    try {autosaveEnabled=localStorage.getItem(AUTOSAVE_KEY)!=='false';} catch (_) {}
    const setting=$('cfg-auto-save');
    if (setting) {setting.checked=autosaveEnabled;setting.addEventListener('change',e=>setAutoSave(e.target.checked));}
    updateMenu();
    const original=window.updateArenaUI;
    if (typeof original==='function') {
      window.updateArenaUI=function(...args){
        const result=original.apply(this,args);
        onStateUpdated();
        return result;
      };
    }
  }
  window.BRMatchedSaves={save,resume,clearFinished,updateMenu,safeToSave,setAutoSave,
    autoSaveEnabled:()=>autosaveEnabled};
  if (document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);
  else start();
})();
