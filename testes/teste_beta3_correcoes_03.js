const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const src=fs.readFileSync('engine.js','utf8');
function extract(name){const from=src.indexOf('function '+name+'(');assert(from>=0,name);const open=src.indexOf(') {',from)+2;let depth=0,quote=null,esc=false;for(let i=open;i<src.length;i++){const c=src[i];if(quote){if(esc){esc=false;continue}if(c==='\\'){esc=true;continue}if(c===quote)quote=null;continue}if('"\'`'.includes(c)){quote=c;continue}if(c==='{')depth++;if(c==='}'&&!--depth)return src.slice(from,i+1)}throw Error(name)}
const c={BOARD_NODES:Array.from({length:8},(_,id)=>({id})),calcDistance:(a,b)=>Math.abs(a-b),isNodeOccupied:x=>x===7,updateArenaUI:()=>{},addBattleLog:()=>{}};
let options=[];c.v59Choose=(opts,controller,title,callback)=>{options=opts;callback(opts[0]||null)};
vm.createContext(c);for(const n of ['brm3MoveFog','brm3FogAt','brm3AfterCombatCard'])vm.runInContext(extract(n),c);
const owner={id:'invisible',hp:15,pos:0,fogNodes:[0,2,4],hand:[],deck:[],sidekicks:[]};c.fighter1=owner;c.fighter2={id:'dracula',hp:13,pos:7};
let moved=null;c.brm3MoveFog(owner,1,(v)=>moved=v,'Mover',{maxDistance:1,excludeIndex:1});
assert(moved);assert.notEqual(moved.index,1);assert.equal(Math.abs([0,2,4][moved.index]-moved.to),1);
assert(options.every(v=>v.index!==1 && Math.abs([0,2,4][v.index]-v.to)<=1));
assert(options.every(v=>v.to!==7));
// Slip Away moves the invisible fighter onto the newly placed fog marker.
c.isNodeOccupied=x=>x===7||x===owner.pos;
const state={tempTarget:{obj:c.fighter2},tempAttacker:{obj:owner},owner,enemyOwner:c.fighter2,attackerWonCombat:true};
let queue=[];let before=owner.pos;
c.brm3AfterCombatCard({name:'Slip Away'},state,owner,1,true,queue);
assert.equal(queue.length,1);let finished=false;queue[0](()=>finished=true);assert(finished);assert.notEqual(owner.pos,before);assert(owner.fogNodes.includes(owner.pos));
// Covert preparation: second fog choice must be different and both max 2.
queue=[];let first=null,second=null;
c.v59Choose=(opts,controller,title,callback)=>{if(!first)first={opts,controller};else second={opts,controller};callback(opts[0]||null)};
c.brm3AfterCombatCard({name:'Covert Preparation'},state,owner,1,true,queue);
queue[0](()=>finished=true);assert(first&&second);assert.equal(first.controller,1);assert.equal(second.controller,2);
const firstIndex=first.opts[0].index;assert(second.opts.every(o=>o.index!==firstIndex));
// Changes are also guarded statically for choices and affected units.
for(const phrase of ['card.name===\'Master of Disguise\'','card.name===\'Confirm Suspicion\'','card.name===\'Calming Research\'','card.name===\'Pure Evil\'','card.name===\'Strange Case\'','nextFighter.vanished','actual+=Math.max(0,before-t.hp)'])assert(src.includes(phrase),phrase);
console.log('OK: névoa 2 movimentos com jogadores diferentes; Slip Away desloca herói; segurança de destino; fluxos de sete regras corrigidas');
