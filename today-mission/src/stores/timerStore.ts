import { create } from "zustand";
import { db } from "@/services/database";

type TimerMode = "focus" | "break" | "idle";

interface TimerState {
  mode: TimerMode;
  isRunning: boolean;
  startedAt: number | null;    // Date.now() when timer last started/resumed
  pausedElapsed: number;       // seconds already elapsed before current start
  target: number;              // target seconds
  sessionId: string | null;
  taskId: string | null;
  sessionsCompleted: number;
  // Derived (computed on read)
  getElapsed: () => number;
  getRemaining: () => number;
  getProgress: () => number;
  getDisplay: () => string;
  startTimer: (taskId: string, targetMinutes: number) => Promise<void>;
  pauseTimer: () => void;
  resumeTimer: () => void;
  stopTimer: () => Promise<void>;
  completeSession: () => Promise<void>;
}

function formatDisplay(remaining: number): string {
  const m = Math.floor(remaining / 60);
  const s = remaining % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const useTimerStore = create<TimerState>((set, get) => ({
  mode: "idle",
  isRunning: false,
  startedAt: null,
  pausedElapsed: 0,
  target: 25 * 60,
  sessionId: null,
  taskId: null,
  sessionsCompleted: 0,

  getElapsed: () => {
    const { isRunning, startedAt, pausedElapsed } = get();
    if (!isRunning || startedAt === null) return pausedElapsed;
    const liveElapsed = Math.floor((Date.now() - startedAt) / 1000);
    return pausedElapsed + liveElapsed;
  },

  getRemaining: () => {
    const elapsed = get().getElapsed();
    return Math.max(0, get().target - elapsed);
  },

  getProgress: () => {
    const elapsed = get().getElapsed();
    const { target } = get();
    return target > 0 ? Math.min(100, (elapsed / target) * 100) : 0;
  },

  getDisplay: () => formatDisplay(get().getRemaining()),

  startTimer: async (taskId: string, targetMinutes: number) => {
    // Persist session to DB
    let sessionId: string = crypto.randomUUID();
    try {
      const session = await db.startFocusSession(taskId);
      sessionId = session.id;
    } catch {
      // Continue even if DB fails — timer still works
    }
    set({
      mode: "focus",
      isRunning: true,
      startedAt: Date.now(),
      pausedElapsed: 0,
      target: targetMinutes * 60,
      taskId,
      sessionId,
    });
  },

  pauseTimer: () => {
    const elapsed = get().getElapsed();
    set({ isRunning: false, startedAt: null, pausedElapsed: elapsed });
  },

  resumeTimer: () => {
    const { mode } = get();
    if (mode !== "idle") {
      set({ isRunning: true, startedAt: Date.now() });
    }
  },

  stopTimer: async () => {
    const { sessionId } = get();
    if (sessionId) {
      try {
        await db.endFocusSession(sessionId, false);
      } catch {}
    }
    set({
      mode: "idle",
      isRunning: false,
      startedAt: null,
      pausedElapsed: 0,
      target: 25 * 60,
      taskId: null,
      sessionId: null,
    });
  },

  completeSession: async () => {
    const { sessionId, sessionsCompleted } = get();
    if (sessionId) {
      try {
        await db.endFocusSession(sessionId, true);
      } catch {}
    }
    set((state) => ({
      mode: "idle",
      isRunning: false,
      startedAt: null,
      pausedElapsed: state.target, // show 100%
      sessionsCompleted: sessionsCompleted + 1,
      sessionId: null,
    }));
  },
}));
