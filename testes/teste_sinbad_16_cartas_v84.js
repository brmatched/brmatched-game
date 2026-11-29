'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const data=fs.readFileSync(path.join(root,'dados.js'),'utf8');
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
const server=require('../server/match');
const local={};vm.runInNewContext(data+'\nthis.H=HEROES_DATA;',local,{timeout:1000});
const sinbad=local.H.find(h=>h.id==='sinbad');
assert.equal(sinbad.cards.length,16);assert.equal(sinbad.cards.reduce((n,c)=>n+c.count,0),30);
const byName=Object.fromEntries(sinbad.cards.map(c=>[c.name,c]));
function check(name,fields){const c=byName[name];assert.ok(c,name);for(const [key,val] of Object.entries(fields))assert.equal(c[key],val,`${name}: ${key}`);assert.equal(server.plain(c),true,`${name}: Online aceita carta`);}
check('Riches Beyond Compare',{type:'ESQUEMA',who:'HERO',count:2,draw:3});
check('Voyage to the City of the Man-Eating Apes',{type:'ATAQUE',who:'HERO',isVoyage:true,damageOpposingFighter:2});
check('Voyage to the City of the King of Serendib',{type:'ATAQUE',who:'HERO',isVoyage:true,draw:1});
check('Voyage to the Valley of the Giant Snakes',{type:'ATAQUE',who:'HERO',isVoyage:true,inspectHand:true});
check('Voyage to the Creature With Eyes Like Coals of Fire',{type:'ATAQUE',who:'HERO',isVoyage:true,randomDiscardOpponent:1});
check('Voyage to the Cannibals With the Root of Madness',{type:'ATAQUE',who:'HERO',isVoyage:true,pushSelf:2});
check('Voyage to the Island That Was a Whale',{type:'ATAQUE',who:'HERO',isVoyage:true,heal:2});
check('Voyage Home',{type:'ATAQUE',who:'HERO',isVoyage:true});
check('Exploit',{type:'VERSATIL',who:'ANY',draw:1});
check('Toil and Danger',{type:'VERSATIL',who:'HERO',pushSelf:3});
check('By Fortune and Fate',{type:'ATAQUE',who:'SIDEKICK',draw:2});
check('Commanding Impact',{type:'ATAQUE',who:'ANY',draw:1});
check('Leap Away',{type:'VERSATIL',who:'ANY',pushOther:4,isLeapAwaySinbad:true});
check('Momentous Shift',{type:'VERSATIL',who:'ANY',isMomentous:true});
check('Feint',{type:'VERSATIL',who:'ANY',isFeint:true});
check('Regroup',{type:'VERSATIL',who:'ANY',isRegroup:true});
const nodes=new Map();function element(id){if(!nodes.has(id))nodes.set(id,{style:{},classList:{add(){},remove(){}},appendChild(){},replaceChildren(){}});return nodes.get(id);}
const world={console,Math,Date,setTimeout:()=>1,clearTimeout:()=>{},window:{addEventListener(){},BRMatchedFX:{draw(){}}},document:{getElementById:element,createElement(){return {style:{},classList:{add(){},remove(){}}}}},localStorage:{getItem(){return null}}};
vm.createContext(world);vm.runInContext(data,world);vm.runInContext(engine,world);
const card=structuredClone(byName['Riches Beyond Compare']);
let messages=[];
world.record=(msg)=>messages.push(msg);
vm.runInContext(`
localHandLocked=()=>false; hideCardPreview=()=>{}; playSoundEffect=()=>{}; addBattleLog=(msg)=>record(msg);
setBannerLog=(msg)=>record(msg); updateArenaUI=()=>{}; checkGameWinner=()=>false;
checkHandLimitBeforeEndTurn=()=>{}; currentGameMode='multi'; activePlayer=1; actionsLeft=2;
interactionState='IDLE'; isGameOver=false; fighter1={id:'sinbad',name:'Sinbad',hp:15,maxHp:15,pos:1,hand:[],discard:[],deck:[]};
fighter2={id:'arthur',name:'Arthur',hp:18,maxHp:18,pos:2,hand:[],discard:[],deck:[]};
`,world);
world.card=card;
for(const deckSize of [25,2]){
 messages=[];
 vm.runInContext(`fighter1.hand=[card,{name:'A'},{name:'B'},{name:'C'},{name:'D'}];fighter1.deck=Array.from({length:${deckSize}},(_,i)=>({name:'Compra '+i}));fighter1.discard=[];actionsLeft=2;`,world);
 // in exhaustion test, simulate normal exhaustion via engine; avoid UI dependencies for the specific case
 if(deckSize===2)vm.runInContext('applyExhaustion=()=>false',world);
 vm.runInContext('playCardAction(0)',world,{timeout:1000});
 const expected=deckSize>=3?7:6;
 assert.equal(vm.runInContext("fighter1.hand.length",world),expected,`mão após comprar ${Math.min(deckSize,3)}`);
 assert.equal(vm.runInContext("fighter1.discard.filter(c=>c.name==='Riches Beyond Compare').length",world),1);
 assert.ok(messages.some(x=>x.includes(`${Math.min(deckSize,3)} carta(s) comprada(s) de 3`)));
}
// Servidor: um esquema gasta 1 da mão e compra 3 do baralho.
const match=server.makeMatch({hero:'sinbad'},{hero:'arthur'});const p=match.players[0];
const riches= p.hand.find(c=>c.name==='Riches Beyond Compare')||p.deck.find(c=>c.name==='Riches Beyond Compare');
assert.ok(riches);p.hand=p.hand.filter(c=>c.uid!==riches.uid);p.deck=p.deck.filter(c=>c.uid!==riches.uid);p.hand.push(riches);
match.phase='PLAY';match.turn=1;match.actions=2;
// units have valid hero after setup simplification
const beforeHand=p.hand.length, beforeDeck=p.deck.length;
server.command(match,1,'SCHEME',{unitId:'hero',cardId:riches.uid});
assert.equal(p.hand.length,beforeHand+2);assert.equal(p.deck.length,beforeDeck-3);
assert.equal(p.discard.filter(c=>c.uid===riches.uid).length,1);
console.log('OK: 16 cartas de Sinbad revisadas; esquema compra 3 (mão +2), inclusive compra parcial; servidor consistente.');
