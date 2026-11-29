'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const ctx={console:{info(){},warn(){},log(){},error(){}},window:{addEventListener(){}},document:{addEventListener(){},getElementById(){return null}},localStorage:{getItem(){return null}},setTimeout(){},clearTimeout(){}};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),ctx);
const run=s=>vm.runInContext(s,ctx);
let count=0;
for(const id of ['marmoreal','sarpedon']){
 run(`applyArenaMap('${id}');currentGameMode='solo';isGameOver=false;`);
 const cells=Array.from(run('BOARD_NODES.map(n=>({id:n.id,zones:n.zones}))'));
 const a=cells.find(n=>n.zones.length>1);
 const b=cells.find(n=>n.id!==a.id&&n.zones.some(z=>a.zones.includes(z)));
 const c=cells.find(n=>!n.zones.some(z=>a.zones.includes(z)));
 assert(a&&b&&c,`${id} precisa de casas para teste`);
 run(`fighter1={id:'bigfoot',name:'Pé Grande',hp:16,pos:${a.id},sidekicks:[],deck:[1,2,3],hand:[]};
 fighter2={id:'robinhood',name:'Robin Hood',hp:13,pos:${b.id},sidekicks:[],deck:[],hand:[]};
 globalThis.draws=0;globalThis.prompted=0;globalThis.savedCb=null;
 drawCard=function(){globalThis.draws++};
 v59Choose=function(options,controller,title,cb){globalThis.prompted++;globalThis.savedCb=cb;};`);
 // Adversário na mesma zona: nem abrir escolha de compra.
 run('brmBigfootTurnEnd(fighter1,1,()=>{});');
 assert.equal(run('draws'),0);assert.equal(run('prompted'),0);count++;
 // Ajudante adversário na mesma zona também bloqueia.
 run(`fighter2.pos=${c.id};fighter2.sidekicks=[{name:'Fora da Lei',hp:1,pos:${b.id}}];`);
 run('brmBigfootTurnEnd(fighter1,1,()=>{});');
 assert.equal(run('draws'),0);assert.equal(run('prompted'),0);count++;
 // Sem adversários na zona: compra opcional permitida.
 run('fighter2.sidekicks=[];brmBigfootTurnEnd(fighter1,1,()=>{});');
 assert.equal(run('prompted'),1);
 run('savedCb({draw:true});');assert.equal(run('draws'),1);count++;
 // Se um inimigo entrar na zona durante a janela, cancelar a compra.
 run('brmBigfootTurnEnd(fighter1,1,()=>{});');
 run(`fighter2.pos=${b.id};savedCb({draw:true});`);
 assert.equal(run('draws'),1);count++;
}
console.log(`OK: ${count} cenários da passiva (2 mapas, herói, ajudante, compra legítima e mudança de zona).`);
