'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const css=fs.readFileSync(path.join(dir,'style.css'),'utf8');
const engine=fs.readFileSync(path.join(dir,'engine.js'),'utf8');
const options=fs.readFileSync(path.join(dir,'opcoes_jogo.js'),'utf8');
// Estrutura visual: botão utilizável por mouse e teclado e estado acessível.
assert.match(html,/<button\b[^>]*id="battle-log-toggle"[^>]*aria-expanded="true"/);
assert.match(html,/<\/button>\s*<div class="log-header">/);
assert.match(css,/\.log-toggle-tab:focus-visible/);
assert.match(engine,/toggle\.setAttribute\('aria-expanded'/);
assert.match(html,/MULTIPLAYER ONLINE \(MARMOREAL \/ SARPEDON\)/);
console.log('OK Painel de histórico: semântica e foco por teclado');

// Executa a função real do motor Local com dublês mínimos das animações,
// isolando a regra crucial da ordem dano -> vitória -> recompensa.
const begin=engine.indexOf('function executeRestlessSpiritsOnNode(');
const end=engine.indexOf('\n// ==========================================',begin);
assert(begin>0&&end>begin);
const source=engine.slice(begin,end);
function scenario(health,hero){
 const target={hp:health,maxHp:8,pos:4,name:hero?'Herói':'Ajudante'};
 const owner={name:'Merlin',hp:8};let draws=0,winnerChecks=0,updates=0,scheduled=0,kills=0;
 const sandbox={activePlayer:1,actionsLeft:1,currentGameMode:'multi',interactionState:'EFFECT',
  getAllMyFighters:()=>[{obj:target,isHero:hero}],
  calcDistance:(a,b)=>a===b?0:20,
  killSidekick:()=>{kills++},spawnFloatingText:()=>{},triggerCellAnimation:()=>{},playSoundEffect:()=>{},
  addBattleLog:()=>{},drawCard:()=>{draws++},updateArenaUI:()=>{updates++},
  checkGameWinner:()=>{winnerChecks++;return hero&&target.hp===0},
  checkHandLimitBeforeEndTurn:()=>{},aiPresentationDelay:()=>2000,
  runAiTurn:()=>{},setTimeout:()=>{scheduled++},
 };
 vm.createContext(sandbox);vm.runInContext(source,sandbox,{timeout:1000});
 sandbox.executeRestlessSpiritsOnNode(owner,4,5);
 return {target,draws,winnerChecks,updates,scheduled,kills,interactionState:sandbox.interactionState};
}
let r=scenario(2,true);
assert.equal(r.target.hp,0);assert.equal(r.draws,0,'não comprar após vitória');assert.equal(r.winnerChecks,1);assert.equal(r.interactionState,'IDLE');
console.log('OK Restless Spirits: herói eliminado encerra antes da compra');
r=scenario(2,false);assert.equal(r.target.hp,0);assert.equal(r.draws,1);assert.equal(r.kills,1);
console.log('OK Restless Spirits: ajudante eliminado concede compra');
r=scenario(5,true);assert.equal(r.target.hp,3);assert.equal(r.draws,0);
console.log('OK Restless Spirits: dano sem eliminação preservado');
// Verifica a configuração realmente aplicada ao bot visual (não confundir com
// o tempo de cálculo de lógica do bot de teste do servidor).
const store=new Map(),elements=new Map();
for(const id of ['cfg-ai-difficulty','cfg-bot-speed','cfg-ui-sounds','cfg-combat-sounds']){
 elements.set(id,{value:'normal',checked:true,addEventListener:(name,cb)=>{elements.get(id).handler=cb}});
}
const c={localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},document:{readyState:'complete',getElementById:id=>elements.get(id)||null},window:{}};
vm.createContext(c);vm.runInContext(options,c,{timeout:1000});
assert.equal(c.window.BRMatchedOptions.getBotSpeed(),'normal');
assert.equal(c.window.BRMatchedOptions.botDelay('action'),2000);assert.equal(c.window.BRMatchedOptions.botDelay('move'),1400);
for(const [name,action,move] of [['slow',3000,2100],['fast',1000,700],['normal',2000,1400]]){
 elements.get('cfg-bot-speed').value=name;elements.get('cfg-bot-speed').handler();
 assert.equal(c.window.BRMatchedOptions.botDelay('action'),action);
 assert.equal(c.window.BRMatchedOptions.botDelay('move'),move);
}
assert.match(engine,/setTimeout\(runAiTurn, aiPresentationDelay\('action'\)\)/);
assert.match(engine,/performAiManeuvers\(moversIndex \+ 1, myFighters, enemyFighters\), aiPresentationDelay\('move'\)/);
console.log('OK Ritmos do bot gráfico: lento, normal e rápido; temporizadores ligados ao motor');
