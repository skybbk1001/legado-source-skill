# JS 书源格式规范（阅读T）

> 连接阅读T MCP 时，以实时资源 `legado://help/jsSourceHelp` 为准；本文提供字段速查与 `verify.js` → `mainJs` 迁移映射。

一个 `.js` 文件即一个完整书源：顶层为一个 `config` 配置对象与若干 `function` 声明，声明即生效。
`search` / `getChapters` / `getContent` 必备（缺失在导入/保存时报错），`getBookInfo` 可选；
文件源（`bookSourceType: 3`）必备的是 `search` + `getBookInfo`，目录/正文函数可省略
（详情页直转下载导入，`downloadUrls` 契约见 getBookInfo 覆盖白名单）。
`explore` 与 `config.exploreUrl` 成对（声明分类未实现函数在导入时报错）。
交付物是 `.js` 文件，用户在源管理页"新建JS源"粘贴，或直接导入 `.js` 文件/直链。

引擎侧实现（以 App 代码为准）：`JsSourceConfig`（提取校验）、`JsSourceEngine`（调用）、`JsSourceMarshaller`（返回值落库）。
App 内置模板：`app/src/main/assets/js_source_template.js`（可直接作起手骨架）。
交付源的注释风格与模板一致：函数 JSDoc 每参一行，`@returns` 类型槽内联字段形状，
定界符与形状用空格隔开（如 `{ [{name, bookUrl, author, ...}] }`），契约细节由本文承载。

## 骨架

```js
const config = {
  bookSourceUrl: "https://example.com", // 必填,主键;修改即成为新源
  bookSourceName: "示例JS源", // 必填
  bookSourceType: 0, // 0文本 1音频 2图片 3下载站
  exploreUrl: [
    // 发现分类(可选,数组首选);与 explore 函数成对
    { title: "玄幻", url: "https://example.com/sort/1.html" },
  ],
  lastUpdateTime: 0, // 版本时间戳,写死毫秒数值,发新版时调大;同 URL 重复导入大于库内值才提示"更新"
};

function search(key, page) {
  /* 返回 SearchBook[] */
}
function explore(url, page) {
  /* 可选,与 config.exploreUrl 成对,返回 SearchBook[] */
}
function getBookInfo(book) {
  /* 可选,返回覆盖字段对象 */
}
function getChapters(book) {
  /* 返回 Chapter[] */
}
function getContent(chapter, book) {
  /* 返回正文字符串 */
}
```

## config 配置

键名与 BookSource 实体字段逐字对应（GSON 直转）。常用可选键：
`header`（JSON 字符串）、`loginUrl`（登录页地址，WebView 登录）、`loginUi`（表单登录，
RowUi 数组 `[{name, type, action?}]`，与顶层 `login` 函数成对；动态 UI 使用
`loginUi(state)` + `loginAction(action, state, form)`，详细协议见 [[login.md]]；
每项须非空 `name`，空数组视同未声明；`loginCheckJs` 对 JS 源无消费）、
`concurrentRate`、`enabledCookieJar`、
`bookSourceGroup`、`bookSourceComment`、`variableComment`。

- `enabled`/`customOrder` 等用户态字段由应用维护，脚本值不生效。
- `mainJs` 与六个 `rule*` 字段在提取时剥除。
- `exploreUrl`（发现分类）与 `explore` 函数成对：声明分类即须实现函数（导入时校验）；
  都不写则无发现入口，校验时发现检查自动跳过。**首选数组形态**——每项
  `{title, url}`，省略 `url` 的项渲染为分区标题，可带 `style` 网格样式（同声明式，
  见 [[fields.md]] §发现）；每项须有非空 `title`（导入时校验），空数组等价于未声明。
  提取时数组序列化为 JSON 字符串落库，消费侧与声明式同构。也接受字符串形态
  （文本行 `名称::url`，换行或 `&&` 分隔，或 JSON 数组文本）。分类的 `url`
  **原样传入** `explore(url, page)`，翻页由 `page` 参数表达（`{{page}}`/`<1,2,3>`/
  URL 选项是 AnalyzeUrl 管道语法，仅声明式源生效）。

## 函数契约

| 函数                                                        | 入参                                                                                | 返回                                                         |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `search(key, page)`                                         | 搜索词；页码从 1 起                                                                 | `SearchBook[]`                                               |
| `explore(url, page)`                                        | 分类地址（`exploreUrl` 条目的 url 段，原样传入）；页码从 1 起                       | `SearchBook[]`，契约同 search                                |
| `getBookInfo(book)`                                         | 书籍对象（已含 search 阶段字段）                                                    | 覆盖字段对象                                                 |
| `getChapters(book)`                                         | 书籍对象                                                                            | `Chapter[]`，数组序即目录序                                  |
| `getContent(chapter, book)`                                 | 章节、书籍对象；另有绑定 `nextChapterUrl`（可能 null）                              | 正文字符串，空即失败                                         |
| `login()`                                                   | 无参；`source.getLoginInfo()` 读表单数据（JSON 字符串）                             | 无返回值要求；`throw` 即失败，内容作为提示                   |
| `getReviewSummary(chapter, book)`                           | `chapter`/`book`                                                                    | `[{paraIndex, count, paraData?}]` 数组或 JSON 字符串         |
| `getReviewDetail(chapter, book, paraIndex, paraData, page)` | 同上 + `paraIndex`（段落序号）/`paraData`（summary 附加数据）/`page`（页码从 1 起） | `{items: [{content, ...}], nextPageUrl?}` 对象或 JSON 字符串 |

返回数组/对象或 `JSON.stringify` 字符串均可（引擎收字符串直接解析，收对象自动转 JSON）。

**登录**：WebView 形态只声明 `loginUrl`；静态表单形态声明 `loginUi` + 实现 `login`；
动态形态实现 `loginUi(state)` + `loginAction(action, state, form)`。提交流程、状态、
错误、验证码和反爬联动见 [[login.md]]。管理列表与编辑器菜单的"登录"入口由
`loginUrl`/`loginUi` 任一非空点亮。

**段评**：正文段落级评论，`getReviewSummary` + `getReviewDetail` 成对声明即启用，缺一在导入/
保存时报错（同 `explore`↔`exploreUrl`）。两阶段：章节加载后调 `getReviewSummary(chapter, book)`
批量取每段评论数，返回 `[{paraIndex, count, paraData?}]`——`paraIndex` 段落序号 1-based（对应正文
第 N 段）、`count`≤0 的条目忽略不显示图标、`paraData`（可选）透传给 detail 的附加数据（token/段落
哈希等），缺省时默认取 `paraIndex` 字符串。点击某段图标时调
`getReviewDetail(chapter, book, paraIndex, paraData, page)` 按需取列表并翻页，返回
`{items, nextPageUrl?}`：`items` 每项仅 `content` 必填（缺失丢弃），可选 `id`（建议提供，翻页去重
用）/`name`（缺失显示"匿名"）/`avatar`/`badge`（徽章文本，显示在用户名旁）/`replies`（子评论数组，
结构同主评论、递归嵌套；UI 最多两层，更深层级平铺展示）。`nextPageUrl` 只是"有没有下一页"的信号
——非空即允许继续翻页、null/缺失表示到底，其值不回传函数；翻页由应用递增 `page` 后重调
`getReviewDetail`，下一页请求用递增后的 `page` 自行拼接（`nextPageUrl` 填任意非空值即可）。错误处理
同其他函数：`throw` 弹 toast，返回空数组/空 `items` 静默表示无内容。

**SearchBook**：`name`、`bookUrl` 必填，缺失的条目被丢弃；`bookUrl`/`tocUrl` 需绝对地址
（search/explore 结果不做相对补全）。可选 `author`/`kind`（逗号分隔）/`coverUrl`/`intro`/
`wordCount`（字符串）/`latestChapterTitle`/`tocUrl`/`type`。`origin` 系字段由应用注入。

**getBookInfo 覆盖白名单**：`name`/`author`/`intro`/`coverUrl`/`kind`/`wordCount`/
`latestChapterTitle`/`tocUrl`/`type`/`variable`/`downloadUrls`，只有写出的键才覆盖，其余键忽略。
`tocUrl` 缺省用 `book.bookUrl`；`variable` 值须是 JSON 字符串（`'{"k":"v"}'`）。
`downloadUrls` 是字符串数组（相对地址按 `book.bookUrl` 补全），文件源必填：详情页据此弹
下载列表，选中项下载导入为本地书。

**Chapter**：`title`、`url` 必填，缺失的条目被丢弃；相对 `url` 按 `book.tocUrl` 补全。`getContent` 的第三个参数 `nextChapterUrl` 由应用传入，JS 源自行决定是否使用。
分卷行：`isVolume: true` 且 `url` 与 `title` 相同，不抓正文。可选 `isVip`/`isPay`/
`wordCount`/`tag`/`resourceUrl`（音频真实地址）。`index` 由应用按数组序注入。

**getContent 返回值即最终正文**，阅读器按纯文本排版、正文内 `<img src>` 渲染为插图：
拼纯文本（段落 `\n` 分隔），或取正文节点 HTML 用 `java.htmlFormat(html, chapter.url)`
转段落文本（声明式正文管道同款，保留 `<img>` 并补全相对地址）。

**type 位值**（`search`/`getBookInfo` 均可覆写）：文本 8、音频 32、图片 64、下载 128；
与 `bookSourceType` 的 0-3 是两套取值。

## 运行环境（与规则内嵌 JS 的差异）

- `java` = JsExtensions：网络（ajax/ajaxAll/connect/get/head/post/webView 族/
  startBrowserAwait）、编解码（base64/hex/encodeURI/timeFormat）、加解密
  （md5Encode/digestHex/createSymmetricCrypto 族，CryptoJS 亦可用）、文件
  （downloadFile/cacheFile/unzipFile 族）、字体（queryTTF/replaceFont）、并发
  （singleFlight/lock/tick）、调试（log/logType/toast）。
  **AnalyzeRule/AnalyzeUrl 函数不在此上下文**：`java.getString`、`java.getElements`、
  `java.setContent`、`java.put`、单参 `java.get(key)`、`java.reGetBook`、
  `java.refreshTocUrl`、`java.initUrl`、`java.getStrResponse` 不可用。
- **HTML 解析用 Jsoup 直调**（锚 `JsTest.jsoupFromJsScope`）：
  ```js
  const doc = org.jsoup.Jsoup.parse(html);
  for (const el of doc.select("div.item")) {
    list.push({
      name: el.select("a.title").text(),
      bookUrl: el.select("a").attr("abs:href"),
    });
  }
  ```
  JSON API 用 `JSON.parse(java.ajax(url))`。
- **字符串两型**（2026-07-17 探针锚定 `JsTest.javaStringInteropBoundary`）：`key`/`baseUrl` 等
  裸绑定参数是 JS 原生字符串；经成员访问取得的字符串（`book.bookUrl`/`chapter.url`、
  Jsoup `.text()`/`.attr()`、`java.ajax()` 等返回值）是 Java 包装对象——`typeof` 为 object、
  `.length` 是方法、空串为真值、与同文本 JS 字符串 `===` 不等；同名 Java 方法优先分派
  （正则 `replace` 重载歧义报错、`split` 走 Java 语义），未被遮蔽的名字（`match` 等）回落
  String.prototype。用 JS 字符串能力与判空前先 `String(...)` 归一化：
  `String(book.bookUrl).replace(/\/+$/, "")`；拼接、模板字符串、传 Java 方法参数、
  作返回对象字段值（`JSON.stringify` 自动解包）直接用。
- 绑定 `source`/`cookie`/`cache`/`baseUrl` 可直接使用；函数参数同时是同名绑定。
- **直调任意 Java 类**：`Packages.java.*` / `Packages.javax.*` / `Packages.io.*` 可访问 JVM 全部类，
  适合 JsExtensions 未暴露的能力（如 `Packages.java.security.SecureRandom` 安全随机、
  `Packages.java.security.MessageDigest` 任意字节摘要、`Packages.javax.crypto.Cipher` 原生加解密）。
  注意：顶层不要放 `Packages` 执行语句（顶层只允许 config 与函数声明），应包在函数内或用 lazy getter；
  crypto-js 的 `random` 在 Rhino 无安全随机源会抛错，需要随机 salt/IV 时优先用 `SecureRandom`。
- 每次调用在新 scope 执行主脚本，顶层变量不跨调用保留；跨请求状态存
  `cache.put/get` 或 `source.setVariable/getVariable`。
- ES6 边界同规则 JS，见 [[js-api.md]] §ES6+ 兼容性。

## Phase 4 → mainJs 迁移映射

将 verify.js（Node.js）验证过的数据流和解析逻辑迁移到书源函数，不要机械复制异步控制流：

| verify.js                                  | mainJs                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| `fetch(url)` + await                       | `java.ajax(url)`（同步）                                                |
| `cheerio.load(html)` / `$('a').text()`     | `org.jsoup.Jsoup.parse(html)` / `.select('a').text()`                   |
| `crypto-js`                                | `CryptoJS.*` 或 `java.createSymmetricCrypto` 族                         |
| `new URL(rel, base)`                       | 章节相对 url 交给应用补全；其余 `java.toURL(rel, base)`                 |
| 字符串链式操作 `str.replace(/re/, ...)` 等 | Java 来源值（`book.*`、Jsoup、`java.ajax()` 返回）先 `String(...)` 再链 |

## 校验

```bash
node scripts/validate-jssource.js path/to/source.js
```

检查：整文件语法（`vm.Script`）、Rhino 不兼容语法、`java.*` 是否在 JsExtensions 面内、
`config` 必填键与类型、三个必备函数存在、剥除键/用户态键提示。
