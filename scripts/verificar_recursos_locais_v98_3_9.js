/* Use: node scripts/verificar_recursos_locais_v98_3_9.js */
const fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
const catalog=require('vm');const txt=fs.readFileSync(path.join(root,'audio_catalogo_v96_12.js'),'utf8');
const context={window:{}};catalog.runInNewContext(txt,context);const c=context.window.BRMatchedAudioCatalog;
const dirsBgm=['SONS/BGM','SOM/BGM','SONS','SOM','AUDIO/BGM','AUDIO'];
const dirsSfx=['SONS/SFX','SOM/SFX','SONS','SOM','AUDIO/SFX','AUDIO'];
let missing=[];for(const [group,names,dirs] of [['BGM',Object.values(c.tracks),dirsBgm],['SFX',[...new Set(Object.values(c.sfx))],dirsSfx]]){
 for(const name of names){const hit=dirs.map(d=>path.join(root,d,name)).find(x=>fs.existsSync(x));
 if(hit)console.log('OK',group,name,path.relative(root,hit));else {console.log('FALTA',group,name);missing.push(group+': '+name);} }
}
const images=['HABILIDADES/robinhood_habilidade','LAYOUT/MARCADORES/robinhood_marcador','LAYOUT/VERSO DO BARALHO/verso_robinhood','LAYOUT/ICONES DOS HEROIS/robin_hood','LAYOUT/ICONES DOS HEROIS/fora_da_lei'];
for(const base of images){let hit=['.png','.webp','.jpg','.jpeg','.svg'].map(ext=>path.join(root,base+ext)).find(x=>fs.existsSync(x));if(hit)console.log('ARTE',base,path.relative(root,hit));else {console.log('FALTA ARTE',base);missing.push('ARTE: '+base);}}
console.log('\nPendências:',missing.length);process.exitCode=missing.length?1:0;
