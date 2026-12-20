import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { spawnSync } from 'node:child_process';
import { isAbsolute, join } from 'node:path';
import { readYaml } from '../../../_shared/capabilities/registry.mjs';

export function executable() {
  const configured = process.env.UPA_DOUBAO_CLI;
  if (configured && !isAbsolute(configured)) throw new Error('UPA_DOUBAO_CLI 须为可执行文件的绝对路径。');
  return configured || (process.platform === 'win32' ? 'doubao.exe' : 'doubao');
}

export function native(args, { timeout = 60_000, cwd, interactive = false, input } = {}) {
  const result = spawnSync(executable(), args, {
    cwd, timeout, encoding: 'utf8', windowsHide: !interactive, input,
    maxBuffer: 64 * 1024 * 1024, stdio: interactive ? 'inherit' : [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe']
  });
  if (result.error) throw new Error(`豆包 CLI 调用异常（${result.error.code || result.error.message}）。`);
  return { code: result.status ?? 1, stdout: result.stdout?.trim() || '', stderr: result.stderr?.trim() || '' };
}

export function requireSuccess(result, operation) {
  if (result.code !== 0) throw new Error(`${operation}失败（豆包 CLI 退出码 ${result.code}）。`);
  return result.stdout;
}

export function version() {
  const output = requireSuccess(native(['--version']), '读取版本');
  const match = /^doubao\s+(\S+)$/i.exec(output);
  if (!match) throw new Error('无法识别豆包 CLI 版本。');
  return match[1];
}

export function requireVersion(context) {
  const source = readYaml(join(context.directory, 'implementations.yaml')).sources;
  const ref = context.implementation.sources.find(item => source[item.ref]?.type === 'cli')?.ref;
  const expected = source[ref]?.version;
  const actual = version();
  if (!expected || String(expected) !== actual) throw new Error(`豆包 CLI 版本已变化（登记 ${expected ?? '未知'}，实际 ${actual}）。请登记新来源并复验。`);
  return actual;
}

export function parseJson(result, operation) {
  const output = requireSuccess(result, operation);
  try { return JSON.parse(output); }
  catch { throw new Error(`${operation}未返回可解析的 JSON。`); }
}

export function envelope(result, operation, type) {
  const data = parseJson(result, operation);
  if (data?.type !== 'result' || data.subtype !== 'success' || data.is_error !== false || data.result?.type !== type) {
    throw new Error(`${operation}未返回预期的成功结果。`);
  }
  return data;
}

export function auth(verify = false) {
  const result = native(['auth', 'status', ...(verify ? ['--verify'] : [])]);
  const id = /^用户\s*ID\s*[：:]\s*(\d+)\s*$/m.exec(result.stdout)?.[1];
  const device = /^设备\s*ID\s*[：:]\s*(\d+)\s*$/m.exec(result.stdout)?.[1];
  if (result.code === 0 && /^登录成功，账号已通过验证\s*$/m.test(result.stdout) && id) {
    return { loggedIn: true, identity: id, deviceId: device ?? null, verified: verify };
  }
  if (/^(?:尚未登录|未登录|当前未登录)[。！!]?\s*$/m.test(result.stdout)) return { loggedIn: false, verified: verify };
  return { loggedIn: null, verified: verify, code: result.code };
}

export function requireAccount(args) {
  const expected = args.account ?? process.env.UPA_DOUBAO_ACCOUNT;
  if (typeof expected !== 'string' || !/^\d+$/.test(expected)) throw new Error('请指定 --account <豆包用户ID> 或 UPA_DOUBAO_ACCOUNT。');
  const observed = auth(true);
  if (!observed.loggedIn || observed.identity !== expected) throw new Error('未确认当前豆包账号与指定账号一致。');
  return observed.identity;
}

export function serviceStatus() {
  const result = native(['--service-status']);
  const output = requireSuccess(result, '查询服务状态');
  if (/^服务任务状态：[ \t]*未开启\s*$/m.test(output)) return { running: false, detail: output };
  if (/^服务任务状态：[ \t]*(?:已开启|运行中|已启动)\s*$/m.test(output)) return { running: true, detail: output };
  return { running: null, detail: output };
}

export function sessionId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)) throw new Error('请指定有效的 --session <会话ID>。');
  return value;
}

export function exportSession(id) {
  const data = parseJson(native(['--export', sessionId(id)]), '导出会话');
  if (!Array.isArray(data) || data.some(item => typeof item?.query !== 'string' || typeof item?.response !== 'string')) throw new Error('会话导出结构与已知格式不符。');
  return data;
}

export function options(args, allowed = []) {
  if (args._.length) throw new Error('请使用已登记的命名参数。');
  for (const key of Object.keys(args)) {
    if (!['_', 'allow-untested', ...allowed].includes(key)) throw new Error(`未知参数 --${key}。`);
  }
}

export function print(value) { adapterOutput.log(JSON.stringify(value, null, 2)); }
