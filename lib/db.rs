//! Postgres connection pool, shared across requests in one function instance.

use sqlx::postgres::{PgPool, PgPoolOptions};
use std::time::Duration;
use tokio::sync::OnceCell;

static POOL: OnceCell<PgPool> = OnceCell::const_new();

/// Returns the shared pool, connecting on first use. Reads `DATABASE_URL`
/// (set automatically when Neon is added through the Vercel Marketplace).
pub async fn pool() -> Result<&'static PgPool, vercel_runtime::Error> {
    POOL.get_or_try_init(|| async {
        let url = std::env::var("DATABASE_URL")
            .map_err(|_| "DATABASE_URL is not set")?;
        let pool = PgPoolOptions::new()
            .max_connections(3)
            .acquire_timeout(Duration::from_secs(5))
            .connect(&url)
            .await?;
        Ok::<_, vercel_runtime::Error>(pool)
    })
    .await
}
