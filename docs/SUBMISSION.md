# ROOT 全栈岗位笔试 · 说明文档

**作者**：秦亚琪
**项目**：Flint — 一句话生成可交互多文件 React 应用的 AI Native 工作台
**更新日期**：2026-12-21

| 提交项 | 链接 |
|---|---|
| 在线 Demo | https://flint-plum.vercel.app |
| GitHub（public） | https://github.com/YT-Proteus-bot/flint |

---

## 1. 实现思路与关键取舍

### 1.1 一句话

Flint 把「描述需求 → 生成多文件 React 工程 → 浏览器内编译预览 → 继续修改」做成闭环：用户输入一句话，智能体返回一个完整的、类似 Vite 的多文件 React 工程（`index.html`、`package.json`、`src/main.jsx`、`src/App.jsx`、`src/components/*.jsx`、`src/styles.css` 等），前端用 esbuild-wasm 在浏览器内直接打包，渲染成可交互、可刷新持久化的应用；不满意就继续对话迭代，每个版本都可回溯、可下载 zip、可生成只读分享链接。

### 1.2 用户主流程

1. **初始化**：首页输入框 + 示例模板（待办清单 / 记账本 / 投票工具 / 番茄钟）。
2. **生成**：提交后进入工作台——左侧对话流，右侧实时预览；生成/编译期间显示分阶段状态。
3. **使用**：预览区支持桌面 / 平板 / 手机三档宽度、重新载入；生成的 React 应用是真实可用的（例如待办清单能添加、勾选、筛选、删除，刷新后数据仍在）。
4. **查看工程**：预览顶部显示「多文件 React · N 文件」，工具栏文件按钮打开工程文件抽屉，可逐个查看 `src/App.jsx`、`src/components/*.jsx` 等源码；下载按钮导出完整 React 工程 zip。
5. **迭代**：对话里继续输入修改指令；服务端把当前完整工程文件 JSON + 指令交给模型，要求做最小必要修改并返回更新后的完整工程；生成新版本。
6. **回溯**：版本历史列出每次指令与时间，一键恢复到任意一版。
7. **分享**：`/share/:slug` 只读页面，同样在浏览器内编译并渲染 React 工程。

### 1.3 架构

```
浏览器（Landing / ChatPanel / PreviewPane / 文件抽屉 / 版本抽屉）
   │  fetch /api/*
Next.js Route Handlers（Node runtime）
   ├─ /api/generate ──► src/lib/llm.ts ──► OpenAI 兼容 /chat/completions
   │                         │ 提示词要求返回多文件 React JSON；校验 files / entry / 完整性；失败重试
   │                         └ 无可用 Key 时返回内置多文件 React 演示工程
   ├─ /api/projects/* ──► src/lib/store.ts ──► 本地 JSON 文件 / Postgres（Neon）
   └─ /share/[slug]   ──► 服务端输出当前快照 → 客户端编译

浏览器内编译链路：
Snapshot(kind=react, files, entry) → usePreview → compileReactProject
  → esbuild-wasm 虚拟文件系统（相对导入、CSS 提取、JSX/TSX）
  → react / react-dom 解析为自托管 React 18 UMD（public/vendor）
  → 输出 IIFE JS + CSS，拼装 iframe srcDoc → 实时交互预览
```

**一次生成的链路**：取当前快照 → 调模型（system 提示词约束输出 `{title, summary, kind:"react", entry, files:[{path, content}]}`）→ 解析与校验（文件数组、入口文件、每个文件非空）→ **成功后才落库**（消息 + 新快照 `kind:"react"` + `files` + `entry`）→ 返回完整项目 → 前端 `usePreview` 在浏览器里编译并渲染；编译失败会展示「文件:行:列 + 原因」。

**数据模型**：`Project { id, title, messages[], snapshots[], currentSnapshotId, shareSlug }`；`Snapshot { id, kind: "html" | "react", html, files[], entry, label, createdAt }`。历史遗留快照可以是单文件 HTML（`kind` 缺省视为 `html`），新生成统一是 `react` 多文件工程。

### 1.4 关键取舍

| 决策点 | 选择 | 放弃了什么 | 理由 |
|---|---|---|---|
| 生成物形态 | **多文件 React 工程**：`index.html`、`package.json`、`src/main.jsx`、`src/App.jsx`、`src/components/*.jsx`、`src/styles.css` | 只生成单文件 HTML（保留为历史兼容） | 更接近真实全栈交付物：有工程结构、有组件拆分、有构建入口；复用当前 React 生态与产物下载能力。 |
| 编译位置 | **浏览器内 esbuild-wasm + 自托管 React 18 UMD** | 服务端 `vite build` / 每用户起容器；或 CDN 运行时 | Vercel 无状态环境下无需安装依赖、无需容器即可立刻预览；`public/esbuild.wasm` 与 `public/vendor/*.js` 随仓库部署，无外部 CDN。代价：只支持 React 内置运行时，不支持任意第三方 npm 包。 |
| 依赖限制 | 生成工程只允许 `react`、`react-dom`、`react-dom/client`、`react/jsx-runtime` 与工程内相对导入 | 任意 npm 包（路由、图标库、动画库等） | 浏览器内无需 `npm install` 就能可靠打包；图标用内联 SVG/emoji、样式用普通 CSS。`package.json` 仍作为工程内容生成并随 zip 导出，便于后续在本地 `vite` 中继续开发。 |
| 迭代方式 | 把**当前完整工程 JSON**交给模型，要求返回完整的新 `files` 数组 | diff / 只返回改动文件 | 避免合并冲突，服务端可以整包校验后落库；每次快照天然可回滚。代价是上下文更大，已将输出上限默认放宽到 8192 tokens。 |
| 生成协议 | **非流式 + 严格 JSON 校验 + 解析失败重试一次**；`response_format: json_object`、`max_tokens` 在 400 时自动降级参数组合 | SSE 流式输出 | 先保证「生成 → 校验 → 落库 → 编译 → 渲染」闭环正确稳定；阶段动效缓解等待。流式列为下一步 P0。 |
| 存储 | **双后端**：未配置 `DATABASE_URL` 用本地 JSON 文件（原子写 + 串行队列）；线上 Vercel 用 Neon Postgres（自动建表） | 只支持本地文件或只支持某个云 | 本地零依赖；Vercel 无状态环境下持久化；存储细节收在 `store.ts` / `db.ts`。 |
| 预览编译错误处理 | 浏览器展示可读错误（`file:line:column + 原因`），用户可让对话继续修复 | 静默失败 / 只有白屏 | 让生成失败可诊断、可迭代；提示词也明确要求语法正确、导入导出一致。 |
| 模型配置入口 | **网页内「模型设置」** 保存到服务端（线上为 `flint_settings` 表），优先于环境变量 | 只能改 `.env` 后重启 | 评审/运营都能自助接入；Key 只在服务端使用、接口仅返回掩码；也支持环境变量。 |
| 无有效 Key 兜底 | **演示模式**：内置多文件 React 工程（待办清单、2048，各 8 个文件、可直接交互） | 没有 Key 就不可用 | 全链路（多文件编译、交互、持久化、文件抽屉、分享）随时可验证；界面明示「演示模式」。配置有效模型 Key 即切换真实 AI 生成。 |

### 1.5 提示词与稳定性设计

- **提示词**：system 提示词明确规定输出 JSON 结构、必需文件列表、技术约束（只 import React / 相对路径、禁止第三方包、禁止 CDN/外链图片、必须可编译）、质量要求（精致视觉、真实交互、localStorage 示例数据、完整需求如 2048 的完整玩法）、迭代时保留未要求改动的功能并返回完整 files。
- **解析**：剥离代码围栏 → JSON.parse → 兼容 `files` 数组（路径规范化、拒绝 `..`、去重）→ 入口文件校验（缺省自动找 `main.*` 或第一个 jsx 文件）→ 仍兼容返回单文件 HTML 的模型作为降级。
- **重试**：解析/校验失败带原因重试一次；OpenAI 兼容网关不认 `json_object` 或 `max_tokens` 时在 400 上逐级降级重试。
- **错误提示**：鉴权失败、限流/额度、超时、网络不可达分别给出中文提示；鉴权失败时的提示引导用户在「模型设置」更新有效 Key。
- **失败不落库**：模型输出通过校验后才写入项目与快照。
- **成功才编译**：浏览器编译失败不会崩溃页面，错误展示在预览区，不影响已有版本。

---

## 2. 当前完成程度

### 已完成（均有测试或截图验证）

- [x] **多文件 React 工程生成**：实时模型输出 `{title, summary, kind:"react", entry, files[]}`，至少包含 `index.html`、`package.json`、`src/main.jsx`、`src/App.jsx`、`src/components/*.jsx`、`src/styles.css`
- [x] **浏览器内编译预览**：esbuild-wasm 虚拟文件系统 + React 18 UMD 运行时 shim + CSS 提取；支持 .jsx/.tsx/相对导入；编译错误可读展示
- [x] **多文件工程查看与下载**：文件抽屉显示 8 个文件并可查看源码；下载 React 工程 `.zip`
- [x] **演示模式多文件工程**：无可用 Key 时内置「待办清单」「2048」两个 8 文件 React 工程（界面标注演示模式）
- [x] **对话式迭代**：携带当前完整工程 JSON，返回新快照；旧版本完整保留
- [x] **改名 / 标题同步**：提交改名指令时，项目标题、`index.html` 的 `<title>` 与界面主标题 `<h1>` 同步更新（真实模型路径由提示词约束更新；演示模式下内置规则同样处理）
- [x] **版本历史与一键回滚**
- [x] **服务端持久化**：项目、消息、快照、版本、分享标识；本地 JSON 文件 / 线上 Neon Postgres 双后端（`DATABASE_URL` 自动切换）
- [x] **只读分享链接**：`/share/:slug` 服务端输出快照，客户端编译渲染（React 与旧 HTML 均可）
- [x] **网页内模型设置**：API Key / Base URL / Model，服务商快捷预设，保存即生效；接口仅返回掩码；线上存入数据库
- [x] **Vercel + Neon 上线**：https://flint-plum.vercel.app ；GitHub `main` 推送自动生产部署
- [x] **响应式布局、README、说明文档**
- [x] **自动化测试**：API 冒烟 + 真实 Chrome 端到端（`scripts/e2e-react.mjs`）

### 验证记录

| 验证 | 命令 / 方式 | 结果 |
|---|---|---|
| 生产构建 | `pnpm build` | 通过（Next.js 15.5.31，类型检查通过） |
| API 冒烟 | `node scripts/smoke.mjs <url>`（演示模式） | 通过：三种请求均生成 8 文件 React 工程、入口与子组件齐全、迭代/回滚/分享/400/404/删除全部正确 |
| 浏览器 E2E | `node scripts/e2e-react.mjs <url>`（Chrome） | 通过：生成 → esbuild-wasm 编译 → iframe 新增待办并刷新持久化 → 文件抽屉 8 文件且能看 App.jsx → 2048 可玩 → 分享页编译渲染 → 迭代 v2 |
| 改名指令 | API 冒烟 + 浏览器 E2E：提交「把标题改成「旅行清单」」 | 通过：项目标题、预览顶部标题、`index.html` `<title>`、界面 `<h1>` 全部同步更新；演示模式与真实模型路径均覆盖 |
| live 模式（mock 模型） | 本地 mock `/chat/completions` 返回多文件 React JSON | 通过：解码 6 文件 React 工程、`max_tokens=8192`、`json_object`、鉴权头正确；迭代请求携带当前完整工程 JSON |
| Postgres 存储 | 本地临时 PostgreSQL 18 集群 + 冒烟/设置读写 | 通过：自动建表，项目生成/列表/详情/回滚/分享/删除与设置读写均命中数据库 |
| 线上部署 | Vercel + Neon + Git 自动部署 | 通过：首页 200、数据库持久化、分享、删除后 404；推送 `main` 后 Vercel 自动构建成功 |
| 线上多文件 React（2026-12-21） | Chrome 访问生产域名（演示模式） | 通过：待办与 2048 均返回 8 文件 React 工程，esbuild-wasm 编译渲染、iframe 交互正常；`/esbuild.wasm` 与 `/vendor/*.js` 静态资产均 200；`docs/screenshots/prod-react.png` |
| 视觉 | `docs/screenshots/` | `react-workbench.png`（多文件 React 工作台）、`react-files.png`（工程文件抽屉）等 |

### 未做 / 已知限制（如实列出）

- 未做注册登录、多租户与权限——题目说明「无需注册功能」，公开部署下任何拿到链接的人都能访问；
- 生成的 React 工程仅支持 React 内置运行时与相对导入，**不支持第三方 npm 包**；`package.json` 作为工程文件展示/下载，不在浏览器预览阶段安装依赖；
- 浏览器首次编译需加载约 14MB 的 `esbuild.wasm`（本地/生产静态资源，首屏之后有缓存）；
- 生成仍是非流式，较长工程师生成通常 20–60 秒；`maxDuration = 120`，慢模型可能等待；
- 如果配置的模型 API Key 失效/欠费，生成会返回「模型接口鉴权失败」并在聊天区报错——在页面「模型设置」更新有效 Key 即可（无需改动代码）；未配置有效 Key 时使用演示模式内置多文件工程；
- 预览 iframe 为支持 `localStorage` 采用同源沙箱，生产环境建议迁移到独立子域；
- 迭代把「当前完整 files JSON」作为上下文，不包含更早历史快照；工程越大 token 消耗越高，后续可做摘要/裁剪。

---

## 3. 如果继续投入时间

| 优先级 | 事项 | 为什么 |
|---|---|---|
| **P0** | 流式生成（SSE 增量显示）+ 生成中的骨架预览 | 改善长工程 20–60 秒的等待体验 |
| **P0** | 编译错误自动回环修复：把 esbuild 的 `file:line:column` 自动作为下一轮 user 消息让模型修复 | 让浏览器内编译失败从「需要用户手动再发一句话」变成自动修复闭环 |
| **P0** | 模型 Key 健康检查与多供应商回退 | 当前线上曾出现 Key 失效导致鉴权失败；增加启动/设置时的连通性探测、多 Key/多 baseURL 回退，避免单点失效 |
| **P1** | 预览独立子域 + CSP | 解决生成代码与主站同源的安全边界 |
| **P1** | 支持常用第三方依赖的白名单打包（图标/动画等本地化） | 提升生成应用表现力，同时保留无需 npm install 的编译优势 |
| **P1** | 工程源码编辑、版本 diff、重新生成 | 补齐「工程级」协作体验 |
| **P2** | 服务端构建 worker（真正 vite build，支持任意 npm 依赖与多框架 Vue/Svelte） | 突破浏览器内 esbuild-wasm 的能力上限 |
| **P2** | 生成应用的数据层 SDK（平台统一 KV/DB） | 让生成应用的数据可跨设备、可导出 |
| **P2** | 多模型路由 / 成本统计 / 对话压缩 | 规模化运营能力 |

优先级判断依据：先堵「评审 3 分钟体验里会掉链子的地方」（生成等待、编译失败、模型可用性），再补工程级产品完整度，最后突破能力上限。

---

## 4. 演示脚本（约 3 分钟）

1. 打开首页，点示例「待办清单」→ 点「生成应用」→ 右侧显示「多文件 React · 8 文件」，esbuild-wasm 在浏览器内编译完成后出现可交互的「今日清单」；
2. 点文件按钮打开工程文件抽屉，展示 `index.html`、`package.json`、`src/main.jsx`、`src/App.jsx`、`src/components/TodoItem.jsx`、`src/components/FilterBar.jsx`、`src/components/Stats.jsx`、`src/styles.css` 并查看 `src/App.jsx` 源码；下载按钮可导出 `.zip`；
3. 在预览里新增待办、勾选完成 → 刷新页面 → 数据还在（生成应用的 `localStorage`）；
4. 左侧输入修改指令 → 生成新的完整工程快照 → 版本数变为 2，预览重新编译；
5. 打开版本历史恢复到 v1；
6. 输入「做一个 2048 小游戏」→ 得到完整可玩的多文件 React 2048（方向按钮/键盘、分数、最高分、重开、胜负判断）；
7. 生成分享链接 → 新开 `/share/:slug` 只读页，浏览器内编译渲染同一应用。
