use axum::{extract::State, http::StatusCode, response::Json, Extension};
use chrono::Local;
use serde_json::{json, Value};
use uuid::Uuid;
use sqlx::Row;
use crate::{auth::AuthUser, models::{Task, TaskInput, Subtask}, routes::AppState};

// ─── Row helpers ──────────────────────────────────────────────────────────────

fn row_to_task(row: &sqlx::postgres::PgRow) -> anyhow::Result<Task> {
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

async fn load_subtasks(pool: &sqlx::PgPool, task_id: &str) -> Vec<Subtask> {
    sqlx::query(
        "SELECT id, task_id, title, completed, sort_order, created_at, updated_at, deleted_at
         FROM subtasks WHERE task_id=$1 AND deleted_at IS NULL ORDER BY sort_order, id",
    )
    .bind(task_id)
    .fetch_all(pool)
    .await
    .unwrap_or_default()
    .iter()
    .filter_map(|r| row_to_subtask(r).ok())
    .collect()
}

// ─── POST /api/get_tasks ──────────────────────────────────────────────────────

pub async fn get_tasks(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let date = body.get("date").and_then(|v| v.as_str()).unwrap_or("").to_string();

    let rows = sqlx::query(
        "SELECT id, title, description, notes, completed, status, priority, is_top_priority,
                due_date, due_time, estimated_duration, tag, created_at, updated_at,
                completed_at, deleted_at
         FROM tasks
         WHERE user_id=$1 AND (due_date=$2 OR due_date='') AND deleted_at IS NULL
         ORDER BY is_top_priority DESC, due_time ASC, created_at ASC",
    )
    .bind(&auth.user_id)
    .bind(&date)
    .fetch_all(&state.pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let mut tasks: Vec<Task> = rows.iter().filter_map(|r| row_to_task(r).ok()).collect();
    for task in &mut tasks {
        task.subtasks = load_subtasks(&state.pool, &task.id).await;
    }

    Ok(Json(json!(tasks)))
}

// ─── POST /api/create_task ────────────────────────────────────────────────────

pub async fn create_task(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let input_val = body.get("input").cloned().unwrap_or(body.clone());
    let input: TaskInput = serde_json::from_value(input_val).map_err(|_| StatusCode::BAD_REQUEST)?;

    let id = Uuid::new_v4().to_string();
    let now = Local::now().to_rfc3339();
    let today = Local::now().format("%Y-%m-%d").to_string();
    let status = input.status.as_deref().unwrap_or("todo");

    sqlx::query(
        "INSERT INTO tasks
         (id, user_id, title, description, notes, completed, status, priority, is_top_priority,
          due_date, due_time, estimated_duration, tag, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,false,$6,$7,$8,$9,$10,$11,$12,$13,$13)",
    )
    .bind(&id)
    .bind(&auth.user_id)
    .bind(input.title.as_deref().unwrap_or(""))
    .bind(input.description.as_deref().unwrap_or(""))
    .bind(input.notes.as_deref().unwrap_or(""))
    .bind(status)
    .bind(input.priority.as_deref().unwrap_or("medium"))
    .bind(input.is_top_priority.unwrap_or(false))
    .bind(input.due_date.as_deref().unwrap_or(&today))
    .bind(input.due_time.as_deref().unwrap_or(""))
    .bind(input.estimated_duration.unwrap_or(30) as i32)
    .bind(input.tag.as_deref().unwrap_or(""))
    .bind(&now)
    .execute(&state.pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    get_task_by_id(&state.pool, &id).await
}

// ─── POST /api/update_task ────────────────────────────────────────────────────

pub async fn update_task(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let id = body.get("id").and_then(|v| v.as_str()).ok_or(StatusCode::BAD_REQUEST)?.to_string();
    let input_val = body.get("input").cloned().unwrap_or(body.clone());
    let input: TaskInput = serde_json::from_value(input_val).map_err(|_| StatusCode::BAD_REQUEST)?;
    let now = Local::now().to_rfc3339();

    macro_rules! update_field {
        ($col:literal, $val:expr) => {
            if let Some(v) = $val {
                sqlx::query(concat!("UPDATE tasks SET ", $col, "=$1, updated_at=$2 WHERE id=$3"))
                    .bind(v).bind(&now).bind(&id)
                    .execute(&state.pool).await
                    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
            }
        };
    }

    update_field!("title",              input.title.as_deref());
    update_field!("description",        input.description.as_deref());
    update_field!("notes",              input.notes.as_deref());
    update_field!("priority",           input.priority.as_deref());
    update_field!("due_date",           input.due_date.as_deref());
    update_field!("due_time",           input.due_time.as_deref());
    update_field!("tag",                input.tag.as_deref());

    if let Some(is_top) = input.is_top_priority {
        sqlx::query("UPDATE tasks SET is_top_priority=$1, updated_at=$2 WHERE id=$3")
            .bind(is_top).bind(&now).bind(&id)
            .execute(&state.pool).await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }
    if let Some(dur) = input.estimated_duration {
        sqlx::query("UPDATE tasks SET estimated_duration=$1, updated_at=$2 WHERE id=$3")
            .bind(dur as i32).bind(&now).bind(&id)
            .execute(&state.pool).await
            .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    }

    let want_status = input.status.as_deref();
    let want_completed = input.completed;
    if want_status.is_some() || want_completed.is_some() {
        let (final_status, final_completed) = match (want_status, want_completed) {
            (Some(s), _) => (s.to_string(), s == "completed"),
            (None, Some(c)) => (if c { "completed" } else { "todo" }.to_string(), c),
            _ => unreachable!(),
        };
        let completed_at: Option<String> = if final_completed { Some(now.clone()) } else { None };
        sqlx::query(
            "UPDATE tasks SET status=$1, completed=$2, completed_at=$3, updated_at=$4 WHERE id=$5",
        )
        .bind(&final_status)
        .bind(final_completed)
        .bind(&completed_at)
        .bind(&now)
        .bind(&id)
        .execute(&state.pool)
        .await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

        if final_completed {
            let today = Local::now().format("%Y-%m-%d").to_string();
            sqlx::query(
                "INSERT INTO daily_stats (date, user_id, tasks_completed, tasks_total)
                 VALUES ($1,$2,1,1)
                 ON CONFLICT (date, user_id) DO UPDATE
                 SET tasks_completed = daily_stats.tasks_completed + 1",
            )
            .bind(&today)
            .bind(&auth.user_id)
            .execute(&state.pool)
            .await
            .ok();
        }
    }

    get_task_by_id(&state.pool, &id).await
}

// ─── POST /api/delete_task ────────────────────────────────────────────────────

pub async fn delete_task(
    State(state): State<AppState>,
    _: Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let id = body.get("id").and_then(|v| v.as_str()).ok_or(StatusCode::BAD_REQUEST)?;
    let now = Local::now().to_rfc3339();
    sqlx::query("UPDATE subtasks SET deleted_at=$1, updated_at=$1 WHERE task_id=$2")
        .bind(&now).bind(id).execute(&state.pool).await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    sqlx::query("UPDATE tasks SET deleted_at=$1, updated_at=$1 WHERE id=$2")
        .bind(&now).bind(id).execute(&state.pool).await
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(json!({ "ok": true })))
}

// ─── Internal: fetch task by id ───────────────────────────────────────────────

pub async fn get_task_by_id(pool: &sqlx::PgPool, id: &str) -> Result<Json<Value>, StatusCode> {
    let row = sqlx::query(
        "SELECT id, title, description, notes, completed, status, priority, is_top_priority,
                due_date, due_time, estimated_duration, tag, created_at, updated_at,
                completed_at, deleted_at
         FROM tasks WHERE id=$1",
    )
    .bind(id)
    .fetch_one(pool)
    .await
    .map_err(|_| StatusCode::NOT_FOUND)?;

    let mut task = row_to_task(&row).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    task.subtasks = load_subtasks(pool, id).await;
    Ok(Json(json!(task)))
}
