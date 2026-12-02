//! POST /api/answer {run_id, slot, text}: check an answer, build the tower,
//! and return the result. The next prompt opens only when the player asks
//! for it (POST /api/run), so reading the result card costs no time.
//! A guess that isn't on the list keeps the prompt open (unlimited guesses
//! until the 25s run out). An empty `text` means the timer ran out.

use krillion::{body, db, game, http};
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use vercel_runtime::{run, service_fn, Error, Request, Response, ResponseBody};

#[derive(Deserialize)]
struct AnswerIn {
    run_id: Uuid,
    slot: i16,
    text: String,
}

#[derive(Serialize)]
struct AnswerOut {
    correct: bool,
    /// True when the guess wasn't on the list and the prompt is still open.
    keep_going: bool,
    answer: Option<String>,
    /// Share of players who gave this answer, 0..1.
    share: f64,
    height: i16,
    /// The answer most players gave, for the result card.
    top_answer: Option<String>,
    state: game::RunState,
}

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
    let Some(input) = body::json::<AnswerIn>(req).await else {
        return http::error(400, "expected {run_id, slot, text}");
    };
    let pool = match db::pool().await {
        Ok(p) => p,
        Err(e) => {
            eprintln!("database unavailable: {e}");
            return http::error(503, "database unavailable");
        }
    };
    let (answer, share, height, keep_going) = match game::submit(pool, player, input.run_id, input.slot, &input.text).await? {
        Ok(game::Outcome::Correct { answer, share, height }) => (Some(answer), share, height, false),
        Ok(game::Outcome::Wrong) => (None, 0.0, 0, true),
        Ok(game::Outcome::GaveUp) | Err(game::AnswerError::TooLate) => (None, 0.0, 0, false),
        Err(game::AnswerError::NotYourRun) => return http::error(404, "run not found"),
        Err(game::AnswerError::NotOpen) => return http::error(409, "that prompt isn't open"),
    };
    let state = game::advance(pool, input.run_id, false).await?;
    let top_answer = if keep_going { None } else { game::top_answer(pool, input.run_id, input.slot).await? };
    http::json(200, &AnswerOut { correct: answer.is_some(), keep_going, answer, share, height, top_answer, state })
}
