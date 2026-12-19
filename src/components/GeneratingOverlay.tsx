"use client";

import { useEffect, useState } from "react";
import { SparkIcon } from "./icons";

const STEPS = [
  "正在理解你的想法…",
  "正在构思页面结构…",
  "正在编写界面与交互…",
  "正在检查细节…",
  "马上就好…",
];

export default function GeneratingOverlay() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setIndex((i) => Math.min(i + 1, STEPS.length - 1));
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="gen-overlay">
      <div className="gen-card">
        <span className="gen-spark">
          <SparkIcon width={26} height={26} />
        </span>
        <strong>正在生成你的应用</strong>
        <p>{STEPS[index]}</p>
        <small>通常需要 15–40 秒，请稍候</small>
      </div>
    </div>
  );
}
