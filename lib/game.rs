//! The daily run: serving prompts one at a time, checking answers and
//! building the tower. Prompts are only revealed when their timer starts,
//! and the server keeps the clock, so the 25 seconds can't be stretched.

use crate::score::{self, Candidate};
use chrono::{DateTime, NaiveDate, Utc};
use serde::Serialize;
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

pub const PROMPTS_PER_DAY: i16 = 7;
pub const SECONDS_PER_PROMPT: i64 = 25;
/// Extra seconds allowed for network lag before an answer counts as late.
pub const GRACE_SECONDS: i64 = 3;

#[derive(Serialize)]
pub struct PromptView {
    pub slot: i16,
    pub text: String,
    pub tier: String,
    pub icon: String,
    pub seconds_left: i64,
}

#[derive(Serialize)]
pub struct SlotResult {
    pub slot: i16,
    pub prompt: String,
    pub icon: String,
    pub typed: Option<String>,
    pub answer: Option<String>,
    pub height: i16,
}

#[derive(Serialize)]
pub struct RunState {
    pub run_id: Uuid,
    pub day_number: i32,
    pub total_height: i32,
    pub results: Vec<SlotResult>,
    pub prompt: Option<PromptView>,
    pub finished: bool,
}

/// Reads the anonymous player id the browser keeps in localStorage.
pub fn player_id(req: &vercel_runtime::Request) -> Option<Uuid> {
    req.headers()
        .get("x-player-id")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| Uuid::parse_str(v).ok())
}

pub async fn ensure_player(pool: &PgPool, id: Uuid) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO players (id) VALUES ($1) ON CONFLICT (id) DO NOTHING")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

/// Finds or creates today's run for this player.
pub async fn ensure_run(pool: &PgPool, player: Uuid, day: NaiveDate) -> Result<Uuid, sqlx::Error> {
    sqlx::query("INSERT INTO runs (id, player_id, day) VALUES ($1, $2, $3) ON CONFLICT (player_id, day) DO NOTHING")
        .bind(Uuid::new_v4())
        .bind(player)
        .bind(day)
        .execute(pool)
        .await?;
    sqlx::query_scalar("SELECT id FROM runs WHERE player_id = $1 AND day = $2")
        .bind(player)
        .bind(day)
        .fetch_one(pool)
        .await
}

fn deadline(shown_at: DateTime<Utc>) -> DateTime<Utc> {
    shown_at + chrono::Duration::seconds(SECONDS_PER_PROMPT + GRACE_SECONDS)
}

/// Marks any prompt whose time has run out as answered with zero height.
async fn expire_overdue(tx: &mut Transaction<'_, Postgres>, run: Uuid, now: DateTime<Utc>) -> Result<(), sqlx::Error> {
    sqlx::query(
        "UPDATE run_answers SET answered_at = $2, height = 0
         WHERE run_id = $1 AND answered_at IS NULL
           AND shown_at + make_interval(secs => $3) < $2",
    )
    .bind(run)
    .bind(now)
    .bind((SECONDS_PER_PROMPT + GRACE_SECONDS) as f64)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Brings the run up to date and returns what the player should see now:
/// the open prompt (starting its timer if needed) or the finished result.
pub async fn advance(pool: &PgPool, run: Uuid) -> Result<RunState, sqlx::Error> {
    let now = Utc::now();
    let mut tx = pool.begin().await?;
    // Lock the run so two tabs can't race each other.
    let (day, day_number): (NaiveDate, i32) = sqlx::query_as(
        "SELECT r.day, d.day_number FROM runs r JOIN daily_sets d ON d.day = r.day WHERE r.id = $1 FOR UPDATE OF r",
    )
    .bind(run)
    .fetch_one(&mut *tx)
    .await?;

    expire_overdue(&mut tx, run, now).await?;

    let open: Option<(i16, DateTime<Utc>)> = sqlx::query_as(
        "SELECT slot, shown_at FROM run_answers WHERE run_id = $1 AND answered_at IS NULL ORDER BY slot LIMIT 1",
    )
    .bind(run)
    .fetch_optional(&mut *tx)
    .await?;

    let open_slot = match open {
        Some((slot, shown_at)) => Some((slot, shown_at)),
        None => {
            let done: i64 = sqlx::query_scalar("SELECT count(*) FROM run_answers WHERE run_id = $1")
                .bind(run)
                .fetch_one(&mut *tx)
                .await?;
            if done < PROMPTS_PER_DAY as i64 {
                let slot = done as i16 + 1;
                sqlx::query("INSERT INTO run_answers (run_id, slot, shown_at) VALUES ($1, $2, $3)")
                    .bind(run)
                    .bind(slot)
                    .bind(now)
                    .execute(&mut *tx)
                    .await?;
                Some((slot, now))
            } else {
                None
            }
        }
    };

    let total: i32 = sqlx::query_scalar(
        "UPDATE runs SET total_height = (SELECT COALESCE(sum(height), 0) FROM run_answers WHERE run_id = $1),
                         finished_at = CASE WHEN $2 THEN COALESCE(finished_at, now()) ELSE finished_at END
         WHERE id = $1 RETURNING total_height",
    )
    .bind(run)
    .bind(open_slot.is_none())
    .fetch_one(&mut *tx)
    .await?;

    let prompt = match open_slot {
        Some((slot, shown_at)) => {
            let (text, tier, icon): (String, String, String) =
                sqlx::query_as("SELECT text, tier, icon FROM prompts WHERE day = $1 AND slot = $2")
                    .bind(day)
                    .bind(slot)
                    .fetch_one(&mut *tx)
                    .await?;
            let left = (shown_at + chrono::Duration::seconds(SECONDS_PER_PROMPT) - now).num_seconds();
            Some(PromptView { slot, text, tier, icon, seconds_left: left.clamp(0, SECONDS_PER_PROMPT) })
        }
        None => None,
    };

    let results = results(&mut tx, run, day).await?;
    tx.commit().await?;
    Ok(RunState { run_id: run, day_number, total_height: total, finished: prompt.is_none(), results, prompt })
}

async fn results(tx: &mut Transaction<'_, Postgres>, run: Uuid, day: NaiveDate) -> Result<Vec<SlotResult>, sqlx::Error> {
    let rows: Vec<(i16, String, String, Option<String>, Option<String>, i16)> = sqlx::query_as(
        "SELECT ra.slot, p.text, p.icon, ra.raw_text, a.canonical, ra.height
         FROM run_answers ra
         JOIN prompts p ON p.day = $2 AND p.slot = ra.slot
         LEFT JOIN answers a ON a.id = ra.answer_id
         WHERE ra.run_id = $1 AND ra.answered_at IS NOT NULL
         ORDER BY ra.slot",
    )
    .bind(run)
    .bind(day)
    .fetch_all(&mut **tx)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(slot, prompt, icon, typed, answer, height)| SlotResult { slot, prompt, icon, typed, answer, height })
        .collect())
}

pub enum AnswerError {
    NotYourRun,
    NotOpen,
    TooLate,
}

/// What happened to one guess. Wrong guesses leave the prompt open, Krillion
/// style: keep guessing until you hit a valid answer or the clock runs out.
pub enum Outcome {
    Correct { answer: String, share: f64, height: i16 },
    Wrong,
    /// Empty guess = the player's timer ran out; the prompt closes with 0.
    GaveUp,
}

/// Records an answer for the open slot. Returns the matched answer name
/// (None if not on the list), its share of players, and the blocks built.
pub async fn submit(
    pool: &PgPool,
    player: Uuid,
    run: Uuid,
    slot: i16,
    typed: &str,
) -> Result<Result<Outcome, AnswerError>, sqlx::Error> {
    let now = Utc::now();
    let typed: String = typed.trim().chars().take(40).collect();
    let mut tx = pool.begin().await?;

    let owner: Option<(Uuid, NaiveDate)> =
        sqlx::query_as("SELECT player_id, day FROM runs WHERE id = $1 FOR UPDATE")
            .bind(run)
            .fetch_optional(&mut *tx)
            .await?;
    let Some((owner, day)) = owner else { return Ok(Err(AnswerError::NotYourRun)) };
    if owner != player {
        return Ok(Err(AnswerError::NotYourRun));
    }

    let shown: Option<DateTime<Utc>> = sqlx::query_scalar(
        "SELECT shown_at FROM run_answers WHERE run_id = $1 AND slot = $2 AND answered_at IS NULL",
    )
    .bind(run)
    .bind(slot)
    .fetch_optional(&mut *tx)
    .await?;
    let Some(shown_at) = shown else { return Ok(Err(AnswerError::NotOpen)) };
    if now > deadline(shown_at) {
        expire_overdue(&mut tx, run, now).await?;
        tx.commit().await?;
        return Ok(Err(AnswerError::TooLate));
    }

    let prompt_id: i64 = sqlx::query_scalar("SELECT id FROM prompts WHERE day = $1 AND slot = $2")
        .bind(day)
        .bind(slot)
        .fetch_one(&mut *tx)
        .await?;
    let rows: Vec<(i64, String, Vec<String>, f64)> =
        sqlx::query_as("SELECT id, canonical, aliases, seed_share FROM answers WHERE prompt_id = $1")
            .bind(prompt_id)
            .fetch_all(&mut *tx)
            .await?;
    let candidates: Vec<Candidate> = rows
        .iter()
        .map(|(id, c, a, _)| Candidate { id: *id, canonical: c.clone(), aliases: a.clone() })
        .collect();

    let matched = if typed.is_empty() { None } else { score::best_match(&typed, &candidates) };
    if matched.is_none() && !typed.is_empty() {
        // Not on the list: nothing is recorded and the clock keeps running.
        tx.rollback().await?;
        return Ok(Ok(Outcome::Wrong));
    }

    let (name, share, height) = match matched {
        Some(answer_id) => {
            let count: i32 = sqlx::query_scalar(
                "INSERT INTO answer_counts (prompt_id, answer_id, count) VALUES ($1, $2, 1)
                 ON CONFLICT (prompt_id, answer_id) DO UPDATE SET count = answer_counts.count + 1
                 RETURNING count",
            )
            .bind(prompt_id)
            .bind(answer_id)
            .fetch_one(&mut *tx)
            .await?;
            // Everyone who has reached this prompt today, including this player.
            let players: i64 = sqlx::query_scalar(
                "SELECT count(*) + 1 FROM run_answers ra JOIN runs r ON r.id = ra.run_id
                 WHERE r.day = $1 AND ra.slot = $2 AND ra.answered_at IS NOT NULL",
            )
            .bind(day)
            .bind(slot)
            .fetch_one(&mut *tx)
            .await?;
            let (_, canonical, _, seed) = rows.iter().find(|r| r.0 == answer_id).expect("matched id is in list");
            let p = score::share(*seed, count as i64, players);
            (Some((answer_id, canonical.clone())), p, score::height(p) as i16)
        }
        None => (None, 0.0, 0),
    };

    sqlx::query(
        "UPDATE run_answers SET raw_text = $3, answer_id = $4, height = $5, answered_at = $6
         WHERE run_id = $1 AND slot = $2",
    )
    .bind(run)
    .bind(slot)
    .bind(if typed.is_empty() { None } else { Some(typed.clone()) })
    .bind(name.as_ref().map(|(id, _)| *id))
    .bind(height)
    .bind(now)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Ok(match name {
        Some((_, answer)) => Outcome::Correct { answer, share, height },
        None => Outcome::GaveUp,
    }))
}
