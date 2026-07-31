mod auth;
mod config;
mod db;
mod models;
mod routes;

use axum::http::{HeaderValue, Method};
use routes::AppState;
use tower_http::cors::{AllowHeaders, CorsLayer};
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let cfg = config::Config::from_env()?;

    tracing::info!("Connecting to database...");
    let pool = db::create_pool(&cfg.database_url).await?;

    tracing::info!("Running migrations...");
    db::run_migrations(&pool).await?;

    let http_client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("TodaysMission/1.0")
        .build()?;

    let state = AppState {
        pool,
        api_key: cfg.api_key,
        api_key_user_id: cfg.api_key_user_id,
        jwt_secret: cfg.jwt_secret,
        google_client_id: cfg.google_client_id,
        google_client_secret: cfg.google_client_secret,
        github_client_id: cfg.github_client_id,
        github_client_secret: cfg.github_client_secret,
        app_url: cfg.app_url.clone(),
        http_client,
    };

    // Restrict CORS to the configured frontend origin.
    // The desktop sync engine uses X-API-Key (server-side, not a browser request),
    // so CORS restriction to the web app URL is both safe and correct.
    let cors = build_cors(&cfg.app_url);

    let app = routes::build_router(state).layer(cors);

    let addr = format!("0.0.0.0:{}", cfg.port);
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    tracing::info!("Listening on http://{}", addr);
    tracing::info!("Allowed origin: {}", cfg.app_url);

    axum::serve(listener, app).await?;
    Ok(())
}

fn build_cors(app_url: &str) -> CorsLayer {
    let origin = app_url.trim_end_matches('/');

    // Collect allowed origins: configured app URL + localhost variants for development
    let mut allowed: Vec<HeaderValue> = Vec::new();

    if let Ok(v) = HeaderValue::from_str(origin) {
        allowed.push(v);
    }

    // Always include localhost ports for local development & desktop Tauri dev server
    for local in &[
        "http://localhost:5173",
        "http://localhost:1420",
        "http://localhost:3000",
    ] {
        if *local != origin {
            if let Ok(v) = HeaderValue::from_str(local) {
                allowed.push(v);
            }
        }
    }

    CorsLayer::new()
        .allow_origin(allowed)
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers(AllowHeaders::any())
        .max_age(std::time::Duration::from_secs(3600))
}
