import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, Circle, Star, Plus, Clock } from "lucide-react";
import { Task } from "@/types";
import { useTaskStore } from "@/stores/taskStore";
import { cn } from "@/utils/cn";
import { formatDuration } from "@/utils/dateUtils";

const priorityColors = {
  high: {
    border: "border-rose-500/30",
    bg: "bg-rose-500/5",
    glow: "hover:shadow-[0_0_30px_rgba(244,63,94,0.15)]",
    dot: "bg-rose-400",
    badge: "text-rose-400",
    icon: "text-rose-400",
    checkCompleted: "text-rose-400",
  },
  medium: {
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/5",
    glow: "hover:shadow-[0_0_30px_rgba(99,102,241,0.15)]",
    dot: "bg-indigo-400",
    badge: "text-indigo-400",
    icon: "text-indigo-400",
    checkCompleted: "text-indigo-400",
  },
  low: {
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/5",
    glow: "hover:shadow-[0_0_30px_rgba(16,185,129,0.15)]",
    dot: "bg-emerald-400",
    badge: "text-emerald-400",
    icon: "text-emerald-400",
    checkCompleted: "text-emerald-400",
  },
};

function PriorityCard({ task, index }: { task: Task; index: number }) {
  const { toggleComplete } = useTaskStore();
  const colors = priorityColors[task.priority];

  return (
    <motion.div
      key={task.id}
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ delay: index * 0.1, type: "spring", stiffness: 120 }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      className={cn(
        "group relative flex flex-col justify-between rounded-2xl border p-6",
        "backdrop-blur-xl transition-all duration-300",
        "bg-white/[0.04] shadow-[0_8px_32px_rgba(0,0,0,0.4)]",
        colors.border,
        colors.glow,
        task.completed && "opacity-60"
      )}
    >
      {/* Priority Indicator */}
      <div className="flex items-start justify-between">
        <div className={cn("h-2 w-2 rounded-full mt-1", colors.dot)} />
        <Star className={cn("h-4 w-4", colors.icon)} fill="currentColor" />
      </div>

      {/* Task Title */}
      <div className="my-4">
        <h3
          className={cn(
            "text-xl font-bold leading-tight text-white transition-all",
            task.completed && "line-through text-slate-500"
          )}
        >
          {task.title}
        </h3>
        {task.estimatedDuration > 0 && (
          <div className="mt-2 flex items-center gap-1 text-slate-400 text-sm">
            <Clock className="h-3.5 w-3.5" />
            <span>{formatDuration(task.estimatedDuration)}</span>
          </div>
        )}
      </div>

      {/* Complete button */}
      <motion.button
        onClick={() => toggleComplete(task.id)}
        whileTap={{ scale: 0.9 }}
        className="flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
      >
        {task.completed ? (
          <CheckCircle2 className={cn("h-5 w-5", colors.checkCompleted)} />
        ) : (
          <Circle className="h-5 w-5" />
        )}
        <span>{task.completed ? "Completed" : "Mark done"}</span>
      </motion.button>

      {/* Completion overlay shimmer */}
      {task.completed && (
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          className="absolute inset-0 rounded-2xl bg-gradient-to-r from-transparent via-white/[0.02] to-transparent"
          style={{ originX: 0 }}
        />
      )}
    </motion.div>
  );
}

export function TopPriorities() {
  const { getTopPriorities, tasks } = useTaskStore();
  const topPriorities = getTopPriorities();

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
          Top Priorities
        </h2>
        <span className="text-xs text-slate-600">
          {topPriorities.filter((t) => t.completed).length}/{topPriorities.length} done
        </span>
      </div>

      <AnimatePresence mode="popLayout">
        {topPriorities.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 p-10 text-center"
          >
            <Star className="h-8 w-8 text-slate-600 mb-3" />
            <p className="text-slate-500 text-sm">No top priorities set</p>
            <p className="text-slate-600 text-xs mt-1">Mark tasks as top priority to see them here</p>
          </motion.div>
        ) : (
          <div className="grid grid-cols-3 gap-4">
            {topPriorities.map((task, i) => (
              <PriorityCard key={task.id} task={task} index={i} />
            ))}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
