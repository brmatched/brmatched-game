'use strict';
/* Servidor de desenvolvimento V65. Node.js >=18, sem dependências npm. */
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {URL}=require('node:url');
const {realpathSync}=require('node:fs');
const lobby=require('./lobby');
const {FILE:DATA_FILE}=require('./persistence_v76');
const ROOT=path.resolve(__dirname,'..');
const PORT=Number(process.env.PORT||8765);
const HOST=process.env.HOST||'127.0.0.1';
const LIMITS=new Map();
const SAFE_STATIC_EXT=new Set(['.html','.css','.js','.png','.jpg','.jpeg','.webp','.svg','.mp3','.ogg','.wav','.ico']);
const MAX_SSE_CONNECTIONS=4;
const sseByIP=new Map();
function clientIP(req){return req.socket.remoteAddress||'unknown';}
function rateLimit(req,res,kind,maximum){
  const now=Date.now(), key=kind+':'+clientIP(req);
  let record=LIMITS.get(key);
  if(!record||now-record.started>=60000){record={started:now,count:0};LIMITS.set(key,record);}
  if(++record.count>maximum){json(res,429,{error:'Muitas requisições. Aguarde e tente novamente.'});return true;}
  if(LIMITS.size>3000)for(const [k,v] of LIMITS)if(now-v.started>60000)LIMITS.delete(k);
  return false;
}
function originAllowed(req){
  const origin=req.headers.origin;
  if(!origin)return true; // clientes nativos/Node não enviam Origin
  try {const u=new URL(origin);
    if(!['http:','https:'].includes(u.protocol))return false;
    const allowed=process.env.BRMATCHED_PUBLIC_ORIGIN;
    return allowed?u.origin===new URL(allowed).origin:u.host===req.headers.host;
  }catch{return false;}
}
const SEC_HEADERS={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8'};
function json(res,status,obj){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...SEC_HEADERS});res.end(JSON.stringify(obj));}
async function body(req) {
  let raw='';
  for await (const chunk of req) {
    raw+=chunk.toString('utf8');
    if(Buffer.byteLength(raw)>8192) {const e=new Error('Mensagem muito grande');e.status=413;throw e;}
  }
  try {const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw 0;return parsed;}
  catch {const e=new Error('JSON inválido');e.status=400;throw e;}
}
function staticFile(req,res,u) {
  if(req.method!=='GET'&&req.method!=='HEAD') return json(res,405,{error:'Método indisponível'});
  let decoded;
  try{decoded=decodeURIComponent(u.pathname);}catch{return json(res,400,{error:'Caminho inválido'});}
  if(decoded.includes('\0')||decoded.includes('\\')||decoded.split('/').includes('..'))return json(res,403,{error:'Caminho inválido'});
  const relative=decoded==='/'?'index.html':decoded.replace(/^\/+/, '');
  const sections=relative.split('/');
  if(sections.some(x=>!x||x.startsWith('.'))||['server','testes','scripts','node_modules'].includes(sections[0])||!SAFE_STATIC_EXT.has(path.extname(relative).toLowerCase()))return json(res,404,{error:'Não encontrado'});
  const absolute=path.resolve(ROOT,relative);
  if(!absolute.startsWith(ROOT+path.sep))return json(res,403,{error:'Caminho inválido'});
  if(absolute===DATA_FILE||absolute.startsWith(DATA_FILE+'.'))return json(res,404,{error:'Não encontrado'});
  fs.stat(absolute,(err,stat)=>{
    if(err||!stat.isFile())return json(res,404,{error:'Não encontrado'});
    // Protege contra links simbólicos apontando para credenciais ou outros arquivos fora da raiz.
    let real;try{real=realpathSync(absolute);}catch{return json(res,404,{error:'Não encontrado'});}
    if(!real.startsWith(ROOT+path.sep)||real.includes(path.sep+'server'+path.sep))return json(res,404,{error:'Não encontrado'});
    res.writeHead(200,{'Content-Type':TYPES[path.extname(absolute).toLowerCase()]||'application/octet-stream',...SEC_HEADERS,'Cache-Control':absolute.endsWith('index.html')?'no-cache':'public, max-age=60'});
    if(req.method==='HEAD')return res.end();
    fs.createReadStream(absolute).pipe(res);
  });
}
function createServer(){return http.createServer(async (req,res)=>{
  const u=new URL(req.url,'http://localhost');
  if(!u.pathname.startsWith('/api/'))return staticFile(req,res,u);
  try {
    if(['POST','PUT','PATCH','DELETE'].includes(req.method)&&!originAllowed(req))return json(res,403,{error:'Origem não autorizada'});
    if(req.method==='POST'&&['/api/rooms','/api/rooms/join'].includes(u.pathname)&&rateLimit(req,res,'lobby',40))return;
    if(req.method==='POST'&&u.pathname.endsWith('/command')&&rateLimit(req,res,'command',500))return;
    if(req.method==='GET'&&u.pathname==='/api/health')return json(res,200,{ok:true,version:95,release:'97.16',stage:'multiplayer-server-render-optimization',combatOnline:true,serverValidation:true,maps:['marmoreal','sarpedon']});
    if(req.method==='POST'&&u.pathname==='/api/rooms')return json(res,201,lobby.create());
    if(req.method==='POST'&&u.pathname==='/api/rooms/join'){
      const data=await body(req);
      return json(res,200,lobby.join(data.roomId));
    }
    const receiptRoute=u.pathname.match(/^\/api\/rooms\/([A-F0-9]{10})\/requests\/([a-zA-Z0-9_-]{8,80})$/);
    if(receiptRoute&&req.method==='GET'){
      const auth=(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{48})$/);
      return json(res,200,lobby.getRequestStatus(receiptRoute[1],auth?.[1],receiptRoute[2]));
    }
    const match=u.pathname.match(/^\/api\/rooms\/([A-F0-9]{10})(?:\/(events|command))?$/);
    if(!match)return json(res,404,{error:'Rota não encontrada'});
    const [,id,route]=match;
    // Bearer only for commands, query token for EventSource (native API limitation).
    const bearer=(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{48})$/);
    const secret=route==='events'?u.searchParams.get('token'):bearer?.[1];
    if(route==='events'&&req.method==='GET'){
      lobby.roomWithToken(id,secret);
      const ip=clientIP(req),connections=sseByIP.get(ip)||0;
      if(connections>=MAX_SSE_CONNECTIONS)return json(res,429,{error:'Limite de conexões simultâneas atingido'});
      sseByIP.set(ip,connections+1);
      res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no',...SEC_HEADERS});
      res.write(': connected\n\n');
      const unsubscribe=lobby.subscribe(id,secret,(state,expired)=>{
        if(expired){res.write('event: expired\ndata: {}\n\n');res.end();return;}
        res.write('event: state\ndata: '+JSON.stringify(state)+'\n\n');
      });
      const keepAlive=setInterval(()=>{if(!res.destroyed)res.write(': ping\n\n');},25000);
      let closed=false;
      req.on('close',()=>{if(closed)return;closed=true;clearInterval(keepAlive);unsubscribe();const left=(sseByIP.get(ip)||1)-1;if(left>0)sseByIP.set(ip,left);else sseByIP.delete(ip);});
      return;
    }
    if(!route&&req.method==='GET')return json(res,200,lobby.getState(id,secret));
    if(route==='command'&&req.method==='POST'){
      const data=await body(req);
      return json(res,200,lobby.command(id,secret,data.revision,data.action,data.payload||{},data.requestId??null));
    }
    return json(res,405,{error:'Método indisponível'});
  }catch(e){return json(res,e.status||500,{error:e.status?e.message:'Erro interno'});}
});}
if(require.main===module) {
  if(!Number.isInteger(PORT)||PORT<1||PORT>65535){console.error('PORT inválida');process.exit(1);}
  const server=createServer();server.listen(PORT,HOST,()=>console.log(`BRMATCHED V97.16: http://${HOST}:${PORT} (lobby e motor online experimental; efeitos complexos bloqueados)`));
}
module.exports={createServer};
