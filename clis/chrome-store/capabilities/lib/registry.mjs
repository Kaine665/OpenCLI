// 条目 ID ↔ 名称。API 只需要 ID，不必为了拿 ID 去开浏览器。
// 缓存由 chrome list 写入；过期或缺失时给一句可执行的提示，不偷偷回退到浏览器。
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { dataPath } from '../../../_shared/capabilities/data-paths.mjs';

const CACHE = dataPath('cache', 'chrome', 'items.json');

export function readRegistry() {
  if (!existsSync(CACHE)) return null;
  try {
    const j = JSON.parse(readFileSync(CACHE, 'utf8'));
    return Array.isArray(j.items) ? j : null;
  } catch {
    return null;
  }
}

export function writeRegistry(items) {
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, JSON.stringify({ updated_at: new Date().toISOString(), items }, null, 1), 'utf8');
}

export function resolve(item) {
  if (!item) throw new Error('必须给 --item <条目ID 或名称片段>');
  if (/^[a-z]{32}$/.test(item)) return { id: item, name: null };

  const reg = readRegistry();
  if (!reg) {
    throw new Error('本地没有条目缓存。先跑一次 chrome list（要开一次浏览器），之后 API 命令就只用 ID 了。');
  }
  const q = String(item).toLowerCase();
  const hits = reg.items.filter(i => (i.name || '').toLowerCase().includes(q));
  if (hits.length === 1) return hits[0];
  if (!hits.length) {
    throw new Error(`缓存里没有「${item}」。现有：${reg.items.map(i => `${i.id} ${i.name}`).join(' / ')}。新增条目后重跑 chrome list。`);
  }
  throw new Error(`「${item}」命中多条：${hits.map(i => `${i.id} ${i.name}`).join(' / ')}，请写 ID。`);
}
