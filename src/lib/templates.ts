import type { GenerateOutput, ProjectFile, Snapshot } from "./types";

/**
 * 演示模式：没有可用模型 Key 时返回内置的多文件 React 工程，
 * 让「生成 → 多文件编译 → 交互预览 → 迭代 → 持久化」整条链路依然可验证。
 * 配置有效的模型后走 llm.ts 的真实生成。
 */

interface DemoProject {
  title: string;
  entry: string;
  files: ProjectFile[];
}

const TODO_FILES: ProjectFile[] = [
  {
    path: "index.html",
    content: `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>今日清单</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,
  },
  {
    path: "package.json",
    content: `{
  "name": "flint-react-todo-demo",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "vite": "^5.4.0"
  }
}
`,
  },
  {
    path: "src/main.jsx",
    content: `import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")).render(<App />);
`,
  },
  {
    path: "src/App.jsx",
    content: `import React, { useEffect, useMemo, useState } from "react";
import FilterBar from "./components/FilterBar";
import Stats from "./components/Stats";
import TodoItem from "./components/TodoItem";

const STORAGE_KEY = "flint.react.todo.v1";

const SEED = [
  { id: "seed-1", text: "列出今天最重要的三件事", done: false },
  { id: "seed-2", text: "拆解一个想法，交给 Flint 生成多文件 React 工程", done: true },
  { id: "seed-3", text: "把完成的事项打勾", done: false },
];

function loadTodos() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(raw)) return raw;
  } catch (e) {
    /* 忽略损坏的本地数据 */
  }
  return SEED;
}

export default function App() {
  const [todos, setTodos] = useState(loadTodos);
  const [filter, setFilter] = useState("all");
  const [text, setText] = useState("");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  }, [todos]);

  const shown = useMemo(() => {
    if (filter === "active") return todos.filter((t) => !t.done);
    if (filter === "done") return todos.filter((t) => t.done);
    return todos;
  }, [todos, filter]);

  const doneCount = todos.filter((t) => t.done).length;

  function addTodo(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setTodos((prev) => [
      { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: value, done: false },
      ...prev,
    ]);
    setText("");
  }

  function toggle(id) {
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  }

  function remove(id) {
    setTodos((prev) => prev.filter((t) => t.id !== id));
  }

  function clearDone() {
    setTodos((prev) => prev.filter((t) => !t.done));
  }

  return (
    <div className="page">
      <main className="app">
        <p className="eyebrow">FLINT · REACT DEMO</p>
        <h1>今日清单</h1>
        <p className="subtitle">
          {new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "long" })}
        </p>

        <Stats total={todos.length} done={doneCount} />

        <form className="add-form" onSubmit={addTodo}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="添加一件事，按回车确认"
            maxLength={80}
            aria-label="新待办"
          />
          <button type="submit">添加</button>
        </form>

        <FilterBar value={filter} onChange={setFilter} />

        <ul className="todo-list">
          {shown.length === 0 ? (
            <li className="empty">
              {filter === "done" ? "还没有完成的事项" : filter === "active" ? "没有待办，享受当下" : "清单是空的，添加第一件事吧"}
            </li>
          ) : (
            shown.map((todo) => (
              <TodoItem key={todo.id} todo={todo} onToggle={toggle} onRemove={remove} />
            ))
          )}
        </ul>

        <footer className="footer">
          <span>还有 {todos.length - doneCount} 项待完成</span>
          <button type="button" onClick={clearDone} disabled={doneCount === 0}>
            清除已完成
          </button>
        </footer>
      </main>
    </div>
  );
}
`,
  },
  {
    path: "src/components/TodoItem.jsx",
    content: `import React from "react";

export default function TodoItem({ todo, onToggle, onRemove }) {
  return (
    <li className={"todo-item" + (todo.done ? " is-done" : "")}>
      <button
        type="button"
        className="check"
        onClick={() => onToggle(todo.id)}
        aria-label={todo.done ? "标记为未完成" : "标记为完成"}
      >
        {todo.done ? (
          <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 6.5 5 9l5-6" />
          </svg>
        ) : null}
      </button>
      <span className="todo-text">{todo.text}</span>
      <button type="button" className="remove" onClick={() => onRemove(todo.id)} aria-label="删除">
        ✕
      </button>
    </li>
  );
}
`,
  },
  {
    path: "src/components/FilterBar.jsx",
    content: `import React from "react";

const FILTERS = [
  { key: "all", label: "全部" },
  { key: "active", label: "待完成" },
  { key: "done", label: "已完成" },
];

export default function FilterBar({ value, onChange }) {
  return (
    <div className="filters">
      {FILTERS.map((item) => (
        <button
          key={item.key}
          type="button"
          className={value === item.key ? "on" : ""}
          onClick={() => onChange(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
`,
  },
  {
    path: "src/components/Stats.jsx",
    content: `import React from "react";

export default function Stats({ total, done }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="stats">
      <div className="progress">
        <span style={{ width: percent + "%" }} />
      </div>
      <span className="progress-text">
        {done} / {total}
      </span>
    </div>
  );
}
`,
  },
  {
    path: "src/styles.css",
    content: `:root {
  --accent: #e8552d;
  --bg: #f7f6f2;
  --surface: #ffffff;
  --ink: #17181c;
  --muted: #8a8f98;
  --line: #eae7e0;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--ink);
}

button,
input {
  font-family: inherit;
}

.page {
  min-height: 100vh;
  display: flex;
  justify-content: center;
  padding: 56px 20px;
}

.app {
  width: 100%;
  max-width: 560px;
}

.eyebrow {
  font-size: 12px;
  letter-spacing: 0.14em;
  color: var(--accent);
  font-weight: 700;
  margin: 0 0 10px;
}

h1 {
  font-size: 34px;
  letter-spacing: -0.02em;
  margin: 0 0 8px;
}

.subtitle {
  color: var(--muted);
  font-size: 14px;
  margin: 0 0 22px;
}

.stats {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.progress {
  flex: 1;
  height: 6px;
  border-radius: 99px;
  background: var(--line);
  overflow: hidden;
}

.progress span {
  display: block;
  height: 100%;
  background: var(--accent);
  border-radius: 99px;
  transition: width 0.3s ease;
}

.progress-text {
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.add-form {
  display: flex;
  gap: 10px;
  padding: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px 18px 0 0;
  border-bottom: none;
}

.add-form input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  font-size: 15px;
  background: transparent;
  padding: 8px 6px;
}

.add-form button {
  border: none;
  background: var(--accent);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  padding: 10px 18px;
  border-radius: 10px;
  cursor: pointer;
}

.filters {
  display: flex;
  gap: 4px;
  padding: 10px 14px 4px;
  background: var(--surface);
  border-left: 1px solid var(--line);
  border-right: 1px solid var(--line);
}

.filters button {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
  padding: 6px 12px;
  border-radius: 999px;
  cursor: pointer;
}

.filters button.on {
  background: #f1efe9;
  color: var(--ink);
  font-weight: 600;
}

.todo-list {
  list-style: none;
  margin: 0;
  padding: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 0 0 18px 18px;
  box-shadow: 0 18px 40px -28px rgba(23, 24, 28, 0.25);
}

.todo-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 10px;
  border-radius: 12px;
}

.todo-item:hover {
  background: #faf9f6;
}

.check {
  width: 22px;
  height: 22px;
  flex: none;
  border-radius: 50%;
  border: 1.5px solid #cfd2d8;
  background: transparent;
  color: transparent;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.is-done .check {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}

.todo-text {
  flex: 1;
  font-size: 15px;
  word-break: break-word;
}

.is-done .todo-text {
  color: #b0b4bc;
  text-decoration: line-through;
}

.remove {
  border: none;
  background: transparent;
  color: #c0c3ca;
  cursor: pointer;
  font-size: 14px;
  padding: 4px 6px;
}

.remove:hover {
  color: var(--accent);
}

.empty {
  text-align: center;
  color: var(--muted);
  font-size: 14px;
  padding: 36px 0 40px;
}

.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 6px;
  color: var(--muted);
  font-size: 12px;
}

.footer button {
  border: none;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
  font-size: 12px;
}

.footer button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

@media (max-width: 520px) {
  .page {
    padding: 32px 14px;
  }

  h1 {
    font-size: 28px;
  }
}
`,
  },
];

const GAME_2048_FILES: ProjectFile[] = [
  {
    path: "index.html",
    content: `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>2048</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`,
  },
  {
    path: "package.json",
    content: `{
  "name": "flint-react-2048-demo",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "vite": "^5.4.0"
  }
}
`,
  },
  {
    path: "src/main.jsx",
    content: `import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")).render(<App />);
`,
  },
  {
    path: "src/App.jsx",
    content: `import React, { useCallback, useEffect, useRef, useState } from "react";
import Board from "./components/Board";
import Header from "./components/Header";
import { addRandomTile, canMove, hasWon, move, newGame } from "./lib/game";

const BEST_KEY = "flint.react.2048.best";

function loadBest() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch (e) {
    return 0;
  }
}

export default function App() {
  const [board, setBoard] = useState(newGame);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(loadBest);
  const [status, setStatus] = useState("playing");
  const [keepPlaying, setKeepPlaying] = useState(false);
  const boardRef = useRef(board);
  boardRef.current = board;

  useEffect(() => {
    try {
      localStorage.setItem(BEST_KEY, String(best));
    } catch (e) {
      /* 忽略存储异常 */
    }
  }, [best]);

  const doMove = useCallback(
    (direction) => {
      if (status === "over" || (status === "won" && !keepPlaying)) return;
      const result = move(boardRef.current, direction);
      if (!result.moved) return;
      const next = addRandomTile(result.board);
      setBoard(next);
      boardRef.current = next;
      if (result.gained > 0) {
        setScore((prev) => {
          const nextScore = prev + result.gained;
          setBest((prevBest) => (nextScore > prevBest ? nextScore : prevBest));
          return nextScore;
        });
      }
      if (!keepPlaying && hasWon(next)) setStatus("won");
      else if (!canMove(next)) setStatus("over");
    },
    [status, keepPlaying]
  );

  useEffect(() => {
    function onKeyDown(event) {
      const map = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
        w: "up",
        s: "down",
        a: "left",
        d: "right",
      };
      const direction = map[event.key];
      if (!direction) return;
      event.preventDefault();
      doMove(direction);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [doMove]);

  function restart() {
    setBoard(newGame());
    setScore(0);
    setStatus("playing");
    setKeepPlaying(false);
  }

  return (
    <div className="page">
      <main className="app">
        <Header score={score} best={best} onRestart={restart} />
        <Board board={board} />
        <div className="controls">
          <button type="button" onClick={() => doMove("up")} aria-label="向上">↑</button>
          <button type="button" onClick={() => doMove("left")} aria-label="向左">←</button>
          <button type="button" onClick={() => doMove("down")} aria-label="向下">↓</button>
          <button type="button" onClick={() => doMove("right")} aria-label="向右">→</button>
        </div>
        <p className="hint">使用方向键或 WASD 移动方块，相同数字相遇时合并，目标是拼出 2048。</p>
        {status === "won" && !keepPlaying && (
          <div className="overlay">
            <div className="overlay-card">
              <h2>你赢了 🎉</h2>
              <p>已经拼出 2048，还可以继续挑战更高分。</p>
              <div className="overlay-actions">
                <button type="button" onClick={() => setKeepPlaying(true)}>继续挑战</button>
                <button type="button" className="ghost" onClick={restart}>重新开始</button>
              </div>
            </div>
          </div>
        )}
        {status === "over" && (
          <div className="overlay">
            <div className="overlay-card">
              <h2>游戏结束</h2>
              <p>本局得分 {score}，再来一局吧。</p>
              <div className="overlay-actions">
                <button type="button" onClick={restart}>重新开始</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
`,
  },
  {
    path: "src/lib/game.js",
    content: `export const SIZE = 4;

export function createEmptyBoard() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

export function addRandomTile(board) {
  const empty = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (board[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return board;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const next = board.map((row) => row.slice());
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

export function newGame() {
  let board = createEmptyBoard();
  board = addRandomTile(board);
  board = addRandomTile(board);
  return board;
}

function transpose(board) {
  return board[0].map((_, c) => board.map((row) => row[c]));
}

function reverseRows(board) {
  return board.map((row) => row.slice().reverse());
}

function slideLine(line) {
  const numbers = line.filter((n) => n !== 0);
  const result = [];
  let gained = 0;
  for (let i = 0; i < numbers.length; i += 1) {
    if (numbers[i] === numbers[i + 1]) {
      const merged = numbers[i] * 2;
      result.push(merged);
      gained += merged;
      i += 1;
    } else {
      result.push(numbers[i]);
    }
  }
  while (result.length < SIZE) result.push(0);
  return { line: result, gained };
}

export function move(board, direction) {
  const reversed = direction === "right" || direction === "down";
  const transposed = direction === "up" || direction === "down";
  let rows = board.map((row) => row.slice());
  if (transposed) rows = transpose(rows);
  if (reversed) rows = reverseRows(rows);

  let gained = 0;
  let moved = false;
  rows = rows.map((row) => {
    const result = slideLine(row);
    gained += result.gained;
    if (result.line.some((value, index) => value !== row[index])) moved = true;
    return result.line;
  });

  if (reversed) rows = reverseRows(rows);
  if (transposed) rows = transpose(rows);
  return { board: rows, gained, moved };
}

export function canMove(board) {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (board[r][c] === 0) return true;
      if (c + 1 < SIZE && board[r][c] === board[r][c + 1]) return true;
      if (r + 1 < SIZE && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

export function hasWon(board) {
  return board.some((row) => row.some((value) => value >= 2048));
}
`,
  },
  {
    path: "src/components/Board.jsx",
    content: `import React from "react";

export default function Board({ board }) {
  return (
    <div className="board" role="grid" aria-label="2048 棋盘">
      {board.map((row, r) =>
        row.map((value, c) => (
          <div key={r + "-" + c} className={"cell tile-" + (value || "empty")}>
            {value > 0 ? value : ""}
          </div>
        ))
      )}
    </div>
  );
}
`,
  },
  {
    path: "src/components/Header.jsx",
    content: `import React from "react";

export default function Header({ score, best, onRestart }) {
  return (
    <header className="header">
      <div>
        <p className="eyebrow">FLINT · REACT DEMO</p>
        <h1>2048</h1>
      </div>
      <div className="scores">
        <div className="score-box">
          <span>得分</span>
          <strong>{score}</strong>
        </div>
        <div className="score-box">
          <span>最高分</span>
          <strong>{best}</strong>
        </div>
      </div>
      <button type="button" className="restart" onClick={onRestart}>
        新游戏
      </button>
    </header>
  );
}
`,
  },
  {
    path: "src/styles.css",
    content: `:root {
  --bg: #faf8ef;
  --ink: #776e65;
  --board: #bbada0;
  --cell: #cdc1b4;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--ink);
}

button {
  font-family: inherit;
}

.page {
  min-height: 100vh;
  display: flex;
  justify-content: center;
  padding: 40px 18px 56px;
}

.app {
  position: relative;
  width: 100%;
  max-width: 460px;
}

.header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
}

.eyebrow {
  margin: 0 0 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.14em;
  color: #b08968;
}

h1 {
  margin: 0;
  font-size: 46px;
  line-height: 1;
  letter-spacing: -0.03em;
}

.scores {
  margin-left: auto;
  display: flex;
  gap: 8px;
}

.score-box {
  min-width: 72px;
  padding: 6px 12px;
  border-radius: 10px;
  background: #bbada0;
  color: #fff;
  text-align: center;
}

.score-box span {
  display: block;
  font-size: 10px;
  opacity: 0.8;
}

.score-box strong {
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}

.restart {
  border: none;
  border-radius: 10px;
  background: #8f7a66;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  padding: 12px 14px;
  cursor: pointer;
}

.restart:hover {
  background: #7c6a58;
}

.board {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  padding: 12px;
  border-radius: 16px;
  background: var(--board);
  aspect-ratio: 1 / 1;
}

.cell {
  display: grid;
  place-items: center;
  border-radius: 10px;
  font-size: clamp(24px, 7vw, 40px);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  transition: background 0.12s ease, transform 0.12s ease;
}

.tile-empty {
  background: var(--cell);
}

.tile-2 { background: #eee4da; color: #776e65; }
.tile-4 { background: #ede0c8; color: #776e65; }
.tile-8 { background: #f2b179; color: #f9f6f2; }
.tile-16 { background: #f59563; color: #f9f6f2; }
.tile-32 { background: #f67c5f; color: #f9f6f2; }
.tile-64 { background: #f65e3b; color: #f9f6f2; }
.tile-128 { background: #edcf72; color: #f9f6f2; font-size: clamp(20px, 6vw, 32px); }
.tile-256 { background: #edcc61; color: #f9f6f2; font-size: clamp(20px, 6vw, 32px); }
.tile-512 { background: #edc850; color: #f9f6f2; font-size: clamp(18px, 5vw, 28px); }
.tile-1024 { background: #edc53f; color: #f9f6f2; font-size: clamp(16px, 4.5vw, 24px); }
.tile-2048 { background: #edc22e; color: #f9f6f2; font-size: clamp(16px, 4.5vw, 24px); box-shadow: 0 0 24px rgba(237, 194, 46, 0.55); }
.tile-4096 { background: #3c3a32; color: #f9f6f2; font-size: clamp(14px, 4vw, 20px); }
.tile-8192 { background: #3c3a32; color: #f9f6f2; font-size: clamp(14px, 4vw, 20px); }

.controls {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 16px;
}

.controls button {
  width: 52px;
  height: 44px;
  border: none;
  border-radius: 12px;
  background: #d6cdc3;
  color: #5a4f45;
  font-size: 20px;
  cursor: pointer;
}

.controls button:hover {
  background: #c9bfb3;
}

.hint {
  margin: 14px 4px 0;
  color: #9c8f82;
  font-size: 12px;
  line-height: 1.65;
  text-align: center;
}

.overlay {
  position: absolute;
  inset: 54px 0 auto;
  display: flex;
  justify-content: center;
}

.overlay-card {
  width: min(320px, 94%);
  padding: 22px 22px 20px;
  border-radius: 16px;
  background: rgba(250, 248, 239, 0.96);
  border: 1px solid #e8e0d3;
  box-shadow: 0 24px 48px -24px rgba(60, 50, 40, 0.45);
  text-align: center;
}

.overlay-card h2 {
  margin: 0 0 8px;
  font-size: 22px;
}

.overlay-card p {
  margin: 0 0 16px;
  font-size: 13px;
  color: #8a7d70;
}

.overlay-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.overlay-actions button {
  border: none;
  border-radius: 10px;
  background: #8f7a66;
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  padding: 10px 16px;
  cursor: pointer;
}

.overlay-actions .ghost {
  background: transparent;
  color: #8a7d70;
  border: 1px solid #d9cfc2;
}
`,
  },
];

const DEMOS: Record<"todo" | "2048", DemoProject> = {
  todo: { title: "今日清单", entry: "src/main.jsx", files: TODO_FILES },
  "2048": { title: "2048", entry: "src/main.jsx", files: GAME_2048_FILES },
};

function pickDemo(prompt: string): DemoProject {
  if (/2048/i.test(prompt)) return DEMOS["2048"];
  return DEMOS.todo;
}

/** 从修改指令里识别「改名 / 改标题」请求，例如：改名为「旅行清单」、把标题改成 2048 极速版 */
function extractRequestedTitle(prompt: string): string | null {
  const patterns = [
    /(?:改名(?:为|成|叫)?|重命名为|名字(?:改为|改成|换成)|标题(?:改为|改成|换成)|名称(?:改为|改成|换成)|应用名(?:改为|改成)|叫做|叫)\s*[:：]?\s*[「『"'“]?([^\n，。,.!?！？「」『』"'”]{1,30})/,
    /rename(?: it)?(?: to)?\s+[「『"'“]?([^\n,.!?「」『』"'”]{1,30})/i,
  ];
  for (const pattern of patterns) {
    const match = prompt.match(pattern);
    if (!match || !match[1]) continue;
    const value = match[1]
      .trim()
      .replace(/[」』"'”]+$/g, "")
      .replace(/(?:吧|呀|哦|谢谢|。)$/u, "")
      .trim();
    if (!value || /^(什么|啥|成|为|一下)$/.test(value)) continue;
    return value.slice(0, 24);
  }
  return null;
}

function deriveCurrentTitle(current: Snapshot): string {
  if ((current.kind ?? "html") === "react" && current.files?.length) {
    const indexFile = current.files.find((f) => f.path === "index.html");
    const titleMatch = indexFile?.content.match(/<title>([^<]{1,60})<\/title>/i);
    if (titleMatch && titleMatch[1].trim()) return titleMatch[1].trim().slice(0, 24);
    for (const file of current.files) {
      const heading = file.content.match(/<h1[^>]*>([^<]{1,40})<\/h1>/);
      if (heading && heading[1].trim()) return heading[1].trim().slice(0, 24);
    }
  } else if (current.html) {
    const match =
      current.html.match(/<title>([^<]{1,60})<\/title>/i) ??
      current.html.match(/<h1[^>]*>([^<]{1,40})<\/h1>/i);
    if (match && match[1].trim()) return match[1].trim().slice(0, 24);
  }
  return "演示应用";
}

function renameTitleInFiles(files: ProjectFile[], nextTitle: string): ProjectFile[] {
  const safeHtml = nextTitle.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeJsx = nextTitle.replace(/[<>{}]/g, "").trim() || "我的应用";
  let headingReplaced = false;

  return files.map((file) => {
    if (file.path === "index.html") {
      return {
        ...file,
        content: file.content.replace(/<title>[^<]*<\/title>/i, "<title>" + safeHtml + "</title>"),
      };
    }
    if (!headingReplaced && /\.(jsx|tsx|js|ts)$/.test(file.path) && /<h1[\s>]/.test(file.content)) {
      const replaced = file.content.replace(/<h1([^>]*)>[\s\S]*?<\/h1>/, "<h1$1>" + safeJsx + "</h1>");
      if (replaced !== file.content) {
        headingReplaced = true;
        return { ...file, content: replaced };
      }
    }
    return file;
  });
}

export function demoGenerate(input: {
  prompt: string;
  current: Snapshot | null;
}): GenerateOutput {
  const { prompt, current } = input;

  if (current) {
    const nextTitle = extractRequestedTitle(prompt);
    if ((current.kind ?? "html") === "react" && current.files?.length) {
      const currentTitle = deriveCurrentTitle(current);
      if (nextTitle) {
        return {
          title: nextTitle,
          summary:
            "演示模式：已将标题改为「" +
            nextTitle +
            "」（已更新页面标题与主标题文案）。配置有效的模型 Key 后可执行任意修改指令。",
          kind: "react",
          files: renameTitleInFiles(current.files, nextTitle),
          entry: current.entry ?? "src/main.jsx",
        };
      }
      return {
        title: currentTitle,
        summary: "演示模式：当前未调用模型，保留已有的多文件 React 工程。配置有效的模型 Key 后可执行任意修改指令。",
        kind: "react",
        files: current.files,
        entry: current.entry ?? "src/main.jsx",
      };
    }
    const currentTitle = deriveCurrentTitle(current);
    if (nextTitle && current.html) {
      const safeHtml = nextTitle.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const html = current.html
        .replace(/<title>[^<]*<\/title>/i, "<title>" + safeHtml + "</title>")
        .replace(/<h1([^>]*)>[\s\S]*?<\/h1>/, "<h1$1>" + safeHtml + "</h1>");
      return {
        title: nextTitle,
        summary: "演示模式：已将标题改为「" + nextTitle + "」。配置有效的模型 Key 后可执行任意修改指令。",
        kind: "html",
        html,
      };
    }
    return {
      title: currentTitle,
      summary: "演示模式：当前未调用模型，保留已有的单文件 HTML 版本。配置有效的模型 Key 后可执行任意修改指令。",
      kind: "html",
      html: current.html ?? "",
    };
  }

  const demo = pickDemo(prompt);
  return {
    title: demo.title,
    summary:
      "演示模式：已生成多文件 React 工程「" +
      demo.title +
      "」（" +
      demo.files.length +
      " 个文件：" +
      demo.files
        .map((f) => f.path)
        .slice(0, 6)
        .join("、") +
      "…）。配置有效的模型 Key 后可生成任意应用。",
    kind: "react",
    files: demo.files,
    entry: demo.entry,
  };
}
