'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('spacefractions', {
  listQuestions: () => ipcRenderer.invoke('questions:list'),
  addQuestion: (question) => ipcRenderer.invoke('questions:add', question),
  editQuestion: (payload) => ipcRenderer.invoke('questions:edit', payload),
  deleteQuestion: (id) => ipcRenderer.invoke('questions:delete', id),
  listScores: () => ipcRenderer.invoke('scores:list'),
  addScore: (entry) => ipcRenderer.invoke('scores:add', entry),
});
