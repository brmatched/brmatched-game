
"use strict";
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const efeitos=fs.readFileSync(path.join(root,'efeitos.js'),'utf8');
const engine=fs.readFileSync(path.join(root,'engine.js'),'utf8');
['turnChange','choicePrompt','cancel','heal','forcedDiscard','exhaust','combatValue','reinforce','simultaneousKO'].forEach(name=>{
  if(!efeitos.includes(name)) throw new Error('Hook ausente em efeitos.js: '+name);
});
['BRMatchedFX?.exhaust','BRMatchedFX?.forcedDiscard','BRMatchedFX?.heal','BRMatchedFX?.cancel','BRMatchedFX?.combatValue'].forEach(name=>{
  if(!engine.includes(name)) throw new Error('Integração ausente em engine.js: '+name);
});
console.log('teste_v96_5_feedback: ok');
