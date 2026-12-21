export type MessageRole = "user" | "assistant";

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}

export interface ProjectFile {
  /** 工程内相对路径，如 src/App.jsx */
  path: string;
  content: string;
}

export type ProjectKind = "html" | "react";

export interface Snapshot {
  id: string;
  /** 单文件 HTML 快照的源码；多文件 React 快照为空字符串 */
  html: string;
  /** 缺省视为 html（兼容历史快照） */
  kind?: ProjectKind;
  files?: ProjectFile[];
  entry?: string;
  /** 产生这个版本的描述（首版为原始需求，后续为修改指令） */
  label: string;
  createdAt: string;
}

export interface Project {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
  snapshots: Snapshot[];
  currentSnapshotId: string | null;
  shareSlug: string | null;
}

export interface ProjectSummary {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
  snapshotCount: number;
}

export interface GenerateOutput {
  title: string;
  summary: string;
  kind: ProjectKind;
  /** kind=html 时的完整单文件 HTML */
  html?: string;
  /** kind=react 时的多文件工程 */
  files?: ProjectFile[];
  /** kind=react 时的入口文件，默认 src/main.jsx */
  entry?: string;
}
