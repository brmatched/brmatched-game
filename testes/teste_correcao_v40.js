'use strict';
const assert = require('assert');
const fs = require('fs'), vm = require('vm'), path=require('path');
const root=path.resolve(__dirname,'..');
const nodes={}; const classes=()=>({add(){},remove(){},contains(){return false;}});
const el=id=>nodes[id]??={style:{},classList:classes(),textContent:'',innerText:'',hidden:false,children:[],setAttribute(){},getAttribute(){return ''},appendChild(){},querySelector(){return null},querySelectorAll(){return []},replaceChildren(){}};
let timerId=0;const deferred=[];
const ctx={console,Math,Date,window:{addEventListener(){},BRMatchedFX:null},document:{getElementById:el,querySelector(){return null},querySelectorAll(){return []},addEventListener(){}},localStorage:{getItem(){return null},setItem(){}},setTimeout:(fn,delay)=>{deferred.push({fn,delay});return ++timerId;},clearTimeout(){},alert(){}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
const board=run('BOARD_NODES');
const eligible=run('getValidSidekickSetupNodes');
run('fighter1={name:"Medusa",id:"medusa",pos:0,hp:16,maxHp:16,sidekicks:[],hand:[],deck:[],discard:[]};fighter2={name:"Alice",id:"alice",pos:27,hp:13,maxHp:13,sidekicks:[],hand:[],deck:[],discard:[]};');
const valid=Array.from(run('getValidSidekickSetupNodes(fighter1)'));
for(const id of board.map(n=>n.id)){
 const expected=id!==0&&id!==27&&run(`isSameConnectedSetupArea(0,${id})`);
 assert.equal(valid.includes(id),expected,`Harpia na casa ${id+1}`);
}
console.log('OK: Harpias apenas em casas livres que compartilham a zona da Medusa');
assert.equal(run('aliceSizeCombatBonus({id:"alice",size:"BIG"},{isHero:true},"attack")'),2);
assert.equal(run('aliceSizeCombatBonus({id:"alice",size:"BIG"},{isHero:false},"attack")'),0);
assert.equal(run('aliceSizeCombatBonus({id:"alice",size:"SMALL"},{isHero:true},"defense")'),1);
assert.equal(run('aliceSizeCombatBonus({id:"alice",size:"SMALL"},{isHero:false},"defense")'),0);
console.log('OK: bônus Grande/Pequena somente para Alice, nunca para o Coelho');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=fs.readFileSync(path.join(root,'style.css'),'utf8');
assert(html.includes('hero-side-p1-hand-count')&&html.includes('hero-side-p2-hand-count'));
assert(html.includes('class="invisible-hitbox btn-play-again"')&&html.includes('class="invisible-hitbox btn-main-menu"'));
assert(css.includes('.game-over-image-box.game-over-has-art')&&css.includes('.game-over-visible-actions { display:none !important; }'));
console.log('OK: contadores de mãos públicas e áreas clicáveis na própria arte da tela final');
// Simula uma carta "DURANTE" e verifica que a revelação precede a pergunta.
run('activePlayer=1;currentGameMode="solo";interactionState="IDLE";fighter1.hand=[{name:"carta de reforço",boost:2}];fighter1.cardBack="verso.png";fighter2.cardBack="verso2.png";tempAttacker={obj:{name:"Medusa",pos:0},isHero:true};tempTarget={obj:{name:"Alice",pos:27},isHero:true};');
// Evitar lógica de áudio e de HUD na asserção de ordem.
run('playSoundEffect=()=>{};setBannerLog=()=>{};updateArenaUI=()=>{};');
const second=run('HEROES_DATA.find(h=>h.id==="medusa").cards.find(c=>c.name==="Second Shot")');
ctx.__card=second;
run('checkAttackBoostPhase(__card,null)');
assert.equal(run('interactionState'),'COMBAT_PRE_REVEAL');
assert.equal(el('combat-reveal-overlay').style.display,'flex');
assert(deferred.length>=2);
// Completa a pré-revelação e verifica que agora solicita o reforço.
for(let i=0;i<deferred.length;i++) if(deferred[i].delay===1650)deferred[i].fn();
assert.equal(run('interactionState'),'ATTACK_BOOST_SELECT');
console.log('OK: Second Shot revela cartas antes de pedir reforço (efeito DURANTE)');
console.log('5 conjuntos de verificações V40 aprovados.');
