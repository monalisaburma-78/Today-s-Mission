import { motion } from "framer-motion";
import { GreetingHeader } from "@/components/dashboard/GreetingHeader";
import { TopPriorities } from "@/components/dashboard/TopPriorities";
import { TaskList } from "@/components/dashboard/TaskList";
import { FocusCard } from "@/components/dashboard/FocusCard";
import { ProgressCircle } from "@/components/dashboard/ProgressCircle";
import { Timeline } from "@/components/dashboard/Timeline";
import { DailyQuote } from "@/components/dashboard/DailyQuote";
import { useTasks } from "@/hooks/useTasks";
import { useStreak } from "@/hooks/useTasks";

export function DashboardPage() {
  useTasks();
  const streak = useStreak();

  return (
    <div className="flex h-full flex-col overflow-y-auto px-8 py-6 gap-6">
      {/* Header */}
      <GreetingHeader streak={streak} />

      {/* Top 3 Priorities */}
      <TopPriorities />

      {/* Focus + Progress + Tasks row */}
      <div className="flex flex-col lg:grid lg:grid-cols-[1fr_auto] gap-6">
        {/* Left column */}
        <div className="space-y-6">
          <FocusCard />
          <TaskList />
        </div>

        {/* Right column */}
        <div className="w-52 space-y-6">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
            className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4"
          >
            <ProgressCircle />
          </motion.div>
        </div>
      </div>

      {/* Timeline */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-6"
      >
        <Timeline />
      </motion.div>

      {/* Daily Quote */}
      <DailyQuote />
    </div>
  );
}
