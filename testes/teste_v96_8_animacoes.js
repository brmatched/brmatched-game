
"use strict";
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const online=fs.readFileSync(path.join(root,'online.html'),'utf8');
const js=fs.readFileSync(path.join(root,'animacoes_v96_8.js'),'utf8');
const css=fs.readFileSync(path.join(root,'animacoes_v96_8.css'),'utf8');
['animacoes_v96_8.css','animacoes_v96_8.js'].forEach(ref=>{ if(!html.includes(ref)) throw new Error('index sem '+ref); });
['animacoes_v96_8.css','animacoes_v96_8.js'].forEach(ref=>{ if(!online.includes(ref)) throw new Error('online sem '+ref); });
['focus','impact','drawPath','showKillshot','rematch','markLegendary','warnLowDeck'].forEach(name=>{ if(!js.includes(name)) throw new Error('hook ausente '+name); });
['brm-v968-focus','brm-v968-impact','brm-v968-legendary','brm-v968-lowdeck','brm-v968-path','brm-v968-ambient'].forEach(name=>{ if(!css.includes(name)) throw new Error('classe ausente '+name); });
console.log('teste_v96_8_animacoes: ok');
