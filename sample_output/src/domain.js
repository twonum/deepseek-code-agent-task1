'use strict';

// Pure business/domain logic for Space Fractions.
// No Electron or filesystem imports here so it runs cleanly under node:test.

const DIFFICULTIES = ['easy', 'medium', 'hard'];

// ---------------------------------------------------------------------------
// Game state machine
// ---------------------------------------------------------------------------
const GameState = Object.freeze({
  Playing: 'Playing',
  Paused: 'Paused',
  GameOver: 'GameOver',
});

class Game {
  constructor(id) {
    this._id = id || ('game-' + Date.now());
    this._score = 0;
    this._state = GameState.Playing;
    this._questions = [];
    this._currentIndex = 0;
    this._answered = 0;
    this._correct = 0;
  }

  play() {
    this._state = GameState.Playing;
    this._currentIndex = 0;
    this._score = 0;
    this._answered = 0;
    this._correct = 0;
  }

  viewScore() {
    return this._score;
  }

  // --- state machine API ---
  get state() { return this._state; }

  pause() {
    if (this._state === GameState.Playing) {
      this._state = GameState.Paused;
    }
    return this._state;
  }

  resume() {
    if (this._state === GameState.Paused) {
      this._state = GameState.Playing;
    }
    return this._state;
  }

  gameOver() {
    if (this._state === GameState.Playing) {
      this._state = GameState.GameOver;
    }
    return this._state;
  }

  // --- question flow ---
  loadQuestions(questions) {
    this._questions = questions.slice();
    this._currentIndex = 0;
  }

  get questions() { return this._questions; }
  get currentIndex() { return this._currentIndex; }
  get answered() { return this._answered; }
  get correct() { return this._correct; }

  currentQuestion() {
    return this._questions[this._currentIndex] || null;
  }

  submitAnswer(answer) {
    const q = this.currentQuestion();
    if (!q || this._state !== GameState.Playing) {
      return false;
    }
    this._answered += 1;
    const correct = q.isCorrect(answer);
    if (correct) {
      this._score += 1;
      this._correct += 1;
    }
    this._currentIndex += 1;
    if (this._currentIndex >= this._questions.length) {
      this._state = GameState.GameOver;
    }
    return correct;
  }

  hasNext() {
    return this._currentIndex < this._questions.length;
  }
}

// ---------------------------------------------------------------------------
// Question model
// ---------------------------------------------------------------------------
class Question {
  constructor({ id, prompt, options, answer, difficulty, hint, value }) {
    this._id = id;
    this._prompt = prompt;
    this._options = options;
    this._answer = answer;
    this._difficulty = difficulty;
    this._hint = hint;
    this._value = value; // numeric/ground-truth value used for programmatic checks
  }

  get id() { return this._id; }
  get prompt() { return this._prompt; }
  get options() { return this._options; }
  get answer() { return this._answer; }
  get difficulty() { return this._difficulty; }
  get hint() { return this._hint; }
  get value() { return this._value; }

  getPrompt() { return this._prompt; }
  getOptions() { return this._options.slice(); }

  isCorrect(candidate) {
    return String(candidate).trim() === String(this._answer).trim();
  }

  toJSON() {
    return {
      id: this._id,
      prompt: this._prompt,
      options: this._options.slice(),
      answer: this._answer,
      difficulty: this._difficulty,
      hint: this._hint,
      value: this._value,
    };
  }

  static fromJSON(obj) {
    return new Question(obj);
  }
}

// ---------------------------------------------------------------------------
// User
// ---------------------------------------------------------------------------
class User {
  constructor({ id, username }) {
    this._id = id;
    this._username = username;
    this._games = [];
  }

  get id() { return this._id; }
  get username() { return this._username; }
  get games() { return this._games; }

  playGame(game) {
    if (game instanceof Game) {
      this._games.push(game);
      game.play();
    }
  }

  viewScore(game) {
    if (game instanceof Game) {
      return game.viewScore();
    }
    return 0;
  }
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------
class Admin {
  constructor({ id, username }) {
    this._id = id;
    this._username = username;
  }

  get id() { return this._id; }
  get username() { return this._username; }

  updateQuestions(questions) {
    // Validate and normalize a list of Question objects.
    const result = [];
    for (const q of questions) {
      if (!(q instanceof Question)) {
        result.push(Question.fromJSON(q));
      } else {
        result.push(q);
      }
    }
    return result;
  }
}

module.exports = {
  DIFFICULTIES,
  GameState,
  Game,
  Question,
  User,
  Admin,
};
