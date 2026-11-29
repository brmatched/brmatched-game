'use strict';
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert').strict;
const root=path.resolve(__dirname,'..');
const code=fs.readFileSync(path.join(root,'ia_aprendizado_v98_2_3.js'),'utf8');
const data={};
function load(){
  const scope={console,localStorage:{getItem:k=>data[k]||null,setItem:(k,v)=>{data[k]=v}},window:null};
  scope.window=scope;
  vm.createContext(scope);vm.runInContext(code,scope);return scope.BRMatchedLearning;
}
const api=load();let checks=0;
for(const hero of ['arthur','medusa','alice','sinbad','bigfoot']){
  assert.equal(api.bonus(hero,'attack','Finta','hard'),0);checks++;
  for(let i=0;i<16;i++)assert(api.observe(hero,'attack','Finta',hero==='bigfoot'?-1:1));
  checks+=16;
  assert(api.bonus(hero,'attack','Finta','hard')!==0);checks++;
}
const a=api.bonus('arthur','attack','Finta','hard');
const b=api.bonus('bigfoot','attack','Finta','hard');
assert(a>0&&b<0);checks++;
assert.equal(api.bonus('arthur','attack','Finta','easy'),0);checks++;
assert.equal(api.bonus('arthur','attack','new card','hard'),0);checks++;
assert(api.stats().arthur.decisions===16);checks++;
const again=load();
assert(again.bonus('arthur','attack','Finta','hard')>0);checks++;
assert(again.bonus('bigfoot','attack','Finta','hard')<0);checks++;
const ai={id:'alice',hp:10,sidekicks:[{hp:4}],hand:[{},{}]};
const enemy={hp:14,sidekicks:[{hp:1}]};
assert(again.start('alice','attack','Golpe',ai,enemy));enemy.hp=11;
assert(again.settle(ai,enemy));checks+=2;
assert.equal(again.stats().alice.decisions,17);checks++;
assert(again.reset('alice'));checks++;
assert.equal(again.stats().alice.decisions,0);checks++;
assert(again.stats().arthur.decisions>0);checks++;
assert(again.reset());checks++;
for(const h of again.ids){assert.equal(again.stats()[h].decisions,0);checks++;}
// Perfis são resistentes à corrupção do localStorage.
data.brmatched_ai_learning_v1='{garbled';assert(load().stats().bigfoot.decisions===0);checks++;
console.log(`OK: ${checks} verificações de aprendizado persistente, perfis independentes e limites.`);
