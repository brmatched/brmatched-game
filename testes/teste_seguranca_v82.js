'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brmatched-v82-sec-'));
const file=path.join(dir,'rooms.json');
const entry=path.resolve(__dirname,'../server/index.js');
async function main(){
 const child=spawn(process.execPath,['-e',"const {createServer}=require(process.argv[1]);const s=createServer();s.listen(0,'127.0.0.1',()=>console.log('READY:'+s.address().port));",entry],{env:{...process.env,BRMATCHED_DATA_FILE:file},stdio:['ignore','pipe','pipe']});
 let port;const ready=new Promise((resolve,reject)=>{
  let out='';const timer=setTimeout(()=>reject(new Error('Servidor não iniciou')),10000);
  child.stdout.on('data',d=>{out+=d.toString();const m=out.match(/READY:(\d+)/);if(m){clearTimeout(timer);port=Number(m[1]);resolve();}});
  child.on('error',reject);child.on('exit',c=>{if(!port)reject(new Error('Servidor encerrado: '+c));});
 });
 try{
  await ready;const base='http://127.0.0.1:'+port;
  async function req(url,opts={}){return fetch(base+url,opts);}
  let r=await req('/api/health');assert.equal(r.status,200);assert.equal((await r.json()).version,95);
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');
  assert.equal(r.headers.get('x-frame-options'),'DENY');
  r=await req('/online.html');assert.equal(r.status,200);assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  for(const pathname of ['/package.json','/RELATORIO_AUDITORIA_PRE_PUBLICACAO.md','/server/index.js','/testes/teste_seguranca_v82.js','/scripts/run_tests_v80.js','/server/data/rooms.json','/.git/config','/online.html.json']){
    r=await req(pathname);assert.equal(r.status,404,pathname);
  }
  r=await req('/api/rooms',{method:'POST',headers:{Origin:'https://outro-site.example','Content-Type':'application/json'},body:'{}'});
  assert.equal(r.status,403,'Origem externa deve ser rejeitada');
  r=await req('/api/rooms',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{}'});
  assert.equal(r.status,201,'Origem correta pode criar sala');
  let limited=false;
  for(let i=0;i<45;i++){
    r=await req('/api/rooms/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({roomId:'FFFFFFFFFF'})});
    if(r.status===429){limited=true;break;}
  }
  assert(limited,'Limite de solicitações de lobby deve ser aplicado');
  console.log('V82: API, headers, arquivos privados, origem de escrita e limite de requisições: OK');
 }finally{child.kill('SIGTERM');fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
