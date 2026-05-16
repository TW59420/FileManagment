import { useRef, useCallback, useState } from "react";
import type { FileInfo } from "../types";

interface Props {
  files: FileInfo[];
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;
  onRemoveTag: (fileId: number, tagId: number) => void;
  onOpenFile: (path: string) => void;
  onSetSelectedRange: (ids: number[]) => void;
  onRefresh: () => void;
  onOpenLocation: (path: string) => void;
}

function dirPath(filePath: string): string {
  const lastSep = Math.max(filePath.lastIndexOf("\\"), filePath.lastIndexOf("/"));
  if (lastSep <= 0) return "";
  return filePath.substring(0, lastSep);
}

export default function FileTable({
  files,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onRemoveTag,
  onOpenFile,
  onSetSelectedRange,
  onRefresh,
  onOpenLocation,
}: Props) {
  const dragStartId = useRef<number | null>(null);
  const lastClickId = useRef<number | null>(null);
  const lastClickTime = useRef<number>(0);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; fileId: number } | null>(null);

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  };

  const handleMouseDown = useCallback((id: number) => {
    dragStartId.current = id;
  }, []);

  const handleMouseEnter = useCallback((id: number) => {
    if (dragStartId.current == null) return;
    const start = dragStartId.current;
    const startIdx = files.findIndex((f) => f.id === start);
    const endIdx = files.findIndex((f) => f.id === id);
    if (startIdx < 0 || endIdx < 0) return;
    const lo = Math.min(startIdx, endIdx);
    const hi = Math.max(startIdx, endIdx);
    const rangeIds = files.slice(lo, hi + 1).map((f) => f.id);
    onSetSelectedRange(rangeIds);
  }, [files, onSetSelectedRange]);

  const handleMouseUp = useCallback(() => {
    dragStartId.current = null;
  }, []);

  const handleRowClick = useCallback((id: number, path: string) => {
    const now = Date.now();
    if (lastClickId.current === id && now - lastClickTime.current < 200) {
      onOpenFile(path);
      lastClickId.current = null;
      lastClickTime.current = 0;
    } else {
      onToggleSelect(id);
      lastClickId.current = id;
      lastClickTime.current = now;
    }
  }, [onToggleSelect, onOpenFile]);

  const handleContextMenu = useCallback((e: React.MouseEvent, fileId: number) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, fileId });
  }, []);

  const closeContextMenu = () => setContextMenu(null);

  const contextFile = contextMenu ? files.find((f) => f.id === contextMenu.fileId) : null;

  return (
    <div
      className="file-table-wrap"
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={closeContextMenu}
    >
      {/* Context Menu */}
      {contextMenu && contextMenu.x != null && (
        <>
          <div className="context-overlay" onClick={closeContextMenu} />
          <div
            className="context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <div className="context-item" onClick={() => { onRefresh(); closeContextMenu(); }}>
              刷新
            </div>
            {contextFile && (
              <div className="context-item" onClick={() => { onOpenLocation(contextFile.path); closeContextMenu(); }}>
                在文件夹中打开
              </div>
            )}
          </div>
        </>
      )}

      <table className="file-table">
        <thead>
          <tr>
            <th className="col-check">
              <input
                type="checkbox"
                checked={files.length > 0 && selectedIds.size === files.length}
                onChange={onToggleSelectAll}
              />
            </th>
            <th className="col-name">文件名</th>
            <th className="col-folder">位置</th>
            <th className="col-exists">状态</th>
            <th className="col-ext">类型</th>
            <th className="col-size">大小</th>
            <th className="col-tags">标签</th>
          </tr>
        </thead>
        <tbody>
          {files.map((f) => (
            <tr
              key={f.id}
              className={(selectedIds.has(f.id) ? "selected" : "") + (!f.exists ? " missing" : "")}
              onMouseDown={() => handleMouseDown(f.id)}
              onMouseEnter={() => handleMouseEnter(f.id)}
              onClick={() => handleRowClick(f.id, f.path)}
              onContextMenu={(e) => handleContextMenu(e, f.id)}
              style={{ userSelect: "none" }}
            >
              <td className="col-check">
                <input
                  type="checkbox"
                  checked={selectedIds.has(f.id)}
                  onChange={() => onToggleSelect(f.id)}
                  onClick={(e) => e.stopPropagation()}
                />
              </td>
              <td className="col-name">{f.name}</td>
              <td className="col-folder" title={dirPath(f.path)}>{dirPath(f.path)}</td>
              <td className="col-exists">{f.exists ? "" : "已删除"}</td>
              <td className="col-ext">.{f.extension}</td>
              <td className="col-size">{formatSize(f.size)}</td>
              <td className="col-tags">
                <div className="file-tags">
                  {f.tags.map((tag) => (
                    <span
                      key={tag.id}
                      className="file-tag"
                      style={{ background: tag.color }}
                    >
                      {tag.name}
                      <span
                        className="remove-tag"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveTag(f.id, tag.id);
                        }}
                      >
                        x
                      </span>
                    </span>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
