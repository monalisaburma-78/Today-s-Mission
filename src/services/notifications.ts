const isTauri = () => "__TAURI_INTERNALS__" in window;

export async function sendNotification(title: string, body: string) {
  if (isTauri()) {
    try {
      const { sendNotification: tauriNotify } = await import(
        "@tauri-apps/plugin-notification"
      );
      await tauriNotify({ title, body });
    } catch (err) {
      console.error("Notification error:", err);
    }
    return;
  }
  // Browser fallback
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body });
  } else if (Notification.permission !== "denied") {
    const perm = await Notification.requestPermission();
    if (perm === "granted") new Notification(title, { body });
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (isTauri()) {
    try {
      const { requestPermission, isPermissionGranted } = await import(
        "@tauri-apps/plugin-notification"
      );
      const granted = await isPermissionGranted();
      if (granted) return true;
      const permission = await requestPermission();
      return permission === "granted";
    } catch {
      return false;
    }
  }
  if ("Notification" in window) {
    const perm = await Notification.requestPermission();
    return perm === "granted";
  }
  return false;
}

// Hourly reminder scheduler
let reminderInterval: ReturnType<typeof setInterval> | null = null;

export function startReminderScheduler(
  frequencyMinutes: number,
  getNextTask: () => string | null
) {
  stopReminderScheduler();
  if (frequencyMinutes <= 0) return;

  // Morning kickoff
  const now = new Date();
  if (now.getHours() === 9 && now.getMinutes() < 5) {
    sendNotification("Good Morning! 🌅", "Let's complete today's mission.");
  }

  reminderInterval = setInterval(async () => {
    const nextTask = getNextTask();
    if (nextTask) {
      await sendNotification("Next Task ⚡", nextTask);
    } else {
      const h = new Date().getHours();
      if (h >= 9 && h < 22) {
        await sendNotification("Mission Update 🎯", "Keep up the great work!");
      }
    }
  }, frequencyMinutes * 60 * 1000);
}

export function stopReminderScheduler() {
  if (reminderInterval) {
    clearInterval(reminderInterval);
    reminderInterval = null;
  }
}
