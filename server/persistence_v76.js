"use strict";
/* V76: snapshot persistente, privado, transacional e atômico (Node >=18).
   Não usar dentro da raiz de arquivos públicos sem bloquear a rota. */
const fs=require('node:fs');
const path=require('node:path');
const DEFAULT=path.join(__dirname,'data','rooms.json');
const FILE=path.resolve(process.env.BRMATCHED_DATA_FILE||DEFAULT);
const MAX_BYTES=10*1024*1024;
function ensureDir(){fs.mkdirSync(path.dirname(FILE),{recursive:true,mode:0o700});}
function load(){
  ensureDir();
  if(!fs.existsSync(FILE))return [];
  const stat=fs.statSync(FILE);
  if(stat.size>MAX_BYTES)throw new Error('Arquivo de sessões excede o limite de 10MB');
  const data=JSON.parse(fs.readFileSync(FILE,'utf8'));
  if(!data||data.format!==1||!Array.isArray(data.rooms))throw new Error('Formato inválido da persistência V76');
  if(data.rooms.length>60)throw new Error('Persistência contém salas demais');
  return data.rooms;
}
function save(rooms){
  ensureDir();
  const data=JSON.stringify({format:1,savedAt:Date.now(),rooms});
  if(Buffer.byteLength(data)>MAX_BYTES)throw new Error('Persistência excede 10MB');
  const tmp=FILE+'.'+process.pid+'.tmp';
  let fd;
  try{
    fd=fs.openSync(tmp,'w',0o600);
    fs.writeFileSync(fd,data,{encoding:'utf8'});
    fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
    fs.renameSync(tmp,FILE);
    // Melhor esforço para confirmar também o rename no diretório.
    try{const d=fs.openSync(path.dirname(FILE),'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}}catch{}
  }catch(e){if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(tmp);}catch{};throw e;}
}
module.exports={FILE,load,save};
