import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown, ChevronUp, X, Minus,
  CheckCircle2, Circle, Zap, Target,
} from "lucide-react";
import { useTaskStore } from "@/stores/taskStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useTasks } from "@/hooks/useTasks";
import { getGreeting, formatTime, getStreakEmoji } from "@/utils/dateUtils";
import { getDailyQuote } from "@/utils/quotes";
import { cn } from "@/utils/cn";

const isTauri = () => "__TAURI_INTERNALS__" in window;

async function setAlwaysOnTop(value: boolean) {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().setAlwaysOnTop(value);
  } catch {}
}

async function hideWidget() {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().hide();
  } catch {}
}

async function minimizeWidget() {
  if (!isTauri()) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().minimize();
  } catch {}
}

export function FloatingWidget() {
  const [time, setTime] = useState(new Date());
  const [collapsed, setCollapsed] = useState(false);

  // Load tasks from DB (widget has its own JS context — no shared store with main)
  const { loadTasks } = useTasks();
  const { tasks, toggleComplete, streak } = useTaskStore();
  const { widgetOpacity, alwaysOnTop, update } = useSettingsStore();
  const { text: quote } = getDailyQuote();

  // Clock tick
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Always-on-top sync
  useEffect(() => {
    setAlwaysOnTop(alwaysOnTop);
  }, [alwaysOnTop]);

  // Cross-window task sync — reload when main window mutates tasks
  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | undefined;
    import("@tauri-apps/api/event").then(({ listen }) => {
      listen<void>("tasks-changed", () => {
        loadTasks();
      }).then((fn) => { unlisten = fn; });
    });
    return () => { unlisten?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pending = tasks.filter((t) => !t.completed);
  const completed = tasks.filter((t) => t.completed);
  const total = tasks.length;
  const progress = total > 0 ? (completed.length / total) * 100 : 0;
  const nextTask = tasks.find((t) => !t.completed && t.isTopPriority) ?? pending[0];

  return (
    <div
      className="w-80 select-none overflow-hidden rounded-3xl"
      style={{ opacity: widgetOpacity / 100 }}
    >
      <motion.div
        className="flex flex-col bg-[#0A0A12]/95 backdrop-blur-2xl border border-white/[0.1] rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.05)] overflow-hidden"
        animate={{ height: collapsed ? "auto" : "auto" }}
      >
        {/* Drag handle + controls */}
        <div
          data-tauri-drag-region
          className="flex items-center justify-between px-4 pt-4 pb-2 cursor-move"
        >
          <div className="flex items-center gap-1.5" data-tauri-drag-region>
            <div className="h-1 w-6 rounded-full bg-white/20" />
            <div className="h-1 w-3 rounded-full bg-white/10" />
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => update({ alwaysOnTop: !alwaysOnTop })}
              className={cn(
                "rounded-full p-1.5 text-xs transition-colors",
                alwaysOnTop ? "bg-indigo-500/20 text-indigo-400" : "text-slate-600 hover:text-slate-400"
              )}
              title="Always on top"
            >
              <Target className="h-3 w-3" />
            </button>

            {/* Opacity slider */}
            <input
              type="range"
              min={40}
              max={100}
              value={widgetOpacity}
              onChange={(e) => update({ widgetOpacity: Number(e.target.value) })}
              className="w-16 h-1 accent-indigo-500"
              title="Opacity"
            />

            <button
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-full p-1.5 text-slate-600 hover:text-slate-400 transition-colors"
              title={collapsed ? "Expand" : "Collapse"}
            >
              {collapsed ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            </button>

            <button
              onClick={hideWidget}
              className="rounded-full p-1.5 text-slate-600 hover:text-slate-400 transition-colors"
              title="Hide (reopen from tray or sidebar)"
            >
              <Minus className="h-3 w-3" />
            </button>

            <button
              onClick={hideWidget}
              className="rounded-full p-1.5 text-slate-600 hover:text-rose-400 transition-colors"
              title="Close"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">{getGreeting()}</p>
              <p className="text-lg font-bold text-white leading-tight mt-0.5">Today's Mission</p>
            </div>
            <div className="text-right">
              <p className="text-xl font-bold tabular-nums text-white">{formatTime(time)}</p>
              <p className="text-[10px] text-slate-500">{streak} day streak {getStreakEmoji(streak)}</p>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {!collapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {/* Progress bar */}
              <div className="px-4 pb-3">
                <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1.5">
                  <span>Progress</span>
                  <span className="font-semibold text-indigo-400">{Math.round(progress)}% · {completed.length}/{total} done</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                  />
                </div>
              </div>

              {/* Next task */}
              {nextTask && (
                <div className="mx-3 mb-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 p-3">
                  <div className="flex items-center gap-1.5 text-[10px] text-indigo-400 font-semibold uppercase tracking-wider mb-1">
                    <Zap className="h-3 w-3" />
                    Next Up
                  </div>
                  <p className="text-sm font-bold text-white truncate">{nextTask.title}</p>
                </div>
              )}

              {/* Task list */}
              <div className="px-3 pb-3 space-y-0.5 max-h-44 overflow-y-auto">
                {tasks.slice(0, 8).map((task) => (
                  <button
                    key={task.id}
                    onClick={() => toggleComplete(task.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.04] transition-colors"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 flex-shrink-0 text-slate-600" />
                    )}
                    <span className={cn(
                      "text-xs truncate",
                      task.completed ? "text-slate-600 line-through" : "text-slate-300"
                    )}>
                      {task.title}
                    </span>
                  </button>
                ))}
              </div>

              {/* Quote */}
              <div className="mx-3 mb-4 rounded-xl bg-white/[0.03] border border-white/[0.05] px-3 py-2">
                <p className="text-[10px] text-slate-500 italic leading-relaxed line-clamp-2">"{quote}"</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
