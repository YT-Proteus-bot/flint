import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ensureSchema, getPool, useDatabase } from "./db";

/**
 * 模型配置：优先使用网页「模型设置」里保存的配置（data/settings.json），
 * 其次回退到环境变量（.env.local / 部署平台环境变量）。
 * 网页保存的 Key 只在服务端使用，接口只返回掩码。
 */

export const DEFAULT_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_MODEL = "gpt-4o-mini";

export interface SavedModelSettings {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

export interface ModelConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  source: "ui" | "env";
}

export interface ModelStatus {
  configured: boolean;
  source: "ui" | "env" | "none";
  hasKey: boolean;
  maskedKey: string | null;
  baseUrl: string;
  model: string;
}

const DATA_DIR = process.env.FLINT_DATA_DIR || path.join(process.cwd(), "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

function maskKey(key: string): string {
  if (key.length <= 8) return "••••••";
  return `${key.slice(0, 3)}…${key.slice(-4)}`;
}

function pickSettings(value: unknown): SavedModelSettings {
  if (!value || typeof value !== "object") return {};
  const obj = value as Record<string, unknown>;
  return {
    apiKey: typeof obj.apiKey === "string" ? obj.apiKey : undefined,
    baseUrl: typeof obj.baseUrl === "string" ? obj.baseUrl : undefined,
    model: typeof obj.model === "string" ? obj.model : undefined,
  };
}

export async function readSavedSettings(): Promise<SavedModelSettings> {
  if (useDatabase()) {
    await ensureSchema();
    const { rows } = await getPool().query<{ data: unknown }>(
      "select data from flint_settings where id = $1",
      ["model"],
    );
    return pickSettings(rows[0]?.data);
  }
  try {
    const raw = await fs.readFile(SETTINGS_FILE, "utf8");
    return pickSettings(JSON.parse(raw));
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") return {};
    // JSON 损坏时按未配置处理，避免整个服务不可用
    return {};
  }
}

export async function resolveModelConfig(): Promise<ModelConfig | null> {
  const saved = await readSavedSettings();
  const savedKey = (saved.apiKey || "").trim();
  if (savedKey) {
    return {
      apiKey: savedKey,
      baseUrl: (saved.baseUrl || "").trim() || DEFAULT_BASE_URL,
      model: (saved.model || "").trim() || DEFAULT_MODEL,
      source: "ui",
    };
  }
  const envKey = (process.env.OPENAI_API_KEY || "").trim();
  if (envKey) {
    return {
      apiKey: envKey,
      baseUrl: (process.env.OPENAI_BASE_URL || "").trim() || DEFAULT_BASE_URL,
      model: (process.env.OPENAI_MODEL || "").trim() || DEFAULT_MODEL,
      source: "env",
    };
  }
  return null;
}

export async function saveModelSettings(input: {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}): Promise<void> {
  const existing = await readSavedSettings();
  const next: SavedModelSettings = { ...existing };
  if (typeof input.apiKey === "string" && input.apiKey.trim()) next.apiKey = input.apiKey.trim();
  if (typeof input.baseUrl === "string") next.baseUrl = input.baseUrl.trim() || DEFAULT_BASE_URL;
  if (typeof input.model === "string") next.model = input.model.trim() || DEFAULT_MODEL;

  if (useDatabase()) {
    await ensureSchema();
    await getPool().query(
      "insert into flint_settings (id, data, updated_at) values ($1, $2::jsonb, now()) " +
        "on conflict (id) do update set data = excluded.data, updated_at = now()",
      ["model", JSON.stringify(next)],
    );
    return;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${SETTINGS_FILE}.${randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
  await fs.rename(tmp, SETTINGS_FILE);
}

export async function clearModelSettings(): Promise<void> {
  if (useDatabase()) {
    await ensureSchema();
    await getPool().query("delete from flint_settings where id = $1", ["model"]);
    return;
  }
  await fs.rm(SETTINGS_FILE, { force: true });
}

export async function getModelStatus(): Promise<ModelStatus> {
  const config = await resolveModelConfig();
  if (!config) {
    return {
      configured: false,
      source: "none",
      hasKey: false,
      maskedKey: null,
      baseUrl: DEFAULT_BASE_URL,
      model: DEFAULT_MODEL,
    };
  }
  return {
    configured: true,
    source: config.source,
    hasKey: true,
    maskedKey: maskKey(config.apiKey),
    baseUrl: config.baseUrl,
    model: config.model,
  };
}
