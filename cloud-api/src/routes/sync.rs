/// Sync endpoints — used by the desktop app's background sync engine.
/// Pull returns ALL changes since a timestamp (including soft-deleted items).
/// Push applies incoming changes with last-modified-wins conflict resolution.
use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::Json,
    Extension,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::Row;
use crate::{auth::AuthUser, models::{Task, Subtask}, routes::AppState};

#[derive(Deserialize)]
pub struct SinceParams {
    since: Option<String>,
}

fn row_to_sync_task(row: &sqlx::postgres::PgRow) -> anyhow::Result<Task> {
    Ok(Task {
        id: row.try_get("id")?,
        title: row.try_get("title")?,
        description: row.try_get("description")?,
        notes: row.try_get("notes")?,
        completed: row.try_get("completed")?,
        status: row.try_get("status")?,
        priority: row.try_get("priority")?,
        is_top_priority: row.try_get("is_top_priority")?,
        due_date: row.try_get("due_date")?,
        due_time: row.try_get("due_time")?,
        estimated_duration: row.try_get::<i32, _>("estimated_duration")? as i64,
        tag: row.try_get("tag")?,
        subtasks: vec![],
        created_at: row.try_get("created_at")?,
        updated_at: row.try_get("updated_at")?,
        completed_at: row.try_get("completed_at")?,
        deleted_at: row.try_get("deleted_at")?,
    })
}

fn row_to_sync_subtask(row: &sqlx::postgres::PgRow) -> anyhow::Result<Subtask> {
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

// ─── GET /api/sync/tasks?since={timestamp} ────────────────────────────────────

pub async fn pull_tasks(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Query(params): Query<SinceParams>,
) -> Result<Json<Value>, StatusCode> {
    let since = params.since.as_deref().unwrap_or("1970-01-01T00:00:00Z");

    let rows = sqlx::query(
        "SELECT id, title, description, notes, completed, status, priority, is_top_priority,
                due_date, due_time, estimated_duration, tag, created_at, updated_at,
                completed_at, deleted_at
         FROM tasks WHERE user_id=$1 AND updated_at > $2
         ORDER BY updated_at ASC",
    )
    .bind(&auth.user_id)
    .bind(since)
    .fetch_all(&state.pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let tasks: Vec<Task> = rows.iter().filter_map(|r| row_to_sync_task(r).ok()).collect();
    Ok(Json(json!(tasks)))
}

// ─── POST /api/sync/push ──────────────────────────────────────────────────────

pub async fn push_tasks(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let tasks = body.get("tasks")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut applied = 0usize;
    for task_val in &tasks {
        let incoming: Task = match serde_json::from_value(task_val.clone()) {
            Ok(t) => t,
            Err(_) => continue,
        };

        // Check if it exists in the cloud
        let existing_updated: Option<String> = sqlx::query(
            "SELECT updated_at FROM tasks WHERE id = $1"
        )
        .bind(&incoming.id)
        .fetch_optional(&state.pool)
        .await
        .map(|opt| opt.and_then(|r| r.try_get::<String, _>("updated_at").ok()))
        .unwrap_or(None);

        match existing_updated {
            None => {
                // New task — insert
                sqlx::query(
                    "INSERT INTO tasks
                     (id,user_id,title,description,notes,completed,status,priority,is_top_priority,
                      due_date,due_time,estimated_duration,tag,created_at,updated_at,completed_at,deleted_at)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)",
                )
                .bind(&incoming.id)
                .bind(&auth.user_id)
                .bind(&incoming.title)
                .bind(&incoming.description)
                .bind(&incoming.notes)
                .bind(incoming.completed)
                .bind(&incoming.status)
                .bind(&incoming.priority)
                .bind(incoming.is_top_priority)
                .bind(&incoming.due_date)
                .bind(&incoming.due_time)
                .bind(incoming.estimated_duration as i32)
                .bind(&incoming.tag)
                .bind(&incoming.created_at)
                .bind(&incoming.updated_at)
                .bind(&incoming.completed_at)
                .bind(&incoming.deleted_at)
                .execute(&state.pool)
                .await
                .ok();
                applied += 1;
            }
            Some(server_updated) => {
                // Only overwrite if incoming is strictly newer
                if incoming.updated_at > server_updated {
                    sqlx::query(
                        "UPDATE tasks SET title=$2,description=$3,notes=$4,completed=$5,status=$6,
                         priority=$7,is_top_priority=$8,due_date=$9,due_time=$10,
                         estimated_duration=$11,tag=$12,updated_at=$13,completed_at=$14,
                         deleted_at=$15 WHERE id=$1"
                    )
                    .bind(&incoming.id)
                    .bind(&incoming.title)
                    .bind(&incoming.description)
                    .bind(&incoming.notes)
                    .bind(incoming.completed)
                    .bind(&incoming.status)
                    .bind(&incoming.priority)
                    .bind(incoming.is_top_priority)
                    .bind(&incoming.due_date)
                    .bind(&incoming.due_time)
                    .bind(incoming.estimated_duration as i32)
                    .bind(&incoming.tag)
                    .bind(&incoming.updated_at)
                    .bind(&incoming.completed_at)
                    .bind(&incoming.deleted_at)
                    .execute(&state.pool)
                    .await
                    .ok();
                    applied += 1;
                }
            }
        }
    }

    Ok(Json(json!({ "applied": applied })))
}

// ─── GET /api/sync/subtasks?since={timestamp} ─────────────────────────────────

pub async fn pull_subtasks(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Query(params): Query<SinceParams>,
) -> Result<Json<Value>, StatusCode> {
    let since = params.since.as_deref().unwrap_or("1970-01-01T00:00:00Z");

    let rows = sqlx::query(
        "SELECT id, task_id, title, completed, sort_order, created_at, updated_at, deleted_at
         FROM subtasks WHERE user_id=$1 AND updated_at > $2
         ORDER BY updated_at ASC",
    )
    .bind(&auth.user_id)
    .bind(since)
    .fetch_all(&state.pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let subtasks: Vec<Subtask> = rows.iter()
        .filter_map(|r| row_to_sync_subtask(r).ok())
        .collect();
    Ok(Json(json!(subtasks)))
}

// ─── POST /api/sync/subtasks/push ────────────────────────────────────────────

pub async fn push_subtasks(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let subtasks = body.get("subtasks")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let mut applied = 0usize;
    for sub_val in &subtasks {
        let incoming: Subtask = match serde_json::from_value(sub_val.clone()) {
            Ok(s) => s,
            Err(_) => continue,
        };

        let existing_updated: Option<String> = sqlx::query(
            "SELECT updated_at FROM subtasks WHERE id = $1"
        )
        .bind(&incoming.id)
        .fetch_optional(&state.pool)
        .await
        .map(|opt| opt.and_then(|r| r.try_get::<String, _>("updated_at").ok()))
        .unwrap_or(None);

        match existing_updated {
            None => {
                sqlx::query(
                    "INSERT INTO subtasks
                     (id,task_id,user_id,title,completed,sort_order,created_at,updated_at,deleted_at)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
                )
                .bind(&incoming.id)
                .bind(&incoming.task_id)
                .bind(&auth.user_id)
                .bind(&incoming.title)
                .bind(incoming.completed)
                .bind(incoming.sort_order as i32)
                .bind(&incoming.created_at)
                .bind(&incoming.updated_at)
                .bind(&incoming.deleted_at)
                .execute(&state.pool)
                .await
                .ok();
                applied += 1;
            }
            Some(server_updated) => {
                if incoming.updated_at > server_updated {
                    sqlx::query(
                        "UPDATE subtasks SET title=$2,completed=$3,sort_order=$4,
                         updated_at=$5,deleted_at=$6 WHERE id=$1"
                    )
                    .bind(&incoming.id)
                    .bind(&incoming.title)
                    .bind(incoming.completed)
                    .bind(incoming.sort_order as i32)
                    .bind(&incoming.updated_at)
                    .bind(&incoming.deleted_at)
                    .execute(&state.pool)
                    .await
                    .ok();
                    applied += 1;
                }
            }
        }
    }

    Ok(Json(json!({ "applied": applied })))
}
