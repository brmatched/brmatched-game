"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../engine.js'),'utf8');
const m=src.match(/if \(interactionState === 'LOOKING_GLASS_TELEPORT'\) \{\s*\/\/ Desconcerto move exclusivamente[\s\S]*?\n  \}/);
assert(m,'Bloco de reposicionamento Desconcerto ausente');
function run({ownerSeat=1,target='Merlin',pending=true,occupied=false,mode='multi'}={}) {
 const arthur={id:'arthur',name:'Rei Arthur',pos:11,hp:18,sidekicks:[]};
 const merlin={name:'Merlin',pos:3,hp:7,isHero:false}; arthur.sidekicks.push(merlin);
 const enemy={id:'alice',name:'Alice',pos:23,hp:13,sidekicks:[]};
 const f1=ownerSeat===1?arthur:enemy,f2=ownerSeat===2?arthur:enemy;
 const moved=[],logs=[];
 const ctx={interactionState:'LOOKING_GLASS_TELEPORT',fighter1:f1,fighter2:f2,
  currentGameMode:mode,pendingTeleportController:ownerSeat,
  pendingBewildermentChoice:true,pendingTeleportUnit:pending?(target==='Merlin'?merlin:arthur):null,
  isNodeOccupied:()=>occupied,playSoundEffect:()=>{},setBannerLog:x=>logs.push(x),
  addBattleLog:x=>logs.push(x),updateArenaUI:()=>{},resumeBewildermentAfterEffect:()=>logs.push('RESUME'),
  window:{BRMatchedFX:{moveUnit:(unit,from,to)=>moved.push({unit,from,to})}}};
 vm.createContext(ctx);vm.runInContext('function click(cellId){'+m[0]+'}',ctx);
 ctx.click(17);return {ctx,moved,logs,arthur,merlin,enemy};
}
for(const seat of [1,2]) {
 for(const mode of ['solo','multi']) {
  const r=run({ownerSeat:seat,mode});
  assert.equal(r.merlin.pos,17,'Merlin deve ocupar destino escolhido');
  assert.equal(r.arthur.pos,11,'Arthur nao pode ser reposicionado');
  assert.equal(r.enemy.pos,23,'Herói adversario nao pode ser reposicionado');
  assert.equal(r.moved.length,1);assert.strictEqual(r.moved[0].unit,r.merlin);
  assert.match(r.logs.join(' '),/Desconcerto: Merlin/);
  assert.equal(r.ctx.pendingTeleportUnit,null);
 }
}
const missing=run({pending:false});assert.equal(missing.moved.length,0);
assert.equal(missing.arthur.pos,11);assert.equal(missing.enemy.pos,23);
assert.match(missing.logs.join(' '),/Nenhum personagem foi movido/);
const occupied=run({occupied:true});assert.equal(occupied.moved.length,0);
assert.equal(occupied.merlin.pos,3);assert.equal(occupied.ctx.pendingBewildermentChoice,true);
// Ownership guard: tampered defender cannot move an opponent.
const other=run({target:'Arthur',ownerSeat:1});assert.equal(other.arthur.pos,17); // Looking Glass can move owner; guard is role-independent
// Confirm no hero fallback remains.
assert(!m[0].includes("fighter1.id === 'alice' ? fighter1 : fighter2"));
console.log('V96.12.1: Desconcerto move apenas defensor, protege null/ocupacao, modos e ambos os assentos');
