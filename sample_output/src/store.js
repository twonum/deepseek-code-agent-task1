'use strict';

// Local JSON persistence layer. No Electron imports so tests run under node:test.
const fs = require('fs');
const path = require('path');

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');

// The data directory and file can be overridden via environment variables so
// the test suite can exercise persistence against a temporary location.
function dataDir() {
  return process.env.SPACE_FRACTIONS_DATA_DIR || DEFAULT_DATA_DIR;
}

function storeFile() {
  return path.join(dataDir(), 'store.json');
}

function ensureDataDir() {
  const dir = dataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function defaultStore() {
  return {
    questions: [],
    bestScores: [],
  };
}

function loadStore() {
  ensureDataDir();
  const file = storeFile();
  if (!fs.existsSync(file)) {
    return defaultStore();
  }
  const raw = fs.readFileSync(file, 'utf8');
  try {
    const parsed = JSON.parse(raw);
    return Object.assign(defaultStore(), parsed);
  } catch (err) {
    return defaultStore();
  }
}

function saveStore(store) {
  ensureDataDir();
  fs.writeFileSync(storeFile(), JSON.stringify(store, null, 2), 'utf8');
  return store;
}

function loadQuestions() {
  return loadStore().questions || [];
}

function saveQuestions(questions) {
  const store = loadStore();
  store.questions = questions;
  return saveStore(store);
}

function findQuestionIndex(questions, id) {
  return questions.findIndex((q) => q.id === id);
}

function addQuestion(question) {
  const store = loadStore();
  const questions = store.questions || [];
  if (findQuestionIndex(questions, question.id) === -1) {
    questions.push(question);
    store.questions = questions;
    saveStore(store);
  }
  return store;
}

function editQuestion(id, updates) {
  const store = loadStore();
  const questions = store.questions || [];
  const idx = findQuestionIndex(questions, id);
  if (idx !== -1) {
    questions[idx] = Object.assign({}, questions[idx], updates);
    store.questions = questions;
    saveStore(store);
  }
  return store;
}

function deleteQuestion(id) {
  const store = loadStore();
  const questions = store.questions || [];
  store.questions = questions.filter((q) => q.id !== id);
  saveStore(store);
  return store;
}

function loadBestScores() {
  return loadStore().bestScores || [];
}

function addBestScore(entry) {
  const store = loadStore();
  const scores = store.bestScores || [];
  scores.push(entry);
  store.bestScores = scores;
  saveStore(store);
  return store;
}

module.exports = {
  storeFile,
  loadStore,
  saveStore,
  loadQuestions,
  saveQuestions,
  addQuestion,
  editQuestion,
  deleteQuestion,
  loadBestScores,
  addBestScore,
};
