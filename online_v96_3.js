/* BRMATCHED V96.3 — animações online de ESTADO PUBLICO; nenhuma regra ou informação secreta alterada. */
(()=>{'use strict';
 let previous=null, currentRoom=null, lastTurnBanner='';
 const $=id=>document.getElementById(id);
 const motionAllowed=()=>!document.hidden&&!document.body.classList.contains('graphics-no-motion')&&!document.body.classList.contains('graphics-low')&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function pulse(id,kind){const el=$(id);if(!el||!motionAllowed())return;el.classList.remove('brm-online-hit','brm-online-move','brm-online-pulse','brm-online-heal','brm-online-cancel','brm-online-exhaust','brm-online-ko');void el.getBoundingClientRect();el.classList.add(kind);window.setTimeout(()=>el.classList.remove(kind),650);}
 function fly(from,to,kind){if(!motionAllowed()||typeof Element.prototype.animate!=='function')return;const a=$(from),b=$(to);if(!a||!b)return;const r=a.getBoundingClientRect(),t=b.getBoundingClientRect();if(!r.width||!t.width)return;const x=r.left+r.width/2,y=r.top+r.height/2,dx=t.left+t.width/2-x,dy=t.top+t.height/2-y;const token=document.createElement('div');token.className='brm-online-card-flight';token.setAttribute('aria-hidden','true');token.style.left=(x-15)+'px';token.style.top=(y-22)+'px';document.body.appendChild(token);const anim=token.animate([{transform:'translate(0,0) rotate(-8deg)',opacity:.85},{transform:`translate(${dx*.5}px,${dy*.5-20}px) rotate(6deg)`,opacity:1,offset:.55},{transform:`translate(${dx}px,${dy}px) scale(.65)`,opacity:0}],{duration:460,easing:'ease-in-out'});anim.addEventListener('finish',()=>token.remove(),{once:true});anim.addEventListener('cancel',()=>token.remove(),{once:true});window.setTimeout(()=>token.remove(),1100);}
 function banner(text){if(!motionAllowed()||!text)return;const el=document.createElement('div');el.className='brm-online-turn-banner';el.textContent=text;document.body.appendChild(el);window.setTimeout(()=>el.remove(),1600);}
 function extract(match){return {phase:match.phase,turn:match.turn,winner:match.winner,logs:Array.isArray(match.publicLog)?match.publicLog.slice(-12):[],choice:match.choice && !match.choice.waiting ? {kind:match.choice.kind,seat:match.choice.seat,options:match.choice.options.map(o=>({id:o.id,label:o.label}))}:null,players:match.players.map(p=>({seat:p.seat,handCount:p.handCount,deckCount:p.deckCount,discardCount:p.discard?.length??0,units:p.units.map(u=>({id:u.id,pos:u.pos,hp:u.hp}))}))};}
 function reset(){previous=null;currentRoom=null;lastTurnBanner='';}
 function showChoicePlaces(choice){
   const board=$('board');if(!board)return;
   const safePositions = choice && choice.kind === 'MOVE_EFFECT' ? choice.options.map(o => Number(o.id)).filter(Number.isInteger) : [];
   const valid = new Set(safePositions);
   for (const cell of board.querySelectorAll('.online-board-cell')) {
     const circle=cell.querySelector('circle');if(!circle)continue;
     circle.classList.toggle('brm-online-valid', valid.has(Number(cell.dataset.node)));
   }
   board.classList.toggle('online-choice-active',valid.size>0);
   const panel=$('decision-panel');if(panel) panel.classList.toggle('brm-choice-outline',!!choice);
 }
 function publicFeedback(now,old,seat){
   if(!motionAllowed())return;
   const priorLogs=old.logs||[], newest=now.logs||[];
   // Eventos públicos apenas. Evita inferir qual carta oculta causou a alteração.
   let overlap=0;for(let n=Math.min(priorLogs.length,newest.length);n>0;n--){if(priorLogs.slice(-n).every((x,i)=>x===newest[i])){overlap=n;break;}}
   const recent=priorLogs.length ? newest.slice(overlap) : [];
   if(recent.some(x=>/anulad|cancelad|finta|feint/i.test(String(x)))){pulse('board','brm-online-cancel');banner('Efeito cancelado');}
   if(recent.some(x=>/exaust[aã]o/i.test(String(x)))){pulse('board','brm-online-exhaust');banner('Exaustão do baralho');}
   if(now.phase==='FINISHED'&&old.phase!=='FINISHED') {
     pulse('board',now.winner===0?'brm-online-ko':'brm-online-hit');
     banner(now.winner===0?'Eliminação simultânea':'Partida encerrada');
   }
   for(const p of now.players){const b=old.players.find(x=>x.seat===p.seat);if(!b)continue;
     for(const unit of p.units){const prev=b.units.find(x=>x.id===unit.id);if(!prev)continue;
       if(unit.hp>prev.hp){pulse('board','brm-online-heal');banner(`J${p.seat}: +${unit.hp-prev.hp} PV`);}
     }
   }
 }
 function update(state,seat){window.BRMatchedPolishFX?.onlineState(state,seat);window.BRMatchedOptimizeFX?.online(state,seat);if(!state?.match||!state.roomId)return;const now=extract(state.match),room=state.roomId;
   for(const p of now.players){const n=p.seat;const a=$(`online-deck-count-p${n}`),b=$(`online-discard-count-p${n}`);if(a)a.textContent=String(p.deckCount);if(b)b.textContent=String(p.discardCount);}
   showChoicePlaces(now.choice && now.choice.seat === seat ? now.choice : null);
   if(currentRoom!==room||!previous){currentRoom=room;previous={revision:state.revision,data:now};lastTurnBanner='';window.BRMatchedCineFX?.refresh?.();return;}
   if(state.revision<=previous.revision)return;
   // HTTP and SSE may deliver the same revision; animate a transition ONCE.
   const old=previous.data;previous={revision:state.revision,data:now};window.BRMatchedCineFX?.refresh?.();
   if(!motionAllowed())return;
   publicFeedback(now,old,seat);
   const turnKey=`${now.phase}:${now.turn}`; if(turnKey!==lastTurnBanner && (now.phase==='ACTIVE'||now.phase==='SETUP')){ lastTurnBanner=turnKey; banner(now.phase==='SETUP' ? 'Preparação em andamento' : `Vez do jogador ${now.turn}`); }
   for(const p of now.players){const prior=old.players.find(x=>x.seat===p.seat);if(!prior)continue;
     const deckDelta=prior.deckCount-p.deckCount, handDelta=p.handCount-prior.handCount,discardDelta=p.discardCount-prior.discardCount;
     // Anima somente compra para SUA mao. O baralho adversario pulsa, nao revela sua mao.
     if(deckDelta>0){pulse(`online-deck-p${p.seat}`,'brm-online-pulse');if(p.seat===seat&&handDelta>0)fly(`online-deck-p${p.seat}`,'hand','draw');}
     if(discardDelta>0){pulse(`online-discard-p${p.seat}`,'brm-online-pulse');if(p.seat===seat&&handDelta<0)fly('hand',`online-discard-p${p.seat}`,'discard');}
     const priorUnits=new Map(prior.units.map(u=>[u.id,u]));for(const u of p.units){const before=priorUnits.get(u.id);if(!before)continue;
       if(u.hp<before.hp)pulse('board','brm-online-hit');
       else if(u.pos!==before.pos)pulse('board','brm-online-move');
     }
   }
 }
 window.BRMatchedOnlineFX={update,reset};
})();
