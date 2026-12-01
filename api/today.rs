//! GET /api/today: which daily is live right now, read from the database.

use chrono::{NaiveDate, Utc};
use krillion::{day, db, http};
use serde::Serialize;
use vercel_runtime::{run, service_fn, Error, Request, Response, ResponseBody};

#[derive(Serialize)]
struct Today {
    day_number: i32,
    date: NaiveDate,
    next_reset_utc: String,
    prompts_ready: i64,
    players_today: i64,
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(_req: Request) -> Result<Response<ResponseBody>, Error> {
    let now = Utc::now();
    let date = day::daily_date(now);

    let pool = match db::pool().await {
        Ok(pool) => pool,
        Err(e) => {
            eprintln!("database unavailable: {e}");
            return http::error(503, "database unavailable");
        }
    };

    let row: Option<(i32,)> = sqlx::query_as("SELECT day_number FROM daily_sets WHERE day = $1")
        .bind(date)
        .fetch_optional(pool)
        .await?;

    let Some((day_number,)) = row else {
        return http::error(404, "no daily scheduled for today");
    };

    let prompts_ready: i64 = sqlx::query_scalar("SELECT count(*) FROM prompts WHERE day = $1")
        .bind(date)
        .fetch_one(pool)
        .await?;
    let players_today: i64 =
        sqlx::query_scalar("SELECT count(*) FROM runs WHERE day = $1 AND finished_at IS NOT NULL")
            .bind(date)
            .fetch_one(pool)
            .await?;

    http::json(
        200,
        &Today {
            day_number,
            date,
            next_reset_utc: day::next_reset(now).to_rfc3339(),
            prompts_ready,
            players_today,
        },
    )
}
