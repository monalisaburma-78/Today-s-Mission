/// Background sync engine — pushes/pulls changes between SQLite and the cloud API.
/// Enabled only when TODAYSMISSION_API_URL and TODAYSMISSION_API_KEY env vars are set.
use std::path::PathBuf;
use anyhow::Result;
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use tokio::time::{interval, Duration};

// ─── Sync-specific data types (include sync metadata fields) ──────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SyncTask {
    id: String,
    title: String,
    description: String,
    notes: String,
    completed: bool,
    status: String,
    priority: String,
    is_top_priority: bool,
    due_date: String,
    due_time: String,
    estimated_duration: i64,
    tag: String,
    created_at: String,
    updated_at: String,
    completed_at: Option<String>,
    deleted_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SyncSubtask {
    id: String,
    task_id: String,
    title: String,
    completed: bool,
    sort_order: i64,
    created_at: String,
    updated_at: String,
    deleted_at: Option<String>,
}

// ─── Public API ───────────────────────────────────────────────────────────────

pub async fn start_sync_loop(db_path: PathBuf, api_url: String, api_key: String) {
    // Give the app 5s to finish startup before the first sync
    tokio::time::sleep(Duration::from_secs(5)).await;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .expect("failed to build HTTP client");

    let mut tick = interval(Duration::from_secs(30));

    loop {
        tick.tick().await;
        match sync_once(&db_path, &client, &api_url, &api_key).await {
            Ok(_) => tracing::debug!("[sync] cycle complete"),
            Err(e) => tracing::warn!("[sync] error: {}", e),
        }
    }
}

// ─── Core sync cycle ──────────────────────────────────────────────────────────

async fn sync_once(
    db_path: &PathBuf,
    client: &reqwest::Client,
    api_url: &str,
    api_key: &str,
) -> Result<()> {
    // Read last sync timestamp from SQLite (blocking)
    let path = db_path.clone();
    let last_sync = tokio::task::spawn_blocking(move || -> Result<String> {
        let conn = Connection::open(&path)?;
        let ts = conn.query_row(
            "SELECT value FROM settings WHERE key = 'last_sync_at'",
            [],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".to_string());
        Ok(ts)
    })
    .await??;

    // ── Pull tasks from cloud ──────────────────────────────────────────────────
    let url = format!("{}/api/sync/tasks", api_url);
    let resp = client
        .get(&url)
        .query(&[("since", last_sync.as_str())])
        .header("X-API-Key", api_key)
        .send()
        .await?;

    if resp.status().is_success() {
        let cloud_tasks: Vec<SyncTask> = resp.json().await.unwrap_or_default();
        if !cloud_tasks.is_empty() {
            let path = db_path.clone();
            tokio::task::spawn_blocking(move || -> Result<()> {
                let conn = Connection::open(&path)?;
                for task in &cloud_tasks {
                    merge_task_into_sqlite(&conn, task)?;
                }
                Ok(())
            })
            .await??;
        }
    }

    // ── Pull subtasks from cloud ───────────────────────────────────────────────
    let url = format!("{}/api/sync/subtasks", api_url);
    let resp = client
        .get(&url)
        .query(&[("since", last_sync.as_str())])
        .header("X-API-Key", api_key)
        .send()
        .await?;

    if resp.status().is_success() {
        let cloud_subs: Vec<SyncSubtask> = resp.json().await.unwrap_or_default();
        if !cloud_subs.is_empty() {
            let path = db_path.clone();
            tokio::task::spawn_blocking(move || -> Result<()> {
                let conn = Connection::open(&path)?;
                for sub in &cloud_subs {
                    merge_subtask_into_sqlite(&conn, sub)?;
                }
                Ok(())
            })
            .await??;
        }
    }

    // ── Push local tasks to cloud ─────────────────────────────────────────────
    let path = db_path.clone();
    let ls = last_sync.clone();
    let local_tasks = tokio::task::spawn_blocking(move || -> Result<Vec<SyncTask>> {
        let conn = Connection::open(&path)?;
        get_tasks_since(&conn, &ls)
    })
    .await??;

    if !local_tasks.is_empty() {
        client
            .post(&format!("{}/api/sync/push", api_url))
            .header("X-API-Key", api_key)
            .json(&serde_json::json!({ "tasks": local_tasks }))
            .send()
            .await
            .ok();
    }

    // ── Push local subtasks to cloud ──────────────────────────────────────────
    let path = db_path.clone();
    let ls = last_sync.clone();
    let local_subs = tokio::task::spawn_blocking(move || -> Result<Vec<SyncSubtask>> {
        let conn = Connection::open(&path)?;
        get_subtasks_since(&conn, &ls)
    })
    .await??;

    if !local_subs.is_empty() {
        client
            .post(&format!("{}/api/sync/subtasks/push", api_url))
            .header("X-API-Key", api_key)
            .json(&serde_json::json!({ "subtasks": local_subs }))
            .send()
            .await
            .ok();
    }

    // ── Update last_sync_at ───────────────────────────────────────────────────
    let now = chrono::Utc::now().to_rfc3339();
    let path = db_path.clone();
    tokio::task::spawn_blocking(move || -> Result<()> {
        let conn = Connection::open(&path)?;
        conn.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('last_sync_at', ?1)",
            params![now],
        )?;
        Ok(())
    })
    .await??;

    Ok(())
}

// ─── SQLite helpers ───────────────────────────────────────────────────────────

fn get_tasks_since(conn: &Connection, since: &str) -> Result<Vec<SyncTask>> {
    let mut stmt = conn.prepare(
        "SELECT id, title, description, notes, completed, status, priority, is_top_priority,
                due_date, due_time, estimated_duration, tag, created_at, updated_at,
                completed_at, deleted_at
         FROM tasks WHERE updated_at > ?1 ORDER BY updated_at ASC",
    )?;

    let tasks = stmt
        .query_map(params![since], |row| {
            Ok(SyncTask {
                id: row.get(0)?,
                title: row.get(1)?,
                description: row.get::<_, Option<String>>(2)?.unwrap_or_default(),
                notes: row.get::<_, Option<String>>(3)?.unwrap_or_default(),
                completed: row.get::<_, i64>(4)? != 0,
                status: row.get::<_, Option<String>>(5)?.unwrap_or_else(|| "todo".into()),
                priority: row.get::<_, Option<String>>(6)?.unwrap_or_else(|| "medium".into()),
                is_top_priority: row.get::<_, i64>(7)? != 0,
                due_date: row.get::<_, Option<String>>(8)?.unwrap_or_default(),
                due_time: row.get::<_, Option<String>>(9)?.unwrap_or_default(),
                estimated_duration: row.get::<_, Option<i64>>(10)?.unwrap_or(30),
                tag: row.get::<_, Option<String>>(11)?.unwrap_or_default(),
                created_at: row.get(12)?,
                updated_at: row.get(13)?,
                completed_at: row.get(14)?,
                deleted_at: row.get(15)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok(tasks)
}

fn get_subtasks_since(conn: &Connection, since: &str) -> Result<Vec<SyncSubtask>> {
    let mut stmt = conn.prepare(
        "SELECT id, task_id, title, completed, sort_order, created_at, updated_at, deleted_at
         FROM subtasks WHERE updated_at > ?1 ORDER BY updated_at ASC",
    )?;

    let subs = stmt
        .query_map(params![since], |row| {
            Ok(SyncSubtask {
                id: row.get(0)?,
                task_id: row.get(1)?,
                title: row.get(2)?,
                completed: row.get::<_, i64>(3)? != 0,
                sort_order: row.get(4)?,
                created_at: row.get::<_, Option<String>>(5)?.unwrap_or_default(),
                updated_at: row.get::<_, Option<String>>(6)?.unwrap_or_default(),
                deleted_at: row.get(7)?,
            })
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;

    Ok(subs)
}

fn merge_task_into_sqlite(conn: &Connection, cloud: &SyncTask) -> rusqlite::Result<()> {
    let local_updated: Option<String> = conn
        .query_row(
            "SELECT updated_at FROM tasks WHERE id = ?1",
            params![cloud.id],
            |row| row.get(0),
        )
        .ok();

    match local_updated {
        None => {
            // Task doesn't exist locally — insert it
            conn.execute(
                "INSERT INTO tasks
                 (id, title, description, notes, completed, status, priority, is_top_priority,
                  due_date, due_time, estimated_duration, tag, created_at, updated_at,
                  completed_at, deleted_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16)",
                params![
                    cloud.id, cloud.title, cloud.description, cloud.notes,
                    cloud.completed as i64, cloud.status, cloud.priority,
                    cloud.is_top_priority as i64, cloud.due_date, cloud.due_time,
                    cloud.estimated_duration, cloud.tag, cloud.created_at, cloud.updated_at,
                    cloud.completed_at, cloud.deleted_at,
                ],
            )?;
        }
        Some(local_ts) if cloud.updated_at > local_ts => {
            // Cloud is newer — overwrite local
            conn.execute(
                "UPDATE tasks SET title=?2, description=?3, notes=?4, completed=?5, status=?6,
                 priority=?7, is_top_priority=?8, due_date=?9, due_time=?10,
                 estimated_duration=?11, tag=?12, updated_at=?13, completed_at=?14,
                 deleted_at=?15 WHERE id=?1",
                params![
                    cloud.id, cloud.title, cloud.description, cloud.notes,
                    cloud.completed as i64, cloud.status, cloud.priority,
                    cloud.is_top_priority as i64, cloud.due_date, cloud.due_time,
                    cloud.estimated_duration, cloud.tag, cloud.updated_at,
                    cloud.completed_at, cloud.deleted_at,
                ],
            )?;
        }
        _ => {} // Local is newer or equal — will be pushed in next step
    }

    Ok(())
}

fn merge_subtask_into_sqlite(conn: &Connection, cloud: &SyncSubtask) -> rusqlite::Result<()> {
    let local_updated: Option<String> = conn
        .query_row(
            "SELECT updated_at FROM subtasks WHERE id = ?1",
            params![cloud.id],
            |row| row.get(0),
        )
        .ok();

    match local_updated {
        None => {
            conn.execute(
                "INSERT INTO subtasks
                 (id, task_id, title, completed, sort_order, created_at, updated_at, deleted_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
                params![
                    cloud.id, cloud.task_id, cloud.title, cloud.completed as i64,
                    cloud.sort_order, cloud.created_at, cloud.updated_at, cloud.deleted_at,
                ],
            )?;
        }
        Some(local_ts) if cloud.updated_at > local_ts => {
            conn.execute(
                "UPDATE subtasks SET title=?2, completed=?3, sort_order=?4,
                 updated_at=?5, deleted_at=?6 WHERE id=?1",
                params![
                    cloud.id, cloud.title, cloud.completed as i64,
                    cloud.sort_order, cloud.updated_at, cloud.deleted_at,
                ],
            )?;
        }
        _ => {}
    }

    Ok(())
}
