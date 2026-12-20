import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireRecoverableLock } from './recoverable-lock.mjs';

const inspector = fileURLToPath(new URL('./inspect-profile.ps1', import.meta.url));

export function sessionPort(session, env = process.env) {
  const port = Number(env[session['port-env']] || session.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`调试端口无效：${port}`);
  return port;
}

export function ensureBrowser({ profile, port, execute = false, env = process.env, spawn = spawnSync, fileExists = existsSync, lock = acquireRecoverableLock }) {
  const launcher = env.UPA_BROWSER_LAUNCHER || (env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'MarketingAutomation', 'Browser', 'launch.ps1'));
  if (!launcher || !fileExists(launcher)) throw new Error('专用浏览器启动器不存在，请检查 UPA_BROWSER_LAUNCHER。');
  const profilePath = join(env.UPA_BROWSER_PROFILE_ROOT || dirname(launcher), profile);
  if (!fileExists(profilePath)) throw new Error(`专用 profile 不存在：${profilePath}`);
  const powershell = env.UPA_POWERSHELL || 'pwsh';
  const report = { profile, port, started: false };
  function inspect() {
    const result = spawn(powershell, ['-NoProfile', '-File', inspector, '-ProfilePath', profilePath, '-Port', String(port)], { encoding: 'utf8', timeout: 45000, env });
    if (result.error || result.status !== 0) throw new Error(result.error?.message ?? result.stderr.trim());
    return JSON.parse(result.stdout);
  }
  let state = inspect();
  if (state.status === 'ready') return { ...report, ...state, code: 0 };
  if (state.status !== 'stopped') return { ...report, ...state, code: 2, reason: state.status === 'profile-busy-no-debug' ? '该 profile 正在运行但调试端口未就绪，需要先核对或关闭对应实例。' : '端口归属或 CDP 状态不满足启动条件。' };
  if (!execute) return { ...report, status: 'would-start', code: 0 };
  let release;
  try { release = lock(join(dirname(profilePath), `.upa-${profile}.lock`)); }
  catch (error) {
    if (['EEXIST','ELOCKED'].includes(error.code)) return { ...report, status: 'startup-in-progress', reason: `启动锁尚不可用：${error.message}`, code: 2 };
    throw error;
  }
  try {
    state = inspect();
    if (state.status === 'ready') return { ...report, ...state, code: 0 };
    if (state.status !== 'stopped') return { ...report, ...state, code: 2 };
    const launch = spawn(powershell, ['-NoProfile', '-File', launcher, '-Profile', profile, '-Port', String(port)], { encoding: 'utf8', timeout: 120000, env });
    if (launch.error || launch.status !== 0) return { ...report, status: 'startup-failed', code: 1, reason: launch.error?.message ?? (launch.stderr || launch.stdout).trim() };
    state = inspect();
    return { ...report, started: true, ...state, code: state.status === 'ready' ? 0 : 2 };
  } finally { release(); }
}
