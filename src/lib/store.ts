import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Message, Project, ProjectSummary, Snapshot } from "./types";

/**
 * 极简 JSON 文件存储：零外部依赖，本地与自托管部署开箱即用。
 * 写入通过临时文件 + rename 保证原子性，所有变更串行执行避免并发覆盖。
 * 部署到无状态平台（如 Vercel）时，把这一层换成 Postgres / Supabase 即可。
 */

interface Db {
  projects: Project[];
}

const DATA_DIR = process.env.FLINT_DATA_DIR || path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "flint.json");

let writeQueue: Promise<unknown> = Promise.resolve();

function now(): string {
  return new Date().toISOString();
}

async function readDb(): Promise<Db> {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<Db>;
    const projects = Array.isArray(parsed.projects) ? parsed.projects : [];
    return { projects: projects.map(normalizeProject) };
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return { projects: [] };
    throw err;
  }
}

function normalizeProject(p: Partial<Project>): Project {
  return {
    id: p.id ?? randomUUID(),
    title: p.title ?? "未命名应用",
    createdAt: p.createdAt ?? now(),
    updatedAt: p.updatedAt ?? p.createdAt ?? now(),
    messages: Array.isArray(p.messages) ? p.messages : [],
    snapshots: Array.isArray(p.snapshots) ? p.snapshots : [],
    currentSnapshotId: p.currentSnapshotId ?? null,
    shareSlug: p.shareSlug ?? null,
  };
}

async function writeDb(db: Db): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.${randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, DATA_FILE);
}

function toSummary(p: Project): ProjectSummary {
  return {
    id: p.id,
    title: p.title,
    updatedAt: p.updatedAt,
    messageCount: p.messages.length,
    snapshotCount: p.snapshots.length,
  };
}

/** 串行化的读-改-写。mutator 里可以 await 但要快，不要在这里等 LLM。 */
function mutate<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => {
    const db = await readDb();
    const result = await fn(db);
    await writeDb(db);
    return result;
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const db = await readDb();
  return db.projects
    .map(toSummary)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function getProject(id: string): Promise<Project | null> {
  const db = await readDb();
  return db.projects.find((p) => p.id === id) ?? null;
}

export async function getProjectBySlug(slug: string): Promise<Project | null> {
  if (!slug) return null;
  const db = await readDb();
  return db.projects.find((p) => p.shareSlug === slug) ?? null;
}

export async function createProject(title = "未命名应用"): Promise<Project> {
  return mutate((db) => {
    const timestamp = now();
    const project: Project = {
      id: randomUUID(),
      title,
      createdAt: timestamp,
      updatedAt: timestamp,
      messages: [],
      snapshots: [],
      currentSnapshotId: null,
      shareSlug: null,
    };
    db.projects.push(project);
    return project;
  });
}

export async function updateProject(
  id: string,
  mutator: (project: Project) => void,
): Promise<Project | null> {
  return mutate((db) => {
    const project = db.projects.find((p) => p.id === id);
    if (!project) return null;
    mutator(project);
    project.updatedAt = now();
    return project;
  });
}

export async function deleteProject(id: string): Promise<boolean> {
  return mutate((db) => {
    const before = db.projects.length;
    db.projects = db.projects.filter((p) => p.id !== id);
    return db.projects.length < before;
  });
}

export function newMessage(role: Message["role"], content: string): Message {
  return { id: randomUUID(), role, content, createdAt: now() };
}

export function newSnapshot(html: string, label: string): Snapshot {
  return { id: randomUUID(), html, label, createdAt: now() };
}
