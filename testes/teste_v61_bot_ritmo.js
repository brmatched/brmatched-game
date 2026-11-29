const assert=require('assert'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const e=fs.readFileSync(path.join(root,'engine.js'),'utf8'),o=fs.readFileSync(path.join(root,'opcoes_jogo.js'),'utf8'),h=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert(h.includes('id="cfg-bot-speed"'));for(const x of ['slow','normal','fast'])assert(h.includes('value="'+x+'"'));
assert(o.includes('botSpeed:'));assert(o.includes('getBotSpeed:'));assert(o.includes('botDelay:'));
assert(e.includes("aiPresentationDelay('move')"));assert((e.match(/setTimeout\(runAiTurn, aiPresentationDelay\('action'\)\)/g)||[]).length>=6);
assert(!/setTimeout\(runAiTurn,\s*(?:350|450)\)/.test(e));
assert(e.includes('remainingDefense===0'));assert(e.includes('if (threatened) score -= 35;'));
console.log('V61: ritmo, conservação defensiva e avaliação de ameaça aprovados.');
