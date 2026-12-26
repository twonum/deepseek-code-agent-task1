'use strict';

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const store = require('./src/store');
const { Question } = require('./src/domain');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 720,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0b1230',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// IPC handlers bridging renderer <-> pure domain/store logic.
// ---------------------------------------------------------------------------
ipcMain.handle('questions:list', () => store.loadQuestions());

ipcMain.handle('questions:add', (event, question) => {
  store.addQuestion(Question.fromJSON(question).toJSON());
  return store.loadQuestions();
});

ipcMain.handle('questions:edit', (event, payload) => {
  const { id, updates } = payload;
  store.editQuestion(id, updates);
  return store.loadQuestions();
});

ipcMain.handle('questions:delete', (event, id) => {
  store.deleteQuestion(id);
  return store.loadQuestions();
});

ipcMain.handle('scores:list', () => store.loadBestScores());

ipcMain.handle('scores:add', (event, entry) => {
  store.addBestScore(entry);
  return store.loadBestScores();
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
