/* BRMATCHED V96.11 — otimização, confirmações e UI de eventos; nenhuma regra alterada. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const allowed=()=>!document.hidden&&!document.body.classList.contains('graphics-no-motion')&&!document.body.classList.contains('graphics-low')&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
let previousScreen='', previousReady={}, previousOnlineKey='', lastSelection='';
const timers=new Set();
function timer(fn,ms){const t=setTimeout(()=>{timers.delete(t);fn();},ms);timers.add(t);return t;}
function flash(el,cls,ms=650){if(!el||!allowed())return false;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);timer(()=>el.classList.remove(cls),ms);return true;}
function toast(message,kind='info',ms=1050){if(!allowed()||!message)return false;const el=document.createElement('div');el.className='brm9611-toast brm9611-'+kind;el.textContent=String(message);el.setAttribute('aria-hidden','true');document.body.appendChild(el);timer(()=>el.remove(),ms);return true;}
function screen(id){window.BRMatchedCineFX?.clear?.();if(id!==previousScreen){previousScreen=id;const target=$(id);flash(target,'brm9611-screen',550);}}
function ready(p1,p2,mode='multi'){
  const next={p1:!!p1,p2:mode==='solo'||!!p2};
  for(const seat of ['p1','p2']){
    if(previousReady[seat]===false&&next[seat]){
      const button=$(`btn-confirm-${seat}`);flash(button,'brm9611-ready');toast(seat==='p1'?'Jogador 1 pronto!':'Jogador 2 pronto!','ready',1000);
    }
  }
  previousReady=next;
}
function choiceDone(){const el=$('v59-choice-modal');flash(el,'brm9611-choice',700);toast('Escolha confirmada','ready',920);}
function saved(silent=false){if(silent)return;flash($('save-feedback')||$('btn-save-game'),'brm9611-saved',800);toast('Partida salva','save',1050);}
function ending(reason='other',winner=0){
 if(reason==='combat'){window.BRMatchedCineFX?.showKillshot?.('GOLPE DECISIVO');}
 else if(reason==='exhaustion'){toast('FIM POR EXAUSTÃO','danger',1400);}
 else if(reason==='draw'){toast('EMPATE','info',1200);}
}
function online(state,seat){
 const match=state?.match;if(!match)return;
 const key=`${state.roomId}:${state.revision}`;
 if(key===previousOnlineKey)return;
 previousOnlineKey=key;
 const status=match.phase==='FINISHED'?'FIM':match.pending?.stage||match.phase;
 const panel=$('decision-panel');if(panel&&!panel.hidden){flash(panel,'brm9611-choice',600);}
 const place=$('online-map-title');if(place&&status==='FIM')flash(place,'brm9611-saved',950);
}
function init(){const moveButton=$('btn-confirm-p1');if(moveButton)previousReady={p1:moveButton.classList.contains('confirmed'),p2:!!$('btn-confirm-p2')?.classList.contains('confirmed')};
  const m=$('main-menu');if(m?.classList.contains('active'))previousScreen='main-menu';
}
window.BRMatchedOptimizeFX=Object.freeze({screen,ready,choiceDone,saved,ending,online});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();