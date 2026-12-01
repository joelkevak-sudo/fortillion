//! Small helpers for JSON responses.

use serde::Serialize;
use vercel_runtime::{Error, Response, ResponseBody};

pub fn json<T: Serialize>(status: u16, body: &T) -> Result<Response<ResponseBody>, Error> {
    Ok(Response::builder()
        .status(status)
        .header("content-type", "application/json")
        .header("cache-control", "no-store")
        .body(ResponseBody::from(serde_json::to_string(body)?))?)
}

pub fn error(status: u16, message: &str) -> Result<Response<ResponseBody>, Error> {
    json(status, &serde_json::json!({ "error": message }))
}
