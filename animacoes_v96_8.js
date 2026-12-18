
/* BRMATCHED V96.8 — camada visual tática/cinematográfica */
(()=>{'use strict';
  const $=id=>document.getElementById(String(id).replace(/^#/, ''));
  let ambientContainer=null;
  const LEGENDARY_NAMES=[
    'excalibur','gaze of stone','drink me','voyage home','be back by sunset','snicker-snack',
    'elementary','elementar','deduce strategy','estratégia dedutiva','master of disguise','mestre do disfarce',
    'beastform','forma bestial','do my bidding','a meu comando','mistform','névoa fantasmagórica',
    'vanish','desaparecer','reign of terror','reinado do terror','surprise attack','ataque surpresa','impossible to see','impossível de ver',
    'forever hyde','hyde para sempre','pure evil','maldade pura','duality of man','a dualidade do homem',
    'the ancient heirloom','a espada antiga','grendel','the dragon','morte do dragão',
    'what\'s that in my basket','o que há na cesta','the wolf\'s skin','boca do lobo',
    'achilles\' heel','calcanhar de aquiles','under achilles\' helm','sob o elmo de aquiles','the day of your doom','o dia da sua ruína','spear throw','arremesso de lança',
    'bloody, bloody, bloody','diga três vezes','broken glass','vidro estilhaçado','closer than she appears','mais perto do que parece','ghostly touch','toque fantasmagórico',
    '72 transformations','72 transformações','infinite strikes','golpes infinitos','golden chain mail','cota de malha dourada','ox form','forma de boi',
    'rain of arrows','chuva de flechas','stallion charge','investida do garanhão','one with the land','uma com a terra','surprise volley','voleio surpresa',
    'all part of the show','parte do espetáculo','the big reveal','a grande revelação','grand escape','a grande fuga','a magician never reveals his secrets','um mágico nunca revela seus segredos',
    'three wishes','três desejos','i am freed','eu estou livre','this is no parlor trick','isso não é truque de salão','back in the lamp','de volta à lâmpada'
  ];
  const enabled=()=>!document.hidden && !document.body.classList.contains('graphics-no-motion') && !document.body.classList.contains('graphics-low') && !(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches??false);
  const boardLocal=()=>$('#board-nodes-container');
  const boardOnline=()=>$('#board');
  const board=()=>boardLocal()||boardOnline();
  const arenaVisible=()=>!!$('#arena-screen')?.classList.contains('active') || (!!$('#match') && !$('#match').hidden);
  function pulse(el,cls,dur=800){if(!enabled()||!el)return;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);window.setTimeout(()=>el.classList.remove(cls),dur);}
  function rectNode(id){const cell=document.querySelector(`#board-nodes-container .board-cell[data-id="${id}"]`)||document.querySelector(`#board .online-board-cell[data-node="${id}"] circle`)||document.querySelector(`#board .online-board-cell[data-node="${id}"]`);return cell?.getBoundingClientRect?.()||null;}
  function centerOf(id){const r=rectNode(id);return r?{x:r.left+r.width/2,y:r.top+r.height/2}:null;}
  function toast(msg, cls='brm-v968-target-toast', dur=1200){if(!enabled()||!msg)return;const el=document.createElement('div');el.className=cls;el.textContent=msg;document.body.appendChild(el);window.setTimeout(()=>el.remove(),dur+120);}
  function focus(nodeId){if(!enabled())return;const el=board();if(!el)return;pulse(el,'brm-v968-focus',720);}
  function impact(){if(!enabled())return;const el=board();if(!el)return;pulse(el,'brm-v968-impact',360);}
  function drawPath(points){if(!enabled()||!points||points.length<2)return;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','brm-v968-path');svg.setAttribute('viewBox',`0 0 ${window.innerWidth} ${window.innerHeight}`);const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    let d=`M ${points[0].x} ${points[0].y}`; for(let i=1;i<points.length;i++)d+=` L ${points[i].x} ${points[i].y}`; path.setAttribute('d',d); svg.appendChild(path); document.body.appendChild(svg); window.setTimeout(()=>svg.remove(),850); }
  function showKillshot(text='GOLPE DECISIVO'){ if(!enabled())return; const el=document.createElement('div'); el.className='brm-v968-killshot'; el.textContent=text; document.body.appendChild(el); window.setTimeout(()=>el.remove(),1600); }
  function rematch(){ if(!enabled())return; const ov=document.createElement('div'); ov.className='brm-v968-rematch'; ov.innerHTML='<span>REVANCHE!</span>'; document.body.appendChild(ov); window.setTimeout(()=>ov.remove(),700); }
  function markLegendary(){
    const cardAreas=['cards-hand-rack','hand'];
    for(const id of cardAreas){ const root=$(id); if(!root) continue; for(const el of root.querySelectorAll('button, .deck-card, .game-card, .art-hand-card, .card-hand-item, .hand-card')){ const text=((el.title||'')+' '+(el.getAttribute?.('aria-label')||'')+' '+(el.textContent||'')).toLowerCase(); const hit=LEGENDARY_NAMES.some(name=>text.includes(name))||/!/.test(text); el.classList.toggle('brm-v968-legendary', hit); } }
  }
  function warnLowDeck(){
    const candidates=[['hero-side-p1','visual-draw-pile-p1'],['hero-side-p2','visual-draw-pile-p2']];
    for(const [sideId,pileId] of candidates){ const side=$(sideId), pile=$(pileId); if(!side||!pile) continue; const txt=side.textContent||''; const m=txt.match(/Baralho\s*:?\s*(\d+)/i); pile.classList.toggle('brm-v968-lowdeck', !!(m && Number(m[1])<=3)); }
    for(const seat of [1,2]){ const count=$(`online-deck-count-p${seat}`), pile=$(`online-deck-p${seat}`); if(count&&pile){ const n=Number(count.textContent.replace(/\D+/g,'')); pile.classList.toggle('brm-v968-lowdeck', Number.isFinite(n)&&n<=3); } }
  }
  function ensureAmbient(){
    if(!enabled()||!arenaVisible()) {ambientContainer?.remove();ambientContainer=null;return;}
    const b=board(); if(!b)return;
    const arenaId = (typeof activeArenaId === 'string' ? activeArenaId : (typeof window.activeArenaId === 'string' ? window.activeArenaId : ''));
    const AMBIENT_MAP = {
      soho: 'brm-ambient-soho',
      mansao_baskerville: 'brm-ambient-baskerville',
      heorot: 'brm-ambient-heorot',
      jardins_suspensos: 'brm-ambient-jardins',
      mina_rei_salomao: 'brm-ambient-mina',
      yukon: 'brm-ambient-yukon',
      floresta_sherwood: 'brm-ambient-sherwood',
      marmoreal: 'brm-ambient-marmoreal',
      sarpedon: 'brm-ambient-sarpedon'
    };
    const themeCls = AMBIENT_MAP[arenaId] || '';
    if(ambientContainer?.isConnected && ambientContainer.parentElement === b.parentElement){
      if(ambientContainer.dataset.theme === themeCls) return;
      ambientContainer.remove(); ambientContainer = null;
    }
    ambientContainer?.remove();
    const wrap=document.createElement('div');
    wrap.className='brm-v968-ambient' + (themeCls ? ' ' + themeCls : '');
    wrap.dataset.theme = themeCls;
    const count = themeCls ? 18 : 14;
    for(let i=0;i<count;i++){
      const p=document.createElement('span');
      p.className = (themeCls && i < 3) ? 'brm3-fog-band' : 'p';
      p.style.left=(4+Math.random()*92)+'%';
      p.style.top=(themeCls && i < 3 ? (18 + i * 28) : (30+Math.random()*70))+'%';
      p.style.animationDuration=(themeCls && i < 3 ? (18 + i * 5) : (8+Math.random()*7)).toFixed(2)+'s';
      p.style.animationDelay=(-Math.random()*10).toFixed(2)+'s';
      wrap.appendChild(p);
    }
    b.parentElement?.style?.setProperty('position','relative');
    (b.parentElement||b).appendChild(wrap);
    ambientContainer=wrap;
    pulse(b,'brm-v968-map-aura',2900);
  }
  function enhanceRangePreview(){
    const onlineCells=document.querySelectorAll('#board .online-board-cell');
    if(onlineCells.length){ onlineCells.forEach(c=>{if(c.classList.contains('brm-v968-selected'))c.classList.remove('brm-v968-selected');}); const active=document.querySelector('#board .online-board-cell .selected-destination')?.parentElement; if(active) active.classList.add('brm-v968-selected'); }
  }
  // O resultado decisivo é informado pelo motor somente em derrota causada por combate.
  function observeGameOver(){ return false; }
  function patchCore(){
    if(window.BRMatchedFX&&!window.BRMatchedFX.__v968){
      const base=window.BRMatchedFX;
      const origStart=base.combatStart?.bind(base), origResult=base.combatResult?.bind(base), origMove=base.moveUnit?.bind(base), origHero=base.heroAbility?.bind(base), origTurn=base.turnChange?.bind(base);
      base.combatStart=function(state){ try{ focus(state?.tempAttacker?.obj?.pos); }catch{} return origStart?.(state); };
      base.combatResult=function(state){ try{ if(state?.netDamage>0){ impact(); focus(state?.tempTarget?.obj?.pos); } }catch{} return origResult?.(state); };
      base.moveUnit=function(unit,fromId,toId,kind='walk'){
        try{if(kind!=='teleport'&&Number.isInteger(fromId)&&Number.isInteger(toId)&&
          typeof getLegalMovementRoutes==='function'&&typeof getFighterAt==='function'&&
          typeof BOARD_NODES!=='undefined'&&Array.isArray(BOARD_NODES)){
          const actor=getFighterAt(fromId);
          if(actor?.obj===unit){const route=getLegalMovementRoutes(unit,BOARD_NODES.length,actor.player)?.get(toId);
            if(route?.length>1){
              const points=route.map(centerOf);if(points.every(Boolean))drawPath(points);
              const arenaKey=(typeof activeArenaId==='string'?activeArenaId:'');
              const passages=(typeof ARENAS_DATA!=='undefined'&&ARENAS_DATA[arenaKey]?.secretPassages)||[];
              if(passages.length>=2){
                for(let i=0;i<route.length-1;i++){
                  const a=route[i],b=route[i+1];
                  const directEdge=(typeof BOARD_EDGES!=='undefined'&&BOARD_EDGES.some(([u,v])=>(u===a&&v===b)||(u===b&&v===a)));
                  if(!directEdge&&passages.includes(a)&&passages.includes(b)){ window.BRMatchedFX?.secretPassage?.(a,b); break; }
                }
              }
            }
          }
        }}catch{} return origMove?.(unit,fromId,toId,kind);
      };
      base.heroAbility=function(hero,nodeId,abilityKind=''){ try{ focus(nodeId); }catch{} return origHero?.(hero,nodeId,abilityKind); };
      base.turnChange=function(playerNum,modeLabel='TURNO'){ try{ warnLowDeck(); }catch{} return origTurn?.(playerNum,modeLabel); };
      base.__v968=true;
    }
    if(typeof window.updateArenaUI==='function'&&!window.updateArenaUI.__v968){
      const orig=window.updateArenaUI; window.updateArenaUI=function(){ const r=orig.apply(this,arguments); try{ refresh(); }catch{} return r; }; window.updateArenaUI.__v968=true; }
    if(typeof window.resetBattle==='function'&&!window.resetBattle.__v968){ const orig=window.resetBattle; window.resetBattle=function(){ try{ rematch(); }catch{} return orig.apply(this,arguments); }; window.resetBattle.__v968=true; }
  }
  function setupObservers(){
    const target=document.body; if(!target||target.__brm968) return; target.__brm968=true;
    // Sem MutationObserver global: atualização somente após renderizações reais.
    document.addEventListener('mouseover',e=>{ const c=e.target?.closest?.('#cards-hand-rack button, #hand .art-hand-card'); if(c&&c.classList.contains('brm-v968-legendary')&&!c.dataset.v968Hovered){c.dataset.v968Hovered='1';toast('Carta lendária', 'brm-v968-target-toast', 900);} }, true);
    document.addEventListener('mouseout',e=>{const c=e.target?.closest?.('#cards-hand-rack button, #hand .art-hand-card');if(c)c.dataset.v968Hovered='';},true);
    ['my-unit','enemy-unit','destination'].forEach(id=>$(id)?.addEventListener('change',enhanceRangePreview));
  }
  function refresh(){markLegendary();warnLowDeck();ensureAmbient();enhanceRangePreview();}
  function clear(){ambientContainer?.remove();ambientContainer=null;document.querySelectorAll('.brm-v968-path').forEach(x=>x.remove());}
  function init(){ patchCore(); setupObservers(); refresh(); }
  window.BRMatchedCineFX=Object.freeze({focus,impact,drawPath,showKillshot,rematch,refresh,clear});
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
