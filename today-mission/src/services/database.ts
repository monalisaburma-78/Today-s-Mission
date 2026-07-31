import { Task, TaskInput, FocusSession, DailyStat, Analytics, Subtask } from "@/types";
import { getTodayISO } from "@/utils/dateUtils";
import {
  getAccessToken,
  getRefreshToken,
  refreshTokens,
  setTokens,
  clearTokens,
} from "@/services/auth";

const isTauri = () => "__TAURI_INTERNALS__" in window;

const API_BASE: string = import.meta.env.VITE_API_URL ?? "http://localhost:3947";
const API_KEY: string = import.meta.env.VITE_API_KEY ?? "";

// Use localStorage only when there is no server to talk to (pure offline dev).
// In Tauri: invoke() → Tauri IPC → SQLite.
// In web/PWA (VITE_API_URL set): invoke() → fetch → cloud API.
// In dev without Tauri/API: localStorage fallback.
const USE_LOCAL_FALLBACK =
  !isTauri() && !import.meta.env.VITE_API_URL && !import.meta.env.VITE_API_KEY;

// ─── HTTP invoke — unified Tauri IPC / REST bridge ────────────────────────────

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (isTauri()) {
    const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
    return tauriInvoke<T>(cmd, args);
  }

  const doRequest = async (accessToken?: string | null): Promise<Response> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (API_KEY) {
      headers["X-API-Key"] = API_KEY;
    } else if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }
    return fetch(`${API_BASE}/api/${cmd}`, {
      method: "POST",
      headers,
      body: JSON.stringify(args ?? {}),
    });
  };

  let res = await doRequest(getAccessToken());

  if (res.status === 401 && !API_KEY && getRefreshToken()) {
    try {
      const tokens = await refreshTokens();
      setTokens(tokens);
      res = await doRequest(tokens.accessToken);
    } catch {
      clearTokens();
      window.location.reload();
      return Promise.reject(new Error("Session expired"));
    }
  }

  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json() as Promise<T>;
}

// ─── Local fallback store (dev only) ─────────────────────────────────────────

function seedLocalTasks(): Task[] {
  const today = getTodayISO();
  const now = new Date().toISOString();
  return [
    {
      id: "demo-1",
      title: "Finish AI Project",
      description: "Complete the machine learning module",
      notes: "Focus on the transformer architecture section.",
      completed: false,
      status: "in_progress",
      priority: "high",
      isTopPriority: true,
      dueDate: today,
      dueTime: "14:00",
      estimatedDuration: 120,
      tag: "work",
      subtasks: [
        { id: "s1-1", taskId: "demo-1", title: "Set up dataset pipeline", completed: true, sortOrder: 0 },
        { id: "s1-2", taskId: "demo-1", title: "Train baseline model", completed: true, sortOrder: 1 },
        { id: "s1-3", taskId: "demo-1", title: "Write evaluation metrics", completed: false, sortOrder: 2 },
        { id: "s1-4", taskId: "demo-1", title: "Document results", completed: false, sortOrder: 3 },
      ],
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    },
    {
      id: "demo-2",
      title: "Client Meeting",
      description: "Quarterly review with design team",
      notes: "Prepare slides. Bring the latest mockups.",
      completed: false,
      status: "todo",
      priority: "high",
      isTopPriority: true,
      dueDate: today,
      dueTime: "11:00",
      estimatedDuration: 60,
      tag: "meetings",
      subtasks: [
        { id: "s2-1", taskId: "demo-2", title: "Prepare agenda", completed: true, sortOrder: 0 },
        { id: "s2-2", taskId: "demo-2", title: "Export slides to PDF", completed: false, sortOrder: 1 },
      ],
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    },
    {
      id: "demo-3",
      title: "Gym",
      description: "Leg day",
      notes: "",
      completed: false,
      status: "todo",
      priority: "medium",
      isTopPriority: true,
      dueDate: today,
      dueTime: "18:00",
      estimatedDuration: 90,
      tag: "health",
      subtasks: [],
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    },
    {
      id: "demo-4",
      title: "Morning Planning",
      description: "",
      notes: "",
      completed: true,
      status: "completed",
      priority: "medium",
      isTopPriority: false,
      dueDate: today,
      dueTime: "09:00",
      estimatedDuration: 20,
      tag: "routine",
      subtasks: [],
      createdAt: now,
      updatedAt: now,
      completedAt: now,
    },
    {
      id: "demo-5",
      title: "Reply Emails",
      description: "",
      notes: "",
      completed: false,
      status: "todo",
      priority: "low",
      isTopPriority: false,
      dueDate: today,
      dueTime: "16:00",
      estimatedDuration: 30,
      tag: "work",
      subtasks: [],
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    },
  ];
}

let _localTasks: Task[] | null = null;

function getLocalTasks(): Task[] {
  if (_localTasks !== null) return _localTasks;
  try {
    const stored = localStorage.getItem("tm_tasks");
    if (stored) {
      const parsed = JSON.parse(stored) as Task[];
      _localTasks = parsed.map((t) => ({
        ...t,
        notes: t.notes ?? "",
        subtasks: (t.subtasks ?? []).map((s) => ({ ...s })),
        status: t.status ?? (t.completed ? "completed" : "todo"),
      }));
    } else {
      _localTasks = seedLocalTasks();
    }
  } catch {
    _localTasks = seedLocalTasks();
  }
  return _localTasks;
}

function saveLocalTasks(tasks: Task[]) {
  _localTasks = tasks;
  try {
    localStorage.setItem("tm_tasks", JSON.stringify(tasks));
  } catch {}
}

// ─── Public database API ───────────────────────────────────────────────────────

export const db = {
  async getTasks(date: string): Promise<Task[]> {
    if (USE_LOCAL_FALLBACK) {
      return getLocalTasks().filter((t) => !t.dueDate || t.dueDate === date);
    }
    return invoke<Task[]>("get_tasks", { date });
  },

  async createTask(input: TaskInput): Promise<Task> {
    if (USE_LOCAL_FALLBACK) {
      const now = new Date().toISOString();
      const task: Task = {
        id: crypto.randomUUID(),
        title: input.title,
        description: input.description ?? "",
        notes: input.notes ?? "",
        completed: false,
        status: (input.status as Task["status"]) ?? "todo",
        priority: input.priority ?? "medium",
        isTopPriority: input.isTopPriority ?? false,
        dueDate: input.dueDate ?? getTodayISO(),
        dueTime: input.dueTime ?? "",
        estimatedDuration: input.estimatedDuration ?? 30,
        tag: input.tag ?? "",
        subtasks: [],
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      saveLocalTasks([...getLocalTasks(), task]);
      return task;
    }
    return invoke<Task>("create_task", { input });
  },

  async updateTask(
    id: string,
    input: Partial<TaskInput & { completed: boolean; isTopPriority: boolean }>
  ): Promise<Task> {
    if (USE_LOCAL_FALLBACK) {
      const tasks = getLocalTasks();
      const idx = tasks.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error("Task not found");
      const now = new Date().toISOString();

      const effectiveStatus: Task["status"] =
        (input.status as Task["status"]) ??
        (input.completed === true
          ? "completed"
          : input.completed === false
          ? "todo"
          : tasks[idx].status);
      const effectiveCompleted =
        input.completed !== undefined ? input.completed : effectiveStatus === "completed";

      const updated: Task = {
        ...tasks[idx],
        ...input,
        status: effectiveStatus,
        completed: effectiveCompleted,
        updatedAt: now,
        completedAt: effectiveCompleted
          ? (tasks[idx].completedAt ?? now)
          : null,
      };
      const next = tasks.map((t, i) => (i === idx ? updated : t));
      saveLocalTasks(next);
      return updated;
    }
    return invoke<Task>("update_task", { id, input });
  },

  async deleteTask(id: string): Promise<void> {
    if (USE_LOCAL_FALLBACK) {
      saveLocalTasks(getLocalTasks().filter((t) => t.id !== id));
      return;
    }
    return invoke<void>("delete_task", { id });
  },

  async createSubtask(taskId: string, title: string): Promise<Subtask> {
    if (USE_LOCAL_FALLBACK) {
      const subtask: Subtask = {
        id: crypto.randomUUID(),
        taskId,
        title,
        completed: false,
        sortOrder: Date.now(),
      };
      saveLocalTasks(
        getLocalTasks().map((t) =>
          t.id === taskId ? { ...t, subtasks: [...t.subtasks, subtask] } : t
        )
      );
      return subtask;
    }
    return invoke<Subtask>("create_subtask", { taskId, title, sortOrder: Date.now() });
  },

  async toggleSubtask(id: string, completed: boolean): Promise<Subtask> {
    if (USE_LOCAL_FALLBACK) {
      let found: Subtask | null = null;
      const tasks = getLocalTasks().map((t) => {
        const idx = t.subtasks.findIndex((s) => s.id === id);
        if (idx === -1) return t;
        const updated = { ...t.subtasks[idx], completed };
        found = updated;
        return { ...t, subtasks: t.subtasks.map((s, i) => (i === idx ? updated : s)) };
      });
      saveLocalTasks(tasks);
      if (!found) throw new Error("Subtask not found");
      return found;
    }
    return invoke<Subtask>("toggle_subtask", { id, completed });
  },

  async deleteSubtask(id: string): Promise<void> {
    if (USE_LOCAL_FALLBACK) {
      saveLocalTasks(
        getLocalTasks().map((t) => ({
          ...t,
          subtasks: t.subtasks.filter((s) => s.id !== id),
        }))
      );
      return;
    }
    return invoke<void>("delete_subtask", { id });
  },

  async getStreak(): Promise<number> {
    if (USE_LOCAL_FALLBACK) {
      const completedDates = new Set(
        getLocalTasks()
          .filter((t) => t.completedAt)
          .map((t) => t.completedAt!.split("T")[0])
      );
      let streak = 0;
      const d = new Date();
      while (completedDates.has(d.toISOString().split("T")[0])) {
        streak++;
        d.setDate(d.getDate() - 1);
      }
      return streak;
    }
    return invoke<number>("get_streak");
  },

  async getDailyStats(days = 14): Promise<DailyStat[]> {
    if (USE_LOCAL_FALLBACK) {
      const tasks = getLocalTasks();
      const today = new Date();
      return Array.from({ length: days }, (_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() - (days - 1 - i));
        const dateStr = d.toISOString().split("T")[0];
        const dayTasks = tasks.filter(
          (t) => t.dueDate === dateStr || (!t.dueDate && dateStr === getTodayISO())
        );
        return {
          date: dateStr,
          tasksCompleted: dayTasks.filter((t) => t.completed).length,
          tasksTotal: dayTasks.length,
          focusMinutes: tasks
            .filter((t) => t.completedAt?.startsWith(dateStr))
            .reduce((s, t) => s + (t.estimatedDuration || 0), 0),
        };
      });
    }
    return invoke<DailyStat[]>("get_daily_stats", { days });
  },

  async startFocusSession(taskId: string): Promise<FocusSession> {
    if (USE_LOCAL_FALLBACK) {
      return {
        id: crypto.randomUUID(),
        taskId,
        startedAt: new Date().toISOString(),
        endedAt: null,
        duration: null,
        completed: false,
      };
    }
    return invoke<FocusSession>("start_focus_session", { taskId });
  },

  async endFocusSession(sessionId: string, completed: boolean): Promise<FocusSession> {
    if (USE_LOCAL_FALLBACK) {
      return {
        id: sessionId,
        taskId: "",
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        duration: 1500,
        completed,
      };
    }
    return invoke<FocusSession>("end_focus_session", { sessionId, completed });
  },

  async getAnalytics(): Promise<Analytics> {
    if (USE_LOCAL_FALLBACK) {
      const [stats, streak] = await Promise.all([db.getDailyStats(14), db.getStreak()]);
      const tasks = getLocalTasks();
      const last7 = stats.slice(-7);
      const weekTotal = last7.reduce((s, d) => s + d.tasksTotal, 0);
      const weekDone = last7.reduce((s, d) => s + d.tasksCompleted, 0);
      const daysWithData = stats.filter((d) => d.tasksTotal > 0);
      const tasksByTag: Record<string, number> = {};
      for (const t of tasks) {
        if (t.tag) tasksByTag[t.tag] = (tasksByTag[t.tag] ?? 0) + 1;
      }
      return {
        weeklyCompletionRate: weekTotal > 0 ? Math.round((weekDone / weekTotal) * 100) : 0,
        dailyStreak: streak,
        averageCompletedTasks:
          daysWithData.length > 0
            ? Math.round(
                (daysWithData.reduce((s, d) => s + d.tasksCompleted, 0) / daysWithData.length) * 10
              ) / 10
            : 0,
        totalFocusMinutes: stats.reduce((s, d) => s + d.focusMinutes, 0),
        dailyStats: stats,
        tasksByPriority: {
          high: tasks.filter((t) => t.priority === "high").length,
          medium: tasks.filter((t) => t.priority === "medium").length,
          low: tasks.filter((t) => t.priority === "low").length,
        },
        tasksByTag,
      };
    }
    return invoke<Analytics>("get_analytics");
  },
};
