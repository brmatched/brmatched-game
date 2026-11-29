'use strict';
const cp=require('node:child_process');
const tests=[["robin", "npm run test:robin"], ["empates", "node scripts/testar_escaramuca_empate_v98_2_8_3.js"], ["regressoes", "node scripts/testar_regressoes_beta_v98.js"], ["pegrande", "node scripts/testar_cartas_pegrande_original_v98_2_8.js"], ["beta", "node scripts/testar_beta_offline_v98.js"], ["confrontos", "node scripts/testar_robin_vs_todos_v98_3_1.js"]];
let failures=0;
for(const [label, command] of tests){
 const r=cp.spawnSync(command,{shell:true,encoding:'utf8',cwd:require('node:path').resolve(__dirname,'..'),timeout:120000});
 console.log('\n### '+label+' — '+(r.status===0?'PASSOU':'FALHOU')+' ###');
 process.stdout.write((r.stdout||'').slice(-1800));process.stderr.write((r.stderr||'').slice(-800));
 if(r.status!==0)failures++;
}
console.log('\nResultado: '+(tests.length-failures)+'/'+tests.length+' suites aprovadas.');
console.log('OBS: não representa partidas completas em interface; instalação depende de recursos ausentes.');
process.exitCode=failures?1:0;
