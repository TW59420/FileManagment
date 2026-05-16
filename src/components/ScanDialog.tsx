import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { FileInfo, FileRecord } from "../types";

interface Props {
  folderPath: string;
  onClose: () => void;
  onImport: (records: FileRecord[]) => void;
}

export default function ScanDialog({ folderPath, onClose, onImport }: Props) {
  const [scannedFiles, setScannedFiles] = useState<FileInfo[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [selectedExts, setSelectedExts] = useState<Set<string>>(new Set());
  const [allFiles, setAllFiles] = useState<FileInfo[]>([]);

  useEffect(() => {
    (async () => {
      const files = await invoke<FileInfo[]>("scan_folder", {
        payload: { path: folderPath, extensions: [] },
      });
      setAllFiles(files);
      setScannedFiles(files);
      setSelectedIndices(new Set(files.map((_, i) => i)));
    })();
  }, [folderPath]);

  const allExtensions = [...new Set(allFiles.map((f) => f.extension).filter(Boolean))].sort();

  const applyFilter = (exts: Set<string>, baseFiles: FileInfo[]) => {
    if (exts.size === 0) {
      setScannedFiles(baseFiles);
      setSelectedIndices(new Set(baseFiles.map((_, i) => i)));
    } else {
      const filtered = baseFiles.filter((f) => exts.has(f.extension));
      setScannedFiles(filtered);
      setSelectedIndices(new Set(filtered.map((_, i) => i)));
    }
  };

  const toggleExtFilter = (ext: string) => {
    setSelectedExts((prev) => {
      const next = new Set(prev);
      if (next.has(ext)) next.delete(ext); else next.add(ext);
      applyFilter(next, allFiles);
      return next;
    });
  };

  const handleImport = () => {
    const records: FileRecord[] = [];
    selectedIndices.forEach((i) => {
      const f = scannedFiles[i];
      records.push({
        name: f.name,
        path: f.path,
        extension: f.extension,
        size: f.size,
        modified_at: f.modified_at,
      });
    });
    onImport(records);
  };

  const toggleAll = () => {
    if (selectedIndices.size === scannedFiles.length) {
      setSelectedIndices(new Set());
    } else {
      setSelectedIndices(new Set(scannedFiles.map((_, i) => i)));
    }
  };

  const toggleOne = (i: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      return next;
    });
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>扫描文件夹</h2>

        <div style={{ marginBottom: 12 }}>
          <label style={{ fontSize: 12, color: "#888" }}>{folderPath}</label>
        </div>

        {allExtensions.length > 0 && (
          <div className="type-filter-bar" style={{ padding: 0, borderBottom: "none", marginBottom: 12 }}>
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
              <button
                className="type-filter-chip"
                onClick={() => {
                  setSelectedExts(new Set());
                  applyFilter(new Set(), allFiles);
                }}
              >
                清除
              </button>
            )}
          </div>
        )}

        {scannedFiles.length > 0 && (
          <>
            <label style={{ fontSize: 12, color: "#888" }}>
              共 {scannedFiles.length} 个文件 — 已选 {selectedIndices.size} 个
            </label>
            <div className="scan-results">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 30 }}>
                      <input type="checkbox" checked={selectedIndices.size === scannedFiles.length} onChange={toggleAll} />
                    </th>
                    <th>文件名</th>
                    <th style={{ width: 70 }}>类型</th>
                    <th style={{ width: 80, textAlign: "right" }}>大小</th>
                  </tr>
                </thead>
                <tbody>
                  {scannedFiles.map((f, i) => (
                    <tr key={i}>
                      <td>
                        <input type="checkbox" checked={selectedIndices.has(i)} onChange={() => toggleOne(i)} />
                      </td>
                      <td>{f.name}</td>
                      <td>.{f.extension}</td>
                      <td style={{ textAlign: "right" }}>{formatSize(f.size)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={handleImport} disabled={selectedIndices.size === 0}>
            导入 ({selectedIndices.size})
          </button>
        </div>
      </div>
    </div>
  );
}
