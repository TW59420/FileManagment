import type { TagInfo } from "../types";

interface Props {
  tags: TagInfo[];
  selectedTagIds: number[];
  selectedFileIds: Set<number>;
  onToggleFilter: (id: number) => void;
  onAssignTag: (id: number) => void;
  onManage: () => void;
  onClearFilter: () => void;
}

export default function TagSidebar({
  tags,
  selectedTagIds,
  selectedFileIds,
  onToggleFilter,
  onAssignTag,
  onManage,
  onClearFilter,
}: Props) {
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <span>标签</span>
        <button className="add-btn" onClick={onManage} title="管理标签">
          +
        </button>
      </div>

      {selectedTagIds.length > 0 && (
        <div className="filter-bar">
          <button onClick={onClearFilter}>
            清除筛选 ({selectedTagIds.length})
          </button>
        </div>
      )}

      <div className="sidebar-tags">
        {tags.length === 0 && (
          <div style={{ color: "#aaa", fontSize: 12, padding: 8 }}>暂无标签</div>
        )}
        {tags.map((tag) => {
          const isFiltered = selectedTagIds.includes(tag.id);
          return (
            <div
              key={tag.id}
              className="tag-item"
              style={{ background: isFiltered ? "var(--selected)" : undefined }}
            >
              <span className="dot" style={{ background: tag.color }} />
              <span
                className="tag-name"
                onClick={() => onToggleFilter(tag.id)}
                title={isFiltered ? "取消筛选" : "按此标签筛选"}
              >
                {tag.name}
              </span>
              <button
                className={`arrow-btn ${selectedFileIds.size > 0 ? "active" : ""}`}
                title="将此标签设置给已选中的文件"
                onClick={(e) => {
                  e.stopPropagation();
                  onAssignTag(tag.id);
                }}
              >
                &#8594;
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
