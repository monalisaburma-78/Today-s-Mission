/// Local REST API server on localhost:3947 for Chrome extension sync.
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use axum::{
    extract::State,
    http::{Method, StatusCode},
    response::Json,
    routing::{get, post},
    Router,
};
use rusqlite::Connection;
use tower_http::cors::{Any, CorsLayer};
use serde_json::{json, Value};

type SharedDb = Arc<Mutex<Connection>>;

pub async fn start(db_path: PathBuf, port: u16) {
    let conn = match Connection::open(&db_path) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("API server: failed to open db: {}", e);
            return;
        }
    };

    let db: SharedDb = Arc::new(Mutex::new(conn));

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers(Any);

    let app = Router::new()
        .route("/api/get_tasks", post(api_get_tasks))
        .route("/api/create_task", post(api_create_task))
        .route("/api/update_task", post(api_update_task))
        .route("/api/get_streak", post(api_get_streak))
        .route("/api/get_analytics", post(api_get_analytics))
        .route("/health", get(|| async { Json(json!({ "ok": true })) }))
        .layer(cors)
        .with_state(db);

    let addr = format!("127.0.0.1:{}", port);
    let listener = match tokio::net::TcpListener::bind(&addr).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("API server: failed to bind {}: {}", addr, e);
            return;
        }
    };

    if let Err(e) = axum::serve(listener, app).await {
        eprintln!("API server error: {}", e);
    }
}

async fn api_get_tasks(
    State(db): State<SharedDb>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let date = body.get("date")
        .and_then(|d| d.as_str())
        .unwrap_or("")
        .to_string();

    let conn = db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let tasks = crate::database::get_tasks(&conn, &date)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(json!(tasks)))
}

async fn api_create_task(
    State(db): State<SharedDb>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let input = crate::database::TaskInput {
        title: body.get("title").and_then(|v| v.as_str()).map(String::from),
        description: body.get("description").and_then(|v| v.as_str()).map(String::from),
        notes: body.get("notes").and_then(|v| v.as_str()).map(String::from),
        priority: body.get("priority").and_then(|v| v.as_str()).map(String::from),
        is_top_priority: body.get("isTopPriority").and_then(|v| v.as_bool()),
        due_date: body.get("dueDate").and_then(|v| v.as_str()).map(String::from),
        due_time: body.get("dueTime").and_then(|v| v.as_str()).map(String::from),
        estimated_duration: body.get("estimatedDuration").and_then(|v| v.as_i64()),
        tag: body.get("tag").and_then(|v| v.as_str()).map(String::from),
        completed: None,
        status: None,
    };

    let conn = db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let task = crate::database::create_task(&conn, &input)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(json!(task)))
}

async fn api_update_task(
    State(db): State<SharedDb>,
    Json(body): Json<Value>,
) -> Result<Json<Value>, StatusCode> {
    let id = body.get("id")
        .and_then(|v| v.as_str())
        .ok_or(StatusCode::BAD_REQUEST)?
        .to_string();

    let input = crate::database::TaskInput {
        title: None,
        description: None,
        notes: None,
        priority: None,
        is_top_priority: None,
        due_date: None,
        due_time: None,
        estimated_duration: None,
        tag: None,
        completed: body.get("completed").and_then(|v| v.as_bool()),
        status: body.get("status").and_then(|v| v.as_str()).map(String::from),
    };

    let conn = db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let task = crate::database::update_task(&conn, &id, &input)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    Ok(Json(json!(task)))
}

async fn api_get_streak(State(db): State<SharedDb>, _: Json<Value>) -> Result<Json<Value>, StatusCode> {
    let conn = db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let streak = crate::database::get_streak(&conn)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    Ok(Json(json!(streak)))
}

async fn api_get_analytics(State(db): State<SharedDb>, _: Json<Value>) -> Result<Json<Value>, StatusCode> {
    let conn = db.lock().map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let stats = crate::database::get_daily_stats(&conn, 14)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let streak = crate::database::get_streak(&conn)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    let total_focus: i64 = stats.iter().map(|s| s.focus_minutes).sum();
    let last7: Vec<_> = stats.iter().rev().take(7).collect();
    let week_done: i64 = last7.iter().map(|s| s.tasks_completed).sum();
    let week_total: i64 = last7.iter().map(|s| s.tasks_total).sum();
    let weekly_rate = if week_total > 0 { week_done * 100 / week_total } else { 0 };
    let days_with = stats.iter().filter(|s| s.tasks_total > 0).count() as f64;
    let avg = if days_with > 0.0 {
        (stats.iter().map(|s| s.tasks_completed).sum::<i64>() as f64 / days_with * 10.0).round() / 10.0
    } else { 0.0 };

    let high: i64 = conn.query_row("SELECT COUNT(*) FROM tasks WHERE priority='high' AND (deleted_at IS NULL OR deleted_at='')", [], |r| r.get(0)).unwrap_or(0);
    let medium: i64 = conn.query_row("SELECT COUNT(*) FROM tasks WHERE priority='medium' AND (deleted_at IS NULL OR deleted_at='')", [], |r| r.get(0)).unwrap_or(0);
    let low: i64 = conn.query_row("SELECT COUNT(*) FROM tasks WHERE priority='low' AND (deleted_at IS NULL OR deleted_at='')", [], |r| r.get(0)).unwrap_or(0);

    let mut tasks_by_tag = serde_json::Map::new();
    {
        let mut stmt = conn.prepare("SELECT tag, COUNT(*) FROM tasks WHERE tag IS NOT NULL AND tag != '' AND (deleted_at IS NULL OR deleted_at='') GROUP BY tag")
            .unwrap_or_else(|_| conn.prepare("SELECT 1 WHERE 0=1").unwrap());
        let tag_data: Vec<(String, i64)> = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)))
            .map(|rows| rows.flatten().collect())
            .unwrap_or_default();
        for (tag, count) in tag_data {
            tasks_by_tag.insert(tag, json!(count));
        }
    }

    Ok(Json(json!({
        "weeklyCompletionRate": weekly_rate,
        "dailyStreak": streak,
        "averageCompletedTasks": avg,
        "totalFocusMinutes": total_focus,
        "dailyStats": stats,
        "tasksByPriority": { "high": high, "medium": medium, "low": low },
        "tasksByTag": tasks_by_tag
    })))
}
