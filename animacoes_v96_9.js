/* BRMATCHED V96.9 — animações avançadas: nenhum cálculo de regra */
(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const enabled=()=>!document.hidden&&!document.body.classList.contains('graphics-no-motion')&&!document.body.classList.contains('graphics-low')&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 const online=()=>!!$('match')&&!$('match').hidden;
 let lastPhase='', lastOnlineRevision=-1,lastOnlineRoom='';
 function rect(node){const r=node?.getBoundingClientRect?.();return r&&r.width&&r.height?r:null}
 function nodeAt(id){return document.querySelector(`#board-nodes-container .board-cell[data-id="${id}"]`)}
 function at(id){const r=rect(nodeAt(id));return r?{x:r.left+r.width/2,y:r.top+r.height/2}:null}
 function transient(type,text,ms=1250){if(!enabled())return false;const el=document.createElement('div');el.className='brm969-chip '+type;el.textContent=String(text);el.setAttribute('aria-hidden','true');document.body.appendChild(el);setTimeout(()=>el.remove(),ms+80);return true}
 function marker(pos,kind='brm969-summon'){if(!enabled()||!pos)return false;const el=document.createElement('div');el.className=kind;el.setAttribute('aria-hidden','true');el.style.left=pos.x+'px';el.style.top=pos.y+'px';document.body.appendChild(el);setTimeout(()=>el.remove(),1100);return true}
 function pulse(el,cls,duration=650){if(!enabled()||!el)return false;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);setTimeout(()=>el.classList.remove(cls),duration);return true}
 function transfer(from,to){if(!enabled())return false;const a=rect(from),b=rect(to);if(!a||!b||typeof Element.prototype.animate!=='function')return false;
  const el=document.createElement('div');el.className='brm969-transfer';el.setAttribute('aria-hidden','true');el.style.left=(a.left+a.width/2-13)+'px';el.style.top=(a.top+a.height/2-18)+'px';document.body.appendChild(el);
  const dx=b.left+b.width/2-a.left-a.width/2,dy=b.top+b.height/2-a.top-a.height/2;
  const animation=el.animate([{opacity:0,transform:'translate(0,0) scale(.7)'},{opacity:1,transform:`translate(${dx*.48}px,${dy*.48-26}px) scale(1.15)`,offset:.5},{opacity:0,transform:`translate(${dx}px,${dy}px) scale(.72)`}],{duration:650,easing:'ease-in-out'});
  animation.addEventListener('finish',()=>el.remove(),{once:true});animation.addEventListener('cancel',()=>el.remove(),{once:true});setTimeout(()=>el.remove(),1050);return true;
 }
 function recoverCards(owner,count,slot,authorized){if(!Number.isInteger(count)||count<=0||!enabled())return false;
   // No Solo e no Local, desenhar apenas quando a mão do dono estiver visível.
   const hand=$('cards-hand-rack');
   if(!authorized || ![1,2].includes(slot) || !hand)return false;
   for(let i=0;i<Math.min(count,4);i++)setTimeout(()=>transfer($(`visual-discard-slot-p${slot}`),hand),i*110);
   transient('','Cartas recuperadas do descarte',1100);return true;
 }
 function summon(nodeId){return marker(at(nodeId),'brm969-summon')}
 function evade(nodeId){return marker(at(nodeId),'brm969-evade')}
 function counterAttack(nodeId){const ok=marker(at(nodeId),'brm969-counter-ring');if(ok)transient('brm969-counter','CONTRA-ATAQUE!',1000);return ok}
 function phase(name){if(!enabled()||!name)return false;const txt=String(name);if(lastPhase===txt)return false;lastPhase=txt;
   const el=document.createElement('div');el.className='brm969-phase';el.textContent=txt;el.setAttribute('aria-hidden','true');document.body.appendChild(el);setTimeout(()=>el.remove(),1040);return true;}
 function cardReveal(){if(!enabled())return false;let ok=false;for(const id of ['rev-atk-box','rev-def-box']){const wrap=$(id)?.parentElement;if(wrap)ok=pulse(wrap,'brm969-reveal-glow',680)||ok;}return ok;}
 function invalidAction(node){return pulse(node,'brm969-invalid',380)}
 function logEntry(node){return pulse(node,'brm969-log-entry',250)}
 function goalComplete(text,node){if(!enabled())return false;pulse(node||$('board-nodes-container')||$('board'),'brm969-success',900);return transient('',text||'Objetivo concluído',950)}
 function waiting(needed){const container=$('decision-panel')||$('match');if(!container)return;
   let wrap=$('brm969-wait-wrap');if(!needed){wrap?.remove();return}
   if(wrap)return;
   wrap=document.createElement('div');wrap.id='brm969-wait-wrap';wrap.className='brm969-wait-wrap';wrap.setAttribute('aria-hidden','true');const label=document.createElement('span');label.className='brm969-chip brm969-wait';label.textContent='⌛ Aguardando decisão do adversário…';wrap.appendChild(label);container.appendChild(wrap);
 }
 function onlineState(state,seat){const m=state?.match;if(!m||!state.roomId)return;
  if(lastOnlineRoom!==state.roomId){lastOnlineRoom=state.roomId;lastOnlineRevision=-1;lastPhase=''}
  if(state.revision<=lastOnlineRevision)return;
  lastOnlineRevision=state.revision;
  const turn=m.turn, decision=m.choice, pending=m.pending;
  waiting(!!(m.phase==='ACTIVE'&&(decision?.waiting||pending?.defender!==seat&&pending?.stage==='DEFEND'||pending?.boostSeat!==seat&&['PRE_BOOST','BOOST'].includes(pending?.stage))));
  if(m.phase==='ACTIVE'&&pending?.stage==='DEFEND')phase('Defesa');
  else if(m.phase==='ACTIVE'&&pending?.stage==='BOOST')phase('Reforço');
  else if(m.phase==='SETUP')phase('Preparação');
  if(m.phase==='FINISHED')goalComplete('Partida encerrada', $('board'));
 }
 function connectionChanged(kind){if(kind==='connected'){pulse($('connection-state'),'brm969-restore',1200);waiting(false);transient('','Sincronização restaurada',1100)}else if(kind==='retrying'||kind==='offline'){transient('','Aguardando reconexão',1100)}}
 function setupOnline(){
  if(window.BRMatchedOnlineFX&&!window.BRMatchedOnlineFX.__v969){const prev=window.BRMatchedOnlineFX.update?.bind(window.BRMatchedOnlineFX);window.BRMatchedOnlineFX.update=(state,seat)=>{const result=prev?.(state,seat);onlineState(state,seat);return result};window.BRMatchedOnlineFX.__v969=true;}
  const el=$('connection-state');if(el&&!el.__v969){el.__v969=true;let previous=el.dataset.state;new MutationObserver(()=>{const next=el.dataset.state;if(next!==previous){previous=next;connectionChanged(next)}}).observe(el,{attributes:true,attributeFilter:['data-state']})}
 }
 function setupLocal(){
  const previous=window.BRMatchedExtraFX?.opening?.bind(window.BRMatchedExtraFX);
  // Não substituir objeto congelado; hooks explícitos de engine.js são usados no Local.
  if(window.BRMatchedFX&&!window.BRMatchedFX.__v969){const base=window.BRMatchedFX;
   const old=base.combatResult?.bind(base);base.combatResult=state=>{if(enabled()&&state?.netDamage===0&&state?.defCardUsed&&(state.defCardUsed.isBewilderment||state.defCardUsed.isBewildermentNew))evade(state.tempTarget?.obj?.pos);return old?.(state)};base.__v969=true;}
 }
 function init(){setupOnline();setupLocal()}
 window.BRMatchedAdvancedFX=Object.freeze({phase,cardReveal,recoverCards,summon,evade,counterAttack,invalidAction,logEntry,goalComplete,onlineState,connectionChanged,waiting});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
