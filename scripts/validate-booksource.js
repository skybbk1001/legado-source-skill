#!/usr/bin/env node
// 规则书源 JSON 校验: node scripts/validate-booksource.js <书源.json>
const fs = require('fs');
const vm = require('vm');
const { stripAll, rhinoIssues } = require('./rhino-checks.js');
const { BOOKSOURCE_JAVA_APIS: VALID_JAVA_APIS } = require('./java-apis.js');

// ── 合法字段名 ──
const VALID_TOP = new Set([
  'bookSourceUrl','bookSourceName','bookSourceType','bookSourceComment','bookSourceGroup',
  'bookUrlPattern','enabled','enabledExplore','enabledCookieJar',
  'header','concurrentRate','jsLib','loginUrl','loginUi','loginCheckJs',
  'coverDecodeJs','eventListener','customButton','customOrder','variableComment','exploreScreen',
  'searchUrl','weight','respondTime','lastUpdateTime',
  'ruleSearch','ruleBookInfo','ruleToc','ruleContent','ruleReview','ruleExplore','exploreUrl',
]);

const VALID_RULES = {
  ruleSearch: new Set([
    'checkKeyWord','bookList','name','author','bookUrl','coverUrl',
    'kind','lastChapter','updateTime','wordCount','intro',
  ]),
  ruleBookInfo: new Set([
    'init','name','author','intro','coverUrl','kind','lastChapter',
    'tocUrl','wordCount','updateTime','canReName','downloadUrls',
  ]),
  ruleToc: new Set([
    'chapterList','chapterName','chapterUrl','nextTocUrl',
    'isVip','isPay','isVolume','preUpdateJs','formatJs','updateTime',
  ]),
  ruleContent: new Set([
    'content','nextContentUrl','replaceRegex','webJs','sourceRegex',
    'imageDecode','payAction','imageStyle','callBackJs','title',
  ]),
  ruleExplore: new Set([
    'bookList','name','author','bookUrl','coverUrl','kind',
    'lastChapter','updateTime','wordCount','intro',
  ]),
};

// ── 必填字段（path, severity, message）──
const REQUIRED_COMMON = [
  ['bookSourceUrl', 'error', '主键，缺失会导致无法导入或与其他源冲突'],
  ['bookSourceName', 'error', '书源显示名'],
  ['bookSourceType', 'error', '必须指定：0=文本 1=音频 2=图片 3=文件'],
  ['searchUrl', 'warning', '搜索地址（explore-only源可为空）'],
  ['ruleSearch', 'error', '搜索规则'],
  ['ruleSearch.bookList', 'warning', '搜索结果列表容器'],
  ['ruleSearch.name', 'warning', '书名字段'],
  ['ruleSearch.author', 'warning', '作者字段'],
  ['ruleSearch.bookUrl', 'warning', '详情页链接'],
  ['ruleBookInfo', 'warning', '详情规则'],
];

const REQUIRED_REGULAR_TOC_CONTENT = [
  ['ruleToc', 'error', '目录规则'],
  ['ruleToc.chapterList', 'error', '章节列表容器'],
  ['ruleToc.chapterName', 'error', '章节名'],
  ['ruleToc.chapterUrl', 'error', '章节链接'],
  ['ruleContent', 'error', '正文规则'],
  ['ruleContent.content', 'error', '正文内容选择器'],
];

// ── 浏览器API（仅webView/webJs上下文可用）──
const BROWSER_GLOBALS = [
  'document','window','navigator','location','history',
  'localStorage','sessionStorage','screen','parent','top','self',
  'fetch','XMLHttpRequest','WebSocket','EventSource',
  'addEventListener','removeEventListener','dispatchEvent',
  'getElementById','getElementsByClassName','getElementsByTagName',
  'querySelector','querySelectorAll',
  'alert','confirm','prompt',
  'setTimeout','setInterval','clearTimeout','clearInterval',
  'requestAnimationFrame','cancelAnimationFrame',
  'console',
  'innerHTML','outerHTML','innerText','textContent',
  'classList','className','parentNode','childNodes',
  'firstChild','lastChild','nextSibling','previousSibling',
  'nextElementSibling','previousElementSibling',
  'dataset','getAttribute','setAttribute',
  'createElement','createTextNode','appendChild','removeChild',
  'Blob','File','FileReader','FormData','URL','URLSearchParams',
  'atob','btoa','Image',
];

function lineAt(code, pos) {
  const lineNum = code.slice(0, pos).split('\n').length;
  const lineStart = code.lastIndexOf('\n', pos) + 1;
  let lineEnd = code.indexOf('\n', pos);
  if (lineEnd === -1) lineEnd = code.length;
  return { lineNum, line: code.slice(lineStart, lineEnd).trim().slice(0, 100) };
}

function isLoginUrlJs(value) {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('@js:') || /<js>[\s\S]*?<\/js>/.test(trimmed)) return false;
  return !/^https?:\/\//i.test(trimmed);
}

// ── 提取JS块 ──
function extractJsBlocks(obj, path = '') {
  const blocks = [];
  const jsFields = new Set([
    'init','loginCheckJs','preUpdateJs','formatJs','webJs',
    'imageDecode','payAction','callBackJs','jsLib','coverDecodeJs',
  ]);

  if (typeof obj === 'string') {
    if (obj.startsWith('@js:')) {
      blocks.push({ path: `${path}[@js:]`, code: obj.slice(4) });
    }
    const jsMatches = obj.match(/<js>([\s\S]*?)<\/js>/g);
    if (jsMatches) {
      jsMatches.forEach((m, i) => {
        const inner = m.replace(/<\/?js>/g, '');
        blocks.push({ path: `${path}[<js>#${i}]`, code: inner });
      });
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((v, i) => blocks.push(...extractJsBlocks(v, `${path}[${i}]`)));
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      const childPath = path ? `${path}.${k}` : k;
      if (k === 'loginUrl' && typeof v === 'string' && isLoginUrlJs(v)) {
        blocks.push({ path: childPath, code: v });
      } else if (jsFields.has(k) && typeof v === 'string' && v.trim()) {
        blocks.push({ path: childPath, code: v });
      } else {
        blocks.push(...extractJsBlocks(v, childPath));
      }
    }
  }
  return blocks;
}

// ── 检查器 ──
function checkRhinoIssues(code) {
  return rhinoIssues(code).map(({ line, msg }) => ({
    severity: 'error', msg: `${msg}\n    → line ${line}`,
  }));
}

function checkJavaApis(code) {
  const clean = stripAll(code).replace(/\bPackages\s*\.\s*[\w.]+/g, ' ');
  const unknown = [];
  const calls = new Set(clean.match(/\bjava\.\w+/g) || []);
  for (const call of calls) {
    if (!VALID_JAVA_APIS.has(call)) unknown.push(`未知java API: ${call}`);
  }
  return unknown;
}

function checkBraceBalance(code) {
  const clean = stripAll(code);
  const stack = [];
  const pairs = { '{': '}', '[': ']', '(': ')' };
  const closing = { '}': '{', ']': '[', ')': '(' };
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (pairs[ch]) {
      stack.push({ ch, pos: i });
    } else if (closing[ch]) {
      if (!stack.length || stack[stack.length - 1].ch !== closing[ch]) {
        const { lineNum } = lineAt(clean, i);
        return [`括号不匹配 '${ch}' at line ${lineNum}`];
      }
      stack.pop();
    }
  }
  if (stack.length) {
    return [`未闭合: ${stack.map(s => `'${s.ch}' at col ${s.pos}`).join(', ')}`];
  }
  return [];
}

function checkBrowserApis(code, snippetPath) {
  if (/webJs|webView|exploreUrl/.test(snippetPath)) return [];
  const clean = stripAll(code);
  const issues = [];
  for (const api of BROWSER_GLOBALS) {
    if (new RegExp('\\b' + api.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(clean)) {
      issues.push(`浏览器API '${api}' — 仅在java.webView()参数或webJs中可用，其他位置会ReferenceError`);
    }
  }
  return issues;
}

// ── replaceRegex 验证 ──
function validateReplaceRegex(rr, path) {
  const issues = [];
  if (!rr || typeof rr !== 'string' || !rr.trim()) return issues;

  const parts = rr.split('##');
  const firstOnly = parts[parts.length - 1] === '#';
  const body = firstOnly ? parts.slice(0, -1) : parts;

  if (body.length < 2 || body.length > 3) {
    issues.push({ severity: 'error', msg: `${path} 格式错误 (${parts.length}段) — 应为 ##regex 或 ##regex##replacement 或末尾 +###` });
    return issues;
  }
  const regexStr = body[1];
  if (!regexStr) {
    issues.push({ severity: 'error', msg: `${path} 正则为空` });
    return issues;
  }
  return validateRegexStr(regexStr, path);
}

function validateRegexStr(regexStr, path) {
  const issues = [];
  try { new RegExp(regexStr); } catch (e) {
    issues.push({ severity: 'warning', msg: `${path} 正则编译失败(Java/JS可能有差异): ${e.message}\n    正则: ${regexStr}` });
  }
  if (/\.\*|\.\+/.test(regexStr) && !/\[\\[sS]\]/.test(regexStr)) {
    issues.push({ severity: 'warning', msg: `${path} .* 或 .+ — Java 中 . 不匹配换行符，跨行请用 [\\s\\S]` });
  }
  return issues;
}

function collectReplaceRegex(obj, path = '') {
  const results = [];
  if (!obj || typeof obj !== 'object') return results;
  for (const [k, v] of Object.entries(obj)) {
    const childPath = path ? `${path}.${k}` : k;
    if (k === 'replaceRegex' && typeof v === 'string') results.push({ path: childPath, value: v });
    else if (v && typeof v === 'object') results.push(...collectReplaceRegex(v, childPath));
  }
  return results;
}

function validateOneSource(src, prefix, errors, warnings) {
  if (!src || typeof src !== 'object' || Array.isArray(src)) {
    errors.push(`${prefix}书源须是对象`);
    return 0;
  }

  // 1. 必填字段（区分常规源与 bookSourceType=3 文件源）
  const requiredFields = src.bookSourceType === 3
    ? REQUIRED_COMMON
    : [...REQUIRED_COMMON, ...REQUIRED_REGULAR_TOC_CONTENT];

  for (const [path, severity, msg] of requiredFields) {
    const parts = path.split('.');
    let obj = src, found = true;
    for (const key of parts) {
      if (obj && typeof obj === 'object' && key in obj && obj[key] !== '' && obj[key] !== null && obj[key] !== undefined) {
        obj = obj[key];
      } else { found = false; break; }
    }
    if (!found) {
      const entry = `${prefix}缺少 ${path} — ${msg}`;
      (severity === 'error' ? errors : warnings).push(entry);
    }
  }
  if (src.bookSourceType === 3 && !(src.ruleBookInfo && src.ruleBookInfo.downloadUrls)) {
    warnings.push(`${prefix}文件源(bookSourceType=3)通常应在 ruleBookInfo 中配置 downloadUrls`);
  }
  if (typeof src.searchUrl === 'string' && !src.searchUrl.trim()) {
    errors.push(`${prefix}searchUrl 为空字符串`);
  }

  // 2. 字段名检查
  for (const k of Object.keys(src)) {
    if (!VALID_TOP.has(k)) warnings.push(`${prefix}未知顶层字段: ${k}`);
  }
  for (const [rule, validSet] of Object.entries(VALID_RULES)) {
    if (src[rule] && typeof src[rule] === 'object') {
      for (const k of Object.keys(src[rule])) {
        if (!validSet.has(k)) warnings.push(`${prefix}${rule} 未知字段: ${k}`);
      }
    }
  }

  // 2.5 类型检查
  if (typeof src.concurrentRate === 'number') errors.push(`${prefix}concurrentRate 必须是字符串 "1000"，不能是数字`);
  if (typeof src.bookSourceType === 'string') errors.push(`${prefix}bookSourceType 必须是数字 0/1/2/3，不能是字符串`);
  if (src.header !== undefined && src.header !== null && typeof src.header !== 'string') errors.push(`${prefix}header 必须是 JSON 字符串，不能直接写对象`);
  if (typeof src.bookUrlPattern === 'string' && src.bookUrlPattern.trim()) {
    try { new RegExp(src.bookUrlPattern); } catch (e) { errors.push(`${prefix}bookUrlPattern 正则无效: ${e.message}`); }
  }
  if (src.ruleContent && typeof src.ruleContent.sourceRegex === 'string' && src.ruleContent.sourceRegex.trim()) {
    try { new RegExp(src.ruleContent.sourceRegex); } catch (e) { errors.push(`${prefix}ruleContent.sourceRegex 正则无效: ${e.message}`); }
  }

  // 3. replaceRegex 语法验证
  const rrFields = collectReplaceRegex(src);
  if (rrFields.length) {
    console.log(`\n${prefix}发现 ${rrFields.length} 个 replaceRegex 规则:`);
    for (const { path, value } of rrFields) {
      const preview = value.length > 80 ? value.slice(0, 80) + '…' : value;
      console.log(`  [${path}] ${preview}`);
    }
    for (const { path, value } of rrFields) {
      for (const { severity, msg } of validateReplaceRegex(value, `[${path}]`)) {
        (severity === 'error' ? errors : warnings).push(`${prefix}${msg}`);
      }
    }
  }

  // 4. JS分析
  const jsBlocks = extractJsBlocks(src);
  if (jsBlocks.length) {
    console.log(`${prefix}发现 ${jsBlocks.length} 个JS代码块:`);
    for (const { path, code } of jsBlocks) {
      const preview = code.replace(/\n/g, '\\n').slice(0, 90);
      console.log(`  [${path}] ${preview}${code.length > 90 ? '…' : ''}`);
    }
  } else {
    console.log(`(${prefix}书源中未发现JS代码)`);
  }

  for (const { path, code } of jsBlocks) {
    try { new vm.Script(code); } catch (e) {
      errors.push(`${prefix}[${path}] JS语法错误: ${e.message}`);
    }
    for (const { severity, msg } of checkRhinoIssues(code)) {
      (severity === 'error' ? errors : warnings).push(`${prefix}[${path}] ${msg}`);
    }
    for (const msg of checkJavaApis(code)) {
      errors.push(`${prefix}[${path}] ${msg}`);
    }
    for (const msg of checkBraceBalance(code)) {
      errors.push(`${prefix}[${path}] ${msg}`);
    }
    for (const msg of checkBrowserApis(code, path)) {
      errors.push(`${prefix}[${path}] ${msg}`);
    }
  }
  return jsBlocks.length;
}

// ── 主逻辑 ──
function main() {
  const file = process.argv[2];
  if (!file) {
    console.error('用法: node validate-booksource.js <书源.json>');
    process.exit(1);
  }

  let root;
  try {
    root = JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (e) {
    console.error(`JSON解析失败: ${e.message}`);
    process.exit(1);
  }

  const sources = Array.isArray(root) ? root : [root];
  const errors = [];
  const warnings = [];
  if (!sources.length) {
    errors.push('书源数组不能为空');
  }

  let totalJsBlocks = 0;
  sources.forEach((src, index) => {
    const prefix = sources.length > 1 ? `[书源 ${index + 1}] ` : '';
    totalJsBlocks += validateOneSource(src, prefix, errors, warnings);
  });

  if (errors.length) {
    console.log(`\n❌ ${errors.length} 个错误:`);
    errors.forEach(e => console.log(`  ✗ ${e}`));
  }
  if (warnings.length) {
    console.log(`\n⚠️  ${warnings.length} 个警告:`);
    warnings.forEach(w => console.log(`  ! ${w}`));
  }
  if (!errors.length && !warnings.length) {
    console.log('\n✅ 全部通过');
  }

  console.log(`\n─── ${totalJsBlocks} 个JS块, ${errors.length} 错误, ${warnings.length} 警告 ───`);
  process.exit(errors.length ? 1 : 0);
}

main();
