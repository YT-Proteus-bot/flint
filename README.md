# Flint · AI Native 应用生成工作台

> 一句话，敲出你的下一个应用。

Flint 是一个面向 ROOT 全栈岗位笔试的 **Atoms Demo**：用自然语言描述你想要的工具，智能体生成一个可交互的单文件网页应用并实时渲染；继续用对话迭代，每个版本都可回溯，生成的应用自带 `localStorage` 数据持久化，还可一键生成只读分享链接。

![工作台](docs/screenshots/workbench.png)

## 功能

- **自然语言生成应用**：OpenAI / DeepSeek / OpenRouter 等任意 OpenAI 兼容接口（通过 `OPENAI_BASE_URL` 切换）
- **网页内模型设置**：左下角「模型设置」（或首页底部「配置 API Key」）填 Key、Base URL、Model，保存即生效，无需重启；配置优先于环境变量
- **实时预览**：生成完成即在 iframe 沙箱中渲染，支持桌面 / 平板 / 手机三档宽度、重新载入、下载 HTML
- **对话式迭代**：基于「当前版本 HTML」做最小修改，历史版本完整保留
- **版本历史与一键回滚**：每次生成都是一个快照，随时恢复到任意一版
- **数据持久化**：项目、消息、快照落盘——本地用 JSON 文件（原子写 + 串行队列），配置 `DATABASE_URL` 时自动切到 Postgres（线上 Vercel + Neon）；生成的每个应用都用 `localStorage` 保存自己的数据
- **只读分享链接**：`/share/:slug` 公开访问，无需登录
- **演示模式兜底**：没有配置模型 Key 时自动切换内置模板（待办 / 记账 / 投票 / 番茄钟 / 便签），整条链路依然可以完整演示
- **无需注册**：打开即用

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 框架 | Next.js 15（App Router）+ React 19 + TypeScript | 一个进程同时承载 UI 与 API，部署简单 |
| 样式 | 手写全局 CSS（无 UI 库、无外链字体） | 零构建依赖、离线可用、视觉完全可控 |
| 模型调用 | 原生 `fetch` 调 OpenAI 兼容 `/chat/completions` | 不绑定 SDK；JSON 模式优先，不支持时自动回退 |
| 持久化 | JSON 文件 / Postgres（Neon） | 未配置 `DATABASE_URL` 时用本地 JSON 文件；配置后自动切到 Postgres，线上 Vercel 使用 Neon |
| 预览 | `<iframe srcDoc>` + `sandbox` | 生成物为单文件 HTML，无需打包器 |
| 测试 | Node 脚本冒烟 + Playwright（系统 Chrome） | `scripts/smoke.mjs`、`scripts/e2e-ui.mjs` |

## 快速开始

要求 Node.js 20+（开发时使用 Node 24）。包管理器用 pnpm 或 npm 均可。

```bash
pnpm install

# 可选：接入真实模型。不配置时自动进入演示模式。
cp .env.example .env.local
# 编辑 .env.local，填入 OPENAI_API_KEY（以及可选的 BASE_URL / MODEL）

pnpm dev          # http://localhost:3000
# 或生产模式
pnpm build && pnpm start
```

> 两种模型配置方式任选其一，**网页设置优先于环境变量**：
> 1. **网页内配置（推荐，免重启）**：打开页面 → 左下角「模型设置」（或首页底部「配置 API Key 启用真实生成」）→ 点服务商快捷填入 → 填 Key → 「保存并启用」。状态变为「已连接模型」即生效。
> 2. **环境变量**：按上面的 `.env.local` 方式填写，重启服务生效。

### 模型接入

网页保存的配置写入 `data/settings.json`（已 gitignore，不入库），由 `src/lib/settings.ts` 读取；只有服务端持有完整 Key，`GET /api/settings` 只返回掩码（如 `sk-…3456`），页面不回显完整内容。清除网页配置后会回退到环境变量；两者都没有时进入演示模式。

`.env.local` 示例（任一 OpenAI 兼容服务）：

```bash
# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini

# DeepSeek（示例）
# OPENAI_BASE_URL=https://api.deepseek.com/v1
# OPENAI_MODEL=deepseek-chat

# OpenRouter（示例）
# OPENAI_BASE_URL=https://openrouter.ai/api/v1
# OPENAI_MODEL=openai/gpt-4o-mini
```

| 变量 | 默认值 | 说明 |
|---|---|---|
| `OPENAI_API_KEY` | 空 | 为空则进入演示模式 |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | 任意 OpenAI 兼容网关 |
| `OPENAI_MODEL` | `gpt-4o-mini` | 生成模型 |
| `FLINT_DATA_DIR` | `<项目>/data` | 数据文件目录 |
| `DATABASE_URL`（或 `POSTGRES_URL`） | 空 | 配置后使用 Postgres 存储（表自动创建）；本地未配置时回退 JSON 文件 |

> 演示模式只内置 5 个模板 + 改主色指令，用于无 Key 时验证链路；配置模型后才是完整的 AI 生成体验。

## 架构

```
┌──────────────────────────── 浏览器 ────────────────────────────┐
│  首页（Landing）── 工作台（ChatPanel + PreviewPane + History）   │
└───────────────────────────────┬────────────────────────────────┘
                                │ fetch /api/*
┌───────────────────────────────▼────────────────────────────────┐
│                      Next.js（App Router）                       │
│  /api/generate     生成/迭代：调模型 → 解析 JSON → 落库 → 返回     │
│  /api/projects     列表 / 创建 / 详情 / 改名 / 删除               │
│  /api/projects/[id]/restore    回滚到某个快照                    │
│  /api/projects/[id]/share      生成 / 关闭只读分享                │
│  /share/[slug]     公开只读预览页                                │
└───────────────┬─────────────────────────────┬──────────────────┘
                │                             │
        ┌───────▼────────┐         ┌──────────────────────┐
        │  src/lib/llm   │         │ store.ts + db.ts     │
        │ fetch 模型接口  │         │ 本地 JSON / Postgres  │
        │ + 严格 JSON 解析│         │ 由 DATABASE_URL 切换  │
        │ + 演示模式回退  │         └──────────────────────┘
        └────────────────┘
```

**一次生成的完整链路**

1. 前端 `POST /api/generate { prompt, projectId? }`
2. 路由取项目当前快照的 HTML（无项目则视为新应用）
3. `generateApp()`：有 Key 走模型（`response_format: json_object`，失败自动去掉该参数重试；解析失败带错误提示重试一次）；无 Key 走演示模式
4. 模型返回 `{ title, summary, html }`，服务端校验 html 完整性
5. 成功后才落库：追加 user / assistant 消息 + 新快照，更新 `currentSnapshotId`；新项目用 `title` 命名
6. 前端拿到完整项目，iframe 重新渲染，侧边栏列表刷新

**数据模型**

```ts
Project   { id, title, createdAt, updatedAt, messages[], snapshots[], currentSnapshotId, shareSlug }
Message   { id, role: "user" | "assistant", content, createdAt }
Snapshot  { id, html, label, createdAt }
```

## 项目结构

```
src/
  app/
    page.tsx                 首页（读取 ?p= 项目 id，交给客户端工作台）
    layout.tsx               元信息与全局样式
    globals.css              全部界面样式
    icon.svg                 favicon
    share/[slug]/page.tsx    只读分享页
    api/
      generate/route.ts        生成 / 迭代
      settings/route.ts        模型设置读取 / 保存 / 清除
      projects/route.ts        列表 / 创建
      projects/[id]/route.ts   详情 / 改名 / 删除
      projects/[id]/restore/route.ts  版本回滚
      projects/[id]/share/route.ts    分享开关
  components/
    Workbench.tsx            顶层状态机：加载、生成、选择、删除、回滚、分享
    Landing.tsx              首页 Hero + 输入框 + 示例
    Sidebar.tsx              项目列表
    ChatPanel.tsx            对话区
    PreviewPane.tsx          预览工具栏 + iframe + 版本历史抽屉
    GeneratingOverlay.tsx    生成中状态
    SettingsModal.tsx        网页内模型设置弹窗
    icons.tsx                内联 SVG 图标
  lib/
    types.ts                 数据模型
    db.ts                    Postgres 连接池 + 自动建表（配置 DATABASE_URL 后启用）
    store.ts                 存储层：本地 JSON 文件 / Postgres 双后端
    llm.ts                   模型调用 + 提示词 + 解析 + 演示模式回退
    templates.ts             演示模式内置模板
    settings.ts              模型配置解析（网页设置优先，回退环境变量）
scripts/
  smoke.mjs                  API 层冒烟测试
  e2e-ui.mjs                 真实浏览器端到端测试
docs/
  SUBMISSION.md              笔试说明文档（实现思路 / 完成度 / 后续规划）
  screenshots/               README 截图
```

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/settings` | 读取当前模型配置状态（Key 仅返回掩码） |
| `POST` | `/api/settings` | `{ apiKey?, baseUrl?, model? }` 保存并立即生效；Key 留空保留已保存的 Key |
| `DELETE` | `/api/settings` | 清除网页保存的配置（回退环境变量 / 演示模式） |
| `POST` | `/api/generate` | `{ prompt, projectId? }` → `{ project, mode }`；不带 `projectId` 且成功时创建新项目 |
| `GET` | `/api/projects` | 项目摘要列表（按更新时间倒序） |
| `POST` | `/api/projects` | `{ title? }` 创建空项目（UI 未直接使用，留给集成） |
| `GET` | `/api/projects/:id` | 项目全量（消息 + 全部快照） |
| `PATCH` | `/api/projects/:id` | `{ title }` 重命名 |
| `DELETE` | `/api/projects/:id` | 删除项目 |
| `POST` | `/api/projects/:id/restore` | `{ snapshotId }` 回滚当前版本 |
| `POST` | `/api/projects/:id/share` | 生成（或复用）分享标识，返回 `{ shareSlug }` |
| `DELETE` | `/api/projects/:id/share` | 关闭分享 |
| `GET` | `/share/:slug` | 只读分享页（iframe 渲染当前版本） |

错误统一返回 `{ error: string }`；生成接口对模型错误返回 502 并带中文提示。

## 测试

需要先启动服务（默认 `http://127.0.0.1:3000`，可用参数指定其他地址）：

```bash
pnpm build && pnpm start          # 默认监听 3000

# API 冒烟：5 个模板生成、HTML/JS 语法校验、迭代、回滚、分享、校验与删除
node scripts/smoke.mjs http://127.0.0.1:3000

# 真实浏览器 E2E（系统 Chrome，可用 CHROME_PATH 覆盖）
node scripts/e2e-ui.mjs http://127.0.0.1:3000
```

当前两条测试均通过，覆盖：

- 首页渲染、模板填入、生成并渲染 iframe
- iframe 内真实交互（新增待办）与刷新后 `localStorage` 持久化
- 对话迭代产生新版本、主色变更生效、旧快照不变
- 版本历史列表、回滚、当前标记
- 分享链接生成与 `/share/:slug` 可访问
- 刷新后项目 / 消息 / 当前版本恢复
- 删除项目与 404

## 部署

**线上实例**：https://flint-plum.vercel.app （Vercel + Neon Postgres，真实模型走服务器环境变量里的 DeepSeek 配置）

> 已开启 Git 自动部署：推送到 GitHub 的 `main` 分支会自动触发 Vercel 生产部署。

**推荐：Vercel（或任意 Node 托管）**

1. 把仓库推到 GitHub 并设为 public（本仓库：https://github.com/YT-Proteus-bot/flint）；
2. Vercel → Add New → Project → 导入仓库，框架自动识别 Next.js；
3. 在项目 Storage / Marketplace 中添加 Neon（Postgres）并连接到项目，Vercel 会自动注入 `DATABASE_URL`、`POSTGRES_URL` 等环境变量；`src/lib/db.ts` 检测到后自动建表并切到数据库存储（未配置时回退本地 JSON 文件，适合本地开发）；
4. 配置环境变量 `OPENAI_API_KEY`（以及可选的 `OPENAI_BASE_URL`、`OPENAI_MODEL`）；也可以部署后在页面「模型设置」里填，线上会存到数据库 `flint_settings` 表；
5. 部署完成后即可访问。

CLI 流程：`vercel link` → `vercel install neon` → `vercel env add ...` → `vercel deploy --prod`。

**自托管 / VPS**

```bash
pnpm install
pnpm build
FLINT_DATA_DIR=/var/lib/flint OPENAI_API_KEY=... PORT=3000 pnpm start
```

## 已知限制

- 生成物为单文件 HTML（内联 CSS/JS），不支持生成带构建流程的多文件 React 工程；
- 生成是非流式，长任务需要等待 15–40 秒（前端有阶段提示）；
- 预览 iframe 加了 `allow-same-origin` 以支持生成应用用 `localStorage`，意味着生成代码与主站同源；演示场景可接受，生产环境应把预览放到独立子域；
- 无账号体系，任何拿到链接的人都能看到项目列表与分享页；
- 本地 JSON 文件存储适合单机演示；线上已使用 Postgres（Neon），连接池按函数实例复用（max 5）。

## 后续规划

见 [docs/SUBMISSION.md](docs/SUBMISSION.md) 第 3 节（按 P0 / P1 / P2 排了优先级）。
