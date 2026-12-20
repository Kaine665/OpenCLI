const base = 'https://hacker-news.firebaseio.com/v0/';

export const feeds = { top: 'topstories', new: 'newstories', best: 'beststories', ask: 'askstories', show: 'showstories', jobs: 'jobstories' };

export function itemId(value) {
  const id = String(value ?? '');
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1) throw new Error('必须指定有效的数字条目 ID');
  return Number(id);
}

export function limit(value = 5) {
  const number = Number(value);
  if (typeof value === 'boolean' || !Number.isInteger(number) || number < 1 || number > 20) throw new Error('--limit 应为 1 到 20 的整数');
  return number;
}

async function get(path) {
  const response = await fetch(base + path + '.json', { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HN API HTTP ${response.status}：${path}`);
  return response.json();
}

export async function getItem(id) {
  const result = await get(`item/${itemId(id)}`);
  if (result === null) throw new Error(`无此条目：${id}`);
  if (result.id !== itemId(id)) throw new Error(`返回的条目标识与请求不符：${id}`);
  return result;
}

export async function getUser(value) {
  const username = String(value ?? '');
  if (!username || username.length > 100 || !/^[\w-]+$/.test(username)) throw new Error('必须指定有效的用户名');
  const result = await get(`user/${encodeURIComponent(username)}`);
  if (result === null) throw new Error(`无此用户：${username}`);
  if (result.id !== username) throw new Error('返回的用户名与请求不符');
  return result;
}

export async function getFeed(type, count) {
  if (!Object.hasOwn(feeds, type)) throw new Error(`--type 应为 ${Object.keys(feeds).join('|')}`);
  const ids = await get(feeds[type]);
  if (!Array.isArray(ids) || !ids.every(id => Number.isSafeInteger(id) && id > 0)) throw new Error('列表返回格式异常');
  const items = [];
  for (const id of ids.slice(0, limit(count))) items.push(await getItem(id));
  return items;
}
