"use strict";
const fs=require("node:fs"),path=require("node:path"),{spawnSync}=require("node:child_process");
const ROOT=path.resolve(__dirname,"..");
const os=require("node:os");
const tests=fs.readdirSync(path.join(ROOT,"testes")).filter(x=>x.endsWith(".js")).sort();
let failed=0;
const TEMP=fs.mkdtempSync(path.join(os.tmpdir(),"brmatched-regression-"));
for(const name of tests){
 const folder=path.join(TEMP,name);fs.mkdirSync(folder,{recursive:true});
 const result=spawnSync(process.execPath,[path.join(ROOT,"testes",name)],{cwd:ROOT,stdio:"inherit",timeout:90000,env:{...process.env,BRMATCHED_DATA_FILE:path.join(folder,"rooms.json")}});
 if(result.status!==0){failed++;console.error("FALHOU:",name,result.error?.message||result.status);}
}
fs.rmSync(TEMP,{recursive:true,force:true});
console.log(`BRMATCHED ${require("../package.json").version}: ${tests.length} arquivos executados, ${failed} falha(s).`);
if(failed)process.exitCode=1;
