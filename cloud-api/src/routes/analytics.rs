use axum::{extract::State, http::StatusCode, response::Json, Extension};
use chrono::Local;
use serde_json::{json, Value};
use uuid::Uuid;
use sqlx::Row;
use crate::{auth::AuthUser, models::DailyStat, routes::AppState};

// ─── Shared streak/stats helpers ─────────────────────────────────────────────

async fn streak_for_user(pool: &sqlx::PgPool, user_id: &str) -> i64 {
    let today = Local::now().date_naive();
    let mut streak = 0i64;
    let mut current = today;
    for _ in 0..366 {
        let date_str = current.format("%Y-%m-%d").to_string();
        let count: i64 = sqlx::query(
            "SELECT COALESCE(tasks_completed, 0) FROM daily_stats WHERE date=$1 AND user_id=$2",
        )
        .bind(&date_str)
        .bind(user_id)
        .fetch_optional(pool)
        .await
        .unwrap_or(None)
        .and_then(|r| r.try_get::<i64, _>(0).ok())
        .unwrap_or(0);
        if count > 0 {
            streak += 1;
        } else if current == today {
            current = match current.pred_opt() { Some(d) => d, None => break };
            continue;
        } else {
            break;
        }
        current = match current.pred_opt() { Some(d) => d, None => break };
    }
    streak
}

async fn stats_for_user(pool: &sqlx::PgPool, user_id: &str, days: i64) -> Vec<DailyStat> {
    let today = Local::now().date_naive();
    let mut stats = Vec::new();
    for i in (0..days).rev() {
        let date = today - chrono::Duration::days(i);
        let date_str = date.format("%Y-%m-%d").to_string();
        let stat = sqlx::query(
            "SELECT date, tasks_completed, tasks_total, focus_minutes
             FROM daily_stats WHERE date=$1 AND user_id=$2",
        )
        .bind(&date_str)
        .bind(user_id)
        .fetch_optional(pool)
        .await
        .unwrap_or(None)
        .and_then(|r| {
            Some(DailyStat {
                date: r.try_get("date").ok()?,
                tasks_completed: r.try_get("tasks_completed").ok()?,
                tasks_total: r.try_get("tasks_total").ok()?,
                focus_minutes: r.try_get("focus_minutes").ok()?,
            })
        })
        .unwrap_or(DailyStat {
            date: date_str,
            tasks_completed: 0,
            tasks_total: 0,
            focus_minutes: 0,
        });
        stats.push(stat);
    }
    stats
}

// ─── POST /api/get_streak ─────────────────────────────────────────────────────

pub async fn get_streak(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    _: Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    Ok(Json(json!(streak_for_user(&state.pool, &auth.user_id).await)))
}

// ─── POST /api/get_daily_stats ────────────────────────────────────────────────

pub async fn get_daily_stats(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let days = body.get("days").and_then(|v| v.as_i64()).unwrap_or(14);
    Ok(Json(json!(stats_for_user(&state.pool, &auth.user_id, days).await)))
}

// ─── POST /api/get_analytics ──────────────────────────────────────────────────

pub async fn get_analytics(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    _: Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let user_id = &auth.user_id;
    let streak = streak_for_user(&state.pool, user_id).await;
    let stats = stats_for_user(&state.pool, user_id, 14).await;

    let last7: Vec<_> = stats.iter().rev().take(7).collect();
    let week_done: i64 = last7.iter().map(|s| s.tasks_completed).sum();
    let week_total: i64 = last7.iter().map(|s| s.tasks_total).sum();
    let weekly_rate = if week_total > 0 { week_done * 100 / week_total } else { 0 };

    let days_with = stats.iter().filter(|s| s.tasks_total > 0).count() as f64;
    let avg = if days_with > 0.0 {
        let total_done: i64 = stats.iter().map(|s| s.tasks_completed).sum();
        (total_done as f64 / days_with * 10.0).round() / 10.0
    } else { 0.0 };
    let total_focus: i64 = stats.iter().map(|s| s.focus_minutes).sum();

    let high: i64 = sqlx::query(
        "SELECT COUNT(*) FROM tasks WHERE user_id=$1 AND priority='high' AND deleted_at IS NULL",
    )
    .bind(user_id).fetch_one(&state.pool).await
    .and_then(|r| r.try_get(0)).unwrap_or(0);

    let medium: i64 = sqlx::query(
        "SELECT COUNT(*) FROM tasks WHERE user_id=$1 AND priority='medium' AND deleted_at IS NULL",
    )
    .bind(user_id).fetch_one(&state.pool).await
    .and_then(|r| r.try_get(0)).unwrap_or(0);

    let low: i64 = sqlx::query(
        "SELECT COUNT(*) FROM tasks WHERE user_id=$1 AND priority='low' AND deleted_at IS NULL",
    )
    .bind(user_id).fetch_one(&state.pool).await
    .and_then(|r| r.try_get(0)).unwrap_or(0);

    let tag_rows = sqlx::query(
        "SELECT tag, COUNT(*) as cnt FROM tasks
         WHERE user_id=$1 AND tag IS NOT NULL AND tag != '' AND deleted_at IS NULL
         GROUP BY tag",
    )
    .bind(user_id)
    .fetch_all(&state.pool).await.unwrap_or_default();

    let mut tasks_by_tag = serde_json::Map::new();
    for row in &tag_rows {
        let tag: String = row.try_get("tag").unwrap_or_default();
        let cnt: i64 = row.try_get("cnt").unwrap_or(0);
        tasks_by_tag.insert(tag, json!(cnt));
    }

    Ok(Json(json!({
        "weeklyCompletionRate": weekly_rate,
        "dailyStreak": streak,
        "averageCompletedTasks": avg,
        "totalFocusMinutes": total_focus,
        "dailyStats": stats,
        "tasksByPriority": { "high": high, "medium": medium, "low": low },
        "tasksByTag": tasks_by_tag,
    })))
}

// ─── POST /api/start_focus_session ───────────────────────────────────────────

pub async fn start_focus_session(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let task_id = body.get("taskId").and_then(|v| v.as_str())
        .ok_or(StatusCode::BAD_REQUEST)?;

    let id = Uuid::new_v4().to_string();
    let now = Local::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO focus_sessions (id, task_id, user_id, started_at, completed)
         VALUES ($1,$2,$3,$4,false)",
    )
    .bind(&id).bind(task_id).bind(&auth.user_id).bind(&now)
    .execute(&state.pool).await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(json!({
        "id": id, "taskId": task_id, "startedAt": now,
        "endedAt": null, "duration": null, "completed": false,
    })))
}

// ─── POST /api/end_focus_session ─────────────────────────────────────────────

pub async fn end_focus_session(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let session_id = body.get("sessionId").and_then(|v| v.as_str())
        .ok_or(StatusCode::BAD_REQUEST)?;
    let completed = body.get("completed").and_then(|v| v.as_bool()).unwrap_or(false);

    let row = sqlx::query("SELECT task_id, started_at FROM focus_sessions WHERE id=$1")
        .bind(session_id)
        .fetch_one(&state.pool).await
        .map_err(|_| StatusCode::NOT_FOUND)?;

    let task_id: String = row.try_get("task_id").map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let started_at: String = row.try_get("started_at").map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let start = chrono::DateTime::parse_from_rfc3339(&started_at)
        .map(|dt| dt.with_timezone(&chrono::Utc))
        .unwrap_or_else(|_| chrono::Utc::now());
    let now_utc = chrono::Utc::now();
    let duration_secs = (now_utc - start).num_seconds();
    let now = Local::now().to_rfc3339();

    sqlx::query(
        "UPDATE focus_sessions SET ended_at=$1, duration=$2, completed=$3 WHERE id=$4"
    )
    .bind(&now).bind(duration_secs).bind(completed).bind(session_id)
    .execute(&state.pool).await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let today = Local::now().format("%Y-%m-%d").to_string();
    let focus_mins = duration_secs / 60;
    sqlx::query(
        "INSERT INTO daily_stats (date, user_id, focus_minutes) VALUES ($1,$2,$3)
         ON CONFLICT (date, user_id) DO UPDATE SET focus_minutes = daily_stats.focus_minutes + $3",
    )
    .bind(&today).bind(&auth.user_id).bind(focus_mins)
    .execute(&state.pool).await.ok();

    Ok(Json(json!({
        "id": session_id,
        "taskId": task_id,
        "startedAt": started_at,
        "endedAt": now,
        "duration": duration_secs,
        "completed": completed,
    })))
}
