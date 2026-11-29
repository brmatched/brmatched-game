"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {inventory}=require('../scripts/verificar_desktop_v96');
const base=path.resolve(__dirname,'..');
const pkg=require('../package.json');
assert.match(pkg.version, /^(?:96|97)\.\d+\.\d+$/);
assert.match(pkg.scripts['gerar-exe'],/verificar:desktop/);
assert.ok(pkg.build.files.includes('BARALHOS/**/*'));
assert.ok(pkg.build.files.includes('SONS/**/*'));
const current=inventory(base);
assert.ok(current.totalUniqueAssets>=50);
if(!current.ok)assert.ok(current.missingAssets.length>0||current.missingCore.length>0||current.absentDirectories.length>0);
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'brmatched-v96-'));
try{
  for(const file of ['dados.js','index.html','style.css','interface_v62.css','interface_v94.css','engine.js','graficos.js','efeitos.js','desfecho.js','partidas.js','electron/main.cjs']){
    const dest=path.join(temp,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(base,file),dest);
  }
  for(const folder of ['BARALHOS','HABILIDADES','LAYOUT','SONS'])fs.mkdirSync(path.join(temp,folder),{recursive:true});
  for(const rel of current.assetPaths){const dest=path.join(temp,rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,'fixture');}
  const complete=inventory(temp);
  assert.equal(complete.ok,true,JSON.stringify(complete));
  fs.rmSync(path.join(temp,'engine.js'));
  assert.equal(inventory(temp).ok,false);
  console.log('V96 desktop: auditoria de dependencias, bloqueio de recursos faltantes e instalacao completa simulada aprovados.');
}finally{fs.rmSync(temp,{recursive:true,force:true});}
