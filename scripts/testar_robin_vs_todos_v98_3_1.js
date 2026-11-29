'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8');
let tests=0; const results=[];
for(const arena of ['marmoreal','sarpedon']) for(const opponent of ['arthur','medusa','alice','sinbad','bigfoot']) {
 const sandbox={console,Date,Math:Object.create(Math),setTimeout(){},clearTimeout(){},window:{addEventListener(){},BRMatchedOptions:{getDifficulty(){return 'hard';}}},document:{addEventListener(){},getElementById(id){return id==='arena-screen'?{classList:{contains(){return true}},querySelector(){return null},style:{}}:null}},localStorage:{getItem(){return null}}};
 sandbox.Math.random=()=>0.99;vm.createContext(sandbox);vm.runInContext(src,sandbox);const run=t=>vm.runInContext(t,sandbox);
 run(`applyArenaMap('${arena}');`);
 const start1=run(`ARENAS_DATA['${arena}'].startNodes[0]`),start2=run(`ARENAS_DATA['${arena}'].startNodes[1]`);
 run(`const r=HEROES_DATA.find(h=>h.id==='robinhood');const o=HEROES_DATA.find(h=>h.id==='${opponent}');
 fighter1={...o,name:o.name,maxHp:o.hp,pos:${start1},sidekicks:[],hand:[],deck:[{}],discard:[]};
 fighter2={...r,name:r.name,maxHp:r.hp,pos:${start2},sidekicks:[],hand:[],deck:[{}],discard:[]};
 fighter2.sidekicks=Array.from({length:4},(_,i)=>({name:'Fora da Lei '+(i+1),hp:1,pos:-1,range:1}));
 fighter1.owner=fighter1;fighter2.owner=fighter2;currentGameMode='solo';activePlayer=2;actionsLeft=2;interactionState='IDLE';isGameOver=false;
 globalThis.__played=[];globalThis.__attacks=[];addBattleLog=function(){};performAiManeuvers=function(){};drawCard=function(){return true;};checkGameWinner=function(){return false;};
 aiPresentationDelay=function(){return 0;};playCardAction=function(i){globalThis.__played.push(fighter2.hand[i].originalName);};
 processCombatLogic=function(){globalThis.__attacks.push({card:fighter2.hand[tempAttackCardIdx].originalName,attacker:tempAttacker.isHero?'Robin Hood':'Fora da Lei',target:tempTarget.obj.name});};`);
 // Robin Hood deve selecionar um ataque à distância da própria zona.
 const distant=run(`BOARD_NODES.find(n=>n.id!==fighter2.pos && calcDistance(n.id,fighter2.pos)>1 && shareZone(n.id,fighter2.pos))?.id`);
 assert.notEqual(distant,undefined,`${arena}: zona sem alvo para teste`);
 run(`fighter1.pos=${distant};fighter2.hand=[{...r.cards.find(c=>c.originalName==='A Hunter\\'s Eye')}];runAiTurn();`);
 assert.equal(run('globalThis.__attacks.length'),1,`${opponent}/${arena}: Robin Hood não atacou à distância`);tests++;
 // Carta exclusiva dos ajudantes deve ser jogada por Fora da Lei, não por Robin.
 const adjacent=run(`BOARD_NODES.find(n=>n.id!==fighter1.pos && calcDistance(n.id,fighter1.pos)===1 && n.id!==fighter2.pos)?.id`);
 assert.notEqual(adjacent,undefined);
 run(`globalThis.__attacks=[];fighter2.sidekicks[0].pos=${adjacent};fighter2.hand=[{...r.cards.find(c=>c.originalName==='Highway Robbery')}];runAiTurn();`);
 assert.equal(run('globalThis.__attacks.length'),1,`${opponent}/${arena}: ajudante não atacou`);
 assert.equal(run('globalThis.__attacks[0].attacker'),'Fora da Lei');tests++;
 // Sem ajudantes vivos, Highway Robbery nunca pode ser jogada pelo herói.
 run(`globalThis.__attacks=[];fighter2.sidekicks.forEach(s=>{s.hp=0;s.pos=-1});fighter2.hand=[{...r.cards.find(c=>c.originalName==='Highway Robbery')}];runAiTurn();`);
 assert.equal(run('globalThis.__attacks.length'),0,`${opponent}/${arena}: carta de ajudante usada sem ajudante`);tests++;
 // Esquema Roubar dos Ricos precisa ser reconhecido pela IA.
 run(`globalThis.__played=[];fighter2.hand=[{...r.cards.find(c=>c.originalName==='Steal From the Rich')}];fighter2.deck=[{name:'Carta 1'},{name:'Carta 2'}];runAiTurn();`);
 assert.equal(run('globalThis.__played[0]'),'Steal From the Rich',`${opponent}/${arena}: IA ignorou Roubar dos Ricos`);tests++;
 // Integridade das 30 cartas e quatro ajudantes em cada duelo.
 assert.equal(run('r.cards.reduce((n,c)=>n+c.count,0)'),30);assert.equal(run('fighter2.sidekicks.length'),4);tests+=2;
 results.push(`${arena.padEnd(10)} Robin Hood x ${opponent.padEnd(7)}: 6/6`);
}
console.log(results.join('\n'));console.log(`OK ${tests} verificações de jogadas da IA e regras de Robin Hood em 10 cenários (5 adversários x 2 mapas).`);
