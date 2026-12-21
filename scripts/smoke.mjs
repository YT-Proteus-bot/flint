// 冒烟测试：在不依赖浏览器和模型 Key 的情况下验证整条 API 链路与内置多文件 React 演示工程。
// 用法：node scripts/smoke.mjs [http://127.0.0.1:3000]
import assert from "node:assert/strict";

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

function checkReactProject(snapshot, label) {
  assert.equal(snapshot.kind, "react", `${label}: 应生成多文件 React 工程`);
  assert.ok(Array.isArray(snapshot.files), `${label}: 缺少 files`);
  assert.ok(snapshot.files.length >= 6, `${label}: 文件数太少`);
  const paths = snapshot.files.map((f) => f.path);
  for (const required of ["index.html", "package.json", "src/main.jsx", "src/App.jsx", "src/styles.css"]) {
    assert.ok(paths.includes(required), `${label}: 缺少 ${required}`);
  }
  assert.ok(
    paths.some((p) => /^src\/components\/.+\.jsx$/.test(p)),
    `${label}: 缺少 src/components/*.jsx 子组件`,
  );
  assert.equal(snapshot.entry, "src/main.jsx");
  for (const file of snapshot.files) {
    assert.ok(file.content.trim().length > 0, `${label}: ${file.path} 为空`);
  }
  const all = snapshot.files.map((f) => f.content).join("\n");
  assert.ok(all.includes("localStorage"), `${label}: 未使用 localStorage 持久化`);
  assert.ok(/from ["']react["']/.test(all), `${label}: 未使用 React`);
}

await waitForServer();
console.log("✓ 首页可访问");

const page = await fetch(BASE + "/");
const pageHtml = await page.text();
assert.ok(pageHtml.includes("Flint"), "首页缺少品牌名");

// 1) 演示模式生成的都是多文件 React 工程（待办、2048 各有独立模板）
const cases = [
  ["待办", "做一个极简待办清单，支持添加、勾选完成和按状态筛选", "今日清单"],
  ["2048", "做一个 2048 小游戏", "2048"],
  ["其他需求回退", "帮我做一个记录想法的应用", "今日清单"],
];
for (const [label, prompt, expectedTitle] of cases) {
  const { status, data } = await call("/api/generate", {
    method: "POST",
    body: JSON.stringify({ prompt }),
  });
  assert.equal(status, 200, `${label}: 生成接口返回 ${status} ${JSON.stringify(data)}`);
  const project = data.project;
  created.push(project.id);
  assert.equal(data.mode, "demo");
  assert.equal(project.title, expectedTitle);
  assert.equal(project.snapshots.length, 1);
  assert.equal(project.messages.length, 2);
  assert.equal(project.currentSnapshotId, project.snapshots[0].id);
  checkReactProject(project.snapshots[0], label);
  assert.equal(project.snapshots[0].html, "", "React 快照不需要 html 字段");
}
console.log("✓ 三种请求均生成多文件 React 工程（8 个文件、入口与子组件齐全）");

// 2) 对话迭代：生成新快照，旧快照保持完整（演示模式保留原工程，不破坏文件）
const first = (await call("/api/projects")).data.projects[0];
const firstProject = (await call("/api/projects/" + first.id)).data.project;
const beforeFiles = JSON.stringify(firstProject.snapshots[0].files);
const edit = await call("/api/generate", {
  method: "POST",
  body: JSON.stringify({ projectId: first.id, prompt: "把主色改成蓝色" }),
});
assert.equal(edit.status, 200);
const edited = edit.data.project;
assert.equal(edited.snapshots.length, 2);
assert.equal(edited.snapshots[1].kind, "react");
assert.equal(JSON.stringify(edited.snapshots[1].files), beforeFiles);
assert.equal(JSON.stringify(edited.snapshots[0].files), beforeFiles, "旧快照被意外修改");
assert.equal(edited.currentSnapshotId, edited.snapshots[1].id);
assert.equal(edited.messages.length, 4);
console.log("✓ 对话迭代生成新的 React 快照，旧版本保持完整");

// 3) 版本回溯
const restore = await call(`/api/projects/${first.id}/restore`, {
  method: "POST",
  body: JSON.stringify({ snapshotId: edited.snapshots[0].id }),
});
assert.equal(restore.status, 200);
assert.equal(restore.data.project.currentSnapshotId, edited.snapshots[0].id);
assert.equal(restore.data.project.messages.length, 5);
console.log("✓ 版本回滚生效");

// 4) 分享链接（页面外壳存在，客户端再编译 React 工程）
const share = await call(`/api/projects/${first.id}/share`, { method: "POST" });
assert.equal(share.status, 200);
assert.ok(share.data.shareSlug && share.data.shareSlug.length >= 8);
const sharedPage = await fetch(`${BASE}/share/${share.data.shareSlug}`);
const sharedHtml = await sharedPage.text();
assert.equal(sharedPage.status, 200);
assert.ok(sharedHtml.includes("Flint"), "分享页缺少品牌标识");
console.log("✓ 分享页可访问：/share/" + share.data.shareSlug);

// 4.5) 改名指令：项目标题、index.html <title> 与界面 <h1> 同步更新
const rename = await call("/api/generate", {
  method: "POST",
  body: JSON.stringify({ projectId: first.id, prompt: "把标题改成「旅行清单」" }),
});
assert.equal(rename.status, 200);
const renamed = rename.data.project;
assert.equal(renamed.title, "旅行清单");
assert.equal(renamed.snapshots.length, 3);
const renamedFiles = renamed.snapshots[2].files;
assert.ok(
  renamedFiles.find((f) => f.path === "index.html").content.includes("<title>旅行清单</title>"),
  "index.html 标题未更新",
);
assert.ok(
  renamedFiles.some((f) => /<h1[^>]*>旅行清单<\/h1>/.test(f.content)),
  "界面主标题未更新",
);
assert.equal(renamed.messages.length, 7);
console.log("✓ 改名指令同步更新项目标题、index.html <title> 与界面 <h1>");

// 5) 参数校验
const empty = await call("/api/generate", { method: "POST", body: JSON.stringify({ prompt: "  " }) });
assert.equal(empty.status, 400);
const missing = await call("/api/projects/does-not-exist");
assert.equal(missing.status, 404);
console.log("✓ 参数校验与 404 行为正确");

// 6) 列表与删除
const list = await call("/api/projects");
assert.equal(list.status, 200);
assert.ok(list.data.projects.length >= 3);
for (const id of created) {
  const del = await call("/api/projects/" + id, { method: "DELETE" });
  assert.equal(del.status, 200);
  const gone = await call("/api/projects/" + id);
  assert.equal(gone.status, 404);
}
console.log("✓ 列表与删除（含 404）正确，已清理测试数据");

console.log("\n全部冒烟测试通过");
