import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { FileInfo, TagInfo, FolderEntry, FileRecord } from "./types";
import LoginGate from "./components/LoginGate";
import TagSidebar from "./components/TagSidebar";
import TagManager from "./components/TagManager";
import ScanDialog from "./components/ScanDialog";
import FileTable from "./components/FileTable";

export default function App() {
  const [unlocked, setUnlocked] = useState(() => sessionStorage.getItem("fm_unlocked") === "1");
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [tags, setTags] = useState<TagInfo[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [keyword, setKeyword] = useState("");
  const [tagFilterIds, setTagFilterIds] = useState<number[]>([]);
  const [selectedExts, setSelectedExts] = useState<Set<string>>(new Set());
  const [folderFilter, setFolderFilter] = useState<string>("");
  const [folders, setFolders] = useState<FolderEntry[]>([]);
  const [allExtensions, setAllExtensions] = useState<string[]>([]);
  const [showTagMgr, setShowTagMgr] = useState(false);
  const [scanFolderPath, setScanFolderPath] = useState<string | null>(null);

  // ── Load data ──
  const loadFiles = useCallback(async () => {
    try {
      let result: FileInfo[];
      if (keyword || tagFilterIds.length > 0 || selectedExts.size > 0 || folderFilter) {
        result = await invoke<FileInfo[]>("search_files", {
          query: {
            keyword: keyword || null,
            tag_ids: tagFilterIds.length > 0 ? tagFilterIds : null,
            extensions: selectedExts.size > 0 ? Array.from(selectedExts) : null,
            folder: folderFilter || null,
          },
        });
      } else {
        result = await invoke<FileInfo[]>("get_all_files");
      }
      setFiles(result);
    } catch (e) {
      console.error("loadFiles:", e);
    }
  }, [keyword, tagFilterIds, selectedExts, folderFilter]);

  const loadTags = useCallback(async () => {
    try {
      const t = await invoke<TagInfo[]>("get_all_tags");
      setTags(t);
    } catch (e) {
      console.error("loadTags:", e);
    }
  }, []);

  const loadFolders = useCallback(async () => {
    try {
      const f = await invoke<FolderEntry[]>("get_folders");
      setFolders(f);
    } catch (e) {
      console.error("loadFolders:", e);
    }
  }, []);

  const loadExtensions = useCallback(async () => {
    try {
      const e = await invoke<string[]>("get_all_extensions");
      setAllExtensions(e);
    } catch (e) {
      console.error("loadExtensions:", e);
    }
  }, []);

  useEffect(() => { loadFiles(); }, [loadFiles]);
  useEffect(() => { loadTags(); loadFolders(); loadExtensions(); }, [loadTags, loadFolders, loadExtensions]);

  // ── Open folder → scan & import ──
  const handleOpenFolder = async () => {
    const dir = await open({ directory: true, multiple: false });
    if (!dir) return;
    setScanFolderPath(dir);
  };

  const handleImportFiles = async (records: FileRecord[]) => {
    await invoke("create_file_records", { records });
    setScanFolderPath(null);
    await loadFiles();
    await loadFolders();
    await loadExtensions();
  };

  // ── Tag to file assignment ──
  const handleAssignTag = async (tagId: number) => {
    if (selectedIds.size === 0) return;
    await invoke("set_file_tags", {
      payload: { file_ids: Array.from(selectedIds), tag_id: tagId },
    });
    await loadFiles();
  };

  const handleRemoveTag = async (fileId: number, tagId: number) => {
    await invoke("remove_file_tag", { fileId, tagId });
    await loadFiles();
  };

  // ── Move files ──
  const handleMoveFiles = async () => {
    if (selectedIds.size === 0) return;
    const dest = await open({ directory: true, multiple: false });
    if (!dest) return;
    await invoke("move_files_to_folder", {
      payload: { file_ids: Array.from(selectedIds), destination: dest },
    });
    await loadFiles();
    await loadFolders();
  };

  // ── Update paths via folder scan ──
  const handleUpdatePaths = async () => {
    const dir = await open({ directory: true, multiple: false });
    if (!dir) return;
    const updated = await invoke<number>("scan_and_update_paths", {
      payload: { folder_path: dir },
    });
    alert(`已更新 ${updated} 个文件的路径。`);
    await loadFiles();
    await loadFolders();
  };

  // ── Delete files ──
  const handleDeleteFiles = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`确定要删除选中的 ${selectedIds.size} 个文件记录吗？（不会删除物理文件）`)) return;
    await invoke("delete_files", { fileIds: Array.from(selectedIds) });
    setSelectedIds(new Set());
    await loadFiles();
    await loadFolders();
    await loadExtensions();
  };

  // ── Check files exist ──
  const handleCheckExists = async () => {
    const missing = await invoke<number>("check_files_exist");
    await loadFiles();
    alert(`检查完成：共 ${missing} 个文件已不存在。\n状态列将显示「已删除」标记。`);
  };

  // ── Open file ──
  const handleOpenFile = async (path: string) => {
    await invoke("open_file", { path });
  };

  const handleOpenLocation = async (path: string) => {
    await invoke("open_file_location", { path });
  };

  // ── Refresh ──
  const handleRefresh = async () => {
    await loadFiles();
    await loadTags();
    await loadFolders();
    await loadExtensions();
  };

  // ── Toggle file selection ──
  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === files.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(files.map((f) => f.id)));
    }
  };

  const setSelectedRange = (ids: number[]) => {
    setSelectedIds(new Set(ids));
  };

  // ── Toggle extension filter chip ──
  const toggleExtFilter = (ext: string) => {
    setSelectedExts((prev) => {
      const next = new Set(prev);
      if (next.has(ext)) next.delete(ext); else next.add(ext);
      return next;
    });
  };

  if (!unlocked) {
    return <LoginGate onUnlock={() => { sessionStorage.setItem("fm_unlocked", "1"); setUnlocked(true); }} />;
  }

  return (
    <div className="app-layout">
      {/* ── Tag Sidebar ── */}
      <TagSidebar
        tags={tags}
        selectedTagIds={tagFilterIds}
        selectedFileIds={selectedIds}
        onToggleFilter={(id) =>
          setTagFilterIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
          )
        }
        onAssignTag={handleAssignTag}
        onManage={() => setShowTagMgr(true)}
        onClearFilter={() => setTagFilterIds([])}
      />

      {/* ── Main Area ── */}
      <div className="main-area">
        {/* Toolbar */}
        <div className="toolbar">
          <button className="btn btn-primary" onClick={handleOpenFolder}>
            + 打开文件夹
          </button>
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            title="按文件夹目录筛选"
          >
            <option value="">全部目录</option>
            {folders.map((f) => (
              <option key={f.full_path} value={f.full_path}>{f.name}</option>
            ))}
          </select>
          <button
            className="btn"
            onClick={handleMoveFiles}
            disabled={selectedIds.size === 0}
          >
            移动已选 ({selectedIds.size})
          </button>
          <button className="btn" onClick={handleUpdatePaths}>
            扫描更新路径
          </button>
          <button className="btn" onClick={handleCheckExists}>
            检查文件状态
          </button>
          <button
            className="btn btn-danger"
            onClick={handleDeleteFiles}
            disabled={selectedIds.size === 0}
          >
            删除记录 ({selectedIds.size})
          </button>
          <span className="spacer" />
          <input
            type="text"
            placeholder="搜索文件名..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>

        {/* Type filter row */}
        {allExtensions.length > 0 && (
          <div className="type-filter-bar">
            <span className="label">类型筛选：</span>
            {allExtensions.map((ext) => (
              <button
                key={ext}
                className={`type-filter-chip ${selectedExts.has(ext) ? "active" : ""}`}
                onClick={() => toggleExtFilter(ext)}
              >
                .{ext}
              </button>
            ))}
            {selectedExts.size > 0 && (
              <button className="type-filter-chip" onClick={() => setSelectedExts(new Set())}>
                清除
              </button>
            )}
          </div>
        )}

        {/* File Table */}
        {files.length === 0 ? (
          <div className="empty-state">
            <p>暂无文件记录</p>
            <p>点击"打开文件夹"扫描并导入文件</p>
          </div>
        ) : (
          <FileTable
            files={files}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
            onRemoveTag={handleRemoveTag}
            onOpenFile={handleOpenFile}
            onSetSelectedRange={setSelectedRange}
            onRefresh={handleRefresh}
            onOpenLocation={handleOpenLocation}
          />
        )}
      </div>

      {/* ── Modals ── */}
      {showTagMgr && (
        <TagManager tags={tags} onClose={() => setShowTagMgr(false)} onRefresh={loadTags} />
      )}
      {scanFolderPath && (
        <ScanDialog
          folderPath={scanFolderPath}
          onClose={() => setScanFolderPath(null)}
          onImport={handleImportFiles}
        />
      )}
    </div>
  );
}
