"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const pkg=require('../package.json');
assert.match(pkg.version,/^97\.(?:[7-9]|[1-9]\d+)\./);
for (const name of ['GERAR_EXE.bat','GERAR_APLICATIVO_DESKTOP.bat']) {
 const bat=fs.readFileSync(path.join(root,name),'utf8');
 assert(bat.includes('GAME_VERSION'));assert(bat.includes('BRMATCHED-%GAME_VERSION%-Windows-x64.exe'));
 assert(!bat.includes('BRMATCHED-96.4.0-Windows-x64.exe'));
}
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8'),saves=fs.readFileSync(path.join(root,'partidas.js'),'utf8');
const a=engine.indexOf('// V97.6: histórico estruturado'),b=engine.indexOf('function brmResetHistory()',a);
assert(a>0&&b>a);assert(saves.includes('history: typeof brmHistorySnapshot'));assert(saves.includes('brmHistoryRestore(state.history)'));
const elements={};function el(){return {children:[],textContent:'',replaceChildren(...a){this.children=a},append(...a){this.children.push(...a)},appendChild(a){this.children.push(a)},className:'',dataset:{},value:''};}
for(const k of ['battle-log-content','brm-history-count','brm-history-search','brm-history-filter'])elements[k]=el();
const ctx={document:{createElement:el,createDocumentFragment:el,getElementById:id=>elements[id]},window:{BRMatchedAdvancedFX:null},Date,Blob,URL,console,setTimeout};
vm.createContext(ctx);vm.runInContext(engine.slice(a,b),ctx);
ctx.brmHistoryRestore({round:7,events:[{time:'10:20',round:6,player:'p2',text:'Medusa moveu de casa'}, {time:'10:25',round:7,player:'p1',text:'Rei Arthur atacou'}]});
assert.equal(ctx.brmHistorySnapshot().round,7);assert.equal(ctx.brmHistorySnapshot().events.length,2);
assert.equal(elements['brm-history-count'].textContent,'2/2');
ctx.brmHistoryRestore({round:1,events:[]});assert.equal(elements['brm-history-count'].textContent,'0/0');
console.log('V97.7: gerador Windows sem versao fixa e historico de autosave restaurado.');
