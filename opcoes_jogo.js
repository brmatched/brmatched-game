/* BRMATCHED V45/V46 - preferências de jogabilidade e sons.
 * Regras, HP, ações e composição dos baralhos permanecem inalterados. */
(() => {
  'use strict';
  const KEY='brmatched_gameplay_v1';
  const defaults={ difficulty:'normal', botSpeed:'normal', uiSounds:true, combatSounds:true };
  const speedDelays=Object.freeze({slow:{action:3000,move:2100},normal:{action:2000,move:1400},fast:{action:1000,move:700}});
  const state={...defaults};
  const levels=['easy','normal','hard'];
  function normalizeDifficulty(raw) {
    if (raw === 'expert') return 'normal'; // Especialista foi promovido para o novo Médio
    return levels.includes(raw) ? raw : defaults.difficulty;
  }
  function read() {
    try {
      const data=JSON.parse(localStorage.getItem(KEY)||'{}');
      if (typeof data?.difficulty === 'string') state.difficulty=normalizeDifficulty(data.difficulty);
      if (Object.hasOwn(speedDelays,data?.botSpeed)) state.botSpeed=data.botSpeed;
      if (typeof data?.uiSounds==='boolean') state.uiSounds=data.uiSounds;
      if (typeof data?.combatSounds==='boolean') state.combatSounds=data.combatSounds;
    } catch(_) {}
  }
  function write() { try {localStorage.setItem(KEY,JSON.stringify(state));}catch(_){} }
  function init() {
    read();
    const diff=document.getElementById('cfg-ai-difficulty');
    const pace=document.getElementById('cfg-bot-speed');
    const ui=document.getElementById('cfg-ui-sounds');
    const combat=document.getElementById('cfg-combat-sounds');
    if (diff) {diff.value=state.difficulty;diff.addEventListener('change',()=>{
      if(!levels.includes(diff.value))return; state.difficulty=diff.value;write();
    });}
    if (pace) {pace.value=state.botSpeed;pace.addEventListener('change',()=>{if (!Object.hasOwn(speedDelays,pace.value)) return;state.botSpeed=pace.value;write();});}
    if (ui) {ui.checked=state.uiSounds;ui.addEventListener('change',()=>{state.uiSounds=ui.checked;write();});}
    if (combat) {combat.checked=state.combatSounds;combat.addEventListener('change',()=>{state.combatSounds=combat.checked;write();});}
    const reset=document.getElementById('cfg-ai-learning-reset');
    const status=document.getElementById('cfg-ai-learning-status');
    if (status && window.BRMatchedLearning) {
      const counts=window.BRMatchedLearning.stats();
      status.textContent='Perfis armazenados — '+Object.entries(counts).map(([id,v])=>id+': '+v.decisions).join(' · ');
    }
    if(reset) reset.addEventListener('click',()=>{
      if(!window.BRMatchedLearning) return;
      if(typeof confirm==='function' && !confirm('Reiniciar todos os perfis de aprendizado do Bot?')) return;
      window.BRMatchedLearning.reset();
      if(status) status.textContent='Aprendizado dos heróis reiniciado.';
    });
  }
  const uiNames=new Set(['click.mp3','confirm.mp3','card_open.mp3','error.mp3']);
  // Usa o mesmo tocador de SFX e respeita os volumes existentes.
  function allowedSound(filename) {
    return uiNames.has(filename) ? state.uiSounds : state.combatSounds;
  }
  function preview(group) {
    const enabled=group==='ui'?state.uiSounds:state.combatSounds;
    if (!enabled) return;
    if (typeof playSoundEffect==='function')
      playSoundEffect(group==='ui'?'confirm.mp3':'sword_hit.mp3',group==='ui'?610:260,group==='ui'?'triangle':'square',.18);
  }
  window.BRMatchedOptions=Object.freeze({
    getDifficulty:()=>state.difficulty,
    getBotSpeed:()=>state.botSpeed,
    botDelay:(kind='action')=>speedDelays[state.botSpeed][kind==='move'?'move':'action'],
    getPreferences:()=>({...state}), allowedSound, preview
  });
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
