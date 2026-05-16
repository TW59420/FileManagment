import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { TagInfo } from "../types";

const PRESET_COLORS = [
  "#3B82F6", "#EF4444", "#22C55E", "#F59E0B",
  "#8B5CF6", "#EC4899", "#06B6D4", "#F97316",
  "#84CC16", "#14B8A6", "#6366F1", "#E11D48",
];

interface Props {
  tags: TagInfo[];
  onClose: () => void;
  onRefresh: () => void;
}

export default function TagManager({ tags, onClose, onRefresh }: Props) {
  const [input, setInput] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");

  const handleCreate = async () => {
    const names = input
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;

    const items = names.map((name, i) => ({
      name,
      color: PRESET_COLORS[i % PRESET_COLORS.length],
    }));
    await invoke("create_tags_batch", { items });
    setInput("");
    onRefresh();
  };

  const handleUpdate = async () => {
    if (editId == null || !editName.trim()) return;
    await invoke("update_tag", { id: editId, name: editName.trim(), color: editColor });
    setEditId(null);
    onRefresh();
  };

  const handleDelete = async (id: number) => {
    await invoke("delete_tag", { id });
    onRefresh();
  };

  const startEdit = (tag: TagInfo) => {
    setEditId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>管理标签</h2>
          <button className="modal-close" onClick={onClose}>&#x2715;</button>
        </div>

        {/* Batch create */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
          <input
            type="text"
            className="tag-batch-input"
            placeholder="输入标签名，多个用逗号隔开..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          />
          <button className="btn btn-primary" onClick={handleCreate}>
            批量添加
          </button>
        </div>

        {/* List */}
        {tags.map((tag) =>
          editId === tag.id ? (
            <div key={tag.id} className="tag-form">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleUpdate()}
              />
              <input type="color" value={editColor} onChange={(e) => setEditColor(e.target.value)} />
              <button className="btn btn-primary" onClick={handleUpdate}>保存</button>
              <button className="btn" onClick={() => setEditId(null)}>取消</button>
            </div>
          ) : (
            <div key={tag.id} className="tag-list-item">
              <div className="left">
                <span style={{ background: tag.color, width: 12, height: 12, borderRadius: "50%", display: "inline-block" }} />
                <span>{tag.name}</span>
              </div>
              <div className="actions">
                <button onClick={() => startEdit(tag)}>编辑</button>
                <button onClick={() => handleDelete(tag.id)}>删除</button>
              </div>
            </div>
          )
        )}

        <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
        </div>
      </div>
    </div>
  );
}
