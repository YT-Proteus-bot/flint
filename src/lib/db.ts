import { Pool } from "pg";

/**
 * Postgres 存储（部署到 Vercel 等无状态平台时使用）。
 * 配置 DATABASE_URL（或 Vercel Postgres 注入的 POSTGRES_URL / POSTGRES_PRISMA_URL）后启用；
 * 未配置时 store.ts / settings.ts 回退到本地 JSON 文件。
 * 表结构第一次访问时自动创建。
 */

export function databaseUrl(): string | null {
  const raw =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    "";
  return raw.trim() || null;
}

export function useDatabase(): boolean {
  return Boolean(databaseUrl());
}

interface GlobalWithPool {
  __flint_pool?: Pool;
  __flint_pool_url?: string;
  __flint_schema?: Promise<void>;
}

const g = globalThis as unknown as GlobalWithPool;

export function getPool(): Pool {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL 未配置，无法使用 Postgres 存储");
  if (!g.__flint_pool || g.__flint_pool_url !== url) {
    const isLocal = /localhost|127\.0\.0\.1/.test(url);
    g.__flint_pool = new Pool({
      connectionString: url,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
    g.__flint_pool_url = url;
    g.__flint_schema = undefined;
  }
  return g.__flint_pool;
}

const SCHEMA_SQL = `
create table if not exists flint_projects (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists flint_settings (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
`;

export function ensureSchema(): Promise<void> {
  if (!g.__flint_schema) {
    g.__flint_schema = getPool()
      .query(SCHEMA_SQL)
      .then(() => undefined)
      .catch((err: unknown) => {
        // 失败时清掉缓存的 Promise，下次请求重试
        g.__flint_schema = undefined;
        throw err;
      });
  }
  return g.__flint_schema;
}
