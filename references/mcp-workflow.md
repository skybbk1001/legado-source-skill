# MCP 闭环联调与实时规范（LegadoT MCP）

> 由主文（[[../SKILL.md]]）Phase 0 / Phase 7 路由到本文件。适用于已连接阅读T 内置 Streamable HTTP MCP 服务（`/mcp`，29 个工具 + 只读帮助资源）的场景；未连接 MCP 时，按各产物文档交付文件并由用户在 App 内导入调试。

## 1. 权威规范获取（MCP Resource 优先）

当 `legado://help/<name>` 资源可读时，**以 App 实时返回为准**，本地 `references/` 作为采集 SOP、反爬/排障实战清单与离线兜底：

| Resource URI | 对应内容 | 使用时机 |
|---|---|---|
| `legado://help/jsSourceHelp` | JS 书源 `config`、必备函数、返回值、登录 UI、段评、语法边界 | 编写或修改 JS 书源前必读 |
| `legado://help/jsHelp` | `java.*`、`source`、`cookie`、`cache`、`CryptoJS` 扩展 API 详表 | 查阅具体方法签名与加密工具 |
| `legado://help/ruleHelp` | CSS / XPath / JSONPath / 正则 / 规则内 JS 总览 | 编写或排查规则书源（JSON） |
| `legado://help/debugHelp` | 调试入口前缀与源码位（JS 源返回缓冲 `10`/`20`/`30`/`40`） | 使用 `debug_source` 排障前确认阶段前缀 |
| `legado://help/autoTaskHelp` | 定时任务 Cron 语法、`script` 环境与 `refreshToc` / `notify` 协议 | 编写或调试定时任务前必读 |
| `legado://help/httpTTSHelp` | 在线朗读引擎字段、`speakText` / `speakSpeed` / `speakVoice` 与音色 | 编写或测试 HttpTTS 前必读 |
| `legado://help/mcpHelp` | MCP 29 个工具参数细节与调用示例 | 需要核对参数结构时 |

## 2. 四大 MCP 实战闭环（29 个工具）

### 2.1 书源、调试与运行环境（14 个）

工具：`list_sources`、`get_source`、`save_source`、`delete_sources`、`debug_source`、`check_source`、`eval_js`、`get_http_logs`、`get_http_log`、`set_http_log_recording`、`get_app_logs`、`get_cookies`、`set_cookie`、`clear_cookies`。

**标准闭环：**

1. **前置探针（可选）**：复杂加解密、Jsoup 解析或 Java 字符串边界不确定时，先调 `eval_js` 在真实 Rhino 环境验证表达式，再写完整脚本。
2. **静态过门 → 推送入库**：先在本地跑完 `validate-jssource.js` / `validate-booksource.js`，再调 `save_source`（JS 书源直接传 `.js` 脚本原文，App 侧自动提取元数据并校验）。
3. **分阶段调试**：调用 `debug_source`，`key` 遵循调试入口约定：
   * 关键词（如 `"斗罗大陆"`）：搜索 → 详情 → 目录 → 正文全链路；
   * `::URL`（如 `"热门::https://..."`）：发现分类；
   * `http(s)://...`：从详情页开始；
   * `++URL`：从目录页开始；
   * `--URL`：直接测正文页。
4. **抓实发请求与端内日志**：调试异常时先开启 `set_http_log_recording(true)`（联调期间保持开启），重跑后用 `get_http_logs` → `get_http_log(id)` 检查真实请求头与响应体（注意单条响应正文截断至 `4096` 字符）；同步查看 `get_app_logs` 获取管线外 `java.log(...)` 输出。
5. **Cookie 管理与收尾**：需要清理或注入会话 Cookie 时用 `get_cookies` / `set_cookie` / `clear_cookies`；最终可用 `check_source` 做校验并以 `list_sources` 确认入库。成品测试源勿误删，清理临时测试源用 `delete_sources`。

### 2.2 发现页容器（5 个）

工具：`list_explore_containers`、`add_explore_container`、`add_explore_containers`、`update_explore_container`、`delete_explore_container`。

**关键约束：**

* **前置条件**：目标书源必须已导入 App、`enabledExplore` 为真且具备有效 `exploreUrl` 分类。
* **参数细节**：
  * `add_explore_container` / `update_explore_container` 的 `container` 为 **JSON 对象字符串**；更新时必须先读取/列出当前配置，再传回包含正整数 `id` 的**完整对象**，漏传字段会回退默认值。
  * 单分类用 `kindTitle` / `kindUrl`；多分类用逗号分隔字符串 `kindTitles` / `kindUrls`（非数组）；`allKinds: true`（当前快照）与 `dynamic: true`（运行时全部分类）互斥且不能与四个分类字段混用；`style` 为 `0` 横滑 / `1` 列表，`listCount` 范围 `1`～`20`。
  * `add_explore_containers` 支持 `containers`（JSON 数组字符串）或 `sourceUrls`（原生字符串数组）二选一，每批 **`1`～`50` 项**，采用**严格原子事务**：任意一项不满足前提即整批回滚报错。

### 2.3 定时任务（5 个）

工具：`list_auto_tasks`、`get_auto_task`、`save_auto_task`、`delete_auto_tasks`、`run_auto_task`。

**标准闭环：**

1. 本地通过 `node scripts/validate-autotask.js <task.json>` 校验 Cron（5 字段、`日`/`周` OR 语义）与 Rhino 脚本语法。
2. 更新已有任务前先用 `get_auto_task(id)` 取回完整 JSON 再修改；调用 `save_auto_task` 写入 App。
3. 调用 `run_auto_task(id)` 在真实环境下立即执行一次，核对返回的动作摘要（`refreshToc` / `notify`）。
4. 若脚本请求异常，配合 `get_http_logs` / `get_app_logs` 排查并修正后重推验证；测试完毕确认 `list_auto_tasks` 状态正常。

### 2.4 HTTP 在线朗读引擎（5 个）

工具：`list_tts`、`get_tts`、`save_tts`、`delete_tts`、`test_tts`。

**标准闭环：**

1. 本地通过 `node scripts/validate-http-tts.js <http-tts.json>` 校验 JSON 字段、音色列表及多音色对 `speakVoice` 的消费。
2. 调用 `save_tts` 写入 App（更新已有引擎建议先 `get_tts(id)`）。
3. 调用 `test_tts` 传入测试文本（应包含中文、标点及需要验证的不同 `speakVoice`），检查返回的音频字节数、MIME 类型与耗时是否符合预期。
4. 非音频报错（如错误 JSON）或状态码异常时，结合 `get_http_logs` 核对 URL 模板与请求头，修正后重推重测。

## 3. 无 MCP 时的离线交付回退

若当前对话未接入阅读T MCP：
* 书源交付 `.js` 或 `.json`（通过 `validate-jssource.js` / `validate-booksource.js`），请用户在 App「书源管理」导入并用「调试」实测；
* 定时任务交付通过 `validate-autotask.js` 的 JSON，请用户在 App「定时任务」导入后点右上角「调试」；
* 在线朗读引擎交付通过 `validate-http-tts.js` 的 JSON，请用户在 App「在线朗读引擎」导入后试听预览；
* 所有未在真机/真实接口上跑通的交付物均须明确标注「未联调 / 仅静态校验」。
