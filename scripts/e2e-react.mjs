// 多文件 React 工程端到端测试（演示模式即可运行，不需要模型 Key）。
// 验证：生成多文件 React 工程 → 浏览器内 esbuild 编译 → iframe 交互 → 文件查看 → 分享 → 迭代。
// 用法：node scripts/e2e-react.mjs [http://127.0.0.1:3000]
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const CHROME =
  process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const SHOTS = path.resolve("docs/screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const consoleErrors = [];
page.on("pageerror", (err) => consoleErrors.push("pageerror: " + err.message));
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push("console: " + msg.text());
});

let todoId = null;
let gameId = null;

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.locator(".prompt-card textarea").fill("做一个待办清单，支持添加、完成、筛选和删除");
  await page.getByRole("button", { name: /生成应用/ }).click();
  await page.locator(".preview-title", { hasText: "今日清单" }).waitFor({ timeout: 15000 });
  todoId = new URL(page.url()).searchParams.get("p");
  assert.ok(todoId, "生成后 URL 未写入项目 id");

  const frame = page.frameLocator(".preview-frame");
  await frame.locator("h1", { hasText: "今日清单" }).waitFor({ timeout: 30000 });
  console.log("✓ 生成多文件 React 工程并在浏览器内编译渲染");

  await page.locator(".kind-tag", { hasText: "多文件 React · 8 文件" }).waitFor();
  assert.equal(await page.locator(".preview-tools .file-tool").count(), 1);
  console.log("✓ 预览标注多文件 React 工程，文件数为 8");

  await frame.locator('input[aria-label="新待办"]').fill("多文件 React 测试待办");
  await frame.locator('input[aria-label="新待办"]').press("Enter");
  await frame.locator(".todo-text", { hasText: "多文件 React 测试待办" }).waitFor();
  await frame.locator(".progress-text", { hasText: "1 / 4" }).waitFor();

  await page.reload({ waitUntil: "networkidle" });
  const frameAfterReload = page.frameLocator(".preview-frame");
  await frameAfterReload.locator("h1", { hasText: "今日清单" }).waitFor({ timeout: 30000 });
  await frameAfterReload.locator(".todo-text", { hasText: "多文件 React 测试待办" }).waitFor();
  console.log("✓ React 应用真实可交互，刷新后 localStorage 数据仍在");

  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, "react-workbench.png") });

  await page.locator(".file-tool").click();
  await page.locator(".files-drawer").waitFor();
  assert.equal(await page.locator(".file-tab").count(), 8);
  await page.locator(".file-tab", { hasText: "src/App.jsx" }).click();
  await page.locator(".code-view", { hasText: "export default function App" }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, "react-files.png") });
  await page.locator('[aria-label="关闭工程文件"]').click();
  console.log("✓ 工程文件抽屉展示 8 个文件与 App.jsx 源码");

  // 2048 演示工程
  await page.getByRole("button", { name: "新建应用" }).click();
  await page.locator(".prompt-card textarea").fill("做一个 2048 小游戏");
  await page.getByRole("button", { name: /生成应用/ }).click();
  await page.locator(".preview-title", { hasText: "2048" }).waitFor({ timeout: 15000 });
  gameId = new URL(page.url()).searchParams.get("p");
  const gameFrame = page.frameLocator(".preview-frame");
  await gameFrame.locator("h1", { hasText: "2048" }).waitFor({ timeout: 30000 });
  assert.equal(await gameFrame.locator(".board .cell").count(), 16);
  const before = (await gameFrame.locator(".board .cell").allTextContents()).join(",");
  for (const idx of [0, 1, 2, 3, 0, 2]) {
    await gameFrame.locator(".controls button").nth(idx).click();
    await page.waitForTimeout(80);
  }
  const after = (await gameFrame.locator(".board .cell").allTextContents()).join(",");
  assert.notEqual(before, after, "点击方向按钮后 2048 棋盘应发生变化");
  console.log("✓ 2048 多文件 React 工程可玩，方向按钮可移动棋盘");

  // 分享页（服务端输出快照，客户端编译后渲染）
  const shareRes = await fetch(BASE + "/api/projects/" + gameId + "/share", { method: "POST" });
  const shareData = await shareRes.json();
  assert.ok(shareData.shareSlug, "分享标识生成失败");
  await page.goto(BASE + "/share/" + shareData.shareSlug, { waitUntil: "networkidle" });
  const shareFrame = page.frameLocator(".share-frame");
  await shareFrame.locator("h1", { hasText: "2048" }).waitFor({ timeout: 30000 });
  assert.equal(await shareFrame.locator(".board .cell").count(), 16);
  console.log("✓ 分享页也能编译并渲染多文件 React 工程");

  // 迭代：React 快照再次生成，应产生新版本并继续可预览
  await page.goto(BASE + "/?p=" + todoId, { waitUntil: "networkidle" });
  const iterFrame = page.frameLocator(".preview-frame");
  await iterFrame.locator("h1", { hasText: "今日清单" }).waitFor({ timeout: 30000 });
  const composer = page.locator(".composer-box textarea");
  await composer.fill("把主色改成蓝色");
  await composer.press("Enter");
  await page.locator(".pill", { hasText: "2 个版本" }).waitFor({ timeout: 15000 });
  await page.locator(".preview-foot", { hasText: "v2 / 2" }).waitFor({ timeout: 15000 });
  await iterFrame.locator("h1", { hasText: "今日清单" }).waitFor({ timeout: 30000 });
  console.log("✓ React 快照迭代生成 v2 并正常编译预览");

  // 改名指令：项目标题、预览标题、应用内主标题同步变化
  await composer.fill("把标题改成「旅行清单」");
  await composer.press("Enter");
  await page.locator(".preview-title", { hasText: "旅行清单" }).waitFor({ timeout: 15000 });
  await page.locator(".pill", { hasText: "3 个版本" }).waitFor({ timeout: 15000 });
  await page.locator(".preview-foot", { hasText: "v3 / 3" }).waitFor({ timeout: 15000 });
  await iterFrame.locator("h1", { hasText: "旅行清单" }).waitFor({ timeout: 30000 });
  console.log("✓ 改名指令更新项目标题与预览主标题");

  const unexpected = consoleErrors.filter((e) => !/favicon|Failed to load resource/.test(e));
  assert.equal(unexpected.length, 0, "页面控制台错误：\n" + unexpected.join("\n"));
  console.log("\n多文件 React 端到端测试全部通过");
} finally {
  for (const id of [todoId, gameId]) {
    if (id) await fetch(BASE + "/api/projects/" + id, { method: "DELETE" }).catch(() => {});
  }
  await browser.close();
}
