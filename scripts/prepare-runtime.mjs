// 把浏览器端编译多文件 React 工程所需的运行时复制到 public/。
// esbuild-wasm 负责在浏览器里打包 JSX/TSX；React 18 UMD 提供全局 React/ReactDOM。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const copies = [
  ["node_modules/esbuild-wasm/esbuild.wasm", "public/esbuild.wasm"],
  ["node_modules/react18/umd/react.production.min.js", "public/vendor/react.production.min.js"],
  ["node_modules/react-dom18/umd/react-dom.production.min.js", "public/vendor/react-dom.production.min.js"],
];

for (const [from, to] of copies) {
  const src = path.join(root, from);
  const dst = path.join(root, to);
  if (!fs.existsSync(src)) {
    console.warn("[prepare-runtime] missing:", from);
    continue;
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  console.log("[prepare-runtime] prepared", to, fs.statSync(dst).size);
}
