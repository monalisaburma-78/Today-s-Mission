# Known Issues & Limitations — Today's Mission v1.0.0

## Installer

### NSIS installer unavailable
**Severity:** Low  
**Workaround:** The MSI installer (`Today's Mission_1.0.0_x64_en-US.msi`) is the supported distribution format. NSIS builds fail with a macro compatibility error (`NSISCOMCALL requires 4 parameters, passed 7`) in this version of Tauri's NSIS plugin.

---

## Chrome Extension

### Must be side-loaded (no Chrome Web Store distribution)
**Severity:** Low  
The extension is distributed as an unpacked folder and must be loaded via `chrome://extensions/` → Developer mode → Load unpacked. It is not published to the Chrome Web Store.

### Extension shows stale data when desktop app is closed
**Severity:** Low  
The Chrome extension reads from `chrome.storage.local` (cached from last sync). Data is refreshed each time the desktop app is running and a new tab is opened. Stale data is clearly a known trade-off of the offline-first architecture.

### Extension requires host_permissions for localhost
**Severity:** Info  
Chrome may display a warning about host permissions (`http://localhost:3947/*`). This is expected — the extension connects only to the local machine's REST API and never to external servers.

---

## Floating Widget

### Widget requires manual show via tray or toolbar
**Severity:** Low  
The floating widget window is not shown on launch. Open it from: System Tray → right-click → **Show Widget**, or Main Window toolbar widget button. This is by design to avoid an unpositioned overlay appearing on first run.

### Widget position not persisted between sessions
**Severity:** Low  
If you drag the widget to a custom position, it resets to the default screen position on next launch. Tauri window position persistence would require saving/restoring coordinates via an additional IPC command — not implemented in v1.0.

---

## Settings

### Accent color only applies to CSS variable consumers
**Severity:** Low  
The `--accent-color` CSS variable is applied globally, but Tailwind utility classes (e.g. `text-indigo-500`) are compiled at build time and do not dynamically change. Interactive accents (focus rings, active states) respond to the variable; static colored text and backgrounds do not.

### Working hours are stored but not enforced
**Severity:** Low  
The working hours setting (start/end time) is saved to settings and displayed in the UI. It does not currently gate notifications or timers — reminders fire based on frequency alone, not within-hours logic.

---

## Focus Timer

### Timer is paused when system goes to sleep
**Severity:** Low  
The timer uses `Date.now()` timestamps and `requestAnimationFrame`. If the system sleeps while the timer is running, the elapsed time calculation will include the sleep duration but the rAF loop stops ticking visually until the system wakes. The final elapsed time will be accurate; the on-screen display will "jump" on wake.

### No Pomodoro break timer
**Severity:** Low  
The app tracks focus sessions but does not automatically start a break timer after session completion. A desktop notification is sent; the break must be timed manually.

---

## Notifications

### Notification permission must be granted on first launch
**Severity:** Low  
Tauri requests notification permission automatically on app start. If denied, reminders will not fire. To re-enable: Windows Settings → Notifications → Today's Mission → On.

### Notifications require Windows Action Center
**Severity:** Info  
Notifications use Windows Toast Notifications via Tauri's notification plugin. They are delivered through the Windows notification system and will not appear if notifications are disabled system-wide or in Focus Assist / Do Not Disturb mode.

---

## Analytics

### Analytics data requires task history
**Severity:** Info  
The analytics view shows data only for days when tasks were created. On a fresh install, all charts will be empty until tasks are created and completed.

### Focus minutes in analytics counts all sessions
**Severity:** Info  
`totalFocusMinutes` in analytics includes all focus session durations, including sessions that were stopped early (not marked as completed). This is intentional — any deliberate focus time is counted.

---

## System Tray

### Tray icon requires app restart to appear after enable
**Severity:** Low  
On first install, the system tray icon appears immediately. If the tray icon is not showing, check Windows taskbar overflow (the hidden icons tray).

---

## Build & Development

### Rust 1.85+ required
**Severity:** Dev only  
Building from source requires Rust 1.85.0 or later. Older versions fail with `edition2024 required`. Run `rustup update stable` to update.

### Node.js 18+ required
**Severity:** Dev only  
Vite 5 and some dependencies require Node.js 18+.

### First `tauri dev` build is slow
**Severity:** Dev only  
The first `npm run tauri dev` compiles all Rust crates from scratch. This takes 3–5 minutes on a modern machine. Subsequent builds use the incremental cache and are much faster (~20 seconds).
