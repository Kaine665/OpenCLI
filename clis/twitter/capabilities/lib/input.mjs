// 输入整理：从 --text / --file 取正文、校验 --images 里的本地图片。
// 只做本地校验；真正上传发生在写操作 --exec 之后。
import { readFileSync, statSync } from 'node:fs';
import { normalizeTweetText, validateImageMeta, validateImagePaths, imageExtension, imageMime } from './text.mjs';

export function requireText(args) {
  if (args.text && args.file) throw new Error('--text 和 --file 二选一，不要同时给');
  let raw;
  if (args.file) {
    if (args.file === true) throw new Error('--file 后面要跟稿件路径');
    raw = readFileSync(String(args.file), 'utf8');
  } else if (typeof args.text === 'string') {
    raw = args.text;
  } else {
    throw new Error('缺正文：用 --text <正文> 或 --file <稿.md>');
  }
  const text = normalizeTweetText(raw);
  if (!text) throw new Error('正文为空');
  return text;
}

export function requireImages(args) {
  if (!args.images || args.images === true) return [];
  const paths = String(args.images).split(',').map(s => s.trim()).filter(Boolean);
  const capErr = validateImagePaths(paths);
  if (capErr) throw new Error(capErr);
  return paths.map(path => {
    let st;
    try { st = statSync(path); } catch { throw new Error(`图片不存在或无法读取：${path}`); }
    const err = validateImageMeta(path, st.size);
    if (err) throw new Error(err);
    return { path, size: st.size, ext: imageExtension(path), mime: imageMime(path) };
  });
}

export function parseLimit(v, def = 20, max = 100) {
  if (v === undefined || v === null || v === true) return def;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--limit 要是 1-${max} 的整数`);
  return Math.min(n, max);
}