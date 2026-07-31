import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Flame, Cloud, Sun, CloudRain } from "lucide-react";
import { getGreeting, formatTime, formatDate, getStreakEmoji } from "@/utils/dateUtils";

interface GreetingHeaderProps {
  streak: number;
}

export function GreetingHeader({ streak }: GreetingHeaderProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const greeting = getGreeting();
  const streakEmoji = getStreakEmoji(streak);

  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="flex items-start justify-between"
    >
      <div className="space-y-1">
        <motion.p
          className="text-sm font-medium tracking-widest uppercase text-indigo-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          {greeting}
        </motion.p>

        <motion.h1
          className="text-5xl font-black tracking-tight text-white"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3, type: "spring", stiffness: 120 }}
        >
          Today's Mission
        </motion.h1>

        <motion.p
          className="text-slate-400 text-sm font-medium"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          {formatDate(time)}
        </motion.p>
      </div>

      <div className="flex items-center gap-4">
        {/* Live Clock */}
        <motion.div
          className="text-right"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.3 }}
        >
          <div className="text-3xl font-bold tabular-nums text-white tracking-tight">
            {formatTime(time)}
          </div>
        </motion.div>

        {/* Streak */}
        <motion.div
          className="flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5, type: "spring" }}
          whileHover={{ scale: 1.05 }}
        >
          <Flame className="h-5 w-5 text-amber-400" />
          <div>
            <div className="text-xl font-bold text-amber-300">{streak}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-500">
              Day Streak
            </div>
          </div>
          <span className="text-xl">{streakEmoji}</span>
        </motion.div>
      </div>
    </motion.div>
  );
}
