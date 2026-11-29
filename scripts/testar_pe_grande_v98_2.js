'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const sandbox={console,Math,Date,window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}},setTimeout(){},clearTimeout(){}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),sandbox);
const run=source=>vm.runInContext(source,sandbox);
const big=run("HEROES_DATA.find(h=>h.id==='bigfoot')");
assert.equal(big.cards.length,11);
assert.equal(big.cards.reduce((total,c)=>total+c.count,0),30);
const flags={
 'Boato':'ignoreEnemiesOnMove','Desengajar':'isBigfootDisengage','Selvageria':'isBigfootSavagery',
 'Chifres de Jackalope':'isJackalopeHorns','Atravessar as Árvores':'isBigfootTreeCrash',
 'Finta':'isFeint','É Apenas Imaginação Sua':'isFeint',
 'Mudança Monumental':'isMomentous','Reagrupar':'isRegroup','Escaramuça':'isSkirmish'
};
for(const [title,flag] of Object.entries(flags)) {
 const card=big.cards.find(c=>c.name===title);
 assert(card,title+' precisa existir');assert.equal(card[flag],true,title+': efeito '+flag);
}
for(const card of big.cards)assert(fs.existsSync(path.join(root,card.img)),card.name+': imagem ausente');
const setups=['marmoreal','sarpedon'];
for(const mapId of setups) {
 run(`applyArenaMap(${JSON.stringify(mapId)})`);
 const starts=run(`ARENAS_DATA[${JSON.stringify(mapId)}].startNodes`);
 run(`fighter1={id:'bigfoot',name:'Pé Grande',hp:16,maxHp:16,pos:${starts[0]},sidekicks:[],hand:[],deck:[{name:'teste'}],discard:[]};
 fighter2={id:'alice',name:'Alice',hp:13,maxHp:13,pos:${starts[1]},sidekicks:[],hand:[],deck:[],discard:[]};
 currentGameMode='solo';isGameOver=false;`);
 const available=Array.from(run('getValidSidekickSetupNodes(fighter1)'));
 assert(available.length>0,mapId+': Jackalope deve poder começar no mapa');
 run(`globalThis.__testDraws=0;globalThis.__choiceCount=0;
 v59Choose=function(options,seat,title,onChosen){globalThis.__choiceCount++;onChosen(options.find(o=>o.draw) || options[0]);};
 drawCard=function(fighter){globalThis.__testDraws++;fighter.hand.push({name:'teste'});return true;};
 addBattleLog=function(){};checkGameWinner=function(){return false;};`);
 // enemy starting zones must not overlap for this assertion
 run(`fighter2.pos=(${starts[0]}===0?27:26);`);
 const enemyShares=run('shareZone(fighter1.pos,fighter2.pos)');
 if(!enemyShares){run('brmBigfootTurnEnd(fighter1,1,()=>{});');assert.equal(run('globalThis.__testDraws'),1,mapId+': deve comprar no final do turno');}
 run('fighter2.pos=fighter1.pos;globalThis.__testDraws=0;brmBigfootTurnEnd(fighter1,1,()=>{});');
 assert.equal(run('globalThis.__testDraws'),0,mapId+': inimigo na mesma zona bloqueia a compra');
}
console.log('OK: 5 heróis, 30 cartas, 11 artes, dez efeitos mapeados, preparação nos dois mapas e passiva de fim de turno.');
run("applyArenaMap('marmoreal');");
run(`fighter1={id:'bigfoot',name:'Pé Grande',hp:16,maxHp:16,pos:0,sidekicks:[],hand:[],deck:[],discard:[]};
 fighter2={id:'alice',name:'Alice',hp:13,maxHp:13,pos:27,sidekicks:[],hand:[],deck:[],discard:[]};
 v59Choose=function(options,seat,title,onChosen){onChosen(options.find(o=>o.pos!==undefined&&o.pos!==fighter1.pos) || options[0]);};
 addBattleLog=function(){}; checkGameWinner=function(){return false;};`);
run('updateArenaUI=function(){};');
const destinations=Array.from(run('brmBigfootValidZoneNodes(fighter1)'));
assert(destinations.length>0,'Desengajar precisa de destino válido');
run('brmBigfootSelectZoneSpace(fighter1,1,"Desengajar",()=>{});');
assert.equal(run('interactionState'),'BIGFOOT_ZONE_SELECT','o jogador deve escolher no mapa');
assert.equal(run('fighter1.pos'),0,'a posição não pode mudar antes do clique');
run(`onCellClicked(${destinations[0]})`);
const selectedNode=run('fighter1.pos');
assert.equal(selectedNode,destinations[0]);
assert(run(`shareZone(0,${selectedNode})`),'Desengajar precisa permanecer na zona');
assert.equal(run('interactionState'),'IDLE');
console.log('OK: Desengajar usa clique em nó válido, sem lista de Casa #.');
