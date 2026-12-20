// 内容列表的读取与条目定位。list 和所有 --item 参数共用这一套，避免两处口径。
import { urls, mainText, checkIdentityChallenge } from './console.mjs';

// 表头：内容 / 类型 / 创建时间 / 最后更新时间 / 评分 / 用户数 / 状态
export async function readItems(tab) {
  const rows = await tab.eval(`(() => {
    const out = [];
    for (const r of document.querySelectorAll('tr, [role=row]')) {
      const cells = [...r.querySelectorAll('td, [role=gridcell], [role=cell]')]
        .map(c => (c.innerText || '').trim().replace(/\\s+/g, ' '));
      if (cells.length < 6) continue;
      const link = r.querySelector('a[href*="/edit"], a[href*="/detail/"]');
      out.push({ cells, href: link ? link.href : null });
    }
    return out;
  })()`);

  return rows.map(({ cells, href }) => {
    const [content, type, created, updated, rating, users, status] = cells;
    const idMatch = href && href.match(/devconsole\/[^/]+\/([a-z]{32})\//);
    const nameMatch = content.match(/^(.*?)\s*版本：\s*(\S+)$/);
    return {
      id: idMatch ? idMatch[1] : null,
      name: nameMatch ? nameMatch[1] : content,
      version: nameMatch ? nameMatch[2] : null,
      type,
      created,
      updated,
      rating: rating === '—' ? null : rating,
      users: users === '—' ? null : Number(users.replace(/,/g, '')),
      status,
    };
  });
}

// --item 接受条目 ID 或名称片段。命中多条直接报候选，不替用户挑。
export function resolveItem(items, query) {
  if (!query) {
    if (items.length === 1) return items[0];
    const err = new Error(`有 ${items.length} 个条目，必须用 --item 指定：\n` + items.map(i => `  ${i.id}  ${i.name}`).join('\n'));
    err.candidates = items;
    throw err;
  }
  const q = String(query).toLowerCase();
  const byId = items.filter(i => i.id === query);
  if (byId.length === 1) return byId[0];
  const byName = items.filter(i => i.name.toLowerCase().includes(q));
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) {
    const err = new Error(`「${query}」命中 ${byName.length} 个条目，请写得更具体：\n` + byName.map(i => `  ${i.id}  ${i.name}`).join('\n'));
    err.candidates = byName;
    throw err;
  }
  const err = new Error(`没有匹配「${query}」的条目。现有：\n` + items.map(i => `  ${i.id}  ${i.name}`).join('\n'));
  err.candidates = items;
  throw err;
}

// 等到「已发布 N 个扩展程序」这类账号摘要出现再返回：只有表头出现不代表数据已经渲染。
export async function openList(tab) {
  await tab.go(urls.list);
  const end = Date.now() + 30000;
  let text = '';
  while (Date.now() < end) {
    text = await mainText(tab).catch(() => '');
    checkIdentityChallenge(text);
    if (/已发布\s*\d+\s*个扩展程序/.test(text)) return text;
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`内容列表没加载出来（等待 30 秒）：${tab.info.url}${text ? `\n页面开头：${text.slice(0, 200)}` : ''}`);
}

// 统一入口：先用本地缓存的 ID（不开浏览器），缓存里没有才回退到列表页解析。
// 读命令 90% 的时间省在这里——之前每条命令都先开一次列表页，白等约 2 秒。
export async function ensureItem(tab, query) {
  const { resolve } = await import('./registry.mjs');
  try {
    return resolve(query);
  } catch (e) {
    if (!/本地没有条目缓存|缓存里没有/.test(e.message)) throw e;
    await openList(tab);
    const items = await waitItems(tab);
    if (!items.length) throw new Error('列表页没解析到条目，页面结构可能变了');
    const { writeRegistry } = await import('./registry.mjs');
    writeRegistry(items.map(({ id, name, version, status }) => ({ id, name, version, status })));
    return resolveItem(items, query);
  }
}

// 表格行可能比账号摘要晚一步渲染，单独等一下。
export async function waitItems(tab, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  let items = [];
  while (Date.now() < end) {
    items = await readItems(tab);
    if (items.length) return items;
    await new Promise(r => setTimeout(r, 300));
  }
  return items;
}
