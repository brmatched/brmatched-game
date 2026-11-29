'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const pkg = require('../package.json');
const requiredCode = [
  'index.html','style.css','engine.js','dados.js','graficos.js','partidas.js',
  'efeitos.js','desfecho.js','render_v64.js','electron/main.cjs'
];
const missingCode = requiredCode.filter(f=>!fs.existsSync(path.join(root,f)));
const source=fs.readFileSync(path.join(root,'dados.js'),'utf8');
const ctx={};
vm.runInNewContext(source+'\nthis.refs={HEROES_DATA, ARENAS_DATA}',ctx,{timeout:3000});
const expected = new Set();
for(const hero of ctx.refs.HEROES_DATA){
  if(!hero.cards?.length)throw new Error('Baralho vazio: '+hero.id);
  for(const card of hero.cards)if(card.img)expected.add(card.img);
}
for(const arena of Object.values(ctx.refs.ARENAS_DATA))if(arena.image)expected.add(arena.image);
const portraitAssets = ['HABILIDADES/medusa_habilidade.png','HABILIDADES/arthur_habilidade.png','HABILIDADES/alice_habilidade.png','HABILIDADES/sinbad_habilidade.png',
  'LAYOUT/ICONES DOS HEROIS/medusa.png','LAYOUT/ICONES DOS HEROIS/arthur.png','LAYOUT/ICONES DOS HEROIS/alice.png','LAYOUT/ICONES DOS HEROIS/sinbad.png',
  'LAYOUT/ICONES DOS HEROIS/harpias.png','LAYOUT/ICONES DOS HEROIS/merlin.png','LAYOUT/ICONES DOS HEROIS/jaguadarte.png','LAYOUT/ICONES DOS HEROIS/marujo.png'];
for(const p of portraitAssets)expected.add(p);
const missingArt=[...expected].filter(p=>!fs.existsSync(path.join(root,p)));
// A Beta leva uma cópia própria de Sarpedon, independente da importação de artes.
const betaSarpedon = path.join(root, 'MAPAS_BETA', 'SARPEDON.png');
let betaMapOK = false;
try {
  const png = fs.readFileSync(betaSarpedon);
  betaMapOK = png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
    png.readUInt32BE(16) >= 900 && png.readUInt32BE(20) >= 520;
} catch (_) {}
const missingDirs=['BARALHOS','HABILIDADES','LAYOUT','SONS'].filter(p=>!fs.existsSync(path.join(root,p)));
// Catalogo de 23 MP3 usados na versão anterior. Arquivos podem existir com outros nomes,
// mas não podem ficar ausentes na pasta de distribuição.
const sounds={BGM:['menu_theme','menuseleção_theme','marmoreal_theme','sarpedon_theme','victory_theme','defeat_theme','damage_theme'],
  SFX:['moving_song','alice_atack','reiarthur_atack','sinbad_atack','medusa_atack','merlin_atack','confirm','error','click','discard','card_flip','card_draw','teleport','healing','block','sword_hit']};
const expectedAudio=Object.entries(sounds).flatMap(([folder,names])=>names.map(name=>`SONS/${folder}/${name}.mp3`));
const missingAudio=expectedAudio.filter(p=>!fs.existsSync(path.join(root,p)));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const hasOnlineButton=/onclick\s*=\s*["'][^"']*online\.html/i.test(html)||/MULTIPLAYER ONLINE \(/i.test(html);
const missingReferences = [...html.matchAll(/(?:src|href)="([^"#?]+\.(?:js|css))"/g)].map(x=>x[1]).filter(p=>!/^https?:\/\//.test(p)&&!fs.existsSync(path.join(root,p)));
console.log(`\nBRMATCHED ${pkg.version} — CHECAGEM DE INSTALADOR BETA OFFLINE`);
console.log('Arquivos do jogo: '+(missingCode.length?'FALTA '+missingCode.join(', '):'OK'));
console.log(`Artes cadastradas: ${expected.size-missingArt.length}/${expected.size}`);
console.log(`MP3 cadastrados: ${expectedAudio.length-missingAudio.length}/${expectedAudio.length}`);
console.log('Mapa Sarpedon embutido na Beta: '+(betaMapOK?'OK':'AUSENTE OU INVALIDO'));
console.log('Pastas ausentes: '+(missingDirs.join(', ')||'nenhuma'));
console.log('Scripts/estilos referenciados ausentes: '+(missingReferences.join(', ')||'nenhum'));
console.log('Atalho multiplayer no menu: '+(hasOnlineButton?'SIM — ERRO':'não'));
if(missingArt.length)console.error('Primeiras artes ausentes: '+missingArt.slice(0,12).join(' | '));
if(missingAudio.length)console.error('Primeiros sons ausentes: '+missingAudio.slice(0,8).join(' | '));
const failed=!betaMapOK||missingCode.length||missingArt.length||missingAudio.length||missingDirs.length||missingReferences.length||hasOnlineButton;
if(failed){console.error('\nIMPEDIDO: antes de compilar, copie os recursos originais para o projeto. Não distribua um jogo incompleto.');process.exitCode=1;}
else console.log('\nLIBERADO: recursos e arquivos obrigatórios encontrados. Faça o teste real no Windows antes de publicar.');
