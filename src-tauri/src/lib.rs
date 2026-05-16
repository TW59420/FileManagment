mod commands;
mod db;

use db::Database;
use serde::{Deserialize, Serialize};
use tauri::Manager;

// ── State ──

pub struct AppState {
    pub db: Database,
}

// ── Data types ──

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FileInfo {
    pub id: i64,
    pub name: String,
    pub path: String,
    pub extension: String,
    pub size: i64,
    pub modified_at: Option<String>,
    pub tags: Vec<TagInfo>,
    pub exists: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TagInfo {
    pub id: i64,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SearchQuery {
    pub keyword: Option<String>,
    pub tag_ids: Option<Vec<i64>>,
    pub extensions: Option<Vec<String>>,
    pub folder: Option<String>,
}

// ── Greet (placeholder) ──

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! Backend is running.", name)
}

// ── Entry point ──

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("failed to get app data dir");
            let database = Database::new(app_dir).expect("failed to initialize database");
            app.manage(AppState { db: database });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            greet,
            commands::get_all_tags,
            commands::create_tag,
            commands::create_tags_batch,
            commands::update_tag,
            commands::delete_tag,
            commands::scan_folder,
            commands::create_file_records,
            commands::get_all_files,
            commands::search_files,
            commands::set_file_tags,
            commands::remove_file_tag,
            commands::move_files_to_folder,
            commands::scan_and_update_paths,
            commands::open_file,
            commands::open_file_location,
            commands::get_folders,
            commands::delete_files,
            commands::get_all_extensions,
            commands::check_files_exist,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
