'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const match=require('../server/match');
const source=fs.readFileSync(path.join(root,'dados.js'),'utf8');
const sandbox={};vm.runInNewContext(source+'\nthis.maps=ARENAS_DATA;',sandbox);
let checks=0;
for(const mapId of ['marmoreal','sarpedon']){
  const map=sandbox.maps[mapId];
  const m=match.makeMatch({hero:'medusa'},{hero:'sinbad'},mapId);
  const naive=(a,b,blocked)=>{
    const queue=[[a,0]],seen=new Set([a]);
    while(queue.length){const [at,d]=queue.shift();if(at===b)return d;
      for(const [x,y] of map.edges){const n=x===at?y:y===at?x:null;
        if(n!==null&&!seen.has(n)&&!blocked.has(n)){seen.add(n);queue.push([n,d+1]);}
      }
    }return Infinity;
  };
  for(let a=0;a<map.nodes.length;a++)for(let b=0;b<map.nodes.length;b++){
    const blocked=new Set([Math.floor(map.nodes.length/3)]);
    assert.equal(m.pathLen(a,b,blocked),naive(a,b,blocked),`${mapId}: rota ${a}->${b}`);checks++;
    const oldAdjacent=map.edges.some(([x,y])=>(x===a&&y===b)||(x===b&&y===a));
    assert.equal(m.adjacent(a,b),oldAdjacent,`${mapId}: adjacência ${a}->${b}`);checks++;
  }
}
const lobby=fs.readFileSync(path.join(root,'server','lobby.js'),'utf8');
const online=fs.readFileSync(path.join(root,'online_v69.js'),'utf8');
assert(lobby.includes('const seatViews=new Map()'));checks++;
assert(online.includes('activeUnitByNode=new Map(all.filter'));checks++;
assert(online.includes('const active=activeUnitByNode.get(i)'));checks++;
assert(online.includes('const unit=activeUnitByNode.get(i)'));checks++;
assert(online.includes('if(lastRenderedPublicLogKey!==publicLogKey)'));checks++;
assert(online.includes('lastRenderedPublicLogKey=null;activeUnitByNode=new Map()'));checks++;
console.log(`V97.15/V97.16: ${checks} verificações de equivalência de caminhos, adjacência e renderização aprovadas.`);
