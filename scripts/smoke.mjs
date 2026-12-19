// 冒烟测试：在不依赖浏览器和模型 Key 的情况下验证整条 API 链路与内置模板。
// 用法：node scripts/smoke.mjs [http://127.0.0.1:3000]
import assert from "node:assert/strict";
import vm from "node:vm";

const BASE = process.argv[2] || process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const created = [];

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE + "/");
      if (res.ok) return;
    } catch {
      // 服务器还没起来
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("服务器不可达：" + BASE);
}

async function call(path, init) {
  const headers = { ...(init?.body ? { "Content-Type": "application/json" } : {}) };
  const res = await fetch(BASE + path, { ...init, headers });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // 非 JSON 响应
  }
  return { status: res.status, data };
}

function checkHtml(html, label) {
  assert.ok(html.startsWith("<!DOCTYPE html>"), `${label}: 缺少 doctype`);
  assert.ok(html.includes("<script>"), `${label}: 缺少脚本`);
  assert.ok(html.includes("localStorage"), `${label}: 未使用 localStorage 持久化`);
  const script = html.slice(html.indexOf("<script>") + 8, html.indexOf("</script>"));
  new vm.Script(script); // 语法错误会在这里抛出
}

await waitForServer();
console.log("✓ 首页可访问");

const page = await fetch(BASE + "/");
const pageHtml = await page.text();
assert.ok(pageHtml.includes("Flint"), "首页缺少品牌名");

// 1) 五种内置模板都能生成、可解析、脚本语法正确
const cases = [
  ["待办清单", "做一个极简待办清单，支持添加、勾选完成和按状态筛选"],
  ["账本", "做一个个人记账本，记录每笔收支并统计结余"],
  ["投票", "做一个团队投票小工具，实时显示票数占比"],
  ["番茄钟", "做一个番茄钟，25 分钟专注加休息"],
  ["随便做点东西", "帮我做一个能记录想法的东西"],
];
for (const [label, prompt] of cases) {
  const { status, data } = await call("/api/generate", {
    method: "POST",
    body: JSON.stringify({ prompt }),
  });
  assert.equal(status, 200, `${label}: 生成接口返回 ${status} ${JSON.stringify(data)}`);
  const project = data.project;
  created.push(project.id);
  assert.equal(data.mode, "demo");
  assert.equal(project.snapshots.length, 1);
  assert.equal(project.messages.length, 2);
  assert.equal(project.currentSnapshotId, project.snapshots[0].id);
  checkHtml(project.snapshots[0].html, label);
}
console.log("✓ 五种模板生成成功，脚本语法校验通过");

// 2) 对话迭代：改主色 → 生成新快照，旧快照仍在
const first = (await call("/api/projects")).data.projects[0];
const firstProject = (await call("/api/projects/" + first.id)).data.project;
const beforeHtml = firstProject.snapshots[0].html;
const edit = await call("/api/generate", {
  method: "POST",
  body: JSON.stringify({ projectId: first.id, prompt: "把主色改成蓝色" }),
});
assert.equal(edit.status, 200);
const edited = edit.data.project;
assert.equal(edited.snapshots.length, 2);
assert.ok(edited.snapshots[1].html.includes("--accent: #2563eb;"), "颜色修改未生效");
assert.equal(edited.snapshots[0].html, beforeHtml, "旧快照被意外修改");
assert.equal(edited.currentSnapshotId, edited.snapshots[1].id);
assert.equal(edited.messages.length, 4);
console.log("✓ 对话迭代生成新快照，旧版本保持完整");

// 3) 版本回溯
const restore = await call(`/api/projects/${first.id}/restore`, {
  method: "POST",
  body: JSON.stringify({ snapshotId: edited.snapshots[0].id }),
});
assert.equal(restore.status, 200);
assert.equal(restore.data.project.currentSnapshotId, edited.snapshots[0].id);
assert.equal(restore.data.project.messages.length, 5);
console.log("✓ 版本回滚生效");

// 4) 分享链接
const share = await call(`/api/projects/${first.id}/share`, { method: "POST" });
assert.equal(share.status, 200);
assert.ok(share.data.shareSlug && share.data.shareSlug.length >= 8);
const sharedPage = await fetch(`${BASE}/share/${share.data.shareSlug}`);
const sharedHtml = await sharedPage.text();
assert.equal(sharedPage.status, 200);
assert.ok(sharedHtml.includes("Flint"), "分享页缺少品牌标识");
console.log("✓ 分享页可访问：/share/" + share.data.shareSlug);

// 5) 参数校验
const empty = await call("/api/generate", { method: "POST", body: JSON.stringify({ prompt: "  " }) });
assert.equal(empty.status, 400);
const missing = await call("/api/projects/does-not-exist");
assert.equal(missing.status, 404);
console.log("✓ 参数校验与 404 行为正确");

// 6) 列表与删除
const list = await call("/api/projects");
assert.equal(list.status, 200);
assert.ok(list.data.projects.length >= 5);
for (const id of created) {
  const del = await call("/api/projects/" + id, { method: "DELETE" });
  assert.equal(del.status, 200);
  const gone = await call("/api/projects/" + id);
  assert.equal(gone.status, 404);
}
console.log("✓ 列表与删除（含 404）正确，已清理测试数据");

console.log("\n全部冒烟测试通过");
