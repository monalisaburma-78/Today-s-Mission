import { useEffect, useRef, useCallback } from "react";
import { useTimerStore } from "@/stores/timerStore";
import { sendNotification } from "@/services/notifications";

export function useTimer() {
  const store = useTimerStore();
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  // Tick via rAF — accurate even after tab focus returns from minimize
  const tick = useCallback(() => {
    if (!store.isRunning) return;
    const now = Date.now();
    // Only re-render once per second
    if (now - lastTickRef.current >= 1000) {
      lastTickRef.current = now;
      const remaining = store.getRemaining();
      if (remaining <= 0) {
        store.completeSession();
        sendNotification("Focus session complete! 🎉", "Great work. Take a short break.");
        return;
      }
      // Force Zustand subscribers to re-render by touching a stable ref-based tick
      useTimerStore.setState((s) => ({ ...s }));
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [store.isRunning]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (store.isRunning) {
      lastTickRef.current = Date.now();
      rafRef.current = requestAnimationFrame(tick);
    } else {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    }
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [store.isRunning, tick]);

  return {
    mode: store.mode,
    isRunning: store.isRunning,
    taskId: store.taskId,
    sessionsCompleted: store.sessionsCompleted,
    elapsed: store.getElapsed(),
    remaining: store.getRemaining(),
    progress: store.getProgress(),
    display: store.getDisplay(),
    startTimer: store.startTimer,
    pauseTimer: store.pauseTimer,
    resumeTimer: store.resumeTimer,
    stopTimer: store.stopTimer,
    completeSession: store.completeSession,
  };
}
