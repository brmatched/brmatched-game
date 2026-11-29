'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const client=fs.readFileSync(path.join(root,'online_v69.js'),'utf8');
const html=fs.readFileSync(path.join(root,'online.html'),'utf8');
const css=fs.readFileSync(path.join(root,'online_v81.css'),'utf8');
const server=fs.readFileSync(path.join(root,'server','index.js'),'utf8');
const checks=[
 ['ping visível',html.includes('id="online-latency"')],
 ['latência HTTP mensurada',client.includes('performance.now()-start')],
 ['ping com limite de duração',client.includes('controller.abort(),6000')],
 ['sem sobreposição de verificações de latência',client.includes('if(pingInFlight || !s || !networkReady')],
 ['eventos atrasados ignorados',client.includes('state.revision<revision')],
 ['detecção de revisão perdida',client.includes('incoming.revision>revision+1')],
 ['sincronização autoritativa após lacuna',client.includes("connection('retrying','Sincronizando atualizações perdidas…');")&&client.includes('recover();return;')],
 ['bloqueio de ações sem conexão',client.includes('if(!networkReady)throw Error(')],
 ['fallback HTTP explícito',client.includes("connection('http','Conectado via HTTP")],
 ['evento de perda de internet',client.includes("addEventListener('offline'")],
 ['estilos de latência',css.includes('#online-latency[data-quality="slow"]')],
 ['API health compatível com clientes anteriores',/version:95,release:'97\.\d+'/.test(server)]
];
for(const [label,ok]of checks)assert(ok,label);
console.log(`V97.12: ${checks.length} verificações de conexão, sincronização e ping aprovadas.`);
