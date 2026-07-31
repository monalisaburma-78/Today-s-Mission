# Installation Guide — Today's Mission

## Requirements

- Windows 10 (build 1903+) or Windows 11
- x64 architecture
- Microsoft Edge WebView2 Runtime (pre-installed on Windows 11; download separately for Windows 10)

## Install via MSI

1. Download `Today's Mission_1.0.0_x64_en-US.msi` from the releases page
2. Double-click the MSI file
3. Follow the installer wizard — no administrator rights required for per-user install
4. Launch from Start Menu → **Today's Mission**

The installer creates:
- Start Menu shortcut
- Desktop shortcut (optional during setup)
- App data at `%APPDATA%\com.todaysmission.app\`
- SQLite database at `%APPDATA%\com.todaysmission.app\mission.db`

## Enable Auto-Start

1. Open the app → Settings → Window
2. Toggle **Auto Start** ON
3. The app will launch minimized to the system tray on next Windows login

To verify: check `HKEY_CURRENT_USER\SOFTWARE\Microsoft\Windows\CurrentVersion\Run` for the `Today's Mission` entry.

## Install Chrome Extension

1. Build or locate the `extension/` folder in the project
2. Open Chrome → `chrome://extensions/`
3. Enable **Developer mode** (top-right toggle)
4. Click **Load unpacked** → navigate to and select the `extension/` folder
5. Open a new tab to verify the extension replaced the default new tab

The extension connects to the desktop app's local REST API at `localhost:3947`. When the desktop app is closed, the extension uses cached data from `chrome.storage.local`.

## Uninstall

Via **Settings → Apps** (Windows 11) or **Control Panel → Programs** (Windows 10) → find **Today's Mission** → Uninstall.

To also remove app data: delete `%APPDATA%\com.todaysmission.app\` manually after uninstalling.

## Firewall Note

The app starts a local HTTP server on `127.0.0.1:3947` for Chrome extension communication. This is localhost-only and not accessible from the network. Windows Firewall may prompt on first launch — click **Allow** (or **Cancel** to disable Chrome extension sync).

## WebView2 on Windows 10

If you see a blank white window, WebView2 is missing. Download and install from:
https://developer.microsoft.com/en-us/microsoft-edge/webview2/
