export interface FileInfo {
  id: number;
  name: string;
  path: string;
  extension: string;
  size: number;
  modified_at: string | null;
  tags: TagInfo[];
  exists: boolean;
}

export interface TagInfo {
  id: number;
  name: string;
  color: string;
}

export interface FolderEntry {
  full_path: string;
  name: string;
}

export interface FileRecord {
  name: string;
  path: string;
  extension: string;
  size: number;
  modified_at: string | null;
}

export interface SearchQuery {
  keyword: string | null;
  tag_ids: number[] | null;
  extensions: string[] | null;
  folder: string | null;
}
