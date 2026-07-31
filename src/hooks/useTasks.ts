import { useEffect } from "react";
import { useTaskStore } from "@/stores/taskStore";
import { getTodayISO } from "@/utils/dateUtils";

export function useTasks(date?: string) {
  const store = useTaskStore();
  const targetDate = date ?? getTodayISO();

  useEffect(() => {
    store.loadTasks(targetDate);
  }, [targetDate]); // eslint-disable-line react-hooks/exhaustive-deps

  return store;
}

export function useStreak() {
  return useTaskStore((s) => s.streak);
}
