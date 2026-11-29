'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {HERO}=require('../server/match');
const ref=JSON.parse(fs.readFileSync(path.join(__dirname,'referencia_timing_v86.json'),'utf8'));
let checked=0,errors=[];
for(const [hero,h] of Object.entries(HERO)){
 const expected=ref.timing[hero];assert(expected,'Sem referência de '+hero);
 assert.equal(Object.keys(expected).length,h.cards.length);
 for(const c of h.cards){
  const phase=expected[c.name];assert(phase,`Modelo sem referência ${hero}/${c.name}`);
  const text=String(c.desc||'').toUpperCase();
  const norm=(a)=>a==='IMEDIATAMENTE'?text.includes('INSTANTÂNEO')||text.includes('IMEDIATAMENTE'):a==='DURANTE'?text.includes('DURANTE'):a==='APÓS'?text.includes('APÓS'):a==='ESQUEMA'?c.type==='ESQUEMA':a==='SEM_EFEITO'?true:false;
  const all=phase.split('+');
  for(const part of all)if(!norm(part))errors.push(`${hero} / ${c.name}: etapa ${part} ausente em ${c.desc}`);
  checked++;
 }
}
assert.deepEqual(errors,[]);
assert.equal(checked,58);
console.log(`V86 OK: ${checked} modelos com janelas de efeito verificadas contra tabela de timing de referência.`);
