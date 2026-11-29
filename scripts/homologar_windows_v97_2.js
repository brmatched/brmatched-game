
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const soundNames={
 BGM:['menu_theme','menuseleção_theme','marmoreal_theme','sarpedon_theme','victory_theme','defeat_theme','suspense','damage_theme'],
 SFX:['moving_song','alice_atack','reiarthur_atack','sinbad_atack','medusa_atack','merlin_atack','confirm','error','click','discard','card_flip','card_draw','teleport','healing','block','sword_hit']
};
let status=0;
function log(s){process.stdout.write(s+'\n');}
log('BRMATCHED V97.2 — DIAGNÓSTICO DO COMPUTADOR');
log('Pasta do jogo: '+root);
log('Node: '+process.version);
const core=['index.html','engine.js','dados.js','efeitos.js','style.css','online.html','server/match.js'];
for(const f of core){const ok=fs.existsSync(path.join(root,f));log(`${ok?'OK':'FALTA'} | ${f}`);if(!ok)status=1;}
let missingAudio=[];
for(const [folder,files] of Object.entries(soundNames))for(const name of files){
 const rel=path.join('SONS',folder,name+'.mp3');const exists=fs.existsSync(path.join(root,rel));
 if(!exists)missingAudio.push(rel);
 log(`${exists?'OK':'AVISO'} | ${rel}`);
}
log(`Áudio: ${24-missingAudio.length}/24 arquivos encontrados.`);
if(missingAudio.length)log('Áudio incompleto não impede o teste de lógica, mas precisa ser corrigido antes da homologação visual.');
for(const test of ['testes/teste_v97_2_partidas_completas_duas_arenas.js','testes/teste_v87_online_partida_completa.js','testes/teste_v88_sarpedon_online.js']){
 log('EXECUTANDO '+test);
 const result=spawnSync(process.execPath,[path.join(root,test)],{cwd:root,encoding:'utf8',timeout:120000,env:{...process.env,BOT_GAMES_PER_PAIR:'1',BRMATCHED_DATA_FILE:path.join(require('node:os').tmpdir(),'brm-v972-'+process.pid+'.json')}});
 if(result.stdout)log(result.stdout.trim());if(result.stderr)log(result.stderr.trim());
 log(`${result.status===0?'APROVADO':'FALHOU'} | ${test}`);if(result.status!==0)status=1;
}
log('RESULTADO '+(status===0?'TESTES AUTOMATIZADOS APROVADOS':'HÁ TESTES COM FALHAS'));
log('OBS: isso não substitui testes com mouse, áudio e artes no navegador nem rede entre computadores.');
process.exitCode=status;
