import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
// 浏览器传输层：连调试端口、开标签、注入页面脚本、执行 JS、截图、抓接口响应。
// 这里不允许出现任何平台知识（X 的接口路径、字段名都属于上层）。
// 与 tools/xhs/lib/cdp.mjs、tools/zhihu/lib/cdp.mjs 同构，独立演进。
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dataPath } from '../../../_shared/capabilities/data-paths.mjs';

export const PORT = Number(process.env.X_CDP_PORT || 9665);
export const BASE = `http://127.0.0.1:${PORT}`;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const DEBUG = !!process.env.X_DEBUG;

// 等到表达式为真才继续，替代「sleep 一个够长的数」。
export async function waitFor(tab, expr, timeoutMs, label, { interval = 250 } = {}) {
  const end = Date.now() + timeoutMs;
  let lastErr = '';
  while (Date.now() < end) {
    try {
      if (await tab.eval(expr)) return true;
    } catch (e) {
      lastErr = e.message;
    }
    await sleep(interval);
  }
  const where = await tab.eval('location.href').catch(() => '?');
  throw new Error(`等待超时：${label}${where ? `（停在 ${where}）` : ''}${lastErr ? ` 最近错误：${lastErr}` : ''}`);
}

export async function retry(fn, { times = 2, delayMs = 400, label = '' } = {}) {
  let lastErr;
  for (let i = 1; i <= times; i++) {
    try {
      return await fn(i);
    } catch (e) {
      lastErr = e;
      if (DEBUG) adapterOutput.error(`[cdp] ${label || 'retry'} 第 ${i} 次失败：${e.message}`);
      if (i < times) await sleep(delayMs);
    }
  }
  throw lastErr;
}

export async function version() {
  const r = await fetch(`${BASE}/json/version`);
  if (!r.ok) throw new Error(`端口 ${PORT} 无响应（HTTP ${r.status}）`);
  return r.json();
}

export async function targets() {
  const r = await fetch(`${BASE}/json/list`);
  if (!r.ok) throw new Error(`读取标签列表失败（HTTP ${r.status}）`);
  return r.json();
}

export class Tab {
  constructor(info) {
    this.info = info;
    this.seq = 0;
    this.pending = new Map();
    this.hits = [];
  }

  static async open({ capture } = {}) {
    const info = await fetch(`${BASE}/json/new?about:blank`, { method: 'PUT' }).then(r => r.json());
    const tab = new Tab(info);
    await tab.connect();
    await tab.send('Runtime.enable');
    await tab.send('Page.enable');
    if (capture) {
      await tab.send('Network.enable');
      tab.capturePattern = capture;
    }
    return tab;
  }

  async connect() {
    this.ws = new WebSocket(this.info.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = () => rej(new Error('WebSocket 连接失败'));
    });
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
        return;
      }
      if (m.method === 'Network.responseReceived' && this.capturePattern) {
        const { requestId, response, type } = m.params;
        if ((type === 'XHR' || type === 'Fetch') && this.capturePattern.test(response.url)) {
          this.hits.push({ requestId, url: response.url, status: response.status });
        }
      }
    };
  }

  send(method, params = {}, ms = 30000) {
    return new Promise((res, rej) => {
      const id = ++this.seq;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        rej(new Error(`CDP 超时：${method}`));
      }, ms);
      this.pending.set(id, {
        res: v => { clearTimeout(timer); res(v); },
        rej: e => { clearTimeout(timer); rej(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expr, ms = 30000) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, ms);
    if (r.exceptionDetails) {
      throw new Error('页面脚本异常：' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result.value;
  }

  async go(url) {
    await this.send('Page.navigate', { url });
  }

  // 在页面脚本运行前注入（用于 X 的 Web App API client 桥）。
  async addInitScript(source) {
    return this.send('Page.addScriptToEvaluateOnNewDocument', { source });
  }

  async body(requestId) {
    const r = await this.send('Network.getResponseBody', { requestId }, 15000);
    return r.body;
  }

  async shot(file) {
    const s = await this.send('Page.captureScreenshot', { format: 'png' });
    const dir = file.includes('\\') || file.includes('/') ? file.slice(0, Math.max(file.lastIndexOf('\\'), file.lastIndexOf('/'))) : '.';
    if (dir && dir !== '.' && !existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(file, Buffer.from(s.data, 'base64'));
    return file;
  }

  async close() {
    try { this.ws.close(); } catch {}
    try { await fetch(`${BASE}/json/close/${this.info.id}`); } catch {}
  }

  // 失败现场：截图 + 文字档（URL、错误、页面开头几百字）。每次单独命名，不覆盖上一次。
  async dump(prefix, err) {
    const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const dir = dataPath('logs', 'x');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const base = `${dir}/${prefix}-${ts}-${randomUUID()}`;
    const info = await this.eval(`(() => ({ url: location.href, text: (document.body?.innerText || '').slice(0, 800) }))()`).catch(() => ({}));
    writeFileSync(`${base}.txt`, [
      `time  ${new Date().toISOString()}`,
      `error ${err?.message || err}`,
      `url   ${info.url || '?'}`,
      '',
      info.text || '',
    ].join('\n'), 'utf8');
    await this.shot(`${base}.png`).catch(() => null);
    return base;
  }
}

// 打开页面 → 等接口响应 → 关标签。
export async function capture(url, pattern, waitMs = 9000, { settleMs = 500 } = {}) {
  const t0 = Date.now();
  const tab = await Tab.open({ capture: pattern });
  try {
    await tab.go(url);
    const deadline = t0 + waitMs;
    let settleUntil = 0;
    while (Date.now() < deadline) {
      if (tab.hits.length && !settleUntil) settleUntil = Date.now() + settleMs;
      if (settleUntil && Date.now() >= settleUntil) break;
      await sleep(80);
    }
    const out = [];
    for (const h of tab.hits) {
      let body = null;
      let error;
      for (let i = 0, wait = 150; i < 5; i++, wait *= 2) {
        try {
          const got = await tab.body(h.requestId);
          if (got) { body = got; break; }
          error = '响应体为空';
        } catch (e) { error = e.message; }
        await sleep(wait);
      }
      out.push({ url: h.url, status: h.status, body, ...(body === null ? { error } : {}) });
    }
    if (DEBUG) adapterOutput.error(`[cdp] capture ${Date.now() - t0}ms，命中 ${out.length} 条`);
    return { hits: out };
  } finally {
    await tab.close();
  }
}

export async function captureJson(url, pattern, waitMs = 8000, { settleMs = 500, times = 2 } = {}) {
  let last = [];
  for (let i = 1; i <= times; i++) {
    const { hits } = await capture(url, pattern, waitMs, { settleMs });
    const jsons = [];
    for (const h of hits) {
      if (h.status !== 200 || !h.body) continue;
      try { jsons.push({ url: h.url, json: JSON.parse(h.body) }); } catch { /* 非 JSON，跳过 */ }
    }
    if (jsons.length) return jsons;
    last = hits;
    if (i < times) await sleep(700);
  }
  const err = new Error('没取到可解析的接口响应');
  err.hits = last;
  throw err;
}
