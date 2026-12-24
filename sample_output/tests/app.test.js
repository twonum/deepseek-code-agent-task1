'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const {
  DIFFICULTIES,
  GameState,
  Game,
  Question,
  User,
  Admin,
} = require('../src/domain');

const store = require('../src/store');

const ROOT = path.join(__dirname, '..');

// Helper: turn an answer string (e.g. "3/4" or "12") into a number.
function toNumber(s) {
  const str = String(s).trim();
  if (str.includes('/')) {
    const [a, b] = str.split('/').map(Number);
    return a / b;
  }
  return Number(str);
}

function approx(a, b) {
  return Math.abs(a - b) < 0.001;
}

// ---------------------------------------------------------------------------
// Domain model tests: Game, Question, User, Admin (classes, methods, relations)
// ---------------------------------------------------------------------------
test('Game class exposes id, score, play, viewScore', () => {
  const g = new Game('g1');
  assert.equal(g._id, 'g1');
  assert.equal(g.viewScore(), 0);
  g.play();
  assert.equal(g.viewScore(), 0);
});

test('Game relation to Question: loads and tracks questions', () => {
  const g = new Game('g1');
  const q1 = new Question({ id: 'a', prompt: 'p', options: ['x', 'y'], answer: 'x', difficulty: 'easy', hint: 'h', value: 1 });
  const q2 = new Question({ id: 'b', prompt: 'p2', options: ['x', 'y'], answer: 'y', difficulty: 'easy', hint: 'h', value: 1 });
  g.loadQuestions([q1, q2]);
  assert.equal(g.questions.length, 2);
  assert.equal(g.currentQuestion().id, 'a');
});

test('Question getPrompt/getOptions return data', () => {
  const q = new Question({ id: 'q', prompt: '1/2 + 1/2', options: ['1', '2', '3', '4'], answer: '1', difficulty: 'easy', hint: 'h', value: 1 });
  assert.equal(q.getPrompt(), '1/2 + 1/2');
  assert.deepEqual(q.getOptions(), ['1', '2', '3', '4']);
  assert.equal(q.isCorrect('1'), true);
  assert.equal(q.isCorrect('2'), false);
});

test('Question toJSON/fromJSON round trip', () => {
  const q = new Question({ id: 'q', prompt: 'p', options: ['a', 'b'], answer: 'a', difficulty: 'easy', hint: 'h', value: 1 });
  const copy = Question.fromJSON(q.toJSON());
  assert.equal(copy.id, 'q');
  assert.deepEqual(copy.options, ['a', 'b']);
});

test('User class playGame and viewScore', () => {
  const u = new User({ id: 'u1', username: 'kid' });
  const g = new Game('g1');
  u.playGame(g);
  assert.equal(u.games.length, 1);
  assert.equal(u.viewScore(g), 0);
});

test('Admin class updateQuestions normalizes list', () => {
  const a = new Admin({ id: 'a1', username: 'admin' });
  const raw = { id: 'q', prompt: 'p', options: ['a', 'b'], answer: 'a', difficulty: 'easy', hint: 'h', value: 1 };
  const out = a.updateQuestions([raw]);
  assert.equal(out.length, 1);
  assert.ok(out[0] instanceof Question);
});

// ---------------------------------------------------------------------------
// State machine tests: states [Playing, Paused, GameOver] + transitions
// ---------------------------------------------------------------------------
test('state machine initial state is Playing', () => {
  const g = new Game('g');
  assert.equal(g.state, GameState.Playing);
});

test('pause() transitions Playing -> Paused', () => {
  const g = new Game('g');
  g.pause();
  assert.equal(g.state, GameState.Paused);
});

test('resume() transitions Paused -> Playing', () => {
  const g = new Game('g');
  g.pause();
  g.resume();
  assert.equal(g.state, GameState.Playing);
});

test('gameOver() transitions Playing -> GameOver', () => {
  const g = new Game('g');
  g.gameOver();
  assert.equal(g.state, GameState.GameOver);
});

test('pause() is a no-op when not Playing', () => {
  const g = new Game('g');
  g.gameOver();
  g.pause();
  assert.equal(g.state, GameState.GameOver);
});

test('resume() is a no-op when not Paused', () => {
  const g = new Game('g');
  g.resume();
  assert.equal(g.state, GameState.Playing);
});

test('completing all questions auto-transitions to GameOver', () => {
  const g = new Game('g');
  const q = new Question({ id: 'q', prompt: 'p', options: ['a', 'b'], answer: 'a', difficulty: 'easy', hint: 'h', value: 1 });
  g.loadQuestions([q]);
  g.submitAnswer('a');
  assert.equal(g.state, GameState.GameOver);
});

// ---------------------------------------------------------------------------
// Question & answer validation tests (seeded questions)
// ---------------------------------------------------------------------------
const seeded = store.loadQuestions();

test('seed file has at least 20 questions', () => {
  assert.ok(seeded.length >= 20, `expected >= 20, got ${seeded.length}`);
});

test('seed file covers all three difficulty levels', () => {
  const levels = new Set(seeded.map((q) => q.difficulty));
  for (const d of DIFFICULTIES) {
    assert.ok(levels.has(d), `missing difficulty ${d}`);
  }
});

test('every seeded question has non-empty prompt, 4 options, hint, difficulty, value', () => {
  for (const q of seeded) {
    assert.ok(q.id, 'id present');
    assert.ok(q.prompt && q.prompt.length > 0, `prompt for ${q.id}`);
    assert.ok(Array.isArray(q.options) && q.options.length === 4, `options for ${q.id}`);
    assert.ok(q.answer, `answer for ${q.id}`);
    assert.ok(q.hint && q.hint.length > 0, `hint for ${q.id}`);
    assert.ok(DIFFICULTIES.includes(q.difficulty), `difficulty for ${q.id}`);
    assert.equal(typeof q.value, 'number', `value numeric for ${q.id}`);
  }
});

test('every seeded question has unique options and answer among them', () => {
  for (const q of seeded) {
    const uniq = new Set(q.options);
    assert.equal(uniq.size, 4, `duplicate options for ${q.id}`);
    assert.ok(q.options.includes(q.answer), `answer not in options for ${q.id}`);
  }
});

test('every seeded question answer is mathematically correct and wrong options rejected', () => {
  for (const q of seeded) {
    const answerNum = toNumber(q.answer);
    assert.ok(approx(answerNum, q.value), `answer value mismatch for ${q.id}`);
    for (const opt of q.options) {
      if (opt !== q.answer) {
        const wrongNum = toNumber(opt);
        assert.ok(!approx(wrongNum, q.value), `wrong option equals answer for ${q.id}: ${opt}`);
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Score calculation and retrieval tests
// ---------------------------------------------------------------------------
test('score increments on correct, unchanged on wrong, resets on new session', () => {
  const g = new Game('g');
  const mk = (id, ans) => new Question({ id, prompt: 'p', options: ['a', 'b', 'c', 'd'], answer: ans, difficulty: 'easy', hint: 'h', value: 1 });
  g.loadQuestions([mk('1', 'a'), mk('2', 'b'), mk('3', 'a')]);
  g.submitAnswer('a'); // correct
  assert.equal(g.viewScore(), 1);
  g.submitAnswer('c'); // wrong
  assert.equal(g.viewScore(), 1);
  g.submitAnswer('a'); // correct
  assert.equal(g.viewScore(), 2);
  // new session resets
  g.play();
  assert.equal(g.viewScore(), 0);
});

// ---------------------------------------------------------------------------
// Local JSON persistence tests
// ---------------------------------------------------------------------------
test('data loads cleanly from disk', () => {
  const questions = store.loadQuestions();
  assert.ok(Array.isArray(questions));
  assert.ok(questions.length > 0);
});

test('add/edit/delete persist and reload reads updated data', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'spacefractions-'));
  process.env.SPACE_FRACTIONS_DATA_DIR = tmp;
  try {
    // Seed with one question.
    store.saveStore({ questions: [], bestScores: [] });
    store.addQuestion({ id: 't1', prompt: 'p', options: ['a', 'b', 'c', 'd'], answer: 'a', difficulty: 'easy', hint: 'h', value: 1 });

    let reloaded = store.loadQuestions();
    assert.equal(reloaded.length, 1);

    store.editQuestion('t1', { prompt: 'edited' });
    reloaded = store.loadQuestions();
    assert.equal(reloaded[0].prompt, 'edited');

    store.addQuestion({ id: 't2', prompt: 'p2', options: ['a', 'b', 'c', 'd'], answer: 'b', difficulty: 'easy', hint: 'h', value: 1 });
    reloaded = store.loadQuestions();
    assert.equal(reloaded.length, 2);

    store.deleteQuestion('t1');
    reloaded = store.loadQuestions();
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].id, 't2');
  } finally {
    delete process.env.SPACE_FRACTIONS_DATA_DIR;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('best scores persist and reload', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'spacefractions-'));
  process.env.SPACE_FRACTIONS_DATA_DIR = tmp;
  try {
    store.saveStore({ questions: [], bestScores: [] });
    store.addBestScore({ score: 7, total: 10, difficulty: 'easy', date: '2024-01-01' });
    assert.equal(store.loadBestScores().length, 1);
    assert.equal(store.loadBestScores()[0].score, 7);
  } finally {
    delete process.env.SPACE_FRACTIONS_DATA_DIR;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Deliverable existence tests
// ---------------------------------------------------------------------------
const deliverables = [
  'architecture.md',
  'openapi.yaml',
  'internal.proto',
  'k8s/spacefractions-deployment.yaml',
  'sql/game_ddl.sql',
  'traceability_matrix.csv',
  'sql/question_ddl.sql',
  'package.json',
  'main.js',
  'preload.js',
  'renderer/index.html',
  'renderer/styles.css',
  'renderer/app.js',
  'src/domain.js',
  'src/store.js',
  'data/store.json',
  'Dockerfile',
  'README.md',
];

test('all deliverables exist and are non-empty', () => {
  for (const f of deliverables) {
    const p = path.join(ROOT, f);
    assert.ok(fs.existsSync(p), `missing ${f}`);
    const stat = fs.statSync(p);
    assert.ok(stat.size > 0, `empty ${f}`);
  }
});
