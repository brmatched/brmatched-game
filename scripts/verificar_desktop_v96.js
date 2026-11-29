"use strict";
/** Auditoria de recursos do BRMATCHED para evitar gerar um EXE incompleto. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
function inventory(rootDir=root) {
  const mandatory=['index.html','style.css','interface_v62.css','interface_v94.css','engine.js','dados.js','graficos.js','efeitos.js','desfecho.js','partidas.js','electron/main.cjs'];
  const missingCore=mandatory.filter(p=>!fs.existsSync(path.join(rootDir,p)));
  const assetNames=new Set();
  const src=fs.readFileSync(path.join(rootDir,'dados.js'),'utf8');
  const scope={};
  vm.runInNewContext(src+'\nthis.__v96={HEROES_DATA,ARENAS_DATA}',scope,{timeout:3000});
  const defs=scope.__v96;
  for (const hero of defs.HEROES_DATA)for(const card of hero.cards)if(card.img)assetNames.add(card.img);
  for (const arena of Object.values(defs.ARENAS_DATA))if(arena.image)assetNames.add(arena.image);
  for (const filename of ['LAYOUT/titulo_menu.png','LAYOUT/titulo_menu.jpg'])if(fs.existsSync(path.join(rootDir,filename)))assetNames.add(filename);
  const portraitAssets=['HABILIDADES/medusa_habilidade.png','HABILIDADES/arthur_habilidade.png','HABILIDADES/alice_habilidade.png','HABILIDADES/sinbad_habilidade.png','LAYOUT/ICONES DOS HEROIS/medusa.png','LAYOUT/ICONES DOS HEROIS/arthur.png','LAYOUT/ICONES DOS HEROIS/alice.png','LAYOUT/ICONES DOS HEROIS/sinbad.png','LAYOUT/ICONES DOS HEROIS/harpias.png','LAYOUT/ICONES DOS HEROIS/merlin.png','LAYOUT/ICONES DOS HEROIS/jaguadarte.png','LAYOUT/ICONES DOS HEROIS/marujo.png'];
  for(const p of portraitAssets)assetNames.add(p);
  const missingAssets=[...assetNames].filter(p=>!fs.existsSync(path.join(rootDir,p))).sort();
  const absentDirectories=['BARALHOS','HABILIDADES','LAYOUT','SONS'].filter(p=>!fs.existsSync(path.join(rootDir,p)));
  return {version:require('../package.json').version,assetPaths:[...assetNames],totalUniqueAssets:assetNames.size,availableAssets:assetNames.size-missingAssets.length,missingAssets,missingCore,absentDirectories,ok:missingAssets.length===0&&missingCore.length===0&&absentDirectories.length===0};
}
if(require.main===module){
  let result;
  try{result=inventory()}catch(error){console.error('[V96] Falha ao verificar cadastro de cartas/mapas:',error.message);process.exit(2)}
  console.log('[V96] Arquivos de arte analisados:',result.totalUniqueAssets,'| encontrados:',result.availableAssets,'| ausentes:',result.missingAssets.length);
  if(result.missingCore.length)console.error('Arquivos de codigo ausentes:\n'+result.missingCore.join('\n'));
  if(result.absentDirectories.length)console.error('Pastas ausentes: '+result.absentDirectories.join(', '));
  if(result.missingAssets.length){console.error('Recursos ausentes (primeiros 30):\n'+result.missingAssets.slice(0,30).join('\n'));if(result.missingAssets.length>30)console.error('... e mais '+(result.missingAssets.length-30));}
  if(!result.ok){console.error('\n[ERRO] EXE bloqueado: copie as artes e sons originais para a pasta do projeto antes de compilar.');process.exit(1)}
  console.log('[OK] Preflight de desktop: recursos obrigatorios localizados.');
}
module.exports={inventory};
