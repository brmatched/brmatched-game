/* BRMATCHED V98.2.3 — aprendizado estratégico offline, por herói.
 * Os pesos alteram APENAS a prioridade de escolhas legais: não mudam cartas,
 * regras, danos, informações ocultas ou estados de partidas.
 * Perfis ficam neste computador (localStorage), com memória e impacto limitados.
 */
(function(root){
  'use strict';
  const BASE_IDS=['arthur','medusa','alice','sinbad','bigfoot','robinhood'];
  function getIds(){
    const list=[...BASE_IDS];
    try{
      if(typeof HEROES_DATA!=='undefined'&&Array.isArray(HEROES_DATA)){
        for(const h of HEROES_DATA){if(h&&h.id&&!list.includes(h.id))list.push(h.id);}
      }
    }catch(_){}
    return list;
  }
  const hasHero=id=>typeof id==='string'&&getIds().includes(id);
  const KEY='brmatched_ai_learning_v1';
  const MAX_KEYS=90, MAX_SAMPLES=250, MIN_SAMPLES=4;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const store=()=>{try{return root.localStorage||null;}catch(_){return null;}};
  let profiles={};let pending=null;let recent=[];const MAX_RECENT=12;
  function load(){
    try{
      const raw=JSON.parse(store()?.getItem(KEY)||'{}');
      if(!raw||raw.version!==1||typeof raw.heroes!=='object')return;
      for(const id of Object.keys(raw.heroes)){
        if(!hasHero(id))continue;
        const own=raw.heroes[id];if(!own||typeof own!=='object')continue;
        const entries=Object.entries(own).slice(0,MAX_KEYS);
        profiles[id]=Object.fromEntries(entries.filter(([k,v])=>k.length<=90&&v&&Number.isFinite(v.mean)&&Number.isFinite(v.n)&&v.n>=0).map(([k,v])=>[k,{n:clamp(Math.floor(v.n),0,MAX_SAMPLES),mean:clamp(v.mean,-1,1)}]));
      }
    }catch(_){}
  }
  function save(){try{store()?.setItem(KEY,JSON.stringify({version:1,heroes:profiles}));}catch(_){}}
  function keyFor(kind,context){
    const kindName=['attack','defense','scheme','maneuver'].includes(kind)?kind:'attack';
    const ctx=String(context||'generic').toLowerCase().replace(/[^a-z0-9_-]/g,'_').slice(0,55);
    return kindName+':'+ctx;
  }
  // Pequeno modificador somente DEPOIS de múltiplos resultados reais.
  // Escala v5.0.18: easy = antigo Difícil (peso 9), normal = antigo Especialista (peso 12), hard = novo Difícil Mestre (peso 15).
  function bonus(hero,kind,context,difficulty){
    if(!hasHero(hero))return 0;
    const item=profiles[hero]?.[keyFor(kind,context)];
    if(!item||item.n<MIN_SAMPLES)return 0;
    const confidence=Math.min(1,(item.n-MIN_SAMPLES+1)/12);
    const weight = difficulty === 'hard' ? 15 : (difficulty === 'normal' || difficulty === 'expert' ? 12 : 9);
    return clamp(item.mean * confidence * weight, -weight, weight);
  }
  function observe(hero,kind,context,reward){
    if(!hasHero(hero)||!Number.isFinite(reward))return false;
    const k=keyFor(kind,context), own=profiles[hero]||(profiles[hero]={});
    if(!own[k]&&Object.keys(own).length>=MAX_KEYS){
      const oldest=Object.entries(own).sort((a,b)=>a[1].n-b[1].n)[0];
      if(oldest)delete own[oldest[0]];
    }
    const p=own[k]||(own[k]={n:0,mean:0});
    const r=clamp(reward,-1,1);
    // média móvel exponencial: adaptação lenta, com recuperação de maus hábitos.
    p.mean=clamp(p.n===0?r:(p.mean*0.88+r*0.12),-1,1);
    p.n=Math.min(MAX_SAMPLES,p.n+1);save();return true;
  }
  // Somente observações de estado público e recursos do próprio Bot.
  // Nenhuma decisão ou recompensa utiliza cartas ocultas do adversário.
  function snapshot(ai,enemy,metrics){
    if(!ai||!enemy)return null;
    const alive=u=>Number(u?.hp)>0&&Number(u?.pos??0)>=0;
    const allies=Array.isArray(ai.sidekicks)?ai.sidekicks:[];
    const others=Array.isArray(enemy.sidekicks)?enemy.sidekicks:[];
    const life=o=>[o,...(o.sidekicks||[])].reduce((total,u)=>total+Math.max(0,Number(u?.hp)||0),0);
    const hand=Array.isArray(ai.hand)?ai.hand:[];
    const discard=Array.isArray(ai.discard)?ai.discard:[];
    const valuable=c=>(Number(c?.val)||0)>=5||(Number(c?.boost)||0)>=3;
    return {
      own:life(ai),enemy:life(enemy),ownHero:Number(ai.hp)||0,enemyHero:Number(enemy.hp)||0,
      hand:hand.length,sidekickHp:allies.reduce((s,u)=>s+Math.max(0,Number(u.hp)||0),0),
      sidekickAlive:allies.filter(alive).length,enemySidekickAlive:others.filter(alive).length,
      strongDiscard:discard.filter(valuable).length,
      defenseCards:hand.filter(c=>c&&(c.type==='DEFESA'||c.type==='VERSATIL')).length,
      // Ameaça calculada pela geometria pública atual, sem consultar a mão humana.
      positionRisk:clamp(Number(metrics?.positionRisk)||0,0,10)
    };
  }
  function score(before,after){
    const dealt=Math.max(0,before.enemy-after.enemy),received=Math.max(0,before.own-after.own);
    const heroDeal=Math.max(0,before.enemyHero-after.enemyHero),heroLoss=Math.max(0,before.ownHero-after.ownHero);
    const allyLoss=Math.max(0,before.sidekickHp-after.sidekickHp);
    const allyKO=Math.max(0,before.sidekickAlive-after.sidekickAlive);
    const enemyKO=Math.max(0,before.enemySidekickAlive-after.enemySidekickAlive);
    const strongSpent=Math.max(0,after.strongDiscard-before.strongDiscard);
    const lastDefenseLost=before.defenseCards>0&&after.defenseCards===0?1:0;
    const riskIncrease=after.positionRisk-before.positionRisk;
    const handDelta=after.hand-before.hand;
    // Valores limitados: dano + segurança + conservação de recursos.
    // O uso de carta forte é um custo pequeno, não uma proibição: nocautes
    // e danos bem aplicados compensam esse custo naturalmente.
    return clamp((dealt-received)*0.10+heroDeal*0.12-heroLoss*0.13
      -allyLoss*0.09-allyKO*0.23+enemyKO*0.14
      -strongSpent*0.12-lastDefenseLost*0.10
      -riskIncrease*0.09+handDelta*0.025,-1,1);
  }
  function newGame(){pending=null;recent=[];return true;}
  function start(hero,kind,context,ai,enemy,metrics){
    if(!hasHero(hero))return false;
    settle(ai,enemy,metrics);
    const before=snapshot(ai,enemy,metrics);if(!before)return false;
    pending={hero,kind,context,before};return true;
  }
  function settle(ai,enemy,metrics){
    if(!pending)return false;
    const after=snapshot(ai,enemy,metrics);if(!after)return false;
    const {hero,kind,context,before}=pending;
    const reward=score(before,after);
    pending=null;
    observe(hero,kind,context,reward);
    recent.push({hero,kind,context});
    if(recent.length>MAX_RECENT)recent.shift();
    return true;
  }
  function finish(ai,enemy,winner,metrics){
    // Resultado da partida real, não vitória por saldo de PV em simulação.
    // Nunca usa placar inventado para atribuir recompensas.
    if(!['bot','human','draw'].includes(winner))return false;
    settle(ai,enemy,metrics);
    if(winner!=='draw'){
      // Crédito de longo prazo distribuído por múltiplas decisões recentes.
      // Pequeno o bastante para não sobrepor o resultado de cada ação.
      const direction=winner==='bot'?1:-1;
      const total=recent.length||1;
      for(let i=0;i<recent.length;i++){
        const item=recent[i];
        const recency=(i+1)/total;
        observe(item.hero,item.kind,item.context,direction*(0.035+0.055*recency));
      }
      if(hasHero(ai?.id))observe(ai.id,'maneuver','outcome',direction*0.16);
    }
    pending=null;recent=[];return true;
  }
  function reset(hero){
    if(hero&&hasHero(hero))delete profiles[hero];
    else if(!hero)profiles={};
    pending=null;recent=[];save();return true;
  }
  function stats(){
    return Object.fromEntries(getIds().map(id=>[id,{decisions:Object.values(profiles[id]||{}).reduce((s,v)=>s+v.n,0),patterns:Object.keys(profiles[id]||{}).length}]));
  }
  load();
  root.BRMatchedLearning=Object.freeze({get ids(){return getIds();},bonus,observe,start,settle,finish,newGame,reset,stats,keyFor,snapshot,score});
})(typeof window==='object'?window:globalThis);
