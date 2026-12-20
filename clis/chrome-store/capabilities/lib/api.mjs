import { expectedIdentity } from '../../../_shared/capabilities/identity.mjs';
// Chrome Web Store API v2 客户端。只放传输与错误映射，不写业务流程。
import { readFileSync } from 'node:fs';
import { getAccessToken, readSecrets } from './auth.mjs';
import { httpFetch } from './http.mjs';

export const API = 'https://chromewebstore.googleapis.com';

export function publisherId() {
  if (process.env.CWS_PUBLISHER) return process.env.CWS_PUBLISHER;
  try {
    const s = readSecrets();
    if (s.publisher_id) return s.publisher_id;
  } catch { /* 没凭据时留给调用方报错 */ }
  const expected = expectedIdentity('chrome');
  if (!expected) throw new Error('Configure OPENCLI_CHROME_IDENTITY or CWS_PUBLISHER.');
  return expected;
}

export const itemName = id => `publishers/${publisherId()}/items/${id}`;

// 这些错误说明"这条路走不通"，可以回退到控制台；业务错误（400/404）不在此列，回退只会换个方式失败。
const UNAVAILABLE = new Set(['NO_CREDENTIALS', 'BAD_CREDENTIALS', 'REFRESH_TOKEN_REVOKED', 'TOKEN_REFRESH_FAILED']);
export function isUnavailable(e) {
  return UNAVAILABLE.has(e?.code) || e?.status === 401 || e?.status === 503 || e?.name === 'TypeError';
}

// Google 的错误都藏在 error.message / error.details 里，这里翻成人话并给出下一步。
async function toError(res, text) {
  let body = null;
  try { body = JSON.parse(text); } catch { /* 非 JSON */ }
  const msg = body?.error?.message || text.slice(0, 300) || `HTTP ${res.status}`;
  const reason = body?.error?.details?.find(d => d.reason)?.reason || body?.error?.status || '';
  const err = new Error(`API ${res.status}${reason ? ` ${reason}` : ''}：${msg}`);
  err.status = res.status;
  err.reason = reason;
  if (res.status === 401) err.hint = 'API 授权被拒绝。先运行 chrome api-auth --item <条目ID> 检查新令牌及条目权限。';
  else if (reason === 'SERVICE_DISABLED' || /has not been used|is disabled/i.test(msg)) err.hint = '项目里没启用 Chrome Web Store API，去 Cloud Console 启用。';
  else if (res.status === 403) err.hint = '账号对该条目没有权限，或 scope 只有 readonly 却调了写接口。';
  else if (res.status === 404) err.hint = 'publisher ID 或 item ID 不对；先用 chrome list 核对条目 ID。';
  return err;
}

async function call(path, { method = 'GET', query, body, raw = false, contentType = 'application/json', forceRefresh = false } = {}) {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(query || {})) {
    if (v === undefined || v === null || v === '') continue;
    for (const one of Array.isArray(v) ? v : [v]) url.searchParams.append(k, String(one));
  }
  const request = token => httpFetch(url, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'content-type': contentType }),
    },
    ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body) }),
  });
  let res = await request(await getAccessToken({ forceRefresh }));
  if (res.status === 401 && method === 'GET' && !forceRefresh) {
    await res.text();
    res = await request(await getAccessToken({ forceRefresh: true }));
  }
  const text = await res.text();
  if (!res.ok) throw await toError(res, text);
  return text ? JSON.parse(text) : null;
}

// ── 读 ────────────────────────────────────────────────────────────────
export const fetchStatus = (id, { forceRefresh = false } = {}) => call(`/v2/${itemName(id)}:fetchStatus`, { forceRefresh });
export const ratingSummary = id => call(`/v2/${itemName(id)}/ratingSummary`);

export function queryMetrics(id, { metrics, from, to, dimension, pageSize = 1000 } = {}) {
  const q = { pageSize };
  for (const m of metrics) q.metrics = [...(q.metrics || []), m];
  if (dimension) q.dimensions = dimension;
  const d = s => {
    const [y, mo, day] = s.split('-').map(Number);
    return { year: y, month: mo, day };
  };
  if (from) {
    const f = d(from);
    q['timeSpec.firstDate.year'] = f.year; q['timeSpec.firstDate.month'] = f.month; q['timeSpec.firstDate.day'] = f.day;
  }
  if (to) {
    const t = d(to);
    q['timeSpec.lastDate.year'] = t.year; q['timeSpec.lastDate.month'] = t.month; q['timeSpec.lastDate.day'] = t.day;
  }
  return call(`/v2/${itemName(id)}:queryMetrics`, { query: q });
}

export async function fetchReviews(id, { pageSize = 100, orderBy = 'create_time desc', filter } = {}) {
  const out = [];
  let token;
  do {
    const r = await call(`/v2/${itemName(id)}:fetchReviews`, { query: { pageSize, orderBy, filter, pageToken: token } });
    out.push(...(r?.reviews || []));
    token = r?.nextPageToken;
  } while (token && out.length < 1000);
  return out;
}

// ── 写（调用方负责 --exec 与回读校验）────────────────────────────────
export const publish = (id, body = {}) => call(`/v2/${itemName(id)}:publish`, { method: 'POST', body });
export const cancelSubmission = id => call(`/v2/${itemName(id)}:cancelSubmission`, { method: 'POST', body: {} });
export const rollback = (id, body) => call(`/v2/${itemName(id)}:rollback`, { method: 'POST', body });
export const setDeployPercentage = (id, deployPercentage) =>
  call(`/v2/${itemName(id)}:setPublishedDeployPercentage`, { method: 'POST', body: { deployPercentage } });

export function uploadPackage(id, zipPath) {
  const bytes = readFileSync(zipPath);
  return call(`/upload/v2/${itemName(id)}:upload`, {
    method: 'POST',
    query: { uploadType: 'media' },
    body: bytes,
    raw: true,
    contentType: 'application/zip',
  });
}
