// Service Worker — handles alarms and notification scheduling

const API_BASE = "http://localhost:3947/api";

// Check if desktop app is running
async function isDesktopRunning() {
  try {
    const res = await fetch("http://localhost:3947/health", { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

// Set up hourly reminder alarm
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("hourly-reminder", { periodInMinutes: 60 });
  chrome.alarms.create("morning-kickoff", { when: getNextMorningTime() });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "hourly-reminder") {
    const tasks = await getTasksFromStorage();
    const pending = tasks.filter((t) => !t.completed);
    if (pending.length > 0) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: "Today's Mission ⚡",
        message: `${pending.length} tasks remaining. Keep going!`,
      });
    }
  }
  if (alarm.name === "morning-kickoff") {
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: "Good Morning! 🌅",
      message: "Let's complete today's mission.",
    });
    // Reschedule for tomorrow
    chrome.alarms.create("morning-kickoff", { when: getNextMorningTime() });
  }
});

function getNextMorningTime() {
  const d = new Date();
  d.setHours(9, 0, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

async function getTasksFromStorage() {
  return new Promise((resolve) => {
    chrome.storage.local.get("tasks", (result) => {
      resolve(result.tasks ?? []);
    });
  });
}

// Listen for messages from newtab page
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "FETCH_TASKS") {
    fetchTasksFromDesktop().then(sendResponse);
    return true; // async response
  }
  if (msg.type === "COMPLETE_TASK") {
    completeTaskOnDesktop(msg.taskId).then(sendResponse);
    return true;
  }
  if (msg.type === "CREATE_TASK") {
    createTaskOnDesktop(msg.task).then(sendResponse);
    return true;
  }
});

async function fetchTasksFromDesktop() {
  try {
    const today = new Date().toISOString().split("T")[0];
    const res = await fetch(`${API_BASE}/get_tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: today }),
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error("API error");
    const tasks = await res.json();
    chrome.storage.local.set({ tasks, lastSync: Date.now() });
    return { ok: true, tasks };
  } catch {
    const cached = await getTasksFromStorage();
    return { ok: false, tasks: cached };
  }
}

async function completeTaskOnDesktop(taskId) {
  try {
    const res = await fetch(`${API_BASE}/update_task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: taskId, completed: true }),
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error("API error");
    // Refresh cache
    await fetchTasksFromDesktop();
    return { ok: true };
  } catch {
    // Optimistic update in cache
    const tasks = await getTasksFromStorage();
    const updated = tasks.map((t) =>
      t.id === taskId ? { ...t, completed: true } : t
    );
    chrome.storage.local.set({ tasks: updated });
    return { ok: false };
  }
}

async function createTaskOnDesktop(task) {
  try {
    const res = await fetch(`${API_BASE}/create_task`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(task),
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error("API error");
    await fetchTasksFromDesktop();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
