import { motion } from "framer-motion";
import { LayoutDashboard, CheckSquare, BarChart2, Settings, Zap, PictureInPicture2 } from "lucide-react";
import { AppView } from "@/types";
import { useTaskStore } from "@/stores/taskStore";
import { cn } from "@/utils/cn";

async function openWidget() {
  if (!("__TAURI_INTERNALS__" in window)) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("open_widget");
  } catch {}
}

const navItems: { id: AppView; icon: React.ElementType; label: string }[] = [
  { id: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { id: "tasks", icon: CheckSquare, label: "Tasks" },
  { id: "analytics", icon: BarChart2, label: "Analytics" },
  { id: "settings", icon: Settings, label: "Settings" },
];

interface SidebarProps {
  view: AppView;
  onViewChange: (v: AppView) => void;
}

export function Sidebar({ view, onViewChange }: SidebarProps) {
  const { getProgressPercent, getCompletedCount, getTotalCount } = useTaskStore();
  const progress = getProgressPercent();

  return (
    <div className="flex h-full w-16 flex-col items-center border-r border-white/[0.06] bg-[#07070F] py-5 gap-1">
      {/* Logo */}
      <motion.div
        className="mb-4 flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 shadow-[0_0_20px_rgba(99,102,241,0.4)]"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
      >
        <Zap className="h-5 w-5 text-white" fill="white" />
      </motion.div>

      {/* Nav */}
      <nav className="flex flex-col items-center gap-1 flex-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <motion.button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={cn(
                "group relative flex h-10 w-10 items-center justify-center rounded-xl transition-all",
                active
                  ? "bg-indigo-600 text-white shadow-[0_0_15px_rgba(99,102,241,0.4)]"
                  : "text-slate-600 hover:bg-white/[0.06] hover:text-slate-300"
              )}
              title={item.label}
            >
              <Icon className="h-5 w-5" />

              {/* Active indicator */}
              {active && (
                <motion.div
                  layoutId="activeNav"
                  className="absolute -left-[1px] h-5 w-0.5 rounded-r bg-indigo-400"
                />
              )}

              {/* Tooltip */}
              <span className="absolute left-14 z-50 hidden rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-xs font-medium text-white shadow-xl group-hover:block whitespace-nowrap">
                {item.label}
              </span>
            </motion.button>
          );
        })}
      </nav>

      {/* Widget toggle button */}
      <motion.button
        onClick={openWidget}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="group relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-white/[0.06] hover:text-indigo-400 transition-all"
        title="Open Widget"
      >
        <PictureInPicture2 className="h-5 w-5" />
        <span className="absolute left-14 z-50 hidden rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-xs font-medium text-white shadow-xl group-hover:block whitespace-nowrap">
          Open Widget
        </span>
      </motion.button>

      {/* Progress ring */}
      <div className="relative flex items-center justify-center">
        <svg width={36} height={36} className="-rotate-90">
          <circle cx={18} cy={18} r={14} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={3} />
          <motion.circle
            cx={18} cy={18} r={14} fill="none"
            stroke="#6366F1" strokeWidth={3} strokeLinecap="round"
            strokeDasharray={2 * Math.PI * 14}
            animate={{ strokeDashoffset: 2 * Math.PI * 14 * (1 - progress / 100) }}
            transition={{ duration: 0.6 }}
          />
        </svg>
        <span className="absolute text-[9px] font-bold text-indigo-400">{progress}%</span>
      </div>
    </div>
  );
}
