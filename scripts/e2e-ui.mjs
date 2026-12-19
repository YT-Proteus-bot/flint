// 真实浏览器端到端测试（基于系统 Chrome + playwright-core，无需下载浏览器）。
// 用法：node scripts/e2e-ui.mjs [http://127.0.0.1:3000]
// 可用 CHROME_PATH 指定浏览器可执行文件路径。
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
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ["clipboard-read", "clipboard-write"],
});
const page = await context.newPage();
const consoleErrors = [];
page.on("pageerror", (err) => consoleErrors.push("pageerror: " + err.message));
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push("console: " + msg.text());
});

let projectId = null;

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /一句话/ }).waitFor();
  console.log("✓ 首页渲染");

  await page.getByRole("button", { name: /待办清单/ }).click();
  const landingInput = page.locator(".prompt-card textarea");
  assert.ok((await landingInput.inputValue()).includes("待办清单"));
  console.log("✓ 示例模板可一键填入");

  await page.getByRole("button", { name: /生成应用/ }).click();
  await page.locator(".preview-frame").waitFor({ timeout: 15000 });
  await page.locator(".preview-title", { hasText: "今日清单" }).waitFor();
  const frame = page.frameLocator(".preview-frame");
  await frame.locator("h1", { hasText: "今日清单" }).waitFor();
  projectId = new URL(page.url()).searchParams.get("p");
  assert.ok(projectId, "URL 未写入项目 id");
  console.log("✓ 生成应用并实时渲染在预览 iframe 中");

  // iframe 内真实交互 + localStorage 持久化
  await frame.locator("#addInput").fill("端到端测试添加一条");
  await frame.locator("form.add button[type=submit]").click();
  await frame.locator("li.item", { hasText: "端到端测试添加一条" }).waitFor();
  await frame.locator("#progressText", { hasText: "1 / 4" }).waitFor();

  await page.reload({ waitUntil: "networkidle" });
  const frameAfterReload = page.frameLocator(".preview-frame");
  await frameAfterReload.locator("li.item", { hasText: "端到端测试添加一条" }).waitFor();
  console.log("✓ 生成的应用真实可用，刷新后数据仍在（localStorage）");

  // 对话迭代
  const composer = page.locator(".composer-box textarea");
  await composer.fill("把主色改成蓝色");
  await composer.press("Enter");
  await page.locator(".pill", { hasText: "2 个版本" }).waitFor({ timeout: 15000 });
  await page.locator(".preview-foot", { hasText: "v2 / 2" }).waitFor();
  await page.waitForFunction(() => {
    const f = document.querySelector(".preview-frame");
    const d = f && f.contentDocument;
    return (
      d &&
      d.documentElement &&
      getComputedStyle(d.documentElement).getPropertyValue("--accent").trim() === "#2563eb"
    );
  });
  await page.screenshot({ path: path.join(SHOTS, "workbench-blue.png") });
  console.log("✓ 对话迭代生成 v2，主色变蓝");

  // 版本历史 + 回滚
  await page.locator('.tool-btn[title="版本历史"]').click();
  await page.locator(".history-drawer").waitFor();
  assert.equal(await page.locator(".history-item").count(), 2);
  assert.equal(await page.locator(".history-now").count(), 1);
  await page.waitForTimeout(400); // 等抽屉入场动画结束再截图
  await page.screenshot({ path: path.join(SHOTS, "history.png") });
  await page.locator(".history-restore").click();
  await page.locator(".history-drawer").waitFor({ state: "detached" });
  await page.locator(".preview-foot", { hasText: "v1 / 2" }).waitFor();
  await page.waitForFunction(() => {
    const f = document.querySelector(".preview-frame");
    const d = f && f.contentDocument;
    return (
      d &&
      d.documentElement &&
      getComputedStyle(d.documentElement).getPropertyValue("--accent").trim() === "#e8552d"
    );
  });
  assert.equal(await page.locator(".msg.user .bubble").count(), 2, "用户消息应被持久化");
  console.log("✓ 版本历史列出 2 个版本，回滚到 v1 生效");

  // 分享
  await page.locator('.tool-btn[title="生成分享链接"]').click();
  await page.locator(".toast", { hasText: /分享链接/ }).waitFor();
  const current = await (await fetch(BASE + "/api/projects/" + projectId)).json();
  assert.ok(current.project.shareSlug, "未生成 shareSlug");
  const shareRes = await fetch(BASE + "/share/" + current.project.shareSlug);
  assert.equal(shareRes.status, 200);
  console.log("✓ 分享链接生成且 /share/:slug 可访问");

  // 刷新后项目、消息、当前版本仍在
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".msg.user .bubble", { hasText: "把主色改成蓝色" }).waitFor();
  await page.locator(".preview-foot", { hasText: "v1 / 2" }).waitFor();
  console.log("✓ 平台侧持久化：刷新后项目、消息、当前版本均恢复");

  // 删除项目（确认对话框）
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator(".project-item.active").hover();
  await page.locator(".project-item.active .project-del").click();
  await page.locator(".hero h1").waitFor({ timeout: 10000 });
  const gone = await fetch(BASE + "/api/projects/" + projectId);
  assert.equal(gone.status, 404);
  projectId = null;
  console.log("✓ 删除项目并返回首页，数据确实移除");

  const unexpected = consoleErrors.filter(
    (e) => !/favicon|Failed to load resource/.test(e),
  );
  assert.equal(unexpected.length, 0, "页面存在未预期的控制台错误：\n" + unexpected.join("\n"));
  console.log("\nUI 端到端测试全部通过");
} finally {
  if (projectId) {
    await fetch(BASE + "/api/projects/" + projectId, { method: "DELETE" }).catch(() => {});
  }
  await browser.close();
}
