"use strict";
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const pkg=require('../package.json');
const required=['index.html','online.html','engine.js','dados.js','style.css','partidas.js','server/index.js','server/match.js','electron/main.cjs'];
let failures=[];
console.log(`BRMATCHED ${pkg.version} — DIAGNOSTICO DE INSTALACAO`);
console.log('Pasta:',root,'| Node:',process.version);
for(const file of required){const exists=fs.existsSync(path.join(root,file)); console.log(`${exists?'OK':'FALTA'} | ${file}`);if(!exists)failures.push(file);}
const {inventory}=require('./verificar_desktop_v96');
let assets;
try{assets=inventory();console.log(`Artes: ${assets.availableAssets}/${assets.totalUniqueAssets}. Pastas ausentes: ${assets.absentDirectories.join(', ')||'nenhuma'}.`);
if(assets.missingAssets.length)console.log('Primeiros recursos a copiar da instalacao original:',assets.missingAssets.slice(0,10).join(' | '));}
catch(e){failures.push('inventario de artes: '+e.message);}
const audioNames={BGM:['menu_theme','menuseleção_theme','marmoreal_theme','sarpedon_theme','victory_theme','defeat_theme','suspense','damage_theme'],SFX:['moving_song','alice_atack','reiarthur_atack','sinbad_atack','medusa_atack','merlin_atack','confirm','error','click','discard','card_flip','card_draw','teleport','healing','block','sword_hit']};
let audioCount=0;
for(const [folder,names] of Object.entries(audioNames))for(const name of names){if(fs.existsSync(path.join(root,'SONS',folder,name+'.mp3')))audioCount++;}
console.log(`Audios: ${audioCount}/24 MP3.`);
console.log('Verificando sintaxe dos arquivos JavaScript principais...');
for (const file of ['engine.js','dados.js','partidas.js','server/index.js','server/match.js','online_v96_3.js']) {
 const r=spawnSync(process.execPath,['--check',path.join(root,file)],{encoding:'utf8',timeout:15000});
 if(r.status!==0){failures.push('sintaxe '+file);console.log('ERRO '+file+' '+(r.stderr||''));}
}
console.log('Resultado do diagnostico:',failures.length?'FALHA NOS ARQUIVOS BASICOS':'CODIGO BASICO OK');
console.log('ATENCAO: para gerar o executavel completo, todas as artes e todos os sons devem estar na pasta do projeto.');
console.log('ATENCAO: testes de rede entre dois computadores e de interface grafica exigem verificacao manual no Windows.');
if(failures.length)process.exitCode=1;
