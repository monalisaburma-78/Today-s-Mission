import { format, isToday, isTomorrow, isPast, parseISO, differenceInDays } from "date-fns";

export function getTodayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  if (hour < 21) return "Good Evening";
  return "Good Night";
}

export function formatTime(date: Date): string {
  return format(date, "hh:mm a");
}

export function formatDate(date: Date): string {
  return format(date, "EEEE, d MMMM yyyy");
}

export function formatDateShort(dateStr: string): string {
  const date = parseISO(dateStr);
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  return format(date, "MMM d");
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function formatSeconds(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function isOverdue(dueDate: string, dueTime?: string): boolean {
  if (!dueDate) return false;
  try {
    const dateStr = dueTime ? `${dueDate}T${dueTime}` : `${dueDate}T23:59:59`;
    return isPast(parseISO(dateStr));
  } catch {
    return false;
  }
}

export function getDayName(): string {
  return format(new Date(), "EEEE");
}

export function getWeekRange(): { start: string; end: string } {
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const start = new Date(now.setDate(diff));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return {
    start: format(start, "yyyy-MM-dd"),
    end: format(end, "yyyy-MM-dd"),
  };
}

export function getStreakEmoji(streak: number): string {
  if (streak >= 30) return "🔥🔥🔥";
  if (streak >= 14) return "🔥🔥";
  if (streak >= 7) return "🔥";
  if (streak >= 3) return "⚡";
  return "✨";
}

export function daysAgo(dateStr: string): number {
  return differenceInDays(new Date(), parseISO(dateStr));
}
