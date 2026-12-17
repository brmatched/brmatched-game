/* BRMATCHED V96.12 — mixer, trilhas por mapa, crossfade e efeitos.
   Fonte de áudio: arquivos locais fornecidos pelo jogador; sem acesso ao PC remoto.
   Não altera regras. Todos os caminhos são relativos à pasta do aplicativo. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const cat=()=>window.BRMatchedAudioCatalog||{tracks:{},sfx:{}};
const KEY='brmatched_v96_12_audio_tracks';
const ARENA_TRACK_KEYS=['marmoreal','sarpedon','floresta_sherwood','yukon','soho','mansao_baskerville','heorot','jardins_suspensos','mina_rei_salomao'];
const TRACK_KEYS=['menu','selection',...ARENA_TRACK_KEYS,'victory','defeat','danger'];
// Procura primeiro a estrutura oficial; aceita também pastas herdadas do projeto.
// Nunca presume que um arquivo existe: o erro do elemento Audio tenta a próxima opção.
const BGM_ROOT='SONS/BGM/', SFX_ROOT='SONS/SFX/';
const ROOTS_BGM=['SONS/BGM/','SOM/BGM/','SONS/','SOM/','AUDIO/BGM/','AUDIO/'];
const ROOTS_SFX=['SONS/SFX/','SOM/SFX/','SONS/','SOM/','AUDIO/SFX/','AUDIO/'];
const availableRoots=roots=>[...new Set(roots)];
const candidatePaths=(roots,filename)=>availableRoots(roots).map(root=>root+encodeURIComponent(filename));

const DEFAULT={master:1,music:1,sfx:1,ambience:1};
let volumes={...DEFAULT}, trackOverrides={}, currentKey='', fadeToken=0;
let music=null, ambience=null, playingSources=new Set(), reported=new Set();
let onlineRoom='', onlineRevision=-1, onlineSnapshot=null, onlineResultKey='';
let dangerTone=null; const lowHealthCache=new WeakMap();
const HAS_DOM=typeof document!=='undefined';
const validName=name=>typeof name==='string'&&name.length>0&&name.length<=160&&!name.includes('/')&&!name.includes('\\')&&!name.includes('..')&&/^[^<>:"|?*\\/]+\.(mp3|ogg|wav)$/i.test(name.trim());
function safeName(name){return validName(name)?name.trim():null;}
function clamp(x){return Math.max(0,Math.min(1,Number.isFinite(Number(x))?Number(x):0));}
function read(){
 try{const stored=JSON.parse(localStorage.getItem('brmatched_audiomixer')||'{}');volumes={...DEFAULT,...Object.fromEntries(Object.keys(DEFAULT).map(k=>[k,clamp(stored[k]??1)]))};}catch{volumes={...DEFAULT};}
 try{const stored=JSON.parse(localStorage.getItem(KEY)||'{}');trackOverrides=Object.fromEntries(Object.entries(stored).filter(([k,v])=>TRACK_KEYS.includes(k)&&safeName(v)));}catch{trackOverrides={};}
}
function pathFor(key){const name=safeName(trackOverrides[key])||safeName(cat().tracks?.[key]);return name?candidatePaths(ROOTS_BGM,name)[0]:null;}
function sfxPath(name){const file=safeName(cat().sfx?.[name]||name);return file?candidatePaths(ROOTS_SFX,file)[0]:null;}
function allTrackPaths(key){const name=safeName(trackOverrides[key])||safeName(cat().tracks?.[key]);return name?candidatePaths(ROOTS_BGM,name):[];}
function allSfxPaths(name){const file=safeName(cat().sfx?.[name]||name);return file?candidatePaths(ROOTS_SFX,file):[];}

function levels(v){if(v&&typeof v==='object')volumes={...volumes,...Object.fromEntries(Object.keys(DEFAULT).map(k=>[k,clamp(v[k]??volumes[k])]))};return {...volumes};}
function channel(ch){return clamp(volumes.master)*clamp(volumes[ch]);}
function createAudio(src,loop,alternates=[]){
 if(!src||typeof Audio!=='function')return null;
 const a=new Audio(src);a.loop=!!loop;a.preload='auto';a.volume=0;
 const candidates=[src,...alternates.filter(x=>x!==src)];let idx=0;
 a.addEventListener('error',()=>{
   if(idx+1<candidates.length){ idx++;a.src=candidates[idx];a.load();if(a._brTriedPlay)start(a); }
   else {a._brAssetFinalError=true;console.warn('[BRMATCHED] Áudio não encontrado nas pastas testadas:', candidates.join(', '));
     const target=$('cfg-audio-status');if(target)target.textContent='Áudio não encontrado. Use Verificar arquivos de áudio em Configurações.'; }
 });
 return a;
}
function stop(a){if(!a)return;try{a.pause();}catch{} try{a.currentTime=0;}catch{}}
function start(a){
 if(!a)return;
 try{a._brTriedPlay=true;const promise=a.play();if(promise?.catch)promise.catch(err=>{
  if(err?.name!=='NotAllowedError'&&err?.name!=='NotSupportedError')console.warn('[BRMATCHED] Falha ao iniciar áudio:',a.currentSrc||a.src,err?.message||err);
  const status=$('cfg-audio-status');
  if(status&&err?.name==='NotAllowedError')status.textContent='O navegador bloqueou a reprodução automática. Clique em Testar trilha para liberar o áudio.';
 });}catch(err){console.warn('[BRMATCHED] Não foi possível reproduzir:',err);}
}
function destination(){
 const over=$('game-over-overlay');
 if(over?.style?.display==='flex'){
   const label=$('game-over-result')?.textContent||'';
   return /VITÓRIA/i.test(label)?'victory':/DERROTA/i.test(label)?'defeat':'marmoreal';
 }
 if($('match')&&!$('match').hidden){
   if(onlineResultKey) return onlineResultKey;
   const onlineMap=$('online-map')?.value;
   return ARENA_TRACK_KEYS.includes(onlineMap)?onlineMap:'marmoreal';
 }
 if($('arena-screen')?.classList.contains('active'))return typeof activeArenaId==='string'&&ARENA_TRACK_KEYS.includes(activeArenaId)?activeArenaId:'marmoreal';
 if($('hero-select-screen')?.classList.contains('active'))return 'selection';
 return 'menu';
}
function animateVolume(a,from,to,duration,onDone){if(!a)return;const token=fadeToken;const began=Date.now();let interval=setInterval(()=>{if(token!==fadeToken){clearInterval(interval);return;}const t=Math.min(1,(Date.now()-began)/Math.max(1,duration));a.volume=clamp(from+(to-from)*t);if(t>=1){clearInterval(interval);onDone?.();}},45);if(duration===0){a.volume=clamp(to);clearInterval(interval);onDone?.();}}
function mix(){
 if(music)music.volume=channel('music');
 if(ambience)ambience.volume=channel('ambience');
 for(const a of playingSources){try{a.volume=channel('sfx');}catch{}}
}
function sync(){
 const key=destination(),src=pathFor(key),ambientSrc=null;
 if(key!==currentKey||(!music&&src)||music?.datasetSrc!==src){
   const old=music;fadeToken++;
   music=createAudio(src,true,allTrackPaths(key));if(music)music.datasetSrc=src;
   currentKey=key;
   if(music){music.volume=0;start(music);animateVolume(music,0,channel('music'),600);}
   if(old){let v=old.volume;const oldToken=fadeToken;const began=Date.now();const timer=setInterval(()=>{if(oldToken!==fadeToken){clearInterval(timer);stop(old);return;}const t=Math.min(1,(Date.now()-began)/600);old.volume=clamp(v*(1-t));if(t>=1){clearInterval(timer);stop(old);}},45);}
 }
 if(ambientSrc!==ambience?.datasetSrc){stop(ambience);ambience=createAudio(ambientSrc,true);if(ambience){ambience.datasetSrc=ambientSrc;start(ambience);}}
 if(channel('music')===0)music?.pause?.();else if(music?.paused)start(music);
 if(channel('ambience')===0||!ambientSrc)ambience?.pause?.();else if(ambience?.paused)start(ambience);
 mix();
 // Legados HTML não devem competir com as faixas gerenciadas.
 ['bgm-menu','bgm-battle','amb-arena'].forEach(id=>{try{$(id)?.pause?.();}catch{}});
 updateLabel();
}
function playEffect(name,fallback){
 if(window.BRMatchedOptions&&!window.BRMatchedOptions.allowedSound(name))return false;
 if(channel('sfx')<=0)return false;
 const src=sfxPath(name);if(!src)return false;
 let a=createAudio(src,false,allSfxPaths(name));if(!a)return false;a.volume=channel('sfx');playingSources.add(a);
 const release=()=>{playingSources.delete(a);};
 a.addEventListener('ended',release,{once:true});
 // A queda de um caminho não encerra o efeito: somente a falha no último caminho executa o fallback.
 a.addEventListener('error',()=>{if(a._brAssetFinalError){release();if(typeof fallback==='function')fallback();if(!reported.has(name)){reported.add(name);console.info('[BRMATCHED] Arquivo de som indisponível:',src);}}});
 try{a._brTriedPlay=true;const promise=a.play();if(promise?.catch)promise.catch(err=>{
  // Arquivo inexistente: o listener 'error' testa os próximos caminhos antes de desistir.
  if(err?.name==='NotSupportedError' || a.error) return;
  release();
  if(err?.name!=='NotAllowedError'&&typeof fallback==='function')fallback();
  console.warn('[BRMATCHED] Erro no efeito sonoro:',src,err?.message||err);
 });}catch(err){release();if(typeof fallback==='function')fallback();console.warn('[BRMATCHED] Erro no efeito sonoro:',src,err);}
 return true;
}
function playAttack(piece,owner){
 const sideName=(piece?.obj?.name||'').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 let hero='';
 if(piece?.isHero) hero=owner?.id||'';
 else if(sideName.includes('merlin')) hero='merlin';
 else if(sideName.includes('watson')) hero='watson';
 else if(sideName.includes('irma')) hero='irmas';
 else if(sideName.includes('patroclo')) hero='patroclo';
 else if(sideName.includes('clone')) hero='clone';
 else if(sideName.includes('arqueir')) hero='arqueira';
 else hero=owner?.id||'';
 const key=cat().attacks?.[hero];
 const fallbackSynth=()=>window.BRM5_SFX?.playAttackForHero?.(owner?.id,piece);
 return playEffect(key||'sword_hit.mp3',fallbackSynth);
}
function playDanger(){
 if(channel('music')<=0||typeof Audio!=='function')return false;
 const src=pathFor('danger');if(!src)return false;
 stop(dangerTone);dangerTone=createAudio(src,false,allTrackPaths('danger'));
 if(!dangerTone)return false;
 dangerTone.volume=channel('music')*.45;
 start(dangerTone);
 return true;
}
function healthChanged(fighter){
 if(!fighter||!Number.isFinite(fighter.hp)||!Number.isFinite(fighter.maxHp))return;
 const previous=lowHealthCache.get(fighter);
 const threshold=Math.max(2,Math.floor(fighter.maxHp*.25));
 if(previous!==undefined&&previous>threshold&&fighter.hp>0&&fighter.hp<=threshold)playDanger();
 lowHealthCache.set(fighter,fighter.hp);
}
function saveTracks(){
 for(const key of TRACK_KEYS){
   const el=$('cfg-track-'+key);if(!el)continue;
   const filename=el.value.trim();
   if(filename&&!validName(filename)){el.setCustomValidity('Digite somente nome.mp3, nome.ogg ou nome.wav (sem pasta).');el.reportValidity();return false;}
   el.setCustomValidity('');if(filename)trackOverrides[key]=filename;else delete trackOverrides[key];
 }
 try{localStorage.setItem(KEY,JSON.stringify(trackOverrides));}catch{}
 currentKey='';stop(music);music=null;stop(ambience);ambience=null;sync();return true;
}
function updateLabel(){const status=$('cfg-audio-status');if(!status)return;const names={menu:'Menu',selection:'Seleção de heróis',marmoreal:'Marmoreal',sarpedon:'Sarpedon',floresta_sherwood:'Floresta de Sherwood',yukon:'Yukon',soho:'Soho',mansao_baskerville:'Mansão Baskerville',heorot:'Heorot',jardins_suspensos:'Jardins Suspensos',victory:'Vitória',defeat:'Derrota',danger:'Perigo'};status.textContent='Trilha selecionada: '+(names[destination()]||'Jogo')+' · arquivos em SONS/BGM e SONS/SFX';}
// V96.17 — diagnóstico local dos 23 MP3, sem acessar a internet.
// Apenas identifica arquivos acessíveis; não toca áudio e não expõe cartas.
async function checkLocalAudioAssets(){
 const output=$('cfg-audio-check-result');if(!output)return {ok:0,total:0};
 const items=[...TRACK_KEYS.map(key=>({label:'BGM: '+key,paths:allTrackPaths(key)})),
  ...[...new Set(Object.values(cat().sfx||{}))].map(name=>({label:'SFX: '+name,paths:allSfxPaths(name)}))];
 output.hidden=false;output.textContent=`Procurando ${items.length} arquivos nas pastas SONS, SOM e AUDIO...`;
 const probe=src=>new Promise(resolve=>{
  if(typeof Audio!=='function'){resolve(false);return;}
  const a=new Audio();let finished=false;
  const finish=ok=>{if(finished)return;finished=true;clearTimeout(timer);a.removeAttribute('src');resolve(ok);};
  a.addEventListener('loadedmetadata',()=>finish(true),{once:true});
  a.addEventListener('error',()=>finish(false),{once:true});
  const timer=setTimeout(()=>finish(false),1200);a.preload='metadata';a.src=src;
  try{a.load();}catch{finish(false);}
 });
 let good=0;const missing=[],found=[];
 for(const item of items){let discovered='';for(const path of item.paths){if(await probe(path)){discovered=decodeURIComponent(path);break;}}
  if(discovered){good++;found.push(item.label+' = '+discovered);}else missing.push(item.label+' (tentativas: '+item.paths.map(decodeURIComponent).join(', ')+')'); }
 const fileUrl=location.protocol==='file:'?'\nAVISO: para diagnosticar com maior precisão, execute usando servidor local (http://localhost).':'';
 output.textContent=`Áudios localizados: ${good}/${items.length}`+fileUrl+
  (found.length?'\n\nEncontrados:\n'+found.join('\n'):'')+
  (missing.length?'\n\nNão localizados:\n'+missing.join('\n'):'\nTodos os arquivos foram localizados.');
 return {ok:good,total:items.length,missing,found};
}
function controls(){for(const key of TRACK_KEYS){const el=$('cfg-track-'+key);if(el)el.value=trackOverrides[key]||cat().tracks?.[key]||'';}const btn=$('cfg-audio-apply');if(btn)btn.addEventListener('click',()=>{if(saveTracks())updateLabel();});const test=$('cfg-audio-track-test');if(test)test.addEventListener('click',()=>{saveTracks();sync();});const check=$('cfg-audio-check');if(check)check.addEventListener('click',()=>{check.disabled=true;checkLocalAudioAssets().finally(()=>{check.disabled=false;});});}
function onlineState(state,seat){
 if(!state?.match)return;
 const room=state.roomId||'';if(room!==onlineRoom){onlineRoom=room;onlineRevision=-1;onlineSnapshot=null;onlineResultKey='';}
 if(Number(state.revision)<=onlineRevision)return;
 const m=state.match;
 onlineResultKey=m.phase==='FINISHED' ? (m.winner===seat?'victory':m.winner===0?'marmoreal':'defeat') : '';
 const snapshot={phase:m.phase,turn:m.turn,mapId:state.mapId||m.mapId,players:(m.players||[]).map(p=>({seat:p.seat,deckCount:p.deckCount,discardCount:p.discard?.length||0,units:(p.units||[]).map(u=>({id:u.id,hp:u.hp,pos:u.pos}))}))};
 if(onlineSnapshot){
   if(m.phase==='FINISHED'&&onlineSnapshot.phase!=='FINISHED')sync();
   else{
     const prior=onlineSnapshot.players;
     for(const pp of snapshot.players){const old=prior.find(x=>x.seat===pp.seat);if(!old)continue;
       if(pp.deckCount<old.deckCount)playEffect('card_draw.mp3');
       if(pp.discardCount>old.discardCount)playEffect('discard.mp3');
       for(const u of pp.units){const prev=old.units.find(x=>x.id===u.id);if(prev&&u.hp<prev.hp)playEffect('sword_hit.mp3');else if(prev&&u.pos!==prev.pos)playEffect('step.mp3');}
     }
   }
 }
 onlineSnapshot=snapshot;onlineRevision=Number(state.revision);sync();
}
function init(){read();controls();window.addEventListener('pointerdown',()=>sync(),{once:true});document.addEventListener('keydown',()=>sync(),{once:true});}
window.BRMatchedAudio=Object.freeze({sync,levels,playEffect,playAttack,playDanger,healthChanged,pathFor,sfxPath,saveTracks,onlineState,checkLocalAudioAssets});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
