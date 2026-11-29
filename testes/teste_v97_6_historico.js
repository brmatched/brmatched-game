"use strict";
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..'),engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const id of ['brm-history-search','brm-history-filter','brm-history-count','brm-history-export']) assert(html.includes(`id="${id}"`));
const start=engine.indexOf('// V97.6: histórico estruturado'),end=engine.indexOf('function setBattleLogVisible(',start);
assert(start>0&&end>start);
const nodes={};
function makeEl(tag){return {tag,children:[],textContent:'',value:'',dataset:{},style:{},className:'',set innerHTML(v){this.textContent=String(v).replace(/<[^>]*>/g,'')},append(...parts){this.children.push(...parts)},appendChild(child){this.children.push(child)},replaceChildren(...parts){this.children=[...parts]}};}
for(const id of ['battle-log-content','brm-history-count','brm-history-search','brm-history-filter'])nodes[id]=makeEl('div');
const ctx={document:{createElement:makeEl,createDocumentFragment:()=>makeEl('fragment'),getElementById:id=>nodes[id]},window:{BRMatchedAdvancedFX:null},Date,Blob,URL,console,setTimeout};vm.createContext(ctx);vm.runInContext(engine.slice(start,end),ctx);
ctx.addBattleLog('⚔️ Ataque declarado','p1');ctx.addBattleLog('👣 IA moveu Medusa','p2');ctx.addBattleLog('Sistema pronto','sys');
assert.strictEqual(nodes['brm-history-count'].textContent,'3/3');
nodes['brm-history-filter'].value='combat';ctx.brmRenderHistory();assert.strictEqual(nodes['brm-history-count'].textContent,'1/3');
nodes['brm-history-filter'].value='all';nodes['brm-history-search'].value='Medusa';ctx.brmRenderHistory();assert.strictEqual(nodes['brm-history-count'].textContent,'1/3');
ctx.brmResetHistory();assert.strictEqual(nodes['brm-history-count'].textContent,'0/0');
console.log('V97.6: histórico, filtro, busca e limpeza OK');
