"use strict";
const {app,BrowserWindow,shell,session,ipcMain}=require('electron');
const path=require('node:path');
const {fileURLToPath}=require('node:url');
const fs=require('node:fs');
const appRoot=fs.realpathSync(path.join(__dirname,'..'));
function isAppFile(raw){
  try {
    const parsed=new URL(raw);
    if(parsed.protocol!=='file:')return false;
    const file=path.resolve(fileURLToPath(parsed));
    return file===appRoot||file.startsWith(appRoot+path.sep);
  }catch{return false;}
}
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{const w=BrowserWindow.getAllWindows()[0];if(w){if(w.isMinimized())w.restore();w.maximize();w.focus();}});
  app.whenReady().then(()=>{
    session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
    ipcMain.on('brmatched:quit',()=>{app.quit();});
    const win=new BrowserWindow({width:1600,height:900,minWidth:980,minHeight:650,show:false,autoHideMenuBar:true,backgroundColor:'#090d16',webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
    // Abre maximizado em cada inicializacao, respeitando a barra de tarefas.
    // Aplica antes de exibir para evitar mostrar a janela pequena primeiro.
    win.once('ready-to-show',()=>{win.maximize();win.show();});
    win.webContents.setWindowOpenHandler(({url})=>{
      // Nao abra URLs file:// e nao permita navegacao arbitraria em popup.
      if(/^https:\/\//i.test(url))shell.openExternal(url).catch(()=>{});
      return {action:'deny'};
    });
    win.webContents.on('will-navigate',(event,url)=>{if(!isAppFile(url))event.preventDefault();});
    win.loadFile(path.join(appRoot,'index.html'));
  });
  app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()});
}
