#!/usr/bin/env node
// 自动化校验器与文档契约回归测试: node scripts/test-validators.js
const assert = require("assert");
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "legado-skill-test-"));

function runValidator(scriptName, targetFile) {
  const scriptPath = path.join(ROOT, "scripts", scriptName);
  try {
    const stdout = execFileSync(process.execPath, [scriptPath, targetFile], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, stdout, stderr: "" };
  } catch (err) {
    return {
      code: err.status ?? 1,
      stdout: err.stdout ? String(err.stdout) : "",
      stderr: err.stderr ? String(err.stderr) : "",
    };
  }
}

function withTempFile(ext, content, fn) {
  const file = path.join(TMP_DIR, `case-${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`);
  fs.writeFileSync(file, content, "utf8");
  return fn(file);
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// 1. Valid fixtures
test("all 4 valid fixtures pass cleanly", () => {
  const cases = [
    ["validate-jssource.js", "evals/valid-jssource.js"],
    ["validate-booksource.js", "evals/valid-booksource.json"],
    ["validate-autotask.js", "evals/valid-autotask.json"],
    ["validate-http-tts.js", "evals/valid-http-tts.json"],
  ];
  for (const [script, relFile] of cases) {
    const res = runValidator(script, path.join(ROOT, relFile));
    assert.strictEqual(res.code, 0, `${script} failed on ${relFile}:\n${res.stdout}\n${res.stderr}`);
    assert.match(res.stdout, /全部通过/, `${script} should pass without warnings on ${relFile}:\n${res.stdout}`);
  }
});

// 2. validate-booksource.js regressions
test("validate-booksource: unmatched closing paren exits cleanly without TypeError crash", () => {
  const valid = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/valid-booksource.json"), "utf8"));
  valid.ruleContent.content = "@js:foo())";
  withTempFile(".json", JSON.stringify(valid), (file) => {
    const res = runValidator("validate-booksource.js", file);
    assert.strictEqual(res.code, 1);
    assert.doesNotMatch(res.stderr, /TypeError/, "should not crash with TypeError");
    assert.match(res.stdout, /括号不匹配|JS语法错误/);
  });
});

test("validate-booksource: Packages.java.* inside JS is accepted", () => {
  const valid = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/valid-booksource.json"), "utf8"));
  valid.searchUrl = "https://example.com/search?q=@js:Packages.java.net.URLEncoder.encode(key, 'UTF-8')";
  withTempFile(".json", JSON.stringify(valid), (file) => {
    const res = runValidator("validate-booksource.js", file);
    assert.strictEqual(res.code, 0, res.stdout);
  });
});

test("validate-booksource: array JSON container passes", () => {
  const valid = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/valid-booksource.json"), "utf8"));
  withTempFile(".json", JSON.stringify([valid]), (file) => {
    const res = runValidator("validate-booksource.js", file);
    assert.strictEqual(res.code, 0, res.stdout);
  });
});

test("validate-booksource: file source (bookSourceType=3) passes without ruleToc/ruleContent", () => {
  const fileSource = {
    bookSourceUrl: "https://files.example.com",
    bookSourceName: "示例文件源",
    bookSourceType: 3,
    searchUrl: "https://files.example.com/search?q={{key}}",
    ruleSearch: {
      bookList: "div.item",
      name: "a@text",
      author: "span.author@text",
      bookUrl: "a@href",
    },
    ruleBookInfo: {
      downloadUrls: "a.dl@href",
    },
  };
  withTempFile(".json", JSON.stringify(fileSource), (file) => {
    const res = runValidator("validate-booksource.js", file);
    assert.strictEqual(res.code, 0, res.stdout);
  });
});

test("validate-booksource: plain HTTPS loginUrl is not parsed as JS", () => {
  const valid = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/valid-booksource.json"), "utf8"));
  valid.loginUrl = "https://example.com/auth/login?from=legado";
  withTempFile(".json", JSON.stringify(valid), (file) => {
    const res = runValidator("validate-booksource.js", file);
    assert.strictEqual(res.code, 0, res.stdout);
  });
});

// 3. validate-jssource.js regressions
test("validate-jssource: const config = null exits cleanly without TypeError crash", () => {
  const src = `
    const config = null;
    function search(key, page) { return []; }
    function getChapters(book) { return []; }
    function getContent(chapter, book) { return ""; }
  `;
  withTempFile(".js", src, (file) => {
    const res = runValidator("validate-jssource.js", file);
    assert.strictEqual(res.code, 1);
    assert.doesNotMatch(res.stderr, /TypeError/, "should not crash on null config");
    assert.match(res.stdout, /缺少合法的顶层 config 配置对象/);
  });
});

test("validate-jssource: loginAction without loginUi fails", () => {
  const base = fs.readFileSync(path.join(ROOT, "evals/valid-jssource.js"), "utf8");
  const src = `${base}\nfunction loginAction(action, state, form) { return {}; }\n`;
  withTempFile(".js", src, (file) => {
    const res = runValidator("validate-jssource.js", file);
    assert.strictEqual(res.code, 1);
    assert.match(res.stdout, /loginAction.*loginUi/);
  });
});

test("validate-jssource: config.loginCheckJs produces warning", () => {
  const base = fs.readFileSync(path.join(ROOT, "evals/valid-jssource.js"), "utf8");
  const src = base.replace('bookSourceGroup: "示例",', 'bookSourceGroup: "示例",\n  loginCheckJs: "result",');
  withTempFile(".js", src, (file) => {
    const res = runValidator("validate-jssource.js", file);
    assert.strictEqual(res.code, 0);
    assert.match(res.stdout, /config\.loginCheckJs 对 JS 源不生效/);
  });
});

test("validate-jssource: aesBase64DecodeToString and java.open pass", () => {
  const base = fs.readFileSync(path.join(ROOT, "evals/valid-jssource.js"), "utf8");
  const src = `${base}\nfunction helper(x) { java.open("search", x); return java.aesBase64DecodeToString(x, "k", "AES", "iv"); }\n`;
  withTempFile(".js", src, (file) => {
    const res = runValidator("validate-jssource.js", file);
    assert.strictEqual(res.code, 0, res.stdout);
  });
});

test("validate-jssource: rule-only java.getString fails", () => {
  const base = fs.readFileSync(path.join(ROOT, "evals/valid-jssource.js"), "utf8");
  const src = `${base}\nfunction helper(html) { return java.getString("#id@text"); }\n`;
  withTempFile(".js", src, (file) => {
    const res = runValidator("validate-jssource.js", file);
    assert.strictEqual(res.code, 1);
    assert.match(res.stdout, /java\.getString — AnalyzeRule\/AnalyzeUrl 专属/);
  });
});

test("validate-jssource: call spread f(...arr) fails while ?. and ?? pass", () => {
  const base = fs.readFileSync(path.join(ROOT, "evals/valid-jssource.js"), "utf8");
  const okSrc = `${base}\nfunction ok(d) { return d?.list ?? []; }\n`;
  withTempFile(".js", okSrc, (file) => {
    const res = runValidator("validate-jssource.js", file);
    assert.strictEqual(res.code, 0, res.stdout);
  });
  const badSrc = `${base}\nfunction bad(arr) { return Math.max(...arr); }\n`;
  withTempFile(".js", badSrc, (file) => {
    const res = runValidator("validate-jssource.js", file);
    assert.strictEqual(res.code, 1);
    assert.match(res.stdout, /函数调用展开 f\(\.\.\.arr\)/);
  });
});

// 4. validate-autotask.js & validate-http-tts.js regressions
test("validate-autotask: async inside jsLib/loginCheckJs fails", () => {
  const valid = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/valid-autotask.json"), "utf8"));
  valid.jsLib = "async function bad() { return 1; }";
  withTempFile(".json", JSON.stringify(valid), (file) => {
    const res = runValidator("validate-autotask.js", file);
    assert.strictEqual(res.code, 1);
    assert.match(res.stdout, /jsLib.*async\/await/);
  });
  delete valid.jsLib;
  valid.loginCheckJs = "async function bad2() { return result; }";
  withTempFile(".json", JSON.stringify(valid), (file) => {
    const res = runValidator("validate-autotask.js", file);
    assert.strictEqual(res.code, 1);
    assert.match(res.stdout, /loginCheckJs.*async\/await/);
  });
});

test("validate-http-tts: multi-voice without speakVoice fails and async in jsLib fails", () => {
  const valid = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/valid-http-tts.json"), "utf8"));
  valid.url = "https://tts.example.com/v1/audio?text={{speakText}}";
  withTempFile(".json", JSON.stringify(valid), (file) => {
    const res = runValidator("validate-http-tts.js", file);
    assert.strictEqual(res.code, 1);
    assert.match(res.stdout, /speakVoice/);
  });
  const valid2 = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/valid-http-tts.json"), "utf8"));
  valid2.jsLib = "async function helper() {}";
  withTempFile(".json", JSON.stringify(valid2), (file) => {
    const res = runValidator("validate-http-tts.js", file);
    assert.strictEqual(res.code, 1);
    assert.match(res.stdout, /jsLib.*async\/await/);
  });
});

// 5. Doc & repo integrity checks
test("all wikilinks in SKILL.md and references/*.md resolve cleanly", () => {
  const files = [path.join(ROOT, "SKILL.md")].concat(
    fs.readdirSync(path.join(ROOT, "references"))
      .filter((f) => f.endsWith(".md"))
      .map((f) => path.join(ROOT, "references", f)),
  );
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    const dir = path.dirname(file);
    for (const m of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
      const target = m[1];
      const resolved = path.resolve(dir, target);
      assert.ok(fs.existsSync(resolved), `Broken wikilink [[${target}]] in ${path.relative(ROOT, file)}`);
    }
  }
});

test("evals/evals.json parses cleanly and no obsolete pure-JS wording remains", () => {
  const evals = JSON.parse(fs.readFileSync(path.join(ROOT, "evals/evals.json"), "utf8"));
  assert.ok(Array.isArray(evals.evals) && evals.evals.length >= 18, "expected >= 18 evals");

  const scanDirs = ["README.md", "SKILL.md", "references", "scripts", "evals"];
  const offenders = [];
  function walk(relPath) {
    const full = path.join(ROOT, relPath);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(full)) walk(path.join(relPath, child));
      return;
    }
    const text = fs.readFileSync(full, "utf8");
    const lines = text.split("\n");
    lines.forEach((line, idx) => {
      if (/纯\s*JS(?![a-zA-Z])/i.test(line)) {
        offenders.push(`${relPath}:${idx + 1}: ${line.trim()}`);
      }
    });
  }
  scanDirs.forEach(walk);
  assert.deepStrictEqual(offenders, [], `Found obsolete pure-JS phrasing:\n${offenders.join("\n")}`);
});

let failed = 0;
try {
  for (const { name, fn } of tests) {
    try {
      fn();
      console.log(`✅ ${name}`);
    } catch (err) {
      failed++;
      console.error(`❌ ${name}: ${err.message}`);
    }
  }
} finally {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
}

console.log(`\n${tests.length - failed}/${tests.length} tests passed.`);
process.exit(failed ? 1 : 0);
