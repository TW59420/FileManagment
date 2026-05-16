use crate::AppState;
use crate::{FileInfo, TagInfo, SearchQuery};
use rusqlite::params;
use serde::Deserialize;
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::process::Command;
use tauri::State;

// ═══════════════════════════════════════════
//  TAG COMMANDS
// ═══════════════════════════════════════════

#[tauri::command]
pub fn get_all_tags(state: State<AppState>) -> Result<Vec<TagInfo>, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, name, color FROM tags ORDER BY name").map_err(|e| e.to_string())?;
    let tags = stmt
        .query_map([], |row| {
            Ok(TagInfo {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(tags)
}

#[derive(Debug, Deserialize)]
pub struct CreateTagPayload {
    pub name: String,
    pub color: String,
}

#[tauri::command]
pub fn create_tag(state: State<AppState>, payload: CreateTagPayload) -> Result<TagInfo, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO tags (name, color) VALUES (?1, ?2)",
        params![payload.name, payload.color],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(TagInfo {
        id,
        name: payload.name,
        color: payload.color,
    })
}

#[derive(Debug, Deserialize)]
pub struct BatchTagPayload {
    pub name: String,
    pub color: String,
}

#[tauri::command]
pub fn create_tags_batch(state: State<AppState>, items: Vec<BatchTagPayload>) -> Result<Vec<TagInfo>, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut result: Vec<TagInfo> = Vec::new();
    for item in &items {
        conn.execute(
            "INSERT INTO tags (name, color) VALUES (?1, ?2)",
            params![item.name, item.color],
        ).map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        result.push(TagInfo { id, name: item.name.clone(), color: item.color.clone() });
    }
    Ok(result)
}

#[tauri::command]
pub fn update_tag(state: State<AppState>, id: i64, name: String, color: String) -> Result<(), String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE tags SET name = ?1, color = ?2 WHERE id = ?3",
        params![name, color, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn delete_tag(state: State<AppState>, id: i64) -> Result<(), String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM tags WHERE id = ?1", params![id]).map_err(|e| e.to_string())?;
    Ok(())
}

// ═══════════════════════════════════════════
//  FILE SCANNING & IMPORT
// ═══════════════════════════════════════════

#[derive(Debug, Deserialize)]
pub struct ScanFolderPayload {
    pub path: String,
    pub extensions: Vec<String>,
}

#[tauri::command]
pub fn scan_folder(payload: ScanFolderPayload) -> Result<Vec<FileInfo>, String> {
    let mut files: Vec<FileInfo> = Vec::new();
    let dir = Path::new(&payload.path);
    if !dir.is_dir() {
        return Err("Not a valid directory".into());
    }
    let filter_active = !payload.extensions.is_empty();
    let exts: Vec<String> = payload.extensions.iter().map(|e| {
        let e = e.trim().to_lowercase();
        if e.starts_with('.') { e } else { format!(".{}", e) }
    }).collect();

    scan_dir_recursive(dir, &exts, filter_active, &mut files)?;
    files.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(files)
}

fn scan_dir_recursive(dir: &Path, exts: &[String], filter_active: bool, files: &mut Vec<FileInfo>) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        if path.is_dir() {
            scan_dir_recursive(&path, exts, filter_active, files)?;
        } else if path.is_file() {
            let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_lowercase();
            let ext_with_dot = format!(".{}", ext);
            if filter_active && !exts.contains(&ext_with_dot) { continue; }
            let metadata = entry.metadata().map_err(|e| e.to_string())?;
            let file_path_str = path.to_string_lossy().to_string();
            files.push(FileInfo {
                id: 0,
                name: path.file_name().unwrap_or_default().to_string_lossy().to_string(),
                path: file_path_str.clone(),
                extension: ext,
                size: metadata.len() as i64,
                modified_at: metadata.modified().ok().map(|t| {
                    chrono::DateTime::<chrono::Utc>::from(t).format("%Y-%m-%d %H:%M:%S").to_string()
                }),
                tags: vec![],
                exists: true,
            });
        }
    }
    Ok(())
}

#[derive(Debug, Deserialize)]
pub struct FileRecord {
    pub name: String,
    pub path: String,
    pub extension: String,
    pub size: i64,
    pub modified_at: Option<String>,
}

#[tauri::command]
pub fn create_file_records(state: State<AppState>, records: Vec<FileRecord>) -> Result<Vec<FileInfo>, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut result: Vec<FileInfo> = Vec::new();
    for r in records {
        conn.execute(
            "INSERT INTO files (name, path, extension, size, modified_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![r.name, r.path, r.extension, r.size, r.modified_at],
        ).map_err(|e| e.to_string())?;
        let id = conn.last_insert_rowid();
        result.push(FileInfo {
            id,
            name: r.name.clone(),
            path: r.path.clone(),
            extension: r.extension,
            size: r.size,
            modified_at: r.modified_at,
            tags: vec![],
            exists: Path::new(&r.path).exists(),
        });
    }
    Ok(result)
}

// ═══════════════════════════════════════════
//  FILE QUERIES
// ═══════════════════════════════════════════

#[tauri::command]
pub fn get_all_files(state: State<AppState>) -> Result<Vec<FileInfo>, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT f.id, f.name, f.path, f.extension, f.size, f.modified_at
             FROM files f ORDER BY f.name",
        )
        .map_err(|e| e.to_string())?;
    let mut files: Vec<FileInfo> = stmt
        .query_map([], |row| {
            let path: String = row.get(2)?;
            Ok(FileInfo {
                id: row.get(0)?,
                name: row.get(1)?,
                path: path.clone(),
                extension: row.get(3)?,
                size: row.get(4)?,
                modified_at: row.get(5)?,
                tags: vec![],
                exists: Path::new(&path).exists(),
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    for file in &mut files {
        file.tags = get_tags_for_file(&conn, file.id)?;
    }
    Ok(files)
}

#[tauri::command]
pub fn search_files(state: State<AppState>, query: SearchQuery) -> Result<Vec<FileInfo>, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;

    let has_tag_filter = query.tag_ids.as_ref().map(|t| !t.is_empty()).unwrap_or(false);
    let has_ext_filter = query.extensions.as_ref().map(|e| !e.is_empty()).unwrap_or(false);
    let has_kw = query.keyword.as_ref().map(|k| !k.trim().is_empty()).unwrap_or(false);

    let mut sql = String::from(
        "SELECT DISTINCT f.id, f.name, f.path, f.extension, f.size, f.modified_at FROM files f",
    );
    let mut conditions: Vec<String> = Vec::new();

    if has_tag_filter {
        sql.push_str(" JOIN file_tags ft ON f.id = ft.file_id");
        let placeholders: Vec<String> = query.tag_ids.as_ref().unwrap().iter().enumerate()
            .map(|(i, _)| format!("?{}", i + 1))
            .collect();
        let tag_count = query.tag_ids.as_ref().unwrap().len();
        conditions.push(format!("ft.tag_id IN ({})", placeholders.join(",")));
        // files must match ALL selected tags
        conditions.push(format!(
            "f.id IN (SELECT file_id FROM file_tags WHERE tag_id IN ({}) GROUP BY file_id HAVING COUNT(DISTINCT tag_id) = ?{})",
            placeholders.join(","),
            tag_count + 1
        ));
    }
    if has_ext_filter {
        let ext_vars: Vec<String> = query.extensions.as_ref().unwrap().iter().enumerate()
            .map(|(i, _)| {
                if has_tag_filter {
                    let tag_count = query.tag_ids.as_ref().unwrap().len();
                    format!("?{}", tag_count + 2 + i) // offset after tag placeholders + tag count param
                } else {
                    format!("?{}", i + 1)
                }
            })
            .collect();
        conditions.push(format!("f.extension IN ({})", ext_vars.join(",")));
    }
    if has_kw {
        let kw_idx = if has_tag_filter {
            let tag_count = query.tag_ids.as_ref().unwrap().len();
            tag_count + 2 + query.extensions.as_ref().map(|e| e.len()).unwrap_or(0)
        } else if has_ext_filter {
            query.extensions.as_ref().unwrap().len() + 2
        } else {
            2
        };
        conditions.push(format!("f.name LIKE ?{}", kw_idx));
    }

    if !conditions.is_empty() {
        sql.push_str(" WHERE ");
        sql.push_str(&conditions.join(" AND "));
    }
    sql.push_str(" ORDER BY f.name");

    // Simplified approach: build query dynamically with proper binding
    // For reliability, use a simpler strategy
    let files = query_files_simple(&conn, &query)?;
    Ok(files)
}

fn query_files_simple(conn: &std::sync::MutexGuard<rusqlite::Connection>, query: &SearchQuery) -> Result<Vec<FileInfo>, String> {
    let has_tag = query.tag_ids.as_ref().map(|t| !t.is_empty()).unwrap_or(false);
    let has_ext = query.extensions.as_ref().map(|e| !e.is_empty()).unwrap_or(false);
    let kw = query.keyword.as_ref().filter(|k| !k.trim().is_empty());

    let mut sql = String::from(
        "SELECT DISTINCT f.id, f.name, f.path, f.extension, f.size, f.modified_at FROM files f",
    );
    let mut params_vec: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();
    let mut has_where = false;

    if has_tag {
        let tid_count = query.tag_ids.as_ref().unwrap().len();
        let tid_placeholders: Vec<String> = (0..tid_count).map(|i| format!("?{}", i + 1)).collect();
        sql.push_str(" JOIN file_tags ft ON f.id = ft.file_id");
        sql.push_str(&format!(" WHERE ft.tag_id IN ({})", tid_placeholders.join(",")));
        for tid in query.tag_ids.as_ref().unwrap() {
            params_vec.push(Box::new(*tid));
        }
        has_where = true;
    }
    fn add_condition(has_where: bool) -> &'static str {
        if has_where { " AND" } else { " WHERE" }
    }
    if has_ext {
        let prefix = add_condition(has_where);
        let start_idx = params_vec.len() + 1;
        let ext_placeholders: Vec<String> = query.extensions.as_ref().unwrap().iter().enumerate()
            .map(|(i, _)| format!("?{}", start_idx + i)).collect();
        sql.push_str(&format!("{} f.extension IN ({})", prefix, ext_placeholders.join(",")));
        for ext in query.extensions.as_ref().unwrap() {
            params_vec.push(Box::new(ext.clone()));
        }
        has_where = true;
    }
    if let Some(kw_str) = kw {
        let prefix = add_condition(has_where);
        let idx = params_vec.len() + 1;
        sql.push_str(&format!("{} f.name LIKE ?{}", prefix, idx));
        params_vec.push(Box::new(format!("%{}%", kw_str)));
        has_where = true;
    }
    if let Some(ref folder) = query.folder {
        if !folder.is_empty() {
            let prefix = add_condition(has_where);
            let idx = params_vec.len() + 1;
            sql.push_str(&format!("{} f.path LIKE ?{}", prefix, idx));
            params_vec.push(Box::new(format!("{}%", folder)));
        }
    }
    sql.push_str(" ORDER BY f.name");

    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let param_refs: Vec<&dyn rusqlite::types::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    let mut files: Vec<FileInfo> = stmt
        .query_map(param_refs.as_slice(), |row| {
            let path: String = row.get(2)?;
            Ok(FileInfo {
                id: row.get(0)?,
                name: row.get(1)?,
                path: path.clone(),
                extension: row.get(3)?,
                size: row.get(4)?,
                modified_at: row.get(5)?,
                tags: vec![],
                exists: Path::new(&path).exists(),
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    for file in &mut files {
        file.tags = get_tags_for_file(conn, file.id)?;
    }
    Ok(files)
}

fn get_tags_for_file(conn: &rusqlite::Connection, file_id: i64) -> Result<Vec<TagInfo>, String> {
    let mut stmt = conn
        .prepare("SELECT t.id, t.name, t.color FROM tags t JOIN file_tags ft ON t.id = ft.tag_id WHERE ft.file_id = ?1")
        .map_err(|e| e.to_string())?;
    let tags = stmt
        .query_map([file_id], |row| {
            Ok(TagInfo {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(tags)
}

// ═══════════════════════════════════════════
//  FILE–TAG ASSOCIATION
// ═══════════════════════════════════════════

#[derive(Debug, Deserialize)]
pub struct SetFileTagsPayload {
    pub file_ids: Vec<i64>,
    pub tag_id: i64,
}

#[tauri::command]
pub fn set_file_tags(state: State<AppState>, payload: SetFileTagsPayload) -> Result<(), String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    for file_id in &payload.file_ids {
        conn.execute(
            "INSERT OR IGNORE INTO file_tags (file_id, tag_id) VALUES (?1, ?2)",
            params![file_id, payload.tag_id],
        ).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn remove_file_tag(state: State<AppState>, file_id: i64, tag_id: i64) -> Result<(), String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM file_tags WHERE file_id = ?1 AND tag_id = ?2",
        params![file_id, tag_id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

// ═══════════════════════════════════════════
//  FILE MOVE & PATH UPDATE
// ═══════════════════════════════════════════

#[derive(Debug, Deserialize)]
pub struct MoveFilesPayload {
    pub file_ids: Vec<i64>,
    pub destination: String,
}

#[tauri::command]
pub fn move_files_to_folder(state: State<AppState>, payload: MoveFilesPayload) -> Result<Vec<FileInfo>, String> {
    let dest = Path::new(&payload.destination);
    if !dest.exists() {
        fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    }
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut updated: Vec<FileInfo> = Vec::new();

    for file_id in &payload.file_ids {
        let row_result: Result<(i64, String, String, String, i64, Option<String>), _> = conn.query_row(
            "SELECT id, name, path, extension, size, modified_at FROM files WHERE id = ?1",
            params![file_id],
            |row| Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                row.get(3)?,
                row.get(4)?,
                row.get(5)?,
            )),
        );
        if let Ok((id, name, _path, ext, sz, mtime)) = row_result {
            let new_path = dest.join(&name);
            // Attempt to move the physical file
            let old_path = Path::new(&_path);
            if old_path.exists() {
                fs::rename(old_path, &new_path).map_err(|e| format!("Failed to move {}: {}", name, e))?;
            }
            let new_path_str = new_path.to_string_lossy().to_string();
            conn.execute(
                "UPDATE files SET path = ?1 WHERE id = ?2",
                params![new_path_str, file_id],
            ).map_err(|e| e.to_string())?;
            let mut file_info = FileInfo {
                id,
                name: name.clone(),
                path: new_path_str.clone(),
                extension: ext,
                size: sz,
                modified_at: mtime,
                tags: vec![],
                exists: Path::new(&new_path_str).exists(),
            };
            file_info.tags = get_tags_for_file(&conn, id)?;
            updated.push(file_info);
        }
    }
    Ok(updated)
}

#[derive(Debug, Deserialize)]
pub struct ScanUpdatePayload {
    pub folder_path: String,
}

#[tauri::command]
pub fn scan_and_update_paths(state: State<AppState>, payload: ScanUpdatePayload) -> Result<usize, String> {
    let dir = Path::new(&payload.folder_path);
    if !dir.is_dir() {
        return Err("Not a valid directory".into());
    }
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut updated = 0usize;

    // Get all files from DB
    let mut stmt = conn.prepare("SELECT id, name FROM files").map_err(|e| e.to_string())?;
    let db_files: Vec<(i64, String)> = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    for (file_id, file_name) in db_files {
        let new_path = dir.join(&file_name);
        if new_path.exists() && new_path.is_file() {
            let new_path_str = new_path.to_string_lossy().to_string();
            conn.execute(
                "UPDATE files SET path = ?1 WHERE id = ?2",
                params![new_path_str, file_id],
            ).map_err(|e| e.to_string())?;
            updated += 1;
        }
    }
    Ok(updated)
}

// ═══════════════════════════════════════════
//  UTILITY COMMANDS
// ═══════════════════════════════════════════

#[tauri::command]
pub fn open_file(path: String) -> Result<(), String> {
    Command::new("cmd")
        .args(["/C", "start", "", &path])
        .spawn()
        .map_err(|e| format!("打开文件失败: {}", e))?;
    Ok(())
}

#[tauri::command]
pub fn open_file_location(path: String) -> Result<(), String> {
    Command::new("explorer")
        .args(["/select,", &path])
        .spawn()
        .map_err(|e| format!("打开位置失败: {}", e))?;
    Ok(())
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FolderEntry {
    pub full_path: String,
    pub name: String,
}

use serde::Serialize;

#[tauri::command]
pub fn get_folders(state: State<AppState>) -> Result<Vec<FolderEntry>, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT DISTINCT path FROM files").map_err(|e| e.to_string())?;
    let paths: Vec<String> = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let mut folders: Vec<FolderEntry> = Vec::new();
    let mut seen = HashSet::new();
    for p in &paths {
        if let Some(parent) = Path::new(p).parent() {
            let full = parent.to_string_lossy().to_string();
            if seen.contains(&full) { continue; }
            seen.insert(full.clone());
            let name = parent
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| full.clone());
            folders.push(FolderEntry { full_path: full, name });
        }
    }
    folders.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(folders)
}

#[tauri::command]
pub fn delete_files(state: State<AppState>, file_ids: Vec<i64>) -> Result<usize, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut count = 0;
    for id in &file_ids {
        conn.execute("DELETE FROM files WHERE id = ?1", params![id])
            .map_err(|e| e.to_string())?;
        count += 1;
    }
    Ok(count)
}

#[tauri::command]
pub fn get_all_extensions(state: State<AppState>) -> Result<Vec<String>, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT DISTINCT extension FROM files WHERE extension != '' ORDER BY extension")
        .map_err(|e| e.to_string())?;
    let exts: Vec<String> = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(exts)
}

#[tauri::command]
pub fn check_files_exist(state: State<AppState>) -> Result<usize, String> {
    let conn = state.db.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT id, path FROM files").map_err(|e| e.to_string())?;
    let db_files: Vec<(i64, String)> = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    let mut missing = 0usize;
    for (_id, path) in &db_files {
        if !Path::new(path).exists() { missing += 1; }
    }
    Ok(missing)
}
