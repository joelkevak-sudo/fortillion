//! GET /api/health: liveness check that also confirms the database answers.

use krillion::{db, http};
use vercel_runtime::{run, service_fn, Error, Request, Response, ResponseBody};

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(service_fn(handler)).await
}

async fn handler(_req: Request) -> Result<Response<ResponseBody>, Error> {
    let database = match db::pool().await {
        Ok(pool) => match sqlx::query_scalar::<_, i32>("SELECT 1").fetch_one(pool).await {
            Ok(_) => "ok",
            Err(_) => "unreachable",
        },
        Err(_) => "not configured",
    };
    http::json(200, &serde_json::json!({ "status": "ok", "runtime": "rust", "database": database }))
}
