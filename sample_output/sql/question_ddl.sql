-- Space Fractions: question-related PostgreSQL schema.

CREATE TABLE IF NOT EXISTS questions (
    id          TEXT PRIMARY KEY,
    prompt      TEXT NOT NULL CHECK (length(prompt) > 0),
    options     JSONB NOT NULL CHECK (jsonb_array_length(options) = 4),
    answer      TEXT NOT NULL,
    difficulty  TEXT NOT NULL
                CHECK (difficulty IN ('easy', 'medium', 'hard')),
    hint        TEXT NOT NULL CHECK (length(hint) > 0),
    value       DOUBLE PRECISION NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admins (
    id          TEXT PRIMARY KEY,
    username    TEXT NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A question-change audit log, linking Admin -> Question.
CREATE TABLE IF NOT EXISTS question_audit (
    id          BIGSERIAL PRIMARY KEY,
    question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    admin_id    TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    action      TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete')),
    changed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_questions_difficulty ON questions(difficulty);
CREATE INDEX IF NOT EXISTS idx_questions_answer ON questions(answer);
CREATE INDEX IF NOT EXISTS idx_question_audit_question ON question_audit(question_id);
CREATE INDEX IF NOT EXISTS idx_question_audit_admin ON question_audit(admin_id);
