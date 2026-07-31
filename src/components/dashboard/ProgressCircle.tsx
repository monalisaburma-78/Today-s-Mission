import { motion, useSpring, useTransform } from "framer-motion";
import { useEffect } from "react";
import { useTaskStore } from "@/stores/taskStore";

const SIZE = 180;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ProgressCircle() {
  const { getProgressPercent, getCompletedCount, getTotalCount } = useTaskStore();
  const percent = getProgressPercent();
  const completed = getCompletedCount();
  const total = getTotalCount();

  const spring = useSpring(percent, { stiffness: 80, damping: 20 });
  const strokeDashoffset = useTransform(
    spring,
    (val) => CIRCUMFERENCE - (val / 100) * CIRCUMFERENCE
  );

  useEffect(() => {
    spring.set(percent);
  }, [percent, spring]);

  const getColor = (p: number) => {
    if (p >= 80) return "#10B981";
    if (p >= 50) return "#6366F1";
    if (p >= 25) return "#F59E0B";
    return "#F43F5E";
  };

  const color = getColor(percent);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="text-xs font-semibold uppercase tracking-widest text-slate-500">
        Progress
      </div>

      <div className="relative flex items-center justify-center">
        <svg width={SIZE} height={SIZE} className="-rotate-90">
          {/* Background track */}
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth={STROKE}
          />
          {/* Progress arc */}
          <motion.circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke={color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            style={{ strokeDashoffset }}
            filter={`drop-shadow(0 0 8px ${color}80)`}
          />
        </svg>

        {/* Center content */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <motion.span
            className="text-4xl font-black tabular-nums"
            style={{ color }}
            key={percent}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200 }}
          >
            {percent}%
          </motion.span>
          <span className="text-xs text-slate-500 font-medium mt-0.5">
            Completed
          </span>
        </div>
      </div>

      {/* Count */}
      <motion.div
        className="text-center"
        key={`${completed}-${total}`}
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <span className="text-2xl font-bold text-white">{completed}</span>
        <span className="text-slate-500 text-lg"> / {total}</span>
        <p className="text-xs text-slate-500 mt-1">Tasks Done</p>
      </motion.div>
    </div>
  );
}
