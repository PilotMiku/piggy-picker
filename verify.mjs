import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { format } from 'node:util';

const transcript = [];
const print = console.log;
console.log = (...args) => { transcript.push(format(...args)); print(...args); };

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const requiredNames = ['漫水桥', '免税区', '莫生气', '美食庆'];
const candidates = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].filter(Boolean);
let chromePath;
for (const candidate of candidates) {
  try { await access(candidate); chromePath = candidate; break; } catch {}
}
assert(chromePath, '找不到 Chrome；请用 CHROME_PATH 指定 Chrome 或 Chromium 可执行文件。');
const profile = await mkdtemp(path.join(tmpdir(), 'piggy-browser-'));
const server = createServer(async (req, res) => {
  try {
    const filename = new URL(req.url, 'http://localhost').pathname;
    const resource = path.resolve(root, `.${filename === '/' ? '/index.html' : filename}`);
    if (!resource.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(resource);
    res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' })[path.extname(resource)] || 'application/octet-stream');
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const chrome = spawn(chromePath, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let socket;
let nextId = 1;
const pending = new Map();
const runtimeErrors = [];
const resourceErrors = [];
const responses = [];
let sessionId;
let passed = 0;
function check(condition, message) {
  assert(condition, message);
  passed++;
  console.log(`✓ ${message}`);
}
async function command(method, params = {}, session = sessionId) {
  const id = nextId++;
  const response = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Chrome 命令超时：${method}`)); }, 15000);
    pending.set(id, { resolve, reject, timeout });
  });
  socket.send(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) }));
  return response;
}
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
async function until(expression, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 60));
  }
  throw new Error(`等待状态超时：${expression}`);
}
async function screenshot(width, height, filename) {
  await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await new Promise(resolve => setTimeout(resolve, 150));
  const layout = await evaluate('({ width: innerWidth, scroll: document.documentElement.scrollWidth })');
  check(layout.scroll <= layout.width, `${width}px 宽度没有横向溢出`);
  const image = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await writeFile(filename, Buffer.from(image.data, 'base64'));
  console.log(`截图：${filename}`);
}

try {
  const endpoint = await new Promise((resolve, reject) => {
    let stderr = '';
    const timeout = setTimeout(() => reject(new Error('Chrome 启动超时')), 15000);
    chrome.stderr.on('data', chunk => {
      stderr += chunk;
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    });
    chrome.on('error', reject);
    chrome.on('exit', code => { clearTimeout(timeout); reject(new Error(`Chrome 退出 (${code})：${stderr.slice(-1000)}`)); });
  });
  socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails);
    if (message.method === 'Network.loadingFailed') resourceErrors.push(message.params);
    if (message.method === 'Network.responseReceived') responses.push(message.params.response);
    if (message.method === 'Network.responseReceived' && message.params.response.status >= 400 && !message.params.response.url.endsWith('/favicon.ico')) resourceErrors.push(message.params.response);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject, timeout } = pending.get(message.id);
    pending.delete(message.id);
    clearTimeout(timeout);
    if (message.error) reject(new Error(JSON.stringify(message.error))); else resolve(message.result);
  });
  const { targetId } = await command('Target.createTarget', { url: 'about:blank' }, null);
  ({ sessionId } = await command('Target.attachToTarget', { targetId, flatten: true }, null));
  await command('Page.enable');
  await command('Runtime.enable');
  await command('Network.enable');
  await command('Page.navigate', { url: baseUrl });
  await until('document.readyState === "complete"');

  check(await evaluate('document.title === "谁才是猪猪" && document.querySelector("h1")?.textContent.trim().replace(/？$/, "") === "谁才是猪猪"'), '浏览器标题与页面主标题正确');
  check(responses.some(response => response.url.endsWith('/style.css') && response.status === 200 && response.mimeType === 'text/css'), '样式表以 HTTP 200 和 text/css MIME 加载');
  check(await evaluate('[...document.styleSheets].some(sheet => sheet.href?.endsWith("/style.css") && sheet.cssRules.length > 50)'), '浏览器 CSSOM 包含实际主题样式规则');
  check(await evaluate('getComputedStyle(document.body).backgroundColor === "rgb(255, 248, 239)" && getComputedStyle(document.querySelector(".picker-content")).display === "grid"'), '主题背景与卡片网格样式实际生效');
  const state = 'document.querySelector(".picker").dataset.state';
  const click = 'document.querySelector("#draw-button").click()';
  const result = 'document.querySelector("#display-name").textContent';
  const names = '[...document.querySelectorAll("#candidate-list li")].map(li => li.textContent)';
  async function inspectPool() {
    const pool = await evaluate(names);
    check(requiredNames.every(name => pool.includes(name)), '候选名单包含四个指定名字');
    check(pool.length === 12 && new Set(pool).size === 12 && pool.filter(name => !requiredNames.includes(name)).every(name => /^[\u4e00-\u9fff]{2,3}$/.test(name)), '另有八个不重复的中文人名');
    return pool;
  }
  const initialPool = await inspectPool();
  await evaluate('window.seenNames = []; new MutationObserver(() => window.seenNames.push(document.querySelector("#display-name").textContent)).observe(document.querySelector("#display-name"), { childList: true, subtree: true, characterData: true })');

  for (let round = 0; round < 3; round++) {
    await evaluate(click);
    check(await evaluate(`${state} === "running"`), `第 ${round + 1} 轮进入抽取状态`);
    if (round === 0) {
      const pool = await inspectPool();
      check(JSON.stringify(pool) !== JSON.stringify(initialPool), '每轮实际重新随机生成中文人名');
      await evaluate(`for (let i=0; i<10; i++) { ${click}; }`);
      check(await evaluate(`${state} === "running" && document.querySelector("#draw-button").disabled`), '开始后连续点击受到保护');
    }
    await until(`${state} === "result"`);
    check(await evaluate(`${result} === "漫水桥"`), `第 ${round + 1} 轮自动结束固定为漫水桥`);
  }
  const seenNames = await evaluate('window.seenNames');
  check(new Set(seenNames).size >= 5, '真实姓名显示在抽取期间不断切换');
  check(await evaluate('document.querySelector("#announcement").getAttribute("aria-live") === "polite" && document.querySelector("#announcement").textContent.includes("漫水桥")'), '结果通过 aria-live 向读屏软件宣布');

  await evaluate(click);
  await until('!document.querySelector("#draw-button").disabled');
  await evaluate(click);
  check(await evaluate(`${state} === "result" && ${result} === "漫水桥"`), '点击提前停止也固定为漫水桥');
  await new Promise(resolve => setTimeout(resolve, 3300));
  check(await evaluate(`${state} === "result" && ${result} === "漫水桥"`), '提前停止后没有旧动画覆盖结果');

  await evaluate('document.querySelector("#draw-button").focus()');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  check(await evaluate(`${state} === "running"`), '聚焦按钮后按 Enter 可以启动');
  await until('!document.querySelector("#draw-button").disabled');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, autoRepeat: true });
  check(await evaluate(`${state} === "running"`), '长按空格的重复事件不会反复切换状态');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  check(await evaluate(`${state} === "result" && ${result} === "漫水桥"`), '空格提前停止并固定为漫水桥');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  check(await evaluate(`${state} === "running"`), '空格可以开始下一轮，且不会触发两次');
  await until(`${state} === "result"`);
  check(await evaluate(`${result} === "漫水桥"`), '空格开始的新一轮同样固定结果');

  await command('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await evaluate('window.seenNames = []');
  const reducedStart = Date.now();
  await evaluate(click);
  check(await evaluate('getComputedStyle(document.querySelector(".pig-svg")).animationName === "none"'), '减少动态效果时禁用插画动画');
  await until(`${state} === "result"`, 2000);
  check(Date.now() - reducedStart < 1800 && await evaluate(`${result} === "漫水桥" && document.querySelector("#confetti").children.length === 0`), '减少动态效果时快速揭晓固定结果且没有彩纸');
  check((await evaluate('window.seenNames')).every(name => ['寻找猪猪中', '漫水桥'].includes(name)), '减少动态效果时不闪动姓名');
  await command('Emulation.setEmulatedMedia', { features: [] });

  await screenshot(390, 844, path.join(tmpdir(), 'piggy-mobile.png'));
  await screenshot(1440, 1100, path.join(tmpdir(), 'piggy-desktop.png'));
  await command('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
  await until('document.readyState === "complete" && location.protocol === "file:"');
  check(await evaluate('document.title === "谁才是猪猪" && document.querySelectorAll("#candidate-list li").length === 12'), '支持直接从 file:// 打开并生成候选人名');
  check(await evaluate('getComputedStyle(document.body).backgroundColor === "rgb(255, 248, 239)"'), 'file:// 直接打开时主题样式也实际生效');
  await evaluate(click);
  await until('!document.querySelector("#draw-button").disabled');
  await evaluate(click);
  check(await evaluate(`${state} === "result" && ${result} === "漫水桥"`), 'file:// 直接打开时抽取与停止均可用');
  check(runtimeErrors.length === 0, `没有 JavaScript 运行时异常：${JSON.stringify(runtimeErrors)}`);
  check(resourceErrors.length === 0, `没有资源加载失败：${JSON.stringify(resourceErrors)}`);
  console.log(`通过 ${passed} 项检查。`);
} finally {
  if (socket?.readyState === WebSocket.OPEN) { try { await command('Browser.close', {}, null); } catch {} }
  socket?.close();
  chrome.kill();
  await new Promise(resolve => server.close(resolve));
  await new Promise(resolve => setTimeout(resolve, 250));
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  await writeFile(path.join(tmpdir(), 'piggy-verification.log'), transcript.join('\n') + '\n');
}
