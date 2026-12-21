import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ensureSchema, getPool, useDatabase } from "./db";
import type { Message, Project, ProjectSummary, Snapshot } from "./types";

/**
 * 存储层：
 * - 配置了 DATABASE_URL / POSTGRES_URL 时使用 Postgres（Vercel 等无状态平台必需）；
 * - 否则回退到本地 JSON 文件：临时文件 + rename 原子写，串行队列避免并发覆盖。
 * 表结构见 db.ts，首次访问自动创建。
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
  if (useDatabase()) {
    await ensureSchema();
    const { rows } = await getPool().query<{ data: Project }>(
      "select data from flint_projects order by updated_at desc",
    );
    return rows.map((r) => toSummary(normalizeProject(r.data)));
  }
  const db = await readDb();
  return db.projects
    .map(toSummary)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function getProject(id: string): Promise<Project | null> {
  if (useDatabase()) {
    await ensureSchema();
    const { rows } = await getPool().query<{ data: Project }>(
      "select data from flint_projects where id = $1",
      [id],
    );
    return rows[0] ? normalizeProject(rows[0].data) : null;
  }
  const db = await readDb();
  return db.projects.find((p) => p.id === id) ?? null;
}

export async function getProjectBySlug(slug: string): Promise<Project | null> {
  if (!slug) return null;
  if (useDatabase()) {
    await ensureSchema();
    const { rows } = await getPool().query<{ data: Project }>(
      "select data from flint_projects where data->>'shareSlug' = $1 limit 1",
      [slug],
    );
    return rows[0] ? normalizeProject(rows[0].data) : null;
  }
  const db = await readDb();
  return db.projects.find((p) => p.shareSlug === slug) ?? null;
}

export async function createProject(title = "未命名应用"): Promise<Project> {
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
  if (useDatabase()) {
    await ensureSchema();
    await getPool().query(
      "insert into flint_projects (id, data, updated_at) values ($1, $2::jsonb, $3)",
      [project.id, JSON.stringify(project), timestamp],
    );
    return project;
  }
  return mutate((db) => {
    db.projects.push(project);
    return project;
  });
}

export async function updateProject(
  id: string,
  mutator: (project: Project) => void,
): Promise<Project | null> {
  if (useDatabase()) {
    await ensureSchema();
    const client = await getPool().connect();
    try {
      await client.query("begin");
      const found = await client.query<{ data: Project }>(
        "select data from flint_projects where id = $1 for update",
        [id],
      );
      if (!found.rows[0]) {
        await client.query("rollback");
        return null;
      }
      const project = normalizeProject(found.rows[0].data);
      mutator(project);
      project.updatedAt = now();
      await client.query(
        "update flint_projects set data = $2::jsonb, updated_at = $3 where id = $1",
        [id, JSON.stringify(project), project.updatedAt],
      );
      await client.query("commit");
      return project;
    } catch (err) {
      await client.query("rollback").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
  return mutate((db) => {
    const project = db.projects.find((p) => p.id === id);
    if (!project) return null;
    mutator(project);
    project.updatedAt = now();
    return project;
  });
}

export async function deleteProject(id: string): Promise<boolean> {
  if (useDatabase()) {
    await ensureSchema();
    const result = await getPool().query("delete from flint_projects where id = $1", [id]);
    return (result.rowCount ?? 0) > 0;
  }
  return mutate((db) => {
    const before = db.projects.length;
    db.projects = db.projects.filter((p) => p.id !== id);
    return db.projects.length < before;
  });
}

export function newMessage(role: Message["role"], content: string): Message {
  return { id: randomUUID(), role, content, createdAt: now() };
}

export function newSnapshot(
  data: {
    html?: string;
    kind?: Snapshot["kind"];
    files?: Snapshot["files"];
    entry?: string;
  },
  label: string,
): Snapshot {
  const kind = data.kind ?? ((data.files && data.files.length > 0) ? "react" : "html");
  return {
    id: randomUUID(),
    html: data.html ?? "",
    kind,
    files: kind === "react" ? data.files : undefined,
    entry: kind === "react" ? (data.entry || "src/main.jsx") : undefined,
    label,
    createdAt: now(),
  };
}
