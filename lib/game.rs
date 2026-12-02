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
/// The 3-2-1 countdown the client plays before a prompt; its clock starts after.
pub const COUNTDOWN_MS: i64 = 2400;

#[derive(Serialize)]
pub struct PromptView {
    pub slot: i16,
    pub text: String,
    pub tier: String,
    pub icon: String,
    pub seconds_left: i64,
    /// Milliseconds left on the clock (counted from the end of the countdown).
    pub ms_left: i64,
    /// Milliseconds of countdown still to play before the clock starts.
    pub starts_in_ms: i64,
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
    /// How today's players did, once this run is finished (end screen).
    pub stats: Option<DayStats>,
}

/// Today's spread of total heights, for the end screen's bell curve.
#[derive(Serialize)]
pub struct DayStats {
    /// Real players who have finished today.
    pub players: i64,
    /// This run is in the top `top_pct`% of today's builds (1 = best).
    pub top_pct: i64,
    /// Players per bucket of `bucket_size` floors; the last bucket is "and up".
    pub buckets: Vec<f64>,
    pub bucket_size: i32,
    pub your_bucket: usize,
}

/// Until enough people have played, the curve and the percentage are
/// blended with this many imaginary players spread around a typical score
/// (like the answer seeds). Real players outweigh them quickly.
const SEED_PLAYERS: f64 = 300.0;
const SEED_MEAN: f64 = 65.0;
const SEED_SD: f64 = 22.0;
const BUCKET: i32 = 10;
const BUCKETS: usize = 16; // 0-9, 10-19, ... 150+

fn normal_cdf(x: f64) -> f64 {
    // Abramowitz-Stegun 7.1.26, plenty for a histogram.
    let z = x.abs() / std::f64::consts::SQRT_2;
    let t = 1.0 / (1.0 + 0.3275911 * z);
    let y = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * (-z * z).exp();
    if x >= 0.0 { 0.5 * (1.0 + y) } else { 0.5 * (1.0 - y) }
}

fn seed_above(total: f64) -> f64 {
    SEED_PLAYERS * (1.0 - normal_cdf((total - SEED_MEAN) / SEED_SD))
}

async fn day_stats(tx: &mut Transaction<'_, Postgres>, run: Uuid, day: NaiveDate, mine: i32) -> Result<DayStats, sqlx::Error> {
    let totals: Vec<i32> = sqlx::query_scalar("SELECT total_height FROM runs WHERE day = $1 AND finished_at IS NOT NULL AND id <> $2")
        .bind(day)
        .bind(run)
        .fetch_all(&mut **tx)
        .await?;
    let bucket_of = |h: i32| ((h.max(0) / BUCKET) as usize).min(BUCKETS - 1);
    let mut buckets: Vec<f64> = (0..BUCKETS)
        .map(|i| {
            let lo = (i as i32 * BUCKET) as f64 - 0.5;
            let hi = if i == BUCKETS - 1 { f64::INFINITY } else { lo + BUCKET as f64 };
            seed_above(lo) - if hi.is_finite() { seed_above(hi) } else { 0.0 }
        })
        .collect();
    for &t in &totals {
        buckets[bucket_of(t)] += 1.0;
    }
    buckets[bucket_of(mine)] += 1.0;
    let above = totals.iter().filter(|&&t| t > mine).count() as f64 + seed_above(mine as f64 + 0.5);
    let everyone = totals.len() as f64 + 1.0 + SEED_PLAYERS;
    let top_pct = (((above + 1.0) / everyone) * 100.0).ceil().clamp(1.0, 100.0) as i64;
    Ok(DayStats { players: totals.len() as i64 + 1, top_pct, buckets, bucket_size: BUCKET, your_bucket: bucket_of(mine) })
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
/// the open prompt or the finished result. With `open_next`, the next prompt
/// is opened if none is open (its clock starts after the countdown); without
/// it, the player stays on the result of the last prompt.
pub async fn advance(pool: &PgPool, run: Uuid, open_next: bool) -> Result<RunState, sqlx::Error> {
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

    let done: i64 = sqlx::query_scalar("SELECT count(*) FROM run_answers WHERE run_id = $1 AND answered_at IS NOT NULL")
        .bind(run)
        .fetch_one(&mut *tx)
        .await?;
    let finished = done >= PROMPTS_PER_DAY as i64;

    let open_slot = match open {
        Some((slot, shown_at)) => Some((slot, shown_at)),
        None if open_next && !finished => {
            let slot = done as i16 + 1;
            let shown_at = now + chrono::Duration::milliseconds(COUNTDOWN_MS);
            sqlx::query("INSERT INTO run_answers (run_id, slot, shown_at) VALUES ($1, $2, $3)")
                .bind(run)
                .bind(slot)
                .bind(shown_at)
                .execute(&mut *tx)
                .await?;
            Some((slot, shown_at))
        }
        None => None,
    };

    let total: i32 = sqlx::query_scalar(
        "UPDATE runs SET total_height = (SELECT COALESCE(sum(height), 0) FROM run_answers WHERE run_id = $1),
                         finished_at = CASE WHEN $2 THEN COALESCE(finished_at, now()) ELSE finished_at END
         WHERE id = $1 RETURNING total_height",
    )
    .bind(run)
    .bind(finished)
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
            let ms_left = (shown_at + chrono::Duration::seconds(SECONDS_PER_PROMPT) - now)
                .num_milliseconds()
                .clamp(0, SECONDS_PER_PROMPT * 1000);
            let starts_in_ms = (shown_at - now).num_milliseconds().max(0);
            Some(PromptView { slot, text, tier, icon, seconds_left: (ms_left + 999) / 1000, ms_left, starts_in_ms })
        }
        None => None,
    };

    let results = results(&mut tx, run, day).await?;
    let stats = if finished { Some(day_stats(&mut tx, run, day, total).await?) } else { None };
    tx.commit().await?;
    Ok(RunState { run_id: run, day_number, total_height: total, finished, results, prompt, stats })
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
    if now + chrono::Duration::milliseconds(500) < shown_at {
        // Still counting down: the guess doesn't count and isn't stored.
        tx.rollback().await?;
        return Ok(Ok(Outcome::Wrong));
    }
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
        .map(|(id, c, a, seed)| Candidate {
            id: *id,
            canonical: c.clone(),
            aliases: a.clone(),
            strict: *seed <= score::WIKI_SHARE + 1e-9,
        })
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

/// The answer most players have given (seed blended with real counts), for
/// the result card's "most said" line.
pub async fn top_answer(pool: &PgPool, run: Uuid, slot: i16) -> Result<Option<String>, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT a.canonical FROM runs r
         JOIN prompts p ON p.day = r.day AND p.slot = $2
         JOIN answers a ON a.prompt_id = p.id
         LEFT JOIN answer_counts c ON c.prompt_id = p.id AND c.answer_id = a.id
         WHERE r.id = $1
         ORDER BY a.seed_share * 200 + COALESCE(c.count, 0) DESC, a.canonical
         LIMIT 1",
    )
    .bind(run)
    .bind(slot)
    .fetch_optional(pool)
    .await
}
