'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'dados.js'),'utf8');
const ctx={};vm.runInNewContext(src+'\nthis.auditHeroes=HEROES_DATA;',ctx);
const matrix=ctx.auditHeroes.flatMap(h=>h.cards.map(c=>({hero:h.name,carta:c.name,quantidade:c.count,tipo:c.type,usuario:c.who,ataque_defesa:c.val,reforco:c.boost,efeito:c.desc})));
if(matrix.length!==58 || matrix.reduce((v,c)=>v+c.quantidade,0)!==120)throw Error('Cadastro inconsistente');
let out='# V93 — Matriz dos 58 modelos e 120 cartas\n\n';
out+='**Escopo:** dados do motor local (`dados.js`). As verificações de metadados, sequência de efeitos e integração do servidor são automatizadas; esta matriz não comprova todas as combinações possíveis entre cartas.\n\n';
for(const hero of [...new Set(matrix.map(c=>c.hero))]){
  const cards=matrix.filter(c=>c.hero===hero);out+=`## ${hero} — ${cards.length} modelos / ${cards.reduce((n,c)=>n+c.quantidade,0)} cartas\n\n`;
  out+='| Carta | Cópias | Tipo | Usuário | Valor | BOOST | Efeito cadastrado |\n|---|---:|---|---|---:|---:|---|\n';
  for(const c of cards)out+=`| ${c.carta.replaceAll('|','\\|')} | ${c.quantidade} | ${c.tipo} | ${c.usuario} | ${c.ataque_defesa} | ${c.reforco} | ${c.efeito.replaceAll('|','\\|')} |\n`;
  out+='\n';
}
fs.writeFileSync(path.join(root,'MATRIZ_CARTAS_V93.md'),out);
console.log('Matriz gerada:',matrix.length,'modelos, 120 cópias');
