const QUOTES = [
  { text: "Small progress every day adds up to remarkable results.", author: "Anonymous" },
  { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "Either you run the day or the day runs you.", author: "Jim Rohn" },
  { text: "Action is the foundational key to all success.", author: "Pablo Picasso" },
  { text: "Your future is created by what you do today, not tomorrow.", author: "Robert Kiyosaki" },
  { text: "Start where you are. Use what you have. Do what you can.", author: "Arthur Ashe" },
  { text: "The way to get started is to quit talking and begin doing.", author: "Walt Disney" },
  { text: "Dream big. Start small. Act now.", author: "Robin Sharma" },
  { text: "Discipline is the bridge between goals and accomplishment.", author: "Jim Rohn" },
  { text: "Be so good they can't ignore you.", author: "Steve Martin" },
  { text: "Quality is not an act. It is a habit.", author: "Aristotle" },
  { text: "Success is the sum of small efforts repeated day in and day out.", author: "Robert Collier" },
];

let tasks = [];
let isConnected = false;

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  startClock();
  renderGreeting();
  renderQuote();
  loadTasks();

  document.getElementById("newTaskInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") addTask();
  });
});

// ── Clock & Date ──────────────────────────────────────────────────────────────
function startClock() {
  updateClock();
  setInterval(updateClock, 1000);
}

function updateClock() {
  const now = new Date();
  const h = String(now.getHours() % 12 || 12).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  const ampm = now.getHours() >= 12 ? "PM" : "AM";
  document.getElementById("clock").textContent = `${h}:${m} ${ampm}`;
}

function renderGreeting() {
  const hour = new Date().getHours();
  let greeting = "Good Morning";
  if (hour >= 12 && hour < 17) greeting = "Good Afternoon";
  else if (hour >= 17 && hour < 21) greeting = "Good Evening";
  else if (hour >= 21) greeting = "Good Night";
  document.getElementById("greeting").textContent = greeting;

  const now = new Date();
  const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  document.getElementById("dateText").textContent = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
}

function renderQuote() {
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const q = QUOTES[dayOfYear % QUOTES.length];
  document.getElementById("quoteText").textContent = `"${q.text}"`;
  document.getElementById("quoteAuthor").textContent = `— ${q.author}`;
}

// ── Tasks ─────────────────────────────────────────────────────────────────────
async function loadTasks() {
  // Try desktop app first
  try {
    const result = await chrome.runtime.sendMessage({ type: "FETCH_TASKS" });
    tasks = result.tasks ?? [];
    isConnected = result.ok;
  } catch {
    // Load from local storage fallback
    const stored = await new Promise((r) => chrome.storage.local.get("tasks", (d) => r(d.tasks)));
    tasks = stored ?? getSeedTasks();
    isConnected = false;
  }

  updateSyncStatus();
  renderAll();

  // Fetch streak
  if (isConnected) {
    try {
      const res = await fetch("http://localhost:3947/api/get_streak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        const streak = await res.json();
        document.getElementById("streakCount").textContent = streak;
      }
    } catch {}
  } else {
    document.getElementById("streakCount").textContent = "—";
  }
}

function getSeedTasks() {
  const today = new Date().toISOString().split("T")[0];
  return [
    { id: "1", title: "Morning Planning", completed: true, priority: "medium", isTopPriority: false, dueTime: "09:00", estimatedDuration: 20 },
    { id: "2", title: "Finish AI Project", completed: false, priority: "high", isTopPriority: true, dueTime: "14:00", estimatedDuration: 120 },
    { id: "3", title: "Client Meeting", completed: false, priority: "high", isTopPriority: true, dueTime: "11:00", estimatedDuration: 60 },
    { id: "4", title: "Gym", completed: false, priority: "medium", isTopPriority: true, dueTime: "18:00", estimatedDuration: 90 },
    { id: "5", title: "Reply Emails", completed: true, priority: "low", isTopPriority: false, dueTime: "09:30", estimatedDuration: 30 },
    { id: "6", title: "Study AI", completed: false, priority: "medium", isTopPriority: false, dueTime: "16:00", estimatedDuration: 45 },
  ];
}

function updateSyncStatus() {
  const dot = document.getElementById("syncDot");
  const status = document.getElementById("syncStatus");
  if (isConnected) {
    dot.className = "sync-dot";
    status.textContent = "Synced with desktop";
  } else {
    dot.className = "sync-dot offline";
    status.textContent = "Desktop app offline";
  }
}

function renderAll() {
  renderPriorities();
  renderProgress();
  renderNextTask();
  renderTaskList();
}

function renderPriorities() {
  const grid = document.getElementById("prioritiesGrid");
  const tops = tasks.filter((t) => t.isTopPriority).slice(0, 3);

  if (tops.length === 0) {
    grid.innerHTML = `<div style="color:var(--dim);font-size:13px;padding:10px;grid-column:span 3;text-align:center;">No top priorities set. Open the desktop app to set them.</div>`;
    return;
  }

  const dotClass = (p) => p === "high" ? "dot-high" : p === "medium" ? "dot-med" : "dot-low";

  grid.innerHTML = tops.map((task) => `
    <div class="priority-card ${task.completed ? "done" : ""}" onclick="toggleTask('${task.id}')">
      <div class="dot ${dotClass(task.priority)}"></div>
      <div class="task-name ${task.completed ? "done-text" : ""}">${escapeHtml(task.title)}</div>
      <button class="complete-btn">
        <div class="check-icon ${task.completed ? "checked" : ""}">
          ${task.completed ? "✓" : ""}
        </div>
        <span>${task.completed ? "Completed" : "Mark done"}</span>
      </button>
    </div>
  `).join("");
}

function renderProgress() {
  const total = tasks.length;
  const done = tasks.filter((t) => t.completed).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  document.getElementById("progressCount").textContent = `${done} / ${total} tasks`;
  document.getElementById("progressPct").textContent = `${pct}%`;
  document.getElementById("progressFill").style.width = `${pct}%`;
}

function renderNextTask() {
  const next = tasks.find((t) => !t.completed && t.isTopPriority) ?? tasks.find((t) => !t.completed);
  const el = document.getElementById("nextTaskEl");
  if (next) {
    el.style.display = "flex";
    document.getElementById("nextTaskTitle").textContent = next.title;
  } else {
    el.style.display = "none";
  }
}

function renderTaskList() {
  const list = document.getElementById("taskList");

  if (tasks.length === 0) {
    list.innerHTML = `<div style="color:var(--dim);font-size:13px;padding:8px 12px;">No tasks today. Add one above!</div>`;
    return;
  }

  const sorted = [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return (a.dueTime || "99:99").localeCompare(b.dueTime || "99:99");
  });

  list.innerHTML = sorted.map((task) => `
    <div class="task-row ${task.completed ? "done-row" : ""}" onclick="toggleTask('${task.id}')">
      <div class="task-check ${task.completed ? "checked" : ""}">
        <div class="task-check-inner"></div>
      </div>
      <span class="task-label ${task.completed ? "done-text" : ""}">${escapeHtml(task.title)}</span>
      ${task.dueTime ? `<span class="task-time">${formatTime(task.dueTime)}</span>` : ""}
    </div>
  `).join("");
}

// ── Interactions ──────────────────────────────────────────────────────────────
async function toggleTask(taskId) {
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return;

  // Optimistic update
  task.completed = !task.completed;
  renderAll();

  // Sync to desktop
  if (!task.completed) {
    // Un-completing — just update local for now
    chrome.storage.local.set({ tasks });
    return;
  }

  try {
    await chrome.runtime.sendMessage({ type: "COMPLETE_TASK", taskId });
  } catch {
    chrome.storage.local.set({ tasks });
  }
}

async function addTask() {
  const input = document.getElementById("newTaskInput");
  const title = input.value.trim();
  if (!title) return;

  input.value = "";

  const today = new Date().toISOString().split("T")[0];
  const newTask = {
    id: crypto.randomUUID(),
    title,
    completed: false,
    priority: "medium",
    isTopPriority: false,
    dueDate: today,
    dueTime: "",
    estimatedDuration: 30,
    tag: "",
  };

  tasks.push(newTask);
  renderAll();

  try {
    await chrome.runtime.sendMessage({ type: "CREATE_TASK", task: newTask });
  } catch {
    chrome.storage.local.set({ tasks });
  }
}

function openDesktopApp() {
  // Try to open the desktop app via a custom URL scheme
  // The Tauri app can register a custom URL handler
  window.location.href = "todays-mission://focus";
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatTime(timeStr) {
  if (!timeStr) return "";
  const [h, m] = timeStr.split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hour = h % 12 || 12;
  return m === 0 ? `${hour} ${ampm}` : `${hour}:${String(m).padStart(2, "0")} ${ampm}`;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
