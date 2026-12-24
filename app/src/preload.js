'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('agentApi', {
  getDefaults: () => ipcRenderer.invoke('defaults:get'),
  selectFile: (title) => ipcRenderer.invoke('dialog:selectFile', title),
  selectDir: (title) => ipcRenderer.invoke('dialog:selectDir', title),
  checkOutput: (outputDir) => ipcRenderer.invoke('output:check', outputDir),
  startAgent: (cfg) => ipcRenderer.invoke('agent:start', cfg),
  stopAgent: () => ipcRenderer.invoke('agent:stop'),
  launchGame: (outputDir) => ipcRenderer.invoke('game:launch', outputDir),
  onAgentEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('agent:event', handler);
    return () => ipcRenderer.removeListener('agent:event', handler);
  }
});
