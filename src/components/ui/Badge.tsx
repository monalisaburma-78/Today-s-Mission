import { cn } from "@/utils/cn";
import { Priority } from "@/types";

const priorityConfig: Record<Priority, { label: string; className: string }> = {
  high: { label: "High", className: "bg-rose-500/20 text-rose-300 border-rose-500/30" },
  medium: { label: "Medium", className: "bg-amber-500/20 text-amber-300 border-amber-500/30" },
  low: { label: "Low", className: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" },
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  const cfg = priorityConfig[priority];
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase", cfg.className)}>
      {cfg.label}
    </span>
  );
}

export function TagBadge({ tag }: { tag: string }) {
  if (!tag) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-indigo-500/15 border border-indigo-500/25 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
      #{tag}
    </span>
  );
}
