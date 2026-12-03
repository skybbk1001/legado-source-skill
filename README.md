# legado-source-skill

为开源阅读「阅读T」（[LegadoT](https://github.com/skybbk1001/legadoT)）编写与调试规则产物的独立 Agent 技能：覆盖 **JS 书源**、**规则书源（JSON）**、**发现页容器**、**定时任务（Cron + 动作协议）** 与 **HTTP 在线朗读引擎（HttpTTS）**。

设计为与阅读T 内置 MCP 服务协同工作：接入 MCP 时优先读取 `legado://help/*` 实时权威规范并走 29 个真机闭环工具；离线或无 MCP 时依托本技能的采集轨、防坑护栏与零依赖校验脚本交付产物。

## 结构

| 路径 | 内容 |
| --- | --- |
| `SKILL.md` | 入口与主流程：产物分流 → 采集轨 → 合流契约 → 写源 → 静态校验 → MCP 真机闭环 |
| `references/` | 专题参考 13 篇：MCP 闭环手册（`mcp-workflow`）、两条采集工作流（`workflow-web` / `workflow-app`）、两种源格式（`js-source-format` / `fields`）、规则语法、JS API、登录、反爬、排障、骨架、定时任务、HTTP 朗读引擎 |
| `scripts/` | 零依赖 Node 校验器（`java-apis.js`、`rhino-checks.js`、`validate-*.js`）与回归测试套（`test-validators.js`） |
| `evals/` | 技能评估用例（`evals.json`）与合法示例产物（`valid-jssource.js`、`valid-booksource.json`、`valid-autotask.json`、`valid-http-tts.json`） |

## 校验器与自测

在 skill 根目录执行，仅依赖 Node 内置模块：

```bash
node scripts/validate-booksource.js <booksource.json>
node scripts/validate-jssource.js <source.js>
node scripts/validate-autotask.js <task.json>
node scripts/validate-http-tts.js <http-tts.json>

# 运行全部校验器回归测试与文档/链接完整性检查
node scripts/test-validators.js
```

## 文档约定

- **权威规范优先 MCP**：MCP 可用时以 App 返回的 `legado://help/<name>` 为准；`references/` 提供采集工作流、反爬策略、排障经验与离线参考。
- **wikilink 相对当前文件**：`SKILL.md` 内用 `[[references/xxx.md]]`；`references/` 内互相引用用 `[[xxx.md]]`，指向主文用 `[[../SKILL.md]]`。
- **术语**：「主文」= `SKILL.md`；「合流契约」= 进入主文 Phase 5 前 `tmp/<source-id>/` 须齐备的四项产物清单（唯一权威定义在主文，各采集轨只列轨内附加项）；书源统一称 **JS 书源**（简称 **JS 源**）与 **规则书源（JSON）**。
- **引擎行为边界锚定 App 探针**：JS 兼容面、字符串两型等运行时事实标注探针位置（如 `JsTest.javaStringInteropBoundary`、`JsTest.kt#es6CompatBoundary`），引擎升级后按探针重测再更新文档。
- **中间产物**：采集阶段落盘 `tmp/<source-id>/`，交付前删除敏感数据。

## evals

`evals/evals.json` 每条含 `prompt` 与 `expected_output`，覆盖路由分流、格式契约、Rhino 兼容面、登录/Cron/TTS 边界、MCP 闭环与发现容器批处理；`evals/valid-*` 是各校验器应通过的基准样例。新增行为或契约变更时同步补一条 eval 并更新 `scripts/test-validators.js`。

## 许可

GPL-3.0，与主仓库 LegadoT 一致。
