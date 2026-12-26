'use strict';

/* Space Fractions renderer logic (runs in the browser context). */

const api = window.spacefractions;

const state = {
  allQuestions: [],
  questions: [],
  index: 0,
  score: 0,
  correct: 0,
  difficulty: 'all',
  gameState: 'idle', // idle | playing | paused | gameover
  answered: false,
  advanceTimer: null,
};

// ---------------------------------------------------------------------------
// Scene navigation
// ---------------------------------------------------------------------------
function showScene(id) {
  document.querySelectorAll('.scene').forEach((el) => el.classList.remove('active'));
  const el = document.getElementById('scene-' + id);
  if (el) el.classList.add('active');
}

function bindSceneNav() {
  document.querySelectorAll('[data-scene]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.gameState === 'playing') clearAdvance();
      state.gameState = 'idle';
      showScene(btn.dataset.scene);
    });
  });
}

// ---------------------------------------------------------------------------
// SVG visuals (offline, inline)
// ---------------------------------------------------------------------------
function fractionParts(answer) {
  const s = String(answer).trim();
  if (s.includes('/')) {
    const parts = s.split('/').map(Number);
    if (parts.length === 2 && parts[1] > 0) return { num: parts[0], den: parts[1] };
  }
  return null;
}

function renderVisual(answer, value) {
  const frac = fractionParts(answer);
  if (frac) {
    const w = 360;
    const cellW = w / frac.den;
    let rects = '';
    for (let i = 0; i < frac.den; i++) {
      const fill = i < frac.num ? '#ffe66d' : '#3aa0ff';
      rects += `<rect x="${i * cellW}" y="10" width="${cellW - 4}" height="60" rx="6" fill="${fill}" />`;
    }
    return `<svg viewBox="0 0 ${w} 80" width="100%" height="90" role="img" aria-label="fraction diagram">
      <rect x="0" y="6" width="${w}" height="68" rx="8" fill="#0b1230" />
      ${rects}
      <text x="${w / 2}" y="76" text-anchor="middle" fill="#ffffff" font-size="16">${answer} = ${value}</text>
    </svg>`;
  }
  // Whole-number answers: render that many dots.
  const count = Math.min(Math.max(Math.round(Number(value)), 1), 12);
  let dots = '';
  for (let i = 0; i < count; i++) {
    const cx = 30 + (i % 6) * 50;
    const cy = 30 + Math.floor(i / 6) * 50;
    dots += `<circle cx="${cx}" cy="${cy}" r="16" fill="#ffe66d" />`;
  }
  return `<svg viewBox="0 0 360 100" width="100%" height="90" role="img" aria-label="count diagram">
    ${dots}
    <text x="180" y="95" text-anchor="middle" fill="#ffffff" font-size="16">${answer} items</text>
  </svg>`;
}

// ---------------------------------------------------------------------------
// Play flow
// ---------------------------------------------------------------------------
function startGame() {
  const diff = document.getElementById('difficulty-select').value;
  state.difficulty = diff;
  state.questions = diff === 'all'
    ? state.allQuestions.slice()
    : state.allQuestions.filter((q) => q.difficulty === diff);
  state.index = 0;
  state.score = 0;
  state.correct = 0;
  state.gameState = 'playing';
  state.answered = false;
  showScene('play');
  renderQuestion();
}

function renderQuestion() {
  const q = state.questions[state.index];
  if (!q) {
    endGame();
    return;
  }
  document.getElementById('play-difficulty').textContent = q.difficulty;
  document.getElementById('play-progress').textContent = `Question ${state.index + 1} of ${state.questions.length}`;
  document.getElementById('play-score').textContent = 'Score: ' + state.score;
  document.getElementById('question-prompt').textContent = q.prompt;
  document.getElementById('question-visual').innerHTML = renderVisual(q.answer, q.value);
  document.getElementById('hint-box').textContent = '';
  const fb = document.getElementById('feedback');
  fb.textContent = '';
  fb.className = 'feedback';

  const opts = document.getElementById('options');
  opts.innerHTML = '';
  q.options.forEach((opt) => {
    const b = document.createElement('button');
    b.className = 'option';
    b.textContent = opt;
    b.addEventListener('click', () => submitAnswer(opt, q));
    opts.appendChild(b);
  });
  state.answered = false;
}

function submitAnswer(opt, q) {
  if (state.gameState !== 'playing' || state.answered) return;
  state.answered = true;
  const correct = opt === q.answer;
  if (correct) {
    state.score += 1;
    state.correct += 1;
  }
  document.getElementById('play-score').textContent = 'Score: ' + state.score;
  const fb = document.getElementById('feedback');
  fb.textContent = correct ? 'Correct! 🎉' : 'Oops! The answer was ' + q.answer;
  fb.className = 'feedback ' + (correct ? 'good' : 'bad');

  // Highlight options.
  document.querySelectorAll('.option').forEach((b) => {
    b.disabled = true;
    if (b.textContent === q.answer) b.classList.add('correct');
    else if (b.textContent === opt && !correct) b.classList.add('wrong');
  });

  // Schedule auto-advance.
  clearAdvance();
  state.advanceTimer = setTimeout(() => {
    state.advanceTimer = null;
    state.index += 1;
    if (state.index >= state.questions.length) {
      endGame();
    } else {
      renderQuestion();
    }
  }, 1400);
}

function clearAdvance() {
  if (state.advanceTimer) {
    clearTimeout(state.advanceTimer);
    state.advanceTimer = null;
  }
}

function pauseGame() {
  if (state.gameState !== 'playing') return;
  clearAdvance(); // freeze any pending feedback/auto-advance
  state.gameState = 'paused';
  showScene('paused');
}

function resumeGame() {
  if (state.gameState !== 'paused') return;
  state.gameState = 'playing';
  showScene('play');
  renderQuestion();
}

function showHint() {
  const q = state.questions[state.index];
  if (q) document.getElementById('hint-box').textContent = 'Hint: ' + q.hint;
}

function starRating(correct, total) {
  if (total === 0) return 0;
  const pct = correct / total;
  if (pct >= 0.9) return 3;
  if (pct >= 0.6) return 2;
  if (pct >= 0.3) return 1;
  return 0;
}

function endGame() {
  clearAdvance();
  state.gameState = 'gameover';
  const total = state.questions.length;
  const stars = starRating(state.correct, total);
  document.getElementById('gameover-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  document.getElementById('gameover-score').textContent = `Score: ${state.score} / ${total}`;
  const msg = stars === 3
    ? 'Stellar work, captain! You are a fraction superstar! 🌟'
    : stars === 2
      ? 'Great job! Keep practicing to reach the stars! 🚀'
      : stars === 1
        ? 'Good try! A little more practice and you will blast off!'
        : 'Keep going! Every astronaut practices before launch.';
  document.getElementById('gameover-message').textContent = msg;

  if (api && api.addScore) {
    api.addScore({
      score: state.score,
      total,
      correct: state.correct,
      difficulty: state.difficulty,
      date: new Date().toISOString(),
    });
  }
  showScene('gameover');
}

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------
async function renderScores() {
  if (!api) return;
  const scores = await api.listScores();
  const list = document.getElementById('scores-list');
  list.innerHTML = '';
  if (!scores.length) {
    list.innerHTML = '<p class="intro-text">No scores yet. Play a game to set your first record!</p>';
    return;
  }
  scores.slice().reverse().forEach((s) => {
    const row = document.createElement('div');
    row.className = 'score-row';
    row.textContent = `${s.difficulty} — ${s.score}/${s.total} correct (${s.correct} answers)`;
    list.appendChild(row);
  });
}

// ---------------------------------------------------------------------------
// Admin CRUD
// ---------------------------------------------------------------------------
async function renderAdmin() {
  if (!api) return;
  const questions = await api.listQuestions();
  const list = document.getElementById('admin-list');
  list.innerHTML = '';
  questions.forEach((q) => {
    const row = document.createElement('div');
    row.className = 'admin-row';
    const label = document.createElement('span');
    label.textContent = `[${q.difficulty}] ${q.prompt} → ${q.answer}`;
    const controls = document.createElement('span');
    const editBtn = document.createElement('button');
    editBtn.className = 'admin-edit';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => fillAdminForm(q));
    const delBtn = document.createElement('button');
    delBtn.className = 'admin-delete';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', async () => {
      await api.deleteQuestion(q.id);
      renderAdmin();
    });
    controls.appendChild(editBtn);
    controls.appendChild(delBtn);
    row.appendChild(label);
    row.appendChild(controls);
    list.appendChild(row);
  });
}

function fillAdminForm(q) {
  document.getElementById('admin-id').value = q.id;
  document.getElementById('admin-prompt').value = q.prompt;
  document.getElementById('admin-opt1').value = q.options[0];
  document.getElementById('admin-opt2').value = q.options[1];
  document.getElementById('admin-opt3').value = q.options[2];
  document.getElementById('admin-opt4').value = q.options[3];
  document.getElementById('admin-answer').value = q.answer;
  document.getElementById('admin-difficulty').value = q.difficulty;
  document.getElementById('admin-hint').value = q.hint;
  document.getElementById('admin-value').value = q.value;
}

function resetAdminForm() {
  document.getElementById('admin-form').reset();
  document.getElementById('admin-id').value = '';
}

async function handleAdminSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('admin-id').value;
  const question = {
    prompt: document.getElementById('admin-prompt').value,
    options: [
      document.getElementById('admin-opt1').value,
      document.getElementById('admin-opt2').value,
      document.getElementById('admin-opt3').value,
      document.getElementById('admin-opt4').value,
    ],
    answer: document.getElementById('admin-answer').value,
    difficulty: document.getElementById('admin-difficulty').value,
    hint: document.getElementById('admin-hint').value,
    value: Number(document.getElementById('admin-value').value),
  };

  if (id) {
    await api.editQuestion({ id, updates: question });
  } else {
    question.id = 'q' + Date.now();
    await api.addQuestion(question);
  }
  resetAdminForm();
  renderAdmin();
  // Reload questions into game state.
  state.allQuestions = await api.listQuestions();
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
async function init() {
  bindSceneNav();

  document.getElementById('btn-start').addEventListener('click', () => showScene('menu'));
  document.getElementById('btn-play').addEventListener('click', startGame);
  document.getElementById('btn-pause').addEventListener('click', pauseGame);
  document.getElementById('btn-resume').addEventListener('click', resumeGame);
  document.getElementById('btn-hint').addEventListener('click', showHint);
  document.getElementById('btn-replay').addEventListener('click', startGame);

  document.getElementById('btn-view-scores').addEventListener('click', renderScores);
  document.getElementById('btn-view-help').addEventListener('click', () => showScene('help'));
  document.getElementById('btn-admin').addEventListener('click', () => { renderAdmin(); showScene('admin'); });

  document.getElementById('admin-form').addEventListener('submit', handleAdminSubmit);
  document.getElementById('admin-reset').addEventListener('click', resetAdminForm);

  if (api) {
    state.allQuestions = await api.listQuestions();
  }

  showScene('intro');
}

document.addEventListener('DOMContentLoaded', init);
