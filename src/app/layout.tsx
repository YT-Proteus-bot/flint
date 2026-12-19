import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Flint — 一句话，敲出你的下一个应用",
  description:
    "Flint 是一个 AI Native 的应用生成工作台：用自然语言描述需求，实时生成可交互的网页应用，并可继续对话迭代、回溯版本。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
