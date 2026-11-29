/* V98.4.5 — resolução de artes locais sem trocar os arquivos originais. */
(()=>{'use strict';
 const definitions={
  iconImg:['LAYOUT/ICONES DOS HEROIS/robin_hood','LAYOUT/ICONES DOS HEROIS/robinhood'],
  cardBack:['LAYOUT/VERSO DO BARALHO/verso_robinhood','LAYOUT/VERSO DO BARALHO/verso_robin_hood'],
  abilityCard:['HABILIDADES/robinhood_habilidade','HABILIDADES/robin_hood_habilidade'],
  sidekick:['LAYOUT/ICONES DOS HEROIS/Fora_da_lei','LAYOUT/ICONES DOS HEROIS/fora_da_lei']
 };
 const exts=['png','webp','jpg','jpeg','svg'];
 function probe(path){return new Promise(done=>{const img=new Image();let ended=false;
  const timer=setTimeout(()=>{if(!ended){ended=true;done(false);}},1800);
  img.onload=()=>{if(!ended){ended=true;clearTimeout(timer);done(true);}};
  img.onerror=()=>{if(!ended){ended=true;clearTimeout(timer);done(false);}};
  img.src=encodeURI(path);
 });}
 async function resolve(bases){for(const base of bases){for(const ext of exts){const path=base+'.'+ext;if(await probe(path))return path;}}return null;}
 const status={};
 async function load(){
  if(typeof HEROES_DATA==='undefined')return;
  const robin=HEROES_DATA.find(h=>h.id==='robinhood');if(!robin)return;
  const results=await Promise.all(Object.entries(definitions).map(async ([key,bases])=>[key,await resolve(bases)]));
  for(const [key,value] of results){status[key]=value;if(!value)continue;
   if(key==='sidekick')robin.sidekick.iconImg=value;else robin[key]=value;
  }
  for(const f of [typeof fighter1!=='undefined'?fighter1:null,typeof fighter2!=='undefined'?fighter2:null]){
   if(f?.id!=='robinhood')continue;
   for(const key of ['iconImg','cardBack','abilityCard'])if(status[key])f[key]=status[key];
   if(f.sidekick && status.sidekick)f.sidekick.iconImg=status.sidekick;
   for(const sk of f.sidekicks||[])if(status.sidekick)sk.iconImg=status.sidekick;
  }
  try{if(typeof renderSelectionCard==='function'){renderSelectionCard('p1');renderSelectionCard('p2');}}catch{}
  try{if(typeof updateArenaUI==='function' && typeof fighter1!=='undefined' && fighter1)updateArenaUI();}catch{}
  document.dispatchEvent(new CustomEvent('brmatched:assets-resolved',{detail:status}));
 }
 window.BRMatchedAssets=Object.freeze({load,status});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',load,{once:true});else load();
})();
