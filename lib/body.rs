//! Reads a JSON request body.

use serde::de::DeserializeOwned;
use vercel_runtime::Request;

pub async fn json<T: DeserializeOwned>(req: Request) -> Option<T> {
    use http_body_util::BodyExt;
    let bytes = req.into_body().collect().await.ok()?.to_bytes();
    serde_json::from_slice(&bytes).ok()
}
