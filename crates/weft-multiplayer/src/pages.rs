use axum::{
    Router,
    http::header,
    response::{IntoResponse, Response},
    routing::get,
};

fn file(mime: &'static str, body: &'static [u8]) -> Response {
    (
        [
            (header::CONTENT_TYPE, mime),
            (header::CACHE_CONTROL, "no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            (
                header::CONTENT_SECURITY_POLICY,
                "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            ),
            (header::REFERRER_POLICY, "no-referrer"),
        ],
        body,
    )
        .into_response()
}

macro_rules! asset {
    ($mime:literal, $path:literal) => {
        get(|| async { file($mime, include_bytes!(concat!("../../../work/", $path))) })
    };
}

// An explicit allowlist, embedded in the executable. No local files, player
// projects or editor services are reachable through the room server.
pub fn pages() -> Router {
    Router::new()
        .route(
            "/",
            asset!("text/html; charset=utf-8", "multiplayer/index.html"),
        )
        .route("/room.css", asset!("text/css", "multiplayer/room.css"))
        .route("/room.js", asset!("text/javascript", "multiplayer/room.js"))
        .route(
            "/friends.js",
            asset!("text/javascript", "multiplayer/friends.js"),
        )
        .route(
            "/friends.css",
            asset!("text/css", "multiplayer/friends.css"),
        )
        .route("/duel.css", asset!("text/css", "src/duel.css"))
        .route("/duel.js", asset!("text/javascript", "src/duel.js"))
        .route("/duel-art.js", asset!("text/javascript", "src/duel-art.js"))
        .route("/neon.webp", asset!("image/webp", "art/neon.webp"))
        .route("/logo.svg", asset!("image/svg+xml", "art/ThinkBeyond.svg"))
}
