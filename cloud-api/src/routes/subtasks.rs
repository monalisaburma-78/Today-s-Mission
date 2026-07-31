use axum::{extract::State, http::StatusCode, response::Json, Extension};
use chrono::Local;
use serde_json::{json, Value};
use uuid::Uuid;
use sqlx::Row;
use crate::{auth::AuthUser, models::Subtask, routes::AppState};

fn row_to_subtask(row: &sqlx::postgres::PgRow) -> anyhow::Result<Subtask> {
    Ok(Subtask {
        id: row.try_get("id")?,
        task_id: row.try_get("task_id")?,
        title: row.try_get("title")?,
        completed: row.try_get("completed")?,
        sort_order: row.try_get::<i32, _>("sort_order")? as i64,
        created_at: row.try_get("created_at")?,
        updated_at: row.try_get("updated_at")?,
        deleted_at: row.try_get("deleted_at")?,
    })
}

// ─── POST /api/create_subtask ─────────────────────────────────────────────────

pub async fn create_subtask(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let task_id = body.get("taskId").and_then(|v| v.as_str()).ok_or(StatusCode::BAD_REQUEST)?;
    let title = body.get("title").and_then(|v| v.as_str()).ok_or(StatusCode::BAD_REQUEST)?;
    let sort_order = body.get("sortOrder").and_then(|v| v.as_i64()).unwrap_or(0) as i32;

    let id = Uuid::new_v4().to_string();
    let now = Local::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO subtasks (id, task_id, user_id, title, completed, sort_order, created_at, updated_at)
         VALUES ($1,$2,$3,$4,false,$5,$6,$6)",
    )
    .bind(&id)
    .bind(task_id)
    .bind(&auth.user_id)
    .bind(title)
    .bind(sort_order)
    .bind(&now)
    .execute(&state.pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let row = sqlx::query(
        "SELECT id, task_id, title, completed, sort_order, created_at, updated_at, deleted_at
         FROM subtasks WHERE id=$1",
    )
    .bind(&id)
    .fetch_one(&state.pool)
    .await
    .map_err(|_| StatusCode::NOT_FOUND)?;

    let subtask = row_to_subtask(&row).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(json!(subtask)))
}

// ─── POST /api/toggle_subtask ─────────────────────────────────────────────────

pub async fn toggle_subtask(
    State(state): State<AppState>,
    _: Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let id = body.get("id").and_then(|v| v.as_str()).ok_or(StatusCode::BAD_REQUEST)?;
    let completed = body.get("completed").and_then(|v| v.as_bool()).ok_or(StatusCode::BAD_REQUEST)?;
    let now = Local::now().to_rfc3339();

    sqlx::query("UPDATE subtasks SET completed=$1, updated_at=$2 WHERE id=$3")
        .bind(completed).bind(&now).bind(id)
        .execute(&state.pool).await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let row = sqlx::query(
        "SELECT id, task_id, title, completed, sort_order, created_at, updated_at, deleted_at
         FROM subtasks WHERE id=$1",
    )
    .bind(id)
    .fetch_one(&state.pool)
    .await
    .map_err(|_| StatusCode::NOT_FOUND)?;

    let subtask = row_to_subtask(&row).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(json!(subtask)))
}

// ─── POST /api/delete_subtask ─────────────────────────────────────────────────

pub async fn delete_subtask(
    State(state): State<AppState>,
    _: Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let id = body.get("id").and_then(|v| v.as_str()).ok_or(StatusCode::BAD_REQUEST)?;
    let now = Local::now().to_rfc3339();
    sqlx::query("UPDATE subtasks SET deleted_at=$1, updated_at=$1 WHERE id=$2")
        .bind(&now).bind(id)
        .execute(&state.pool).await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(json!({ "ok": true })))
}
