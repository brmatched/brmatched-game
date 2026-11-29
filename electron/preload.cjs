"use strict";
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('BRMatchedDesktop', Object.freeze({
  isDesktop: true,
  quit: () => ipcRenderer.send('brmatched:quit'),
}));
