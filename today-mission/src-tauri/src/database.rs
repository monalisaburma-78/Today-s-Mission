use rusqlite::{Connection, Result, params};
use serde::{Deserialize, Serialize};
use chrono::Local;
use uuid::Uuid;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Subtask {
    pub id: String,
    pub task_id: String,
    pub title: String,
    pub completed: bool,
    pub sort_order: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub description: String,
    pub notes: String,
    pub completed: bool,
    pub status: String,
    pub priority: String,
    pub is_top_priority: bool,
    pub due_date: String,
    pub due_time: String,
    pub estimated_duration: i64,
    pub tag: String,
    pub subtasks: Vec<Subtask>,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskInput {
    pub title: Option<String>,
    pub description: Option<String>,
    pub notes: Option<String>,
    pub priority: Option<String>,
    pub is_top_priority: Option<bool>,
    pub due_date: Option<String>,
    pub due_time: Option<String>,
    pub estimated_duration: Option<i64>,
    pub tag: Option<String>,
    pub completed: Option<bool>,
    pub status: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FocusSession {
    pub id: String,
    pub task_id: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub duration: Option<i64>,
    pub completed: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStat {
    pub date: String,
    pub tasks_completed: i64,
    pub tasks_total: i64,
    pub focus_minutes: i64,
}

pub fn initialize(conn: &Connection) -> Result<()> {
    conn.execute_batch("
        PRAGMA journal_mode=WAL;
        PRAGMA synchronous=NORMAL;
        PRAGMA foreign_keys=ON;

        CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            description TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            completed INTEGER DEFAULT 0,
            priority TEXT DEFAULT 'medium',
            is_top_priority INTEGER DEFAULT 0,
            due_date TEXT DEFAULT '',
            due_time TEXT DEFAULT '',
            estimated_duration INTEGER DEFAULT 30,
            tag TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            completed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS subtasks (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            title TEXT NOT NULL,
            completed INTEGER DEFAULT 0,
            sort_order INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS focus_sessions (
            id TEXT PRIMARY KEY,
            task_id TEXT NOT NULL,
            started_at TEXT NOT NULL,
            ended_at TEXT,
            duration INTEGER,
            completed INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS daily_stats (
            date TEXT PRIMARY KEY,
            tasks_completed INTEGER DEFAULT 0,
            tasks_total INTEGER DEFAULT 0,
            focus_minutes INTEGER DEFAULT 0
        );
    ")?;

    // Migrations — all use let _ so they silently succeed on fresh DBs
    let _ = conn.execute("ALTER TABLE tasks ADD COLUMN notes TEXT DEFAULT ''", []);
    let _ = conn.execute("ALTER TABLE tasks ADD COLUMN status TEXT DEFAULT 'todo'", []);
    let _ = conn.execute("ALTER TABLE tasks ADD COLUMN deleted_at TEXT DEFAULT NULL", []);
    let _ = conn.execute("ALTER TABLE subtasks ADD COLUMN created_at TEXT DEFAULT ''", []);
    let _ = conn.execute("ALTER TABLE subtasks ADD COLUMN updated_at TEXT DEFAULT ''", []);
    let _ = conn.execute("ALTER TABLE subtasks ADD COLUMN deleted_at TEXT DEFAULT NULL", []);
    // Fix status on tasks completed before the status column existed
    let _ = conn.execute(
        "UPDATE tasks SET status = 'completed' WHERE completed = 1 AND status = 'todo'",
        [],
    );

    Ok(())
}

pub fn get_subtasks(conn: &Connection, task_id: &str) -> Result<Vec<Subtask>> {
    let mut stmt = conn.prepare(
        "SELECT id, task_id, title, completed, sort_order
         FROM subtasks WHERE task_id = ?1 AND (deleted_at IS NULL OR deleted_at = '')
         ORDER BY sort_order ASC, rowid ASC"
    )?;
    let subtasks = stmt.query_map(params![task_id], |row| {
        Ok(Subtask {
            id: row.get(0)?,
            task_id: row.get(1)?,
            title: row.get(2)?,
            completed: row.get::<_, i64>(3)? != 0,
            sort_order: row.get(4)?,
        })
    })?.collect::<Result<Vec<_>>>()?;
    Ok(subtasks)
}

pub fn create_subtask(conn: &Connection, task_id: &str, title: &str, sort_order: i64) -> Result<Subtask> {
    let id = Uuid::new_v4().to_string();
    let now = Local::now().to_rfc3339();
    conn.execute(
        "INSERT INTO subtasks (id, task_id, title, completed, sort_order, created_at, updated_at)
         VALUES (?1, ?2, ?3, 0, ?4, ?5, ?5)",
        params![id, task_id, title, sort_order, now],
    )?;
    Ok(Subtask {
        id,
        task_id: task_id.to_string(),
        title: title.to_string(),
        completed: false,
        sort_order,
    })
}

pub fn toggle_subtask(conn: &Connection, id: &str, completed: bool) -> Result<Subtask> {
    let now = Local::now().to_rfc3339();
    conn.execute(
        "UPDATE subtasks SET completed = ?1, updated_at = ?2 WHERE id = ?3",
        params![completed as i64, now, id],
    )?;
    conn.query_row(
        "SELECT id, task_id, title, completed, sort_order FROM subtasks WHERE id = ?1",
        params![id],
        |row| Ok(Subtask {
            id: row.get(0)?,
            task_id: row.get(1)?,
            title: row.get(2)?,
            completed: row.get::<_, i64>(3)? != 0,
            sort_order: row.get(4)?,
        }),
    )
}

pub fn delete_subtask(conn: &Connection, id: &str) -> Result<()> {
    let now = Local::now().to_rfc3339();
    conn.execute(
        "UPDATE subtasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )?;
    Ok(())
}

pub fn get_tasks(conn: &Connection, date: &str) -> Result<Vec<Task>> {
    let mut stmt = conn.prepare(
        "SELECT id, title, description, notes, completed, priority, is_top_priority,
                due_date, due_time, estimated_duration, tag, status, created_at, updated_at, completed_at
         FROM tasks
         WHERE (due_date = ?1 OR due_date = '') AND (deleted_at IS NULL OR deleted_at = '')
         ORDER BY is_top_priority DESC, priority DESC, due_time ASC, created_at ASC"
    )?;

    let mut tasks = stmt.query_map(params![date], |row| {
        let completed: bool = row.get::<_, i64>(4)? != 0;
        let status_raw: Option<String> = row.get(11)?;
        let status = status_raw.unwrap_or_else(|| {
            if completed { "completed".to_string() } else { "todo".to_string() }
        });
        Ok(Task {
            id: row.get(0)?,
            title: row.get(1)?,
            description: row.get::<_, Option<String>>(2)?.unwrap_or_default(),
            notes: row.get::<_, Option<String>>(3)?.unwrap_or_default(),
            completed,
            status,
            priority: row.get::<_, Option<String>>(5)?.unwrap_or_else(|| "medium".to_string()),
            is_top_priority: row.get::<_, i64>(6)? != 0,
            due_date: row.get::<_, Option<String>>(7)?.unwrap_or_default(),
            due_time: row.get::<_, Option<String>>(8)?.unwrap_or_default(),
            estimated_duration: row.get::<_, Option<i64>>(9)?.unwrap_or(30),
            tag: row.get::<_, Option<String>>(10)?.unwrap_or_default(),
            subtasks: vec![],
            created_at: row.get(12)?,
            updated_at: row.get(13)?,
            completed_at: row.get(14)?,
        })
    })?.collect::<Result<Vec<_>>>()?;

    // Load subtasks for each task
    for task in &mut tasks {
        task.subtasks = get_subtasks(conn, &task.id)?;
    }

    Ok(tasks)
}

pub fn create_task(conn: &Connection, input: &TaskInput) -> Result<Task> {
    let id = Uuid::new_v4().to_string();
    let now = Local::now().to_rfc3339();
    let today = Local::now().format("%Y-%m-%d").to_string();
    let title = input.title.clone().unwrap_or_default();
    let status = input.status.as_deref().unwrap_or("todo");

    conn.execute(
        "INSERT INTO tasks (id, title, description, notes, completed, priority, is_top_priority,
                            due_date, due_time, estimated_duration, tag, status, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)",
        params![
            id,
            title,
            input.description.as_deref().unwrap_or(""),
            input.notes.as_deref().unwrap_or(""),
            input.priority.as_deref().unwrap_or("medium"),
            input.is_top_priority.unwrap_or(false) as i64,
            input.due_date.as_deref().unwrap_or(&today),
            input.due_time.as_deref().unwrap_or(""),
            input.estimated_duration.unwrap_or(30),
            input.tag.as_deref().unwrap_or(""),
            status,
            now,
        ],
    )?;

    get_task_by_id(conn, &id)
}

pub fn update_task(conn: &Connection, id: &str, input: &TaskInput) -> Result<Task> {
    let now = Local::now().to_rfc3339();

    if let Some(title) = &input.title {
        conn.execute("UPDATE tasks SET title = ?1, updated_at = ?2 WHERE id = ?3", params![title, now, id])?;
    }
    if let Some(desc) = &input.description {
        conn.execute("UPDATE tasks SET description = ?1, updated_at = ?2 WHERE id = ?3", params![desc, now, id])?;
    }
    if let Some(notes) = &input.notes {
        conn.execute("UPDATE tasks SET notes = ?1, updated_at = ?2 WHERE id = ?3", params![notes, now, id])?;
    }
    if let Some(priority) = &input.priority {
        conn.execute("UPDATE tasks SET priority = ?1, updated_at = ?2 WHERE id = ?3", params![priority, now, id])?;
    }
    if let Some(is_top) = input.is_top_priority {
        conn.execute("UPDATE tasks SET is_top_priority = ?1, updated_at = ?2 WHERE id = ?3", params![is_top as i64, now, id])?;
    }
    if let Some(due_date) = &input.due_date {
        conn.execute("UPDATE tasks SET due_date = ?1, updated_at = ?2 WHERE id = ?3", params![due_date, now, id])?;
    }
    if let Some(due_time) = &input.due_time {
        conn.execute("UPDATE tasks SET due_time = ?1, updated_at = ?2 WHERE id = ?3", params![due_time, now, id])?;
    }
    if let Some(duration) = input.estimated_duration {
        conn.execute("UPDATE tasks SET estimated_duration = ?1, updated_at = ?2 WHERE id = ?3", params![duration, now, id])?;
    }
    if let Some(tag) = &input.tag {
        conn.execute("UPDATE tasks SET tag = ?1, updated_at = ?2 WHERE id = ?3", params![tag, now, id])?;
    }

    // status and completed are always synced together — whichever arrives, both are updated
    let want_status = input.status.as_deref();
    let want_completed = input.completed;
    if want_status.is_some() || want_completed.is_some() {
        let (final_status, final_completed) = match (want_status, want_completed) {
            (Some(s), _) => (s.to_string(), s == "completed"),
            (None, Some(c)) => (if c { "completed" } else { "todo" }.to_string(), c),
            _ => unreachable!(),
        };
        let completed_at: Option<String> = if final_completed { Some(now.clone()) } else { None };
        conn.execute(
            "UPDATE tasks SET status = ?1, completed = ?2, completed_at = ?3, updated_at = ?4 WHERE id = ?5",
            params![final_status, final_completed as i64, completed_at, now, id],
        )?;
        if final_completed {
            let today = Local::now().format("%Y-%m-%d").to_string();
            conn.execute(
                "INSERT INTO daily_stats (date, tasks_completed, tasks_total) VALUES (?1, 1, 1)
                 ON CONFLICT(date) DO UPDATE SET tasks_completed = tasks_completed + 1",
                params![today],
            )?;
        }
    }

    get_task_by_id(conn, id)
}

pub fn delete_task(conn: &Connection, id: &str) -> Result<()> {
    let now = Local::now().to_rfc3339();
    conn.execute(
        "UPDATE subtasks SET deleted_at = ?1, updated_at = ?1 WHERE task_id = ?2",
        params![now, id],
    )?;
    conn.execute(
        "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )?;
    Ok(())
}

fn get_task_by_id(conn: &Connection, id: &str) -> Result<Task> {
    let mut task = conn.query_row(
        "SELECT id, title, description, notes, completed, priority, is_top_priority,
                due_date, due_time, estimated_duration, tag, status, created_at, updated_at, completed_at
         FROM tasks WHERE id = ?1",
        params![id],
        |row| {
            let completed: bool = row.get::<_, i64>(4)? != 0;
            let status_raw: Option<String> = row.get(11)?;
            let status = status_raw.unwrap_or_else(|| {
                if completed { "completed".to_string() } else { "todo".to_string() }
            });
            Ok(Task {
                id: row.get(0)?,
                title: row.get(1)?,
                description: row.get::<_, Option<String>>(2)?.unwrap_or_default(),
                notes: row.get::<_, Option<String>>(3)?.unwrap_or_default(),
                completed,
                status,
                priority: row.get::<_, Option<String>>(5)?.unwrap_or_else(|| "medium".to_string()),
                is_top_priority: row.get::<_, i64>(6)? != 0,
                due_date: row.get::<_, Option<String>>(7)?.unwrap_or_default(),
                due_time: row.get::<_, Option<String>>(8)?.unwrap_or_default(),
                estimated_duration: row.get::<_, Option<i64>>(9)?.unwrap_or(30),
                tag: row.get::<_, Option<String>>(10)?.unwrap_or_default(),
                subtasks: vec![],
                created_at: row.get(12)?,
                updated_at: row.get(13)?,
                completed_at: row.get(14)?,
            })
        },
    )?;
    task.subtasks = get_subtasks(conn, &task.id)?;
    Ok(task)
}

pub fn start_focus_session(conn: &Connection, task_id: &str) -> Result<FocusSession> {
    let id = Uuid::new_v4().to_string();
    let now = Local::now().to_rfc3339();

    conn.execute(
        "INSERT INTO focus_sessions (id, task_id, started_at, completed) VALUES (?1, ?2, ?3, 0)",
        params![id, task_id, now],
    )?;

    Ok(FocusSession {
        id,
        task_id: task_id.to_string(),
        started_at: now,
        ended_at: None,
        duration: None,
        completed: false,
    })
}

pub fn end_focus_session(conn: &Connection, session_id: &str, completed: bool) -> Result<FocusSession> {
    let now = Local::now().to_rfc3339();

    let started_at: String = conn.query_row(
        "SELECT started_at FROM focus_sessions WHERE id = ?1",
        params![session_id],
        |row| row.get(0),
    )?;

    let start = chrono::DateTime::parse_from_rfc3339(&started_at)
        .map(|dt| dt.with_timezone(&chrono::Utc))
        .unwrap_or_else(|_| chrono::Utc::now());
    let end = chrono::Utc::now();
    let duration_secs = (end - start).num_seconds();

    conn.execute(
        "UPDATE focus_sessions SET ended_at = ?1, duration = ?2, completed = ?3 WHERE id = ?4",
        params![now, duration_secs, completed as i64, session_id],
    )?;

    let today = Local::now().format("%Y-%m-%d").to_string();
    let focus_mins = duration_secs / 60;
    conn.execute(
        "INSERT INTO daily_stats (date, focus_minutes) VALUES (?1, ?2)
         ON CONFLICT(date) DO UPDATE SET focus_minutes = focus_minutes + ?2",
        params![today, focus_mins],
    )?;

    let task_id: String = conn.query_row(
        "SELECT task_id FROM focus_sessions WHERE id = ?1",
        params![session_id],
        |row| row.get(0),
    )?;

    Ok(FocusSession {
        id: session_id.to_string(),
        task_id,
        started_at,
        ended_at: Some(now),
        duration: Some(duration_secs),
        completed,
    })
}

pub fn get_streak(conn: &Connection) -> Result<i64> {
    let today = Local::now().date_naive();
    let mut streak = 0i64;
    let mut current_date = today;

    loop {
        let date_str = current_date.format("%Y-%m-%d").to_string();
        let count: i64 = conn
            .query_row(
                "SELECT COALESCE(tasks_completed, 0) FROM daily_stats WHERE date = ?1",
                params![date_str],
                |row| row.get(0),
            )
            .unwrap_or(0);

        if count > 0 {
            streak += 1;
            current_date = current_date.pred_opt().unwrap_or(current_date);
        } else if current_date == today {
            current_date = current_date.pred_opt().unwrap_or(current_date);
            if current_date == today {
                break;
            }
        } else {
            break;
        }

        if streak > 365 {
            break;
        }
    }

    Ok(streak)
}

pub fn get_daily_stats(conn: &Connection, days: i64) -> Result<Vec<DailyStat>> {
    let mut stats = Vec::new();
    let today = Local::now().date_naive();

    for i in (0..days).rev() {
        let date = today - chrono::Duration::days(i);
        let date_str = date.format("%Y-%m-%d").to_string();

        let stat: DailyStat = conn.query_row(
            "SELECT date, tasks_completed, tasks_total, focus_minutes
             FROM daily_stats WHERE date = ?1",
            params![date_str],
            |row| Ok(DailyStat {
                date: row.get(0)?,
                tasks_completed: row.get(1)?,
                tasks_total: row.get(2)?,
                focus_minutes: row.get(3)?,
            }),
        ).unwrap_or(DailyStat {
            date: date_str,
            tasks_completed: 0,
            tasks_total: 0,
            focus_minutes: 0,
        });

        stats.push(stat);
    }

    Ok(stats)
}
