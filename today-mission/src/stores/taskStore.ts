import { create } from "zustand";
import { Task, TaskInput, Subtask, KanbanStatus } from "@/types";
import { db } from "@/services/database";
import { getTodayISO } from "@/utils/dateUtils";

interface TaskState {
  tasks: Task[];
  streak: number;
  loading: boolean;
  error: string | null;
  activeFocusTaskId: string | null;
  currentDate: string;
  loadTasks: (date?: string) => Promise<void>;
  addTask: (input: TaskInput) => Promise<Task>;
  updateTask: (id: string, input: Partial<TaskInput & { completed: boolean; isTopPriority: boolean }>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  toggleComplete: (id: string) => Promise<void>;
  setTopPriority: (id: string, isTop: boolean) => Promise<void>;
  setFocusTask: (id: string | null) => void;
  updateTaskStatus: (id: string, status: KanbanStatus) => Promise<void>;
  addSubtask: (taskId: string, title: string) => Promise<Subtask>;
  toggleSubtask: (subtaskId: string, taskId: string, completed: boolean) => Promise<void>;
  deleteSubtask: (subtaskId: string, taskId: string) => Promise<void>;
  getTodayTasks: () => Task[];
  getTopPriorities: () => Task[];
  getCompletedCount: () => number;
  getTotalCount: () => number;
  getProgressPercent: () => number;
  getNextTask: () => Task | null;
}

async function emitTasksChanged() {
  if (!("__TAURI_INTERNALS__" in window)) return;
  try {
    const { emit } = await import("@tauri-apps/api/event");
    await emit("tasks-changed");
  } catch {}
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  streak: 0,
  loading: false,
  error: null,
  activeFocusTaskId: null,
  currentDate: getTodayISO(),

  loadTasks: async (date?: string) => {
    const targetDate = date ?? getTodayISO();
    set({ loading: true, error: null, currentDate: targetDate });
    try {
      const [tasks, streak] = await Promise.all([
        db.getTasks(targetDate),
        db.getStreak(),
      ]);
      set({ tasks, streak, loading: false });
    } catch (err) {
      set({ error: String(err), loading: false });
    }
  },

  addTask: async (input: TaskInput) => {
    const task = await db.createTask(input);
    set((state) => ({ tasks: [...state.tasks, task] }));
    emitTasksChanged();
    return task;
  },

  updateTask: async (id: string, input: Partial<TaskInput & { completed: boolean; isTopPriority: boolean }>) => {
    const updated = await db.updateTask(id, input);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...updated, subtasks: t.subtasks } : t)),
    }));
    emitTasksChanged();
  },

  deleteTask: async (id: string) => {
    await db.deleteTask(id);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
      activeFocusTaskId:
        state.activeFocusTaskId === id ? null : state.activeFocusTaskId,
    }));
    emitTasksChanged();
  },

  toggleComplete: async (id: string) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;
    const newCompleted = !task.completed;
    const newStatus: KanbanStatus = newCompleted
      ? "completed"
      : task.status === "completed" ? "todo" : task.status;
    const updated = await db.updateTask(id, { completed: newCompleted, status: newStatus });
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...updated, subtasks: t.subtasks } : t)),
    }));
    if (newCompleted) {
      const streak = await db.getStreak();
      set({ streak });
    }
    emitTasksChanged();
  },

  setTopPriority: async (id: string, isTop: boolean) => {
    if (isTop) {
      const currentTop = get().tasks.filter((t) => t.isTopPriority);
      if (currentTop.length >= 3) {
        const oldest = currentTop[0];
        await db.updateTask(oldest.id, { isTopPriority: false });
        set((state) => ({
          tasks: state.tasks.map((t) =>
            t.id === oldest.id ? { ...t, isTopPriority: false } : t
          ),
        }));
      }
    }
    const updated = await db.updateTask(id, { isTopPriority: isTop });
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...updated, subtasks: t.subtasks } : t)),
    }));
    emitTasksChanged();
  },

  setFocusTask: (id: string | null) => set({ activeFocusTaskId: id }),

  updateTaskStatus: async (id: string, status: KanbanStatus) => {
    const completed = status === "completed";
    const updated = await db.updateTask(id, { status, completed });
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? { ...updated, subtasks: t.subtasks } : t)),
    }));
    if (completed) {
      const streak = await db.getStreak();
      set({ streak });
    }
    emitTasksChanged();
  },

  addSubtask: async (taskId: string, title: string) => {
    const subtask = await db.createSubtask(taskId, title);
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId ? { ...t, subtasks: [...t.subtasks, subtask] } : t
      ),
    }));
    emitTasksChanged();
    return subtask;
  },

  toggleSubtask: async (subtaskId: string, taskId: string, completed: boolean) => {
    await db.toggleSubtask(subtaskId, completed);
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.id === subtaskId ? { ...s, completed } : s
              ),
            }
          : t
      ),
    }));
    emitTasksChanged();
  },

  deleteSubtask: async (subtaskId: string, taskId: string) => {
    await db.deleteSubtask(subtaskId);
    set((state) => ({
      tasks: state.tasks.map((t) =>
        t.id === taskId
          ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
          : t
      ),
    }));
    emitTasksChanged();
  },

  getTodayTasks: () => {
    const today = getTodayISO();
    return get().tasks.filter((t) => t.dueDate === today || !t.dueDate);
  },

  getTopPriorities: () =>
    get().tasks.filter((t) => t.isTopPriority).slice(0, 3),

  getCompletedCount: () =>
    get().tasks.filter((t) => t.completed).length,

  getTotalCount: () => get().tasks.length,

  getProgressPercent: () => {
    const total = get().tasks.length;
    if (total === 0) return 0;
    return Math.round((get().tasks.filter((t) => t.completed).length / total) * 100);
  },

  getNextTask: () =>
    get().tasks.find((t) => !t.completed && t.isTopPriority) ??
    get().tasks.find((t) => !t.completed) ??
    null,
}));
