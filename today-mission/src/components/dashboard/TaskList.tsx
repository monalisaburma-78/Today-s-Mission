import { useState, useEffect, useRef, forwardRef } from "react";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import * as Dialog from "@radix-ui/react-dialog";
import {
  DndContext,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
} from "@dnd-kit/core";
import {
  Calendar, CheckCircle2, Circle, Plus, X, Trash2,
  Zap, GripVertical,
} from "lucide-react";
import { Task, Subtask, KanbanStatus } from "@/types";
import { useTaskStore } from "@/stores/taskStore";
import { cn } from "@/utils/cn";
import { formatDateShort } from "@/utils/dateUtils";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime12h(time: string): string {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function formatDeadline(dueDate: string, dueTime: string): string | null {
  if (!dueDate && !dueTime) return null;
  const parts: string[] = [];
  if (dueDate) parts.push(formatDateShort(dueDate));
  if (dueTime) parts.push(formatTime12h(dueTime));
  return parts.join(" • ") || null;
}

// ─── Column config ────────────────────────────────────────────────────────────

const COLUMNS: {
  id: KanbanStatus;
  label: string;
  Icon: React.ElementType;
  iconClass: string;
  labelClass: string;
  countClass: string;
  emptyText: string;
  overBorder: string;
  overBg: string;
}[] = [
  {
    id: "todo",
    label: "To Do",
    Icon: Circle,
    iconClass: "text-slate-400",
    labelClass: "text-slate-300",
    countClass: "bg-slate-500/20 text-slate-400",
    emptyText: "No pending tasks",
    overBorder: "border-indigo-500/50",
    overBg: "bg-indigo-500/[0.04]",
  },
  {
    id: "in_progress",
    label: "In Progress",
    Icon: Zap,
    iconClass: "text-amber-400",
    labelClass: "text-amber-300",
    countClass: "bg-amber-500/20 text-amber-400",
    emptyText: "Drag tasks here to start",
    overBorder: "border-amber-500/50",
    overBg: "bg-amber-500/[0.04]",
  },
  {
    id: "completed",
    label: "Completed",
    Icon: CheckCircle2,
    iconClass: "text-emerald-400",
    labelClass: "text-emerald-300",
    countClass: "bg-emerald-500/20 text-emerald-400",
    emptyText: "No completed tasks yet",
    overBorder: "border-emerald-500/50",
    overBg: "bg-emerald-500/[0.04]",
  },
];

// ─── Edit Task Dialog ─────────────────────────────────────────────────────────

interface EditDialogProps {
  task: Task;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function EditTaskDialog({ task, open, onOpenChange }: EditDialogProps) {
  const { updateTask, deleteTask, addSubtask, toggleSubtask, deleteSubtask } = useTaskStore();

  const [title, setTitle] = useState(task.title);
  const [dueDate, setDueDate] = useState(task.dueDate);
  const [dueTime, setDueTime] = useState(task.dueTime);
  const [notes, setNotes] = useState(task.notes);
  const [localSubtasks, setLocalSubtasks] = useState<Subtask[]>(task.subtasks);
  const [newSubtask, setNewSubtask] = useState("");
  const [saving, setSaving] = useState(false);
  const subtaskInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTitle(task.title);
      setDueDate(task.dueDate);
      setDueTime(task.dueTime);
      setNotes(task.notes);
      setLocalSubtasks(task.subtasks);
      setNewSubtask("");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      await updateTask(task.id, { title: title.trim(), dueDate, dueTime, notes });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    await deleteTask(task.id);
    onOpenChange(false);
  };

  const handleAddSubtask = async () => {
    const trimmed = newSubtask.trim();
    if (!trimmed) return;
    const created = await addSubtask(task.id, trimmed);
    setLocalSubtasks((prev) => [...prev, created]);
    setNewSubtask("");
    subtaskInputRef.current?.focus();
  };

  const handleToggleSubtask = async (subtask: Subtask) => {
    const next = !subtask.completed;
    setLocalSubtasks((prev) =>
      prev.map((s) => (s.id === subtask.id ? { ...s, completed: next } : s))
    );
    await toggleSubtask(subtask.id, task.id, next);
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    setLocalSubtasks((prev) => prev.filter((s) => s.id !== subtaskId));
    await deleteSubtask(subtaskId, task.id);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2",
            "w-full max-w-lg max-h-[90vh] overflow-y-auto",
            "rounded-2xl border border-white/[0.08] bg-[#0d0e1a] shadow-2xl outline-none p-6"
          )}
        >
          <div className="flex items-center justify-between mb-5">
            <Dialog.Title className="text-sm font-semibold uppercase tracking-widest text-slate-400">
              Edit Task
            </Dialog.Title>
            <Dialog.Close className="rounded-lg p-1.5 text-slate-600 hover:text-slate-400 hover:bg-white/[0.05] transition-colors">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="space-y-4">
            {/* Title */}
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5">Task Title</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSave()}
                placeholder="What needs to be done?"
                autoFocus
                className={cn(
                  "w-full rounded-xl border border-white/[0.08] bg-white/[0.04]",
                  "px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600",
                  "outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors"
                )}
              />
            </div>

            {/* Deadline */}
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5">Deadline</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={cn(
                    "flex-1 rounded-xl border border-white/[0.08] bg-white/[0.04]",
                    "px-3.5 py-2.5 text-sm text-white",
                    "outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors",
                    "[color-scheme:dark]"
                  )}
                />
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className={cn(
                    "w-36 rounded-xl border border-white/[0.08] bg-white/[0.04]",
                    "px-3.5 py-2.5 text-sm text-white",
                    "outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors",
                    "[color-scheme:dark]"
                  )}
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1.5">Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes, links, or context..."
                rows={3}
                className={cn(
                  "w-full rounded-xl border border-white/[0.08] bg-white/[0.04]",
                  "px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600",
                  "outline-none focus:border-indigo-500/50 focus:bg-white/[0.06] transition-colors",
                  "resize-none leading-relaxed"
                )}
              />
            </div>

            {/* Subtasks */}
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-2">Subtasks</label>
              <div className="space-y-1 mb-2">
                <AnimatePresence initial={false}>
                  {localSubtasks.map((subtask) => (
                    <motion.div
                      key={subtask.id}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.15 }}
                      className="flex items-center gap-2.5 group"
                    >
                      <button
                        onClick={() => handleToggleSubtask(subtask)}
                        className="flex-shrink-0 text-slate-500 hover:text-indigo-400 transition-colors"
                      >
                        {subtask.completed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Circle className="h-4 w-4" />
                        )}
                      </button>
                      <span className={cn(
                        "flex-1 text-sm",
                        subtask.completed ? "text-slate-500 line-through" : "text-slate-300"
                      )}>
                        {subtask.title}
                      </span>
                      <button
                        onClick={() => handleDeleteSubtask(subtask.id)}
                        className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-slate-600 hover:text-rose-400 transition-all"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
              <div className="flex gap-2">
                <input
                  ref={subtaskInputRef}
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddSubtask(); } }}
                  placeholder="Add a subtask..."
                  className={cn(
                    "flex-1 rounded-xl border border-white/[0.06] bg-white/[0.03]",
                    "px-3 py-2 text-sm text-white placeholder:text-slate-600",
                    "outline-none focus:border-indigo-500/40 transition-colors"
                  )}
                />
                <button
                  onClick={handleAddSubtask}
                  disabled={!newSubtask.trim()}
                  className={cn(
                    "rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    newSubtask.trim()
                      ? "bg-indigo-600/80 text-white hover:bg-indigo-500"
                      : "bg-white/[0.04] text-slate-600 cursor-not-allowed"
                  )}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between mt-6 pt-4 border-t border-white/[0.06]">
            <button
              onClick={handleDelete}
              className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <div className="flex gap-2">
              <Dialog.Close className="rounded-xl px-4 py-2 text-sm text-slate-400 hover:bg-white/[0.05] transition-colors">
                Cancel
              </Dialog.Close>
              <button
                onClick={handleSave}
                disabled={!title.trim() || saving}
                className={cn(
                  "rounded-xl px-4 py-2 text-sm font-semibold transition-colors",
                  title.trim()
                    ? "bg-indigo-600 text-white hover:bg-indigo-500"
                    : "bg-white/[0.05] text-slate-600 cursor-not-allowed"
                )}
              >
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// ─── Kanban Card ──────────────────────────────────────────────────────────────

interface KanbanCardProps {
  task: Task;
  isDragging?: boolean;
  onEdit: () => void;
  overlay?: boolean;
}

function KanbanCardContent({ task, isDragging, overlay }: { task: Task; isDragging?: boolean; overlay?: boolean }) {
  const deadline = formatDeadline(task.dueDate, task.dueTime);
  const completedSubs = task.subtasks.filter((s) => s.completed).length;
  const totalSubs = task.subtasks.length;
  const subPct = totalSubs > 0 ? (completedSubs / totalSubs) * 100 : 0;

  return (
    <div
      className={cn(
        "group relative rounded-xl border border-white/[0.07] bg-[#0c0d1a]",
        "p-3 select-none touch-none",
        "hover:border-indigo-500/25 hover:bg-[#0e0f1f]",
        "transition-colors duration-150",
        task.status === "completed" && "opacity-55",
        isDragging && "opacity-40",
        overlay && "shadow-2xl shadow-indigo-900/30 rotate-1 border-indigo-500/30"
      )}
    >
      <div className="absolute right-2 top-3 opacity-0 group-hover:opacity-25 transition-opacity pointer-events-none">
        <GripVertical className="h-4 w-4 text-slate-300" />
      </div>
      <p className={cn(
        "text-sm font-medium text-white leading-snug pr-5",
        task.status === "completed" && "line-through text-slate-400"
      )}>
        {task.title}
      </p>
      {deadline && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
          <Calendar className="h-3 w-3 flex-shrink-0" />
          <span>{deadline}</span>
        </div>
      )}
      {totalSubs > 0 && (
        <div className="mt-2 flex items-center gap-2">
          <div className="flex-1 h-1 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
              style={{ width: `${subPct}%` }}
            />
          </div>
          <span className="text-[10px] text-slate-500 tabular-nums flex-shrink-0">
            {completedSubs}/{totalSubs}
          </span>
        </div>
      )}
    </div>
  );
}

const KanbanCard = forwardRef<HTMLDivElement, KanbanCardProps>(function KanbanCard(
  { task, isDragging, onEdit },
  _ref
) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: task.id });
  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 }
    : undefined;

  return (
    <motion.div
      layout
      layoutId={`card-${task.id}`}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.92, transition: { duration: 0.15 } }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onEdit}
      className="cursor-grab active:cursor-grabbing"
    >
      <KanbanCardContent task={task} isDragging={isDragging} />
    </motion.div>
  );
});

// ─── Add Task Row ─────────────────────────────────────────────────────────────

function AddTaskRow({ onAdd }: { onAdd: (title: string) => void }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      onAdd(title.trim());
      setTitle("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className={cn(
        "flex items-center gap-2 rounded-xl border border-dashed border-white/[0.08]",
        "bg-white/[0.01] px-3 py-2 transition-colors",
        "hover:border-indigo-500/30 hover:bg-indigo-500/[0.02] focus-within:border-indigo-500/40"
      )}>
        <Plus className="h-3.5 w-3.5 text-slate-600 flex-shrink-0" />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a task..."
          disabled={busy}
          className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-600 outline-none"
        />
        <AnimatePresence>
          {title.trim() && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              type="submit"
              disabled={busy}
              className="rounded-lg bg-indigo-600/80 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-indigo-500 transition-colors"
            >
              Add
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
}

// ─── Droppable column wrapper ─────────────────────────────────────────────────

function DroppableColumn({
  col,
  children,
}: {
  col: typeof COLUMNS[number];
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: col.id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col rounded-2xl border min-h-[180px]",
        "transition-all duration-200",
        isOver ? `${col.overBorder} ${col.overBg}` : "border-white/[0.06] bg-white/[0.02]"
      )}
    >
      {children}
    </div>
  );
}

// ─── Kanban Board (exported as TaskList for backward compat) ───────────────────

export function TaskList() {
  const { tasks, addTask, updateTaskStatus } = useTaskStore();
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } })
  );

  const tasksByStatus: Record<KanbanStatus, Task[]> = {
    todo: tasks.filter((t) => t.status === "todo"),
    in_progress: tasks.filter((t) => t.status === "in_progress"),
    completed: tasks.filter((t) => t.status === "completed"),
  };

  const draggedTask = draggedTaskId ? tasks.find((t) => t.id === draggedTaskId) : null;

  const handleDragStart = (e: DragStartEvent) => {
    setDraggedTaskId(e.active.id as string);
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setDraggedTaskId(null);
    const { active, over } = e;
    if (!over) return;
    const taskId = active.id as string;
    const newStatus = over.id as KanbanStatus;
    const task = tasks.find((t) => t.id === taskId);
    if (task && task.status !== newStatus) {
      updateTaskStatus(taskId, newStatus);
    }
  };

  const handleAddTask = async (title: string) => {
    await addTask({ title });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-500">
          Today's Tasks
        </h2>
        <span className="text-xs text-slate-600">{tasks.length} total</span>
      </div>

      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <LayoutGroup>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {COLUMNS.map((col) => {
              const colTasks = tasksByStatus[col.id];

              return (
                <DroppableColumn key={col.id} col={col}>
                  {/* Column header */}
                  <div className="flex items-center justify-between px-3.5 py-3 border-b border-white/[0.05]">
                    <div className="flex items-center gap-2">
                      <col.Icon className={cn("h-3.5 w-3.5", col.iconClass)} />
                      <span className={cn("text-[11px] font-bold uppercase tracking-wider", col.labelClass)}>
                        {col.label}
                      </span>
                    </div>
                    <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded-full", col.countClass)}>
                      {colTasks.length}
                    </span>
                  </div>

                  {/* Cards */}
                  <div className="flex-1 p-2.5 space-y-2">
                    <AnimatePresence>
                      {colTasks.map((task) => (
                        <KanbanCard
                          key={task.id}
                          task={task}
                          isDragging={draggedTaskId === task.id}
                          onEdit={() => setEditingTask(task)}
                        />
                      ))}
                    </AnimatePresence>

                    {colTasks.length === 0 && (
                      <motion.p
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="pt-6 pb-2 text-center text-[11px] italic text-slate-700"
                      >
                        {col.emptyText}
                      </motion.p>
                    )}
                  </div>

                  {/* Add task — only in To Do column */}
                  {col.id === "todo" && (
                    <div className="px-2.5 pb-2.5">
                      <AddTaskRow onAdd={handleAddTask} />
                    </div>
                  )}
                </DroppableColumn>
              );
            })}
          </div>
        </LayoutGroup>

        {/* Drag overlay — rendered at document root so it floats above everything */}
        <DragOverlay dropAnimation={null}>
          {draggedTask ? (
            <div className="w-64 pointer-events-none">
              <KanbanCardContent task={draggedTask} overlay />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Edit dialog — rendered outside AnimatePresence to avoid portal conflicts */}
      {editingTask && (
        <EditTaskDialog
          task={editingTask}
          open={true}
          onOpenChange={(open) => { if (!open) setEditingTask(null); }}
        />
      )}
    </div>
  );
}
