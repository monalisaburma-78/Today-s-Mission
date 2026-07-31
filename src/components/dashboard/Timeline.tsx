import { motion } from "framer-motion";
import { CheckCircle2, Circle, Clock } from "lucide-react";
import { useTaskStore } from "@/stores/taskStore";
import { Task } from "@/types";
import { cn } from "@/utils/cn";

function parseTime(timeStr: string): number {
  if (!timeStr) return Infinity;
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

function formatTimeDisplay(timeStr: string): string {
  if (!timeStr) return "";
  const [h, m] = timeStr.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hour = h % 12 || 12;
  return m === 0 ? `${hour} ${ampm}` : `${hour}:${String(m).padStart(2, "0")} ${ampm}`;
}

export function Timeline() {
  const { tasks } = useTaskStore();

  const timedTasks = tasks
    .filter((t) => t.dueTime)
    .sort((a, b) => parseTime(a.dueTime) - parseTime(b.dueTime));

  if (timedTasks.length === 0) return null;

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return (
    <div>
      <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500 mb-4">
        Timeline
      </h2>

      <div className="relative">
        {/* Vertical line */}
        <div className="absolute left-[3.5rem] top-0 bottom-0 w-px bg-white/[0.06]" />

        <div className="space-y-1">
          {timedTasks.map((task, index) => {
            const taskMinutes = parseTime(task.dueTime);
            const isPast = taskMinutes < nowMinutes;
            const isCurrent = Math.abs(taskMinutes - nowMinutes) < 30;

            return (
              <motion.div
                key={task.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.06 }}
                className={cn(
                  "flex items-center gap-4 rounded-xl px-3 py-2.5 transition-all",
                  isCurrent && !task.completed && "bg-indigo-500/8 border border-indigo-500/20",
                  task.completed && "opacity-50"
                )}
              >
                {/* Time */}
                <div className="w-10 text-right flex-shrink-0">
                  <span className={cn(
                    "text-xs font-semibold tabular-nums",
                    isCurrent && !task.completed ? "text-indigo-400" : "text-slate-500"
                  )}>
                    {formatTimeDisplay(task.dueTime)}
                  </span>
                </div>

                {/* Dot */}
                <div className="relative z-10 flex-shrink-0">
                  {task.completed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : isCurrent ? (
                    <motion.div
                      animate={{ scale: [1, 1.3, 1] }}
                      transition={{ repeat: Infinity, duration: 2 }}
                      className="h-4 w-4 rounded-full border-2 border-indigo-400 bg-indigo-400/30"
                    />
                  ) : (
                    <Circle className={cn("h-4 w-4", isPast ? "text-slate-600" : "text-slate-500")} />
                  )}
                </div>

                {/* Label */}
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    "text-sm font-medium truncate",
                    task.completed ? "text-slate-500 line-through" : "text-white",
                    isCurrent && !task.completed && "text-indigo-200"
                  )}>
                    {task.title}
                  </p>
                </div>

                {isCurrent && !task.completed && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 bg-indigo-400/10 rounded-full px-2 py-0.5">
                    Now
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
