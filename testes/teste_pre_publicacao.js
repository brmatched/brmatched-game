'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const base=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(base,'index.html'),'utf8');
const engine=fs.readFileSync(path.join(base,'engine.js'),'utf8');
const online=fs.readFileSync(path.join(base,'online_v69.js'),'utf8');
for(const id of ['v59-choice-modal','v59-choice-options','v59-choice-title']) {
 assert.match(html,new RegExp(`id="${id}"`),`Painel necessário ausente: ${id}`);
}
assert.match(html,/role="dialog"[^>]*aria-modal="true"/);
assert.match(online,/if\(el\.getAttribute\('src'\)===next\)return/);
// Executar a função real de escolha com um DOM mínimo e 2 alvos humanos.
const start=engine.indexOf('function v59Choose('),end=engine.indexOf('\nfunction v59ApplyDamage',start);
assert(start>0&&end>start);
const modal={classList:{add(k){this.active=true;},remove(k){this.active=false;}},style:{}};
const list={children:[],replaceChildren(){this.children=[];},appendChild(b){this.children.push(b);}};
const title={textContent:''};
const nodes={'v59-choice-modal':modal,'v59-choice-options':list,'v59-choice-title':title};
const context={
 currentGameMode:'solo',
 document:{getElementById(id){return nodes[id];},createElement(){return {className:'',type:'',textContent:'',onclick:null};}},
 ensureLocalPrivateEffectViewer(){return false;},releaseLocalPrivateEffectViewer(){},
};
vm.createContext(context);
vm.runInContext(engine.slice(start,end)+'\nthis.choose=v59Choose;',context);
let chosen=[];
context.choose([{label:'Alvo 1',score:1},{label:'Alvo 2',score:2}],1,'Escolha um alvo',o=>chosen.push(o.label));
assert.equal(title.textContent,'Escolha um alvo');
assert.equal(list.children.length,2);assert.equal(modal.classList.active,true);
list.children[1].onclick();assert.deepEqual(chosen,['Alvo 2']);
assert.equal(modal.classList.active,false);
list.children[0].onclick();assert.deepEqual(chosen,['Alvo 2'],'Clique repetido não pode executar o efeito duas vezes');
// Na IA, melhor opção sem abrir o modal humano.
context.choose([{label:'Fraco',score:1},{label:'Forte',score:5}],2,'IA',o=>chosen.push(o.label));
assert.deepEqual(chosen,['Alvo 2','Forte']);
const {makeMatch}=require('../server/match');
const choices=require('../server/choices_v71');
const m=makeMatch({hero:'alice'},{hero:'medusa'});
const u=m.players[0].units[0],v=m.players[1].units[0];
choices.enqueue(m,{kind:'SELECT_MOVER',seat:1,prompt:'Mover',meta:{max:2},options:[
 {id:'1:hero',label:'Alice',unitSeat:1,unitId:'hero'},
 {id:'2:hero',label:'Medusa',unitSeat:2,unitId:'hero'}
]});
v.hp=0;v.pos=-1;
choices.next(m);
assert.deepEqual(m.pendingChoice.options.map(o=>o.id),['1:hero']);
choices.enqueue(m,{kind:'SELECT_MOVER',seat:1,prompt:'Mover',meta:{max:2},options:[{id:'2:hero',label:'Medusa',unitSeat:2,unitId:'hero'}]});
choices.next(m);assert.equal(m.pendingChoice,null,'Escolha sem combatente vivo deve ser ignorada');
console.log('Pré-publicação: modal V59 real, cliques duplicados, IA, seleção obsoleta e imagem SSE aprovados.');
