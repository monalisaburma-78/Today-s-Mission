// Prevents additional console window on Windows in release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod database;
mod commands;
mod api_server;
mod sync;

use std::sync::Mutex;
use tauri::{
    Manager,
    menu::{MenuBuilder, MenuItemBuilder},
    tray::{TrayIconBuilder, TrayIconEvent, MouseButton, MouseButtonState},
};
use rusqlite::Connection;
use commands::DbState;

fn get_db_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    let data_dir = app.path().app_data_dir().expect("Failed to get app data dir");
    std::fs::create_dir_all(&data_dir).expect("Failed to create app data dir");
    data_dir.join("mission.db")
}

fn build_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    let open_item = MenuItemBuilder::with_id("open", "Open Dashboard").build(app)?;
    let widget_item = MenuItemBuilder::with_id("widget", "Toggle Widget").build(app)?;
    let quit_item = MenuItemBuilder::with_id("quit", "Quit").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&open_item)
        .item(&widget_item)
        .separator()
        .item(&quit_item)
        .build()?;

    TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("Today's Mission")
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                    let _ = window.unminimize();
                }
            }
            "widget" => {
                let _ = commands::open_widget(app.clone());
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_webview_window("main") {
                    if window.is_visible().unwrap_or(false) {
                        let _ = window.hide();
                    } else {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
            }
        })
        .build(app)?;

    Ok(())
}

#[tokio::main]
async fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_shell::init())
        .setup(|app| {
            // Initialize SQLite database
            let db_path = get_db_path(app.handle());
            let conn = Connection::open(&db_path).expect("Failed to open database");
            database::initialize(&conn).expect("Failed to initialize database schema");

            // Manage DB state
            app.manage(DbState(Mutex::new(conn)));

            // Build system tray
            build_tray(app.handle())?;

            // Start local API server for Chrome extension sync
            let db_path_clone = db_path.clone();
            tauri::async_runtime::spawn(async move {
                api_server::start(db_path_clone, 3947).await;
            });

            // Start cloud sync engine if configured
            let api_url = std::env::var("TODAYSMISSION_API_URL").ok();
            let api_key = std::env::var("TODAYSMISSION_API_KEY").ok();
            if let (Some(url), Some(key)) = (api_url, api_key) {
                let db_path_sync = db_path.clone();
                tauri::async_runtime::spawn(async move {
                    sync::start_sync_loop(db_path_sync, url, key).await;
                });
            }

            // If launched with --minimized flag, hide main window and show widget
            let args: Vec<String> = std::env::args().collect();
            let minimized = args.contains(&"--minimized".to_string());

            if let Some(main_win) = app.get_webview_window("main") {
                if minimized {
                    let _ = main_win.hide();
                }
            }

            // Auto-open widget on startup
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
                let _ = commands::open_widget(handle);
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            // Minimize to tray instead of closing
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_tasks,
            commands::create_task,
            commands::update_task,
            commands::delete_task,
            commands::get_streak,
            commands::get_daily_stats,
            commands::start_focus_session,
            commands::end_focus_session,
            commands::get_analytics,
            commands::create_subtask,
            commands::toggle_subtask,
            commands::delete_subtask,
            commands::open_widget,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
