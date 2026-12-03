---
name: legado-source-skill
description: >
  为开源阅读「阅读T」（LegadoT）编写与调试书源、定时任务、发现容器和 HTTP 在线朗读引擎。
  书源分 JS 书源与规则书源（JSON），支持网页采集与 APK 逆向写源；
  连接阅读T MCP 时可直接读取实时规范并完成真机闭环调试。
  触发词：书源、JS书源、JS源、漫画源、听书源、写源、调试书源、逆向 App、APK、
  发现容器、定时任务、自动任务、在线朗读、朗读引擎、HTTP TTS、legado MCP。
user-invokable: true
argument-hint: "[站点URL / APK / 定时任务 / TTS接口 / 发现容器 / 描述]"
---

# LegadoT 规则编写与 MCP 联调

> 本技能面向开源阅读分支「阅读T（LegadoT）」。书源、发现容器、定时任务和 HTTP 在线朗读引擎是四类独立产物，先按产物类型分流再动手；编写新书源默认优先采用 **JS 书源**。

## 核心原则

1. **实事求是** — 依据真实响应、抓包或逆向结果写源；禁止无依据猜测签名/盐。解决不了就反馈用户，不擅自改目标。
2. **API 优先** — Web：优先 Network 真实接口。App：优先可复现的 HTTP 协议。页面选择器/UI 仅作兜底，并验证鉴权与反爬。
3. **MCP 优先取权威与闭环** — 连接阅读T MCP 时，优先读取 `legado://help/<name>` 获取当前 App 权威规范，并用 MCP 工具真机闭环验证（书源/发现容器/定时任务/HTTP TTS）；无 MCP 时回退本地 `references/` 与交付导入。
4. **先本地静态过门** — 所有产物在推入 MCP 或交付用户前，先用完整样本验证流向并跑通 `scripts/` 静态校验脚本。

## 硬规则

- 先确认产物类型：定时任务不写成书源，HTTP 在线朗读引擎不写成听书源，发现容器管理不代替书源正文规则。
- 书源采集轨（Phase 1–4）同时只以一条轨为主；Web + 端内加密混合时须声明主轨。
- 禁止无依据猜签名、盐或密钥（App 轨硬规则见 [[references/workflow-app.md]]）。

## 书源格式选择

* **新建书源**：默认 **JS 书源**（单个 `.js` 脚本文件，内置 `config` 对象与阶段函数）；仅当用户明确要求原版 Legado 兼容或提供了 JSON 规则模板时用 **规则书源**（JSON）。
* **调试已有源**：沿用原格式，不擅自转换；遇到多步签名/复杂翻页/动态 API 时再建议切换 JS 书源。
* JS 书源为阅读T 专用格式（非原版通用），离线交付时提醒用户在阅读T 中导入。

|          | JS 书源（推荐，阅读T）                                    | 规则书源（JSON）                             |
| -------- | --------------------------------------------------------- | -------------------------------------------- |
| 形态     | 单个 `.js` 文件，`config` + `search`/`getChapters`/`getContent` 函数 | 规则字段 DSL（CSS/XPath/JsonPath + 内嵌 JS） |
| 适合     | 默认；强加密/多步拼装/复杂翻页/App 协议                   | 需与原版 legado 生态互通                     |
| 解析手段 | `org.jsoup.Jsoup.parse` / `JSON.parse` / 正则             | 规则选择器 + `java.getString` 等             |
| 发现页   | 支持（`exploreUrl` + `explore` 成对）                     | 支持（`exploreUrl` + `ruleExplore`）         |
| 契约参考 | `legado://help/jsSourceHelp` / [[references/js-source-format.md]] | `legado://help/ruleHelp` / [[references/fields.md]] |

采集轨（Phase 1–4）与源格式无关；Phase 5/6 按格式分叉。

## 速查（按场景跳转）

### MCP 联调与实时文档

| 场景 | 怎么做 | 详细看 |
| --- | --- | --- |
| 连接了阅读T MCP（29 个工具 + 帮助资源） | 优先读 `legado://help/*` 并走闭环工具 | [[references/mcp-workflow.md]] |
| 发现页容器管理 / 批量建卡 | 确认书源已启用发现后调用 `*_explore_container*` | [[references/mcp-workflow.md]] §2.2 |

### 产物

| 场景                          | 怎么做                | 详细看                      |
| ----------------------------- | --------------------- | --------------------------- |
| 定时执行 JS / 更新目录 / 通知 | 产出定时任务 JSON（MCP 可直接 `save_auto_task`/`run_auto_task`） | [[references/auto-task.md]] |
| HTTP 接口合成语音 / 配置音色  | 产出 HttpTTS JSON（MCP 可直接 `save_tts`/`test_tts`） | [[references/http-tts.md]]  |

### 采集轨

| 场景                     | 怎么做      | 详细看                          |
| ------------------------ | ----------- | ------------------------------- |
| 网页站采集 Phase 1–4     | 打开 Web 轨 | [[references/workflow-web.md]]  |
| App/APK 采集 Phase 1A–4A | 打开 App 轨 | [[references/workflow-app.md]]  |

### 规则与语法

| 场景                       | 怎么做              | 详细看                                        |
| -------------------------- | ------------------- | --------------------------------------------- |
| 查字段名、规则对象、翻页字段 | —                   | [[references/fields.md]]                      |
| HTML 解析                  | JSoup               | [[references/rule-syntax.md]] §JSoup          |
| JSON 解析                  | JsonPath            | [[references/rule-syntax.md]] §JsonPath       |
| 规则内 JS                  | `@js:` / `<js>`     | [[references/rule-syntax.md]] §JavaScript     |
| 正文清理                   | replaceRegex `##`   | [[references/rule-syntax.md]] §replaceRegex   |
| 搜索 POST 后 302           | searchUrl JS        | [[references/js-api.md]] §重定向搜索          |
| 列表跨兄弟节点             | JS bookList + `$.xxx` | [[references/rule-syntax.md]] §bookList       |
| API id 拼 URL              | 拼好 bookUrl        | [[references/rule-syntax.md]] §JsonPath       |

### API 与登录

| 场景                        | 怎么做       | 详细看                                             |
| --------------------------- | ------------ | -------------------------------------------------- |
| 阅读 JS API                 | —            | [[references/js-api.md]]                           |
| JS 书源契约 / Phase 4 迁移  | —            | [[references/js-source-format.md]]                 |
| Java 字符串 replace 歧义    | `String(...)` | [[references/js-source-format.md]] §运行环境       |
| 登录 UI / 登录态 / 多步认证 | —            | [[references/login.md]]                            |
| CF/挑战/403/认证态联动      | —            | [[references/anti-bot.md]]                         |

### 排障与实测

| 场景                      | 怎么做     | 详细看                              |
| ------------------------- | ---------- | ----------------------------------- |
| 搜索空/字段空/死循环/乱码 | —          | [[references/debugging.md]]         |
| 站点骨架                  | —          | [[references/site-templates.md]]    |
| App 内 MCP 全工具闭环     | 29 工具闭环 | [[references/mcp-workflow.md]]      |

## 工作流

阶段制 + 验证门。中间产物统一放 `tmp/<source-id>/`（`source-id` 由书源名或域名清理为安全短名）；简单任务可少存文件，交付前删除敏感数据。

### Phase 0: 路径分流（必做）

| 条件                                      | 打开                            | 起点                                            |
| ----------------------------------------- | ------------------------------- | ----------------------------------------------- |
| 发现页容器卡片配置 / 批量建卡             | [[references/mcp-workflow.md]] §2.2 | 检查书源已入库且启用发现 → 原子操作发现容器     |
| 定时任务 / Cron / 自动更新目录 / 定时通知 | [[references/auto-task.md]]     | 定时任务工作流；产出 `AutoTaskRule` JSON        |
| 在线朗读 / HTTP TTS / 朗读接口 / 音色候选 | [[references/http-tts.md]]      | HTTP 在线朗读引擎工作流；产出 `HttpTTS` JSON    |
| 站点 URL / 网页规则 / CF 等               | [[references/workflow-web.md]]  | Web Phase 1；有完整 HTML/JSON 契约可从 Phase 3  |
| APK / 包名 / mt-apk·ida / App 接口        | [[references/workflow-app.md]]  | App Phase 1A                                    |
| 修已有源、仅报错                          | 不强制开 workflow               | MCP 可用先读 `get_source` → Phase 6/7；缺样本再回采集轨 |
| Web + 端内加密混合                        | 先 web 拿接口，签名卡住再开 app | 同一 `notes.md`；**须声明主轨**                 |

### 快速路径

- 仅站点 URL → `workflow-web` Phase 1
- 仅 APK / 逆向 App → `workflow-app` Phase 1A
- 已有完整响应+契约 → 对应轨 Phase 3/4（App 轨为 3A/4A）后合流
- 用户指定 JS 书源或规则书源 → 遵守，不重做格式选择
- 样本可写但未真实请求 → 可实现，交付时标注「未联调」

### 合流契约（进入 Phase 5 前）

`tmp/<source-id>/` 须齐备，缺项 → 回对应 workflow，不写源：

1. **`notes.md`** — 各环节 输入→请求→输出；URL/方法/头/鉴权/翻页/签名（算法+样例）
2. **响应样本** — search / detail / catalog / content（扩展名按实际：`.html`/`.json`）
3. **验证证据** — `verify.js`（或等价）全 PASS；仅样本时在 notes 标注「未联调」
4. **格式意向** — JS 书源（默认）或规则书源（JSON）

App 轨在四项之上另有签名字段记录要求，见 [[references/workflow-app.md]] §出口。

---

### Phase 5: 写源

**目标：** 只消费合流契约中的数据流与验证结果写源（连接 MCP 时先确认 `legado://help/jsSourceHelp` 或 `legado://help/ruleHelp`）。

**反爬（Web 轨）：** 按采集轨记录的 Level 查 [[references/anti-bot.md]]（L0=UA、L1=Referer/CookieJar、L2=webView、L3=人工/`startBrowserAwait`）。禁止把未验证 Level 当事实。

**App 轨：** 将 verify 中的签名与请求逻辑迁入 JS 书源（`java.ajax` / `java.md5Encode` 等），见 [[references/js-source-format.md]] 与 [[references/js-api.md]]。

**JS 书源（默认）：** [[references/js-source-format.md]] — `config` → `search` → `getChapters` → `getContent`（`getBookInfo` 按需）。`fetch`→`java.ajax`、`cheerio`→`org.jsoup`，勿照搬 Node 异步模型。

**规则书源（JSON）：** [[references/fields.md]] + [[references/rule-syntax.md]] + [[references/js-api.md]]：基础字段 → 搜索 → 详情 → 目录 → 正文 → 发现（可选）。

---

### Phase 6: 本地静态校验

在 skill 根目录执行（脚本仅依赖 Node 内置模块；若从其他工作区调用，写 skill 绝对路径）：

```bash
node scripts/validate-booksource.js <booksource.json>
node scripts/validate-jssource.js <source.js>
node scripts/validate-autotask.js <task.json>
node scripts/validate-http-tts.js <http-tts.json>
```

- **规则书源**：必填字段（含文件源差异）、`@js:`/`<js>` 与 `vm.Script`、字段名、括号配对与浏览器 API 误用。
- **JS 书源**：整文件语法、Rhino 边界、`java.*` 与 `Packages.*` 区分、Java 包装字符串误用、`config`、必备与配对函数、`jsLib`。
- **定时任务 / HttpTTS**：字段类型、Cron 5 字段、音色候选与 `speakVoice` 绑定、`script`/`jsLib`/`loginCheckJs` 语法与 Rhino 边界。

通过 → MCP 可用则进入 Phase 7；否则交付产物由用户导入 App 实测，并清理 `tmp/<source-id>/`。

交付前核对：
- `bookUrl` 绝对地址；章节 `title`/`url` 齐备
- 正文非空、无挑战页；分页可停止（末页返回空）
- 图床 Referer 正确；`bookSourceType`/`type` 契约正确

---

### Phase 7: App 内闭环实测（LegadoT MCP 可用时）

按产物类型选择对应 MCP 闭环，完整参数与 29 工具详表见 [[references/mcp-workflow.md]]：

* **书源闭环**：（可选 `eval_js` 探针）→ `save_source` → `debug_source`（关键词 / 绝对 URL / `::URL` / `++URL` / `--URL`）→ 必要时 `set_http_log_recording(true)`（保持开启）→ `get_http_logs` / `get_http_log` / `get_app_logs` → `check_source` / `list_sources`。
* **发现容器闭环**：书源入库并启用发现后，`list_explore_containers` → `add_explore_container` / `add_explore_containers`（1～50 项原子批处理）/ `update_explore_container`。
* **定时任务闭环**：`validate-autotask.js` 通过 → `save_auto_task` → `run_auto_task` 验证返回动作与摘要 → 必要时看 `get_http_logs` / `get_app_logs`。
* **HTTP 在线朗读闭环**：`validate-http-tts.js` 通过 → `save_tts` → `test_tts` 实测音频字节数与耗时 → 必要时看 `get_http_logs`。

**验证门：** 对应 MCP 实测链路通过且列表状态确认正常 → 清理 `tmp/<source-id>/` 并交付（成品源与有效定时任务/TTS 勿误删；清理临时测试项用 `delete_sources` / `delete_auto_tasks` / `delete_tts` / `delete_explore_container`）。
