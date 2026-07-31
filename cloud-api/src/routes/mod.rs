pub mod analytics;
pub mod subtasks;
pub mod sync;
pub mod tasks;

use axum::{
    middleware,
    response::Json,
    routing::{get, post},
    Router,
};
use serde_json::json;
use sqlx::PgPool;
use crate::auth::{auth_middleware, me, register, login, refresh, logout,
                  google_redirect, github_redirect, google_callback, github_callback};

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub api_key: String,
    pub api_key_user_id: String,
    pub jwt_secret: String,
    pub google_client_id: Option<String>,
    pub google_client_secret: Option<String>,
    pub github_client_id: Option<String>,
    pub github_client_secret: Option<String>,
    pub app_url: String,
    pub http_client: reqwest::Client,
}

pub fn build_router(state: AppState) -> Router {
    // Auth routes — public (no middleware)
    let auth_public = Router::new()
        .route("/register", post(register))
        .route("/login", post(login))
        .route("/refresh", post(refresh))
        .route("/logout", post(logout))
        .route("/google", get(google_redirect))
        .route("/github", get(github_redirect))
        .route("/callback/google", get(google_callback))
        .route("/callback/github", get(github_callback));

    // Auth routes — protected
    let auth_protected = Router::new()
        .route("/me", get(me))
        .route_layer(middleware::from_fn_with_state(state.clone(), auth_middleware));

    // Data routes — protected
    let protected = Router::new()
        .route("/get_tasks", post(tasks::get_tasks))
        .route("/create_task", post(tasks::create_task))
        .route("/update_task", post(tasks::update_task))
        .route("/delete_task", post(tasks::delete_task))
        .route("/create_subtask", post(subtasks::create_subtask))
        .route("/toggle_subtask", post(subtasks::toggle_subtask))
        .route("/delete_subtask", post(subtasks::delete_subtask))
        .route("/get_streak", post(analytics::get_streak))
        .route("/get_daily_stats", post(analytics::get_daily_stats))
        .route("/get_analytics", post(analytics::get_analytics))
        .route("/start_focus_session", post(analytics::start_focus_session))
        .route("/end_focus_session", post(analytics::end_focus_session))
        .route("/sync/tasks", get(sync::pull_tasks))
        .route("/sync/push", post(sync::push_tasks))
        .route("/sync/subtasks", get(sync::pull_subtasks))
        .route("/sync/subtasks/push", post(sync::push_subtasks))
        .route_layer(middleware::from_fn_with_state(state.clone(), auth_middleware));

    Router::new()
        .nest("/api", protected)
        .nest("/auth", auth_public.merge(auth_protected))
        .route("/health", get(health))
        .with_state(state)
}

async fn health() -> Json<serde_json::Value> {
    Json(json!({ "ok": true, "service": "todays-mission-api" }))
}
