-- Tasks table — mirrors SQLite schema with PostgreSQL types
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'default',
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'todo',
    priority TEXT NOT NULL DEFAULT 'medium',
    is_top_priority BOOLEAN NOT NULL DEFAULT FALSE,
    due_date TEXT NOT NULL DEFAULT '',
    due_time TEXT NOT NULL DEFAULT '',
    estimated_duration INTEGER NOT NULL DEFAULT 30,
    tag TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT '',
    completed_at TEXT,
    deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks (user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_updated ON tasks (updated_at);

-- Subtasks table
CREATE TABLE IF NOT EXISTS subtasks (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT 'default',
    title TEXT NOT NULL DEFAULT '',
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT '',
    deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks (task_id);
CREATE INDEX IF NOT EXISTS idx_subtasks_updated ON subtasks (updated_at);

-- Daily statistics
CREATE TABLE IF NOT EXISTS daily_stats (
    date TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT 'default',
    tasks_completed INTEGER NOT NULL DEFAULT 0,
    tasks_total INTEGER NOT NULL DEFAULT 0,
    focus_minutes INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (date, user_id)
);

-- Focus sessions
CREATE TABLE IF NOT EXISTS focus_sessions (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT 'default',
    started_at TEXT NOT NULL DEFAULT '',
    ended_at TEXT,
    duration INTEGER,
    completed BOOLEAN NOT NULL DEFAULT FALSE
);
