# Flint · AI Native 应用生成工作台

> 一句话，敲出你的下一个应用。

Flint 是一个面向 ROOT 全栈岗位笔试的 **Atoms Demo**：用自然语言描述你想要的工具，智能体生成一个**完整的多文件 React 工程**（`index.html`、`package.json`、`src/main.jsx`、`src/App.jsx`、`src/components/*.jsx`、`src/styles.css` 等），在浏览器内用 esbuild-wasm 直接打包并实时渲染为可交互应用——不需要在服务器上 `npm install`。支持继续用对话迭代、每个版本可回溯、只读分享链接，生成的应用自带 `localStorage` 数据持久化。

![多文件 React 工作台](docs/screenshots/react-workbench.png)

![工程文件抽屉](docs/screenshots/react-files.png)

## 功能

- **多文件 React 工程生成**：模型返回 `{ title, summary, kind: "react", entry, files: [{path, content}] }`，默认要求包含 `index.html`、`package.json`、`src/main.jsx`、`src/App.jsx`、至少一个 `src/components/*.jsx`、`src/styles.css`；支持 `.jsx` / `.tsx`
- **浏览器内编译与实时预览**：`esbuild-wasm` 在浏览器里解析相对导入并打包，`react` / `react-dom` 解析到自托管的 React 18 UMD，产物注入 iframe `srcDoc`；编译错误会显示文件名、行列与原因
- **工程文件查看与下载**：预览工具栏显示文件数，抽屉内可逐个查看 8+ 个文件的源码；一键下载 React 工程 `.zip`
- **对话式迭代**：把当前完整工程文件 JSON 交给模型做最小必要修改，返回新版本；历史快照完整保留
- **改名指令可用**：无论真实模型还是演示模式，提交「改名为…」「把标题改成…」都会同步更新项目标题、`index.html` 的 `<title>` 和界面主标题 `<h1>`
- **版本历史与一键回滚**
- **数据持久化**：项目、消息、快照落盘——本地用 JSON 文件（原子写 + 串行队列），配置 `DATABASE_URL` / `POSTGRES_URL` 时自动切到 Postgres（线上 Vercel + Neon）；每个生成的应用用 `localStorage` 保存自己的数据
- **只读分享链接**：`/share/:slug` 公开访问，分享页同样会在浏览器内编译并渲染 React 工程
- **网页内模型设置**：左下角「模型设置」填写 API Key、Base URL、Model，保存即生效；Key 只保存在服务端，接口仅返回掩码；也支持环境变量
- **演示模式兜底**：没有可用模型 Key 时，内置多文件 React 工程模板（待办清单、2048，均 8 个文件、可直接交互），整条链路仍可完整演示
- **向后兼容**：历史遗留的单文件 HTML 快照仍可直接预览与下载

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| 框架 | Next.js 15（App Router）+ React 19 + TypeScript | 一个进程同时承载 UI 与 API |
| 生成模型 | OpenAI 兼容 `/chat/completions`（OpenAI / DeepSeek / OpenRouter…） | 原生 `fetch`，JSON 模式 + 输出校验 + 重试 |
| 浏览器编译 | `esbuild-wasm` 0.28 + React 18.3.1 UMD（`react18` / `react-dom18` 别名） | wasm 与 UMD 文件自托管在 `public/`，零 CDN、无需服务端构建 |
| 下载打包 | `jszip` | 把生成的工程文件打成 zip 下载 |
| 样式 | 手写全局 CSS（无 UI 库、无外链字体） | 离线可用、视觉完全可控 |
| 持久化 | JSON 文件 / Postgres（`pg`） | 未配置 `DATABASE_URL` 用本地文件；线上 Vercel 用 Neon |
| 测试 | Node 冒烟 + Playwright（系统 Chrome） | `scripts/smoke.mjs`、`scripts/e2e-react.mjs` |

## 快速开始

要求 Node.js 20+（开发时使用 Node 24）。

```bash
pnpm install          # 安装依赖（含 esbuild-wasm、jszip、react18/react-dom18 别名）
pnpm dev              # http://localhost:3000；predev 会把 wasm 与 React UMD 复制到 public/
# 或生产模式
pnpm build && pnpm start
```

### 模型配置（两种方式，网页设置优先）

1. **网页内配置（推荐）**：打开页面 → 左下角「模型设置」（或首页底部「配置 API Key 启用真实生成」）→ 点服务商快捷填入 → 填 Key → 保存并启用。立即生效，无需重启。
2. **环境变量**：在 `.env.local` 里配置：

```bash
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
# 可选：生成多文件 React 工程需要的输出 token 上限，默认 8192
OPENAI_MAX_TOKENS=8192
```

| 变量 | 默认值 | 说明 |
|---|---|---|
| `OPENAI_API_KEY` | 空 | 为空则进入演示模式（除非网页设置里保存了 Key） |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | 任意 OpenAI 兼容网关，如 `https://api.deepseek.com/v1` |
| `OPENAI_MODEL` | `gpt-4o-mini` | 生成模型 |
| `OPENAI_MAX_TOKENS` | `8192` | 单次生成最大输出 token |
| `FLINT_DATA_DIR` | `<项目>/data` | 本地 JSON 数据文件 / `settings.json` 目录 |
| `DATABASE_URL`（或 `POSTGRES_URL`） | 空 | 配置后使用 Postgres 存储（表自动创建）；Vercel + Neon 会自动注入 |

> 演示模式内置的是多文件 React 工程：输入含「2048」会得到 2048 游戏工程，其余需求得到待办清单工程（均为 8 个文件）。演示模式不调用模型；配置有效 Key 后才是真实 AI 生成。若模型的 Key 失效，接口会明确返回「模型接口鉴权失败，请在页面左下角模型设置中更新有效的 Key」。

## 架构

```
┌──────────────────────────── 浏览器 ────────────────────────────┐
│  首页（Landing）── 工作台（ChatPanel + PreviewPane + 抽屉）      │
│  PreviewPane ── usePreview ── browserCompiler                   │
│    ├─ kind=html  → 直接渲染历史单文件 HTML                       │
│    └─ kind=react → esbuild-wasm 打包多文件工程 → iframe srcDoc    │
│                     react/react-dom → /vendor/*.js（React 18 UMD）│
└───────────────────────────────┬────────────────────────────────┘
                                │ fetch /api/*
┌───────────────────────────────▼────────────────────────────────┐
│                      Next.js（App Router）                       │
│  /api/generate     生成/迭代：调模型 → 解析校验 → 落库 → 返回      │
│  /api/projects     列表 / 创建 / 详情 / 改名 / 删除               │
│  /api/projects/[id]/restore    回滚到某个快照                    │
│  /api/projects/[id]/share      生成 / 关闭只读分享                │
│  /share/[slug]     公开只读预览页（客户端编译 React 工程）        │
└───────────────┬─────────────────────────────┬──────────────────┘
                │                             │
        ┌───────▼────────┐         ┌──────────▼───────────────┐
        │  src/lib/llm   │         │ store.ts + db.ts          │
        │ fetch 模型接口  │         │ 本地 JSON / Postgres      │
        │ 严格 JSON 校验  │         │ 由 DATABASE_URL 切换       │
        │ 演示模式回退    │         └──────────────────────────┘
        └────────────────┘
```

**一次生成的完整链路**

1. 前端 `POST /api/generate { prompt, projectId? }`
2. 路由取项目当前快照（`kind` + `files` / `entry`；首版为空）
3. `generateApp()`：有可用模型配置走 `/chat/completions`（`response_format: json_object` + `max_tokens`，400 时自动降级参数组合；解析/校验失败带原因重试一次）；否则走演示模式
4. 模型返回 `{ title, summary, kind: "react", entry, files[] }`，服务端校验文件数组、入口文件与内容
5. 成功后才落库：新快照保存 `kind: "react"`、`files`、`entry`、`html: ""`（旧快照可能仍为单文件 HTML）；追加 user / assistant 消息
6. 前端拿到完整项目 → `usePreview` → `compileReactProject()`：esbuild-wasm 虚拟文件系统解析相对导入 → 打包成 IIFE + CSS → 拼装 iframe HTML；完成后渲染，失败则显示可读编译错误
7. 交互数据由生成应用自己用 `localStorage` 保存

**数据模型**

```ts
Project   { id, title, createdAt, updatedAt, messages[], snapshots[], currentSnapshotId, shareSlug }
Message   { id, role: "user" | "assistant", content, createdAt }
Snapshot  { id, kind?: "html" | "react", html, files?: [{ path, content }], entry?, label, createdAt }
```

## 项目结构

```
public/
  esbuild.wasm                      浏览器内编译器的 wasm（来自 esbuild-wasm）
  vendor/react.production.min.js    React 18.3.1 UMD
  vendor/react-dom.production.min.js
scripts/
  prepare-runtime.mjs               把上面三个文件从 node_modules 复制到 public/
  smoke.mjs                         API 层冒烟测试（不依赖浏览器与 Key）
  e2e-react.mjs                     真实浏览器端到端测试（多文件 React 编译/交互/文件抽屉/分享/迭代）
src/
  app/
    page.tsx / layout.tsx / globals.css / icon.svg
    share/[slug]/page.tsx           只读分享页（取当前快照，交给客户端编译）
    api/generate/route.ts           生成 / 迭代
    api/settings/route.ts           模型设置读取 / 保存 / 清除
    api/projects/route.ts           列表 / 创建
    api/projects/[id]/route.ts      详情 / 改名 / 删除
    api/projects/[id]/restore/route.ts  版本回滚
    api/projects/[id]/share/route.ts    分享开关
  components/
    Workbench.tsx                   顶层状态机
    Landing.tsx / Sidebar.tsx / ChatPanel.tsx
    PreviewPane.tsx                 预览工具栏 + iframe + 版本/文件抽屉 + 编译状态
    SharedPreview.tsx               分享页客户端预览
    usePreview.ts                   快照 → 编译结果（按快照 id 缓存）
    SettingsModal.tsx / GeneratingOverlay.tsx / icons.tsx
  lib/
    types.ts                        数据模型（ProjectFile / kind / entry）
    store.ts                        存储层：本地 JSON 文件 / Postgres 双后端
    db.ts                           Postgres 连接池 + 自动建表
    llm.ts                          多文件 React 提示词 + 模型调用 + 输出校验 + 重试
    templates.ts                    演示模式的多文件 React 工程（待办 / 2048）
    browserCompiler.ts              浏览器内 esbuild 编译 + React/JSX 运行时 shim
    settings.ts                     模型配置解析（网页设置优先，回退环境变量）
docs/
  SUBMISSION.md                     笔试说明文档
  screenshots/                      首页 / 多文件 React 工作台 / 文件抽屉等
```

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/settings` | 读取当前模型配置状态（Key 仅返回掩码） |
| `POST` | `/api/settings` | `{ apiKey?, baseUrl?, model? }` 保存并立即生效；Key 留空保留已保存的 Key |
| `DELETE` | `/api/settings` | 清除网页保存的配置（回退环境变量 / 演示模式） |
| `POST` | `/api/generate` | `{ prompt, projectId? }` → `{ project, mode }`；不带 `projectId` 且成功时创建新项目 |
| `GET` | `/api/projects` | 项目摘要列表（按更新时间倒序） |
| `POST` | `/api/projects` | `{ title? }` 创建空项目 |
| `GET` | `/api/projects/:id` | 项目全量（消息 + 全部快照） |
| `PATCH` | `/api/projects/:id` | `{ title }` 重命名 |
| `DELETE` | `/api/projects/:id` | 删除项目 |
| `POST` | `/api/projects/:id/restore` | `{ snapshotId }` 回滚当前版本 |
| `POST` | `/api/projects/:id/share` | 生成（或复用）分享标识 |
| `DELETE` | `/api/projects/:id/share` | 关闭分享 |
| `GET` | `/share/:slug` | 只读分享页（客户端编译并渲染当前版本） |

## 测试

```bash
pnpm build && pnpm start            # 另开一个终端，服务默认 http://127.0.0.1:3000

# API 冒烟（演示模式）：多文件 React 输出结构、迭代、回滚、分享、校验、删除
node scripts/smoke.mjs http://127.0.0.1:3000

# 真实浏览器 E2E（系统 Chrome，可用 CHROME_PATH 覆盖）
# 生成多文件 React → esbuild-wasm 编译 → iframe 内新增待办并刷新持久化 → 文件抽屉 → 2048 可玩 → 分享页 → 迭代
node scripts/e2e-react.mjs http://127.0.0.1:3000
```

已验证通过：

- 本地临时 PostgreSQL 18 集群 + 冒烟测试：Postgres 存储路径（自动建表、设置读写、项目 CRUD/回滚/分享）
- 多文件 React 演示工程：浏览器内 esbuild-wasm 编译、iframe 交互、`localStorage` 持久化、文件抽屉、zip 下载、分享页编译、版本迭代
- live 模式（本地 mock `/chat/completions` 返回多文件 React JSON）：请求参数、输出解析、迭代请求携带当前完整工程
- Vercel + Neon 生产部署与 Git 自动部署

## 部署

**线上实例**：https://flint-plum.vercel.app （Vercel + Neon Postgres）

> 已开启 Git 自动部署：推送到 GitHub 的 `main` 分支会自动触发 Vercel 生产部署。

**Vercel 部署步骤**

1. 把仓库推到 GitHub 并设为 public（本仓库：https://github.com/YT-Proteus-bot/flint）；
2. Vercel 导入仓库，框架自动识别 Next.js；`public/esbuild.wasm` 与 `public/vendor/*.js` 随仓库部署为静态资源；
3. 在项目 Storage / Marketplace 中添加 Neon（Postgres）并连接，Vercel 自动注入 `DATABASE_URL` / `POSTGRES_URL`；`src/lib/db.ts` 自动建表并切到数据库存储；
4. 配置环境变量 `OPENAI_API_KEY`（以及 `OPENAI_BASE_URL`、`OPENAI_MODEL`、`OPENAI_MAX_TOKENS`）；也可以部署后在页面「模型设置」里填（线上存到 `flint_settings` 表）；
5. 部署完成后访问生产域名即可。

**自托管 / VPS**

```bash
pnpm install
pnpm build
FLINT_DATA_DIR=/var/lib/flint OPENAI_API_KEY=... PORT=3000 pnpm start
```

## 已知限制

- 生成的 React 工程只允许 `react` / `react-dom` 与工程内相对导入；不支持第三方 npm 依赖（这是为了保证浏览器内无需安装即可打包预览）；生成的 `package.json` 仅用于展示/下载，不参与依赖安装
- 工程在浏览器内用 esbuild-wasm 编译：首次加载需下载约 14MB wasm；若生成代码编译失败，预览区会展示文件:行:列 与原因，可让对话继续修复
- 生成是非流式，较长工程通常需要 20–60 秒（前端有阶段提示）；`maxDuration = 120`，免费套餐超时可能被平台截断
- 预览 iframe 为了 `localStorage` 持久化采用同源沙箱，生产环境建议迁移到独立子域；公开部署无访问口令，任何知道链接的人都能访问
- 旧的单文件 HTML 快照仍可预览（向后兼容），但新的模型生成统一输出多文件 React 工程
