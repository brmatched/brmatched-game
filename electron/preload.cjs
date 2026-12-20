"use strict";
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('BRMatchedDesktop', Object.freeze({
  isDesktop: true,
  quit: () => ipcRenderer.send('brmatched:quit'),
  flashFrame: (flag = true) => ipcRenderer.send('brmatched:flash-frame', !!flag),
  openExternal: (url) => ipcRenderer.invoke('brmatched:open-external', url),
  getUpdateStatus: () => ipcRenderer.invoke('brmatched:update:status'),
  checkForUpdates: () => ipcRenderer.invoke('brmatched:update:check'),
  applyPatch: () => ipcRenderer.invoke('brmatched:update:apply'),
  reloadApp: () => ipcRenderer.invoke('brmatched:update:reload'),
  resetPatch: () => ipcRenderer.invoke('brmatched:update:reset'),
  onUpdateProgress: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_event, data) => { try { cb(data); } catch {} };
    ipcRenderer.on('brmatched:update:progress', handler);
    return () => ipcRenderer.removeListener('brmatched:update:progress', handler);
  },
}));
