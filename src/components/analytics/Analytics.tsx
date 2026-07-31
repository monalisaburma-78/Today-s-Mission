import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { TrendingUp, Flame, Clock, CheckCircle2, Target } from "lucide-react";
import { Analytics as AnalyticsType } from "@/types";
import { db } from "@/services/database";
import { GlassCard } from "@/components/ui/GlassCard";
import { format, parseISO } from "date-fns";

const COLORS = ["#6366F1", "#10B981", "#F59E0B", "#F43F5E"];

function StatCard({ icon: Icon, label, value, sub, color }: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  sub?: string;
  color: string;
}) {
  return (
    <GlassCard className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-black" style={{ color }}>{value}</p>
          {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
        </div>
        <div className="rounded-xl p-2.5" style={{ background: `${color}15` }}>
          <Icon className="h-5 w-5" style={{ color }} />
        </div>
      </div>
    </GlassCard>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/90 backdrop-blur-md px-3 py-2 text-xs shadow-xl">
      <p className="text-slate-400 mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} className="font-semibold" style={{ color: p.color }}>
          {p.value} {p.name}
        </p>
      ))}
    </div>
  );
};

export function AnalyticsView() {
  const [analytics, setAnalytics] = useState<AnalyticsType | null>(null);

  useEffect(() => {
    db.getAnalytics().then(setAnalytics);
  }, []);

  if (!analytics) {
    return (
      <div className="flex items-center justify-center h-64">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
          className="h-8 w-8 rounded-full border-2 border-indigo-500 border-t-transparent"
        />
      </div>
    );
  }

  const completionData = analytics.dailyStats.map((d) => ({
    date: format(parseISO(d.date), "MMM d"),
    completed: d.tasksCompleted,
    total: d.tasksTotal,
    rate: d.tasksTotal > 0 ? Math.round((d.tasksCompleted / d.tasksTotal) * 100) : 0,
    focus: d.focusMinutes,
  }));

  const tagData = Object.entries(analytics.tasksByTag).map(([name, value]) => ({
    name,
    value,
  }));

  const priorityData = [
    { name: "High", value: analytics.tasksByPriority.high, color: "#F43F5E" },
    { name: "Medium", value: analytics.tasksByPriority.medium, color: "#6366F1" },
    { name: "Low", value: analytics.tasksByPriority.low, color: "#10B981" },
  ];

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-black text-white">Analytics</h1>
        <p className="text-slate-500 text-sm mt-1">Your productivity insights</p>
      </motion.div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard icon={TrendingUp} label="Weekly Rate" value={`${analytics.weeklyCompletionRate}%`} sub="completion rate" color="#6366F1" />
        <StatCard icon={Flame} label="Day Streak" value={analytics.dailyStreak} sub="days in a row" color="#F59E0B" />
        <StatCard icon={CheckCircle2} label="Daily Avg" value={analytics.averageCompletedTasks.toFixed(1)} sub="tasks completed" color="#10B981" />
        <StatCard icon={Clock} label="Focus Time" value={`${Math.round(analytics.totalFocusMinutes / 60)}h`} sub="this week" color="#06B6D4" />
      </div>

      {/* Completion rate chart */}
      <GlassCard className="p-6">
        <h3 className="text-sm font-semibold text-slate-300 mb-4">Daily Completion Rate</h3>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={completionData}>
            <defs>
              <linearGradient id="rateGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" tick={{ fill: "#64748B", fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: "#64748B", fontSize: 11 }} axisLine={false} tickLine={false} domain={[0, 100]} unit="%" />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="rate" name="Completion" stroke="#6366F1" strokeWidth={2} fill="url(#rateGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </GlassCard>

      <div className="grid grid-cols-2 gap-4">
        {/* Tasks completed chart */}
        <GlassCard className="p-6">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">Tasks Completed</h3>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={completionData}>
              <XAxis dataKey="date" tick={{ fill: "#64748B", fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="completed" name="Done" fill="#10B981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </GlassCard>

        {/* Priority breakdown */}
        <GlassCard className="p-6">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">By Priority</h3>
          <div className="flex items-center gap-6">
            <ResponsiveContainer width={130} height={130}>
              <PieChart>
                <Pie data={priorityData} innerRadius={40} outerRadius={60} paddingAngle={3} dataKey="value">
                  {priorityData.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2">
              {priorityData.map((p) => (
                <div key={p.name} className="flex items-center gap-2 text-xs">
                  <div className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                  <span className="text-slate-400 w-14">{p.name}</span>
                  <span className="font-bold text-white">{p.value}</span>
                </div>
              ))}
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Focus time chart */}
      <GlassCard className="p-6">
        <h3 className="text-sm font-semibold text-slate-300 mb-4">Focus Minutes per Day</h3>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={completionData}>
            <defs>
              <linearGradient id="focusGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#06B6D4" />
                <stop offset="100%" stopColor="#6366F1" />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" tick={{ fill: "#64748B", fontSize: 10 }} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="focus" name="Minutes" fill="url(#focusGrad)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </GlassCard>
    </div>
  );
}
