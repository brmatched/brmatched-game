'use strict';
const fs=require('fs'), vm=require('vm'),path=require('path'),assert=require('assert');
const root=path.resolve(__dirname,'..');
const get=f=>fs.readFileSync(path.join(root,f),'utf8');
const html=get('index.html'),engine=get('engine.js');
let n=0; const ok=(v,msg)=>{assert(v,msg);n++;};
for(const id of ['btn-start-tutorial','brm-tutorial','brm-tutorial-next','cfg-ai-difficulty','cfg-ui-sounds','cfg-combat-sounds'])ok(html.includes(`id="${id}"`),`Falta ${id}`);
for(const src of ['opcoes_jogo.js','tutorial.js','online_proto.js'])ok(html.includes(`src="${src}"`),`Falta ${src}`);
// Protocol must not expose hand or deck identities in public summaries.
const onlineCtx={window:{}};vm.runInNewContext(get('online_proto.js'),onlineCtx);
const proto=onlineCtx.window.BRMatchedOnlineProtocol;
ok(proto.enabled===false,'Online habilitado indevidamente');
ok(proto.validEnvelope({version:1,type:'PUBLIC_STATE',matchId:'room',sequence:3}), 'Envelope valido recusado');
ok(!proto.validEnvelope({version:1,type:'PRIVATE_HAND',matchId:'room',sequence:-1}), 'Sequencia invalida aceita');
const player={id:'alice',name:'Alice',hp:12,pos:3,hand:[{name:'SECRETO1'}],deck:[{name:'SECRETO2'}],discard:[],sidekicks:[]};
const summary=proto.publicSummary(player);
ok(summary.handCount===1&&summary.deckCount===1,'Contagem publica');
ok(!JSON.stringify(summary).includes('SECRETO'),'Vazamento de segredo');
ok(!('hand' in summary)&&!('deck' in summary),'Estrutura secreta exposta');
ok(proto.createAction('sala',1,'ATTACK',{from:1}).type==='ACTION_REQUEST','Acao');
let invalid=false;try{proto.createAction('sala',1,'CHEAT',{hand:[1]})}catch(_){invalid=true}ok(invalid,'Acao desconhecida');
// Options controlled entirely by localStorage, without changing game data.
const store=new Map(),nodes=new Map();
for(const id of ['cfg-ai-difficulty','cfg-ui-sounds','cfg-combat-sounds']){
 nodes.set(id,{value:'normal',checked:true,events:{},addEventListener(n,fn){this.events[n]=fn}});
}
const optsCtx={window:{},document:{readyState:'complete',getElementById:id=>nodes.get(id)||null},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},Audio:function(){}};
vm.runInNewContext(get('opcoes_jogo.js'),optsCtx);
const opts=optsCtx.window.BRMatchedOptions;
ok(opts.getDifficulty()==='normal','Default dificuldade');
for(const level of ['easy','normal','hard']){
 nodes.get('cfg-ai-difficulty').value=level;nodes.get('cfg-ai-difficulty').events.change();
 ok(opts.getDifficulty()===level,`Dificuldade ${level}`);
}
ok(JSON.parse(store.get('brmatched_gameplay_v1')).difficulty==='hard','Preferencia persistida');
nodes.get('cfg-ui-sounds').checked=false;nodes.get('cfg-ui-sounds').events.change();
ok(!opts.allowedSound('confirm.mp3'),'Sons interface');
ok(opts.allowedSound('sword_hit.mp3'),'Sons combate');
nodes.get('cfg-combat-sounds').checked=false;nodes.get('cfg-combat-sounds').events.change();
ok(!opts.allowedSound('sword_hit.mp3'),'Sons combate desativados');
ok(engine.includes("const aiDifficulty = window.BRMatchedOptions?.getDifficulty() || 'normal'"),'IA nao consulta nivel');
ok(engine.includes('window.BRMatchedOptions.allowedSound(soundFilename)'),'SFX nao respeita preferência');
// Tutorial: steps do not call combat actions.
const tut=get('tutorial.js');
ok(tut.includes('PASSO ${index+1} DE ${steps.length}'),'Contador de tutorial');
ok(!/\b(?:actionManeuver|launchBattle|playCardAction|switchTurn|runAiTurn)\s*\(/.test(tut),'Tutorial modifica estado');
const css=get('style.css');ok(css.includes('@media (max-width:850px)'),'Responsividade');
console.log(`${n} verificações V44-V48 aprovadas.`);
