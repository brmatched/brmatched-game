
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','dados.js'),'utf8')+'\nthis.arenaS=ARENAS_DATA.sarpedon;',ctx);
const m=JSON.parse(JSON.stringify(ctx.arenaS));
assert.equal(m.ready,true);
assert.equal(m.nodes.length,38);
assert.equal(m.edges.length,61);
assert.deepEqual([m.nodes[0].x,m.nodes[0].y],[54,56]);
assert.deepEqual([m.nodes[37].x,m.nodes[37].y],[696,147]);
assert.deepEqual(m.nodes[20].zones,['brown','purple','gold']);
assert.deepEqual(m.nodes[21].zones,['brown','purple','gold']);
const keys=new Set();
let adj=Array.from({length:38},()=>[]);
for(const [a,b] of m.edges){
 assert.ok(Number.isInteger(a)&&Number.isInteger(b)&&a!==b&&a>=0&&b>=0&&a<38&&b<38);
 const key=[a,b].sort((x,y)=>x-y).join('-');
 assert.ok(!keys.has(key),'Aresta duplicada '+key);
 keys.add(key); adj[a].push(b);adj[b].push(a);
}
const visited=new Set([0]),queue=[0];
while(queue.length) for(const n of adj[queue.shift()])if(!visited.has(n)){visited.add(n);queue.push(n);}
assert.equal(visited.size,38,'Mapa desconectado');
const engine=fs.readFileSync(path.join(__dirname,'..','engine.js'),'utf8');
assert.match(engine,/saved\.version !== \(mapId === 'sarpedon' \? 2 : 1\)/);
console.log('OK: mapa Sarpedon definitivo, 38 nós, 61 conexões, sem duplicatas, salvo em dados.js.');
