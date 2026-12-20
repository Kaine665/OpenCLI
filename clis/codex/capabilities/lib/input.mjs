import { output as adapterOutput } from '../../../_shared/capabilities/output.mjs';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

export function options(args, names = []) {
  if (args._.length) throw new Error('请使用已登记的命名参数。');
  for (const name of Object.keys(args)) if (!['_','allow-untested',...names].includes(name)) throw new Error(`未知参数 --${name}。`);
}

export function threadId(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value)) throw new Error('请指定明确的会话 UUID（--thread）。');
  return value.toLowerCase();
}

export function text(value, flag) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`--${flag} 须为非空字符串。`);
  return value;
}

export function prompt(args) {
  if ((args.prompt === undefined) === (args['prompt-file'] === undefined)) throw new Error('需要且只能指定 --prompt 或 --prompt-file。');
  const input = args.prompt !== undefined ? args.prompt : readFileSync(text(args['prompt-file'],'prompt-file') === '-' ? 0 : resolve(args['prompt-file']), 'utf8');
  if (typeof input !== 'string' || !input.trim()) throw new Error('提示词须为非空文本。');
  return input;
}

export function workspace(args, fallback = process.cwd()) {
  const path = resolve(args.workspace === undefined ? fallback : text(args.workspace, 'workspace'));
  if (!statSync(path).isDirectory()) throw new Error('工作区必须是已存在的目录。');
  return path;
}

export function sandbox(args) {
  const value = args.sandbox ?? 'read-only';
  if (!['read-only','workspace-write','danger-full-access'].includes(value)) throw new Error('--sandbox 须为 Codex 支持的沙箱模式。');
  return value;
}

export function timeout(args) {
  const seconds = args.timeout ?? '300';
  if (typeof seconds !== 'string' || !/^\d+$/.test(seconds) || Number(seconds) < 1 || !Number.isSafeInteger(Number(seconds)) || Number(seconds) > 2_147_483) throw new Error('--timeout 须为有效正整数秒数。');
  return Number(seconds) * 1000;
}

export function pagination(args, fallback = 10) {
  const limit = args.limit ?? String(fallback);
  if (typeof limit !== 'string' || !/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100) throw new Error('--limit 须为 1 至 100 的整数。');
  return { limit: Number(limit), ...(args.cursor === undefined ? {} : { cursor: text(args.cursor,'cursor') }) };
}

export function print(value) { adapterOutput.log(JSON.stringify(value,null,2)); }
