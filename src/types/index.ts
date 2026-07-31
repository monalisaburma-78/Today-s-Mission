export type Priority = "high" | "medium" | "low";
export type KanbanStatus = "todo" | "in_progress" | "completed";

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  sortOrder: number;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  notes: string;
  completed: boolean;
  status: KanbanStatus;
  priority: Priority;
  isTopPriority: boolean;
  dueDate: string;
  dueTime: string;
  estimatedDuration: number;
  tag: string;
  subtasks: Subtask[];
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskInput {
  title: string;
  description?: string;
  notes?: string;
  priority?: Priority;
  isTopPriority?: boolean;
  dueDate?: string;
  dueTime?: string;
  estimatedDuration?: number;
  tag?: string;
  status?: string;
}

export interface FocusSession {
  id: string;
  taskId: string;
  startedAt: string;
  endedAt: string | null;
  duration: number | null; // seconds
  completed: boolean;
}

export interface DailyStat {
  date: string;
  tasksCompleted: number;
  tasksTotal: number;
  focusMinutes: number;
}

export interface Settings {
  theme: "dark" | "light" | "system";
  notificationFrequency: number;  // minutes
  alwaysOnTop: boolean;
  autoStart: boolean;
  widgetOpacity: number;          // 0-100
  accentColor: string;
  fontSize: "small" | "medium" | "large";
  productivityGoal: number;       // tasks per day
  workingHoursStart: string;      // HH:MM
  workingHoursEnd: string;        // HH:MM
  showWeather: boolean;
  weatherCity: string;
  firstDayOfWeek: "monday" | "sunday";
}

export interface Analytics {
  weeklyCompletionRate: number;   // 0-100
  dailyStreak: number;
  averageCompletedTasks: number;
  totalFocusMinutes: number;
  dailyStats: DailyStat[];
  tasksByPriority: { high: number; medium: number; low: number };
  tasksByTag: Record<string, number>;
}

export interface WeatherData {
  temperature: number;
  condition: string;
  icon: string;
  city: string;
  humidity: number;
  windSpeed: number;
}

export type AppView = "dashboard" | "tasks" | "analytics" | "settings";

export interface TimelineEntry {
  time: string;
  label: string;
  completed: boolean;
  taskId: string;
}
