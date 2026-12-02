//! POST /api/run: start (or resume) today's run for this browser's player id.
//! Opens the next prompt if none is open (after a short countdown) and returns
//! it with its remaining time, or the finished result.

use chrono::Utc;
use krillion::{day, db, game, http};
use vercel_runtime::{run, service_fn, Error, Request, Response, ResponseBody};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(req: Request) -> Result<Response<ResponseBody>, Error> {
    if req.method() != "POST" {
        return http::error(405, "use POST");
    }
    let Some(player) = game::player_id(&req) else {
        return http::error(400, "missing x-player-id");
    };
    let pool = match db::pool().await {
        Ok(p) => p,
        Err(e) => {
            eprintln!("database unavailable: {e}");
            return http::error(503, "database unavailable");
        }
    };
    let date = day::daily_date(Utc::now());
    let ready: i64 = sqlx::query_scalar("SELECT count(*) FROM prompts WHERE day = $1")
        .bind(date)
        .fetch_one(pool)
        .await?;
    if ready < game::PROMPTS_PER_DAY as i64 {
        return http::error(404, "today's prompts aren't ready yet");
    }
    game::ensure_player(pool, player).await?;
    let run_id = game::ensure_run(pool, player, date).await?;
    let state = game::advance(pool, run_id, true).await?;
    http::json(200, &state)
}
