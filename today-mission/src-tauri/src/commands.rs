use std::sync::Mutex;
use rusqlite::Connection;
use tauri::State;
use serde_json::json;
use crate::database::*;

pub struct DbState(pub Mutex<Connection>);

#[tauri::command]
pub fn get_tasks(state: State<DbState>, date: String) -> Result<Vec<Task>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::get_tasks(&conn, &date).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_task(state: State<DbState>, input: TaskInput) -> Result<Task, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::create_task(&conn, &input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_task(state: State<DbState>, id: String, input: TaskInput) -> Result<Task, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::update_task(&conn, &id, &input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_task(state: State<DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::delete_task(&conn, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_streak(state: State<DbState>) -> Result<i64, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::get_streak(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_daily_stats(state: State<DbState>, days: i64) -> Result<Vec<DailyStat>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::get_daily_stats(&conn, days).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn start_focus_session(state: State<DbState>, task_id: String) -> Result<FocusSession, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::start_focus_session(&conn, &task_id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn end_focus_session(state: State<DbState>, session_id: String, completed: bool) -> Result<FocusSession, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::end_focus_session(&conn, &session_id, completed).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_analytics(state: State<DbState>) -> Result<serde_json::Value, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;

    let stats = super::database::get_daily_stats(&conn, 14).map_err(|e| e.to_string())?;
    let streak = super::database::get_streak(&conn).map_err(|e| e.to_string())?;

    let total_completed: i64 = stats.iter().map(|s| s.tasks_completed).sum();
    let total_focus: i64 = stats.iter().map(|s| s.focus_minutes).sum();
    let days_with_data = stats.iter().filter(|s| s.tasks_total > 0).count() as f64;
    let avg = if days_with_data > 0.0 {
        total_completed as f64 / days_with_data
    } else {
        0.0
    };

    let weekly_rate = {
        let last7 = stats.iter().rev().take(7).collect::<Vec<_>>();
        let completed: i64 = last7.iter().map(|s| s.tasks_completed).sum();
        let total: i64 = last7.iter().map(|s| s.tasks_total).sum();
        if total > 0 { completed * 100 / total } else { 0 }
    };

    // Task breakdown by priority
    let high: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE priority = 'high'",
        [],
        |row| row.get(0),
    ).unwrap_or(0);
    let medium: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE priority = 'medium'",
        [],
        |row| row.get(0),
    ).unwrap_or(0);
    let low: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE priority = 'low'",
        [],
        |row| row.get(0),
    ).unwrap_or(0);

    // Tasks by tag
    let mut tasks_by_tag = serde_json::Map::new();
    {
        let mut stmt = conn.prepare(
            "SELECT tag, COUNT(*) as cnt FROM tasks WHERE tag IS NOT NULL AND tag != '' GROUP BY tag"
        ).unwrap_or_else(|_| conn.prepare("SELECT 1 WHERE 0=1").unwrap());
        let tag_data: Vec<(String, i64)> = stmt
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)))
            .map(|rows| rows.flatten().collect())
            .unwrap_or_default();
        for (tag, count) in tag_data {
            tasks_by_tag.insert(tag, json!(count));
        }
    }

    Ok(json!({
        "weeklyCompletionRate": weekly_rate,
        "dailyStreak": streak,
        "averageCompletedTasks": (avg * 10.0).round() / 10.0,
        "totalFocusMinutes": total_focus,
        "dailyStats": stats,
        "tasksByPriority": { "high": high, "medium": medium, "low": low },
        "tasksByTag": tasks_by_tag
    }))
}

#[tauri::command]
pub fn create_subtask(state: State<DbState>, task_id: String, title: String, sort_order: i64) -> Result<Subtask, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::create_subtask(&conn, &task_id, &title, sort_order).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_subtask(state: State<DbState>, id: String, completed: bool) -> Result<Subtask, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::toggle_subtask(&conn, &id, completed).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_subtask(state: State<DbState>, id: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    super::database::delete_subtask(&conn, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_widget(app: tauri::AppHandle) -> Result<(), String> {
    use tauri::Manager;
    if let Some(widget) = app.get_webview_window("widget") {
        // unminimize first in case the window was minimized (e.g. from old builds)
        let _ = widget.unminimize();
        widget.show().map_err(|e| e.to_string())?;
        widget.set_focus().map_err(|e| e.to_string())?;
    } else {
        tauri::WebviewWindowBuilder::new(
            &app,
            "widget",
            tauri::WebviewUrl::App("/".into()),
        )
        .title("Today's Mission Widget")
        .inner_size(320.0, 520.0)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .build()
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}
