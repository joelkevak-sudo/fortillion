-- Fortnite Krillion one-time setup: paste this whole file into the Neon SQL editor and run it. Safe to run more than once.

CREATE TABLE IF NOT EXISTS players (
    id             uuid PRIMARY KEY,
    clerk_user_id  text UNIQUE,
    display_name   text,
    created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS daily_sets (
    day         date PRIMARY KEY,
    day_number  integer NOT NULL UNIQUE CHECK (day_number >= 1)
);

CREATE TABLE IF NOT EXISTS prompts (
    id    bigserial PRIMARY KEY,
    day   date NOT NULL REFERENCES daily_sets(day),
    slot  smallint NOT NULL CHECK (slot BETWEEN 1 AND 7),
    text  text NOT NULL,
    tier  text NOT NULL CHECK (tier IN ('broad', 'mid', 'niche')),
    icon  text NOT NULL,
    UNIQUE (day, slot)
);

-- The valid-answer list for each prompt. Never sent to the browser.
CREATE TABLE IF NOT EXISTS answers (
    id          bigserial PRIMARY KEY,
    prompt_id   bigint NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
    canonical   text NOT NULL,
    aliases     text[] NOT NULL DEFAULT '{}',
    seed_share  double precision NOT NULL CHECK (seed_share >= 0 AND seed_share <= 1),
    UNIQUE (prompt_id, canonical)
);

CREATE TABLE IF NOT EXISTS runs (
    id            uuid PRIMARY KEY,
    player_id     uuid NOT NULL REFERENCES players(id),
    day           date NOT NULL REFERENCES daily_sets(day),
    started_at    timestamptz NOT NULL DEFAULT now(),
    finished_at   timestamptz,
    total_height  integer NOT NULL DEFAULT 0,
    flagged       boolean NOT NULL DEFAULT false,
    UNIQUE (player_id, day)
);
CREATE INDEX IF NOT EXISTS runs_day_finished ON runs (day, total_height) WHERE finished_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS run_answers (
    run_id       uuid NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    slot         smallint NOT NULL CHECK (slot BETWEEN 1 AND 7),
    raw_text     text CHECK (char_length(raw_text) <= 40),
    answer_id    bigint REFERENCES answers(id),
    height       smallint NOT NULL DEFAULT 0 CHECK (height BETWEEN 0 AND 30),
    shown_at     timestamptz NOT NULL,
    answered_at  timestamptz,
    PRIMARY KEY (run_id, slot)
);

CREATE TABLE IF NOT EXISTS answer_counts (
    prompt_id  bigint NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
    answer_id  bigint NOT NULL REFERENCES answers(id) ON DELETE CASCADE,
    count      integer NOT NULL DEFAULT 0,
    PRIMARY KEY (prompt_id, answer_id)
);

-- Schedule a year of days. Day 1 = 2026-12-01 (UTC). Change the date below to move launch day.
INSERT INTO daily_sets (day, day_number)
SELECT (DATE '2026-12-01' + n), n + 1
FROM generate_series(0, 364) AS n
ON CONFLICT (day) DO NOTHING;
