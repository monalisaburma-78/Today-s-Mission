import { motion, AnimatePresence } from "framer-motion";
import { Play, Pause, Square, Zap, Calendar, Target } from "lucide-react";
import { useTaskStore } from "@/stores/taskStore";
import { useTimer } from "@/hooks/useTimer";
import { cn } from "@/utils/cn";
import { formatDateShort } from "@/utils/dateUtils";

function formatTime12h(time: string): string {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

const SIZE = 120;
const STROKE = 8;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function FocusCard() {
  const { tasks, activeFocusTaskId, getNextTask, setFocusTask } = useTaskStore();
  const timer = useTimer();

  const focusTask =
    tasks.find((t) => t.id === activeFocusTaskId) ?? getNextTask();

  const handleStart = () => {
    if (!focusTask) return;
    setFocusTask(focusTask.id);
    timer.startTimer(focusTask.id, focusTask.estimatedDuration || 25);
  };

  const handlePause = () =>
    timer.isRunning ? timer.pauseTimer() : timer.resumeTimer();

  const handleStop = () => {
    timer.stopTimer();
    setFocusTask(null);
  };

  const strokeDashoffset = CIRCUMFERENCE - (timer.progress / 100) * CIRCUMFERENCE;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
      className="rounded-2xl border border-indigo-500/20 bg-gradient-to-br from-indigo-950/50 to-violet-950/30 p-6 backdrop-blur-xl shadow-[0_0_40px_rgba(99,102,241,0.1)]"
    >
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-widest text-indigo-400 flex items-center gap-2">
            <Zap className="h-3.5 w-3.5" />
            Current Task
          </div>
          <AnimatePresence mode="wait">
            <motion.h3
              key={focusTask?.id ?? "none"}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-2 text-2xl font-bold text-white leading-tight max-w-[260px] break-words"
            >
              {focusTask?.title ?? "All tasks complete!"}
            </motion.h3>
          </AnimatePresence>
          {focusTask && (focusTask.dueDate || focusTask.dueTime) && (
            <div className="mt-2 flex items-center gap-2 text-sm text-slate-400">
              <Calendar className="h-3.5 w-3.5 flex-shrink-0" />
              <span>
                {[
                  focusTask.dueDate ? formatDateShort(focusTask.dueDate) : null,
                  focusTask.dueTime ? formatTime12h(focusTask.dueTime) : null,
                ].filter(Boolean).join(" • ")}
              </span>
            </div>
          )}
        </div>

        {/* Mini circular timer */}
        {timer.mode !== "idle" && (
          <div className="relative flex items-center justify-center">
            <svg width={SIZE} height={SIZE} className="-rotate-90">
              <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="rgba(99,102,241,0.15)" strokeWidth={STROKE} />
              <motion.circle
                cx={SIZE / 2} cy={SIZE / 2} r={RADIUS}
                fill="none" stroke="#6366F1" strokeWidth={STROKE} strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                initial={{ strokeDashoffset: CIRCUMFERENCE }}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.5 }}
              />
            </svg>
            <div className="absolute text-center">
              <div className="text-base font-bold tabular-nums text-white">{timer.display}</div>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3">
        {timer.mode === "idle" ? (
          <motion.button
            onClick={handleStart}
            disabled={!focusTask}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={cn(
              "flex flex-1 items-center justify-center gap-3 rounded-xl py-3.5 text-sm font-bold transition-all",
              focusTask
                ? "bg-indigo-600 text-white hover:bg-indigo-500 shadow-[0_0_20px_rgba(99,102,241,0.4)]"
                : "bg-white/[0.05] text-slate-500 cursor-not-allowed"
            )}
          >
            <Play className="h-4 w-4" fill="currentColor" />
            Start Focus Session
          </motion.button>
        ) : (
          <div className="flex flex-1 gap-3">
            <motion.button
              onClick={handlePause}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 text-sm font-bold text-white hover:bg-indigo-500 transition-colors"
            >
              {timer.isRunning ? (
                <><Pause className="h-4 w-4" />Pause</>
              ) : (
                <><Play className="h-4 w-4" fill="currentColor" />Resume</>
              )}
            </motion.button>
            <motion.button
              onClick={handleStop}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center justify-center rounded-xl bg-white/[0.07] px-4 py-3.5 text-sm font-medium text-slate-300 hover:bg-white/[0.12] transition-colors"
            >
              <Square className="h-4 w-4" fill="currentColor" />
            </motion.button>
          </div>
        )}
      </div>

      {/* Sessions completed */}
      {timer.sessionsCompleted > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-3 flex items-center gap-2 text-xs text-slate-500"
        >
          <Target className="h-3 w-3 text-emerald-400" />
          <span className="text-emerald-400 font-semibold">{timer.sessionsCompleted}</span>
          <span>sessions completed today</span>
        </motion.div>
      )}
    </motion.div>
  );
}
