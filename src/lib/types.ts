export type MessageRole = "user" | "assistant";

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
}

export interface Snapshot {
  id: string;
  html: string;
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
  html: string;
}
