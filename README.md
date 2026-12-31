# Spada Code

> AI 结对编程工作台 — 多角色代理 · 补丁预览与一键应用 · 工作区文件树 · 一键 Git 提交 · 任意模型接口

[![License: MIT](https://img.shields.io/badge/License-MIT-4da3ff.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node-%3E%3D18-3c873a.svg)](https://nodejs.org)
[![Dependencies](https://img.shields.io/badge/dependencies-0-blue.svg)](#快速开始)

![Spada Code 预览](screenshots/preview-code.png)

Spada Code 是一个完全开源的编程助手工作台：左侧文件树与 Git 变更、中间编辑器与操作日志、右侧多角色 AI 代理。没有构建链、没有 npm 依赖，`node server.js` 启动后指向项目自带的 `workspace/` 示例仓库即可开始。模型接口地址、密钥、模型名与参数在界面内配置，可接任意 OpenAI / Anthropic 兼容服务。

## 融合了哪些项目的优点

| 来源 | 借鉴的优点 | 在 Spada Code 中的落地 |
| --- | --- | --- |
| Cline | 代理式编程：读工作区、生成完整补丁、由人确认后落盘 | 对话回复自动提取代码块为补丁卡片，显示目标文件与行数，「应用补丁」一键写入工作区 |
| Roo Code | 多角色分工（架构 / 编码 / 审查 / 测试 / 文档） | 5 个角色预设各自的系统提示词，随时切换，回复标注角色 |
| Aider | 改完即提交，git 提交信息自动沉淀 | 左侧「源代码管理」列出变更文件、填写提交说明后一键 `git add -A && git commit` |
| Continue | 模型配置灵活 | 接口地址、协议、密钥、模型、temperature / top_p / max_tokens、系统提示词全部可改，支持拉取模型列表 |
| 同类工具的不足 | 绑定特定模型厂商、上下文不透明 | 当前文件以 `@路径` 芯片显式展示并随请求附带；无接口时使用内置演示工作区，界面全功能可操作 |

## 功能

- **工作区文件树**：读取 `workspace/` 目录（深度 5 层），点击打开文件，多标签页
- **编辑器**：行号、光标行列、Tab 缩进、`Ctrl/⌘+S` 保存、失焦自动保存、未保存状态提示
- **AI 代理**：`架构师 / 编码 / 审查 / 测试 / 文档` 五种角色；流式回复；附加上下文开关
- **补丁应用**：从模型回复或演示回复中提取完整文件代码块，预览后一键写入（经 `/api/fs/write` 原子写）
- **Git 面板**：`git status` 变更列表、提交说明输入、`git commit`、首次使用可一键 `git init`
- **操作日志终端**：记录补丁应用、保存、提交等所有动作
- **演示模式**：未配置模型或直接打开静态页面时，内置 `tiny-calc` 示例工作区与演示回复，功能可完整体验

## 快速开始

```bash
git clone https://github.com/spadaapi/spada-code.git
cd spada-code
node server.js          # 或 npm start
# 打开 http://127.0.0.1:8783
```

要求 Node.js ≥ 18 与系统可用的 `git`（用于源代码管理面板，可不用）。无任何 npm 依赖。工作区默认是项目内的 `workspace/`（一个带测试的 Python 小项目），可直接在其上试用。

### 后端接口（零依赖 Node）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/workspace` | 工作区信息 |
| GET | `/api/fs/tree` | 递归文件树（忽略 `.git` / `node_modules` 等） |
| GET | `/api/fs/read?path=` | 读取文件（限制在工作区内，≤ 2MB） |
| POST | `/api/fs/write` | 原子写入 `{ path, content }` |
| GET | `/api/git/status` | 当前分支与变更文件 |
| POST | `/api/git/init` | 初始化仓库 |
| POST | `/api/git/commit` | `git add -A` 并提交 `{ message }` |

## 接入外部模型接口

点击右上角 **接口与模型**：

| 配置项 | 说明 | 示例 |
| --- | --- | --- |
| 接口地址 Base URL | 模型服务根地址，可带 `/v1`；只填域名会自动补 `/v1` | `https://spadaapi.com/v1`、`https://api.openai.com/v1`、`https://api.anthropic.com` |
| 协议格式 | OpenAI 兼容（`/chat/completions`）或 Anthropic 兼容（`/messages`） | — |
| API Key | 你的密钥，只保存在本机浏览器 | `sk-…` |
| 模型名称 | 手填或「拉取模型列表」 | `claude-sonnet-4-5`、`gpt-4o-mini`、`deepseek-coder` |
| temperature | 编码建议默认较低（0.3） | `0.3` |
| top_p | 0.1–1 核采样 | `1.0` |
| 最大输出 tokens | 完整文件补丁需要足够上限 | `4096` |
| 系统提示词 | 追加到角色设定之后 | `回答使用中文，代码注释保持精简` |

也支持 `.env` 默认值（复制 `.env.example` 为 `.env`，密钥不入库）：

```ini
PORT=8783
DEFAULT_BASE_URL=https://spadaapi.com/v1
DEFAULT_API_KEY=
DEFAULT_MODEL=claude-sonnet-4-5
DEFAULT_API_STYLE=openai
```

## 目录结构

```
spada-code/
├── server.js              # 零依赖静态服务 + /api/chat /api/models 代理
├── api/routes.js          # 工作区文件读写 + git 操作
├── workspace/             # 示例工作区（tiny-calc）
│   ├── src/calculator.py
│   ├── src/utils.py
│   └── tests/test_calculator.py
├── public/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── assets/
├── screenshots/
└── package.json
```

## 开源协议

[MIT](LICENSE) © 2026 spadaapi。项目中的 spadaapi 标志仅用于标识项目来源。
