/* BRMATCHED V96.7 — apresentação opcional. Sem efeitos sobre estado da partida. */
(()=>{'use strict';
  const $=id=>document.getElementById(id);
  let epoch=0;
  const timers=new Set();
  const enabled=()=>!document.hidden && !document.body.classList.contains('graphics-no-motion') &&
    !document.body.classList.contains('graphics-low') &&
    !(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches??false);
  function later(fn,delay){const t=window.setTimeout(()=>{timers.delete(t);fn();},delay);timers.add(t);return t;}
  function clear(){epoch++;for(const t of timers)window.clearTimeout(t);timers.clear();document.querySelectorAll('.brm-v967-overlay').forEach(x=>x.remove());}
  function flash(element,cls,duration=900){
    if(!enabled()||!element)return false;
    element.classList.remove(cls);void element.offsetWidth;element.classList.add(cls);
    later(()=>element.classList.remove(cls),duration);return true;
  }
  function overlay(kind,text,duration=1100,screen=''){
    if(!enabled())return false;
    if(screen&&!$(screen)?.classList.contains('active'))return false;
    if(kind==='countdown')document.querySelectorAll('.brm-v967-countdown').forEach(node=>node.remove());
    const el=document.createElement('div');el.className=`brm-v967-overlay brm-v967-${kind}`;
    el.setAttribute('aria-hidden','true');el.textContent=text;document.body.appendChild(el);
    later(()=>el.remove(),duration+150);return true;
  }
  function heroSelect(player){
    return flash($(`${player}-card-display`),'brm-v967-hero-reveal',850);
  }
  function mapChange(map){
    const preview=$('arena-preview');
    flash(preview,'brm-v967-map-swap',800);
    const label=$('selected-arena-badge');
    flash(label,'brm-v967-map-label',800);
  }
  function heroArrival(){
    if(!enabled()||!$('arena-screen')?.classList.contains('active'))return false;
    // Os personagens são apenas destacados no próprio espaço; nenhuma posição é alterada.
    for(const el of document.querySelectorAll('#board-nodes-container .board-cell')){
      if(el.querySelector('.unit-token, .fighter-token, .board-unit') || el.classList.contains('occupied'))flash(el,'brm-v967-hero-arrival',930);
    }
    for(const id of ['hud-p1-ico','hud-p2-ico'])flash($(id),'brm-v967-hero-arrival',950);
    return true;
  }
  function opening(){
    clear();if(!enabled()||!$('arena-screen')?.classList.contains('active'))return false;
    heroArrival();const current=epoch;
    ['3','2','1','BATALHA!'].forEach((number,i)=>later(()=>{
      if(current!==epoch||!$('arena-screen')?.classList.contains('active'))return;
      overlay('countdown',number,i===3?900:620,'arena-screen');
    },i*560));
    return true;
  }
  function victory(isVictory,title){
    if(!enabled())return false;
    const screen=$('game-over-overlay');if(!screen||screen.style.display==='none')return false;
    const kind=/EMPATE/i.test(String(title||''))?'draw':isVictory?'victory':'defeat';
    flash(screen,`brm-v967-result-${kind}`,1800);
    // Decoração não pode interceptar reiniciar / voltar ao menu.
    overlay(`ending-${kind}`,kind==='victory'?'✦ VITÓRIA ✦':kind==='draw'?'EMPATE':'FIM DE BATALHA',1500);
    return true;
  }
  function connection(kind){
    const state=$('connection-state');if(!state)return;
    if(kind==='offline'||kind==='retrying'){
      flash(state,'brm-v967-connection-alert',1400);
    }else if(kind==='connected')flash(state,'brm-v967-connection-restored',700);
  }
  function onlineStart(){
    if(!enabled())return;
    flash($('board'),'brm-v967-map-swap',850);
    overlay('countdown','BATALHA!',1150);
  }
  window.BRMatchedExtraFX=Object.freeze({heroSelect,mapChange,opening,heroArrival,victory,connection,onlineStart,clear});
})();
