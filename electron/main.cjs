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
    // Auto-ajuste de vídeo para notebooks e monitores com resolução menor ou escala DPI alta (125%-150%).
    // Em monitores Full HD (100% DPI) ou maiores (ultrawide/QHD/4K), mantém exatamente 100% (1.0).
    let lastZoom = 1;
    function applyAutoVideoFit(){
      if(win.isDestroyed())return;
      const [w,h]=win.getContentSize();
      if(!w||!h)return;
      const raw=Math.min(w/1660,h/920);
      const next=Math.round(Math.max(0.62,Math.min(1.0,raw))*100)/100;
      if(Math.abs(next-lastZoom)>=0.01){
        lastZoom=next;
        try{win.webContents.setZoomFactor(next);}catch{}
      }
    }
    win.on('resize',applyAutoVideoFit);
    win.on('maximize',()=>setTimeout(applyAutoVideoFit,60));
    win.on('unmaximize',()=>setTimeout(applyAutoVideoFit,60));
    win.on('enter-full-screen',()=>setTimeout(applyAutoVideoFit,60));
    win.on('leave-full-screen',()=>setTimeout(applyAutoVideoFit,60));
    win.webContents.on('did-finish-load',()=>{
      try{win.webContents.setVisualZoomLevelLimits(1,1);}catch{}
      applyAutoVideoFit();
    });
    // Abre maximizado em cada inicializacao, respeitando a barra de tarefas.
    // Aplica antes de exibir para evitar mostrar a janela pequena primeiro.
    win.once('ready-to-show',()=>{win.maximize();applyAutoVideoFit();win.show();});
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
